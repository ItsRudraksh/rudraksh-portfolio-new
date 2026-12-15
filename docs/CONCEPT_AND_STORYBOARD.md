# SIGNAL // ZERO — Creative Concept, Virtual Storyboard & Exact Terminology Spec

## 1. The Big Idea: `SIGNAL // ZERO`
Instead of a predictable dark-mode developer template or a literal theme copied from your existing repos, **`SIGNAL // ZERO`** frames Rudraksh Kapoor as an **architect of tactile digital instruments** — taking the visitor on an unbroken 6-stage physical transformation from **frozen noise** -> **refracted crimson optics** -> **burning away boilerplate** -> **shattering the glass wall** -> **emerging onto a sunlit isometric Architect's Citadel** where each of Rudraksh's real shipped systems (`VinylDeck`, `Cadence`, `Kinema`, `SketchSQL`, `Voxa`, `UniLens`) stands as an inspectable 3D landmark.

## 2. Complete 6-Stage Virtual Storyboard (Linked to Generated Keyframes)

### Stage 1 — The Frost Gate (`t: 0.00 -> 0.16`)
- **Storyboard Reference**: `assets/storyboard/01_gate_frost_reveal.webp`
- **Visual Composition**: Full-bleed frosted crystalline ice sheet (`assets/textures/frost.webp` + `frost_normal.webp`) sealing an obsidian-emerald void (`#050A08`). Behind the glass sits a sculptural emerald-obsidian 3D hand/monolith (`loader_hand_monolith.glb`) shaded with `matcap_emerald_obsidian.webp` + Fresnel rim (`#10E080`).
- **Interactive Mechanic**: Moving the cursor or swiping melts a glowing circular ring through the frost via a **256x256 FBO ping-pong trail buffer**. Scrolling or melting >45% cracks the ice sheet open and pulls the camera through.
- **On-Screen Typography**: `SIGNAL // ZERO` (display serif, wide tracking) + `WIPE THE FROST TO ENTER` (mono micro-caption).

### Stage 2 — Crimson Refraction (`t: 0.16 -> 0.36`)
- **Storyboard Reference**: `assets/storyboard/02_stage2_crimson_refraction.webp`
- **Visual Composition**: The obsidian cold transitions into a dramatic **deep crimson velvet theatre** (`#4A0412` -> `#180207`). Faceted floating crystal shards (`glass_shards.glb`) orbit in front of a sculpted focal silhouette, refracting the scene FBO with **3-channel RGB chromatic dispersion** (`refraction.frag.glsl`).
- **Interactive Mechanic**: Mouse/pointer X/Y gently tilts the glass cluster (`lerp 0.06`), sweeping rainbow caustic edges across the viewport.
- **On-Screen Typography**: `EVERY PIXEL IS AN INSTRUMENT` / `RUDRAKSH KAPOOR — SYSTEMS & WEBGL`.

### Stage 3 — Blueprint Burn (`t: 0.36 -> 0.56`)
- **Storyboard Reference**: `assets/storyboard/03_stage3_blueprint_burn.webp`
- **Visual Composition**: Suspended architectural engineering plates (wireframe schematics, shader math, database graphs) hover in a dark obsidian-emerald chamber. As the user scrolls, a **procedural FBM fire-burn shader** (`burn.frag.glsl`) consumes the plates from bottom-to-top with incandescent `#FF5A1F` / `#FFE082` ember edges and rising spark particles.
- **On-Screen Typography**: `BURN THE BOILERPLATE` / `REAL ENGINEERING UNDER CINEMATIC GLASS`.

### Stage 4 — The Portal Breach (`t: 0.56 -> 0.72`)
- **Visual Composition**: The remaining glass plane shatters outward (`shatter_shards.glb`) with radial impulse physics while the camera accelerates through `portal_tunnel.glb` (FOV warps `45° -> 78° -> 38°`), culminating in a controlled warm-daylight exposure bloom (`toneMappingExposure 1.08 -> 1.85 -> 1.12`).

### Stage 5 — The Architect's Citadel (`t: 0.72 -> 0.92`)
- **Storyboard Reference**: `assets/storyboard/04_stage5_citadel_world.webp`
- **Visual Composition**: A serene, sunlit **orthographic/isometric floating island** (`citadel_island.glb`, with `assets/textures/world_citadel_baseline.webp` baked/projected detail) crowned by a central emerald glass **Command Spire** surrounded by 6 distinct architectural pavilions — one for each flagship project in `docs/PROJECTS_DATA.json`.
- **Interactive Mechanic**:
  - Hovering any landmark highlights its emerald rim and displays a floating glass label (`cursors_atlas.webp` switches to `inspect_building`).
  - Clicking any landmark smoothly dollies the isometric camera to frame that pavilion and opens the **Glass Project Inspection Drawer** with live demo link, GitHub link, stack pills, and engineering breakdown.

### Stage 6 — Open Frequency (`t: 0.92 -> 1.00`)
- **Visual Composition**: Camera pulls back to a golden-hour panoramic view of the Citadel. A floating glass Command Dock (`@aceternity/floating-dock`) presents direct contact (`rudrakshkapoor2004@gmail.com`), GitHub (`ItsRudraksh`), LinkedIn, X (`@rudraksh_kapoor`), and a one-click `REPLAY SIGNAL` button.

## 3. Exact Technical Terminology Glossary (For Zero-Ambiguity Agent Execution)
- **FBO Ping-Pong Trail**: Two alternating `THREE.WebGLRenderTarget` buffers (`rtA`, `rtB`) where each frame reads the previous buffer, decays it, stamps the pointer brush, and swaps references.
- **Chromatic Dispersion (RGB IOR Split)**: Sampling a background scene texture 3 separate times along slightly different refracted normal vectors (`R`, `G`, `B`) to produce physical prism fringes.
- **MatCap (Material Capture)**: View-space spherical normal lookup (`vNormal.xy * 0.5 + 0.5`) into a pre-lit 512px sphere texture (`matcap_emerald_obsidian.webp`) delivering studio lighting at ~1% of PBR fragment cost.
- **FBM Burn with Early Discard**: Fractional Brownian Motion noise thresholded by `uBurnProgress`; pixels below the threshold execute `discard` before ember color math.
- **Draco + KTX2 ETC1S**: Mesh geometry quantization (`KHR_draco_mesh_compression`) paired with GPU-native Basis Universal textures so GPU VRAM usage stays < 250 MB in browser.
- **Virtual Scroll Damping**: Frame-rate-independent exponential smoothing (`1 - Math.exp(-lambda * dt)`) decoupling raw wheel ticks from 60Hz/120Hz camera/shader interpolation.
