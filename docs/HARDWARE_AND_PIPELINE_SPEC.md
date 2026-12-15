# Hardware & Local Tooling Spec (Lenovo IdeaPad Gaming 3 15ACH6 — 82K2)

## Exact Local System Profile
- **CPU**: AMD Ryzen 5 5600H (6 Cores / 12 Threads, 3.3–4.2 GHz, Zen 3) — set parallel build workers (`UV_CONCURRENT_DOWNLOADS=6`, Node build parallelism, Blender CPU threads auto).
- **Discrete GPU**: NVIDIA GeForce RTX 3050 Laptop GPU (**4GB GDDR6 VRAM**, 85W TGP, CUDA + OptiX + NVENC).
- **Integrated GPU**: AMD Radeon Vega 7 (Windows may default browser to Vega 7 unless High Performance GPU is selected; `AdaptiveQuality.ts` handles both seamlessly).
- **RAM**: 16GB DDR4-3200 dual-channel (keep Node `NODE_OPTIONS=--max-old-space-size=6144` safe).
- **Display**: 15.6" FHD 1920x1080 IPS, **120Hz**, FreeSync — never hardcode `dt = 1/60`; always compute real `deltaTime` clamped to `0.05s`.
- **OS & Shell**: Windows 11 + **PowerShell 7.7.0 (`pwsh`)**.

## Local Pre-Installed Tools Exploited by Scripts
- `node` / `npm` / `npx` (Vite, Three.js, React, shadcn CLI v4, Playwright, `@gltf-transform/cli`)
- `uv` / `python` (fast procedural texture/atlas regeneration if needed)
- `blender` (headless `bpy` geometry & bake pipeline with OptiX GPU)
- `ffmpeg` / `ffprobe` (optional showcase reel capture using `h264_nvenc`)
- `agy` (Google Antigravity CLI with `--model gemini-4-hydrogen --effort xhigh --mode auto`)
- Firecrawl MCP & Scrapecreators MCP (configured in `.agents/mcp_config.json`)
