import * as THREE from 'three';
import projectsJson from '../data/projects.json';
import type {
  CitadelLandmarkProject,
  LandmarkScreenMarker,
  ProjectsDataset,
  ScreenAnchorPoint,
  SkyMode,
} from '../types/signalZero';
import oceanVert from '../shaders/ocean.vert.glsl';
import oceanFrag from '../shaders/ocean.frag.glsl';
import type { AssetVault } from './AssetVault';
import { HandRigController } from './HandRigController';
import {
  applyCitadelXRayToMaterial,
  attachBarycentricAttribute,
  type XRaySharedUniforms,
} from './HandXRayMaterial';

const PROJECTS_DATA = projectsJson as ProjectsDataset;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface LandmarkMeshEntry {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  baseScale: THREE.Vector3;
}

interface LandmarkRuntime {
  project: CitadelLandmarkProject;
  accentColor: THREE.Color;
  anchor: THREE.Vector3;
  markerPos: THREE.Vector3;
  meshes: THREE.Mesh[];
  meshEntries: LandmarkMeshEntry[];
  materials: THREE.MeshStandardMaterial[];
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  beaconMesh: THREE.Mesh;
  beaconMat: THREE.MeshBasicMaterial;
  hoverAmount: number;
  toyEnergy: number;
  toyVelocity: number;
  toyAngle: number;
  toyTargetAngle: number;
  toyPulseAge: number;
}

interface CloudPuffState {
  angle: number;
  radius: number;
  y: number;
  speed: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

interface SkyPreset {
  sky: THREE.Color;
  fogDensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  fillColor: THREE.Color;
  fillIntensity: number;
  shallowColor: THREE.Color;
  deepColor: THREE.Color;
  goldenHour: number;
  envRotY: number;
  envIntensity: number;
}

const SKY_PRESETS: Record<SkyMode, SkyPreset> = {
  dawn: {
    sky: new THREE.Color('#F3D5DB'),
    fogDensity: 0.011,
    sunColor: new THREE.Color('#FFC1A6'),
    sunIntensity: 1.9,
    sunPos: new THREE.Vector3(-16, 9, 11),
    hemiSky: new THREE.Color('#FFE6EC'),
    hemiGround: new THREE.Color('#2B4652'),
    fillColor: new THREE.Color('#9ED4FF'),
    fillIntensity: 0.52,
    shallowColor: new THREE.Color('#26B8B2'),
    deepColor: new THREE.Color('#134C63'),
    goldenHour: 0.42,
    envRotY: -0.75,
    envIntensity: 0.86,
  },
  day: {
    sky: new THREE.Color('#DCECF5'),
    fogDensity: 0.0105,
    sunColor: new THREE.Color('#FFF6E5'),
    sunIntensity: 2.1,
    sunPos: new THREE.Vector3(14, 22, 12),
    hemiSky: new THREE.Color('#EAF6FF'),
    hemiGround: new THREE.Color('#224E4B'),
    fillColor: new THREE.Color('#88E8D8'),
    fillIntensity: 0.42,
    shallowColor: new THREE.Color('#20CBB8'),
    deepColor: new THREE.Color('#0E5E6F'),
    goldenHour: 0.0,
    envRotY: 0.0,
    envIntensity: 0.78,
  },
  golden: {
    sky: new THREE.Color('#F2D5B8'),
    fogDensity: 0.0115,
    sunColor: new THREE.Color('#FFB060'),
    sunIntensity: 2.45,
    sunPos: new THREE.Vector3(18, 9.5, -5),
    hemiSky: new THREE.Color('#FFE8CC'),
    hemiGround: new THREE.Color('#4A5C56'),
    fillColor: new THREE.Color('#C8D8E6'),
    fillIntensity: 0.58,
    shallowColor: new THREE.Color('#20CBB8'),
    deepColor: new THREE.Color('#0E5E6F'),
    goldenHour: 1.0,
    envRotY: 1.15,
    envIntensity: 1.05,
  },
  twilight: {
    sky: new THREE.Color('#121B30'),
    fogDensity: 0.0135,
    sunColor: new THREE.Color('#9AB6FF'),
    sunIntensity: 1.12,
    sunPos: new THREE.Vector3(-12, 12, -14),
    hemiSky: new THREE.Color('#2B4270'),
    hemiGround: new THREE.Color('#081216'),
    fillColor: new THREE.Color('#1FB885'),
    fillIntensity: 0.78,
    shallowColor: new THREE.Color('#148B80'),
    deepColor: new THREE.Color('#071F30'),
    goldenHour: 0.15,
    envRotY: 2.35,
    envIntensity: 0.46,
  },
};

export type CitadelPickTarget =
  | { type: 'project'; id: string }
  | { type: 'spire' }
  | null;

/**
 * Stage 5 & 6 — Dark-Architectural Citadel, Submerged Colossus Hand,
 * 8-Slot Interfering Voronoi Ocean & Open Frequency (t: 0.68 -> 1.00).
 */
export class Stage5CitadelWorld {
  private readonly tier: 0 | 1;
  private readonly xrayUniforms: XRaySharedUniforms;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.15, 220);

  private readonly scratchSky = new THREE.Color('#151F38');
  private readonly targetSky = new THREE.Color('#151F38');
  private readonly targetSunColor = new THREE.Color('#9AB6FF');
  private readonly warmTwilightSun = new THREE.Color('#E8B696');
  private readonly targetSunPos = new THREE.Vector3(-12, 12, -14);
  private readonly targetHemiSky = new THREE.Color('#3F5C98');
  private readonly targetHemiGround = new THREE.Color('#0B171D');
  private readonly targetFillColor = new THREE.Color('#1FB885');
  private readonly targetShallowColor = new THREE.Color('#148B80');
  private readonly targetDeepColor = new THREE.Color('#071F30');
  private currGoldenHour = 0.15;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;
  private readonly spireInteriorLight: THREE.PointLight;

