# SIGNAL // ZERO — Design System & UI Registry Matrix

## Color Palette Tokens
- `--bg-obsidian`: `#050A08` (Stage 1 & 3 base void)
- `--bg-crimson`: `#4A0412` (Stage 2 velvet theatre highlight)
- `--bg-crimson-deep`: `#140206` (Stage 2 shadow)
- `--accent-emerald`: `#10E080` (Primary signal glow, MatCap rim, active landmarks)
- `--accent-ember`: `#FF5A1F` (Stage 3 burn frontier core)
- `--accent-ember-hot`: `#FFE082` (Stage 3 burn inner edge)
- `--citadel-sky`: `#DCECF5` (Stage 5 sunlit horizon)
- `--glass-surface`: `rgba(10, 18, 15, 0.48)` with `backdrop-filter: blur(20px) saturate(145%)`
- `--glass-border`: `rgba(255, 255, 255, 0.14)`
- `--text-primary`: `#F4F8F5`
- `--text-muted`: `#9AB0A4`

## Typography Pairing
- **Display Serif**: `Cormorant Garamond` or `Playfair Display` (Google Fonts, 600/700, tracking `+0.06em`) for hero stage titles.
- **UI Sans**: `Space Grotesk` or `Inter` (400/500/600) for HUD controls and project drawer body.
- **Technical Mono**: `JetBrains Mono` (400/500) for coordinates, scroll telemetry (`t=0.42`), FPS badge, and stack tags.

## Verified UI Components (Zero-Prompt Install via `scripts/install-ui-components.ps1`)
| Role | Registry | Exact Verified Slug |
|---|---|---|
| Base Drawer / Buttons / Badges / Tooltips | `shadcn/ui` | `button`, `badge`, `sheet`, `tooltip`, `separator` |
| Glass HUD Pills & Top Bar | `@react-bits` | `GlassSurface-TS-TW` |
| Hero Wordmark Shimmer | `@react-bits` | `ShinyText-TS-TW`, `BlurText-TS-TW`, `DecryptedText-TS-TW` |
| Project Spotlight Cards | `@react-bits` | `SpotlightCard-TS-TW` |
| Magnetic Action Triggers | `@react-bits` | `Magnet-TS-TW` |
| Bottom Navigation & Social Dock | `@aceternity` | `floating-dock` |
| Landmark Hover Glow | `@aceternity` | `glowing-effect` |
| Loader Percentage Counter | `@magicui` | `number-ticker` |
| Project Drawer Border Accent | `@magicui` | `border-beam`, `shimmer-button`, `blur-fade` |
