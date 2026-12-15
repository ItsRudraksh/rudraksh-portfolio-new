'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Mail, MapPin, RotateCcw } from 'lucide-react';
import {
  IconBrandGithub,
  IconBrandLinkedin,
  IconBrandX,
} from '@tabler/icons-react';
import { ShimmerButton } from '@/components/ui/shimmer-button';
import rawProjectsData from '@/data/projects.json';
import {
  ANCHOR_COPY_LINES,
  type CopyAnchorZone,
} from '@/timeline/masterTimeline';
import {
  SIGNAL_ZERO_STAGES,
  type ProjectsDataset,
  type SkyMode,
} from '@/types/signalZero';
import { cn } from '@/lib/utils';

const projectsData = rawProjectsData as ProjectsDataset;
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

const ZONE_CLASSES: Record<CopyAnchorZone, string> = {
  'top-left':
    'top-[4.75rem] left-4 max-w-[260px] sm:top-24 sm:left-10 sm:max-w-[360px] text-left items-start',
  'bottom-right':
    'bottom-12 right-4 max-w-[260px] sm:bottom-24 sm:right-10 sm:max-w-[360px] text-right items-end',
  'left-mid':
    'top-[5.25rem] left-4 max-w-[260px] translate-y-0 sm:top-[38%] sm:left-10 sm:-translate-y-1/2 sm:max-w-[360px] text-left items-start',
  'right-mid':
    'bottom-[4.5rem] right-4 top-auto translate-y-0 max-w-[260px] sm:bottom-auto sm:top-[62%] sm:right-10 sm:-translate-y-1/2 sm:max-w-[360px] text-right items-end',
  'top-center':
    'top-[4.75rem] sm:top-20 left-1/2 -translate-x-1/2 w-[calc(100vw-2rem)] max-w-[310px] sm:w-auto sm:max-w-[440px] text-center items-center',
  'bottom-center':
    'bottom-12 sm:bottom-16 left-1/2 -translate-x-1/2 w-[calc(100vw-2rem)] max-w-[320px] sm:w-auto sm:max-w-[460px] text-center items-center',
};

export interface StageTitleOverlayProps {
  stageIndex: number;
  progress: number;
  meltRatio: number;
  selectedProjectId: string | null;
  spireOpen: boolean;
  skyMode?: SkyMode;
  onJumpToProgress: (progress: number, instant?: boolean) => void;
}

