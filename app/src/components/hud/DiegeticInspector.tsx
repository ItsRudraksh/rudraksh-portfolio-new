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
  Disc3,
  ExternalLink,
  Film,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { IconBrandGithub } from '@tabler/icons-react';
import { Badge } from '@/components/ui/badge';
import rawProjectsData from '@/data/projects.json';
import type {
  KinemaFilmItem,
  ProjectsDataset,
  ScreenAnchorPoint,
} from '@/types/signalZero';
import { cn } from '@/lib/utils';
import { CadenceLiveDeck } from './CadenceLiveDeck';
import { SketchSqlChamber } from './SketchSqlChamber';
import { VoxaVoiceBar } from './VoxaVoiceBar';

const projectsData = rawProjectsData as ProjectsDataset;
const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

export interface DiegeticInspectorProps {
  selectedProjectId: string | null;
  spireOpen: boolean;
  metaShrineActive?: boolean;
  activePavilionAnchor: ScreenAnchorPoint;
  vinyldeckFlipped?: boolean;
  vinyldeckRpm?: number;
  vinyldeckScratching?: boolean;
  cadenceDemoActive?: boolean;
  kinemaSelectedFilm?: KinemaFilmItem | null;
  voxaSpeaking?: boolean;
  onSelectProject: (projectId: string | null) => void;
  onTriggerToy: (projectId: string) => void;
  onTriggerCadenceKey?: (keyIndex?: number) => void;
  onTriggerVoxaSpeak?: (text: string) => void;
  onStopVoxaSpeak?: () => void;
  onSetVoxaPulse?: (amplitude: number, active: boolean) => void;
  onSelectKinemaFilm?: (filmId: string | null) => void;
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
  metaShrineActive = false,
  activePavilionAnchor,
  vinyldeckFlipped = false,
  vinyldeckRpm = 33.33,
  vinyldeckScratching = false,
  cadenceDemoActive = false,
  kinemaSelectedFilm = null,
  voxaSpeaking = false,
  onSelectProject,
  onTriggerToy,
  onTriggerCadenceKey,
  onTriggerVoxaSpeak,
  onStopVoxaSpeak,
  onSetVoxaPulse,
  onSelectKinemaFilm,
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
    !spireOpen && !metaShrineActive && selectedProjectId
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
  }, [project, viewport.width, viewport.height, kinemaSelectedFilm?.id]);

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
  const isSketchSql = project?.id === 'sketchsql';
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

          {/* Fluted-Glass Blueprint Console / Dimension Hub */}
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
              'pointer-events-auto fluted-console fixed z-30 flex flex-col overflow-hidden rounded-2xl text-[#F3EFE6]',
              isSketchSql
                ? 'inset-x-3 bottom-3 max-h-[62dvh] sm:inset-x-auto sm:bottom-auto sm:right-6 sm:top-1/2 sm:w-[min(720px,calc(100vw-260px))] xl:w-[760px] sm:max-h-[calc(100dvh-132px)] sm:-translate-y-1/2'
                : 'inset-x-3 bottom-3 max-h-[54dvh] sm:inset-x-auto sm:bottom-auto sm:right-8 sm:top-1/2 sm:w-[408px] sm:max-h-[calc(100dvh-132px)] sm:-translate-y-1/2'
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
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/6 px-2.5 py-1 font-mono text-xs text-[#DCE8E0] transition-[transform,background-color,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-white/30 hover:bg-white/12 hover:text-white active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-[#1FB885]"
                >
                  <span className="hidden sm:inline">Esc to Island</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <h2 className="mt-1.5 font-display text-2xl sm:text-[32px] font-bold text-[#F3EFE6]">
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
              className="flex-1 space-y-3.5 overflow-y-auto overflow-x-hidden overscroll-contain px-4 py-3 sm:px-5 sm:py-4"
            >
              {/* VinylDeck: Live RPM + Platter Scratch Telemetry */}
              {project.id === 'vinyldeck' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1FB885]/28 bg-[#05100c]/80 px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <Disc3
                      className={cn(
                        'h-4 w-4 shrink-0 text-[#1FB885]',
                        Math.abs(vinyldeckRpm) > 1 && 'animate-spin motion-reduce:animate-none'
                      )}
                      style={{ animationDuration: '2.4s' }}
                    />
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-medium text-[#F3EFE6] tabular-nums">
                        {vinyldeckRpm.toFixed(2)} RPM
                      </div>
                      <div className="truncate font-sans text-[11px] text-[#B4C7BD]">
                        {vinyldeckScratching
                          ? 'Scratching platter'
                          : 'Drag the inverted 3D platter to scratch'}
                      </div>
                    </div>
                  </div>
                  {vinyldeckFlipped && (
                    <span className="shrink-0 rounded-full border border-[#1FB885]/45 bg-[#1FB885]/14 px-2 py-0.5 font-mono text-[10px] text-[#1FB885]">
                      Deck Inverted
                    </span>
                  )}
                </div>
              )}

              {/* Cadence: Live Mechanical Switch Deck & WPM / Latency */}
              {project.id === 'cadence' && (
                <CadenceLiveDeck
                  cadenceDemoActive={cadenceDemoActive}
                  onTriggerCadenceKey={onTriggerCadenceKey}
                />
              )}

              {/* SketchSQL: Live Interactive ER Chamber & SQL DDL Parser */}
              {project.id === 'sketchsql' && (
                <SketchSqlChamber
                  onPulseConduit={() => onTriggerToy('sketchsql')}
                />
              )}

              {/* Kinema: Zero-G Starfield Globe & Selected Film Card */}
              {project.id === 'kinema' && (
                <div
                  data-kinema-panel="true"
                  className="rounded-xl border border-[#F59E0B]/30 bg-[#100c05]/80 p-3"
                >
                  {kinemaSelectedFilm ? (
                    <div
                      data-kinema-film-card="true"
                      className="flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md border border-[#F59E0B]/45 bg-[#F59E0B]/16 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#FCD34D]">
                              {kinemaSelectedFilm.cityCode} · {kinemaSelectedFilm.cityName}
                            </span>
                            <span className="font-mono text-[11px] text-[#D6C7A9] tabular-nums">
                              {kinemaSelectedFilm.year}
                            </span>
                          </div>
                          <h3 className="mt-1 font-display text-lg font-bold text-[#F3EFE6]">
                            {kinemaSelectedFilm.title}
                          </h3>
                          <p className="font-sans text-xs text-[#E5D7BE]">
                            Directed by {kinemaSelectedFilm.director}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectKinemaFilm?.(null)}
                          aria-label="Close selected film card"
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/6 text-[#DCE8E0] transition-colors hover:border-[#F59E0B]/55 hover:text-white active:scale-[0.95]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <p className="font-sans text-xs leading-relaxed text-[#E3EFE8]/88">
                        {kinemaSelectedFilm.note}
                      </p>

                      <div className="flex items-center gap-2 pt-0.5">
                        <span className="font-mono text-[10px] text-[#B4A78D] uppercase">
                          Palette
                        </span>
                        <div className="flex items-center gap-1.5">
                          {kinemaSelectedFilm.palette.map((hex) => (
                            <span
                              key={hex}
                              title={hex}
                              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/35 px-1.5 py-0.5 font-mono text-[10px] text-[#E5D7BE]"
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-full border border-white/25"
                                style={{ backgroundColor: hex }}
                              />
                              <span>{hex}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#F59E0B]">
                        <Film className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] tracking-[0.04em] text-[#FCD34D] uppercase">
                          Zero-G Screening Atlas
                        </div>
                        <p className="font-sans text-xs leading-snug text-[#E3EFE8]">
                          Drag the 3D starfield globe or click any film tile in zero-G
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Voxa: Live Browser TTS & Acoustic Ocean Terraforming */}
              {project.id === 'voxa' && (
                <VoxaVoiceBar
                  voxaSpeaking={voxaSpeaking}
                  onTriggerVoxaSpeak={onTriggerVoxaSpeak}
                  onStopVoxaSpeak={onStopVoxaSpeak}
                  onSetVoxaPulse={onSetVoxaPulse}
                />
              )}

              {/* Meta Shrine: Engine Architecture Strip */}
              {project.id === 'signal_zero' && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#1FB885]/28 bg-[#05100d]/82 px-3 py-2.5">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#1FB885]" />
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] tracking-[0.04em] text-[#1FB885] uppercase">
                      Engine Architecture
                    </div>
                    <p className="mt-0.5 font-sans text-xs leading-snug text-[#DCE8E0]">
                      Single-canvas WebGL2 composer, 17-bone procedural hand rig, FBO frost melt, Beer-Lambert crimson glass, FBM burn, and Voronoi lagoon.
                    </p>
                  </div>
                </div>
              )}

              {/* Interactive 3D Micro-Toy trigger */}
              <button
                type="button"
                data-trigger-toy={project.id}
                onClick={handleTriggerToy}
                className={cn(
                  'group flex w-full items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition-[transform,border-color,background-color] duration-150 ease-[var(--ease-out)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
                  toyActive
                    ? 'border-[#1FB885]/60 bg-[#1FB885]/16'
                    : 'border-white/14 bg-white/[0.05] hover:border-white/28 hover:bg-white/[0.09]'
                )}
              >
                <span
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/20 bg-black/30 text-[#1FB885]"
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
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-mono text-xs tracking-[0.02em] text-[#9AB0A4] uppercase">
                    {toyActive ? 'Triggered on model' : '3D Pavilion Toy'}
                  </span>
                  <span className="font-sans text-xs leading-snug text-[#F3EFE6]">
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
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#1FB885] px-3 font-sans text-xs font-semibold text-[#03150c] transition-[transform,background-color] duration-150 ease-[var(--ease-out)] hover:bg-[#1FB885]/90 active:scale-[0.97]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Live Site</span>
                </a>

                <a
                  href={project.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-white/18 bg-white/6 px-3 font-sans text-xs font-medium text-[#F3EFE6] transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] hover:border-[#1FB885]/50 hover:bg-white/12 active:scale-[0.97]"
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
                className="inline-flex items-center gap-1 rounded-lg border border-white/14 bg-white/5 px-2 py-1.5 font-mono text-xs text-[#DCE8E0] transition-[transform,border-color,background-color] duration-150 ease-[var(--ease-out)] hover:border-[#1FB885]/45 hover:bg-white/10 active:scale-[0.96] sm:px-2.5"
              >
                <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
                <span className="max-w-[60px] truncate sm:max-w-[78px]">
                  {prevProject?.name ?? 'Prev'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSelectProject(null)}
                className="rounded-lg px-2 py-1.5 font-mono text-xs text-[#B4C7BD] transition-[color,background-color] duration-150 hover:bg-white/8 hover:text-[#F3EFE6] sm:px-2.5"
              >
                <span className="hidden sm:inline">Esc to </span>Island
              </button>

              <button
                type="button"
                onClick={() => nextProject && onSelectProject(nextProject.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/14 bg-white/5 px-2 py-1.5 font-mono text-xs text-[#DCE8E0] transition-[transform,border-color,background-color] duration-150 ease-[var(--ease-out)] hover:border-[#1FB885]/45 hover:bg-white/10 active:scale-[0.96] sm:px-2.5"
              >
                <span className="max-w-[60px] truncate sm:max-w-[78px]">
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
