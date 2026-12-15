# SIGNAL // ZERO — Antigravity Workspace Execution Contract

This repository is an **end-to-end autonomous Google Antigravity (`agy` CLI & Desktop App)** production workspace designed for **Gemini 4 Hydrogen** running at **Extra High thinking effort (`--effort xhigh`)** with multi-agent `/swarm` orchestration on **Windows 11 (PowerShell 7.7.0)**.

## Project Identity
- **Concept**: `SIGNAL // ZERO` — a 6-stage, 5-gate Why-Zero–caliber interactive WebGL storytelling portfolio for **Rudraksh Kapoor** (B.E. CSE, Chitkara University; Systems & Creative WebGL Engineer; Ambala, India).
- **Creative Rule**: The visual world and interactive architecture are completely original (`SIGNAL // ZERO`: Obsidian-Emerald Frost -> Crimson Velvet Glass Refraction -> Burning Architectural Blueprints -> Shatter-Portal Tunnel -> Sunlit Isometric Architect's Citadel Island -> Open Frequency Dock). Rudraksh's real GitHub projects (`docs/PROJECTS_DATA.json`) live *inside* the Citadel landmarks as inspectable 3D installations — they do not dictate the site's aesthetic.

## Hard Engineering & Hardware Constraints (Lenovo IdeaPad Gaming 3 15ACH6)
- **OS & Shell**: Windows 11, PowerShell 7.7.0 (`pwsh`). NEVER emit bash-only commands (`export`, `rm -rf`, `&&` chains in older syntax, `/tmp/` paths). Always use PowerShell 7.7.0 scripts in `scripts/`.
- **Zero Interactivity**: Every CLI command MUST be 100% non-interactive (`npx -y`, `shadcn@latest add ... --yes --overwrite`, `CI=true`, `-Force`). Never pause for prompts.
- **GPU & VRAM Guardrail**: Local dev/render GPU is **NVIDIA RTX 3050 Laptop (4GB GDDR6 VRAM, 85W TGP, CUDA/OptiX/NVENC)** + **AMD Ryzen 5 5600H (6C/12T)** + **16GB DDR4-3200** + **120Hz FHD IPS display**.
  - Blender Cycles MUST use `OPTIX` (fallback `CUDA`), tile size `512`, denoiser `OPENIMAGEDENOISE`, max bounce `4`, and texture cap `2048px` to stay strictly under 3.2 GB VRAM.
  - FFmpeg encoding MUST use `-c:v h264_nvenc -preset p5` (fallback `libx264`) for video/preview captures.
  - WebGL runtime MUST maintain **>= 60 FPS** (targeting 120Hz smoothness on desktop) via `AdaptiveQuality.ts` (dynamic DPR 1.0–2.0, KTX2 ETC1S + Draco compression, early `discard` in fragment shaders, and `texSubImage2D` chunked texture uploads).

## Multi-Agent Orchestration Protocol
When executing `HANDOFF_PROMPT.md`, the lead agent MUST operate as **Director-Orchestrator** and delegate parallel workstreams via `/swarm` or `invoke_subagent` using `.agents/agents/`:
1. `director-architect` — Owns `docs/CONCEPT_AND_STORYBOARD.md`, scene timeline math (`[0.0 .. 1.0]` scroll progress), and integration sign-off.
2. `blender-asset-smith` — Executes headless Blender (`blender/generate_all_assets.py`), Draco/KTX2 compression (`gltf-transform`, `toktx`), and verifies polycount/VRAM budgets.
3. `webgl-shader-engineer` — Builds Three.js single-canvas pipeline, FBO ping-pong frost trail, chromatic glass refraction, FBM blueprint burn, portal shatter transition, and isometric Citadel raycasting.
4. `hud-ui-engineer` — Installs verified React Bits, Aceternity UI, Magic UI, and shadcn/ui components via `scripts/install-ui-components.ps1`, wires glassmorphism HUD, project drawer, and Web Audio synthesizer.
5. `qa-perf-auditor` — Runs `scripts/verify-all.ps1` + `scripts/verify-build.mjs` (Playwright desktop 1920x1080 & mobile 390x844 screenshots, computed style checks, zero console/WebGL errors, wire payload <= 18 MB, >= 58 FPS) and blocks completion until every gate passes.
