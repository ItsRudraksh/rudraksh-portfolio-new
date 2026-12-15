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
import DecryptedText from '@/components/DecryptedText';
import { ShimmerButton } from '@/components/ui/shimmer-button';
import rawProjectsData from '@/data/projects.json';
import {
  SIGNAL_ZERO_STAGES,
  type ProjectsDataset,
} from '@/types/signalZero';
import { cn } from '@/lib/utils';

const projectsData = rawProjectsData as ProjectsDataset;

export interface StageTitleOverlayProps {
  stageIndex: number;
  progress: number;
  meltRatio: number;
  selectedProjectId: string | null;
  onJumpToProgress: (progress: number, instant?: boolean) => void;
}

export function StageTitleOverlay({
  stageIndex,
  progress,
  meltRatio,
  selectedProjectId,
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
  const isDaylightStage = safeIndex >= 4;
  const isOpenFrequency = safeIndex === 5;
  const hiddenForDrawer = selectedProjectId !== null;
  const owner = projectsData.owner;

  const handleCopyEmail = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(owner.email);
      } else {
        const helper = document.createElement('textarea');
        helper.value = owner.email;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        document.execCommand('copy');
        document.body.removeChild(helper);
      }
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback: open mailto if clipboard API is denied
      window.location.href = `mailto:${owner.email}`;
    }
  };

  if (hiddenForDrawer) {
    return null;
  }

  return (
    <AnimatePresence mode="wait">
      {isOpenFrequency ? (
        <motion.section
          key="stage-6-open-frequency"
          aria-label="Open Frequency Contact Card"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          data-ui-scrollable="true"
          onWheel={(e) => e.stopPropagation()}
          className="pointer-events-auto signal-glass-daylight fixed inset-x-3 bottom-16 z-20 max-h-[calc(100dvh-176px)] overflow-y-auto overscroll-contain rounded-2xl p-3.5 sm:inset-x-auto sm:bottom-24 sm:left-8 sm:w-[440px] sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] tracking-[0.22em] text-[#10E080] uppercase">
              {stage.label}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 font-mono text-[10px] text-[#DCE8E0]">
              <MapPin className="h-3 w-3 text-[#10E080]" />
              Ambala, India
            </span>
          </div>

          <div className="mt-1.5">
            <BlurText
              key={stage.id}
              text={stage.title}
              trigger="load"
              animateBy="words"
              direction="bottom"
              delay={45}
              stepDuration={0.25}
              blur={6}
              distance={14}
              className="font-serif text-2xl sm:text-4xl font-semibold tracking-[0.06em] text-[#F4F8F5] leading-[1.08]"
            />
          </div>

          <div className="mt-1">
            <DecryptedText
              key={`${stage.id}-sub`}
              text={stage.subtitle}
              animateOn="view"
              sequential
              speed={22}
              scrambleColor="#10E080"
              className="font-mono text-[10px] sm:text-[11px] tracking-[0.18em] text-[#10E080] uppercase"
              encryptedClassName="font-mono text-[10px] sm:text-[11px] tracking-[0.18em] text-[#10E080]/55 uppercase"
            />
          </div>

          <div className="mt-3.5 border-t border-white/10 pt-3">
            <p className="font-sans text-sm font-medium text-[#F4F8F5]">
              {owner.name}
            </p>
            <p className="font-sans text-xs text-[#9AB0A4]">
              {owner.title} · {owner.currentRole}
            </p>
          </div>

          {/* One-click Copy Email */}
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-black/30 px-3 py-2">
            <a
              href={`mailto:${owner.email}`}
              className="flex min-w-0 items-center gap-2 font-mono text-xs text-[#F4F8F5] hover:text-[#10E080] transition-colors truncate"
            >
              <Mail className="h-3.5 w-3.5 shrink-0 text-[#10E080]" />
              <span className="truncate">{owner.email}</span>
            </a>

            <button
              type="button"
              onClick={handleCopyEmail}
              aria-label="Copy email address"
              className={cn(
                'inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-[#10E080]',
                copied
                  ? 'border-[#10E080]/60 bg-[#10E080]/20 text-[#10E080]'
                  : 'border-white/15 bg-white/5 text-[#DCE8E0] hover:border-white/30'
              )}
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy
                </>
              )}
            </button>
          </div>

          {/* Social Handles */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a
              href={owner.github}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-1 min-w-fit items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-2.5 py-1.5 font-mono text-[10px] text-[#DCE8E0] transition-colors hover:border-[#10E080]/50 hover:text-[#10E080]"
            >
              <IconBrandGithub className="h-3.5 w-3.5 shrink-0" />
              <span>ItsRudraksh</span>
            </a>

            <a
              href={owner.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-1 min-w-fit items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-2.5 py-1.5 font-mono text-[10px] text-[#DCE8E0] transition-colors hover:border-[#10E080]/50 hover:text-[#10E080]"
            >
              <IconBrandLinkedin className="h-3.5 w-3.5 shrink-0" />
              <span>LinkedIn</span>
            </a>

            <a
              href={owner.x}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-1 min-w-fit items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-2.5 py-1.5 font-mono text-[10px] text-[#DCE8E0] transition-colors hover:border-[#10E080]/50 hover:text-[#10E080]"
            >
              <IconBrandX className="h-3.5 w-3.5 shrink-0" />
              <span>@rudraksh_kapoor</span>
            </a>
          </div>

          {/* REPLAY SIGNAL Button */}
          <div className="mt-4 flex items-center justify-between gap-3">
            <ShimmerButton
              type="button"
              onClick={() => onJumpToProgress(0)}
              shimmerColor="#10E080"
              background="rgba(7, 22, 16, 0.94)"
              borderRadius="9999px"
              className="w-full py-2.5 font-mono text-xs tracking-[0.2em] uppercase"
            >
              <span className="inline-flex items-center gap-2 text-[#F4F8F5]">
                <RotateCcw className="h-3.5 w-3.5 text-[#10E080]" />
                REPLAY SIGNAL
              </span>
            </ShimmerButton>
          </div>
        </motion.section>
      ) : (
        <motion.section
          key={stage.id}
          aria-label={stage.title}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className={cn(
            'pointer-events-none fixed bottom-20 left-3 right-3 z-20 rounded-2xl px-4 py-3 sm:right-auto sm:bottom-24 sm:left-8 sm:max-w-lg sm:px-5 sm:py-4',
            isDaylightStage ? 'signal-glass-daylight' : 'signal-glass'
          )}
        >
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10E080]" />
            <span className="font-mono text-[10px] tracking-[0.22em] text-[#9AB0A4] uppercase">
              {stage.label}
            </span>
            <span className="font-mono text-[10px] text-white/35">
              // {Math.round(progress * 100)}%
            </span>
          </div>

          <div className="mt-1.5">
            <BlurText
              key={stage.id}
              text={stage.title}
              trigger="load"
              animateBy="words"
              direction="bottom"
              delay={45}
              stepDuration={0.26}
              blur={6}
              distance={14}
              className="font-serif text-2xl sm:text-4xl lg:text-[42px] font-semibold tracking-[0.06em] text-[#F4F8F5] leading-[1.08]"
            />
          </div>

          <div className="mt-1.5">
            <DecryptedText
              key={`${stage.id}-sub`}
              text={stage.subtitle}
              animateOn="view"
              sequential
              speed={22}
              scrambleColor="#10E080"
              className="font-mono text-[10px] sm:text-xs tracking-[0.2em] text-[#10E080] uppercase"
              encryptedClassName="font-mono text-[10px] sm:text-xs tracking-[0.2em] text-[#10E080]/55 uppercase"
            />
          </div>

          {safeIndex === 0 && (
            <div className="mt-2.5 flex items-center gap-3">
              <div className="h-1 w-24 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full w-full origin-left bg-[#10E080] transition-transform duration-150 ease-out"
                  style={{
                    transform: `scaleX(${Math.min(1, Math.max(0, meltRatio))})`,
                  }}
                />
              </div>
              <span className="font-mono text-[10px] tracking-[0.16em] text-[#9AB0A4] uppercase tabular-nums">
                MELT {Math.round(Math.min(1, Math.max(0, meltRatio)) * 100)}% ·
                SCROLL TO ADVANCE
              </span>
            </div>
          )}
        </motion.section>
      )}
    </AnimatePresence>
  );
}

export default StageTitleOverlay;
