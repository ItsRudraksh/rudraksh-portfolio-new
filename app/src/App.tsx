import { useCallback, useEffect, useRef, useState } from 'react';
import { SignalZeroHud } from '@/components/hud';
import type { EngineTelemetry, SignalZeroEngineAPI } from '@/types/signalZero';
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
  cursorMode: 'wipe_frost',
  assetsReady: false,
  loadProgress: 0,
  landmarkMarkers: [],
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

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#050a08] text-[#f4f8f5]">
      <div
        ref={hostRef}
        aria-label="SIGNAL ZERO interactive 3D canvas"
        className="fixed inset-0 z-0 h-full w-full"
      />
      <SignalZeroHud
        telemetry={telemetry}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
        onJumpToStage={handleJumpToStage}
        onJumpToProgress={handleJumpToProgress}
        onSelectProject={handleSelectProject}
      />
    </main>
  );
}
