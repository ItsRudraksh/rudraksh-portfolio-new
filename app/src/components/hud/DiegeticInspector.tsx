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
import { Badge } from '@/components/ui/badge';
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
  }, [project, viewport.width, viewport.height]);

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
  const showLeader = Boolean(
    project && activePavilionAnchor?.visible && cardBox
  );

  let leaderPath = '';
  let targetX = 0;
  let targetY = 0;
  if (showLeader && cardBox) {
    const anchorX = Math.max(
      16,
      Math.min(viewport.width - 16, activePavilionAnchor.x)
    );
    const anchorY = Math.max(
      56,
      Math.min(viewport.height - 24, activePavilionAnchor.y)
    );
    if (isDesktop) {
      targetX = cardBox.left;
      targetY = cardBox.top + Math.min(110, cardBox.height * 0.28);
      const midX = anchorX + (targetX - anchorX) * 0.55;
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
          {/* SVG Hairline Leader Line connecting 3D pavilion anchor to blueprint console */}
          {showLeader && (
            <svg
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 h-full w-full"
            >
              <path
                d={leaderPath}
                fill="none"
                stroke={project.accentColor}
                strokeOpacity={0.55}
                strokeWidth={1.25}
              />
              <circle
                cx={activePavilionAnchor.x}
                cy={activePavilionAnchor.y}
                r={10}
                fill={project.accentColor}
                fillOpacity={0.16}
              />
              <circle
                cx={activePavilionAnchor.x}
                cy={activePavilionAnchor.y}
                r={4.5}
                fill="none"
                stroke={project.accentColor}
                strokeWidth={1.5}
              />
              <circle
                cx={activePavilionAnchor.x}
                cy={activePavilionAnchor.y}
                r={2}
                fill={project.accentColor}
              />
              <circle
                cx={targetX}
                cy={targetY}
                r={2.5}
                fill={project.accentColor}
              />
            </svg>
          )}

          {/* Compact Fluted-Glass Blueprint Console */}
          <motion.section
            ref={cardRef}
            role="dialog"
            aria-label={`${project.name} inspection console`}
            data-diegetic-inspector="true"
            data-ui-scrollable="true"
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: isDesktop ? 10 : 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: isDesktop ? 8 : 14, scale: 0.98 }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
            className={cn(
              'pointer-events-auto fluted-console fixed z-30 flex flex-col overflow-hidden rounded-2xl text-[#F4F8F5]',
              'inset-x-3 bottom-3 max-h-[46dvh]',
              'sm:inset-x-auto sm:bottom-auto sm:right-8 sm:top-1/2 sm:w-[390px] sm:max-h-[calc(100dvh-132px)] sm:-translate-y-1/2'
            )}
          >
            {/* Header */}
            <div className="shrink-0 border-b border-white/12 px-4 pt-3 pb-2.5 sm:px-5 sm:pt-4 sm:pb-3">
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
                    className="truncate font-mono text-xs tracking-[0.02em]"
                    style={{ color: project.accentColor }}
                  >
                    {project.landmarkName}
                  </span>
                  {project.version && (
                    <span className="shrink-0 rounded-full border border-white/15 bg-white/6 px-2 py-0.5 font-mono text-xs text-[#DCE8E0] tabular-nums">
                      {project.version}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onSelectProject(null)}
                  aria-label="Close inspector"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/6 px-2.5 py-1 font-mono text-xs text-[#DCE8E0] transition-[transform,background-color,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-white/30 hover:bg-white/12 hover:text-white active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-[#10E080]"
                >
                  <span className="hidden sm:inline">Esc to Island</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <h2 className="mt-1.5 font-display text-2xl sm:text-[32px] font-bold text-[#F4F8F5]">
                {project.name}
              </h2>

              <p className="mt-1 font-sans text-xs sm:text-sm leading-snug text-[#DCE8E0]/90">
                {project.tagline}
              </p>
            </div>

            {/* Scrollable Body */}
            <div
              data-ui-scrollable="true"
              onWheel={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              className="flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5 sm:py-4"
            >
              {/* Interactive 3D Micro-Toy trigger */}
              <button
                type="button"
                data-trigger-toy={project.id}
                onClick={handleTriggerToy}
                className={cn(
                  'group flex w-full items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition-[transform,border-color,background-color] duration-150 ease-[var(--ease-out)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#10E080]',
                  toyActive
                    ? 'border-[#10E080]/60 bg-[#10E080]/16'
                    : 'border-white/14 bg-white/[0.05] hover:border-white/28 hover:bg-white/[0.09]'
                )}
              >
                <span
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/20 bg-black/30 text-[#10E080]"
                  style={
                    toyActive
                      ? {
                          borderColor: project.accentColor,
                          color: project.accentColor,
                        }
                      : undefined
                  }
                >
                  <Play className="h-2.5 w-2.5 fill-current" />
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="font-mono text-xs tracking-[0.02em] text-[#9AB0A4] uppercase">
                    {toyActive ? 'Triggered on model' : '3D Pavilion Toy'}
                  </span>
                  <span className="font-sans text-xs leading-snug text-[#F4F8F5]">
                    {project.interactiveToy}
                  </span>
                </span>
              </button>

              {/* 3 crisp highlights */}
              <ul className="space-y-2">
                {project.highlights.map((highlight, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 font-sans text-xs sm:text-[13px] leading-snug text-[#E3EFE8]"
                  >
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: project.accentColor }}
                    />
                    <span>{highlight}</span>
                  </li>
                ))}
              </ul>

              {/* Stack badges */}
              <div className="flex flex-wrap gap-1.5">
                {project.stack.map((tech) => (
                  <Badge
                    key={tech}
                    variant="outline"
                    className="border-white/15 bg-white/5 px-2 py-0.5 font-mono text-xs text-[#DCE8E0]"
                  >
                    {tech}
                  </Badge>
                ))}
              </div>

              {/* External links */}
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <a
                  href={project.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#10E080] px-3 font-sans text-xs font-semibold text-[#03150c] transition-[transform,background-color] duration-150 ease-[var(--ease-out)] hover:bg-[#10E080]/90 active:scale-[0.97]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Live Site</span>
                </a>

                <a
                  href={project.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-white/18 bg-white/6 px-3 font-sans text-xs font-medium text-[#F4F8F5] transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] hover:border-[#10E080]/50 hover:bg-white/12 active:scale-[0.97]"
                >
                  <IconBrandGithub className="h-3.5 w-3.5" />
                  <span>GitHub</span>
                </a>
              </div>
            </div>

            {/* Footer Prev / Esc / Next */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/12 bg-black/35 px-3.5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-5">
              <button
                type="button"
                onClick={() => prevProject && onSelectProject(prevProject.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/14 bg-white/5 px-2.5 py-1.5 font-mono text-xs text-[#DCE8E0] transition-[transform,border-color,background-color] duration-150 ease-[var(--ease-out)] hover:border-[#10E080]/45 hover:bg-white/10 active:scale-[0.96]"
              >
                <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
                <span className="max-w-[78px] truncate">
                  {prevProject?.name ?? 'Prev'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSelectProject(null)}
                className="rounded-lg px-2.5 py-1.5 font-mono text-xs text-[#B4C7BD] transition-[color,background-color] duration-150 hover:bg-white/8 hover:text-[#F4F8F5]"
              >
                Esc to Island
              </button>

              <button
                type="button"
                onClick={() => nextProject && onSelectProject(nextProject.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/14 bg-white/5 px-2.5 py-1.5 font-mono text-xs text-[#DCE8E0] transition-[transform,border-color,background-color] duration-150 ease-[var(--ease-out)] hover:border-[#10E080]/45 hover:bg-white/10 active:scale-[0.96]"
              >
                <span className="max-w-[78px] truncate">
                  {nextProject?.name ?? 'Next'}
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            </div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}

export default DiegeticInspector;
