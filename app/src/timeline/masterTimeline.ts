export type HandPoseId =
  | 'GLASS_PRESS'
  | 'REACHING'
  | 'CLENCH_FIST'
  | 'WEIGHTLESS_FALL'
  | 'OPEN_PALM_UP'
  | 'TUNNEL_REACH'
  | 'PART_AND_RELEASE'
  | 'GRIP_RIM'
  | 'TYPING_PRESS'
  | 'HAND_SLAM'
  | 'SCOOP_LAUNCH'
  | 'MIDDLE_FINGER'
  | 'SIGN_INDEX';

export type CopyAnchorZone =
  | 'top-left'
  | 'bottom-right'
  | 'left-mid'
  | 'right-mid'
  | 'top-center'
  | 'bottom-center';

export interface AnchorCopyLine {
  zone: CopyAnchorZone;
  eyebrow?: string;
  text: string;
  /** Optional italic serif emphasis word at the end of `text` */
  italicWord?: string;
  sub?: string;
  /** Scroll range [in, out] where this line is visible */
  range: [number, number];
}

export interface TimelineBeat {
  id: string;
  stageIndex: number;
  label: string;
  range: [number, number];
  /** Relative scroll distance weight (higher = slower, weightier scroll) */
  paceWeight: number;
  handPoseStart: HandPoseId;
  handPoseEnd: HandPoseId;
  cameraAxis: 'locked-z' | 'forward-z' | 'downward-y' | 'orbit';
  accentHex: string;
}

/**
 * Single master timeline controlling stage boundaries, variable vh pacing,
 * 17-bone hand pose arcs, and asymmetrical corner-anchored editorial copy.
 */
export const STAGE_BOUNDARIES = [0.16, 0.36, 0.54, 0.68] as const;

export const MASTER_BEATS: TimelineBeat[] = [
  {
    id: 'frost-threshold',
    stageIndex: 0,
    label: '01 · Frost Threshold',
    range: [0.0, 0.08],
    paceWeight: 0.72,
    handPoseStart: 'GLASS_PRESS',
    handPoseEnd: 'GLASS_PRESS',
    cameraAxis: 'locked-z',
    accentHex: '#1FB885',
  },
  {
    id: 'the-reach',
    stageIndex: 0,
    label: '02 · The Reach',
    range: [0.08, 0.16],
    paceWeight: 0.95,
    handPoseStart: 'REACHING',
    handPoseEnd: 'CLENCH_FIST',
    cameraAxis: 'forward-z',
    accentHex: '#1FB885',
  },
  {
    id: 'the-fracture',
    stageIndex: 1,
    label: '03 · The Fracture',
    range: [0.16, 0.36],
    paceWeight: 1.28,
    handPoseStart: 'CLENCH_FIST',
    handPoseEnd: 'WEIGHTLESS_FALL',
    cameraAxis: 'downward-y',
    accentHex: '#E04868',
  },
  {
    id: 'the-forge',
    stageIndex: 2,
    label: '04 · The Forge',
    range: [0.36, 0.54],
    paceWeight: 1.32,
    handPoseStart: 'OPEN_PALM_UP',
    handPoseEnd: 'OPEN_PALM_UP',
    cameraAxis: 'forward-z',
    accentHex: '#E8832A',
  },
  {
    id: 'signal-tunnel',
    stageIndex: 3,
    label: '05 · Signal Tunnel',
    range: [0.54, 0.68],
    paceWeight: 0.85,
    handPoseStart: 'TUNNEL_REACH',
    handPoseEnd: 'PART_AND_RELEASE',
    cameraAxis: 'forward-z',
    accentHex: '#1FB885',
  },
  {
    id: 'living-citadel',
    stageIndex: 4,
    label: '06 · Living Citadel',
    range: [0.68, 0.88],
    paceWeight: 1.0,
    handPoseStart: 'PART_AND_RELEASE',
    handPoseEnd: 'PART_AND_RELEASE',
    cameraAxis: 'orbit',
    accentHex: '#0E7C7B',
  },
  {
    id: 'golden-hour',
    stageIndex: 5,
    label: '07 · Open Frequency',
    range: [0.88, 1.0],
    paceWeight: 0.9,
    handPoseStart: 'PART_AND_RELEASE',
    handPoseEnd: 'PART_AND_RELEASE',
    cameraAxis: 'orbit',
    accentHex: '#1FB885',
  },
];

