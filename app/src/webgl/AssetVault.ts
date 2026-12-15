import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

export interface VaultTextures {
  frost: THREE.Texture | null;
  frostNormal: THREE.Texture | null;
  matcapEmerald: THREE.Texture | null;
  matcapChrome: THREE.Texture | null;
  noiseFbmLut: THREE.Texture | null;
  worldCitadelBaseline: THREE.Texture | null;
}

export interface VaultModels {
  loaderHandMonolith: THREE.Group | null;
  glassShards: THREE.Group | null;
  shatterShards: THREE.Group | null;
  portalTunnel: THREE.Group | null;
  citadelIsland: THREE.Group | null;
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
 * Coordinates Draco GLB + WebP/PNG texture loading with GPU pre-upload (`renderer.initTexture`)
 * and deterministic progress reporting (0..100).
 */
export class AssetVault {
  public readonly textures: VaultTextures = {
    frost: null,
    frostNormal: null,
    matcapEmerald: null,
    matcapChrome: null,
    noiseFbmLut: null,
    worldCitadelBaseline: null,
  };

  public readonly models: VaultModels = {
    loaderHandMonolith: null,
    glassShards: null,
    shatterShards: null,
    portalTunnel: null,
    citadelIsland: null,
  };

  public loadProgress = 0;
  public ready = false;

  private readonly dracoLoader: DRACOLoader;
  private readonly gltfLoader: GLTFLoader;
  private readonly textureLoader: THREE.TextureLoader;
  private disposed = false;

  constructor() {
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('/draco/');
    this.dracoLoader.preload();

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    this.textureLoader = new THREE.TextureLoader();
  }

  public async loadAll(
    renderer: THREE.WebGLRenderer,
    onProgress?: (progress: number) => void
  ): Promise<void> {
    const totalItems = 11;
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

    const [
      frost,
      frostNormal,
      matcapEmerald,
      matcapChrome,
      noiseFbmLut,
      worldCitadelBaseline,
      loaderHandMonolith,
      glassShards,
      shatterShards,
      portalTunnel,
      citadelIsland,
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
      loadGlb('/assets/models/loader_hand_monolith.glb'),
      loadGlb('/assets/models/glass_shards.glb'),
      loadGlb('/assets/models/shatter_shards.glb'),
      loadGlb('/assets/models/portal_tunnel.glb'),
      loadGlb('/assets/models/citadel_island.glb'),
    ]);

    if (this.disposed) return;

    this.textures.frost = frost;
    this.textures.frostNormal = frostNormal;
    this.textures.matcapEmerald = matcapEmerald;
    this.textures.matcapChrome = matcapChrome;
    this.textures.noiseFbmLut = noiseFbmLut;
    this.textures.worldCitadelBaseline = worldCitadelBaseline;

    this.models.loaderHandMonolith = loaderHandMonolith;
    this.models.glassShards = glassShards;
    this.models.shatterShards = shatterShards;
    this.models.portalTunnel = portalTunnel;
    this.models.citadelIsland = citadelIsland;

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

    const modelList = Object.values(this.models) as Array<THREE.Group | null>;
    for (const model of modelList) {
      if (model) disposeObjectSubtree(model);
    }

    this.dracoLoader.dispose();
  }
}
