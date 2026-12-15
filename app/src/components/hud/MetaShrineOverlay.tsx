'use client';

import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

export interface MetaShrineOverlayProps {
  active: boolean;
  onDismiss: (openArchitectureInspector?: boolean) => void;
}

export function MetaShrineOverlay({
  active,
  onDismiss,
}: MetaShrineOverlayProps) {
  useEffect(() => {
    if (!active) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onDismiss(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    // Delay outside-click dismissal slightly so the opening click on the 3D shrine does not immediately close it
    let clickAttached = false;
    const onWindowClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest('[data-meta-shrine-overlay="true"]') ||
        target.closest('header')
      ) {
        return;
      }
      onDismiss(false);
    };

    const timer = window.setTimeout(() => {
      clickAttached = true;
      window.addEventListener('click', onWindowClick);
    }, 220);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
      if (clickAttached) {
        window.removeEventListener('click', onWindowClick);
      }
    };
  }, [active, onDismiss]);

  return (
    <AnimatePresence>
      {active && (
        <motion.aside
          key="meta-shrine-overlay"
          role="dialog"
          aria-label="Meta Shrine caption"
          data-meta-shrine-overlay="true"
          initial={{ opacity: 0, y: 12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.97 }}
          transition={{ duration: 0.22, ease: EASE_OUT }}
          className="pointer-events-auto fluted-console fixed inset-x-3 bottom-20 z-30 mx-auto max-w-sm rounded-2xl border border-[#1FB885]/35 px-4 py-3 text-[#F3EFE6] sm:inset-x-auto sm:bottom-24 sm:left-1/2 sm:w-[390px] sm:-translate-x-1/2"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#1FB885] shadow-[0_0_8px_#1FB885]" />
                <span className="font-mono text-[10px] tracking-[0.06em] text-[#9AB0A4] uppercase">
                  06 · Meta Shrine
                </span>
              </div>

              <p className="mt-1 font-display text-lg sm:text-xl font-semibold leading-snug text-[#F3EFE6]">
                You&apos;re literally standing in it.
              </p>

              <button
                type="button"
                data-meta-shrine-arch-link="true"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss(true);
                }}
                className="mt-2 inline-flex items-center gap-1.5 font-mono text-xs text-[#1FB885] transition-[transform,color] duration-150 ease-[var(--ease-out)] hover:text-[#6EE7B7] hover:underline active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#1FB885]"
              >
                <span>View Engine Architecture &rarr;</span>
              </button>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDismiss(false);
              }}
              aria-label="Close Meta Shrine caption"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/14 bg-white/6 text-[#B4C7BD] transition-[transform,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-white/30 hover:text-white active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[#1FB885]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

export default MetaShrineOverlay;