/**
 * Asymmetrical anchor-frame copy pinned to corners around the center 3D hand
 * so typography and sculptural hand compose one poster frame without colliding.
 */
export const ANCHOR_COPY_LINES: AnchorCopyLine[] = [
  // Beat 01: Frost Threshold
  {
    zone: 'bottom-center',
    eyebrow: 'SIGNAL // ZERO',
    text: 'Trace to clear the',
    italicWord: 'noise.',
    sub: 'Move across the frost or scroll forward',
    range: [0.0, 0.064],
  },
  // Beat 02: The Reach
  {
    zone: 'top-left',
    eyebrow: '01 · THE PREMISE',
    text: 'Most software stops',
    range: [0.068, 0.172],
  },
  {
    zone: 'bottom-right',
    text: 'at the',
    italicWord: 'demo.',
    sub: 'Rudraksh Kapoor · Full-Stack & 3D Systems',
    range: [0.078, 0.174],
  },
  // Beat 03: The Fracture (Crimson Void)
  {
    zone: 'left-mid',
    eyebrow: '02 · THE FRACTURE',
    text: 'Latency breaks',
    italicWord: 'trust.',
    sub: 'Voice AI · 25% faster pipelines · Waterr AI',
    range: [0.178, 0.275],
  },
  {
    zone: 'right-mid',
    eyebrow: 'NATIVE PRECISION',
    text: 'Rust desktops.',
    italicWord: 'Zero bloat.',
    sub: 'Tauri · WebGL2 · Real-time audio engines',
    range: [0.255, 0.355],
  },
  // Beat 04: The Forge (Blueprint Burn)
  {
    zone: 'top-left',
    eyebrow: '03 · THE FORGE',
    text: 'Strip away the',
    italicWord: 'guesswork.',
    range: [0.368, 0.535],
  },
  {
    zone: 'bottom-right',
    text: 'Production ERPs &',
    italicWord: 'audits.',
    sub: 'Sarv Bio Labs · PostgreSQL · jOOQ · React',
    range: [0.39, 0.538],
  },
  // Beat 05: Signal Tunnel
  {
    zone: 'top-center',
    eyebrow: '04 · BREACH',
    text: 'Rudraksh',
    italicWord: 'Kapoor',
    range: [0.545, 0.672],
  },
  {
    zone: 'bottom-center',
    text: 'Six shipped systems.',
    italicWord: 'Step inside.',
    sub: 'Scroll through the aperture into daylight',
    range: [0.56, 0.675],
  },
  // Beat 06: Cloud Descent -> Citadel Arrival (fades out once orbit unlocks)
  {
    zone: 'top-left',
    eyebrow: '05 · THE LIVING CITADEL',
    text: 'Workshop',
    italicWord: 'Island.',
    sub: 'Click any 3D pavilion to inspect · Tap the Spire for career log',
    range: [0.685, 0.785],
  },
];

export function getBeatAtProgress(t: number): TimelineBeat {
  const clamped = Math.max(0, Math.min(1, t));
  for (let i = 0; i < MASTER_BEATS.length; i++) {
    const b = MASTER_BEATS[i];
    if (clamped >= b.range[0] && (clamped < b.range[1] || i === MASTER_BEATS.length - 1)) {
      return b;
    }
  }
  return MASTER_BEATS[0];
}

/**
 * Variable scroll pacing multiplier: heavier stages (Fracture, Forge) scroll
 * slightly slower per wheel notch so emotional tension lingers; gates move briskly.
 */
export function getScrollPaceMultiplier(t: number): number {
  const beat = getBeatAtProgress(t);
  return 1 / Math.max(0.5, beat.paceWeight);
}
