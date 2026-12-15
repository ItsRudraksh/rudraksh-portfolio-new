# GEMINI.md — Gemini 4 Hydrogen (`xhigh`) Directives

1. **Read First**: Before writing any code, inspect `docs/CONCEPT_AND_STORYBOARD.md`, `docs/DESIGN_SYSTEM.md`, `docs/HARDWARE_AND_PIPELINE_SPEC.md`, `docs/PROJECTS_DATA.json`, and `docs/CHECKLIST_AND_QA_GATE.md`.
2. **Use Your Skills**: Activate the 5 core custom skills (`signal-zero-director`, `blender-rtx3050-pipeline`, `glsl-postprocessing-craft`, `virtual-scroll-audio-engine`, `playwright-webgl-qa-gate`) alongside the curated Three.js, GSAP, Blender, Cinematic, and Audio skills in `.agents/skills/`.
3. **Never Fake It**:
   - Do NOT replace the 3D WebGL stages with static images or CSS-only fallbacks. The baseline textures/storyboards in `assets/` are starting baselines and textures — you MUST build the real Three.js FBO shaders, procedural/Blender `.glb` meshes, virtual scroll physics, and interactive Citadel.
   - Do NOT invent fake GitHub repos. Use only the real projects in `docs/PROJECTS_DATA.json`.
   - Do NOT guess UI registry slugs. Use only the verified slugs in `scripts/install-ui-components.ps1` and `starter-scaffold/components.json`.
4. **Verification Is Mandatory**: Never declare the build complete until `pwsh -File scripts/verify-all.ps1` exits with code `0` and all 8 visual/performance gates in `docs/CHECKLIST_AND_QA_GATE.md` are verified via live browser screenshots.
