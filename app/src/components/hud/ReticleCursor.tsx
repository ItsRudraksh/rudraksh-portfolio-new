'use client';

import { useEffect, useRef, useState } from 'react';
import type { CursorMode } from '@/types/signalZero';

export interface ReticleCursorProps {
  cursorMode: CursorMode;
}

const TILE_SIZE = 62;
const ATLAS_COLS = 4;
const ATLAS_ROWS = 2;

const CURSOR_TILE_GRID: Record<CursorMode, { col: number; row: number }> = {
  default_reticle: { col: 0, row: 0 },
  scroll_down: { col: 1, row: 0 },
  wipe_frost: { col: 2, row: 0 },
  grab_glass: { col: 3, row: 0 },
  burn_ignite: { col: 0, row: 1 },
  enter_portal: { col: 1, row: 1 },
  inspect_building: { col: 2, row: 1 },
  drag_pan: { col: 3, row: 1 },
};

export function ReticleCursor({ cursorMode }: ReticleCursorProps) {
  const [finePointer, setFinePointer] = useState(false);
  const cursorRef = useRef<HTMLDivElement>(null);
  const xrayRingRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef({ x: -200, y: -200 });
  const currentRef = useRef({ x: -200, y: -200 });
  const visibleRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(pointer: fine)');
    const sync = () => setFinePointer(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!finePointer) return;
    const el = cursorRef.current;
    if (!el) return;

    const reduceMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let raf = 0;
    let lastTime = performance.now();
    let shiftHeld = false;
    let rightButtonHeld = false;

    const updateXrayRing = () => {
      const ringEl = xrayRingRef.current;
      if (!ringEl) return;
      const active = shiftHeld || rightButtonHeld;
      ringEl.style.opacity = active ? '1' : '0';
      ringEl.style.transform = active ? 'scale(1)' : 'scale(0.72)';
    };

    const applyTransform = (x: number, y: number) => {
      const half = TILE_SIZE / 2;
      el.style.transform = `translate3d(${(x - half).toFixed(2)}px, ${(y - half).toFixed(2)}px, 0)`;
    };

    const tick = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const target = targetRef.current;
      const cur = currentRef.current;
      const factor = reduceMotion ? 1 : 1 - Math.exp(-32 * dt);

      cur.x += (target.x - cur.x) * factor;
      cur.y += (target.y - cur.y) * factor;

      const settled =
        Math.abs(target.x - cur.x) < 0.15 && Math.abs(target.y - cur.y) < 0.15;

      if (settled) {
        cur.x = target.x;
        cur.y = target.y;
      }

      applyTransform(cur.x, cur.y);

      if (!settled && visibleRef.current) {
        raf = requestAnimationFrame(tick);
      }
    };

    const wake = () => {
      if (!raf) {
        lastTime = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      if (e.shiftKey !== shiftHeld) {
        shiftHeld = e.shiftKey;
        updateXrayRing();
      }
      if (!visibleRef.current) {
        visibleRef.current = true;
        currentRef.current = { x: e.clientX, y: e.clientY };
        el.style.opacity = '0.92';
      }
      targetRef.current = { x: e.clientX, y: e.clientY };
      wake();
    };

    const onPointerLeave = () => {
      visibleRef.current = false;
      el.style.opacity = '0';
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift' && !shiftHeld) {
        shiftHeld = true;
        updateXrayRing();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift' && shiftHeld) {
        shiftHeld = false;
        updateXrayRing();
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 2 && !rightButtonHeld) {
        rightButtonHeld = true;
        updateXrayRing();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button === 2 && rightButtonHeld) {
        rightButtonHeld = false;
        updateXrayRing();
      }
    };

    const onPointerCancel = () => {
      if (rightButtonHeld) {
        rightButtonHeld = false;
        updateXrayRing();
      }
    };

    const onWindowBlur = () => {
      if (shiftHeld || rightButtonHeld) {
        shiftHeld = false;
        rightButtonHeld = false;
        updateXrayRing();
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('keydown', onKeyDown, { passive: true });
    window.addEventListener('keyup', onKeyUp, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerCancel, { passive: true });
    window.addEventListener('blur', onWindowBlur);
    document.documentElement.addEventListener('pointerleave', onPointerLeave);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('blur', onWindowBlur);
      document.documentElement.removeEventListener(
        'pointerleave',
        onPointerLeave
      );
    };
  }, [finePointer]);

  if (!finePointer) {
    return null;
  }

  const tile = CURSOR_TILE_GRID[cursorMode] ?? CURSOR_TILE_GRID.default_reticle;

  return (
    <div
      ref={cursorRef}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-[60] opacity-0 transition-opacity duration-150 will-change-transform"
      style={{
        width: TILE_SIZE,
        height: TILE_SIZE,
        transform: 'translate3d(-200px, -200px, 0)',
      }}
    >
      <div
        ref={xrayRingRef}
        className="pointer-events-none absolute -inset-1.5 rounded-full opacity-0 transition-[opacity,transform] duration-150 ease-[var(--ease-out)]"
        style={{
          transform: 'scale(0.72)',
          border: '1.5px solid rgba(31, 184, 133, 0.82)',
          background:
            'radial-gradient(circle, rgba(31, 184, 133, 0.08) 42%, rgba(164, 232, 206, 0.24) 76%, rgba(31, 184, 133, 0) 100%)',
          boxShadow:
            '0 0 18px rgba(31, 184, 133, 0.45), inset 0 0 10px rgba(243, 239, 230, 0.24)',
        }}
      />
      <div
        className="relative h-full w-full"
        style={{
          backgroundImage: "url('/assets/sprites/cursors_atlas.webp')",
          backgroundRepeat: 'no-repeat',
          backgroundSize: `${TILE_SIZE * ATLAS_COLS}px ${TILE_SIZE * ATLAS_ROWS}px`,
          backgroundPosition: `-${tile.col * TILE_SIZE}px -${tile.row * TILE_SIZE}px`,
          filter: 'drop-shadow(0 2px 8px rgba(0, 0, 0, 0.55))',
        }}
      />
    </div>
  );
}

export default ReticleCursor;
