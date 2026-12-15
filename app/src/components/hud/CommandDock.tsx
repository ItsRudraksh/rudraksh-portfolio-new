'use client';

import { Compass, Flame, Gem, Mail, Snowflake } from 'lucide-react';
import {
  IconBrandGithub,
  IconBrandLinkedin,
  IconBrandX,
} from '@tabler/icons-react';
import Magnet from '@/components/Magnet';
import {
  FloatingDock,
  type FloatingDockItem,
} from '@/components/ui/floating-dock';
import rawProjectsData from '@/data/projects.json';
import type { ProjectsDataset } from '@/types/signalZero';
import { cn } from '@/lib/utils';

const projectsData = rawProjectsData as ProjectsDataset;

export interface CommandDockProps {
  stageIndex: number;
  hidden?: boolean;
  onJumpToStage: (stageIndex: number, instant?: boolean) => void;
}

export function CommandDock({
  stageIndex,
  hidden = false,
  onJumpToStage,
}: CommandDockProps) {
  if (hidden) {
    return null;
  }
  const { owner } = projectsData;

  const items: FloatingDockItem[] = [
    {
      title: 'Behind the Glass',
      icon: <Snowflake className="h-full w-full" />,
      href: '#frost-gate',
      active: stageIndex === 0,
      onClick: (e) => {
        e.preventDefault();
        onJumpToStage(0);
      },
    },
    {
      title: 'Through the Prism',
      icon: <Gem className="h-full w-full" />,
      href: '#crimson-refraction',
      active: stageIndex === 1,
      onClick: (e) => {
        e.preventDefault();
        onJumpToStage(1);
      },
    },
    {
      title: 'Drafting Bay',
      icon: <Flame className="h-full w-full" />,
      href: '#blueprint-burn',
      active: stageIndex === 2,
      onClick: (e) => {
        e.preventDefault();
        onJumpToStage(2);
      },
    },
    {
      title: 'Workshop Island',
      icon: <Compass className="h-full w-full" />,
      href: '#citadel-world',
      active: stageIndex >= 4,
      onClick: (e) => {
        e.preventDefault();
        onJumpToStage(4);
      },
    },
    {
      title: 'GitHub',
      icon: <IconBrandGithub className="h-full w-full" />,
      href: owner.github,
      target: '_blank',
    },
    {
      title: 'LinkedIn',
      icon: <IconBrandLinkedin className="h-full w-full" />,
      href: owner.linkedin,
      target: '_blank',
    },
    {
      title: 'X (@rudraksh_kapoor)',
      icon: <IconBrandX className="h-full w-full" />,
      href: owner.x,
      target: '_blank',
    },
    {
      title: 'Email',
      icon: <Mail className="h-full w-full" />,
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
      <Magnet padding={44} magnetStrength={14} maxOffset={8}>
        <FloatingDock
          items={items}
          desktopClassName="signal-glass-daylight rounded-2xl border border-white/18"
          itemClassName="bg-[#0b1813]/90 border border-white/15 text-[#F4F8F5]"
        />
      </Magnet>
    </nav>
  );
}

export default CommandDock;
