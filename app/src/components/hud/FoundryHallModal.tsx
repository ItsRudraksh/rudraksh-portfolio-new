'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Mail,
  MapPin,
  X,
} from 'lucide-react';
import { IconBrandGithub, IconBrandLinkedin } from '@tabler/icons-react';
import { Badge } from '@/components/ui/badge';
import rawProjectsData from '@/data/projects.json';
import type { ProjectsDataset } from '@/types/signalZero';
import { cn } from '@/lib/utils';

const projectsData = rawProjectsData as ProjectsDataset;
const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

const METRICS_STRIP = [
  {
    value: '25%',
    label: 'Real-Time AI Latency Drop',
    source: 'Waterr AI',
  },
  {
    value: '8.86',
    label: 'B.E. CSE CGPA',
    source: 'Chitkara University',
  },
  {
    value: '5-State',
    label: 'Batch Audit Dashboard',
    source: 'Sarv Bio Labs',
  },
  {
    value: '6+',
    label: 'Native & WebGL2 Systems',
    source: 'Rust · C# · TS · Python',
  },
] as const;

export interface FoundryHallModalProps {
  open: boolean;
  onClose: () => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPlainTextSummary(): string {
  const { owner, foundryHall, citadelLandmarks } = projectsData;
  const lines: string[] = [
    `${owner.name} | ${owner.role}`,
    `${owner.location} | Open to: ${owner.openTo}`,
    `Email: ${owner.email}`,
    `GitHub: ${owner.github}`,
    `LinkedIn: ${owner.linkedin}`,
    `Portfolio: ${owner.portfolio}`,
    '',
    'KEY IMPACT',
    '- 25% real-time AI inference latency reduction (Waterr AI)',
    '- 8.86/10 B.E. CSE CGPA (Chitkara University, 2022-2026)',
    '- 5-state React + PostgreSQL/jOOQ batch audit dashboard & streaming CSV exports (Sarv Bio Labs)',
    '- 6+ native desktop and WebGL2 systems shipped across Rust, C#, TypeScript, Python, and Java',
    '',
    'EXPERIENCE & EDUCATION',
  ];

  for (const item of foundryHall.experience) {
    lines.push(`${item.org} - ${item.role} (${item.period}, ${item.location})`);
    lines.push(`  ${item.summary}`);
    for (const hl of item.highlights) {
      lines.push(`  * ${hl}`);
    }
  }

  lines.push('', 'NATIVE & AI SYSTEMS');
  for (const sys of foundryHall.nativeSystemsSpotlight) {
    lines.push(`${sys.name} [${sys.stack.join(', ')}]: ${sys.summary}`);
  }

  lines.push('', 'INTERACTIVE CITADEL SYSTEMS');
  for (const lm of citadelLandmarks) {
    lines.push(`${lm.name} [${lm.stack.join(', ')}]: ${lm.tagline} (${lm.githubUrl})`);
  }

  return lines.join('\n');
}

function buildAtsResumeHtml(): string {
  const { owner, foundryHall, citadelLandmarks } = projectsData;
  const shippedProjects = citadelLandmarks.filter((p) => p.id !== 'signal_zero');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(owner.name)} - ATS Resume</title>
<style>
  @page { margin: 0.5in; size: letter; }
  * { box-sizing: border-box; }
  body {
    font-family: Georgia, "Times New Roman", serif;
    color: #111111;
    background: #ffffff;
    max-width: 820px;
    margin: 0 auto;
    padding: 28px 32px;
    line-height: 1.42;
    font-size: 10.5pt;
  }
  .toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 14px;
    margin-bottom: 18px;
    border: 1px solid #d4d4d8;
    background: #f8fafc;
    font-family: "Helvetica Neue", Helvetica, "Liberation Sans", sans-serif;
    font-size: 9.5pt;
  }
  .print-btn {
    padding: 6px 14px;
    border: 1px solid #111111;
    background: #111111;
    color: #ffffff;
    font-size: 9.5pt;
    cursor: pointer;
  }
  h1 {
    font-size: 20pt;
    margin: 0 0 4px 0;
    letter-spacing: -0.01em;
  }
  .contact {
    font-family: "Helvetica Neue", Helvetica, "Liberation Sans", sans-serif;
    font-size: 9pt;
    color: #27272a;
    margin-bottom: 14px;
    border-bottom: 1.5px solid #111111;
    padding-bottom: 10px;
  }
  h2 {
    font-family: "Helvetica Neue", Helvetica, "Liberation Sans", sans-serif;
    font-size: 10pt;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    border-bottom: 1px solid #a1a1aa;
    margin: 14px 0 8px 0;
    padding-bottom: 2px;
  }
  .entry { margin-bottom: 10px; }
  .row {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-weight: bold;
  }
  .subrow {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-style: italic;
    font-size: 9.8pt;
    color: #27272a;
    margin-bottom: 3px;
  }
  ul {
    margin: 3px 0 0 18px;
    padding: 0;
  }
  li { margin-bottom: 2px; }
  @media print {
    body { padding: 0; }
    .no-print { display: none !important; }
  }
