import { useCallback, useEffect, useRef, useState } from 'react';
import { SignalZeroHud } from '@/components/hud';
import type {
  EngineTelemetry,
  SignalZeroEngineAPI,
  SkyMode,
} from '@/types/signalZero';
import { createSignalZeroEngine } from '@/webgl/SignalZeroEngine';

const INITIAL_TELEMETRY: EngineTelemetry = {
  progress: 0,
  targetProgress: 0,
  velocity: 0,
  stageIndex: 0,
  meltRatio: 0,
  fps: 60,
  dpr: 1,
  hoveredProjectId: null,
  selectedProjectId: null,
  spireOpen: false,
  skyMode: 'twilight',
  cursorMode: 'wipe_frost',
  audioEnabled: false,
  metaShrineActive: false,
  vinyldeckFlipped: false,
  vinyldeckRpm: 33.33,
  vinyldeckScratching: false,
  cadenceDemoActive: false,
  kinemaSelectedFilm: null,
  voxaSpeaking: false,
  assetsReady: false,
  loadProgress: 0,
  landmarkMarkers: [],
  spireMarker: { x: 0, y: 0, visible: false },
  activePavilionAnchor: { x: 0, y: 0, visible: false },
};

export default function App() {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<SignalZeroEngineAPI | null>(null);

  const [telemetry, setTelemetry] = useState<EngineTelemetry>(INITIAL_TELEMETRY);
  const [audioEnabled, setAudioEnabled] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const engine = createSignalZeroEngine(host, (nextTelemetry) => {
      setTelemetry(nextTelemetry);
      setAudioEnabled(nextTelemetry.audioEnabled);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      if (engineRef.current === engine) {
        engineRef.current = null;
      }
    };
  }, []);

  const handleToggleAudio = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = await engine.setAudioEnabled(!engine.isAudioEnabled());
    setAudioEnabled(next);
  }, []);

  const handleJumpToStage = useCallback((stageIndex: number, instant = false) => {
    engineRef.current?.jumpToStage(stageIndex, instant);
  }, []);

  const handleJumpToProgress = useCallback((progress: number, instant = false) => {
    engineRef.current?.jumpToProgress(progress, instant);
  }, []);

  const handleSelectProject = useCallback((projectId: string | null) => {
    engineRef.current?.selectProject(projectId);
  }, []);

  const handleOpenSpire = useCallback((open: boolean) => {
    engineRef.current?.setSpireOpen?.(open);
  }, []);

  const handleOpenWorkAndResume = useCallback(() => {
    engineRef.current?.openWorkAndResume?.();
  }, []);

  const handleSetSkyMode = useCallback((mode: SkyMode | null) => {
    engineRef.current?.setSkyMode?.(mode);
  }, []);

  const handleTriggerToy = useCallback((projectId: string) => {
    engineRef.current?.triggerPavilionToy?.(projectId);
  }, []);

  const handleTriggerCadenceKey = useCallback((keyIndex?: number) => {
    engineRef.current?.triggerCadenceKey?.(keyIndex);
  }, []);

  const handleTriggerVoxaSpeak = useCallback((text: string) => {
    engineRef.current?.triggerVoxaSpeak?.(text);
  }, []);

  const handleStopVoxaSpeak = useCallback(() => {
    engineRef.current?.stopVoxaSpeak?.();
  }, []);

  const handleSetVoxaPulse = useCallback((amplitude: number, active: boolean) => {
    engineRef.current?.setVoxaPulse?.(amplitude, active);
  }, []);

  const handleSelectKinemaFilm = useCallback((filmId: string | null) => {
    engineRef.current?.selectKinemaFilm?.(filmId);
  }, []);

  const handleDismissMetaShrine = useCallback((openArchitectureInspector = false) => {
    engineRef.current?.dismissMetaShrine?.(openArchitectureInspector);
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#050a08] text-[#f4f8f5]">
      <div
        ref={hostRef}
        aria-label="Rudraksh Kapoor interactive 3D portfolio"
        className="fixed inset-0 z-0 h-full w-full"
      />
      <SignalZeroHud
        telemetry={telemetry}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
        onJumpToStage={handleJumpToStage}
        onJumpToProgress={handleJumpToProgress}
        onSelectProject={handleSelectProject}
        onOpenSpire={handleOpenSpire}
        onOpenWorkAndResume={handleOpenWorkAndResume}
        onSetSkyMode={handleSetSkyMode}
        onTriggerToy={handleTriggerToy}
        onTriggerCadenceKey={handleTriggerCadenceKey}
        onTriggerVoxaSpeak={handleTriggerVoxaSpeak}
        onStopVoxaSpeak={handleStopVoxaSpeak}
        onSetVoxaPulse={handleSetVoxaPulse}
        onSelectKinemaFilm={handleSelectKinemaFilm}
        onDismissMetaShrine={handleDismissMetaShrine}
      />
    </main>
  );
}
