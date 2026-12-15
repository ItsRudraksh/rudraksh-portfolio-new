'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Volume2, VolumeX } from 'lucide-react';
import { NumberTicker } from '@/components/ui/number-ticker';
import { cn } from '@/lib/utils';

export interface LoaderOverlayProps {
  assetsReady: boolean;
  loadProgress: number;
  onEnterWithSound: () => void | Promise<void>;
  onEnterMuted: () => void | Promise<void>;
}

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function LoaderOverlay({
  assetsReady,
  loadProgress,
  onEnterWithSound,
  onEnterMuted,
}: LoaderOverlayProps) {
  const seenPercentScaleRef = useRef(false);
  const enteredRef = useRef(false);
  const touchStartYRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<number | null>(null);

  const [entered, setEntered] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  if (loadProgress > 1) {
    seenPercentScaleRef.current = true;
  }

  const triggerEnter = useCallback(
    (withSound: boolean) => {
      if (enteredRef.current) return;
      enteredRef.current = true;
      setEntered(true);

      const cb = withSound ? onEnterWithSound : onEnterMuted;
      try {
        void Promise.resolve(cb()).catch(() => undefined);
      } catch {
        // Ignore synchronous unlock errors in headless/restricted contexts
      }

      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
      dismissTimerRef.current = window.setTimeout(() => {
        setDismissed(true);
      }, 460);
    },
    [onEnterMuted, onEnterWithSound]
  );

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  // Programmatic & deep-link dismissal listener
  useEffect(() => {
    const onDismissEvent = (event: Event) => {
      const custom = event as CustomEvent<{ withSound?: boolean }>;
      triggerEnter(Boolean(custom.detail?.withSound));
    };

    window.addEventListener('signalzero:dismiss-loader', onDismissEvent);
    return () => {
      window.removeEventListener('signalzero:dismiss-loader', onDismissEvent);
    };
  }, [triggerEnter]);

  // Instant scroll, touch swipe, and keyboard fallback once assets are ready
  useEffect(() => {
    if (!assetsReady || entered || dismissed) return;

    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > 4) {
        triggerEnter(true);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      touchStartYRef.current = e.touches[0]?.clientY ?? null;
    };

    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY;
      if (y === undefined) return;
      if (touchStartYRef.current === null) {
        touchStartYRef.current = y;
        return;
      }
      if (Math.abs(y - touchStartYRef.current) > 14) {
        triggerEnter(true);
      }
    };

    const onTouchEnd = () => {
      touchStartYRef.current = null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (
        e.key === 'ArrowDown' ||
        e.key === 'PageDown' ||
        e.key === 'Enter' ||
        e.key === ' ' ||
        e.code === 'Space'
      ) {
        const active = document.activeElement as HTMLElement | null;
        if (
          (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') &&
          active?.dataset.enterMuted === 'true'
        ) {
          return;
        }
        e.preventDefault();
        triggerEnter(true);
      }
    };

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [assetsReady, entered, dismissed, triggerEnter]);

  if (dismissed) {
    return null;
  }

  const normalized = assetsReady
    ? 100
    : seenPercentScaleRef.current
      ? Math.min(99, Math.max(0, Math.round(loadProgress)))
      : Math.min(99, Math.max(0, Math.round(loadProgress * 100)));

  return (
    <motion.div
      key="portfolio-loader"
      initial={{ opacity: 1 }}
      animate={{ opacity: entered ? 0 : 1 }}
      transition={{ duration: 0.42, ease: EASE_OUT }}
      onAnimationComplete={() => {
        if (entered) setDismissed(true);
      }}
      aria-live="polite"
      aria-hidden={entered}
      aria-label={
        assetsReady
          ? 'Portfolio ready to enter'
          : `Loading portfolio: ${normalized}%`
      }
      className={cn(
        'fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060D0B] px-5 text-[#F3EFE6]',
        entered ? 'pointer-events-none' : 'pointer-events-auto'
      )}
    >
      {/* Ambient obsidian-emerald glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(31, 184, 133, 0.14) 0%, rgba(10, 22, 16, 0.42) 38%, rgba(6, 13, 11, 1) 75%)',
        }}
      />

      {/* Subtle corner hairlines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 sm:inset-8 rounded-3xl border border-white/[0.06]"
      />

      <div className="relative z-10 flex w-full max-w-md flex-col items-center text-center">
        <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#1FB885]/28 bg-[#1FB885]/10 px-3 py-1 font-mono text-xs tracking-[0.02em] text-[#1FB885]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#1FB885] animate-pulse motion-reduce:animate-none" />
          Ambala, India · WebGL2
        </span>

        <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#F3EFE6]">
          Rudraksh Kapoor
        </h1>

        <p className="mt-2.5 font-mono text-xs tracking-[0.02em] text-[#9EB3A8]">
          {assetsReady ? 'Workshop ready' : 'Loading workshop & 3D assets'}
        </p>

        {/* GPU-composited scaleX progress bar */}
        <div className="mt-7 h-px w-52 sm:w-64 overflow-hidden bg-white/15">
          <div
            className="h-full w-full origin-left bg-[#1FB885] transition-transform duration-200 ease-out"
            style={{ transform: `scaleX(${normalized / 100})` }}
          />
        </div>

        {!assetsReady ? (
          <div className="mt-4 flex items-baseline gap-1 font-mono text-2xl sm:text-3xl font-medium text-[#1FB885] tabular-nums">
            <NumberTicker
              value={normalized}
              className="font-mono text-2xl sm:text-3xl font-medium text-[#1FB885] dark:text-[#1FB885]"
            />
            <span className="text-sm text-[#9EB3A8]">%</span>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: EASE_OUT }}
            className="mt-6 flex flex-col items-center"
          >
            <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#F3EFE6]/14 bg-[#0a1411]/90 p-1.5 shadow-[0_16px_44px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(243,239,230,0.12)]">
              <button
                type="button"
                data-enter-sound="true"
                onClick={() => triggerEnter(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1FB885] px-3.5 py-2 font-sans text-xs sm:text-[13px] font-semibold whitespace-nowrap text-[#041610] transition-[transform,background-color] duration-150 ease-[var(--ease-out)] hover:bg-[#24c992] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1FB885] sm:px-4"
              >
                <Volume2 className="h-3.5 w-3.5 shrink-0" />
                <span>Enter with Sound</span>
              </button>

              <button
                type="button"
                data-enter-muted="true"
                onClick={() => triggerEnter(false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-transparent px-3 py-2 font-sans text-xs sm:text-[13px] font-medium whitespace-nowrap text-[#DCE6DF] transition-[transform,background-color,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-[#F3EFE6]/16 hover:bg-[#F3EFE6]/[0.07] hover:text-[#F3EFE6] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1FB885] sm:px-4"
              >
                <VolumeX className="h-3.5 w-3.5 shrink-0 text-[#9EB3A8]" />
                <span>Enter Muted</span>
              </button>
            </div>

            <p className="mt-3 font-mono text-[11px] tracking-[0.03em] text-[#9EB3A8]">
              Scroll or press Enter to begin
            </p>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}

export default LoaderOverlay;
