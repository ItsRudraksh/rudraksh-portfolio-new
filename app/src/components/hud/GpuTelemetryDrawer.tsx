'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Activity, X } from 'lucide-react';
import type { GpuDiagnosticsSnapshot } from '@/types/signalZero';
import { cn } from '@/lib/utils';

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SPARKLINE_W = 192;
const SPARKLINE_H = 36;

export interface GpuTelemetryDrawerProps {
  open: boolean;
  onClose: () => void;
  onGetGpuDiagnostics: () => GpuDiagnosticsSnapshot;
}

function drawSparkline(
  canvas: HTMLCanvasElement | null,
  samples: number[]
) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, SPARKLINE_W, SPARKLINE_H);

  // 16.6ms (60 FPS) budget reference line
  const maxMs = Math.max(28, ...samples.slice(-60), 16.67);
  const y60 = SPARKLINE_H - (16.67 / maxMs) * (SPARKLINE_H - 4) - 2;
  ctx.strokeStyle = 'rgba(243, 239, 230, 0.16)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(0, y60);
  ctx.lineTo(SPARKLINE_W, y60);
  ctx.stroke();
  ctx.setLineDash([]);

  const data = samples.slice(-60);
  if (data.length === 0) return;

  const stepX = data.length > 1 ? SPARKLINE_W / (data.length - 1) : SPARKLINE_W;

  ctx.beginPath();
  for (let i = 0; i < data.length; i++) {
    const x = i * stepX;
    const clamped = Math.max(0, Math.min(maxMs, data[i]));
    const y = SPARKLINE_H - (clamped / maxMs) * (SPARKLINE_H - 4) - 2;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }

  ctx.strokeStyle = '#1FB885';
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Fill gradient under sparkline
  ctx.lineTo((data.length - 1) * stepX, SPARKLINE_H);
  ctx.lineTo(0, SPARKLINE_H);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, 0, 0, SPARKLINE_H);
  grad.addColorStop(0, 'rgba(31, 184, 133, 0.28)');
  grad.addColorStop(1, 'rgba(31, 184, 133, 0.02)');
  ctx.fillStyle = grad;
  ctx.fill();
}

export function GpuTelemetryDrawer({
  open,
  onClose,
  onGetGpuDiagnostics,
}: GpuTelemetryDrawerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [snapshot, setSnapshot] = useState<GpuDiagnosticsSnapshot | null>(null);

  useEffect(() => {
    if (!open) return;

    const sampleNow = () => {
      const next = onGetGpuDiagnostics();
      setSnapshot(next);
      drawSparkline(canvasRef.current, next.frameTimesMs);
    };

    sampleNow();
    const timer = window.setInterval(sampleNow, 100);
    return () => window.clearInterval(timer);
  }, [open, onGetGpuDiagnostics]);

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          key="gpu-telemetry-drawer"
          aria-label="Live GPU X-Ray Telemetry"
          data-gpu-telemetry="true"
          initial={{ opacity: 0, y: -8, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.97 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
          className="pointer-events-auto fixed top-16 right-3 z-[35] w-[220px] overflow-hidden rounded-xl border border-[#1FB885]/32 bg-[#060D0B]/88 p-3 text-[#F3EFE6] shadow-[0_18px_48px_rgba(0,0,0,0.58),inset_0_1px_0_rgba(243,239,230,0.12)] backdrop-blur-xl sm:right-6"
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
            <div className="flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-[#1FB885]" />
              <span className="font-mono text-[10.5px] font-medium tracking-[0.06em] uppercase text-[#F3EFE6]">
                GPU X-RAY
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close GPU telemetry drawer"
              className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-[#9EB3A8] transition-colors hover:border-[#1FB885]/50 hover:text-[#F3EFE6]"
            >
              <X className="h-3 w-3" />
            </button>
          </div>

          <div className="mt-2.5 overflow-hidden rounded-md border border-white/10 bg-[#040907]/90 p-1">
            <canvas
              ref={canvasRef}
              width={SPARKLINE_W}
              height={SPARKLINE_H}
              className="block h-[36px] w-[192px]"
            />
          </div>

          {snapshot && (
            <dl className="mt-2.5 space-y-1 font-mono text-[10.5px] tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#9EB3A8]">FPS / Frame</dt>
                <dd className="text-[#1FB885]">
                  {Math.round(snapshot.fps)} · {snapshot.frameTimeMs.toFixed(1)} ms
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#9EB3A8]">Draw Calls</dt>
                <dd className="text-[#F3EFE6]">
                  {snapshot.drawCalls.toLocaleString()}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#9EB3A8]">Triangles</dt>
                <dd className="text-[#F3EFE6]">
                  {snapshot.triangles.toLocaleString()}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="whitespace-nowrap text-[#9EB3A8]">DPR / Tier</dt>
                <dd className="whitespace-nowrap text-[#F3EFE6]">
                  {snapshot.dpr.toFixed(2)}x · Tier {snapshot.tier}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="whitespace-nowrap text-[#9EB3A8]">Hand Rig</dt>
                <dd className="truncate max-w-[126px] text-[#DCE6DF]">
                  {snapshot.activeHandPose}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#9EB3A8]">X-Ray Lock</dt>
                <dd
                  className={cn(
                    snapshot.xrayLocked ? 'text-[#1FB885]' : 'text-[#9EB3A8]'
                  )}
                >
                  {snapshot.xrayLocked ? 'LOCKED' : 'AUTO'}
                </dd>
              </div>
            </dl>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

export default GpuTelemetryDrawer;