</style>
</head>
<body>
  <div class="toolbar no-print">
    <span>Single-column ATS Resume &middot; ${escapeHtml(owner.name)}</span>
    <button class="print-btn" type="button" onclick="window.print()">Print / Save PDF</button>
  </div>

  <h1>${escapeHtml(owner.name)}</h1>
  <div class="contact">
    ${escapeHtml(owner.location)} (Open to ${escapeHtml(owner.openTo)}) &bull;
    ${escapeHtml(owner.email)} &bull;
    ${escapeHtml(owner.github)} &bull;
    ${escapeHtml(owner.linkedin)}
  </div>

  <p>${escapeHtml(owner.headline)} ${escapeHtml(owner.role)}; previously ${escapeHtml(owner.previousRole)}. ${escapeHtml(owner.education)}.</p>

  <h2>Experience &amp; Education</h2>
  ${foundryHall.experience
    .map(
      (item) => `
    <div class="entry">
      <div class="row">
        <span>${escapeHtml(item.org)}</span>
        <span>${escapeHtml(item.period)}</span>
      </div>
      <div class="subrow">
        <span>${escapeHtml(item.role)}</span>
        <span>${escapeHtml(item.location)}</span>
      </div>
      <ul>
        ${item.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}
      </ul>
    </div>`
    )
    .join('')}

  <h2>Native Desktop &amp; AI Systems</h2>
  <ul>
    ${foundryHall.nativeSystemsSpotlight
      .map(
        (sys) =>
          `<li><strong>${escapeHtml(sys.name)}</strong> (${escapeHtml(sys.stack.join(', '))}): ${escapeHtml(sys.summary)}</li>`
      )
      .join('')}
  </ul>

  <h2>Selected Engineering Projects</h2>
  <ul>
    ${shippedProjects
      .map(
        (p) =>
          `<li><strong>${escapeHtml(p.name)}</strong> (${escapeHtml(p.stack.join(', '))}): ${escapeHtml(p.tagline)} ${escapeHtml(p.highlights[0] ?? '')}</li>`
      )
      .join('')}
  </ul>
