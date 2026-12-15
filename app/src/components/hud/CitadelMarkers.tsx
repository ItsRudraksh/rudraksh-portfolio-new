'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { GlowingEffect } from '@/components/ui/glowing-effect';
import type { EngineTelemetry } from '@/types/signalZero';
import { cn } from '@/lib/utils';

export interface CitadelMarkersProps {
  telemetry: EngineTelemetry;
  onSelectProject: (projectId: string | null) => void;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function CitadelMarkers({
  telemetry,
  onSelectProject,
}: CitadelMarkersProps) {
  const [viewport, setViewport] = useState<{ width: number; height: number }>(
    () =>
      typeof window !== 'undefined'
        ? { width: window.innerWidth, height: window.innerHeight }
        : { width: 1920, height: 1080 }
  );

  useEffect(() => {
    const update = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const showMarkers =
    telemetry.progress >= 0.7 &&
    telemetry.progress < 0.92 &&
    telemetry.selectedProjectId === null;

  if (!showMarkers) {
    return null;
  }

  const isMobile = viewport.width < 640;
  const padX = Math.min(viewport.width / 2 - 12, isMobile ? 76 : 120);
  const padTop = isMobile ? 116 : 86;
  const padBottom = isMobile ? 92 : 108;
  const maxY = Math.max(padTop + 20, viewport.height - padBottom);

  return (
    <div
      aria-label="Citadel Project Landmarks"
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
    >
      <AnimatePresence>
        {telemetry.landmarkMarkers
          .filter((marker) => marker.visible)
          .map((marker) => {
            const clampedX = clamp(
              marker.x,
              padX,
              Math.max(padX, viewport.width - padX)
            );
            const clampedY = clamp(marker.y, padTop, maxY);
            const isHovered = telemetry.hoveredProjectId === marker.id;

            return (
              <div
                key={marker.id}
                className="pointer-events-none fixed top-0 left-0"
                style={{
                  transform: `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -50%)`,
                }}
              >
                <motion.button
                  type="button"
                  data-landmark-id={marker.id}
                  onClick={() => onSelectProject(marker.id)}
                  aria-label={`Inspect ${marker.name} — ${marker.landmarkName}`}
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{
                    opacity: 1,
                    scale: isHovered ? 1.06 : 1,
                  }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{
                    type: 'spring',
                    stiffness: 420,
                    damping: 30,
                  }}
                  className={cn(
                    'pointer-events-auto group relative flex items-center gap-2 rounded-full px-2.5 py-1.5 sm:px-3.5 sm:py-2',
                    'signal-glass-daylight text-[#F4F8F5] focus-visible:outline-2 focus-visible:outline-[#10E080]',
                    isHovered &&
                      'border-[#10E080]/75 shadow-[0_0_24px_rgba(16,224,128,0.35)]'
                  )}
                >
                  <GlowingEffect
                    spread={26}
                    glow={true}
                    disabled={false}
                    proximity={48}
                    inactiveZone={0.15}
                    borderWidth={1.5}
                  />
                  <span
                    className="relative z-10 h-2 w-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: marker.accentColor,
                      boxShadow: `0 0 10px ${marker.accentColor}`,
                    }}
                  />
                  <span className="relative z-10 flex flex-col items-start text-left leading-none">
                    <span className="font-sans text-[11px] sm:text-xs font-medium tracking-tight text-[#F4F8F5] whitespace-nowrap">
                      {marker.name}
                    </span>
                    <span className="hidden sm:inline mt-0.5 font-mono text-[9px] tracking-[0.12em] text-[#9AB0A4] uppercase whitespace-nowrap">
                      {marker.landmarkName}
                    </span>
                  </span>
                </motion.button>
              </div>
            );
          })}
      </AnimatePresence>
    </div>
  );
}

export default CitadelMarkers;
