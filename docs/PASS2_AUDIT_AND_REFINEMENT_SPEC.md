# SIGNAL // ZERO — Pass-2 Ruthless Audit & 14-Point Refinement Gate

## What Pass-1 Achieved
- 4,441 LOC across 5 Three.js stage classes, 12 GLSL shaders, 346-line Web Audio synth, and 1,558-line Blender 5.1 script.
- 17/17 Playwright checks passing, 0 console errors, 60 FPS on Ryzen 5 5600H iGPU, 2.95 MB wire payload.

## Pass-2 Mandatory Visual & Craft Fixes (14 Acceptance Gates)
- [ ] **1. Selective HDR Bloom**: `pmndrs/postprocessing` `EffectComposer` (`HalfFloatType`) + `BloomEffect(mipmapBlur: true, luminanceThreshold: 1.0)` active across all 6 stages.
- [ ] **2. PMREM HDRI Lighting**: Poly Haven `.hdr` maps (`empty_warehouse_01_2k.hdr`, `brown_photostudio_02_2k.hdr`, `kiara_1_dawn_2k.hdr`) loaded into `scene.environment` with stage-interpolated intensity & rotation.
- [ ] **3. Stage 1 Moody Obsidian Frost**: Frost sheet darkened from milky cyan (`meanLuma 183`) to high-contrast obsidian-slate (`meanLuma 45–85`) with glowing emerald melt rim bloom.
- [ ] **4. Stage 2 Museum-Grade Sculpture + Mipmap FBO Refraction**: Stick-figure polygonal hand replaced with sculpted obsidian monolith / CC0 `marble_bust_01`; beveled crystal prisms use half-res mipmapped `textureLod` RGB dispersion.
- [ ] **5. Stage 3 Unique Blueprints + GPU Instanced Embers**: Zero duplicate blueprint cards in frame; 2,500 GPU-instanced rising ember sparks (`InstancedBufferGeometry`, 1 draw call) with HDR bloom.
- [ ] **6. Stage 4 Metallic Obsidian Portal**: Flat neon-green wireframe tunnel replaced with dark metallic obsidian ribs (`metalness 0.92`, `roughness 0.14`) + flying shatter debris + smooth exposure bloom.
- [ ] **7. Stage 5 Baked AO & Contact Shadows**: Cycles OptiX AO (`uv1` `aoMap`) + grounded `MultiplyBlending` contact shadow plane + softened lighting (`hemiLight <= 0.6`) so Citadel stops looking like white plastic.
- [ ] **8. Stage 6 True Golden-Hour Shift**: `t = 0.92 -> 1.00` visibly warms `sunLight` (`#FFB060`), fog (`#F2D5B8`), and `environmentRotation`.
- [ ] **9. Frameless Editorial Typography**: Heavy dark rounded cards stripped from Stage 1–5 titles (`/impeccable distill` + `/impeccable typeset`); crisp floating serif typography directly over canvas.
- [ ] **10. Debug Telemetry Hidden**: `t=0.xx / XX FPS` removed from default top bar (gated behind `?debug=1`).
- [ ] **11. Mobile Citadel Declutter (`390x844`)**: No 6-pill pile-up over the Command Spire; beacons only until tapped/focused.
- [ ] **12. Mobile Stage 6 Compact Sheet (`390x844`)**: Contact UI occupies `<= 32%` viewport height, keeping the golden-hour Citadel visible.
- [ ] **13. Emil Motion & Interruptibility Audit**: `/review-animations` + `interrupt-ui` verified on drawer open/close, dock hover, and rapid stage jumps (zero layout shift).
- [ ] **14. Impeccable 63-Rule Slop Gate + Playwright Green**: `pwsh -NoProfile -File scripts/verify-all-v2.ps1` exits `0` and all updated desktop + mobile screenshots visually verified.
