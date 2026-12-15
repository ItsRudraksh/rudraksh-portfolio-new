'use client';

import { motion } from 'motion/react';
import { Volume2, VolumeX } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { SIGNAL_ZERO_STAGES, type EngineTelemetry } from '@/types/signalZero';
import { cn } from '@/lib/utils';

export interface HudTopBarProps {
  telemetry: EngineTelemetry;
  audioEnabled: boolean;
  onToggleAudio: () => void | Promise<void>;
  onJumpToStage: (stageIndex: number, instant?: boolean) => void;
}

export function HudTopBar({
  telemetry,
  audioEnabled,
  onToggleAudio,
  onJumpToStage,
}: HudTopBarProps) {
  const activeStage = telemetry.stageIndex;
  const roundedFps = Math.max(0, Math.round(telemetry.fps));
  const isDebug =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('debug') === '1';

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:gap-4 sm:px-6 sm:pt-5">
      {/* Edge-less atmospheric top-left corner scrim for WCAG AA+ contrast over bright frost/sky */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 -z-10 h-44 w-80 sm:h-52 sm:w-[440px]"
        style={{
          background:
            'radial-gradient(ellipse 80% 75% at 0% 0%, rgba(5, 10, 8, 0.46) 0%, rgba(5, 10, 8, 0.16) 48%, rgba(5, 10, 8, 0) 92%)',
        }}
      />

      {/* Top-Left Frameless Editorial Wordmark */}
      <button
        type="button"
        onClick={() => onJumpToStage(0)}
        aria-label="SIGNAL // ZERO — Jump to Stage 01"
        className="pointer-events-auto group flex shrink-0 flex-col items-start text-left transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#10E080]"
      >
        <span className="font-serif text-[13px] sm:text-base font-semibold tracking-[0.12em] sm:tracking-[0.18em] leading-none text-[#F4F8F5] signal-text-shadow whitespace-nowrap transition-colors duration-150 group-hover:text-[#10E080]">
          SIGNAL // ZERO
        </span>
        <span className="hidden sm:block mt-1 font-mono text-[11px] tracking-[0.16em] text-[#DCE8E0]/85 signal-sub-shadow uppercase whitespace-nowrap">
          RUDRAKSH KAPOOR // WEBGL
        </span>
      </button>

      {/* Top-Right Slim Glass Pill: Audio Toggle & Stage Scrubber (?debug=1 adds telemetry) */}
      <div
        className={cn(
          'pointer-events-auto flex items-center gap-1 rounded-full border border-white/15 bg-[#07110d]/72 px-1.5 py-1 backdrop-blur-xl sm:gap-2 sm:px-2',
          'shadow-[0_8px_24px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.16)]'
        )}
      >
        {/* Audio Mute / Unmute Toggle */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => void onToggleAudio()}
              aria-label={audioEnabled ? 'Mute soundscape' : 'Enable soundscape'}
              aria-pressed={audioEnabled}
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-[transform,colors,background-color,border-color] duration-150 ease-[var(--ease-out)] active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[#10E080]',
                audioEnabled
                  ? 'border-[#10E080]/55 bg-[#10E080]/18 text-[#10E080]'
                  : 'border-white/15 bg-white/5 text-[#B4C7BD] hover:text-[#F4F8F5]'
              )}
            >
              {audioEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            <span className="font-mono text-[11px]">
              {audioEnabled ? 'Sound On' : 'Muted'}
            </span>
          </TooltipContent>
        </Tooltip>

        <span aria-hidden="true" className="h-3.5 w-px bg-white/15" />

        {/* Debug-only Telemetry (?debug=1) */}
        {isDebug && (
          <>
            <div className="flex items-center gap-2 px-1 font-mono text-[11px] tabular-nums whitespace-nowrap">
              <span className="text-[#F4F8F5]">
                t={telemetry.progress.toFixed(2)}
              </span>
              <span className="hidden md:inline text-[#10E080]">
                {roundedFps} FPS
              </span>
            </div>
            <span aria-hidden="true" className="h-3.5 w-px bg-white/15" />
          </>
        )}

        {/* Interactive 6-Stage Scrubber */}
        <nav
          aria-label="Stage Scrubber"
          className="flex items-center gap-0.5 sm:gap-1"
        >
          {SIGNAL_ZERO_STAGES.map((stage) => {
            const isActive = stage.index === activeStage;
            const numLabel = `0${stage.index + 1}`;
            return (
              <Tooltip key={stage.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => onJumpToStage(stage.index)}
                    aria-label={`Jump to ${stage.label}`}
                    aria-current={isActive ? 'step' : undefined}
                    className={cn(
                      'relative flex h-7 min-w-[26px] items-center justify-center rounded-full px-1 font-mono text-[11px] tabular-nums transition-[transform,color] duration-150 ease-[var(--ease-out)] active:scale-[0.94] sm:min-w-7 sm:px-2 focus-visible:outline-2 focus-visible:outline-[#10E080]',
                      isActive
                        ? 'text-[#10E080] font-medium'
                        : 'text-[#B4C7BD] hover:text-[#F4F8F5]'
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="hud-stage-active-pill"
                        transition={{
                          duration: 0.22,
                          ease: [0.23, 1, 0.32, 1],
                        }}
                        className="absolute inset-0 rounded-full border border-[#10E080]/55 bg-[#10E080]/18"
                      />
                    )}
                    <span className="relative z-10">{numLabel}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <span className="font-mono text-[11px]">{stage.label}</span>
                </TooltipContent>
              </Tooltip>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

export default HudTopBar;
