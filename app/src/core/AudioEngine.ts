import * as THREE from 'three';

/**
 * Zero-dependency procedural Web Audio API soundscape engine for SIGNAL // ZERO V6.
 * Features a procedural 1.6s stereo impulse-response Convolver reverb, C minor -> Cmaj9
 * harmonic lock, Stage 3 Poisson ember crackle, laser-etch foley, 4 Citadel HRTF
 * 3D PannerNodes synced to camera, VinylDeck 9.6s groove/scratch, Cadence switches,
 * SketchSQL 808 slam, Kinema orbital riser, Meta Shrine pop, and Voxa formant tracker.
 */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private userMuted = false;
  private graphBuilt = false;
  private disposed = false;

  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private convolver: ConvolverNode | null = null;
  private reverbReturnGain: GainNode | null = null;

  // Stage 1: Frost Crackle + Low Glass Groan
  private frostGain: GainNode | null = null;
  private frostFilter: BiquadFilterNode | null = null;
  private frostGroanGain: GainNode | null = null;
  private frostGroanFilter: BiquadFilterNode | null = null;

  // Stage 2: Crimson Sub-Drone (C minor)
  private crimsonGain: GainNode | null = null;
  private crimsonFilter: BiquadFilterNode | null = null;

  // Stage 3: Blueprint Ember Hiss + Poisson Crackle
  private emberGain: GainNode | null = null;
  private emberFilter: BiquadFilterNode | null = null;
  private emberCrackleCooldown = 0;

  // Stage 4: Portal Whoosh
  private portalGain: GainNode | null = null;
  private portalFilter: BiquadFilterNode | null = null;
  private portalOsc: OscillatorNode | null = null;

  // Stage 5-6: Citadel Air Pad (Cmaj9)
  private citadelGain: GainNode | null = null;
  private citadelFilter: BiquadFilterNode | null = null;

  // Stage 6: Laser Etch Foley
  private laserGain: GainNode | null = null;
  private laserFilter: BiquadFilterNode | null = null;
  private laserToneOsc: OscillatorNode | null = null;
  private laserSparkCooldown = 0;

  // Spatial 3D HRTF PannerNodes & Citadel Motifs
  private vinylPanner: PannerNode | null = null;
  private cadencePanner: PannerNode | null = null;
  private voxaPanner: PannerNode | null = null;
  private shorelinePanner: PannerNode | null = null;
  private vinylMotifGain: GainNode | null = null;
  private cadenceMotifGain: GainNode | null = null;
  private voxaMotifGain: GainNode | null = null;
  private shorelineMotifGain: GainNode | null = null;
  private cadencePingTimer = 0;
  private cadencePingStep = 0;
  private readonly listenerPos = new THREE.Vector3();
  private readonly listenerFwd = new THREE.Vector3();
  private readonly listenerUp = new THREE.Vector3();

  private sources: AudioScheduledSourceNode[] = [];
  private noiseBuffer: AudioBuffer | null = null;
  private pluckStep = 0;

  // VinylDeck 9.6s procedural stereo groove + reverse scratch buffers
  private vinylForwardBuffer: AudioBuffer | null = null;
  private vinylReverseBuffer: AudioBuffer | null = null;
  private vinylMasterGain: GainNode | null = null;
  private vinylFilter: BiquadFilterNode | null = null;
  private vinylFwdGain: GainNode | null = null;
  private vinylRevGain: GainNode | null = null;
  private vinylFwdSrc: AudioBufferSourceNode | null = null;
  private vinylRevSrc: AudioBufferSourceNode | null = null;
  private vinylPlaying = false;
  private pendingVinylStart = false;

  // Voxa Web Speech + Formant AnalyserNode + deterministic cadence envelope
  private voxaAnalyser: AnalyserNode | null = null;
  private voxaFreqData: Uint8Array<ArrayBuffer> | null = null;
  private voxaFormantGain: GainNode | null = null;
  private voxaFormantFilter: BiquadFilterNode | null = null;
  private voxaOscs: OscillatorNode[] = [];
  private voxaSpeaking = false;
  private voxaSpeechSynthActive = false;
  private voxaStartMs = 0;
  private voxaDurationSec = 0;
  private voxaBoundaryBoost = 0;
  private voxaLastSampleMs = 0;
  private voxaSeed = 1.0;
  private voxaCallback: ((amp: number, speaking: boolean) => void) | null = null;

  public isAudioEnabled(): boolean {
    return this.enabled;
  }

  public isVoxaSpeaking(): boolean {
    return this.voxaSpeaking;
  }

  private async ensureContextAndResume(): Promise<boolean> {
    if (this.disposed) return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (!this.graphBuilt) {
        this.buildGraph(this.ctx);
        this.graphBuilt = true;
      }
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
    } catch {
      return false;
    }

    if (this.disposed || !this.ctx) return false;
    this.enabled = this.ctx.state === 'running';
    if (this.enabled && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.26, now, 0.12);
    }
    if (this.enabled && this.pendingVinylStart) {
      this.pendingVinylStart = false;
      this.startVinylGroove();
    }
    return this.enabled;
  }

  /**
   * Unlocks Web Audio from a playable shrine interaction unless the user explicitly muted.
   */
  public async unlockFromGestureIfNotMuted(): Promise<boolean> {
    if (this.disposed || this.userMuted) return this.enabled;
    if (this.enabled && this.ctx?.state === 'running') return true;
    return this.ensureContextAndResume();
  }

  public async setAudioEnabled(enabled: boolean): Promise<boolean> {
    if (this.disposed) return false;

    if (!enabled) {
      this.userMuted = true;
      this.enabled = false;
      this.pendingVinylStart = false;
      this.stopVinylGroove();
      this.stopVoxa();
      if (this.ctx) {
        try {
          const now = this.ctx.currentTime;
          if (this.masterGain) {
            this.masterGain.gain.cancelScheduledValues(now);
            this.masterGain.gain.setTargetAtTime(0.0001, now, 0.06);
          }
          if (this.laserGain) {
            this.laserGain.gain.cancelScheduledValues(now);
            this.laserGain.gain.setTargetAtTime(0.0001, now, 0.02);
          }
        } catch {
          // Ignore gain automation error on closed context
        }
      }
      return false;
    }

    this.userMuted = false;
    return this.ensureContextAndResume();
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

    // 0. Procedural 1.6s Stereo Impulse-Response Convolver Reverb (0 KB external audio)
    this.convolver = ctx.createConvolver();
    this.convolver.buffer = this.createStereoReverbIR(ctx, 1.6);
    this.reverbReturnGain = ctx.createGain();
    this.reverbReturnGain.gain.value = 0.22;
    this.convolver.connect(this.reverbReturnGain);
    this.reverbReturnGain.connect(this.masterGain);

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

    // 1. Stage 1 Frost Friction (High-Q crystalline hiss 3800-6200Hz + 95Hz glass groan)
    const frostSrc = ctx.createBufferSource();
    frostSrc.buffer = this.noiseBuffer;
    frostSrc.loop = true;
    this.frostFilter = ctx.createBiquadFilter();
    this.frostFilter.type = 'bandpass';
    this.frostFilter.frequency.value = 3800;
    this.frostFilter.Q.value = 5.2;
    this.frostGain = ctx.createGain();
    this.frostGain.gain.value = 0;
    frostSrc.connect(this.frostFilter);
    this.frostFilter.connect(this.frostGain);
    this.frostGain.connect(this.masterGain);
    frostSrc.start();
    this.sources.push(frostSrc);

    this.frostGroanFilter = ctx.createBiquadFilter();
    this.frostGroanFilter.type = 'lowpass';
    this.frostGroanFilter.frequency.value = 120;
    this.frostGroanFilter.Q.value = 3.6;
    this.frostGroanGain = ctx.createGain();
    this.frostGroanGain.gain.value = 0;
    const groanOscA = ctx.createOscillator();
    groanOscA.type = 'triangle';
    groanOscA.frequency.value = 95;
    const groanOscB = ctx.createOscillator();
    groanOscB.type = 'sine';
    groanOscB.frequency.value = 95.8;
    const groanSubGain = ctx.createGain();
    groanSubGain.gain.value = 0.65;
    groanOscA.connect(this.frostGroanFilter);
    groanOscB.connect(groanSubGain);
    groanSubGain.connect(this.frostGroanFilter);
    this.frostGroanFilter.connect(this.frostGroanGain);
    this.frostGroanGain.connect(this.masterGain);
    const groanVerbSend = ctx.createGain();
    groanVerbSend.gain.value = 0.25;
    this.frostGroanGain.connect(groanVerbSend);
    groanVerbSend.connect(this.convolver);
    groanOscA.start();
    groanOscB.start();
    this.sources.push(groanOscA, groanOscB);

    // 2. Stage 2 Crimson Sub-Drone — C minor (65.41Hz C2 + 98.00Hz G2 + subtle 155.56Hz Eb3)
    this.crimsonFilter = ctx.createBiquadFilter();
    this.crimsonFilter.type = 'lowpass';
    this.crimsonFilter.frequency.value = 195;
    this.crimsonFilter.Q.value = 2.1;
    this.crimsonGain = ctx.createGain();
    this.crimsonGain.gain.value = 0;

    const oscA = ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.value = 65.41;
    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 98.0;
    oscB.detune.value = 3.5;
    const oscC = ctx.createOscillator();
    oscC.type = 'sine';
    oscC.frequency.value = 155.56;
    const oscCUndertone = ctx.createGain();
    oscCUndertone.gain.value = 0.28;

    oscA.connect(this.crimsonFilter);
    oscB.connect(this.crimsonFilter);
    oscC.connect(oscCUndertone);
    oscCUndertone.connect(this.crimsonFilter);
    this.crimsonFilter.connect(this.crimsonGain);
    this.crimsonGain.connect(this.masterGain);
    const crimsonVerbSend = ctx.createGain();
    crimsonVerbSend.gain.value = 0.28;
    this.crimsonGain.connect(crimsonVerbSend);
    crimsonVerbSend.connect(this.convolver);
    oscA.start();
    oscB.start();
    oscC.start();
    this.sources.push(oscA, oscB, oscC);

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
    emberWarm.frequency.value = 130.81; // C3 lock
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
    this.portalOsc.frequency.value = 65.41; // C2 lock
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

    // 5. Citadel Air Pad — Cmaj9 ([130.81, 164.81, 196.0, 246.94, 293.66]) + slow LFO sweep
    this.citadelFilter = ctx.createBiquadFilter();
    this.citadelFilter.type = 'lowpass';
    this.citadelFilter.frequency.value = 680;
    this.citadelFilter.Q.value = 0.8;
    this.citadelGain = ctx.createGain();
    this.citadelGain.gain.value = 0;

    const padNotes = [130.81, 164.81, 196.0, 246.94, 293.66];
    for (let i = 0; i < padNotes.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = padNotes[i];
      osc.detune.value = (i - 2.0) * 3.0;
      const g = ctx.createGain();
      g.gain.value = 0.13;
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
    const citadelVerbSend = ctx.createGain();
    citadelVerbSend.gain.value = 0.36;
    this.citadelGain.connect(citadelVerbSend);
    citadelVerbSend.connect(this.convolver);

    // 6. Stage 6 Laser Etch Foley Bus (2100-3500Hz high-Q etch buzz + harmonic core)
    const laserSrc = ctx.createBufferSource();
    laserSrc.buffer = this.noiseBuffer;
    laserSrc.loop = true;
    this.laserFilter = ctx.createBiquadFilter();
    this.laserFilter.type = 'bandpass';
    this.laserFilter.frequency.value = 2600;
    this.laserFilter.Q.value = 6.8;
    this.laserGain = ctx.createGain();
    this.laserGain.gain.value = 0.0001;

    this.laserToneOsc = ctx.createOscillator();
    this.laserToneOsc.type = 'sawtooth';
    this.laserToneOsc.frequency.value = 1320;
    const laserToneFilter = ctx.createBiquadFilter();
    laserToneFilter.type = 'bandpass';
    laserToneFilter.frequency.value = 2400;
    laserToneFilter.Q.value = 3.2;
    const laserToneGain = ctx.createGain();
    laserToneGain.gain.value = 0.18;

    const laserModOsc = ctx.createOscillator();
    laserModOsc.type = 'sine';
    laserModOsc.frequency.value = 46;
    const laserModDepth = ctx.createGain();
    laserModDepth.gain.value = 240;
    laserModOsc.connect(laserModDepth);
    laserModDepth.connect(this.laserFilter.frequency);

    laserSrc.connect(this.laserFilter);
    this.laserFilter.connect(this.laserGain);
    this.laserToneOsc.connect(laserToneFilter);
    laserToneFilter.connect(laserToneGain);
    laserToneGain.connect(this.laserGain);
    this.laserGain.connect(this.masterGain);
    const laserVerbSend = ctx.createGain();
    laserVerbSend.gain.value = 0.24;
    this.laserGain.connect(laserVerbSend);
    laserVerbSend.connect(this.convolver);
    laserSrc.start();
    this.laserToneOsc.start();
    laserModOsc.start();
    this.sources.push(laserSrc, this.laserToneOsc, laserModOsc);

    // 7. Four Spatial 3D HRTF PannerNodes in Citadel
    this.vinylPanner = this.createCitadelPanner(ctx, -3.2, 0.4, 1.8);
    this.cadencePanner = this.createCitadelPanner(ctx, 3.0, 0.5, 1.6);
    this.voxaPanner = this.createCitadelPanner(ctx, 2.9, 0.6, -1.5);
    this.shorelinePanner = this.createCitadelPanner(ctx, 0.0, -0.4, 6.2);

    // Spatial Motif 1: VinylDeck subtle warm shimmer (C3 + G3 Rhodes shimmer)
    this.vinylMotifGain = ctx.createGain();
    this.vinylMotifGain.gain.value = 0.0001;
    const vinylShimmerA = ctx.createOscillator();
    vinylShimmerA.type = 'sine';
    vinylShimmerA.frequency.value = 261.63;
    const vinylShimmerB = ctx.createOscillator();
    vinylShimmerB.type = 'triangle';
    vinylShimmerB.frequency.value = 392.0;
    const vinylShimmerLp = ctx.createBiquadFilter();
    vinylShimmerLp.type = 'lowpass';
    vinylShimmerLp.frequency.value = 620;
    const vinylSubG = ctx.createGain();
    vinylSubG.gain.value = 0.35;
    vinylShimmerA.connect(vinylShimmerLp);
    vinylShimmerB.connect(vinylSubG);
    vinylSubG.connect(vinylShimmerLp);
    vinylShimmerLp.connect(this.vinylMotifGain);
    this.vinylMotifGain.connect(this.vinylPanner);
    vinylShimmerA.start();
    vinylShimmerB.start();
    this.sources.push(vinylShimmerA, vinylShimmerB);

    // Spatial Motif 2: Cadence Cmaj9 tactile ping motif bus
    this.cadenceMotifGain = ctx.createGain();
    this.cadenceMotifGain.gain.value = 0.0001;
    this.cadenceMotifGain.connect(this.cadencePanner);

    // Spatial Motif 3: Voxa airy Cmaj9 breath motif
    this.voxaMotifGain = ctx.createGain();
    this.voxaMotifGain.gain.value = 0.0001;
    const voxaAirSrc = ctx.createBufferSource();
    voxaAirSrc.buffer = this.noiseBuffer;
    voxaAirSrc.loop = true;
    const voxaAirBp = ctx.createBiquadFilter();
    voxaAirBp.type = 'bandpass';
    voxaAirBp.frequency.value = 587.33; // D5 / 9th harmonic breath
    voxaAirBp.Q.value = 7.5;
    const voxaBreathOsc = ctx.createOscillator();
    voxaBreathOsc.type = 'sine';
    voxaBreathOsc.frequency.value = 659.25; // E5
    const voxaBreathOscG = ctx.createGain();
    voxaBreathOscG.gain.value = 0.14;
    voxaAirSrc.connect(voxaAirBp);
    voxaAirBp.connect(this.voxaMotifGain);
    voxaBreathOsc.connect(voxaBreathOscG);
    voxaBreathOscG.connect(this.voxaMotifGain);
    this.voxaMotifGain.connect(this.voxaPanner);
    voxaAirSrc.start();
    voxaBreathOsc.start();
    this.sources.push(voxaAirSrc, voxaBreathOsc);

    // Spatial Motif 4: Shoreline gentle band-passed lagoon surf swell
    this.shorelineMotifGain = ctx.createGain();
    this.shorelineMotifGain.gain.value = 0.0001;
    const surfSrc = ctx.createBufferSource();
    surfSrc.buffer = this.noiseBuffer;
    surfSrc.loop = true;
    const surfBp = ctx.createBiquadFilter();
    surfBp.type = 'bandpass';
    surfBp.frequency.value = 380;
    surfBp.Q.value = 0.75;
    const surfLfo = ctx.createOscillator();
    surfLfo.type = 'sine';
    surfLfo.frequency.value = 0.18;
    const surfLfoGain = ctx.createGain();
    surfLfoGain.gain.value = 160;
    surfLfo.connect(surfLfoGain);
    surfLfoGain.connect(surfBp.frequency);
    surfSrc.connect(surfBp);
    surfBp.connect(this.shorelineMotifGain);
    this.shorelineMotifGain.connect(this.shorelinePanner);
    surfSrc.start();
    surfLfo.start();
    this.sources.push(surfSrc, surfLfo);

    // 8. VinylDeck Bus -> Vinyl HRTF Panner
    this.vinylFilter = ctx.createBiquadFilter();
    this.vinylFilter.type = 'lowpass';
    this.vinylFilter.frequency.value = 5400;
    this.vinylFilter.Q.value = 0.85;

    this.vinylMasterGain = ctx.createGain();
    this.vinylMasterGain.gain.value = 0.0001;

    this.vinylFwdGain = ctx.createGain();
    this.vinylFwdGain.gain.value = 1;
    this.vinylRevGain = ctx.createGain();
    this.vinylRevGain.gain.value = 0;

    this.vinylFwdGain.connect(this.vinylFilter);
    this.vinylRevGain.connect(this.vinylFilter);
    this.vinylFilter.connect(this.vinylMasterGain);
    this.vinylMasterGain.connect(this.vinylPanner);

    // 9. Voxa Formant Analyser Bus -> Voxa HRTF Panner
    this.voxaAnalyser = ctx.createAnalyser();
    this.voxaAnalyser.fftSize = 128;
    this.voxaAnalyser.smoothingTimeConstant = 0.72;
    const freqBuffer = new ArrayBuffer(this.voxaAnalyser.frequencyBinCount);
    this.voxaFreqData = new Uint8Array(freqBuffer);

    this.voxaFormantFilter = ctx.createBiquadFilter();
    this.voxaFormantFilter.type = 'bandpass';
    this.voxaFormantFilter.frequency.value = 780;
    this.voxaFormantFilter.Q.value = 2.4;

    this.voxaFormantGain = ctx.createGain();
    this.voxaFormantGain.gain.value = 0.0001;

    const voxaAudibleTrim = ctx.createGain();
    voxaAudibleTrim.gain.value = 0.16;

    this.voxaFormantGain.connect(this.voxaFormantFilter);
    this.voxaFormantFilter.connect(this.voxaAnalyser);
    this.voxaAnalyser.connect(voxaAudibleTrim);
    voxaAudibleTrim.connect(this.voxaPanner);
  }

  private createStereoReverbIR(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sr = ctx.sampleRate;
    const length = Math.floor(sr * durationSec);
    const buffer = ctx.createBuffer(2, length, sr);
    const chL = buffer.getChannelData(0);
    const chR = buffer.getChannelData(1);

    let b0L = 0;
    let b1L = 0;
    let b2L = 0;
    let b0R = 0;
    let b1R = 0;
    let b2R = 0;

    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const decay = Math.exp(-t * 3.6);
      const wL = Math.random() * 2 - 1;
      const wR = Math.random() * 2 - 1;

      b0L = 0.996 * b0L + wL * 0.032;
      b1L = 0.984 * b1L + wL * 0.034;
      b2L = 0.948 * b2L + wL * 0.048;

      b0R = 0.996 * b0R + wR * 0.032;
      b1R = 0.984 * b1R + wR * 0.034;
      b2R = 0.948 * b2R + wR * 0.048;

      const fadeIn = Math.min(1, t / 0.014);
      chL[i] = (b0L + b1L + b2L + wL * 0.14) * 0.42 * decay * fadeIn;
      chR[i] = (b0R + b1R + b2R + wR * 0.14) * 0.42 * decay * fadeIn;
    }

    // Crisp early architectural reflections
    const earlyTaps: Array<[number, number, number]> = [
      [0.014, 0.36, 0.12],
      [0.027, 0.14, 0.34],
      [0.043, 0.28, 0.16],
      [0.068, 0.11, 0.25],
      [0.095, 0.21, 0.09],
      [0.128, 0.08, 0.18],
    ];
    for (let k = 0; k < earlyTaps.length; k++) {
      const [tapSec, gainL, gainR] = earlyTaps[k];
      const idx = Math.floor(tapSec * sr);
      if (idx + 1 < length) {
        chL[idx] += gainL;
        chR[idx] += gainR;
      }
    }

    return buffer;
  }

  private createCitadelPanner(ctx: AudioContext, x: number, y: number, z: number): PannerNode {
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 2.2;
    panner.maxDistance = 45;
    panner.rolloffFactor = 1.15;
    if ('positionX' in panner && panner.positionX) {
      panner.positionX.value = x;
      panner.positionY.value = y;
      panner.positionZ.value = z;
    } else {
      (panner as PannerNode & { setPosition(px: number, py: number, pz: number): void }).setPosition(x, y, z);
    }
    if (this.masterGain) {
      panner.connect(this.masterGain);
    }
    if (this.convolver) {
      const send = ctx.createGain();
      send.gain.value = 0.18;
      panner.connect(send);
      send.connect(this.convolver);
    }
    return panner;
  }

  /**
   * Lazily generates a seamless 9.6-second stereo lo-fi/synth-bass vinyl groove
   * (Cm9 -> Abmaj7 -> Fm9 -> G7) plus a reversed buffer copy for back-cue scratching.
   */
  private ensureVinylBuffers(ctx: AudioContext): void {
    if (this.vinylForwardBuffer && this.vinylReverseBuffer) return;

    const sr = ctx.sampleRate;
    const duration = 9.6; // 4 bars @ 100 BPM (2.4s/bar)
    const length = Math.floor(sr * duration);
    const fwd = ctx.createBuffer(2, length, sr);
    const rev = ctx.createBuffer(2, length, sr);
    const chL = fwd.getChannelData(0);
    const chR = fwd.getChannelData(1);

    const chords: number[][] = [
      [130.81, 155.56, 196.0, 233.08, 293.66], // Cm9
      [103.83, 130.81, 155.56, 196.0, 233.08], // Abmaj7
      [87.31, 103.83, 130.81, 155.56, 196.0],  // Fm9
      [98.0, 123.47, 146.83, 174.61, 207.65],  // G7
    ];
    const bassRoots = [65.41, 51.91, 43.65, 49.0];
    const barDur = 2.4;
    const beatDur = 0.6;
    const twoPi = Math.PI * 2;

    let dustLp = 0;
    let crackleCooldown = 0;
    let crackleAmp = 0;

    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const barIdx = Math.min(3, Math.floor(t / barDur));
      const tBar = t - barIdx * barDur;
      const beatFloat = tBar / beatDur;
      const beatIdx = Math.floor(beatFloat);
      const tBeat = tBar - beatIdx * beatDur;

      // 1. Warm Rhodes/Electric Piano chord pad with bell attack & subtle L/R chorus
      const chord = chords[barIdx];
      const chordEnv = Math.min(1, tBar / 0.025) * (0.46 + 0.54 * Math.exp(-tBar * 1.15));
      let keysL = 0;
      let keysR = 0;
      for (let n = 0; n < chord.length; n++) {
        const f = chord[n];
        const shimmer = Math.exp(-tBar * 5.2) * 0.22;
        const pL = twoPi * (f - 0.35) * t;
        const pR = twoPi * (f + 0.35) * t;
        keysL += (Math.sin(pL) + shimmer * Math.sin(pL * 2.0)) * 0.15;
        keysR += (Math.sin(pR) + shimmer * Math.sin(pR * 2.0)) * 0.15;
      }
      keysL *= chordEnv;
      keysR *= chordEnv;

      // 2. Syncopated sub-bass synth groove
      const bassStep = tBar % 0.9;
      const bassEnv = Math.min(1, bassStep / 0.014) * Math.exp(-bassStep * 3.1);
      const bf = bassRoots[barIdx] * (beatIdx === 3 && tBeat > 0.3 ? 1.5 : 1.0);
      const bass =
        (Math.sin(twoPi * bf * t) * 0.78 + Math.sin(twoPi * bf * 2 * t) * 0.22) *
        bassEnv *
        0.34;

      // 3. Lo-fi kick (beats 0 and 2 + syncopated pickup)
      let kick = 0;
      const kickDist =
        beatIdx === 0 || beatIdx === 2
          ? tBeat
          : beatIdx === 1 && tBeat > 0.45
            ? tBeat - 0.45
            : 10;
      if (kickDist < 0.18) {
        const kf = 42 + 88 * Math.exp(-kickDist * 38);
        kick = Math.sin(twoPi * kf * kickDist) * Math.exp(-kickDist * 19) * 0.48;
      }

      // 4. Crisp lo-fi snare (beats 1 and 3)
      let snare = 0;
      if ((beatIdx === 1 || beatIdx === 3) && tBeat < 0.14) {
        const sNoise = Math.random() * 2 - 1;
        const sBody = Math.sin(twoPi * 195 * tBeat) * Math.exp(-tBeat * 34);
        snare = (sNoise * Math.exp(-tBeat * 28) * 0.28 + sBody * 0.18) * 0.72;
      }

      // 5. Swung eighth-note closed hat
      const eighthPhase = (tBar * 2) % beatDur;
      let hat = 0;
      if (eighthPhase < 0.045) {
        hat = (Math.random() * 2 - 1) * Math.exp(-eighthPhase * 95) * 0.095;
      }

      // 6. Dusty vinyl surface crackle & warmth
      const white = Math.random() * 2 - 1;
      dustLp = dustLp * 0.94 + white * 0.06;
      if (crackleCooldown <= 0 && Math.random() < 0.00055) {
        crackleAmp = (Math.random() > 0.5 ? 1 : -1) * (0.07 + Math.random() * 0.11);
        crackleCooldown = Math.floor(sr * 0.012);
      } else {
        crackleAmp *= 0.84;
        if (crackleCooldown > 0) crackleCooldown--;
      }
      const dust = dustLp * 0.055 + crackleAmp;

      // Loop boundary micro-fade (6ms) for zero click
      const edgeFade =
        i < 260 ? i / 260 : length - 1 - i < 260 ? (length - 1 - i) / 260 : 1.0;

      const sampleL = Math.tanh((keysL + bass + kick + snare + hat + dust) * 0.85) * edgeFade;
      const sampleR = Math.tanh((keysR + bass + kick + snare - hat * 0.7 + dust) * 0.85) * edgeFade;
      chL[i] = sampleL;
      chR[i] = sampleR;
    }

    const revL = rev.getChannelData(0);
    const revR = rev.getChannelData(1);
    for (let i = 0; i < length; i++) {
      revL[i] = chL[length - 1 - i];
      revR[i] = chR[length - 1 - i];
    }

    this.vinylForwardBuffer = fwd;
    this.vinylReverseBuffer = rev;
  }

  public startVinylGroove(): void {
    if (this.disposed || this.userMuted) return;
    if (!this.enabled || !this.ctx || !this.graphBuilt || this.ctx.state !== 'running') {
      this.pendingVinylStart = true;
      return;
    }
    this.pendingVinylStart = false;

    this.stopVinylSourcesOnly();
    this.ensureVinylBuffers(this.ctx);
    if (!this.vinylForwardBuffer || !this.vinylReverseBuffer) return;
    if (!this.vinylFwdGain || !this.vinylRevGain || !this.vinylMasterGain || !this.vinylFilter) {
      return;
    }

    const now = this.ctx.currentTime;
    const fwdSrc = this.ctx.createBufferSource();
    fwdSrc.buffer = this.vinylForwardBuffer;
    fwdSrc.loop = true;
    fwdSrc.playbackRate.setValueAtTime(1.0, now);
    fwdSrc.connect(this.vinylFwdGain);

    const revSrc = this.ctx.createBufferSource();
    revSrc.buffer = this.vinylReverseBuffer;
    revSrc.loop = true;
    revSrc.playbackRate.setValueAtTime(1.0, now);
    revSrc.connect(this.vinylRevGain);

    this.vinylFwdGain.gain.cancelScheduledValues(now);
    this.vinylFwdGain.gain.setValueAtTime(1.0, now);
    this.vinylRevGain.gain.cancelScheduledValues(now);
    this.vinylRevGain.gain.setValueAtTime(0.0, now);
    this.vinylFilter.frequency.setValueAtTime(5400, now);
    this.vinylFilter.Q.setValueAtTime(0.85, now);

    this.vinylMasterGain.gain.cancelScheduledValues(now);
    this.vinylMasterGain.gain.setValueAtTime(0.0001, now);
    this.vinylMasterGain.gain.setTargetAtTime(0.86, now, 0.14);

    fwdSrc.start(now);
    revSrc.start(now);
    this.vinylFwdSrc = fwdSrc;
    this.vinylRevSrc = revSrc;
    this.vinylPlaying = true;
  }

  private stopVinylSourcesOnly(): void {
    if (this.vinylFwdSrc) {
      try {
        this.vinylFwdSrc.stop();
        this.vinylFwdSrc.disconnect();
      } catch {
        // Ignore stopped buffer source
      }
      this.vinylFwdSrc = null;
    }
    if (this.vinylRevSrc) {
      try {
        this.vinylRevSrc.stop();
        this.vinylRevSrc.disconnect();
      } catch {
        // Ignore stopped buffer source
      }
      this.vinylRevSrc = null;
    }
  }

  public stopVinylGroove(): void {
    this.pendingVinylStart = false;
    this.vinylPlaying = false;
    if (!this.ctx || !this.vinylMasterGain) {
      this.stopVinylSourcesOnly();
      return;
    }
    try {
      const now = this.ctx.currentTime;
      this.vinylMasterGain.gain.cancelScheduledValues(now);
      this.vinylMasterGain.gain.setTargetAtTime(0.0001, now, 0.05);
    } catch {
      // Ignore closed context
    }
    this.stopVinylSourcesOnly();
  }

  /**
   * Modulates forward/reverse turntable playbackRate and resonant crackle filter
   * in real time as the user drags or releases the VinylDeck platter.
   */
  public setVinylScratch(rateNormalized: number, isDragging: boolean): void {
    if (!this.vinylPlaying || !this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    if (
      !this.vinylFwdSrc ||
      !this.vinylRevSrc ||
      !this.vinylFwdGain ||
      !this.vinylRevGain ||
      !this.vinylFilter ||
      !this.vinylMasterGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const absRate = Math.abs(rateNormalized);

    if (absRate < 0.04) {
      this.vinylFwdGain.gain.setTargetAtTime(0.0, now, 0.015);
      this.vinylRevGain.gain.setTargetAtTime(0.0, now, 0.015);
      this.vinylMasterGain.gain.setTargetAtTime(0.14, now, 0.02);
    } else if (rateNormalized >= 0) {
      const clampedRate = Math.max(0.08, Math.min(3.5, absRate));
      this.vinylFwdGain.gain.setTargetAtTime(1.0, now, 0.014);
      this.vinylRevGain.gain.setTargetAtTime(0.0, now, 0.014);
      this.vinylFwdSrc.playbackRate.setTargetAtTime(clampedRate, now, 0.016);
      this.vinylMasterGain.gain.setTargetAtTime(isDragging ? 0.96 : 0.86, now, 0.02);
    } else {
      const clampedRate = Math.max(0.1, Math.min(3.5, absRate));
      this.vinylFwdGain.gain.setTargetAtTime(0.0, now, 0.012);
      this.vinylRevGain.gain.setTargetAtTime(1.0, now, 0.012);
      this.vinylRevSrc.playbackRate.setTargetAtTime(clampedRate, now, 0.016);
      this.vinylMasterGain.gain.setTargetAtTime(0.98, now, 0.02);
    }

    if (isDragging) {
      const sweepHz = 780 + Math.min(1, absRate / 1.4) * 3400;
      this.vinylFilter.frequency.setTargetAtTime(sweepHz, now, 0.02);
      this.vinylFilter.Q.setTargetAtTime(3.8, now, 0.02);
    } else {
      this.vinylFilter.frequency.setTargetAtTime(5400, now, 0.06);
      this.vinylFilter.Q.setTargetAtTime(0.85, now, 0.06);
    }
  }

  public playTonearmDrop(): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Warm needle-drop sub thump
    const thump = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(102, now);
    thump.frequency.exponentialRampToValueAtTime(34, now + 0.09);
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.linearRampToValueAtTime(0.32, now + 0.005);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    thump.connect(tg);
    tg.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.14);

    // Stylus groove catch crackle burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2800, now);
      bp.Q.setValueAtTime(2.2, now);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.22, now + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      src.start(now, Math.random() * 0.7, 0.18);
    }
  }

  /**
   * 6 subtly distinct tuned mechanical keyboard switch acoustics (180Hz-245Hz thock + click transient),
   * spatialized via the Citadel Cadence HRTF PannerNode.
   */
  public playCadenceKey(keyIndex: number): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const idx = ((keyIndex % 6) + 6) % 6;
    const switchBaseFreqs = [180, 194, 208, 220, 232, 245];
    const startFreq = switchBaseFreqs[idx];
    const endFreq = 68 + idx * 4.5;
    const now = this.ctx.currentTime;
    const dest: AudioNode = this.cadencePanner ?? this.masterGain;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.048);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.075);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1550 + idx * 145, now);
      bp.Q.setValueAtTime(2.6, now);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.24, now + 0.002);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      src.start(now, Math.random() * 0.9, 0.04);
    }
  }

  /**
   * Heavy sub-bass 808 slam (110Hz -> 30Hz) + crystalline holographic chord shimmer.
   */
  public playSketchSqlSlam(): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 808 Sub Impact
    const sub = this.ctx.createOscillator();
    const subPunch = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + 0.38);

    subPunch.type = 'triangle';
    subPunch.frequency.setValueAtTime(165, now);
    subPunch.frequency.exponentialRampToValueAtTime(42, now + 0.14);

    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.45, now + 0.006);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);

    sub.connect(subGain);
    subPunch.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    subPunch.start(now);
    sub.stop(now + 0.46);
    subPunch.stop(now + 0.16);

    // Crystalline Holographic Chord Shimmer
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    for (let i = 0; i < chord.length; i++) {
      const t0 = now + 0.03 + i * 0.028;
      const osc = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(chord[i], t0);
      cg.gain.setValueAtTime(0.0001, t0);
      cg.gain.linearRampToValueAtTime(0.075, t0 + 0.012);
      cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
      osc.connect(cg);
      cg.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.44);
    }
  }

  /**
   * Upward orbital riser + atmospheric whoosh -> warm cosmic chime.
   */
  public playKinemaLaunch(): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const riser = this.ctx.createOscillator();
    const rg = this.ctx.createGain();
    riser.type = 'triangle';
    riser.frequency.setValueAtTime(92, now);
    riser.frequency.exponentialRampToValueAtTime(460, now + 0.62);
    rg.gain.setValueAtTime(0.0001, now);
    rg.gain.linearRampToValueAtTime(0.16, now + 0.12);
    rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
    riser.connect(rg);
    rg.connect(this.masterGain);
    riser.start(now);
    riser.stop(now + 0.7);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(280, now);
      bp.frequency.exponentialRampToValueAtTime(2600, now + 0.58);
      bp.Q.setValueAtTime(2.2, now);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.24, now + 0.15);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      src.start(now, 0.1, 0.78);
    }

    const chimes = [523.25, 783.99, 987.77, 1318.51];
    for (let i = 0; i < chimes.length; i++) {
      const t0 = now + 0.42 + i * 0.05;
      const osc = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(chimes[i], t0);
      cg.gain.setValueAtTime(0.0001, t0);
      cg.gain.linearRampToValueAtTime(0.09, t0 + 0.015);
      cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
      osc.connect(cg);
      cg.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.58);
    }
  }

  /**
   * Cheeky 180ms glitch zap + low rubbery pop for the 6th Meta Shrine.
   */
  public playMetaShrinePop(): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 180ms glitch zap
    const zap = this.ctx.createOscillator();
    const zg = this.ctx.createGain();
    zap.type = 'sawtooth';
    zap.frequency.setValueAtTime(1480, now);
    zap.frequency.exponentialRampToValueAtTime(190, now + 0.16);
    zg.gain.setValueAtTime(0.0001, now);
    zg.gain.linearRampToValueAtTime(0.14, now + 0.008);
    zg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    zap.connect(zg);
    zg.connect(this.masterGain);
    zap.start(now);
    zap.stop(now + 0.19);

    // Low rubbery pop
    const pop = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(135, now + 0.04);
    pop.frequency.exponentialRampToValueAtTime(320, now + 0.11);
    pop.frequency.exponentialRampToValueAtTime(92, now + 0.23);
    pg.gain.setValueAtTime(0.0001, now + 0.04);
    pg.gain.linearRampToValueAtTime(0.3, now + 0.06);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    pop.connect(pg);
    pg.connect(this.masterGain);
    pop.start(now + 0.04);
    pop.stop(now + 0.26);
  }

  /**
   * Speaks text via Web Speech API (if available) while simultaneously driving a
   * procedural formant bank through AnalyserNode + deterministic syllable cadence
   * fallback so Voxa rings and ocean shockwaves always pulse cleanly even headless.
   */
  public speakVoxa(text: string, onAmplitude?: (amp: number, speaking: boolean) => void): void {
    const trimmed = text.trim();
    if (!trimmed || this.disposed) return;

    this.stopVoxa();

    const words = Math.max(1, trimmed.split(/\s+/).filter(Boolean).length);
    this.voxaDurationSec = Math.max(1.6, words * 0.38);
    this.voxaStartMs = performance.now();
    this.voxaLastSampleMs = this.voxaStartMs;
    this.voxaSpeaking = true;
    this.voxaSpeechSynthActive = false;
    this.voxaBoundaryBoost = 0.85;
    this.voxaSeed = (trimmed.length * 0.37 + words * 1.13) % 7.0;
    this.voxaCallback = onAmplitude ?? null;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(trimmed);
        utter.rate = 1.02;
        utter.pitch = 0.96;
        utter.volume = this.userMuted ? 0 : 0.92;
        utter.onstart = () => {
          if (!this.voxaSpeaking) return;
          this.voxaSpeechSynthActive = true;
          this.voxaBoundaryBoost = 0.9;
        };
        utter.onboundary = () => {
          if (!this.voxaSpeaking) return;
          this.voxaBoundaryBoost = 1.0;
        };
        utter.onend = () => {
          this.voxaSpeechSynthActive = false;
        };
        utter.onerror = () => {
          this.voxaSpeechSynthActive = false;
        };
        window.speechSynthesis.speak(utter);
      } catch {
        this.voxaSpeechSynthActive = false;
      }
    }

    // Start procedural formant oscillator bank into AnalyserNode if Web Audio is active
    if (this.enabled && this.ctx && this.voxaFormantGain && this.voxaFormantFilter && this.ctx.state === 'running') {
      try {
        const now = this.ctx.currentTime;
        const freqs = [142, 284, 426];
        for (let i = 0; i < freqs.length; i++) {
          const osc = this.ctx.createOscillator();
          osc.type = i === 0 ? 'sawtooth' : 'triangle';
          osc.frequency.setValueAtTime(freqs[i], now);
          osc.connect(this.voxaFormantGain);
          osc.start(now);
          this.voxaOscs.push(osc);
        }
        this.voxaFormantGain.gain.cancelScheduledValues(now);
        this.voxaFormantGain.gain.setValueAtTime(0.0001, now);
        this.voxaFormantGain.gain.setTargetAtTime(0.24, now, 0.04);
      } catch {
        // Safe fallback to deterministic envelope
      }
    }
  }

  public stopVoxa(): void {
    const wasSpeaking = this.voxaSpeaking;
    this.voxaSpeaking = false;
    this.voxaSpeechSynthActive = false;
    this.voxaBoundaryBoost = 0;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore headless speech errors
      }
    }

    if (this.ctx && this.voxaFormantGain) {
      try {
        const now = this.ctx.currentTime;
        this.voxaFormantGain.gain.cancelScheduledValues(now);
        this.voxaFormantGain.gain.setTargetAtTime(0.0001, now, 0.03);
      } catch {
        // Ignore closed context
      }
    }

    for (let i = 0; i < this.voxaOscs.length; i++) {
      try {
        this.voxaOscs[i].stop();
        this.voxaOscs[i].disconnect();
      } catch {
        // Ignore stopped oscillator
      }
    }
    this.voxaOscs.length = 0;

    if (wasSpeaking && this.voxaCallback) {
      this.voxaCallback(0, false);
    }
    this.voxaCallback = null;
  }

  /**
   * Zero-allocation per-frame amplitude sampler [0..1] combining AnalyserNode FFT
   * energy with deterministic syllable cadence so Voxa always pulses smoothly.
   */
  public sampleVoxaAmplitude(): number {
    if (!this.voxaSpeaking) return 0;

    const nowMs = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.voxaLastSampleMs) / 1000));
    this.voxaLastSampleMs = nowMs;
    const elapsedSec = (nowMs - this.voxaStartMs) / 1000;

    const synthStillSpeaking =
      this.voxaSpeechSynthActive &&
      typeof window !== 'undefined' &&
      Boolean(window.speechSynthesis?.speaking);

    if (elapsedSec >= this.voxaDurationSec && !synthStillSpeaking) {
      this.stopVoxa();
      return 0;
    }

    this.voxaBoundaryBoost *= Math.exp(-7.5 * dt);

    // Deterministic multi-syllable cadence envelope
    const s = this.voxaSeed;
    const w1 = 0.5 + 0.5 * Math.sin(elapsedSec * 19.5 + s);
    const w2 = 0.5 + 0.5 * Math.sin(elapsedSec * 11.2 + s * 2.1);
    const w3 = 0.5 + 0.5 * Math.cos(elapsedSec * 5.8 - s * 0.7);
    const phraseFade =
      Math.min(1, elapsedSec / 0.12) *
      (elapsedSec > this.voxaDurationSec - 0.25 && !synthStillSpeaking
        ? Math.max(0, (this.voxaDurationSec - elapsedSec) / 0.25)
        : 1);
    const cadenceEnv = (0.28 + 0.52 * w1 * (0.45 + 0.55 * w2) + 0.2 * w3) * phraseFade;

    let fftEnv = 0;
    if (this.voxaAnalyser && this.voxaFreqData && this.enabled && this.ctx?.state === 'running') {
      if (this.voxaFormantFilter && this.voxaFormantGain) {
        const now = this.ctx.currentTime;
        this.voxaFormantFilter.frequency.setTargetAtTime(520 + w1 * 1180 + w2 * 380, now, 0.025);
        this.voxaFormantGain.gain.setTargetAtTime(0.08 + cadenceEnv * 0.28, now, 0.025);
      }
      this.voxaAnalyser.getByteFrequencyData(this.voxaFreqData);
      let sum = 0;
      const len = Math.min(24, this.voxaFreqData.length);
      for (let i = 1; i < len; i++) {
        sum += this.voxaFreqData[i];
      }
      fftEnv = Math.min(1, sum / (len * 115));
    }

    const combined = Math.min(1, Math.max(cadenceEnv * 0.85, fftEnv * 0.9, this.voxaBoundaryBoost * 0.65));
    if (this.voxaCallback) {
      this.voxaCallback(combined, true);
    }
    return combined;
  }

  /**
   * Punchy stage-breach impact: 808 sub-bass drop (110Hz -> 28Hz, 380ms) plus
   * 6 micro-delayed high-passed C-minor crystalline glass-tinkle grains into stereo reverb.
   */
  public playStageBreach(): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 808 sub-bass drop (110Hz -> 28Hz over 380ms)
    const sub = this.ctx.createOscillator();
    const punch = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.38);
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(160, now);
    punch.frequency.exponentialRampToValueAtTime(42, now + 0.12);

    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.42, now + 0.006);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    sub.connect(subGain);
    punch.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    punch.start(now);
    sub.stop(now + 0.44);
    punch.stop(now + 0.14);

    // 6 micro-delayed high-passed glass-tinkle grains (12ms..142ms)
    const delays = [0.012, 0.034, 0.058, 0.084, 0.112, 0.142];
    const crystalFreqs = [1046.5, 1244.51, 1567.98, 1975.53, 2093.0, 2489.02];
    const verbSend = this.convolver ? this.ctx.createGain() : null;
    if (verbSend && this.convolver) {
      verbSend.gain.value = 0.52;
      verbSend.connect(this.convolver);
    }

    for (let i = 0; i < 6; i++) {
      const t0 = now + delays[i];
      const osc = this.ctx.createOscillator();
      const hp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(crystalFreqs[i], t0);
      osc.frequency.exponentialRampToValueAtTime(crystalFreqs[i] * 1.03, t0 + 0.09);

      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1600, t0);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.068 * (1 - i * 0.08), t0 + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);

      osc.connect(hp);
      hp.connect(g);
      g.connect(this.masterGain);
      if (verbSend) g.connect(verbSend);
      osc.start(t0);
      osc.stop(t0 + 0.155);

      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const nhp = this.ctx.createBiquadFilter();
        nhp.type = 'highpass';
        nhp.frequency.setValueAtTime(3400 + i * 380, t0);
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0001, t0);
        ng.gain.linearRampToValueAtTime(0.055, t0 + 0.002);
        ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.036);
        src.connect(nhp);
        nhp.connect(ng);
        ng.connect(this.masterGain);
        if (verbSend) ng.connect(verbSend);
        src.start(t0, Math.random() * 0.8, 0.042);
      }
    }
  }

  /**
   * Drives Stage 6 laser-etch buzz (2100-3500Hz high-Q) + electric spark micro-ticks
   * while the 17-bone hand traces "RK".
   */
  public setLaserEtch(active: boolean, speed = 0, pitchNorm = 0.5): void {
    if (!this.ctx || !this.laserGain || !this.laserFilter || !this.laserToneOsc) return;
    if (!this.enabled || this.ctx.state !== 'running' || !active) {
      try {
        const now = this.ctx.currentTime;
        this.laserGain.gain.setTargetAtTime(0.0001, now, 0.025);
      } catch {
        // Ignore closed context
      }
      return;
    }

    const now = this.ctx.currentTime;
    const pNorm = clamp(pitchNorm, 0, 1);
    const sNorm = clamp(speed, 0, 1);
    const centerHz = 2100 + pNorm * 1400;
    this.laserFilter.frequency.setTargetAtTime(centerHz, now, 0.02);
    this.laserToneOsc.frequency.setTargetAtTime(1080 + pNorm * 660, now, 0.025);
    this.laserGain.gain.setTargetAtTime(0.065 + sNorm * 0.13, now, 0.02);

    // Subtle electric spark micro-tick
    if (this.noiseBuffer && this.masterGain && now >= this.laserSparkCooldown && sNorm > 0.08) {
      this.laserSparkCooldown = now + 0.045 + Math.random() * 0.07;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(4200 + Math.random() * 2400, now);
      bp.Q.setValueAtTime(6.0, now);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.05 + sNorm * 0.06, now + 0.001);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      if (this.convolver) {
        const send = this.ctx.createGain();
        send.gain.value = 0.25;
        ng.connect(send);
        send.connect(this.convolver);
      }
      src.start(now, Math.random() * 1.1, 0.015);
    }
  }

  /**
   * Zero-allocation sync of the Web Audio 3D HRTF Listener to the Three.js Citadel camera.
   */
  public syncListenerToCamera(camera: THREE.Camera): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    camera.getWorldPosition(this.listenerPos);
    camera.getWorldDirection(this.listenerFwd);
    this.listenerUp.set(0, 1, 0).applyQuaternion(camera.quaternion);

    const listener = this.ctx.listener;
    const now = this.ctx.currentTime;
    if ('positionX' in listener && listener.positionX) {
      listener.positionX.setTargetAtTime(this.listenerPos.x, now, 0.03);
      listener.positionY.setTargetAtTime(this.listenerPos.y, now, 0.03);
      listener.positionZ.setTargetAtTime(this.listenerPos.z, now, 0.03);
      listener.forwardX.setTargetAtTime(this.listenerFwd.x, now, 0.03);
      listener.forwardY.setTargetAtTime(this.listenerFwd.y, now, 0.03);
      listener.forwardZ.setTargetAtTime(this.listenerFwd.z, now, 0.03);
      listener.upX.setTargetAtTime(this.listenerUp.x, now, 0.03);
      listener.upY.setTargetAtTime(this.listenerUp.y, now, 0.03);
      listener.upZ.setTargetAtTime(this.listenerUp.z, now, 0.03);
    } else if ('setPosition' in listener) {
      try {
        const legacy = listener as AudioListener & {
          setPosition(x: number, y: number, z: number): void;
          setOrientation(fx: number, fy: number, fz: number, ux: number, uy: number, uz: number): void;
        };
        legacy.setPosition(this.listenerPos.x, this.listenerPos.y, this.listenerPos.z);
        legacy.setOrientation(
          this.listenerFwd.x,
          this.listenerFwd.y,
          this.listenerFwd.z,
          this.listenerUp.x,
          this.listenerUp.y,
          this.listenerUp.z
        );
      } catch {
        // Ignore legacy listener errors
      }
    }
  }

  public update(
    progress: number,
    velocity: number,
    pointerSpeed: number,
    burnProgress: number,
    dt = 0.016
  ): void {
    if (!this.enabled || !this.ctx || !this.graphBuilt || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const safeDt = clamp(dt, 0.001, 0.05);
    const absVel = Math.min(1, Math.abs(velocity));
    const pSpeed = Math.min(1, pointerSpeed);

    const w1 = 1 - smoothstep(0.13, 0.19, progress);
    const w2 = smoothstep(0.13, 0.19, progress) * (1 - smoothstep(0.30, 0.36, progress));
    const w3 = smoothstep(0.30, 0.36, progress) * (1 - smoothstep(0.49, 0.55, progress));
    const w4 = smoothstep(0.49, 0.55, progress) * (1 - smoothstep(0.63, 0.69, progress));
    const w5 = smoothstep(0.63, 0.71, progress);

    if (this.frostGain && this.frostFilter) {
      this.frostGain.gain.setTargetAtTime(w1 * (0.04 + pSpeed * 0.28 + absVel * 0.12), now, 0.05);
      this.frostFilter.frequency.setTargetAtTime(3800 + pSpeed * 2400, now, 0.05);
    }

    if (this.frostGroanGain && this.frostGroanFilter) {
      this.frostGroanGain.gain.setTargetAtTime(w1 * pSpeed * 0.22, now, 0.06);
      this.frostGroanFilter.frequency.setTargetAtTime(108 + pSpeed * 42, now, 0.06);
    }

    if (this.crimsonGain && this.crimsonFilter) {
      this.crimsonGain.gain.setTargetAtTime(w2 * 0.36, now, 0.08);
      this.crimsonFilter.frequency.setTargetAtTime(165 + pSpeed * 95 + absVel * 115, now, 0.08);
    }

    if (this.emberGain && this.emberFilter) {
      const b = clamp(burnProgress, 0.1, 1);
      this.emberGain.gain.setTargetAtTime(w3 * (0.14 + b * 0.24), now, 0.07);
      this.emberFilter.frequency.setTargetAtTime(1100 + b * 1400, now, 0.08);

      // Stage 3 Poisson-distributed 4ms ember crackle pops
      if (w3 > 0.15 && this.noiseBuffer && this.masterGain) {
        if (this.emberCrackleCooldown > 0) {
          this.emberCrackleCooldown -= safeDt;
        }
        const rate = 2 + b * 15;
        const pFire = 1 - Math.exp(-rate * safeDt);
        if (this.emberCrackleCooldown <= 0 && Math.random() < pFire) {
          this.emberCrackleCooldown = 0.025;
          const src = this.ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(2400 + Math.random() * 2800, now);
          bp.Q.setValueAtTime(5.6, now);
          const ng = this.ctx.createGain();
          const amp = w3 * (0.08 + b * 0.13) * (0.65 + Math.random() * 0.55);
          ng.gain.setValueAtTime(0.0001, now);
          ng.gain.linearRampToValueAtTime(amp, now + 0.0008);
          ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.005);
          src.connect(bp);
          bp.connect(ng);
          ng.connect(this.masterGain);
          if (this.convolver) {
            const send = this.ctx.createGain();
            send.gain.value = 0.22;
            ng.connect(send);
            send.connect(this.convolver);
          }
          src.start(now, Math.random() * 1.4, 0.007);
        }
      }
    }

    if (this.portalGain && this.portalFilter && this.portalOsc) {
      const portalLocal = clamp((progress - 0.52) / 0.14, 0, 1);
      const sweep = Math.sin(portalLocal * Math.PI);
      this.portalGain.gain.setTargetAtTime(w4 * (0.18 + sweep * 0.34 + absVel * 0.22), now, 0.05);
      this.portalFilter.frequency.setTargetAtTime(140 + sweep * 1620 + absVel * 400, now, 0.05);
      this.portalOsc.frequency.setTargetAtTime(65.41 + sweep * 65.41, now, 0.06);
    }

    if (this.citadelGain) {
      this.citadelGain.gain.setTargetAtTime(w5 * (this.vinylPlaying ? 0.08 : 0.28), now, 0.12);
    }

    // Spatial 3D Citadel motifs fade down cleanly when progress < 0.65
    const spatialEnv = progress < 0.65 ? 0 : w5 * smoothstep(0.65, 0.74, progress);
    const motifScale = this.vinylPlaying ? 0.25 : 1.0;
    if (this.vinylMotifGain) {
      this.vinylMotifGain.gain.setTargetAtTime(spatialEnv * 0.055 * motifScale, now, 0.14);
    }
    if (this.cadenceMotifGain) {
      this.cadenceMotifGain.gain.setTargetAtTime(spatialEnv * 0.09 * motifScale, now, 0.14);
    }
    if (this.voxaMotifGain) {
      this.voxaMotifGain.gain.setTargetAtTime(spatialEnv * 0.065 * motifScale, now, 0.14);
    }
    if (this.shorelineMotifGain) {
      this.shorelineMotifGain.gain.setTargetAtTime(spatialEnv * 0.14, now, 0.16);
    }

    // Subtle spatial Cmaj9 tactile ping from Cadence pavilion
    if (spatialEnv > 0.18 && this.cadenceMotifGain) {
      this.cadencePingTimer += safeDt;
      if (this.cadencePingTimer >= 1.45) {
        this.cadencePingTimer = 0;
        const notes = [523.25, 659.25, 783.99, 587.33, 493.88];
        const freq = notes[this.cadencePingStep++ % notes.length];
        const osc = this.ctx.createOscillator();
        const pg = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        pg.gain.setValueAtTime(0.0001, now);
        pg.gain.linearRampToValueAtTime(0.28, now + 0.005);
        pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        osc.connect(pg);
        pg.connect(this.cadenceMotifGain);
        osc.start(now);
        osc.stop(now + 0.15);
      }
    } else {
      this.cadencePingTimer = 0;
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
    if (this.convolver) {
      const send = this.ctx.createGain();
      send.gain.value = 0.28;
      g.connect(send);
      send.connect(this.convolver);
    }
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
    if (this.convolver) {
      const send = this.ctx.createGain();
      send.gain.value = 0.32;
      g.connect(send);
      send.connect(this.convolver);
    }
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
    if (this.convolver) {
      const send = this.ctx.createGain();
      send.gain.value = 0.42;
      g.connect(send);
      send.connect(this.convolver);
    }
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.44);
    overtone.stop(now + 0.18);
  }

  public playToyFeedback(projectId: string): void {
    if (!this.enabled || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (projectId === 'cadence') {
      this.playCadenceKey(Math.floor(Math.random() * 6));
      return;
    }

    if (projectId === 'vinyldeck') {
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
    this.stopVinylSourcesOnly();
    this.stopVoxa();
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
    this.vinylForwardBuffer = null;
    this.vinylReverseBuffer = null;
    this.masterGain = null;
    this.compressor = null;
    this.convolver = null;
    this.reverbReturnGain = null;
    this.vinylPanner = null;
    this.cadencePanner = null;
    this.voxaPanner = null;
    this.shorelinePanner = null;
  }
}
