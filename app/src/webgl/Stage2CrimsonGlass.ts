import * as THREE from 'three';
import fullscreenVert from '../shaders/fullscreen.vert.glsl';
import curtainFrag from '../shaders/curtain.frag.glsl';
import matcapRimVert from '../shaders/matcapRim.vert.glsl';
import matcapRimFrag from '../shaders/matcapRim.frag.glsl';
import refractionFrag from '../shaders/refraction.frag.glsl';
import type { AssetVault } from './AssetVault';

function createFallbackMatcap(): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([195, 205, 215, 255]), 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Stage 2 — Crimson Refraction (t: 0.16 -> 0.36)
 * Deep crimson velvet theatre (#4A0412 -> #140206) + sculpted focal silhouette
 * rendered into sceneFBO, refracted through glass_shards.glb with 3-channel RGB dispersion.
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
  private readonly refractionMat: THREE.ShaderMaterial;

  private readonly silhouetteGroup = new THREE.Group();
  private readonly shardCluster = new THREE.Group();
  private readonly shardEntries: Array<{
    obj: THREE.Object3D;
    baseRot: THREE.Euler;
    phase: number;
  }> = [];

  private fallbackSilhouette: THREE.Group | null = null;
  private fallbackShards: THREE.Group | null = null;
  private loadedSilhouetteClone: THREE.Group | null = null;
  private loadedShardsClone: THREE.Group | null = null;

  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.ShaderMaterial;
  private readonly fallbackMatcapTex: THREE.DataTexture;

  private smoothParallaxX = 0;
  private smoothParallaxY = 0;

  constructor(rtType: THREE.TextureDataType, width: number, height: number) {
    const fboW = Math.max(1, width);
    const fboH = Math.max(1, height);

    this.sceneFBO = new THREE.WebGLRenderTarget(fboW, fboH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: rtType,
      depthBuffer: true,
      stencilBuffer: false,
    });

    this.fallbackMatcapTex = createFallbackMatcap();

    // 1. Velvet theatre curtain backdrop
    this.bgScene.background = new THREE.Color('#140206');
    this.curtainMat = new THREE.ShaderMaterial({
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uHighlightColor: { value: new THREE.Color('#4A0412') },
        uShadowColor: { value: new THREE.Color('#140206') },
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

    // 2. Sculpted focal silhouette in front of curtains
    this.silhouetteMat = new THREE.ShaderMaterial({
      toneMapped: false,
      uniforms: {
        tMatcap: { value: this.fallbackMatcapTex },
        uRimColor: { value: new THREE.Color('#FF4D6D') },
        uRimPower: { value: 2.3 },
        uRimIntensity: { value: 1.35 },
        uTime: { value: 0 },
      },
      vertexShader: matcapRimVert,
      fragmentShader: matcapRimFrag,
    });

    this.buildFallbackSilhouette();
    this.silhouetteGroup.position.set(0, 0, -0.8);
    this.bgScene.add(this.silhouetteGroup);

    // Dust motes in crimson spotlight (soft circular bokeh)
    const dustCount = 72;
    const dustPos = new Float32Array(dustCount * 3);
    const dustPhase = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 7.0;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 4.5;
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
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float pulse = 0.75 + 0.25 * sin(uTime * 1.8 + aPhase);
          gl_PointSize = (18.0 * pulse) / max(-mv.z, 0.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r2 = dot(d, d);
          if (r2 > 0.25) discard;
          float a = exp(-r2 * 16.0) * 0.55;
          gl_FragColor = vec4(vec3(1.0, 0.62, 0.65) * a, a);
        }
      `,
    });
    this.bgScene.add(new THREE.Points(this.dustGeo, this.dustMat));

    // 3. Blit pass to copy sceneFBO cleanly to outputTarget before foreground glass shards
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
          gl_FragColor = vec4(texture2D(tScene, vUv).rgb, 1.0);
        }
      `,
    });
    const blitQuad = new THREE.Mesh(this.quadGeo, this.blitMat);
    blitQuad.frustumCulled = false;
    blitQuad.renderOrder = -10;
    this.glassScene.add(blitQuad);

    // 4. Foreground chromatic glass shards
    this.refractionMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: {
        tScene: { value: this.sceneFBO.texture },
        uResolution: { value: new THREE.Vector2(fboW, fboH) },
        uChromaticAberration: { value: 0.42 },
      },
      vertexShader: matcapRimVert,
      fragmentShader: refractionFrag,
    });

    this.buildFallbackShards();
    this.glassScene.add(this.shardCluster);

    this.camera.position.set(0, 0, 5.2);
  }

  private buildFallbackSilhouette(): void {
    const group = new THREE.Group();
    const bodyGeo = new THREE.IcosahedronGeometry(0.88, 2);
    bodyGeo.scale(0.75, 1.45, 0.72);
    group.add(new THREE.Mesh(bodyGeo, this.silhouetteMat));

    const haloGeo = new THREE.TorusGeometry(1.45, 0.035, 14, 64);
    const halo = new THREE.Mesh(haloGeo, this.silhouetteMat);
    halo.rotation.set(0.35, -0.45, 0.15);
    group.add(halo);

    this.fallbackSilhouette = group;
    this.silhouetteGroup.add(group);
  }

  private buildFallbackShards(): void {
    const group = new THREE.Group();
    const count = 16;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const radius = 1.15 + (i % 3) * 0.72;
      const geo = new THREE.ConeGeometry(0.28 + (i % 4) * 0.08, 1.05 + (i % 3) * 0.35, 3 + (i % 3));
      const mesh = new THREE.Mesh(geo, this.refractionMat);
      mesh.position.set(
        Math.cos(angle) * radius,
        Math.sin(angle) * radius * 0.62,
        0.5 + ((i % 5) - 2) * 0.45
      );
      mesh.rotation.set(i * 0.61, i * 0.94, i * 0.43);
      group.add(mesh);
      this.shardEntries.push({
        obj: mesh,
        baseRot: mesh.rotation.clone(),
        phase: i * 0.55,
      });
    }
    this.fallbackShards = group;
    this.shardCluster.add(group);
  }

  public attachAssets(vault: AssetVault): void {
    if (vault.textures.matcapChrome) {
      this.silhouetteMat.uniforms.tMatcap.value = vault.textures.matcapChrome;
    }

    if (vault.models.glassShards && !this.loadedShardsClone) {
      const clone = vault.models.glassShards.clone();
      const focalHand = clone.getObjectByName('CrimsonFocalSilhouette');

      if (focalHand) {
        clone.remove(focalHand);
        focalHand.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.material = this.silhouetteMat;
          }
        });
        if (this.fallbackSilhouette) {
          this.silhouetteGroup.remove(this.fallbackSilhouette);
          this.fallbackSilhouette.traverse((c) => {
            const m = c as THREE.Mesh;
            if (m.geometry) m.geometry.dispose();
          });
          this.fallbackSilhouette = null;
        }
        this.loadedSilhouetteClone = new THREE.Group();
        this.loadedSilhouetteClone.add(focalHand);
        this.silhouetteGroup.add(this.loadedSilhouetteClone);
      } else if (vault.models.loaderHandMonolith && !this.loadedSilhouetteClone) {
        const handClone = vault.models.loaderHandMonolith.clone();
        handClone.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.material = this.silhouetteMat;
          }
        });
        if (this.fallbackSilhouette) {
          this.silhouetteGroup.remove(this.fallbackSilhouette);
          this.fallbackSilhouette.traverse((c) => {
            const m = c as THREE.Mesh;
            if (m.geometry) m.geometry.dispose();
          });
          this.fallbackSilhouette = null;
        }
        this.loadedSilhouetteClone = handClone;
        this.silhouetteGroup.add(handClone);
      }

      this.shardEntries.length = 0;
      let idx = 0;
      clone.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.material = this.refractionMat;
          this.shardEntries.push({
            obj: mesh,
            baseRot: mesh.rotation.clone(),
            phase: idx++ * 0.47,
          });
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
    const lerpFactor = 1 - Math.exp(-3.8 * safeDt); // ~0.06 at 60Hz
    this.smoothParallaxX += (pointerNdcX - this.smoothParallaxX) * lerpFactor;
    this.smoothParallaxY += (pointerNdcY - this.smoothParallaxY) * lerpFactor;

    const localT = Math.max(0, Math.min(1, (progress - 0.16) / 0.2));

    this.curtainMat.uniforms.uTime.value = elapsed;
    (this.curtainMat.uniforms.uPointer.value as THREE.Vector2).set(
      this.smoothParallaxX,
      this.smoothParallaxY
    );
    this.silhouetteMat.uniforms.uTime.value = elapsed;
    this.dustMat.uniforms.uTime.value = elapsed;

    this.silhouetteGroup.rotation.y = Math.sin(elapsed * 0.38) * 0.22 + this.smoothParallaxX * 0.28;
    this.silhouetteGroup.rotation.x = -this.smoothParallaxY * 0.14;
    this.silhouetteGroup.position.y = 0.28 + Math.sin(elapsed * 0.9) * 0.06;

    this.camera.position.z = 5.65 - localT * 0.95;
    this.camera.position.x = this.smoothParallaxX * 0.28;
    this.camera.position.y = this.smoothParallaxY * 0.18;
    this.camera.lookAt(0, 0, -0.3);

    // 1. Render background crimson velvet + sculpted focal silhouette into sceneFBO
    renderer.setRenderTarget(this.sceneFBO);
    renderer.clear();
    renderer.render(this.bgScene, this.camera);

    // 2. Animate crystal shard cluster & refract sceneFBO in foreground pass
    this.shardCluster.rotation.y = this.smoothParallaxX * 0.42 + elapsed * 0.08 + localT * 0.45;
    this.shardCluster.rotation.x = -this.smoothParallaxY * 0.28 + Math.sin(elapsed * 0.45) * 0.05;

    for (let i = 0; i < this.shardEntries.length; i++) {
      const entry = this.shardEntries[i];
      entry.obj.rotation.x = entry.baseRot.x + Math.sin(elapsed * 0.55 + entry.phase) * 0.12;
      entry.obj.rotation.y = entry.baseRot.y + elapsed * 0.14;
    }

    this.refractionMat.uniforms.tScene.value = this.sceneFBO.texture;
    this.refractionMat.uniforms.uChromaticAberration.value =
      0.42 + Math.min(0.5, Math.abs(velocity) * 0.65);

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
  }
}
