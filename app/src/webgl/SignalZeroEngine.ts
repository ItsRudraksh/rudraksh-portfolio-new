import * as THREE from 'three';
import { AdaptiveQuality } from '../core/AdaptiveQuality';
import { AudioEngine } from '../core/AudioEngine';
import { VirtualScroll } from '../core/VirtualScroll';
import { STAGE_BOUNDARIES, type HandPoseId } from '../timeline/masterTimeline';
import {
  SIGNAL_ZERO_STAGES,
  type CursorMode,
  type EngineBenchmarkResult,
  type EngineTelemetry,
  type GpuDiagnosticsSnapshot,
  type ScreenNdcRect,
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
import { Stage6Finale } from './Stage6Finale';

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

const PLAYABLE_AUDIO_SHRINES = new Set([
  'vinyldeck',
  'cadence',
  'voxa',
  'sketchsql',
  'kinema',
  'signal_zero',
]);

const DEEP_LINK_PROJECTS = new Set([
  'vinyldeck',
  'cadence',
  'sketchsql',
  'kinema',
  'voxa',
  'signal_zero',
]);

const POSE_OVERRIDE_MAP: Record<string, HandPoseId | null> = {
  press: 'GLASS_PRESS',
  glass_press: 'GLASS_PRESS',
  clench: 'CLENCH_FIST',
  clench_fist: 'CLENCH_FIST',
  fist: 'CLENCH_FIST',
  reach: 'REACHING',
  reaching: 'REACHING',
  middle: 'MIDDLE_FINGER',
  middle_finger: 'MIDDLE_FINGER',
  sign: 'SIGN_INDEX',
  sign_index: 'SIGN_INDEX',
  auto: null,
  reset: null,
};

function triggerHaptic(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore blocked or unsupported vibration API
  }
}

function dismissLoaderSplash(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('signalzero:dismiss-loader'));
  }
}

const CADENCE_KEYBOARD_MAP: Record<string, number> = {
  '1': 0, q: 0, a: 0, z: 0,
  '2': 1, w: 1, s: 1, x: 1,
  '3': 2, e: 2, d: 2, c: 2,
  '4': 3, r: 3, f: 3, v: 3, t: 3, g: 3, b: 3,
  '5': 4, y: 4, h: 4, n: 4, u: 4, j: 4, m: 4, i: 4, k: 4, o: 4, l: 4, p: 4,
  '6': 5, ' ': 5, enter: 5,
};

