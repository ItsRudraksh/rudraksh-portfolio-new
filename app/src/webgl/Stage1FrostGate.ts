import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import fullscreenVert from '../shaders/fullscreen.vert.glsl';
import trailFrag from '../shaders/trail.frag.glsl';
import frostFrag from '../shaders/frost.frag.glsl';
import matcapRimVert from '../shaders/matcapRim.vert.glsl';
import matcapRimFrag from '../shaders/matcapRim.frag.glsl';
import type { AssetVault } from './AssetVault';
import type { WorldNarrativeText } from './TextPass';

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
 * Stage 1 — Gate 1 & Act I Bright Daylight Contrast (t: 0.00 -> 0.16)
 * Soft matte crystalline frost with clean white circular guide ring over a
 * warm cream daylight (#F5F2EA) studio with the warm skin-shaded anatomical hand.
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
  private readonly frostTextCam = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 20);
  private readonly quadGeo = new THREE.PlaneGeometry(2, 2);

  private readonly trailScene = new THREE.Scene();
  private readonly trailMat: THREE.ShaderMaterial;

  private readonly frostScene = new THREE.Scene();
  private readonly frostMat: THREE.ShaderMaterial;
  private readonly frostTextScene = new THREE.Scene();

  private readonly innerScene = new THREE.Scene();
  private readonly innerCam = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 40);

  private readonly handMat: THREE.ShaderMaterial;
  private readonly monolithRoot = new THREE.Group();
  private fallbackMonolithGroup: THREE.Group | null = null;
  private loadedMonolithClone: THREE.Object3D | null = null;
  private readonly fingerBones: Array<{ bone: THREE.Bone; baseRotX: number; idx: number }> = [];
  private readonly scratchBox = new THREE.Box3();
  private readonly scratchCenter = new THREE.Vector3();
  private readonly scratchSize = new THREE.Vector3();

  private readonly backdropMat: THREE.ShaderMaterial;
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.PointsMaterial;

  private readonly fallbackFrostTex: THREE.DataTexture;
  private readonly fallbackNormalTex: THREE.DataTexture;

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

    this.fallbackFrostTex = createFallbackTexture(190, 210, 215);
    this.fallbackNormalTex = createFallbackTexture(128, 128, 255);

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
        uBrushRadius: { value: 0.09 },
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

    // Frost composite pass (clean white circular guide over matte crystalline frost)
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
        uGuideOpacity: { value: 1 },
      },
      vertexShader: fullscreenVert,
      fragmentShader: frostFrag,
    });
    const frostQuad = new THREE.Mesh(this.quadGeo, this.frostMat);
    frostQuad.frustumCulled = false;
    this.frostScene.add(frostQuad);

    this.frostTextCam.position.set(0, 0, 4.55);

    // Warm cream daylight (#F5F2EA) studio backdrop in Act I
    this.innerScene.background = new THREE.Color('#F5F2EA');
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
          vec2 d = (vUv - 0.5) * vec2(1.3, 1.0);
          float r = length(d);
          float radial = exp(-r * r * 2.4);
          float pulse = 0.98 + 0.02 * sin(uTime * 1.2);
          vec3 creamCenter = vec3(0.9608, 0.9490, 0.9176); // #F5F2EA
          vec3 creamEdge = vec3(0.875, 0.855, 0.805);
          vec3 col = mix(creamEdge, creamCenter * pulse, clamp(radial * 0.9 + 0.15, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const backdropQuad = new THREE.Mesh(this.quadGeo, this.backdropMat);
    backdropQuad.frustumCulled = false;
    backdropQuad.renderOrder = -10;
    this.innerScene.add(backdropQuad);

    // Warm human skin subsurface + soft cream rim shader (replaces dark monolith)
    this.handMat = new THREE.ShaderMaterial({
      toneMapped: false,
      uniforms: {
        uSkinBase: { value: new THREE.Color('#D9B39B') },
        uSkinShadow: { value: new THREE.Color('#6B3B2E') },
        uRimColor: { value: new THREE.Color('#FFF8EC') },
        uRimPower: { value: 2.6 },
        uSssStrength: { value: 0.48 },
      },
      vertexShader: matcapRimVert,
      fragmentShader: matcapRimFrag,
    });

    const innerHemi = new THREE.HemisphereLight(0xfffaf0, 0xbfa38e, 0.75);
    const innerRim = new THREE.DirectionalLight(0xfff4e0, 1.5);
    innerRim.position.set(2.5, 2.5, 3.0);
    this.innerScene.add(innerHemi, innerRim);

    this.buildFallbackMonolith();
    this.innerScene.add(this.monolithRoot);

    // Subtle sunlit dust motes
    const moteCount = 64;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 6.5;
      motePos[i * 3 + 1] = (Math.random() - 0.5) * 4.5;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 3.0 - 0.2;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: new THREE.Color('#C8B08A'),
      size: 0.03,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    const motes = new THREE.Points(this.dustGeo, this.dustMat);
    this.innerScene.add(motes);

    this.innerCam.position.set(0, 0.14, 4.55);
    this.seedCpuGrid();
  }

  private buildFallbackMonolith(): void {
    const group = new THREE.Group();
    const coreGeo = new THREE.IcosahedronGeometry(0.95, 2);
    coreGeo.scale(0.68, 1.38, 0.68);
    const coreMesh = new THREE.Mesh(coreGeo, this.handMat);
    group.add(coreMesh);

    const ringGeoA = new THREE.TorusGeometry(1.42, 0.028, 14, 64);
    const ringA = new THREE.Mesh(ringGeoA, this.handMat);
    ringA.rotation.set(0.45, 0.25, 0);
    group.add(ringA);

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
        if (r < 0.08) {
          this.meltGrid[y * n + x] = 0.08;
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

        if (active) {
          const px = ((gx + 0.5) / n - 0.5) * aspect;
          const pax = px - ax;
          const pay = py - ay;
          const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / baLenSq));
          const dist = Math.hypot(pax - bax * h, pay - bay * h);
          if (dist < radius) {
            const stamp = 1.0 - dist / radius;
            val = Math.max(val, Math.min(1, stamp * 1.65));
          }
        }

        this.meltGrid[idx] = val;
        if (val > 0.32) meltedCells++;
      }
    }

    this.meltRatio = Math.min(1, meltedCells / (n * n * 0.34));
  }

  public attachAssets(vault: AssetVault): void {
    if (vault.envMaps.studio) {
      this.innerScene.environment = vault.envMaps.studio;
      this.innerScene.environmentIntensity = 0.55;
    }
    if (vault.textures.frost) {
      this.frostMat.uniforms.tFrost.value = vault.textures.frost;
    }
    if (vault.textures.frostNormal) {
      this.frostMat.uniforms.tFrostNormal.value = vault.textures.frostNormal;
    }

    if (vault.models.loaderHandMonolith && !this.loadedMonolithClone) {
      const clone = SkeletonUtils.clone(vault.models.loaderHandMonolith);
      this.fingerBones.length = 0;
      let boneIdx = 0;
      clone.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.material = this.handMat;
          mesh.frustumCulled = false;
        }
        if ((child as THREE.Bone).isBone && /^(thumb|index|middle|ring|pinky)_0[1-3]/i.test(child.name)) {
          const bone = child as THREE.Bone;
          this.fingerBones.push({
            bone,
            baseRotX: bone.rotation.x,
            idx: boneIdx++,
          });
        }
      });

      clone.updateMatrixWorld(true);
      this.scratchBox.setFromObject(clone);
      this.scratchBox.getSize(this.scratchSize);
      this.scratchBox.getCenter(this.scratchCenter);
      const maxDim = Math.max(this.scratchSize.x, this.scratchSize.y, this.scratchSize.z, 0.001);
      const normScale = 2.65 / maxDim;
      clone.scale.multiplyScalar(normScale);
      clone.position.set(
        -this.scratchCenter.x * normScale,
        -this.scratchCenter.y * normScale,
        -this.scratchCenter.z * normScale
      );

      if (this.fallbackMonolithGroup) {
        this.monolithRoot.remove(this.fallbackMonolithGroup);
        this.fallbackMonolithGroup.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
        });
        this.fallbackMonolithGroup = null;
      }

      this.loadedMonolithClone = clone;
      this.monolithRoot.add(clone);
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
    this.frostTextCam.aspect = aspect;
    this.frostTextCam.updateProjectionMatrix();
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
    pointerDown: boolean,
    narrativeText?: WorldNarrativeText,
    showFrostTextOverlay = false
  ): void {
    const aspect = this.innerCam.aspect;
    const brushRadius = pointerDown ? 0.125 : 0.092;
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    const decay = Math.exp(-0.14 * safeDt);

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

    // 2. Ping-pong trail update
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

    // 3. Animate warm-skin hand in cream daylight & render into sceneFBO
    const localT = Math.max(0, Math.min(1, progress / 0.16));
    this.backdropMat.uniforms.uTime.value = elapsed;

    const curlDrive = Math.min(1, this.meltRatio * 0.55 + localT * 0.55);
    for (let i = 0; i < this.fingerBones.length; i++) {
      const fb = this.fingerBones[i];
      fb.bone.rotation.x =
        fb.baseRotX + 0.08 + curlDrive * 0.22 + Math.sin(elapsed * 1.4 + fb.idx * 0.45) * 0.04;
    }

    this.monolithRoot.position.set(0, -0.22 + Math.sin(elapsed * 1.15) * 0.04, 0.12);
    this.monolithRoot.rotation.y = Math.sin(elapsed * 0.42) * 0.2 + pointerNdcX * 0.26;
    this.monolithRoot.rotation.x = Math.sin(elapsed * 0.6) * 0.05 - pointerNdcY * 0.14;

    this.innerCam.position.z = 4.55 - localT * 1.55;
    this.innerCam.position.x = pointerNdcX * 0.16;
    this.innerCam.position.y = 0.04 + pointerNdcY * 0.1;
    this.innerCam.lookAt(0, 0.02, 0);

    if (narrativeText && !showFrostTextOverlay) {
      if (narrativeText.mesh.parent !== this.innerScene) {
        this.innerScene.add(narrativeText.mesh);
      }
    }

    renderer.setRenderTarget(this.sceneFBO);
    renderer.clear();
    renderer.render(this.innerScene, this.innerCam);

    // 4. Composite frost sheet + white circular guide + inner daylight hand -> outputTarget
    const scrollReveal = smoothstep(0.032, 0.105, progress);
    const meltBonus = this.meltRatio > 0.42 ? (this.meltRatio - 0.42) * 0.5 : 0;
    const reveal = Math.min(1, scrollReveal + meltBonus);
    this.frostMat.uniforms.tTrail.value = this.trailReadRT.texture;
    this.frostMat.uniforms.tScene.value = this.sceneFBO.texture;
    this.frostMat.uniforms.uRevealProgress.value = reveal;
    this.frostMat.uniforms.uTime.value = elapsed;
    this.frostMat.uniforms.uGuideOpacity.value = showFrostTextOverlay ? 1.0 : 0.0;

    renderer.setRenderTarget(outputTarget);
    renderer.clear();
    renderer.render(this.frostScene, this.orthoCam);

    // Render Gate 1 ("TRACE THE SIGNAL") cleanly over the frost surface
    if (narrativeText && showFrostTextOverlay) {
      if (narrativeText.mesh.parent !== this.frostTextScene) {
        this.frostTextScene.add(narrativeText.mesh);
      }
      const prevAutoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(this.frostTextScene, this.frostTextCam);
      renderer.autoClear = prevAutoClear;
    }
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
    this.handMat.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.fallbackFrostTex.dispose();
    this.fallbackNormalTex.dispose();
    if (this.fallbackMonolithGroup) {
      this.fallbackMonolithGroup.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    }
  }
}
