'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface CadenceLiveDeckProps {
  cadenceDemoActive: boolean;
  onTriggerCadenceKey?: (keyIndex?: number) => void;
}

const KEY_PADS = [
  { index: 0, label: '1 · Q / A', note: 'C4' },
  { index: 1, label: '2 · W / S', note: 'D4' },
  { index: 2, label: '3 · E / D', note: 'E4' },
  { index: 3, label: '4 · R / F', note: 'G4' },
  { index: 4, label: '5 · Y / P', note: 'A4' },
  { index: 5, label: '6 · SPC', note: 'C5' },
] as const;

const KEY_TO_PAD: Record<string, number> = {
  '1': 0, q: 0, a: 0, z: 0,
  '2': 1, w: 1, s: 1, x: 1,
  '3': 2, e: 2, d: 2, c: 2,
  '4': 3, r: 3, f: 3, v: 3, t: 3, g: 3, b: 3,
  '5': 4, y: 4, h: 4, n: 4, u: 4, j: 4, m: 4, i: 4, k: 4, o: 4, l: 4, p: 4,
  '6': 5, ' ': 5, enter: 5,
};

export function CadenceLiveDeck({
  cadenceDemoActive,
  onTriggerCadenceKey,
}: CadenceLiveDeckProps) {
  const [activePads, setActivePads] = useState<Record<number, number>>({});
  const [wpm, setWpm] = useState(0);
  const [latencyMs, setLatencyMs] = useState(2.1);

  const hitsRef = useRef<number[]>([]);
  const localTapStampRef = useRef<Record<number, number>>({});
  const padTimersRef = useRef<Record<number, number>>({});

  const registerKeyPulse = useCallback(
    (padIndex: number, measuredLatencyMs?: number) => {
      const idx = ((padIndex % 6) + 6) % 6;
      const now = performance.now();

      setActivePads((prev) => ({ ...prev, [idx]: (prev[idx] ?? 0) + 1 }));
      if (padTimersRef.current[idx] !== undefined) {
        window.clearTimeout(padTimersRef.current[idx]);
      }
      padTimersRef.current[idx] = window.setTimeout(() => {
        setActivePads((prev) => {
          const next = { ...prev };
          delete next[idx];
          return next;
        });
      }, 170);

      hitsRef.current = hitsRef.current.filter((t) => now - t <= 6000);
      hitsRef.current.push(now);

      const hits = hitsRef.current;
      const spanSec =
        hits.length > 1 ? Math.max(1.2, (now - hits[0]) / 1000) : 1.2;
      const computedWpm = Math.min(
        180,
        Math.max(12, Math.round((hits.length / 5 / spanSec) * 60))
      );
      setWpm(computedWpm);

      if (typeof measuredLatencyMs === 'number' && Number.isFinite(measuredLatencyMs)) {
        setLatencyMs(Math.max(0.3, Math.min(24, measuredLatencyMs)));
      }
    },
    []
  );

  // Listen to window 'signalzero:cadence-key' CustomEvent from the 3D engine
  useEffect(() => {
    const onCadenceEvent = (e: Event) => {
      const detail = (e as CustomEvent).detail as
        | number
        | { keyIndex?: number; latencyMs?: number }
        | undefined;
      const rawIdx =
        typeof detail === 'number'
          ? detail
          : typeof detail?.keyIndex === 'number'
            ? detail.keyIndex
            : 0;
      const idx = ((rawIdx % 6) + 6) % 6;

      // Avoid double-counting if local click/tap fired < 35ms ago
      const now = performance.now();
      if (now - (localTapStampRef.current[idx] ?? 0) < 35) {
        return;
      }

      const eventLatency =
        typeof detail === 'object' && typeof detail?.latencyMs === 'number'
          ? detail.latencyMs
          : Math.max(0.4, Math.min(18, now - e.timeStamp));

      registerKeyPulse(idx, eventLatency);
    };

    window.addEventListener('signalzero:cadence-key', onCadenceEvent);
    return () => {
      window.removeEventListener('signalzero:cadence-key', onCadenceEvent);
    };
  }, [registerKeyPulse]);

  // Fallback keyboard typing handler only when WebGL engine hasn't hooked triggerCadenceKey
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const engineHandlesKeys =
        typeof window !== 'undefined' &&
        typeof window.__SIGNAL_ZERO__?.triggerCadenceKey === 'function';
      if (engineHandlesKeys) return;

      const mapped = KEY_TO_PAD[e.key.toLowerCase()];
      if (mapped === undefined) return;
      const latency = Math.max(0.4, Math.min(18, performance.now() - e.timeStamp));
      localTapStampRef.current[mapped] = performance.now();
      registerKeyPulse(mapped, latency);
      onTriggerCadenceKey?.(mapped);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onTriggerCadenceKey, registerKeyPulse]);

  useEffect(() => {
    return () => {
      Object.values(padTimersRef.current).forEach((timerId) => {
        window.clearTimeout(timerId);
      });
    };
  }, []);

  const handlePadPress = (idx: number) => {
    const t0 = performance.now();
    localTapStampRef.current[idx] = t0;
    onTriggerCadenceKey?.(idx);
    const dispatchLatency = Math.max(0.6, Math.min(12, performance.now() - t0 + 1.1));
    registerKeyPulse(idx, dispatchLatency);
  };

  return (
    <div
      data-cadence-deck="true"
      className="flex flex-col gap-2.5 rounded-xl border border-[#38BDF8]/25 bg-[#050c12]/82 p-3"
    >
      {/* Telemetry header: status + WPM + Latency */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#BAE6FD]">
          <Keyboard className="h-3.5 w-3.5 text-[#38BDF8]" />
          <span>
            {cadenceDemoActive
              ? 'Hand demo riff playing...'
              : 'Type on your keyboard or tap switches'}
          </span>
        </span>

        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
          <span
            data-cadence-wpm="true"
            className="rounded-md border border-[#1FB885]/35 bg-[#1FB885]/12 px-1.5 py-0.5 text-[#1FB885]"
          >
            {wpm} WPM
          </span>
          <span
            data-cadence-latency="true"
            className="rounded-md border border-[#E8832A]/35 bg-[#E8832A]/12 px-1.5 py-0.5 text-[#F6C98E]"
          >
            {latencyMs.toFixed(1)} ms
          </span>
        </div>
      </div>

      {/* 2-row 6-key tactile switch deck */}
      <div className="grid grid-cols-3 gap-2">
        {KEY_PADS.map((pad) => {
          const isLit = Boolean(activePads[pad.index]);
          const isAmberPad = pad.index % 2 === 1;
          return (
            <button
              key={pad.index}
              type="button"
              data-cadence-pad={String(pad.index)}
              onClick={() => handlePadPress(pad.index)}
              style={{ touchAction: 'manipulation' }}
              className={cn(
                'flex flex-col items-start justify-between rounded-lg border px-2.5 py-2 text-left transition-[transform,border-color,background-color,box-shadow] duration-100 ease-[var(--ease-out)] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-[#38BDF8]',
                isLit
                  ? isAmberPad
                    ? 'scale-[0.96] border-[#E8832A] bg-[#E8832A]/24 shadow-[0_0_16px_rgba(232,131,42,0.35)]'
                    : 'scale-[0.96] border-[#1FB885] bg-[#1FB885]/24 shadow-[0_0_16px_rgba(31,184,133,0.35)]'
                  : 'border-white/14 bg-white/[0.04] hover:border-[#38BDF8]/50 hover:bg-white/[0.08]'
              )}
            >
              <span className="font-mono text-xs font-medium text-[#F3EFE6]">
                {pad.label}
              </span>
              <span
                className={cn(
                  'mt-0.5 font-mono text-[10px]',
                  isLit
                    ? isAmberPad
                      ? 'text-[#F6C98E]'
                      : 'text-[#1FB885]'
                    : 'text-[#9AB0A4]'
                )}
              >
                {pad.note}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default CadenceLiveDeck;
