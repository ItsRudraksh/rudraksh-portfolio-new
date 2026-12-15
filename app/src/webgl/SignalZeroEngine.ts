import * as THREE from 'three';
import { AdaptiveQuality } from '../core/AdaptiveQuality';
import { AudioEngine } from '../core/AudioEngine';
import { VirtualScroll } from '../core/VirtualScroll';
import {
  SIGNAL_ZERO_STAGES,
  type CursorMode,
  type EngineTelemetry,
  type SignalZeroEngineAPI,
} from '../types/signalZero';
import type { SignalZeroDebugHandle } from '../vite-env.d';
import { AssetVault } from './AssetVault';
import { PostCompositePass } from './PostCompositePass';
import { Stage1FrostGate } from './Stage1FrostGate';
import { Stage2CrimsonGlass } from './Stage2CrimsonGlass';
import { Stage3BlueprintBurn } from './Stage3BlueprintBurn';
import { Stage4PortalBreach } from './Stage4PortalBreach';
import { Stage5CitadelWorld } from './Stage5CitadelWorld';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface RenderSchedule {
  stageA: number;
  stageB: number;
  blend: number;
}

const TRANSITION_HALF = 0.028;
const STAGE_BOUNDARIES = [0.16, 0.36, 0.56, 0.72];

function computeStageIndex(progress: number): number {
  for (let i = 0; i < SIGNAL_ZERO_STAGES.length; i++) {
    const [min, max] = SIGNAL_ZERO_STAGES[i].range;
    if (progress >= min && (progress < max || i === SIGNAL_ZERO_STAGES.length - 1)) {
      return i;
    }
  }
  return 0;
}