  private readonly seafloorGeo = new THREE.PlaneGeometry(180, 180);
  private readonly seafloorMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#03090B'),
    depthWrite: true,
  });

  private readonly oceanGeo = new THREE.PlaneGeometry(180, 180, 40, 40);
  private readonly oceanMat: THREE.ShaderMaterial;
  private readonly oceanPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.45);
  private readonly oceanRaycaster = new THREE.Raycaster();
  private readonly scratchOceanHit = new THREE.Vector3();
  private readonly maxRipples: number;
  private readonly rippleBuffer: THREE.Vector4[];
  private rippleRingIdx = 0;
  private lastElapsed = 0;

  private readonly submergedHandGroup = new THREE.Group();
  private submergedHandRig: HandRigController | null = null;
  private submergedHandMat: THREE.MeshStandardMaterial | null = null;
  private submergedSwayImpulse = 0;
  private readonly submergedRippleDir = new THREE.Vector2(0, 1);

  private readonly islandRoot = new THREE.Group();
  private fallbackIslandGroup: THREE.Group | null = null;
  private fallbackPlazaGroup: THREE.Group | null = null;
  private loadedIslandClone: THREE.Group | null = null;
  private loadedLivingProps = false;

  private boat1Group: THREE.Group | null = null;
  private boat2Group: THREE.Group | null = null;
  private glider1OrbitGroup: THREE.Group | null = null;
  private glider2OrbitGroup: THREE.Group | null = null;
  private readonly foundryInteriorRings: THREE.Mesh[] = [];

  private readonly contactShadowGeo = new THREE.PlaneGeometry(14, 14);
  private readonly contactShadowMat: THREE.MeshBasicMaterial;
  private readonly contactShadowPlane: THREE.Mesh;

  private readonly plazaDiscGeo = new THREE.CircleGeometry(2.45, 48);
  private readonly plazaHaloMat: THREE.ShaderMaterial;
  private readonly plazaHaloMesh: THREE.Mesh;

  private readonly ringDecors: THREE.Mesh[] = [];
  private readonly decorGeos: THREE.BufferGeometry[] = [];
  private readonly decorMats: THREE.Material[] = [];

  private readonly foliageMesh: THREE.InstancedMesh;
  private readonly foliageGeo = new THREE.IcosahedronGeometry(0.28, 1);
  private readonly foliageMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#134A36'),
    roughness: 0.72,
    metalness: 0.05,
  });

  private readonly cloudCount = 36;
  private readonly cloudGeo = new THREE.SphereGeometry(1.0, 12, 10);
  private readonly cloudMat = new THREE.MeshLambertMaterial({
    color: new THREE.Color('#9AB6D8'),
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  private readonly cloudInstanced: THREE.InstancedMesh;
  private readonly cloudStates: CloudPuffState[] = [];

  private readonly landmarks: LandmarkRuntime[] = [];
  private readonly pickables: THREE.Object3D[] = [];
  public readonly screenMarkers: LandmarkScreenMarker[] = [];
  public readonly spireMarker: ScreenAnchorPoint = { x: 0, y: 0, visible: false };
  public readonly activePavilionAnchor: ScreenAnchorPoint = { x: 0, y: 0, visible: false };
  private readonly spireMarkerWorldPos = new THREE.Vector3(0, 5.45, 0);

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerVec2 = new THREE.Vector2();

  // Pre-allocated math scratch objects (zero per-frame allocations)
  private readonly scratchDummy = new THREE.Object3D();
  private readonly scratchCamTarget = new THREE.Vector3();
  private readonly scratchLookTarget = new THREE.Vector3();
  private readonly currLookAt = new THREE.Vector3(0, 0.6, 0);
  private readonly scratchProj = new THREE.Vector3();
  private readonly scratchBox = new THREE.Box3();
  private readonly scratchUnionBox = new THREE.Box3();
  private readonly scratchCenter = new THREE.Vector3();
  private readonly scratchSize = new THREE.Vector3();

  private cameraInitialized = false;
  public hoveredProjectId: string | null = null;
  public hoveredSpire = false;
  public selectedProjectId: string | null = null;
  public spireOpen = false;
  public skyModeOverride: SkyMode | null = null;
  public currentSkyMode: SkyMode = 'twilight';

  constructor(tier: 0 | 1, xrayUniforms: XRaySharedUniforms) {
    this.tier = tier;
    this.xrayUniforms = xrayUniforms;
    this.maxRipples = tier === 0 ? 4 : 8;
    this.rippleBuffer = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0));

    this.scene.background = SKY_PRESETS.twilight.sky.clone();
    this.scene.fog = new THREE.FogExp2('#151F38', SKY_PRESETS.twilight.fogDensity);

    this.hemiLight = new THREE.HemisphereLight(0x3f5c98, 0x0b171d, 0.62);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0x9ab6ff, 1.42);
    this.sunLight.position.set(-12, 12, -14);
    this.sunLight.castShadow = tier === 1;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 55;
    this.sunLight.shadow.camera.left = -10;
    this.sunLight.shadow.camera.right = 10;
    this.sunLight.shadow.camera.top = 10;
    this.sunLight.shadow.camera.bottom = -10;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0x1fb885, 0.72);
    this.fillLight.position.set(-12, 9, -10);
    this.scene.add(this.fillLight);

    // Interior emerald light for Foundry Hall rotunda inside the Central Command Spire
    this.spireInteriorLight = new THREE.PointLight(0x1fb885, 0, 9.5, 1.4);
    this.spireInteriorLight.position.set(0, 1.9, -0.15);
    this.scene.add(this.spireInteriorLight);

    // Dark abyss seafloor below the translucent lagoon & submerged colossus hand
    const seafloorMesh = new THREE.Mesh(this.seafloorGeo, this.seafloorMat);
    seafloorMesh.rotation.x = -Math.PI / 2;
    seafloorMesh.position.y = -8.5;
    seafloorMesh.renderOrder = 0;
    this.scene.add(seafloorMesh);

    // Submerged Colossus Hand container (renderOrder 1, cradled flat below island at y = -3.8)
    this.submergedHandGroup.position.set(0.0, -3.8, 0.25);
    this.submergedHandGroup.rotation.set(-Math.PI * 0.5, 2.35, 0.06);
    this.scene.add(this.submergedHandGroup);

    // Translucent 8-slot interfering Voronoi lagoon ocean (renderOrder 2)
    this.oceanMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uShallowColor: { value: new THREE.Color('#148B80') },
        uDeepColor: { value: new THREE.Color('#071F30') },
        uSkyColor: { value: new THREE.Color('#151F38') },
        uGoldenHour: { value: 0.15 },
        uRipples: { value: this.rippleBuffer },
        uMaxRipples: { value: this.maxRipples },
        uHasActiveRipples: { value: 0 },
        tNoiseLut: { value: xrayUniforms.tNoiseLut.value },
      },
      vertexShader: oceanVert,
      fragmentShader: oceanFrag,
    });
    const oceanMesh = new THREE.Mesh(this.oceanGeo, this.oceanMat);
    oceanMesh.rotation.x = -Math.PI / 2;
    oceanMesh.position.y = -0.45;
    oceanMesh.renderOrder = 2;
    this.scene.add(oceanMesh);

    // Subtle radial terrace detail blending world_citadel_baseline.webp onto plaza
    this.plazaHaloMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      uniforms: {
        tBaseline: { value: null },
        uHasTex: { value: 0 },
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
        uniform sampler2D tBaseline;
        uniform float uHasTex;
        varying vec2 vUv;
        void main() {
          if (uHasTex < 0.5) discard;
          vec2 c = vUv - 0.5;
          float r = length(c) * 2.0;
          float mask = (1.0 - smoothstep(0.45, 0.96, r)) * 0.22;
          vec3 texCol = texture2D(tBaseline, vUv).rgb;
          gl_FragColor = vec4(texCol, mask);
        }
      `,
    });
    this.plazaHaloMesh = new THREE.Mesh(this.plazaDiscGeo, this.plazaHaloMat);
    this.plazaHaloMesh.rotation.x = -Math.PI / 2;
    this.plazaHaloMesh.position.y = 0.05;
    this.islandRoot.add(this.plazaHaloMesh);

    this.fallbackPlazaGroup = new THREE.Group();

    // Grounded contact shadow plane
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      blending: THREE.MultiplyBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.contactShadowPlane = new THREE.Mesh(this.contactShadowGeo, this.contactShadowMat);
    this.contactShadowPlane.rotation.x = -Math.PI / 2;
    this.contactShadowPlane.position.y = -0.43;
    this.contactShadowPlane.scale.set(0.84, 0.84, 1);
    this.contactShadowPlane.visible = false;
    this.islandRoot.add(this.contactShadowPlane);

    this.buildArchitecturalPlaza();
    this.buildFoundryInterior();
    this.buildFallbackIsland();
    this.buildLandmarks();
    this.islandRoot.add(this.fallbackPlazaGroup);
    this.scene.add(this.islandRoot);

    // Stylized island foliage (1 instanced draw call — used when GLB is absent)
    const treeCount = 28;
    this.foliageMesh = new THREE.InstancedMesh(this.foliageGeo, this.foliageMat, treeCount);
    this.foliageMesh.castShadow = this.tier === 1;
    this.foliageMesh.receiveShadow = this.tier === 1;
    for (let i = 0; i < treeCount; i++) {
      const a = (i / treeCount) * Math.PI * 2 + 0.14;
      const rad = i % 2 === 0 ? 4.45 : 4.85;
      this.scratchDummy.position.set(Math.cos(a) * rad, 0.22 + (i % 3) * 0.08, Math.sin(a) * rad);
      const s = 0.8 + (i % 4) * 0.22;
      this.scratchDummy.scale.set(s, s * 1.15, s);
      this.scratchDummy.rotation.set(0, a, 0);
      this.scratchDummy.updateMatrix();
      this.foliageMesh.setMatrixAt(i, this.scratchDummy.matrix);
    }
    this.foliageMesh.instanceMatrix.needsUpdate = true;
    this.fallbackPlazaGroup.add(this.foliageMesh);

    // Drifting horizon clouds (1 instanced draw call)
    this.cloudInstanced = new THREE.InstancedMesh(this.cloudGeo, this.cloudMat, this.cloudCount);
    this.cloudInstanced.frustumCulled = false;
    for (let i = 0; i < this.cloudCount; i++) {
      const cluster = Math.floor(i / 3);
      const sub = i % 3;
      const baseAngle = (cluster / 12) * Math.PI * 2;
      const baseRadius = 26 + (cluster % 4) * 5.2;
      this.cloudStates.push({
        angle: baseAngle + (sub - 1) * 0.075,
        radius: baseRadius + (sub === 1 ? 0.6 : 0),
        y: 4.4 + (cluster % 3) * 1.3 + (sub === 1 ? 0.45 : 0),
        speed: 0.014 + (cluster % 3) * 0.005,
        scaleX: 2.2 + (sub === 1 ? 0.8 : 0),
        scaleY: 0.62 + (sub === 1 ? 0.24 : 0),
        scaleZ: 1.4 + (sub === 1 ? 0.5 : 0),
      });
    }
    this.scene.add(this.cloudInstanced);

    this.raycaster.layers.set(1);
    this.camera.position.set(10.5, 8.6, 10.5);
    this.camera.lookAt(0, 0.6, 0);
  }

  private buildArchitecturalPlaza(): void {
    const beachGeo = new THREE.CylinderGeometry(6.15, 6.45, 0.34, 24);
    const beachMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#13221F'),
      roughness: 0.78,
      metalness: 0.12,
    });
    const beach = new THREE.Mesh(beachGeo, beachMat);
    beach.position.y = -0.36;
    beach.receiveShadow = this.tier === 1;
    this.fallbackPlazaGroup?.add(beach);
    this.decorGeos.push(beachGeo);
    this.decorMats.push(beachMat);

    const conduitMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#1FB885'),
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    this.decorMats.push(conduitMat);

    const radii = [
      [1.35, 1.43],
      [2.28, 2.34],
      [4.18, 4.24],
    ];
    for (const [inner, outer] of radii) {
      const geo = new THREE.RingGeometry(inner, outer, 64);
      const ring = new THREE.Mesh(geo, conduitMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.038;
      this.fallbackPlazaGroup?.add(ring);
      this.decorGeos.push(geo);
      this.ringDecors.push(ring);
    }
  }

  private buildFoundryInterior(): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#1FB885'),
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.decorMats.push(ringMat);

    const heights = [0.95, 1.55, 2.25];
    const radii = [1.08, 0.92, 0.72];
    for (let i = 0; i < heights.length; i++) {
      const geo = new THREE.TorusGeometry(radii[i], 0.018, 8, 48);
      const ring = new THREE.Mesh(geo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = heights[i];
      ring.visible = false;
      this.islandRoot.add(ring);
      this.decorGeos.push(geo);
      this.foundryInteriorRings.push(ring);
    }
  }

  private buildFallbackIsland(): void {
    const group = new THREE.Group();

    const stoneMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#17211F'),
      roughness: 0.46,
      metalness: 0.22,
      side: THREE.DoubleSide,
    });
    applyCitadelXRayToMaterial(stoneMat, this.xrayUniforms);

    const spireMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#146E52'),
      emissive: new THREE.Color('#1FB885'),
      emissiveIntensity: 1.45,
      roughness: 0.18,
      metalness: 0.35,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    applyCitadelXRayToMaterial(spireMat, this.xrayUniforms);
    this.decorMats.push(stoneMat, spireMat);

    const baseGeo = attachBarycentricAttribute(new THREE.CylinderGeometry(5.6, 5.85, 0.85, 8));
    const base = new THREE.Mesh(baseGeo, stoneMat);
    base.position.y = -0.425;
    base.receiveShadow = this.tier === 1;
    base.castShadow = this.tier === 1;
    group.add(base);
    this.decorGeos.push(baseGeo);

    const domeGeo = attachBarycentricAttribute(
      new THREE.SphereGeometry(1.18, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5)
    );
    const dome = new THREE.Mesh(domeGeo, stoneMat);
    dome.position.y = 0;
    dome.castShadow = this.tier === 1;
    dome.receiveShadow = this.tier === 1;
    dome.userData.spire = true;
    dome.layers.enable(1);
    group.add(dome);
    this.pickables.push(dome);

    const spireGeo = attachBarycentricAttribute(new THREE.CylinderGeometry(0.24, 0.58, 3.35, 8));
    const spire = new THREE.Mesh(spireGeo, spireMat);
    spire.position.y = 1.75;
    spire.castShadow = this.tier === 1;
    spire.userData.spire = true;
    spire.layers.enable(1);
    group.add(spire);
    this.pickables.push(spire);
    this.decorGeos.push(domeGeo, spireGeo);

    this.fallbackIslandGroup = group;
    this.islandRoot.add(group);
  }

  private createFallbackPavilionGeo(id: string): THREE.BufferGeometry {
    switch (id) {
      case 'vinyldeck':
        return new THREE.CylinderGeometry(0.62, 0.72, 0.45, 24);
      case 'cadence':
        return new THREE.BoxGeometry(1.05, 0.68, 0.92);
      case 'kinema':
        return new THREE.IcosahedronGeometry(0.68, 1);
      case 'sketchsql':
        return new THREE.CylinderGeometry(0.45, 0.55, 1.28, 6);
      case 'voxa':
        return new THREE.ConeGeometry(0.56, 1.38, 12);
      case 'signal_zero':
        return new THREE.BoxGeometry(0.48, 1.25, 0.24);
      default:
        return new THREE.OctahedronGeometry(0.66, 0);
    }
  }

  private buildLandmarks(): void {
    const ringGeo = new THREE.RingGeometry(0.72, 0.88, 32);
    const beaconGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.decorGeos.push(ringGeo, beaconGeo);

    for (const proj of PROJECTS_DATA.citadelLandmarks) {
      const [px, py, pz] = proj.coordinates;
      const accent = new THREE.Color(proj.accentColor);

      const pavGeo = attachBarycentricAttribute(this.createFallbackPavilionGeo(proj.id));
      const pavMat = new THREE.MeshStandardMaterial({
        color: accent.clone().lerp(new THREE.Color('#131E1C'), 0.65),
        emissive: accent.clone(),
        emissiveIntensity: 0.28,
        roughness: 0.28,
        metalness: 0.32,
      });
      pavMat.userData.baseEmissiveIntensity = 0.28;
      pavMat.userData.isGlowingMat = true;
      applyCitadelXRayToMaterial(pavMat, this.xrayUniforms);
      this.decorGeos.push(pavGeo);
      this.decorMats.push(pavMat);

      const pavMesh = new THREE.Mesh(pavGeo, pavMat);
      pavMesh.position.set(px, py + 0.35, pz);
      pavMesh.castShadow = this.tier === 1;
      pavMesh.receiveShadow = this.tier === 1;
      pavMesh.userData.projectId = proj.id;
      pavMesh.layers.enable(1);
      this.islandRoot.add(pavMesh);
      this.pickables.push(pavMesh);

      const ringMat = new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(px, 0.045, pz);
      ringMesh.userData.projectId = proj.id;
      ringMesh.layers.enable(1);
      this.islandRoot.add(ringMesh);
      this.pickables.push(ringMesh);
      this.decorMats.push(ringMat);

      const beaconMat = new THREE.MeshBasicMaterial({
        color: accent.clone().multiplyScalar(1.35),
        transparent: true,
        opacity: 0.95,
        toneMapped: false,
      });
      const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
      beaconMesh.position.set(px, py + 1.25, pz);
      beaconMesh.userData.projectId = proj.id;
      beaconMesh.layers.enable(1);
      this.islandRoot.add(beaconMesh);
      this.pickables.push(beaconMesh);
      this.decorMats.push(beaconMat);

      this.landmarks.push({
        project: proj,
        accentColor: accent,
        anchor: new THREE.Vector3(px, py + 0.4, pz),
        markerPos: new THREE.Vector3(px, py + 1.48, pz),
        meshes: [pavMesh],
        meshEntries: [
          {
            mesh: pavMesh,
            basePos: pavMesh.position.clone(),
            baseRot: pavMesh.rotation.clone(),
            baseScale: pavMesh.scale.clone(),
          },
        ],
        materials: [pavMat],
        ringMesh,
        ringMat,
        beaconMesh,
        beaconMat,
        hoverAmount: 0,
        toyEnergy: 0,
        toyVelocity: 0,
        toyAngle: 0,
        toyTargetAngle: 0,
        toyPulseAge: 10,
      });

      this.screenMarkers.push({
        id: proj.id,
        name: proj.name,
        landmarkName: proj.landmarkName,
        accentColor: proj.accentColor,
        x: 0,
        y: 0,
        visible: false,
      });
    }
  }

  public attachAssets(vault: AssetVault): void {
    if (vault.envMaps.dawn) {
      this.scene.environment = vault.envMaps.dawn;
      this.scene.environmentIntensity = SKY_PRESETS.twilight.envIntensity;
    }

    if (vault.textures.noiseFbmLut) {
      this.oceanMat.uniforms.tNoiseLut.value = vault.textures.noiseFbmLut;
    }

    if (vault.textures.worldCitadelBaseline) {
      this.plazaHaloMat.uniforms.tBaseline.value = vault.textures.worldCitadelBaseline;
      this.plazaHaloMat.uniforms.uHasTex.value = 1;
    }

    if (vault.textures.citadelContactShadow) {
      this.contactShadowMat.map = vault.textures.citadelContactShadow;
      this.contactShadowMat.needsUpdate = true;
      this.contactShadowPlane.visible = true;
    }

    // Colossal Submerged Hand cradling the island from the ocean floor (y = -3.8)
    if (vault.models.citadelSubmergedHand && !this.submergedHandRig) {
      this.submergedHandMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#071D18'),
        emissive: new THREE.Color('#0F6D50'),
        emissiveIntensity: 0.34,
        metalness: 0.36,
        roughness: 0.26,
        envMapIntensity: 1.2,
      });
      this.decorMats.push(this.submergedHandMat);
      this.submergedHandRig = new HandRigController(
        vault.models.citadelSubmergedHand,
        this.submergedHandMat,
        18.2
      );
      this.submergedHandRig.root.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh) {
          m.renderOrder = 1;
          m.castShadow = false;
          m.receiveShadow = false;
        }
      });
      this.submergedHandGroup.add(this.submergedHandRig.root);
    }

    if (vault.models.citadelIsland && !this.loadedIslandClone) {
      const clone = vault.models.citadelIsland.clone();
      const shadowsOn = this.tier === 1;

      // Enable shadows (Tier 1), attach barycentric wireframe attribute & Citadel X-Ray patch,
      // and preserve V6_MineralEmerald / CommandSpire emissive channels.
      clone.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = shadowsOn;
          mesh.receiveShadow = shadowsOn;

          if (mesh.geometry) {
            const baryGeo = attachBarycentricAttribute(mesh.geometry);
            mesh.geometry = baryGeo;
            this.decorGeos.push(baryGeo);
          }

          const hasUv1 = Boolean(mesh.geometry?.attributes?.uv1);
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const updatedMats: THREE.Material[] = [];

          for (const mat of mats) {
            if (mat instanceof THREE.MeshStandardMaterial) {
              const clonedMat = mat.clone();
              if (clonedMat.name.includes('ObsidianStone')) {
                clonedMat.color.multiplyScalar(0.28);
              } else if (clonedMat.name.includes('BrushedBasalt')) {
                clonedMat.color.multiplyScalar(0.32);
              } else if (clonedMat.name.includes('SatinTitanium')) {
                clonedMat.color.multiplyScalar(0.55);
              }
              if (clonedMat.aoMap) {
                if (hasUv1) {
                  clonedMat.aoMap.channel = 1;
                }
                clonedMat.aoMapIntensity = 1.35;
              }
              const hasGlow =
                clonedMat.emissive.r + clonedMat.emissive.g + clonedMat.emissive.b > 0.05 ||
                Boolean(clonedMat.emissiveMap) ||
                clonedMat.name.includes('MineralEmerald') ||
                clonedMat.name.includes('MoltenAmber');
              if (hasGlow) {
                clonedMat.toneMapped = false;
                if (clonedMat.name.includes('MineralEmerald')) {
                  clonedMat.emissiveIntensity = Math.max(clonedMat.emissiveIntensity, 1.95);
                }
              }
              if (
                (clonedMat.name === 'CommandSpireMat' || mesh.name === 'CitadelCommandSpire') &&
                clonedMat.emissiveMap
              ) {
                clonedMat.emissiveIntensity = 1.65;
                clonedMat.toneMapped = false;
              }
              if (mesh.name === 'CitadelCommandSpire') {
                clonedMat.side = THREE.DoubleSide;
              }
              applyCitadelXRayToMaterial(clonedMat, this.xrayUniforms);
              this.decorMats.push(clonedMat);
              updatedMats.push(clonedMat);
            } else {
              updatedMats.push(mat);
            }
          }
          mesh.material = Array.isArray(mesh.material) ? updatedMats : updatedMats[0];
        }
      });

      this.pickables.length = 0;

      const spireObj = clone.getObjectByName('CitadelCommandSpire');
      if (spireObj) {
        spireObj.traverse((child) => {
          const m = child as THREE.Mesh;
          if (m.isMesh) {
            m.userData.spire = true;
            m.layers.enable(1);
            this.pickables.push(m);
          }
        });
        clone.updateMatrixWorld(true);
        this.scratchBox.setFromObject(spireObj);
        this.scratchBox.getCenter(this.scratchCenter);
        this.spireMarkerWorldPos.set(
          this.scratchCenter.x,
          this.scratchBox.max.y + 0.42,
          this.scratchCenter.z
        );
      }

      for (const lm of this.landmarks) {
        const pid = lm.project.id;
        const matchedRoots: THREE.Object3D[] = [];

        if (pid === 'signal_zero') {
          for (const objName of [
            'landmark_signal_zero',
            'landmark_signal_zero_plinth',
            'landmark_signal_zero_halo',
          ]) {
            const obj = clone.getObjectByName(objName);
            if (obj) {
              // Relocate off VinylDeck's front-left sightline onto the open front terrace (0.2, y, 3.2)
              if (obj.position.x < -1.0) {
                obj.position.x += 2.5;
                obj.position.z += 1.0;
              }
              matchedRoots.push(obj);
            }
          }
        } else {
          const primary = clone.getObjectByName(`landmark_${pid}`);
          if (primary) matchedRoots.push(primary);

          if (pid === 'cadence') {
            for (let k = 0; k < 6; k++) {
              const keyObj = clone.getObjectByName(`cadence_key_${k}`);
              if (keyObj) matchedRoots.push(keyObj);
            }
          }
        }

        if (matchedRoots.length > 0) {
          for (const fallbackMesh of lm.meshes) {
            this.islandRoot.remove(fallbackMesh);
          }
          lm.meshes.length = 0;
          lm.meshEntries.length = 0;
          lm.materials.length = 0;

          this.scratchUnionBox.makeEmpty();
          clone.updateMatrixWorld(true);

          for (const rootObj of matchedRoots) {
            this.scratchBox.setFromObject(rootObj);
            this.scratchUnionBox.union(this.scratchBox);

            rootObj.traverse((child) => {
              const m = child as THREE.Mesh;
              if (m.isMesh) {
                const mat = m.material;
                let stdMat: THREE.MeshStandardMaterial;
                if (mat instanceof THREE.MeshStandardMaterial) {
                  stdMat = mat;
                } else {
                  stdMat = new THREE.MeshStandardMaterial({
                    color: new THREE.Color(lm.project.accentColor),
                    emissive: new THREE.Color(lm.project.accentColor),
                    emissiveIntensity: 0.35,
                    roughness: 0.25,
                    metalness: 0.25,
                  });
                  applyCitadelXRayToMaterial(stdMat, this.xrayUniforms);
                  this.decorMats.push(stdMat);
                  m.material = stdMat;
                }

                const baseEmitIntensity = stdMat.emissiveIntensity;
                const hasColorEmit =
                  stdMat.emissive.r + stdMat.emissive.g + stdMat.emissive.b > 0.05;
                stdMat.userData.hasEmissiveMap = Boolean(stdMat.emissiveMap);
                stdMat.userData.isGlowingMat = hasColorEmit || Boolean(stdMat.emissiveMap);
                stdMat.userData.baseEmissiveIntensity = baseEmitIntensity;
                if (stdMat.userData.isGlowingMat) {
                  stdMat.toneMapped = false;
                }
                stdMat.needsUpdate = true;

                m.userData.projectId = pid;
                m.layers.enable(1);
                lm.meshes.push(m);
                lm.meshEntries.push({
                  mesh: m,
                  basePos: m.position.clone(),
                  baseRot: m.rotation.clone(),
                  baseScale: m.scale.clone(),
                });
                lm.materials.push(stdMat);
                this.pickables.push(m);
              }
            });
          }

          this.scratchUnionBox.getCenter(this.scratchCenter);
          this.scratchUnionBox.getSize(this.scratchSize);
          lm.anchor.copy(this.scratchCenter);
          lm.markerPos.set(
            this.scratchCenter.x,
            this.scratchUnionBox.max.y + 0.78,
            this.scratchCenter.z
          );
          lm.ringMesh.position.set(this.scratchCenter.x, 0.045, this.scratchCenter.z);
          lm.beaconMesh.position.set(
            this.scratchCenter.x,
            this.scratchUnionBox.max.y + 0.38,
            this.scratchCenter.z
          );
        } else {
          for (const m of lm.meshes) {
            this.pickables.push(m);
          }
        }

        this.pickables.push(lm.ringMesh, lm.beaconMesh);
      }

      if (this.fallbackIslandGroup) {
        this.islandRoot.remove(this.fallbackIslandGroup);
        this.fallbackIslandGroup = null;
      }
      if (this.fallbackPlazaGroup) {
        this.islandRoot.remove(this.fallbackPlazaGroup);
        this.fallbackPlazaGroup = null;
      }

      this.loadedIslandClone = clone;
      this.islandRoot.add(clone);
    }

    if (vault.models.citadelLivingProps && !this.loadedLivingProps) {
      const propsClone = vault.models.citadelLivingProps.clone();
      const boat1 = propsClone.getObjectByName('citadel_boat_1');
      const sail1 = propsClone.getObjectByName('citadel_sail_1');
      const boat2 = propsClone.getObjectByName('citadel_boat_2');
      const sail2 = propsClone.getObjectByName('citadel_sail_2');
      const glider1 = propsClone.getObjectByName('citadel_glider_1');
      const glider2 = propsClone.getObjectByName('citadel_glider_2');

      const shadowsOn = this.tier === 1;
      const assembleBoat = (
        hull: THREE.Object3D | undefined,
        sail: THREE.Object3D | undefined,
        x: number,
        z: number,
        yaw: number
      ): THREE.Group | null => {
        if (!hull) return null;
        const group = new THREE.Group();
        group.position.set(x, -0.39, z);
        group.rotation.y = yaw;
        if (sail) {
          hull.remove(sail);
          sail.position.set(0, 0.34, 0);
          sail.rotation.set(0, 0, 0);
          sail.scale.set(0.12, 0.88, 0.88);
          group.add(sail);
        }
        hull.position.set(0, 0, 0);
        hull.rotation.set(0, 0, 0);
        hull.scale.set(0.75, 0.14, 0.28);
        group.add(hull);
        group.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.isMesh) {
            m.castShadow = shadowsOn;
            m.receiveShadow = shadowsOn;
          }
        });
        this.scene.add(group);
        return group;
      };

      this.boat1Group = assembleBoat(boat1, sail1, -7.2, 3.6, 0.45);
      this.boat2Group = assembleBoat(boat2, sail2, 7.1, -3.4, -2.55);

      if (glider1) {
        const orbit1 = new THREE.Group();
        glider1.position.set(0, 0, 0);
        orbit1.add(glider1);
        this.islandRoot.add(orbit1);
        this.glider1OrbitGroup = orbit1;
      }
      if (glider2) {
        const orbit2 = new THREE.Group();
        glider2.position.set(0, 0, 0);
        orbit2.add(glider2);
        this.islandRoot.add(orbit2);
        this.glider2OrbitGroup = orbit2;
      }

      this.loadedLivingProps = true;
    }
  }

  public precompile(renderer: THREE.WebGLRenderer): void {
    renderer.compile(this.scene, this.camera);
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
  }

  public snapCameraNextFrame(): void {
    this.cameraInitialized = false;
  }

  public selectProject(projectId: string | null): void {
    this.selectedProjectId = projectId;
    if (projectId !== null) {
      this.spireOpen = false;
    }
  }

  public setSpireOpen(open: boolean): void {
    this.spireOpen = open;
    if (open) {
      this.selectedProjectId = null;
    }
  }

  public setSkyMode(mode: SkyMode | null): void {
    this.skyModeOverride = mode;
  }

  public triggerPavilionToy(projectId: string): void {
    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      if (lm.project.id !== projectId) continue;

      switch (projectId) {
        case 'vinyldeck':
          lm.toyVelocity = 3.5; // 33.33 RPM platter spin impulse
          lm.toyEnergy = 1.0;
          break;
        case 'cadence':
          lm.toyEnergy = 1.0;
          lm.toyPulseAge = 0;
          break;
        case 'kinema':
          lm.toyVelocity = 4.2;
          lm.toyEnergy = 1.0;
          break;
        case 'sketchsql':
          lm.toyEnergy = 1.0;
          lm.toyPulseAge = 0;
          break;
        case 'voxa':
          lm.toyEnergy = 1.0;
          lm.toyPulseAge = 0;
          break;
        case 'signal_zero':
          lm.toyTargetAngle += Math.PI * 0.5;
          lm.toyEnergy = 1.0;
          lm.toyPulseAge = 0;
          break;
        default:
          lm.toyEnergy = 1.0;
          lm.toyPulseAge = 0;
          break;
      }
      break;
    }
  }

  public triggerOceanRippleAt(pointerNdcX: number, pointerNdcY: number): boolean {
    this.pointerVec2.set(pointerNdcX, pointerNdcY);
    this.oceanRaycaster.setFromCamera(this.pointerVec2, this.camera);
    if (!this.oceanRaycaster.ray.intersectPlane(this.oceanPlane, this.scratchOceanHit)) {
      return false;
    }
    const dist = Math.hypot(this.scratchOceanHit.x, this.scratchOceanHit.z);
    if (dist < 5.6 || dist > 52) {
      return false;
    }
    this.rippleBuffer[this.rippleRingIdx].set(
      this.scratchOceanHit.x,
      this.scratchOceanHit.z,
      this.lastElapsed,
      1.0
    );
    this.rippleRingIdx = (this.rippleRingIdx + 1) % this.maxRipples;

    // Gentle sway impulse on the submerged colossus hand beneath the lagoon
    this.submergedSwayImpulse = Math.min(1.0, this.submergedSwayImpulse + 0.65);
    if (dist > 0.01) {
      this.submergedRippleDir.set(
        this.scratchOceanHit.x / dist,
        this.scratchOceanHit.z / dist
      );
    }
    return true;
  }

  public raycastHover(pointerNdcX: number, pointerNdcY: number, isStageActive: boolean): string | null {
    if (!isStageActive) {
      this.hoveredProjectId = null;
      this.hoveredSpire = false;
      return null;
    }
    this.pointerVec2.set(pointerNdcX, pointerNdcY);
    this.raycaster.setFromCamera(this.pointerVec2, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    if (hits.length > 0) {
      const ud = hits[0].object.userData;
      const hitId = ud.projectId as string | undefined;
      this.hoveredProjectId = hitId ?? null;
      this.hoveredSpire = !hitId && Boolean(ud.spire);
    } else {
      this.hoveredProjectId = null;
      this.hoveredSpire = false;
    }
    return this.hoveredProjectId;
  }

  public pickTargetAt(pointerNdcX: number, pointerNdcY: number): CitadelPickTarget {
    this.pointerVec2.set(pointerNdcX, pointerNdcY);
    this.raycaster.setFromCamera(this.pointerVec2, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    if (hits.length > 0) {
      const ud = hits[0].object.userData;
      const id = ud.projectId as string | undefined;
      if (id) return { type: 'project', id };
      if (ud.spire) return { type: 'spire' };
    }
    return null;
  }

  public pickAt(pointerNdcX: number, pointerNdcY: number): string | null {
    const picked = this.pickTargetAt(pointerNdcX, pointerNdcY);
    return picked && picked.type === 'project' ? picked.id : null;
  }

  public render(
    renderer: THREE.WebGLRenderer,
    outputTarget: THREE.WebGLRenderTarget,
    progress: number,
    elapsed: number,
    dt: number,
    width: number,
    height: number,
    pointerNdcX: number,
    pointerNdcY: number,
    markersActive: boolean
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    this.lastElapsed = elapsed;

    // Stage 5 [0.68..0.88] -> Stage 6 Open Frequency [0.88..1.00]
    const stage5T = Math.max(0, Math.min(1, (progress - 0.68) / 0.2));
    const arrivalDescent = 1 - smoothstep(0.68, 0.745, progress);
    const autoWarmT = smoothstep(0.88, 1.0, progress);

    let targetFogDensity: number;
    let targetSunInt: number;
    let targetFillInt: number;
    let targetGolden: number;
    let targetEnvRotY: number;
    let targetEnvInt: number;

    if (this.skyModeOverride !== null) {
      const p = SKY_PRESETS[this.skyModeOverride];
      this.currentSkyMode = this.skyModeOverride;
      this.targetSky.copy(p.sky);
      targetFogDensity = p.fogDensity;
      this.targetSunColor.copy(p.sunColor);
      targetSunInt = p.sunIntensity;
      this.targetSunPos.copy(p.sunPos);
      this.targetHemiSky.copy(p.hemiSky);
      this.targetHemiGround.copy(p.hemiGround);
      this.targetFillColor.copy(p.fillColor);
      targetFillInt = p.fillIntensity;
      this.targetShallowColor.copy(p.shallowColor);
      this.targetDeepColor.copy(p.deepColor);
      targetGolden = p.goldenHour;
      targetEnvRotY = p.envRotY;
      targetEnvInt = p.envIntensity;
    } else {
      // Default Twilight atmosphere with subtle warm twilight-amber rim lift at 0.88..1.00
      const tw = SKY_PRESETS.twilight;
      this.currentSkyMode = 'twilight';
      this.targetSky.copy(tw.sky);
      targetFogDensity = tw.fogDensity;
      this.targetSunColor.lerpColors(tw.sunColor, this.warmTwilightSun, autoWarmT * 0.45);
      targetSunInt = tw.sunIntensity + autoWarmT * 0.35;
      this.targetSunPos.copy(tw.sunPos);
      this.targetHemiSky.copy(tw.hemiSky);
      this.targetHemiGround.copy(tw.hemiGround);
      this.targetFillColor.copy(tw.fillColor);
      targetFillInt = tw.fillIntensity + autoWarmT * 0.14;
      this.targetShallowColor.copy(tw.shallowColor);
      this.targetDeepColor.copy(tw.deepColor);
      targetGolden = tw.goldenHour + autoWarmT * 0.22;
      targetEnvRotY = tw.envRotY + autoWarmT * 0.35;
      targetEnvInt = tw.envIntensity + autoWarmT * 0.12;
    }

    const skyLerp = this.cameraInitialized ? 1 - Math.exp(-5.0 * safeDt) : 1;
    this.scratchSky.lerp(this.targetSky, skyLerp);
    (this.scene.background as THREE.Color).copy(this.scratchSky);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.scratchSky);
      this.scene.fog.density += (targetFogDensity - this.scene.fog.density) * skyLerp;
    }

    this.sunLight.color.lerp(this.targetSunColor, skyLerp);
    this.sunLight.intensity += (targetSunInt - this.sunLight.intensity) * skyLerp;
    this.sunLight.position.lerp(this.targetSunPos, skyLerp);

    this.hemiLight.color.lerp(this.targetHemiSky, skyLerp);
    this.hemiLight.groundColor.lerp(this.targetHemiGround, skyLerp);
    this.fillLight.color.lerp(this.targetFillColor, skyLerp);
    this.fillLight.intensity += (targetFillInt - this.fillLight.intensity) * skyLerp;

    this.scene.environmentRotation.y += (targetEnvRotY - this.scene.environmentRotation.y) * skyLerp;
    this.scene.environmentIntensity += (targetEnvInt - this.scene.environmentIntensity) * skyLerp;
    this.currGoldenHour += (targetGolden - this.currGoldenHour) * skyLerp;

    this.oceanMat.uniforms.uTime.value = elapsed;
    let activeRipples = 0;
    for (let i = 0; i < this.maxRipples; i++) {
      const rTime = this.rippleBuffer[i].z;
      if (rTime >= 0 && elapsed - rTime < 4.5) {
        activeRipples = 1;
        break;
      }
    }
    this.oceanMat.uniforms.uHasActiveRipples.value = activeRipples;
    this.oceanMat.uniforms.uGoldenHour.value = this.currGoldenHour;
    (this.oceanMat.uniforms.uSkyColor.value as THREE.Color).copy(this.scratchSky);
    (this.oceanMat.uniforms.uShallowColor.value as THREE.Color).lerp(this.targetShallowColor, skyLerp);
    (this.oceanMat.uniforms.uDeepColor.value as THREE.Color).lerp(this.targetDeepColor, skyLerp);

    // Submerged Colossus Hand gently breathes and sways underwater when ocean ripples pass overhead
    if (this.submergedHandRig) {
      this.submergedSwayImpulse *= Math.exp(-1.8 * safeDt);
      const sway = Math.sin(elapsed * 2.4) * this.submergedSwayImpulse;
      this.submergedHandRig.applyBlendedPose(
        'PART_AND_RELEASE',
        'OPEN_PALM_UP',
        0.16 + Math.sin(elapsed * 0.42) * 0.06,
        elapsed,
        0,
        0.75
      );
      this.submergedHandGroup.position.set(
        this.submergedRippleDir.x * sway * 0.24,
        -3.8 + Math.sin(elapsed * 0.65) * 0.09,
        0.25 + this.submergedRippleDir.y * sway * 0.24
      );
      this.submergedHandGroup.rotation.set(
        -Math.PI * 0.5 + sway * 0.035,
        2.35 + Math.sin(elapsed * 0.16) * 0.04,
        0.06 + sway * 0.025
      );
    }

    // Living Citadel props: gently bobbing boats & orbiting paper gliders
    if (this.boat1Group) {
      this.boat1Group.position.y = -0.39 + Math.sin(elapsed * 1.45) * 0.045;
      this.boat1Group.rotation.x = Math.sin(elapsed * 1.15) * 0.055;
      this.boat1Group.rotation.z = Math.cos(elapsed * 1.32) * 0.065;
      this.boat1Group.rotation.y = 0.45 + Math.sin(elapsed * 0.35) * 0.08;
    }
    if (this.boat2Group) {
      this.boat2Group.position.y = -0.39 + Math.sin(elapsed * 1.32 + 2.1) * 0.045;
      this.boat2Group.rotation.x = Math.cos(elapsed * 1.18 + 1.4) * 0.055;
      this.boat2Group.rotation.z = Math.sin(elapsed * 1.4 + 0.9) * 0.065;
      this.boat2Group.rotation.y = -2.55 + Math.cos(elapsed * 0.31) * 0.08;
    }
    if (this.glider1OrbitGroup) {
      const a1 = elapsed * 0.42;
      const r1 = 3.25;
      this.glider1OrbitGroup.position.set(
        Math.cos(a1) * r1,
        4.15 + Math.sin(elapsed * 1.3) * 0.24,
        Math.sin(a1) * r1
      );
      this.glider1OrbitGroup.rotation.set(0.08 * Math.sin(elapsed * 1.3), -a1 + Math.PI * 0.5, 0.24);
    }
    if (this.glider2OrbitGroup) {
      const a2 = -elapsed * 0.34 + 2.4;
      const r2 = 4.35;
      this.glider2OrbitGroup.position.set(
        Math.cos(a2) * r2,
        4.75 + Math.cos(elapsed * 1.05 + 1.1) * 0.28,
        Math.sin(a2) * r2
      );
      this.glider2OrbitGroup.rotation.set(0.06 * Math.cos(elapsed * 1.05), -a2 - Math.PI * 0.5, -0.22);
    }

    // Foundry Hall interior glow & ring rotation
    const targetSpireLight = this.spireOpen ? 14.0 : 0.0;
    this.spireInteriorLight.intensity += (targetSpireLight - this.spireInteriorLight.intensity) * skyLerp;
    for (let i = 0; i < this.foundryInteriorRings.length; i++) {
      const ring = this.foundryInteriorRings[i];
      ring.visible = this.spireOpen;
      if (this.spireOpen) {
        ring.rotation.z = elapsed * (0.35 + i * 0.15) * (i % 2 === 0 ? 1 : -1);
      }
    }

    // Update drifting horizon clouds (zero allocations)
    for (let i = 0; i < this.cloudCount; i++) {
      const c = this.cloudStates[i];
      const ang = c.angle + elapsed * c.speed;
      this.scratchDummy.position.set(Math.cos(ang) * c.radius, c.y, Math.sin(ang) * c.radius);
      this.scratchDummy.scale.set(c.scaleX, c.scaleY, c.scaleZ);
      this.scratchDummy.rotation.set(0, -ang, 0);
      this.scratchDummy.updateMatrix();
      this.cloudInstanced.setMatrixAt(i, this.scratchDummy.matrix);
    }
    this.cloudInstanced.instanceMatrix.needsUpdate = true;

    // Camera choreography: Spire Foundry interior vs Pavilion Alcove view vs Island overview
    const aspect = width / Math.max(height, 1);
    const isPortrait = aspect < 0.85;
    const mobilePullback = isPortrait ? Math.min(1.88, 0.92 / Math.max(aspect, 0.44)) : 1.0;

    let selectedLm: LandmarkRuntime | null = null;
    if (this.selectedProjectId && !this.spireOpen) {
      for (let i = 0; i < this.landmarks.length; i++) {
        if (this.landmarks[i].project.id === this.selectedProjectId) {
          selectedLm = this.landmarks[i];
          break;
        }
      }
    }

    if (this.spireOpen) {
      this.scratchCamTarget.set(pointerNdcX * 0.12, 1.82 + pointerNdcY * 0.08, 0.82);
      this.scratchLookTarget.set(0, 1.56, -0.65);
    } else if (selectedLm) {
      const radialLen = Math.hypot(selectedLm.anchor.x, selectedLm.anchor.z) || 1;
      const outX = selectedLm.anchor.x / radialLen;
      const outZ = selectedLm.anchor.z / radialLen;
      const tanX = -outZ;
      const tanZ = outX;

      const isVinylDeck = selectedLm.project.id === 'vinyldeck';
      const distOut = (isVinylDeck ? 1.95 : 3.05) * mobilePullback;
      const sideOff = (isVinylDeck ? -0.65 : 1.35) * mobilePullback;
      const camY = isVinylDeck ? selectedLm.anchor.y + 2.65 : selectedLm.anchor.y + 1.55;

      const camX = selectedLm.anchor.x + outX * distOut + tanX * sideOff;
      const camZ = selectedLm.anchor.z + outZ * distOut + tanZ * sideOff;
      this.scratchCamTarget.set(camX, camY, camZ);

      const fwdX = selectedLm.anchor.x - camX;
      const fwdZ = selectedLm.anchor.z - camZ;
      const fwdLen = Math.hypot(fwdX, fwdZ) || 1;
      const rightX = -fwdZ / fwdLen;
      const rightZ = fwdX / fwdLen;
      const rightShift = isPortrait ? 0.1 : isVinylDeck ? 0.68 : 0.92;
      this.scratchLookTarget.set(
        selectedLm.anchor.x + rightX * rightShift,
        selectedLm.anchor.y + (isVinylDeck ? 0.25 : 0.42),
        selectedLm.anchor.z + rightZ * rightShift
      );
    } else {
      const stage6Pull = smoothstep(0.88, 1.0, progress);
      const portalZoom = progress < 0.68 ? 1 - smoothstep(0.55, 0.68, progress) : 0;
      const orbitAzimuth = 0.72 + stage5T * 0.42 + pointerNdcX * 0.14 - arrivalDescent * 0.22;
      const baseDist =
        (14.4 + stage6Pull * 4.2 + arrivalDescent * 4.4 + portalZoom * 11.5) * mobilePullback;
      const camHeight =
        8.4 +
        arrivalDescent * 5.0 +
        portalZoom * 6.0 +
        stage6Pull * (isPortrait ? 2.8 : 1.8) -
        pointerNdcY * 0.55;
      this.scratchCamTarget.set(
        Math.cos(orbitAzimuth) * baseDist,
        camHeight,
        Math.sin(orbitAzimuth) * baseDist
      );
      this.scratchLookTarget.set(0, 0.5 - stage6Pull * (isPortrait ? 1.65 : 0.55), 0);
    }

    if (!this.cameraInitialized) {
      this.camera.position.copy(this.scratchCamTarget);
      this.currLookAt.copy(this.scratchLookTarget);
      this.cameraInitialized = true;
    } else {
      const camFactor = 1 - Math.exp(-5.4 * safeDt);
      this.camera.position.lerp(this.scratchCamTarget, camFactor);
      this.currLookAt.lerp(this.scratchLookTarget, camFactor);
    }
    this.camera.lookAt(this.currLookAt);
    this.camera.updateMatrixWorld();

    // Project spire marker
    if (!markersActive || this.spireOpen) {
      this.spireMarker.visible = false;
    } else {
      this.scratchProj.copy(this.spireMarkerWorldPos).project(this.camera);
      const spireInView =
        this.scratchProj.z >= -1 &&
        this.scratchProj.z <= 1 &&
        Math.abs(this.scratchProj.x) <= 1.02 &&
        Math.abs(this.scratchProj.y) <= 1.02;
      this.spireMarker.visible = spireInView;
      this.spireMarker.x = (this.scratchProj.x * 0.5 + 0.5) * width;
      this.spireMarker.y = (-this.scratchProj.y * 0.5 + 0.5) * height;
    }

    // Project active pavilion anchor for Diegetic Blueprint Console leader line
    if (!markersActive || !selectedLm || this.spireOpen) {
      this.activePavilionAnchor.visible = false;
    } else {
      this.scratchProj.copy(selectedLm.anchor).project(this.camera);
      const anchorInView =
        this.scratchProj.z >= -1 &&
        this.scratchProj.z <= 1 &&
        Math.abs(this.scratchProj.x) <= 1.05 &&
        Math.abs(this.scratchProj.y) <= 1.05;
      this.activePavilionAnchor.visible = anchorInView;
      this.activePavilionAnchor.x = (this.scratchProj.x * 0.5 + 0.5) * width;
      this.activePavilionAnchor.y = (-this.scratchProj.y * 0.5 + 0.5) * height;
    }

    // Animate landmarks (hover/selection glow, 3D micro-toys, beacons) & update 2D screen markers
    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      const isActive =
        this.hoveredProjectId === lm.project.id || this.selectedProjectId === lm.project.id;
      const targetHover = isActive ? 1 : 0;
      lm.hoverAmount += (targetHover - lm.hoverAmount) * (1 - Math.exp(-10 * safeDt));

      lm.toyPulseAge += safeDt;
      lm.toyEnergy *= Math.exp(-2.4 * safeDt);
      if (lm.project.id === 'vinyldeck' || lm.project.id === 'kinema') {
        lm.toyVelocity *= Math.exp(-0.85 * safeDt);
        lm.toyAngle += lm.toyVelocity * safeDt;
      } else if (lm.project.id === 'signal_zero') {
        lm.toyAngle += (lm.toyTargetAngle - lm.toyAngle) * (1 - Math.exp(-7.5 * safeDt));
      }

      const pid = lm.project.id;
      for (let mIdx = 0; mIdx < lm.meshEntries.length; mIdx++) {
        const entry = lm.meshEntries[mIdx];
        if (pid === 'vinyldeck' || pid === 'kinema') {
          entry.mesh.rotation.y = entry.baseRot.y + lm.toyAngle;
          entry.mesh.position.copy(entry.basePos);
          entry.mesh.scale.copy(entry.baseScale);
        } else if (pid === 'signal_zero') {
          if (entry.mesh.name === 'landmark_signal_zero_halo') {
            entry.mesh.rotation.z = entry.baseRot.z + lm.toyAngle + elapsed * 0.35;
          } else if (entry.mesh.name === 'landmark_signal_zero') {
            entry.mesh.rotation.y = entry.baseRot.y + lm.toyAngle * 0.5;
            const lift =
              lm.toyPulseAge < 0.6 ? Math.sin((lm.toyPulseAge / 0.6) * Math.PI) * 0.12 : 0;
            entry.mesh.position.set(entry.basePos.x, entry.basePos.y + lift, entry.basePos.z);
          } else {
            entry.mesh.position.copy(entry.basePos);
            entry.mesh.rotation.copy(entry.baseRot);
          }
          entry.mesh.scale.copy(entry.baseScale);
        } else if (pid === 'cadence') {
          if (entry.mesh.name.startsWith('cadence_key_')) {
            const keyIdx = parseInt(entry.mesh.name.slice(-1), 10) || 0;
            const localAge = lm.toyPulseAge - keyIdx * 0.045;
            const bounce =
              localAge >= 0 && localAge < 0.26
                ? Math.sin((localAge / 0.26) * Math.PI) * 0.08
                : 0;
            entry.mesh.position.set(entry.basePos.x, entry.basePos.y - bounce, entry.basePos.z);
          } else {
            const bounce =
              lm.toyPulseAge < 0.45 ? Math.sin((lm.toyPulseAge / 0.45) * Math.PI) * 0.04 : 0;
            entry.mesh.position.set(entry.basePos.x, entry.basePos.y - bounce, entry.basePos.z);
          }
          entry.mesh.rotation.copy(entry.baseRot);
          entry.mesh.scale.copy(entry.baseScale);
        } else if (pid === 'sketchsql') {
          const pulse =
            lm.toyPulseAge < 0.65 ? Math.sin((lm.toyPulseAge / 0.65) * Math.PI) * 0.08 : 0;
          entry.mesh.position.copy(entry.basePos);
          entry.mesh.rotation.copy(entry.baseRot);
          entry.mesh.scale.set(
            entry.baseScale.x * (1 + pulse * 0.5),
            entry.baseScale.y * (1 + pulse),
            entry.baseScale.z * (1 + pulse * 0.5)
          );
        } else {
          entry.mesh.position.copy(entry.basePos);
          entry.mesh.rotation.copy(entry.baseRot);
          entry.mesh.scale.copy(entry.baseScale);
        }
      }

      const toyGlowBoost = lm.toyEnergy * 1.4;
      for (let j = 0; j < lm.materials.length; j++) {
        const mat = lm.materials[j];
        if (mat.userData.isGlowingMat) {
          const baseInt =
            typeof mat.userData.baseEmissiveIntensity === 'number'
              ? (mat.userData.baseEmissiveIntensity as number)
              : 1.0;
          mat.emissiveIntensity = baseInt + lm.hoverAmount * 1.15 + toyGlowBoost;
        } else {
          mat.emissiveIntensity = lm.hoverAmount * 0.035 + toyGlowBoost * 0.14;
          if (lm.hoverAmount > 0.01) {
            mat.emissive.copy(lm.accentColor);
          } else {
            mat.emissive.setRGB(0, 0, 0);
          }
        }
      }

      const voxaPulse =
        pid === 'voxa' && lm.toyPulseAge < 0.8
          ? Math.sin((lm.toyPulseAge / 0.8) * Math.PI * 3) * (1 - lm.toyPulseAge / 0.8) * 0.35
          : 0;
      const sqlRingPulse =
        pid === 'sketchsql' && lm.toyPulseAge < 0.65
          ? Math.sin((lm.toyPulseAge / 0.65) * Math.PI) * 0.28
          : 0;
      const ringScale =
        1 + lm.hoverAmount * 0.22 + Math.sin(elapsed * 2.8 + i) * 0.04 + voxaPulse + sqlRingPulse;
      lm.ringMesh.scale.setScalar(ringScale);
      lm.ringMat.opacity = Math.min(1, 0.55 + lm.hoverAmount * 0.45 + lm.toyEnergy * 0.35);

      lm.beaconMesh.rotation.y = elapsed * 1.4 + i;
      lm.beaconMesh.position.y =
        lm.anchor.y + 0.92 + Math.sin(elapsed * 2.2 + i) * 0.1 + lm.hoverAmount * 0.2 + voxaPulse * 0.4;
      lm.beaconMat.opacity = 0.76 + lm.hoverAmount * 0.24;
      lm.beaconMat.color
        .copy(lm.accentColor)
        .multiplyScalar(1.35 + lm.hoverAmount * 0.85 + lm.toyEnergy * 0.7);

      const marker = this.screenMarkers[i];
      if (!markersActive || this.spireOpen) {
        marker.visible = false;
      } else {
        this.scratchProj.copy(lm.markerPos).project(this.camera);
        const inView =
          this.scratchProj.z >= -1 &&
          this.scratchProj.z <= 1 &&
          Math.abs(this.scratchProj.x) <= 1.02 &&
          Math.abs(this.scratchProj.y) <= 1.02;
        marker.visible = inView;
        marker.x = (this.scratchProj.x * 0.5 + 0.5) * width;
        marker.y = (-this.scratchProj.y * 0.5 + 0.5) * height;
      }
    }

    renderer.setRenderTarget(outputTarget);
    renderer.clear();
    renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.seafloorGeo.dispose();
    this.seafloorMat.dispose();
    this.oceanGeo.dispose();
    this.oceanMat.dispose();
    this.plazaDiscGeo.dispose();
    this.plazaHaloMat.dispose();
    this.contactShadowGeo.dispose();
    this.contactShadowMat.dispose();
    this.foliageGeo.dispose();
    this.foliageMat.dispose();
    this.cloudGeo.dispose();
    this.cloudMat.dispose();

    for (const g of this.decorGeos) {
      g.dispose();
    }
    for (const m of this.decorMats) {
      m.dispose();
    }
  }
}
