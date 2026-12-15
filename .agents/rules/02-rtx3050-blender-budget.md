---
trigger: model_decision
description: Apply whenever running Blender scripts, generating 3D meshes, baking textures, or encoding video with FFmpeg on the local RTX 3050 4GB VRAM laptop.
---

# RTX 3050 4GB VRAM & Ryzen 5 5600H Asset Budget

- **VRAM Ceiling**: Never exceed **3.2 GB VRAM** during Blender Cycles bakes or renders (4GB physical GDDR6 minus Windows DWM overhead).
- **Blender Cycles Settings**: `device = 'GPU'`, `compute_device_type = 'OPTIX'` (fallback `'CUDA'`), `use_adaptive_sampling = True`, `samples = 64` (preview) / `128` (bake), `max_bounces = 4`, `tile_size = 512`, `use_denoising = True` (`OPENIMAGEDENOISE`).
- **Mesh Polycount Ceilings**:
  - `loader_hand_monolith.glb`: <= 18,000 tris
  - `glass_shards.glb`: <= 6,000 tris
  - `shatter_shards.glb`: <= 12,000 tris (instanced or batched)
  - `portal_tunnel.glb`: <= 10,000 tris
  - `citadel_island.glb`: <= 45,000 tris total across all 6 landmarks + terrain
- **FFmpeg Hardware Acceleration**: Prefer `-c:v h264_nvenc -preset p5 -cq 22` on RTX 3050; fall back gracefully to `libx264` if NVENC is unavailable.
