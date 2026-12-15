import * as THREE from 'three';
import fullscreenVert from '../shaders/fullscreen.vert.glsl';
import burnVert from '../shaders/burn.vert.glsl';
import burnFrag from '../shaders/burn.frag.glsl';
import type { AssetVault } from './AssetVault';
import { createBlueprintTextures, type BlueprintTextureBundle } from './BlueprintTextures';
import type { WorldNarrativeText } from './TextPass';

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

const PLATE_SPECS: PlateSpec[] = [
  { pos: [-2.68, 0.92, 0.35], rot: [0.16, 0.38, -0.14], scale: 0.88, burnOffset: -0.04, seed: 0.11, texIndex: 0 },
  { pos: [2.72, 1.08, 0.15], rot: [0.14, -0.42, 0.12], scale: 0.94, burnOffset: 0.02, seed: 0.27, texIndex: 1 },
  { pos: [-2.35, -0.72, 0.78], rot: [-0.14, 0.32, 0.14], scale: 0.88, burnOffset: 0.04, seed: 0.43, texIndex: 2 },
  { pos: [2.45, -0.95, 0.78], rot: [-0.18, -0.36, -0.15], scale: 0.92, burnOffset: -0.02, seed: 0.59, texIndex: 3 },
  { pos: [0.05, 1.78, -1.2], rot: [0.24, 0.06, -0.06], scale: 1.02, burnOffset: 0.01, seed: 0.71, texIndex: 4 },
  { pos: [-3.65, 0.32, -1.75], rot: [0.08, 0.54, 0.09], scale: 1.04, burnOffset: -0.05, seed: 0.83, texIndex: 5 },
  { pos: [3.68, 0.05, -1.85], rot: [0.1, -0.54, -0.08], scale: 1.08, burnOffset: 0.05, seed: 0.94, texIndex: 6 },
  { pos: [0.18, -1.58, -1.35], rot: [-0.24, -0.12, 0.06], scale: 0.92, burnOffset: -0.01, seed: 0.37, texIndex: 7 },
];

/**
 * Stage 3 — Blueprint Burn (t: 0.33 -> 0.52)
 * Obsidian-emerald chamber with 8 unique architectural engineering plates
 * consumed by FBM burn.frag.glsl (early discard + HDR ember frontier) and
 * 2,500 GPU-instanced rising ember sparks (1 draw call, zero per-frame CPU loop).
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

  private readonly emberCount = 2500;
  private readonly emberGeo: THREE.InstancedBufferGeometry;
  private readonly emberMat: THREE.ShaderMaterial;

  public currentBurnProgress = 0.14;

  constructor(renderer: THREE.WebGLRenderer) {
    this.scene.background = new THREE.Color('#050A08');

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
          float emeraldAura = exp(-r * r * 3.2);
          float warmHaze = exp(-length((vUv - vec2(0.5, 0.35)) * vec2(1.1, 1.4)) * 2.8) * uBurnProgress;
          vec3 col = vec3(0.004, 0.011, 0.009)
                   + vec3(0.014, 0.14, 0.095) * emeraldAura
                   + vec3(0.18, 0.045, 0.01) * warmHaze * 0.45;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const backdropQuad = new THREE.Mesh(this.quadGeo, this.backdropMat);
    backdropQuad.frustumCulled = false;
    backdropQuad.renderOrder = -10;
    this.scene.add(backdropQuad);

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

    // 2,500 GPU-instanced rising ember sparks (1 draw call, zero CPU per-frame update)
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

          vec3 outerEmber = vec3(1.0, 0.35, 0.08) * 2.2;
          vec3 hotCore = vec3(1.0, 0.88, 0.45) * 3.0;
          vec3 col = mix(outerEmber, hotCore, smoothstep(0.35, 0.0, r2));

          float alpha = core * flicker * fade * clamp(uIntensity, 0.45, 1.5);
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    });

    const embers = new THREE.Mesh(this.emberGeo, this.emberMat);
    embers.frustumCulled = false;
    this.scene.add(embers);

    this.camera.position.set(0, 0, 5.6);
  }

  public attachAssets(vault: AssetVault): void {
    if (vault.textures.noiseFbmLut) {
      for (const mat of this.plateMaterials) {
        mat.uniforms.tNoiseLut.value = vault.textures.noiseFbmLut;
      }
    }
  }

  public precompile(renderer: THREE.WebGLRenderer): void {
    renderer.compile(this.scene, this.camera);
  }

  public resize(width: number, height: number, _dpr: number): void {
    const aspect = width / Math.max(height, 1);
    this.camera.aspect = aspect;
    // Pull back slightly on narrow portrait screens so burning plates frame cleanly
    this.camera.fov = aspect < 0.85 ? 58 : 46;
    this.camera.updateProjectionMatrix();
  }

  public render(
    renderer: THREE.WebGLRenderer,
    outputTarget: THREE.WebGLRenderTarget,
    progress: number,
    elapsed: number,
    _dt: number,
    pointerNdcX: number,
    pointerNdcY: number,
    narrativeText?: WorldNarrativeText
  ): void {
    // Mid-burn around t = 0.42..0.44
    const localT = Math.max(0, Math.min(1, (progress - 0.33) / 0.19));
    const burnBase = 0.13 + localT * 0.65;
    this.currentBurnProgress = burnBase;

    this.backdropMat.uniforms.uTime.value = elapsed;
    this.backdropMat.uniforms.uBurnProgress.value = burnBase;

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
    this.emberMat.uniforms.uIntensity.value = 0.68 + burnBase * 0.82;

    this.camera.position.x = pointerNdcX * 0.28;
    this.camera.position.y = pointerNdcY * 0.18;
    this.camera.position.z = 5.6 - localT * 0.7;
    this.camera.lookAt(0, 0, 0);

    if (narrativeText && narrativeText.mesh.parent !== this.scene) {
      this.scene.add(narrativeText.mesh);
    }

    renderer.setRenderTarget(outputTarget);
    renderer.clear();
    renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.quadGeo.dispose();
    this.plateGeo.dispose();
    this.backdropMat.dispose();
    this.fallbackNoiseLut.dispose();
    this.blueprintBundle.dispose();
    for (const mat of this.plateMaterials) {
      mat.dispose();
    }
    this.emberGeo.dispose();
    this.emberMat.dispose();
  }
}
