'use client';

import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ExternalLink, X } from 'lucide-react';
import rawProjectsData from '@/data/projects.json';
import type { ProjectsDataset } from '@/types/signalZero';

const projectsData = rawProjectsData as ProjectsDataset;
const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

export interface FoundryHallModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * V4 Spatial Spire Timeline Plaque:
 * Replaces the full-screen dark SaaS modal with a compact, anchored spatial
 * glass timeline plaque beside the Center Spire's rising 3D vertical beacon.
 */
export function FoundryHallModal({ open, onClose }: FoundryHallModalProps) {
  const { foundryHall } = projectsData;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.section
          key="spire-timeline-plaque"
          role="dialog"
          aria-modal="false"
          aria-label="Center Spire Vertical Timeline"
          data-foundry-hall="true"
          data-ui-scrollable="true"
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          initial={{ opacity: 0, x: 18, scale: 0.98 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, x: 14, scale: 0.98 }}
          transition={{ duration: 0.22, ease: EASE_OUT }}
          className="pointer-events-auto fluted-console fixed inset-x-3 bottom-3 z-40 flex max-h-[54dvh] flex-col overflow-hidden rounded-2xl text-[#F4F8F5] sm:inset-x-auto sm:top-16 sm:right-6 sm:bottom-6 sm:max-h-[calc(100dvh-96px)] sm:w-[390px]"
        >
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-white/12 px-4 py-3">
            <div>
              <span className="font-mono text-[11px] tracking-[0.02em] text-[#10E080]">
                Center Spire · Career &amp; Systems Log
              </span>
              <h2 className="mt-0.5 font-display text-xl font-bold text-[#F4F8F5]">
                Rudraksh Kapoor
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Exit Foundry Hall"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/18 bg-white/8 text-[#F4F8F5] transition hover:border-[#10E080]/60 hover:bg-white/15"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </header>

          <div
            data-ui-scrollable="true"
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-3.5"
          >
            {/* Vertical Timeline Beacon Nodes */}
            <div className="relative space-y-3 pl-4 before:absolute before:top-1.5 before:bottom-1.5 before:left-[5px] before:w-px before:bg-[#10E080]/35">
              {foundryHall.experience.map((item) => (
                <article
                  key={item.id}
                  className="relative rounded-xl border border-white/12 bg-white/[0.04] p-3"
                >
                  <span
                    aria-hidden="true"
                    className="absolute top-3.5 -left-[15px] h-2 w-2 rounded-full bg-[#10E080] shadow-[0_0_8px_rgba(16,224,128,0.9)]"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#10E080] tabular-nums">
                      {item.period}
                    </span>
                    <span className="font-mono text-[10px] text-[#9AB0A4]">
                      {item.location}
                    </span>
                  </div>
                  <h3 className="mt-1 font-display text-base font-bold text-[#F4F8F5]">
                    {item.org}
                  </h3>
                  <p className="font-sans text-xs text-[#DCE8E0]">{item.role}</p>
                  <p className="mt-1 font-sans text-xs leading-snug text-[#B4C7BD]">
                    {item.highlights[0] ?? item.summary}
                  </p>
                  {item.link && (
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 font-mono text-[11px] text-[#10E080] hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>{item.link.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
                    </a>
                  )}
                </article>
              ))}
            </div>

            {/* Native & AI Systems Shelf */}
            <div>
              <h3 className="font-mono text-[11px] tracking-[0.02em] text-[#9AB0A4] uppercase">
                Native &amp; AI Systems
              </h3>
              <div className="mt-2 space-y-2">
                {foundryHall.nativeSystemsSpotlight.map((sys) => (
                  <article
                    key={sys.id}
                    className="rounded-xl border border-white/10 bg-black/25 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-display text-sm font-bold text-[#F4F8F5]">
                        {sys.name}
                      </h4>
                      <span className="font-mono text-[10px] text-[#10E080]">
                        {sys.stack.slice(0, 3).join(' · ')}
                      </span>
                    </div>
                    <p className="mt-1 font-sans text-xs leading-snug text-[#DCE8E0]/85">
                      {sys.summary}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}

export default FoundryHallModal;
