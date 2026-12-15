import * as THREE from 'three';
import type { AudioEngine } from '../core/AudioEngine';
import type { HandPoseId } from '../timeline/masterTimeline';
import type { ScreenNdcRect } from '../types/signalZero';
import type { AssetVault } from './AssetVault';
import { HandRigController } from './HandRigController';
import { applyHandXRayToStandardMaterial, type XRaySharedUniforms } from './HandXRayMaterial';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

interface StrokeTubeRuntime {
  curve: THREE.CatmullRomCurve3;
  tubularSegments: number;
  radialSegments: number;
  glowGeo: THREE.TubeGeometry;
  coreGeo: THREE.TubeGeometry;
  glowMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  glowMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
}

const SPARK_POOL_SIZE = 64;
const SPARK_COLOR_PALETTE: ReadonlyArray<[number, number, number]> = [
  [0.122 * 2.4, 0.722 * 2.4, 0.522 * 2.4], // #1FB885 HDR
  [0.910 * 2.5, 0.514 * 2.5, 0.165 * 2.5], // #E8832A HDR
  [1.000 * 2.8, 0.957 * 2.8, 0.839 * 2.8], // #FFF4D6 HDR
];

/**
 * Stage 6 — Hand-Signed "RK" Laser Finale (`t: 0.88 -> 1.00`)
 * Renders over the Twilight Citadel into the linear HDR render target (depth cleared,
 * color preserved) BEFORE PostCompositePass so HDR Bloom makes the laser monogram and
 * sparks glow organically while the 17-bone hand traces "RK" inside `[data-rk-signoff-box]`.
 */
