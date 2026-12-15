# Rule 06 — SIGNAL // ZERO V6 God-Tier Contract

All agents and subagents working on branch `v6-living-citadel` MUST obey this contract without deviation.

## 1. Baseline & Branch Discipline
- **Sole Baseline:** V5 `main` (`d69008f`). Never re-introduce pre-V5 busts, dead drawers, or `#10E080` neon green.
- **Visual Unity:** Every act (Stages 1–6) shares one dark-architectural material language: obsidian (`#060D0B`), deep crimson (`#3B0714`), brushed basalt stone, warm bone-ivory (`#F3EFE6`), mineral emerald (`#1FB885`), and molten amber (`#E8832A`).
- **Default Citadel Atmosphere:** Default `skyMode` to `'twilight'` so the Citadel opens with dramatic contrast, glowing mineral-emerald architecture, and visible submerged colossus silhouette. Keep the 4-mode manual `SkyDial` (`Dawn`, `Day`, `Golden`, `Twilight`).

## 2. Explicitly Forbidden Scope (Do NOT Build)
- **NO PartyKit / WebSocket multiplayer.**
- **NO automatic local-time / solar-elevation sky overrides.**
- **NO skimming-stone mini-game or WASD free-fly drone camera.**
- **NO UniLens pavilion** (remove UniLens from Citadel meshes, labels, and project cycle; replace the 6th slot with the `SIGNAL // ZERO` meta shrine).

## 3. Hard Performance & Quality Guardrails (RTX 3050 & Galaxy S24)
- **Zero React `setState` per frame:** Mutate Three.js refs/uniforms directly inside `SignalZeroEngine.ts` / stage tick loops.
- **Pre-compile Shaders:** Call `renderer.compile()` during `LoaderOverlay` so scroll transitions never hitch.
- **Adaptive Tiers (`AdaptiveQuality.ts`):**
  - **Tier 0 (Mobile / `dpr <= 1.0`):** Use existing fast FBO blend instead of stencil portal, cap embers at `800`, cap ocean ripples at `4`, disable dynamic shadow map (rely on baked `uv1` AO + contact shadow).
  - **Tier 1 (RTX 3050 / Desktop `dpr 1.25–1.5`):** Full stencil portal (`stencil: true`), 2,500 embers, 8-slot Voronoi ocean ripples, X-ray lens, spatial HRTF audio, 1024×1024 PCFSoft shadows.
- **Mandatory Visual QA Gate:** Every Phase MUST end by running `npm run build` + `npm run audit:capture` (or Playwright verification), visually inspecting the generated Desktop (`1920x1080`), Tablet (`1024x768`), and Mobile S24 (`360x780`) screenshots, and fixing any clipping, contrast, or framing bug before reporting complete.
