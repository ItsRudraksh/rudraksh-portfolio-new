---
trigger: glob
globs: "**/*.glsl, **/*.vert, **/*.frag, **/*.ts, **/*.tsx"
---

# WebGL2 & GLSL Performance Rules (60/120Hz Target)

1. **Early Discard**: In burn/alpha-cutout fragment shaders (`burn.frag.glsl`), `if (mask < threshold) discard;` MUST execute before lighting, noise, or texture lookups.
2. **No Per-Frame Allocations**: Never allocate `new THREE.Vector3()`, `new THREE.Matrix4()`, or `new Float32Array()` inside `requestAnimationFrame` / `tick()`. Pre-allocate scratch objects at module or class scope.
3. **Precision & Compression**: Use `precision highp float;` for UV/world math, `mediump` for color interpolation. All `.glb` meshes MUST be Draco-compressed; all >512px textures MUST be WebP or KTX2 ETC1S.
4. **Texture Upload Stutter Prevention**: Upload large (>1024px) textures lazily or via `renderer.initTexture()` during the Stage 1 frost gate so Stage 5 entry has zero frame drops.
5. **Cleanup**: Every geometry, material, render target, and event listener MUST implement `.dispose()` on unmount.