function mapPhysicalKeyToCadenceIndex(key: string): number | null {
  const lower = key.toLowerCase();
  if (lower in CADENCE_KEYBOARD_MAP) {
    return CADENCE_KEYBOARD_MAP[lower];
  }
  if (lower.length === 1 && /^[a-z0-9,.;:'"\-=\[\]\\/`]$/.test(lower)) {
    return lower.charCodeAt(0) % 6;
  }
  return null;
}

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
  renderer.info.autoReset = false;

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
  const stage5 = new Stage5CitadelWorld(adaptiveQuality.tier, xrayUniforms, audio);
  const stage6 = new Stage6Finale(xrayUniforms, audio);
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
  let lastFrameDt = 0.016;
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
  let prevDragClientX = 0;
  let prevDragClientY = 0;
  let vinylDragActive = false;
  let kinemaDragActive = false;
  let lastPointerEventMs = 0;
  let hasSeenPointer = false;
  let lastDragRippleMs = 0;
  let opticalPulseTimer = 0;
  let prevPrimaryStage = 0;
  let frameCounter = 0;

  let shiftHeld = false;
  let rightMouseHeld = false;
  let xrayLocked = false;
  let xrayLensRadius = 0;
  let xrayLensNdcX = 0;
  let xrayLensNdcY = 0;

  let handPoseOverride: HandPoseId | null = null;
  let prevScrollT = 0;
  let hasPrevScrollT = false;
  let skipNextBreachCheck = false;
  let lastBreachMs = 0;
  let deepLinkResolved = false;
  let lastSyncedShrineHash = '';

  // Pre-allocated 60-sample frame-time ring buffer & GPU render counters
  const frameTimeRing = new Float32Array(60);
  let frameTimeWriteIdx = 0;
  let frameTimeCount = 0;
  let lastDrawCalls = 0;
  let lastTriangles = 0;

  // Live 4.0s 360-degree Citadel orbit benchmark state
  let benchmarkActive = false;
  let benchmarkStartMs = 0;
  let benchmarkFrames = 0;
  let benchmarkSumCalls = 0;
  let benchmarkSumTriangles = 0;
  const benchmarkFrameTimes: number[] = [];
  let benchmarkResolve: ((res: EngineBenchmarkResult) => void) | null = null;
  let benchmarkPromise: Promise<EngineBenchmarkResult> | null = null;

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
  let lastEmittedXrayLocked = false;
  let lastEmittedActivePose = 'GLASS_PRESS';
  let lastEmittedPoseOverride: string | null = null;
  let lastEmittedSignComplete = false;
  let lastEmittedAudio = false;
  let lastEmittedMetaShrine = false;
  let lastEmittedVinylFlipped = false;
  let lastEmittedVinylScratch = false;
  let lastEmittedCadenceDemo = false;
  let lastEmittedKinemaFilmId: string | null = null;
  let lastEmittedVoxaSpeaking = false;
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
    const kinemaFilmId = telemetry.kinemaSelectedFilm?.id ?? null;
    const discreteChanged =
      telemetry.stageIndex !== lastEmittedStage ||
      telemetry.hoveredProjectId !== lastEmittedHover ||
      telemetry.selectedProjectId !== lastEmittedSelect ||
      telemetry.spireOpen !== lastEmittedSpire ||
      telemetry.skyMode !== lastEmittedSky ||
      telemetry.cursorMode !== lastEmittedCursor ||
      Boolean(telemetry.xrayActive) !== lastEmittedXray ||
      Boolean(telemetry.xrayLocked) !== lastEmittedXrayLocked ||
      (telemetry.activeHandPose ?? 'GLASS_PRESS') !== lastEmittedActivePose ||
      (telemetry.handPoseOverride ?? null) !== lastEmittedPoseOverride ||
      Boolean(telemetry.stage6SignComplete) !== lastEmittedSignComplete ||
      telemetry.audioEnabled !== lastEmittedAudio ||
      telemetry.metaShrineActive !== lastEmittedMetaShrine ||
      telemetry.vinyldeckFlipped !== lastEmittedVinylFlipped ||
      telemetry.vinyldeckScratching !== lastEmittedVinylScratch ||
      telemetry.cadenceDemoActive !== lastEmittedCadenceDemo ||
      kinemaFilmId !== lastEmittedKinemaFilmId ||
      telemetry.voxaSpeaking !== lastEmittedVoxaSpeaking ||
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
    lastEmittedXrayLocked = Boolean(telemetry.xrayLocked);
    lastEmittedActivePose = telemetry.activeHandPose ?? 'GLASS_PRESS';
    lastEmittedPoseOverride = telemetry.handPoseOverride ?? null;
    lastEmittedSignComplete = Boolean(telemetry.stage6SignComplete);
    lastEmittedAudio = telemetry.audioEnabled;
    lastEmittedMetaShrine = telemetry.metaShrineActive;
    lastEmittedVinylFlipped = telemetry.vinyldeckFlipped;
    lastEmittedVinylScratch = telemetry.vinyldeckScratching;
    lastEmittedCadenceDemo = telemetry.cadenceDemoActive;
    lastEmittedKinemaFilmId = kinemaFilmId;
    lastEmittedVoxaSpeaking = telemetry.voxaSpeaking;
    lastEmittedReady = telemetry.assetsReady;
    lastEmittedLoad = telemetry.loadProgress;

    onTelemetry(buildSnapshot());
  };

  const syncStage5TelemetryFlags = () => {
    telemetry.selectedProjectId = stage5.selectedProjectId;
    telemetry.spireOpen = stage5.spireOpen;
    telemetry.skyMode = stage5.currentSkyMode;
    telemetry.audioEnabled = audio.isAudioEnabled();
    telemetry.metaShrineActive = stage5.metaShrineActive;
    telemetry.vinyldeckFlipped = stage5.vinyldeckFlipped;
    telemetry.vinyldeckRpm = stage5.vinyldeckRpm;
    telemetry.vinyldeckScratching = stage5.vinyldeckScratching;
    telemetry.cadenceDemoActive = stage5.cadenceDemoActive;
    telemetry.kinemaSelectedFilm = stage5.kinemaSelectedFilm;
    telemetry.voxaSpeaking = stage5.voxaSpeaking;
  };

  const syncStage6TelemetryFlags = () => {
    telemetry.stage6SignProgress = stage6.signProgress;
    telemetry.stage6SignComplete = stage6.signComplete;
  };

  const syncUrlHash = () => {
    if (!deepLinkResolved || typeof window === 'undefined') return;
    const derivedHash = stage5.spireOpen ? 'spire' : stage5.selectedProjectId ?? '';
    if (derivedHash === lastSyncedShrineHash) return;
    lastSyncedShrineHash = derivedHash;
    try {
      const nextUrl = derivedHash
        ? `#${derivedHash}`
        : `${window.location.pathname}${window.location.search}`;
      window.history.replaceState(null, '', nextUrl);
    } catch {
      // Ignore restricted history API in sandboxed environments
    }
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
    stage6.resize(currWidth, currHeight);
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
      stage6.attachAssets(vault);

      stage1.precompile(renderer);
      stage2.precompile(renderer);
      stage3.precompile(renderer);
      stage4.precompile(renderer);
      stage5.precompile(renderer);
      stage6.precompile(renderer);
      if (isTier1) {
        renderer.compile(portalCompositeScene, portalCompositeCam);
      }
      compositePass.precompile(renderer);

      const rawHash =
        typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '').toLowerCase() : '';
      if (rawHash === 'finale') {
        dismissLoaderSplash();
        api.jumpToProgress(0.96, true);
        lastSyncedShrineHash = '';
        deepLinkResolved = true;
      } else if (rawHash === 'spire') {
        dismissLoaderSplash();
        api.jumpToProgress(0.78, true);
        stage5.prepareSpireDescent();
        stage5.setSpireOpen(true);
        lastSyncedShrineHash = 'spire';
        deepLinkResolved = true;
      } else if (DEEP_LINK_PROJECTS.has(rawHash)) {
        dismissLoaderSplash();
        api.jumpToProgress(0.78, true);
        if (rawHash === 'signal_zero') {
          stage5.dismissMetaShrine(true);
        } else {
          stage5.selectProject(rawHash);
        }
        lastSyncedShrineHash = rawHash;
        deepLinkResolved = true;
      } else {
        lastSyncedShrineHash = '';
        deepLinkResolved = true;
      }

      telemetry.assetsReady = true;
      telemetry.loadProgress = 100;
      syncStage5TelemetryFlags();
      syncStage6TelemetryFlags();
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

  const unlockAudioFromShrineIfAllowed = (projectId: string | null) => {
    if (projectId && PLAYABLE_AUDIO_SHRINES.has(projectId)) {
      void audio.unlockFromGestureIfNotMuted().then((enabled) => {
        if (!disposed) {
          telemetry.audioEnabled = enabled;
          emitTelemetry(true);
        }
      });
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    updatePointerFromEvent(e);

    if (vinylDragActive) {
      stage5.handleVinylPointerMove(pointerNdcX, pointerNdcY, lastFrameDt);
      return;
    }

    if (kinemaDragActive) {
      const dx = e.clientX - prevDragClientX;
      const dy = e.clientY - prevDragClientY;
      prevDragClientX = e.clientX;
      prevDragClientY = e.clientY;
      stage5.applyKinemaSpinDelta(dx, dy);
      return;
    }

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
      !stage5.vinyldeckFlipped &&
      !stage5.isKinemaInSpace() &&
      !stage5.metaShrineActive &&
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
      prevDragClientX = e.clientX;
      prevDragClientY = e.clientY;

      if (virtualScroll.current >= CITADEL_START) {
        if (stage5.selectedProjectId === 'vinyldeck' && stage5.vinyldeckFlipped) {
          if (stage5.handleVinylPointerDown(pointerNdcX, pointerNdcY)) {
            vinylDragActive = true;
            unlockAudioFromShrineIfAllowed('vinyldeck');
            return;
          }
        }
        if (stage5.isKinemaInSpace()) {
          kinemaDragActive = true;
          return;
        }
      }
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (e.button === 2) {
      rightMouseHeld = false;
      return;
    }
    const wasDownOnCanvas = pointerDown;
    const wasVinylDrag = vinylDragActive;
    const wasKinemaDrag = kinemaDragActive;
    pointerDown = false;
    vinylDragActive = false;
    kinemaDragActive = false;
    if (wasVinylDrag) {
      stage5.handleVinylPointerUp();
    }
    if (wasKinemaDrag) {
      stage5.endKinemaDrag();
    }

    updatePointerFromEvent(e);

    if (e.button !== 0 || !wasDownOnCanvas || e.target !== canvas) return;
    const dragDist = Math.hypot(e.clientX - pointerDownClientX, e.clientY - pointerDownClientY);
    if (dragDist >= 7) return;

    if (virtualScroll.current >= CITADEL_START) {
      if (stage5.metaShrineActive) {
        api.dismissMetaShrine(false);
        return;
      }

      if (stage5.isKinemaInSpace()) {
        const hitFilm = stage5.pickKinemaFilmAt(pointerNdcX, pointerNdcY);
        if (hitFilm) {
          api.selectKinemaFilm(hitFilm.id);
          audio.playClickChime();
          return;
        }
      }

      if (stage5.selectedProjectId === 'cadence') {
        const keyHit = stage5.pickCadenceKeyAt(pointerNdcX, pointerNdcY);
        if (keyHit !== null) {
          api.triggerCadenceKey(keyHit);
          return;
        }
      }

      const picked = stage5.pickTargetAt(pointerNdcX, pointerNdcY);
      if (picked?.type === 'spire') {
        triggerHaptic([8]);
        api.setSpireOpen(!stage5.spireOpen);
        audio.playClickChime();
      } else if (picked?.type === 'project') {
        triggerHaptic([8]);
        if (stage5.selectedProjectId === picked.id) {
          if (picked.id === 'cadence') {
            api.triggerCadenceKey();
          } else {
            api.triggerPavilionToy(picked.id);
          }
        } else {
          api.selectProject(picked.id);
          audio.playClickChime();
        }
      } else if (stage5.selectedProjectId !== null && !wasVinylDrag && !wasKinemaDrag) {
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

  const isEditableElement = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Shift') shiftHeld = true;

    if (e.repeat || isEditableElement(e.target)) return;

    if (e.key === 'Escape' && stage5.metaShrineActive) {
      api.dismissMetaShrine(false);
      return;
    }

    if (virtualScroll.current >= CITADEL_START && stage5.selectedProjectId === 'cadence' && !stage5.spireOpen) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const isButtonActivation =
        e.target instanceof HTMLElement &&
        e.target.closest('button, a, [role="button"]') !== null &&
        (e.key === ' ' || e.key === 'Enter');
      if (isButtonActivation) return;

      const mappedIdx = mapPhysicalKeyToCadenceIndex(e.key);
      if (mappedIdx !== null) {
        if (e.key === ' ') e.preventDefault();
        api.triggerCadenceKey(mappedIdx);
      }
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key === 'Shift') shiftHeld = false;
  };

  const onWindowBlur = () => {
    shiftHeld = false;
    rightMouseHeld = false;
    pointerDown = false;
    if (vinylDragActive) {
      vinylDragActive = false;
      stage5.handleVinylPointerUp();
    }
    if (kinemaDragActive) {
      kinemaDragActive = false;
      stage5.endKinemaDrag();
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
        if (t >= 0.85) {
          stage6.render(
            renderer,
            target,
            t,
            elapsed,
            dt,
            stage5.spireOpen || stage5.selectedProjectId !== null || stage5.metaShrineActive,
            handPoseOverride
          );
        }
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

  const finalizeBenchmark = (durationMs: number) => {
    benchmarkActive = false;
    stage5.setBenchmarkOrbit(false, 0);
    const frames = Math.max(1, benchmarkFrames);
    const avgFps = Math.round((frames * 1000) / Math.max(durationMs, 1));
    benchmarkFrameTimes.sort((a, b) => b - a);
    const tailCount = Math.max(1, Math.ceil(frames * 0.01));
    let worstSum = 0;
    for (let i = 0; i < tailCount; i++) {
      worstSum += benchmarkFrameTimes[i] ?? 16.67;
    }
    const worstMeanMs = Math.max(1, worstSum / tailCount);
    const onePercentLowFps = Math.round(1000 / worstMeanMs);
    const result: EngineBenchmarkResult = {
      durationMs: Math.round(durationMs),
      frames,
      avgFps,
      onePercentLowFps: Math.min(avgFps, onePercentLowFps),
      avgDrawCalls: Math.round(benchmarkSumCalls / frames),
      avgTriangles: Math.round(benchmarkSumTriangles / frames),
      tier: adaptiveQuality.getTier(),
      dpr: adaptiveQuality.getDpr(),
    };
    const resolve = benchmarkResolve;
    benchmarkResolve = null;
    benchmarkPromise = null;
    resolve?.(result);
  };

  const tick = (nowMs: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    frameCounter++;
    renderer.info.reset();

    const rawDt = (nowMs - lastTimeMs) / 1000;
    lastTimeMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    lastFrameDt = dt;
    elapsed += dt;

    frameTimeRing[frameTimeWriteIdx] = dt * 1000;
    frameTimeWriteIdx = (frameTimeWriteIdx + 1) % 60;
    if (frameTimeCount < 60) frameTimeCount++;

    if (adaptiveQuality.sample(dt, renderer)) {
      applyResize(currWidth, currHeight, adaptiveQuality.getDpr());
    }

    virtualScroll.update(dt);
    const t = virtualScroll.current;
    const vel = virtualScroll.velocity;

    if (t < 0.86) {
      stage6.syncScrollThreshold(t);
    }

    // Detect stage breach crossings (skip frame 0 and instant jumpToProgress) with 350ms cooldown
    if (!hasPrevScrollT) {
      prevScrollT = t;
      hasPrevScrollT = true;
    } else if (skipNextBreachCheck) {
      prevScrollT = t;
      skipNextBreachCheck = false;
    } else {
      let breached = false;
      for (let i = 0; i < STAGE_BOUNDARIES.length; i++) {
        const b = STAGE_BOUNDARIES[i];
        if ((prevScrollT < b && t >= b) || (prevScrollT > b && t <= b)) {
          breached = true;
          break;
        }
      }
      if (breached && nowMs - lastBreachMs >= 350) {
        lastBreachMs = nowMs;
        audio.playStageBreach();
        triggerHaptic([18, 24, 10]);
      }
      prevScrollT = t;
    }

    if (benchmarkActive) {
      const benchT = Math.min(1, (nowMs - benchmarkStartMs) / 4000);
      stage5.setBenchmarkOrbit(true, benchT * Math.PI * 2);
    }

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
      isTier1 && !shiftHeld && !rightMouseHeld && !xrayLocked && canHoverXray
        ? raycastActiveHand(primaryStage)
        : false;
    const wantsNormalXray = isTier1 && (shiftHeld || rightMouseHeld || handHovered);
    const targetLensR = xrayLocked ? 2.8 : wantsNormalXray ? 0.22 : 0.0;
    const targetLensX = xrayLocked ? 0 : pointerNdcX;
    const targetLensY = xrayLocked ? 0 : pointerNdcY;
    xrayLensRadius += (targetLensR - xrayLensRadius) * (1 - Math.exp(-11.0 * dt));
    const lensTrackFactor = 1 - Math.exp(-20.0 * dt);
    xrayLensNdcX += (targetLensX - xrayLensNdcX) * lensTrackFactor;
    xrayLensNdcY += (targetLensY - xrayLensNdcY) * lensTrackFactor;

    (xrayUniforms.uLensNdc.value as THREE.Vector2).set(xrayLensNdcX, xrayLensNdcY);
    xrayUniforms.uLensRadius.value = xrayLensRadius;
    xrayUniforms.uTime.value = elapsed;

    // Tier 1 non-Euclidean Stencil Portal in Stage 4 -> Stage 5
    const stencilPortalActive = isTier1 && schedule.stageA === 3;
    if (stencilPortalActive) {
      renderStage(4, stageFboB, t, vel, dt, pointerActive);
      renderStage(3, stageFboA, t, vel, dt, pointerActive);
      stage4.stampApertureStencil(renderer, stageFboA);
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

    // Meta Shrine 180ms Chromatic Glitch-Freeze Spike
    const glitchNorm = stage5.glitchTimer > 0 ? Math.min(1, stage5.glitchTimer / 0.18) : 0;

    // Smooth bounded exposure + optical boundary lift
    const baseExposure = t >= 0.54 && t <= 0.74 ? stage4.getExposure(t) : t > 0.74 ? 1.1 : 1.08;
    const exposure = baseExposure + opticalPulse * 0.1 + glitchNorm * 0.16;

    const vignette = THREE.MathUtils.lerp(0.36, 0.16, smoothstep(0.64, 0.74, t));
    const warpCa =
      (t >= 0.54 && t <= 0.7
        ? Math.sin(((t - 0.54) / 0.16) * Math.PI) * (0.012 + Math.abs(vel) * 0.025)
        : Math.abs(vel) * 0.008) +
      opticalPulse * 0.03 +
      glitchNorm * 0.075;

    compositePass.render(
      renderer,
      stageFboA.texture,
      stageFboB.texture,
      schedule.blend,
      dt,
      vignette,
      warpCa,
      exposure,
      Math.min(1, opticalPulse + glitchNorm * 0.85)
    );

    lastDrawCalls = renderer.info.render.calls;
    lastTriangles = renderer.info.render.triangles;

    if (benchmarkActive) {
      benchmarkFrames++;
      benchmarkFrameTimes.push(dt * 1000);
      benchmarkSumCalls += lastDrawCalls;
      benchmarkSumTriangles += lastTriangles;
      const benchElapsed = nowMs - benchmarkStartMs;
      if (benchElapsed >= 4000) {
        finalizeBenchmark(benchElapsed);
      }
    }

    const stageIdx = computeStageIndex(t);
    const hoveredId = stageIdx >= 4 ? stage5.hoveredProjectId : null;
    const hoveredSpire = stageIdx >= 4 && stage5.hoveredSpire;
    const cursorMode: CursorMode =
      stageIdx >= 4 && (hoveredId || hoveredSpire)
        ? 'inspect_building'
        : SIGNAL_ZERO_STAGES[stageIdx].defaultCursor;

    let livePose = 'GLASS_PRESS';
    if (primaryStage === 0) livePose = stage1.getActivePoseName();
    else if (primaryStage === 1) livePose = stage2.getActivePoseName();
    else if (primaryStage === 2) livePose = stage3.getActivePoseName();
    else if (primaryStage === 3) livePose = stage4.getActivePoseName();
    else if (t >= 0.892 && stage6.isHandActive()) livePose = stage6.activePoseName;
    else livePose = stage5.getActivePoseName();

    telemetry.progress = t;
    telemetry.targetProgress = virtualScroll.target;
    telemetry.velocity = vel;
    telemetry.stageIndex = stageIdx;
    telemetry.meltRatio = stage1.meltRatio;
    telemetry.fps = adaptiveQuality.getFps();
    telemetry.dpr = adaptiveQuality.getDpr();
    telemetry.hoveredProjectId = hoveredId;
    telemetry.cursorMode = cursorMode;
    telemetry.xrayLocked = xrayLocked;
    telemetry.xrayActive = xrayLocked || xrayLensRadius > 0.015;
    telemetry.activeHandPose = livePose;
    telemetry.handPoseOverride = handPoseOverride;
    syncStage5TelemetryFlags();
    syncStage6TelemetryFlags();
    syncUrlHash();

    audio.update(t, vel, pointerSpeed, stage3.currentBurnProgress, dt);
    emitTelemetry();

    prevPointerUvX = pointerUvX;
    prevPointerUvY = pointerUvY;
    pointerMoved = false;
    pointerSpeed *= 0.86;
  };

  const api: SignalZeroEngineAPI = {
    jumpToProgress: (progress: number, instant = false) => {
      dismissLoaderSplash();
      virtualScroll.jumpTo(progress, instant);
      if (instant) {
        skipNextBreachCheck = true;
        prevScrollT = virtualScroll.current;
        stage5.snapCameraNextFrame();
        telemetry.progress = virtualScroll.current;
        telemetry.targetProgress = virtualScroll.target;
        telemetry.stageIndex = computeStageIndex(virtualScroll.current);
        emitTelemetry(true);
      }
    },
    jumpToStage: (stageIndex: number, instant = false) => {
      dismissLoaderSplash();
      const clampedIdx = Math.max(0, Math.min(SIGNAL_ZERO_STAGES.length - 1, stageIndex));
      const targetProgress = SIGNAL_ZERO_STAGES[clampedIdx].anchorProgress;
      api.jumpToProgress(targetProgress, instant);
    },
    selectProject: (projectId: string | null) => {
      unlockAudioFromShrineIfAllowed(projectId);
      stage5.selectProject(projectId);
      syncStage5TelemetryFlags();
      syncUrlHash();
      emitTelemetry(true);
    },
    setSpireOpen: (open: boolean) => {
      stage5.setSpireOpen(open);
      syncStage5TelemetryFlags();
      syncUrlHash();
      emitTelemetry(true);
    },
    openWorkAndResume: () => {
      dismissLoaderSplash();
      if (virtualScroll.current < CITADEL_START) {
        virtualScroll.jumpTo(0.78, false);
        stage5.prepareSpireDescent();
      }
      stage5.setSpireOpen(true);
      syncStage5TelemetryFlags();
      syncUrlHash();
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
      unlockAudioFromShrineIfAllowed(projectId);
      stage5.triggerPavilionToy(projectId);
      audio.playToyFeedback(projectId);
    },
    triggerCadenceKey: (keyIndex?: number) => {
      triggerHaptic([4]);
      unlockAudioFromShrineIfAllowed('cadence');
      stage5.triggerCadenceKey(keyIndex, false);
    },
    triggerVoxaSpeak: (text: string) => {
      unlockAudioFromShrineIfAllowed('voxa');
      audio.speakVoxa(text, (amp, speaking) => {
        stage5.setVoxaPulse(amp, speaking);
      });
      stage5.setVoxaPulse(0.6, true);
      syncStage5TelemetryFlags();
      emitTelemetry(true);
    },
    stopVoxaSpeak: () => {
      audio.stopVoxa();
      stage5.setVoxaPulse(0, false);
      syncStage5TelemetryFlags();
      emitTelemetry(true);
    },
    setVoxaPulse: (amplitude: number, active: boolean) => {
      stage5.setVoxaPulse(amplitude, active);
      syncStage5TelemetryFlags();
      emitTelemetry(true);
    },
    selectKinemaFilm: (filmId: string | null) => {
      unlockAudioFromShrineIfAllowed('kinema');
      stage5.selectKinemaFilm(filmId);
      syncStage5TelemetryFlags();
      emitTelemetry(true);
    },
    dismissMetaShrine: (openArchitectureInspector = false) => {
      stage5.dismissMetaShrine(openArchitectureInspector);
      syncStage5TelemetryFlags();
      syncUrlHash();
      emitTelemetry(true);
    },
    replayFinaleSign: () => {
      stage6.replaySign();
      syncStage6TelemetryFlags();
      emitTelemetry(true);
    },
    setFinaleSignoffRect: (rect: ScreenNdcRect | null) => {
      stage6.setSignoffRect(rect);
    },
    toggleXray: (force?: boolean) => {
      xrayLocked = typeof force === 'boolean' ? force : !xrayLocked;
      telemetry.xrayLocked = xrayLocked;
      telemetry.xrayActive = xrayLocked || xrayLensRadius > 0.015;
      emitTelemetry(true);
      return xrayLocked;
    },
    setHandPoseOverride: (pose: string | null) => {
      if (pose === null) {
        handPoseOverride = null;
      } else {
        const key = pose.trim().toLowerCase();
        if (key in POSE_OVERRIDE_MAP) {
          handPoseOverride = POSE_OVERRIDE_MAP[key];
        } else {
          handPoseOverride = null;
        }
      }
      stage1.setHandPoseOverride(handPoseOverride);
      stage2.setHandPoseOverride(handPoseOverride);
      stage3.setHandPoseOverride(handPoseOverride);
      stage4.setHandPoseOverride(handPoseOverride);
      stage5.setHandPoseOverride(handPoseOverride);
      telemetry.handPoseOverride = handPoseOverride;
      if (handPoseOverride) {
        telemetry.activeHandPose = handPoseOverride;
      }
      emitTelemetry(true);
    },
    runBenchmark: () => {
      if (benchmarkActive && benchmarkPromise) {
        return benchmarkPromise;
      }
      dismissLoaderSplash();
      stage5.setSpireOpen(false);
      stage5.selectProject(null);
      stage5.dismissMetaShrine(false);
      api.jumpToProgress(0.78, true);
      benchmarkActive = true;
      benchmarkStartMs = performance.now();
      benchmarkFrames = 0;
      benchmarkSumCalls = 0;
      benchmarkSumTriangles = 0;
      benchmarkFrameTimes.length = 0;
      stage5.setBenchmarkOrbit(true, 0);
      benchmarkPromise = new Promise<EngineBenchmarkResult>((resolve) => {
        benchmarkResolve = resolve;
      });
      return benchmarkPromise;
    },
    getGpuDiagnostics: (): GpuDiagnosticsSnapshot => {
      const frameTimesMs: number[] = [];
      const start = frameTimeCount < 60 ? 0 : frameTimeWriteIdx;
      for (let i = 0; i < frameTimeCount; i++) {
        const idx = (start + i) % 60;
        frameTimesMs.push(+frameTimeRing[idx].toFixed(2));
      }
      return {
        fps: adaptiveQuality.getFps(),
        frameTimeMs: +(lastFrameDt * 1000).toFixed(2),
        frameTimesMs,
        drawCalls: lastDrawCalls,
        triangles: lastTriangles,
        dpr: adaptiveQuality.getDpr(),
        tier: adaptiveQuality.getTier(),
        activeHandPose: telemetry.activeHandPose ?? 'GLASS_PRESS',
        xrayLocked,
      };
    },
    unlockAudioFromLoader: async (enableSound: boolean) => {
      const next = await audio.setAudioEnabled(enableSound);
      telemetry.audioEnabled = next;
      emitTelemetry(true);
      return next;
    },
    setAudioEnabled: async (enabled: boolean) => {
      const next = await audio.setAudioEnabled(enabled);
      telemetry.audioEnabled = next;
      emitTelemetry(true);
      return next;
    },
    isAudioEnabled: () => audio.isAudioEnabled(),
    getTelemetry: () => buildSnapshot(),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(rafId);

      if (benchmarkActive && benchmarkResolve) {
        finalizeBenchmark(performance.now() - benchmarkStartMs);
      }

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
      stage6.dispose();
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
    openWorkAndResume: () => api.openWorkAndResume(),
    setSkyMode: (mode: SkyMode | null) => api.setSkyMode(mode),
    triggerPavilionToy: (projectId: string) => api.triggerPavilionToy(projectId),
    triggerCadenceKey: (keyIndex?: number) => api.triggerCadenceKey(keyIndex),
    triggerVoxaSpeak: (text: string) => api.triggerVoxaSpeak(text),
    selectKinemaFilm: (filmId: string | null) => api.selectKinemaFilm(filmId),
    dismissMetaShrine: (openArchitectureInspector?: boolean) =>
      api.dismissMetaShrine(openArchitectureInspector),
    replayFinaleSign: () => api.replayFinaleSign(),
    toggleXray: (force?: boolean) => api.toggleXray(force),
    setHandPoseOverride: (pose: string | null) => api.setHandPoseOverride(pose),
    runBenchmark: () => api.runBenchmark(),
    getGpuDiagnostics: () => api.getGpuDiagnostics(),
    getState: () => ({
      progress: telemetry.progress,
      targetProgress: telemetry.targetProgress,
      velocity: telemetry.velocity,
      stageIndex: telemetry.stageIndex,
      meltRatio: telemetry.meltRatio,
      selectedProjectId: telemetry.selectedProjectId,
      spireOpen: telemetry.spireOpen,
      skyMode: telemetry.skyMode,
      audioEnabled: telemetry.audioEnabled,
      metaShrineActive: telemetry.metaShrineActive,
      vinyldeckFlipped: telemetry.vinyldeckFlipped,
      vinyldeckRpm: telemetry.vinyldeckRpm,
      cadenceDemoActive: telemetry.cadenceDemoActive,
      kinemaInSpace: stage5.isKinemaInSpace(),
      kinemaSelectedFilmId: telemetry.kinemaSelectedFilm?.id ?? null,
      voxaSpeaking: telemetry.voxaSpeaking,
      xrayLocked: Boolean(telemetry.xrayLocked),
      xrayActive: Boolean(telemetry.xrayActive),
      activeHandPose: telemetry.activeHandPose ?? 'GLASS_PRESS',
      stage6SignProgress: telemetry.stage6SignProgress ?? 0,
      stage6SignComplete: Boolean(telemetry.stage6SignComplete),
      drawCalls: lastDrawCalls,
      triangles: lastTriangles,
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
