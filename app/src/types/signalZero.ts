export type CursorMode =
  | 'default_reticle'
  | 'scroll_down'
  | 'wipe_frost'
  | 'grab_glass'
  | 'burn_ignite'
  | 'enter_portal'
  | 'inspect_building'
  | 'drag_pan';

export type SkyMode = 'dawn' | 'day' | 'golden' | 'twilight';

export interface ProjectOwner {
  name: string;
  headline: string;
  role: string;
  previousRole: string;
  education: string;
  location: string;
  openTo: string;
  email: string;
  github: string;
  linkedin: string;
  x: string;
  portfolio: string;
}

export interface FoundryExperienceItem {
  id: string;
  org: string;
  role: string;
  period: string;
  location: string;
  summary: string;
  highlights: string[];
  link?: string;
}

export interface NativeSystemSpotlight {
  id: string;
  name: string;
  stack: string[];
  summary: string;
}

export interface FoundryHallData {
  title: string;
  subtitle: string;
  experience: FoundryExperienceItem[];
  nativeSystemsSpotlight: NativeSystemSpotlight[];
}

export interface CitadelLandmarkProject {
  id: string;
  landmarkName: string;
  coordinates: [number, number, number];
  accentColor: string;
  name: string;
  version?: string;
  tagline: string;
  interactiveToy: string;
  stack: string[];
  githubUrl: string;
  liveUrl: string;
  highlights: string[];
}

export interface ProjectsDataset {
  owner: ProjectOwner;
  foundryHall: FoundryHallData;
  citadelLandmarks: CitadelLandmarkProject[];
}

export interface StageDescriptor {
  index: number;
  id: string;
  label: string;
  title: string;
  subtitle: string;
  cue?: string;
  range: [number, number];
  anchorProgress: number;
  defaultCursor: CursorMode;
}

export const SIGNAL_ZERO_STAGES: StageDescriptor[] = [
  {
    index: 0,
    id: 'frost-gate',
    label: 'Act I · Behind the Glass',
    title: 'Rudraksh Kapoor',
    subtitle: 'Software, interfaces, and 3D systems built to feel physical.',
    cue: 'Wipe the glass or scroll',
    range: [0.0, 0.16],
    anchorProgress: 0.02,
    defaultCursor: 'wipe_frost',
  },
  {
    index: 1,
    id: 'crimson-refraction',
    label: 'Act II · Through the Prism',
    title: 'Built past the surface.',
    subtitle:
      'From Rust desktop audio and 3D keyboards to real-time voice AI and audit dashboards.',
    range: [0.16, 0.33],
    anchorProgress: 0.24,
    defaultCursor: 'grab_glass',
  },
  {
    index: 2,
    id: 'blueprint-burn',
    label: 'Act III · The Drafting Bay',
    title: 'Six systems. Real constraints.',
    subtitle: 'Shipped code across Rust, TypeScript, Python, Java, and WebGL.',
    range: [0.33, 0.52],
    anchorProgress: 0.42,
    defaultCursor: 'burn_ignite',
  },
  {
    index: 3,
    id: 'portal-breach',
    label: 'Act IV · Into Daylight',
    title: 'Step onto the island.',
    subtitle: 'Every pavilion is a live project. The center spire holds the work log.',
    range: [0.52, 0.66],
    anchorProgress: 0.59,
    defaultCursor: 'enter_portal',
  },
  {
    index: 4,
    id: 'citadel-world',
    label: 'Act V · The Living Citadel',
    title: 'The Workshop Island',
    subtitle: 'Click any pavilion to inspect, tap the water, or enter the Spire.',
    range: [0.66, 0.88],
    anchorProgress: 0.78,
    defaultCursor: 'drag_pan',
  },
  {
    index: 5,
    id: 'open-frequency',
    label: 'Act VI · Golden Hour',
    title: "Let's build something concrete.",
    subtitle:
      'Currently at Sarv Bio Labs. Previously Waterr AI. Open to software, frontend, and creative engineering roles.',
    range: [0.88, 1.0],
    anchorProgress: 0.95,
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

export interface ScreenAnchorPoint {
  x: number;
  y: number;
  visible: boolean;
}

export type ActiveGatePrompt = 'gate1' | 'gate2' | 'gate3' | null;

export interface EngineTelemetry {
  progress: number;
  targetProgress: number;
  velocity: number;
  stageIndex: number;
  meltRatio: number;
  gate1Done: boolean;
  gate2Charge: number;
  gate2Broken: boolean;
  gate3Charge: number;
  activeGatePrompt: ActiveGatePrompt;
  fps: number;
  dpr: number;
  hoveredProjectId: string | null;
  selectedProjectId: string | null;
  spireOpen: boolean;
  skyMode: SkyMode;
  cursorMode: CursorMode;
  assetsReady: boolean;
  loadProgress: number;
  landmarkMarkers: LandmarkScreenMarker[];
  spireMarker: ScreenAnchorPoint;
  activePavilionAnchor: ScreenAnchorPoint;
}

export interface SignalZeroEngineAPI {
  jumpToProgress: (progress: number, instant?: boolean) => void;
  jumpToStage: (stageIndex: number, instant?: boolean) => void;
  selectProject: (projectId: string | null) => void;
  setSpireOpen: (open: boolean) => void;
  setSkyMode: (mode: SkyMode | null) => void;
  triggerPavilionToy: (projectId: string) => void;
  panCitadel: (dx: number, dy: number) => void;
  zoomCitadel: (delta: number) => void;
  resetCitadelView: () => void;
  setGateHold: (active: boolean) => void;
  setAudioEnabled: (enabled: boolean) => Promise<boolean>;
  isAudioEnabled: () => boolean;
  getTelemetry: () => EngineTelemetry;
  dispose: () => void;
}
