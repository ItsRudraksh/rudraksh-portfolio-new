/**
 * Frame-rate-independent Virtual Scroll engine for 60Hz / 120Hz displays.
 * Drives normalized timeline t in [0.0, 1.0] + signed velocity for shaders.
 */
export class VirtualScroll {
  public target = 0;
  public current = 0;
  public velocity = 0;
  private readonly lambda = 7.5;
  private readonly sensitivity = 0.00042;
  private touchStartY = 0;

  constructor() {
    window.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('touchstart', this.onTouchStart, { passive: true });
    window.addEventListener('touchmove', this.onTouchMove, { passive: false });
    window.addEventListener('keydown', this.onKeyDown);
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const mult = e.deltaMode === 1 ? 28 : e.deltaMode === 2 ? 400 : 1;
    this.target = Math.min(1, Math.max(0, this.target + e.deltaY * mult * this.sensitivity));
  };

  private onTouchStart = (e: TouchEvent) => {
    this.touchStartY = e.touches[0]?.clientY ?? 0;
  };

  private onTouchMove = (e: TouchEvent) => {
    e.preventDefault();
    const y = e.touches[0]?.clientY ?? this.touchStartY;
    const dy = this.touchStartY - y;
    this.touchStartY = y;
    this.target = Math.min(1, Math.max(0, this.target + dy * this.sensitivity * 2.2));
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'PageDown') this.target = Math.min(1, this.target + 0.08);
    if (e.key === 'ArrowUp' || e.key === 'PageUp') this.target = Math.max(0, this.target - 0.08);
    if (e.key === 'Home') this.target = 0;
    if (e.key === 'End') this.target = 1;
  };

  public jumpTo(progress: number, instant = false) {
    this.target = Math.min(1, Math.max(0, progress));
    if (instant) {
      this.current = this.target;
      this.velocity = 0;
    }
  }

  public update(dt: number) {
    const safeDt = Math.min(dt, 0.05);
    const prev = this.current;
    const factor = 1 - Math.exp(-this.lambda * safeDt);
    this.current += (this.target - this.current) * factor;
    this.velocity = Math.max(-1, Math.min(1, (this.current - prev) / Math.max(safeDt, 0.001)));
  }

  public dispose() {
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('touchstart', this.onTouchStart);
    window.removeEventListener('touchmove', this.onTouchMove);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
