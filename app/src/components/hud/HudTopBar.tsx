'use client';

import { FileText, Volume2, VolumeX } from 'lucide-react';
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
  onToggleIndex: () => void;
}

/**
 * Razor-thin V4 top bar: wordmark (left), minimal progress ruler + act dots,
 * audio mute toggle, and Index / CV toggle (right).
 */
export function HudTopBar({
  telemetry,
  audioEnabled,
  onToggleAudio,
  onJumpToStage,
  onToggleIndex,
}: HudTopBarProps) {
  const activeStage = telemetry.stageIndex;
  const isLightBackdrop =
    (telemetry.progress >= 0.045 && telemetry.progress < 0.17) ||
    (telemetry.progress >= 0.54 && telemetry.progress < 0.66);

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-3 pt-[max(0.65rem,env(safe-area-inset-top))] sm:gap-4 sm:px-6 sm:pt-3.5">
      {/* Left: Frameless Wordmark */}
      <button
        type="button"
        onClick={() => onJumpToStage(0)}
        aria-label="Rudraksh Kapoor, jump to Act I"
        className="pointer-events-auto group flex shrink-0 items-center gap-2.5 text-left transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#10E080]"
      >
        <span
          className={cn(
            'font-display text-sm sm:text-[15px] font-semibold leading-none whitespace-nowrap transition-colors duration-200',
            isLightBackdrop
              ? 'text-[#0F172A] group-hover:text-[#0F766E]'
              : 'text-[#F4F8F5] signal-sub-shadow group-hover:text-[#10E080]'
          )}
        >
          Rudraksh Kapoor
        </span>
      </button>

      {/* Center: Minimal Progress Ruler (desktop) */}
      <div className="pointer-events-auto hidden md:flex items-center gap-2.5">
        <div
          className={cn(
            'relative h-[2px] w-28 overflow-hidden rounded-full',
            isLightBackdrop ? 'bg-slate-900/15' : 'bg-white/18'
          )}
        >
          <div
            className="h-full w-full origin-left bg-[#10E080] transition-transform duration-75"
            style={{ transform: `scaleX(${Math.max(0.03, telemetry.progress)})` }}
          />
        </div>
        <nav aria-label="Act scrubber" className="flex items-center gap-1">
          {SIGNAL_ZERO_STAGES.map((stage) => {
            const isActive = stage.index === activeStage;
            return (
              <Tooltip key={stage.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => onJumpToStage(stage.index)}
                    aria-label={`Jump to ${stage.label}`}
                    aria-current={isActive ? 'step' : undefined}
                    className="flex h-4 w-4 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-[#10E080]"
                  >
                    <span
                      className={cn(
                        'block rounded-full transition-all duration-150',
                        isActive
                          ? 'h-2 w-2 bg-[#10E080] shadow-[0_0_8px_rgba(16,224,128,0.85)]'
                          : isLightBackdrop
                            ? 'h-1 w-1 bg-slate-900/35 hover:bg-slate-900/70'
                            : 'h-1 w-1 bg-white/35 hover:bg-white/75'
                      )}
                    />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <span className="font-mono text-xs">{stage.label}</span>
                </TooltipContent>
              </Tooltip>
            );
          })}
        </nav>
      </div>

      {/* Right: Audio Mute Toggle + Index / CV */}
      <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/15 bg-[#07110d]/72 px-1.5 py-1 backdrop-blur-xl shadow-[0_6px_20px_rgba(0,0,0,0.22)]">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => void onToggleAudio()}
              aria-label={audioEnabled ? 'Mute soundscape' : 'Enable soundscape'}
              aria-pressed={audioEnabled}
              className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-[transform,colors,background-color,border-color] duration-150 ease-[var(--ease-out)] active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[#10E080]',
                audioEnabled
                  ? 'border-[#10E080]/55 bg-[#10E080]/18 text-[#10E080]'
                  : 'border-white/15 bg-white/5 text-[#B4C7BD] hover:text-[#F4F8F5]'
              )}
            >
              {audioEnabled ? (
                <Volume2 className="h-3 w-3" />
              ) : (
                <VolumeX className="h-3 w-3" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            <span className="font-mono text-xs">
              {audioEnabled ? 'Sound on' : 'Muted'}
            </span>
          </TooltipContent>
        </Tooltip>

        <span aria-hidden="true" className="h-3.5 w-px bg-white/15" />

        <button
          type="button"
          onClick={onToggleIndex}
          aria-pressed={telemetry.spireOpen}
          className={cn(
            'inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 font-mono text-[11px] transition-[transform,background-color,color] duration-150 ease-[var(--ease-out)] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-[#10E080]',
            telemetry.spireOpen
              ? 'bg-[#10E080]/20 text-[#10E080]'
              : 'text-[#DCE8E0] hover:bg-white/10 hover:text-white'
          )}
        >
          <FileText className="h-3 w-3" />
          <span>Index / CV</span>
        </button>
      </div>
    </header>
  );
}

export default HudTopBar;
