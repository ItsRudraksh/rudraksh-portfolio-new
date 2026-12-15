/**
 * Zero-dependency procedural Web Audio API soundscape engine for SIGNAL // ZERO.
 * Strictly gated behind explicit user gesture (`setAudioEnabled`) and disposes cleanly.
 */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private graphBuilt = false;
  private disposed = false;

  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  // Stage 1: Frost Crackle
  private frostGain: GainNode | null = null;
  private frostFilter: BiquadFilterNode | null = null;

  // Stage 2: Crimson Sub-Drone
  private crimsonGain: GainNode | null = null;
  private crimsonFilter: BiquadFilterNode | null = null;

  // Stage 3: Blueprint Ember Hiss
  private emberGain: GainNode | null = null;
  private emberFilter: BiquadFilterNode | null = null;

  // Stage 4: Portal Whoosh
  private portalGain: GainNode | null = null;
  private portalFilter: BiquadFilterNode | null = null;
  private portalOsc: OscillatorNode | null = null;

  // Stage 5-6: Citadel Air Pad
  private citadelGain: GainNode | null = null;
  private citadelFilter: BiquadFilterNode | null = null;

  private sources: AudioScheduledSourceNode[] = [];
  private noiseBuffer: AudioBuffer | null = null;
  private pluckStep = 0;

  public isAudioEnabled(): boolean {
    return this.enabled;
  }

  public async setAudioEnabled(enabled: boolean): Promise<boolean> {
    if (this.disposed) return false;

    if (!enabled) {
      this.enabled = false;
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.06);
      }
      return false;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    if (!this.graphBuilt) {
      this.buildGraph(this.ctx);
      this.graphBuilt = true;
    }

    this.enabled = this.ctx.state === 'running';
    if (this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.26, now, 0.14);
    }

    return this.enabled;
  }

  private buildGraph(ctx: AudioContext): void {
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -16;
    this.compressor.knee.value = 12;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.18;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.0001;
    this.masterGain.connect(this.compressor);
    this.compressor.connect(ctx.destination);

    // Pre-generate shared 2.5s textured white/pink noise buffer
    const sampleCount = Math.floor(ctx.sampleRate * 2.5);
    this.noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < sampleCount; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.22) * 0.7));
    }

    // 1. Frost Crackle
    const frostSrc = ctx.createBufferSource();
    frostSrc.buffer = this.noiseBuffer;
    frostSrc.loop = true;
    this.frostFilter = ctx.createBiquadFilter();
    this.frostFilter.type = 'bandpass';
    this.frostFilter.frequency.value = 2400;
    this.frostFilter.Q.value = 3.2;
    this.frostGain = ctx.createGain();
    this.frostGain.gain.value = 0;
    frostSrc.connect(this.frostFilter);
    this.frostFilter.connect(this.frostGain);
    this.frostGain.connect(this.masterGain);
    frostSrc.start();
    this.sources.push(frostSrc);

    // 2. Crimson Sub-Drone (55Hz + 82.5Hz triangle oscillators)
    this.crimsonFilter = ctx.createBiquadFilter();
    this.crimsonFilter.type = 'lowpass';
    this.crimsonFilter.frequency.value = 180;
    this.crimsonFilter.Q.value = 2.0;
    this.crimsonGain = ctx.createGain();
    this.crimsonGain.gain.value = 0;

    const oscA = ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.value = 55;
    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 82.5;
    oscB.detune.value = 4;

    oscA.connect(this.crimsonFilter);
    oscB.connect(this.crimsonFilter);
    this.crimsonFilter.connect(this.crimsonGain);
    this.crimsonGain.connect(this.masterGain);
    oscA.start();
    oscB.start();
    this.sources.push(oscA, oscB);

    // 3. Blueprint Ember Hiss
    const emberSrc = ctx.createBufferSource();
    emberSrc.buffer = this.noiseBuffer;
    emberSrc.loop = true;
    const emberShelf = ctx.createBiquadFilter();
    emberShelf.type = 'highshelf';
    emberShelf.frequency.value = 3000;
    emberShelf.gain.value = 5;
    this.emberFilter = ctx.createBiquadFilter();
    this.emberFilter.type = 'bandpass';
    this.emberFilter.frequency.value = 1400;
    this.emberFilter.Q.value = 1.4;
    this.emberGain = ctx.createGain();
    this.emberGain.gain.value = 0;

    const emberWarm = ctx.createOscillator();
    emberWarm.type = 'sine';
    emberWarm.frequency.value = 110;
    const emberWarmGain = ctx.createGain();
    emberWarmGain.gain.value = 0.08;

    emberSrc.connect(emberShelf);
    emberShelf.connect(this.emberFilter);
    this.emberFilter.connect(this.emberGain);
    emberWarm.connect(emberWarmGain);
    emberWarmGain.connect(this.emberGain);
    this.emberGain.connect(this.masterGain);
    emberSrc.start();
    emberWarm.start();
    this.sources.push(emberSrc, emberWarm);

    // 4. Portal Whoosh
    const portalSrc = ctx.createBufferSource();
    portalSrc.buffer = this.noiseBuffer;
    portalSrc.loop = true;
    this.portalFilter = ctx.createBiquadFilter();
    this.portalFilter.type = 'bandpass';
    this.portalFilter.frequency.value = 260;
    this.portalFilter.Q.value = 4.2;
    this.portalGain = ctx.createGain();
    this.portalGain.gain.value = 0;

    this.portalOsc = ctx.createOscillator();
    this.portalOsc.type = 'sine';
    this.portalOsc.frequency.value = 68;
    const portalOscGain = ctx.createGain();
    portalOscGain.gain.value = 0.14;

    portalSrc.connect(this.portalFilter);
    this.portalFilter.connect(this.portalGain);
    this.portalOsc.connect(portalOscGain);
    portalOscGain.connect(this.portalGain);
    this.portalGain.connect(this.masterGain);
    portalSrc.start();
    this.portalOsc.start();
    this.sources.push(portalSrc, this.portalOsc);

    // 5. Citadel Air Pad (C3, G3, B3, D4 major-9th harmonic bed + slow LFO sweep)
    this.citadelFilter = ctx.createBiquadFilter();
    this.citadelFilter.type = 'lowpass';
    this.citadelFilter.frequency.value = 620;
    this.citadelFilter.Q.value = 0.8;
    this.citadelGain = ctx.createGain();
    this.citadelGain.gain.value = 0;

    const padNotes = [130.81, 196.0, 246.94, 293.66];
    for (let i = 0; i < padNotes.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = padNotes[i];
      osc.detune.value = (i - 1.5) * 3.5;
      const g = ctx.createGain();
      g.gain.value = 0.16;
      osc.connect(g);
      g.connect(this.citadelFilter);
      osc.start();
      this.sources.push(osc);
    }

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 210;
    lfo.connect(lfoGain);
    lfoGain.connect(this.citadelFilter.frequency);
    lfo.start();
    this.sources.push(lfo);

    this.citadelFilter.connect(this.citadelGain);
    this.citadelGain.connect(this.masterGain);
  }

  public update(progress: number, velocity: number, pointerSpeed: number, burnProgress: number): void {
    if (!this.enabled || !this.ctx || !this.graphBuilt || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const absVel = Math.min(1, Math.abs(velocity));
    const pSpeed = Math.min(1, pointerSpeed);

    // Crossfaded stage weights aligned to [0.16, 0.33, 0.52, 0.66]
    const w1 = 1 - smoothstep(0.13, 0.19, progress);
    const w2 = smoothstep(0.13, 0.19, progress) * (1 - smoothstep(0.30, 0.36, progress));
    const w3 = smoothstep(0.30, 0.36, progress) * (1 - smoothstep(0.49, 0.55, progress));
    const w4 = smoothstep(0.49, 0.55, progress) * (1 - smoothstep(0.63, 0.69, progress));
    const w5 = smoothstep(0.63, 0.71, progress);

    if (this.frostGain && this.frostFilter) {
      this.frostGain.gain.setTargetAtTime(w1 * (0.08 + pSpeed * 0.32 + absVel * 0.15), now, 0.05);
      this.frostFilter.frequency.setTargetAtTime(1900 + pSpeed * 2400, now, 0.06);
    }

    if (this.crimsonGain && this.crimsonFilter) {
      this.crimsonGain.gain.setTargetAtTime(w2 * 0.38, now, 0.08);
      this.crimsonFilter.frequency.setTargetAtTime(150 + pSpeed * 90 + absVel * 110, now, 0.08);
    }

    if (this.emberGain && this.emberFilter) {
      const b = Math.max(0.1, Math.min(1, burnProgress));
      this.emberGain.gain.setTargetAtTime(w3 * (0.14 + b * 0.24), now, 0.07);
      this.emberFilter.frequency.setTargetAtTime(1100 + b * 1400, now, 0.08);
    }

    if (this.portalGain && this.portalFilter && this.portalOsc) {
      const portalLocal = Math.max(0, Math.min(1, (progress - 0.52) / 0.14));
      const sweep = Math.sin(portalLocal * Math.PI);
      this.portalGain.gain.setTargetAtTime(w4 * (0.18 + sweep * 0.34 + absVel * 0.22), now, 0.05);
      this.portalFilter.frequency.setTargetAtTime(140 + sweep * 1620 + absVel * 400, now, 0.05);
      this.portalOsc.frequency.setTargetAtTime(64 + sweep * 68, now, 0.06);
    }

    if (this.citadelGain) {
      this.citadelGain.gain.setTargetAtTime(w5 * 0.32, now, 0.12);
    }
  }

  public playHoverChime(): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(987.77, now);
    osc.frequency.exponentialRampToValueAtTime(1318.51, now + 0.07);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playClickChime(): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(659.25, now);
    osc.frequency.exponentialRampToValueAtTime(1318.51, now + 0.11);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playWaterPluck(): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const notes = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
    const freq = notes[this.pluckStep++ % notes.length];
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const gOver = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2.0, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    gOver.gain.setValueAtTime(0.0001, now);
    gOver.gain.linearRampToValueAtTime(0.045, now + 0.004);
    gOver.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(g);
    overtone.connect(gOver);
    g.connect(this.masterGain);
    gOver.connect(this.masterGain);
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.44);
    overtone.stop(now + 0.18);
  }

  public playToyFeedback(projectId: string): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (projectId === 'cadence') {
      // Tactile mechanical switch thock
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.045);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.07);

      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1650, now);
        bp.Q.setValueAtTime(2.5, now);
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(0.16, now + 0.002);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.masterGain);
        src.start(now, Math.random() * 0.8, 0.04);
      }
      return;
    }

    if (projectId === 'vinyldeck') {
      // Warm 33.33 RPM cue tone
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(196, now);
      osc.frequency.exponentialRampToValueAtTime(293.66, now + 0.18);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.15, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.36);
      return;
    }

    if (projectId === 'sketchsql') {
      // Twin-step data conduit pulse
      const freqs = [440, 659.25, 880];
      freqs.forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const t0 = now + idx * 0.045;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.09, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t0);
        osc.stop(t0 + 0.13);
      });
      return;
    }

    if (projectId === 'voxa') {
      // Acoustic formant chime
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(329.63, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.24);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.13, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.37);
      return;
    }

    // Default (kinema / unilens): crisp harmonic chime
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(projectId === 'kinema' ? 523.25 : 587.33, now);
    osc.frequency.exponentialRampToValueAtTime(projectId === 'kinema' ? 987.77 : 880, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.13, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    for (const src of this.sources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already-stopped audio sources
      }
    }
    this.sources.length = 0;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.noiseBuffer = null;
    this.masterGain = null;
    this.compressor = null;
  }
}
