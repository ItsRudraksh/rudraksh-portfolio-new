import * as THREE from 'three';

export interface NarrativeBeat {
  id: string;
  lines: string[];
  accentLine?: number;
  color: string;
  accentColor: string;
  fontStyle: 'editorial' | 'grotesk';
  /** Normalized UV rect inside the 2048x2048 atlas */
  uvOffset: THREE.Vector2;
  uvScale: THREE.Vector2;
  aspect: number;
}

const BEATS_SPEC: Array<Omit<NarrativeBeat, 'uvOffset' | 'uvScale' | 'aspect'>> = [
  {
    id: 'gate1-prompt',
    lines: ['TRACE THE SIGNAL'],
    color: '#F4F1EA',
    accentColor: '#34D399',
    fontStyle: 'grotesk',
  },
  {
    id: 'act1-believed',
    lines: ['Most software', 'feels like'],
    color: '#18181B',
    accentColor: '#0F766E',
    fontStyle: 'editorial',
  },
  {
    id: 'act1-flat-glass',
    lines: ['flat glass.'],
    accentLine: 0,
    color: '#0F766E',
    accentColor: '#0F766E',
    fontStyle: 'editorial',
  },
  {
    id: 'act2-past-glass',
    lines: ['I build', 'past the glass.'],
    accentLine: 1,
    color: '#F4F1EA',
    accentColor: '#F87171',
    fontStyle: 'editorial',
  },
  {
    id: 'act2-systems',
    lines: ['Voice AI.', 'Rust desktops.'],
    color: '#F4F1EA',
    accentColor: '#FCA5A5',
    fontStyle: 'grotesk',
  },
  {
    id: 'act3-constraints',
    lines: ['Production ERPs.', 'Zero guesswork.'],
    accentLine: 1,
    color: '#ECFDF5',
    accentColor: '#34D399',
    fontStyle: 'editorial',
  },
  {
    id: 'act4-name',
    lines: ['Rudraksh', 'Kapoor'],
    accentLine: 1,
    color: '#0F172A',
    accentColor: '#0F766E',
    fontStyle: 'editorial',
  },
  {
    id: 'act4-enter',
    lines: ['Six systems.', 'Step inside.'],
    accentLine: 1,
    color: '#0F172A',
    accentColor: '#0F766E',
    fontStyle: 'grotesk',
  },
];

export interface BuiltHeadlineAtlas {
  texture: THREE.CanvasTexture;
  beats: Record<string, NarrativeBeat>;
}

/**
 * Generates a single 2048x2048 GPU-friendly CanvasTexture atlas containing all
 * center-stage WebGL headlines so copy stays crisp, editable, and zero-DOM.
 */
export function buildHeadlineAtlas(): BuiltHeadlineAtlas {
  const size = 2048;
  const cols = 2;
  const rows = 4;
  const cellW = size / cols;
  const cellH = size / rows;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const beats: Record<string, NarrativeBeat> = {};

  BEATS_SPEC.forEach((spec, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x0 = col * cellW;
    const y0 = row * cellH;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const fontFamily =
      spec.fontStyle === 'editorial'
        ? '"Instrument Serif", "Bricolage Grotesque", Georgia, serif'
        : '"Bricolage Grotesque", "Switzer", system-ui, sans-serif';

    const fontSize = spec.lines.length === 1 ? 132 : 108;
    const lineHeight = fontSize * 1.08;
    const totalH = lineHeight * spec.lines.length;
    const startY = y0 + cellH * 0.5 - totalH * 0.5 + lineHeight * 0.5;

    spec.lines.forEach((line, lineIdx) => {
      const isAccent = spec.accentLine === lineIdx;
      ctx.font = `${isAccent ? '600' : '500'} ${fontSize}px ${fontFamily}`;
      ctx.fillStyle = isAccent ? spec.accentColor : spec.color;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.16)';
      ctx.shadowBlur = 14;
      ctx.fillText(line, x0 + cellW * 0.5, startY + lineIdx * lineHeight, cellW * 0.9);
    });

    ctx.restore();

    // Note: CanvasTexture flipY = true maps row 0 (top) to V = 1 - (row+1)/rows
    const vBottom = 1 - (row + 1) / rows;
    beats[spec.id] = {
      ...spec,
      uvOffset: new THREE.Vector2(col / cols, vBottom),
      uvScale: new THREE.Vector2(1 / cols, 1 / rows),
      aspect: cellW / cellH,
    };
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  return { texture, beats };
}
