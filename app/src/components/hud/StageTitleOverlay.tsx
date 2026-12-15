'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Mail, MapPin, RotateCcw } from 'lucide-react';
import {
  IconBrandGithub,
  IconBrandLinkedin,
  IconBrandX,
} from '@tabler/icons-react';
import BlurText from '@/components/BlurText';
import { ShimmerButton } from '@/components/ui/shimmer-button';
import rawProjectsData from '@/data/projects.json';
import {
  SIGNAL_ZERO_STAGES,
  type ActiveGatePrompt,
  type ProjectsDataset,
} from '@/types/signalZero';
import { cn } from '@/lib/utils';

const projectsData = rawProjectsData as ProjectsDataset;
const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

export interface StageTitleOverlayProps {
  stageIndex: number;
  activeGatePrompt: ActiveGatePrompt;
  gate2Charge: number;
  gate3Charge: number;
  selectedProjectId: string | null;
  spireOpen: boolean;
  onJumpToProgress: (progress: number, instant?: boolean) => void;
  onGateHold: (active: boolean) => void;
}

/**
 * V4 Overlay:
 * - Bottom-left DOM narrative subtitle box for Stages 1-5 is REMOVED completely
 *   (narrative headlines live in-world via WebGL WorldNarrativeText).
 * - Renders only minimal center-bottom hold ring for Gate 2 / Gate 3, plus the
 *   compact Stage 6 Contact Card.
 */
