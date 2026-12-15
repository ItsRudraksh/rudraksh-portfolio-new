'use client';

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { AudioLines, Square, Volume2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface VoxaVoiceBarProps {
  voxaSpeaking: boolean;
  onTriggerVoxaSpeak?: (text: string) => void;
  onStopVoxaSpeak?: () => void;
  onSetVoxaPulse?: (amplitude: number, active: boolean) => void;
}

const SAMPLE_CHIPS = [
  'Terraform the lagoon with harmonic light.',
  'Waterr AI to Sarv Bio Labs, live signal check.',
] as const;

const BAR_WEIGHTS = [
  0.34, 0.56, 0.78, 0.94, 0.68, 1.0, 0.84, 0.62,
  0.9, 0.74, 0.96, 0.64, 0.82, 0.54, 0.7, 0.42,
];

export function VoxaVoiceBar({
  voxaSpeaking,
  onTriggerVoxaSpeak,
  onStopVoxaSpeak,
  onSetVoxaPulse,
}: VoxaVoiceBarProps) {
  const [line, setLine] = useState<string>(SAMPLE_CHIPS[0]);
  const [localSpeaking, setLocalSpeaking] = useState(false);

  const barsRef = useRef<HTMLDivElement>(null);
  const lastEngineAmpMsRef = useRef(0);
  const fallbackTimerRef = useRef<number | null>(null);

  const isSpeaking = voxaSpeaking || localSpeaking;

  // Listen for direct WebGL engine amplitude updates so React never re-renders per frame
  useEffect(() => {
    const onAmpEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ amplitude?: number }>).detail;
      const amp =
        typeof detail?.amplitude === 'number'
          ? Math.max(0, Math.min(1, detail.amplitude))
          : 0;
      lastEngineAmpMsRef.current = performance.now();
      barsRef.current?.style.setProperty('--voxa-amp', amp.toFixed(3));
    };

    window.addEventListener('signalzero:voxa-amp', onAmpEvent);
    return () => window.removeEventListener('signalzero:voxa-amp', onAmpEvent);
  }, []);

  // Animate CSS --voxa-amp cleanly without React setState spam while speaking
  useEffect(() => {
    const barsEl = barsRef.current;
    if (!barsEl) return;

    if (!isSpeaking) {
      barsEl.style.setProperty('--voxa-amp', '0');
      return;
    }

    const reduceMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduceMotion) {
      barsEl.style.setProperty('--voxa-amp', '0.55');
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (now - lastEngineAmpMsRef.current < 120) {
        return;
      }
      const t = (now - start) / 1000;
      const amp = Math.min(
        1,
        Math.max(
          0.18,
          0.48 +
            0.28 * Math.sin(t * 11.4) +
            0.18 * Math.sin(t * 23.7 + 0.9) +
            0.08 * Math.cos(t * 5.2)
        )
      );
      barsEl.style.setProperty('--voxa-amp', amp.toFixed(3));
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isSpeaking]);

  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
      }
    };
  }, []);

  const speakText = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return;
    setLine(clean);

    onTriggerVoxaSpeak?.(clean);

    // Only run local fallback if WebGL engine hasn't wired triggerVoxaSpeak yet
    const engineWired =
      typeof window !== 'undefined' &&
      typeof window.__SIGNAL_ZERO__?.triggerVoxaSpeak === 'function';
    if (engineWired) return;

    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }

    setLocalSpeaking(true);
    onSetVoxaPulse?.(0.75, true);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        utter.rate = 1.02;
        utter.pitch = 1.0;
        utter.onend = () => {
          setLocalSpeaking(false);
          onSetVoxaPulse?.(0, false);
        };
        utter.onerror = () => {
          setLocalSpeaking(false);
          onSetVoxaPulse?.(0, false);
        };
        window.speechSynthesis.speak(utter);
        fallbackTimerRef.current = window.setTimeout(() => {
          setLocalSpeaking(false);
          onSetVoxaPulse?.(0, false);
        }, Math.max(2200, clean.length * 75));
        return;
      } catch {
        // Fallback timer below handles environments without TTS voices
      }
    }

    fallbackTimerRef.current = window.setTimeout(() => {
      setLocalSpeaking(false);
      onSetVoxaPulse?.(0, false);
    }, Math.max(1800, clean.length * 60));
  };

  const handleStop = () => {
    onStopVoxaSpeak?.();
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser cancel errors
      }
    }
    setLocalSpeaking(false);
    onSetVoxaPulse?.(0, false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    speakText(line);
  };

  return (
    <div
      data-voxa-bar="true"
      className="flex flex-col gap-2.5 rounded-xl border border-[#EC4899]/28 bg-[#0a0810]/82 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#F9A8D4]">
          <AudioLines className="h-3.5 w-3.5 text-[#EC4899]" />
          <span>{isSpeaking ? 'Terraforming lagoon...' : 'Live Acoustic TTS'}</span>
        </span>

        {/* 16-bar CSS --voxa-amp equalizer */}
        <div
          ref={barsRef}
          aria-hidden="true"
          className="flex h-5 items-end gap-[3px]"
          style={{ '--voxa-amp': '0' } as React.CSSProperties}
        >
          {BAR_WEIGHTS.map((weight, idx) => (
            <span
              key={idx}
              className={cn(
                'h-full w-[2.5px] origin-bottom rounded-full transition-colors duration-150',
                isSpeaking ? 'bg-[#EC4899]' : 'bg-[#EC4899]/35'
              )}
              style={{
                transform: `scaleY(calc(0.2 + var(--voxa-amp, 0) * ${weight}))`,
              }}
            />
          ))}
        </div>
      </div>

      {/* Inline TTS Form */}
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          type="text"
          data-voxa-input="true"
          value={line}
          onChange={(e) => setLine(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          onKeyUp={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
          placeholder="Type any line to hear Voxa terraform the lagoon..."
          aria-label="Line for Voxa speech synthesis"
          enterKeyHint="send"
          className="h-9 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/45 px-2.5 font-sans text-base text-[#F3EFE6] placeholder:text-[#8DA298] focus:border-[#EC4899]/70 focus:outline-none sm:text-xs"
        />

        <button
          type="submit"
          data-voxa-submit="true"
          aria-label="Speak and pulse acoustic ocean"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#EC4899] px-3 font-sans text-xs font-semibold text-[#18040f] transition-[transform,background-color] duration-150 ease-[var(--ease-out)] hover:bg-[#EC4899]/90 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-[#EC4899]"
        >
          <Volume2 className="h-3.5 w-3.5" />
          <span>Speak</span>
        </button>

        {isSpeaking && (
          <button
            type="button"
            data-voxa-stop="true"
            onClick={handleStop}
            aria-label="Stop speech"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/18 bg-white/8 text-[#F3EFE6] transition-[transform,border-color,background-color] duration-150 ease-[var(--ease-out)] hover:border-[#EC4899]/60 hover:bg-white/14 active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-[#EC4899]"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
          </button>
        )}
      </form>

      {/* Two one-click sample chips */}
      <div className="flex flex-wrap gap-1.5">
        {SAMPLE_CHIPS.map((chip, idx) => (
          <button
            key={chip}
            type="button"
            data-voxa-chip={String(idx)}
            onClick={() => speakText(chip)}
            className="max-w-full truncate rounded-full border border-white/14 bg-white/[0.04] px-2.5 py-1 text-left font-sans text-[11px] text-[#DCE8E0] transition-[transform,border-color,background-color,color] duration-150 ease-[var(--ease-out)] hover:border-[#EC4899]/55 hover:bg-[#EC4899]/14 hover:text-white active:scale-[0.97]"
          >
            &ldquo;{chip}&rdquo;
          </button>
        ))}
      </div>
    </div>
  );
}

export default VoxaVoiceBar;
