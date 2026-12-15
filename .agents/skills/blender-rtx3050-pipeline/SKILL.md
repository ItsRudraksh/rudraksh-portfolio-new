---
name: blender-rtx3050-pipeline
description: Headless Blender bpy procedural asset generation and Draco/KTX2 optimization tuned strictly for NVIDIA RTX 3050 Laptop 4GB VRAM on Windows 11.
disable-slash-command: false
---

# Blender RTX 3050 4GB VRAM Headless Pipeline

## Execution Command (PowerShell 7.7.0)
```powershell
blender --background --factory-startup --python blender/generate_all_assets.py -- --out app/public/assets/models
```

## VRAM Safety Protocol (Mandatory on 4GB GDDR6)
1. Enable OptiX (`bpy.context.preferences.addons['cycles'].preferences.compute_device_type = 'OPTIX'`); fall back to `'CUDA'` or `'CPU'` if unavailable.
2. Cap Cycles `tile_size = 512`, `max_bounces = 4`, `samples = 64` for bakes, and `2048x2048` max bake resolution.
3. Call `bpy.ops.wm.read_factory_settings(use_empty=True)` between asset exports so GPU memory is completely released.

## Export & Compression Rules
- Export format: glTF Binary (`.glb`) with `export_yup=True`, `export_apply=True`, `export_normals=True`, `export_texcoords=True`.
- Post-process every `.glb` with `npx -y @gltf-transform/cli optimize <in.glb> <out.glb> --compress draco --texture-compress webp` so every hero mesh lands under **1.5 MB**.
