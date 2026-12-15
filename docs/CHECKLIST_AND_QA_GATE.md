# SIGNAL // ZERO — Autonomous Agent Verification & QA Gate

The lead orchestrator and `qa-perf-auditor` MUST verify every single item below before declaring the project complete. Do NOT check a box based on assumptions — every box requires command output or screenshot evidence in `app/qa-artifacts/`.

## Functional & Visual Gates
- [ ] **1. Clean Production Build**: `npm run build` in `app/` succeeds with 0 TypeScript errors and 0 Vite bundler warnings/errors.
- [ ] **2. Zero Runtime Errors**: Playwright (`scripts/verify-build.mjs`) records `0` `console.error`, `0` uncaught `pageerror`, and `0` WebGL shader compile/link errors across all 6 stages.
- [ ] **3. Stage 1 Frost Gate (`t=0.02`)**: Frosted ice sheet renders cleanly over emerald 3D hand/monolith; simulated pointer drag creates visible melted reveal ring.
- [ ] **4. Stage 2 Crimson Refraction (`t=0.25`)**: Deep crimson backdrop + refractive glass shards with visible RGB chromatic edge dispersion; no black/missing FBO artifacts.
- [ ] **5. Stage 3 Blueprint Burn (`t=0.48`)**: Engineering plates show active FBM burn frontier with glowing orange ember edge (`#FF5A1F`) and clean alpha `discard`.
- [ ] **6. Stage 4 Portal Breach (`t=0.64`)**: Shatter shards + tunnel dolly transition cleanly without z-fighting or sudden pop-in.
- [ ] **7. Stage 5 Architect's Citadel (`t=0.84`)**: Sunlit isometric island renders with all 6 real project landmarks (`vinyldeck`, `cadence`, `kinema`, `sketchsql`, `voxa`, `unilens`) visible and clickable.
- [ ] **8. Project Inspection Drawer**: Clicking a Citadel landmark opens the glass drawer populated from `docs/PROJECTS_DATA.json` with working GitHub & Live Demo links.
- [ ] **9. Stage 6 Open Frequency (`t=0.98`)**: Floating glass dock displays contact email (`rudrakshkapoor2004@gmail.com`), GitHub, LinkedIn, X, and Replay button without clipping.
- [ ] **10. Mobile Responsive Layout (`390x844`)**: No horizontal overflow, readable typography, touch-swipe scroll works, and HUD never obscures the central focal subject.

## Performance & Asset Gates
- [ ] **11. Frame Rate & Adaptive Quality**: Smooth >= 55 FPS on RTX 3050 desktop (and clean graceful DPR scaling via `AdaptiveQuality.ts`).
- [ ] **12. Wire Payload Budget**: Total initial page transfer <= 18 MB; all `.glb` files Draco-compressed; all textures WebP or KTX2.
