import { useCallback, useEffect, useRef, useState } from 'react';
import { SignalZeroHud } from '@/components/hud';
import type {
  EngineBenchmarkResult,
  EngineTelemetry,
  GpuDiagnosticsSnapshot,
  ScreenNdcRect,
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
  xrayActive: false,
  xrayLocked: false,
  activeHandPose: 'GLASS_PRESS',
  handPoseOverride: null,
  stage6SignProgress: 0,
  stage6SignComplete: false,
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

  const handleEnterWithSound = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    const enabled =
      typeof engine.unlockAudioFromLoader === 'function'
        ? await engine.unlockAudioFromLoader(true)
        : await engine.setAudioEnabled(true);
    setAudioEnabled(enabled);
  }, []);

  const handleEnterMuted = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    const enabled =
      typeof engine.unlockAudioFromLoader === 'function'
        ? await engine.unlockAudioFromLoader(false)
        : await engine.setAudioEnabled(false);
    setAudioEnabled(enabled);
  }, []);

  const handleJumpToStage = useCallback((stageIndex: number, instant = false) => {
    window.dispatchEvent(new CustomEvent('signalzero:dismiss-loader'));
    engineRef.current?.jumpToStage(stageIndex, instant);
  }, []);

  const handleJumpToProgress = useCallback((progress: number, instant = false) => {
    window.dispatchEvent(new CustomEvent('signalzero:dismiss-loader'));
    engineRef.current?.jumpToProgress(progress, instant);
  }, []);

  const handleSelectProject = useCallback((projectId: string | null) => {
    engineRef.current?.selectProject(projectId);
  }, []);

  const handleOpenSpire = useCallback((open: boolean) => {
    engineRef.current?.setSpireOpen?.(open);
  }, []);

  const handleOpenWorkAndResume = useCallback(() => {
    window.dispatchEvent(new CustomEvent('signalzero:dismiss-loader'));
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

  const handleReplayFinaleSign = useCallback(() => {
    engineRef.current?.replayFinaleSign?.();
  }, []);

  const handleSetFinaleSignoffRect = useCallback((rect: ScreenNdcRect | null) => {
    engineRef.current?.setFinaleSignoffRect?.(rect);
  }, []);

  const handleToggleXray = useCallback((force?: boolean) => {
    return engineRef.current?.toggleXray?.(force) ?? false;
  }, []);

  const handleSetHandPoseOverride = useCallback((pose: string | null) => {
    engineRef.current?.setHandPoseOverride?.(pose);
  }, []);

  const handleRunBenchmark = useCallback(async (): Promise<EngineBenchmarkResult> => {
    const engine = engineRef.current;
    if (engine && typeof engine.runBenchmark === 'function') {
      return engine.runBenchmark();
    }
    const snap = engine?.getTelemetry();
    return {
      durationMs: 0,
      frames: 0,
      avgFps: snap?.fps ?? 60,
      onePercentLowFps: snap?.fps ?? 60,
      avgDrawCalls: 0,
      avgTriangles: 0,
      tier: (snap?.dpr ?? 1) > 1 ? 1 : 0,
      dpr: snap?.dpr ?? 1,
    };
  }, []);

  const handleGetGpuDiagnostics = useCallback((): GpuDiagnosticsSnapshot => {
    const engine = engineRef.current;
    if (engine && typeof engine.getGpuDiagnostics === 'function') {
      return engine.getGpuDiagnostics();
    }
    const snap = engine?.getTelemetry();
    return {
      fps: snap?.fps ?? 60,
      frameTimeMs: snap?.fps ? 1000 / Math.max(snap.fps, 1) : 16.6,
      frameTimesMs: [],
      drawCalls: 0,
      triangles: 0,
      dpr: snap?.dpr ?? 1,
      tier: (snap?.dpr ?? 1) > 1 ? 1 : 0,
      activeHandPose: snap?.activeHandPose ?? 'GLASS_PRESS',
      xrayLocked: Boolean(snap?.xrayLocked),
    };
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#060D0B] text-[#F3EFE6]">
      <div
        ref={hostRef}
        aria-label="Rudraksh Kapoor interactive 3D portfolio"
        className="fixed inset-0 z-0 h-full w-full"
      />
      <SignalZeroHud
        telemetry={telemetry}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
        onEnterWithSound={handleEnterWithSound}
        onEnterMuted={handleEnterMuted}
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
        onReplayFinaleSign={handleReplayFinaleSign}
        onSetFinaleSignoffRect={handleSetFinaleSignoffRect}
        onToggleXray={handleToggleXray}
        onSetHandPoseOverride={handleSetHandPoseOverride}
        onRunBenchmark={handleRunBenchmark}
        onGetGpuDiagnostics={handleGetGpuDiagnostics}
      />
    </main>
  );
}
