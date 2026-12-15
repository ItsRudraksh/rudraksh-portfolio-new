import * as THREE from 'three';
import { AdaptiveQuality } from '../core/AdaptiveQuality';
import { AudioEngine } from '../core/AudioEngine';
import { VirtualScroll } from '../core/VirtualScroll';
import {
  SIGNAL_ZERO_STAGES,
  type ActiveGatePrompt,
  type CursorMode,
  type EngineTelemetry,
  type SignalZeroEngineAPI,
  type SkyMode,
} from '../types/signalZero';
import type { SignalZeroDebugHandle } from '../vite-env.d';
import { AssetVault } from './AssetVault';
import { PostCompositePass } from './PostCompositePass';
import { Stage1FrostGate } from './Stage1FrostGate';
import { Stage2CrimsonGlass } from './Stage2CrimsonGlass';
import { Stage3BlueprintBurn } from './Stage3BlueprintBurn';
import { Stage4PortalBreach } from './Stage4PortalBreach';
import { Stage5CitadelWorld } from './Stage5CitadelWorld';
import { WorldNarrativeText } from './TextPass';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface RenderSchedule {
  stageA: number;
  stageB: number;
  blend: number;
}

const TRANSITION_HALF = 0.012;
const STAGE_BOUNDARIES = [0.16, 0.33, 0.52, 0.66];

function computeStageIndex(progress: number): number {
  for (let i = 0; i < SIGNAL_ZERO_STAGES.length; i++) {
    const [min, max] = SIGNAL_ZERO_STAGES[i].range;
    if (progress >= min && (progress < max || i === SIGNAL_ZERO_STAGES.length - 1)) {
      return i;
    }
  }
  return 0;
}

interface NarrativeBeatWindow {
  id: string;
  start: number;
  end: number;
}

const NARRATIVE_WINDOWS: NarrativeBeatWindow[] = [
  { id: 'gate1-prompt', start: 0.0, end: 0.05 },
  { id: 'act1-believed', start: 0.05, end: 0.105 },
  { id: 'act1-flat-glass', start: 0.105, end: 0.16 },
  { id: 'act2-past-glass', start: 0.16, end: 0.245 },
  { id: 'act2-systems', start: 0.245, end: 0.33 },
  { id: 'act3-constraints', start: 0.33, end: 0.52 },
  { id: 'act4-name', start: 0.52, end: 0.59 },
  { id: 'act4-enter', start: 0.59, end: 0.66 },
];

function resolveNarrativeBeat(progress: number): { id: string | null; localProgress: number } {
  if (progress >= 0.66) return { id: null, localProgress: 0 };
  for (let i = 0; i < NARRATIVE_WINDOWS.length; i++) {
    const w = NARRATIVE_WINDOWS[i];
    if (progress >= w.start && progress < w.end) {
      const local = (progress - w.start) / Math.max(0.001, w.end - w.start);
      return { id: w.id, localProgress: Math.min(0.84, 0.28 + local * 0.72) };
    }
  }
  return { id: 'gate1-prompt', localProgress: 0.35 };
}

/**
 * Creates the single-canvas WebGL2 engine + Howler Foley audio controller for SIGNAL // ZERO V4.
 */
