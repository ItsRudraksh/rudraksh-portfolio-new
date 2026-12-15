---
name: glsl-postprocessing-craft
description: Production GLSL shader patterns for FBO ping-pong frost trails, chromatic glass refraction, FBM blueprint burn, and single-pass film composite.
disable-slash-command: false
---

# GLSL Post-Processing & Shader Craft

## Pipeline Architecture
1. **Ping-Pong Trail FBO (`256x256`, `THREE.HalfFloatType` fallback `UnsignedByteType`)**:
   - Pass A reads previous trail, multiplies by `0.988` decay (or `1.0` permanent melt in Stage 1), and stamps soft radial brush at pointer UV `(uPointer.x, uPointer.y)` scaled by pointer velocity.
   - Swap read/write targets every frame with zero allocations.
2. **Scene FBO (`WebGLRenderTarget` at `0.75x` or `1.0x` DPR)**:
   - Renders background geometry (Stage 2 crimson velvet + light beams) into `tScene`, then binds `tScene` to `glass_shards.glb` running `refraction.frag.glsl`.
3. **Burn Plane Shader (`burn.frag.glsl`)**:
   - Samples `noise_fbm_lut.png` (precomputed FBM LUT to save 8x ALU instructions per pixel on mobile/laptop GPUs).
   - Executes `if (edge < 0.0) discard;` immediately before computing HDR ember glow.
4. **Final Composite**:
   - ACES Filmic tone mapping (`THREE.ACESFilmicToneMapping`, `toneMappingExposure = 1.08`), subtle radial vignette, and 2.5% animated film grain.
