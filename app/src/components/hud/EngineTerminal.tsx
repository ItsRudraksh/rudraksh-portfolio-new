'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Terminal, X } from 'lucide-react';
import rawProjectsData from '@/data/projects.json';
import type {
  EngineBenchmarkResult,
  ProjectsDataset,
  SkyMode,
} from '@/types/signalZero';
import { cn } from '@/lib/utils';

const projectsData = rawProjectsData as ProjectsDataset;
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

const SKY_MODES: readonly SkyMode[] = ['dawn', 'day', 'golden', 'twilight'];
const HAND_POSES = [
  'press',
  'clench',
  'reach',
  'middle',
  'sign',
  'auto',
] as const;
const GOTO_TARGETS = [
  'vinyldeck',
  'cadence',
  'sketchsql',
  'kinema',
  'voxa',
  'meta',
  'spire',
  'finale',
] as const;

const TOP_LEVEL_COMMANDS = [
  'help',
  'clear',
  'xray',
  'wireframe',
  'sky',
  'hand',
  'goto',
  'bench',
  'cat',
  'whoami',
] as const;

const SUGGESTION_CHIPS = [
  'xray',
  'sky golden',
  'hand sign',
  'bench',
  'cat resume.md',
] as const;

interface TerminalEntry {
  id: number;
  kind: 'input' | 'output' | 'success' | 'error';
  text: string;
}

export interface EngineTerminalProps {
  open: boolean;
  stageIndex: number;
  skyMode: SkyMode;
  xrayLocked?: boolean;
  onClose: () => void;
  onToggleXray: (force?: boolean) => boolean;
  onSetSkyMode: (mode: SkyMode | null) => void;
  onSetHandPoseOverride: (pose: string | null) => void;
  onJumpToProgress: (progress: number, instant?: boolean) => void;
  onSelectProject: (projectId: string | null) => void;
  onOpenSpire: (open: boolean) => void;
  onReplayFinaleSign: () => void;
  onRunBenchmark: () => Promise<EngineBenchmarkResult>;
}

const INITIAL_ENTRIES: TerminalEntry[] = [
  {
    id: 1,
    kind: 'output',
    text: "SIGNAL // ZERO shell ready. Type 'help' or tap a chip below.",
  },
];

function longestCommonPrefix(values: string[]): string {
  if (values.length === 0) return '';
  let prefix = values[0];
  for (let i = 1; i < values.length; i++) {
    while (!values[i].startsWith(prefix) && prefix.length > 0) {
      prefix = prefix.slice(0, -1);
    }
  }
  return prefix;
}

