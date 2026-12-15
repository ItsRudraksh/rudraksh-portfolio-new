# SIGNAL // ZERO V6 — Hydrogen Local Execution Pack

Layered cleanly on top of **V5 `main` (`d69008f`)**. Designed for local execution on **Windows 11 + NVIDIA RTX 3050 + Blender 5.1 + Google Antigravity (`agy` CLI / Gemini 4 Hydrogen)** with real hardware-WebGL2 visual QA after every Phase.

## Quick Start (PowerShell 7 on Windows 11)

Unzip this pack directly into your `rudraksh-portfolio-new` repo root, then run:

```powershell
# 1. Create clean v6-living-citadel branch off V5 main, run Blender 5.1 Citadel upgrade, check agy auth
pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\prepare-v6-workspace.ps1

# 2. Run Phase 1 (V5 Bug Fixes + Hand Mastery + Cyborg X-Ray + Stencil Portal + Dark Citadel)
pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\launch-agy-v6.ps1 -Phase 1

# 3. Inspect Downloads\signal-zero-v5-audit-bundle.zip (or app\audit-output), then run Phase 2
pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\launch-agy-v6.ps1 -Phase 2

# 4. Run Phase 3 (RK Hand-Signed Finale + Spatial HRTF Audio + Engine Terminal + Final QA)
pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\launch-agy-v6.ps1 -Phase 3
```

### Antigravity Desktop App Alternative
If you prefer the Antigravity Desktop GUI (with `Alt + S` live swarm board & `/usage` monitoring):
1. Run `.\scripts\prepare-v6-workspace.ps1` first.
2. Open the repo in Antigravity Desktop, select **Gemini 4 Hydrogen** (`Effort: High`), and paste `HANDOFF_PROMPT_V6_PHASE1.md` → `PHASE2` → `PHASE3` one phase at a time.

## Locked V6 Scope (Ruthlessly Triaged)
- **Kept (10 Pillars):** V5 frame-bug fixes & Beer-Lambert refraction; cursor-tracking hand + physical frost shatter; liquid-reveal cyborg/wireframe X-ray lens; true non-Euclidean stencil portal (`Stage 4 → 5`); dark-architectural Blender 5.1 Citadel + Submerged Colossus Hand + 8-slot Voronoi lagoon ripples; 5 real playable project shrines (`VinylDeck`, `Cadence`, `SketchSQL`, `Kinema`, `Voxa`); 6th meta shrine (`SIGNAL // ZERO` rigged middle-finger Easter egg); Stage-1 accessible Foundry Hall + Recruiter Express; Stage 6 `"RK"` hand-signed laser finale; Spatial 3D HRTF audio + `~` Engine Terminal + `Shift+D` GPU telemetry.
- **Explicitly Cut:** PartyKit multiplayer, auto-solar weather sync, skimming stones / WASD free-fly, and UniLens pavilion.
