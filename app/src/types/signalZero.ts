export type CursorMode =
  | 'default_reticle'
  | 'scroll_down'
  | 'wipe_frost'
  | 'grab_glass'
  | 'burn_ignite'
  | 'enter_portal'
  | 'inspect_building'
  | 'drag_pan';

export interface ProjectOwner {
  name: string;
  title: string;
  location: string;
  education: string;
  currentRole: string;
  email: string;
  github: string;
  portfolio: string;
  linkedin: string;
  x: string;
}

export interface CitadelLandmarkProject {
  id: string;
  landmarkName: string;
  coordinates: [number, number, number];
  accentColor: string;
  name: string;
  tagline: string;
  stack: string[];
  githubUrl: string;
  liveUrl: string;
  highlights: string[];
}

export interface ProjectsDataset {
  owner: ProjectOwner;
  citadelLandmarks: CitadelLandmarkProject[];
}

export interface StageDescriptor {
  index: number;
  id: string;
  label: string;
  title: string;
  subtitle: string;
  range: [number, number];
  anchorProgress: number;
  defaultCursor: CursorMode;
}

export const SIGNAL_ZERO_STAGES: StageDescriptor[] = [
  {
    index: 0,
    id: 'frost-gate',
    label: '01 // FROST',
    title: 'SIGNAL // ZERO',
    subtitle: 'WIPE THE FROST TO ENTER',
    range: [0.0, 0.16],
    anchorProgress: 0.02,
    defaultCursor: 'wipe_frost',
  },
  {
    index: 1,
    id: 'crimson-refraction',
    label: '02 // OPTICS',
    title: 'EVERY PIXEL IS AN INSTRUMENT',
    subtitle: 'RUDRAKSH KAPOOR — SYSTEMS & WEBGL',
    range: [0.16, 0.36],
    anchorProgress: 0.25,
    defaultCursor: 'grab_glass',
  },
  {
    index: 2,
    id: 'blueprint-burn',
    label: '03 // IGNITE',
    title: 'BURN THE BOILERPLATE',
    subtitle: 'REAL ENGINEERING UNDER CINEMATIC GLASS',
    range: [0.36, 0.56],
    anchorProgress: 0.48,
    defaultCursor: 'burn_ignite',
  },
  {
    index: 3,
    id: 'portal-breach',
    label: '04 // BREACH',
    title: 'BREACH THE SURFACE',
    subtitle: "ENTERING THE ARCHITECT'S CITADEL",
    range: [0.56, 0.72],
    anchorProgress: 0.64,
    defaultCursor: 'enter_portal',
  },
  {
    index: 4,
    id: 'citadel-world',
    label: '05 // CITADEL',
    title: 'THE CITADEL',
    subtitle: 'CLICK ANY LANDMARK TO INSPECT',
    range: [0.72, 0.92],
    anchorProgress: 0.84,
    defaultCursor: 'drag_pan',
  },
  {
    index: 5,
    id: 'open-frequency',
    label: '06 // SIGNAL',
    title: 'OPEN FREQUENCY',
    subtitle: 'AMBALA, IN — AVAILABLE WORLDWIDE',
    range: [0.92, 1.0],
    anchorProgress: 0.98,
    defaultCursor: 'default_reticle',
  },
];

export interface LandmarkScreenMarker {
  id: string;
  name: string;
  landmarkName: string;
  accentColor: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface EngineTelemetry {
  progress: number;
  targetProgress: number;
  velocity: number;
  stageIndex: number;
  meltRatio: number;
  fps: number;
  dpr: number;
  hoveredProjectId: string | null;
  selectedProjectId: string | null;
  cursorMode: CursorMode;
  assetsReady: boolean;
  loadProgress: number;
  landmarkMarkers: LandmarkScreenMarker[];
}

export interface SignalZeroEngineAPI {
  jumpToProgress: (progress: number, instant?: boolean) => void;
  jumpToStage: (stageIndex: number, instant?: boolean) => void;
  selectProject: (projectId: string | null) => void;
  setAudioEnabled: (enabled: boolean) => Promise<boolean>;
  isAudioEnabled: () => boolean;
  getTelemetry: () => EngineTelemetry;
  dispose: () => void;
}
