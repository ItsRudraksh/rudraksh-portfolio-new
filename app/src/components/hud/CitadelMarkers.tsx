'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Compass } from 'lucide-react';
import type { EngineTelemetry } from '@/types/signalZero';
import { cn } from '@/lib/utils';

export interface CitadelMarkersProps {
  telemetry: EngineTelemetry;
  onSelectProject: (projectId: string | null) => void;
  onOpenSpire: (open: boolean) => void;
}

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/**
 * V4 Citadel Hotspots: removes all 7 floating black landmark pills.
 * Renders subtle frameless translucent beacon rings directly over the 3D
 * courtyard holographic rings & Center Spire, showing crisp labels only on hover/focus.
 */
export function CitadelMarkers({
  telemetry,
  onSelectProject,
  onOpenSpire,
}: CitadelMarkersProps) {
  const [focusedId, setFocusedId] = useState<string | null>(null);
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
    telemetry.selectedProjectId === null &&
    !telemetry.spireOpen;

  if (!showMarkers) {
    return null;
  }

  const isMobile = viewport.width < 768;
  const padX = Math.min(viewport.width / 2 - 16, isMobile ? 28 : 48);
  const padTop = isMobile ? 64 : 68;
  const padBottom = isMobile ? 124 : 96;
  const maxY = Math.max(padTop + 20, viewport.height - padBottom);

  const spireMarker = telemetry.spireMarker;
  const showSpire = Boolean(spireMarker?.visible);
  const spireX = showSpire
    ? clamp(spireMarker.x, padX, Math.max(padX, viewport.width - padX))
    : 0;
  const spireY = showSpire ? clamp(spireMarker.y, padTop, maxY) : 0;
  const spireActive = telemetry.hoveredProjectId === null && focusedId === 'spire-foundry';

  return (
    <div
      aria-label="Workshop Island Landmarks"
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
            const isActive =
              telemetry.hoveredProjectId === marker.id ||
              focusedId === marker.id;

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
                  onMouseEnter={() => setFocusedId(marker.id)}
                  onMouseLeave={() =>
                    setFocusedId((prev) => (prev === marker.id ? null : prev))
                  }
                  onFocus={() => setFocusedId(marker.id)}
                  onBlur={() =>
                    setFocusedId((prev) => (prev === marker.id ? null : prev))
                  }
                  aria-label={`Inspect ${marker.name}, ${marker.landmarkName}`}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: isActive ? 1.15 : 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                  className="pointer-events-auto group relative flex h-8 w-8 items-center justify-center rounded-full bg-transparent focus-visible:outline-2 focus-visible:outline-[#10E080]"
                >
                  <span
                    className={cn(
                      'flex h-4 w-4 items-center justify-center rounded-full border transition-transform duration-150',
                      isActive ? 'scale-110' : 'scale-100'
                    )}
                    style={{
                      borderColor: `${marker.accentColor}CC`,
                      backgroundColor: `${marker.accentColor}26`,
                      boxShadow: `0 0 14px ${marker.accentColor}88`,
                    }}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: marker.accentColor }}
                    />
                  </span>

                  {/* Hover / Focus label only — zero persistent black pills */}
                  <span
                    className={cn(
                      'pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/20 bg-neutral-900/65 px-2.5 py-0.5 font-sans text-xs font-medium text-white backdrop-blur-md transition-opacity duration-150',
                      isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    )}
                  >
                    {marker.name}
                  </span>
                </motion.button>
              </div>
            );
          })}

        {showSpire && (
          <div
            key="central-spire-foundry-marker"
            className="pointer-events-none fixed top-0 left-0"
            style={{
              transform: `translate3d(${spireX.toFixed(1)}px, ${spireY.toFixed(1)}px, 0) translate(-50%, -50%)`,
            }}
          >
            <motion.button
              type="button"
              data-spire-marker="true"
              onClick={() => onOpenSpire(true)}
              onMouseEnter={() => setFocusedId('spire-foundry')}
              onMouseLeave={() =>
                setFocusedId((prev) => (prev === 'spire-foundry' ? null : prev))
              }
              onFocus={() => setFocusedId('spire-foundry')}
              onBlur={() =>
                setFocusedId((prev) => (prev === 'spire-foundry' ? null : prev))
              }
              aria-label="Enter The Foundry Hall, Work Log"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: spireActive ? 1.12 : 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              className="pointer-events-auto group relative flex h-9 w-9 items-center justify-center rounded-full border border-[#10E080]/70 bg-[#10E080]/15 text-[#10E080] backdrop-blur-sm shadow-[0_0_20px_rgba(16,224,128,0.45)] transition-transform duration-150 active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[#10E080]"
            >
              <Compass className="h-4 w-4" />
              <span
                className={cn(
                  'pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#10E080]/35 bg-neutral-900/65 px-2.5 py-0.5 font-mono text-[11px] text-[#ECFDF5] backdrop-blur-md transition-opacity duration-150',
                  spireActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                )}
              >
                Index · Work Log
              </span>
            </motion.button>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default CitadelMarkers;
