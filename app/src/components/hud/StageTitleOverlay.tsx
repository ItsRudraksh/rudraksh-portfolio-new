'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
  type ScreenNdcRect,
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
  stage6SignComplete?: boolean;
  onJumpToProgress: (progress: number, instant?: boolean) => void;
  onReplayFinaleSign?: () => void;
  onSetFinaleSignoffRect?: (rect: ScreenNdcRect | null) => void;
}

export function StageTitleOverlay({
  stageIndex,
  progress,
  meltRatio,
  selectedProjectId,
  spireOpen,
  skyMode = 'twilight',
  stage6SignComplete = false,
  onJumpToProgress,
  onReplayFinaleSign,
  onSetFinaleSignoffRect,
}: StageTitleOverlayProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const signoffBoxRef = useRef<HTMLDivElement>(null);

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

  // Measure unblurred Signature Bay rect into WebGL NDC coordinates for Stage 6 hand + "RK" laser
  useLayoutEffect(() => {
    const pushRect =
      onSetFinaleSignoffRect ??
      ((rect: ScreenNdcRect | null) => {
        // Fallback no-op when caller omits prop
        void rect;
      });

    if (!isFinalAct || hiddenForModal) {
      pushRect(null);
      return;
    }

    const el = signoffBoxRef.current;
    if (!el) {
      pushRect(null);
      return;
    }

    const measure = () => {
      const node = signoffBoxRef.current;
      if (!node) return;
      const r = node.getBoundingClientRect();
      const vw = Math.max(window.innerWidth, 1);
      const vh = Math.max(window.innerHeight, 1);
      if (r.width <= 0 || r.height <= 0) {
        pushRect(null);
        return;
      }
      pushRect({
        centerX: ((r.left + r.width / 2) / vw) * 2 - 1,
        centerY: 1 - ((r.top + r.height / 2) / vh) * 2,
        halfWidth: r.width / vw,
        halfHeight: r.height / vh,
        visible: true,
      });
    };

    measure();
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    window.addEventListener('resize', measure);
    let active = true;
    void document.fonts?.ready.then(() => {
      if (active) measure();
    });

    return () => {
      active = false;
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      pushRect(null);
    };
  }, [isFinalAct, hiddenForModal, onSetFinaleSignoffRect]);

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

  const handleReplaySign = () => {
    if (onReplayFinaleSign) {
      onReplayFinaleSign();
      return;
    }
    window.__SIGNAL_ZERO__?.replayFinaleSign?.();
  };

  if (hiddenForModal) {
    return null;
  }

  return (
    <AnimatePresence>
      {isFinalAct ? (
        <motion.section
          key="stage-6-contact"
          aria-label="Contact Card"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: EASE_OUT }}
          data-ui-scrollable="true"
          onWheel={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed inset-x-3 bottom-3 z-20 flex max-h-[50dvh] flex-col overflow-hidden rounded-2xl border border-[#1FB885]/28 shadow-[0_24px_64px_rgba(0,0,0,0.52)] sm:inset-x-auto sm:bottom-20 sm:right-8 sm:max-h-[calc(100dvh-156px)] sm:w-[416px] lg:right-14 lg:w-[446px]"
        >
          {/* Region 1: Unblurred Signature Bay (zero backdrop-blur so 3D Hand & "RK" spline render razor-sharp) */}
          <div
            data-rk-signoff-box="true"
            className="blueprint-grid-hairline relative shrink-0 bg-[#040a08]/42 px-3 pt-2 pb-1.5 sm:px-4 sm:pt-3 sm:pb-2"
          >
            {/* Architectural corner registration ticks */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1.5 left-1.5 h-2 w-2 border-t border-l border-[#1FB885]/65"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1.5 right-1.5 h-2 w-2 border-t border-r border-[#1FB885]/65"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1.5 left-1.5 h-2 w-2 border-b border-l border-[#1FB885]/65"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-1.5 bottom-1.5 h-2 w-2 border-r border-b border-[#1FB885]/65"
            />

            {/* Top strip */}
            <div className="flex items-center justify-between gap-2 rounded-lg bg-[#040a08]/45 px-1.5 py-0.5">
              <span className="font-mono text-[10px] sm:text-[11px] tracking-[0.06em] uppercase text-[#1FB885] signal-sub-shadow">
                {stage.label}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#F3EFE6]/16 bg-[#040a08]/72 px-2 py-0.5 font-mono text-[10px] sm:text-[11px] text-[#DCE6DF]">
                <MapPin className="h-3 w-3 shrink-0 text-[#1FB885]" />
                Ambala, India
              </span>
            </div>

            {/* Clear WebGL "RK" Signature Viewport */}
            <div ref={signoffBoxRef} className="relative h-[68px] w-full sm:h-[98px]">
              <button
                type="button"
                data-replay-signoff="true"
                onClick={handleReplaySign}
                aria-label="Replay RK signature animation"
                className={cn(
                  'absolute right-0.5 bottom-0.5 inline-flex items-center gap-1 rounded-full border border-[#1FB885]/35 bg-[#040a08]/78 px-2 py-0.5 font-mono text-[10px] text-[#DCE6DF] transition-[opacity,transform,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-[#1FB885]/70 hover:text-[#1FB885] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
                  stage6SignComplete ? 'opacity-95' : 'opacity-70 hover:opacity-100'
                )}
              >
                <RotateCcw className="h-2.5 w-2.5 text-[#1FB885]" />
                <span>Replay Sign-Off</span>
              </button>
            </div>
          </div>

          {/* Region 2: Frosted Glass Contact & CTA Panel */}
          <div className="fluted-console !border-x-0 !border-b-0 !border-t !border-t-white/12 !shadow-none px-3.5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-4">
            <h2 className="font-display text-[20px] sm:text-3xl font-bold leading-[1.06] text-[#F3EFE6] text-balance">
              Let&apos;s build something{' '}
              <span className="font-editorial-italic font-normal text-[#1FB885]">
                concrete.
              </span>
            </h2>

            <p className="mt-1 sm:mt-1.5 font-sans text-[11px] sm:text-sm leading-snug sm:leading-relaxed text-[#DCE6DF]/88">
              {stage.subtitle}
            </p>

            <div className="mt-2 sm:mt-3 flex items-center justify-between gap-2 rounded-lg border border-[#F3EFE6]/14 bg-black/30 px-2.5 py-1 sm:px-3 sm:py-2">
              <a
                href={`mailto:${owner.email}`}
                className="flex min-w-0 items-center gap-2 font-mono text-[11px] sm:text-xs text-[#F3EFE6] transition-colors hover:text-[#1FB885] truncate"
              >
                <Mail className="h-3.5 w-3.5 shrink-0 text-[#1FB885]" />
                <span className="truncate">{owner.email}</span>
              </a>

              <button
                type="button"
                onClick={handleCopyEmail}
                aria-label="Copy email address"
                className={cn(
                  'inline-flex w-[72px] sm:w-[78px] shrink-0 items-center justify-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] sm:text-xs transition-[transform,background-color,border-color,color] duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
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

            <div className="mt-1.5 sm:mt-2.5 flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2">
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
