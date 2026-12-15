# SIGNAL // ZERO — One-Shot Orchestrator Handoff Prompt

Copy-paste everything inside the block below directly into **Google Antigravity Desktop App** (Model: `Gemini 4 Hydrogen`, Effort: `Extra`) or launch via CLI:
```powershell
pwsh -File scripts/launch-agy.ps1
```

---
**COPY FROM HERE:**

You are the Principal Creative Technologist & Multi-Agent Director for **SIGNAL // ZERO**, Rudraksh Kapoor's flagship interactive WebGL portfolio built to **Awwwards Site of the Month (`why.zero.university`)** engineering standards.

Operating Environment: Windows 11, PowerShell 7.7.0 (`pwsh`), AMD Ryzen 5 5600H (6C/12T), NVIDIA RTX 3050 Laptop (4GB VRAM, OptiX/CUDA/NVENC), 16GB RAM, 120Hz FHD display. Every command you run MUST be 100% non-interactive.

### Phase 0 — Workspace Hydration & Preflight (Sequential)
1. Read `AGENTS.md`, `GEMINI.md`, `docs/CONCEPT_AND_STORYBOARD.md`, `docs/DESIGN_SYSTEM.md`, `docs/PROJECTS_DATA.json`, `docs/HARDWARE_AND_PIPELINE_SPEC.md`, and `docs/CHECKLIST_AND_QA_GATE.md`.
2. Run `pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/setup-win11.ps1` to verify Node, uv, Python, FFmpeg, Blender, Playwright, and scaffold the `app/` workspace from `starter-scaffold/`.
3. Run `pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/install-ui-components.ps1` to install all verified `shadcn/ui`, `@react-bits`, `@aceternity`, and `@magicui` components with zero prompts.

### Phase 1 — Parallel Production Swarm (Spawn Subagents via `/swarm` or `invoke_subagent`)
Launch 3 parallel subagents immediately:
- **Subagent 1 (`blender-asset-smith`)**: Run `pwsh -NoProfile -File scripts/build-assets.ps1` to execute headless Blender (`blender/generate_all_assets.py`) on RTX 3050 OptiX (strictly < 3.2 GB VRAM), export `loader_hand_monolith.glb`, `glass_shards.glb`, `shatter_shards.glb`, `portal_tunnel.glb`, and `citadel_island.glb`, compress with Draco + KTX2 ETC1S, and copy baseline textures/sprites from `assets/` into `app/public/assets/`.
- **Subagent 2 (`webgl-shader-engineer`)**: Build the complete single-canvas Three.js WebGL2 engine in `app/src/webgl/`:
  - `Stage1FrostGate`: FBO ping-pong wipe trail + `frost.frag.glsl` + 3D Emerald Obsidian Hand/Monolith with MatCap + Fresnel rim.
  - `Stage2CrimsonGlass`: Deep crimson velvet theatre + 3D refractive chromatic glass shards (`refraction.frag.glsl`, 3-channel RGB IOR dispersion) reacting to pointer parallax + virtual scroll.
  - `Stage3BlueprintBurn`: Floating engineering blueprint planes in obsidian-emerald void + FBM procedural burn shader (`burn.frag.glsl` with glowing `#FF5A1F` ember edge and early `discard`).
  - `Stage4PortalBreach`: Glass shatter explosion (`shatter_shards.glb`) + hyperspace camera dolly through `portal_tunnel.glb` into daylight exposure ramp.
  - `Stage5CitadelWorld`: Sunlit orthographic/isometric Architect's Citadel island (`citadel_island.glb` + `world_citadel_baseline.webp` fallback/ground) with 6 clickable glowing landmarks mapped 1-to-1 to Rudraksh's real projects in `docs/PROJECTS_DATA.json`, smooth camera focus-dolly on click, and subtle ambient cloud/particle drift.
  - Wire `VirtualScroll.ts` (inertia/damping `0.075`, wheel + touch + keyboard), `AdaptiveQuality.ts` (60/120Hz lock), and `AudioEngine.ts` (procedural Web Audio API ice crackle, glass resonance, fire ember hiss, portal whoosh, and ambient citadel pad, gated cleanly behind user gesture with mute toggle).
- **Subagent 3 (`hud-ui-engineer`)**: Build the zero-layout-shift React/Tailwind glassmorphism HUD overlay in `app/src/components/`:
  - Pre-paint loader shell (`SIGNAL // ZERO` progress counter using Magic UI `number-ticker`).
  - Persistent top-left wordmark (`@react-bits/ShinyText-TS-TW`) + top-right Sound Toggle & Stage Scrubber (`@react-bits/GlassSurface-TS-TW`).
  - Bottom floating command dock (`@aceternity/floating-dock` / `@react-bits/Dock-TS-TW`) for instant stage jump & links (GitHub, LinkedIn, X, Email).
  - Interactive Citadel Project Inspection Drawer (`shadcn` Sheet + `@magicui/border-beam` + `@react-bits/SpotlightCard-TS-TW`) displaying each project from `docs/PROJECTS_DATA.json` with live demo link, GitHub repo link, stack badges, and architecture highlights.
  - Custom GPU/canvas reticle cursor synced to `assets/sprites/cursors_atlas.webp` states.

### Phase 2 — Integration, Live Browser QA & Autonomous Fix Loop
1. Integrate all 3 subagent outputs into `app/` and ensure `npm run build` passes with zero TypeScript or Vite errors.
2. Spawn **`qa-perf-auditor`** to execute `pwsh -NoProfile -File scripts/verify-all.ps1` (which starts `vite preview`, runs `scripts/verify-build.mjs` via Playwright across `1920x1080` and `390x844`, captures screenshots of every stage `0.00, 0.20, 0.42, 0.65, 0.88, 1.00`, checks zero console/WebGL errors, checks FPS >= 55, and checks initial payload <= 18 MB).
3. Visually inspect every captured screenshot in `app/qa-artifacts/` using your multimodal vision or `/browser`. If ANY visual defect, shader seam, clipped text, low contrast, missing mesh, or perf regression exists, fix it and re-run `scripts/verify-all.ps1` until ALL 12 checkboxes in `docs/CHECKLIST_AND_QA_GATE.md` are green.
4. Output a concise completion report with screenshot paths, verified FPS/payload metrics, and the exact `pwsh` command to launch locally.

**STOP COPYING HERE**
---
