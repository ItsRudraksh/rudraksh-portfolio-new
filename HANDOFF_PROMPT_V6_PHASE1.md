# SIGNAL // ZERO V6 — PHASE 1: Visual Fixes, Hand Mastery, Cyborg X-Ray, Stencil Portal & Dark Citadel

You are executing **Phase 1 of 3** for **SIGNAL // ZERO V6** on branch `v6-living-citadel` (branched cleanly off V5 `main` `d69008f`).

### Mandatory Pre-Read
1. Read `.agents/rules/06-v6-god-tier-contract.md` and `.agents/rules/01-webgl-shader-perf.md`.
2. Verify `blender/upgrade_v6_citadel.py` has been run so `app/public/assets/models/citadel_island.glb`, `citadel_submerged_hand.glb`, and `citadel_vinyl_underworld.glb` exist (if not, run Blender 5.1 now).

### Phase 1 Objectives (Spawn `webgl-shader-engineer`, `hud-ui-engineer`, `qa-perf-auditor` in parallel)

1. **Eliminate Every V5 Frame Defect (Caught in Full-Scroll Audit):**
   - **Stage 1 → 2 (`0.14–0.18`):** Fix the emerald/crimson shard color clash by smoothly shifting shard albedo/emissive to crimson-obsidian before `0.16`, and widen the `"Most software stops / at the demo."` beat slightly so it reads cleanly on both Desktop and Mobile.
   - **Stage 2 (`Stage2CrimsonGlass.ts` + `refraction.frag.glsl`):** Upgrade the 16 floating hex prisms from flat frosted octagons to **real screen-space Beer-Lambert refractive glass (`η ≈ 2.40`)** with spectral edge dispersion and **cursor-flick spring physics** (moving your cursor fast across a shard bats it aside with angular velocity). Fix Mobile layout so `"Latency breaks trust."` never overlaps the fingertips.
   - **Stage 3 (`Stage3BlueprintBurn.ts`):** Offset the 8 burning plates' Z/XY layout slightly inward so `"Strip away the guesswork."` (top-left) and `"Production ERPs & audits."` (bottom-right) have clean breathing room with **zero text-on-card collision** on Desktop, Tablet, and Mobile. Animate 2–3 blueprint canvases at 15fps (`needsUpdate = true` staggered) so live telemetry pulses as they burn.
   - **Mobile HUD (`HudTopBar.tsx`, `SkyDial.tsx`, `Stage6`):** Fix Mobile SkyDial overlapping `"05 · THE LIVING CITADEL"` and fix `@rudraksh_kapoor` clipping on Stage 6.

2. **Cursor-Tracking Hand Behind the Glass + Physical Frost Shatter (`Stage1FrostGate.ts` + `HandRigController.ts`):**
   - Wire `pointerNdcX/Y` into `HandRigController.ts` during Stage 1 so the 17-bone hand physically tracks behind the frosted pane, pressing palm & index/middle fingertips flush against the user's cursor.
   - If the cursor pauses for `1.2s`, trigger a subtle double-tap animation on the glass spawning radial hairline cracks in `trail.frag.glsl`.
   - When `meltRatio >= 0.85` (or user scrolls past `0.14`), pull back and clench into `CLENCH_FIST`, physically punching through the frost sheet into Stage 2's 42 `shatter_shards.glb` pieces.

3. **Liquid-Reveal Cyborg X-Ray Cursor (`matcapRim.frag.glsl` + `Stage5CitadelWorld.ts`):**
   - Hovering the hand in Stages 1–4 (or holding `Shift` / Right-Click anywhere) activates a **liquid-mercury circular X-Ray lens** (`uLensNdc`, `uLensRadius` uniforms).
   - Inside the lens on the Hand: dissolve obsidian skin into a **glowing procedural cyborg endo-circuit vein layer** (`noise_fbm_lut.png` + crisp circuit lines + mineral emerald `#1FB885` pulse).
   - Inside the lens on the Citadel: dissolve basalt stone into **live emerald barycentric wireframe + baked AO view**.

4. **True Non-Euclidean Stencil Portal (`Stage 4 → 5`, `SignalZeroEngine.ts` + `Stage4PortalBreach.ts`):**
   - Enable `stencil: true` on `WebGLRenderer` and `stageFboA` (gated to Tier 1+ in `AdaptiveQuality.ts`; Tier 0 mobile keeps fast smooth FBO crossfade with zero blinding whiteout!).
   - Replace `portalGlowMesh` at `z = -21.5` with a stencil aperture mask so the live 3D Citadel renders *inside* the dark octagonal tunnel rings as `t` moves from `0.56 → 0.68`, flying straight through the doorway into the Citadel world—**zero flat whiteout flash**.

5. **Dark-Architectural Citadel + Submerged Colossus Hand + 8-Slot Voronoi Ocean (`Stage5CitadelWorld.ts` + `ocean.frag.glsl`):**
   - Default `skyMode` to `'twilight'` (high-contrast indigo dusk + glowing mineral emerald). Fix Daylight text contrast with subtle text-shadow/backdrop legibility.
   - Load `citadel_submerged_hand.glb` at `y = -3.8`, scaled to cradle the entire island from the ocean floor—visible through translucent Voronoi water caustics and shifting subtly when ocean ripples pass over it.
   - Upgrade `ocean.frag.glsl` to an **8-slot interfering ripple ring buffer (`uniform vec4 uRipples[8]`)** + 2-layer Voronoi caustics using existing `noise_fbm_lut.png`.
   - Remove UniLens completely from `projects.json` and `Stage5CitadelWorld.ts`; add the 6th `SIGNAL // ZERO` monolith slot and ensure VinylDeck's hero camera frames the unobstructed 3D platter cleanly.

### Phase 1 Mandatory Visual QA Gate
1. Run `npx tsc --noEmit` and `npm run build` inside `app/`.
2. Run `npm run audit:capture` to capture fresh Desktop (`1920x1080`), Tablet (`1024x768`), and Galaxy S24 (`360x780`) screenshots + videos.
3. Visually inspect every screenshot in `app/audit-output/screenshots/` and fix any remaining contrast, overlap, or framing defect until 100% clean at `>= 55 fps` with `0` console errors.
4. Commit cleanly to `v6-living-citadel`: `git commit -am "v6 phase 1: hand tracking, cyborg xray, stencil portal, dark citadel + submerged colossus"`.
