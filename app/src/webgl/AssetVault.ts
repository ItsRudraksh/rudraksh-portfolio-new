import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface VaultTextures {
  frost: THREE.Texture | null;
  frostNormal: THREE.Texture | null;
  matcapEmerald: THREE.Texture | null;
  matcapChrome: THREE.Texture | null;
  noiseFbmLut: THREE.Texture | null;
  worldCitadelBaseline: THREE.Texture | null;
  citadelContactShadow: THREE.Texture | null;
}

export interface VaultEnvMaps {
  warehouse: THREE.Texture | null;
  studio: THREE.Texture | null;
  dawn: THREE.Texture | null;
}

export interface VaultModels {
  loaderHandMonolith: THREE.Group | null;
  glassShards: THREE.Group | null;
  shatterShards: THREE.Group | null;
  portalTunnel: THREE.Group | null;
  citadelIsland: THREE.Group | null;
  citadelLivingProps: THREE.Group | null;
  citadelSubmergedHand: THREE.Group | null;
  citadelVinylUnderworld: THREE.Group | null;
}

function disposeObjectSubtree(root: THREE.Object3D): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of materials) {
        for (const val of Object.values(mat)) {
          if (val && typeof val === 'object' && 'isTexture' in val && (val as THREE.Texture).isTexture) {
            (val as THREE.Texture).dispose();
          }
        }
        mat.dispose();
      }
    }
  });
}

/**
 * Coordinates Draco GLB + WebP/PNG texture + PMREM HDRI loading with GPU pre-upload
 * (`renderer.initTexture`) and deterministic progress reporting (0..100).
 */
export class AssetVault {
  public readonly textures: VaultTextures = {
    frost: null,
    frostNormal: null,
    matcapEmerald: null,
    matcapChrome: null,
    noiseFbmLut: null,
    worldCitadelBaseline: null,
    citadelContactShadow: null,
  };

  public readonly envMaps: VaultEnvMaps = {
    warehouse: null,
    studio: null,
    dawn: null,
  };

  public readonly models: VaultModels = {
    loaderHandMonolith: null,
    glassShards: null,
    shatterShards: null,
    portalTunnel: null,
    citadelIsland: null,
    citadelLivingProps: null,
    citadelSubmergedHand: null,
    citadelVinylUnderworld: null,
  };

  public loadProgress = 0;
  public ready = false;

  private readonly dracoLoader: DRACOLoader;
  private readonly gltfLoader: GLTFLoader;
  private readonly textureLoader: THREE.TextureLoader;
  private readonly rgbeLoader: RGBELoader;
  private readonly envTargets: THREE.WebGLRenderTarget[] = [];
  private disposed = false;

  constructor() {
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('/draco/');
    this.dracoLoader.preload();

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    this.textureLoader = new THREE.TextureLoader();

    this.rgbeLoader = new RGBELoader();
    this.rgbeLoader.setDataType(THREE.HalfFloatType);
  }

