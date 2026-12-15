'use client';

import type { ReactNode } from 'react';
import { Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import type { SkyMode } from '@/types/signalZero';
import { cn } from '@/lib/utils';

export interface SkyDialProps {
  visible: boolean;
  stageIndex?: number;
  skyMode: SkyMode;
  onSetSkyMode: (mode: SkyMode) => void;
}

const SKY_MODES: Array<{
  mode: SkyMode;
  label: string;
  icon: ReactNode;
}> = [
  { mode: 'dawn', label: 'Dawn', icon: <Sunrise className="h-3.5 w-3.5" /> },
  { mode: 'day', label: 'Day', icon: <Sun className="h-3.5 w-3.5" /> },
  { mode: 'golden', label: 'Golden', icon: <Sunset className="h-3.5 w-3.5" /> },
  { mode: 'twilight', label: 'Twilight', icon: <Moon className="h-3.5 w-3.5" /> },
];

export function SkyDial({
  visible,
  stageIndex = 4,
  skyMode,
  onSetSkyMode,
}: SkyDialProps) {
  if (!visible) {
    return null;
  }

  const isDaylight = skyMode !== 'twilight';
  const mobilePositionClass =
    stageIndex >= 5
      ? 'top-[max(3.5rem,calc(env(safe-area-inset-top)+2.85rem))] right-3'
      : 'bottom-[4.35rem] right-3';

  return (
    <div
      role="group"
      aria-label="Sky lighting selector"
      className={cn(
        'pointer-events-auto fixed z-30 flex items-center gap-1 rounded-full border p-1 backdrop-blur-xl',
        isDaylight
          ? 'border-white/22 bg-[#06100d]/86 shadow-[0_10px_28px_rgba(4,12,10,0.42),inset_0_1px_0_rgba(255,255,255,0.18)]'
          : 'border-white/15 bg-[#07110d]/72 shadow-[0_8px_24px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.16)]',
        mobilePositionClass,
        'md:top-auto md:bottom-5 md:right-6 md:left-auto md:translate-x-0'
      )}
    >
      {SKY_MODES.map(({ mode, label, icon }) => {
        const active = skyMode === mode;
        return (
          <button
            key={mode}
            type="button"
            data-sky-mode={mode}
            aria-pressed={active}
            aria-label={`Set sky lighting to ${label}`}
            onClick={() => onSetSkyMode(mode)}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 font-mono text-xs transition-[transform,background-color,border-color,color] duration-150 ease-[var(--ease-out)] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
              active
                ? 'border border-[#1FB885]/55 bg-[#1FB885]/18 text-[#1FB885]'
                : isDaylight
                  ? 'border border-transparent text-[#D0E2D8] hover:bg-white/10 hover:text-[#F3EFE6]'
                  : 'border border-transparent text-[#B4C7BD] hover:bg-white/8 hover:text-[#F3EFE6]'
            )}
          >
            {icon}
            <span className="hidden xl:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export default SkyDial;
