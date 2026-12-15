---
trigger: always_on
---

# Global Production Contract (SIGNAL // ZERO)

1. **Single-Canvas WebGL Authority**: Never mount multiple `<canvas>` contexts for stages 1–5. Use one persistent WebGL2 `THREE.WebGLRenderer` with scene/pass orchestration driven by `VirtualScroll.ts` normalized progress `t ∈ [0.0, 1.0]`.
2. **Real Data Only**: All portfolio project cards, Citadel landmarks, and links MUST come verbatim from `docs/PROJECTS_DATA.json`. Never invent placeholder projects or fake URLs.
3. **Zero-Regression Visual Discipline**: Every stage must match the mood, palette, and silhouette of its corresponding storyboard keyframe in `assets/storyboard/`.
4. **No Blocking Interactive Prompts**: Every shell command MUST run unattended in PowerShell 7.7.0.
