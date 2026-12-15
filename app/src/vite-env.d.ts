/// <reference types="vite/client" />
/// <reference types="vite-plugin-glsl/ext" />

import type {
  EngineBenchmarkResult,
  GpuDiagnosticsSnapshot,
  SkyMode,
} from './types/signalZero';

export interface SignalZeroDebugHandle {
  jumpToProgress: (p: number) => void;
  jumpToStage: (stageIndex: number) => void;
  inspectProject: (projectId: string | null) => void;
  setSpireOpen: (open: boolean) => void;
  openWorkAndResume: () => void;
  setSkyMode: (mode: SkyMode | null) => void;
  triggerPavilionToy: (projectId: string) => void;
  triggerCadenceKey: (keyIndex?: number) => void;
  triggerVoxaSpeak: (text: string) => void;
  selectKinemaFilm: (filmId: string | null) => void;
  dismissMetaShrine: (openArchitectureInspector?: boolean) => void;
  replayFinaleSign: () => void;
  toggleXray: (force?: boolean) => boolean;
  setHandPoseOverride: (pose: string | null) => void;
  runBenchmark: () => Promise<EngineBenchmarkResult>;
  getGpuDiagnostics: () => GpuDiagnosticsSnapshot;
  getState: () => {
    progress: number;
    targetProgress: number;
    velocity: number;
    stageIndex: number;
    meltRatio: number;
    selectedProjectId: string | null;
    spireOpen: boolean;
    skyMode: SkyMode;
    audioEnabled: boolean;
    metaShrineActive: boolean;
    vinyldeckFlipped: boolean;
    vinyldeckRpm: number;
    cadenceDemoActive: boolean;
    kinemaInSpace: boolean;
    kinemaSelectedFilmId: string | null;
    voxaSpeaking: boolean;
    xrayLocked: boolean;
    xrayActive: boolean;
    activeHandPose: string;
    stage6SignProgress: number;
    stage6SignComplete: boolean;
    drawCalls: number;
    triangles: number;
    fps: number;
    dpr: number;
    assetsReady: boolean;
  };
}

declare global {
  interface Window {
    __SIGNAL_ZERO__?: SignalZeroDebugHandle;
  }
}
