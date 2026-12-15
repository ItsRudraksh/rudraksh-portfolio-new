'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Play,
  X,
} from 'lucide-react';
import { IconBrandGithub } from '@tabler/icons-react';
import rawProjectsData from '@/data/projects.json';
import type {
  ProjectsDataset,
  ScreenAnchorPoint,
} from '@/types/signalZero';
import { cn } from '@/lib/utils';

const projectsData = rawProjectsData as ProjectsDataset;
const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

export interface DiegeticInspectorProps {
  selectedProjectId: string | null;
  spireOpen: boolean;
  activePavilionAnchor: ScreenAnchorPoint;
  onSelectProject: (projectId: string | null) => void;
  onTriggerToy: (projectId: string) => void;
}

interface CardAnchorBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * V4 Diegetic Spatial Glass Plaque: anchored right beside the zoomed plaza's 3D
 * holographic beacon (not a fixed right-side SaaS drawer).
 */
export function DiegeticInspector({
  selectedProjectId,
  spireOpen,
  activePavilionAnchor,
  onSelectProject,
  onTriggerToy,
}: DiegeticInspectorProps) {
  const cardRef = useRef<HTMLElement>(null);
  const toyTimerRef = useRef<number | null>(null);
  const [toyActive, setToyActive] = useState(false);
  const [cardBox, setCardBox] = useState<CardAnchorBox | null>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number }>(
    () =>
      typeof window !== 'undefined'
        ? { width: window.innerWidth, height: window.innerHeight }
        : { width: 1920, height: 1080 }
  );

  const landmarks = projectsData.citadelLandmarks;
  const activeIndex =
    !spireOpen && selectedProjectId
      ? landmarks.findIndex((item) => item.id === selectedProjectId)
      : -1;
  const project = activeIndex >= 0 ? landmarks[activeIndex] : null;

  const prevProject =
    activeIndex >= 0
      ? landmarks[(activeIndex - 1 + landmarks.length) % landmarks.length]
      : null;
  const nextProject =
    activeIndex >= 0 ? landmarks[(activeIndex + 1) % landmarks.length] : null;

  useEffect(() => {
    const updateViewport = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    setToyActive(false);
    return () => {
      if (toyTimerRef.current !== null) {
        window.clearTimeout(toyTimerRef.current);
      }
    };
  }, [selectedProjectId]);

  useEffect(() => {
    if (!project) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSelectProject(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [project, onSelectProject]);

  useLayoutEffect(() => {
    if (!project) {
      setCardBox(null);
      return;
    }

    const measure = () => {
      const el = cardRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setCardBox({
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      });
    };

    measure();
    const el = cardRef.current;
    const observer =
      el && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(measure)
        : null;
    if (el && observer) {
      observer.observe(el);
    }
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [project, viewport.width, viewport.height, activePavilionAnchor.x, activePavilionAnchor.y]);

  const handleTriggerToy = () => {
    if (!project) return;
    onTriggerToy(project.id);
    setToyActive(true);
    if (toyTimerRef.current !== null) {
      window.clearTimeout(toyTimerRef.current);
    }
    toyTimerRef.current = window.setTimeout(() => setToyActive(false), 900);
  };

  const isDesktop = viewport.width >= 640;
  const plaqueW = 324;
  const plaqueH = cardBox?.height ?? 310;

  // Anchor spatial plaque cleanly beside the 3D plaza beacon
  let plaqueLeft = 24;
  let plaqueTop = viewport.height * 0.5 - plaqueH * 0.5;
  if (isDesktop && activePavilionAnchor?.visible) {
    const placeRight = activePavilionAnchor.x < viewport.width * 0.56;
    const rawLeft = placeRight
      ? activePavilionAnchor.x + 110
      : activePavilionAnchor.x - plaqueW - 110;
    plaqueLeft = Math.max(24, Math.min(viewport.width - plaqueW - 24, rawLeft));
    plaqueTop = Math.max(
      72,
      Math.min(viewport.height - plaqueH - 28, activePavilionAnchor.y - plaqueH * 0.45)
    );
  } else if (isDesktop) {
    plaqueLeft = viewport.width - plaqueW - 48;
  }

  const showLeader = Boolean(
    project && activePavilionAnchor?.visible && cardBox
  );

  let leaderPath = '';
  let targetX = 0;
  let targetY = 0;
  if (showLeader && cardBox) {
    const anchorX = Math.max(16, Math.min(viewport.width - 16, activePavilionAnchor.x));
    const anchorY = Math.max(56, Math.min(viewport.height - 24, activePavilionAnchor.y));
    if (isDesktop) {
      const cardCenterX = cardBox.left + cardBox.width * 0.5;
      targetX = anchorX < cardCenterX ? cardBox.left : cardBox.left + cardBox.width;
      targetY = cardBox.top + Math.min(82, cardBox.height * 0.25);
      const midX = anchorX + (targetX - anchorX) * 0.5;
      leaderPath = `M ${anchorX.toFixed(1)} ${anchorY.toFixed(1)} L ${midX.toFixed(1)} ${anchorY.toFixed(1)} L ${targetX.toFixed(1)} ${targetY.toFixed(1)}`;
    } else {
      targetX = cardBox.left + cardBox.width * 0.5;
      targetY = cardBox.top;
      const midY = anchorY + (targetY - anchorY) * 0.55;
      leaderPath = `M ${anchorX.toFixed(1)} ${anchorY.toFixed(1)} L ${anchorX.toFixed(1)} ${midY.toFixed(1)} L ${targetX.toFixed(1)} ${targetY.toFixed(1)}`;
    }
  }

  return (
    <AnimatePresence>
      {project && (
        <div
          key={project.id}
          className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
        >
          {showLeader && (
            <svg
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 h-full w-full"
            >
              <path
                d={leaderPath}
                fill="none"
                stroke={project.accentColor}
                strokeOpacity={0.65}
                strokeWidth={1.25}
              />
              <circle
                cx={activePavilionAnchor.x}
                cy={activePavilionAnchor.y}
                r={8}
                fill={project.accentColor}
                fillOpacity={0.18}
              />
              <circle
                cx={activePavilionAnchor.x}
                cy={activePavilionAnchor.y}
                r={3.5}
                fill={project.accentColor}
              />
              <circle cx={targetX} cy={targetY} r={2.5} fill={project.accentColor} />
            </svg>
          )}

          {/* Compact Anchored Spatial Glass Plaque */}
          <motion.section
            ref={cardRef}
            role="dialog"
            aria-label={`${project.name} spatial plaque`}
            data-diegetic-inspector="true"
            data-ui-scrollable="true"
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            style={
              isDesktop
                ? {
                    width: plaqueW,
                    left: `${plaqueLeft.toFixed(1)}px`,
                    top: `${plaqueTop.toFixed(1)}px`,
                  }
                : undefined
            }
            className={cn(
              'pointer-events-auto fluted-console fixed z-30 flex flex-col overflow-hidden rounded-2xl text-[#F4F8F5]',
              'inset-x-3 bottom-3 max-h-[42dvh]',
              'sm:inset-auto sm:max-h-[calc(100dvh-110px)]'
            )}
          >
            <div className="shrink-0 border-b border-white/12 px-4 pt-3 pb-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: project.accentColor,
                      boxShadow: `0 0 10px ${project.accentColor}`,
                    }}
                  />
                  <span
                    className="truncate font-mono text-[11px]"
                    style={{ color: project.accentColor }}
                  >
                    {project.landmarkName}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectProject(null)}
                  aria-label="Close inspector"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/6 text-[#DCE8E0] transition hover:border-white/35 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-1 flex items-baseline justify-between gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F4F8F5]">
                  {project.name}
                </h2>
                {project.version && (
                  <span className="font-mono text-[11px] text-[#B4C7BD] tabular-nums">
                    {project.version}
                  </span>
                )}
              </div>

              <p className="mt-0.5 font-sans text-xs leading-snug text-[#DCE8E0]/90">
                {project.tagline}
              </p>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-4 py-2.5">
              <p className="font-sans text-xs leading-snug text-[#E3EFE8]">
                {project.highlights[0]}
              </p>

              <button
                type="button"
                data-trigger-toy={project.id}
                onClick={handleTriggerToy}
                className={cn(
                  'flex w-full items-center gap-2 rounded-xl border px-3 py-1.5 text-left transition active:scale-[0.98]',
                  toyActive
                    ? 'border-[#10E080]/60 bg-[#10E080]/16'
                    : 'border-white/15 bg-white/[0.05] hover:border-white/30'
                )}
              >
                <Play className="h-3 w-3 shrink-0 fill-current text-[#10E080]" />
                <span className="font-mono text-[11px] text-[#F4F8F5]">
                  {toyActive ? 'Triggered on model' : '3D PAVILION TOY'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <a
                  href={project.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl bg-[#10E080] px-2.5 font-sans text-xs font-semibold text-[#03150c] transition hover:bg-[#10E080]/90"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>Live Site</span>
                </a>

                <a
                  href={project.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl border border-white/18 bg-white/6 px-2.5 font-sans text-xs font-medium text-[#F4F8F5] transition hover:border-[#10E080]/50"
                >
                  <IconBrandGithub className="h-3 w-3" />
                  <span>GitHub</span>
                </a>
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/12 bg-black/30 px-3 py-2">
              <button
                type="button"
                onClick={() => prevProject && onSelectProject(prevProject.id)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[11px] text-[#DCE8E0] hover:bg-white/10"
              >
                <ChevronLeft className="h-3 w-3" />
                <span className="max-w-[72px] truncate">{prevProject?.name}</span>
              </button>

              <button
                type="button"
                onClick={() => nextProject && onSelectProject(nextProject.id)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[11px] text-[#DCE8E0] hover:bg-white/10"
              >
                <span className="max-w-[72px] truncate">{nextProject?.name}</span>
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}

export default DiegeticInspector;
