'use client';

import { useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  SIGNAL_ZERO_STAGES,
  type EngineBenchmarkResult,
  type EngineTelemetry,
  type GpuDiagnosticsSnapshot,
  type ScreenNdcRect,
  type SkyMode,
} from '@/types/signalZero';
import { CitadelMarkers } from './CitadelMarkers';
import { CommandDock } from './CommandDock';
import { DiegeticInspector } from './DiegeticInspector';
import { EngineTerminal } from './EngineTerminal';
import { FoundryHallModal } from './FoundryHallModal';
import { GpuTelemetryDrawer } from './GpuTelemetryDrawer';
import { HudTopBar } from './HudTopBar';
import { LoaderOverlay } from './LoaderOverlay';
import { MetaShrineOverlay } from './MetaShrineOverlay';
import { ReticleCursor } from './ReticleCursor';
import { SkyDial } from './SkyDial';
import { StageTitleOverlay } from './StageTitleOverlay';

export interface SignalZeroHudProps {
  telemetry: EngineTelemetry;
  audioEnabled: boolean;
  onToggleAudio: () => void | Promise<void>;
  onEnterWithSound?: () => void | Promise<void>;
  onEnterMuted?: () => void | Promise<void>;
  onJumpToStage: (stageIndex: number, instant?: boolean) => void;
  onJumpToProgress?: (progress: number, instant?: boolean) => void;
  onSelectProject: (projectId: string | null) => void;
  onOpenSpire: (open: boolean) => void;
  onOpenWorkAndResume?: () => void;
  onSetSkyMode: (mode: SkyMode | null) => void;
  onTriggerToy: (projectId: string) => void;
  onTriggerCadenceKey?: (keyIndex?: number) => void;
  onTriggerVoxaSpeak?: (text: string) => void;
  onStopVoxaSpeak?: () => void;
  onSetVoxaPulse?: (amplitude: number, active: boolean) => void;
  onSelectKinemaFilm?: (filmId: string | null) => void;
  onDismissMetaShrine?: (openArchitectureInspector?: boolean) => void;
  onReplayFinaleSign?: () => void;
  onSetFinaleSignoffRect?: (rect: ScreenNdcRect | null) => void;
  onToggleXray?: (force?: boolean) => boolean;
  onSetHandPoseOverride?: (pose: string | null) => void;
  onRunBenchmark?: () => Promise<EngineBenchmarkResult>;
  onGetGpuDiagnostics?: () => GpuDiagnosticsSnapshot;
}