export function EngineTerminal({
  open,
  stageIndex,
  skyMode,
  xrayLocked = false,
  onClose,
  onToggleXray,
  onSetSkyMode,
  onSetHandPoseOverride,
  onJumpToProgress,
  onSelectProject,
  onOpenSpire,
  onReplayFinaleSign,
  onRunBenchmark,
}: EngineTerminalProps) {
  const [input, setInput] = useState('');
  const [entries, setEntries] = useState<TerminalEntry[]>(INITIAL_ENTRIES);
  const [history, setHistory] = useState<string[]>([]);
  const [historyCursor, setHistoryCursor] = useState<number>(-1);
  const [draftBeforeHistory, setDraftBeforeHistory] = useState('');
  const [benchmarking, setBenchmarking] = useState(false);

  const nextIdRef = useRef(2);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const pushEntry = useCallback(
    (kind: TerminalEntry['kind'], text: string) => {
      const id = nextIdRef.current++;
      setEntries((prev) => [...prev.slice(-80), { id, kind, text }]);
    },
    []
  );

  // Focus input cleanly after opening without leaking trigger character (` / ~)
  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  // Keep output scrolled to bottom on new entries
  useEffect(() => {
    if (!open) return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [entries, open]);

  const executeCommand = useCallback(
    async (rawCommand: string) => {
      const trimmed = rawCommand.trim();
      if (!trimmed) return;

      pushEntry('input', `$ ${trimmed}`);
      setHistory((prev) =>
        prev[prev.length - 1] === trimmed ? prev : [...prev.slice(-39), trimmed]
      );
      setHistoryCursor(-1);
      setDraftBeforeHistory('');
      setInput('');

      const parts = trimmed.split(/\s+/);
      const cmd = parts[0].toLowerCase();
      const arg = parts[1]?.toLowerCase() ?? '';

      switch (cmd) {
        case 'help': {
          pushEntry(
            'output',
            [
              'Available commands:',
              '  xray | wireframe          Toggle persistent 3D X-Ray shader pass',
              '  sky <dawn|day|golden|twilight>  Switch Citadel atmosphere',
              '  hand <press|clench|reach|middle|sign|auto>  Override 17-bone rig',
              '  goto <vinyldeck|cadence|sketchsql|kinema|voxa|meta|spire|finale>',
              '  bench                     Run 4s live Citadel orbit GPU benchmark',
              '  cat resume.md             Print work history & native systems',
              '  whoami                    Print engineer profile & links',
              '  clear                     Clear terminal output',
            ].join('\n')
          );
          break;
        }

        case 'clear': {
          setEntries([]);
          break;
        }

        case 'xray':
        case 'wireframe': {
          const locked = onToggleXray();
          pushEntry(
            'success',
            `X-Ray lens ${locked ? 'LOCKED ON' : 'AUTO (hold Shift or right-click)'}.`
          );
          break;
        }

        case 'sky': {
          if (!SKY_MODES.includes(arg as SkyMode)) {
            pushEntry(
              'error',
              `Usage: sky <${SKY_MODES.join('|')}> (current: ${skyMode})`
            );
            break;
          }
          const mode = arg as SkyMode;
          if (stageIndex < 4) {
            onJumpToProgress(0.78, true);
          }
          onSetSkyMode(mode);
          pushEntry('success', `Citadel sky atmosphere set to '${mode}'.`);
          break;
        }

        case 'hand': {
          const shortPoseMap: Record<string, string> = {
            press: 'GLASS_PRESS',
            clench: 'CLENCH_FIST',
            reach: 'REACHING',
            middle: 'MIDDLE_FINGER',
            sign: 'SIGN_INDEX',
          };
          const canonicalPoses = [
            'GLASS_PRESS',
            'REACHING',
            'CLENCH_FIST',
            'WEIGHTLESS_FALL',
            'OPEN_PALM_UP',
            'TUNNEL_REACH',
            'PART_AND_RELEASE',
            'GRIP_RIM',
            'TYPING_PRESS',
            'HAND_SLAM',
            'SCOOP_LAUNCH',
            'MIDDLE_FINGER',
            'SIGN_INDEX',
          ];
          const isShortPose = (HAND_POSES as readonly string[]).includes(arg);
          const upperArg = parts[1]?.toUpperCase() ?? '';
          const isCanonicalPose = canonicalPoses.includes(upperArg);

          if (!isShortPose && !isCanonicalPose) {
            pushEntry(
              'error',
              `Usage: hand <${HAND_POSES.join('|')}>`
            );
            break;
          }

          const poseArg = isShortPose
            ? arg === 'auto'
              ? null
              : shortPoseMap[arg] ?? arg
            : upperArg;
          onSetHandPoseOverride(poseArg);
          pushEntry(
            'success',
            poseArg === null
              ? '17-bone hand rig returned to timeline auto.'
              : `17-bone hand rig locked to '${poseArg}'.`
          );
          break;
        }

        case 'goto': {
          if (!(GOTO_TARGETS as readonly string[]).includes(arg)) {
            pushEntry(
              'error',
              `Usage: goto <${GOTO_TARGETS.join('|')}>`
            );
            break;
          }

          if (arg === 'finale') {
            onSelectProject(null);
            onOpenSpire(false);
            onJumpToProgress(0.96, true);
            onReplayFinaleSign();
            pushEntry('success', 'Jumped to Act VI finale & triggered RK sign-off.');
            onClose();
            break;
          }

          if (stageIndex < 4) {
            onJumpToProgress(0.78, true);
          }

          if (arg === 'spire') {
            onSelectProject(null);
            onOpenSpire(true);
            pushEntry('success', 'Entered Foundry Hall (Spire Work Log).');
            onClose();
            break;
          }

          onOpenSpire(false);
          const projectId = arg === 'meta' ? 'signal_zero' : arg;
          onSelectProject(projectId);
          pushEntry('success', `Focused Citadel pavilion '${projectId}'.`);
          onClose();
          break;
        }

        case 'bench': {
          if (benchmarking) {
            pushEntry('output', 'Benchmark already running...');
            break;
          }
          setBenchmarking(true);
          pushEntry('output', 'Running 4.0s Citadel orbit benchmark...');
          try {
            const res = await onRunBenchmark();
            pushEntry(
              'success',
              [
                `Benchmark complete (${res.frames} frames in ${Math.round(res.durationMs)} ms):`,
                `  Avg FPS:       ${res.avgFps.toFixed(1)}`,
                `  1% Low FPS:    ${res.onePercentLowFps.toFixed(1)}`,
                `  Avg DrawCalls: ${Math.round(res.avgDrawCalls)}`,
                `  Avg Triangles: ${Math.round(res.avgTriangles).toLocaleString()}`,
                `  DPR / Tier:    ${res.dpr.toFixed(2)}x (Tier ${res.tier} ${res.tier === 1 ? 'Desktop' : 'Mobile'})`,
              ].join('\n')
            );
          } catch {
            pushEntry('error', 'Benchmark failed: WebGL2 context unavailable.');
          } finally {
            setBenchmarking(false);
          }
          break;
        }

        case 'cat': {
          if (arg !== 'resume.md') {
            pushEntry('error', `cat: ${parts[1] ?? '(missing)'}: No such file. Try 'cat resume.md'.`);
            break;
          }
          const { owner, foundryHall } = projectsData;
          const expLines = foundryHall.experience.map(
            (e) => `- ${e.org} | ${e.role} (${e.period}, ${e.location})\n  ${e.summary}`
          );
          const sysLines = foundryHall.nativeSystemsSpotlight.map(
            (s) => `- ${s.name} [${s.stack.join(', ')}]: ${s.summary}`
          );
          pushEntry(
            'output',
            [
              `# ${owner.name}`,
              `${owner.role} | ${owner.education}`,
              `${owner.location} | Open to: ${owner.openTo}`,
              '',
              '## Experience & Education',
              ...expLines,
              '',
              '## Native & AI Systems',
              ...sysLines,
            ].join('\n')
          );
          break;
        }

        case 'whoami': {
          const { owner } = projectsData;
          pushEntry(
            'output',
            [
              `${owner.name} | ${owner.role}`,
              `Prev:     ${owner.previousRole}`,
              `Edu:      ${owner.education}`,
              `Location: ${owner.location}`,
              `Email:    ${owner.email}`,
              `GitHub:   ${owner.github}`,
              `LinkedIn: ${owner.linkedin}`,
            ].join('\n')
          );
          break;
        }

        default: {
          pushEntry(
            'error',
            `Unknown command '${cmd}'. Type 'help' for supported commands.`
          );
          break;
        }
      }
    },
    [
      benchmarking,
      onClose,
      onJumpToProgress,
      onOpenSpire,
      onReplayFinaleSign,
      onRunBenchmark,
      onSelectProject,
      onSetHandPoseOverride,
      onSetSkyMode,
      onToggleXray,
      pushEntry,
      skyMode,
      stageIndex,
    ]
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void executeCommand(input);
  };

  const handleInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }

    if ((e.key === '`' || e.key === '~') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length === 0) return;
      if (historyCursor === -1) {
        setDraftBeforeHistory(input);
        const nextIdx = history.length - 1;
        setHistoryCursor(nextIdx);
        setInput(history[nextIdx]);
      } else if (historyCursor > 0) {
        const nextIdx = historyCursor - 1;
        setHistoryCursor(nextIdx);
        setInput(history[nextIdx]);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyCursor === -1) return;
      if (historyCursor < history.length - 1) {
        const nextIdx = historyCursor + 1;
        setHistoryCursor(nextIdx);
        setInput(history[nextIdx]);
      } else {
        setHistoryCursor(-1);
        setInput(draftBeforeHistory);
      }
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const lower = input.toLowerCase();
      const hasSpace = lower.includes(' ');

      if (!hasSpace) {
        const matches = TOP_LEVEL_COMMANDS.filter((c) => c.startsWith(lower));
        if (matches.length === 1) {
          const single = matches[0];
          const needsArg =
            single === 'sky' ||
            single === 'hand' ||
            single === 'goto' ||
            single === 'cat';
          setInput(needsArg ? `${single} ` : single);
        } else if (matches.length > 1) {
          const lcp = longestCommonPrefix(matches);
          if (lcp.length > lower.length) {
            setInput(lcp);
          } else {
            pushEntry('output', matches.join('  '));
          }
        }
        return;
      }

      const [rawCmd, ...rest] = lower.split(/\s+/);
      const argPrefix = rest.join(' ');
      let candidates: readonly string[] = [];
      if (rawCmd === 'sky') candidates = SKY_MODES;
      else if (rawCmd === 'hand') candidates = HAND_POSES;
      else if (rawCmd === 'goto') candidates = GOTO_TARGETS;
      else if (rawCmd === 'cat') candidates = ['resume.md'];

      const matches = candidates.filter((c) => c.startsWith(argPrefix));
      if (matches.length === 1) {
        setInput(`${rawCmd} ${matches[0]}`);
      } else if (matches.length > 1) {
        const lcp = longestCommonPrefix(matches);
        if (lcp.length > argPrefix.length) {
          setInput(`${rawCmd} ${lcp}`);
        } else {
          pushEntry('output', matches.join('  '));
        }
      }
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.section
          key="engine-terminal"
          role="dialog"
          aria-modal="false"
          aria-label="SIGNAL // ZERO Engine Terminal"
          data-engine-terminal="true"
          data-ui-scrollable="true"
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          initial={{ opacity: 0, y: 14, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.985 }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
          className="blueprint-grid-hairline pointer-events-auto fixed bottom-3 left-1/2 z-[45] flex max-h-[min(68dvh,460px)] w-[calc(100vw-1.5rem)] max-w-2xl -translate-x-1/2 flex-col overflow-hidden rounded-2xl border border-[#1FB885]/34 bg-[#060D0B]/92 text-[#F3EFE6] shadow-[0_28px_80px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(243,239,230,0.14)] backdrop-blur-xl sm:bottom-6"
        >
          {/* Header Bar */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#1FB885]/20 bg-[#091310]/88 px-3.5 py-2.5 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-[#1FB885]" />
              <span className="truncate font-mono text-[11px] font-medium tracking-[0.06em] uppercase text-[#F3EFE6]">
                SIGNAL // ZERO SHELL
              </span>
              <span className="hidden sm:inline rounded-full border border-[#1FB885]/30 bg-[#1FB885]/12 px-2 py-0.5 font-mono text-[10px] text-[#1FB885]">
                {xrayLocked ? 'XRAY:LOCK' : `SKY:${skyMode.toUpperCase()}`}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Engine Terminal"
              className="inline-flex h-6 items-center gap-1 rounded-full border border-white/14 bg-white/[0.05] px-2 font-mono text-[10px] text-[#DCE6DF] transition-[transform,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-[#1FB885]/55 hover:text-[#1FB885] active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-[#1FB885]"
            >
              <span>Esc</span>
              <X className="h-3 w-3" />
            </button>
          </div>

          {/* Scrollable Log Output */}
          <div
            ref={scrollRef}
            data-ui-scrollable="true"
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            className="terminal-scroll min-h-[120px] flex-1 space-y-2 overflow-y-auto overflow-x-hidden overscroll-contain px-3.5 py-3 font-mono text-[11.5px] leading-relaxed sm:px-4 sm:text-xs"
          >
            {entries.map((entry) => (
              <pre
                key={entry.id}
                className={cn(
                  'm-0 whitespace-pre-wrap break-words font-mono',
                  entry.kind === 'input' && 'text-[#F3EFE6]',
                  entry.kind === 'output' && 'text-[#B4C7BD]',
                  entry.kind === 'success' && 'text-[#1FB885]',
                  entry.kind === 'error' && 'text-[#E04868]'
                )}
              >
                {entry.text}
              </pre>
            ))}
          </div>

          {/* Quick-tap Suggestion Chips */}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-white/10 bg-[#08110e]/76 px-3.5 py-2 sm:px-4">
            {SUGGESTION_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={benchmarking && chip === 'bench'}
                onClick={() => void executeCommand(chip)}
                className="rounded-full border border-[#1FB885]/28 bg-[#1FB885]/10 px-2.5 py-0.5 font-mono text-[10.5px] text-[#DCE6DF] transition-[transform,border-color,background-color,color] duration-150 ease-[var(--ease-out)] hover:border-[#1FB885]/65 hover:bg-[#1FB885]/18 hover:text-[#1FB885] active:scale-[0.95] disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Command Prompt Input */}
          <form
            onSubmit={handleSubmit}
            className="flex shrink-0 items-center gap-2 border-t border-[#1FB885]/22 bg-[#040907]/95 px-3.5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-4"
          >
            <span className="select-none font-mono text-xs font-medium text-[#1FB885]">
              &gt;
            </span>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="help · xray · sky golden · hand sign · goto spire · bench"
              aria-label="Engine terminal command input"
              enterKeyHint="send"
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent font-mono text-base sm:text-xs text-[#F3EFE6] placeholder:text-[#9EB3A8]/55 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || benchmarking}
              className="shrink-0 rounded-md border border-[#1FB885]/45 bg-[#1FB885]/18 px-2.5 py-1 font-mono text-[11px] font-medium text-[#1FB885] transition-[transform,background-color,opacity] duration-150 ease-[var(--ease-out)] hover:bg-[#1FB885]/28 active:scale-[0.96] disabled:opacity-40"
            >
              Run
            </button>
          </form>
        </motion.section>
      )}
    </AnimatePresence>
  );
}

export default EngineTerminal;
