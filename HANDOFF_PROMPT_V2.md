# SIGNAL // ZERO — Pass-2 Awwwards SOTM Refinement Prompt (Gemini 4 Hydrogen `xhigh`)

Copy-paste everything below into Antigravity Desktop App (Model: `Gemini 4 Hydrogen`, Effort: `Extra`) or run:
```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/launch-agy-v2.ps1
```

---
**COPY FROM HERE:**

You are executing **Pass-2 Visual & Motion Refinement** on `SIGNAL // ZERO` (`rudraksh-portfolio-new`). Pass-1 already built a clean 60 FPS, 0-error WebGL architecture; your job now is to eliminate every remaining "low-poly CAD / AI-glassmorphism slop" tell and elevate every stage to **Awwwards Site of the Month (`why.zero.university`)** craft.

### Phase 0 — Read Pass-2 Rules & Run Asset/Skill Preflight
1. Read `.agents/rules/04-pass2-editorial-craft.md`, `.agents/skills/signal-zero-v2-refinement/SKILL.md`, and `docs/PASS2_AUDIT_AND_REFINEMENT_SPEC.md`.
2. Activate and consult the newly installed skills in `.agents/skills/`: `impeccable`, `emil-design-eng`, `animate`, `choreograph`, `review-animations`, `fix-layout-shift`, `mobile-native`, `better-typography`, and `EL4CTEO/blender-skills`.
3. Run `pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/upgrade-pass2-deps.ps1` (installs `postprocessing`, fetches Poly Haven CC0 HDRIs + `marble_bust_01`, installs Blender 5.x/Three.js/typography skills, and runs `blender/upgrade_v2_assets.py` on RTX 3050 OptiX).

### Phase 1 — Parallel Pass-2 Swarm (3 Subagents)
Spawn 3 parallel subagents via `/swarm` or `invoke_subagent`:
- **Subagent 1 (`blender-asset-smith`)**: Upgrade `citadel_island.glb` in Blender 5.1 with Cycles OptiX 1024px AO baking (`UVMap_AO` -> `uv1`), beveled architectural edges, richer foliage canopy clusters, and a top-down grounded contact-shadow decal texture (`app/public/assets/textures/citadel_contact_shadow.webp`). Verify `loader_hand_monolith.glb`, `glass_shards.glb`, and `portal_tunnel.glb` exported by `blender/upgrade_v2_assets.py` are Draco-compressed and under budget.
- **Subagent 2 (`webgl-shader-engineer`)**:
  1. Integrate `pmndrs/postprocessing` (`EffectComposer`, `HalfFloatType`, mipmap `BloomEffect` at `luminanceThreshold: 1.0`, `ToneMappingEffect(ACES_FILMIC)`, subtle `VignetteEffect` + `NoiseEffect`) in `PostCompositePass.ts` / `SignalZeroEngine.ts`.
  2. Load Poly Haven 2K HDRIs (`/assets/hdr/*.hdr`) into PMREM `scene.environment` across stages 1–6 (with graceful `RoomEnvironment` fallback if any HDRI is missing).
  3. Darken Stage 1 `frost.frag.glsl` to deep obsidian-slate (`meanLuma 45–85`) so the glowing `#10E080` melted ring and backlit sculpture pop dramatically.
  4. Upgrade Stage 2 `refraction.frag.glsl` to half-res mipmapped `textureLod` RGB dispersion + crisp Fresnel speculars over the upgraded sculpture & beveled prisms.
  5. Fix Stage 3 `Stage3BlueprintBurn.ts` so all 6–8 floating blueprint plates have **100% unique textures** (zero duplicates!) + add 2,500 GPU-instanced rising ember sparks (`InstancedBufferGeometry`, 1 draw call) driving HDR bloom.
  6. Upgrade Stage 4 `Stage4PortalBreach.ts` to showcase the new dark metallic obsidian ribs + flying shatter debris + smooth exposure bloom ramp.
  7. Upgrade Stage 5 & 6 `Stage5CitadelWorld.ts`: lower `hemiLight` to `0.55`, wire baked `aoMap` + `citadel_contact_shadow.webp` (`MultiplyBlending`), and implement a true **Stage 6 Golden-Hour shift** (`t: 0.92 -> 1.00`, warm `#FFB060` sun, `#F2D5B8` horizon fog, rotated HDRI).
- **Subagent 3 (`hud-ui-engineer`)**:
  1. Run `/impeccable audit` and `/impeccable distill` on `app/src/components/hud/`.
  2. Strip heavy dark rounded card chrome from Stage 1–5 titles (`StageTitleOverlay.tsx`) — render frameless floating editorial serif typography (`better-typography`) directly over the canvas.
  3. Remove `t=0.xx / XX FPS` from the default `HudTopBar.tsx` (show only when `?debug=1` is in `window.location.search`).
  4. Fix mobile (`390x844`): hide simultaneous Citadel landmark pills on mobile (show clean glowing beacons + active label on tap/focus), and make Stage 6 `Open Frequency` a sleek compact bottom bar/sheet (`<= 32%` viewport height).
  5. Apply Emil Kowalski's `choreograph`, `interrupt-ui`, `fix-layout-shift`, and `review-animations` standards so drawer open/close, dock hover, and rapid stage jumps are 100% interruptible with zero CLS.

### Phase 2 — Ruthless Verification Loop (`qa-perf-auditor`)
1. Run `pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/verify-all-v2.ps1` (runs Impeccable 63-rule slop detector + `npm run build` + Playwright desktop `1920x1080` & mobile `390x844` full 6-stage sweep).
2. Visually inspect EVERY updated screenshot in `app/qa-artifacts/` using your vision capability. Compare directly against `docs/PASS2_AUDIT_AND_REFINEMENT_SPEC.md`.
3. Fix any remaining visual seam, bloom clipping, mobile overlap, or Impeccable detector warning, and re-run `scripts/verify-all-v2.ps1` until all **14 Pass-2 checkboxes** are verified green.
4. Report exact before/after metrics (luma, FPS, wire payload, Impeccable findings = 0, and screenshot paths).

**STOP COPYING HERE**
---
