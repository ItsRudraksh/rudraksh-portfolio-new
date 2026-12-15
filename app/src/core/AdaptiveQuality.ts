import * as THREE from 'three';

function detectDeviceTier(): 0 | 1 {
  if (typeof window === 'undefined') return 1;
  const width = window.innerWidth || 1920;
  if (width >= 768) {
    // Desktop / Tablet / RTX 3050 (including headless Playwright 1920x1080 or 1024x768 with dpr === 1)
    return 1;
  }
  const hasCoarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const hasTouch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  // Tier 0 (Mobile): coarse/touch phone or narrow mobile viewport (< 768px)
  if (hasCoarsePointer || hasTouch || width <= 480) {
    return 0;
  }
  return 1;
}

/**
 * Dynamic DPR scaler targeting 60Hz-120Hz smoothness across RTX 3050 & integrated GPUs,
 * with explicit Tier 0 (Mobile) vs Tier 1 (Desktop/Tablet) hardware feature gating.
 */
export class AdaptiveQuality {
  public readonly tier: 0 | 1;
  private readonly maxDpr: number;
  private emaFrameMs = 16.6;
  private dpr: number;
  private cooldown = 0;
  private downscaleCount = 0;

  constructor() {
    this.tier = detectDeviceTier();
    const nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    this.maxDpr = this.tier === 0 ? 1.0 : Math.min(nativeDpr, 1.5);
    this.dpr = this.maxDpr;
  }

  public getTier(): 0 | 1 {
    return this.tier;
  }

  public getFps(): number {
    return Math.round(Math.min(240, Math.max(1, 1000 / Math.max(this.emaFrameMs, 4.0))));
  }

  public getDpr(): number {
    return this.dpr;
  }

  public sample(dt: number, renderer: THREE.WebGLRenderer): boolean {
    if (dt <= 0 || dt > 0.25) return false;
    const ms = Math.min(dt * 1000, 100);
    this.emaFrameMs = this.emaFrameMs * 0.84 + ms * 0.16;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.cooldown > 0) return false;

    if (this.tier === 0) {
      if (this.emaFrameMs > 20.5 && this.dpr > 0.75) {
        this.dpr = Math.max(0.75, +(this.dpr - 0.12).toFixed(2));
        renderer.setPixelRatio(this.dpr);
        this.downscaleCount++;
        this.cooldown = 0.6;
        return true;
      }
      if (this.emaFrameMs <= 16.4 && this.dpr < 1.0) {
        this.dpr = Math.min(1.0, +(this.dpr + 0.12).toFixed(2));
        renderer.setPixelRatio(this.dpr);
        this.cooldown = this.downscaleCount > 1 ? 15.0 : 4.0;
        return true;
      }
      return false;
    }

    const minDpr = 0.72;
    if (this.emaFrameMs > 17.6 && this.dpr > minDpr) {
      this.dpr = Math.max(minDpr, +(this.dpr - 0.22).toFixed(2));
      renderer.setPixelRatio(this.dpr);
      this.downscaleCount++;
      this.cooldown = 0.45;
      return true;
    }

    const recoverThreshold = this.downscaleCount === 0 ? 16.85 : 15.6;
    if (this.emaFrameMs <= recoverThreshold && this.dpr < this.maxDpr) {
      this.dpr = Math.min(this.maxDpr, +(this.dpr + 0.14).toFixed(2));
      renderer.setPixelRatio(this.dpr);
      this.cooldown = this.downscaleCount > 1 ? 16.0 : 4.0;
      return true;
    }

    return false;
  }
}