  public async loadAll(
    renderer: THREE.WebGLRenderer,
    onProgress?: (progress: number) => void
  ): Promise<void> {
    const totalItems = 18;
    let completed = 0;

    const bumpProgress = () => {
      completed++;
      this.loadProgress = Math.round((completed / totalItems) * 100);
      onProgress?.(this.loadProgress);
    };

    const loadTex = async (
      url: string,
      colorSpace: THREE.ColorSpace,
      wrap: THREE.Wrapping
    ): Promise<THREE.Texture | null> => {
      try {
        const tex = await this.textureLoader.loadAsync(url);
        if (this.disposed) {
          tex.dispose();
          return null;
        }
        tex.colorSpace = colorSpace;
        tex.wrapS = wrap;
        tex.wrapT = wrap;
        tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        tex.needsUpdate = true;
        renderer.initTexture(tex);
        return tex;
      } catch {
        return null;
      } finally {
        bumpProgress();
      }
    };

    const loadGlb = async (url: string): Promise<THREE.Group | null> => {
      try {
        const gltf: GLTF = await this.gltfLoader.loadAsync(url);
        if (this.disposed) {
          disposeObjectSubtree(gltf.scene);
          return null;
        }
        return gltf.scene;
      } catch {
        return null;
      } finally {
        bumpProgress();
      }
    };

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const loadEnv = async (
      primaryUrl: string,
      fallbackUrl: string
    ): Promise<THREE.Texture | null> => {
      try {
        let hdr: THREE.DataTexture | null = null;
        try {
          hdr = await this.rgbeLoader.loadAsync(primaryUrl);
        } catch {
          hdr = await this.rgbeLoader.loadAsync(fallbackUrl);
        }
        if (this.disposed) {
          hdr?.dispose();
          return null;
        }
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        const rt = pmrem.fromEquirectangular(hdr);
        hdr.dispose();
        this.envTargets.push(rt);
        return rt.texture;
      } catch {
        if (this.disposed) return null;
        try {
          const roomEnv = new RoomEnvironment();
          const rt = pmrem.fromScene(roomEnv, 0.04);
          roomEnv.dispose();
          this.envTargets.push(rt);
          return rt.texture;
        } catch {
          return null;
        }
      } finally {
        bumpProgress();
      }
    };

    let frost: THREE.Texture | null = null;
    let frostNormal: THREE.Texture | null = null;
    let matcapEmerald: THREE.Texture | null = null;
    let matcapChrome: THREE.Texture | null = null;
    let noiseFbmLut: THREE.Texture | null = null;
    let worldCitadelBaseline: THREE.Texture | null = null;
    let citadelContactShadow: THREE.Texture | null = null;
    let loaderHandMonolith: THREE.Group | null = null;
    let glassShards: THREE.Group | null = null;
    let shatterShards: THREE.Group | null = null;
    let portalTunnel: THREE.Group | null = null;
    let citadelIsland: THREE.Group | null = null;
    let citadelLivingProps: THREE.Group | null = null;
    let citadelSubmergedHand: THREE.Group | null = null;
    let citadelVinylUnderworld: THREE.Group | null = null;
    let warehouseEnv: THREE.Texture | null = null;
    let studioEnv: THREE.Texture | null = null;
    let dawnEnv: THREE.Texture | null = null;

    try {
      [
        frost,
        frostNormal,
        matcapEmerald,
        matcapChrome,
        noiseFbmLut,
        worldCitadelBaseline,
        citadelContactShadow,
        loaderHandMonolith,
        glassShards,
        shatterShards,
        portalTunnel,
        citadelIsland,
        citadelLivingProps,
        citadelSubmergedHand,
        citadelVinylUnderworld,
        warehouseEnv,
        studioEnv,
        dawnEnv,
      ] = await Promise.all([
        loadTex('/assets/textures/frost.webp', THREE.SRGBColorSpace, THREE.MirroredRepeatWrapping),
        loadTex('/assets/textures/frost_normal.webp', THREE.NoColorSpace, THREE.MirroredRepeatWrapping),
        loadTex(
          '/assets/textures/matcap_emerald_obsidian.webp',
          THREE.SRGBColorSpace,
          THREE.ClampToEdgeWrapping
        ),
        loadTex(
          '/assets/textures/matcap_liquid_chrome.webp',
          THREE.SRGBColorSpace,
          THREE.ClampToEdgeWrapping
        ),
        loadTex('/assets/textures/noise_fbm_lut.png', THREE.NoColorSpace, THREE.RepeatWrapping),
        loadTex(
          '/assets/textures/world_citadel_baseline.webp',
          THREE.SRGBColorSpace,
          THREE.ClampToEdgeWrapping
        ),
        loadTex(
          '/assets/textures/citadel_contact_shadow.webp',
          THREE.SRGBColorSpace,
          THREE.ClampToEdgeWrapping
        ),
        loadGlb('/assets/models/loader_hand_monolith.glb'),
        loadGlb('/assets/models/glass_shards.glb'),
        loadGlb('/assets/models/shatter_shards.glb'),
        loadGlb('/assets/models/portal_tunnel.glb'),
        loadGlb('/assets/models/citadel_island.glb'),
        loadGlb('/assets/models/citadel_living_props.glb'),
        loadGlb('/assets/models/citadel_submerged_hand.glb'),
        loadGlb('/assets/models/citadel_vinyl_underworld.glb'),
        loadEnv('/assets/hdr/empty_warehouse_01_1k.hdr', '/assets/hdr/empty_warehouse_01_2k.hdr'),
        loadEnv('/assets/hdr/brown_photostudio_02_1k.hdr', '/assets/hdr/brown_photostudio_02_2k.hdr'),
        loadEnv('/assets/hdr/kiara_1_dawn_1k.hdr', '/assets/hdr/kiara_1_dawn_2k.hdr'),
      ]);
    } finally {
      pmrem.dispose();
      renderer.setRenderTarget(null);
    }

    if (this.disposed) return;

    this.textures.frost = frost;
    this.textures.frostNormal = frostNormal;
    this.textures.matcapEmerald = matcapEmerald;
    this.textures.matcapChrome = matcapChrome;
    this.textures.noiseFbmLut = noiseFbmLut;
    this.textures.worldCitadelBaseline = worldCitadelBaseline;
    this.textures.citadelContactShadow = citadelContactShadow;

    this.envMaps.warehouse = warehouseEnv;
    this.envMaps.studio = studioEnv;
    this.envMaps.dawn = dawnEnv;

    this.models.loaderHandMonolith = loaderHandMonolith;
    this.models.glassShards = glassShards;
    this.models.shatterShards = shatterShards;
    this.models.portalTunnel = portalTunnel;
    this.models.citadelIsland = citadelIsland;
    this.models.citadelLivingProps = citadelLivingProps;
    this.models.citadelSubmergedHand = citadelSubmergedHand;
    this.models.citadelVinylUnderworld = citadelVinylUnderworld;

    this.loadProgress = 100;
    this.ready = true;
    onProgress?.(100);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    const texList = Object.values(this.textures) as Array<THREE.Texture | null>;
    for (const tex of texList) {
      tex?.dispose();
    }

    for (const rt of this.envTargets) {
      rt.dispose();
    }
    this.envTargets.length = 0;

    const modelList = Object.values(this.models) as Array<THREE.Group | null>;
    for (const model of modelList) {
      if (model) disposeObjectSubtree(model);
    }

    this.dracoLoader.dispose();
  }
}
