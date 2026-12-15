---
name: playwright-webgl-qa-gate
description: Autonomous Playwright + Chrome DevTools visual, computed-style, WebGL error, FPS, and wire-payload verification loop.
disable-slash-command: false
---

# Playwright WebGL QA & Performance Gate

## Mandatory Checks (Executed by `scripts/verify-build.mjs`)
1. **Zero Console & Page Errors**: Fail immediately on any `console.error`, `pageerror`, or `WEBGL_CONTEXT_LOST`.
2. **Canvas Health**: Assert `<canvas>` exists, `width > 0`, `height > 0`, and non-blank pixel variance (rejects all-black or all-white broken shaders).
3. **6-Stage Visual Sweep**: Programmatically drive `window.__SIGNAL_ZERO__.jumpToProgress(p)` for `p ∈ [0.02, 0.25, 0.48, 0.64, 0.84, 0.98]` and save PNG screenshots at both `1920x1080` (desktop) and `390x844` (mobile) into `app/qa-artifacts/`.
4. **Landmark Interaction Test**: At `p = 0.84`, trigger project inspection for `vinyldeck`, verify drawer opens, verify title and GitHub link render cleanly, and capture screenshot.
5. **Performance & Payload Budget**: Measure 60-frame `requestAnimationFrame` delta average (target >= 55 FPS on local GPU, >= 25 FPS under SwiftShader headless fallback) and assert total transferred bytes <= 18 MB.
