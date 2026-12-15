---
name: signal-zero-v2-refinement
description: Pass-2 Awwwards SOTM visual refinement playbook for SIGNAL // ZERO: pmndrs/postprocessing HDR bloom, PMREM HDRI lighting, mipmapped FBO refraction, GPU instanced embers, Blender 5.1 OptiX AO baking, and frameless editorial HUD.
disable-slash-command: false
---

# SIGNAL // ZERO — Pass-2 Visual Refinement Skill

## 1. Selective HDR Bloom Pipeline (`pmndrs/postprocessing`)
Replace the raw single-pass composite with `pmndrs/postprocessing`:
```ts
import {
  EffectComposer, RenderPass, EffectPass,
  BloomEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect, NoiseEffect
} from 'postprocessing';

renderer.toneMapping = THREE.NoToneMapping;
const composer = new EffectComposer(renderer, {
  frameBufferType: THREE.HalfFloatType,
  multisampling: Math.min(4, renderer.capabilities.maxSamples),
});
composer.addPass(new RenderPass(activeScene, activeCamera));
composer.addPass(new EffectPass(
  activeCamera,
  new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.0, luminanceSmoothing: 0.18, intensity: 0.65 }),
  new VignetteEffect({ darkness: 0.42, offset: 0.35 }),
  new NoiseEffect({ premultiply: true }),
  new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })
));
```
Mark emissive materials (`toneMapped: false`, `emissiveIntensity: 2.2`) so only `#10E080` emerald rims, `#FF5A1F` ember frontiers, and portal light shafts bloom.

## 2. PMREM HDRI Environment Lighting
Load Poly Haven 2K `.hdr` files from `/assets/hdr/` (`empty_warehouse_01_2k.hdr`, `brown_photostudio_02_2k.hdr`, `kiara_1_dawn_2k.hdr`) using `RGBELoader` (Three.js r173–r179) or `HDRLoader` (r180+):
- Set `env.mapping = THREE.EquirectangularReflectionMapping;`
- Assign `scene.environment = env;` and animate `scene.environmentIntensity` + `scene.environmentRotation.y` across scroll progress.

## 3. Stage-Specific Shader Upgrades
- **Stage 1 Frost**: Lower `iceBase` luma to deep obsidian-slate (`vec3(0.04, 0.09, 0.11)` -> `vec3(0.16, 0.28, 0.30)`) so the `#10E080` melted ring and backlit sculpture pop with high-contrast drama instead of milky fog.
- **Stage 2 Crimson Refraction**: Render backdrop into half-res mipmapped `WebGLRenderTarget` (`generateMipmaps: true`, `minFilter: LinearMipmapLinearFilter`, `HalfFloatType`) and use `textureLod(tScene, uv + refr * thickness, roughness * 4.0)` with 3-channel Cauchy RGB dispersion and Fresnel rim.
- **Stage 3 Blueprint Burn**: Generate 6 distinct canvas textures (one per project in `projects.json` + Render Graph) so no two plates repeat. Replace point sprites with `InstancedBufferGeometry` (2,500 GPU-driven ember sparks, 1 draw call, `AdditiveBlending`).
- **Stage 4 Portal Breach**: Dark metallic obsidian ribs (`metalness: 0.9`, `roughness: 0.14`) + flying `shatter_shards.glb` debris + smooth HDR exposure bloom ramp (no flat green wireframe octagon).
- **Stage 5 & 6 Citadel**: Lower `hemiLight` (`0.55`), pair with `kiara_1_dawn_2k.hdr` IBL, enable baked `aoMap` (`uv1`, `aoMapIntensity: 1.35`), add grounded `MultiplyBlending` contact-shadow plane (`citadel_contact_shadow.webp`), and smoothly shift `sunLight` (`#FFF6E5` -> `#FFB060`) + fog (`#DCECF5` -> `#F2D5B8`) across `t = 0.92 -> 1.00`.
