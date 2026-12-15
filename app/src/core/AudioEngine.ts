import { Howl, Howler } from 'howler';

export type SoundCueId =
  | 'fx_ice_crack'
  | 'fx_glass_shatter'
  | 'fx_sub_boom'
  | 'fx_cinematic_hit'
  | 'fx_whoosh'
  | 'fx_ui_click'
  | 'fx_ui_confirm'
  | 'fx_fire_burn';

export type AmbientBedId = 'amb_obsidian' | 'amb_citadel' | 'amb_ocean';

/**
 * Studio-grade Foley & ambient audio engine powered by Howler.js + real CC0
 * mastered .ogg/.mp3 assets (< 1 MB total), replacing harsh procedural Web Audio.
 */
class SignalAudioEngine {
  private unlocked = false;
  private muted = false;
  private initialized = false;
  private sfx = new Map<SoundCueId, Howl>();
  private beds = new Map<AmbientBedId, Howl>();
  private activeBed: AmbientBedId | null = null;
  private muffleFilter: BiquadFilterNode | null = null;

  public init(): void {
    if (this.initialized) return;
    this.initialized = true;

    const mkSfx = (id: SoundCueId, volume = 0.7, loop = false) => {
      this.sfx.set(
        id,
        new Howl({
          src: [`/assets/audio/${id}.ogg`, `/assets/audio/${id}.mp3`],
          volume,
          loop,
          preload: true,
        })
      );
    };

    const mkBed = (id: AmbientBedId, volume = 0.55) => {
      this.beds.set(
        id,
        new Howl({
          src: [`/assets/audio/${id}.ogg`, `/assets/audio/${id}.mp3`],
          volume: 0,
          loop: true,
          preload: true,
        })
      );
    };

    mkSfx('fx_ice_crack', 0.55);
    mkSfx('fx_glass_shatter', 0.8);
    mkSfx('fx_sub_boom', 0.78);
    mkSfx('fx_cinematic_hit', 0.75);
    mkSfx('fx_whoosh', 0.48);
    mkSfx('fx_ui_click', 0.4);
    mkSfx('fx_ui_confirm', 0.6);
    mkSfx('fx_fire_burn', 0.35, true);

    mkBed('amb_obsidian', 0.5);
    mkBed('amb_citadel', 0.55);
    mkBed('amb_ocean', 0.42);
  }

  public unlock(): void {
    this.init();
    if (this.unlocked) return;
    this.unlocked = true;

    try {
      const ctx = Howler.ctx;
      if (ctx && ctx.state === 'suspended') {
        const silent = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
        void ctx.resume();
      }
      if (ctx && Howler.masterGain && !this.muffleFilter) {
        this.muffleFilter = ctx.createBiquadFilter();
        this.muffleFilter.type = 'lowpass';
        this.muffleFilter.frequency.value = 20000;
        Howler.masterGain.disconnect();
        Howler.masterGain.connect(this.muffleFilter);
        this.muffleFilter.connect(ctx.destination);
      }
    } catch {
      // Ignore if AudioContext not yet created
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    Howler.mute(muted);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuffled(muffled: boolean): void {
    if (!this.muffleFilter || !Howler.ctx) return;
    const now = Howler.ctx.currentTime;
    this.muffleFilter.frequency.cancelScheduledValues(now);
    this.muffleFilter.frequency.linearRampToValueAtTime(
      muffled ? 720 : 20000,
      now + 0.35
    );
  }

  public play(id: SoundCueId, rate = 1.0): number | undefined {
    if (this.muted) return undefined;
    this.unlock();
    const h = this.sfx.get(id);
    if (!h) return undefined;
    const soundId = h.play();
    if (rate !== 1.0) {
      h.rate(rate, soundId);
    }
    return soundId;
  }

  public setStageAmbient(stageIndex: number): void {
    if (this.muted) return;
    this.unlock();

    const target: AmbientBedId = stageIndex >= 4 ? 'amb_citadel' : 'amb_obsidian';
    if (this.activeBed === target) return;

    if (this.activeBed) {
      const prev = this.beds.get(this.activeBed);
      prev?.fade(prev.volume(), 0, 1400);
      setTimeout(() => {
        if (this.activeBed !== target) prev?.stop();
      }, 1450);
    }

    const next = this.beds.get(target);
    if (next) {
      if (!next.playing()) next.play();
      next.fade(0, target === 'amb_citadel' ? 0.55 : 0.48, 1600);
    }

    const ocean = this.beds.get('amb_ocean');
    if (ocean) {
      if (stageIndex >= 4) {
        if (!ocean.playing()) ocean.play();
        ocean.fade(ocean.volume(), 0.35, 1800);
      } else if (ocean.playing()) {
        ocean.fade(ocean.volume(), 0, 1200);
      }
    }

    this.activeBed = target;
  }
}

export const AudioEngine = new SignalAudioEngine();
