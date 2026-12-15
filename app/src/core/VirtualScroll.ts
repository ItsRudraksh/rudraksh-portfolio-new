import { getScrollPaceMultiplier } from '../timeline/masterTimeline';

/**
 * Frame-rate-independent Virtual Scroll engine for 60Hz / 120Hz displays.
 * Drives normalized timeline t in [0.0, 1.0] + signed velocity for shaders,
 * modulated by per-beat vh pacing weights from masterTimeline.ts.
 */
export class VirtualScroll {
  public target = 0;
  public current = 0;
  public velocity = 0;
  private readonly lambda = 6.4;
  private readonly sensitivity = 0.00019;
  private touchStartY = 0;
  private touchInsideScrollable = false;

  constructor() {
    window.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('touchstart', this.onTouchStart, { passive: true });
    window.addEventListener('touchmove', this.onTouchMove, { passive: false });
    window.addEventListener('touchend', this.onTouchEnd, { passive: true });
    window.addEventListener('keydown', this.onKeyDown);
  }

  private isInsideScrollableUI(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return target.closest('[data-ui-scrollable="true"]') !== null;
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      target.isContentEditable
    );
  }

  private onWheel = (e: WheelEvent) => {
    if (this.isInsideScrollableUI(e.target)) return;
    e.preventDefault();
    const mult = e.deltaMode === 1 ? 28 : e.deltaMode === 2 ? 400 : 1;
    const pace = getScrollPaceMultiplier(this.target);
    this.target = Math.min(1, Math.max(0, this.target + e.deltaY * mult * this.sensitivity * pace));
  };

  private onTouchStart = (e: TouchEvent) => {
    this.touchInsideScrollable = this.isInsideScrollableUI(e.target);
    this.touchStartY = e.touches[0]?.clientY ?? 0;
  };

  private onTouchMove = (e: TouchEvent) => {
    if (this.touchInsideScrollable || this.isInsideScrollableUI(e.target)) return;
    e.preventDefault();
    const y = e.touches[0]?.clientY ?? this.touchStartY;
    const dy = this.touchStartY - y;
    this.touchStartY = y;
    const pace = getScrollPaceMultiplier(this.target);
    this.target = Math.min(1, Math.max(0, this.target + dy * this.sensitivity * 2.2 * pace));
  };

  private onTouchEnd = () => {
    this.touchInsideScrollable = false;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.isEditableTarget(e.target) || this.isInsideScrollableUI(e.target)) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') {
      e.preventDefault();
      this.target = Math.min(1, this.target + 0.075);
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault();
      this.target = Math.max(0, this.target - 0.075);
    } else if (e.key === 'Home') {
      e.preventDefault();
      this.target = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      this.target = 1;
    }
  };

  public jumpTo(progress: number, instant = false) {
    this.target = Math.min(1, Math.max(0, progress));
    if (instant) {
      this.current = this.target;
      this.velocity = 0;
    }
  }

  public update(dt: number) {
    const safeDt = Math.min(Math.max(dt, 0.0001), 0.05);
    const prev = this.current;
    const factor = 1 - Math.exp(-this.lambda * safeDt);
    this.current += (this.target - this.current) * factor;
    if (Math.abs(this.target - this.current) < 1e-6) {
      this.current = this.target;
    }
    this.velocity = Math.max(-1, Math.min(1, (this.current - prev) / Math.max(safeDt, 0.001)));
  }

  public dispose() {
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('touchstart', this.onTouchStart);
    window.removeEventListener('touchmove', this.onTouchMove);
    window.removeEventListener('touchend', this.onTouchEnd);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
