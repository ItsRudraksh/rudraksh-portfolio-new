import * as THREE from 'three';
import projectsJson from '../data/projects.json';
import type {
  CitadelLandmarkProject,
  LandmarkScreenMarker,
  ProjectsDataset,
} from '../types/signalZero';
import oceanVert from '../shaders/ocean.vert.glsl';
import oceanFrag from '../shaders/ocean.frag.glsl';
import type { AssetVault } from './AssetVault';

const PROJECTS_DATA = projectsJson as ProjectsDataset;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface LandmarkRuntime {
  project: CitadelLandmarkProject;
  accentColor: THREE.Color;
  anchor: THREE.Vector3;
  markerPos: THREE.Vector3;
  meshes: THREE.Mesh[];
  materials: THREE.MeshStandardMaterial[];
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  beaconMesh: THREE.Mesh;
  beaconMat: THREE.MeshBasicMaterial;
  hoverAmount: number;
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

/**
 * Stage 5 & 6 — The Architect's Citadel & Open Frequency (t: 0.72 -> 1.00)
 * Sunlit turquoise ocean + daylight sky + isometric floating island with 6 interactive
 * project landmarks mapped 1-to-1 to projects.json, raycasting, 2D screen markers,
 * focus dolly on selection, and Stage 6 golden-hour panoramic pull-back.
 */
export class Stage5CitadelWorld {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.2, 220);

  private readonly skyDaylight = new THREE.Color('#DCECF5');
  private readonly skyGolden = new THREE.Color('#F2D5B8');
  private readonly scratchSky = new THREE.Color();

  private readonly sunDay = new THREE.Color('#FFF6E5');
  private readonly sunGolden = new THREE.Color('#FFB060');
  private readonly hemiSkyDay = new THREE.Color('#EAF6FF');
  private readonly hemiSkyGolden = new THREE.Color('#FFE8CC');
  private readonly hemiGroundDay = new THREE.Color('#224E4B');
  private readonly hemiGroundGolden = new THREE.Color('#4A5C56');
  private readonly fillDay = new THREE.Color('#88E8D8');
  private readonly fillGolden = new THREE.Color('#C8D8E6');

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;

  private readonly oceanGeo = new THREE.PlaneGeometry(180, 180, 64, 64);
  private readonly oceanMat: THREE.ShaderMaterial;

  private readonly islandRoot = new THREE.Group();
  private fallbackIslandGroup: THREE.Group | null = null;
  private fallbackPlazaGroup: THREE.Group | null = null;
  private loadedIslandClone: THREE.Group | null = null;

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
    color: new THREE.Color('#2E8B57'),
    roughness: 0.78,
    metalness: 0.02,
  });

  private readonly cloudCount = 36;
  private readonly cloudGeo = new THREE.SphereGeometry(1.0, 12, 10);
  private readonly cloudMat = new THREE.MeshLambertMaterial({
    color: new THREE.Color('#FFFFFF'),
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  private readonly cloudInstanced: THREE.InstancedMesh;
  private readonly cloudStates: CloudPuffState[] = [];

  private readonly landmarks: LandmarkRuntime[] = [];
  private readonly pickables: THREE.Object3D[] = [];
  public readonly screenMarkers: LandmarkScreenMarker[] = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerVec2 = new THREE.Vector2();

  // Pre-allocated math scratch objects (zero per-frame allocations)
  private readonly scratchDummy = new THREE.Object3D();
  private readonly scratchCamTarget = new THREE.Vector3();
  private readonly scratchLookTarget = new THREE.Vector3();
  private readonly currLookAt = new THREE.Vector3(0, 0.6, 0);
  private readonly scratchProj = new THREE.Vector3();
  private readonly scratchBox = new THREE.Box3();
  private readonly scratchCenter = new THREE.Vector3();
  private readonly scratchSize = new THREE.Vector3();

  private cameraInitialized = false;
  public hoveredProjectId: string | null = null;
  public selectedProjectId: string | null = null;

  constructor() {
    this.scene.background = this.skyDaylight.clone();
    this.scene.fog = new THREE.FogExp2('#DCECF5', 0.0105);

    this.hemiLight = new THREE.HemisphereLight(0xeaf6ff, 0x224e4b, 0.55);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff6e5, 2.1);
    this.sunLight.position.set(14, 22, 12);
    this.sunLight.castShadow = true;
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

    this.fillLight = new THREE.DirectionalLight(0x88e8d8, 0.42);
    this.fillLight.position.set(-12, 9, -10);
    this.scene.add(this.fillLight);

    // Sunlit turquoise ocean
    this.oceanMat = new THREE.ShaderMaterial({
      toneMapped: false,
      uniforms: {
        uTime: { value: 0 },
        uShallowColor: { value: new THREE.Color('#20CBB8') },
        uDeepColor: { value: new THREE.Color('#0E5E6F') },
        uSkyColor: { value: new THREE.Color('#DCECF5') },
        uGoldenHour: { value: 0 },
      },
      vertexShader: oceanVert,
      fragmentShader: oceanFrag,
    });
    const oceanMesh = new THREE.Mesh(this.oceanGeo, this.oceanMat);
    oceanMesh.rotation.x = -Math.PI / 2;
    oceanMesh.position.y = -0.45;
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

    // Grounded contact shadow plane (shown once citadel_contact_shadow.webp is loaded)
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
    this.contactShadowPlane.visible = false;
    this.islandRoot.add(this.contactShadowPlane);

    this.buildArchitecturalPlaza();
    this.buildFallbackIsland();
    this.buildLandmarks();
    this.islandRoot.add(this.fallbackPlazaGroup);
    this.scene.add(this.islandRoot);

    // Stylized island foliage (1 instanced draw call — used when GLB is absent)
    const treeCount = 28;
    this.foliageMesh = new THREE.InstancedMesh(this.foliageGeo, this.foliageMat, treeCount);
    this.foliageMesh.castShadow = true;
    this.foliageMesh.receiveShadow = true;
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
    // Sandy beach perimeter rim (fallback when GLB is absent)
    const beachGeo = new THREE.CylinderGeometry(6.15, 6.45, 0.34, 24);
    const beachMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#E8D7B4'),
      roughness: 0.9,
      metalness: 0.0,
    });
    const beach = new THREE.Mesh(beachGeo, beachMat);
    beach.position.y = -0.36;
    beach.receiveShadow = true;
    this.fallbackPlazaGroup?.add(beach);
    this.decorGeos.push(beachGeo);
    this.decorMats.push(beachMat);

    // Concentric glowing emerald plaza conduits matching storyboard 4
    const conduitMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#10E080'),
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

  private buildFallbackIsland(): void {
    const group = new THREE.Group();

    const stoneMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#E3E9E5'),
      roughness: 0.64,
      metalness: 0.06,
    });
    const spireMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#10B981'),
      emissive: new THREE.Color('#10E080'),
      emissiveIntensity: 1.65,
      roughness: 0.16,
      metalness: 0.35,
      toneMapped: false,
    });
    this.decorMats.push(stoneMat, spireMat);

    const baseGeo = new THREE.CylinderGeometry(5.6, 5.85, 0.85, 8);
    const base = new THREE.Mesh(baseGeo, stoneMat);
    base.position.y = -0.425;
    base.receiveShadow = true;
    base.castShadow = true;
    group.add(base);
    this.decorGeos.push(baseGeo);

    // Central emerald Command Spire
    const domeGeo = new THREE.SphereGeometry(1.18, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const dome = new THREE.Mesh(domeGeo, stoneMat);
    dome.position.y = 0;
    dome.castShadow = true;
    dome.receiveShadow = true;
    group.add(dome);

    const spireGeo = new THREE.CylinderGeometry(0.24, 0.58, 3.35, 8);
    const spire = new THREE.Mesh(spireGeo, spireMat);
    spire.position.y = 1.75;
    spire.castShadow = true;
    group.add(spire);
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

      const pavGeo = this.createFallbackPavilionGeo(proj.id);
      const pavMat = new THREE.MeshStandardMaterial({
        color: accent.clone().lerp(new THREE.Color('#F4F8F5'), 0.42),
        emissive: accent.clone(),
        emissiveIntensity: 0.28,
        roughness: 0.25,
        metalness: 0.28,
      });
      this.decorGeos.push(pavGeo);
      this.decorMats.push(pavMat);

      const pavMesh = new THREE.Mesh(pavGeo, pavMat);
      pavMesh.position.set(px, py + 0.35, pz);
      pavMesh.castShadow = true;
      pavMesh.receiveShadow = true;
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
        materials: [pavMat],
        ringMesh,
        ringMat,
        beaconMesh,
        beaconMat,
        hoverAmount: 0,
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
      this.scene.environmentIntensity = 0.78;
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

    if (vault.models.citadelIsland && !this.loadedIslandClone) {
      const clone = vault.models.citadelIsland.clone();

      // Enable shadows, configure baked uv1 AO maps, and elevate CommandSpire emissive strips for HDR bloom
      clone.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;

          const hasUv1 = Boolean(mesh.geometry?.attributes?.uv1);
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            if (mat instanceof THREE.MeshStandardMaterial) {
              if (mat.aoMap) {
                if (hasUv1) {
                  mat.aoMap.channel = 1;
                }
                mat.aoMapIntensity = 1.35;
                mat.needsUpdate = true;
              }
              if (
                (mat.name === 'CommandSpireMat' || mesh.name === 'CitadelCommandSpire') &&
                mat.emissiveMap
              ) {
                mat.emissiveIntensity = 1.65;
                mat.toneMapped = false;
                mat.needsUpdate = true;
              }
            }
          }
        }
      });

      // Bind loaded GLB landmark meshes cleanly to the 6 projects
      this.pickables.length = 0;
      for (const lm of this.landmarks) {
        const expectedName = `landmark_${lm.project.id}`;
        const foundObj = clone.getObjectByName(expectedName);

        if (foundObj) {
          // Remove fallback pavilion mesh while keeping beacon & ground ring
          for (const fallbackMesh of lm.meshes) {
            this.islandRoot.remove(fallbackMesh);
          }
          lm.meshes.length = 0;
          lm.materials.length = 0;

          foundObj.traverse((child) => {
            const m = child as THREE.Mesh;
            if (m.isMesh) {
              const hasUv1 = Boolean(m.geometry?.attributes?.uv1);
              const clonedMat =
                m.material instanceof THREE.MeshStandardMaterial
                  ? m.material.clone()
                  : new THREE.MeshStandardMaterial({
                      color: new THREE.Color(lm.project.accentColor),
                      emissive: new THREE.Color(lm.project.accentColor),
                      emissiveIntensity: 0.35,
                      roughness: 0.25,
                      metalness: 0.25,
                    });
              if (clonedMat.aoMap) {
                if (hasUv1) {
                  clonedMat.aoMap.channel = 1;
                }
                clonedMat.aoMapIntensity = 1.35;
              }
              if (clonedMat.emissiveMap) {
                clonedMat.toneMapped = false;
              }
              clonedMat.userData.hasEmissiveMap = Boolean(clonedMat.emissiveMap);
              clonedMat.needsUpdate = true;

              m.material = clonedMat;
              m.userData.projectId = lm.project.id;
              m.layers.enable(1);
              lm.meshes.push(m);
              lm.materials.push(clonedMat);
              this.decorMats.push(clonedMat);
              this.pickables.push(m);
            }
          });

          clone.updateMatrixWorld(true);
          this.scratchBox.setFromObject(foundObj);
          this.scratchBox.getCenter(this.scratchCenter);
          this.scratchBox.getSize(this.scratchSize);
          lm.anchor.copy(this.scratchCenter);
          lm.markerPos.set(
            this.scratchCenter.x,
            this.scratchBox.max.y + 0.78,
            this.scratchCenter.z
          );
          lm.ringMesh.position.set(this.scratchCenter.x, 0.045, this.scratchCenter.z);
          lm.beaconMesh.position.set(
            this.scratchCenter.x,
            this.scratchBox.max.y + 0.38,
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
  }

  public raycastHover(pointerNdcX: number, pointerNdcY: number, isStageActive: boolean): string | null {
    if (!isStageActive) {
      this.hoveredProjectId = null;
      return null;
    }
    this.pointerVec2.set(pointerNdcX, pointerNdcY);
    this.raycaster.setFromCamera(this.pointerVec2, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    const hitId = hits.length > 0 ? (hits[0].object.userData.projectId as string | undefined) : undefined;
    this.hoveredProjectId = hitId ?? null;
    return this.hoveredProjectId;
  }

  public pickAt(pointerNdcX: number, pointerNdcY: number): string | null {
    this.pointerVec2.set(pointerNdcX, pointerNdcY);
    this.raycaster.setFromCamera(this.pointerVec2, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData.projectId as string | undefined;
      return id ?? null;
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

    // Stage 6 golden-hour warmth transition (t: 0.92 -> 1.00)
    const stage5T = Math.max(0, Math.min(1, (progress - 0.72) / 0.2));
    const goldenT = smoothstep(0.92, 1.0, progress);

    this.scratchSky.lerpColors(this.skyDaylight, this.skyGolden, goldenT);
    (this.scene.background as THREE.Color).copy(this.scratchSky);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.scratchSky);
    }

    this.sunLight.color.lerpColors(this.sunDay, this.sunGolden, goldenT);
    this.sunLight.intensity = 2.1 + goldenT * 0.35;
    this.sunLight.position.set(14 + goldenT * 4, 22 - goldenT * 12.5, 12 - goldenT * 17);

    this.hemiLight.color.lerpColors(this.hemiSkyDay, this.hemiSkyGolden, goldenT);
    this.hemiLight.groundColor.lerpColors(this.hemiGroundDay, this.hemiGroundGolden, goldenT);
    this.fillLight.color.lerpColors(this.fillDay, this.fillGolden, goldenT);
    this.fillLight.intensity = 0.42 + goldenT * 0.16;

    this.scene.environmentRotation.y = goldenT * 1.15;
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.78, 1.05, goldenT);

    this.oceanMat.uniforms.uTime.value = elapsed;
    this.oceanMat.uniforms.uGoldenHour.value = goldenT;
    (this.oceanMat.uniforms.uSkyColor.value as THREE.Color).copy(this.scratchSky);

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

    // Camera choreography: selected project focus dolly vs isometric overview vs Stage 6 pull-back
    const aspect = width / Math.max(height, 1);
    const mobilePullback = aspect < 0.85 ? Math.min(1.88, 0.92 / Math.max(aspect, 0.44)) : 1.0;

    let selectedLm: LandmarkRuntime | null = null;
    if (this.selectedProjectId) {
      for (let i = 0; i < this.landmarks.length; i++) {
        if (this.landmarks[i].project.id === this.selectedProjectId) {
          selectedLm = this.landmarks[i];
          break;
        }
      }
    }

    if (selectedLm) {
      this.scratchCamTarget.set(
        selectedLm.anchor.x + 3.6 * mobilePullback,
        selectedLm.anchor.y + 3.0,
        selectedLm.anchor.z + 4.2 * mobilePullback
      );
      this.scratchLookTarget.set(selectedLm.anchor.x, selectedLm.anchor.y + 0.55, selectedLm.anchor.z);
    } else {
      const orbitAzimuth = 0.72 + stage5T * 0.42 + pointerNdcX * 0.14;
      const baseDist = (14.4 + goldenT * 5.6) * mobilePullback;
      const isPortrait = aspect < 0.85;
      const camHeight = 8.4 + goldenT * (isPortrait ? 3.2 : 2.1) - pointerNdcY * 0.55;
      this.scratchCamTarget.set(
        Math.cos(orbitAzimuth) * baseDist,
        camHeight,
        Math.sin(orbitAzimuth) * baseDist
      );
      this.scratchLookTarget.set(0, 0.5 - goldenT * (isPortrait ? 1.85 : 0.65), 0);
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

    // Animate landmarks (hover/selection glow + beacon float) & update 2D screen markers
    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      const isActive =
        this.hoveredProjectId === lm.project.id || this.selectedProjectId === lm.project.id;
      const targetHover = isActive ? 1 : 0;
      lm.hoverAmount += (targetHover - lm.hoverAmount) * (1 - Math.exp(-10 * safeDt));

      for (let j = 0; j < lm.materials.length; j++) {
        const mat = lm.materials[j];
        if (mat.userData.hasEmissiveMap) {
          mat.emissiveIntensity = 0.65 + lm.hoverAmount * 1.45;
        } else {
          mat.emissiveIntensity = 0.24 + lm.hoverAmount * 1.15;
        }
      }

      const ringScale = 1 + lm.hoverAmount * 0.22 + Math.sin(elapsed * 2.8 + i) * 0.04;
      lm.ringMesh.scale.setScalar(ringScale);
      lm.ringMat.opacity = 0.55 + lm.hoverAmount * 0.45;

      lm.beaconMesh.rotation.y = elapsed * 1.4 + i;
      lm.beaconMesh.position.y = lm.anchor.y + 0.92 + Math.sin(elapsed * 2.2 + i) * 0.1 + lm.hoverAmount * 0.2;
      lm.beaconMat.opacity = 0.76 + lm.hoverAmount * 0.24;
      lm.beaconMat.color.copy(lm.accentColor).multiplyScalar(1.35 + lm.hoverAmount * 0.85);

      const marker = this.screenMarkers[i];
      if (!markersActive) {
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
