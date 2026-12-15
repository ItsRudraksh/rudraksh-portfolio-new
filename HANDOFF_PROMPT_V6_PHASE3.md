# SIGNAL // ZERO V6 — PHASE 3: "RK" Hand-Signed Finale, Spatial HRTF Audio, Engine Terminal & Final QA

You are executing **Phase 3 of 3 (Final Polish & Ship Gate)** for **SIGNAL // ZERO V6** on branch `v6-living-citadel`. Phases 1 and 2 must already be committed and visually green.

### Mandatory Pre-Read
1. Read `.agents/rules/06-v6-god-tier-contract.md`.
2. Audit `app/src/audio/AudioEngine.ts`, `app/src/components/hud/LoaderOverlay.tsx`, `app/src/components/hud/HudTopBar.tsx`, and Stage 6 (`0.90–1.00`).

### Phase 3 Objectives (Spawn `webgl-shader-engineer`, `hud-ui-engineer`, `qa-perf-auditor` in parallel)

1. **Stage 6 `"RK"` Hand-Signed Laser Finale (`Stage5CitadelWorld.ts` / `Stage6Finale.ts` + `HandRigController.ts`):**
   - Replace the passive Stage 6 bottom-left card with a true climax: as `t` enters `0.90–1.00`, the camera smoothly frames an **architectural dark-obsidian & frosted-glass Contact Box** beside the glowing Twilight Citadel.
   - The 17-bone Hand enters from the right edge in a `SIGN_INDEX` pose (index finger extended, other fingers curled), **physically traces a glowing molten-emerald `"RK"` monogram** along a smooth 3D/2D Catmull-Rom spline right inside the CTA glass box (emitting crisp spark particles + subtle laser etch sound), then rests elegantly beside Rudraksh's email (`rudrakshkapoor2004@gmail.com`), GitHub, LinkedIn, and X (`@rudraksh_kapoor`).
   - Add a subtle `"Replay Sign-Off"` button inside the card so visitors can watch the hand sign `"RK"` again on demand.

2. **AAA Procedural Audio & Spatial 3D HRTF (`AudioEngine.ts` + `LoaderOverlay.tsx`):**
   - **Loader Audio Unlock UX:** Once `loadProgress === 100`, present a sleek, minimal split pill in `LoaderOverlay.tsx`: **`Enter with Sound`** (primary, mineral emerald) and **`Enter Muted`** (ghost), with instant scroll-to-enter fallback so visitors actually hear the soundscape.
   - **Friction & Breach Foley:**
     - Stage 1 Frost: high-Q bandpass (`3800–6200 Hz`) crystalline ice-etch hiss + low glass-groan (`95 Hz`) tied to pointer speed.
     - Stage Breaches (`0.16`, `0.36`, `0.54`, `0.68`): punchy one-shot **808 sub-bass drop (`110 Hz → 28 Hz`, 380ms) + 6 micro-delayed high-passed glass-tinkle grains**.
     - Stage 3 Forge: sparse Poisson-distributed 4ms ember crackle pops proportional to `burnProgress`.
   - **Spatial 3D `PannerNode`s (`panningModel: 'HRTF'`) in the Citadel:** Sync `AudioListener` to the Citadel camera matrix and attach subtle spatial motifs to `VinylDeck`, `Cadence`, `Voxa`, and the shoreline, all harmonically locked to **C minor (Acts I–IV) → Cmaj9 resolution (Act V)** with a procedurally generated stereo impulse-response reverb (0 KB audio downloads).
   - **Mobile Haptics:** Progressive `navigator.vibrate([8])` on pavilion clicks, `[18, 24, 10]` on stage breaches, and `[4]` on Cadence keypresses.

3. **Senior-Engineer Catnip: `~` / `Cmd+K` Engine Terminal + `Shift+D` GPU Telemetry Drawer:**
   - **Diegetic `SIGNAL // ZERO` Shell (`EngineTerminal.tsx`):** Toggled via `` ` ``, `Cmd+K`, or a tiny `>_` icon in `HudTopBar.tsx`. Supports live commands that mutate the running WebGL engine:
     - `xray` / `wireframe` — toggles Citadel wireframe/AO X-ray overlay
     - `sky dawn|day|golden|twilight` — morphs Citadel lighting immediately
     - `hand press|clench|reach|middle|sign` — poses `HandRigController` on demand
     - `goto vinyldeck|cadence|sketchsql|kinema|voxa|meta|spire|finale` — jumps camera directly
     - `bench` — runs a 4-second live camera orbit benchmark reporting avg FPS, 1% low, draw calls, and triangles
     - `cat resume.md` / `whoami` / `help` / `clear`
   - **Live GPU X-Ray Telemetry Drawer (`Shift+D`):** Compact 220px translucent panel showing live frame-time sparkline, `renderer.info.render.calls`, triangle count, active DPR tier, and active 17-bone Hand pose state.
   - **Deep Links:** Sync URL hash (`#vinyldeck`, `#cadence`, `#sketchsql`, `#kinema`, `#voxa`, `#spire`) via `history.replaceState` so Rudraksh can share direct links to any project shrine.

4. **Final Performance & Responsive Sweep (`AdaptiveQuality.ts`):**
   - Verify `renderer.compile()` pre-warms all new V6 shaders during `LoaderOverlay` (zero mid-scroll stutter).
   - Confirm Desktop (`1920x1080`) holds `>= 55–60 fps`, Tablet (`1024x768`) holds `60 fps`, and Galaxy S24 (`360x780`) has zero overlapping HUD elements, zero horizontal clipping, and clean touch targets on all 6 shrines.

### Phase 3 Final Ship Gate (Mandatory)
1. Run `npx tsc --noEmit` and `npm run build` inside `app/` (verify 0 errors, clean bundle size).
2. Run `npm run audit:capture` to produce the complete 3-device full-scroll video + screenshot bundle (`%USERPROFILE%\Downloads\signal-zero-v5-audit-bundle.zip`).
3. Visually inspect EVERY generated screenshot across Desktop, Tablet, and Galaxy S24—especially Stage 1 hand-tracking, Stage 2 refraction, Stage 3 zero-collision copy, Stage 4→5 stencil portal, Stage 5 Twilight Dark Citadel + Submerged Hand, VinylDeck flip, Cadence keyboard, SketchSQL chamber, Kinema globe, 6th meta shrine, and Stage 6 `"RK"` laser sign-off.
4. Commit cleanly to `v6-living-citadel`: `git commit -am "v6 phase 3: rk laser finale, spatial hrtf audio, engine terminal, final 3-device qa"`.
