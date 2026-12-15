# V3 Copywriting, Typography & Spatial Continuity Script

## 1. Typography System (Replaces Cormorant Garamond + Space Grotesk)
Load in `app/index.html` and bind in `app/src/index.css`:
```html
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet" />
<link href="https://api.fontshare.com/v2/css?f[]=switzer@400,500,600&display=swap" rel="stylesheet" />
```
- **Display (`--font-display`)**: `'Bricolage Grotesque', sans-serif` — optical size variable (`font-variation-settings: 'opsz' 96`), weight `700`/`800`, `line-height: 0.96`, `letter-spacing: -0.035em`. Sentence-case or title-case (NEVER all-caps cyberpunk shouting).
- **Body & UI (`--font-sans`)**: `'Switzer', system-ui, sans-serif` — weight `400`/`500`, calm studio legibility.
- **Coordinates & Tags (`--font-mono`)**: `'IBM Plex Mono', monospace` — `11px–12px`, `tabular-nums`, strictly for coordinates, release versions (`v2.3.2`), and stack badges.

## 2. Banned AI-Slop Phrases (NEVER Use Anywhere in UI or Code)
- BANNED: `SIGNAL // ZERO`, `EVERY PIXEL IS AN INSTRUMENT`, `BURN THE BOILERPLATE`, `BREACH THE SURFACE`, `OPEN FREQUENCY`, `01 // FROST`, `02 // OPTICS`, `03 // IGNITE`, `REAL ENGINEERING UNDER CINEMATIC GLASS`, `CRAFTING DIGITAL EXPERIENCES`, `SYNERGY`, `SEAMLESS`, `UNLEASH`.
- BANNED PUNCTUATION HABIT: Never use em-dashes (`—`) as filler or binary contrasts ("Not X, it's Y"). Keep sentences short, concrete, and grounded in real work.

## 3. Connected 6-Act Story & Exact Approved Copy

| Act | Progress `t` | Physical Camera Continuity | Approved Display Headline | Approved Subcopy |
|---|---|---|---|---|
| **I. Behind the Glass** | `0.00 – 0.16` | Rigged anatomical human hand reaches behind dark frosted glass. Wiping melts an aperture; scrolling pushes the camera **straight through the opening**. | `Rudraksh Kapoor` | `Software, interfaces, and 3D systems built to feel physical.` + subtle cue `Wipe the glass or scroll` |
| **II. Through the Prism** | `0.16 – 0.33` | Same hand, now inside the crimson optical chamber surrounded by thin refractive prisms. Camera flies **through** a central shard with a 300ms chromatic/UV pulse. | `Built past the surface.` | `From Rust desktop audio and 3D keyboards to real-time voice AI and audit dashboards.` |
| **III. The Drafting Bay** | `0.33 – 0.52` | Camera glides *between* 6 suspended schematics of Rudraksh's real systems (Sarv Bio Labs jOOQ/PG, Waterr AI Pipecat, VinylDeck Rust SMTC, Cadence, Kinema, SketchSQL) as they ignite and clear the path ahead. | `Six systems. Real constraints.` | `Shipped code across Rust, TypeScript, Python, Java, and WebGL.` |
| **IV. Into Daylight** | `0.52 – 0.66` | Final burning schematic shatters; camera accelerates through the obsidian prism aperture and **emerges directly over open ocean approaching the island**. | `Step onto the island.` | `Every pavilion is a live project. The center spire holds the work log.` |
| **V. The Living Citadel** | `0.66 – 0.88` | Playful sunlit isometric island (ocean ripples on click, bobbing boats, gliding paper planes, Horizon Sun/Sky Dial). Clicking any pavilion flies the camera **into its architectural alcove** with a diegetic world-projected blueprint console + interactive 3D toy. Clicking the **Center Spire** flies **inside the Foundry Hall** (full career log: Sarv Bio Labs, Waterr AI, Freelance, Chitkara CSE 8.86). | `The Workshop Island` | `Click any pavilion to inspect, tap the water, or enter the Spire.` |
| **VI. Golden Hour** | `0.88 – 1.00` | Unhurried pull-back over the golden-hour island with a grounded, human contact bar. | `Let's build something concrete.` | `Currently at Sarv Bio Labs. Previously Waterr AI. Open to software, frontend, and creative engineering roles.` |
