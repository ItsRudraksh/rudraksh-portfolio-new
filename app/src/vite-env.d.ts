/// <reference types="vite/client" />
/// <reference types="vite-plugin-glsl/ext" />

import type { SkyMode } from './types/signalZero';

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
