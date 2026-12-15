import * as THREE from 'three';
import fullscreenVert from '../shaders/fullscreen.vert.glsl';
import trailFrag from '../shaders/trail.frag.glsl';
import frostFrag from '../shaders/frost.frag.glsl';
import matcapRimVert from '../shaders/matcapRim.vert.glsl';
import matcapRimFrag from '../shaders/matcapRim.frag.glsl';
import type { HandPoseId } from '../timeline/masterTimeline';
import type { AssetVault } from './AssetVault';
import { HandRigController } from './HandRigController';
import type { XRaySharedUniforms } from './HandXRayMaterial';

function createFallbackTexture(r: number, g: number, b: number): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface ShatterShardEntry {
  mesh: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  baseScale: THREE.Vector3;
  impulse: THREE.Vector3;
  spin: THREE.Vector3;
}

/**
 * Stage 1 — Frost Threshold & The Reach (t: 0.00 -> 0.16)
 * Sharp crystalline frost refraction sheet melting over an obsidian-emerald void
 * housing the 17-bone cursor-tracking hand, pause double-tap hairline fractures,
 * physical punch-through shatter burst, and Stage 1->2 emerald-to-crimson convergence.
 */
export class Stage1FrostGate {
  private readonly trailSize = 256;
  private trailRT_A: THREE.WebGLRenderTarget;
  private trailRT_B: THREE.WebGLRenderTarget;
  private trailReadRT: THREE.WebGLRenderTarget;
  private trailWriteRT: THREE.WebGLRenderTarget;
  private trailSeeded = false;

  private sceneFBO: THREE.WebGLRenderTarget;

  private readonly orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadGeo = new THREE.PlaneGeometry(2, 2);

  private readonly trailScene = new THREE.Scene();
  private readonly trailMat: THREE.ShaderMaterial;

  private readonly frostScene = new THREE.Scene();
  private readonly frostMat: THREE.ShaderMaterial;

