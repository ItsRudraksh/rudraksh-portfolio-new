# SIGNAL // ZERO — V5 Continuity Rebuild

Rolled back cleanly onto **V3 (`a9215ec`)** — keeping the **real interactive 3D Citadel Island** (`citadel_island.glb`, `citadel_living_props.glb`, 3D Sky Dial, raycasting, and ocean ripples) — and rebuilt around continuous 17-bone hand choreography, crystalline frost refraction, 1-axis camera continuity, and the Impeccable Design Suite.

## Quick Start (Unzip & Run)
```powershell
cd app
npm install
npm run dev
```
Open `http://localhost:5173` (or `http://localhost:5173/?debug=1` for live `t` & FPS readout).

## Or Apply as a Git Patch on Your Local Repo
If you want to apply V5 directly onto your existing local git clone:
```powershell
git checkout -b v5-continuity-rebuild a9215ec
git apply v5-continuity-rebuild.patch
cd app
npm install
npm run dev
```

## What Changed in V5
- **Single Master Timeline (`src/timeline/masterTimeline.ts`)**: Unified `STAGE_BOUNDARIES = [0.16, 0.36, 0.54, 0.68]`, variable scroll pacing (`paceWeight`) wired into `VirtualScroll.ts`, and corner-anchored editorial copy (`ANCHOR_COPY_LINES`).
- **17-Bone Protagonist Hand (`src/webgl/HandRigController.ts`)**: Full bone control across `forearm`, `hand`, and all 15 finger phalanges (`thumb/index/middle/ring/pinky_01..03`) with 7 anatomically clamped poses (`GLASS_PRESS → REACHING → CLENCH_FIST → WEIGHTLESS_FALL → OPEN_PALM_UP → TUNNEL_REACH → PART_AND_RELEASE`) plus organic breathing and scroll-velocity finger lag across Beats 01–05.
- **Crystalline Frost Refraction (`src/shaders/frost.frag.glsl`, `src/shaders/trail.frag.glsl`)**: Replaced chalky white-blob brush with sharp 3-octave FBM crystalline crack strokes, translucent hand visibility behind frost, chromatic rim dispersion, and mineral emerald (`#1FB885`) crack glint.
- **Physical Continuity & Unused Asset Activation**:
  - **Stage 1 (`0.00–0.16`)**: Pure forward Z-push; hand transitions `GLASS_PRESS → REACHING → CLENCH_FIST`.
  - **Stage 2 (`0.16–0.36`)**: Match-cut from `CLENCH_FIST` into a radial 42-shard explosion (`shatter_shards.glb`), hand relaxes into `WEIGHTLESS_FALL` with velocity trailing, pure downward Y-drop camera while 16 glass prisms stream upward.
  - **Stage 3 (`0.36–0.54`)**: Hand holds `OPEN_PALM_UP` in lower-third bathed in molten amber (`#E8832A`), cradling the 8 burning architectural plates on a slow forward Z-glide.
  - **Stage 4 (`0.54–0.68`)**: Hand reaches into the tunnel (`TUNNEL_REACH → PART_AND_RELEASE`), all 16 `SignalStrip_00..15` rings pulse sequentially in a traveling wave from `#1FB885` into warm bone-ivory `#F3EFE6`.
  - **Stage 5 (`0.68–1.00`)**: Real 3D Citadel Island preserved 100%, enhanced with smooth cloud arrival descent (`0.68–0.745`) and mineral emerald tokens.
- **Impeccable Design Suite**: Pruned 13 unused AI-slop UI components, eliminated `#10E080` neon green across the entire codebase, introduced OKLCH-tinted neutrals (`#060D0B`, `#3B0714`, `#F3EFE6`) + mineral emerald (`#1FB885`) + molten amber (`#E8832A`), added `Cormorant Garamond Italic` serif display accents, corner-anchored non-colliding typography, and a quick **Citadel →** shortcut in the top bar.