export function SignalZeroHud({
  telemetry,
  audioEnabled,
  onToggleAudio,
  onEnterWithSound,
  onEnterMuted,
  onJumpToStage,
  onJumpToProgress,
  onSelectProject,
  onOpenSpire,
  onOpenWorkAndResume,
  onSetSkyMode,
  onTriggerToy,
  onTriggerCadenceKey,
  onTriggerVoxaSpeak,
  onStopVoxaSpeak,
  onSetVoxaPulse,
  onSelectKinemaFilm,
  onDismissMetaShrine,
  onReplayFinaleSign,
  onSetFinaleSignoffRect,
  onToggleXray,
  onSetHandPoseOverride,
  onRunBenchmark,
  onGetGpuDiagnostics,
}: SignalZeroHudProps) {
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [gpuDrawerOpen, setGpuDrawerOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isEditable = Boolean(
        target &&
          (tag === 'INPUT' ||
            tag === 'TEXTAREA' ||
            tag === 'SELECT' ||
            target.isContentEditable)
      );
      const insideTerminal = Boolean(
        target?.closest('[data-engine-terminal="true"]')
      );

      // Cmd+K / Ctrl+K toggles Engine Terminal
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (e.repeat) return;
        e.preventDefault();
        e.stopPropagation();
        if (!telemetry.assetsReady) return;
        window.dispatchEvent(new CustomEvent('signalzero:dismiss-loader'));
        setTerminalOpen((prev) => !prev);
        return;
      }

      // ` or ~ toggles Engine Terminal (ignore inside other text inputs)
      if (
        (e.key === '`' || e.key === '~') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        if (isEditable && !insideTerminal) return;
        if (e.repeat) return;
        e.preventDefault();
        e.stopPropagation();
        if (!telemetry.assetsReady) return;
        window.dispatchEvent(new CustomEvent('signalzero:dismiss-loader'));
        setTerminalOpen((prev) => !prev);
        return;
      }

      // Escape closes top-most terminal or GPU drawer before underlying panels
      if (e.key === 'Escape') {
        if (terminalOpen) {
          e.preventDefault();
          e.stopPropagation();
          setTerminalOpen(false);
          return;
        }
        if (gpuDrawerOpen) {
          e.preventDefault();
          e.stopPropagation();
          setGpuDrawerOpen(false);
          return;
        }
      }

      // Shift+D toggles Live GPU X-Ray Telemetry Drawer (when not typing)
      if (
        e.shiftKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'd'
      ) {
        if (isEditable || e.repeat) return;
        e.preventDefault();
        setGpuDrawerOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [gpuDrawerOpen, telemetry.assetsReady, terminalOpen]);

  const handleEnterWithSound = useCallback(async () => {
    if (onEnterWithSound) {
      await onEnterWithSound();
      return;
    }
    if (!audioEnabled) {
      await onToggleAudio();
    }
  }, [audioEnabled, onEnterWithSound, onToggleAudio]);

  const handleEnterMuted = useCallback(async () => {
    if (onEnterMuted) {
      await onEnterMuted();
      return;
    }
    if (audioEnabled) {
      await onToggleAudio();
    }
  }, [audioEnabled, onEnterMuted, onToggleAudio]);

  const handleJumpToProgress = useCallback(
    (progress: number, instant?: boolean) => {
      if (onJumpToProgress) {
        onJumpToProgress(progress, instant);
        return;
      }
      if (typeof window !== 'undefined' && window.__SIGNAL_ZERO__?.jumpToProgress) {
        window.__SIGNAL_ZERO__.jumpToProgress(progress);
        return;
      }
      const targetStage = SIGNAL_ZERO_STAGES.find(
        (stage) => progress >= stage.range[0] && progress <= stage.range[1]
      );
      onJumpToStage(targetStage?.index ?? 0, instant);
    },
    [onJumpToProgress, onJumpToStage]
  );

  const handleOpenWorkAndResume = useCallback(() => {
    if (onOpenWorkAndResume) {
      onOpenWorkAndResume();
      return;
    }
    if (typeof window !== 'undefined' && window.__SIGNAL_ZERO__?.openWorkAndResume) {
      window.__SIGNAL_ZERO__.openWorkAndResume();
      return;
    }
    onOpenSpire(true);
  }, [onOpenSpire, onOpenWorkAndResume]);

  const handleDismissMetaShrine = useCallback(
    (openArchitectureInspector = false) => {
      if (onDismissMetaShrine) {
        onDismissMetaShrine(openArchitectureInspector);
        return;
      }
      if (typeof window !== 'undefined' && window.__SIGNAL_ZERO__?.dismissMetaShrine) {
        window.__SIGNAL_ZERO__.dismissMetaShrine(openArchitectureInspector);
        return;
      }
      if (openArchitectureInspector) {
        onSelectProject('signal_zero');
      }
    },
    [onDismissMetaShrine, onSelectProject]
  );

  const handleReplayFinaleSign = useCallback(() => {
    if (onReplayFinaleSign) {
      onReplayFinaleSign();
      return;
    }
    window.__SIGNAL_ZERO__?.replayFinaleSign?.();
  }, [onReplayFinaleSign]);

  const handleToggleXray = useCallback(
    (force?: boolean) => {
      if (onToggleXray) {
        return onToggleXray(force);
      }
      return window.__SIGNAL_ZERO__?.toggleXray?.(force) ?? false;
    },
    [onToggleXray]
  );

  const handleSetHandPoseOverride = useCallback(
    (pose: string | null) => {
      if (onSetHandPoseOverride) {
        onSetHandPoseOverride(pose);
        return;
      }
      window.__SIGNAL_ZERO__?.setHandPoseOverride?.(pose);
    },
    [onSetHandPoseOverride]
  );

  const handleRunBenchmark = useCallback(async (): Promise<EngineBenchmarkResult> => {
    if (onRunBenchmark) {
      return onRunBenchmark();
    }
    if (typeof window !== 'undefined' && window.__SIGNAL_ZERO__?.runBenchmark) {
      return window.__SIGNAL_ZERO__.runBenchmark();
    }
    return {
      durationMs: 0,
      frames: 0,
      avgFps: telemetry.fps,
      onePercentLowFps: telemetry.fps,
      avgDrawCalls: 0,
      avgTriangles: 0,
      tier: telemetry.dpr > 1 ? 1 : 0,
      dpr: telemetry.dpr,
    };
  }, [onRunBenchmark, telemetry.dpr, telemetry.fps]);

  const handleGetGpuDiagnostics = useCallback((): GpuDiagnosticsSnapshot => {
    if (onGetGpuDiagnostics) {
      return onGetGpuDiagnostics();
    }
    if (typeof window !== 'undefined' && window.__SIGNAL_ZERO__?.getGpuDiagnostics) {
      return window.__SIGNAL_ZERO__.getGpuDiagnostics();
    }
    return {
      fps: telemetry.fps,
      frameTimeMs: telemetry.fps > 0 ? 1000 / telemetry.fps : 16.6,
      frameTimesMs: [],
      drawCalls: 0,
      triangles: 0,
      dpr: telemetry.dpr,
      tier: telemetry.dpr > 1 ? 1 : 0,
      activeHandPose: telemetry.activeHandPose ?? 'GLASS_PRESS',
      xrayLocked: Boolean(telemetry.xrayLocked),
    };
  }, [
    onGetGpuDiagnostics,
    telemetry.activeHandPose,
    telemetry.dpr,
    telemetry.fps,
    telemetry.xrayLocked,
  ]);

  const handleToggleTerminal = useCallback(() => {
    if (!telemetry.assetsReady) return;
    window.dispatchEvent(new CustomEvent('signalzero:dismiss-loader'));
    setTerminalOpen((prev) => !prev);
  }, [telemetry.assetsReady]);

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={150}>
        <div
          data-signal-zero-hud="true"
          className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
        >
          <HudTopBar
            telemetry={telemetry}
            skyMode={telemetry.skyMode}
            audioEnabled={audioEnabled}
            terminalOpen={terminalOpen}
            onToggleAudio={onToggleAudio}
            onToggleTerminal={handleToggleTerminal}
            onJumpToStage={onJumpToStage}
            onOpenWorkAndResume={handleOpenWorkAndResume}
          />

          <SkyDial
            visible={
              telemetry.stageIndex >= 4 &&
              !telemetry.spireOpen &&
              telemetry.selectedProjectId === null &&
              !telemetry.metaShrineActive
            }
            stageIndex={telemetry.stageIndex}
            skyMode={telemetry.skyMode}
            onSetSkyMode={(mode) => onSetSkyMode(mode)}
          />

          {!telemetry.metaShrineActive && (
            <StageTitleOverlay
              stageIndex={telemetry.stageIndex}
              progress={telemetry.progress}
              meltRatio={telemetry.meltRatio}
              selectedProjectId={telemetry.selectedProjectId}
              spireOpen={telemetry.spireOpen}
              skyMode={telemetry.skyMode}
              stage6SignComplete={telemetry.stage6SignComplete}
              onJumpToProgress={handleJumpToProgress}
              onReplayFinaleSign={handleReplayFinaleSign}
              onSetFinaleSignoffRect={onSetFinaleSignoffRect}
            />
          )}

          {!telemetry.metaShrineActive && (
            <CitadelMarkers
              telemetry={telemetry}
              onSelectProject={onSelectProject}
              onOpenSpire={onOpenSpire}
            />
          )}

          <CommandDock
            stageIndex={telemetry.stageIndex}
            hidden={
              telemetry.selectedProjectId !== null ||
              telemetry.spireOpen ||
              telemetry.metaShrineActive
            }
            onJumpToStage={onJumpToStage}
          />

          <MetaShrineOverlay
            active={telemetry.metaShrineActive}
            onDismiss={handleDismissMetaShrine}
          />

          <DiegeticInspector
            selectedProjectId={telemetry.selectedProjectId}
            spireOpen={telemetry.spireOpen}
            metaShrineActive={telemetry.metaShrineActive}
            activePavilionAnchor={telemetry.activePavilionAnchor}
            vinyldeckFlipped={telemetry.vinyldeckFlipped}
            vinyldeckRpm={telemetry.vinyldeckRpm}
            vinyldeckScratching={telemetry.vinyldeckScratching}
            cadenceDemoActive={telemetry.cadenceDemoActive}
            kinemaSelectedFilm={telemetry.kinemaSelectedFilm}
            voxaSpeaking={telemetry.voxaSpeaking}
            onSelectProject={onSelectProject}
            onTriggerToy={onTriggerToy}
            onTriggerCadenceKey={onTriggerCadenceKey}
            onTriggerVoxaSpeak={onTriggerVoxaSpeak}
            onStopVoxaSpeak={onStopVoxaSpeak}
            onSetVoxaPulse={onSetVoxaPulse}
            onSelectKinemaFilm={onSelectKinemaFilm}
          />

          <FoundryHallModal
            open={telemetry.spireOpen}
            onClose={() => onOpenSpire(false)}
          />

          <GpuTelemetryDrawer
            open={gpuDrawerOpen}
            onClose={() => setGpuDrawerOpen(false)}
            onGetGpuDiagnostics={handleGetGpuDiagnostics}
          />

          <EngineTerminal
            open={terminalOpen}
            stageIndex={telemetry.stageIndex}
            skyMode={telemetry.skyMode}
            xrayLocked={telemetry.xrayLocked}
            onClose={() => setTerminalOpen(false)}
            onToggleXray={handleToggleXray}
            onSetSkyMode={onSetSkyMode}
            onSetHandPoseOverride={handleSetHandPoseOverride}
            onJumpToProgress={handleJumpToProgress}
            onSelectProject={onSelectProject}
            onOpenSpire={onOpenSpire}
            onReplayFinaleSign={handleReplayFinaleSign}
            onRunBenchmark={handleRunBenchmark}
          />

          <ReticleCursor cursorMode={telemetry.cursorMode} />

          <LoaderOverlay
            assetsReady={telemetry.assetsReady}
            loadProgress={telemetry.loadProgress}
            onEnterWithSound={handleEnterWithSound}
            onEnterMuted={handleEnterMuted}
          />
        </div>
      </TooltipProvider>
    </MotionConfig>
  );
}

export default SignalZeroHud;
