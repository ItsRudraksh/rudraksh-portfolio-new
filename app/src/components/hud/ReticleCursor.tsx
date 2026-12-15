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

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerLeave);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointerMove);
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
        className="h-full w-full"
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
