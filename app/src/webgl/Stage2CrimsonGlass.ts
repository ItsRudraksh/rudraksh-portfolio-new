import * as THREE from 'three';
import fullscreenVert from '../shaders/fullscreen.vert.glsl';
import curtainFrag from '../shaders/curtain.frag.glsl';
import matcapRimVert from '../shaders/matcapRim.vert.glsl';
import matcapRimFrag from '../shaders/matcapRim.frag.glsl';
import refractionFrag from '../shaders/refraction.frag.glsl';
import type { HandPoseId } from '../timeline/masterTimeline';
import type { AssetVault } from './AssetVault';
import { HandRigController } from './HandRigController';
import { applyHandXRayToStandardMaterial, type XRaySharedUniforms } from './HandXRayMaterial';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createFallbackMatcap(): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([195, 205, 215, 255]), 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

interface BurstShardState {
  mesh: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  baseScale: THREE.Vector3;
  impulse: THREE.Vector3;
  spin: THREE.Vector3;
}

interface FloatingGlassShardEntry {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  phase: number;
  upSpeed: number;
  offset: THREE.Vector3;
  vel: THREE.Vector3;
  angOffset: THREE.Vector3;
  angVel: THREE.Vector3;
  flickCooldown: number;
}

/**
 * Stage 2 — The Fracture (t: 0.16 -> 0.36)
 * Match-cut from Stage 1's CLENCH_FIST: 42 crimson-obsidian shatter shards explode radially
 * from the fist while the 17-bone hand relaxes into WEIGHTLESS_FALL with scroll-velocity
 * finger trailing. Real Beer-Lambert refractive glass prisms stream upward with cursor-flick
 * damped spring physics.
 */
export class Stage2CrimsonGlass {
  private sceneFBO: THREE.WebGLRenderTarget;

