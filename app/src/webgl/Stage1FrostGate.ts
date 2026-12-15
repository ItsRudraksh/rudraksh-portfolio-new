import * as THREE from 'three';
import fullscreenVert from '../shaders/fullscreen.vert.glsl';
import trailFrag from '../shaders/trail.frag.glsl';
import frostFrag from '../shaders/frost.frag.glsl';
import matcapRimVert from '../shaders/matcapRim.vert.glsl';
import matcapRimFrag from '../shaders/matcapRim.frag.glsl';
import type { AssetVault } from './AssetVault';
import { HandRigController } from './HandRigController';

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

/**
 * Stage 1 — Frost Threshold & The Reach (t: 0.00 -> 0.16)
 * Sharp crystalline frost refraction sheet melting over an obsidian-emerald void
 * housing the 17-bone protagonist hand: GLASS_PRESS -> REACHING -> CLENCH_FIST
 * on a pure forward Z-push camera axis.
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

  private readonly backdropMat: THREE.ShaderMaterial;
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.PointsMaterial;

  private readonly fallbackFrostTex: THREE.DataTexture;
  private readonly fallbackNormalTex: THREE.DataTexture;
  private readonly fallbackMatcapTex: THREE.DataTexture;

  // CPU 32x32 shadow grid to measure meltRatio without GPU readPixels stalls
  private readonly gridRes = 32;
  private readonly meltGrid = new Float32Array(32 * 32);
  public meltRatio = 0;

  constructor(rtType: THREE.TextureDataType, width: number, height: number) {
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
        uAspect: { value: width / Math.max(height, 1) },
        uTime: { value: 0 },
      },
      vertexShader: fullscreenVert,
      fragmentShader: frostFrag,
    });
    const frostQuad = new THREE.Mesh(this.quadGeo, this.frostMat);
    frostQuad.frustumCulled = false;
    this.frostScene.add(frostQuad);

    // Inner obsidian-mineral radial void backdrop (#060D0B)
    this.innerScene.background = new THREE.Color('#060D0B');
    this.backdropMat = new THREE.ShaderMaterial({
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: fullscreenVert,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec2 d = (vUv - 0.5) * vec2(1.4, 1.0);
          float r = length(d);
          float glow = exp(-r * r * 3.6);
          float pulse = 0.93 + 0.07 * sin(uTime * 1.4);
          vec3 voidCol = vec3(0.012, 0.026, 0.022);
          vec3 auraCol = vec3(0.025, 0.14, 0.105) * glow * pulse;
          gl_FragColor = vec4(voidCol + auraCol, 1.0);
        }
      `,
    });
    const backdropQuad = new THREE.Mesh(this.quadGeo, this.backdropMat);
    backdropQuad.frustumCulled = false;
    backdropQuad.renderOrder = -10;
    this.innerScene.add(backdropQuad);

    // Monolith MatCap + Mineral Emerald (#1FB885) Fresnel Rim
    this.monolithMat = new THREE.ShaderMaterial({
      toneMapped: false,
      uniforms: {
        tMatcap: { value: this.fallbackMatcapTex },
        uRimColor: { value: new THREE.Color('#1FB885') },
        uRimPower: { value: 2.4 },
        uRimIntensity: { value: 1.85 },
        uTime: { value: 0 },
      },
      vertexShader: matcapRimVert,
      fragmentShader: matcapRimFrag,
    });

    const innerHemi = new THREE.HemisphereLight(0xa8e8d4, 0x050d0a, 0.38);
    const innerRim = new THREE.DirectionalLight(0x1fb885, 1.35);
    innerRim.position.set(2.4, 2.2, -3.0);
    this.innerScene.add(innerHemi, innerRim);

    this.buildFallbackMonolith();
    this.innerScene.add(this.monolithRoot);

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
      this.innerScene.environmentIntensity = 0.5;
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

    // 1. Seed both trail targets on frame 0
    if (!this.trailSeeded) {
      this.trailMat.uniforms.uSeed.value = 1;
      this.trailMat.uniforms.uPointerActive.value = 0;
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

    // 2. Ping-pong crystalline crack trail update
    this.trailMat.uniforms.tPrev.value = this.trailReadRT.texture;
    (this.trailMat.uniforms.uPointer.value as THREE.Vector2).set(pointerUvX, pointerUvY);
    (this.trailMat.uniforms.uPrevPointer.value as THREE.Vector2).set(prevPointerUvX, prevPointerUvY);
    this.trailMat.uniforms.uPointerActive.value = pointerActive ? 1 : 0;
    this.trailMat.uniforms.uBrushRadius.value = brushRadius;
    this.trailMat.uniforms.uDecay.value = decay;
    this.trailMat.uniforms.uTime.value = elapsed;
    this.trailMat.uniforms.uSeed.value = 1;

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

    // 3. 17-bone hand choreography across Beats 01 & 02 (0.00 -> 0.16)
    const localT = Math.max(0, Math.min(1, progress / 0.16));
    this.monolithMat.uniforms.uTime.value = elapsed;
    this.backdropMat.uniforms.uTime.value = elapsed;

    if (this.handRig) {
      if (progress < 0.085) {
        // Beat 01: Palm pressed behind frost, gradually releasing into REACHING as frost melts/scrolls
        const releaseT = Math.min(1, smoothstep(0.015, 0.085, progress) + this.meltRatio * 0.35);
        this.handRig.applyBlendedPose('GLASS_PRESS', 'REACHING', releaseT, elapsed, 0, 0.9);
      } else if (progress < 0.125) {
        // Beat 02a: Expressive REACHING gesture as camera pushes forward
        const reachHold = smoothstep(0.085, 0.125, progress);
        this.handRig.applyBlendedPose('REACHING', 'CLENCH_FIST', reachHold * 0.25, elapsed, 0, 1.0);
      } else {
        // Beat 02b: Clenching into a tight fist right before the Fracture cut at 0.16
        const clenchT = smoothstep(0.125, 0.158, progress);
        this.handRig.applyBlendedPose('REACHING', 'CLENCH_FIST', 0.25 + clenchT * 0.75, elapsed, 0, 0.55);
      }
    }

    this.monolithRoot.position.y = -0.16 + Math.sin(elapsed * 1.1) * 0.04;
    this.monolithRoot.rotation.y = Math.sin(elapsed * 0.36) * 0.18 + pointerNdcX * 0.24;
    this.monolithRoot.rotation.x = Math.sin(elapsed * 0.52) * 0.04 - pointerNdcY * 0.12;

    // Pure 1-axis forward Z-push
    this.innerCam.position.z = 4.55 - localT * 2.0;
    this.innerCam.position.x = pointerNdcX * 0.14;
    this.innerCam.position.y = 0.04 + pointerNdcY * 0.09;
    this.innerCam.lookAt(0, 0.02, 0);

    renderer.setRenderTarget(this.sceneFBO);
    renderer.clear();
    renderer.render(this.innerScene, this.innerCam);

    // 4. Composite crystalline frost sheet + trail melt + inner void -> outputTarget
    const scrollReveal = smoothstep(0.03, 0.145, progress);
    const meltBonus = this.meltRatio > 0.42 ? (this.meltRatio - 0.42) * 0.4 : 0;
    this.frostMat.uniforms.tTrail.value = this.trailReadRT.texture;
    this.frostMat.uniforms.tScene.value = this.sceneFBO.texture;
    this.frostMat.uniforms.uRevealProgress.value = Math.min(1, scrollReveal + meltBonus);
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
