---
name: virtual-scroll-audio-engine
description: Smooth damped virtual scroll state machine (wheel/touch/keyboard) and zero-dependency procedural Web Audio API soundscape engine.
disable-slash-command: false
---

# Virtual Scroll & Procedural Web Audio Engine

## Virtual Scroll Contract (`src/core/VirtualScroll.ts`)
- Normalized progress `t ∈ [0.0, 1.0]` with exponential damping `current += (target - current) * (1 - Math.exp(-lambda * dt))` (`lambda = 7.5` for buttery 60Hz and 120Hz frame-rate-independent motion).
- Expose `velocity` (signed, clamped `[-1, 1]`) so shaders can skew FOV, chromatic aberration, and ember drift dynamically.
- Support: mouse wheel (normalized across trackpad/mouse `deltaMode`), touch swipe with inertia, keyboard (`ArrowDown`, `ArrowUp`, `PageDown`, `PageUp`, `Home`, `End`), and direct programmatic `jumpToStage(index)`.

## Procedural Web Audio Soundscape (`src/core/AudioEngine.ts`)
- Unlock `AudioContext` strictly on first user pointer/key interaction.
- Synthesize 5 lightweight layers (zero external MP3 bloat):
  1. **Frost Crackle**: Bandpass-filtered white noise bursts modulated by pointer velocity in Stage 1.
  2. **Crimson Sub-Drone**: Detuned 55Hz + 82.5Hz triangle oscillators through lowpass filter (`180Hz`) in Stage 2.
  3. **Blueprint Ember Hiss**: High-shelf filtered noise + soft resonant pops synced to `uBurnProgress` in Stage 3.
  4. **Portal Whoosh**: Sweeping resonant bandpass filter (`120Hz -> 1800Hz -> 240Hz`) coupled to scroll velocity in Stage 4.
  5. **Citadel Air Pad**: Warm major-9th sine/triangle harmonic pad (`C3, G3, B3, D4`) with slow LFO filter sweep in Stage 5–6.