</body>
</html>`;
}

export function FoundryHallModal({ open, onClose }: FoundryHallModalProps) {
  const { foundryHall, owner } = projectsData;
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [resumeDownloaded, setResumeDownloaded] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const dlTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (dlTimerRef.current !== null) window.clearTimeout(dlTimerRef.current);
    };
  }, []);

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

  const handleCopySummary = async () => {
    const text = buildPlainTextSummary();
    let didCopy = false;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        didCopy = true;
      }
    } catch {
      didCopy = false;
    }

    if (!didCopy) {
      try {
        const helper = document.createElement('textarea');
        helper.value = text;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        didCopy = document.execCommand('copy');
        document.body.removeChild(helper);
      } catch {
        didCopy = false;
      }
    }

    if (didCopy) {
      setCopiedSummary(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedSummary(false), 2200);
    }
  };

  const handleDownloadResume = () => {
    const html = buildAtsResumeHtml();
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Rudraksh_Kapoor_ATS_Resume.html';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    setResumeDownloaded(true);
    if (dlTimerRef.current !== null) window.clearTimeout(dlTimerRef.current);
    dlTimerRef.current = window.setTimeout(() => setResumeDownloaded(false), 2400);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="foundry-hall-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: EASE_OUT }}
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center p-2.5 pt-16 pb-3 sm:p-8 sm:pt-20"
        >
          {/* Perimeter transparency scrim so 3D Spire rotunda columns remain visible around edges */}
          <div
            aria-hidden="true"
            onClick={onClose}
            className="absolute inset-0 bg-[#040907]/42 backdrop-blur-[3px]"
          />

          {/* Razor-sharp Architectural Dark-Obsidian Gallery */}
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label="Inside the Spire · Work and Engineering Log"
            data-foundry-hall="true"
            data-ui-scrollable="true"
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') e.stopPropagation();
            }}
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.24, ease: EASE_OUT }}
            style={{
              backgroundColor: 'rgba(6, 13, 11, 0.92)',
              backgroundImage:
                'linear-gradient(to right, rgba(31, 184, 133, 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(31, 184, 133, 0.045) 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
            className="relative z-10 flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#1FB885]/32 text-[#F3EFE6] shadow-[0_28px_80px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(243,239,230,0.14)] backdrop-blur-xl"
          >
            {/* Architectural corner registration ticks */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-2 left-2 h-2.5 w-2.5 border-t border-l border-[#1FB885]/70"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-2 right-2 h-2.5 w-2.5 border-t border-r border-[#1FB885]/70"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-2 left-2 h-2.5 w-2.5 border-b border-l border-[#1FB885]/70"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-2 bottom-2 h-2.5 w-2.5 border-r border-b border-[#1FB885]/70"
            />

            {/* Header + Recruiter Express Actions */}
            <header className="relative z-10 flex shrink-0 flex-col gap-3 border-b border-[#1FB885]/22 bg-[#091310]/88 px-4 py-3.5 sm:px-7 sm:py-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#1FB885] shadow-[0_0_8px_#1FB885]" />
                    <span className="font-mono text-[11px] tracking-[0.04em] text-[#1FB885] uppercase">
                      Inside the Spire · Work &amp; Engineering Log
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#F3EFE6]">
                    {owner.name} · Experience &amp; Native Systems
                  </h2>
                  <p className="mt-1 font-sans text-xs sm:text-sm leading-relaxed text-[#DCE8E0]/88">
                    {foundryHall.subtitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Exit Foundry Hall"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/18 bg-white/[0.05] px-2.5 py-1.5 font-mono text-xs text-[#F3EFE6] transition-[transform,border-color,background-color] duration-150 ease-[var(--ease-out)] hover:border-[#1FB885]/60 hover:bg-white/12 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#1FB885] sm:px-3.5"
                >
                  <span className="hidden sm:inline">Exit to Island (Esc)</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Recruiter Express Sub-Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-copy-summary-btn="true"
                    onClick={() => void handleCopySummary()}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 font-mono text-xs transition-[transform,border-color,background-color,color] duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
                      copiedSummary
                        ? 'border-[#1FB885]/70 bg-[#1FB885]/20 text-[#1FB885]'
                        : 'border-white/16 bg-white/[0.04] text-[#F3EFE6] hover:border-[#1FB885]/55 hover:bg-white/[0.09]'
                    )}
                  >
                    {copiedSummary ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Copied Summary</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#1FB885]" />
                        <span>Copy Plain-Text Summary</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    data-download-resume-btn="true"
                    onClick={handleDownloadResume}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-mono text-xs font-medium transition-[transform,background-color,color] duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#1FB885]',
                      resumeDownloaded
                        ? 'border border-[#1FB885]/70 bg-[#1FB885]/22 text-[#1FB885]'
                        : 'bg-[#1FB885] text-[#041610] hover:bg-[#1FB885]/90'
                    )}
                  >
                    {resumeDownloaded ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>ATS Resume Downloaded</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5" />
                        <span>Download / Print ATS Resume</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Direct Contact Links */}
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#B4C7BD]">
                  <a
                    href={`mailto:${owner.email}`}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-black/30 px-2 py-1 hover:border-[#1FB885]/45 hover:text-[#F3EFE6]"
                  >
                    <Mail className="h-3 w-3 text-[#1FB885]" />
                    <span className="truncate max-w-[180px] sm:max-w-none">{owner.email}</span>
                  </a>
                  <a
                    href={owner.github}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Rudraksh Kapoor on GitHub"
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-black/30 px-2 py-1 hover:border-[#1FB885]/45 hover:text-[#F3EFE6]"
                  >
                    <IconBrandGithub className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">GitHub</span>
                  </a>
                  <a
                    href={owner.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Rudraksh Kapoor on LinkedIn"
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-black/30 px-2 py-1 hover:border-[#1FB885]/45 hover:text-[#F3EFE6]"
                  >
                    <IconBrandLinkedin className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">LinkedIn</span>
                  </a>
                </div>
              </div>
            </header>

            {/* Scrollable Obsidian Gallery Body */}
            <div
              data-ui-scrollable="true"
              onWheel={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              className="relative z-10 flex-1 space-y-6 overflow-y-auto overflow-x-hidden overscroll-contain px-4 py-4 sm:px-7 sm:py-6"
            >
              {/* Concrete Engineering Metrics Strip */}
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                {METRICS_STRIP.map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-[#1FB885]/24 bg-[#091310]/90 px-3.5 py-3"
                  >
                    <div className="font-display text-2xl sm:text-[26px] font-bold text-[#1FB885] tabular-nums">
                      {metric.value}
                    </div>
                    <div className="mt-1 font-sans text-xs font-medium text-[#F3EFE6]">
                      {metric.label}
                    </div>
                    <div className="mt-0.5 font-mono text-[10.5px] text-[#9AB0A4]">
                      {metric.source}
                    </div>
                  </div>
                ))}
              </div>

              {/* Career Experience Pillars */}
              <div>
                <div className="flex items-center justify-between border-b border-[#1FB885]/18 pb-2">
                  <h3 className="font-mono text-xs tracking-[0.04em] text-[#9AB0A4] uppercase">
                    Career &amp; Education Timeline
                  </h3>
                  <span className="font-mono text-[11px] text-[#1FB885]">
                    Open to: {owner.openTo}
                  </span>
                </div>

                <div className="mt-3.5 grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {foundryHall.experience.map((item) => (
                    <article
                      key={item.id}
                      className="flex flex-col justify-between rounded-xl border border-white/12 bg-[#091310]/85 p-4 transition-colors hover:border-[#1FB885]/35"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs text-[#1FB885] tabular-nums">
                            {item.period}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-xs text-[#9AB0A4]">
                            <MapPin className="h-3 w-3" />
                            {item.location}
                          </span>
                        </div>

                        <h4 className="mt-1.5 font-display text-lg sm:text-xl font-bold text-[#F3EFE6]">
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
                              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#1FB885]" />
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
                            className="inline-flex items-center gap-1.5 font-mono text-xs text-[#1FB885] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>
                              {item.link.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                            </span>
                          </a>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </div>

              {/* Native & AI Systems Shelf */}
              <div>
                <div className="border-b border-[#1FB885]/18 pb-2">
                  <h3 className="font-mono text-xs tracking-[0.04em] text-[#9AB0A4] uppercase">
                    Native &amp; AI Systems
                  </h3>
                </div>

                <div className="mt-3.5 grid grid-cols-1 gap-3.5 md:grid-cols-3">
                  {foundryHall.nativeSystemsSpotlight.map((sys) => (
                    <article
                      key={sys.id}
                      className="flex flex-col justify-between rounded-xl border border-white/12 bg-[#040907]/90 p-4"
                    >
                      <div>
                        <h4 className="font-display text-lg font-bold text-[#F3EFE6]">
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
                            className="border-white/14 bg-white/[0.04] px-2 py-0.5 font-mono text-xs text-[#DCE8E0]"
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
