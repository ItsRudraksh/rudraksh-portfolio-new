'use client';

import type { ReactNode } from 'react';
import { Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import type { SkyMode } from '@/types/signalZero';
import { cn } from '@/lib/utils';

export interface SkyDialProps {
  visible: boolean;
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

export function SkyDial({ visible, skyMode, onSetSkyMode }: SkyDialProps) {
  if (!visible) {
    return null;
  }

  return (
    <div
      role="group"
      aria-label="Sky lighting selector"
      className={cn(
        'pointer-events-auto fixed z-30 flex items-center gap-1 rounded-full border border-white/15 bg-[#07110d]/72 p-1 backdrop-blur-xl',
        'shadow-[0_8px_24px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.16)]',
        'top-[max(3.1rem,calc(env(safe-area-inset-top)+2.6rem))] right-3',
        'md:top-auto md:bottom-6 md:left-1/2 md:right-auto md:-translate-x-1/2'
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
              'inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 font-mono text-xs transition-[transform,background-color,border-color,color] duration-150 ease-[var(--ease-out)] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-[#10E080]',
              active
                ? 'border border-[#10E080]/55 bg-[#10E080]/18 text-[#10E080]'
                : 'border border-transparent text-[#B4C7BD] hover:bg-white/8 hover:text-[#F4F8F5]'
            )}
          >
            {icon}
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export default SkyDial;
