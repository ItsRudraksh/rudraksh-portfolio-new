---
name: v3-world-continuity-and-diegetic-ui
description: V3 spatial continuity, rigged hand curl animation, diegetic in-world Citadel inspection, Command Spire interior Foundry Hall, and playful island interactivity.
disable-slash-command: false
---

# V3 World Continuity & Diegetic Citadel Skill

## 1. Rigged Hand Bone-Curl Animation (`Stage1FrostGate` & `Stage2CrimsonGlass`)
When loading `loader_hand_monolith.glb` (built from Blender Studio `hand-forearm.glb`):
- Traverse `gltf.scene` and collect finger bones matching `/^(thumb|index|middle|ring|pinky)_0[1-3]/i`.
- In Stage 1, subtly flex `+X` rotation (`0.08 + meltRatio * 0.22 + sin(t + idx) * 0.04`) so the fingers gently press/reach toward the frosted glass as the user wipes!
- In Stage 2, keep the **exact same hand mesh** centered in the crimson chamber while the camera dollies smoothly through the melted glass aperture so Acts I and II feel physically connected.

## 2. Optical Continuity Pulse (Replacing Flat Cross-Fades)
At stage handoff boundaries (`0.16`, `0.33`, `0.52`, `0.66`):
- Narrow the blend window and trigger a brief 280ms optical transition pulse (`uWarpAberration` + subtle radial UV zoom + exposure bloom) timed as the camera passes *through* the frost aperture, glass shard, or prism portal.
- Set `VirtualScroll.ts` `sensitivity = 0.00020` and `lambda = 6.2` for a luxurious, museum-paced scroll runway.

## 3. Diegetic In-World Pavilion Inspection (Zero Right-Side SaaS Drawer)
When a user clicks any of the 6 Citadel landmarks (`vinyldeck`, `cadence`, `kinema`, `sketchsql`, `voxa`, `unilens`):
1. Smoothly lerp the Citadel camera to a low-angle **Pavilion Alcove View** framing the 3D landmark on the left/center (`offset` + tight FOV) without blurring the 3D model!
2. Activate that pavilion's **Interactive 3D Micro-Toy** directly on the mesh:
   - `vinyldeck`: Clicking/dragging the turntable platter spins it with 33.33 RPM inertia + audio tone.
   - `cadence`: Clicking keys depresses 3D keycaps + plays synthesized mechanical switch clicks + RGB wave.
   - `kinema`: Dragging spins the golden screening globe inside the dome.
   - `sketchsql`: Clicking fires glowing data pulses along the conduit between towers.
   - `voxa`: Clicking ripples the acoustic rings around the pink spire.
   - `unilens`: Clicking rotates the compass arch.
3. Anchor a compact, translucent **Diegetic Blueprint Plate** (`backdrop-filter: blur(18px)`, `1px solid rgba(255,255,255,0.16)`, hairline connector line to the 3D mesh via projected screen coordinates) showing project title (`Bricolage Grotesque`), version/stack (`IBM Plex Mono`), 3 crisp bullets, interactive toy hint, and `Live Site` / `GitHub` / `Prev / Next` / `Esc to Island` controls.

## 4. Enter the Citadel Interior — "The Foundry Hall" (Central Spire Click)
Clicking the Central Command Spire (`landmark_spire_foundry`) flies the camera **inside** the spire's sunlit architectural gallery (either an interior 3D rotunda scene or a dramatic zoomed interior chamber with emerald glass columns) displaying `docs/PROJECTS_DATA.json` -> `foundryHall`:
- Interactive timeline pillars for **Sarv Bio Labs**, **Waterr AI**, **Freelance**, and **Chitkara CSE (8.86 CGPA)** + **Native Systems** (`ScreenStudio Windows`, `SlateClean`, `Canvas AI`), with an `Exit to Island` button (`Esc`).

## 5. Playful Living Citadel Interactivity
- **Ocean Ripples**: Pass `uRippleOrigin` (vec2), `uRippleTime` (float) into `ocean.frag.glsl`; clicking/dragging anywhere on the water spawns expanding concentric caustic rings + soft Web Audio marimba pluck.
- **Bobbing Boats & Paper Gliders**: Animate `boat_01`/`boat_02` with sinusoidal pitch/roll and orbit `glider_01`/`glider_02` smoothly around the Spire.
- **Horizon Sky Dial**: Compact 4-icon floating dial (`Dawn` / `Day` / `Golden` / `Twilight`) letting visitors play with the island's lighting, fog, and HDRI rotation anytime on Stages 5–6.
