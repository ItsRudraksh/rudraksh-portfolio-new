# SIGNAL // ZERO — V4 "Breakthrough" Execution Handoff

You are upgrading `rudraksh-portfolio-new` from V3 to V4 after a frame-by-frame forensic audit against `why.zero.university`. V3 had strong island toys (Sky Dial, water ripples, boats), **but** Acts I–IV still felt like a dark WebGL demo with a bottom-left DOM subtitle box and harsh procedural Web Audio oscillators.

This V4 patch already drops in:
- `app/src/shaders/textFocusBlur.frag.glsl` + `app/src/webgl/HeadlineAtlas.ts` + `app/src/webgl/TextPass.ts` (center-stage 3D WebGL narrative headlines with 7-tap hexagonal focus-blur + horizontal scroll smear)
- `app/src/shaders/matcapRim.frag.glsl` (warm human skin subsurface + soft rim shader, replacing black latex)
- `app/src/webgl/GlassShardFactory.ts` (razor-thin asymmetric glass splinters, replacing chunky hexagonal stop-signs)
- `app/src/core/AudioEngine.ts` + `scripts/fetch-and-master-audio.ps1` (11 real CC0 studio Foley & ambient beds via Howler.js, < 1 MB)
- `app/public/assets/atlases/citadel_world_base.webp` & `.png` (2560×1440 photorealistic isometric architectural island plate) + `app/src/webgl/ChunkedTextureUploader.ts`
- `app/src/components/hud/CitadelJoystick.tsx` (glassmorphism joystick + zoom pad)

---

## Step 1 — Run Setup Scripts (Windows 11 PowerShell 7.7.0, Non-Interactive)
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/upgrade-v4-deps.ps1
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/fetch-and-master-audio.ps1
```

## Step 2 — Wire the 6 V4 Architectural Upgrades

1. **Kill the Bottom-Left DOM Subtitle Box (`StageTitleOverlay.tsx`):**
   - Remove the bottom-left narrative heading/subcopy from `StageTitleOverlay.tsx` entirely.
   - Mount `WorldNarrativeText` (`app/src/webgl/TextPass.ts`) inside `SignalZeroEngine.ts` at `z = -0.35` so glass shards (`Stage2CrimsonGlass`) and cloud sprites physically interleave in front of and behind the center-stage typography.
   - Scrub `WorldNarrativeText.setBeat(...)` across your 8 narrative beats (`gate1-prompt`, `act1-believed`, `act1-flat-glass`, `act2-past-glass`, `act2-systems`, `act3-constraints`, `act4-name`, `act4-enter`) driven by scroll progress + `VirtualScroll` velocity.

2. **Earned Interactive Gates + Light → Dark → Light Emotional Whiplash:**
   - **Gate 1 (`TRACE THE SIGNAL`):** Replace the thick neon-green double-outlined frost worms with a clean white circular guide ring over soft matte crystalline frost. Completing the trace triggers `AudioEngine.play('fx_ice_crack')` + a **blinding sunlit whiteout flash** (`0.45s`) into Act I.
   - **Act I (Bright Daylight Contrast):** Switch Stage 1/early Act I background to warm cream daylight (`#F5F2EA`) with the warm skin-shaded hand (`matcapRim.frag.glsl`) so the viewer feels daylight before the fracture.
   - **Gate 2 (`HOLD TO BREAK THE SURFACE`):** Holding the glowing orb between the hand's fingers inverts daylight into deep crimson obsidian, ramps `fx_sub_boom`, and fires `AudioEngine.play('fx_glass_shatter')` on the exact frame `GlassShardFactory` splinters explode toward the camera.
   - **Gate 3 (`HOLD TO ENTER`):** Concentric aperture rings charge up in Stage 4 and blast through parting clouds straight onto the Citadel.

3. **Upgrade `Stage2CrimsonGlass.ts`:**
   - Replace every `CylinderGeometry(r, r, h, 6)` slab with `createAsymmetricGlassShardGeometry(i, scale, 0.022)`.
   - Pass warm skin uniforms (`uSkinBase: #D9B39B`, `uSkinShadow: #6B3B2E`, `uRimColor: #F87171`, `uSssStrength: 0.48`) to `matcapRim.frag.glsl`.

4. **Upgrade `Stage5CitadelWorld.ts` to the Hybrid 2.5D + 3D Photorealistic Citadel:**
   - Load `/assets/atlases/citadel_world_base.webp` via `ChunkedTextureUploader` (uploading 3 tiles/frame during Stages 1–4, flushing on Stage 5 entry) onto a subdivided `PlaneGeometry(10 * aspect, 10, 64, 64)` viewed from an isometric camera.
   - Keep your existing **4-mode Sky Dial** (`Dawn / Day / Golden / Twilight`) grading the plate + subtle animated shoreline water ripples + moving boats/gliders.
   - At the **6 courtyard plazas** (`VinylDeck`, `Cadence`, `Kinema`, `SketchSQL`, `Voxa`, `UniLens`) and the **Center Spire**, mount lightweight 3D tilted holographic rings (`CylinderGeometry(r, r, r * 0.65, 64, 1, true)` at `rotation.x = -Math.asin(0.577)`) + additive vertical light beacons.
   - Wire `CitadelJoystick.tsx` to pan/zoom the Citadel camera smoothly within bounds.

5. **Diegetic In-World Project Inspection (No Right-Side SaaS Card or Full-Screen Modal):**
   - Replace `ProjectDrawer.tsx`'s right-side SaaS card with a compact, anchored spatial glass plaque positioned beside the zoomed plaza's 3D beacon (showing title, real metric from `projects.json`, live link, and the `3D PAVILION TOY` toggle).
   - Clicking the Center Spire raises a 3D vertical timeline beacon (`Sarv Bio Labs`, `Waterr AI`, `Chitkara University · 8.86 CGPA`) instead of covering the screen with a dark SaaS modal.

6. **HUD Diet (6 Clusters → 2):**
   - Keep only: (a) a razor-thin top bar (`Rudraksh Kapoor`, minimal progress ruler, audio mute toggle, `Index / CV` button) and (b) `CitadelJoystick` + Sky Dial in Stage 5. Remove all 7 floating black landmark pills.

## Step 3 — Build & Verify
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/verify-all-v2.ps1
```
Confirm zero TypeScript errors, zero console/page errors, < 1.2 MB audio payload, and smooth 60 FPS across all gates and Citadel pan/zoom.