export function StageTitleOverlay({
  stageIndex,
  activeGatePrompt,
  gate2Charge,
  gate3Charge,
  selectedProjectId,
  spireOpen,
  onJumpToProgress,
  onGateHold,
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
  const hiddenForModal = selectedProjectId !== null || spireOpen;
  const owner = projectsData.owner;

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

  const showHoldGate =
    !isFinalAct && (activeGatePrompt === 'gate2' || activeGatePrompt === 'gate3');
  const holdCharge = activeGatePrompt === 'gate2' ? gate2Charge : gate3Charge;
  const holdLabel =
    activeGatePrompt === 'gate2'
      ? 'HOLD TO BREAK THE SURFACE'
      : 'HOLD TO ENTER';
  const isDarkGate = activeGatePrompt === 'gate2';

  const ringRadius = 18;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - Math.min(1, Math.max(0, holdCharge)));

  return (
    <AnimatePresence mode="popLayout">
      {isFinalAct ? (
        <motion.section
          key="stage-6-contact"
          aria-label="Contact Card"
          initial={{ opacity: 0, y: 12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.98 }}
          transition={{ duration: 0.24, ease: EASE_OUT }}
          data-ui-scrollable="true"
          onWheel={(e) => e.stopPropagation()}
          className="pointer-events-auto fluted-console fixed inset-x-3 bottom-3 z-20 max-h-[34dvh] overflow-y-auto overscroll-contain rounded-2xl px-3.5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:bottom-24 sm:left-8 sm:max-h-[calc(100dvh-160px)] sm:w-[440px] sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs tracking-[0.02em] text-[#10E080]">
              {stage.label}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 font-mono text-xs text-[#DCE8E0]">
              <MapPin className="h-3 w-3 text-[#10E080]" />
              Ambala, India
            </span>
          </div>

          <div className="mt-1 sm:mt-2">
            <BlurText
              key={stage.id}
              text={stage.title}
              trigger="load"
              animateBy="words"
              animationFrom={{ filter: 'blur(5px)', opacity: 0, y: 8 }}
              animationTo={[{ filter: 'blur(0px)', opacity: 1, y: 0 }]}
              easing={EASE_OUT}
              delay={30}
              stepDuration={0.22}
              className="font-display text-xl sm:text-3xl font-bold text-[#F4F8F5] text-balance"
            />
          </div>

          <p className="mt-1 sm:mt-2 font-sans text-xs sm:text-sm leading-snug sm:leading-relaxed text-[#DCE8E0]/90">
            {stage.subtitle}
          </p>

          <div className="mt-2 sm:mt-3.5 flex items-center justify-between gap-1.5 sm:gap-2 rounded-xl border border-white/15 bg-black/30 px-2.5 py-1.5 sm:px-3 sm:py-2">
            <a
              href={`mailto:${owner.email}`}
              className="flex min-w-0 items-center gap-1.5 sm:gap-2 font-mono text-xs text-[#F4F8F5] hover:text-[#10E080] transition-colors truncate"
            >
              <Mail className="h-3.5 w-3.5 shrink-0 text-[#10E080]" />
              <span className="truncate">{owner.email}</span>
            </a>

            <button
              type="button"
              onClick={handleCopyEmail}
              aria-label="Copy email address"
              className={cn(
                'inline-flex w-[80px] shrink-0 items-center justify-center gap-1 rounded-lg border px-2 py-1 font-mono text-xs transition-[transform,background-color,border-color,color] duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#10E080]',
                copied
                  ? 'border-[#10E080]/60 bg-[#10E080]/20 text-[#10E080]'
                  : 'border-white/15 bg-white/5 text-[#DCE8E0] hover:border-white/30'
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

          <div className="mt-2 sm:mt-3 flex items-center gap-1.5 sm:gap-2">
            <a
              href={owner.github}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-auto items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-2 py-1 sm:px-2.5 sm:py-1.5 font-sans text-xs font-medium whitespace-nowrap text-[#DCE8E0] transition-[transform,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-[#10E080]/50 hover:text-[#10E080] active:scale-[0.97]"
            >
              <IconBrandGithub className="h-3.5 w-3.5 shrink-0" />
              <span>ItsRudraksh</span>
            </a>

            <a
              href={owner.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-auto items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-2 py-1 sm:px-2.5 sm:py-1.5 font-sans text-xs font-medium whitespace-nowrap text-[#DCE8E0] transition-[transform,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-[#10E080]/50 hover:text-[#10E080] active:scale-[0.97]"
            >
              <IconBrandLinkedin className="h-3.5 w-3.5 shrink-0" />
              <span>LinkedIn</span>
            </a>

            <a
              href={owner.x}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-auto items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-2 py-1 sm:px-2.5 sm:py-1.5 font-sans text-xs font-medium whitespace-nowrap text-[#DCE8E0] transition-[transform,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-[#10E080]/50 hover:text-[#10E080] active:scale-[0.97]"
            >
              <IconBrandX className="h-3.5 w-3.5 shrink-0" />
              <span>@rudraksh_kapoor</span>
            </a>
          </div>

          <div className="mt-2 sm:mt-3.5">
            <ShimmerButton
              type="button"
              onClick={() => onJumpToProgress(0)}
              shimmerColor="#10E080"
              background="rgba(7, 22, 16, 0.94)"
              borderRadius="9999px"
              className="w-full py-1.5 sm:py-2.5 font-sans text-xs font-medium"
            >
              <span className="inline-flex items-center gap-2 text-[#F4F8F5]">
                <RotateCcw className="h-3.5 w-3.5 text-[#10E080]" />
                Back to top
              </span>
            </ShimmerButton>
          </div>
        </motion.section>
      ) : showHoldGate ? (
        <motion.div
          key={`gate-hold-${activeGatePrompt}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 6 }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
          className="pointer-events-auto fixed bottom-8 left-1/2 z-20 -translate-x-1/2"
        >
          <button
            type="button"
            onPointerDown={() => onGateHold(true)}
            onPointerUp={() => onGateHold(false)}
            onPointerLeave={() => onGateHold(false)}
            onPointerCancel={() => onGateHold(false)}
            className="group flex flex-col items-center gap-2 focus-visible:outline-none"
          >
            <span className="relative flex h-12 w-12 items-center justify-center rounded-full">
              <svg
                width="48"
                height="48"
                viewBox="0 0 48 48"
                className="-rotate-90"
              >
                <circle
                  cx="24"
                  cy="24"
                  r={ringRadius}
                  fill="none"
                  stroke={isDarkGate ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.2)'}
                  strokeWidth="1.75"
                />
                <circle
                  cx="24"
                  cy="24"
                  r={ringRadius}
                  fill="none"
                  stroke={isDarkGate ? '#F87171' : '#0F766E'}
                  strokeWidth="2.25"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  strokeLinecap="round"
                />
              </svg>
              <span
                className={cn(
                  'absolute h-2 w-2 rounded-full transition-transform duration-150 group-active:scale-125',
                  isDarkGate ? 'bg-[#F87171]' : 'bg-[#0F766E]'
                )}
              />
            </span>
            <span
              className={cn(
                'font-mono text-[11px] tracking-[0.14em] whitespace-nowrap',
                isDarkGate ? 'text-[#F4F1EA] signal-sub-shadow' : 'text-[#0F172A]'
              )}
            >
              {holdLabel}
            </span>
          </button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export default StageTitleOverlay;