  private readonly bgScene = new THREE.Scene();
  private readonly glassScene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 50);
  private readonly orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadGeo = new THREE.PlaneGeometry(2, 2);

  private readonly curtainMat: THREE.ShaderMaterial;
  private readonly blitMat: THREE.ShaderMaterial;
  private readonly silhouetteMat: THREE.ShaderMaterial;
  private readonly bustPbrMat: THREE.MeshStandardMaterial;
  private readonly burstShardMat: THREE.MeshStandardMaterial;
  private readonly refractionMat: THREE.ShaderMaterial;

  private readonly silhouetteGroup = new THREE.Group();
  private readonly burstGroup = new THREE.Group();
  private readonly burstShards: BurstShardState[] = [];
  private readonly shardCluster = new THREE.Group();
  private readonly shardEntries: FloatingGlassShardEntry[] = [];

  private fallbackSilhouette: THREE.Group | null = null;
  private fallbackShards: THREE.Group | null = null;
  private handRig: HandRigController | null = null;
  private loadedShardsClone: THREE.Group | null = null;
  private loadedBurstClone: THREE.Group | null = null;
  private readonly clonedShardGeos: THREE.BufferGeometry[] = [];

  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.ShaderMaterial;
  private readonly fallbackMatcapTex: THREE.DataTexture;

  private readonly scratchCenter = new THREE.Vector3();
  private readonly scratchWorldPos = new THREE.Vector3();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerVec2 = new THREE.Vector2();

  private smoothParallaxX = 0;
  private smoothParallaxY = 0;
  private prevPointerNdcX = 0;
  private prevPointerNdcY = 0;
  private hasPrevPointer = false;
  private poseOverride: HandPoseId | null = null;
  private activePoseName = 'CLENCH_FIST';

  constructor(
    rtType: THREE.TextureDataType,
    width: number,
    height: number,
    xrayUniforms: XRaySharedUniforms
  ) {
    const fboW = Math.max(1, width);
    const fboH = Math.max(1, height);

    this.sceneFBO = new THREE.WebGLRenderTarget(fboW, fboH, {
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: rtType,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: true,
    });

    this.fallbackMatcapTex = createFallbackMatcap();

    // 1. Deep crimson-obsidian velvet backdrop (#1C040A -> #0D0205)
    this.bgScene.background = new THREE.Color('#0D0205');
    this.curtainMat = new THREE.ShaderMaterial({
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uHighlightColor: { value: new THREE.Color('#3B0714') },
        uShadowColor: { value: new THREE.Color('#0D0205') },
        uTime: { value: 0 },
        uPointer: { value: new THREE.Vector2(0, 0) },
      },
      vertexShader: fullscreenVert,
      fragmentShader: curtainFrag,
    });
    const curtainQuad = new THREE.Mesh(this.quadGeo, this.curtainMat);
    curtainQuad.frustumCulled = false;
    curtainQuad.renderOrder = -10;
    this.bgScene.add(curtainQuad);

    // 2. Sculptural 3-point crimson/ivory lighting on protagonist hand
    const studioHemi = new THREE.HemisphereLight(0xf3efe6, 0x1c040a, 0.45);
    const keyLight = new THREE.DirectionalLight(0xf3efe6, 2.35);
    keyLight.position.set(-3.2, 3.6, 4.4);
    const crimsonRimLight = new THREE.DirectionalLight(0xe04868, 3.2);
    crimsonRimLight.position.set(3.8, 1.6, -3.2);
    const subtleKicker = new THREE.DirectionalLight(0x88304c, 0.72);
    subtleKicker.position.set(-2.8, -1.8, -2.5);
    this.bgScene.add(studioHemi, keyLight, crimsonRimLight, subtleKicker);

    this.silhouetteMat = new THREE.ShaderMaterial({
      toneMapped: false,
      uniforms: {
        tMatcap: { value: this.fallbackMatcapTex },
        tNoiseLut: xrayUniforms.tNoiseLut,
        uRimColor: { value: new THREE.Color('#E04868') },
        uRimPower: { value: 2.35 },
        uRimIntensity: { value: 1.3 },
        uTime: xrayUniforms.uTime,
        uLensNdc: xrayUniforms.uLensNdc,
        uLensRadius: xrayUniforms.uLensRadius,
        uResolution: xrayUniforms.uResolution,
        uAspect: xrayUniforms.uAspect,
      },
      vertexShader: matcapRimVert,
      fragmentShader: matcapRimFrag,
    });

    this.bustPbrMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#241218'),
      metalness: 0.28,
      roughness: 0.2,
      envMapIntensity: 1.45,
      emissive: new THREE.Color('#350612'),
      emissiveIntensity: 0.22,
    });
    applyHandXRayToStandardMaterial(this.bustPbrMat, xrayUniforms);

    // Crimson-obsidian burst shards so Stage 1->2 seam has zero emerald clash
    this.burstShardMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#16060B'),
      metalness: 0.88,
      roughness: 0.14,
      envMapIntensity: 1.5,
      emissive: new THREE.Color('#5C0B22'),
      emissiveIntensity: 0.42,
      side: THREE.DoubleSide,
    });

    this.buildFallbackSilhouette();
    this.silhouetteGroup.position.set(0, -0.1, -0.45);
    this.bgScene.add(this.silhouetteGroup);
    this.bgScene.add(this.burstGroup);

    // Dust motes rising upward to reinforce weightless fall
    const dustCount = 72;
    const dustPos = new Float32Array(dustCount * 3);
    const dustPhase = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 7.2;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 5.2;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 3.0;
      dustPhase[i] = Math.random() * Math.PI * 2;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhase, 1));
    this.dustMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        void main() {
          vec3 p = position;
          p.y = mod(p.y + 2.6 + uTime * 0.45, 5.2) - 2.6;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float pulse = 0.75 + 0.25 * sin(uTime * 1.8 + aPhase);
          gl_PointSize = (16.0 * pulse) / max(-mv.z, 0.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r2 = dot(d, d);
          if (r2 > 0.25) discard;
          float a = exp(-r2 * 16.0) * 0.5;
          gl_FragColor = vec4(vec3(0.95, 0.52, 0.58) * a, a);
        }
      `,
    });
    this.bgScene.add(new THREE.Points(this.dustGeo, this.dustMat));

    // 3. Blit pass to copy sceneFBO cleanly before foreground glass prisms
    this.blitMat = new THREE.ShaderMaterial({
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: this.sceneFBO.texture },
      },
      vertexShader: fullscreenVert,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D tScene;
        varying vec2 vUv;
        void main() {
          gl_FragColor = vec4(textureLod(tScene, vUv, 0.0).rgb, 1.0);
        }
      `,
    });
    const blitQuad = new THREE.Mesh(this.quadGeo, this.blitMat);
    blitQuad.frustumCulled = false;
    blitQuad.renderOrder = -10;
    this.glassScene.add(blitQuad);

    // 4. Foreground Beer-Lambert refractive glass shards streaming upward
    this.refractionMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: {
        tScene: { value: this.sceneFBO.texture },
        uResolution: { value: new THREE.Vector2(fboW, fboH) },
        uChromaticAberration: { value: 0.42 },
        uRoughness: { value: 0.14 },
        uTime: { value: 0 },
      },
      vertexShader: matcapRimVert,
      fragmentShader: refractionFrag,
    });

    this.buildFallbackShards();
    this.glassScene.add(this.shardCluster);

    this.camera.position.set(0, 0.35, 4.9);
  }

  private buildFallbackSilhouette(): void {
    const group = new THREE.Group();
    const bodyGeo = new THREE.IcosahedronGeometry(0.88, 2);
    bodyGeo.scale(0.75, 1.45, 0.72);
    group.add(new THREE.Mesh(bodyGeo, this.bustPbrMat));
    this.fallbackSilhouette = group;
    this.silhouetteGroup.add(group);
  }

  private createShardEntry(mesh: THREE.Object3D, phase: number, upSpeed: number): FloatingGlassShardEntry {
    return {
      obj: mesh,
      basePos: mesh.position.clone(),
      baseRot: mesh.rotation.clone(),
      phase,
      upSpeed,
      offset: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      angOffset: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      flickCooldown: 0,
    };
  }

  private buildFallbackShards(): void {
    const group = new THREE.Group();
    const count = 16;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const radius = 1.65 + (i % 3) * 0.58;
      const geo = new THREE.ConeGeometry(0.24 + (i % 4) * 0.06, 0.95 + (i % 3) * 0.3, 3 + (i % 3));
      const mesh = new THREE.Mesh(geo, this.refractionMat);
      mesh.position.set(
        Math.cos(angle) * radius,
        (i / count - 0.5) * 4.4,
        0.5 + ((i % 5) - 2) * 0.42
      );
      mesh.rotation.set(i * 0.61, i * 0.94, i * 0.43);
      group.add(mesh);
      this.shardEntries.push(this.createShardEntry(mesh, i * 0.55, 0.9 + (i % 4) * 0.35));
    }
    this.fallbackShards = group;
    this.shardCluster.add(group);
  }

  public attachAssets(vault: AssetVault): void {
    if (vault.envMaps.studio) {
      this.bgScene.environment = vault.envMaps.studio;
      this.bgScene.environmentIntensity = 0.95;
      this.glassScene.environment = vault.envMaps.studio;
      this.glassScene.environmentIntensity = 0.85;
    }

    if (vault.textures.matcapChrome) {
      this.silhouetteMat.uniforms.tMatcap.value = vault.textures.matcapChrome;
    }

    // 17-bone protagonist hand
    if (vault.models.loaderHandMonolith && !this.handRig) {
      this.handRig = new HandRigController(vault.models.loaderHandMonolith, this.bustPbrMat, 2.7);
      if (this.fallbackSilhouette) {
        this.silhouetteGroup.remove(this.fallbackSilhouette);
        this.fallbackSilhouette.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
        });
        this.fallbackSilhouette = null;
      }
      this.silhouetteGroup.add(this.handRig.root);
    }

    // 42 shatter shards for the entry fracture burst (t = 0.16 -> 0.22)
    if (vault.models.shatterShards && !this.loadedBurstClone) {
      const burstClone = vault.models.shatterShards.clone();
      this.burstShards.length = 0;
      let bIdx = 0;
      burstClone.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.material = this.burstShardMat;
          const basePos = mesh.position.clone();
          const dir = basePos.clone();
          if (dir.lengthSq() < 0.001) {
            dir.set(Math.cos(bIdx * 1.9), Math.sin(bIdx * 2.7), 0.25);
          }
          dir.normalize();
          this.burstShards.push({
            mesh,
            basePos,
            baseRot: mesh.rotation.clone(),
            baseScale: mesh.scale.clone(),
            impulse: dir,
            spin: new THREE.Vector3(
              Math.sin(bIdx * 1.4) * 3.2,
              Math.cos(bIdx * 2.1) * 3.4,
              Math.sin(bIdx * 2.9) * 2.4
            ),
          });
          bIdx++;
        }
      });
      this.loadedBurstClone = burstClone;
      this.burstGroup.add(burstClone);
    }

    // 16 refractive glass prisms streaming upward around perimeter
    if (vault.models.glassShards && !this.loadedShardsClone) {
      const clone = vault.models.glassShards.clone();
      this.shardEntries.length = 0;
      let idx = 0;
      clone.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          if (mesh.geometry) {
            const geo = mesh.geometry.clone();
            geo.computeBoundingBox();
            if (geo.boundingBox) {
              geo.boundingBox.getCenter(this.scratchCenter);
              geo.translate(-this.scratchCenter.x, -this.scratchCenter.y, -this.scratchCenter.z);
              const radialXY = Math.hypot(this.scratchCenter.x, this.scratchCenter.y);
              if (radialXY < 1.75) {
                const ang =
                  radialXY > 0.05
                    ? Math.atan2(this.scratchCenter.y, this.scratchCenter.x)
                    : idx * 2.1;
                const pushR = 1.85 + (idx % 3) * 0.24;
                this.scratchCenter.x = Math.cos(ang) * pushR;
                this.scratchCenter.y = Math.sin(ang) * pushR * 0.72;
              }
              mesh.position.add(this.scratchCenter);
            }
            mesh.geometry = geo;
            this.clonedShardGeos.push(geo);
          }
          mesh.material = this.refractionMat;
          this.shardEntries.push(this.createShardEntry(mesh, idx * 0.47, 0.85 + (idx % 4) * 0.32));
          idx++;
        }
      });
      if (this.fallbackShards) {
        this.shardCluster.remove(this.fallbackShards);
        this.fallbackShards.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
        });
        this.fallbackShards = null;
      }
      this.loadedShardsClone = clone;
      this.shardCluster.add(clone);
    }
  }

  public precompile(renderer: THREE.WebGLRenderer): void {
    renderer.compile(this.bgScene, this.camera);
    renderer.compile(this.glassScene, this.camera);
  }

  public resize(width: number, height: number): void {
    const fboW = Math.max(1, Math.floor(width));
    const fboH = Math.max(1, Math.floor(height));
    this.sceneFBO.setSize(fboW, fboH);
    this.camera.aspect = fboW / fboH;
    this.camera.updateProjectionMatrix();
    (this.refractionMat.uniforms.uResolution.value as THREE.Vector2).set(fboW, fboH);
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
      this.silhouetteGroup.updateMatrixWorld(true);
    }
    this.pointerVec2.set(pointerNdcX, pointerNdcY);
    this.raycaster.setFromCamera(this.pointerVec2, this.camera);
    const hits = this.raycaster.intersectObject(this.silhouetteGroup, true);
    return hits.length > 0;
  }

  public render(
    renderer: THREE.WebGLRenderer,
    outputTarget: THREE.WebGLRenderTarget,
    progress: number,
    velocity: number,
    elapsed: number,
    dt: number,
    pointerNdcX: number,
    pointerNdcY: number
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    const lerpFactor = 1 - Math.exp(-3.8 * safeDt);
    this.smoothParallaxX += (pointerNdcX - this.smoothParallaxX) * lerpFactor;
    this.smoothParallaxY += (pointerNdcY - this.smoothParallaxY) * lerpFactor;

    if (!this.hasPrevPointer) {
      this.prevPointerNdcX = pointerNdcX;
      this.prevPointerNdcY = pointerNdcY;
      this.hasPrevPointer = true;
    }
    const ptrDx = pointerNdcX - this.prevPointerNdcX;
    const ptrDy = pointerNdcY - this.prevPointerNdcY;
    this.prevPointerNdcX = pointerNdcX;
    this.prevPointerNdcY = pointerNdcY;
    const ptrStepMag = Math.hypot(ptrDx, ptrDy);
    const ptrSpeed = Math.min(2.5, (ptrStepMag / safeDt) * 0.16);

    const localT = Math.max(0, Math.min(1, (progress - 0.16) / 0.2));
    const isPortrait = this.camera.aspect < 0.85;

    // 17-bone hand: CLENCH_FIST -> WEIGHTLESS_FALL with scroll-velocity finger lag
    if (this.handRig) {
      if (this.poseOverride) {
        this.handRig.applyBlendedPose(this.poseOverride, this.poseOverride, 0, elapsed, velocity, 0.55);
      } else {
        const relaxT = smoothstep(0.0, 0.34, localT);
        this.handRig.applyBlendedPose(
          'CLENCH_FIST',
          'WEIGHTLESS_FALL',
          relaxT,
          elapsed,
          velocity,
          0.95
        );
      }
      this.activePoseName = this.handRig.getCurrentPoseSummary();
    }

    // Animate radial shatter burst at entry (0.16 -> 0.23)
    const burstT = smoothstep(0.0, 0.36, localT);
    const burstVisible = localT < 0.42;
    this.burstGroup.visible = burstVisible;
    if (burstVisible) {
      const burstEase = 1 - Math.pow(1 - burstT, 2.5);
      const shrink = 1 - smoothstep(0.2, 0.4, localT);
      for (let i = 0; i < this.burstShards.length; i++) {
        const s = this.burstShards[i];
        s.mesh.position.set(
          s.basePos.x * 0.4 + s.impulse.x * burstEase * 3.8,
          s.basePos.y * 0.4 + s.impulse.y * burstEase * 2.8,
          s.basePos.z * 0.4 - 0.2 + s.impulse.z * burstEase * 2.2
        );
        s.mesh.rotation.set(
          s.baseRot.x + s.spin.x * burstEase,
          s.baseRot.y + s.spin.y * burstEase,
          s.baseRot.z + s.spin.z * burstEase
        );
        s.mesh.scale.copy(s.baseScale).multiplyScalar(Math.max(0.001, shrink * 0.72));
      }
    }

    this.curtainMat.uniforms.uTime.value = elapsed;
    (this.curtainMat.uniforms.uPointer.value as THREE.Vector2).set(
      this.smoothParallaxX,
      this.smoothParallaxY
    );
    this.silhouetteMat.uniforms.uTime.value = elapsed;
    this.dustMat.uniforms.uTime.value = elapsed;

    const baseHandY = isPortrait ? -0.25 : -0.1;
    this.silhouetteGroup.rotation.y = Math.sin(elapsed * 0.38) * 0.2 + this.smoothParallaxX * 0.24;
    this.silhouetteGroup.rotation.x = -this.smoothParallaxY * 0.12;
    this.silhouetteGroup.position.y = baseHandY + Math.sin(elapsed * 0.9) * 0.06;

    // Pure 1-axis downward Y-drop camera while keeping hand comfortably framed
    const dropY = 0.55 - localT * 1.25;
    this.camera.position.set(
      this.smoothParallaxX * 0.22,
      dropY + this.smoothParallaxY * 0.12,
      isPortrait ? 5.45 : 4.65
    );
    this.camera.lookAt(0, dropY * 0.15 + (isPortrait ? -0.08 : 0), -0.35);
    this.camera.updateMatrixWorld();

    // 1. Render background crimson velvet + sculpted hand + shatter burst into sceneFBO
    renderer.setRenderTarget(this.sceneFBO);
    renderer.clear();
    renderer.render(this.bgScene, this.camera);

    // 2. Foreground glass prisms stream upward + cursor-flick damped spring physics
    this.shardCluster.rotation.y = this.smoothParallaxX * 0.18 + elapsed * 0.04;
    this.shardCluster.rotation.x = -this.smoothParallaxY * 0.14;
    this.shardCluster.updateMatrixWorld(true);

    const sweepDirX = ptrStepMag > 1e-5 ? ptrDx / ptrStepMag : 0;
    const sweepDirY = ptrStepMag > 1e-5 ? ptrDy / ptrStepMag : 0;

    for (let i = 0; i < this.shardEntries.length; i++) {
      const entry = this.shardEntries[i];
      if (entry.flickCooldown > 0) {
        entry.flickCooldown = Math.max(0, entry.flickCooldown - safeDt);
      }

      const streamY =
        ((entry.basePos.y + localT * 3.4 * entry.upSpeed + elapsed * 0.25 + 3.2) % 6.4) - 3.2;
      entry.obj.position.set(entry.basePos.x, streamY, entry.basePos.z);

      // Project un-displaced streaming position to screen NDC for pointer flick check
      this.shardCluster.localToWorld(this.scratchWorldPos.copy(entry.obj.position));
      this.scratchWorldPos.project(this.camera);

      if (
        ptrSpeed > 0.12 &&
        entry.flickCooldown <= 0 &&
        this.scratchWorldPos.z >= -1 &&
        this.scratchWorldPos.z <= 1
      ) {
        const dxNdc = this.scratchWorldPos.x - pointerNdcX;
        const dyNdc = this.scratchWorldPos.y - pointerNdcY;
        const distNdc = Math.hypot(dxNdc, dyNdc);
        if (distNdc < 0.25) {
          const impulseScale = (1 - distNdc / 0.25) * Math.min(2.2, ptrSpeed * 2.4);
          const pushX = sweepDirX * 0.78 + (distNdc > 0.001 ? dxNdc / distNdc : 0) * 0.45;
          const pushY = sweepDirY * 0.78 + (distNdc > 0.001 ? dyNdc / distNdc : 0) * 0.45;
          entry.vel.x += pushX * impulseScale * 3.8;
          entry.vel.y += pushY * impulseScale * 3.4;
          entry.vel.z += (Math.sin(entry.phase) * 0.7 - 0.25) * impulseScale * 2.1;
          entry.angVel.set(
            pushY * impulseScale * 7.2,
            -pushX * impulseScale * 7.2,
            (pushX - pushY) * impulseScale * 5.4
          );
          entry.flickCooldown = 0.16;
        }
      }

      // Damped spring integration back to stream trajectory (zero allocations)
      entry.vel.addScaledVector(entry.offset, -22.0 * safeDt);
      entry.vel.multiplyScalar(Math.exp(-5.2 * safeDt));
      entry.offset.addScaledVector(entry.vel, safeDt);

      entry.angVel.addScaledVector(entry.angOffset, -18.0 * safeDt);
      entry.angVel.multiplyScalar(Math.exp(-4.6 * safeDt));
      entry.angOffset.addScaledVector(entry.angVel, safeDt);

      entry.obj.position.add(entry.offset);
      entry.obj.rotation.set(
        entry.baseRot.x + Math.sin(elapsed * 0.55 + entry.phase) * 0.16 + entry.angOffset.x,
        entry.baseRot.y + elapsed * 0.2 + entry.angOffset.y,
        entry.baseRot.z + Math.cos(elapsed * 0.45 + entry.phase) * 0.1 + entry.angOffset.z
      );
    }

    this.refractionMat.uniforms.tScene.value = this.sceneFBO.texture;
    this.refractionMat.uniforms.uTime.value = elapsed;
    this.refractionMat.uniforms.uChromaticAberration.value =
      0.42 + Math.min(0.45, Math.abs(velocity) * 0.6);

    renderer.setRenderTarget(outputTarget);
    renderer.clear();
    renderer.render(this.glassScene, this.camera);
  }

  public dispose(): void {
    this.sceneFBO.dispose();
    this.quadGeo.dispose();
    this.curtainMat.dispose();
    this.blitMat.dispose();
    this.silhouetteMat.dispose();
    this.bustPbrMat.dispose();
    this.burstShardMat.dispose();
    this.refractionMat.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.fallbackMatcapTex.dispose();
    if (this.fallbackSilhouette) {
      this.fallbackSilhouette.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    }
    if (this.fallbackShards) {
      this.fallbackShards.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    }
    for (const geo of this.clonedShardGeos) {
      geo.dispose();
    }
  }
}