  private readonly innerScene = new THREE.Scene();
  private readonly innerCam = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 40);

  private readonly monolithMat: THREE.ShaderMaterial;
  private readonly monolithRoot = new THREE.Group();
  private fallbackMonolithGroup: THREE.Group | null = null;
  private handRig: HandRigController | null = null;

  private readonly shatterGroup = new THREE.Group();
  private readonly shatterShardMat: THREE.MeshStandardMaterial;
  private readonly shatterShards: ShatterShardEntry[] = [];
  private loadedShatterClone: THREE.Group | null = null;

  private readonly innerRimLight: THREE.DirectionalLight;
  private readonly backdropMat: THREE.ShaderMaterial;
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.PointsMaterial;

  private readonly fallbackFrostTex: THREE.DataTexture;
  private readonly fallbackNormalTex: THREE.DataTexture;
  private readonly fallbackMatcapTex: THREE.DataTexture;

  private readonly colEmerald = new THREE.Color('#1FB885');
  private readonly colCrimsonRim = new THREE.Color('#9E1D3B');
  private readonly colShardEmerald = new THREE.Color('#13221D');
  private readonly colShardCrimson = new THREE.Color('#16060B');
  private readonly colShardEmitEmerald = new THREE.Color('#1FB885');
  private readonly colShardEmitCrimson = new THREE.Color('#5C0B22');
  private readonly colVoidBg = new THREE.Color('#060D0B');
  private readonly colCrimsonBg = new THREE.Color('#120307');

  // CPU 32x32 shadow grid to measure meltRatio without GPU readPixels stalls
  private readonly gridRes = 32;
  private readonly meltGrid = new Float32Array(32 * 32);
  public meltRatio = 0;

  // Pause double-tap & physical shatter state (zero per-frame allocations)
  private pauseAnchorUvX = 0.5;
  private pauseAnchorUvY = 0.5;
  private pauseElapsed = 0;
  private doubleTapActive = false;
  private doubleTapTimer = 0;
  private doubleTapCooldown = 0;
  private tapImpact1Fired = false;
  private tapImpact2Fired = false;
  private tapOriginX = 0.5;
  private tapOriginY = 0.5;

  private shatterTriggered = false;
  private shatterTimer = 0;
  private autoAdvanceConsumed = false;
  private pendingAdvanceTarget: number | null = null;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerVec2 = new THREE.Vector2();
  private poseOverride: HandPoseId | null = null;
  private activePoseName = 'GLASS_PRESS';

  constructor(
    rtType: THREE.TextureDataType,
    width: number,
    height: number,
    xrayUniforms: XRaySharedUniforms
  ) {
    const rtOpts: THREE.RenderTargetOptions = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: rtType,
      depthBuffer: false,
      stencilBuffer: false,
    };

    this.trailRT_A = new THREE.WebGLRenderTarget(this.trailSize, this.trailSize, rtOpts);
    this.trailRT_B = new THREE.WebGLRenderTarget(this.trailSize, this.trailSize, rtOpts);
    this.trailReadRT = this.trailRT_A;
    this.trailWriteRT = this.trailRT_B;

    this.sceneFBO = new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: rtType,
      depthBuffer: true,
      stencilBuffer: false,
    });

    this.fallbackFrostTex = createFallbackTexture(190, 220, 215);
    this.fallbackNormalTex = createFallbackTexture(128, 128, 255);
    this.fallbackMatcapTex = createFallbackTexture(24, 108, 82);

    // Trail ping-pong pass
    this.trailMat = new THREE.ShaderMaterial({
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tPrev: { value: this.trailReadRT.texture },
        uPointer: { value: new THREE.Vector2(0.5, 0.5) },
        uPrevPointer: { value: new THREE.Vector2(0.5, 0.5) },
        uPointerActive: { value: 0 },
        uBrushRadius: { value: 0.085 },
        uAspect: { value: width / Math.max(height, 1) },
        uDecay: { value: 0.9978 },
        uTime: { value: 0 },
        uSeed: { value: 1 },
        uTapImpact: { value: 0 },
        uTapOrigin: { value: new THREE.Vector2(0.5, 0.5) },
      },
      vertexShader: fullscreenVert,
      fragmentShader: trailFrag,
    });
    const trailQuad = new THREE.Mesh(this.quadGeo, this.trailMat);
    trailQuad.frustumCulled = false;
    this.trailScene.add(trailQuad);

    // Frost composite pass
    this.frostMat = new THREE.ShaderMaterial({
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tFrost: { value: this.fallbackFrostTex },
        tFrostNormal: { value: this.fallbackNormalTex },
        tTrail: { value: this.trailReadRT.texture },
        tScene: { value: this.sceneFBO.texture },
        uRevealProgress: { value: 0 },
        uShatterProgress: { value: 0 },
        uRimTint: { value: new THREE.Color('#1FB885') },
        uAspect: { value: width / Math.max(height, 1) },
        uTime: { value: 0 },
      },
      vertexShader: fullscreenVert,
      fragmentShader: frostFrag,
    });
    const frostQuad = new THREE.Mesh(this.quadGeo, this.frostMat);
    frostQuad.frustumCulled = false;
    this.frostScene.add(frostQuad);

    // Inner obsidian-mineral radial void backdrop (#060D0B -> #120307)
    this.innerScene.background = new THREE.Color('#060D0B');
    this.backdropMat = new THREE.ShaderMaterial({
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uCrimsonShift: { value: 0 },
      },
      vertexShader: fullscreenVert,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform float uCrimsonShift;
        varying vec2 vUv;
        void main() {
          vec2 d = (vUv - 0.5) * vec2(1.4, 1.0);
          float r = length(d);
          float glow = exp(-r * r * 3.6);
          float pulse = 0.93 + 0.07 * sin(uTime * 1.4);
          vec3 voidCol = mix(vec3(0.012, 0.026, 0.022), vec3(0.045, 0.008, 0.016), uCrimsonShift);
          vec3 emeraldAura = vec3(0.025, 0.14, 0.105);
          vec3 crimsonAura = vec3(0.24, 0.028, 0.078);
          vec3 auraCol = mix(emeraldAura, crimsonAura, uCrimsonShift) * glow * pulse;
          gl_FragColor = vec4(voidCol + auraCol, 1.0);
        }
      `,
    });
    const backdropQuad = new THREE.Mesh(this.quadGeo, this.backdropMat);
    backdropQuad.frustumCulled = false;
    backdropQuad.renderOrder = -10;
    this.innerScene.add(backdropQuad);

    // Monolith MatCap + Fresnel Rim + Liquid-Mercury Cyborg X-Ray Lens
    this.monolithMat = new THREE.ShaderMaterial({
      toneMapped: false,
      uniforms: {
        tMatcap: { value: this.fallbackMatcapTex },
        tNoiseLut: xrayUniforms.tNoiseLut,
        uRimColor: { value: new THREE.Color('#1FB885') },
        uRimPower: { value: 2.4 },
        uRimIntensity: { value: 1.85 },
        uTime: xrayUniforms.uTime,
        uLensNdc: xrayUniforms.uLensNdc,
        uLensRadius: xrayUniforms.uLensRadius,
        uResolution: xrayUniforms.uResolution,
        uAspect: xrayUniforms.uAspect,
      },
      vertexShader: matcapRimVert,
      fragmentShader: matcapRimFrag,
    });

    this.shatterShardMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#13221D'),
      metalness: 0.88,
      roughness: 0.14,
      envMapIntensity: 1.5,
      emissive: new THREE.Color('#1FB885'),
      emissiveIntensity: 0.38,
      side: THREE.DoubleSide,
    });

    const innerHemi = new THREE.HemisphereLight(0xa8e8d4, 0x050d0a, 0.42);
    this.innerRimLight = new THREE.DirectionalLight(0x1fb885, 1.65);
    this.innerRimLight.position.set(2.4, 2.2, -3.0);
    const frontFill = new THREE.DirectionalLight(0xf3efe6, 0.9);
    frontFill.position.set(-2.2, 2.6, 3.6);
    this.innerScene.add(innerHemi, this.innerRimLight, frontFill);

    this.buildFallbackMonolith();
    this.innerScene.add(this.monolithRoot);

    this.shatterGroup.visible = false;
    this.innerScene.add(this.shatterGroup);

    // Subtle mineral emerald floating motes
    const moteCount = 88;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 6.5;
      motePos[i * 3 + 1] = (Math.random() - 0.5) * 4.5;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 3.5 - 0.5;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: new THREE.Color('#1FB885'),
      size: 0.034,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const motes = new THREE.Points(this.dustGeo, this.dustMat);
    this.innerScene.add(motes);

    this.innerCam.position.set(0, 0.08, 4.55);
    this.seedCpuGrid();
  }

  private buildFallbackMonolith(): void {
    const group = new THREE.Group();
    const coreGeo = new THREE.IcosahedronGeometry(0.95, 2);
    coreGeo.scale(0.68, 1.38, 0.68);
    group.add(new THREE.Mesh(coreGeo, this.monolithMat));
    this.fallbackMonolithGroup = group;
    this.monolithRoot.add(group);
  }

  private seedCpuGrid(): void {
    const n = this.gridRes;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const u = (x + 0.5) / n - 0.5;
        const v = (y + 0.5) / n - 0.5;
        const r = Math.hypot(u * 1.4, v);
        if (Math.abs(r - 0.195) < 0.035) {
          this.meltGrid[y * n + x] = 0.12;
        }
      }
    }
  }

  private updateCpuMeltGrid(
    u: number,
    v: number,
    prevU: number,
    prevV: number,
    active: boolean,
    radius: number,
    aspect: number,
    decay: number
  ): void {
    const n = this.gridRes;
    const ax = (prevU - 0.5) * aspect;
    const ay = prevV - 0.5;
    const bx = (u - 0.5) * aspect;
    const by = v - 0.5;
    const bax = bx - ax;
    const bay = by - ay;
    const baLenSq = Math.max(bax * bax + bay * bay, 1e-6);

    let meltedCells = 0;
    for (let gy = 0; gy < n; gy++) {
      const py = (gy + 0.5) / n - 0.5;
      for (let gx = 0; gx < n; gx++) {
        const idx = gy * n + gx;
        let val = this.meltGrid[idx] * decay;

        const px = ((gx + 0.5) / n - 0.5) * aspect;
        const rCenter = Math.hypot(px, py);
        if (Math.abs(rCenter - 0.195) < 0.03) {
          val = Math.max(val, 0.12);
        }

        if (active) {
          const pax = px - ax;
          const pay = py - ay;
          const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / baLenSq));
          const dist = Math.hypot(pax - bax * h, pay - bay * h);
          if (dist < radius) {
            const stamp = 1.0 - dist / radius;
            val = Math.max(val, Math.min(1, stamp * 1.6));
          }
        }

        this.meltGrid[idx] = val;
        if (val > 0.35) meltedCells++;
      }
    }

    this.meltRatio = Math.min(1, meltedCells / (n * n * 0.42));
  }

  public attachAssets(vault: AssetVault): void {
    if (vault.envMaps.warehouse) {
      this.innerScene.environment = vault.envMaps.warehouse;
      this.innerScene.environmentIntensity = 0.65;
    }
    if (vault.textures.frost) {
      this.frostMat.uniforms.tFrost.value = vault.textures.frost;
    }
    if (vault.textures.frostNormal) {
      this.frostMat.uniforms.tFrostNormal.value = vault.textures.frostNormal;
    }
    if (vault.textures.matcapEmerald) {
      this.monolithMat.uniforms.tMatcap.value = vault.textures.matcapEmerald;
    }

    if (vault.models.loaderHandMonolith && !this.handRig) {
      this.handRig = new HandRigController(vault.models.loaderHandMonolith, this.monolithMat, 2.7);
      if (this.fallbackMonolithGroup) {
        this.monolithRoot.remove(this.fallbackMonolithGroup);
        this.fallbackMonolithGroup.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
        });
        this.fallbackMonolithGroup = null;
      }
      this.monolithRoot.add(this.handRig.root);
    }

    if (vault.models.shatterShards && !this.loadedShatterClone) {
      const clone = vault.models.shatterShards.clone();
      this.shatterShards.length = 0;
      let idx = 0;
      clone.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.material = this.shatterShardMat;
          const basePos = mesh.position.clone();
          const dir = basePos.clone();
          if (dir.lengthSq() < 0.001) {
            dir.set(Math.cos(idx * 1.9), Math.sin(idx * 2.7), 0.3);
          }
          dir.z += 0.25;
          dir.normalize();
          this.shatterShards.push({
            mesh,
            basePos,
            baseRot: mesh.rotation.clone(),
            baseScale: mesh.scale.clone(),
            impulse: dir,
            spin: new THREE.Vector3(
              Math.sin(idx * 1.4) * 3.4,
              Math.cos(idx * 2.1) * 3.6,
              Math.sin(idx * 2.9) * 2.5
            ),
          });
          idx++;
        }
      });
      this.loadedShatterClone = clone;
      this.shatterGroup.add(clone);
    }
  }

  public precompile(renderer: THREE.WebGLRenderer): void {
    renderer.compile(this.trailScene, this.orthoCam);
    renderer.compile(this.innerScene, this.innerCam);
    renderer.compile(this.frostScene, this.orthoCam);
  }

  public resize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.sceneFBO.setSize(w, h);
    const aspect = w / h;
    this.innerCam.aspect = aspect;
    this.innerCam.updateProjectionMatrix();
    this.trailMat.uniforms.uAspect.value = aspect;
    this.frostMat.uniforms.uAspect.value = aspect;
  }

  public consumeAutoAdvanceTarget(): number | null {
    const val = this.pendingAdvanceTarget;
    this.pendingAdvanceTarget = null;
    return val;
  }

  public setHandPoseOverride(pose: HandPoseId | null): void {
    this.poseOverride = pose;
  }

  public getActivePoseName(): string {
    return this.poseOverride ?? this.handRig?.getCurrentPoseSummary() ?? this.activePoseName;
  }

  public raycastHand(pointerNdcX: number, pointerNdcY: number): boolean {
    if (this.handRig) {
      this.handRig.updateSkeletonMatrices();
    } else {
      this.monolithRoot.updateMatrixWorld(true);
    }
    this.pointerVec2.set(pointerNdcX, pointerNdcY);
    this.raycaster.setFromCamera(this.pointerVec2, this.innerCam);
    const hits = this.raycaster.intersectObject(this.monolithRoot, true);
    return hits.length > 0;
  }

  public render(
    renderer: THREE.WebGLRenderer,
    outputTarget: THREE.WebGLRenderTarget,
    progress: number,
    elapsed: number,
    dt: number,
    pointerNdcX: number,
    pointerNdcY: number,
    pointerUvX: number,
    pointerUvY: number,
    prevPointerUvX: number,
    prevPointerUvY: number,
    pointerActive: boolean,
    pointerDown: boolean
  ): void {
    const aspect = this.innerCam.aspect;
    const brushRadius = pointerDown ? 0.115 : 0.084;
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    const decay = Math.exp(-0.16 * safeDt);

    // Reset one-shot shatter state if user scrubs back into early frost gate
    if (progress < 0.05 && this.meltRatio < 0.55) {
      this.shatterTriggered = false;
      this.shatterTimer = 0;
      this.autoAdvanceConsumed = false;
    }

    // 1. Seed both trail targets on frame 0
    if (!this.trailSeeded) {
      this.trailMat.uniforms.uSeed.value = 1;
      this.trailMat.uniforms.uPointerActive.value = 0;
      this.trailMat.uniforms.uTapImpact.value = 0;
      this.trailMat.uniforms.uDecay.value = 1;
      this.trailMat.uniforms.tPrev.value = this.trailReadRT.texture;
      renderer.setRenderTarget(this.trailWriteRT);
      renderer.render(this.trailScene, this.orthoCam);
      this.swapTrailTargets();

      this.trailMat.uniforms.tPrev.value = this.trailReadRT.texture;
      renderer.setRenderTarget(this.trailWriteRT);
      renderer.render(this.trailScene, this.orthoCam);
      this.swapTrailTargets();

      this.trailSeeded = true;
    }

    // 2. Cursor pause detection -> double-tap radial hairline crystal cracks
    if (this.doubleTapCooldown > 0) {
      this.doubleTapCooldown = Math.max(0, this.doubleTapCooldown - safeDt);
    }

    const moveDelta = Math.hypot(pointerUvX - this.pauseAnchorUvX, pointerUvY - this.pauseAnchorUvY);
    if (moveDelta >= 0.01) {
      this.pauseAnchorUvX = pointerUvX;
      this.pauseAnchorUvY = pointerUvY;
      this.pauseElapsed = 0;
    } else if (progress < 0.132 && !this.shatterTriggered) {
      this.pauseElapsed += safeDt;
      if (this.pauseElapsed >= 1.2 && !this.doubleTapActive && this.doubleTapCooldown <= 0) {
        this.doubleTapActive = true;
        this.doubleTapTimer = 0;
        this.tapImpact1Fired = false;
        this.tapImpact2Fired = false;
        this.tapOriginX = pointerUvX;
        this.tapOriginY = pointerUvY;
      }
    }

    let tapAnimPulse = 0;
    let tapImpactStamp = 0;
    if (this.doubleTapActive) {
      this.doubleTapTimer += safeDt;
      if (this.doubleTapTimer < 0.2) {
        tapAnimPulse = Math.sin((this.doubleTapTimer / 0.2) * Math.PI);
        if (!this.tapImpact1Fired && this.doubleTapTimer >= 0.085) {
          this.tapImpact1Fired = true;
          tapImpactStamp = 0.82;
        }
      } else if (this.doubleTapTimer >= 0.26 && this.doubleTapTimer < 0.48) {
        tapAnimPulse = Math.sin(((this.doubleTapTimer - 0.26) / 0.22) * Math.PI);
        if (!this.tapImpact2Fired && this.doubleTapTimer >= 0.355) {
          this.tapImpact2Fired = true;
          tapImpactStamp = 1.0;
        }
      } else if (this.doubleTapTimer >= 0.56) {
        this.doubleTapActive = false;
        this.doubleTapCooldown = 3.2;
        this.pauseElapsed = 0;
      }
    }

    // 3. Ping-pong crystalline crack trail update
    this.trailMat.uniforms.tPrev.value = this.trailReadRT.texture;
    (this.trailMat.uniforms.uPointer.value as THREE.Vector2).set(pointerUvX, pointerUvY);
    (this.trailMat.uniforms.uPrevPointer.value as THREE.Vector2).set(prevPointerUvX, prevPointerUvY);
    this.trailMat.uniforms.uPointerActive.value = pointerActive ? 1 : 0;
    this.trailMat.uniforms.uBrushRadius.value = brushRadius;
    this.trailMat.uniforms.uDecay.value = decay;
    this.trailMat.uniforms.uTime.value = elapsed;
    this.trailMat.uniforms.uSeed.value = 1;
    this.trailMat.uniforms.uTapImpact.value = tapImpactStamp;
    (this.trailMat.uniforms.uTapOrigin.value as THREE.Vector2).set(this.tapOriginX, this.tapOriginY);

    renderer.setRenderTarget(this.trailWriteRT);
    renderer.render(this.trailScene, this.orthoCam);
    this.swapTrailTargets();

    this.updateCpuMeltGrid(
      pointerUvX,
      pointerUvY,
      prevPointerUvX,
      prevPointerUvY,
      pointerActive,
      brushRadius,
      aspect,
      decay
    );

    // 4. Trigger one-shot physical frost shatter when meltRatio >= 0.85
    if (this.meltRatio >= 0.85 && !this.shatterTriggered && progress < 0.145) {
      this.shatterTriggered = true;
      this.shatterTimer = 0;
    }

    let timerPullback = 0;
    let timerThrust = 0;
    let timerBurst = 0;
    if (this.shatterTriggered) {
      this.shatterTimer += safeDt;
      if (this.shatterTimer < 0.2) {
        timerPullback = smoothstep(0, 0.2, this.shatterTimer);
      } else {
        const thrustT = smoothstep(0.2, 0.44, this.shatterTimer);
        timerPullback = 1 - thrustT;
        timerThrust = thrustT;
        timerBurst = thrustT;
      }
      if (this.shatterTimer >= 0.34 && !this.autoAdvanceConsumed && progress < 0.152) {
        this.autoAdvanceConsumed = true;
        this.pendingAdvanceTarget = 0.168;
      }
    }

    // Scroll-driven punch choreography across 0.135 -> 0.16
    const scrollPullback = smoothstep(0.128, 0.142, progress) * (1 - smoothstep(0.142, 0.156, progress));
    const scrollThrust = smoothstep(0.142, 0.16, progress);
    const punchPullback = Math.max(scrollPullback, timerPullback);
    const punchThrust = Math.max(scrollThrust, timerThrust);
    const shatterBurstT = Math.max(smoothstep(0.143, 0.16, progress), timerBurst);

    // 5. Stage 1 -> 2 Emerald-to-Crimson color convergence across 0.115 -> 0.158
    const crimsonShift = Math.max(
      smoothstep(0.115, 0.158, progress),
      smoothstep(0.1, 0.85, shatterBurstT)
    );
    this.backdropMat.uniforms.uTime.value = elapsed;
    this.backdropMat.uniforms.uCrimsonShift.value = crimsonShift;
    (this.innerScene.background as THREE.Color).lerpColors(
      this.colVoidBg,
      this.colCrimsonBg,
      crimsonShift
    );
    (this.monolithMat.uniforms.uRimColor.value as THREE.Color).lerpColors(
      this.colEmerald,
      this.colCrimsonRim,
      crimsonShift
    );
    (this.frostMat.uniforms.uRimTint.value as THREE.Color).lerpColors(
      this.colEmerald,
      this.colCrimsonRim,
      crimsonShift
    );
    this.innerRimLight.color.lerpColors(this.colEmerald, this.colCrimsonRim, crimsonShift);
    this.dustMat.color.lerpColors(this.colEmerald, this.colCrimsonRim, crimsonShift);

    this.shatterShardMat.color.lerpColors(this.colShardEmerald, this.colShardCrimson, crimsonShift);
    this.shatterShardMat.emissive.lerpColors(
      this.colShardEmitEmerald,
      this.colShardEmitCrimson,
      crimsonShift
    );
    this.shatterShardMat.emissiveIntensity = 0.38 + crimsonShift * 0.04;

    // 6. 17-bone cursor-tracking hand & fist punch choreography
    const localT = Math.max(0, Math.min(1, progress / 0.16));
    if (this.handRig) {
      const trackWeight = (1 - smoothstep(0.11, 0.14, progress)) * (1 - Math.min(1, punchPullback + punchThrust));
      this.handRig.setCursorPress(pointerNdcX, pointerNdcY, safeDt, tapAnimPulse, trackWeight);

      if (this.poseOverride) {
        this.handRig.applyBlendedPose(this.poseOverride, this.poseOverride, 0, elapsed, 0, 0.55);
      } else if (this.shatterTriggered && this.shatterTimer > 0.04) {
        const clench = smoothstep(0.02, 0.2, this.shatterTimer);
        this.handRig.applyBlendedPose('REACHING', 'CLENCH_FIST', clench, elapsed, 0, 0.6);
      } else if (progress < 0.085) {
        const releaseT = Math.min(1, smoothstep(0.015, 0.085, progress) + this.meltRatio * 0.35);
        this.handRig.applyBlendedPose('GLASS_PRESS', 'REACHING', releaseT, elapsed, 0, 0.9);
      } else if (progress < 0.125) {
        const reachHold = smoothstep(0.085, 0.125, progress);
        this.handRig.applyBlendedPose('REACHING', 'CLENCH_FIST', reachHold * 0.25, elapsed, 0, 1.0);
      } else {
        const clenchT = smoothstep(0.125, 0.155, progress);
        this.handRig.applyBlendedPose('REACHING', 'CLENCH_FIST', 0.25 + clenchT * 0.75, elapsed, 0, 0.55);
      }
      this.activePoseName = this.handRig.getCurrentPoseSummary();
    }

    this.monolithRoot.position.y = -0.16 + Math.sin(elapsed * 1.1) * 0.04;
    this.monolithRoot.position.z = -punchPullback * 0.36 + punchThrust * 0.88;
    this.monolithRoot.rotation.y = Math.sin(elapsed * 0.36) * 0.18 + pointerNdcX * 0.14;
    this.monolithRoot.rotation.x = Math.sin(elapsed * 0.52) * 0.04 - pointerNdcY * 0.08;

    // 7. Radial shatter burst of 42 shatter_shards.glb pieces
    this.shatterGroup.visible = shatterBurstT > 0.005 && this.shatterShards.length > 0;
    if (this.shatterGroup.visible) {
      const burstEase = 1 - Math.pow(1 - shatterBurstT, 2.3);
      for (let i = 0; i < this.shatterShards.length; i++) {
        const s = this.shatterShards[i];
        s.mesh.position.set(
          s.basePos.x * 0.35 + s.impulse.x * burstEase * 3.4,
          s.basePos.y * 0.35 + s.impulse.y * burstEase * 2.5,
          0.95 + s.basePos.z * 0.25 + s.impulse.z * burstEase * 2.1
        );
        s.mesh.rotation.set(
          s.baseRot.x + s.spin.x * burstEase,
          s.baseRot.y + s.spin.y * burstEase,
          s.baseRot.z + s.spin.z * burstEase
        );
        s.mesh.scale.copy(s.baseScale).multiplyScalar(0.68);
      }
    }

    // Pure 1-axis forward Z-push
    this.innerCam.position.z = 4.55 - localT * 2.0;
    this.innerCam.position.x = pointerNdcX * 0.14;
    this.innerCam.position.y = 0.04 + pointerNdcY * 0.09;
    this.innerCam.lookAt(0, 0.02, 0);

    renderer.setRenderTarget(this.sceneFBO);
    renderer.clear();
    renderer.render(this.innerScene, this.innerCam);

    // 8. Composite crystalline frost sheet + trail melt + shatter fracture -> outputTarget
    const scrollReveal = smoothstep(0.03, 0.145, progress);
    const meltBonus = this.meltRatio > 0.42 ? (this.meltRatio - 0.42) * 0.45 : 0;
    this.frostMat.uniforms.tTrail.value = this.trailReadRT.texture;
    this.frostMat.uniforms.tScene.value = this.sceneFBO.texture;
    this.frostMat.uniforms.uRevealProgress.value = Math.min(
      1,
      scrollReveal + meltBonus + shatterBurstT * 0.85
    );
    this.frostMat.uniforms.uShatterProgress.value = shatterBurstT;
    this.frostMat.uniforms.uTime.value = elapsed;

    renderer.setRenderTarget(outputTarget);
    renderer.clear();
    renderer.render(this.frostScene, this.orthoCam);
  }

  private swapTrailTargets(): void {
    const tmp = this.trailReadRT;
    this.trailReadRT = this.trailWriteRT;
    this.trailWriteRT = tmp;
  }

  public dispose(): void {
    this.trailRT_A.dispose();
    this.trailRT_B.dispose();
    this.sceneFBO.dispose();
    this.quadGeo.dispose();
    this.trailMat.dispose();
    this.frostMat.dispose();
    this.backdropMat.dispose();
    this.monolithMat.dispose();
    this.shatterShardMat.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.fallbackFrostTex.dispose();
    this.fallbackNormalTex.dispose();
    this.fallbackMatcapTex.dispose();
    if (this.fallbackMonolithGroup) {
      this.fallbackMonolithGroup.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    }
  }
}
