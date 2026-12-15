import * as THREE from 'three';
import type { HandPoseId } from '../timeline/masterTimeline';
import type { AssetVault } from './AssetVault';
import { HandRigController } from './HandRigController';
import { applyHandXRayToStandardMaterial, type XRaySharedUniforms } from './HandXRayMaterial';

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

/**
 * Stage 4 — Signal Tunnel & Non-Euclidean Stencil Breach (t: 0.54 -> 0.68)
 * The 17-bone hand reaches into the obsidian portal_tunnel.glb aperture
 * (TUNNEL_REACH -> PART_AND_RELEASE) while all 16 SignalStrip_00..15 rings pulse
 * into a hollow octagonal doorway framing the live 3D Citadel via stencil buffer.
 */
export class Stage4PortalBreach {
  private readonly scene = new THREE.Scene();
  private readonly apertureScene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 80);

  private readonly shatterGroup = new THREE.Group();
  private readonly tunnelGroup = new THREE.Group();
  private readonly handGroup = new THREE.Group();
  private readonly shardStates: ShatterShardState[] = [];
  private readonly stripMats: THREE.MeshStandardMaterial[] = [];

  private fallbackShatter: THREE.Group | null = null;
  private fallbackTunnel: THREE.Group | null = null;
  private loadedShatterClone: THREE.Group | null = null;
  private loadedTunnelClone: THREE.Group | null = null;
  private handRig: HandRigController | null = null;

  private readonly shardMat: THREE.MeshStandardMaterial;
  private readonly ribPbrMat: THREE.MeshStandardMaterial;
  private readonly handPbrMat: THREE.MeshStandardMaterial;

  private readonly tunnelKeyLight: THREE.PointLight;
  private readonly portalRimLight: THREE.PointLight;

  // Hollow octagonal doorway edge ring + stencil mask at z = -22.2
  private readonly portalFrameGeo = new THREE.RingGeometry(1.66, 1.92, 8);
  private readonly portalFrameMat: THREE.MeshStandardMaterial;
  private readonly portalFrameMesh: THREE.Mesh;

  private readonly apertureMaskGeo = new THREE.CircleGeometry(1.78, 8);
  private readonly apertureMaskMat: THREE.MeshBasicMaterial;
  public readonly apertureMaskMesh: THREE.Mesh;

  private readonly streakCount = 180;
  private readonly streakGeo: THREE.BufferGeometry;
  private readonly streakMat: THREE.ShaderMaterial;

  private readonly bgObsidian = new THREE.Color('#060D0B');
  private readonly bgTunnel = new THREE.Color('#0B221D');
  private readonly bgDaylight = new THREE.Color('#18233C');
  private readonly emeraldStripCol = new THREE.Color('#1FB885');
  private readonly ivoryStripCol = new THREE.Color('#F3EFE6');
  private readonly scratchBg = new THREE.Color();
  private readonly scratchStripCol = new THREE.Color();
  private readonly scratchBox = new THREE.Box3();
  private readonly scratchSize = new THREE.Vector3();
  private readonly scratchCenter = new THREE.Vector3();

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerVec2 = new THREE.Vector2();

  private currentFov = 45;
  private poseOverride: HandPoseId | null = null;
  private activePoseName = 'TUNNEL_REACH';

  constructor(xrayUniforms: XRaySharedUniforms) {
    this.scene.background = new THREE.Color('#060D0B');

    const tunnelAmbient = new THREE.HemisphereLight(0x98e6d0, 0x050c0a, 0.45);
    const tunnelAccentDir = new THREE.DirectionalLight(0xc2ece0, 1.15);
    tunnelAccentDir.position.set(2.4, 3.2, 5.0);
    this.tunnelKeyLight = new THREE.PointLight(0x1fb885, 22.0, 28, 1.5);
    this.tunnelKeyLight.position.set(0, 0.4, -1.5);
    this.portalRimLight = new THREE.PointLight(0x1fb885, 18.0, 34, 1.35);
    this.portalRimLight.position.set(0, 0.5, -19.5);
    this.scene.add(tunnelAmbient, tunnelAccentDir, this.tunnelKeyLight, this.portalRimLight);

    this.shardMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#13201c'),
      metalness: 0.85,
      roughness: 0.14,
      envMapIntensity: 1.6,
      emissive: new THREE.Color('#0B4F39'),
      emissiveIntensity: 0.42,
      side: THREE.DoubleSide,
    });

    this.ribPbrMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#09110F'),
      metalness: 0.92,
      roughness: 0.14,
      envMapIntensity: 1.8,
    });

    this.handPbrMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#13201C'),
      metalness: 0.42,
      roughness: 0.2,
      envMapIntensity: 1.6,
      emissive: new THREE.Color('#0E4A36'),
      emissiveIntensity: 0.35,
    });
    applyHandXRayToStandardMaterial(this.handPbrMat, xrayUniforms);

    this.buildFallbackShatter();
    this.buildFallbackTunnel();
    this.scene.add(this.shatterGroup);
    this.scene.add(this.tunnelGroup);
    this.scene.add(this.handGroup);

    // Hollow octagonal mineral-emerald portal doorway frame (center 100% open)
    this.portalFrameMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0D3B2C'),
      emissive: new THREE.Color('#1FB885'),
      emissiveIntensity: 1.55,
      roughness: 0.2,
      metalness: 0.55,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.portalFrameMesh = new THREE.Mesh(this.portalFrameGeo, this.portalFrameMat);
    this.portalFrameMesh.position.set(0, 0, -22.2);
    this.portalFrameMesh.rotation.z = Math.PI / 8;
    this.scene.add(this.portalFrameMesh);

    // Octagonal stencil mask (stamped only in stencil pass with colorWrite/depthWrite false)
    this.apertureMaskMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilFail: THREE.KeepStencilOp,
      stencilZFail: THREE.KeepStencilOp,
      stencilZPass: THREE.ReplaceStencilOp,
    });
    this.apertureMaskMesh = new THREE.Mesh(this.apertureMaskGeo, this.apertureMaskMat);
    this.apertureMaskMesh.position.set(0, 0, -22.2);
    this.apertureMaskMesh.rotation.z = Math.PI / 8;
    this.apertureScene.add(this.apertureMaskMesh);

    // Tunnel speed bokeh particles
    const pos = new Float32Array(this.streakCount * 3);
    const phases = new Float32Array(this.streakCount);
    for (let i = 0; i < this.streakCount; i++) {
      const angle = (i / this.streakCount) * Math.PI * 2 * 5;
      const rad = 1.45 + (i % 7) * 0.28;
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
          gl_PointSize = (26.0 * pulse) / max(-mv.z, 0.5);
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
          gl_FragColor = vec4(vec3(0.32, 0.92, 0.72) * glow * 1.4, glow * 0.85);
        }
      `,
    });
    this.scene.add(new THREE.Points(this.streakGeo, this.streakMat));

    this.camera.position.set(0, 0, 3.8);
  }

  private createStripMaterial(): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1FB885'),
      emissive: new THREE.Color('#1FB885'),
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.1,
      toneMapped: false,
    });
    this.stripMats.push(mat);
    return mat;
  }

  private registerShardMesh(mesh: THREE.Object3D, idx: number): void {
    const basePos = mesh.position.clone();
    const baseRot = mesh.rotation.clone();
    const baseScale = mesh.scale.clone();

    const dir = basePos.clone();
    if (dir.lengthSq() < 0.001) {
      dir.set(Math.cos(idx * 1.7), Math.sin(idx * 2.3), 0.3);
    }
    dir.z += 0.35;
    dir.normalize();

    const rotSpeed = new THREE.Vector3(
      Math.sin(idx * 1.3) * 3.5,
      Math.cos(idx * 1.9) * 3.8,
      Math.sin(idx * 2.7) * 2.6
    );

    this.shardStates.push({
      mesh,
      basePos,
      baseRot,
      baseScale,
      impulseDir: dir,
      rotSpeed,
    });
  }

  private buildFallbackShatter(): void {
    const group = new THREE.Group();
    const count = 42;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 * 2.4;
      const r = 0.25 + (i / count) * 2.4;
      const geo = new THREE.IcosahedronGeometry(0.16 + (i % 4) * 0.06, 0);
      const mesh = new THREE.Mesh(geo, this.shardMat);
      mesh.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.65, ((i % 5) - 2) * 0.14);
      mesh.rotation.set(i * 0.5, i * 0.8, i * 0.3);
      mesh.scale.set(1.2, 0.6, 0.14);
      group.add(mesh);
      this.registerShardMesh(mesh, i);
    }
    this.fallbackShatter = group;
    this.shatterGroup.add(group);
  }

  private buildFallbackTunnel(): void {
    const group = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const ringGeo = new THREE.TorusGeometry(2.3 - i * 0.04, 0.12, 8, 8);
      const rib = new THREE.Mesh(ringGeo, this.ribPbrMat);
      rib.position.set(0, 0, -i * 1.45);
      rib.rotation.z = i * 0.22;
      group.add(rib);

      const stripGeo = new THREE.TorusGeometry(2.16 - i * 0.04, 0.022, 6, 8);
      const strip = new THREE.Mesh(stripGeo, this.createStripMaterial());
      strip.position.set(0, 0, -i * 1.45 + 0.06);
      strip.rotation.z = i * 0.22;
      group.add(strip);
    }
    this.fallbackTunnel = group;
    this.tunnelGroup.add(group);
  }

  public attachAssets(vault: AssetVault): void {
    if (vault.envMaps.warehouse) {
      this.scene.environment = vault.envMaps.warehouse;
      this.scene.environmentIntensity = 1.35;
    }

    if (vault.models.loaderHandMonolith && !this.handRig) {
      this.handRig = new HandRigController(vault.models.loaderHandMonolith, this.handPbrMat, 1.95);
      this.handGroup.add(this.handRig.root);
    }

    if (vault.models.shatterShards && !this.loadedShatterClone) {
      const clone = vault.models.shatterShards.clone();
      this.shardStates.length = 0;
      let idx = 0;
      clone.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.material = this.shardMat;
          this.registerShardMesh(mesh, idx++);
        }
      });

      if (this.fallbackShatter) {
        this.shatterGroup.remove(this.fallbackShatter);
        this.fallbackShatter.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
        });
        this.fallbackShatter = null;
      }
      this.loadedShatterClone = clone;
      this.shatterGroup.add(clone);
    }

    if (vault.models.portalTunnel && !this.loadedTunnelClone) {
      const clone = vault.models.portalTunnel.clone();
      for (const m of this.stripMats) m.dispose();
      this.stripMats.length = 0;

      const stripMeshes: Array<{ idx: number; mesh: THREE.Mesh }> = [];
      clone.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          const origName = mesh.name || '';
          const matName =
            !Array.isArray(mesh.material) && mesh.material ? mesh.material.name || '' : '';
          const isSignalStrip =
            origName.startsWith('SignalStrip_') ||
            matName.includes('SignalStrip') ||
            matName.includes('Strip');
          if (isSignalStrip) {
            const match = origName.match(/(\d+)$/);
            const idx = match ? parseInt(match[1], 10) : stripMeshes.length;
            stripMeshes.push({ idx, mesh });
          } else {
            mesh.material = this.ribPbrMat;
          }
        }
      });

      stripMeshes.sort((a, b) => a.idx - b.idx);
      for (const item of stripMeshes) {
        item.mesh.material = this.createStripMaterial();
      }

      // Normalize orientation: ensure tunnel axis always extends along -Z
      this.scratchBox.setFromObject(clone);
      this.scratchBox.getSize(this.scratchSize);
      if (this.scratchSize.y > this.scratchSize.z * 1.4) {
        clone.rotation.x = Math.PI / 2;
      }
      clone.updateMatrixWorld(true);
      this.scratchBox.setFromObject(clone);
      this.scratchBox.getCenter(this.scratchCenter);
      clone.position.x -= this.scratchCenter.x;
      clone.position.y -= this.scratchCenter.y;
      clone.position.z -= this.scratchBox.max.z;

      if (this.fallbackTunnel) {
        this.tunnelGroup.remove(this.fallbackTunnel);
        this.fallbackTunnel.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
        });
        this.fallbackTunnel = null;
      }
      this.loadedTunnelClone = clone;
      this.tunnelGroup.add(clone);
    }
  }

  public precompile(renderer: THREE.WebGLRenderer): void {
    renderer.compile(this.scene, this.camera);
    renderer.compile(this.apertureScene, this.camera);
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
  }

  public getExposure(progress: number): number {
    // Zero blinding whiteout flash: stay smoothly within 1.08 -> 1.16 max
    const rampUp = smoothstep(0.58, 0.675, progress);
    const rampDown = smoothstep(0.675, 0.73, progress);
    return 1.08 + rampUp * 0.08 - rampDown * 0.06;
  }

  public setHandPoseOverride(pose: HandPoseId | null): void {
    this.poseOverride = pose;
  }

  public getActivePoseName(): string {
    return this.poseOverride ?? this.handRig?.getCurrentPoseSummary() ?? this.activePoseName;
  }

  public raycastHand(pointerNdcX: number, pointerNdcY: number): boolean {
    if (!this.handRig || !this.handGroup.visible) return false;
    this.handRig.updateSkeletonMatrices();
    this.pointerVec2.set(pointerNdcX, pointerNdcY);
    this.raycaster.setFromCamera(this.pointerVec2, this.camera);
    const hits = this.raycaster.intersectObject(this.handGroup, true);
    return hits.length > 0;
  }

  /**
   * Stamps the octagonal aperture mask at z = -22.2 into the target's stencil buffer
   * (`stencilRef = 1`) using depth testing so tunnel ribs & reaching hand occlude cleanly.
   */
  public stampApertureStencil(
    renderer: THREE.WebGLRenderer,
    target: THREE.WebGLRenderTarget
  ): void {
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    try {
      renderer.setRenderTarget(target);
      renderer.render(this.apertureScene, this.camera);
    } finally {
      renderer.autoClear = prevAutoClear;
    }
  }

  public render(
    renderer: THREE.WebGLRenderer,
    outputTarget: THREE.WebGLRenderTarget,
    progress: number,
    elapsed: number,
    pointerNdcX: number,
    pointerNdcY: number
  ): void {
    // Synced to masterTimeline Beat 05 [0.54 -> 0.68]
    const p = Math.max(0, Math.min(1, (progress - 0.54) / 0.14));

    const explodeT = Math.min(1, p * 1.45);
    const explodeEase = 1 - Math.pow(1 - explodeT, 2.4);
    const shrink = p > 0.65 ? Math.max(0.001, 1 - smoothstep(0.65, 0.96, p)) : 1;

    this.streakMat.uniforms.uTime.value = elapsed;

    for (let i = 0; i < this.shardStates.length; i++) {
      const s = this.shardStates[i];
      s.mesh.position.set(
        s.basePos.x + s.impulseDir.x * explodeEase * 1.85,
        s.basePos.y + s.impulseDir.y * explodeEase * 1.15,
        s.basePos.z - p * 17.6 - 1.65 + s.impulseDir.z * explodeEase * 1.2
      );
      s.mesh.rotation.set(
        s.baseRot.x + s.rotSpeed.x * explodeEase,
        s.baseRot.y + s.rotSpeed.y * explodeEase,
        s.baseRot.z + s.rotSpeed.z * explodeEase
      );
      s.mesh.scale.copy(s.baseScale).multiplyScalar(shrink * 0.85);
    }

    // Sequential pulse wave traveling down all 16 SignalStrip rings (emerald -> warm bone-ivory)
    const stripCount = Math.max(1, this.stripMats.length);
    const wavePos = (elapsed * 1.35 + p * 3.0) % 1.0;
    for (let i = 0; i < this.stripMats.length; i++) {
      const normIdx = i / stripCount;
      const dist = Math.abs(((normIdx - wavePos + 1.5) % 1.0) - 0.5);
      const pulse = Math.exp(-dist * dist * 42.0);
      const daylightMix = smoothstep(0.45, 0.95, p * 0.6 + normIdx * 0.5);
      this.scratchStripCol.lerpColors(this.emeraldStripCol, this.ivoryStripCol, daylightMix);
      const mat = this.stripMats[i];
      mat.color.copy(this.scratchStripCol);
      mat.emissive.copy(this.scratchStripCol);
      mat.emissiveIntensity = 1.65 + pulse * 2.1 + p * 0.8;
    }

    // Tunnel rotation & aligned doorway frame
    const tunnelRot = elapsed * 0.1 + p * 0.78;
    this.tunnelGroup.rotation.z = tunnelRot;
    this.portalFrameMesh.rotation.z = tunnelRot + Math.PI / 8;
    this.apertureMaskMesh.rotation.z = tunnelRot + Math.PI / 8;

    if (p < 0.62) {
      this.scratchBg.lerpColors(this.bgObsidian, this.bgTunnel, p / 0.62);
    } else {
      this.scratchBg.lerpColors(this.bgTunnel, this.bgDaylight, smoothstep(0.62, 1.0, p));
    }
    (this.scene.background as THREE.Color).copy(this.scratchBg);

    // FOV warps 45 -> 74 -> 40 on pure forward Z-dolly right into z = -22.2 portal
    const nextFov =
      p < 0.55
        ? 45 + 29 * smoothstep(0, 0.55, p)
        : 74 - 34 * smoothstep(0.55, 1.0, p);
    if (Math.abs(nextFov - this.currentFov) > 0.01) {
      this.currentFov = nextFov;
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(
      pointerNdcX * 0.3 * (1 - p * 0.75),
      pointerNdcY * 0.2 * (1 - p * 0.75),
      3.8 - p * 25.65
    );
    this.camera.lookAt(0, 0, this.camera.position.z - 8.0);
    this.camera.updateMatrixWorld();
    this.tunnelKeyLight.position.set(0, 0.35, this.camera.position.z - 4.8);

    // 17-bone hand: reaches forward into the aperture, then splays wide and lowers out of frame
    if (this.handRig) {
      if (this.poseOverride) {
        this.handRig.applyBlendedPose(this.poseOverride, this.poseOverride, 0, elapsed, 0, 0.55);
        this.handGroup.visible = true;
        this.handGroup.position.set(
          pointerNdcX * 0.14,
          -0.65,
          this.camera.position.z - 2.35
        );
        this.handGroup.rotation.set(0.1, pointerNdcX * 0.16, 0);
      } else {
        const releaseT = smoothstep(0.54, 0.9, p);
        this.handRig.applyBlendedPose('TUNNEL_REACH', 'PART_AND_RELEASE', releaseT, elapsed, 0, 0.7);
        const dropOut = smoothstep(0.62, 0.96, p);
        this.handGroup.visible = p < 0.95;
        this.handGroup.position.set(
          pointerNdcX * 0.14 * (1 - dropOut),
          -0.95 - dropOut * 1.85,
          this.camera.position.z - 2.35 - releaseT * 0.45
        );
        this.handGroup.rotation.set(0.15, pointerNdcX * 0.16, 0);
      }
      this.activePoseName = this.handRig.getCurrentPoseSummary();
    }

    renderer.setRenderTarget(outputTarget);
    renderer.clear(true, true, true);
    renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.shardMat.dispose();
    this.ribPbrMat.dispose();
    this.handPbrMat.dispose();
    for (const m of this.stripMats) {
      m.dispose();
    }
    this.portalFrameGeo.dispose();
    this.portalFrameMat.dispose();
    this.apertureMaskGeo.dispose();
    this.apertureMaskMat.dispose();
    this.streakGeo.dispose();
    this.streakMat.dispose();

    if (this.fallbackShatter) {
      this.fallbackShatter.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    }
    if (this.fallbackTunnel) {
      this.fallbackTunnel.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    }
  }
}
