'use client';

import { MotionConfig } from 'motion/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  SIGNAL_ZERO_STAGES,
  type EngineTelemetry,
  type SkyMode,
} from '@/types/signalZero';
import { CitadelJoystick } from './CitadelJoystick';
import { CitadelMarkers } from './CitadelMarkers';
import { DiegeticInspector } from './DiegeticInspector';
import { FoundryHallModal } from './FoundryHallModal';
import { HudTopBar } from './HudTopBar';
import { LoaderOverlay } from './LoaderOverlay';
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
  onSetSkyMode: (mode: SkyMode | null) => void;
  onTriggerToy: (projectId: string) => void;
  onPanCitadel: (dx: number, dy: number) => void;
  onZoomCitadel: (delta: number) => void;
  onResetCitadelView: () => void;
  onGateHold: (active: boolean) => void;
}

/**
 * V4 HUD (2 Clusters only):
 * 1) Razor-thin top bar (wordmark, progress ruler, mute toggle, Index / CV)
 * 2) Stage 5 CitadelJoystick + SkyDial (plus anchored spatial plaques on inspection)
 */
export function SignalZeroHud({
  telemetry,
  audioEnabled,
  onToggleAudio,
  onJumpToStage,
  onJumpToProgress,
  onSelectProject,
  onOpenSpire,
  onSetSkyMode,
  onTriggerToy,
  onPanCitadel,
  onZoomCitadel,
  onResetCitadelView,
  onGateHold,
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

  const showCitadelControls =
    telemetry.stageIndex === 4 &&
    !telemetry.spireOpen &&
    telemetry.selectedProjectId === null;

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={150}>
        <div
          data-signal-zero-hud="true"
          className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
        >
          <HudTopBar
            telemetry={telemetry}
            audioEnabled={audioEnabled}
            onToggleAudio={onToggleAudio}
            onJumpToStage={onJumpToStage}
            onToggleIndex={() => onOpenSpire(!telemetry.spireOpen)}
          />

          <SkyDial
            visible={
              telemetry.stageIndex >= 4 &&
              !telemetry.spireOpen &&
              telemetry.selectedProjectId === null
            }
            skyMode={telemetry.skyMode}
            onSetSkyMode={(mode) => onSetSkyMode(mode)}
          />

          {showCitadelControls && (
            <CitadelJoystick
              onPan={onPanCitadel}
              onZoom={onZoomCitadel}
              onResetView={onResetCitadelView}
            />
          )}

          <StageTitleOverlay
            stageIndex={telemetry.stageIndex}
            activeGatePrompt={telemetry.activeGatePrompt}
            gate2Charge={telemetry.gate2Charge}
            gate3Charge={telemetry.gate3Charge}
            selectedProjectId={telemetry.selectedProjectId}
            spireOpen={telemetry.spireOpen}
            onJumpToProgress={handleJumpToProgress}
            onGateHold={onGateHold}
          />

          <CitadelMarkers
            telemetry={telemetry}
            onSelectProject={onSelectProject}
            onOpenSpire={onOpenSpire}
          />

          <DiegeticInspector
            selectedProjectId={telemetry.selectedProjectId}
            spireOpen={telemetry.spireOpen}
            activePavilionAnchor={telemetry.activePavilionAnchor}
            onSelectProject={onSelectProject}
            onTriggerToy={onTriggerToy}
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
