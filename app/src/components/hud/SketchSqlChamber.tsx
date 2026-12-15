'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Code2, Database, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SketchSqlChamberProps {
  onPulseConduit?: () => void;
}

export interface ParsedColumn {
  name: string;
  type: string;
  isPrimaryKey: boolean;
  isNotNull: boolean;
  references?: {
    table: string;
    column: string;
  };
}

export interface ParsedTable {
  name: string;
  columns: ParsedColumn[];
}

export interface ParsedEdge {
  id: string;
  fromTable: string;
  fromColumn: string;
  toTable: string;
  toColumn: string;
}

export interface NodePosition {
  x: number;
  y: number;
}

const DEFAULT_SQL = `CREATE TABLE users (
  id UUID PRIMARY KEY,
  handle VARCHAR(48) NOT NULL,
  role VARCHAR(24) NOT NULL
);

CREATE TABLE deployments (
  id UUID PRIMARY KEY,
  owner_id UUID NOT NULL REFERENCES users(id),
  env VARCHAR(16) NOT NULL,
  sha CHAR(7) NOT NULL
);

CREATE TABLE sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id),
  deployment_id UUID REFERENCES deployments(id),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE telemetry_events (
  id BIGSERIAL PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES sessions(id),
  fps NUMERIC(5,1) NOT NULL,
  latency_ms INT NOT NULL
);`;

function stripIdent(raw: string): string {
  const cleaned = raw.trim().replace(/^["`[\]]+|["`[\]]+$/g, '');
  const parts = cleaned.split('.');
  return parts[parts.length - 1].replace(/^["`[\]]+|["`[\]]+$/g, '');
}

function splitTopLevelItems(body: string): string[] {
  const items: string[] = [];
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let start = 0;

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    const prev = i > 0 ? body[i - 1] : '';
    if (ch === "'" && !inDouble && prev !== '\\') {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && prev !== '\\') {
      inDouble = !inDouble;
    } else if (!inSingle && !inDouble) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        const chunk = body.slice(start, i).trim();
        if (chunk) items.push(chunk);
        start = i + 1;
      }
    }
  }
  const tail = body.slice(start).trim();
  if (tail) items.push(tail);
  return items;
}

