/// <reference types="vite/client" />
/// <reference types="vite-plugin-glsl/ext" />

export interface SignalZeroDebugHandle {
  jumpToProgress: (p: number) => void;
  jumpToStage: (stageIndex: number) => void;
  inspectProject: (projectId: string | null) => void;
  getState: () => {
    progress: number;
    targetProgress: number;
    velocity: number;
    stageIndex: number;
    meltRatio: number;
    selectedProjectId: string | null;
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