export function createSignalZeroEngine(
  container: HTMLElement,
  onTelemetry: (telemetry: EngineTelemetry) => void
): SignalZeroEngineAPI {
  const width = Math.max(container.clientWidth || window.innerWidth, 1);
  const height = Math.max(container.clientHeight || window.innerHeight, 1);

  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.touchAction = 'none';
  container.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    stencil: false,
    depth: true,
    powerPreference: 'high-performance',
  });

  const adaptiveQuality = new AdaptiveQuality();
  const initialDpr = adaptiveQuality.getDpr();
  renderer.setPixelRatio(initialDpr);
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const gl = renderer.getContext();
  const supportsHalfFloat =
    renderer.capabilities.isWebGL2 &&
    Boolean(
      gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
    );
  const rtType: THREE.TextureDataType = supportsHalfFloat
    ? THREE.HalfFloatType
    : THREE.UnsignedByteType;

  const fboW = Math.max(1, Math.floor(width * initialDpr));
  const fboH = Math.max(1, Math.floor(height * initialDpr));
  const stageRtOpts: THREE.RenderTargetOptions = {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: rtType,
    depthBuffer: true,
    stencilBuffer: false,
  };
  const stageFboA = new THREE.WebGLRenderTarget(fboW, fboH, stageRtOpts);
  const stageFboB = new THREE.WebGLRenderTarget(fboW, fboH, stageRtOpts);

  const virtualScroll = new VirtualScroll();
  const vault = new AssetVault();
  AudioEngine.init();
  // Start unmuted only after explicit unlock or toggle; default starts unmuted once interacted
  let audioEnabled = true;
  AudioEngine.setMuted(false);

  const stage1 = new Stage1FrostGate(rtType, fboW, fboH);
  const stage2 = new Stage2CrimsonGlass(rtType, fboW, fboH);
  const stage3 = new Stage3BlueprintBurn(renderer);
  const stage4 = new Stage4PortalBreach();
  const stage5 = new Stage5CitadelWorld();
  const compositePass = new PostCompositePass(renderer, width, height, initialDpr, rtType);

  const narrativeText = new WorldNarrativeText(6.0, initialDpr < 1.15);
  narrativeText.setAspectScale(width / Math.max(height, 1));
  const narrativePos = new THREE.Vector3(0, 0, -0.35);

  let disposed = false;
  let rafId = 0;
  let lastTimeMs = performance.now();
  let elapsed = 0;

  let currWidth = width;
  let currHeight = height;

  // Pointer & Gate state
  let pointerNdcX = 0;
  let pointerNdcY = 0;
  let pointerUvX = 0.5;
  let pointerUvY = 0.5;
  let prevPointerUvX = 0.5;
  let prevPointerUvY = 0.5;
  let pointerDown = false;
  let pointerMoved = false;
  let pointerDownClientX = 0;
  let pointerDownClientY = 0;
  let lastPointerEventMs = 0;
  let hasSeenPointer = false;
  let lastDragRippleMs = 0;
  let opticalPulseTimer = 0;
  let prevPrimaryStage = 0;

  let gate1Done = false;
  let whiteoutTimer = 0;
  let gate2Charge = 0;
  let gate2SubTriggered = false;
  let gate2Broken = false;
  let shardExplosion = 0;
  let gate3Charge = 0;
  let gate3Breached = false;
  let uiGateHoldActive = false;

  const schedule: RenderSchedule = { stageA: 0, stageB: 0, blend: 0 };

  const telemetry: EngineTelemetry = {
    progress: 0,
    targetProgress: 0,
    velocity: 0,
    stageIndex: 0,
    meltRatio: 0,
    gate1Done: false,
    gate2Charge: 0,
    gate2Broken: false,
    gate3Charge: 0,
    activeGatePrompt: 'gate1',
    fps: 60,
    dpr: initialDpr,
    hoveredProjectId: null,
    selectedProjectId: null,
    spireOpen: false,
    skyMode: 'day',
    cursorMode: 'wipe_frost',
    assetsReady: false,
    loadProgress: 0,
    landmarkMarkers: stage5.screenMarkers,
    spireMarker: stage5.spireMarker,
    activePavilionAnchor: stage5.activePavilionAnchor,
  };

  let lastEmitMs = 0;
  let lastEmittedStage = -1;
  let lastEmittedHover: string | null = null;
  let lastEmittedSelect: string | null = null;
  let lastEmittedSpire = false;
  let lastEmittedSky: SkyMode = 'day';
  let lastEmittedCursor: CursorMode | null = null;
  let lastEmittedReady = false;
  let lastEmittedLoad = -1;
  let lastEmittedGate: ActiveGatePrompt = 'gate1';

  const buildSnapshot = (): EngineTelemetry => ({
    ...telemetry,
    landmarkMarkers: stage5.screenMarkers.map((m) => ({ ...m })),
    spireMarker: { ...stage5.spireMarker },
    activePavilionAnchor: { ...stage5.activePavilionAnchor },
  });

  const emitTelemetry = (force = false) => {
    const now = performance.now();
    const discreteChanged =
      telemetry.stageIndex !== lastEmittedStage ||
      telemetry.hoveredProjectId !== lastEmittedHover ||
      telemetry.selectedProjectId !== lastEmittedSelect ||
      telemetry.spireOpen !== lastEmittedSpire ||
      telemetry.skyMode !== lastEmittedSky ||
      telemetry.cursorMode !== lastEmittedCursor ||
      telemetry.assetsReady !== lastEmittedReady ||
      telemetry.loadProgress !== lastEmittedLoad ||
      telemetry.activeGatePrompt !== lastEmittedGate;

    const minInterval = telemetry.progress >= 0.66 || telemetry.activeGatePrompt ? 24 : 45;
    if (!force && !discreteChanged && now - lastEmitMs < minInterval) return;

    lastEmitMs = now;
    lastEmittedStage = telemetry.stageIndex;
    lastEmittedHover = telemetry.hoveredProjectId;
    lastEmittedSelect = telemetry.selectedProjectId;
    lastEmittedSpire = telemetry.spireOpen;
    lastEmittedSky = telemetry.skyMode;
    lastEmittedCursor = telemetry.cursorMode;
    lastEmittedReady = telemetry.assetsReady;
    lastEmittedLoad = telemetry.loadProgress;
    lastEmittedGate = telemetry.activeGatePrompt;

    onTelemetry(buildSnapshot());
  };

  const applyResize = (nextW: number, nextH: number, nextDpr: number) => {
    currWidth = Math.max(1, Math.floor(nextW));
    currHeight = Math.max(1, Math.floor(nextH));
    const pixelW = Math.max(1, Math.floor(currWidth * nextDpr));
    const pixelH = Math.max(1, Math.floor(currHeight * nextDpr));

    renderer.setPixelRatio(nextDpr);
    renderer.setSize(currWidth, currHeight, false);

    stageFboA.setSize(pixelW, pixelH);
    stageFboB.setSize(pixelW, pixelH);

    stage1.resize(pixelW, pixelH);
    stage2.resize(pixelW, pixelH);
    stage3.resize(currWidth, currHeight, nextDpr);
    stage4.resize(currWidth, currHeight);
    stage5.resize(currWidth, currHeight);
    compositePass.resize(currWidth, currHeight, nextDpr);
    narrativeText.setAspectScale(currWidth / Math.max(currHeight, 1));
  };

  void Promise.all([
    vault.loadAll(renderer, (pct) => {
      if (disposed) return;
      telemetry.loadProgress = pct;
      emitTelemetry(true);
    }),
    stage5.preparePlate(renderer),
  ]).then(() => {
    if (disposed) return;
    stage1.attachAssets(vault);
    stage2.attachAssets(vault);
    stage3.attachAssets(vault);
    stage4.attachAssets(vault);
    stage5.attachAssets(vault);

    stage1.precompile(renderer);
    stage2.precompile(renderer);
    stage3.precompile(renderer);
    stage4.precompile(renderer);
    stage5.precompile(renderer);
    compositePass.precompile(renderer);

    telemetry.assetsReady = true;
    telemetry.loadProgress = 100;
    emitTelemetry(true);
  });

  const unlockAudioOnGesture = () => {
    if (audioEnabled) {
      AudioEngine.unlock();
      AudioEngine.setStageAmbient(telemetry.stageIndex);
    }
  };

  const updatePointerFromEvent = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const u = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    if (!hasSeenPointer) {
      hasSeenPointer = true;
      prevPointerUvX = u;
      prevPointerUvY = v;
    }

    pointerUvX = u;
    pointerUvY = v;
    pointerNdcX = u * 2 - 1;
    pointerNdcY = v * 2 - 1;
    pointerMoved = true;
    lastPointerEventMs = performance.now();
  };

  const onPointerMove = (e: PointerEvent) => {
    updatePointerFromEvent(e);

    const onCanvas = e.target === canvas || e.target === container;
    const isCitadel = virtualScroll.current >= 0.66 && onCanvas;
    const prevHover = stage5.hoveredProjectId;
    const prevHoverSpire = stage5.hoveredSpire;
    const nextHover = stage5.raycastHover(pointerNdcX, pointerNdcY, isCitadel);
    if ((nextHover && nextHover !== prevHover) || (stage5.hoveredSpire && !prevHoverSpire)) {
      AudioEngine.play('fx_ui_click', 1.15);
    }

    if (
      isCitadel &&
      pointerDown &&
      !stage5.spireOpen &&
      !nextHover &&
      !stage5.hoveredSpire &&
      e.target === canvas
    ) {
      const now = performance.now();
      if (now - lastDragRippleMs > 180) {
        if (stage5.triggerOceanRippleAt(pointerNdcX, pointerNdcY)) {
          lastDragRippleMs = now;
          AudioEngine.play('fx_ui_click', 0.72);
        }
      }
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    unlockAudioOnGesture();
    updatePointerFromEvent(e);
    if (e.target === canvas) {
      pointerDown = true;
      pointerDownClientX = e.clientX;
      pointerDownClientY = e.clientY;
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    const wasDownOnCanvas = pointerDown;
    pointerDown = false;
    updatePointerFromEvent(e);

    if (!wasDownOnCanvas || e.target !== canvas) return;
    const dragDist = Math.hypot(e.clientX - pointerDownClientX, e.clientY - pointerDownClientY);
    if (dragDist >= 7) return;

    if (virtualScroll.current >= 0.66) {
      const picked = stage5.pickTargetAt(pointerNdcX, pointerNdcY);
      if (picked?.type === 'spire') {
        api.setSpireOpen(!stage5.spireOpen);
        AudioEngine.play('fx_ui_confirm');
      } else if (picked?.type === 'project') {
        if (stage5.selectedProjectId === picked.id) {
          api.triggerPavilionToy(picked.id);
        } else {
          api.selectProject(picked.id);
          AudioEngine.play('fx_ui_confirm');
        }
      } else if (stage5.selectedProjectId !== null) {
        api.selectProject(null);
      } else if (stage5.spireOpen) {
        api.setSpireOpen(false);
      } else if (stage5.triggerOceanRippleAt(pointerNdcX, pointerNdcY)) {
        AudioEngine.play('fx_ui_click', 0.75);
      }
    }
  };

  const onWindowResize = () => {
    applyResize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
      adaptiveQuality.getDpr()
    );
  };

  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          onWindowResize();
        })
      : null;
  resizeObserver?.observe(container);

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('resize', onWindowResize);
  window.addEventListener('wheel', unlockAudioOnGesture, { passive: true, once: true });

  const resolveRenderSchedule = (t: number, out: RenderSchedule) => {
    for (let i = 0; i < STAGE_BOUNDARIES.length; i++) {
      const b = STAGE_BOUNDARIES[i];
      if (t >= b - TRANSITION_HALF && t <= b + TRANSITION_HALF) {
        out.stageA = i;
        out.stageB = i + 1;
        out.blend = smoothstep(b - TRANSITION_HALF, b + TRANSITION_HALF, t);
        return;
      }
    }

    let idx = 4;
    if (t < STAGE_BOUNDARIES[0]) idx = 0;
    else if (t < STAGE_BOUNDARIES[1]) idx = 1;
    else if (t < STAGE_BOUNDARIES[2]) idx = 2;
    else if (t < STAGE_BOUNDARIES[3]) idx = 3;
    out.stageA = idx;
    out.stageB = idx;
    out.blend = 0;
  };

  const renderStage = (
    stageId: number,
    target: THREE.WebGLRenderTarget,
    t: number,
    vel: number,
    dt: number,
    pointerActive: boolean,
    isPrimary: boolean
  ) => {
    const activeText = isPrimary ? narrativeText : undefined;
    switch (stageId) {
      case 0:
        stage1.render(
          renderer,
          target,
          t,
          elapsed,
          dt,
          pointerNdcX,
          pointerNdcY,
          pointerUvX,
          pointerUvY,
          prevPointerUvX,
          prevPointerUvY,
          pointerActive,
          pointerDown,
          activeText,
          t < 0.05
        );
        break;
      case 1:
        stage2.render(
          renderer,
          target,
          t,
          vel,
          elapsed,
          dt,
          pointerNdcX,
          pointerNdcY,
          gate2Charge,
          gate2Broken,
          shardExplosion,
          activeText
        );
        break;
      case 2:
        stage3.render(renderer, target, t, elapsed, dt, pointerNdcX, pointerNdcY, activeText);
        break;
      case 3:
        stage4.render(
          renderer,
          target,
          t,
          elapsed,
          pointerNdcX,
          pointerNdcY,
          gate3Charge,
          activeText
        );
        break;
      default:
        stage5.render(
          renderer,
          target,
          t,
          elapsed,
          dt,
          currWidth,
          currHeight,
          pointerNdcX,
          pointerNdcY,
          t >= 0.66
        );
        break;
    }
  };

  const tick = (nowMs: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);

    const rawDt = (nowMs - lastTimeMs) / 1000;
    lastTimeMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    elapsed += dt;

    if (adaptiveQuality.sample(dt, renderer)) {
      applyResize(currWidth, currHeight, adaptiveQuality.getDpr());
    }

    virtualScroll.update(dt);
    const t = virtualScroll.current;
    const vel = virtualScroll.velocity;

    // Stream 3 tiles/frame of the 2560x1440 Citadel plate during Stages 1-4
    if (t < 0.66) {
      stage5.tickTextureUpload(3);
    }

    // Earned Gate 1: Tracing frost past 45% triggers ice crack + 0.45s sunlit whiteout flash into Act I
    if (t < 0.05 && !gate1Done && stage1.meltRatio >= 0.45) {
      gate1Done = true;
      whiteoutTimer = 0.45;
      AudioEngine.play('fx_ice_crack');
      virtualScroll.jumpTo(0.068, false);
    } else if (t < 0.015 && stage1.meltRatio < 0.25) {
      gate1Done = false;
    }
    if (whiteoutTimer > 0) {
      whiteoutTimer = Math.max(0, whiteoutTimer - dt);
    }
    const whiteout = whiteoutTimer > 0 ? Math.sin((whiteoutTimer / 0.45) * Math.PI) : 0;

    // Earned Gate 2: Holding orb/button between 0.16..0.22 inverts daylight -> crimson + shatters splinters
    const inGate2Zone = t >= 0.16 && t < 0.22 && !gate2Broken;
    if (inGate2Zone && (pointerDown || uiGateHoldActive)) {
      if (!gate2SubTriggered && gate2Charge > 0.05) {
        gate2SubTriggered = true;
        AudioEngine.play('fx_sub_boom');
      }
      gate2Charge = Math.min(1, gate2Charge + dt * 1.25);
      if (gate2Charge >= 1) {
        gate2Broken = true;
        shardExplosion = 1.0;
        AudioEngine.play('fx_glass_shatter');
        virtualScroll.jumpTo(0.235, false);
      }
    } else if (!gate2Broken) {
      gate2Charge = Math.max(0, gate2Charge - dt * 1.6);
      if (gate2Charge <= 0.02) gate2SubTriggered = false;
      if (t >= 0.22 && t < 0.33) {
        gate2Broken = true;
        shardExplosion = 1.0;
        AudioEngine.play('fx_glass_shatter');
      }
    }
    if (t < 0.14) {
      gate2Broken = false;
      gate2Charge = 0;
      gate2SubTriggered = false;
    }
    if (shardExplosion > 0) {
      shardExplosion = Math.max(0, shardExplosion - dt * 1.15);
    }

    // Earned Gate 3: Holding concentric aperture in Stage 4 blasts through clouds onto Citadel
    const inGate3Zone = t >= 0.56 && t < 0.65 && !gate3Breached;
    if (inGate3Zone && (pointerDown || uiGateHoldActive)) {
      gate3Charge = Math.min(1, gate3Charge + dt * 1.25);
      if (gate3Charge >= 1) {
        gate3Breached = true;
        AudioEngine.play('fx_cinematic_hit');
        AudioEngine.play('fx_whoosh');
        virtualScroll.jumpTo(0.72, false);
      }
    } else if (!gate3Breached) {
      gate3Charge = Math.max(0, gate3Charge - dt * 1.5);
    }
    if (t < 0.5) {
      gate3Breached = false;
      gate3Charge = 0;
    }

    // Scrub 3D WebGL WorldNarrativeText across all 8 narrative beats
    const beatInfo = resolveNarrativeBeat(t);
    narrativePos.set(0, 0, -0.35);
    narrativeText.setBeat(beatInfo.id, beatInfo.localProgress, vel, narrativePos);

    const pointerActive = pointerMoved || pointerDown || nowMs - lastPointerEventMs < 60;
    resolveRenderSchedule(t, schedule);

    const primaryStage = schedule.blend > 0.5 ? schedule.stageB : schedule.stageA;
    if (primaryStage !== prevPrimaryStage) {
      prevPrimaryStage = primaryStage;
      opticalPulseTimer = 0.28;
      if (audioEnabled) {
        AudioEngine.setStageAmbient(primaryStage);
        if (primaryStage > 0) AudioEngine.play('fx_whoosh', 0.95);
      }
    }
    if (opticalPulseTimer > 0) {
      opticalPulseTimer = Math.max(0, opticalPulseTimer - dt);
    }

    let boundaryPulse = 0;
    for (let i = 0; i < STAGE_BOUNDARIES.length; i++) {
      const distB = (t - STAGE_BOUNDARIES[i]) / 0.014;
      const g = Math.exp(-distB * distB);
      if (g > boundaryPulse) boundaryPulse = g;
    }
    const timerPulse = opticalPulseTimer > 0 ? Math.sin((opticalPulseTimer / 0.28) * Math.PI) : 0;
    const opticalPulse = Math.min(1, Math.max(boundaryPulse * 0.85, timerPulse));

    const stageAIsPrimary = schedule.blend <= 0.5;
    renderStage(schedule.stageA, stageFboA, t, vel, dt, pointerActive, stageAIsPrimary);
    if (schedule.blend > 0.001 && schedule.stageB !== schedule.stageA) {
      renderStage(schedule.stageB, stageFboB, t, vel, dt, pointerActive, !stageAIsPrimary);
    }

    const baseExposure = t >= 0.52 && t <= 0.72 ? stage4.getExposure(t) : t > 0.72 ? 1.1 : 1.08;
    const exposure = baseExposure + opticalPulse * 0.12;
    const vignette = THREE.MathUtils.lerp(0.28, 0.12, smoothstep(0.62, 0.72, t));
    const warpCa =
      (t >= 0.52 && t <= 0.68
        ? Math.sin(((t - 0.52) / 0.16) * Math.PI) * (0.01 + Math.abs(vel) * 0.022)
        : Math.abs(vel) * 0.007) +
      opticalPulse * 0.026;

    compositePass.render(
      renderer,
      stageFboA.texture,
      stageFboB.texture,
      schedule.blend,
      dt,
      vignette,
      warpCa,
      exposure,
      opticalPulse,
      whiteout
    );

    const stageIdx = computeStageIndex(t);
    const hoveredId = stageIdx >= 4 ? stage5.hoveredProjectId : null;
    const hoveredSpire = stageIdx >= 4 && stage5.hoveredSpire;
    const cursorMode: CursorMode =
      stageIdx >= 4 && (hoveredId || hoveredSpire)
        ? 'inspect_building'
        : SIGNAL_ZERO_STAGES[stageIdx].defaultCursor;

    const activeGatePrompt: ActiveGatePrompt =
      t < 0.05 && !gate1Done
        ? 'gate1'
        : inGate2Zone
          ? 'gate2'
          : inGate3Zone
            ? 'gate3'
            : null;

    telemetry.progress = t;
    telemetry.targetProgress = virtualScroll.target;
    telemetry.velocity = vel;
    telemetry.stageIndex = stageIdx;
    telemetry.meltRatio = stage1.meltRatio;
    telemetry.gate1Done = gate1Done;
    telemetry.gate2Charge = gate2Charge;
    telemetry.gate2Broken = gate2Broken;
    telemetry.gate3Charge = gate3Charge;
    telemetry.activeGatePrompt = activeGatePrompt;
    telemetry.fps = adaptiveQuality.getFps();
    telemetry.dpr = adaptiveQuality.getDpr();
    telemetry.hoveredProjectId = hoveredId;
    telemetry.selectedProjectId = stage5.selectedProjectId;
    telemetry.spireOpen = stage5.spireOpen;
    telemetry.skyMode = stage5.currentSkyMode;
    telemetry.cursorMode = cursorMode;

    emitTelemetry();

    prevPointerUvX = pointerUvX;
    prevPointerUvY = pointerUvY;
    pointerMoved = false;
  };

  const api: SignalZeroEngineAPI = {
    jumpToProgress: (progress: number, instant = false) => {
      virtualScroll.jumpTo(progress, instant);
      if (progress >= 0.22) gate2Broken = true;
      if (progress >= 0.05) gate1Done = true;
      if (instant) {
        stage5.snapCameraNextFrame();
        telemetry.progress = virtualScroll.current;
        telemetry.targetProgress = virtualScroll.target;
        telemetry.stageIndex = computeStageIndex(virtualScroll.current);
        if (audioEnabled) {
          AudioEngine.setStageAmbient(telemetry.stageIndex);
        }
        emitTelemetry(true);
      }
    },
    jumpToStage: (stageIndex: number, instant = false) => {
      const clampedIdx = Math.max(0, Math.min(SIGNAL_ZERO_STAGES.length - 1, stageIndex));
      const targetProgress = SIGNAL_ZERO_STAGES[clampedIdx].anchorProgress;
      api.jumpToProgress(targetProgress, instant);
    },
    selectProject: (projectId: string | null) => {
      stage5.selectProject(projectId);
      telemetry.selectedProjectId = stage5.selectedProjectId;
      telemetry.spireOpen = stage5.spireOpen;
      AudioEngine.setMuffled(Boolean(projectId || stage5.spireOpen));
      emitTelemetry(true);
    },
    setSpireOpen: (open: boolean) => {
      stage5.setSpireOpen(open);
      telemetry.spireOpen = stage5.spireOpen;
      telemetry.selectedProjectId = stage5.selectedProjectId;
      AudioEngine.setMuffled(Boolean(open || stage5.selectedProjectId));
      emitTelemetry(true);
    },
    setSkyMode: (mode: SkyMode | null) => {
      stage5.setSkyMode(mode);
      if (mode !== null) {
        telemetry.skyMode = mode;
      }
      emitTelemetry(true);
    },
    triggerPavilionToy: (projectId: string) => {
      stage5.triggerPavilionToy(projectId);
      AudioEngine.play('fx_ui_confirm', 1.15);
    },
    panCitadel: (dx: number, dy: number) => {
      stage5.panBy(dx, dy);
    },
    zoomCitadel: (delta: number) => {
      stage5.zoomBy(delta);
    },
    resetCitadelView: () => {
      stage5.resetView();
      telemetry.selectedProjectId = null;
      telemetry.spireOpen = false;
      AudioEngine.setMuffled(false);
      emitTelemetry(true);
    },
    setGateHold: (active: boolean) => {
      if (active) unlockAudioOnGesture();
      uiGateHoldActive = active;
    },
    setAudioEnabled: async (enabled: boolean) => {
      audioEnabled = enabled;
      AudioEngine.setMuted(!enabled);
      if (enabled) {
        AudioEngine.unlock();
        AudioEngine.setStageAmbient(telemetry.stageIndex);
      }
      return !AudioEngine.isMuted();
    },
    isAudioEnabled: () => audioEnabled && !AudioEngine.isMuted(),
    getTelemetry: () => buildSnapshot(),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(rafId);

      resizeObserver?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onWindowResize);
      window.removeEventListener('wheel', unlockAudioOnGesture);

      if (window.__SIGNAL_ZERO__ === debugHandle) {
        delete window.__SIGNAL_ZERO__;
      }

      virtualScroll.dispose();
      narrativeText.dispose();
      stage1.dispose();
      stage2.dispose();
      stage3.dispose();
      stage4.dispose();
      stage5.dispose();
      compositePass.dispose();
      stageFboA.dispose();
      stageFboB.dispose();
      vault.dispose();
      renderer.dispose();

      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    },
  };

  const debugHandle: SignalZeroDebugHandle = {
    jumpToProgress: (p: number) => api.jumpToProgress(p, true),
    jumpToStage: (stageIndex: number) => api.jumpToStage(stageIndex, true),
    inspectProject: (projectId: string | null) => api.selectProject(projectId),
    setSpireOpen: (open: boolean) => api.setSpireOpen(open),
    setSkyMode: (mode: SkyMode | null) => api.setSkyMode(mode),
    triggerPavilionToy: (projectId: string) => api.triggerPavilionToy(projectId),
    getState: () => ({
      progress: telemetry.progress,
      targetProgress: telemetry.targetProgress,
      velocity: telemetry.velocity,
      stageIndex: telemetry.stageIndex,
      meltRatio: telemetry.meltRatio,
      selectedProjectId: telemetry.selectedProjectId,
      spireOpen: telemetry.spireOpen,
      skyMode: telemetry.skyMode,
      fps: telemetry.fps,
      dpr: telemetry.dpr,
      assetsReady: telemetry.assetsReady,
    }),
  };

  if (!window.__SIGNAL_ZERO__) {
    window.__SIGNAL_ZERO__ = debugHandle;
  }

  emitTelemetry(true);
  rafId = requestAnimationFrame(tick);

  return api;
}
