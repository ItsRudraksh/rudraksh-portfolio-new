/// <reference types="vite/client" />
/// <reference types="vite-plugin-glsl/ext" />

import type { SkyMode } from './types/signalZero';

export interface SignalZeroDebugHandle {
  jumpToProgress: (p: number) => void;
  jumpToStage: (stageIndex: number) => void;
  inspectProject: (projectId: string | null) => void;
  setSpireOpen: (open: boolean) => void;
  setSkyMode: (mode: SkyMode | null) => void;
  triggerPavilionToy: (projectId: string) => void;
  getState: () => {
    progress: number;
    targetProgress: number;
    velocity: number;
    stageIndex: number;
    meltRatio: number;
    selectedProjectId: string | null;
    spireOpen: boolean;
    skyMode: SkyMode;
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
