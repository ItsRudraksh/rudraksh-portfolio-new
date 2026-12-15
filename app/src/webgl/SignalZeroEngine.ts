import * as THREE from 'three';
import { AdaptiveQuality } from '../core/AdaptiveQuality';
import { AudioEngine } from '../core/AudioEngine';
import { VirtualScroll } from '../core/VirtualScroll';
import { STAGE_BOUNDARIES } from '../timeline/masterTimeline';
import {
  SIGNAL_ZERO_STAGES,
  type CursorMode,
  type EngineTelemetry,
  type SignalZeroEngineAPI,
  type SkyMode,
} from '../types/signalZero';
import type { SignalZeroDebugHandle } from '../vite-env.d';
import fullscreenVert from '../shaders/fullscreen.vert.glsl';
import { AssetVault } from './AssetVault';
import { createXRaySharedUniforms, disposeXRaySharedUniforms } from './HandXRayMaterial';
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

const TRANSITION_HALF = 0.018;
const CITADEL_START = STAGE_BOUNDARIES[3]; // 0.68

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
 * Creates the single-canvas WebGL2 engine + procedural Web Audio controller for SIGNAL // ZERO V6.
 */
export function createSignalZeroEngine(
  container: HTMLElement,
  onTelemetry: (telemetry: EngineTelemetry) => void
): SignalZeroEngineAPI {
  const width = Math.max(container.clientWidth || window.innerWidth, 1);
  const height = Math.max(container.clientHeight || window.innerHeight, 1);

  const adaptiveQuality = new AdaptiveQuality();
  const isTier1 = adaptiveQuality.getTier() === 1;
  const initialDpr = adaptiveQuality.getDpr();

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
    stencil: isTier1,
    depth: true,
    powerPreference: 'high-performance',
  });

  renderer.setPixelRatio(initialDpr);
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = isTier1;
  renderer.shadowMap.type = THREE.PCFShadowMap;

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
  const stageFboA = new THREE.WebGLRenderTarget(fboW, fboH, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: rtType,
    depthBuffer: true,
    stencilBuffer: isTier1,
  });
  const stageFboB = new THREE.WebGLRenderTarget(fboW, fboH, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: rtType,
    depthBuffer: true,
    stencilBuffer: false,
  });

  const xrayUniforms = createXRaySharedUniforms(fboW, fboH);

  const virtualScroll = new VirtualScroll();
  const audio = new AudioEngine();
  const vault = new AssetVault();

  const stage1 = new Stage1FrostGate(rtType, fboW, fboH, xrayUniforms);
  const stage2 = new Stage2CrimsonGlass(rtType, fboW, fboH, xrayUniforms);
  const stage3 = new Stage3BlueprintBurn(renderer, adaptiveQuality.tier, xrayUniforms);
  const stage4 = new Stage4PortalBreach(xrayUniforms);
  const stage5 = new Stage5CitadelWorld(adaptiveQuality.tier, xrayUniforms);
  const compositePass = new PostCompositePass(renderer, width, height, initialDpr, rtType);

  // Tier 1 non-Euclidean stencil portal composite pass (samples stageFboB inside stencil == 1)
  const portalCompositeScene = new THREE.Scene();
  const portalCompositeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const portalCompositeGeo = new THREE.PlaneGeometry(2, 2);
  const portalCompositeMat = new THREE.ShaderMaterial({
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
    stencilWrite: true,
    stencilWriteMask: 0xff,
    stencilFunc: THREE.EqualStencilFunc,
    stencilRef: 1,
    stencilFuncMask: 0xff,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.KeepStencilOp,
    uniforms: {
      tPortal: { value: stageFboB.texture },
    },
    vertexShader: fullscreenVert,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D tPortal;
      varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(texture2D(tPortal, vUv).rgb, 1.0);
      }
    `,
  });
  const portalCompositeQuad = new THREE.Mesh(portalCompositeGeo, portalCompositeMat);
  portalCompositeQuad.frustumCulled = false;
  portalCompositeScene.add(portalCompositeQuad);

  let disposed = false;
  let rafId = 0;
  let lastTimeMs = performance.now();
  let elapsed = 0;

  let currWidth = width;
  let currHeight = height;

  // Pointer & X-Ray lens state (zero allocations per frame)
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
  let lastDragRippleMs = 0;
  let opticalPulseTimer = 0;
  let prevPrimaryStage = 0;
  let frameCounter = 0;

  let shiftHeld = false;
  let rightMouseHeld = false;
  let xrayLensRadius = 0;
  let xrayLensNdcX = 0;
  let xrayLensNdcY = 0;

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
    spireOpen: false,
    skyMode: 'twilight',
    cursorMode: 'wipe_frost',
    xrayActive: false,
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
  let lastEmittedSky: SkyMode = 'twilight';
  let lastEmittedCursor: CursorMode | null = null;
  let lastEmittedXray = false;
  let lastEmittedReady = false;
  let lastEmittedLoad = -1;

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
      Boolean(telemetry.xrayActive) !== lastEmittedXray ||
      telemetry.assetsReady !== lastEmittedReady ||
      telemetry.loadProgress !== lastEmittedLoad;

    const minInterval = telemetry.progress >= CITADEL_START ? 16 : 36;
    if (!force && !discreteChanged && now - lastEmitMs < minInterval) return;

    lastEmitMs = now;
    lastEmittedStage = telemetry.stageIndex;
    lastEmittedHover = telemetry.hoveredProjectId;
    lastEmittedSelect = telemetry.selectedProjectId;
    lastEmittedSpire = telemetry.spireOpen;
    lastEmittedSky = telemetry.skyMode;
    lastEmittedCursor = telemetry.cursorMode;
    lastEmittedXray = Boolean(telemetry.xrayActive);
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

    (xrayUniforms.uResolution.value as THREE.Vector2).set(pixelW, pixelH);
    xrayUniforms.uAspect.value = pixelW / Math.max(pixelH, 1);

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
      if (vault.textures.noiseFbmLut) {
        xrayUniforms.tNoiseLut.value = vault.textures.noiseFbmLut;
      }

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
      if (isTier1) {
        renderer.compile(portalCompositeScene, portalCompositeCam);
      }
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
      xrayLensNdcX = u * 2 - 1;
      xrayLensNdcY = v * 2 - 1;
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
    const isCitadel = virtualScroll.current >= CITADEL_START && onCanvas;
    const prevHover = stage5.hoveredProjectId;
    const prevHoverSpire = stage5.hoveredSpire;
    const nextHover = stage5.raycastHover(pointerNdcX, pointerNdcY, isCitadel);
    if ((nextHover && nextHover !== prevHover) || (stage5.hoveredSpire && !prevHoverSpire)) {
      audio.playHoverChime();
    }

    if (
      isCitadel &&
      pointerDown &&
      !rightMouseHeld &&
      !stage5.spireOpen &&
      !nextHover &&
      !stage5.hoveredSpire &&
      e.target === canvas
    ) {
      const now = performance.now();
      if (now - lastDragRippleMs > 180) {
        if (stage5.triggerOceanRippleAt(pointerNdcX, pointerNdcY)) {
          lastDragRippleMs = now;
          audio.playWaterPluck();
        }
      }
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    updatePointerFromEvent(e);
    if (e.button === 2) {
      rightMouseHeld = true;
      return;
    }
    if (e.target === canvas) {
      pointerDown = true;
      pointerDownClientX = e.clientX;
      pointerDownClientY = e.clientY;
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (e.button === 2) {
      rightMouseHeld = false;
      return;
    }
    const wasDownOnCanvas = pointerDown;
    pointerDown = false;
    updatePointerFromEvent(e);

    if (e.button !== 0 || !wasDownOnCanvas || e.target !== canvas) return;
    const dragDist = Math.hypot(e.clientX - pointerDownClientX, e.clientY - pointerDownClientY);
    if (dragDist >= 7) return;

    if (virtualScroll.current >= CITADEL_START) {
      const picked = stage5.pickTargetAt(pointerNdcX, pointerNdcY);
      if (picked?.type === 'spire') {
        api.setSpireOpen(!stage5.spireOpen);
        audio.playClickChime();
      } else if (picked?.type === 'project') {
        if (stage5.selectedProjectId === picked.id) {
          api.triggerPavilionToy(picked.id);
        } else {
          api.selectProject(picked.id);
          audio.playClickChime();
        }
      } else if (stage5.selectedProjectId !== null) {
        api.selectProject(null);
      } else if (stage5.spireOpen) {
        api.setSpireOpen(false);
      } else if (stage5.triggerOceanRippleAt(pointerNdcX, pointerNdcY)) {
        audio.playWaterPluck();
      }
    }
  };

  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Shift') shiftHeld = true;
  };

  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === 'Shift') shiftHeld = false;
  };

  const onWindowBlur = () => {
    shiftHeld = false;
    rightMouseHeld = false;
    pointerDown = false;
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

  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);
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
        // Throttle static Citadel shadow-map re-rasterization to every 4th frame (~4x shadow perf boost on iGPU)
        if (isTier1) {
          renderer.shadowMap.autoUpdate = false;
          renderer.shadowMap.needsUpdate = frameCounter % 4 === 0;
        }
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
          t >= CITADEL_START
        );
        break;
    }
  };

  const raycastActiveHand = (primaryStage: number): boolean => {
    if (!hasSeenPointer) return false;
    switch (primaryStage) {
      case 0:
        return stage1.raycastHand(pointerNdcX, pointerNdcY);
      case 1:
        return stage2.raycastHand(pointerNdcX, pointerNdcY);
      case 2:
        return stage3.raycastHand(pointerNdcX, pointerNdcY);
      case 3:
        return stage4.raycastHand(pointerNdcX, pointerNdcY);
      default:
        return false;
    }
  };

  const tick = (nowMs: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    frameCounter++;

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

    // Trigger 280ms optical continuity pulse when crossing stage handoff boundaries
    const primaryStage = schedule.blend > 0.5 ? schedule.stageB : schedule.stageA;
    if (primaryStage !== prevPrimaryStage) {
      prevPrimaryStage = primaryStage;
      opticalPulseTimer = 0.28;
    }
    if (opticalPulseTimer > 0) {
      opticalPulseTimer = Math.max(0, opticalPulseTimer - dt);
    }

    let boundaryPulse = 0;
    for (let i = 0; i < STAGE_BOUNDARIES.length; i++) {
      const distB = (t - STAGE_BOUNDARIES[i]) / 0.016;
      const g = Math.exp(-distB * distB);
      if (g > boundaryPulse) boundaryPulse = g;
    }
    const timerPulse = opticalPulseTimer > 0 ? Math.sin((opticalPulseTimer / 0.28) * Math.PI) : 0;
    const opticalPulse = Math.min(1, Math.max(boundaryPulse * 0.85, timerPulse));

    // Update Liquid-Reveal Cyborg X-Ray lens uniforms before rendering stages
    const canHoverXray = primaryStage === 0 ? stage1.meltRatio > 0.32 || t > 0.08 : primaryStage <= 3;
    const handHovered =
      isTier1 && !shiftHeld && !rightMouseHeld && canHoverXray
        ? raycastActiveHand(primaryStage)
        : false;
    const wantsXray = isTier1 && (shiftHeld || rightMouseHeld || handHovered);
    const targetLensR = wantsXray ? 0.22 : 0.0;
    xrayLensRadius += (targetLensR - xrayLensRadius) * (1 - Math.exp(-11.0 * dt));
    const lensTrackFactor = 1 - Math.exp(-20.0 * dt);
    xrayLensNdcX += (pointerNdcX - xrayLensNdcX) * lensTrackFactor;
    xrayLensNdcY += (pointerNdcY - xrayLensNdcY) * lensTrackFactor;

    (xrayUniforms.uLensNdc.value as THREE.Vector2).set(xrayLensNdcX, xrayLensNdcY);
    xrayUniforms.uLensRadius.value = xrayLensRadius;
    xrayUniforms.uTime.value = elapsed;

    // Tier 1 non-Euclidean Stencil Portal in Stage 4 -> Stage 5
    const stencilPortalActive = isTier1 && schedule.stageA === 3;
    if (stencilPortalActive) {
      // 1. Render live Stage 5 Citadel cleanly into stageFboB
      renderStage(4, stageFboB, t, vel, dt, pointerActive);
      // 2. Render Stage 4 tunnel + hand into stageFboA (color + depth + stencil cleared)
      renderStage(3, stageFboA, t, vel, dt, pointerActive);
      // 3. Stamp octagonal apertureMaskMesh into stageFboA stencil buffer (stencilRef = 1)
      stage4.stampApertureStencil(renderer, stageFboA);
      // 4. Composite stageFboB inside the octagonal portal (stencilFunc === EqualStencilFunc)
      const prevAutoClear = renderer.autoClear;
      renderer.autoClear = false;
      try {
        renderer.setRenderTarget(stageFboA);
        renderer.render(portalCompositeScene, portalCompositeCam);
      } finally {
        renderer.autoClear = prevAutoClear;
        renderer.setRenderTarget(null);
      }
    } else {
      renderStage(schedule.stageA, stageFboA, t, vel, dt, pointerActive);
      if (schedule.blend > 0.001 && schedule.stageB !== schedule.stageA) {
        renderStage(schedule.stageB, stageFboB, t, vel, dt, pointerActive);
      }
    }

    // Consume one-shot Stage 1 frost melt shatter advance if triggered
    if (schedule.stageA === 0 || schedule.stageB === 0) {
      const autoTarget = stage1.consumeAutoAdvanceTarget();
      if (autoTarget !== null) {
        virtualScroll.jumpTo(autoTarget, false);
      }
    }

    // Smooth bounded exposure (zero blinding whiteout flash) + optical boundary lift
    const baseExposure = t >= 0.54 && t <= 0.74 ? stage4.getExposure(t) : t > 0.74 ? 1.1 : 1.08;
    const exposure = baseExposure + opticalPulse * 0.1;

    const vignette = THREE.MathUtils.lerp(0.36, 0.16, smoothstep(0.64, 0.74, t));
    const warpCa =
      (t >= 0.54 && t <= 0.7
        ? Math.sin(((t - 0.54) / 0.16) * Math.PI) * (0.012 + Math.abs(vel) * 0.025)
        : Math.abs(vel) * 0.008) +
      opticalPulse * 0.03;

    compositePass.render(
      renderer,
      stageFboA.texture,
      stageFboB.texture,
      schedule.blend,
      dt,
      vignette,
      warpCa,
      exposure,
      opticalPulse
    );

    const stageIdx = computeStageIndex(t);
    const hoveredId = stageIdx >= 4 ? stage5.hoveredProjectId : null;
    const hoveredSpire = stageIdx >= 4 && stage5.hoveredSpire;
    const cursorMode: CursorMode =
      stageIdx >= 4 && (hoveredId || hoveredSpire)
        ? 'inspect_building'
        : SIGNAL_ZERO_STAGES[stageIdx].defaultCursor;

    telemetry.progress = t;
    telemetry.targetProgress = virtualScroll.target;
    telemetry.velocity = vel;
    telemetry.stageIndex = stageIdx;
    telemetry.meltRatio = stage1.meltRatio;
    telemetry.fps = adaptiveQuality.getFps();
    telemetry.dpr = adaptiveQuality.getDpr();
    telemetry.hoveredProjectId = hoveredId;
    telemetry.selectedProjectId = stage5.selectedProjectId;
    telemetry.spireOpen = stage5.spireOpen;
    telemetry.skyMode = stage5.currentSkyMode;
    telemetry.cursorMode = cursorMode;
    telemetry.xrayActive = xrayLensRadius > 0.015;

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
      telemetry.selectedProjectId = stage5.selectedProjectId;
      telemetry.spireOpen = stage5.spireOpen;
      emitTelemetry(true);
    },
    setSpireOpen: (open: boolean) => {
      stage5.setSpireOpen(open);
      telemetry.spireOpen = stage5.spireOpen;
      telemetry.selectedProjectId = stage5.selectedProjectId;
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
      audio.playToyFeedback(projectId);
    },
    setAudioEnabled: (enabled: boolean) => audio.setAudioEnabled(enabled),
    isAudioEnabled: () => audio.isAudioEnabled(),
    getTelemetry: () => buildSnapshot(),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(rafId);

      resizeObserver?.disconnect();
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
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
      portalCompositeGeo.dispose();
      portalCompositeMat.dispose();
      disposeXRaySharedUniforms(xrayUniforms);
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
