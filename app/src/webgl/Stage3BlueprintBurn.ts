import * as THREE from 'three';
import fullscreenVert from '../shaders/fullscreen.vert.glsl';
import burnVert from '../shaders/burn.vert.glsl';
import burnFrag from '../shaders/burn.frag.glsl';
import type { AssetVault } from './AssetVault';
import { createBlueprintTextures, type BlueprintTextureBundle } from './BlueprintTextures';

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
  { pos: [-2.45, 1.05, 0.35], rot: [0.16, 0.38, -0.14], scale: 1.0, burnOffset: -0.04, seed: 0.11, texIndex: 0 },
  { pos: [2.48, 1.02, 0.15], rot: [0.14, -0.42, 0.12], scale: 0.98, burnOffset: 0.02, seed: 0.27, texIndex: 1 },
  { pos: [-1.45, -0.12, 0.88], rot: [-0.14, 0.32, 0.14], scale: 0.9, burnOffset: 0.04, seed: 0.43, texIndex: 2 },
  { pos: [2.15, -0.82, 0.85], rot: [-0.18, -0.36, -0.15], scale: 0.96, burnOffset: -0.02, seed: 0.59, texIndex: 3 },
  { pos: [0.05, 1.52, -1.2], rot: [0.24, 0.06, -0.06], scale: 1.04, burnOffset: 0.01, seed: 0.71, texIndex: 1 },
  { pos: [-3.45, 0.52, -1.75], rot: [0.08, 0.54, 0.09], scale: 1.08, burnOffset: -0.05, seed: 0.83, texIndex: 3 },
  { pos: [3.48, 0.05, -1.85], rot: [0.1, -0.54, -0.08], scale: 1.12, burnOffset: 0.05, seed: 0.94, texIndex: 0 },
  { pos: [0.42, -1.05, -1.35], rot: [-0.24, -0.12, 0.06], scale: 0.96, burnOffset: -0.01, seed: 0.37, texIndex: 2 },
];

/**
 * Stage 3 — Blueprint Burn (t: 0.36 -> 0.56)
 * Obsidian-emerald chamber with 8 floating architectural engineering plates
 * consumed by FBM burn.frag.glsl (early discard + HDR ember frontier) and rising ember particles.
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

  private readonly emberCount = 280;
  private readonly emberGeo: THREE.BufferGeometry;
  private readonly emberMat: THREE.ShaderMaterial;
  private readonly emberPositions: Float32Array;
  private readonly emberSpeeds: Float32Array;
  private readonly emberPhases: Float32Array;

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

    // Rising ember spark particles (zero per-frame allocations)
    this.emberPositions = new Float32Array(this.emberCount * 3);
    this.emberSpeeds = new Float32Array(this.emberCount);
    this.emberPhases = new Float32Array(this.emberCount);

    for (let i = 0; i < this.emberCount; i++) {
      this.emberPositions[i * 3] = (Math.random() - 0.5) * 9.0;
      this.emberPositions[i * 3 + 1] = (Math.random() - 0.5) * 6.0;
      this.emberPositions[i * 3 + 2] = (Math.random() - 0.5) * 5.0;
      this.emberSpeeds[i] = 0.55 + Math.random() * 1.45;
      this.emberPhases[i] = Math.random() * Math.PI * 2;
    }

    this.emberGeo = new THREE.BufferGeometry();
    this.emberGeo.setAttribute('position', new THREE.BufferAttribute(this.emberPositions, 3));
    this.emberGeo.setAttribute('aPhase', new THREE.BufferAttribute(this.emberPhases, 1));

    this.emberMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 1.0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vPhase;
        void main() {
          vPhase = aPhase;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          float pulse = 0.75 + 0.25 * sin(uTime * 5.0 + aPhase * 3.0);
          gl_PointSize = (24.0 * uPixelRatio * pulse) / max(-mvPosition.z, 0.5);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uIntensity;
        varying float vPhase;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r2 = dot(d, d);
          if (r2 > 0.25) discard;
          float glow = exp(-r2 * 18.0);
          vec3 col = mix(vec3(1.0, 0.22, 0.03), vec3(1.0, 0.82, 0.35), smoothstep(0.08, 0.0, r2));
          gl_FragColor = vec4(col * glow * uIntensity * 1.8, glow);
        }
      `,
    });

    const embers = new THREE.Points(this.emberGeo, this.emberMat);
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

  public resize(width: number, height: number, dpr: number): void {
    const aspect = width / Math.max(height, 1);
    this.camera.aspect = aspect;
    // Pull back slightly on narrow portrait screens so burning plates frame cleanly
    this.camera.fov = aspect < 0.85 ? 58 : 46;
    this.camera.updateProjectionMatrix();
    this.emberMat.uniforms.uPixelRatio.value = dpr;
  }

  public render(
    renderer: THREE.WebGLRenderer,
    outputTarget: THREE.WebGLRenderTarget,
    progress: number,
    elapsed: number,
    dt: number,
    pointerNdcX: number,
    pointerNdcY: number
  ): void {
    // At t = 0.48 -> localT = 0.60 -> burnBase = 0.13 + 0.60 * 0.65 = 0.52 (vividly mid-burn)
    const localT = Math.max(0, Math.min(1, (progress - 0.36) / 0.2));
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

    // Update rising ember particles in-place (zero allocations)
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    const speedScale = 0.75 + burnBase * 1.4;
    for (let i = 0; i < this.emberCount; i++) {
      const idx = i * 3;
      this.emberPositions[idx + 1] += this.emberSpeeds[i] * speedScale * safeDt;
      this.emberPositions[idx] += Math.sin(elapsed * 2.2 + this.emberPhases[i]) * 0.28 * safeDt;
      if (this.emberPositions[idx + 1] > 3.4) {
        this.emberPositions[idx + 1] = -3.4;
        this.emberPositions[idx] = ((i * 73) % 100) / 100 * 9.0 - 4.5;
      }
    }
    (this.emberGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    this.emberMat.uniforms.uTime.value = elapsed;
    this.emberMat.uniforms.uIntensity.value = 0.65 + burnBase * 0.95;

    this.camera.position.x = pointerNdcX * 0.28;
    this.camera.position.y = pointerNdcY * 0.18;
    this.camera.position.z = 5.6 - localT * 0.7;
    this.camera.lookAt(0, 0, 0);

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
