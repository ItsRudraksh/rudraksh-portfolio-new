'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { NumberTicker } from '@/components/ui/number-ticker';
import { cn } from '@/lib/utils';

export interface LoaderOverlayProps {
  assetsReady: boolean;
  loadProgress: number;
}

export function LoaderOverlay({ assetsReady, loadProgress }: LoaderOverlayProps) {
  const seenPercentScaleRef = useRef(false);
  const [dismissed, setDismissed] = useState(assetsReady);

  useEffect(() => {
    if (!assetsReady) {
      setDismissed(false);
    }
  }, [assetsReady]);

  if (loadProgress > 1) {
    seenPercentScaleRef.current = true;
  }

  if (dismissed) {
    return null;
  }

  const normalized = assetsReady
    ? 100
    : seenPercentScaleRef.current
      ? Math.min(100, Math.max(0, Math.round(loadProgress)))
      : Math.min(100, Math.max(0, Math.round(loadProgress * 100)));

  return (
    <motion.div
      key="signal-zero-loader"
      initial={{ opacity: 1 }}
      animate={{ opacity: assetsReady ? 0 : 1 }}
      transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
      onAnimationComplete={() => {
        if (assetsReady) setDismissed(true);
      }}
      aria-live="polite"
      aria-hidden={assetsReady}
      aria-label={`Loading SIGNAL ZERO: ${normalized}%`}
      className={cn(
        'fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#050A08] px-6 text-[#F4F8F5]',
        assetsReady ? 'pointer-events-none' : 'pointer-events-auto'
      )}
    >
      {/* Ambient obsidian-emerald glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(16, 224, 128, 0.14) 0%, rgba(10, 22, 16, 0.4) 38%, rgba(5, 10, 8, 1) 75%)',
        }}
      />

      {/* Subtle corner hairlines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 sm:inset-8 border border-white/[0.06] rounded-3xl"
      />

      <div className="relative z-10 flex w-full max-w-md flex-col items-center text-center">
        <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#10E080]/25 bg-[#10E080]/10 px-3 py-1 font-mono text-[11px] tracking-[0.22em] text-[#10E080] uppercase">
          <span className="h-1.5 w-1.5 rounded-full bg-[#10E080] animate-pulse motion-reduce:animate-none" />
          OBS-EMR // WEBGL2
        </span>

        <h1 className="font-serif text-3xl sm:text-5xl font-semibold tracking-[0.18em] text-[#F4F8F5]">
          SIGNAL // ZERO
        </h1>

        <p className="mt-2 font-mono text-[11px] sm:text-xs tracking-[0.2em] text-[#B4C7BD] uppercase">
          CALIBRATING OPTICAL INSTRUMENT
        </p>

        {/* GPU-composited scaleX progress bar */}
        <div className="mt-8 h-px w-52 sm:w-64 overflow-hidden bg-white/15">
          <div
            className="h-full w-full origin-left bg-[#10E080] transition-transform duration-200 ease-out"
            style={{ transform: `scaleX(${normalized / 100})` }}
          />
        </div>

        <div className="mt-4 flex items-baseline gap-1 font-mono text-2xl sm:text-3xl font-medium text-[#10E080] tabular-nums">
          <NumberTicker
            value={normalized}
            className="font-mono text-2xl sm:text-3xl font-medium text-[#10E080] dark:text-[#10E080]"
          />
          <span className="text-sm text-[#9AB0A4]">%</span>
        </div>
      </div>
    </motion.div>
  );
}

export default LoaderOverlay;
