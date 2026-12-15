import * as THREE from 'three';

/**
 * Dynamic DPR scaler targeting 60Hz–120Hz smoothness across RTX 3050 & integrated GPUs.
 */
export class AdaptiveQuality {
  private emaFrameMs = 16.6;
  private dpr = Math.min(window.devicePixelRatio || 1, 2.0);
  private cooldown = 0;

  public sample(dt: number, renderer: THREE.WebGLRenderer) {
    const ms = Math.min(dt * 1000, 100);
    this.emaFrameMs = this.emaFrameMs * 0.92 + ms * 0.08;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.cooldown > 0) return;

    if (this.emaFrameMs > 20.5 && this.dpr > 1.0) {
      this.dpr = Math.max(1.0, +(this.dpr - 0.25).toFixed(2));
      renderer.setPixelRatio(this.dpr);
      this.cooldown = 1.5;
    } else if (this.emaFrameMs < 11.0 && this.dpr < Math.min(window.devicePixelRatio || 1, 2.0)) {
      this.dpr = Math.min(Math.min(window.devicePixelRatio || 1, 2.0), +(this.dpr + 0.25).toFixed(2));
      renderer.setPixelRatio(this.dpr);
      this.cooldown = 2.0;
    }
  }
}
