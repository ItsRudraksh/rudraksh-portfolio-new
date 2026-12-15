import * as THREE from 'three';
import fullscreenVert from '../shaders/fullscreen.vert.glsl';
import burnVert from '../shaders/burn.vert.glsl';
import burnFrag from '../shaders/burn.frag.glsl';
import type { HandPoseId } from '../timeline/masterTimeline';
import type { AssetVault } from './AssetVault';
import { createBlueprintTextures, type BlueprintTextureBundle } from './BlueprintTextures';
import { HandRigController } from './HandRigController';
import { applyHandXRayToStandardMaterial, type XRaySharedUniforms } from './HandXRayMaterial';

function createFallbackNoiseLut(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n1 = Math.floor((Math.sin(x * 0.28) * Math.cos(y * 0.28) * 0.5 + 0.5) * 255);
      const n2 = Math.floor((Math.sin(x * 0.65 + y * 0.41) * 0.5 + 0.5) * 255);
      data[idx] = n1;
      data[idx + 1] = n2;
      data[idx + 2] = Math.floor((n1 + n2) * 0.5);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

interface PlateSpec {
  pos: [number, number, number];
  rot: [number, number, number];
  scale: number;
  burnOffset: number;
  seed: number;
  texIndex: number;
}

// Tightly grouped middle-band orbital arc (x within [-1.85, 1.85]) leaving generous
// breathing room for top-left & bottom-right editorial typography across all viewports.
const PLATE_SPECS: PlateSpec[] = [
  { pos: [-1.42, 0.38, 0.22], rot: [0.12, 0.34, -0.10], scale: 0.68, burnOffset: -0.04, seed: 0.11, texIndex: 0 },
  { pos: [1.46, 0.44, 0.12], rot: [0.10, -0.36, 0.08], scale: 0.70, burnOffset: 0.02, seed: 0.27, texIndex: 1 },
  { pos: [-1.18, -0.22, 0.68], rot: [-0.10, 0.28, 0.10], scale: 0.64, burnOffset: 0.04, seed: 0.43, texIndex: 2 },
  { pos: [1.26, -0.20, 0.64], rot: [-0.12, -0.32, -0.10], scale: 0.66, burnOffset: -0.02, seed: 0.59, texIndex: 3 },
  { pos: [0.02, 0.62, -1.18], rot: [0.18, 0.04, -0.04], scale: 0.74, burnOffset: 0.01, seed: 0.71, texIndex: 4 },
  { pos: [-1.78, 0.10, -1.35], rot: [0.08, 0.44, 0.06], scale: 0.72, burnOffset: -0.05, seed: 0.83, texIndex: 5 },
  { pos: [1.78, 0.12, -1.42], rot: [0.08, -0.44, -0.06], scale: 0.74, burnOffset: 0.05, seed: 0.94, texIndex: 6 },
  { pos: [0.08, -0.44, -0.98], rot: [-0.18, -0.08, 0.04], scale: 0.68, burnOffset: -0.01, seed: 0.37, texIndex: 7 },
];

/**
 * Stage 3 — The Forge / Blueprint Burn (t: 0.36 -> 0.54)
 * Obsidian chamber where the 17-bone protagonist hand cradles 8 burning
 * architectural plates (with 3 live 15fps animated schematics) lit by molten
 * amber (#E8832A) and tier-gated GPU-instanced rising ember sparks.
 */
export class Stage3BlueprintBurn {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.1, 60);
  private readonly quadGeo = new THREE.PlaneGeometry(2, 2);
  private readonly plateGeo = new THREE.PlaneGeometry(1.85, 1.38, 16, 12);

  private readonly backdropMat: THREE.ShaderMaterial;
  private readonly fallbackNoiseLut: THREE.DataTexture;
  private readonly blueprintBundle: BlueprintTextureBundle;

  private readonly plateMeshes: THREE.Mesh[] = [];
  private readonly plateMaterials: THREE.ShaderMaterial[] = [];

  private readonly handGroup = new THREE.Group();
  private readonly handPbrMat: THREE.MeshStandardMaterial;
  private handRig: HandRigController | null = null;

  private readonly emberCount: number;
  private readonly emberGeo: THREE.InstancedBufferGeometry;
  private readonly emberMat: THREE.ShaderMaterial;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerVec2 = new THREE.Vector2();
  private poseOverride: HandPoseId | null = null;
  private activePoseName = 'OPEN_PALM_UP';

  public currentBurnProgress = 0.14;

  constructor(
    renderer: THREE.WebGLRenderer,
    tier: 0 | 1,
    xrayUniforms: XRaySharedUniforms
  ) {
    this.emberCount = tier === 0 ? 800 : 2500;
    this.scene.background = new THREE.Color('#060D0B');

    this.backdropMat = new THREE.ShaderMaterial({
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uBurnProgress: { value: 0.5 },
      },
      vertexShader: fullscreenVert,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform float uBurnProgress;
        varying vec2 vUv;
        void main() {
          vec2 d = (vUv - 0.5) * vec2(1.45, 1.0);
          float r = length(d);
          float emeraldAura = exp(-r * r * 3.4);
          float warmHaze = exp(-length((vUv - vec2(0.5, 0.28)) * vec2(1.0, 1.35)) * 2.5) * uBurnProgress;
          vec3 col = vec3(0.012, 0.024, 0.02)
                   + vec3(0.018, 0.12, 0.088) * emeraldAura
                   + vec3(0.26, 0.095, 0.022) * warmHaze * 0.55;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const backdropQuad = new THREE.Mesh(this.quadGeo, this.backdropMat);
    backdropQuad.frustumCulled = false;
    backdropQuad.renderOrder = -10;
    this.scene.add(backdropQuad);

    // Molten amber forge lighting for the cradling hand
    const forgeHemi = new THREE.HemisphereLight(0xf3efe6, 0x060d0b, 0.35);
    const amberKey = new THREE.PointLight(0xe8832a, 18.0, 14, 1.4);
    amberKey.position.set(0.0, 0.5, 2.2);
    const emeraldRim = new THREE.DirectionalLight(0x1fb885, 1.2);
    emeraldRim.position.set(-2.5, 1.5, -2.5);
    this.scene.add(forgeHemi, amberKey, emeraldRim);

    this.handPbrMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1B1D1B'),
      metalness: 0.32,
      roughness: 0.24,
      envMapIntensity: 1.35,
      emissive: new THREE.Color('#421B05'),
      emissiveIntensity: 0.32,
    });
    applyHandXRayToStandardMaterial(this.handPbrMat, xrayUniforms);

    this.handGroup.position.set(0, -1.28, 1.15);
    this.scene.add(this.handGroup);

    this.fallbackNoiseLut = createFallbackNoiseLut();
    this.blueprintBundle = createBlueprintTextures(renderer);

    for (let i = 0; i < PLATE_SPECS.length; i++) {
      const spec = PLATE_SPECS[i];
      const tex = this.blueprintBundle.textures[spec.texIndex % this.blueprintBundle.textures.length];
      const mat = new THREE.ShaderMaterial({
        toneMapped: false,
        side: THREE.DoubleSide,
        transparent: false,
        uniforms: {
          tBlueprint: { value: tex },
          tNoiseLut: { value: this.fallbackNoiseLut },
          uBurnProgress: { value: 0.52 },
          uTime: { value: 0 },
          uSeedOffset: { value: spec.seed },
        },
        vertexShader: burnVert,
        fragmentShader: burnFrag,
      });

      const mesh = new THREE.Mesh(this.plateGeo, mat);
      mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      mesh.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
      mesh.scale.setScalar(spec.scale);
      this.scene.add(mesh);
      this.plateMeshes.push(mesh);
      this.plateMaterials.push(mat);
    }

    // Tier-gated GPU-instanced rising ember sparks (800 mobile / 2,500 desktop)
    const quadPositions = new Float32Array([
      -0.5, -0.5, 0,
       0.5, -0.5, 0,
       0.5,  0.5, 0,
      -0.5,  0.5, 0,
    ]);
    const quadUvs = new Float32Array([
      0, 0,
      1, 0,
      1, 1,
      0, 1,
    ]);
    const quadIndices = new Uint16Array([0, 1, 2, 0, 2, 3]);

    const seeds = new Float32Array(this.emberCount);
    const origins = new Float32Array(this.emberCount * 3);
    const scales = new Float32Array(this.emberCount);
    const speeds = new Float32Array(this.emberCount);

    for (let i = 0; i < this.emberCount; i++) {
      seeds[i] = Math.random();
      origins[i * 3] = (Math.random() - 0.5) * 10.4;
      origins[i * 3 + 1] = (Math.random() - 0.5) * 7.6;
      origins[i * 3 + 2] = (Math.random() - 0.5) * 6.0 - 0.3;
      scales[i] = 0.012 + Math.random() * 0.022;
      speeds[i] = 0.45 + Math.random() * 1.25;
    }

    this.emberGeo = new THREE.InstancedBufferGeometry();
    this.emberGeo.setIndex(new THREE.BufferAttribute(quadIndices, 1));
    this.emberGeo.setAttribute('position', new THREE.BufferAttribute(quadPositions, 3));
    this.emberGeo.setAttribute('uv', new THREE.BufferAttribute(quadUvs, 2));
    this.emberGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    this.emberGeo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(origins, 3));
    this.emberGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 1));
    this.emberGeo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(speeds, 1));
    this.emberGeo.instanceCount = this.emberCount;

    this.emberMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uBurnProgress: { value: 0.5 },
        uIntensity: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aOrigin;
        attribute float aSeed;
        attribute float aScale;
        attribute float aSpeed;

        uniform float uTime;
        uniform float uBurnProgress;

        varying vec2 vQuadUv;
        varying float vSeed;
        varying float vLife;

        void main() {
          vQuadUv = uv;
          vSeed = aSeed;

          float spanY = 7.6;
          float speedMult = 0.72 + uBurnProgress * 1.45;
          float yWrap = mod(aOrigin.y + 3.8 + uTime * aSpeed * speedMult, spanY) - 3.8;
          float life = (yWrap + 3.8) / spanY;
          vLife = life;

          float swirlT = uTime * (1.2 + aSeed * 1.4) + aSeed * 6.2831;
          vec3 worldCenter = vec3(
            aOrigin.x + sin(swirlT) * (0.18 + life * 0.35),
            yWrap,
            aOrigin.z + cos(swirlT * 0.85) * 0.18
          );

          float pulse = 0.75 + 0.25 * sin(uTime * 6.5 + aSeed * 31.4);
          float size = aScale * pulse * (1.0 - smoothstep(0.75, 1.0, life) * 0.55);

          vec4 mvCenter = viewMatrix * vec4(worldCenter, 1.0);
          mvCenter.xy += vec2(position.x * size, position.y * size * (1.35 + aSpeed * 0.4));
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;

        uniform float uTime;
        uniform float uIntensity;

        varying vec2 vQuadUv;
        varying float vSeed;
        varying float vLife;

        void main() {
          vec2 d = (vQuadUv - 0.5) * 2.0;
          float r2 = dot(d, d);
          if (r2 > 1.0) discard;

          float core = exp(-r2 * 8.5);
          float flicker = 0.75 + 0.25 * sin(uTime * 11.0 + vSeed * 43.0);
          float fade = smoothstep(0.0, 0.12, vLife) * (1.0 - smoothstep(0.72, 1.0, vLife));

          vec3 outerEmber = vec3(0.91, 0.48, 0.15) * 2.1;
          vec3 hotCore = vec3(1.0, 0.88, 0.55) * 2.8;
          vec3 col = mix(outerEmber, hotCore, smoothstep(0.35, 0.0, r2));

          float alpha = core * flicker * fade * clamp(uIntensity, 0.45, 1.45);
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    });

    const embers = new THREE.Mesh(this.emberGeo, this.emberMat);
    embers.frustumCulled = false;
    this.scene.add(embers);

    this.camera.position.set(0, 0, 6.05);
  }

  public attachAssets(vault: AssetVault): void {
    if (vault.envMaps.studio) {
      this.scene.environment = vault.envMaps.studio;
      this.scene.environmentIntensity = 0.85;
    }
    if (vault.textures.noiseFbmLut) {
      for (const mat of this.plateMaterials) {
        mat.uniforms.tNoiseLut.value = vault.textures.noiseFbmLut;
      }
    }
    if (vault.models.loaderHandMonolith && !this.handRig) {
      this.handRig = new HandRigController(vault.models.loaderHandMonolith, this.handPbrMat, 2.35);
      this.handGroup.add(this.handRig.root);
    }
  }

  public precompile(renderer: THREE.WebGLRenderer): void {
    renderer.compile(this.scene, this.camera);
  }

  public resize(width: number, height: number, _dpr: number): void {
    const aspect = width / Math.max(height, 1);
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 58 : 46;
    this.camera.updateProjectionMatrix();
  }

  public setHandPoseOverride(pose: HandPoseId | null): void {
    this.poseOverride = pose;
  }

  public getActivePoseName(): string {
    return this.poseOverride ?? this.handRig?.getCurrentPoseSummary() ?? this.activePoseName;
  }

  public raycastHand(pointerNdcX: number, pointerNdcY: number): boolean {
    if (!this.handRig) return false;
    this.handRig.updateSkeletonMatrices();
    this.pointerVec2.set(pointerNdcX, pointerNdcY);
    this.raycaster.setFromCamera(this.pointerVec2, this.camera);
    const hits = this.raycaster.intersectObject(this.handGroup, true);
    return hits.length > 0;
  }

  public render(
    renderer: THREE.WebGLRenderer,
    outputTarget: THREE.WebGLRenderTarget,
    progress: number,
    elapsed: number,
    _dt: number,
    pointerNdcX: number,
    pointerNdcY: number
  ): void {
    // Synced to masterTimeline Beat 04 [0.36 -> 0.54]
    const localT = Math.max(0, Math.min(1, (progress - 0.36) / 0.18));
    const burnBase = 0.14 + localT * 0.68;
    this.currentBurnProgress = burnBase;

    this.blueprintBundle.updateAnimated(elapsed);

    this.backdropMat.uniforms.uTime.value = elapsed;
    this.backdropMat.uniforms.uBurnProgress.value = burnBase;

    // 17-bone hand cradling the burning blueprints from below
    if (this.handRig) {
      if (this.poseOverride) {
        this.handRig.applyBlendedPose(this.poseOverride, this.poseOverride, 0, elapsed, 0, 0.55);
      } else {
        const toReach = localT > 0.78 ? (localT - 0.78) / 0.22 : 0;
        this.handRig.applyBlendedPose('OPEN_PALM_UP', 'TUNNEL_REACH', toReach * 0.35, elapsed, 0, 0.85);
      }
      this.activePoseName = this.handRig.getCurrentPoseSummary();
    }
    this.handGroup.position.y = -1.28 + Math.sin(elapsed * 0.9) * 0.05;
    this.handGroup.rotation.y = pointerNdcX * 0.18 + Math.sin(elapsed * 0.4) * 0.08;

    for (let i = 0; i < this.plateMeshes.length; i++) {
      const spec = PLATE_SPECS[i];
      const mesh = this.plateMeshes[i];
      const mat = this.plateMaterials[i];

      mat.uniforms.uBurnProgress.value = Math.max(0.05, Math.min(0.98, burnBase + spec.burnOffset));
      mat.uniforms.uTime.value = elapsed;

      mesh.position.y = spec.pos[1] + Math.sin(elapsed * 0.85 + spec.seed * 6.28) * 0.08;
      mesh.rotation.y = spec.rot[1] + Math.sin(elapsed * 0.45 + spec.seed * 4.0) * 0.05 + pointerNdcX * 0.08;
      mesh.rotation.x = spec.rot[0] - pointerNdcY * 0.05;
    }

    this.emberMat.uniforms.uTime.value = elapsed;
    this.emberMat.uniforms.uBurnProgress.value = burnBase;
    this.emberMat.uniforms.uIntensity.value = 0.7 + burnBase * 0.8;

    // Pure slow forward Z-glide (6.05 -> 5.15)
    this.camera.position.x = pointerNdcX * 0.22;
    this.camera.position.y = pointerNdcY * 0.14;
    this.camera.position.z = 6.05 - localT * 0.9;
    this.camera.lookAt(0, -0.04, 0);

    renderer.setRenderTarget(outputTarget);
    renderer.clear();
    renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.quadGeo.dispose();
    this.plateGeo.dispose();
    this.backdropMat.dispose();
    this.handPbrMat.dispose();
    this.fallbackNoiseLut.dispose();
    this.blueprintBundle.dispose();
    for (const mat of this.plateMaterials) {
      mat.dispose();
    }
    this.emberGeo.dispose();
    this.emberMat.dispose();
  }
}