export class Stage6Finale {
  private readonly xrayUniforms: XRaySharedUniforms;
  private readonly audio: AudioEngine | null;

  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 30);

  private readonly rkGroup = new THREE.Group();
  private readonly strokes: StrokeTubeRuntime[] = [];

  private readonly handHolder = new THREE.Group();
  private handRig: HandRigController | null = null;
  private handMat: THREE.MeshStandardMaterial | null = null;

  private readonly laserLight = new THREE.PointLight(0x1fb885, 0, 5.5, 1.5);
  private readonly flareCoreGeo = new THREE.SphereGeometry(0.032, 12, 12);
  private readonly flareHaloGeo = new THREE.SphereGeometry(0.082, 12, 12);
  private readonly flareCoreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#E6FFF6').multiplyScalar(3.2),
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly flareHaloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#1FB885').multiplyScalar(2.2),
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly flareGroup = new THREE.Group();

  // 64-particle zero-allocation spark pool
  private readonly sparkPos = new Float32Array(SPARK_POOL_SIZE * 3);
  private readonly sparkCol = new Float32Array(SPARK_POOL_SIZE * 3);
  private readonly sparkSize = new Float32Array(SPARK_POOL_SIZE);
  private readonly sparkLife = new Float32Array(SPARK_POOL_SIZE);
  private readonly sparkMaxLife = new Float32Array(SPARK_POOL_SIZE);
  private readonly sparkVel = new Float32Array(SPARK_POOL_SIZE * 3);
  private readonly sparkPosAttr: THREE.BufferAttribute;
  private readonly sparkColAttr: THREE.BufferAttribute;
  private readonly sparkSizeAttr: THREE.BufferAttribute;
  private readonly sparkLifeAttr: THREE.BufferAttribute;
  private readonly sparkGeo = new THREE.BufferGeometry();
  private readonly sparkMat: THREE.ShaderMaterial;
  private readonly sparkPoints: THREE.Points;
  private sparkCursor = 0;

  private readonly baseGlowColor = new THREE.Color('#1FB885');
  private readonly baseCoreColor = new THREE.Color('#E6FFF6');

  // Pre-allocated scratch math vectors (zero per-frame heap allocations)
  private readonly scratchCurveLocal = new THREE.Vector3();
  private readonly scratchTargetTip = new THREE.Vector3();
  private readonly scratchPrevTip = new THREE.Vector3();
  private readonly scratchTipWorld = new THREE.Vector3();
  private readonly scratchTipDelta = new THREE.Vector3();
  private readonly scratchLiftA = new THREE.Vector3();
  private readonly scratchLiftB = new THREE.Vector3();
  private readonly restStartHolderPos = new THREE.Vector3();
  private readonly restEndHolderPos = new THREE.Vector3();

  private signoffRect: ScreenNdcRect | null = null;
  private signElapsed = 0;
  private hasPrevTip = false;
  private hasRestStartPos = false;
  private sparkSpawnAccum = 0;
  private prevProgress = 0;

  public signProgress = 0;
  public signComplete = false;
  public activePoseName = 'PART_AND_RELEASE';
  private handVisibleNow = false;

  constructor(xrayUniforms: XRaySharedUniforms, audio: AudioEngine | null = null) {
    this.xrayUniforms = xrayUniforms;
    this.audio = audio;

    this.camera.position.set(0, 0, 6.2);
    this.camera.lookAt(0, 0, 0);

    // Sculpted lighting for the foreground 17-bone signing hand
    const hemi = new THREE.HemisphereLight(0xb2ead7, 0x060d0b, 0.48);
    const key = new THREE.DirectionalLight(0xf3efe6, 1.85);
    key.position.set(-3.2, 3.4, 4.4);
    const rim = new THREE.DirectionalLight(0x1fb885, 2.35);
    rim.position.set(3.6, 1.8, -2.6);
    this.scene.add(hemi, key, rim, this.laserLight);

    this.buildMonogramStrokes();
    this.scene.add(this.rkGroup);

    this.handHolder.visible = false;
    this.scene.add(this.handHolder);

    const flareCore = new THREE.Mesh(this.flareCoreGeo, this.flareCoreMat);
    const flareHalo = new THREE.Mesh(this.flareHaloGeo, this.flareHaloMat);
    this.flareGroup.add(flareCore, flareHalo);
    this.flareGroup.visible = false;
    this.scene.add(this.flareGroup);

    // 64-particle spark pool
    this.sparkPosAttr = new THREE.BufferAttribute(this.sparkPos, 3);
    this.sparkPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.sparkColAttr = new THREE.BufferAttribute(this.sparkCol, 3);
    this.sparkColAttr.setUsage(THREE.DynamicDrawUsage);
    this.sparkSizeAttr = new THREE.BufferAttribute(this.sparkSize, 1);
    this.sparkSizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.sparkLifeAttr = new THREE.BufferAttribute(this.sparkLife, 1);
    this.sparkLifeAttr.setUsage(THREE.DynamicDrawUsage);

    this.sparkGeo.setAttribute('position', this.sparkPosAttr);
    this.sparkGeo.setAttribute('aColor', this.sparkColAttr);
    this.sparkGeo.setAttribute('aSize', this.sparkSizeAttr);
    this.sparkGeo.setAttribute('aLife', this.sparkLifeAttr);

    this.sparkMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aLife;
        varying vec3 vColor;
        varying float vLife;
        void main() {
          vColor = aColor;
          vLife = clamp(aLife, 0.0, 1.0);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = vLife > 0.001
            ? (aSize * (0.35 + 0.65 * vLife)) / max(-mvPosition.z, 0.5)
            : 0.0;
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vColor;
        varying float vLife;
        void main() {
          if (vLife <= 0.001) discard;
          vec2 d = gl_PointCoord - 0.5;
          float r2 = dot(d, d);
          if (r2 > 0.25) discard;
          float glow = exp(-r2 * 15.0);
          float alpha = glow * vLife;
          gl_FragColor = vec4(vColor * alpha * 1.4, alpha);
        }
      `,
    });

    this.sparkPoints = new THREE.Points(this.sparkGeo, this.sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.scene.add(this.sparkPoints);
  }

  private createStrokeRuntime(
    points: THREE.Vector3[],
    tubularSegments: number
  ): StrokeTubeRuntime {
    const radialSegments = 8;
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.45);
    const glowGeo = new THREE.TubeGeometry(curve, tubularSegments, 0.048, radialSegments, false);
    const coreGeo = new THREE.TubeGeometry(curve, tubularSegments, 0.02, radialSegments, false);
    glowGeo.setDrawRange(0, 0);
    coreGeo.setDrawRange(0, 0);

    const glowMat = new THREE.MeshBasicMaterial({
      color: this.baseGlowColor.clone().multiplyScalar(3.4),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: this.baseCoreColor.clone().multiplyScalar(4.2),
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      toneMapped: false,
    });

    const glowMesh = new THREE.Mesh(glowGeo, glowMat);
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    glowMesh.frustumCulled = false;
    coreMesh.frustumCulled = false;
    glowMesh.renderOrder = 2;
    coreMesh.renderOrder = 3;

    this.rkGroup.add(glowMesh, coreMesh);

    return {
      curve,
      tubularSegments,
      radialSegments,
      glowGeo,
      coreGeo,
      glowMat,
      coreMat,
      glowMesh,
      coreMesh,
    };
  }

  private buildMonogramStrokes(): void {
    // Stroke 1 ("R"): continuous stem bottom-to-top -> upper bowl -> diagonal kick leg
    const rStroke = this.createStrokeRuntime(
      [
        new THREE.Vector3(-0.68, -0.44, 0.0),
        new THREE.Vector3(-0.68, -0.14, 0.01),
        new THREE.Vector3(-0.67, 0.18, 0.01),
        new THREE.Vector3(-0.66, 0.42, 0.01),
        new THREE.Vector3(-0.56, 0.45, 0.02),
        new THREE.Vector3(-0.34, 0.45, 0.02),
        new THREE.Vector3(-0.16, 0.34, 0.03),
        new THREE.Vector3(-0.14, 0.17, 0.03),
        new THREE.Vector3(-0.32, 0.04, 0.01),
        new THREE.Vector3(-0.58, 0.03, 0.0),
        new THREE.Vector3(-0.48, -0.04, 0.01),
        new THREE.Vector3(-0.3, -0.24, 0.02),
        new THREE.Vector3(-0.12, -0.44, 0.03),
      ],
      96
    );

    // Stroke 2 ("K" vertical stem): top-to-bottom
    const kStem = this.createStrokeRuntime(
      [
        new THREE.Vector3(0.14, 0.45, 0.01),
        new THREE.Vector3(0.14, 0.15, 0.01),
        new THREE.Vector3(0.13, -0.15, 0.01),
        new THREE.Vector3(0.13, -0.44, 0.0),
      ],
      48
    );

    // Stroke 3 ("K" chevron arms): upper-right -> waist -> lower-right
    const kArms = this.createStrokeRuntime(
      [
        new THREE.Vector3(0.74, 0.44, 0.03),
        new THREE.Vector3(0.48, 0.22, 0.02),
        new THREE.Vector3(0.22, 0.02, 0.01),
        new THREE.Vector3(0.18, -0.02, 0.0),
        new THREE.Vector3(0.26, -0.08, 0.01),
        new THREE.Vector3(0.52, -0.26, 0.02),
        new THREE.Vector3(0.76, -0.45, 0.03),
      ],
      72
    );

    this.strokes.push(rStroke, kStem, kArms);
  }

  public attachAssets(vault: AssetVault): void {
    const env = vault.envMaps.dawn ?? vault.envMaps.studio ?? vault.envMaps.warehouse;
    if (env) {
      this.scene.environment = env;
      this.scene.environmentIntensity = 0.85;
    }

    if (vault.models.loaderHandMonolith && !this.handRig) {
      this.handMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#14221E'),
        emissive: new THREE.Color('#136E52'),
        emissiveIntensity: 0.28,
        metalness: 0.62,
        roughness: 0.22,
        envMapIntensity: 1.45,
      });
      applyHandXRayToStandardMaterial(this.handMat, this.xrayUniforms);
      this.handRig = new HandRigController(vault.models.loaderHandMonolith, this.handMat, 2.65);
      this.handHolder.add(this.handRig.root);
    }
  }

  public precompile(renderer: THREE.WebGLRenderer): void {
    const prevHandVis = this.handHolder.visible;
    const prevFlareVis = this.flareGroup.visible;
    const prevRkVis = this.rkGroup.visible;
    this.handHolder.visible = true;
    this.flareGroup.visible = true;
    this.rkGroup.visible = true;
    try {
      renderer.compile(this.scene, this.camera);
    } finally {
      this.handHolder.visible = prevHandVis;
      this.flareGroup.visible = prevFlareVis;
      this.rkGroup.visible = prevRkVis;
    }
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
  }

  public setSignoffRect(rect: ScreenNdcRect | null): void {
    this.signoffRect = rect ? { ...rect } : null;
  }

  public replaySign(): void {
    this.signElapsed = 0;
    this.signProgress = 0;
    this.signComplete = false;
    this.hasPrevTip = false;
    this.hasRestStartPos = false;
    this.sparkSpawnAccum = 0;
    this.clearStrokeDrawRanges();
    this.clearSparks();
    this.audio?.setLaserEtch(false, 0, 0);
  }

  public isHandActive(): boolean {
    return this.handVisibleNow;
  }

  public syncScrollThreshold(progress: number): void {
    if (progress < 0.86 && this.prevProgress >= 0.86) {
      this.replaySign();
    } else if (progress < 0.86 && this.signElapsed > 0) {
      this.replaySign();
    }
    this.prevProgress = progress;
  }

  private clearStrokeDrawRanges(): void {
    for (let i = 0; i < this.strokes.length; i++) {
      this.strokes[i].glowGeo.setDrawRange(0, 0);
      this.strokes[i].coreGeo.setDrawRange(0, 0);
    }
  }

  private clearSparks(): void {
    this.sparkLife.fill(0);
    this.sparkSize.fill(0);
    this.sparkLifeAttr.needsUpdate = true;
    this.sparkSizeAttr.needsUpdate = true;
  }

  private setStrokeDraw(idx: number, t: number): void {
    const s = this.strokes[idx];
    const step = s.radialSegments * 6;
    const segs = Math.max(0, Math.min(s.tubularSegments, Math.floor(clamp(t, 0, 1) * s.tubularSegments)));
    const count = segs * step;
    s.glowGeo.setDrawRange(0, count);
    s.coreGeo.setDrawRange(0, count);
  }

  private spawnSpark(origin: THREE.Vector3): void {
    const idx = this.sparkCursor;
    this.sparkCursor = (this.sparkCursor + 1) % SPARK_POOL_SIZE;

    const i3 = idx * 3;
    this.sparkPos[i3] = origin.x + (Math.random() - 0.5) * 0.025;
    this.sparkPos[i3 + 1] = origin.y + (Math.random() - 0.5) * 0.025;
    this.sparkPos[i3 + 2] = origin.z + 0.02;

    const angle = Math.random() * Math.PI * 2;
    const spd = 0.45 + Math.random() * 1.15;
    this.sparkVel[i3] = Math.cos(angle) * spd;
    this.sparkVel[i3 + 1] = Math.sin(angle) * spd * 0.85 + 0.42;
    this.sparkVel[i3 + 2] = (Math.random() - 0.25) * 0.65;

    const c = SPARK_COLOR_PALETTE[idx % SPARK_COLOR_PALETTE.length];
    this.sparkCol[i3] = c[0];
    this.sparkCol[i3 + 1] = c[1];
    this.sparkCol[i3 + 2] = c[2];

    const maxLife = 0.28 + Math.random() * 0.34;
    this.sparkMaxLife[idx] = maxLife;
    this.sparkLife[idx] = 1.0;
    this.sparkSize[idx] = 28 + Math.random() * 34;
  }

  private updateSparks(dt: number): boolean {
    let anyAlive = false;
    const drag = Math.exp(-3.0 * dt);
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      if (this.sparkLife[i] <= 0) continue;
      anyAlive = true;
      const maxL = this.sparkMaxLife[i] || 0.35;
      this.sparkLife[i] = Math.max(0, this.sparkLife[i] - dt / maxL);
      if (this.sparkLife[i] <= 0) {
        this.sparkSize[i] = 0;
        continue;
      }

      const i3 = i * 3;
      this.sparkVel[i3 + 1] -= 1.45 * dt;
      this.sparkVel[i3] *= drag;
      this.sparkVel[i3 + 1] *= drag;
      this.sparkVel[i3 + 2] *= drag;

      this.sparkPos[i3] += this.sparkVel[i3] * dt;
      this.sparkPos[i3 + 1] += this.sparkVel[i3 + 1] * dt;
      this.sparkPos[i3 + 2] += this.sparkVel[i3 + 2] * dt;
    }

    if (anyAlive) {
      this.sparkPosAttr.needsUpdate = true;
      this.sparkColAttr.needsUpdate = true;
      this.sparkSizeAttr.needsUpdate = true;
      this.sparkLifeAttr.needsUpdate = true;
    }
    return anyAlive;
  }

  private alignHandToTip(targetTipWorld: THREE.Vector3): void {
    if (!this.handRig) return;
    this.handHolder.updateMatrixWorld(true);
    if (this.handRig.getIndexTipWorldPosition(this.scratchTipWorld)) {
      this.scratchTipDelta.subVectors(targetTipWorld, this.scratchTipWorld);
      this.handHolder.position.add(this.scratchTipDelta);
      this.handHolder.updateMatrixWorld(true);
    }
  }

  public render(
    renderer: THREE.WebGLRenderer,
    outputTarget: THREE.WebGLRenderTarget,
    progress: number,
    elapsed: number,
    dt: number,
    modalOpen: boolean,
    handPoseOverride: HandPoseId | null = null
  ): void {
    const safeDt = clamp(dt, 0.001, 0.05);
    this.syncScrollThreshold(progress);

    if (progress < 0.86) {
      this.handVisibleNow = false;
      this.handHolder.visible = false;
      this.flareGroup.visible = false;
      this.laserLight.intensity = 0;
      this.audio?.setLaserEtch(false, 0, 0);
      return;
    }

    // Compute world bounds at z = 0 from PerspectiveCamera(38, aspect, 0.1, 30) at z = 6.2
    const halfHWorld = Math.tan(THREE.MathUtils.degToRad(38 * 0.5)) * 6.2;
    const halfWWorld = halfHWorld * this.camera.aspect;
    const isPortrait = this.camera.aspect < 0.85;

    let boxCenterX: number;
    let boxCenterY: number;
    let boxHalfW: number;
    let boxHalfH: number;

    if (this.signoffRect && this.signoffRect.visible) {
      boxCenterX = this.signoffRect.centerX * halfWWorld;
      boxCenterY = this.signoffRect.centerY * halfHWorld;
      boxHalfW = Math.max(0.24, this.signoffRect.halfWidth * halfWWorld);
      boxHalfH = Math.max(0.16, this.signoffRect.halfHeight * halfHWorld);
    } else if (isPortrait) {
      boxCenterX = 0;
      boxCenterY = -0.34 * halfHWorld;
      boxHalfW = 0.36 * halfWWorld;
      boxHalfH = 0.14 * halfHWorld;
    } else {
      const fallbackCenterX = this.camera.aspect < 1.35 ? 0.36 : 0.44;
      boxCenterX = fallbackCenterX * halfWWorld;
      boxCenterY = 0.08 * halfHWorld;
      boxHalfW = 0.21 * halfWWorld;
      boxHalfH = 0.16 * halfHWorld;
    }

    // Position and fit "RK" strokes inside clear `[data-rk-signoff-box]` viewport (nudged slightly left of Replay pill)
    const rkScale = clamp(
      Math.min((boxHalfW * 1.18) / 1.56, (boxHalfH * 1.48) / 0.92),
      0.22,
      1.35
    );
    this.rkGroup.position.set(boxCenterX - boxHalfW * 0.14, boxCenterY, 0);
    this.rkGroup.scale.setScalar(rkScale);
    this.rkGroup.updateMatrixWorld(true);

    const rightEdgeX = boxCenterX + boxHalfW;
    const handScale = isPortrait ? 0.56 : clamp(rkScale * 0.96, 0.58, 0.78);
    const shouldStart = progress >= 0.892 || (handPoseOverride === 'SIGN_INDEX' && progress >= 0.86);

    if (!shouldStart && this.signElapsed <= 0) {
      this.handVisibleNow = false;
      this.handHolder.visible = false;
      this.flareGroup.visible = false;
      this.laserLight.intensity = 0;
      this.audio?.setLaserEtch(false, 0, 0);
      return;
    }

    const otherPoseHijack = handPoseOverride !== null && handPoseOverride !== 'SIGN_INDEX';
    if (!modalOpen && !otherPoseHijack && shouldStart) {
      this.signElapsed += safeDt;
    }

    const activeSparks = this.updateSparks(safeDt);

    // Subtle breathing glow on etched strokes
    const breathe = 1.0 + 0.14 * Math.sin(elapsed * 2.5);
    for (let i = 0; i < this.strokes.length; i++) {
      this.strokes[i].glowMat.color.copy(this.baseGlowColor).multiplyScalar(3.4 * breathe);
      this.strokes[i].coreMat.color.copy(this.baseCoreColor).multiplyScalar(4.2 * (0.96 + 0.06 * breathe));
    }

    let isDrawing = false;
    let pitchNorm = 0.5;
    let tipSpeedNorm = 0;

    if (modalOpen || otherPoseHijack) {
      this.handVisibleNow = false;
      this.handHolder.visible = false;
      this.flareGroup.visible = false;
      this.laserLight.intensity = 0;
      this.audio?.setLaserEtch(false, 0, 0);
      this.rkGroup.visible = !modalOpen && this.signElapsed > 0.24;
      if (!this.rkGroup.visible && !activeSparks) return;
    } else {
      this.rkGroup.visible = true;

      const tSec = this.signElapsed;
      if (tSec < 0.24) {
        // Phase 1 (0.00 -> 0.24s): Hand glides in from offscreen right into SIGN_INDEX at start of R
        this.signProgress = 0;
        this.signComplete = false;
        this.clearStrokeDrawRanges();

        const enterT = smoothstep(0.0, 0.24, tSec);
        this.strokes[0].curve.getPointAt(0, this.scratchCurveLocal);
        this.scratchLiftA.copy(this.scratchCurveLocal).applyMatrix4(this.rkGroup.matrixWorld);
        this.scratchTargetTip.set(
          THREE.MathUtils.lerp(halfWWorld + 1.8, this.scratchLiftA.x, enterT),
          THREE.MathUtils.lerp(this.scratchLiftA.y - 0.18, this.scratchLiftA.y, enterT),
          THREE.MathUtils.lerp(0.45, this.scratchLiftA.z, enterT)
        );

        if (this.handRig) {
          this.handHolder.visible = true;
          this.handVisibleNow = true;
          this.handHolder.scale.setScalar(handScale);
          this.handHolder.rotation.set(0.14, -0.32, 0.08);
          this.handRig.applyBlendedPose('SIGN_INDEX', 'SIGN_INDEX', 0, elapsed, 0, 0.3);
          this.activePoseName = this.handRig.getCurrentPoseSummary();
          this.alignHandToTip(this.scratchTargetTip);
        }

        this.flareGroup.visible = false;
        this.laserLight.intensity = 0;
        this.audio?.setLaserEtch(false, 0, 0);
      } else if (tSec <= 1.72) {
        // Phase 2 (0.24 -> 1.72s): Trace R (0..0.52), lift (0.52..0.56), K_stem (0.56..0.72), lift (0.72..0.76), K_arms (0.76..1.00)
        const sp = clamp((tSec - 0.24) / 1.48, 0, 1);
        this.signProgress = sp;
        this.signComplete = false;

        if (sp <= 0.52) {
          const u1 = sp / 0.52;
          this.setStrokeDraw(0, u1);
          this.setStrokeDraw(1, 0);
          this.setStrokeDraw(2, 0);
          this.strokes[0].curve.getPointAt(u1, this.scratchCurveLocal);
          this.scratchTargetTip.copy(this.scratchCurveLocal).applyMatrix4(this.rkGroup.matrixWorld);
          isDrawing = true;
          pitchNorm = u1 * 0.5;
        } else if (sp <= 0.56) {
          const liftT = (sp - 0.52) / 0.04;
          this.setStrokeDraw(0, 1);
          this.setStrokeDraw(1, 0);
          this.setStrokeDraw(2, 0);
          this.strokes[0].curve.getPointAt(1, this.scratchLiftA);
          this.strokes[1].curve.getPointAt(0, this.scratchLiftB);
          this.scratchLiftA.applyMatrix4(this.rkGroup.matrixWorld);
          this.scratchLiftB.applyMatrix4(this.rkGroup.matrixWorld);
          this.scratchTargetTip.lerpVectors(this.scratchLiftA, this.scratchLiftB, smoothstep(0, 1, liftT));
          this.scratchTargetTip.z += Math.sin(liftT * Math.PI) * 0.18;
          isDrawing = false;
        } else if (sp <= 0.72) {
          const u2 = (sp - 0.56) / 0.16;
          this.setStrokeDraw(0, 1);
          this.setStrokeDraw(1, u2);
          this.setStrokeDraw(2, 0);
          this.strokes[1].curve.getPointAt(u2, this.scratchCurveLocal);
          this.scratchTargetTip.copy(this.scratchCurveLocal).applyMatrix4(this.rkGroup.matrixWorld);
          isDrawing = true;
          pitchNorm = 0.5 + u2 * 0.25;
        } else if (sp <= 0.76) {
          const liftT = (sp - 0.72) / 0.04;
          this.setStrokeDraw(0, 1);
          this.setStrokeDraw(1, 1);
          this.setStrokeDraw(2, 0);
          this.strokes[1].curve.getPointAt(1, this.scratchLiftA);
          this.strokes[2].curve.getPointAt(0, this.scratchLiftB);
          this.scratchLiftA.applyMatrix4(this.rkGroup.matrixWorld);
          this.scratchLiftB.applyMatrix4(this.rkGroup.matrixWorld);
          this.scratchTargetTip.lerpVectors(this.scratchLiftA, this.scratchLiftB, smoothstep(0, 1, liftT));
          this.scratchTargetTip.z += Math.sin(liftT * Math.PI) * 0.18;
          isDrawing = false;
        } else {
          const u3 = (sp - 0.76) / 0.24;
          this.setStrokeDraw(0, 1);
          this.setStrokeDraw(1, 1);
          this.setStrokeDraw(2, u3);
          this.strokes[2].curve.getPointAt(u3, this.scratchCurveLocal);
          this.scratchTargetTip.copy(this.scratchCurveLocal).applyMatrix4(this.rkGroup.matrixWorld);
          isDrawing = true;
          pitchNorm = 0.75 + u3 * 0.25;
        }

        if (this.hasPrevTip) {
          const dist = this.scratchTargetTip.distanceTo(this.scratchPrevTip);
          tipSpeedNorm = clamp(dist / (safeDt * 4.5), 0.1, 1.0);
        } else {
          tipSpeedNorm = 0.65;
          this.hasPrevTip = true;
        }
        this.scratchPrevTip.copy(this.scratchTargetTip);

        if (this.handRig) {
          this.handHolder.visible = true;
          this.handVisibleNow = true;
          this.handHolder.scale.setScalar(handScale);
          this.handHolder.rotation.set(0.14, -0.32, 0.08);
          this.handRig.applyBlendedPose('SIGN_INDEX', 'SIGN_INDEX', 0, elapsed, 0, 0.22);
          this.activePoseName = this.handRig.getCurrentPoseSummary();
          this.alignHandToTip(this.scratchTargetTip);
          this.restStartHolderPos.copy(this.handHolder.position);
          this.hasRestStartPos = true;
        }

        this.flareGroup.visible = isDrawing;
        if (isDrawing) {
          this.flareGroup.position.copy(this.scratchTargetTip);
          const pulse = 0.9 + 0.22 * Math.sin(elapsed * 34.0);
          this.flareGroup.scale.setScalar(pulse * Math.max(0.75, rkScale * 1.15));
          this.laserLight.position.set(
            this.scratchTargetTip.x,
            this.scratchTargetTip.y,
            this.scratchTargetTip.z + 0.35
          );
          this.laserLight.intensity = 5.2;

          this.sparkSpawnAccum += safeDt * (42 + tipSpeedNorm * 35);
          while (this.sparkSpawnAccum >= 1.0) {
            this.sparkSpawnAccum -= 1.0;
            this.spawnSpark(this.scratchTargetTip);
          }
        } else {
          this.laserLight.intensity = 0;
        }

        this.audio?.setLaserEtch(isDrawing, tipSpeedNorm, pitchNorm);
      } else {
        // Phase 3 (1.72 -> 2.20s+): Hand blends to PART_AND_RELEASE & rests beside right edge of Contact Box
        this.setStrokeDraw(0, 1);
        this.setStrokeDraw(1, 1);
        this.setStrokeDraw(2, 1);
        this.signProgress = 1;
        this.signComplete = tSec >= 2.2;
        this.flareGroup.visible = false;
        this.laserLight.intensity = 0;
        this.audio?.setLaserEtch(false, 0, 0);

        const retreatT = smoothstep(1.72, 2.2, tSec);
        const targetRestX = rightEdgeX + 0.42;
        const maxSafeX = halfWWorld - (isPortrait ? 0.24 : 0.34);
        const restWorldX = Math.min(maxSafeX, targetRestX);
        const breathY = this.signComplete ? Math.sin(elapsed * 1.55) * 0.035 : 0;
        const restWorldY = boxCenterY - boxHalfH - (isPortrait ? 0.12 : 0.26) + breathY;
        this.restEndHolderPos.set(restWorldX, restWorldY, 0.15);

        if (this.handRig) {
          this.handHolder.visible = true;
          this.handVisibleNow = true;
          this.handHolder.scale.setScalar(handScale);

          if (!this.hasRestStartPos) {
            this.strokes[2].curve.getPointAt(1, this.scratchCurveLocal);
            this.scratchTargetTip.copy(this.scratchCurveLocal).applyMatrix4(this.rkGroup.matrixWorld);
            this.handHolder.rotation.set(0.14, -0.32, 0.08);
            this.handRig.applyBlendedPose('SIGN_INDEX', 'SIGN_INDEX', 0, elapsed, 0, 0.22);
            this.alignHandToTip(this.scratchTargetTip);
            this.restStartHolderPos.copy(this.handHolder.position);
            this.hasRestStartPos = true;
          }

          this.handHolder.position.lerpVectors(this.restStartHolderPos, this.restEndHolderPos, retreatT);
          this.handHolder.rotation.set(
            THREE.MathUtils.lerp(0.14, 0.06, retreatT),
            THREE.MathUtils.lerp(-0.32, -0.44, retreatT),
            THREE.MathUtils.lerp(0.08, 0.03, retreatT)
          );
          this.handRig.applyBlendedPose(
            'SIGN_INDEX',
            'PART_AND_RELEASE',
            retreatT,
            elapsed,
            0,
            0.3 + retreatT * 0.4
          );
          this.activePoseName = this.handRig.getCurrentPoseSummary();
        }
      }
    }

    // Overlay onto outputTarget preserving Citadel color while clearing depth
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    try {
      renderer.setRenderTarget(outputTarget);
      renderer.clearDepth();
      renderer.render(this.scene, this.camera);
    } finally {
      renderer.autoClear = prevAutoClear;
    }
  }

  public dispose(): void {
    for (const s of this.strokes) {
      s.glowGeo.dispose();
      s.coreGeo.dispose();
      s.glowMat.dispose();
      s.coreMat.dispose();
    }
    this.strokes.length = 0;
    this.flareCoreGeo.dispose();
    this.flareHaloGeo.dispose();
    this.flareCoreMat.dispose();
    this.flareHaloMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.handMat?.dispose();
  }
}
