# SIGNAL // ZERO — Antigravity End-to-End Portfolio Pack

Ready-to-run **Google Antigravity (`agy` CLI & Desktop App)** production workspace for **Rudraksh Kapoor**, tuned for **Gemini 4 Hydrogen (`--effort xhigh`)** on **Windows 11 (PowerShell 7.7.0, Ryzen 5 5600H, RTX 3050 4GB VRAM)**.

## Quickstart (3 Steps, Zero Interactivity)
1. Unzip this archive into a clean folder, e.g. `D:\Projects\signal-zero-portfolio`.
2. Open **PowerShell 7.7.0 (`pwsh`)** in that folder and run:
   ```powershell
   pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/setup-win11.ps1
   ```
3. Launch Antigravity with Gemini 4 Hydrogen at Extra High effort:
   ```powershell
   pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/launch-agy.ps1
   ```
   *(Or open the folder in Antigravity Desktop App, select **Gemini 4 Hydrogen — Extra**, and paste `HANDOFF_PROMPT.md`.)*

## What's Inside
- **`.agents/skills/`**: 23 curated, token-budget-safe skills (18 extracted from your Google Drive library + 5 custom-authored production skills for `SIGNAL // ZERO`).
- **`.agents/rules/`**: 4 Antigravity 2026 snake_case YAML frontmatter rules (`always_on`, `glob`, `model_decision`).
- **`.agents/agents/`**: 5 custom multi-agent subagent definitions for `/swarm` execution.
- **`.agents/mcp_config.json`**: Ready template for Firecrawl, Scrapecreators, and Chrome DevTools MCP.
- **`assets/`**: 4 generated 16:9 WebP storyboard keyframes, 2048px Citadel baseline map, procedural frost/normal/FBM noise LUTs, Emerald & Chrome MatCaps, plus cursor & headline sprite sheets with UV JSON maps.
- **`blender/`**: Headless RTX 3050 OptiX `bpy` geometry generator (`generate_all_assets.py`).
- **`docs/`**: Complete Virtual Storyboard, Exact WebGL/Cinematography Terminology Glossary, Design System, Automated QA Gate Checklist, Hardware Pipeline Spec, and your real GitHub `PROJECTS_DATA.json`.
- **`scripts/`**: Non-interactive Windows 11 PowerShell 7.7.0 scripts + Playwright visual/FPS verifier (`verify-build.mjs`).
- **`starter-scaffold/`**: Verified `package.json`, `vite.config.ts`, `components.json` (with `@react-bits`, `@aceternity`, `@magicui` registries), `VirtualScroll.ts`, `AdaptiveQuality.ts`, and core GLSL shaders.
