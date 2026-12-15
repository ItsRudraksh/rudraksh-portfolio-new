import * as THREE from 'three';
import type { AssetVault } from './AssetVault';
import { createAsymmetricGlassShardGeometry } from './GlassShardFactory';
import type { WorldNarrativeText } from './TextPass';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface ShatterShardState {
  mesh: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  baseScale: THREE.Vector3;
  impulseDir: THREE.Vector3;
  rotSpeed: THREE.Vector3;
}

interface CloudSpriteState {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  partDirX: number;
  partDirY: number;
  baseScale: number;
}

/**
 * Stage 4 — Gate 3 & Into Daylight (t: 0.52 -> 0.66)
 * Concentric aperture rings charge up on Gate 3 hold and blast through parting
 * sunlit clouds + razor-thin asymmetric shards straight onto the Citadel,
 * interleaving clouds in front of and behind WorldNarrativeText (Rudraksh Kapoor / Six systems).
 */
export class Stage4PortalBreach {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 80);

  private readonly shatterGroup = new THREE.Group();
  private readonly tunnelGroup = new THREE.Group();
  private readonly apertureGroup = new THREE.Group();
  private readonly cloudGroup = new THREE.Group();
  private readonly shardStates: ShatterShardState[] = [];
  private readonly cloudSprites: CloudSpriteState[] = [];
  private readonly apertureRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; baseR: number }> = [];
  private readonly shardGeos: THREE.BufferGeometry[] = [];
  private readonly ringGeos: THREE.BufferGeometry[] = [];

  private readonly shardMat: THREE.MeshStandardMaterial;
  private readonly ribPbrMat: THREE.MeshStandardMaterial;
  private readonly stripEmissiveMat: THREE.MeshStandardMaterial;
  private readonly cloudGeo = new THREE.PlaneGeometry(4.2, 2.8);
  private readonly cloudMat: THREE.ShaderMaterial;

  private readonly tunnelKeyLight: THREE.PointLight;
  private readonly portalRimLight: THREE.PointLight;

  private readonly portalGlowGeo = new THREE.PlaneGeometry(14, 14);
  private readonly portalGlowMat: THREE.ShaderMaterial;
  private readonly portalGlowMesh: THREE.Mesh;

  private readonly streakCount = 140;
  private readonly streakGeo: THREE.BufferGeometry;
  private readonly streakMat: THREE.ShaderMaterial;

  private readonly bgObsidian = new THREE.Color('#0E2822');
  private readonly bgDaylight = new THREE.Color('#C4DCEB');
  private readonly bgBrightSky = new THREE.Color('#D4E8F2');
  private readonly scratchBg = new THREE.Color();

  private currentFov = 45;

  constructor() {
    this.scene.background = new THREE.Color('#DCECF5');

    const tunnelAmbient = new THREE.HemisphereLight(0xeef8ff, 0x7aa4a8, 0.85);
    const tunnelAccentDir = new THREE.DirectionalLight(0xfffaf0, 1.45);
    tunnelAccentDir.position.set(2.4, 3.2, 5.0);
    this.tunnelKeyLight = new THREE.PointLight(0x10e080, 14.0, 28, 1.5);
    this.tunnelKeyLight.position.set(0, 0.4, -1.5);
    this.portalRimLight = new THREE.PointLight(0x5eead4, 18.0, 34, 1.35);
    this.portalRimLight.position.set(0, 0.5, -19.5);
    this.scene.add(tunnelAmbient, tunnelAccentDir, this.tunnelKeyLight, this.portalRimLight);

    // Translucent frosted glass shard PBR
    this.shardMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#CBE6DF'),
      metalness: 0.45,
      roughness: 0.14,
      envMapIntensity: 1.5,
      emissive: new THREE.Color('#0F766E'),
      emissiveIntensity: 0.25,
      side: THREE.DoubleSide,
    });

    this.ribPbrMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#132421'),
      metalness: 0.78,
      roughness: 0.2,
      envMapIntensity: 1.4,
    });

    this.stripEmissiveMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#10E080'),
      emissive: new THREE.Color('#10E080'),
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.1,
      toneMapped: false,
    });

    // Soft volumetric parting cloud shader (for sprites in front of & behind WorldNarrativeText)
    this.cloudMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.85 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          vec2 c = (vUv - 0.5) * vec2(1.0, 1.35);
          float n = vnoise(vUv * 4.5 + uTime * 0.08) * 0.22 + vnoise(vUv * 9.0 - uTime * 0.12) * 0.11;
          float r = length(c) - n * 0.45;
          float puff = 1.0 - smoothstep(0.14, 0.52, r);
          if (puff <= 0.01) discard;
          vec3 col = mix(vec3(0.86, 0.92, 0.96), vec3(1.0, 0.99, 0.97), puff);
          gl_FragColor = vec4(col, puff * uOpacity);
        }
      `,
    });

    this.buildAsymmetricShatter();
    this.buildConcentricAperture();
    this.buildPartingClouds();
    this.scene.add(this.shatterGroup, this.tunnelGroup, this.apertureGroup, this.cloudGroup);

    // Sunlit exit portal aura at far end
    this.portalGlowMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uProgress: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uProgress;
        varying vec2 vUv;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          if (r > 1.0) discard;
          float core = exp(-r * r * 5.2);
          float halo = exp(-r * r * 1.9) * 0.55;
          vec3 col = mix(vec3(0.25, 0.85, 0.72), vec3(1.15, 1.1, 1.0), core);
          float alpha = clamp((core + halo) * (0.55 + uProgress * 0.45), 0.0, 1.0);
          gl_FragColor = vec4(col * (1.1 + uProgress * 0.7), alpha);
        }
      `,
    });
    this.portalGlowMesh = new THREE.Mesh(this.portalGlowGeo, this.portalGlowMat);
    this.portalGlowMesh.position.set(0, 0, -21.5);
    this.scene.add(this.portalGlowMesh);

    // Subtle speed bokeh
    const pos = new Float32Array(this.streakCount * 3);
    const phases = new Float32Array(this.streakCount);
    for (let i = 0; i < this.streakCount; i++) {
      const angle = (i / this.streakCount) * Math.PI * 2 * 5;
      const rad = 1.6 + (i % 7) * 0.3;
      pos[i * 3] = Math.cos(angle) * rad;
      pos[i * 3 + 1] = Math.sin(angle) * rad;
      pos[i * 3 + 2] = 1.0 - (i / this.streakCount) * 24.0;
      phases[i] = i * 0.37;
    }
    this.streakGeo = new THREE.BufferGeometry();
    this.streakGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.streakGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    this.streakMat = new THREE.ShaderMaterial({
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
          float pulse = 0.78 + 0.22 * sin(uTime * 4.0 + aPhase);
          gl_PointSize = (22.0 * pulse) / max(-mv.z, 0.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r2 = dot(d, d);
          if (r2 > 0.25) discard;
          float glow = exp(-r2 * 16.0);
          gl_FragColor = vec4(vec3(0.25, 0.78, 0.68) * glow, glow * 0.55);
        }
      `,
    });
    this.scene.add(new THREE.Points(this.streakGeo, this.streakMat));

    this.camera.position.set(0, 0, 3.8);
  }

  private buildAsymmetricShatter(): void {
    const count = 28;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 * 2.1;
      const r = 1.15 + (i / count) * 2.1;
      const geo = createAsymmetricGlassShardGeometry(i + 21, 0.55 + (i % 4) * 0.18, 0.022);
      this.shardGeos.push(geo);
      const mesh = new THREE.Mesh(geo, this.shardMat);
      mesh.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.65, ((i % 5) - 2) * 0.22);
      mesh.rotation.set(i * 0.5, i * 0.8, i * 0.3);
      this.shatterGroup.add(mesh);

      const dir = mesh.position.clone();
      if (dir.lengthSq() < 0.001) dir.set(1, 0, 0.3);
      dir.z += 0.35;
      dir.normalize();

      this.shardStates.push({
        mesh,
        basePos: mesh.position.clone(),
        baseRot: mesh.rotation.clone(),
        baseScale: mesh.scale.clone(),
        impulseDir: dir,
        rotSpeed: new THREE.Vector3(
          Math.sin(i * 1.3) * 3.5,
          Math.cos(i * 1.9) * 3.8,
          Math.sin(i * 2.7) * 2.6
        ),
      });
    }
  }

  private buildConcentricAperture(): void {
    const radii = [1.15, 1.65, 2.2, 2.85];
    for (let i = 0; i < radii.length; i++) {
      const r = radii[i];
      const geo = new THREE.RingGeometry(r - 0.028, r, 72);
      this.ringGeos.push(geo);
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? new THREE.Color('#0F766E') : new THREE.Color('#10E080'),
        transparent: true,
        opacity: 0.45 - i * 0.07,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.position.set(0, 0, -3.5 - i * 1.4);
      this.apertureGroup.add(ring);
      this.apertureRings.push({ mesh: ring, mat, baseR: r });
    }
  }

  private buildPartingClouds(): void {
    const count = 14;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + 0.2;
      // Keep clouds outside central headline zone so dark-ink text reads crisply
      const rad = 2.65 + (i % 3) * 0.85;
      const mesh = new THREE.Mesh(this.cloudGeo, this.cloudMat);
      const bx = Math.cos(angle) * rad;
      const by = Math.sin(angle) * rad * 0.72;
      // Offset relative to camera focal plane: some in front of text, some behind text
      const bz = i % 2 === 0 ? -3.4 : -6.2;
      const scale = 0.85 + (i % 4) * 0.28;
      mesh.position.set(bx, by, bz);
      mesh.scale.setScalar(scale);
      mesh.renderOrder = i % 2 === 0 ? 6 : 2;
      this.cloudGroup.add(mesh);

      this.cloudSprites.push({
        mesh,
        baseX: bx,
        baseY: by,
        baseZ: bz,
        partDirX: Math.cos(angle),
        partDirY: Math.sin(angle),
        baseScale: scale,
      });
    }
  }

  public attachAssets(vault: AssetVault): void {
    if (vault.envMaps.dawn) {
      this.scene.environment = vault.envMaps.dawn;
      this.scene.environmentIntensity = 1.1;
    }
  }

  public precompile(renderer: THREE.WebGLRenderer): void {
    renderer.compile(this.scene, this.camera);
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
  }

  public getExposure(progress: number): number {
    const rampUp = smoothstep(0.635, 0.658, progress);
    const rampDown = smoothstep(0.658, 0.70, progress);
    return 1.04 + rampUp * 0.36 - rampDown * 0.32;
  }

  public render(
    renderer: THREE.WebGLRenderer,
    outputTarget: THREE.WebGLRenderTarget,
    progress: number,
    elapsed: number,
    pointerNdcX: number,
    pointerNdcY: number,
    gate3Charge = 0,
    narrativeText?: WorldNarrativeText
  ): void {
    const p = Math.max(0, Math.min(1, (progress - 0.52) / 0.14));

    const explodeT = Math.min(1, p * 1.45);
    const explodeEase = 1 - Math.pow(1 - explodeT, 2.4);
    const shrink = p > 0.65 ? Math.max(0.001, 1 - smoothstep(0.65, 0.96, p)) : 1;

    this.streakMat.uniforms.uTime.value = elapsed;
    this.portalGlowMat.uniforms.uProgress.value = p;
    this.cloudMat.uniforms.uTime.value = elapsed;

    for (let i = 0; i < this.shardStates.length; i++) {
      const s = this.shardStates[i];
      s.mesh.position.set(
        s.basePos.x + s.impulseDir.x * explodeEase * 2.2,
        s.basePos.y + s.impulseDir.y * explodeEase * 1.4,
        s.basePos.z - p * 17.6 - 1.65 + s.impulseDir.z * explodeEase * 1.4
      );
      s.mesh.rotation.set(
        s.baseRot.x + s.rotSpeed.x * explodeEase,
        s.baseRot.y + s.rotSpeed.y * explodeEase,
        s.baseRot.z + s.rotSpeed.z * explodeEase
      );
      s.mesh.scale.copy(s.baseScale).multiplyScalar(shrink * 0.85);
    }

    // Background quickly clears into bright sunlit sky (#DCECF5 -> #EDF4F8) so dark ink headlines read clearly
    if (p < 0.15) {
      this.scratchBg.lerpColors(this.bgObsidian, this.bgDaylight, p / 0.15);
    } else {
      this.scratchBg.lerpColors(this.bgDaylight, this.bgBrightSky, smoothstep(0.15, 0.85, p));
    }
    (this.scene.background as THREE.Color).copy(this.scratchBg);

    // FOV warps 45 -> 74 -> 40
    const nextFov =
      p < 0.55
        ? 45 + 29 * smoothstep(0, 0.55, p)
        : 74 - 34 * smoothstep(0.55, 1.0, p);
    if (Math.abs(nextFov - this.currentFov) > 0.01) {
      this.currentFov = nextFov;
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    const camZ = 3.8 - p * 18.2;
    this.camera.position.set(
      pointerNdcX * 0.32 * (1 - p * 0.6),
      pointerNdcY * 0.22 * (1 - p * 0.6),
      camZ
    );
    this.camera.lookAt(0, 0, camZ - 8.0);
    this.tunnelKeyLight.position.set(0, 0.35, camZ - 4.8);

    // Concentric Gate 3 aperture rings track ahead of the camera and charge up
    const ringCharge = Math.max(gate3Charge, smoothstep(0.45, 0.95, p));
    for (let i = 0; i < this.apertureRings.length; i++) {
      const rObj = this.apertureRings[i];
      rObj.mesh.position.z = camZ - 4.4 - i * 0.65;
      const scale = 1.0 - ringCharge * 0.22 + Math.sin(elapsed * 2.2 + i) * 0.03;
      rObj.mesh.scale.setScalar(Math.max(0.25, scale));
      rObj.mesh.rotation.z = elapsed * (0.25 + i * 0.12) * (i % 2 === 0 ? 1 : -1);
      rObj.mat.opacity = (0.35 + ringCharge * 0.55) * (1 - smoothstep(0.82, 1.0, p));
    }

    // Parting sunlit cloud sprites interleave in front of and behind WorldNarrativeText
    const cloudPart = Math.max(gate3Charge * 0.65, smoothstep(0.55, 1.0, p));
    for (let i = 0; i < this.cloudSprites.length; i++) {
      const c = this.cloudSprites[i];
      const zOffset = i % 2 === 0 ? -3.4 : -5.8; // in front of vs behind text plane (camZ - 4.6)
      c.mesh.position.set(
        c.baseX + c.partDirX * cloudPart * 4.5 + Math.sin(elapsed * 0.3 + i) * 0.18,
        c.baseY + c.partDirY * cloudPart * 2.8,
        camZ + zOffset
      );
      c.mesh.scale.setScalar(c.baseScale * (1 + cloudPart * 0.35));
    }
    this.cloudMat.uniforms.uOpacity.value = 0.78 * (1 - smoothstep(0.84, 1.0, p));

    // Position WorldNarrativeText cleanly at center-stage between clouds
    if (narrativeText) {
      if (narrativeText.mesh.parent !== this.scene) {
        this.scene.add(narrativeText.mesh);
      }
      narrativeText.mesh.position.set(0, 0, camZ - 4.4);
    }

    renderer.setRenderTarget(outputTarget);
    renderer.clear();
    renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.shardMat.dispose();
    this.ribPbrMat.dispose();
    this.stripEmissiveMat.dispose();
    this.cloudGeo.dispose();
    this.cloudMat.dispose();
    this.portalGlowGeo.dispose();
    this.portalGlowMat.dispose();
    this.streakGeo.dispose();
    this.streakMat.dispose();
    for (const g of this.shardGeos) g.dispose();
    for (const g of this.ringGeos) g.dispose();
    for (const r of this.apertureRings) r.mat.dispose();
  }
}
