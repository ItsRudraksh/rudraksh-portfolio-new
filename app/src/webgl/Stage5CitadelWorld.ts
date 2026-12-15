import * as THREE from 'three';
import projectsJson from '../data/projects.json';
import type {
  CitadelLandmarkProject,
  LandmarkScreenMarker,
  ProjectsDataset,
  ScreenAnchorPoint,
  SkyMode,
} from '../types/signalZero';
import type { AssetVault } from './AssetVault';
import { ChunkedTextureUploader } from './ChunkedTextureUploader';

const PROJECTS_DATA = projectsJson as ProjectsDataset;
const PLATE_ASPECT = 16 / 9;
const PLATE_HEIGHT = 10;
const PLATE_WIDTH = PLATE_HEIGHT * PLATE_ASPECT;
const ISO_RING_TILT = -Math.asin(0.577);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Coordinates on the 17.78 x 10 isometric Citadel plate matching the 6 courtyard plazas */
const PLAZA_COORDS: Record<string, [number, number]> = {
  vinyldeck: [-2.58, 1.05],
  sketchsql: [-4.0, 0.0],
  unilens: [-2.4, -1.3],
  kinema: [2.58, 1.05],
  cadence: [4.0, 0.0],
  voxa: [2.4, -1.3],
};

const SPIRE_BASE_XY: [number, number] = [0.0, -0.35];
const SPIRE_MARKER_XYZ = new THREE.Vector3(0.0, 2.25, 0.25);

interface SkyGradePreset {
  bg: THREE.Color;
  tint: THREE.Color;
  waterTint: THREE.Color;
  goldenHour: number;
  twilight: number;
}

const SKY_GRADES: Record<SkyMode, SkyGradePreset> = {
  dawn: {
    bg: new THREE.Color('#8BA4B0'),
    tint: new THREE.Color('#FFD9CF'),
    waterTint: new THREE.Color('#9ED4DE'),
    goldenHour: 0.35,
    twilight: 0.0,
  },
  day: {
    bg: new THREE.Color('#427C87'),
    tint: new THREE.Color('#FFFFFF'),
    waterTint: new THREE.Color('#FFFFFF'),
    goldenHour: 0.0,
    twilight: 0.0,
  },
  golden: {
    bg: new THREE.Color('#9C7E66'),
    tint: new THREE.Color('#FFD199'),
    waterTint: new THREE.Color('#E3B888'),
    goldenHour: 1.0,
    twilight: 0.0,
  },
  twilight: {
    bg: new THREE.Color('#13213A'),
    tint: new THREE.Color('#5C73A8'),
    waterTint: new THREE.Color('#34527E'),
    goldenHour: 0.0,
    twilight: 1.0,
  },
};

interface LandmarkRuntime {
  project: CitadelLandmarkProject;
  accentColor: THREE.Color;
  anchor: THREE.Vector3;
  markerPos: THREE.Vector3;
  ringMesh: THREE.Mesh;
  ringMat: THREE.ShaderMaterial;
  beaconMesh: THREE.Mesh;
  beaconMat: THREE.ShaderMaterial;
  toyMesh: THREE.Object3D;
  toyMat: THREE.MeshStandardMaterial;
  hitMesh: THREE.Mesh;
  hoverAmount: number;
  toyEnergy: number;
  toyVelocity: number;
  toyAngle: number;
  toyTargetAngle: number;
  toyPulseAge: number;
}

export type CitadelPickTarget =
  | { type: 'project'; id: string }
  | { type: 'spire' }
  | null;

const HOLO_RING_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const HOLO_RING_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uIntensity;
uniform float uTime;
varying vec2 vUv;

