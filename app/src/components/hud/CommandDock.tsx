'use client';

import type { MouseEvent, ReactNode } from 'react';
import { Compass, Flame, Gem, Mail, Snowflake } from 'lucide-react';
import {
  IconBrandGithub,
  IconBrandLinkedin,
  IconBrandX,
} from '@tabler/icons-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import rawProjectsData from '@/data/projects.json';
import type { ProjectsDataset } from '@/types/signalZero';
import { cn } from '@/lib/utils';

const projectsData = rawProjectsData as ProjectsDataset;

export interface CommandDockProps {
  stageIndex: number;
  hidden?: boolean;
  onJumpToStage: (stageIndex: number, instant?: boolean) => void;
}

interface DockEntry {
  title: string;
  icon: ReactNode;
  href: string;
  target?: string;
  active?: boolean;
  onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
}

export function CommandDock({
  stageIndex,
  hidden = false,
  onJumpToStage,
}: CommandDockProps) {
  // Keep cinematic Acts I-IV completely unobstructed; reveal dock in Citadel & Contact
  if (hidden || stageIndex < 4) {
    return null;
  }
  const { owner } = projectsData;

  const items: DockEntry[] = [
    {
      title: 'Behind the Glass',
      icon: <Snowflake className="h-4 w-4" />,
      href: '#frost-gate',
      active: stageIndex === 0,
      onClick: (e) => {
        e.preventDefault();
        onJumpToStage(0);
      },
    },
    {
      title: 'The Fracture',
      icon: <Gem className="h-4 w-4" />,
      href: '#crimson-refraction',
      active: stageIndex === 1,
      onClick: (e) => {
        e.preventDefault();
        onJumpToStage(1);
      },
    },
    {
      title: 'The Forge',
      icon: <Flame className="h-4 w-4" />,
      href: '#blueprint-burn',
      active: stageIndex === 2,
      onClick: (e) => {
        e.preventDefault();
        onJumpToStage(2);
      },
    },
    {
      title: 'Workshop Island',
      icon: <Compass className="h-4 w-4" />,
      href: '#citadel-world',
      active: stageIndex >= 4,
      onClick: (e) => {
        e.preventDefault();
        onJumpToStage(4);
      },
    },
    {
      title: 'GitHub',
      icon: <IconBrandGithub className="h-4 w-4" />,
      href: owner.github,
      target: '_blank',
    },
    {
      title: 'LinkedIn',
      icon: <IconBrandLinkedin className="h-4 w-4" />,
      href: owner.linkedin,
      target: '_blank',
    },
    {
      title: 'X (@rudraksh_kapoor)',
      icon: <IconBrandX className="h-4 w-4" />,
      href: owner.x,
      target: '_blank',
    },
    {
      title: 'Email',
      icon: <Mail className="h-4 w-4" />,
      href: `mailto:${owner.email}`,
    },
  ];

  return (
    <nav
      aria-label="Quick navigation dock"
      className={cn(
        'pointer-events-auto fixed right-4 bottom-4 z-30 md:right-auto md:bottom-5 md:left-1/2 md:-translate-x-1/2',
        stageIndex === 5 && 'hidden md:block'
      )}
    >
      <div className="signal-glass-daylight flex items-center gap-1 rounded-full px-2 py-1.5">
        {items.map((item) => (
          <Tooltip key={item.title}>
            <TooltipTrigger asChild>
              <a
                href={item.href}
                target={item.target}
                rel={item.target === '_blank' ? 'noopener noreferrer' : undefined}
                onClick={item.onClick}
                aria-label={item.title}
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-full border transition-[transform,colors,background-color,border-color] duration-150 ease-[var(--ease-out)] active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
                  item.active
                    ? 'border-[#1FB885]/60 bg-[#1FB885]/20 text-[#1FB885]'
                    : 'border-transparent text-[#DCE6DF]/85 hover:border-[#F3EFE6]/18 hover:bg-[#F3EFE6]/8 hover:text-[#F3EFE6]'
                )}
              >
                {item.icon}
              </a>
            </TooltipTrigger>
            <TooltipContent side="top">
              <span className="font-mono text-xs">{item.title}</span>
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
    </nav>
  );
}

export default CommandDock;
