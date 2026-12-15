'use client';

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpRight,
  BriefcaseBusiness,
  Terminal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  SIGNAL_ZERO_STAGES,
  type EngineTelemetry,
  type SkyMode,
} from '@/types/signalZero';
import { cn } from '@/lib/utils';

export interface HudTopBarProps {
  telemetry: EngineTelemetry;
  skyMode?: SkyMode;
  audioEnabled: boolean;
  terminalOpen?: boolean;
  onToggleAudio: () => void | Promise<void>;
  onToggleTerminal?: () => void;
  onJumpToStage: (stageIndex: number, instant?: boolean) => void;
  onOpenWorkAndResume?: () => void;
}

export function HudTopBar({
  telemetry,
  skyMode,
  audioEnabled,
  terminalOpen = false,
  onToggleAudio,
  onToggleTerminal,
  onJumpToStage,
  onOpenWorkAndResume,
}: HudTopBarProps) {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true
  );

  useEffect(() => {
    const syncWidth = () => setIsDesktop(window.innerWidth >= 640);
    syncWidth();
    window.addEventListener('resize', syncWidth);
    return () => window.removeEventListener('resize', syncWidth);
  }, []);

  const activeStage = telemetry.stageIndex;
  const activeSkyMode = skyMode ?? telemetry.skyMode;
  const isDaylight = activeStage >= 4 && activeSkyMode !== 'twilight';
  const roundedFps = Math.max(0, Math.round(telemetry.fps));
  const isDebug =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('debug') === '1';

  const handleOpenWork = () => {
    if (onOpenWorkAndResume) {
      onOpenWorkAndResume();
      return;
    }
    window.__SIGNAL_ZERO__?.openWorkAndResume?.();
  };

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-1.5 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-center sm:gap-4 sm:px-6 sm:pt-5">
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none fixed top-0 left-0 -z-10 transition-[width,height,opacity] duration-300 ease-[var(--ease-out)]',
          isDaylight
            ? 'h-64 w-[24rem] sm:h-80 sm:w-[620px]'
            : 'h-44 w-80 sm:h-52 sm:w-[440px]'
        )}
        style={{
          background: isDaylight
            ? 'radial-gradient(ellipse 68% 64% at 0% 0%, rgba(5, 11, 9, 0.62) 0%, rgba(5, 11, 9, 0.24) 40%, rgba(5, 11, 9, 0) 70%)'
            : 'radial-gradient(ellipse 75% 70% at 0% 0%, rgba(6, 13, 11, 0.68) 0%, rgba(6, 13, 11, 0.22) 44%, rgba(6, 13, 11, 0) 72%)',
        }}
      />

      {/* Top-Left Frameless Wordmark (+ Compact Mobile Work & Resume + Terminal pills) */}
      <div className="flex shrink-0 flex-col items-start">
        <button
          type="button"
          onClick={() => onJumpToStage(0)}
          aria-label="Rudraksh Kapoor, jump to Act I"
          className="pointer-events-auto group flex shrink-0 flex-col items-start text-left transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1FB885]"
        >
          <span
            className={cn(
              'font-display text-[15px] sm:text-lg font-semibold leading-none text-[#F3EFE6] whitespace-nowrap transition-colors duration-150 group-hover:text-[#1FB885]',
              isDaylight ? 'signal-text-shadow-daylight' : 'signal-text-shadow'
            )}
          >
            Rudraksh Kapoor
          </span>
          <span
            className={cn(
              'hidden md:block mt-1 font-mono text-[11px] tracking-[0.04em] whitespace-nowrap',
              isDaylight
                ? 'text-[#F3EFE6]/95 signal-sub-shadow-daylight'
                : 'text-[#DCE6DF]/88 signal-sub-shadow'
            )}
          >
            Software &amp; 3D Systems · Ambala, IN
          </span>
        </button>

        {/* Mobile Recruiter Express Pill + Terminal Trigger: strictly under wordmark (ends ~57px, clears 76px StageTitleOverlay) */}
        {!isDesktop && (
          <div className="mt-1.5 flex items-center gap-1.5">
            <button
              type="button"
              data-work-resume-btn="true"
              onClick={handleOpenWork}
              aria-label="Open Work History and ATS Resume"
              className={cn(
                'pointer-events-auto inline-flex h-6 items-center gap-1 rounded-full border px-2 font-mono text-[10px] whitespace-nowrap backdrop-blur-xl transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
                isDaylight
                  ? 'border-[#1FB885]/50 bg-[#06100d]/88 text-[#F3EFE6] shadow-[0_6px_18px_rgba(4,12,10,0.42)]'
                  : 'border-[#1FB885]/40 bg-[#07110e]/80 text-[#F3EFE6] shadow-[0_4px_14px_rgba(0,0,0,0.28)]'
              )}
            >
              <BriefcaseBusiness className="h-3 w-3 shrink-0 text-[#1FB885]" />
              <span>Work &amp; Resume</span>
            </button>

            <button
              type="button"
              data-terminal-toggle="true"
              onClick={onToggleTerminal}
              aria-label="Toggle Engine Terminal"
              aria-pressed={terminalOpen}
              className={cn(
                'pointer-events-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-full border backdrop-blur-xl transition-[transform,colors,background-color,border-color] duration-150 ease-[var(--ease-out)] active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
                terminalOpen
                  ? 'border-[#1FB885]/70 bg-[#1FB885]/22 text-[#1FB885]'
                  : isDaylight
                    ? 'border-[#F3EFE6]/25 bg-[#06100d]/88 text-[#DCE6DF]'
                    : 'border-[#F3EFE6]/16 bg-[#07110e]/80 text-[#9EB3A8] hover:text-[#F3EFE6]'
              )}
            >
              <Terminal className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      {/* Top-Right Slim Glass Pill: Work & Resume, Citadel, Audio Toggle, Terminal & Stage Scrubber */}
      <div
        className={cn(
          'pointer-events-auto flex items-center gap-1 rounded-full border px-1.5 py-1 backdrop-blur-xl sm:gap-2 sm:px-2',
          isDaylight
            ? 'border-[#F3EFE6]/22 bg-[#06100d]/86 shadow-[0_10px_28px_rgba(4,12,10,0.44),inset_0_1px_0_rgba(243,239,230,0.18)]'
            : 'border-[#F3EFE6]/14 bg-[#07110e]/76 shadow-[0_8px_24px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(243,239,230,0.14)]'
        )}
      >
        {isDesktop && (
          <>
            <button
              type="button"
              data-work-resume-btn="true"
              onClick={handleOpenWork}
              aria-label="Open Work History and ATS Resume"
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[#F3EFE6]/20 bg-[#F3EFE6]/[0.07] px-2.5 font-mono text-[11px] whitespace-nowrap text-[#F3EFE6] transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] hover:border-[#1FB885]/60 hover:bg-[#1FB885]/16 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-[#1FB885]"
            >
              <BriefcaseBusiness className="h-3 w-3 text-[#1FB885]" />
              <span>Work &amp; Resume</span>
            </button>

            {activeStage < 4 && (
              <button
                type="button"
                onClick={() => onJumpToStage(4)}
                aria-label="Skip directly to Workshop Island Citadel"
                className="inline-flex h-7 items-center gap-1 rounded-full border border-[#1FB885]/35 bg-[#1FB885]/12 px-2.5 font-mono text-[11px] whitespace-nowrap text-[#F3EFE6] transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] hover:border-[#1FB885]/65 hover:bg-[#1FB885]/22 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-[#1FB885]"
              >
                <span>Citadel</span>
                <ArrowUpRight className="h-3 w-3 text-[#1FB885]" />
              </button>
            )}
            <span aria-hidden="true" className="h-3.5 w-px bg-[#F3EFE6]/14" />
          </>
        )}

        {/* Audio Mute / Unmute Toggle */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => void onToggleAudio()}
              aria-label={audioEnabled ? 'Mute soundscape' : 'Enable soundscape'}
              aria-pressed={audioEnabled}
              className={cn(
                'flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full border transition-[transform,colors,background-color,border-color] duration-150 ease-[var(--ease-out)] active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
                audioEnabled
                  ? 'border-[#1FB885]/55 bg-[#1FB885]/18 text-[#1FB885]'
                  : 'border-[#F3EFE6]/14 bg-[#F3EFE6]/5 text-[#9EB3A8] hover:text-[#F3EFE6]'
              )}
            >
              {audioEnabled ? (
                <Volume2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              ) : (
                <VolumeX className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            <span className="font-mono text-xs">
              {audioEnabled ? 'Sound on' : 'Muted'}
            </span>
          </TooltipContent>
        </Tooltip>

        {/* Desktop Engine Terminal Trigger */}
        {isDesktop && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                data-terminal-toggle="true"
                onClick={onToggleTerminal}
                aria-label="Toggle Engine Terminal"
                aria-pressed={terminalOpen}
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-[transform,colors,background-color,border-color] duration-150 ease-[var(--ease-out)] active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
                  terminalOpen
                    ? 'border-[#1FB885]/60 bg-[#1FB885]/20 text-[#1FB885]'
                    : 'border-[#F3EFE6]/14 bg-[#F3EFE6]/5 text-[#9EB3A8] hover:text-[#F3EFE6]'
                )}
              >
                <Terminal className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              <span className="font-mono text-xs">
                Engine Shell (` / Ctrl+K)
              </span>
            </TooltipContent>
          </Tooltip>
        )}

        <span aria-hidden="true" className="h-3.5 w-px bg-[#F3EFE6]/14" />

        {/* Debug-only Telemetry (?debug=1) */}
        {isDebug && (
          <>
            <div className="flex items-center gap-2 px-1 font-mono text-xs tabular-nums whitespace-nowrap">
              <span className="text-[#F3EFE6]">
                t={telemetry.progress.toFixed(2)}
              </span>
              <span className="hidden md:inline text-[#1FB885]">
                {roundedFps} FPS
              </span>
            </div>
            <span aria-hidden="true" className="h-3.5 w-px bg-[#F3EFE6]/14" />
          </>
        )}

        {/* Interactive 6-Stage Scrubber */}
        <nav
          aria-label="Act scrubber"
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
                      'relative flex h-6 sm:h-7 min-w-[21px] items-center justify-center rounded-full px-0.5 font-mono text-[10.5px] sm:text-xs tabular-nums transition-[transform,color] duration-150 ease-[var(--ease-out)] active:scale-[0.94] sm:min-w-7 sm:px-2 focus-visible:outline-2 focus-visible:outline-[#1FB885]',
                      isActive
                        ? 'text-[#1FB885] font-medium'
                        : 'text-[#9EB3A8] hover:text-[#F3EFE6]'
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="hud-stage-active-pill"
                        transition={{
                          duration: 0.22,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="absolute inset-0 rounded-full border border-[#1FB885]/55 bg-[#1FB885]/16"
                      />
                    )}
                    <span className="relative z-10">{numLabel}</span>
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
    </header>
  );
}

export default HudTopBar;