export function StageTitleOverlay({
  stageIndex,
  progress,
  meltRatio,
  selectedProjectId,
  spireOpen,
  skyMode = 'twilight',
  onJumpToProgress,
}: StageTitleOverlayProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const safeIndex = Math.min(
    Math.max(stageIndex, 0),
    SIGNAL_ZERO_STAGES.length - 1
  );
  const stage = SIGNAL_ZERO_STAGES[safeIndex];
  const isFinalAct = safeIndex === 5;
  const isDaylight = safeIndex >= 4 && skyMode !== 'twilight';
  const hiddenForModal = selectedProjectId !== null || spireOpen;
  const owner = projectsData.owner;
  const clampedMelt = Math.min(1, Math.max(0, meltRatio));

  const activeAnchorLines = ANCHOR_COPY_LINES.filter(
    (line) => progress >= line.range[0] && progress <= line.range[1]
  );

  const handleCopyEmail = async () => {
    let didCopy = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(owner.email);
        didCopy = true;
      }
    } catch {
      didCopy = false;
    }

    if (!didCopy) {
      try {
        const helper = document.createElement('textarea');
        helper.value = owner.email;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        didCopy = document.execCommand('copy');
        document.body.removeChild(helper);
      } catch {
        didCopy = false;
      }
    }

    if (didCopy) {
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } else {
      window.location.href = `mailto:${owner.email}`;
    }
  };

  if (hiddenForModal) {
    return null;
  }

  return (
    <AnimatePresence mode="popLayout">
      {isFinalAct ? (
        <motion.section
          key="stage-6-contact"
          aria-label="Contact Card"
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.98 }}
          transition={{ duration: 0.28, ease: EASE_OUT }}
          data-ui-scrollable="true"
          onWheel={(e) => e.stopPropagation()}
          className="pointer-events-auto fluted-console fixed inset-x-3 bottom-3 z-20 max-h-[42dvh] overflow-y-auto overscroll-contain rounded-xl px-3.5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:bottom-24 sm:left-8 sm:max-h-[calc(100dvh-160px)] sm:w-[436px] sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] tracking-[0.06em] uppercase text-[#1FB885]">
              {stage.label}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F3EFE6]/15 bg-[#F3EFE6]/5 px-2.5 py-0.5 font-mono text-[11px] text-[#DCE6DF]">
              <MapPin className="h-3 w-3 text-[#1FB885]" />
              Ambala, India
            </span>
          </div>

          <h2 className="mt-1.5 sm:mt-2 font-display text-[21px] sm:text-3xl font-bold leading-[1.06] text-[#F3EFE6] text-balance">
            Let&apos;s build something{' '}
            <span className="font-editorial-italic font-normal text-[#1FB885]">
              concrete.
            </span>
          </h2>

          <p className="mt-1 sm:mt-1.5 font-sans text-[11px] sm:text-sm leading-snug sm:leading-relaxed text-[#DCE6DF]/88">
            {stage.subtitle}
          </p>

          <div className="mt-2 sm:mt-3 flex items-center justify-between gap-2 rounded-lg border border-[#F3EFE6]/14 bg-black/30 px-2.5 py-1.5 sm:px-3 sm:py-2">
            <a
              href={`mailto:${owner.email}`}
              className="flex min-w-0 items-center gap-2 font-mono text-[11px] sm:text-xs text-[#F3EFE6] hover:text-[#1FB885] transition-colors truncate"
            >
              <Mail className="h-3.5 w-3.5 shrink-0 text-[#1FB885]" />
              <span className="truncate">{owner.email}</span>
            </a>

            <button
              type="button"
              onClick={handleCopyEmail}
              aria-label="Copy email address"
              className={cn(
                'inline-flex w-[74px] sm:w-[78px] shrink-0 items-center justify-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] sm:text-xs transition-[transform,background-color,border-color,color] duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
                copied
                  ? 'border-[#1FB885]/60 bg-[#1FB885]/20 text-[#1FB885]'
                  : 'border-[#F3EFE6]/15 bg-[#F3EFE6]/5 text-[#DCE6DF] hover:border-[#F3EFE6]/30'
              )}
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 shrink-0" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3 shrink-0" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-2 sm:mt-2.5 flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2">
            <a
              href={owner.github}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-1 basis-[calc(50%-0.25rem)] sm:basis-auto sm:flex-auto items-center justify-center gap-1.5 rounded-lg border border-[#F3EFE6]/12 bg-[#F3EFE6]/5 px-2 py-1 sm:px-2.5 sm:py-1.5 font-sans text-[11px] sm:text-xs font-medium whitespace-nowrap text-[#DCE6DF] transition-[transform,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-[#1FB885]/50 hover:text-[#1FB885] active:scale-[0.97]"
            >
              <IconBrandGithub className="h-3.5 w-3.5 shrink-0" />
              <span>ItsRudraksh</span>
            </a>

            <a
              href={owner.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-1 basis-[calc(50%-0.25rem)] sm:basis-auto sm:flex-auto items-center justify-center gap-1.5 rounded-lg border border-[#F3EFE6]/12 bg-[#F3EFE6]/5 px-2 py-1 sm:px-2.5 sm:py-1.5 font-sans text-[11px] sm:text-xs font-medium whitespace-nowrap text-[#DCE6DF] transition-[transform,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-[#1FB885]/50 hover:text-[#1FB885] active:scale-[0.97]"
            >
              <IconBrandLinkedin className="h-3.5 w-3.5 shrink-0" />
              <span>LinkedIn</span>
            </a>

            <a
              href={owner.x}
              target="_blank"
              rel="noopener noreferrer"
              className="flex basis-full sm:basis-auto sm:flex-auto items-center justify-center gap-1.5 rounded-lg border border-[#F3EFE6]/12 bg-[#F3EFE6]/5 px-2 py-1 sm:px-2.5 sm:py-1.5 font-sans text-[11px] sm:text-xs font-medium whitespace-nowrap text-[#DCE6DF] transition-[transform,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-[#1FB885]/50 hover:text-[#1FB885] active:scale-[0.97]"
            >
              <IconBrandX className="h-3.5 w-3.5 shrink-0" />
              <span>@rudraksh_kapoor</span>
            </a>
          </div>

          <div className="mt-2 sm:mt-3">
            <ShimmerButton
              type="button"
              onClick={() => onJumpToProgress(0)}
              shimmerColor="#1FB885"
              background="rgba(8, 20, 16, 0.94)"
              borderRadius="9999px"
              className="w-full py-1.5 sm:py-2 font-sans text-xs font-medium"
            >
              <span className="inline-flex items-center gap-2 text-[#F3EFE6]">
                <RotateCcw className="h-3.5 w-3.5 text-[#1FB885]" />
                Back to top
              </span>
            </ShimmerButton>
          </div>
        </motion.section>
      ) : (
        <div
          key="anchor-editorial-layer"
          className="pointer-events-none fixed inset-0 z-20"
        >
          <AnimatePresence>
            {activeAnchorLines.map((line) => (
              <motion.div
                key={`${line.zone}-${line.text}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.34, ease: EASE_OUT }}
                className={cn(
                  'pointer-events-none fixed flex flex-col',
                  ZONE_CLASSES[line.zone]
                )}
              >
                {isDaylight && line.zone === 'top-left' && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-x-20 -inset-y-14 -z-10"
                    style={{
                      background:
                        'radial-gradient(ellipse 68% 64% at 36% 48%, rgba(5, 11, 9, 0.46) 0%, rgba(5, 11, 9, 0.18) 42%, rgba(5, 11, 9, 0) 70%)',
                    }}
                  />
                )}

                {line.eyebrow && (
                  <div className="mb-1.5 flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={cn(
                        'h-1.5 w-1.5 rounded-full bg-[#1FB885]',
                        isDaylight && 'shadow-[0_0_8px_rgba(4,10,8,0.9)]'
                      )}
                    />
                    <span
                      className={cn(
                        'font-mono text-[11px] tracking-[0.08em] uppercase',
                        isDaylight
                          ? 'text-[#F3EFE6]/95 signal-sub-shadow-daylight'
                          : 'text-[#DCE6DF]/90 signal-sub-shadow'
                      )}
                    >
                      {line.eyebrow}
                    </span>
                  </div>
                )}

                <h1
                  className={cn(
                    'font-display text-[28px] sm:text-4xl lg:text-[52px] font-bold text-[#F3EFE6] text-balance',
                    isDaylight
                      ? 'signal-text-shadow-daylight'
                      : 'signal-text-shadow'
                  )}
                >
                  {line.text}
                  {line.italicWord && (
                    <>
                      {' '}
                      <span className="font-editorial-italic font-medium text-[#F3EFE6]">
                        {line.italicWord}
                      </span>
                    </>
                  )}
                </h1>

                {line.sub && (
                  <p
                    className={cn(
                      'mt-2 font-sans text-xs sm:text-[14px] leading-relaxed',
                      isDaylight
                        ? 'text-[#F3EFE6]/95 signal-sub-shadow-daylight'
                        : 'text-[#DCE6DF]/90 signal-sub-shadow'
                    )}
                  >
                    {line.sub}
                  </p>
                )}

                {/* Beat 01 frost trace hairline */}
                {progress <= 0.064 && line.zone === 'bottom-center' && (
                  <div className="mt-3 flex items-center gap-3">
                    <div className="h-[1.5px] w-24 overflow-hidden rounded-full bg-[#F3EFE6]/25">
                      <div
                        className="h-full w-full origin-left bg-[#1FB885] transition-transform duration-150 ease-[var(--ease-out)]"
                        style={{ transform: `scaleX(${clampedMelt})` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] tracking-[0.04em] text-[#DCE6DF]/90 signal-sub-shadow tabular-nums">
                      {Math.round(clampedMelt * 100)}% cleared
                    </span>
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </AnimatePresence>
  );
}

export default StageTitleOverlay;
