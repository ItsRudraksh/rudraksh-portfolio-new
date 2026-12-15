import * as THREE from 'three';
import projectsJson from '../data/projects.json';
import type {
  CitadelLandmarkProject,
  KinemaFilmItem,
  LandmarkScreenMarker,
  ProjectsDataset,
  ScreenAnchorPoint,
  SkyMode,
} from '../types/signalZero';
import type { AudioEngine } from '../core/AudioEngine';
import type { HandPoseId } from '../timeline/masterTimeline';
import oceanVert from '../shaders/ocean.vert.glsl';
import oceanFrag from '../shaders/ocean.frag.glsl';
import type { AssetVault } from './AssetVault';
import { HandRigController, type FingerName } from './HandRigController';
import {
  applyCitadelXRayToMaterial,
  applyHandXRayToStandardMaterial,
  attachBarycentricAttribute,
  type XRaySharedUniforms,
} from './HandXRayMaterial';
import { KinemaSpaceGlobe } from './KinemaSpaceGlobe';

const PROJECTS_DATA = projectsJson as ProjectsDataset;
const NOMINAL_VINYL_RAD_PER_SEC = (33.333 / 60) * Math.PI * 2; // 3.49066 rad/s
const CADENCE_KEY_LABELS = ['1 · Q', '2 · W', '3 · E', '4 · A', '5 · S', '6 · D'] as const;
const CADENCE_KEY_FINGERS: FingerName[] = ['index', 'middle', 'ring', 'index', 'middle', 'pinky'];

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

interface CadenceKeyRuntime {
  keyIndex: number;
  mesh: THREE.Mesh | null;
  basePos: THREE.Vector3;
  ledMesh: THREE.Mesh;
  ledMat: THREE.MeshBasicMaterial;
  pressAmount: number;
  flashEnergy: number;
}

interface SketchPacketRuntime {
  curve: THREE.CatmullRomCurve3;
  mesh: THREE.Mesh;
  speed: number;
  offset: number;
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
 * 8-Slot Interfering Voronoi Ocean & Six Playable Living Dimensions (t: 0.68 -> 1.00).
 */
export class Stage5CitadelWorld {
  private readonly tier: 0 | 1;
  private readonly xrayUniforms: XRaySharedUniforms;
  private audio: AudioEngine | null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.15, 220);

  private readonly scratchSky = new THREE.Color('#121B30');
  private readonly spaceSkyColor = new THREE.Color('#04070D');
  private readonly targetSky = new THREE.Color('#121B30');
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
  private readonly metaShrineKeyLight: THREE.PointLight;
  private readonly metaShrineRimLight: THREE.PointLight;
  private readonly vinylRimLight: THREE.PointLight;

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

  // Submerged Colossus Hand
  private readonly submergedHandGroup = new THREE.Group();
  private submergedHandRig: HandRigController | null = null;
  private submergedHandMat: THREE.MeshStandardMaterial | null = null;
  private submergedSwayImpulse = 0;
  private readonly submergedRippleDir = new THREE.Vector2(0, 1);

  // Dimension Hijack Hand Rig (17-bone interactive hero hand)
  private readonly dimensionHandHolder = new THREE.Group();
  private dimensionHandRig: HandRigController | null = null;
  private dimensionHandMat: THREE.MeshStandardMaterial | null = null;

  private readonly islandRoot = new THREE.Group();
  private fallbackIslandGroup: THREE.Group | null = null;
  private fallbackPlazaGroup: THREE.Group | null = null;
  private loadedIslandClone: THREE.Group | null = null;
  private loadedLivingProps = false;

