'use client';

import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ExternalLink, MapPin, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import rawProjectsData from '@/data/projects.json';
import type { ProjectsDataset } from '@/types/signalZero';

const projectsData = rawProjectsData as ProjectsDataset;
const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

export interface FoundryHallModalProps {
  open: boolean;
  onClose: () => void;
}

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
        <motion.div
          key="foundry-hall-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: EASE_OUT }}
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center p-3 pt-16 pb-4 sm:p-8 sm:pt-20"
        >
          {/* Subtle sunlit architectural scrim, keeps 3D Spire interior columns softly visible */}
          <div
            aria-hidden="true"
            onClick={onClose}
            className="absolute inset-0 bg-[#050e0a]/48 backdrop-blur-[4px]"
          />

          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label="Inside the Spire · Work and Engineering Log"
            data-foundry-hall="true"
            data-ui-scrollable="true"
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.24, ease: EASE_OUT }}
            className="fluted-console relative z-10 flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-3xl text-[#F4F8F5]"
          >
            {/* Sunlit emerald-gold rim accent */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-32 opacity-40"
              style={{
                background:
                  'radial-gradient(ellipse 70% 100% at 50% 0%, rgba(16, 224, 128, 0.24) 0%, rgba(255, 198, 120, 0.08) 45%, transparent 100%)',
              }}
            />

            {/* Header */}
            <header className="relative z-10 flex shrink-0 flex-wrap items-start justify-between gap-4 border-b border-white/14 px-5 py-4 sm:px-7 sm:py-5">
              <div className="max-w-2xl">
                <span className="font-mono text-xs tracking-[0.02em] text-[#10E080]">
                  Inside the Spire · Work &amp; Engineering Log
                </span>
                <h2 className="mt-1 font-display text-2xl sm:text-4xl font-bold text-[#F4F8F5]">
                  Experience &amp; Native Systems
                </h2>
                <p className="mt-1.5 font-sans text-xs sm:text-sm leading-relaxed text-[#DCE8E0]/90">
                  {foundryHall.subtitle}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Exit Foundry Hall"
                className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/18 bg-white/8 px-3.5 py-1.5 font-mono text-xs text-[#F4F8F5] transition-[transform,border-color,background-color] duration-150 ease-[var(--ease-out)] hover:border-[#10E080]/60 hover:bg-white/14 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#10E080]"
              >
                <span>Exit to Island (Esc)</span>
                <X className="h-3.5 w-3.5" />
              </button>
            </header>

            {/* Scrollable Body */}
            <div
              data-ui-scrollable="true"
              onWheel={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              className="relative z-10 flex-1 space-y-7 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7 sm:py-6"
            >
              {/* Career Experience Pillars */}
              <div>
                <h3 className="font-mono text-xs tracking-[0.02em] text-[#9AB0A4] uppercase">
                  Career &amp; Education Timeline
                </h3>

                <div className="mt-3 grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {foundryHall.experience.map((item) => (
                    <article
                      key={item.id}
                      className="flex flex-col justify-between rounded-2xl border border-white/12 bg-white/[0.04] p-4 transition-colors hover:border-white/22"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs text-[#10E080] tabular-nums">
                            {item.period}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-xs text-[#9AB0A4]">
                            <MapPin className="h-3 w-3" />
                            {item.location}
                          </span>
                        </div>

                        <h4 className="mt-1.5 font-display text-lg sm:text-xl font-bold text-[#F4F8F5]">
                          {item.org}
                        </h4>
                        <p className="mt-0.5 font-sans text-xs font-medium text-[#DCE8E0]">
                          {item.role}
                        </p>
                        <p className="mt-2 font-sans text-xs sm:text-[13px] leading-relaxed text-[#B4C7BD]">
                          {item.summary}
                        </p>

                        <ul className="mt-3 space-y-1.5">
                          {item.highlights.map((hl, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2 font-sans text-xs leading-snug text-[#E3EFE8]"
                            >
                              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#10E080]" />
                              <span>{hl}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {item.link && (
                        <div className="mt-3.5 pt-2.5 border-t border-white/10">
                          <a
                            href={item.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-mono text-xs text-[#10E080] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>{item.link.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
                          </a>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </div>

              {/* Native & AI Systems Shelf */}
              <div>
                <h3 className="font-mono text-xs tracking-[0.02em] text-[#9AB0A4] uppercase">
                  Native &amp; AI Systems
                </h3>

                <div className="mt-3 grid grid-cols-1 gap-3.5 md:grid-cols-3">
                  {foundryHall.nativeSystemsSpotlight.map((sys) => (
                    <article
                      key={sys.id}
                      className="flex flex-col justify-between rounded-2xl border border-white/12 bg-black/25 p-4"
                    >
                      <div>
                        <h4 className="font-display text-lg font-bold text-[#F4F8F5]">
                          {sys.name}
                        </h4>
                        <p className="mt-1.5 font-sans text-xs leading-relaxed text-[#DCE8E0]/88">
                          {sys.summary}
                        </p>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {sys.stack.map((tech) => (
                          <Badge
                            key={tech}
                            variant="outline"
                            className="border-white/14 bg-white/5 px-2 py-0.5 font-mono text-xs text-[#DCE8E0]"
                          >
                            {tech}
                          </Badge>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default FoundryHallModal;
