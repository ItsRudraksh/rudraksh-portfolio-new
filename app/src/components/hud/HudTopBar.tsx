'use client';

import { motion } from 'motion/react';
import { Volume2, VolumeX } from 'lucide-react';
import ShinyText from '@/components/ShinyText';
import GlassSurface from '@/components/GlassSurface';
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

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-col items-start gap-2 px-3 pt-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:pt-5">
      {/* Top-Left Brand Wordmark */}
      <button
        type="button"
        onClick={() => onJumpToStage(0)}
        aria-label="SIGNAL // ZERO — Jump to Stage 01"
        className="pointer-events-auto signal-glass-daylight group flex max-w-full flex-col items-start rounded-2xl px-3.5 py-2 text-left transition-transform duration-150 hover:border-white/30 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#10E080]"
      >
        <ShinyText
          text="SIGNAL // ZERO"
          color="#F4F8F5"
          shineColor="#10E080"
          speed={3.2}
          delay={1.4}
          shineWidth={42}
          className="font-serif text-sm sm:text-base font-semibold tracking-[0.18em] leading-none"
        />
        <span className="mt-1 font-mono text-[9px] sm:text-[10px] tracking-[0.18em] text-[#9AB0A4] uppercase whitespace-nowrap">
          RUDRAKSH KAPOOR // WEBGL
        </span>
      </button>

      {/* Top-Right Telemetry, Audio Toggle & Stage Scrubber */}
      <GlassSurface
        width="auto"
        height="auto"
        borderRadius={999}
        refraction={false}
        blur={12}
        saturation={1.45}
        backgroundOpacity={0.18}
        style={{ colorScheme: 'dark' }}
        className="pointer-events-auto self-end sm:self-auto max-w-[calc(100vw-24px)]"
      >
        {/* Dark obsidian scrim guarantees WCAG AA+ over both obsidian and daylight Citadel sky */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-[#07110d]/74"
        />

        <div className="flex items-center gap-1.5 px-1 py-0.5 sm:gap-2.5 sm:px-1.5">
          {/* Audio Mute / Unmute Toggle */}
          <Tooltip>
            <TooltipTrigger asChild>
              <motion.button
                type="button"
                onClick={() => void onToggleAudio()}
                whileTap={{ scale: 0.92 }}
                aria-label={audioEnabled ? 'Mute soundscape' : 'Enable soundscape'}
                aria-pressed={audioEnabled}
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-[#10E080]',
                  audioEnabled
                    ? 'border-[#10E080]/50 bg-[#10E080]/15 text-[#10E080]'
                    : 'border-white/15 bg-white/5 text-[#9AB0A4] hover:text-[#F4F8F5]'
                )}
              >
                {audioEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
              </motion.button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              <span className="font-mono text-[11px]">
                {audioEnabled ? 'Sound On' : 'Muted'}
              </span>
            </TooltipContent>
          </Tooltip>

          <span aria-hidden="true" className="h-4 w-px bg-white/15" />

          {/* Live Scroll & Frame Telemetry */}
          <div className="flex items-center gap-2 font-mono text-[10px] sm:text-[11px] tabular-nums whitespace-nowrap">
            <span className="text-[#F4F8F5]">
              t={telemetry.progress.toFixed(2)}
            </span>
            <span className="hidden md:inline text-[#10E080]">
              {roundedFps} FPS
            </span>
          </div>

          <span aria-hidden="true" className="h-4 w-px bg-white/15" />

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
                        'relative flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 font-mono text-[10px] tabular-nums transition-colors sm:h-7 sm:min-w-7 sm:px-2 sm:text-[11px] focus-visible:outline-2 focus-visible:outline-[#10E080]',
                        isActive
                          ? 'text-[#10E080] font-medium'
                          : 'text-[#9AB0A4] hover:text-[#F4F8F5]'
                      )}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="hud-stage-active-pill"
                          transition={{
                            type: 'spring',
                            stiffness: 420,
                            damping: 32,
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
      </GlassSurface>
    </header>
  );
}

export default HudTopBar;