void main() {
  float baseFade = pow(1.0 - vUv.y, 1.85);
  float scan = 0.78 + 0.22 * sin(vUv.y * 24.0 - uTime * 3.6);
  float rim = smoothstep(0.0, 0.14, vUv.y) * 0.45 + (1.0 - smoothstep(0.0, 0.22, vUv.y));
  float alpha = clamp(baseFade * scan * rim * uIntensity, 0.0, 1.0);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(uColor * (1.25 + uIntensity * 0.65), alpha);
}
`;

/**
 * Stage 5 & 6 — Hybrid 2.5D + 3D Photorealistic Citadel (t: 0.66 -> 1.00)
 * Streams the 2560x1440 citadel_world_base.webp plate via ChunkedTextureUploader
 * onto a subdivided PlaneGeometry(10 * aspect, 10, 64, 64), overlaid with 3D
 * tilted holographic plaza rings, additive beacons, vertical Spire timeline beacon,
 * interactive shoreline water ripples, boats/gliders, 4-mode Sky Dial, and Joystick pan/zoom.
 */
export class Stage5CitadelWorld {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.15, 120);

  private readonly plateUploader = new ChunkedTextureUploader();
  private platePrepared = false;
  private readonly plateGeo = new THREE.PlaneGeometry(PLATE_WIDTH, PLATE_HEIGHT, 64, 64);
  private readonly plateMat: THREE.ShaderMaterial;
  private readonly plateMesh: THREE.Mesh;
  private readonly platePlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly oceanRaycaster = new THREE.Raycaster();
  private readonly scratchHit = new THREE.Vector3();
  private rippleElapsed = -1;

  private readonly scratchBg = new THREE.Color('#427C87');
  private readonly targetBg = new THREE.Color('#427C87');
  private readonly targetTint = new THREE.Color('#FFFFFF');
  private readonly targetWaterTint = new THREE.Color('#FFFFFF');
  private currGoldenHour = 0;
  private currTwilight = 0;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;

  private readonly landmarks: LandmarkRuntime[] = [];
  private readonly pickables: THREE.Object3D[] = [];
  public readonly screenMarkers: LandmarkScreenMarker[] = [];
  public readonly spireMarker: ScreenAnchorPoint = { x: 0, y: 0, visible: false };
  public readonly activePavilionAnchor: ScreenAnchorPoint = { x: 0, y: 0, visible: false };

  // Spire holographic ring + 3D vertical timeline beacon
  private readonly spireRingMat: THREE.ShaderMaterial;
  private readonly spireRingMesh: THREE.Mesh;
  private readonly spireBeamMat: THREE.ShaderMaterial;
  private readonly spireBeamMesh: THREE.Mesh;
  private readonly spireTimelineNodes: THREE.Mesh[] = [];
  private readonly spireTimelineMat: THREE.MeshBasicMaterial;
  private readonly spireHitMesh: THREE.Mesh;
  private spireTimelineReveal = 0;

  // Living props (boats & gliders)
  private loadedLivingProps = false;
  private boat1Group: THREE.Group | null = null;
  private boat2Group: THREE.Group | null = null;
  private glider1OrbitGroup: THREE.Group | null = null;
  private glider2OrbitGroup: THREE.Group | null = null;

  private readonly decorGeos: THREE.BufferGeometry[] = [];
  private readonly decorMats: THREE.Material[] = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerVec2 = new THREE.Vector2();
  private readonly scratchCamTarget = new THREE.Vector3();
  private readonly scratchLookTarget = new THREE.Vector3();
  private readonly currLookAt = new THREE.Vector3(0, 0, 0);
  private readonly scratchProj = new THREE.Vector3();

  // Joystick / manual pan + zoom state
  private panOffset = new THREE.Vector2(0, 0);
  private targetPanOffset = new THREE.Vector2(0, 0);
  private zoomLevel = 1.0;
  private targetZoomLevel = 1.0;

  private cameraInitialized = false;
  public hoveredProjectId: string | null = null;
  public hoveredSpire = false;
  public selectedProjectId: string | null = null;
  public spireOpen = false;
  public skyModeOverride: SkyMode | null = null;
  public currentSkyMode: SkyMode = 'day';

  constructor() {
    this.scene.background = SKY_GRADES.day.bg.clone();

    this.hemiLight = new THREE.HemisphereLight(0xf0f9ff, 0x264b4c, 0.9);
    this.sunLight = new THREE.DirectionalLight(0xfff8eb, 1.85);
    this.sunLight.position.set(8, 12, 10);
    this.scene.add(this.hemiLight, this.sunLight);

    // Hybrid 2.5D plate ShaderMaterial: Sky Dial grading + water-only animated ripples + shoreline shimmer
    this.plateMat = new THREE.ShaderMaterial({
      toneMapped: false,
      uniforms: {
        tPlate: { value: null },
        uHasPlate: { value: 0 },
        uTime: { value: 0 },
        uTint: { value: new THREE.Color('#FFFFFF') },
        uWaterTint: { value: new THREE.Color('#FFFFFF') },
        uGoldenHour: { value: 0 },
        uTwilight: { value: 0 },
        uRippleOrigin: { value: new THREE.Vector2(0, 0) },
        uRippleTime: { value: -1 },
        uBgColor: { value: new THREE.Color('#427C87') },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying vec2 vWorldXY;

        void main() {
          vUv = uv;
          vec3 pos = position;
          vWorldXY = pos.xy;

          // Subtle ocean breathing only outside the central island ellipse
          vec2 e = (uv - vec2(0.5, 0.495)) / vec2(0.32, 0.30);
          float outside = smoothstep(0.98, 1.28, length(e));
          float wave = sin(pos.x * 1.45 + uTime * 1.35) * cos(pos.y * 1.85 - uTime * 1.05);
          pos.z += wave * 0.035 * outside;

          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D tPlate;
        uniform float uHasPlate;
        uniform float uTime;
        uniform vec3 uTint;
        uniform vec3 uWaterTint;
        uniform float uGoldenHour;
        uniform float uTwilight;
        uniform vec2 uRippleOrigin;
        uniform float uRippleTime;
        uniform vec3 uBgColor;

        varying vec2 vUv;
        varying vec2 vWorldXY;

        void main() {
          vec3 baseCol = vec3(0.24, 0.50, 0.54);
          // ImageBitmap tiles are uploaded top-down, so flip Y once in UV space
          vec2 sampleUv = vec2(vUv.x, 1.0 - vUv.y);

          // Elliptical island footprint on citadel_world_base.webp (vUv.y = 1 is top)
          vec2 islandEllip = (vUv - vec2(0.50, 0.505)) / vec2(0.312, 0.292);
          float ellipR = length(islandEllip);
          float outerWaterMask = smoothstep(0.95, 1.12, ellipR);

          // Organic diagonal shoreline wave shimmer (zero grid dots) + interactive click ripples
          float waveA = sin(vUv.x * 58.0 + vUv.y * 42.0 + uTime * 1.45);
          float waveB = cos(vUv.x * 37.0 - vUv.y * 64.0 - uTime * 1.15);
          float waveC = sin((vUv.x * 0.7 + vUv.y * 1.3) * 85.0 + uTime * 2.1);
          float shoreBand = smoothstep(0.84, 1.02, ellipR) * (1.0 - smoothstep(1.06, 1.38, ellipR));

          float rippleCrest = 0.0;
          vec2 rippleDisp = vec2(0.0);
          if (uRippleTime >= 0.0 && uRippleTime < 4.5) {
            vec2 rVec = vWorldXY - uRippleOrigin;
            float rDist = length(rVec);
            float waveFront = uRippleTime * 2.8;
            float env = exp(-pow((rDist - waveFront) * 1.55, 2.0));
            float fade = (1.0 - smoothstep(1.4, 4.5, uRippleTime)) * exp(-rDist * 0.14);
            float wave = cos((rDist - waveFront) * 10.5) * env * fade;
            rippleCrest = max(0.0, wave);
            if (rDist > 0.001) {
              rippleDisp = (rVec / rDist) * vec2(1.0, -1.0) * wave * 0.0038;
            }
          }

          if (uHasPlate > 0.5) {
            vec3 rawTex = texture2D(tPlate, sampleUv).rgb;
            float colorWater = smoothstep(-0.01, 0.08, (rawTex.g + rawTex.b) * 0.5 - rawTex.r * 0.85);
            float waterMask = max(outerWaterMask * 0.92, shoreBand * colorWater);

            vec2 waterUv = clamp(
              sampleUv + vec2(waveA * 0.0006 + waveB * 0.0004, waveB * 0.0006) * waterMask + rippleDisp * waterMask,
              vec2(0.001),
              vec2(0.999)
            );
            baseCol = texture2D(tPlate, waterUv).rgb;

            // Delicate sunlit specular shimmer along wave crests
            float shimmer = smoothstep(0.72, 0.99, (waveA * waveB + waveC) * 0.5) * waterMask;
            baseCol += vec3(0.08, 0.16, 0.15) * shimmer * (1.0 - uTwilight * 0.7);
            baseCol += vec3(0.20, 0.40, 0.39) * shoreBand * colorWater * (0.35 + 0.65 * (waveB * 0.5 + 0.5)) * 0.16;
            baseCol += vec3(0.32, 0.72, 0.68) * rippleCrest * waterMask * 0.52;

            // 4-mode Sky Dial atmospheric grading
            vec3 tintMix = mix(uTint, uWaterTint, waterMask * 0.65);
            baseCol *= tintMix;

            if (uGoldenHour > 0.01) {
              float luma = dot(baseCol, vec3(0.299, 0.587, 0.114));
              baseCol = mix(baseCol, vec3(luma * 1.15, luma * 0.86, luma * 0.58), uGoldenHour * 0.2);
            }
            if (uTwilight > 0.01) {
              float highlight = smoothstep(0.62, 0.92, dot(rawTex, vec3(0.33, 0.4, 0.27))) * (1.0 - waterMask);
              baseCol += vec3(0.06, 0.34, 0.24) * highlight * uTwilight * 0.85;
            }
          }

          gl_FragColor = vec4(baseCol, 1.0);
        }
      `,
    });
    this.plateMesh = new THREE.Mesh(this.plateGeo, this.plateMat);
    this.plateMesh.position.set(0, 0, 0);
    this.scene.add(this.plateMesh);

    // 3D Center Spire Holographic Ring + Vertical Timeline Beacon
    const spireRingGeo = new THREE.CylinderGeometry(0.76, 0.76, 0.76 * 0.65, 64, 1, true);
    this.decorGeos.push(spireRingGeo);
    this.spireRingMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color('#10E080') },
        uIntensity: { value: 0.72 },
        uTime: { value: 0 },
      },
      vertexShader: HOLO_RING_VERT,
      fragmentShader: HOLO_RING_FRAG,
    });
    this.spireRingMesh = new THREE.Mesh(spireRingGeo, this.spireRingMat);
    this.spireRingMesh.rotation.x = ISO_RING_TILT;
    this.spireRingMesh.position.set(SPIRE_BASE_XY[0], SPIRE_BASE_XY[1], 0.22);
    this.scene.add(this.spireRingMesh);

    const spireBeamGeo = new THREE.CylinderGeometry(0.04, 0.14, 3.2, 24, 1, true);
    this.decorGeos.push(spireBeamGeo);
    this.spireBeamMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color('#10E080') },
        uIntensity: { value: 0.45 },
        uTime: { value: 0 },
      },
      vertexShader: HOLO_RING_VERT,
      fragmentShader: HOLO_RING_FRAG,
    });
    this.spireBeamMesh = new THREE.Mesh(spireBeamGeo, this.spireBeamMat);
    this.spireBeamMesh.position.set(SPIRE_BASE_XY[0], SPIRE_BASE_XY[1] + 1.45, 0.28);
    this.scene.add(this.spireBeamMesh);

    // 3D Vertical Timeline Beacon nodes rising along the Center Spire when clicked
    const nodeGeo = new THREE.TorusGeometry(0.28, 0.022, 10, 48);
    this.decorGeos.push(nodeGeo);
    this.spireTimelineMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#34D399'),
      transparent: true,
      opacity: 0,
      toneMapped: false,
    });
    for (let i = 0; i < 3; i++) {
      const node = new THREE.Mesh(nodeGeo, this.spireTimelineMat);
      node.rotation.x = Math.PI / 2 + ISO_RING_TILT;
      node.position.set(SPIRE_BASE_XY[0], SPIRE_BASE_XY[1] + 0.75 + i * 0.85, 0.32);
      node.visible = false;
      this.scene.add(node);
      this.spireTimelineNodes.push(node);
    }

    const spireHitGeo = new THREE.CylinderGeometry(0.85, 0.95, 2.8, 12);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.decorGeos.push(spireHitGeo);
    this.decorMats.push(hitMat);
    this.spireHitMesh = new THREE.Mesh(spireHitGeo, hitMat);
    this.spireHitMesh.position.set(SPIRE_BASE_XY[0], SPIRE_BASE_XY[1] + 1.15, 0.2);
    this.spireHitMesh.userData.spire = true;
    this.spireHitMesh.layers.enable(1);
    this.scene.add(this.spireHitMesh);
    this.pickables.push(this.spireHitMesh);

    this.buildCourtyardPlazas(hitMat);

    this.camera.position.set(0, 0, 13.6);
    this.camera.lookAt(0, 0, 0);
  }

  private buildCourtyardPlazas(hitMat: THREE.Material): void {
    const ringRadius = 0.52;
    const ringGeo = new THREE.CylinderGeometry(ringRadius, ringRadius, ringRadius * 0.65, 64, 1, true);
    const beaconGeo = new THREE.CylinderGeometry(0.024, 0.068, 1.35, 16, 1, true);
    const hitGeo = new THREE.CircleGeometry(0.75, 16);
    this.decorGeos.push(ringGeo, beaconGeo, hitGeo);

    for (const proj of PROJECTS_DATA.citadelLandmarks) {
      const [px, py] = PLAZA_COORDS[proj.id] ?? [proj.coordinates[0], proj.coordinates[2]];
      const accent = new THREE.Color(proj.accentColor);

      const ringMat = new THREE.ShaderMaterial({
        toneMapped: false,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: accent.clone() },
          uIntensity: { value: 0.75 },
          uTime: { value: 0 },
        },
        vertexShader: HOLO_RING_VERT,
        fragmentShader: HOLO_RING_FRAG,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = ISO_RING_TILT;
      ringMesh.position.set(px, py, 0.16);
      this.scene.add(ringMesh);
      this.decorMats.push(ringMat);

      const beaconMat = new THREE.ShaderMaterial({
        toneMapped: false,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: accent.clone() },
          uIntensity: { value: 0.55 },
          uTime: { value: 0 },
        },
        vertexShader: HOLO_RING_VERT,
        fragmentShader: HOLO_RING_FRAG,
      });
      const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
      beaconMesh.position.set(px, py + 0.62, 0.18);
      this.scene.add(beaconMesh);
      this.decorMats.push(beaconMat);

      const toyMat = new THREE.MeshStandardMaterial({
        color: accent.clone().lerp(new THREE.Color('#FFFFFF'), 0.3),
        emissive: accent.clone(),
        emissiveIntensity: 0.9,
        roughness: 0.22,
        metalness: 0.4,
        toneMapped: false,
      });
      this.decorMats.push(toyMat);

      const toyGeo = this.createPlazaToyGeometry(proj.id);
      this.decorGeos.push(toyGeo);
      const toyMesh = new THREE.Mesh(toyGeo, toyMat);
      toyMesh.position.set(px, py + 0.26, 0.28);
      this.scene.add(toyMesh);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.set(px, py + 0.12, 0.2);
      hitMesh.userData.projectId = proj.id;
      hitMesh.layers.enable(1);
      this.scene.add(hitMesh);
      this.pickables.push(hitMesh);

      this.landmarks.push({
        project: proj,
        accentColor: accent,
        anchor: new THREE.Vector3(px, py, 0.2),
        markerPos: new THREE.Vector3(px, py + 0.45, 0.24),
        ringMesh,
        ringMat,
        beaconMesh,
        beaconMat,
        toyMesh,
        toyMat,
        hitMesh,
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

  private createPlazaToyGeometry(id: string): THREE.BufferGeometry {
    switch (id) {
      case 'vinyldeck':
        return new THREE.TorusGeometry(0.16, 0.045, 10, 28);
      case 'cadence':
        return new THREE.BoxGeometry(0.24, 0.14, 0.16);
      case 'kinema':
        return new THREE.IcosahedronGeometry(0.18, 1);
      case 'sketchsql':
        return new THREE.CylinderGeometry(0.12, 0.16, 0.3, 6);
      case 'voxa':
        return new THREE.ConeGeometry(0.16, 0.32, 12);
      default:
        return new THREE.OctahedronGeometry(0.18, 0);
    }
  }

  public async preparePlate(renderer: THREE.WebGLRenderer): Promise<void> {
    if (this.platePrepared) return;
    this.platePrepared = true;
    try {
      const tex = await this.plateUploader.prepare(
        renderer,
        '/assets/atlases/citadel_world_base.webp',
        256
      );
      this.plateMat.uniforms.tPlate.value = tex;
      this.plateMat.uniforms.uHasPlate.value = 1;
    } catch {
      // Fallback handled by shader baseCol if plate unavailable
    }
  }

  public tickTextureUpload(tilesPerFrame = 3): void {
    this.plateUploader.tickUpload(tilesPerFrame);
  }

  public flushTextureUpload(): void {
    this.plateUploader.flushAll();
  }

  public attachAssets(vault: AssetVault): void {
    if (vault.envMaps.dawn) {
      this.scene.environment = vault.envMaps.dawn;
      this.scene.environmentIntensity = 0.85;
    }

    if (vault.models.citadelLivingProps && !this.loadedLivingProps) {
      const propsClone = vault.models.citadelLivingProps.clone();
      const boat1 = propsClone.getObjectByName('citadel_boat_1');
      const sail1 = propsClone.getObjectByName('citadel_sail_1');
      const boat2 = propsClone.getObjectByName('citadel_boat_2');
      const sail2 = propsClone.getObjectByName('citadel_sail_2');
      const glider1 = propsClone.getObjectByName('citadel_glider_1');
      const glider2 = propsClone.getObjectByName('citadel_glider_2');

      const assembleBoat = (
        hull: THREE.Object3D | undefined,
        sail: THREE.Object3D | undefined,
        x: number,
        y: number,
        yaw: number
      ): THREE.Group | null => {
        if (!hull) return null;
        const group = new THREE.Group();
        group.position.set(x, y, 0.14);
        group.rotation.set(0.65, yaw, 0);
        group.scale.setScalar(0.55);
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
        this.scene.add(group);
        return group;
      };

      this.boat1Group = assembleBoat(boat1, sail1, -6.2, -2.5, 0.45);
      this.boat2Group = assembleBoat(boat2, sail2, 6.4, 2.2, -2.55);

      if (glider1) {
        const orbit1 = new THREE.Group();
        glider1.position.set(0, 0, 0);
        glider1.scale.setScalar(0.65);
        orbit1.add(glider1);
        this.scene.add(orbit1);
        this.glider1OrbitGroup = orbit1;
      }
      if (glider2) {
        const orbit2 = new THREE.Group();
        glider2.position.set(0, 0, 0);
        glider2.scale.setScalar(0.6);
        orbit2.add(glider2);
        this.scene.add(orbit2);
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

  public panBy(dx: number, dy: number): void {
    this.targetPanOffset.x = THREE.MathUtils.clamp(this.targetPanOffset.x + dx * 2.4, -3.8, 3.8);
    this.targetPanOffset.y = THREE.MathUtils.clamp(this.targetPanOffset.y + dy * 2.0, -2.1, 2.1);
  }

  public zoomBy(delta: number): void {
    this.targetZoomLevel = THREE.MathUtils.clamp(this.targetZoomLevel + delta, 0.85, 1.95);
  }

  public resetView(): void {
    this.targetPanOffset.set(0, 0);
    this.targetZoomLevel = 1.0;
    this.selectedProjectId = null;
    this.spireOpen = false;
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
          lm.toyVelocity = 6.5;
          lm.toyEnergy = 1.0;
          break;
        case 'cadence':
          lm.toyEnergy = 1.0;
          lm.toyPulseAge = 0;
          break;
        case 'kinema':
          lm.toyVelocity = 5.2;
          lm.toyEnergy = 1.0;
          break;
        case 'sketchsql':
        case 'voxa':
          lm.toyEnergy = 1.0;
          lm.toyPulseAge = 0;
          break;
        case 'unilens':
          lm.toyTargetAngle += Math.PI * 0.5;
          lm.toyEnergy = 1.0;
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
    if (!this.oceanRaycaster.ray.intersectPlane(this.platePlane, this.scratchHit)) {
      return false;
    }
    const nx = this.scratchHit.x / 5.4;
    const ny = this.scratchHit.y / 2.9;
    if (Math.hypot(nx, ny) < 0.92) {
      return false;
    }
    (this.plateMat.uniforms.uRippleOrigin.value as THREE.Vector2).set(
      this.scratchHit.x,
      this.scratchHit.y
    );
    this.rippleElapsed = 0;
    this.plateMat.uniforms.uRippleTime.value = 0;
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
    this.flushTextureUpload();

    const autoGoldenT = smoothstep(0.88, 1.0, progress);
    let targetGolden = 0;
    let targetTwilight = 0;

    if (this.skyModeOverride !== null) {
      const p = SKY_GRADES[this.skyModeOverride];
      this.currentSkyMode = this.skyModeOverride;
      this.targetBg.copy(p.bg);
      this.targetTint.copy(p.tint);
      this.targetWaterTint.copy(p.waterTint);
      targetGolden = p.goldenHour;
      targetTwilight = p.twilight;
    } else {
      const d = SKY_GRADES.day;
      const g = SKY_GRADES.golden;
      this.currentSkyMode = autoGoldenT > 0.5 ? 'golden' : 'day';
      this.targetBg.lerpColors(d.bg, g.bg, autoGoldenT);
      this.targetTint.lerpColors(d.tint, g.tint, autoGoldenT);
      this.targetWaterTint.lerpColors(d.waterTint, g.waterTint, autoGoldenT);
      targetGolden = autoGoldenT;
      targetTwilight = 0;
    }

    const skyLerp = this.cameraInitialized ? 1 - Math.exp(-5.0 * safeDt) : 1;
    this.scratchBg.lerp(this.targetBg, skyLerp);
    (this.scene.background as THREE.Color).copy(this.scratchBg);
    (this.plateMat.uniforms.uBgColor.value as THREE.Color).copy(this.scratchBg);
    (this.plateMat.uniforms.uTint.value as THREE.Color).lerp(this.targetTint, skyLerp);
    (this.plateMat.uniforms.uWaterTint.value as THREE.Color).lerp(this.targetWaterTint, skyLerp);
    this.currGoldenHour += (targetGolden - this.currGoldenHour) * skyLerp;
    this.currTwilight += (targetTwilight - this.currTwilight) * skyLerp;

    if (this.rippleElapsed >= 0 && this.rippleElapsed < 4.6) {
      this.rippleElapsed += safeDt;
      this.plateMat.uniforms.uRippleTime.value = this.rippleElapsed;
    } else if (this.rippleElapsed >= 4.6) {
      this.rippleElapsed = -1;
      this.plateMat.uniforms.uRippleTime.value = -1;
    }

    this.plateMat.uniforms.uTime.value = elapsed;
    this.plateMat.uniforms.uGoldenHour.value = this.currGoldenHour;
    this.plateMat.uniforms.uTwilight.value = this.currTwilight;

    // Living props (boats & orbiting paper gliders)
    if (this.boat1Group) {
      this.boat1Group.position.y = -2.5 + Math.sin(elapsed * 1.35) * 0.06;
      this.boat1Group.rotation.z = Math.cos(elapsed * 1.2) * 0.06;
    }
    if (this.boat2Group) {
      this.boat2Group.position.y = 2.2 + Math.sin(elapsed * 1.25 + 2.0) * 0.06;
      this.boat2Group.rotation.z = Math.sin(elapsed * 1.3 + 0.8) * 0.06;
    }
    if (this.glider1OrbitGroup) {
      const a1 = elapsed * 0.38;
      this.glider1OrbitGroup.position.set(
        Math.cos(a1) * 3.8,
        Math.sin(a1) * 1.7 + 0.4,
        1.15 + Math.sin(elapsed * 1.2) * 0.14
      );
      this.glider1OrbitGroup.rotation.set(0.35, -a1 + Math.PI * 0.5, 0.25);
    }
    if (this.glider2OrbitGroup) {
      const a2 = -elapsed * 0.3 + 2.4;
      this.glider2OrbitGroup.position.set(
        Math.cos(a2) * 4.6,
        Math.sin(a2) * 2.0 - 0.2,
        1.35 + Math.cos(elapsed * 1.05) * 0.15
      );
      this.glider2OrbitGroup.rotation.set(0.35, -a2 - Math.PI * 0.5, -0.22);
    }

    // Center Spire Holographic Ring & 3D Vertical Timeline Beacon
    this.spireRingMat.uniforms.uTime.value = elapsed;
    this.spireRingMat.uniforms.uIntensity.value =
      0.68 + (this.hoveredSpire ? 0.35 : 0) + (this.spireOpen ? 0.55 : 0) + this.currTwilight * 0.35;
    this.spireBeamMat.uniforms.uTime.value = elapsed;
    this.spireBeamMat.uniforms.uIntensity.value =
      0.32 + (this.hoveredSpire ? 0.28 : 0) + (this.spireOpen ? 0.68 : 0);

    const targetTimeline = this.spireOpen ? 1 : 0;
    this.spireTimelineReveal += (targetTimeline - this.spireTimelineReveal) * (1 - Math.exp(-6.5 * safeDt));
    this.spireTimelineMat.opacity = this.spireTimelineReveal * 0.92;
    for (let i = 0; i < this.spireTimelineNodes.length; i++) {
      const node = this.spireTimelineNodes[i];
      node.visible = this.spireTimelineReveal > 0.02;
      if (node.visible) {
        const s = 0.75 + this.spireTimelineReveal * (0.35 + Math.sin(elapsed * 2.4 + i) * 0.06);
        node.scale.setScalar(s);
        node.rotation.z = elapsed * 0.65 * (i % 2 === 0 ? 1 : -1);
      }
    }

    // Smooth joystick pan & zoom interpolation
    this.panOffset.lerp(this.targetPanOffset, 1 - Math.exp(-7.5 * safeDt));
    this.zoomLevel += (this.targetZoomLevel - this.zoomLevel) * (1 - Math.exp(-7.5 * safeDt));

    const aspect = width / Math.max(height, 1);
    const isPortrait = aspect < 0.85;
    const baseDist = isPortrait ? 14.2 : 13.4;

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
      const shiftX = isPortrait ? 0 : 1.05;
      this.scratchCamTarget.set(
        SPIRE_BASE_XY[0] + shiftX + pointerNdcX * 0.14,
        SPIRE_BASE_XY[1] + 1.15 + pointerNdcY * 0.1,
        isPortrait ? 9.8 : 7.8
      );
      this.scratchLookTarget.set(SPIRE_BASE_XY[0] + shiftX, SPIRE_BASE_XY[1] + 1.15, 0);
    } else if (selectedLm) {
      const shiftX = isPortrait ? 0 : selectedLm.anchor.x > 0 ? -0.95 : 0.95;
      this.scratchCamTarget.set(
        selectedLm.anchor.x + shiftX + pointerNdcX * 0.12,
        selectedLm.anchor.y + 0.15 + pointerNdcY * 0.08,
        isPortrait ? 8.8 : 6.9
      );
      this.scratchLookTarget.set(selectedLm.anchor.x + shiftX, selectedLm.anchor.y + 0.15, 0);
    } else {
      const zDist = Math.min(13.8, baseDist / this.zoomLevel);
      const halfVisH = zDist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
      const halfVisW = halfVisH * aspect;
      const panLimitX = Math.max(0.4, PLATE_WIDTH * 0.48 - halfVisW);
      const panLimitY = Math.max(0.25, PLATE_HEIGHT * 0.48 - halfVisH);
      const px = THREE.MathUtils.clamp(this.panOffset.x + pointerNdcX * 0.18, -panLimitX, panLimitX);
      const py = THREE.MathUtils.clamp(
        this.panOffset.y + pointerNdcY * 0.12 - this.currGoldenHour * (isPortrait ? 0.25 : 0.15),
        -panLimitY,
        panLimitY
      );
      this.scratchCamTarget.set(px, py, zDist);
      this.scratchLookTarget.set(px * 0.92, py * 0.92, 0);
    }

    if (!this.cameraInitialized) {
      this.camera.position.copy(this.scratchCamTarget);
      this.currLookAt.copy(this.scratchLookTarget);
      this.cameraInitialized = true;
    } else {
      const camFactor = 1 - Math.exp(-5.8 * safeDt);
      this.camera.position.lerp(this.scratchCamTarget, camFactor);
      this.currLookAt.lerp(this.scratchLookTarget, camFactor);
    }
    this.camera.lookAt(this.currLookAt);
    this.camera.updateMatrixWorld();

    // Project Spire marker
    if (!markersActive || this.spireOpen) {
      this.spireMarker.visible = false;
    } else {
      this.scratchProj.copy(SPIRE_MARKER_XYZ).project(this.camera);
      const inView =
        this.scratchProj.z >= -1 &&
        this.scratchProj.z <= 1 &&
        Math.abs(this.scratchProj.x) <= 1.02 &&
        Math.abs(this.scratchProj.y) <= 1.02;
      this.spireMarker.visible = inView;
      this.spireMarker.x = (this.scratchProj.x * 0.5 + 0.5) * width;
      this.spireMarker.y = (-this.scratchProj.y * 0.5 + 0.5) * height;
    }

    // Project active pavilion anchor for anchored spatial plaque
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

    // Animate 6 courtyard holographic rings, additive beacons, and interactive micro-toys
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
      } else if (lm.project.id === 'unilens') {
        lm.toyAngle += (lm.toyTargetAngle - lm.toyAngle) * (1 - Math.exp(-7.5 * safeDt));
      }

      const pid = lm.project.id;
      const baseZ = 0.28 + Math.sin(elapsed * 2.1 + i) * 0.04;
      lm.toyMesh.position.z = baseZ;
      if (pid === 'vinyldeck' || pid === 'kinema' || pid === 'unilens') {
        lm.toyMesh.rotation.z = lm.toyAngle;
        lm.toyMesh.rotation.x = 0.45 + Math.sin(elapsed * 1.2 + i) * 0.1;
      } else if (pid === 'cadence') {
        const bounce = lm.toyPulseAge < 0.45 ? Math.sin((lm.toyPulseAge / 0.45) * Math.PI) * 0.12 : 0;
        lm.toyMesh.position.z = baseZ - bounce;
        lm.toyMesh.rotation.y = elapsed * 0.6;
      } else if (pid === 'sketchsql' || pid === 'voxa') {
        const pulse = lm.toyPulseAge < 0.65 ? Math.sin((lm.toyPulseAge / 0.65) * Math.PI) * 0.35 : 0;
        lm.toyMesh.scale.setScalar(1 + pulse);
        lm.toyMesh.rotation.y = elapsed * 0.8 + i;
      }

      lm.toyMat.emissiveIntensity = 0.85 + lm.hoverAmount * 1.1 + lm.toyEnergy * 1.4;

      const voxaPulse =
        pid === 'voxa' && lm.toyPulseAge < 0.8
          ? Math.sin((lm.toyPulseAge / 0.8) * Math.PI * 3) * (1 - lm.toyPulseAge / 0.8) * 0.25
          : 0;
      const ringScale = 1 + lm.hoverAmount * 0.18 + Math.sin(elapsed * 2.4 + i) * 0.03 + voxaPulse;
      lm.ringMesh.scale.setScalar(ringScale);
      lm.ringMat.uniforms.uTime.value = elapsed;
      lm.ringMat.uniforms.uIntensity.value =
        0.65 + lm.hoverAmount * 0.55 + lm.toyEnergy * 0.45 + this.currTwilight * 0.35;

      lm.beaconMat.uniforms.uTime.value = elapsed;
      lm.beaconMat.uniforms.uIntensity.value =
        0.42 + lm.hoverAmount * 0.55 + lm.toyEnergy * 0.45 + this.currTwilight * 0.25;

      const marker = this.screenMarkers[i];
      if (!markersActive || this.spireOpen) {
        marker.visible = false;
      } else {
        this.scratchProj.copy(lm.markerPos).project(this.camera);
        const inDepth = this.scratchProj.z >= -1 && this.scratchProj.z <= 1;
        const inView =
          inDepth &&
          (isPortrait ||
            (Math.abs(this.scratchProj.x) <= 1.02 && Math.abs(this.scratchProj.y) <= 1.02));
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
    this.plateUploader.dispose();
    this.plateGeo.dispose();
    this.plateMat.dispose();
    this.spireTimelineMat.dispose();
    for (const g of this.decorGeos) g.dispose();
    for (const m of this.decorMats) m.dispose();
  }
}