export function parseSqlDdl(sql: string): {
  tables: ParsedTable[];
  edges: ParsedEdge[];
} {
  const cleaned = sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ');

  const tables: ParsedTable[] = [];
  const createRegex =
    /CREATE\s+(?:OR\s+REPLACE\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([^\s(]+)\s*\(/gi;

  let match: RegExpExecArray | null;
  while ((match = createRegex.exec(cleaned)) !== null) {
    const tableName = stripIdent(match[1]);
    let idx = createRegex.lastIndex;
    let depth = 1;
    let inSingle = false;
    let inDouble = false;

    while (idx < cleaned.length && depth > 0) {
      const ch = cleaned[idx];
      const prev = idx > 0 ? cleaned[idx - 1] : '';
      if (ch === "'" && !inDouble && prev !== '\\') inSingle = !inSingle;
      else if (ch === '"' && !inSingle && prev !== '\\') inDouble = !inDouble;
      else if (!inSingle && !inDouble) {
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
      }
      idx++;
    }

    if (depth !== 0) continue;

    const body = cleaned.slice(createRegex.lastIndex, idx - 1);
    createRegex.lastIndex = idx;

    const items = splitTopLevelItems(body);
    const columns: ParsedColumn[] = [];
    const tablePrimaryKeys = new Set<string>();
    const tableForeignKeys: Array<{
      column: string;
      toTable: string;
      toColumn: string;
    }> = [];

    for (const item of items) {
      const pkConstraintMatch = item.match(
        /^(?:CONSTRAINT\s+[^\s]+\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)/i
      );
      if (pkConstraintMatch) {
        pkConstraintMatch[1].split(',').forEach((col) => {
          tablePrimaryKeys.add(stripIdent(col).toLowerCase());
        });
        continue;
      }

      const fkConstraintMatch = item.match(
        /^(?:CONSTRAINT\s+[^\s]+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([^\s(]+)(?:\s*\(([^)]+)\))?/i
      );
      if (fkConstraintMatch) {
        const fromCol = stripIdent(fkConstraintMatch[1].split(',')[0]);
        const toTable = stripIdent(fkConstraintMatch[2]);
        const toCol = fkConstraintMatch[3]
          ? stripIdent(fkConstraintMatch[3].split(',')[0])
          : 'id';
        tableForeignKeys.push({ column: fromCol, toTable, toColumn: toCol });
        continue;
      }

      if (/^(?:CONSTRAINT|UNIQUE|CHECK|INDEX|KEY)\b/i.test(item)) {
        continue;
      }

      const colMatch = item.match(
        /^([^\s]+)\s+([A-Za-z][A-Za-z0-9_]*(?:\s*\([^)]+\))?)(.*)$/i
      );
      if (!colMatch) continue;

      const colName = stripIdent(colMatch[1]);
      const colType = colMatch[2].replace(/\s+/g, '').toUpperCase();
      const rest = colMatch[3] ?? '';

      const isPrimaryKey = /\bPRIMARY\s+KEY\b/i.test(rest);
      const isNotNull = isPrimaryKey || /\bNOT\s+NULL\b/i.test(rest);
      const refMatch = rest.match(
        /\bREFERENCES\s+([^\s(]+)(?:\s*\(([^)]+)\))?/i
      );

      columns.push({
        name: colName,
        type: colType,
        isPrimaryKey,
        isNotNull,
        references: refMatch
          ? {
              table: stripIdent(refMatch[1]),
              column: refMatch[2] ? stripIdent(refMatch[2]) : 'id',
            }
          : undefined,
      });
    }

    for (const col of columns) {
      if (tablePrimaryKeys.has(col.name.toLowerCase())) {
        col.isPrimaryKey = true;
        col.isNotNull = true;
      }
      const fk = tableForeignKeys.find(
        (f) => f.column.toLowerCase() === col.name.toLowerCase()
      );
      if (fk && !col.references) {
        col.references = { table: fk.toTable, column: fk.toColumn };
      }
    }

    if (tableName && columns.length > 0) {
      tables.push({ name: tableName, columns });
    }
  }

  const tableMap = new Map<string, ParsedTable>();
  for (const t of tables) {
    tableMap.set(t.name.toLowerCase(), t);
  }

  const edges: ParsedEdge[] = [];
  for (const t of tables) {
    for (const col of t.columns) {
      if (!col.references) continue;
      const target = tableMap.get(col.references.table.toLowerCase());
      if (!target) continue;
      edges.push({
        id: `${t.name}.${col.name}->${target.name}.${col.references.column}`,
        fromTable: t.name,
        fromColumn: col.name,
        toTable: target.name,
        toColumn: col.references.column,
      });
    }
  }

  return { tables, edges };
}

function getDefaultSlotPosition(
  index: number,
  boardWidth: number,
  nodeWidth: number
): NodePosition {
  const safeW = Math.max(boardWidth, nodeWidth * 2 + 28);
  const col = index % 2;
  const row = Math.floor(index / 2) % 2;
  const layer = Math.floor(index / 4);
  const padX = safeW < 340 ? 8 : 14;
  const rightX = Math.max(padX + nodeWidth + 14, safeW - nodeWidth - padX);
  return {
    x: (col === 0 ? padX : rightX) + layer * 14,
    y: 12 + row * 124 + layer * 16,
  };
}

function estimateNodeHeight(colCount: number): number {
  return 26 + Math.min(colCount, 6) * 18 + 8;
}

export function SketchSqlChamber({ onPulseConduit }: SketchSqlChamberProps) {
  const [sqlText, setSqlText] = useState(DEFAULT_SQL);
  const [mobileTab, setMobileTab] = useState<'board' | 'sql'>('board');
  const [boardSize, setBoardSize] = useState({ width: 396, height: 274 });
  const [draggingTable, setDraggingTable] = useState<string | null>(null);
  const [demoRunning, setDemoRunning] = useState(false);

  const boardRef = useRef<HTMLDivElement>(null);
  const demoCancelledRef = useRef(false);
  const dragSessionRef = useRef<{
    tableName: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const parsed = useMemo(() => parseSqlDdl(sqlText), [sqlText]);
  const lastValidRef = useRef(parsed);
  if (parsed.tables.length > 0) {
    lastValidRef.current = parsed;
  }
  const activeSchema = parsed.tables.length > 0 ? parsed : lastValidRef.current;

  const nodeWidth =
    boardSize.width < 330
      ? Math.max(114, Math.floor((boardSize.width - 34) / 2))
      : boardSize.width < 360
        ? 142
        : 162;

  const [positions, setPositions] = useState<Record<string, NodePosition>>(() => {
    const initial: Record<string, NodePosition> = {};
    const initialTables = parseSqlDdl(DEFAULT_SQL).tables;
    initialTables.forEach((t, idx) => {
      initial[t.name] = getDefaultSlotPosition(idx, 396, 162);
    });
    return initial;
  });

  // Measure ER board dimensions without causing overflow
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setBoardSize({ width: rect.width, height: rect.height });
      }
    };

    updateSize();
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(updateSize)
        : null;
    ro?.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [mobileTab]);

  // Preserve existing node positions and auto-place newly typed CREATE TABLE nodes
  useEffect(() => {
    setPositions((prev) => {
      const next: Record<string, NodePosition> = { ...prev };
      let changed = false;

      activeSchema.tables.forEach((table, idx) => {
        const existing = next[table.name];
        const estH = estimateNodeHeight(table.columns.length);
        const maxX = Math.max(8, boardSize.width - nodeWidth - 8);
        const maxY = Math.max(8, boardSize.height - estH - 8);

        if (!existing) {
          const slot = getDefaultSlotPosition(idx, boardSize.width, nodeWidth);
          next[table.name] = {
            x: Math.min(maxX, Math.max(8, slot.x)),
            y: Math.min(maxY, Math.max(8, slot.y)),
          };
          changed = true;
        } else {
          const clampedX = Math.min(maxX, Math.max(8, existing.x));
          const clampedY = Math.min(maxY, Math.max(8, existing.y));
          if (
            Math.abs(clampedX - existing.x) > 0.5 ||
            Math.abs(clampedY - existing.y) > 0.5
          ) {
            next[table.name] = { x: clampedX, y: clampedY };
            changed = true;
          }
        }
      });

      return changed ? next : prev;
    });
  }, [activeSchema.tables, boardSize.width, boardSize.height, nodeWidth]);

  // 1.5s Auto-Played Drag Demo on mount (450ms pause, smooth 1.5s arc on `deployments`)
  useEffect(() => {
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    demoCancelledRef.current = false;
    let rafId = 0;

    const startTimer = window.setTimeout(() => {
      if (demoCancelledRef.current) return;
      const el = boardRef.current;
      const rect = el?.getBoundingClientRect();
      const bW = rect?.width && rect.width > 80 ? rect.width : 396;
      const bH = rect?.height && rect.height > 80 ? rect.height : 274;
      const nW = bW < 345 ? 132 : 162;

      const basePos = getDefaultSlotPosition(1, bW, nW);
      const maxX = Math.max(10, bW - nW - 10);
      const maxY = Math.max(10, bH - 108);
      const originX = Math.min(maxX, Math.max(10, basePos.x));
      const originY = Math.min(maxY, Math.max(10, basePos.y));

      setDemoRunning(true);
      onPulseConduit?.();
      const startTime = performance.now();
      const durationMs = 1500;

      const step = (now: number) => {
        if (demoCancelledRef.current) {
          setDemoRunning(false);
          return;
        }
        const raw = Math.min(1, (now - startTime) / durationMs);
        // Smooth ease-in-out
        const u =
          raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;

        const arcX = Math.sin(Math.PI * u) * (bW < 345 ? 10 : 22);
        const arcY = Math.sin(Math.PI * u) * 20 - Math.sin(2 * Math.PI * u) * 6;
        const settleX = originX + arcX;
        const settleY = originY + arcY;

        setPositions((prev) => ({
          ...prev,
          deployments: {
            x: Math.min(maxX, Math.max(8, settleX)),
            y: Math.min(maxY, Math.max(8, settleY)),
          },
        }));

        if (raw < 1) {
          rafId = requestAnimationFrame(step);
        } else {
          setDemoRunning(false);
        }
      };

      rafId = requestAnimationFrame(step);
    }, 450);

    return () => {
      window.clearTimeout(startTimer);
      if (rafId) cancelAnimationFrame(rafId);
      setDemoRunning(false);
    };
    // Run once on mount for the 1.5s pavilion demo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleResetLayout = () => {
    demoCancelledRef.current = true;
    setDemoRunning(false);
    const reset: Record<string, NodePosition> = {};
    activeSchema.tables.forEach((t, idx) => {
      const slot = getDefaultSlotPosition(idx, boardSize.width, nodeWidth);
      const estH = estimateNodeHeight(t.columns.length);
      reset[t.name] = {
        x: Math.min(Math.max(8, boardSize.width - nodeWidth - 8), Math.max(8, slot.x)),
        y: Math.min(Math.max(8, boardSize.height - estH - 8), Math.max(8, slot.y)),
      };
    });
    setPositions(reset);
    onPulseConduit?.();
  };

  const handleNodePointerDown = (
    tableName: string,
    e: ReactPointerEvent<HTMLDivElement>
  ) => {
    e.stopPropagation();
    demoCancelledRef.current = true;
    setDemoRunning(false);

    if (dragSessionRef.current) return;
    const pos = positions[tableName] ?? { x: 12, y: 12 };
    dragSessionRef.current = {
      tableName,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: pos.x,
      originY: pos.y,
    };
    setDraggingTable(tableName);
    e.currentTarget.setPointerCapture(e.pointerId);
    onPulseConduit?.();
  };

  const handleNodePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragSessionRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const table = activeSchema.tables.find((t) => t.name === drag.tableName);
    const estH = estimateNodeHeight(table?.columns.length ?? 4);
    const maxX = Math.max(8, boardSize.width - nodeWidth - 6);
    const maxY = Math.max(8, boardSize.height - estH - 6);

    const nextX = Math.min(
      maxX,
      Math.max(6, drag.originX + (e.clientX - drag.startClientX))
    );
    const nextY = Math.min(
      maxY,
      Math.max(6, drag.originY + (e.clientY - drag.startClientY))
    );

    setPositions((prev) => ({
      ...prev,
      [drag.tableName]: { x: nextX, y: nextY },
    }));
  };

  const handleNodePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragSessionRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragSessionRef.current = null;
    setDraggingTable(null);
  };

  const reduceMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  return (
    <div
      data-sketchsql-chamber="true"
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      className="flex flex-col gap-2.5 rounded-xl border border-[#A855F7]/28 bg-[#050a0c]/88 p-2.5 sm:p-3"
    >
      {/* Top Status & Mobile ER / SQL Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-mono text-[11px] text-[#DCE8E0]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#A855F7] shadow-[0_0_8px_#A855F7]" />
          <span className="tabular-nums">
            {activeSchema.tables.length} tables · {activeSchema.edges.length} FKs
          </span>
          <span className="hidden sm:inline text-[#9AB0A4]">
            {demoRunning
              ? 'Demo: flexing deployments FK...'
              : 'Drag tables · Edit DDL live'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Mobile Tab Switcher (< 640px) */}
          <div
            role="tablist"
            aria-label="SketchSQL view mode"
            className="flex items-center rounded-lg border border-white/12 bg-black/40 p-0.5 sm:hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'board'}
              onClick={() => setMobileTab('board')}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[11px] transition-colors',
                mobileTab === 'board'
                  ? 'bg-[#A855F7]/25 text-[#F3EFE6]'
                  : 'text-[#9AB0A4]'
              )}
            >
              <Database className="h-3 w-3" />
              <span>ER Board</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'sql'}
              onClick={() => setMobileTab('sql')}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[11px] transition-colors',
                mobileTab === 'sql'
                  ? 'bg-[#1FB885]/22 text-[#F3EFE6]'
                  : 'text-[#9AB0A4]'
              )}
            >
              <Code2 className="h-3 w-3" />
              <span>SQL DDL</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetLayout}
            title="Reset node layout"
            aria-label="Reset ER node positions"
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/14 bg-white/[0.04] px-2 font-mono text-[11px] text-[#B4C7BD] transition-[transform,border-color,color] duration-150 ease-[var(--ease-out)] hover:border-[#A855F7]/50 hover:text-[#F3EFE6] active:scale-[0.96]"
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">Tidy</span>
          </button>
        </div>
      </div>

      {/* Split Pane on Desktop (sm:grid-cols-[1.4fr_1fr]), Tabbed on Mobile */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1.4fr_1fr]">
        {/* ER Diagram Canvas */}
        <div
          ref={boardRef}
          className={cn(
            'relative h-[256px] w-full overflow-hidden rounded-lg border border-white/12 bg-[#04080a]',
            mobileTab !== 'board' && 'hidden sm:block'
          )}
          style={{
            backgroundImage:
              'radial-gradient(rgba(168, 85, 247, 0.14) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
          }}
        >
          {/* SVG Cubic Bezier Foreign-Key Conduits */}
          <svg
            data-sketchsql-edges="true"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            <defs>
              <linearGradient id="sz-fk-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#A855F7" />
                <stop offset="100%" stopColor="#1FB885" />
              </linearGradient>
            </defs>

            {activeSchema.edges.map((edge, edgeIdx) => {
              const fromTable = activeSchema.tables.find(
                (t) => t.name === edge.fromTable
              );
              const toTable = activeSchema.tables.find(
                (t) => t.name === edge.toTable
              );
              const fromPos = positions[edge.fromTable];
              const toPos = positions[edge.toTable];
              if (!fromTable || !toTable || !fromPos || !toPos) return null;

              const fromColIdx = Math.max(
                0,
                fromTable.columns.findIndex((c) => c.name === edge.fromColumn)
              );
              const toColIdx = Math.max(
                0,
                toTable.columns.findIndex((c) => c.name === edge.toColumn)
              );

              const y1 = fromPos.y + 26 + fromColIdx * 18 + 9;
              const y2 = toPos.y + 26 + toColIdx * 18 + 9;

              const fromCenter = fromPos.x + nodeWidth / 2;
              const toCenter = toPos.x + nodeWidth / 2;
              const dx = toCenter - fromCenter;

              let x1 = fromPos.x + nodeWidth;
              let x2 = toPos.x;
              let c1x = x1;
              let c2x = x2;

              if (Math.abs(dx) < nodeWidth * 0.45) {
                // Vertically aligned tables: arch cleanly out the right side
                x1 = fromPos.x + nodeWidth;
                x2 = toPos.x + nodeWidth;
                const arch = Math.min(48, Math.max(26, Math.abs(y2 - y1) * 0.35));
                c1x = x1 + arch;
                c2x = x2 + arch;
              } else if (dx >= 0) {
                x1 = fromPos.x + nodeWidth;
                x2 = toPos.x;
                const span = Math.max(32, Math.abs(x2 - x1) * 0.55);
                c1x = x1 + span;
                c2x = x2 - span;
              } else {
                x1 = fromPos.x;
                x2 = toPos.x + nodeWidth;
                const span = Math.max(32, Math.abs(x1 - x2) * 0.55);
                c1x = x1 - span;
                c2x = x2 + span;
              }

              const pathD = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${c1x.toFixed(1)} ${y1.toFixed(1)}, ${c2x.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
              const midX =
                0.125 * x1 + 0.375 * c1x + 0.375 * c2x + 0.125 * x2;
              const midY = 0.5 * (y1 + y2) + (edgeIdx % 2 === 0 ? -9 : 9);

              return (
                <g key={edge.id}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#A855F7"
                    strokeOpacity={0.22}
                    strokeWidth={4.5}
                  />
                  <path
                    d={pathD}
                    fill="none"
                    stroke="url(#sz-fk-grad)"
                    strokeOpacity={0.9}
                    strokeWidth={1.6}
                  />
                  <circle cx={x1} cy={y1} r={2.5} fill="#A855F7" />
                  <circle cx={x2} cy={y2} r={2.5} fill="#1FB885" />
                  {!reduceMotion && (
                    <circle r={2.8} fill="#F3EFE6">
                      <animateMotion dur="2.1s" repeatCount="indefinite" path={pathD} />
                    </circle>
                  )}
                  <g transform={`translate(${midX.toFixed(1)}, ${midY.toFixed(1)})`}>
                    <rect
                      x={-26}
                      y={-8}
                      width={52}
                      height={15}
                      rx={4}
                      fill="#060d0b"
                      fillOpacity={0.92}
                      stroke="rgba(168,85,247,0.45)"
                      strokeWidth={0.8}
                    />
                    <text
                      x={0}
                      y={2.5}
                      textAnchor="middle"
                      fill="#DCE8E0"
                      fontSize="8.5"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {edge.fromColumn.slice(0, 7)}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>

          {/* Draggable Table Cards */}
          {activeSchema.tables.map((table) => {
            const pos = positions[table.name] ?? { x: 12, y: 12 };
            const isDragging = draggingTable === table.name;
            return (
              <div
                key={table.name}
                data-sketchsql-node={table.name}
                onPointerDown={(e) => handleNodePointerDown(table.name, e)}
                onPointerMove={handleNodePointerMove}
                onPointerUp={handleNodePointerUp}
                onPointerCancel={handleNodePointerUp}
                style={{
                  width: `${nodeWidth}px`,
                  transform: `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0)`,
                  touchAction: 'none',
                }}
                className={cn(
                  'absolute top-0 left-0 select-none rounded-lg border bg-[#091215]/95 shadow-[0_8px_22px_rgba(0,0,0,0.48)] transition-[border-color,box-shadow] duration-150',
                  isDragging
                    ? 'z-20 cursor-grabbing border-[#1FB885] shadow-[0_0_20px_rgba(31,184,133,0.3)]'
                    : 'z-10 cursor-grab border-white/18 hover:border-[#A855F7]/65'
                )}
              >
                <div className="flex items-center justify-between border-b border-white/12 bg-[#A855F7]/15 px-2 py-1">
                  <span className="truncate font-mono text-[10.5px] font-medium text-[#F3EFE6]">
                    {table.name}
                  </span>
                  <span className="font-mono text-[9px] text-[#C084FC] tabular-nums">
                    {table.columns.length}c
                  </span>
                </div>
                <div className="divide-y divide-white/[0.06] px-2 py-0.5">
                  {table.columns.slice(0, 6).map((col) => (
                    <div
                      key={col.name}
                      className="flex h-[18px] items-center justify-between gap-1 font-mono text-[9.5px]"
                    >
                      <span className="flex min-w-0 items-center gap-1 truncate text-[#E3EFE8]">
                        {col.isPrimaryKey ? (
                          <span className="shrink-0 text-[#F59E0B]">PK</span>
                        ) : col.references ? (
                          <span className="shrink-0 text-[#A855F7]">FK</span>
                        ) : (
                          <span className="h-1 w-1 shrink-0 rounded-full bg-white/25" />
                        )}
                        <span className="truncate">{col.name}</span>
                      </span>
                      <span className="shrink-0 text-[8.5px] text-[#9AB0A4]">
                        {col.type.replace(/\(.*\)/, '')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Live SQL DDL Editor */}
        <div
          className={cn(
            'flex h-[256px] flex-col overflow-hidden rounded-lg border border-white/12 bg-[#04080a]',
            mobileTab !== 'sql' && 'hidden sm:flex'
          )}
        >
          <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-2.5 py-1.5">
            <span className="font-mono text-[10px] tracking-[0.04em] text-[#9AB0A4] uppercase">
              schema.sql (PostgreSQL)
            </span>
            <span className="font-mono text-[10px] text-[#1FB885]">
              live AST
            </span>
          </div>
          <textarea
            data-sketchsql-sql="true"
            aria-label="Live SQL DDL schema editor"
            value={sqlText}
            onChange={(e) => setSqlText(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
            onKeyUp={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            spellCheck={false}
            autoCapitalize="none"
            autoCorrect="off"
            className="h-full w-full flex-1 resize-none bg-transparent p-2.5 font-mono text-base leading-relaxed text-[#E3EFE8] placeholder:text-[#6E8479] focus:outline-none sm:text-[11px]"
          />
        </div>
      </div>
    </div>
  );
}

export default SketchSqlChamber;
