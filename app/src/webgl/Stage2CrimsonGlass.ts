import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import fullscreenVert from '../shaders/fullscreen.vert.glsl';
import curtainFrag from '../shaders/curtain.frag.glsl';
import matcapRimVert from '../shaders/matcapRim.vert.glsl';
import matcapRimFrag from '../shaders/matcapRim.frag.glsl';
import refractionFrag from '../shaders/refraction.frag.glsl';
import type { AssetVault } from './AssetVault';
import { createAsymmetricGlassShardGeometry } from './GlassShardFactory';
import type { WorldNarrativeText } from './TextPass';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface ShardEntry {
  obj: THREE.Mesh;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  impulseDir: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  phase: number;
}

/**
 * Stage 2 — Gate 2 & Crimson Refraction (t: 0.16 -> 0.33)
 * Warm skin-shaded hand holding a glowing surface orb that inverts daylight into
 * deep crimson obsidian (#4A0412 -> #140206) and shatters razor-thin asymmetric
 * GlassShardFactory splinters across both sides of WorldNarrativeText (z = -0.35).
 */
export class Stage2CrimsonGlass {
  private sceneFBO: THREE.WebGLRenderTarget;

  private readonly bgScene = new THREE.Scene();
  private readonly glassScene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 50);
  private readonly quadGeo = new THREE.PlaneGeometry(2, 2);

  private readonly curtainMat: THREE.ShaderMaterial;
  private readonly blitMat: THREE.ShaderMaterial;
  private readonly handMat: THREE.ShaderMaterial;
  private readonly orbMat: THREE.ShaderMaterial;
  private readonly orbMesh: THREE.Mesh;
  private readonly orbGeo = new THREE.SphereGeometry(0.18, 28, 28);
  private readonly refractionMat: THREE.ShaderMaterial;

  private readonly silhouetteGroup = new THREE.Group();
  private readonly shardCluster = new THREE.Group();
  private readonly shardEntries: ShardEntry[] = [];
  private readonly shardGeos: THREE.BufferGeometry[] = [];

  private fallbackSilhouette: THREE.Group | null = null;
  private loadedSilhouetteClone: THREE.Object3D | null = null;
  private readonly fingerBones: Array<{ bone: THREE.Bone; baseRotX: number; idx: number }> = [];

  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.ShaderMaterial;

  private readonly scratchBox = new THREE.Box3();
  private readonly scratchCenter = new THREE.Vector3();
  private readonly scratchSize = new THREE.Vector3();
  private readonly bgCream = new THREE.Color('#F5F2EA');
  private readonly bgCrimson = new THREE.Color('#140206');
  private readonly rimCream = new THREE.Color('#FFF4DE');
  private readonly rimCrimson = new THREE.Color('#F87171');
  private readonly curtainCreamHi = new THREE.Color('#EDE6D8');
  private readonly curtainCreamLo = new THREE.Color('#DFD6C5');
  private readonly curtainCrimsonHi = new THREE.Color('#4A0412');
  private readonly curtainCrimsonLo = new THREE.Color('#140206');

  private smoothParallaxX = 0;
  private smoothParallaxY = 0;

  constructor(rtType: THREE.TextureDataType, width: number, height: number) {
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

    // 1. Velvet theatre curtain backdrop (inverts cream daylight -> crimson obsidian on Gate 2)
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

    // 2. Warm studio 3-point lighting + warm human skin subsurface shader
    const studioHemi = new THREE.HemisphereLight(0xffe6ea, 0x1d0409, 0.5);
    const keyLight = new THREE.DirectionalLight(0xfff0f2, 2.3);
    keyLight.position.set(-3.2, 3.6, 4.4);
    const crimsonRimLight = new THREE.DirectionalLight(0xf87171, 3.2);
    crimsonRimLight.position.set(3.8, 1.6, -3.2);
    this.bgScene.add(studioHemi, keyLight, crimsonRimLight);

    this.handMat = new THREE.ShaderMaterial({
      toneMapped: false,
      uniforms: {
        uSkinBase: { value: new THREE.Color('#D9B39B') },
        uSkinShadow: { value: new THREE.Color('#6B3B2E') },
        uRimColor: { value: new THREE.Color('#F87171') },
        uRimPower: { value: 2.35 },
        uSssStrength: { value: 0.48 },
      },
      vertexShader: matcapRimVert,
      fragmentShader: matcapRimFrag,
    });

    this.buildFallbackSilhouette();
    this.silhouetteGroup.position.set(0, -0.14, 0.05);
    this.bgScene.add(this.silhouetteGroup);

    // Glowing Gate 2 orb nestled between the hand's fingers
    this.orbMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uCharge: { value: 0 },
        uOpacity: { value: 1 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform float uCharge;
        uniform float uOpacity;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          if (uOpacity <= 0.01) discard;
          float ndotv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
          float core = pow(ndotv, 1.8);
          float rim = pow(1.0 - ndotv, 2.2);
          float pulse = 0.88 + 0.12 * sin(uTime * (4.0 + uCharge * 10.0));
          vec3 col = mix(vec3(0.97, 0.36, 0.36), vec3(1.4, 0.96, 0.85), core + uCharge * 0.45);
          float alpha = (core * 0.85 + rim * 0.65) * pulse * uOpacity;
          gl_FragColor = vec4(col * (1.2 + uCharge * 1.4), clamp(alpha, 0.0, 1.0));
        }
      `,
    });
    this.orbMesh = new THREE.Mesh(this.orbGeo, this.orbMat);
    this.orbMesh.position.set(0.04, 0.14, 0.36);
    this.bgScene.add(this.orbMesh);

    // Dust motes in spotlight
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

    // 3. Blit pass to copy sceneFBO cleanly to outputTarget before foreground glass shards + text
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

    // 4. Foreground chromatic glass shards (razor-thin asymmetric splinters)
    this.refractionMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: {
        tScene: { value: this.sceneFBO.texture },
        uResolution: { value: new THREE.Vector2(fboW, fboH) },
        uChromaticAberration: { value: 0.45 },
        uRoughness: { value: 0.12 },
        uTime: { value: 0 },
      },
      vertexShader: matcapRimVert,
      fragmentShader: refractionFrag,
    });

    this.buildAsymmetricShards();
    this.glassScene.add(this.shardCluster);

    this.camera.position.set(0, 0, 5.0);
  }

  private buildFallbackSilhouette(): void {
    const group = new THREE.Group();
    const bodyGeo = new THREE.IcosahedronGeometry(0.88, 2);
    bodyGeo.scale(0.75, 1.45, 0.72);
    group.add(new THREE.Mesh(bodyGeo, this.handMat));

    const haloGeo = new THREE.TorusGeometry(1.45, 0.035, 14, 64);
    const halo = new THREE.Mesh(haloGeo, this.handMat);
    halo.rotation.set(0.35, -0.45, 0.15);
    group.add(halo);

    this.fallbackSilhouette = group;
    this.silhouetteGroup.add(group);
  }

  private buildAsymmetricShards(): void {
    const count = 24;
    for (let i = 0; i < count; i++) {
      const rand = (n: number) => {
        const x = Math.sin((i + 1) * 91.7 + n * 173.3) * 43758.5453;
        return x - Math.floor(x);
      };
      const scale = 0.75 + rand(1) * 0.95;
      const geo = createAsymmetricGlassShardGeometry(i + 1, scale, 0.022);
      this.shardGeos.push(geo);

      const mesh = new THREE.Mesh(geo, this.refractionMat);
      const angle = (i / count) * Math.PI * 2 + rand(2) * 0.35;
      const radius = 1.45 + rand(3) * 1.45;
      // Span depths from -1.05 (behind WorldNarrativeText at z=-0.35) to +1.25 (in front!)
      const zDepth = -1.05 + ((i % 6) / 5) * 2.3;
      mesh.position.set(
        Math.cos(angle) * radius,
        Math.sin(angle) * radius * 0.68,
        zDepth
      );
      mesh.rotation.set(rand(4) * Math.PI, rand(5) * Math.PI, rand(6) * Math.PI);
      mesh.renderOrder = zDepth > -0.35 ? 6 : 2;
      this.shardCluster.add(mesh);

      const dir = mesh.position.clone();
      dir.z += 2.2;
      dir.normalize();

      this.shardEntries.push({
        obj: mesh,
        basePos: mesh.position.clone(),
        baseRot: mesh.rotation.clone(),
        impulseDir: dir,
        rotSpeed: new THREE.Vector3(
          (rand(7) - 0.5) * 5.2,
          (rand(8) - 0.5) * 5.6,
          (rand(9) - 0.5) * 4.4
        ),
        phase: i * 0.52,
      });
    }
  }

  private normalizeFocalObject(obj: THREE.Object3D, targetHeight = 2.65): void {
    obj.updateMatrixWorld(true);
    this.scratchBox.setFromObject(obj);
    this.scratchBox.getSize(this.scratchSize);
    this.scratchBox.getCenter(this.scratchCenter);
    const maxDim = Math.max(this.scratchSize.x, this.scratchSize.y, this.scratchSize.z, 0.001);
    const normScale = targetHeight / maxDim;
    obj.scale.multiplyScalar(normScale);
    obj.position.set(
      -this.scratchCenter.x * normScale,
      -this.scratchCenter.y * normScale,
      -this.scratchCenter.z * normScale
    );
  }

  public attachAssets(vault: AssetVault): void {
    if (vault.envMaps.studio) {
      this.bgScene.environment = vault.envMaps.studio;
      this.bgScene.environmentIntensity = 0.85;
      this.glassScene.environment = vault.envMaps.studio;
      this.glassScene.environmentIntensity = 0.85;
    }

    if (vault.models.loaderHandMonolith && !this.loadedSilhouetteClone) {
      const handClone = SkeletonUtils.clone(vault.models.loaderHandMonolith);
      this.fingerBones.length = 0;
      let boneIdx = 0;
      handClone.traverse((child) => {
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
      this.normalizeFocalObject(handClone, 2.65);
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
    pointerNdcY: number,
    gate2Charge = 0,
    gate2Broken = false,
    shardExplosion = 0,
    narrativeText?: WorldNarrativeText
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    const lerpFactor = 1 - Math.exp(-3.8 * safeDt);
    this.smoothParallaxX += (pointerNdcX - this.smoothParallaxX) * lerpFactor;
    this.smoothParallaxY += (pointerNdcY - this.smoothParallaxY) * lerpFactor;

    const localT = Math.max(0, Math.min(1, (progress - 0.16) / 0.17));

    // Emotional whiplash: invert warm cream daylight -> deep crimson obsidian as Gate 2 charges/breaks or scrolls past 0.19
    const scrollDarken = smoothstep(0.165, 0.215, progress);
    const crimsonMix = gate2Broken ? 1.0 : Math.min(1, Math.max(scrollDarken, gate2Charge));

    (this.bgScene.background as THREE.Color).lerpColors(this.bgCream, this.bgCrimson, crimsonMix);
    (this.curtainMat.uniforms.uHighlightColor.value as THREE.Color).lerpColors(
      this.curtainCreamHi,
      this.curtainCrimsonHi,
      crimsonMix
    );
    (this.curtainMat.uniforms.uShadowColor.value as THREE.Color).lerpColors(
      this.curtainCreamLo,
      this.curtainCrimsonLo,
      crimsonMix
    );
    (this.handMat.uniforms.uRimColor.value as THREE.Color).lerpColors(
      this.rimCream,
      this.rimCrimson,
      crimsonMix
    );

    const curlDrive = Math.min(1, localT * 0.55 + gate2Charge * 0.45 + Math.min(0.35, Math.abs(velocity) * 0.5));
    for (let i = 0; i < this.fingerBones.length; i++) {
      const fb = this.fingerBones[i];
      fb.bone.rotation.x =
        fb.baseRotX + 0.08 + curlDrive * 0.28 + Math.sin(elapsed * 1.4 + fb.idx * 0.45) * 0.04;
    }

    this.curtainMat.uniforms.uTime.value = elapsed;
    (this.curtainMat.uniforms.uPointer.value as THREE.Vector2).set(
      this.smoothParallaxX,
      this.smoothParallaxY
    );
    this.dustMat.uniforms.uTime.value = elapsed;

    // Orb sits between fingers prior to shatter
    const orbVis = gate2Broken ? Math.max(0, 1 - localT * 3.5) : Math.max(0, 1 - smoothstep(0.22, 0.26, progress));
    this.orbMesh.visible = orbVis > 0.01;
    this.orbMesh.scale.setScalar(0.85 + gate2Charge * 0.75 + Math.sin(elapsed * 3.5) * 0.06);
    this.orbMesh.position.set(
      0.04 + this.smoothParallaxX * 0.06,
      0.14 + Math.sin(elapsed * 0.9) * 0.04,
      0.38
    );
    this.orbMat.uniforms.uTime.value = elapsed;
    this.orbMat.uniforms.uCharge.value = gate2Charge;
    this.orbMat.uniforms.uOpacity.value = orbVis;

    this.silhouetteGroup.rotation.y = Math.sin(elapsed * 0.38) * 0.22 + this.smoothParallaxX * 0.28;
    this.silhouetteGroup.rotation.x = -this.smoothParallaxY * 0.14;
    this.silhouetteGroup.position.y = -0.14 + Math.sin(elapsed * 0.9) * 0.05;

    this.camera.position.z = 4.9 - localT * 1.1;
    this.camera.position.x = this.smoothParallaxX * 0.26;
    this.camera.position.y = this.smoothParallaxY * 0.16;
    this.camera.lookAt(0, 0.02, -0.35);

    // 1. Render backdrop + warm skin hand into sceneFBO
    renderer.setRenderTarget(this.sceneFBO);
    renderer.clear();
    renderer.render(this.bgScene, this.camera);

    // 2. Animate razor-thin asymmetric glass splinters & interleave with WorldNarrativeText at z = -0.35
    this.shardCluster.rotation.y = this.smoothParallaxX * 0.2 + elapsed * 0.045 + localT * 0.22;
    this.shardCluster.rotation.x = -this.smoothParallaxY * 0.16 + Math.sin(elapsed * 0.45) * 0.04;

    const explodeBurst = Math.sin(Math.min(1, shardExplosion) * Math.PI) * 2.4;
    for (let i = 0; i < this.shardEntries.length; i++) {
      const entry = this.shardEntries[i];
      entry.obj.position.set(
        entry.basePos.x + entry.impulseDir.x * explodeBurst,
        entry.basePos.y + entry.impulseDir.y * explodeBurst * 0.72,
        entry.basePos.z + entry.impulseDir.z * explodeBurst * 1.35
      );
      entry.obj.rotation.x =
        entry.baseRot.x + Math.sin(elapsed * 0.55 + entry.phase) * 0.16 + entry.rotSpeed.x * explodeBurst * 0.4;
      entry.obj.rotation.y =
        entry.baseRot.y + elapsed * 0.22 + entry.rotSpeed.y * explodeBurst * 0.4;
      entry.obj.rotation.z =
        entry.baseRot.z + Math.cos(elapsed * 0.45 + entry.phase) * 0.1 + entry.rotSpeed.z * explodeBurst * 0.4;
    }

    this.refractionMat.uniforms.tScene.value = this.sceneFBO.texture;
    this.refractionMat.uniforms.uTime.value = elapsed;
    this.refractionMat.uniforms.uChromaticAberration.value =
      0.45 + Math.min(0.55, Math.abs(velocity) * 0.65) + gate2Charge * 0.35;

    if (narrativeText && narrativeText.mesh.parent !== this.glassScene) {
      this.glassScene.add(narrativeText.mesh);
    }

    renderer.setRenderTarget(outputTarget);
    renderer.clear();
    renderer.render(this.glassScene, this.camera);
  }

  public dispose(): void {
    this.sceneFBO.dispose();
    this.quadGeo.dispose();
    this.orbGeo.dispose();
    this.curtainMat.dispose();
    this.blitMat.dispose();
    this.handMat.dispose();
    this.orbMat.dispose();
    this.refractionMat.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    if (this.fallbackSilhouette) {
      this.fallbackSilhouette.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    }
    for (const geo of this.shardGeos) {
      geo.dispose();
    }
  }
}
