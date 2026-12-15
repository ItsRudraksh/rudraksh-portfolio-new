import * as THREE from 'three';

/**
 * Dynamic DPR scaler targeting 60Hz-120Hz smoothness across RTX 3050 & integrated GPUs.
 */
export class AdaptiveQuality {
  private emaFrameMs = 16.6;
  private dpr = Math.min(window.devicePixelRatio || 1, 2.0);
  private cooldown = 0;

  public getFps(): number {
    return Math.round(Math.min(240, Math.max(1, 1000 / Math.max(this.emaFrameMs, 4.0))));
  }

  public getDpr(): number {
    return this.dpr;
  }

  public sample(dt: number, renderer: THREE.WebGLRenderer): boolean {
    if (dt <= 0 || dt > 0.25) return false;
    const ms = Math.min(dt * 1000, 100);
    this.emaFrameMs = this.emaFrameMs * 0.92 + ms * 0.08;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.cooldown > 0) return false;

    const maxDpr = Math.min(window.devicePixelRatio || 1, 2.0);
    if (this.emaFrameMs > 20.5 && this.dpr > 1.0) {
      this.dpr = Math.max(1.0, +(this.dpr - 0.25).toFixed(2));
      renderer.setPixelRatio(this.dpr);
      this.cooldown = 1.5;
      return true;
    }

    if (this.emaFrameMs < 11.0 && this.dpr < maxDpr) {
      this.dpr = Math.min(maxDpr, +(this.dpr + 0.25).toFixed(2));
      renderer.setPixelRatio(this.dpr);
      this.cooldown = 2.0;
      return true;
    }

    return false;
  }
}
