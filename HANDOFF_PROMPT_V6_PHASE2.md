# SIGNAL // ZERO V6 — PHASE 2: Playable Project Dimensions (Hand Hijacks Reality) + Redesigned Foundry Hall

You are executing **Phase 2 of 3** for **SIGNAL // ZERO V6** on branch `v6-living-citadel`. Phase 1 must already be committed and visually green.

### Mandatory Pre-Read
1. Read `.agents/rules/06-v6-god-tier-contract.md` and `app/src/data/projects.json`.
2. Remember: **ZERO dead screenshot modals.** Every project pavilion click summons the 17-bone Hand back into the Citadel to physically transform the world into a **real, playable micro-engine** of Rudraksh's actual project.

### Phase 2 Objectives (Spawn `webgl-shader-engineer`, `hud-ui-engineer`, `qa-perf-auditor` in parallel)

1. **VinylDeck Dimension — Gravity Flip & Live 33.33 RPM Scratch Deck (`Stage5CitadelWorld.ts` + `AudioEngine.ts`):**
   - Clicking `VinylDeck` summons the rigged Hand out of the lagoon to grip the island rim and **smoothly rotate/flip the Citadel 180° upside down** into the inverted neon-vinyl underworld (`citadel_vinyl_underworld.glb`).
   - Drop the 3D tonearm onto the spinning 33.33 RPM platter and synthesize a rich 8–10s procedural lo-fi/synth-bass vinyl groove + crackle in `AudioEngine.ts`.
   - Dragging directly on the 3D platter **physically scratches the audio playback pitch/filter in real time** with inertial spin-down and album-art ambient rim lighting. Exiting flips the Citadel cleanly upright.

2. **Cadence Dimension — Live Physical Mechanical Keyboard (`Stage5CitadelWorld.ts` + `AudioEngine.ts` + `DiegeticInspector.tsx`):**
   - Clicking `Cadence` zooms into the 2-row 6-key mechanical switch deck (`cadence_key_0..5`).
   - First, the rigged Hand sweeps in for 1.5s to press 4 keys in a crisp demo riff with real synthesized tactile switch thock/clack SFX.
   - Immediately after, **attach a live `keydown` listener** so **the user's real physical keyboard** depresses matching 3D keycaps in real time, fires per-key mineral-emerald/amber shockwaves across the plaza, plays tuned mechanical switch audio, and displays a live diegetic **WPM + Latency (ms)** ticker inside `DiegeticInspector.tsx` (also tappable on touchscreens!).

3. **SketchSQL Dimension — Hand-of-God Slam & Real Embedded Interactive ER Board (`Stage5CitadelWorld.ts` + `SketchSqlChamber.tsx`):**
   - Clicking `SketchSQL` triggers the Hand slamming down from above (`HAND_SLAM` pose + camera micro-shake + sub-bass impact), splitting the plaza floor to raise a glowing holographic 3D schema chamber.
   - Inside the chamber, mount a **real, lightweight interactive SketchSQL engine** (`SketchSqlChamber.tsx`):
     - Pre-loaded with realistic `CREATE TABLE` DDL (e.g., `users`, `sessions`, `deployments`, `telemetry_events` with real foreign keys).
     - Live client-side SQL DDL parser (`CREATE TABLE` → draggable table cards + SVG Bezier foreign-key conduits).
     - Auto-plays a 1.5s animated drag demo showing a table node moving and its FK cable flexing, then hands full draggable + live-editable SQL control to the user!

4. **Kinema Dimension — Orbital Launch into the Real 3D Movie Poster Globe (`Stage5CitadelWorld.ts` + `KinemaSpaceGlobe.ts`):**
   - Clicking `Kinema` has the Hand scoop upward as the camera rockets out of the Citadel's atmosphere—clouds streak past, sky transitions into deep starfield space—and locks into orbit around a **real 3D Fibonacci-sphere Movie Poster Globe** (`KinemaSpaceGlobe.ts`).
   - Populate the globe with 36–48 curved poster tiles (procedural high-craft film poster canvas textures with classic cinema titles/palettes or verified CORS-safe posters so there are zero broken images), glowing great-circle cinema arcs (`BOM`, `TYO`, `PAR`, `NYC`), inertial pointer spin, and clickable film cards floating in zero-G.

5. **Voxa Dimension — Live Browser TTS & Acoustic Ocean Terraforming (`Stage5CitadelWorld.ts` + `VoxaVoiceBar.tsx` + `ocean.frag.glsl`):**
   - Clicking `Voxa` focuses the pink/emerald Voice Spire and reveals a minimal inline input: *"Type any line to hear Voxa terraform the lagoon..."* (with 2 one-click sample chips + a live text input).
   - Submitting speaks the user's exact text in real time using `window.speechSynthesis` (Web Speech API) paired with a synchronized procedural formant pulse / `AnalyserNode` envelope that injects **expanding concentric 3D acoustic shockwaves** directly into `ocean.frag.glsl`'s 8-slot ripple buffer and pulses every Spire ring to the cadence of the voice.

6. **The 6th Meta Shrine (`SIGNAL // ZERO` — Rigged Middle-Finger Easter Egg):**
   - Clicking `landmark_signal_zero` (the 6th obsidian monolith) triggers a 180ms chromatic glitch-freeze, pops the metallic 17-bone Hand straight up in front of the camera lens, **poses `MIDDLE_FINGER` cleanly using the existing finger phalanges (`middle_01..03` extended straight, `index/ring/pinky_01..03` curled tight, `thumb` tucked)**, displays a deadpan micro-caption: `"You're literally standing in it."` + a subtle `"View Engine Architecture →"` link, holds for 2.4s (or until click/Esc), and drops smoothly back into the water.

7. **Redesigned Foundry Hall + Stage-1 "Work & Resume" Recruiter Express (`HudTopBar.tsx` + `FoundryHallModal.tsx`):**
   - Add a crisp **`Work & Resume`** button beside `Citadel` in `HudTopBar.tsx` accessible from **Stage 1 onward** so recruiters are never trapped behind 40 seconds of scrolling.
   - Replace the flat blurred modal feel with a smooth 3D camera descent into the Spire + architectural dark-obsidian gallery featuring:
     - 1-click **"Copy Plain-Text Summary"** button for hiring managers.
     - 1-click **"Download / Print ATS Resume"** action.
     - Verified real career log (**Sarv Bio Labs**, **Waterr AI**, **Freelance**, **Chitkara CSE 8.86**) and concrete engineering metrics.

### Phase 2 Mandatory Visual QA Gate
1. Run `npx tsc --noEmit` and `npm run build` inside `app/`.
2. Extend `app/scripts/capture-v5-audit.mjs` (or run Playwright verification) to capture screenshots of **VinylDeck inverted platter**, **Cadence keyboard deck**, **SketchSQL live ER chamber**, **Kinema space globe**, **Voxa spire input**, **SIGNAL // ZERO 6th shrine**, and **Foundry Hall** on Desktop (`1920x1080`) and Mobile (`360x780`).
3. Visually inspect every screenshot, fix any clipping/z-index/framing bugs, and commit cleanly to `v6-living-citadel`: `git commit -am "v6 phase 2: playable project dimensions, 6th meta shrine, redesigned foundry hall"`.
