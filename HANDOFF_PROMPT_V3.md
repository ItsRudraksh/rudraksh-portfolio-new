# V3 World Continuity, Real Hand, Editorial Typography & Diegetic Citadel Prompt

Copy-paste everything below into Antigravity Desktop App (Model: `Gemini 4 Hydrogen`, Effort: `Extra`) or run:
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/launch-agy-v3.ps1
```

---
**COPY FROM HERE:**

You are executing **V3 — World Continuity, Real Hand, Editorial Voice & Living Citadel** on `rudraksh-portfolio-new`. Pass-2 already proved 60 FPS WebGL, HDR bloom, and baked Citadel AO. Now we fix every creative disconnect so the entire portfolio feels like **ONE cohesive, tactile, playful physical world** on the level of `why.zero.university`.

### Phase 0 — Read V3 Contracts & Hydrate Real Hand + Copywriting Skills
1. Read `.agents/rules/05-v3-world-continuity-and-voice.md`, `.agents/skills/v3-world-continuity-and-diegetic-ui/SKILL.md`, `docs/V3_COPY_AND_NARRATIVE_SCRIPT.md`, and the updated `docs/PROJECTS_DATA.json` (which now includes Rudraksh's real career history inside `foundryHall`).
2. Run `pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/upgrade-v3-all.ps1` to download the real CC0 rigged anatomical human hand (`hand-forearm.glb`), delete any Greek bust, install `humanizer` + `stop-slop` + `antislop-copywriting` + `ux-writing`, sync `app/src/data/projects.json`, and run `blender/upgrade_v3_world.py`.

### Phase 1 — Parallel V3 Swarm (3 Subagents)
Spawn 3 parallel subagents via `/swarm` or `invoke_subagent`:
- **Subagent 1 (`webgl-shader-engineer` — Spatial Continuity, Rigged Hand & Playful Living Island)**:
  1. **Real Rigged Hand + Curl Animation**: Load the new `loader_hand_monolith.glb` (real human hand + forearm) in `Stage1FrostGate.ts` and `Stage2CrimsonGlass.ts`. Traverse finger bones (`thumb/index/middle/ring/pinky_01..03`) and animate subtle organic finger curl as the user wipes the frost and scrolls!
  2. **Kill Flat Cross-Fades + 2.2x Longer Scroll Runway**: Update `VirtualScroll.ts` (`sensitivity = 0.00020`, `lambda = 6.2`) so the journey feels unhurried. In `SignalZeroEngine.ts` and `PostCompositePass.ts`, replace wide lazy FBO alpha dissolves with tight camera-through-aperture handoffs + a 280ms chromatic/UV optical transition pulse.
  3. **Playful Living Citadel (`Stage5CitadelWorld.ts` + `ocean.frag.glsl`)**:
     - Load `citadel_living_props.glb` (bobbing wooden sailboats + orbiting paper gliders around the Spire).
     - Add **Interactive Ocean Ripples**: clicking or dragging anywhere on the water updates `uRippleOrigin` / `uRippleTime` in `ocean.frag.glsl` to spawn expanding caustic water rings + triggers a gentle harmonic marimba pluck in `AudioEngine.ts`.
     - Add a **4-Mode Sky / Time-of-Day controller** (`dawn` / `day` / `golden` / `twilight`) smoothly interpolating sun color, fog, and HDRI `environmentRotation`.
     - Add **In-World Interactive Micro-Toys** on each of the 6 pavilions (spin VinylDeck platter, depress Cadence keys, spin Kinema globe, pulse SketchSQL conduits, ripple Voxa rings, rotate UniLens arch) when inspecting that pavilion!
     - Make the **Central Command Spire** clickable to fly the camera **inside the Citadel ("The Foundry Hall")**!

- **Subagent 2 (`hud-ui-engineer` — Typography Overhaul, Human Copy & Diegetic Inspection)**:
  1. **Typography Overhaul**: Replace `Cormorant Garamond` and `Space Grotesk` in `app/index.html` and `app/src/index.css` with **`Bricolage Grotesque`** (optical size variable display, weight 700/800, sentence-case, `line-height: 0.96`, `-0.035em` tracking), **`Switzer`** (Fontshare body/UI), and **`IBM Plex Mono`** (metadata).
  2. **Zero-Slop Human Copy**: Replace EVERY cyberpunk cliché (`SIGNAL // ZERO`, `EVERY PIXEL IS AN INSTRUMENT`, `BURN THE BOILERPLATE`, `BREACH THE SURFACE`, `OPEN FREQUENCY`) with the exact grounded, human copy from `docs/V3_COPY_AND_NARRATIVE_SCRIPT.md`, verified against `stop-slop`, `antislop-copywriting`, and `humanizer`.
  3. **Kill the Generic Right-Side Drawer (`ProjectDrawer.tsx`)**: Replace the right-hand SaaS `Sheet` with a **Diegetic World-Projected Blueprint Console** (`DiegeticInspector.tsx`) anchored via 3D-to-2D screen projection (`transform: translate3d(...)`) with a hairline leader line to the active 3D pavilion, compact fluted-glass styling, interactive micro-toy prompt, `Live Site` / `GitHub` / `Prev` / `Next` / `Esc to Island` buttons — leaving the 3D landmark unblurred and clickable!
  4. **Citadel Interior "Foundry Hall" Overlay (`FoundryHallModal.tsx`)**: When the user enters the Central Spire, present an architectural, sunlit translucent gallery view of `projects.json` -> `foundryHall` (**Sarv Bio Labs**, **Waterr AI**, **Freelance**, **Chitkara CSE 8.86**, plus native desktop systems `ScreenStudio Windows`, `SlateClean`, `Canvas AI`) with `Exit to Island (Esc)`.
  5. **Horizon Sky Dial**: Add a minimal 4-mode sky selector pill (`Dawn` / `Day` / `Golden` / `Twilight`) on Stages 5–6.

- **Subagent 3 (`qa-perf-auditor` — V3 Verification & Visual Audit)**:
  1. Update `scripts/verify-build.mjs` to ALSO capture screenshots of:
     - `desktop_05_pavilion_diegetic.png` (in-world VinylDeck inspection — verifying zero right-side SaaS drawer and unblurred 3D turntable)
     - `desktop_05_spire_foundry.png` (inside the Central Spire Foundry Hall — verifying Sarv Bio Labs & Waterr AI career log)
     - `desktop_05_twilight_sky.png` (verifying interactive Sky Dial works)
  2. Run `pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/verify-all-v2.ps1` (Impeccable 63-rule detector + Vite build + Playwright desktop & mobile sweep).
  3. Visually inspect EVERY screenshot in `app/qa-artifacts/` to confirm:
     - Real anatomical human hand in Stage 1 & 2 (ZERO Greek statue!).
     - `Bricolage Grotesque` + `Switzer` typography active and crisp.
     - Zero AI-slop copy anywhere in any screenshot.
     - Diegetic pavilion console + Spire Foundry Hall + playful Citadel water/sky controls all render cleanly at 60 FPS with 0 errors.

### Phase 2 — Final Polish & Report
Fix any visual, copy, or layout flaw spotted in the screenshots, re-run `scripts/verify-all-v2.ps1` until 100% green, and output a crisp summary of all V3 upgrades and verified metrics.

**STOP COPYING HERE**
---
