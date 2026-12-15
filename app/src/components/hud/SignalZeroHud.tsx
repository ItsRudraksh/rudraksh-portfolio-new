'use client';

import { MotionConfig } from 'motion/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  SIGNAL_ZERO_STAGES,
  type EngineTelemetry,
  type SkyMode,
} from '@/types/signalZero';
import { CitadelMarkers } from './CitadelMarkers';
import { CommandDock } from './CommandDock';
import { DiegeticInspector } from './DiegeticInspector';
import { FoundryHallModal } from './FoundryHallModal';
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
}

export function SignalZeroHud({
  telemetry,
  audioEnabled,
  onToggleAudio,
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
}: SignalZeroHudProps) {
  const handleJumpToProgress = (progress: number, instant?: boolean) => {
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
  };

  const handleOpenWorkAndResume = () => {
    if (onOpenWorkAndResume) {
      onOpenWorkAndResume();
      return;
    }
    if (typeof window !== 'undefined' && window.__SIGNAL_ZERO__?.openWorkAndResume) {
      window.__SIGNAL_ZERO__.openWorkAndResume();
      return;
    }
    onOpenSpire(true);
  };

  const handleDismissMetaShrine = (openArchitectureInspector = false) => {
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
  };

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
            onToggleAudio={onToggleAudio}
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
              onJumpToProgress={handleJumpToProgress}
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

          <ReticleCursor cursorMode={telemetry.cursorMode} />

          <LoaderOverlay
            assetsReady={telemetry.assetsReady}
            loadProgress={telemetry.loadProgress}
          />
        </div>
      </TooltipProvider>
    </MotionConfig>
  );
}

export default SignalZeroHud;