/**
 * Creates the single-canvas WebGL2 engine + procedural Web Audio controller for SIGNAL // ZERO.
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

  // Detect float render target support cleanly on WebGL2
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
  const audio = new AudioEngine();
  const vault = new AssetVault();

  const stage1 = new Stage1FrostGate(rtType, fboW, fboH);
  const stage2 = new Stage2CrimsonGlass(rtType, fboW, fboH);
  const stage3 = new Stage3BlueprintBurn(renderer);
  const stage4 = new Stage4PortalBreach();
  const stage5 = new Stage5CitadelWorld();
  const compositePass = new PostCompositePass(renderer, width, height, initialDpr, rtType);

  let disposed = false;
  let rafId = 0;
  let lastTimeMs = performance.now();
  let elapsed = 0;

  let currWidth = width;
  let currHeight = height;

  // Pointer tracking state (zero allocations per frame)
  let pointerNdcX = 0;
  let pointerNdcY = 0;
  let pointerUvX = 0.5;
  let pointerUvY = 0.5;
  let prevPointerUvX = 0.5;
  let prevPointerUvY = 0.5;
  let pointerDown = false;
  let pointerMoved = false;
  let pointerSpeed = 0;
  let pointerDownClientX = 0;
  let pointerDownClientY = 0;
  let lastPointerEventMs = 0;
  let hasSeenPointer = false;

  const schedule: RenderSchedule = { stageA: 0, stageB: 0, blend: 0 };

  // Pre-allocated internal telemetry state
  const telemetry: EngineTelemetry = {
    progress: 0,
    targetProgress: 0,
    velocity: 0,
    stageIndex: 0,
    meltRatio: 0,
    fps: 60,
    dpr: initialDpr,
    hoveredProjectId: null,
    selectedProjectId: null,
    cursorMode: 'wipe_frost',
    assetsReady: false,
    loadProgress: 0,
    landmarkMarkers: stage5.screenMarkers,
  };

  let lastEmitMs = 0;
  let lastEmittedStage = -1;
  let lastEmittedHover: string | null = null;
  let lastEmittedSelect: string | null = null;
  let lastEmittedCursor: CursorMode | null = null;
  let lastEmittedReady = false;
  let lastEmittedLoad = -1;

  const buildSnapshot = (): EngineTelemetry => ({
    ...telemetry,
    landmarkMarkers: stage5.screenMarkers.map((m) => ({ ...m })),
  });

  const emitTelemetry = (force = false) => {
    const now = performance.now();
    const discreteChanged =
      telemetry.stageIndex !== lastEmittedStage ||
      telemetry.hoveredProjectId !== lastEmittedHover ||
      telemetry.selectedProjectId !== lastEmittedSelect ||
      telemetry.cursorMode !== lastEmittedCursor ||
      telemetry.assetsReady !== lastEmittedReady ||
      telemetry.loadProgress !== lastEmittedLoad;

    const minInterval = telemetry.progress >= 0.7 ? 16 : 45;
    if (!force && !discreteChanged && now - lastEmitMs < minInterval) return;

    lastEmitMs = now;
    lastEmittedStage = telemetry.stageIndex;
    lastEmittedHover = telemetry.hoveredProjectId;
    lastEmittedSelect = telemetry.selectedProjectId;
    lastEmittedCursor = telemetry.cursorMode;
    lastEmittedReady = telemetry.assetsReady;
    lastEmittedLoad = telemetry.loadProgress;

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
  };

  // Trigger async asset loading + GPU pre-upload + shader precompile
  void vault
    .loadAll(renderer, (pct) => {
      if (disposed) return;
      telemetry.loadProgress = pct;
      emitTelemetry(true);
    })
    .then(() => {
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
    const speed = Math.min(1, Math.hypot(u - pointerUvX, v - pointerUvY) * 18);

    pointerUvX = u;
    pointerUvY = v;
    pointerNdcX = u * 2 - 1;
    pointerNdcY = v * 2 - 1;
    pointerMoved = true;
    pointerSpeed = Math.max(pointerSpeed, speed);
    lastPointerEventMs = performance.now();
  };

  const onPointerMove = (e: PointerEvent) => {
    updatePointerFromEvent(e);

    const onCanvas = e.target === canvas || e.target === container;
    const isCitadel = virtualScroll.current >= 0.7 && onCanvas;
    const prevHover = stage5.hoveredProjectId;
    const nextHover = stage5.raycastHover(pointerNdcX, pointerNdcY, isCitadel);
    if (nextHover && nextHover !== prevHover) {
      audio.playHoverChime();
    }
  };

  const onPointerDown = (e: PointerEvent) => {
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

    if (virtualScroll.current >= 0.7) {
      const picked = stage5.pickAt(pointerNdcX, pointerNdcY);
      if (picked) {
        api.selectProject(picked);
        audio.playClickChime();
      } else if (stage5.selectedProjectId !== null) {
        api.selectProject(null);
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
    pointerActive: boolean
  ) => {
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
          pointerDown
        );
        break;
      case 1:
        stage2.render(renderer, target, t, vel, elapsed, dt, pointerNdcX, pointerNdcY);
        break;
      case 2:
        stage3.render(renderer, target, t, elapsed, dt, pointerNdcX, pointerNdcY);
        break;
      case 3:
        stage4.render(renderer, target, t, elapsed, pointerNdcX, pointerNdcY);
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
          t >= 0.7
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

    const pointerActive = pointerMoved || pointerDown || nowMs - lastPointerEventMs < 60;
    resolveRenderSchedule(t, schedule);

    renderStage(schedule.stageA, stageFboA, t, vel, dt, pointerActive);
    if (schedule.blend > 0.001 && schedule.stageB !== schedule.stageA) {
      renderStage(schedule.stageB, stageFboB, t, vel, dt, pointerActive);
    }

    // Controlled warm-daylight exposure ramp in Stage 4 into Stage 5 (scaled in HDR composite)
    const exposure = t >= 0.56 && t <= 0.78 ? stage4.getExposure(t) : t > 0.78 ? 1.1 : 1.08;

    const vignette = THREE.MathUtils.lerp(0.36, 0.14, smoothstep(0.68, 0.78, t));
    const warpCa =
      t >= 0.56 && t <= 0.74
        ? Math.sin(((t - 0.56) / 0.18) * Math.PI) * (0.012 + Math.abs(vel) * 0.025)
        : Math.abs(vel) * 0.008;

    compositePass.render(
      renderer,
      stageFboA.texture,
      stageFboB.texture,
      schedule.blend,
      dt,
      vignette,
      warpCa,
      exposure
    );

    const stageIdx = computeStageIndex(t);
    const hoveredId = stageIdx >= 4 ? stage5.hoveredProjectId : null;
    const cursorMode: CursorMode =
      stageIdx >= 4 && hoveredId ? 'inspect_building' : SIGNAL_ZERO_STAGES[stageIdx].defaultCursor;

    telemetry.progress = t;
    telemetry.targetProgress = virtualScroll.target;
    telemetry.velocity = vel;
    telemetry.stageIndex = stageIdx;
    telemetry.meltRatio = stage1.meltRatio;
    telemetry.fps = adaptiveQuality.getFps();
    telemetry.dpr = adaptiveQuality.getDpr();
    telemetry.hoveredProjectId = hoveredId;
    telemetry.selectedProjectId = stage5.selectedProjectId;
    telemetry.cursorMode = cursorMode;

    audio.update(t, vel, pointerSpeed, stage3.currentBurnProgress);
    emitTelemetry();

    prevPointerUvX = pointerUvX;
    prevPointerUvY = pointerUvY;
    pointerMoved = false;
    pointerSpeed *= 0.86;
  };

  const api: SignalZeroEngineAPI = {
    jumpToProgress: (progress: number, instant = false) => {
      virtualScroll.jumpTo(progress, instant);
      if (instant) {
        stage5.snapCameraNextFrame();
        telemetry.progress = virtualScroll.current;
        telemetry.targetProgress = virtualScroll.target;
        telemetry.stageIndex = computeStageIndex(virtualScroll.current);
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
      telemetry.selectedProjectId = projectId;
      emitTelemetry(true);
    },
    setAudioEnabled: (enabled: boolean) => audio.setAudioEnabled(enabled),
    isAudioEnabled: () => audio.isAudioEnabled(),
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

      if (window.__SIGNAL_ZERO__ === debugHandle) {
        delete window.__SIGNAL_ZERO__;
      }

      virtualScroll.dispose();
      audio.dispose();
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
    getState: () => ({
      progress: telemetry.progress,
      targetProgress: telemetry.targetProgress,
      velocity: telemetry.velocity,
      stageIndex: telemetry.stageIndex,
      meltRatio: telemetry.meltRatio,
      selectedProjectId: telemetry.selectedProjectId,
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
