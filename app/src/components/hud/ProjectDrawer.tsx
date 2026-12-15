'use client';

import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MapPin,
  Sparkles,
  X,
} from 'lucide-react';
import { IconBrandGithub } from '@tabler/icons-react';
import SpotlightCard from '@/components/SpotlightCard';
import { Badge } from '@/components/ui/badge';
import { BlurFade } from '@/components/ui/blur-fade';
import { BorderBeam } from '@/components/ui/border-beam';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import rawProjectsData from '@/data/projects.json';
import type { ProjectsDataset } from '@/types/signalZero';

const projectsData = rawProjectsData as ProjectsDataset;

export interface ProjectDrawerProps {
  selectedProjectId: string | null;
  onSelectProject: (projectId: string | null) => void;
}

export function ProjectDrawer({
  selectedProjectId,
  onSelectProject,
}: ProjectDrawerProps) {
  const landmarks = projectsData.citadelLandmarks;
  const activeIndex = selectedProjectId
    ? landmarks.findIndex((item) => item.id === selectedProjectId)
    : -1;
  const project = activeIndex >= 0 ? landmarks[activeIndex] : null;

  const prevProject =
    activeIndex >= 0
      ? landmarks[(activeIndex - 1 + landmarks.length) % landmarks.length]
      : null;
  const nextProject =
    activeIndex >= 0 ? landmarks[(activeIndex + 1) % landmarks.length] : null;

  return (
    <Sheet
      open={Boolean(project)}
      onOpenChange={(open) => {
        if (!open) onSelectProject(null);
      }}
    >
      <SheetContent
        side="right"
        showCloseButton={false}
        data-ui-scrollable="true"
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        className="flex h-full w-[92vw] max-w-none flex-col gap-0 overflow-hidden border-l border-white/15 bg-[#07110d]/92 p-0 text-[#F4F8F5] backdrop-blur-2xl sm:w-full sm:max-w-lg"
      >
        {project && (
          <>
            <BorderBeam
              size={160}
              duration={8}
              colorFrom={project.accentColor}
              colorTo="#10E080"
              borderWidth={1.5}
            />

            {/* Header */}
            <SheetHeader className="relative z-10 shrink-0 border-b border-white/10 px-5 py-4 sm:px-6 sm:py-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{
                      backgroundColor: project.accentColor,
                      boxShadow: `0 0 12px ${project.accentColor}`,
                    }}
                  />
                  <span className="font-mono text-[10px] tracking-[0.22em] text-[#9AB0A4] uppercase">
                    LANDMARK 0{activeIndex + 1} / 0{landmarks.length}
                  </span>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onSelectProject(null)}
                  aria-label="Close project drawer"
                  className="rounded-full border border-white/15 bg-white/5 text-[#DCE8E0] hover:border-white/30 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <BlurFade key={`${project.id}-title`} delay={0.03} duration={0.28}>
                <p
                  className="mt-2 font-mono text-[11px] tracking-[0.18em] uppercase"
                  style={{ color: project.accentColor }}
                >
                  {project.landmarkName}
                </p>
                <SheetTitle className="mt-1 font-serif text-3xl sm:text-4xl font-semibold tracking-[0.04em] text-[#F4F8F5]">
                  {project.name}
                </SheetTitle>
                <SheetDescription className="mt-1.5 font-sans text-sm leading-relaxed text-[#9AB0A4]">
                  {project.tagline}
                </SheetDescription>
              </BlurFade>
            </SheetHeader>

            {/* Scrollable Body */}
            <div
              data-ui-scrollable="true"
              onWheel={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              className="relative z-10 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6"
            >
              {/* Coordinates telemetry */}
              <BlurFade key={`${project.id}-coords`} delay={0.06} duration={0.28}>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 font-mono text-[11px] text-[#9AB0A4]">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#10E080]" />
                    CITADEL SECTOR
                  </span>
                  <span className="tabular-nums text-[#DCE8E0]">
                    X {project.coordinates[0].toFixed(1)} · Y{' '}
                    {project.coordinates[1].toFixed(1)} · Z{' '}
                    {project.coordinates[2].toFixed(1)}
                  </span>
                </div>
              </BlurFade>

              {/* Engineering Highlights inside SpotlightCard */}
              <BlurFade
                key={`${project.id}-highlights`}
                delay={0.1}
                duration={0.3}
              >
                <SpotlightCard
                  spotlightColor={project.accentColor}
                  intensity={0.2}
                  spotlightSize={260}
                  theme="dark"
                  className="border border-white/10 bg-[#0b1813]/90"
                  style={{ padding: '1.25rem', borderRadius: '1rem' }}
                >
                  <div className="flex items-center gap-2 font-mono text-[11px] tracking-[0.2em] text-[#10E080] uppercase">
                    <Sparkles className="h-3.5 w-3.5" />
                    Architecture & Highlights
                  </div>
                  <ul className="mt-3.5 space-y-3">
                    {project.highlights.map((highlight, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 font-sans text-sm leading-relaxed text-[#E3EFE8]"
                      >
                        <span
                          className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: project.accentColor }}
                        />
                        <span>{highlight}</span>
                      </li>
                    ))}
                  </ul>
                </SpotlightCard>
              </BlurFade>

              <Separator className="bg-white/10" />

              {/* Technology Stack */}
              <BlurFade key={`${project.id}-stack`} delay={0.14} duration={0.3}>
                <div>
                  <h3 className="font-mono text-[11px] tracking-[0.2em] text-[#9AB0A4] uppercase">
                    Technology Stack
                  </h3>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {project.stack.map((tech) => (
                      <Badge
                        key={tech}
                        variant="outline"
                        className="border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[11px] text-[#DCE8E0]"
                      >
                        {tech}
                      </Badge>
                    ))}
                  </div>
                </div>
              </BlurFade>

              {/* Primary External Links */}
              <BlurFade key={`${project.id}-links`} delay={0.18} duration={0.3}>
                <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                  <Button
                    asChild
                    className="h-10 rounded-xl bg-[#10E080] font-mono text-xs font-medium tracking-[0.14em] text-[#03150c] uppercase hover:bg-[#10E080]/90"
                  >
                    <a
                      href={project.liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Live Demo
                    </a>
                  </Button>

                  <Button
                    asChild
                    variant="outline"
                    className="h-10 rounded-xl border-white/20 bg-white/5 font-mono text-xs tracking-[0.14em] text-[#F4F8F5] uppercase hover:border-[#10E080]/50 hover:bg-white/10"
                  >
                    <a
                      href={project.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <IconBrandGithub className="h-4 w-4" />
                      GitHub Repo
                    </a>
                  </Button>
                </div>
              </BlurFade>
            </div>

            {/* Footer Navigation */}
            <div className="relative z-10 flex shrink-0 items-center justify-between gap-2 border-t border-white/10 bg-[#060d0a]/95 px-5 py-3.5 sm:px-6">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => prevProject && onSelectProject(prevProject.id)}
                className="rounded-xl border-white/15 bg-white/5 font-mono text-[11px] text-[#DCE8E0] hover:border-[#10E080]/45 hover:bg-white/10"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span className="max-w-[82px] truncate sm:max-w-[110px]">
                  {prevProject?.name ?? 'Previous'}
                </span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onSelectProject(null)}
                className="rounded-xl font-mono text-[11px] tracking-[0.14em] text-[#9AB0A4] uppercase hover:bg-white/10 hover:text-[#F4F8F5]"
              >
                Close
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => nextProject && onSelectProject(nextProject.id)}
                className="rounded-xl border-white/15 bg-white/5 font-mono text-[11px] text-[#DCE8E0] hover:border-[#10E080]/45 hover:bg-white/10"
              >
                <span className="max-w-[82px] truncate sm:max-w-[110px]">
                  {nextProject?.name ?? 'Next'}
                </span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default ProjectDrawer;
