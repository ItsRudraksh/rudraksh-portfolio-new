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
  const isDaylight = telemetry.skyMode !== 'twilight';
  const padX = Math.min(viewport.width / 2 - 16, isMobile ? 28 : 120);
  const padTop = isMobile ? 76 : 86;
  const padBottom = isMobile ? 132 : 108;
  const maxY = Math.max(padTop + 20, viewport.height - padBottom);

  const spireMarker = telemetry.spireMarker;
  const showSpire = Boolean(spireMarker?.visible);
  const spireX = showSpire
    ? clamp(spireMarker.x, padX, Math.max(padX, viewport.width - padX))
    : 0;
  const spireY = showSpire ? clamp(spireMarker.y, padTop, maxY) : 0;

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
                {isMobile ? (
                  <motion.button
                    type="button"
                    data-landmark-id={marker.id}
                    onClick={() => onSelectProject(marker.id)}
                    onFocus={() => setFocusedId(marker.id)}
                    onBlur={() =>
                      setFocusedId((prev) => (prev === marker.id ? null : prev))
                    }
                    aria-label={`Inspect ${marker.name}, ${marker.landmarkName}`}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: isActive ? 1.08 : 1 }}
                    exit={{ opacity: 0, scale: 0.92 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    className="pointer-events-auto relative flex h-8 w-8 items-center justify-center rounded-full bg-transparent transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[#1FB885]"
                  >
                    <span
                      className={cn(
                        'h-3 w-3 rounded-full ring-2 transition-transform duration-150',
                        isDaylight ? 'ring-[#040a08]/90' : 'ring-[#050a08]/55'
                      )}
                      style={{
                        backgroundColor: marker.accentColor,
                        boxShadow: isDaylight
                          ? `0 0 0 2px rgba(4, 10, 8, 0.55), 0 0 12px ${marker.accentColor}, 0 0 22px ${marker.accentColor}77`
                          : `0 0 12px ${marker.accentColor}, 0 0 22px ${marker.accentColor}66`,
                      }}
                    />
                    {isActive && (
                      <span
                        className={cn(
                          'pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-full border px-2.5 py-1 font-sans text-xs font-medium text-[#F3EFE6] shadow-lg backdrop-blur-md',
                          isDaylight
                            ? 'border-white/25 bg-[#06100d]/94'
                            : 'border-white/20 bg-[#07120e]/88'
                        )}
                      >
                        {marker.name}
                      </span>
                    )}
                  </motion.button>
                ) : (
                  <motion.button
                    type="button"
                    data-landmark-id={marker.id}
                    onClick={() => onSelectProject(marker.id)}
                    onFocus={() => setFocusedId(marker.id)}
                    onBlur={() =>
                      setFocusedId((prev) => (prev === marker.id ? null : prev))
                    }
                    aria-label={`Inspect ${marker.name}, ${marker.landmarkName}`}
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{
                      opacity: 1,
                      scale: isActive ? 1.04 : 1,
                    }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    className={cn(
                      'citadel-marker-pill pointer-events-auto group relative flex items-center gap-2 rounded-full border px-3 py-1.5 text-[#F3EFE6] backdrop-blur-md transition-[transform,border-color,box-shadow] duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
                      isDaylight
                        ? 'border-white/24 bg-[#06100d]/90 shadow-[0_10px_28px_rgba(3,10,8,0.48)]'
                        : 'border-white/15 bg-[#07120e]/78 shadow-[0_8px_24px_rgba(0,0,0,0.28)]',
                      isActive &&
                        'border-[#1FB885]/70 shadow-[0_0_20px_rgba(31,184,133,0.28)]'
                    )}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor: marker.accentColor,
                        boxShadow: `0 0 8px ${marker.accentColor}`,
                      }}
                    />
                    <span className="flex flex-col items-start text-left leading-none">
                      <span className="font-sans text-xs font-medium tracking-tight text-[#F3EFE6] whitespace-nowrap">
                        {marker.name}
                      </span>
                      <span
                        className={cn(
                          'mt-0.5 font-mono text-xs tracking-normal whitespace-nowrap',
                          isDaylight ? 'text-[#D3E3DA]' : 'text-[#B4C7BD]'
                        )}
                      >
                        {marker.landmarkName}
                      </span>
                    </span>
                  </motion.button>
                )}
              </div>
            );
          })}

        {/* Central Command Spire marker -> enters The Foundry Hall */}
        {showSpire && (
          <div
            key="central-spire-foundry-marker"
            className="pointer-events-none fixed top-0 left-0"
            style={{
              transform: `translate3d(${spireX.toFixed(1)}px, ${spireY.toFixed(1)}px, 0) translate(-50%, -50%)`,
            }}
          >
            {isMobile ? (
              <motion.button
                type="button"
                data-spire-marker="true"
                onClick={() => onOpenSpire(true)}
                onFocus={() => setFocusedId('spire-foundry')}
                onBlur={() =>
                  setFocusedId((prev) =>
                    prev === 'spire-foundry' ? null : prev
                  )
                }
                aria-label="Enter The Foundry Hall, Work Log"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className={cn(
                  'pointer-events-auto relative flex h-9 w-9 items-center justify-center rounded-full border text-[#1FB885] shadow-[0_0_18px_rgba(31,184,133,0.35)] backdrop-blur-md active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
                  isDaylight
                    ? 'border-[#1FB885]/75 bg-[#06120e]/94'
                    : 'border-[#1FB885]/60 bg-[#07120e]/85'
                )}
              >
                <Compass className="h-4 w-4" />
              </motion.button>
            ) : (
              <motion.button
                type="button"
                data-spire-marker="true"
                onClick={() => onOpenSpire(true)}
                onFocus={() => setFocusedId('spire-foundry')}
                onBlur={() =>
                  setFocusedId((prev) =>
                    prev === 'spire-foundry' ? null : prev
                  )
                }
                aria-label="Enter The Foundry Hall, Work Log"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{
                  opacity: 1,
                  scale: focusedId === 'spire-foundry' ? 1.04 : 1,
                }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                className={cn(
                  'citadel-marker-pill pointer-events-auto group relative flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 text-[#F3EFE6] backdrop-blur-md transition-[transform,border-color,box-shadow] duration-150 ease-[var(--ease-out)] hover:border-[#1FB885] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
                  isDaylight
                    ? 'border-[#1FB885]/75 bg-[#06120e]/92 shadow-[0_10px_28px_rgba(3,10,8,0.5)]'
                    : 'border-[#1FB885]/55 bg-[#071510]/85 shadow-[0_8px_28px_rgba(31,184,133,0.22)]'
                )}
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1FB885]/18 text-[#1FB885]">
                  <Compass className="h-3.5 w-3.5" />
                </span>
                <span className="flex flex-col items-start text-left leading-none">
                  <span className="font-sans text-xs font-semibold tracking-tight text-[#F3EFE6] whitespace-nowrap">
                    The Foundry Hall
                  </span>
                  <span className="mt-0.5 font-mono text-xs tracking-normal text-[#1FB885] whitespace-nowrap">
                    Work Log
                  </span>
                </span>
              </motion.button>
            )}
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default CitadelMarkers;