  // VinylDeck Underworld state
  private readonly vinylUnderworldHolder = new THREE.Group();
  private vinylPlatterMesh: THREE.Mesh | null = null;
  private vinylTonearmPivot: THREE.Object3D | null = null;
  private vinylDiscTexture: THREE.CanvasTexture | null = null;
  private readonly vinylPlatterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.78);
  private vinylFlipProgress = 0;
  private vinylEntryElapsed = 0;
  private vinylTonearmDropT = 0;
  private vinylTonearmDropFired = false;
  private vinylPlatterAngle = 0;
  private vinylAngularVel = NOMINAL_VINYL_RAD_PER_SEC;
  private vinylDragPrevAngle = 0;
  private vinylDragging = false;
  public vinyldeckFlipped = false;
  public vinyldeckRpm = 33.33;
  public vinyldeckScratching = false;

  // Cadence 6-key mechanical deck + LED underglow + plaza shockwave
  private readonly cadenceKeys: CadenceKeyRuntime[] = [];
  private readonly cadenceShockwaveMesh: THREE.Mesh;
  private readonly cadenceShockwaveMat: THREE.MeshBasicMaterial;
  private cadenceShockwaveAge = 10;
  public cadenceDemoActive = false;
  private cadenceDemoTimer = 0;
  private cadenceDemoStep = 0;
  private cadenceDemoFingerCooldown = 0;

  // SketchSQL holographic chamber & slam
  private readonly sketchHoloGroup = new THREE.Group();
  private readonly sketchPackets: SketchPacketRuntime[] = [];
  private sketchEntryElapsed = 0;
  private sketchSlamFired = false;
  private sketchHoloProgress = 0;
  private sketchShakeTimer = 0;

  // Kinema Space Globe orbital dimension (y = 44)
  private readonly kinemaGlobe = new KinemaSpaceGlobe();
  private kinemaLaunchProgress = 0;
  private kinemaEntryElapsed = 0;
  public kinemaSelectedFilm: KinemaFilmItem | null = null;

  // Voxa Voice Spire acoustic rings & harmonic ocean shockwaves
  private readonly voxaRingsGroup = new THREE.Group();
  private readonly voxaRingMeshes: THREE.Mesh[] = [];
  private readonly voxaRingMats: THREE.MeshBasicMaterial[] = [];
  private voxaPulseActive = false;
  private voxaPulseAmplitude = 0;
  private voxaShockwaveCooldown = 0;
  public voxaSpeaking = false;

  // 6th Meta Shrine (signal_zero) Easter Egg
  public metaShrineActive = false;
  private metaShrineBypassed = false;
  private metaShrineTimer = 0;
  private metaShrineProgress = 0;
  public glitchTimer = 0;

  private boat1Group: THREE.Group | null = null;
  private boat2Group: THREE.Group | null = null;
  private glider1OrbitGroup: THREE.Group | null = null;
  private glider2OrbitGroup: THREE.Group | null = null;
  private readonly foundryInteriorRings: THREE.Mesh[] = [];
  private readonly foundryInteriorMeshes: THREE.Object3D[] = [];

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
  private readonly scratchVecA = new THREE.Vector3();
  private readonly scratchVecB = new THREE.Vector3();
  private readonly scratchVecC = new THREE.Vector3();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchEuler = new THREE.Euler();

  private cameraInitialized = false;
  public hoveredProjectId: string | null = null;
  public hoveredSpire = false;
  public selectedProjectId: string | null = null;
  public spireOpen = false;
  public skyModeOverride: SkyMode | null = null;
  public currentSkyMode: SkyMode = 'twilight';
  private handPoseOverride: HandPoseId | null = null;
  private activeDimensionPose = 'PART_AND_RELEASE';
  private benchmarkOrbitActive = false;
  private benchmarkOrbitAngle = 0;

  constructor(tier: 0 | 1, xrayUniforms: XRaySharedUniforms, audio: AudioEngine | null = null) {
    this.tier = tier;
    this.xrayUniforms = xrayUniforms;
    this.audio = audio;
    this.maxRipples = tier === 0 ? 4 : 8;
    this.rippleBuffer = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0));

    this.scene.background = SKY_PRESETS.twilight.sky.clone();
    this.scene.fog = new THREE.FogExp2('#121B30', SKY_PRESETS.twilight.fogDensity);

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

    // Dedicated Meta Shrine / Hand Hijack Rim Lights
    this.metaShrineKeyLight = new THREE.PointLight(0xf3efe6, 0, 14, 1.2);
    this.metaShrineRimLight = new THREE.PointLight(0x1fb885, 0, 14, 1.2);
    this.scene.add(this.metaShrineKeyLight, this.metaShrineRimLight);

    // VinylDeck underworld crimson/emerald rim light
    this.vinylRimLight = new THREE.PointLight(0xe04868, 0, 12, 1.5);
    this.vinylRimLight.position.set(-1.6, 1.3, 1.8);
    this.vinylUnderworldHolder.add(this.vinylRimLight);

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

    // Dimension Hijack Hand holder
    this.dimensionHandHolder.visible = false;
    this.scene.add(this.dimensionHandHolder);

    // Translucent 8-slot interfering Voronoi lagoon ocean (renderOrder 2)
    this.oceanMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uShallowColor: { value: new THREE.Color('#148B80') },
        uDeepColor: { value: new THREE.Color('#071F30') },
        uSkyColor: { value: new THREE.Color('#121B30') },
        uGoldenHour: { value: 0.15 },
        uRipples: { value: this.rippleBuffer },
        uMaxRipples: { value: this.maxRipples },
        uHasActiveRipples: { value: 0 },
        tNoiseLut: { value: xrayUniforms.tNoiseLut.value },
        uAcousticOrigin: { value: new THREE.Vector2(2.9, -1.5) },
        uAcousticEnergy: { value: 0 },
        uUnderworldGlow: { value: 0 },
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

    // Mount inverted VinylDeck Underworld holder cleanly below the island underbelly (-1.48 -> +1.48 when flipped)
    this.vinylUnderworldHolder.position.set(0, -1.48, 0);
    this.vinylUnderworldHolder.rotation.set(0, 0, Math.PI);
    this.vinylUnderworldHolder.scale.setScalar(1.36);
    this.vinylUnderworldHolder.visible = false;
    this.islandRoot.add(this.vinylUnderworldHolder);

    // Cadence plaza shockwave ring
    const cadenceShockGeo = new THREE.RingGeometry(0.32, 0.44, 48);
    this.cadenceShockwaveMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38BDF8').multiplyScalar(1.4),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.cadenceShockwaveMesh = new THREE.Mesh(cadenceShockGeo, this.cadenceShockwaveMat);
    this.cadenceShockwaveMesh.rotation.x = -Math.PI / 2;
    this.cadenceShockwaveMesh.position.set(2.85, 0.62, 1.75);
    this.cadenceShockwaveMesh.visible = false;
    this.islandRoot.add(this.cadenceShockwaveMesh);
    this.decorGeos.push(cadenceShockGeo);
    this.decorMats.push(this.cadenceShockwaveMat);

    this.buildArchitecturalPlaza();
    this.buildFoundryInterior();
    this.buildFallbackIsland();
    this.buildLandmarks();
    this.buildSketchSqlChamber();
    this.buildVoxaRings();
    this.islandRoot.add(this.fallbackPlazaGroup);
    this.scene.add(this.islandRoot);

    // Orbital Kinema Space Cinema Globe at y = 44
    this.kinemaGlobe.root.position.set(0, 44, 0);
    this.kinemaGlobe.root.visible = false;
    this.scene.add(this.kinemaGlobe.root);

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

  public setAudioEngine(audio: AudioEngine): void {
    this.audio = audio;
  }

  public getCamera(): THREE.PerspectiveCamera {
    return this.camera;
  }

  public setHandPoseOverride(pose: HandPoseId | null): void {
    this.handPoseOverride = pose;
  }

  public getActivePoseName(): string {
    return this.activeDimensionPose;
  }

  public setBenchmarkOrbit(active: boolean, angleRad = 0): void {
    this.benchmarkOrbitActive = active;
    this.benchmarkOrbitAngle = angleRad;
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
      opacity: 0.54,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const colMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#101918'),
      emissive: new THREE.Color('#0E5E48'),
      emissiveIntensity: 0.42,
      metalness: 0.78,
      roughness: 0.24,
    });
    const shaftMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#1FB885'),
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.decorMats.push(ringMat, colMat, shaftMat);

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
      this.foundryInteriorMeshes.push(ring);
    }

    // 8 Vertical Obsidian-Titanium Rotunda Columns inside the Command Spire
    const colGeo = new THREE.CylinderGeometry(0.055, 0.075, 2.8, 10);
    this.decorGeos.push(colGeo);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + 0.2;
      const col = new THREE.Mesh(colGeo, colMat);
      col.position.set(Math.cos(ang) * 1.06, 1.45, Math.sin(ang) * 1.06);
      col.visible = false;
      this.islandRoot.add(col);
      this.foundryInteriorMeshes.push(col);
    }

    // 4 Vertical Emerald Light Shafts
    const shaftGeo = new THREE.PlaneGeometry(0.18, 2.65);
    this.decorGeos.push(shaftGeo);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.4;
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      shaft.position.set(Math.cos(ang) * 0.85, 1.55, Math.sin(ang) * 0.85);
      shaft.rotation.y = -ang + Math.PI * 0.5;
      shaft.visible = false;
      this.islandRoot.add(shaft);
      this.foundryInteriorMeshes.push(shaft);
    }
  }

  private buildSketchSqlChamber(): void {
    this.sketchHoloGroup.position.set(-2.8, -0.85, -1.6);
    this.sketchHoloGroup.visible = false;

    const plinthGeo = new THREE.CylinderGeometry(1.12, 1.24, 0.08, 8);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0E1E24'),
      emissive: new THREE.Color('#1FB885'),
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.72,
      roughness: 0.16,
      metalness: 0.45,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    this.sketchHoloGroup.add(plinth);

    const haloRingGeo = new THREE.TorusGeometry(1.18, 0.02, 8, 48);
    const haloRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#A855F7').multiplyScalar(1.3),
      transparent: true,
      opacity: 0.85,
      toneMapped: false,
    });
    const haloRing = new THREE.Mesh(haloRingGeo, haloRingMat);
    haloRing.rotation.x = Math.PI / 2;
    haloRing.position.y = 0.04;
    this.sketchHoloGroup.add(haloRing);

    const nodeGeo = new THREE.BoxGeometry(0.28, 0.62, 0.22);
    const nodeEdgeGeo = new THREE.EdgesGeometry(nodeGeo);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#160E28'),
      emissive: new THREE.Color('#A855F7'),
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.58,
      roughness: 0.2,
      metalness: 0.3,
    });
    const edgeMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#1FB885'),
      toneMapped: false,
    });

    const nodeCoords: Array<[number, number, number]> = [
      [-0.56, 0.42, -0.44],
      [0.56, 0.54, -0.38],
      [-0.46, 0.48, 0.5],
      [0.52, 0.38, 0.48],
    ];
    const nodeVecs = nodeCoords.map(([x, y, z]) => new THREE.Vector3(x, y, z));

    for (let i = 0; i < nodeVecs.length; i++) {
      const nPos = nodeVecs[i];
      const monolith = new THREE.Mesh(nodeGeo, nodeMat);
      monolith.position.copy(nPos);
      const wire = new THREE.LineSegments(nodeEdgeGeo, edgeMat);
      monolith.add(wire);
      this.sketchHoloGroup.add(monolith);
    }

    // Pulsing 3D Bezier Conduit Tubes & traveling packets
    const tubeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#1FB885').multiplyScalar(1.2),
      transparent: true,
      opacity: 0.72,
      toneMapped: false,
    });
    const pktGeo = new THREE.SphereGeometry(0.045, 10, 10);
    const pktMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#E9D5FF').multiplyScalar(1.4),
      toneMapped: false,
    });

    const edges: Array<[number, number]> = [
      [0, 1],
      [0, 2],
      [1, 3],
      [2, 3],
      [0, 3],
    ];
    for (let i = 0; i < edges.length; i++) {
      const [aIdx, bIdx] = edges[i];
      const a = nodeVecs[aIdx];
      const b = nodeVecs[bIdx];
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      mid.y += 0.36;
      const curve = new THREE.CatmullRomCurve3([a, mid, b]);
      const tubeGeo = new THREE.TubeGeometry(curve, 20, 0.016, 6, false);
      this.sketchHoloGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
      this.decorGeos.push(tubeGeo);

      const pkt = new THREE.Mesh(pktGeo, pktMat);
      this.sketchHoloGroup.add(pkt);
      this.sketchPackets.push({
        curve,
        mesh: pkt,
        speed: 0.55 + i * 0.09,
        offset: i * 0.21,
      });
    }

    this.decorGeos.push(plinthGeo, haloRingGeo, nodeGeo, nodeEdgeGeo, pktGeo);
    this.decorMats.push(plinthMat, haloRingMat, nodeMat, edgeMat, tubeMat, pktMat);
    this.islandRoot.add(this.sketchHoloGroup);
  }

  private buildVoxaRings(): void {
    this.voxaRingsGroup.position.set(2.9, 0.75, -1.5);
    for (let i = 0; i < 4; i++) {
      const geo = new THREE.TorusGeometry(0.48 + i * 0.15, 0.018, 10, 48);
      const col = i % 2 === 0 ? '#EC4899' : '#1FB885';
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(col).multiplyScalar(1.35),
        transparent: true,
        opacity: 0.42,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = Math.PI * 0.5;
      mesh.position.y = i * 0.34;
      this.voxaRingsGroup.add(mesh);
      this.voxaRingMeshes.push(mesh);
      this.voxaRingMats.push(mat);
      this.decorGeos.push(geo);
      this.decorMats.push(mat);
    }
    this.islandRoot.add(this.voxaRingsGroup);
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

  private createVinylGrooveTexture(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    const cx = size * 0.5;
    const cy = size * 0.5;

    ctx.fillStyle = '#07090C';
    ctx.fillRect(0, 0, size, size);

    // Anisotropic vinyl sheen quadrants
    const sheen = ctx.createConicGradient(0.4, cx, cy);
    sheen.addColorStop(0.0, 'rgba(31, 184, 133, 0.14)');
    sheen.addColorStop(0.18, 'rgba(255, 255, 255, 0.08)');
    sheen.addColorStop(0.35, 'rgba(10, 14, 18, 0.02)');
    sheen.addColorStop(0.5, 'rgba(224, 72, 104, 0.12)');
    sheen.addColorStop(0.68, 'rgba(255, 255, 255, 0.08)');
    sheen.addColorStop(0.85, 'rgba(10, 14, 18, 0.02)');
    sheen.addColorStop(1.0, 'rgba(31, 184, 133, 0.14)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(cx, cy, 248, 0, Math.PI * 2);
    ctx.fill();

    // Concentric micro-grooves
    for (let r = 88; r <= 228; r += 3) {
      ctx.strokeStyle =
        r % 18 === 0
          ? 'rgba(31, 184, 133, 0.34)'
          : r % 9 === 0
            ? 'rgba(243, 239, 230, 0.14)'
            : 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = r % 18 === 0 ? 1.4 : 0.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Technics-style rim strobe dots (clearly visible during 33.33 RPM spin & scratch)
    const dotCount = 48;
    for (let i = 0; i < dotCount; i++) {
      const a = (i / dotCount) * Math.PI * 2;
      const dx = cx + Math.cos(a) * 239;
      const dy = cy + Math.sin(a) * 239;
      ctx.fillStyle = i % 4 === 0 ? '#1FB885' : '#E2E8F0';
      ctx.beginPath();
      ctx.arc(dx, dy, i % 4 === 0 ? 3.4 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center label accent ring + crisp 33.33 RPM graphic
    ctx.fillStyle = '#0B2F23';
    ctx.beginPath();
    ctx.arc(cx, cy, 80, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#1FB885';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#F3EFE6';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('VINYLDECK', cx, cy - 22);
    ctx.fillStyle = '#1FB885';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('33.33 RPM', cx, cy + 32);

    ctx.fillStyle = '#040608';
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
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

    // Rigged 17-bone Dimension Hijack Hand (`loaderHandMonolith` with X-Ray shader)
    if (vault.models.loaderHandMonolith && !this.dimensionHandRig) {
      this.dimensionHandMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#14221E'),
        emissive: new THREE.Color('#136E52'),
        emissiveIntensity: 0.28,
        metalness: 0.62,
        roughness: 0.22,
        envMapIntensity: 1.45,
      });
      applyHandXRayToStandardMaterial(this.dimensionHandMat, this.xrayUniforms);
      this.decorMats.push(this.dimensionHandMat);
      this.dimensionHandRig = new HandRigController(
        vault.models.loaderHandMonolith,
        this.dimensionHandMat,
        2.65
      );
      this.dimensionHandHolder.add(this.dimensionHandRig.root);
    }

    // Mount inverted VinylDeck underworld turntable beneath the island
    if (vault.models.citadelVinylUnderworld && !this.vinylPlatterMesh) {
      const vinylClone = vault.models.citadelVinylUnderworld.clone();
      this.vinylDiscTexture = this.createVinylGrooveTexture();

      vinylClone.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh) return;
        const lname = mesh.name.toLowerCase();
        const mat = mesh.material;
        const stdMat =
          mat instanceof THREE.MeshStandardMaterial
            ? mat.clone()
            : new THREE.MeshStandardMaterial({ color: 0x111618, roughness: 0.28, metalness: 0.4 });
        this.decorMats.push(stdMat);

        if (lname.includes('platter')) {
          // Project planar top-down radial UVs onto platter geometry so grooves & strobe dots map concentrically
          const geo = mesh.geometry.clone();
          const posAttr = geo.getAttribute('position');
          const uvAttr = geo.getAttribute('uv');
          if (posAttr && uvAttr) {
            for (let i = 0; i < posAttr.count; i++) {
              const vx = posAttr.getX(i);
              const vz = posAttr.getZ(i);
              uvAttr.setXY(i, 0.5 + vx / 4.55, 0.5 - vz / 4.55);
            }
            uvAttr.needsUpdate = true;
          }
          mesh.geometry = geo;
          this.decorGeos.push(geo);

          stdMat.map = this.vinylDiscTexture;
          stdMat.color.setHex(0xffffff);
          stdMat.roughness = 0.36;
          stdMat.metalness = 0.14;
          stdMat.emissive.set('#082A1F');
          stdMat.emissiveIntensity = 0.18;
          mesh.userData.vinylPlatter = true;
          this.vinylPlatterMesh = mesh;
        } else if (lname.includes('label')) {
          // Project matching radial UVs so "VINYLDECK // 33.33 RPM" label art spins crisply
          const geo = mesh.geometry.clone();
          const posAttr = geo.getAttribute('position');
          const uvAttr = geo.getAttribute('uv');
          if (posAttr && uvAttr) {
            for (let i = 0; i < posAttr.count; i++) {
              const vx = posAttr.getX(i);
              const vz = posAttr.getZ(i);
              uvAttr.setXY(i, 0.5 + vx / 4.55, 0.5 - vz / 4.55);
            }
            uvAttr.needsUpdate = true;
          }
          mesh.geometry = geo;
          this.decorGeos.push(geo);

          mesh.position.set(0, 0.015, 0);
          stdMat.map = this.vinylDiscTexture;
          stdMat.color.setHex(0xffffff);
          stdMat.emissiveMap = this.vinylDiscTexture;
          stdMat.emissive.set('#1FB885');
          stdMat.emissiveIntensity = 0.55;
          stdMat.roughness = 0.35;
          stdMat.metalness = 0.1;
          stdMat.toneMapped = false;
        } else if (lname.includes('tonearm_bar')) {
          // Align tonearm bar cleanly from pivot across the vinyl grooves
          mesh.rotation.order = 'YXZ';
          mesh.rotation.set(Math.PI * 0.5, -2.42, 0);
          mesh.position.set(-0.62, 0.14, -0.72);
          stdMat.color.set('#E2E8F0');
          stdMat.metalness = 0.92;
          stdMat.roughness = 0.16;

          // Add stylus cartridge + glowing emerald LED indicator at tip of tonearm
          const headGeo = new THREE.BoxGeometry(0.14, 0.24, 0.12);
          const headMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color('#131E1C'),
            emissive: new THREE.Color('#1FB885'),
            emissiveIntensity: 1.65,
            metalness: 0.5,
            roughness: 0.2,
            toneMapped: false,
          });
          const head = new THREE.Mesh(headGeo, headMat);
          head.position.set(0, 1.18, -0.05);
          mesh.add(head);
          this.decorGeos.push(headGeo);
          this.decorMats.push(headMat);
        }

        mesh.material = stdMat;
        mesh.castShadow = this.tier === 1;
        mesh.receiveShadow = this.tier === 1;
      });

      this.vinylTonearmPivot = vinylClone.getObjectByName('vinyl_tonearm_pivot') ?? null;
      this.vinylUnderworldHolder.add(vinylClone);
    }

    if (vault.models.citadelIsland && !this.loadedIslandClone) {
      const clone = vault.models.citadelIsland.clone();
      const shadowsOn = this.tier === 1;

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

      // Build glowing per-key LED underglow discs for Cadence 6-key mechanical cluster
      this.cadenceKeys.length = 0;
      const ledDiscGeo = new THREE.CircleGeometry(0.165, 24);
      this.decorGeos.push(ledDiscGeo);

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
                if (m.name.startsWith('cadence_key_')) {
                  const keyIdx = parseInt(m.name.slice(-1), 10);
                  if (!Number.isNaN(keyIdx)) {
                    m.userData.cadenceKeyIndex = keyIdx;
                    const ledMat = new THREE.MeshBasicMaterial({
                      color: new THREE.Color('#38BDF8').multiplyScalar(1.2),
                      transparent: true,
                      opacity: 0.32,
                      side: THREE.DoubleSide,
                      depthWrite: false,
                      blending: THREE.AdditiveBlending,
                      toneMapped: false,
                    });
                    const ledMesh = new THREE.Mesh(ledDiscGeo, ledMat);
                    ledMesh.rotation.x = -Math.PI / 2;
                    ledMesh.position.set(m.position.x, m.position.y - 0.08, m.position.z);
                    ledMesh.userData.projectId = 'cadence';
                    ledMesh.userData.cadenceKeyIndex = keyIdx;
                    ledMesh.layers.enable(1);
                    this.islandRoot.add(ledMesh);
                    this.pickables.push(ledMesh);
                    this.decorMats.push(ledMat);
                    this.cadenceKeys.push({
                      keyIndex: keyIdx,
                      mesh: m,
                      basePos: m.position.clone(),
                      ledMesh,
                      ledMat,
                      pressAmount: 0,
                      flashEnergy: 0,
                    });
                  }
                }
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

  public prepareSpireDescent(): void {
    if (!this.cameraInitialized || this.camera.position.y < 10.5) {
      this.camera.position.set(11.8, 13.8, 11.8);
      this.currLookAt.set(0, 1.5, 0);
      this.cameraInitialized = true;
    }
  }

  public selectProject(projectId: string | null): void {
    const prevId = this.selectedProjectId;

    // 6th Meta Shrine: clicking signal_zero shrine pops the glitch + middle finger Easter egg
    if (projectId === 'signal_zero' && !this.metaShrineBypassed) {
      this.metaShrineActive = true;
      this.metaShrineTimer = 2.4;
      this.glitchTimer = 0.18;
      this.selectedProjectId = null;
      this.spireOpen = false;
      this.audio?.playMetaShrinePop();
      return;
    }

    if (projectId !== 'signal_zero') {
      this.metaShrineBypassed = false;
    }

    if (prevId === 'vinyldeck' && projectId !== 'vinyldeck') {
      this.audio?.stopVinylGroove();
      this.vinylDragging = false;
      this.vinyldeckScratching = false;
    }
    if (prevId === 'cadence' && projectId !== 'cadence') {
      this.cadenceDemoActive = false;
      this.dimensionHandRig?.clearFingerPressTargets();
    }
    if (prevId === 'voxa' && projectId !== 'voxa') {
      this.audio?.stopVoxa();
      this.voxaPulseActive = false;
      this.voxaPulseAmplitude = 0;
    }
    if (prevId === 'kinema' && projectId !== 'kinema') {
      this.kinemaSelectedFilm = null;
      this.kinemaGlobe.focusFilm(null);
      this.kinemaGlobe.endDrag();
    }

    this.selectedProjectId = projectId;
    if (projectId !== null) {
      this.spireOpen = false;
      this.metaShrineActive = false;
    }

    if (projectId !== prevId) {
      if (projectId === 'vinyldeck') {
        this.vinylEntryElapsed = 0;
        this.vinylTonearmDropFired = false;
        this.vinylAngularVel = NOMINAL_VINYL_RAD_PER_SEC;
        this.vinyldeckRpm = 33.33;
      } else if (projectId === 'cadence') {
        this.cadenceDemoActive = true;
        this.cadenceDemoTimer = 0;
        this.cadenceDemoStep = 0;
        this.dimensionHandRig?.clearFingerPressTargets();
      } else if (projectId === 'sketchsql') {
        this.sketchEntryElapsed = 0;
        this.sketchSlamFired = false;
      } else if (projectId === 'kinema') {
        this.kinemaEntryElapsed = 0;
        this.audio?.playKinemaLaunch();
      }
    }
  }

  public dismissMetaShrine(openArchitectureInspector = false): void {
    this.metaShrineActive = false;
    this.metaShrineTimer = 0;
    if (openArchitectureInspector) {
      this.metaShrineBypassed = true;
      this.selectedProjectId = 'signal_zero';
      this.spireOpen = false;
    } else {
      this.metaShrineBypassed = false;
    }
  }

  public setSpireOpen(open: boolean): void {
    if (open && this.selectedProjectId === 'vinyldeck') {
      this.audio?.stopVinylGroove();
      this.vinyldeckScratching = false;
    }
    if (open && this.selectedProjectId === 'voxa') {
      this.audio?.stopVoxa();
      this.voxaPulseActive = false;
    }
    this.spireOpen = open;
    if (open) {
      this.selectedProjectId = null;
      this.metaShrineActive = false;
    }
  }

  public setSkyMode(mode: SkyMode | null): void {
    this.skyModeOverride = mode;
  }

  public setVoxaPulse(amplitude: number, active: boolean): void {
    this.voxaPulseActive = active;
    this.voxaPulseAmplitude = active ? Math.max(0, Math.min(1, amplitude)) : 0;
  }

  public triggerCadenceKey(keyIndex?: number, fromDemo = false): void {
    const idx =
      typeof keyIndex === 'number'
        ? ((Math.floor(keyIndex) % 6) + 6) % 6
        : Math.floor(Math.random() * 6);

    for (let i = 0; i < this.cadenceKeys.length; i++) {
      if (this.cadenceKeys[i].keyIndex === idx) {
        this.cadenceKeys[i].pressAmount = 1.0;
        this.cadenceKeys[i].flashEnergy = 1.0;
        break;
      }
    }

    const finger = CADENCE_KEY_FINGERS[idx];
    if (this.dimensionHandRig && finger) {
      this.dimensionHandRig.setFingerPressTarget(finger, 1.0);
      this.cadenceDemoFingerCooldown = 0.14;
    }

    this.cadenceShockwaveAge = 0;
    this.cadenceShockwaveMesh.visible = true;
    this.triggerPavilionToy('cadence');
    this.audio?.playCadenceKey(idx);

    const latencyMs = +(0.38 + ((idx * 17) % 11) * 0.04).toFixed(2);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('signalzero:cadence-key', {
          detail: {
            keyIndex: idx,
            keyLabel: CADENCE_KEY_LABELS[idx],
            latencyMs,
            fromDemo,
          },
        })
      );
    }
  }

  public pickCadenceKeyAt(pointerNdcX: number, pointerNdcY: number): number | null {
    this.pointerVec2.set(pointerNdcX, pointerNdcY);
    this.raycaster.setFromCamera(this.pointerVec2, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    for (let i = 0; i < hits.length; i++) {
      const k = hits[i].object.userData.cadenceKeyIndex;
      if (typeof k === 'number') return k;
    }
    return null;
  }

  // VinylDeck interactive platter scratch controls
  public isPointerOnVinylPlatter(pointerNdcX: number, pointerNdcY: number): boolean {
    if (!this.vinyldeckFlipped) return false;
    this.pointerVec2.set(pointerNdcX, pointerNdcY);
    this.oceanRaycaster.setFromCamera(this.pointerVec2, this.camera);
    if (!this.oceanRaycaster.ray.intersectPlane(this.vinylPlatterPlane, this.scratchOceanHit)) {
      return false;
    }
    const r = Math.hypot(this.scratchOceanHit.x, this.scratchOceanHit.z);
    return r <= 2.9;
  }

  public handleVinylPointerDown(pointerNdcX: number, pointerNdcY: number): boolean {
    if (!this.vinyldeckFlipped) return false;
    this.pointerVec2.set(pointerNdcX, pointerNdcY);
    this.oceanRaycaster.setFromCamera(this.pointerVec2, this.camera);
    if (!this.oceanRaycaster.ray.intersectPlane(this.vinylPlatterPlane, this.scratchOceanHit)) {
      return false;
    }
    const r = Math.hypot(this.scratchOceanHit.x, this.scratchOceanHit.z);
    if (r > 3.1) return false;

    this.vinylDragging = true;
    this.vinyldeckScratching = true;
    this.vinylDragPrevAngle = Math.atan2(this.scratchOceanHit.z, this.scratchOceanHit.x);
    return true;
  }

  public handleVinylPointerMove(pointerNdcX: number, pointerNdcY: number, dt: number): boolean {
    if (!this.vinylDragging) return false;
    this.pointerVec2.set(pointerNdcX, pointerNdcY);
    this.oceanRaycaster.setFromCamera(this.pointerVec2, this.camera);
    if (!this.oceanRaycaster.ray.intersectPlane(this.vinylPlatterPlane, this.scratchOceanHit)) {
      return false;
    }
    const nextAngle = Math.atan2(this.scratchOceanHit.z, this.scratchOceanHit.x);
    let dAngle = nextAngle - this.vinylDragPrevAngle;
    while (dAngle > Math.PI) dAngle -= Math.PI * 2;
    while (dAngle < -Math.PI) dAngle += Math.PI * 2;
    this.vinylDragPrevAngle = nextAngle;

    this.vinylPlatterAngle -= dAngle;
    const safeDt = Math.max(dt, 0.004);
    this.vinylAngularVel = Math.max(-14, Math.min(14, -dAngle / safeDt));
    const rateNorm = this.vinylAngularVel / NOMINAL_VINYL_RAD_PER_SEC;
    this.vinyldeckRpm = Math.round(rateNorm * 33.33 * 100) / 100;
    this.audio?.setVinylScratch(rateNorm, true);
    return true;
  }

  public handleVinylPointerUp(): void {
    if (!this.vinylDragging) return;
    this.vinylDragging = false;
    this.vinyldeckScratching = false;
    this.audio?.setVinylScratch(this.vinylAngularVel / NOMINAL_VINYL_RAD_PER_SEC, false);
  }

  // Kinema orbital space globe controls
  public isKinemaInSpace(): boolean {
    return this.selectedProjectId === 'kinema' && this.kinemaLaunchProgress > 0.65;
  }

  public applyKinemaSpinDelta(dxPx: number, dyPx: number): void {
    this.kinemaGlobe.applySpinDelta(dxPx, dyPx);
  }

  public endKinemaDrag(): void {
    this.kinemaGlobe.endDrag();
  }

  public pickKinemaFilmAt(pointerNdcX: number, pointerNdcY: number): KinemaFilmItem | null {
    this.pointerVec2.set(pointerNdcX, pointerNdcY);
    this.raycaster.setFromCamera(this.pointerVec2, this.camera);
    return this.kinemaGlobe.raycastFilm(this.raycaster);
  }

  public selectKinemaFilm(filmId: string | null): KinemaFilmItem | null {
    const film = this.kinemaGlobe.focusFilm(filmId);
    this.kinemaSelectedFilm = film;
    return film;
  }

  public triggerPavilionToy(projectId: string): void {
    if (projectId === 'cadence' && this.selectedProjectId === 'cadence') {
      // Avoid infinite recursion if called from triggerCadenceKey; only boost toy state here
    }
    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      if (lm.project.id !== projectId) continue;

      switch (projectId) {
        case 'vinyldeck':
          lm.toyVelocity = 3.5;
          lm.toyEnergy = 1.0;
          if (this.vinyldeckFlipped) {
            this.vinylAngularVel = NOMINAL_VINYL_RAD_PER_SEC * 2.1;
          }
          break;
        case 'cadence':
          lm.toyEnergy = 1.0;
          lm.toyPulseAge = 0;
          break;
        case 'kinema':
          lm.toyVelocity = 4.2;
          lm.toyEnergy = 1.0;
          if (this.isKinemaInSpace()) {
            this.kinemaGlobe.applySpinDelta(24, -6);
            this.kinemaGlobe.endDrag();
          }
          break;
        case 'sketchsql':
          lm.toyEnergy = 1.0;
          lm.toyPulseAge = 0;
          break;
        case 'voxa':
          lm.toyEnergy = 1.0;
          lm.toyPulseAge = 0;
          this.injectOceanRipple(2.9, -1.5, 1.15);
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

  private injectOceanRipple(worldX: number, worldZ: number, strength = 1.0): void {
    this.rippleBuffer[this.rippleRingIdx].set(worldX, worldZ, this.lastElapsed, strength);
    this.rippleRingIdx = (this.rippleRingIdx + 1) % this.maxRipples;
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
    this.injectOceanRipple(this.scratchOceanHit.x, this.scratchOceanHit.z, 1.0);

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
    if (!isStageActive || this.isKinemaInSpace() || this.metaShrineActive) {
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

    if (this.glitchTimer > 0) {
      this.glitchTimer = Math.max(0, this.glitchTimer - safeDt);
    }

    // --- 1. Update Dimension Timelines & Interactions ---
    // A. VinylDeck Flip & 33.33 RPM Platter
    const isVinylMode = this.selectedProjectId === 'vinyldeck' && !this.spireOpen;
    if (isVinylMode) {
      this.vinylEntryElapsed += safeDt;
    }
    const targetFlip = isVinylMode && this.vinylEntryElapsed > 0.06 ? 1 : 0;
    const flipRate = isVinylMode ? 5.6 : 5.2;
    this.vinylFlipProgress += (targetFlip - this.vinylFlipProgress) * (1 - Math.exp(-flipRate * safeDt));
    if (Math.abs(targetFlip - this.vinylFlipProgress) < 0.001) {
      this.vinylFlipProgress = targetFlip;
    }
    this.vinyldeckFlipped = this.vinylFlipProgress > 0.65;
    this.vinylUnderworldHolder.visible = this.vinylFlipProgress > 0.04;

    const flipArc = Math.sin(this.vinylFlipProgress * Math.PI);
    this.islandRoot.rotation.z = this.vinylFlipProgress * Math.PI;
    this.islandRoot.position.y = flipArc * 1.45;
    this.vinylPlatterPlane.constant = -(1.48 + 0.22 * 1.36 + flipArc * 1.45);
    this.vinylRimLight.intensity = this.vinylFlipProgress * 14.5;

    // Tonearm drop onto record once flipped
    const targetArmDrop = isVinylMode && this.vinylFlipProgress > 0.88 ? 1 : 0;
    this.vinylTonearmDropT += (targetArmDrop - this.vinylTonearmDropT) * (1 - Math.exp(-6.5 * safeDt));
    if (isVinylMode && targetArmDrop === 1 && this.vinylTonearmDropT > 0.75 && !this.vinylTonearmDropFired) {
      this.vinylTonearmDropFired = true;
      this.audio?.playTonearmDrop();
      this.audio?.startVinylGroove();
    }
    if (this.vinylTonearmPivot) {
      // Parked: rotated slightly outward and lifted; Dropped: over grooves
      this.vinylTonearmPivot.rotation.y = (1 - this.vinylTonearmDropT) * -0.45;
      this.vinylTonearmPivot.rotation.x = (1 - this.vinylTonearmDropT) * -0.08;
    }

    if (this.vinyldeckFlipped && !this.vinylDragging) {
      this.vinylAngularVel +=
        (NOMINAL_VINYL_RAD_PER_SEC - this.vinylAngularVel) * (1 - Math.exp(-3.2 * safeDt));
      this.vinylPlatterAngle += this.vinylAngularVel * safeDt;
      const rateNorm = this.vinylAngularVel / NOMINAL_VINYL_RAD_PER_SEC;
      this.vinyldeckRpm = Math.round(rateNorm * 33.33 * 100) / 100;
      this.audio?.setVinylScratch(rateNorm, false);
    }
    if (this.vinylPlatterMesh) {
      this.vinylPlatterMesh.rotation.y = this.vinylPlatterAngle;
    }

    // B. Cadence Demo Riff & Keycap Recovery
    const isCadenceMode = this.selectedProjectId === 'cadence' && !this.spireOpen;
    if (isCadenceMode && this.cadenceDemoActive) {
      this.cadenceDemoTimer += safeDt;
      const demoTimes = [0.24, 0.56, 0.88, 1.2];
      const demoKeys = [0, 4, 2, 5];
      while (
        this.cadenceDemoStep < demoTimes.length &&
        this.cadenceDemoTimer >= demoTimes[this.cadenceDemoStep]
      ) {
        this.triggerCadenceKey(demoKeys[this.cadenceDemoStep], true);
        this.cadenceDemoStep++;
      }
      if (this.cadenceDemoTimer >= 1.58) {
        this.cadenceDemoActive = false;
      }
    }
    if (this.cadenceDemoFingerCooldown > 0) {
      this.cadenceDemoFingerCooldown -= safeDt;
      if (this.cadenceDemoFingerCooldown <= 0) {
        this.dimensionHandRig?.clearFingerPressTargets();
      }
    }
    for (let i = 0; i < this.cadenceKeys.length; i++) {
      const ck = this.cadenceKeys[i];
      ck.pressAmount *= Math.exp(-16 * safeDt);
      ck.flashEnergy *= Math.exp(-5.5 * safeDt);
      if (ck.mesh) {
        ck.mesh.position.y = ck.basePos.y - ck.pressAmount * 0.085;
      }
      ck.ledMat.opacity = 0.24 + ck.flashEnergy * 0.76 + (isCadenceMode ? 0.14 : 0);
      ck.ledMat.color.setRGB(
        0.22 + ck.flashEnergy * 0.1,
        0.74 + ck.flashEnergy * 0.65,
        0.97 + ck.flashEnergy * 0.45
      );
    }
    if (this.cadenceShockwaveMesh.visible) {
      this.cadenceShockwaveAge += safeDt;
      const swT = this.cadenceShockwaveAge / 0.55;
      if (swT >= 1) {
        this.cadenceShockwaveMesh.visible = false;
      } else {
        this.cadenceShockwaveMesh.scale.setScalar(0.6 + swT * 3.4);
        this.cadenceShockwaveMat.opacity = (1 - swT) * 0.75;
      }
    }

    // C. SketchSQL Slam & Holographic Chamber
    const isSketchMode = this.selectedProjectId === 'sketchsql' && !this.spireOpen;
    if (isSketchMode) {
      this.sketchEntryElapsed += safeDt;
      if (this.sketchEntryElapsed >= 0.34 && !this.sketchSlamFired) {
        this.sketchSlamFired = true;
        this.sketchShakeTimer = 0.28;
        this.audio?.playSketchSqlSlam();
        this.injectOceanRipple(-2.8, -1.6, 1.2);
      }
    }
    if (this.sketchShakeTimer > 0) {
      this.sketchShakeTimer = Math.max(0, this.sketchShakeTimer - safeDt);
    }
    const targetHolo = isSketchMode && this.sketchSlamFired ? 1 : 0;
    this.sketchHoloProgress += (targetHolo - this.sketchHoloProgress) * (1 - Math.exp(-6.5 * safeDt));
    this.sketchHoloGroup.visible = this.sketchHoloProgress > 0.01;
    if (this.sketchHoloGroup.visible) {
      this.sketchHoloGroup.position.y = -0.85 + this.sketchHoloProgress * 1.58;
      this.sketchHoloGroup.rotation.y = elapsed * 0.24;
      for (let i = 0; i < this.sketchPackets.length; i++) {
        const p = this.sketchPackets[i];
        p.curve.getPointAt((elapsed * p.speed + p.offset) % 1, this.scratchVecA);
        p.mesh.position.copy(this.scratchVecA);
      }
    }

    // D. Kinema Orbital Space Launch
    const isKinemaMode = this.selectedProjectId === 'kinema' && !this.spireOpen;
    if (isKinemaMode) {
      this.kinemaEntryElapsed += safeDt;
    }
    const targetLaunch = isKinemaMode && this.kinemaEntryElapsed > 0.16 ? 1 : 0;
    this.kinemaLaunchProgress +=
      (targetLaunch - this.kinemaLaunchProgress) * (1 - Math.exp(-2.8 * safeDt));
    if (Math.abs(targetLaunch - this.kinemaLaunchProgress) < 0.001) {
      this.kinemaLaunchProgress = targetLaunch;
    }
    this.kinemaGlobe.root.visible = this.kinemaLaunchProgress > 0.04;
    if (this.kinemaGlobe.root.visible) {
      this.kinemaGlobe.update(safeDt, elapsed);
    }

    // E. Voxa Voice Spire Acoustic Shockwaves
    const audioAmp = this.audio ? this.audio.sampleVoxaAmplitude() : 0;
    const audioVoxaActive = this.audio ? this.audio.isVoxaSpeaking() : false;
    this.voxaSpeaking = audioVoxaActive || this.voxaPulseActive;
    const activeVoxaAmp = this.voxaPulseActive ? Math.max(this.voxaPulseAmplitude, audioAmp) : audioAmp;
    const isVoxaMode = this.selectedProjectId === 'voxa' && !this.spireOpen;
    const voxaVisualEnergy = this.voxaSpeaking ? Math.max(0.22, activeVoxaAmp) : isVoxaMode ? 0.18 : 0;

    if (this.voxaShockwaveCooldown > 0) {
      this.voxaShockwaveCooldown -= safeDt;
    }
    if (this.voxaSpeaking && activeVoxaAmp > 0.22 && this.voxaShockwaveCooldown <= 0) {
      this.injectOceanRipple(2.9, -1.5, 0.55 + activeVoxaAmp * 0.65);
      this.voxaShockwaveCooldown = 0.24;
    }

    for (let i = 0; i < this.voxaRingMeshes.length; i++) {
      const rm = this.voxaRingMeshes[i];
      const phase = (elapsed * 0.65 + i * 0.25) % 1;
      const lift = phase * (1.25 + voxaVisualEnergy * 0.9);
      const expand = 0.85 + phase * (0.65 + voxaVisualEnergy * 0.75) + activeVoxaAmp * 0.28;
      rm.position.y = lift;
      rm.scale.setScalar(expand);
      this.voxaRingMats[i].opacity = (1 - phase) * (0.28 + voxaVisualEnergy * 0.72);
    }

    // F. Meta Shrine Timer
    if (this.metaShrineActive) {
      this.metaShrineTimer -= safeDt;
      if (this.metaShrineTimer <= 0) {
        this.metaShrineActive = false;
      }
    }
    const metaTarget = this.metaShrineActive ? 1 : 0;
    const metaRate = this.metaShrineActive ? 16 : 9;
    this.metaShrineProgress += (metaTarget - this.metaShrineProgress) * (1 - Math.exp(-metaRate * safeDt));
    if (Math.abs(metaTarget - this.metaShrineProgress) < 0.002) {
      this.metaShrineProgress = metaTarget;
    }

    // --- 2. Sky, Fog & Ocean Uniforms (including Kinema Space & Underworld Glow) ---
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

    const spaceT = smoothstep(0.18, 0.85, this.kinemaLaunchProgress);
    if (spaceT > 0.001) {
      this.targetSky.lerp(this.spaceSkyColor, spaceT);
      targetFogDensity = THREE.MathUtils.lerp(targetFogDensity, 0.0022, spaceT);
      targetSunInt = THREE.MathUtils.lerp(targetSunInt, 1.85, spaceT);
      targetEnvInt = THREE.MathUtils.lerp(targetEnvInt, 0.92, spaceT);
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
    this.oceanMat.uniforms.uAcousticEnergy.value = voxaVisualEnergy;
    this.oceanMat.uniforms.uUnderworldGlow.value = this.vinylFlipProgress;
    (this.oceanMat.uniforms.uSkyColor.value as THREE.Color).copy(this.scratchSky);
    (this.oceanMat.uniforms.uShallowColor.value as THREE.Color).lerp(this.targetShallowColor, skyLerp);
    (this.oceanMat.uniforms.uDeepColor.value as THREE.Color).lerp(this.targetDeepColor, skyLerp);

    // Submerged Colossus Hand gently breathes and sways underwater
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

    // Foundry Hall interior glow, columns, shafts & ring rotation
    const targetSpireLight = this.spireOpen ? 16.0 : 0.0;
    this.spireInteriorLight.intensity += (targetSpireLight - this.spireInteriorLight.intensity) * skyLerp;
    for (let i = 0; i < this.foundryInteriorMeshes.length; i++) {
      this.foundryInteriorMeshes[i].visible = this.spireOpen;
    }
    for (let i = 0; i < this.foundryInteriorRings.length; i++) {
      const ring = this.foundryInteriorRings[i];
      if (this.spireOpen) {
        ring.rotation.z = elapsed * (0.35 + i * 0.15) * (i % 2 === 0 ? 1 : -1);
      }
    }

    // Update drifting horizon clouds (with vertical speed streaks during Kinema orbital launch!)
    const cloudStreak =
      this.kinemaLaunchProgress > 0.08 && this.kinemaLaunchProgress < 0.92
        ? Math.sin(this.kinemaLaunchProgress * Math.PI) * 5.2
        : 0;
    for (let i = 0; i < this.cloudCount; i++) {
      const c = this.cloudStates[i];
      const ang = c.angle + elapsed * c.speed;
      this.scratchDummy.position.set(
        Math.cos(ang) * c.radius * (1 - cloudStreak * 0.06),
        c.y + this.kinemaLaunchProgress * 16.0,
        Math.sin(ang) * c.radius * (1 - cloudStreak * 0.06)
      );
      this.scratchDummy.scale.set(
        c.scaleX * (1 - cloudStreak * 0.08),
        c.scaleY * (1 + cloudStreak),
        c.scaleZ * (1 - cloudStreak * 0.08)
      );
      this.scratchDummy.rotation.set(0, -ang, 0);
      this.scratchDummy.updateMatrix();
      this.cloudInstanced.setMatrixAt(i, this.scratchDummy.matrix);
    }
    this.cloudInstanced.instanceMatrix.needsUpdate = true;

    // --- 3. Camera Choreography ---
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
    } else if (this.kinemaLaunchProgress > 0.02) {
      // Kinema Orbital Space Launch from Screening Dome -> y = 44 Globe
      const domeCamX = 0.0;
      const domeCamY = 3.1;
      const domeCamZ = -5.6 * mobilePullback;
      const spaceCamX = pointerNdcX * 0.35;
      const spaceCamY = 44.3 + pointerNdcY * 0.25;
      const spaceCamZ = 7.45 * mobilePullback;
      const k = smoothstep(0, 1, this.kinemaLaunchProgress);
      this.scratchCamTarget.set(
        THREE.MathUtils.lerp(domeCamX, spaceCamX, k),
        THREE.MathUtils.lerp(domeCamY, spaceCamY, k),
        THREE.MathUtils.lerp(domeCamZ, spaceCamZ, k)
      );
      this.scratchLookTarget.set(
        THREE.MathUtils.lerp(0, isPortrait ? 0 : 0.92, k),
        THREE.MathUtils.lerp(1.4, isPortrait ? 42.3 : 44.0, k),
        THREE.MathUtils.lerp(-2.8, 0, k)
      );
    } else if (selectedLm && selectedLm.project.id === 'vinyldeck') {
      // Hero VinylDeck Inverted Turntable Camera (framed above inverted island underbelly)
      const vDist = mobilePullback;
      this.scratchCamTarget.set(3.85 * vDist, 5.75, 5.35 * vDist);
      this.scratchLookTarget.set(
        isPortrait ? 0 : 0.95,
        isPortrait ? 0.92 : 1.75,
        0
      );
    } else if (selectedLm && selectedLm.project.id === 'cadence') {
      // Ergonomic unobstructed front-35° camera onto 2-row 6-key deck (avoids landmark_cadence overhang)
      const baseCam = this.scratchVecA.set(4.35, 2.74, 4.65);
      const keyCenter = this.scratchVecB.set(2.85, 0.72, 1.75);
      if (isPortrait) {
        baseCam.sub(keyCenter).multiplyScalar(mobilePullback).add(keyCenter);
      }
      this.scratchCamTarget.copy(baseCam);
      this.scratchLookTarget.set(
        keyCenter.x + (isPortrait ? 0 : 0.52),
        isPortrait ? 0.42 : 0.72,
        keyCenter.z + 0.05
      );
    } else if (selectedLm && selectedLm.project.id === 'sketchsql') {
      // Holographic Schema Chamber Camera (+R shift pushes 3D chamber cleanly into open left viewport)
      const chamberCenter = this.scratchVecB.set(-2.8, 1.05, -1.6);
      const baseCam = this.scratchVecA.set(-5.2, 3.05, -4.15);
      if (isPortrait) {
        baseCam.sub(chamberCenter).multiplyScalar(mobilePullback).add(chamberCenter);
      }
      this.scratchCamTarget.copy(baseCam);
      this.scratchLookTarget.set(
        chamberCenter.x - (isPortrait ? 0 : 1.18),
        isPortrait ? 0.45 : 1.05,
        chamberCenter.z + (isPortrait ? 0 : 1.1)
      );
    } else if (selectedLm) {
      const radialLen = Math.hypot(selectedLm.anchor.x, selectedLm.anchor.z) || 1;
      const outX = selectedLm.anchor.x / radialLen;
      const outZ = selectedLm.anchor.z / radialLen;
      const tanX = -outZ;
      const tanZ = outX;

      const distOut = 3.05 * mobilePullback;
      const sideOff = 1.35 * mobilePullback;
      const camY = selectedLm.anchor.y + 1.55;

      const camX = selectedLm.anchor.x + outX * distOut + tanX * sideOff;
      const camZ = selectedLm.anchor.z + outZ * distOut + tanZ * sideOff;
      this.scratchCamTarget.set(camX, camY, camZ);

      const fwdX = selectedLm.anchor.x - camX;
      const fwdZ = selectedLm.anchor.z - camZ;
      const fwdLen = Math.hypot(fwdX, fwdZ) || 1;
      const rightX = -fwdZ / fwdLen;
      const rightZ = fwdX / fwdLen;
      const rightShift = isPortrait ? 0.1 : 0.92;
      this.scratchLookTarget.set(
        selectedLm.anchor.x + rightX * rightShift,
        selectedLm.anchor.y + 0.42,
        selectedLm.anchor.z + rightZ * rightShift
      );
    } else {
      const stage6Pull = smoothstep(0.88, 1.0, progress);
      const portalZoom = progress < 0.68 ? 1 - smoothstep(0.55, 0.68, progress) : 0;
      const orbitAzimuth = this.benchmarkOrbitActive
        ? 0.72 + this.benchmarkOrbitAngle
        : 0.72 + stage5T * 0.42 + pointerNdcX * 0.14 - arrivalDescent * 0.22;
      const baseDist = this.benchmarkOrbitActive
        ? 14.4 * mobilePullback
        : (14.4 + stage6Pull * 4.2 + arrivalDescent * 4.4 + portalZoom * 11.5) * mobilePullback;
      const camHeight = this.benchmarkOrbitActive
        ? 8.4
        : 8.4 +
          arrivalDescent * 5.0 +
          portalZoom * 6.0 +
          stage6Pull * (isPortrait ? 2.8 : 1.8) -
          pointerNdcY * 0.55;
      this.scratchCamTarget.set(
        Math.cos(orbitAzimuth) * baseDist,
        camHeight,
        Math.sin(orbitAzimuth) * baseDist
      );

      if (this.benchmarkOrbitActive) {
        this.scratchLookTarget.set(0, 0.5, 0);
      } else {
        const fwdX = -this.scratchCamTarget.x;
        const fwdZ = -this.scratchCamTarget.z;
        const fwdLen = Math.hypot(fwdX, fwdZ) || 1;
        const rightX = -fwdZ / fwdLen;
        const rightZ = fwdX / fwdLen;
        const shiftAmt = isPortrait ? 0 : aspect < 1.5 ? 3.15 : 3.35;
        this.scratchLookTarget.set(
          rightX * stage6Pull * shiftAmt,
          0.5 - stage6Pull * (isPortrait ? 2.15 : 0.55),
          rightZ * stage6Pull * shiftAmt
        );
      }
    }

    if (!this.cameraInitialized) {
      this.camera.position.copy(this.scratchCamTarget);
      this.currLookAt.copy(this.scratchLookTarget);
      this.cameraInitialized = true;
    } else {
      const camFactor = this.benchmarkOrbitActive
        ? 1
        : 1 - Math.exp(-(this.kinemaLaunchProgress > 0.02 ? 4.2 : 5.4) * safeDt);
      this.camera.position.lerp(this.scratchCamTarget, camFactor);
      this.currLookAt.lerp(this.scratchLookTarget, camFactor);
    }

    // Apply SketchSQL slam camera micro-shake right after lerp
    if (this.sketchShakeTimer > 0) {
      const amp = (this.sketchShakeTimer / 0.28) * 0.14;
      this.camera.position.x += Math.sin(elapsed * 58) * amp;
      this.camera.position.y += Math.cos(elapsed * 71) * amp;
    }

    this.camera.lookAt(this.currLookAt);
    this.camera.updateMatrixWorld();
    this.audio?.syncListenerToCamera(this.camera);

    // --- 4. Dimension Hijack 17-Bone Hand Rig Choreography ---
    this.updateDimensionHand(elapsed, safeDt, progress);

    // --- 5. Project 2D Markers ---
    if (!markersActive || this.spireOpen || this.isKinemaInSpace() || this.metaShrineActive) {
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

    if (!markersActive || !selectedLm || this.spireOpen || this.metaShrineActive) {
      this.activePavilionAnchor.visible = false;
    } else {
      if (selectedLm.project.id === 'kinema' && this.kinemaLaunchProgress > 0.6) {
        this.scratchVecA.set(0, 44, 0);
        this.scratchProj.copy(this.scratchVecA).project(this.camera);
      } else {
        this.scratchProj.copy(selectedLm.anchor).project(this.camera);
      }
      const anchorInView =
        this.scratchProj.z >= -1 &&
        this.scratchProj.z <= 1 &&
        Math.abs(this.scratchProj.x) <= 1.05 &&
        Math.abs(this.scratchProj.y) <= 1.05;
      this.activePavilionAnchor.visible = anchorInView;
      this.activePavilionAnchor.x = (this.scratchProj.x * 0.5 + 0.5) * width;
      this.activePavilionAnchor.y = (-this.scratchProj.y * 0.5 + 0.5) * height;
    }

    // --- 6. Animate Landmarks, Toys & Screen Markers ---
    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      const pid = lm.project.id;
      const isActive = this.hoveredProjectId === pid || this.selectedProjectId === pid;
      const targetHover = isActive ? 1 : 0;
      lm.hoverAmount += (targetHover - lm.hoverAmount) * (1 - Math.exp(-10 * safeDt));

      lm.toyPulseAge += safeDt;
      lm.toyEnergy *= Math.exp(-2.4 * safeDt);
      if (pid === 'vinyldeck' || pid === 'kinema') {
        lm.toyVelocity *= Math.exp(-0.85 * safeDt);
        lm.toyAngle += lm.toyVelocity * safeDt;
      } else if (pid === 'signal_zero') {
        lm.toyAngle += (lm.toyTargetAngle - lm.toyAngle) * (1 - Math.exp(-7.5 * safeDt));
      }

      const sketchSplit = pid === 'sketchsql' ? this.sketchHoloProgress * 0.42 : 0;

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
          // Individual cadence_key_0..5 positions are driven by cadenceKeys loop above
          if (!entry.mesh.name.startsWith('cadence_key_')) {
            const bounce =
              lm.toyPulseAge < 0.45 ? Math.sin((lm.toyPulseAge / 0.45) * Math.PI) * 0.04 : 0;
            entry.mesh.position.set(entry.basePos.x, entry.basePos.y - bounce, entry.basePos.z);
            entry.mesh.rotation.copy(entry.baseRot);
            entry.mesh.scale.copy(entry.baseScale);
          }
        } else if (pid === 'sketchsql') {
          const pulse =
            lm.toyPulseAge < 0.65 ? Math.sin((lm.toyPulseAge / 0.65) * Math.PI) * 0.08 : 0;
          const dirSign = mIdx % 2 === 0 ? -1 : 1;
          entry.mesh.position.set(
            entry.basePos.x + dirSign * sketchSplit,
            entry.basePos.y,
            entry.basePos.z - sketchSplit * 0.35
          );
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

      const voxaGlowBoost = pid === 'voxa' ? voxaVisualEnergy * 1.9 : 0;
      const toyGlowBoost = lm.toyEnergy * 1.4 + voxaGlowBoost;
      for (let j = 0; j < lm.materials.length; j++) {
        const mat = lm.materials[j];
        if (mat.userData.isGlowingMat) {
          const baseInt =
            typeof mat.userData.baseEmissiveIntensity === 'number'
              ? (mat.userData.baseEmissiveIntensity as number)
              : 1.0;
          mat.emissiveIntensity = baseInt + lm.hoverAmount * 1.15 + toyGlowBoost;
        } else {
          const isCadenceHousing = pid === 'cadence';
          mat.emissiveIntensity = isCadenceHousing
            ? lm.hoverAmount * 0.012 + toyGlowBoost * 0.025
            : lm.hoverAmount * 0.035 + toyGlowBoost * 0.14;
          if (lm.hoverAmount > 0.01 || voxaGlowBoost > 0.05) {
            mat.emissive.copy(lm.accentColor);
          } else {
            mat.emissive.setRGB(0, 0, 0);
          }
        }
      }

      const voxaPulse =
        pid === 'voxa'
          ? (lm.toyPulseAge < 0.8
              ? Math.sin((lm.toyPulseAge / 0.8) * Math.PI * 3) * (1 - lm.toyPulseAge / 0.8) * 0.35
              : 0) +
            voxaVisualEnergy * 0.34
          : 0;
      const sqlRingPulse =
        pid === 'sketchsql' && lm.toyPulseAge < 0.65
          ? Math.sin((lm.toyPulseAge / 0.65) * Math.PI) * 0.28
          : 0;
      const ringScale =
        1 + lm.hoverAmount * 0.22 + Math.sin(elapsed * 2.8 + i) * 0.04 + voxaPulse + sqlRingPulse;
      lm.ringMesh.scale.setScalar(ringScale);
      lm.ringMat.opacity = Math.min(
        1,
        0.55 + lm.hoverAmount * 0.45 + lm.toyEnergy * 0.35 + voxaVisualEnergy * 0.45
      );

      lm.beaconMesh.rotation.y = elapsed * 1.4 + i;
      lm.beaconMesh.position.y =
        lm.anchor.y + 0.92 + Math.sin(elapsed * 2.2 + i) * 0.1 + lm.hoverAmount * 0.2 + voxaPulse * 0.4;
      lm.beaconMat.opacity = 0.76 + lm.hoverAmount * 0.24;
      lm.beaconMat.color
        .copy(lm.accentColor)
        .multiplyScalar(1.35 + lm.hoverAmount * 0.85 + lm.toyEnergy * 0.7 + voxaVisualEnergy * 0.9);

      const marker = this.screenMarkers[i];
      if (!markersActive || this.spireOpen || this.isKinemaInSpace() || this.metaShrineActive) {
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

  private updateDimensionHand(elapsed: number, dt: number, progress: number): void {
    if (!this.dimensionHandRig) {
      this.activeDimensionPose =
        this.handPoseOverride ?? this.submergedHandRig?.getCurrentPoseSummary() ?? 'PART_AND_RELEASE';
      return;
    }

    this.dimensionHandRig.updateFingerPresses(dt);

    // 1. Meta Shrine Middle Finger Pop-Up in front of Camera Lens
    if (this.metaShrineProgress > 0.01) {
      this.dimensionHandHolder.visible = true;
      const forward = this.scratchVecA.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const up = this.scratchVecB.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
      const right = this.scratchVecC.set(1, 0, 0).applyQuaternion(this.camera.quaternion);

      const riseT = smoothstep(0, 1, this.metaShrineProgress);
      const ySlide = (1 - riseT) * -3.6 + 0.06;
      this.dimensionHandHolder.position
        .copy(this.camera.position)
        .addScaledVector(forward, 5.75)
        .addScaledVector(up, ySlide);

      this.scratchEuler.set(0.06, 0.24, 0.0);
      this.scratchQuat.setFromEuler(this.scratchEuler);
      this.dimensionHandHolder.quaternion.copy(this.camera.quaternion).multiply(this.scratchQuat);
      this.dimensionHandHolder.scale.setScalar(0.92);

      this.dimensionHandRig.applyBlendedPose(
        'MIDDLE_FINGER',
        'MIDDLE_FINGER',
        0,
        elapsed,
        0,
        0.18
      );
      this.activeDimensionPose = 'MIDDLE_FINGER';

      this.metaShrineKeyLight.position
        .copy(this.dimensionHandHolder.position)
        .addScaledVector(right, -2.4)
        .addScaledVector(up, 2.2)
        .addScaledVector(forward, -2.2);
      this.metaShrineKeyLight.intensity = riseT * 18.0;

      this.metaShrineRimLight.position
        .copy(this.dimensionHandHolder.position)
        .addScaledVector(right, 2.2)
        .addScaledVector(up, 1.4)
        .addScaledVector(forward, 1.8);
      this.metaShrineRimLight.intensity = riseT * 24.0;
      return;
    }

    this.metaShrineKeyLight.intensity = 0;
    this.metaShrineRimLight.intensity = 0;

    // 2. VinylDeck Rim-Grip Flip Hand
    if (this.selectedProjectId === 'vinyldeck' && !this.spireOpen && this.vinylEntryElapsed < 1.38) {
      this.dimensionHandHolder.visible = true;
      const t = this.vinylEntryElapsed;
      const enter = smoothstep(0.0, 0.25, t);
      const exit = 1 - smoothstep(1.0, 1.35, t);
      const arcY = Math.sin(this.vinylFlipProgress * Math.PI) * 1.95;
      this.dimensionHandHolder.position.set(
        -5.25 * (1 - this.vinylFlipProgress * 0.25),
        -2.4 + enter * 2.25 + arcY - (1 - exit) * 2.8,
        0.95
      );
      this.dimensionHandHolder.rotation.set(0.32, 0.95, -0.42 - this.vinylFlipProgress * 0.85);
      this.dimensionHandHolder.scale.setScalar(1.32);
      this.dimensionHandRig.applyBlendedPose('GRIP_RIM', 'GRIP_RIM', 0, elapsed, 0, 0.35);
      this.activeDimensionPose = 'GRIP_RIM';
      return;
    }

    // 3. Cadence Typing Demo Hand (palm down hovering above cadence_key_0..5)
    if (this.selectedProjectId === 'cadence' && !this.spireOpen && this.cadenceDemoActive) {
      this.dimensionHandHolder.visible = true;
      const fadeIn = smoothstep(0.0, 0.2, this.cadenceDemoTimer);
      const fadeOut = 1 - smoothstep(1.3, 1.56, this.cadenceDemoTimer);
      const vis = fadeIn * fadeOut;
      const sweepX = Math.sin(this.cadenceDemoTimer * 4.5) * 0.24;
      this.dimensionHandHolder.position.set(
        3.22 + sweepX,
        1.78 + (1 - vis) * 0.65,
        2.62
      );
      this.dimensionHandHolder.rotation.set(Math.PI * 0.56, -0.32, 0.14);
      this.dimensionHandHolder.scale.setScalar(0.84);
      this.dimensionHandRig.applyBlendedPose('TYPING_PRESS', 'TYPING_PRESS', 0, elapsed, 0, 0.25);
      this.activeDimensionPose = 'TYPING_PRESS';
      return;
    }

    // 4. SketchSQL Hand Slam
    if (this.selectedProjectId === 'sketchsql' && !this.spireOpen && this.sketchEntryElapsed < 0.95) {
      this.dimensionHandHolder.visible = true;
      const t = this.sketchEntryElapsed;
      const slamT = smoothstep(0.0, 0.34, t);
      const retract = smoothstep(0.55, 0.95, t);
      this.dimensionHandHolder.position.set(
        -2.8,
        3.6 - slamT * 2.15 + retract * 3.0,
        -1.6
      );
      this.dimensionHandHolder.rotation.set(0.45, -0.45, 0.15);
      this.dimensionHandHolder.scale.setScalar(1.15);
      this.dimensionHandRig.applyBlendedPose('HAND_SLAM', 'HAND_SLAM', 0, elapsed, 0, 0.2);
      this.activeDimensionPose = 'HAND_SLAM';
      return;
    }

    // 5. Kinema Scoop Launch Hand
    if (this.selectedProjectId === 'kinema' && !this.spireOpen && this.kinemaEntryElapsed < 0.95) {
      this.dimensionHandHolder.visible = true;
      const t = this.kinemaEntryElapsed;
      const scoop = smoothstep(0.0, 0.55, t);
      const fade = 1 - smoothstep(0.55, 0.95, t);
      this.dimensionHandHolder.position.set(
        0.0,
        0.5 + scoop * 3.8,
        -2.65
      );
      this.dimensionHandHolder.rotation.set(-0.35 + scoop * 0.65, 0, 0);
      this.dimensionHandHolder.scale.setScalar(1.15 * fade + 0.01);
      this.dimensionHandRig.applyBlendedPose('SCOOP_LAUNCH', 'SCOOP_LAUNCH', 0, elapsed, 0, 0.25);
      this.activeDimensionPose = 'SCOOP_LAUNCH';
      return;
    }

    // 6. Terminal handPoseOverride in front-right of camera across Stage 5/6
    const stage6OwnsSign =
      progress >= 0.892 &&
      this.handPoseOverride === 'SIGN_INDEX' &&
      !this.spireOpen &&
      !this.selectedProjectId;
    if (this.handPoseOverride !== null && !stage6OwnsSign) {
      this.dimensionHandHolder.visible = true;
      const forward = this.scratchVecA.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const up = this.scratchVecB.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
      const right = this.scratchVecC.set(1, 0, 0).applyQuaternion(this.camera.quaternion);

      const isPortrait = this.camera.aspect < 0.85;
      this.dimensionHandHolder.position
        .copy(this.camera.position)
        .addScaledVector(forward, 5.45)
        .addScaledVector(right, isPortrait ? 0.42 : 1.05)
        .addScaledVector(up, (isPortrait ? -0.22 : -0.1) + Math.sin(elapsed * 1.4) * 0.035);

      this.scratchEuler.set(0.08, -0.22, 0.04);
      this.scratchQuat.setFromEuler(this.scratchEuler);
      this.dimensionHandHolder.quaternion.copy(this.camera.quaternion).multiply(this.scratchQuat);
      this.dimensionHandHolder.scale.setScalar(isPortrait ? 0.68 : 0.84);

      this.dimensionHandRig.applyBlendedPose(
        this.handPoseOverride,
        this.handPoseOverride,
        0,
        elapsed,
        0,
        0.45
      );
      this.activeDimensionPose = this.handPoseOverride;

      this.metaShrineKeyLight.position
        .copy(this.dimensionHandHolder.position)
        .addScaledVector(right, -1.8)
        .addScaledVector(up, 2.0)
        .addScaledVector(forward, -1.8);
      this.metaShrineKeyLight.intensity = 10.0;

      this.metaShrineRimLight.position
        .copy(this.dimensionHandHolder.position)
        .addScaledVector(right, 1.8)
        .addScaledVector(up, 1.2)
        .addScaledVector(forward, 1.6);
      this.metaShrineRimLight.intensity = 14.0;
      return;
    }

    this.dimensionHandHolder.visible = false;
    this.activeDimensionPose =
      this.handPoseOverride ?? this.submergedHandRig?.getCurrentPoseSummary() ?? 'PART_AND_RELEASE';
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
    this.vinylDiscTexture?.dispose();
    this.kinemaGlobe.dispose();

    for (const g of this.decorGeos) {
      g.dispose();
    }
    for (const m of this.decorMats) {
      m.dispose();
    }
    this.decorGeos.length = 0;
    this.decorMats.length = 0;
    this.landmarks.length = 0;
    this.pickables.length = 0;
    this.cadenceKeys.length = 0;
    this.sketchPackets.length = 0;
    this.voxaRingMeshes.length = 0;
    this.voxaRingMats.length = 0;
  }
}
