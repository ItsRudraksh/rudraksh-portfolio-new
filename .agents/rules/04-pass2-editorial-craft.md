---
trigger: always_on
---

# Pass-2 Editorial Craft, Anti-Slop & Visual Fidelity Rules

1. **Zero Boxed Stage Cards**: NEVER wrap Stage 1–5 hero titles (`SIGNAL // ZERO`, `EVERY PIXEL IS AN INSTRUMENT`, `BURN THE BOILERPLATE`, `BREACH THE SURFACE`, `THE CITADEL`) in heavy dark rounded rectangle boxes (`bg-black/50 border rounded-xl p-6`). Render frameless floating editorial serif typography directly over the canvas with subtle text-shadow legibility and crisp tracking.
2. **Hide Debug Telemetry**: NEVER display `t=0.84 52 FPS` publicly in the default top bar. Gate all FPS/progress telemetry behind `?debug=1`. Keep the top bar ultra-minimal: wordmark (left), subtle audio mute toggle + 6 minimal stage dots (right).
3. **Mobile Declutter**:
   - On viewports `< 768px`, NEVER render all 6 floating Citadel landmark pills simultaneously over the island. Show subtle glowing beacons on the 3D landmarks and render only the currently focused/tapped landmark label.
   - Stage 6 (`Open Frequency`) on mobile MUST use a compact bottom glass bar or slide-up sheet covering `<= 32%` of the viewport height so the golden-hour Citadel remains the hero.
4. **Zero Duplicated Blueprints**: Stage 3 (`Stage3BlueprintBurn.ts`) MUST render 6–8 **unique** blueprint plates (zero duplicate textures visible in the same frame).
5. **Mandatory Lighting & Post-Processing**:
   - Every 3D stage MUST have PMREM HDRI `scene.environment` reflections (Poly Haven `.hdr` or `RoomEnvironment` fallback).
   - Final output MUST use `pmndrs/postprocessing` `EffectComposer` (`HalfFloatType`) with mipmap HDR `BloomEffect` (`luminanceThreshold: 1.0`, `intensity: 0.65`) + `ToneMappingEffect(ACES_FILMIC)` so `#10E080` rims, `#FF5A1F` burn embers, and portal light shafts genuinely glow.
   - Stage 6 (`t: 0.92 -> 1.00`) MUST visibly warm into golden-hour lighting (`sunLight` `#FFB36B`, warm horizon fog, rotated `environmentRotation`).
