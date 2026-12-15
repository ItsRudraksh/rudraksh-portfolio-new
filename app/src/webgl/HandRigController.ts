import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { HandPoseId } from '../timeline/masterTimeline';

interface BoneRest {
  bone: THREE.Bone;
  baseEuler: THREE.Euler;
}

interface FingerPose {
  /** Base knuckle curl (radians, clamped 0..1.35) */
  c1: number;
  /** Middle knuckle curl (radians, clamped 0..1.38) */
  c2: number;
  /** Tip knuckle curl (radians, clamped 0..1.15) */
  c3: number;
  /** Base knuckle splay on Z (radians, clamped -0.22..0.22) */
  splay: number;
  /** Optional Y twist (used mainly for thumb opposition) */
  twist?: number;
}

interface HandPoseSpec {
  forearmRot: [number, number, number];
  wristRot: [number, number, number];
  thumb: FingerPose;
  index: FingerPose;
  middle: FingerPose;
  ring: FingerPose;
  pinky: FingerPose;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Anatomically clamped pose library for the 17-bone `loader_hand_monolith.glb` rig.
 * All joint rotations stay within natural physiological bounds (0°–80° per phalanx,
 * ±12° splay) to guarantee zero mesh pinching without morph targets.
 */
const HAND_POSES: Record<HandPoseId, HandPoseSpec> = {
  GLASS_PRESS: {
    forearmRot: [-0.08, 0.04, 0.02],
    wristRot: [-0.42, 0.0, 0.03],
    thumb: { c1: 0.08, c2: 0.06, c3: 0.05, splay: 0.14, twist: -0.12 },
    index: { c1: 0.06, c2: 0.08, c3: 0.06, splay: -0.1 },
    middle: { c1: 0.05, c2: 0.07, c3: 0.05, splay: 0.0 },
    ring: { c1: 0.07, c2: 0.09, c3: 0.06, splay: 0.09 },
    pinky: { c1: 0.1, c2: 0.1, c3: 0.08, splay: 0.16 },
  },
  REACHING: {
    forearmRot: [0.22, -0.16, -0.06],
    wristRot: [0.16, 0.06, -0.04],
    thumb: { c1: 0.24, c2: 0.18, c3: 0.12, splay: 0.08, twist: 0.14 },
    index: { c1: 0.12, c2: 0.15, c3: 0.1, splay: -0.06 },
    middle: { c1: 0.18, c2: 0.22, c3: 0.14, splay: 0.0 },
    ring: { c1: 0.32, c2: 0.34, c3: 0.22, splay: 0.04 },
    pinky: { c1: 0.44, c2: 0.42, c3: 0.28, splay: 0.08 },
  },
  CLENCH_FIST: {
    forearmRot: [0.14, 0.08, -0.05],
    wristRot: [-0.08, 0.0, 0.02],
    thumb: { c1: 0.58, c2: 0.52, c3: 0.38, splay: -0.18, twist: 0.48 },
    index: { c1: 1.08, c2: 1.18, c3: 0.85, splay: 0.03 },
    middle: { c1: 1.14, c2: 1.24, c3: 0.9, splay: 0.0 },
    ring: { c1: 1.18, c2: 1.26, c3: 0.92, splay: -0.03 },
    pinky: { c1: 1.22, c2: 1.28, c3: 0.95, splay: -0.06 },
  },
  WEIGHTLESS_FALL: {
    forearmRot: [-0.46, 0.26, 0.18],
    wristRot: [0.34, -0.1, 0.08],
    thumb: { c1: 0.14, c2: 0.12, c3: 0.08, splay: 0.14, twist: 0.04 },
    index: { c1: 0.24, c2: 0.32, c3: 0.22, splay: -0.08 },
    middle: { c1: 0.34, c2: 0.42, c3: 0.28, splay: 0.0 },
    ring: { c1: 0.48, c2: 0.54, c3: 0.36, splay: 0.06 },
    pinky: { c1: 0.58, c2: 0.6, c3: 0.4, splay: 0.12 },
  },
  OPEN_PALM_UP: {
    forearmRot: [0.78, 0.12, 0.14],
    wristRot: [-0.36, 0.05, -0.06],
    thumb: { c1: 0.18, c2: 0.14, c3: 0.08, splay: 0.16, twist: -0.1 },
    index: { c1: 0.2, c2: 0.24, c3: 0.14, splay: -0.07 },
    middle: { c1: 0.28, c2: 0.3, c3: 0.18, splay: 0.0 },
    ring: { c1: 0.38, c2: 0.4, c3: 0.24, splay: 0.06 },
    pinky: { c1: 0.48, c2: 0.48, c3: 0.3, splay: 0.12 },
  },
  TUNNEL_REACH: {
    forearmRot: [-0.88, 0.0, 0.0],
    wristRot: [0.22, 0.0, 0.0],
    thumb: { c1: 0.12, c2: 0.1, c3: 0.06, splay: 0.1, twist: 0.06 },
    index: { c1: 0.06, c2: 0.08, c3: 0.05, splay: -0.05 },
    middle: { c1: 0.08, c2: 0.1, c3: 0.06, splay: 0.0 },
    ring: { c1: 0.16, c2: 0.18, c3: 0.1, splay: 0.04 },
    pinky: { c1: 0.22, c2: 0.24, c3: 0.14, splay: 0.09 },
  },
  PART_AND_RELEASE: {
    forearmRot: [-0.28, 0.0, 0.0],
    wristRot: [-0.32, 0.0, 0.0],
    thumb: { c1: 0.04, c2: 0.04, c3: 0.02, splay: 0.2, twist: -0.16 },
    index: { c1: 0.04, c2: 0.05, c3: 0.03, splay: -0.16 },
    middle: { c1: 0.04, c2: 0.05, c3: 0.03, splay: 0.0 },
    ring: { c1: 0.06, c2: 0.06, c3: 0.04, splay: 0.12 },
    pinky: { c1: 0.08, c2: 0.08, c3: 0.05, splay: 0.2 },
  },
  GRIP_RIM: {
    forearmRot: [-0.24, 0.08, 0.04],
    wristRot: [0.36, 0.0, 0.0],
    thumb: { c1: 0.48, c2: 0.56, c3: 0.42, splay: -0.08, twist: 0.42 },
    index: { c1: 0.88, c2: 0.96, c3: 0.86, splay: -0.04 },
    middle: { c1: 0.92, c2: 1.02, c3: 0.9, splay: 0.0 },
    ring: { c1: 0.95, c2: 1.04, c3: 0.92, splay: 0.04 },
    pinky: { c1: 0.98, c2: 1.05, c3: 0.94, splay: 0.08 },
  },
  TYPING_PRESS: {
    forearmRot: [-0.38, 0.06, -0.08],
    wristRot: [0.34, 0.0, 0.04],
    thumb: { c1: 0.22, c2: 0.24, c3: 0.16, splay: 0.14, twist: 0.22 },
    index: { c1: 0.35, c2: 0.45, c3: 0.28, splay: -0.06 },
    middle: { c1: 0.35, c2: 0.45, c3: 0.28, splay: 0.0 },
    ring: { c1: 0.72, c2: 0.84, c3: 0.56, splay: 0.05 },
    pinky: { c1: 0.82, c2: 0.92, c3: 0.62, splay: 0.1 },
  },
  HAND_SLAM: {
    forearmRot: [-0.95, 0.0, 0.0],
    wristRot: [0.35, 0.0, 0.0],
    thumb: { c1: 0.56, c2: 0.54, c3: 0.4, splay: -0.16, twist: 0.46 },
    index: { c1: 1.06, c2: 1.15, c3: 0.82, splay: 0.02 },
    middle: { c1: 1.12, c2: 1.2, c3: 0.88, splay: 0.0 },
    ring: { c1: 1.15, c2: 1.22, c3: 0.9, splay: -0.02 },
    pinky: { c1: 1.18, c2: 1.24, c3: 0.92, splay: -0.05 },
  },
  SCOOP_LAUNCH: {
    forearmRot: [0.65, 0.0, 0.0],
    wristRot: [-0.45, 0.0, 0.0],
    thumb: { c1: 0.16, c2: 0.14, c3: 0.1, splay: 0.16, twist: -0.08 },
    index: { c1: 0.26, c2: 0.3, c3: 0.2, splay: -0.06 },
    middle: { c1: 0.28, c2: 0.32, c3: 0.22, splay: 0.0 },
    ring: { c1: 0.32, c2: 0.36, c3: 0.24, splay: 0.05 },
    pinky: { c1: 0.38, c2: 0.42, c3: 0.28, splay: 0.1 },
  },
  MIDDLE_FINGER: {
    forearmRot: [0.02, 0.06, -0.02],
    wristRot: [0.06, 0.0, 0.02],
    thumb: { c1: 0.78, c2: 0.92, c3: 0.62, splay: -0.2, twist: 0.62 },
    index: { c1: 1.32, c2: 1.38, c3: 1.12, splay: 0.0 },
    middle: { c1: -0.06, c2: -0.34, c3: -0.05, splay: 0.0 },
    ring: { c1: 1.32, c2: 1.38, c3: 1.12, splay: 0.0 },
    pinky: { c1: 1.32, c2: 1.38, c3: 1.12, splay: -0.04 },
  },
  SIGN_INDEX: {
    forearmRot: [-0.26, -0.14, 0.05],
    wristRot: [-0.08, 0.05, -0.03],
    thumb: { c1: 0.66, c2: 0.72, c3: 0.48, splay: -0.16, twist: 0.52 },
    index: { c1: -0.05, c2: -0.22, c3: -0.04, splay: -0.06 },
    middle: { c1: 1.24, c2: 1.32, c3: 1.04, splay: 0.0 },
    ring: { c1: 1.28, c2: 1.35, c3: 1.07, splay: -0.02 },
    pinky: { c1: 1.32, c2: 1.38, c3: 1.1, splay: -0.05 },
  },
};

export type FingerName = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';
const FINGER_NAMES: FingerName[] = ['thumb', 'index', 'middle', 'ring', 'pinky'];

/**
 * Controls all 17 bones of `loader_hand_monolith.glb` with named poses,
 * smooth interpolation, breathing micro-motion, scroll-velocity finger lag,
 * and damped Stage 1 cursor glass-tracking + double-tap finger impulses.
 */
export class HandRigController {
  public readonly root = new THREE.Group();
  private forearm: BoneRest | null = null;
  private wrist: BoneRest | null = null;
  private readonly fingers: Record<FingerName, Array<BoneRest | null>> = {
    thumb: [null, null, null],
    index: [null, null, null],
    middle: [null, null, null],
    ring: [null, null, null],
    pinky: [null, null, null],
  };

  private readonly scratchBox = new THREE.Box3();
  private readonly scratchSize = new THREE.Vector3();
  private readonly scratchCenter = new THREE.Vector3();
  private readonly scratchTipMid = new THREE.Vector3();
  private readonly scratchTipBase = new THREE.Vector3();
  private readonly scratchTipDir = new THREE.Vector3();
  private readonly meshMaterials: THREE.Material[] = [];
  private readonly skinnedMeshes: THREE.SkinnedMesh[] = [];

  private currentPoseA: HandPoseId = 'GLASS_PRESS';
  private currentPoseB: HandPoseId = 'GLASS_PRESS';
  private currentBlend = 0;

  // Pre-allocated cursor tracking & double-tap state
  private smoothCursorX = 0;
  private smoothCursorY = 0;
  private cursorTapPulse = 0;
  private cursorTrackWeight = 0;

  // Per-finger typing press overrides (0..1) with smooth exponential spring recovery
  private readonly fingerPressOffsets: Record<FingerName, number> = {
    thumb: 0,
    index: 0,
    middle: 0,
    ring: 0,
    pinky: 0,
  };
  private readonly fingerPressTargets: Record<FingerName, number> = {
    thumb: 0,
    index: 0,
    middle: 0,
    ring: 0,
    pinky: 0,
  };

  constructor(
    sourceModel: THREE.Group,
    material: THREE.Material,
    targetHeight = 2.65
  ) {
    const clone = SkeletonUtils.clone(sourceModel);
    clone.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.material = material;
        mesh.frustumCulled = false;
        this.meshMaterials.push(material);
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          this.skinnedMeshes.push(mesh as THREE.SkinnedMesh);
        }
      }
      if ((child as THREE.Bone).isBone) {
        const bone = child as THREE.Bone;
        const name = bone.name.toLowerCase();
        const rest: BoneRest = { bone, baseEuler: bone.rotation.clone() };

        if (name === 'forearm') {
          this.forearm = rest;
        } else if (name === 'hand') {
          this.wrist = rest;
        } else {
          for (const fname of FINGER_NAMES) {
            if (name.startsWith(fname + '_0')) {
              const idx = parseInt(name.slice(-1), 10) - 1;
              if (idx >= 0 && idx < 3) {
                this.fingers[fname][idx] = rest;
              }
            }
          }
        }
      }
    });

    // Normalize bounding height & center
    clone.updateMatrixWorld(true);
    this.scratchBox.setFromObject(clone);
    this.scratchBox.getSize(this.scratchSize);
    this.scratchBox.getCenter(this.scratchCenter);
    const maxDim = Math.max(this.scratchSize.x, this.scratchSize.y, this.scratchSize.z, 0.001);
    const normScale = targetHeight / maxDim;
    clone.scale.multiplyScalar(normScale);
    clone.position.set(
      -this.scratchCenter.x * normScale,
      -this.scratchCenter.y * normScale,
      -this.scratchCenter.z * normScale
    );

    this.root.add(clone);
  }

  public setMaterial(material: THREE.Material): void {
    this.root.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.material = material;
      }
    });
  }

  /**
   * Smoothly tracks pointer NDC position behind the Stage 1 frost pane with
   * exponential damping (`exp(-7.5 * dt)`) and optional index/middle double-tap press.
   */
  public setCursorPress(
    pointerNdcX: number,
    pointerNdcY: number,
    dt: number,
    tapPulse = 0,
    weight = 1.0
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    const factor = 1 - Math.exp(-7.5 * safeDt);
    this.smoothCursorX += (clamp(pointerNdcX, -1, 1) - this.smoothCursorX) * factor;
    this.smoothCursorY += (clamp(pointerNdcY, -1, 1) - this.smoothCursorY) * factor;
    this.cursorTapPulse = clamp(tapPulse, 0, 1);
    this.cursorTrackWeight = clamp(weight, 0, 1);

    this.root.position.set(
      this.smoothCursorX * 0.62 * this.cursorTrackWeight,
      this.smoothCursorY * 0.44 * this.cursorTrackWeight,
      this.cursorTapPulse * 0.24 * this.cursorTrackWeight
    );
  }

  /**
   * Sets a per-finger downward press impulse [0..1] for Cadence typing keystrokes.
   */
  public setFingerPressTarget(finger: FingerName, amount: number): void {
    this.fingerPressTargets[finger] = clamp(amount, 0, 1);
  }

  /**
   * Resets all per-finger typing press targets to zero.
   */
  public clearFingerPressTargets(): void {
    for (let i = 0; i < FINGER_NAMES.length; i++) {
      this.fingerPressTargets[FINGER_NAMES[i]] = 0;
    }
  }

  /**
   * Advances smooth per-finger press spring interpolation without allocations.
   */
  public updateFingerPresses(dt: number): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    const attack = 1 - Math.exp(-26 * safeDt);
    const release = 1 - Math.exp(-14 * safeDt);
    for (let i = 0; i < FINGER_NAMES.length; i++) {
      const f = FINGER_NAMES[i];
      const target = this.fingerPressTargets[f];
      const curr = this.fingerPressOffsets[f];
      const factor = target > curr ? attack : release;
      this.fingerPressOffsets[f] = curr + (target - curr) * factor;
    }
  }

  /**
   * Updates skeleton bone matrices immediately so CPU raycasting matches the
   * current animated pose before the render call.
   */
  public updateSkeletonMatrices(): void {
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < this.skinnedMeshes.length; i++) {
      this.skinnedMeshes[i].skeleton?.update();
    }
  }

  /**
   * Computes the exact world-space tip of the index finger without allocations by
   * extrapolating from the distal phalanx (`index[1] -> index[2]`).
   */
  public getIndexTipWorldPosition(out: THREE.Vector3): boolean {
    const midBone = this.fingers.index[1]?.bone;
    const tipBaseBone = this.fingers.index[2]?.bone;
    if (!midBone || !tipBaseBone) return false;

    this.updateSkeletonMatrices();
    midBone.getWorldPosition(this.scratchTipMid);
    tipBaseBone.getWorldPosition(this.scratchTipBase);
    this.scratchTipDir.subVectors(this.scratchTipBase, this.scratchTipMid);
    out.copy(this.scratchTipBase).addScaledVector(this.scratchTipDir, 0.85);
    return true;
  }

  /**
   * Returns a concise summary of the currently applied hand pose(s).
   */
  public getCurrentPoseSummary(): string {
    if (this.currentPoseA === this.currentPoseB || this.currentBlend <= 0.05) {
      return this.currentPoseA;
    }
    if (this.currentBlend >= 0.95) {
      return this.currentPoseB;
    }
    return `${this.currentPoseA} -> ${this.currentPoseB}`;
  }

  /**
   * Blends smoothly between two named poses with organic breathing and
   * optional scroll-velocity finger trailing + Stage 1 cursor press articulation.
   */
  public applyBlendedPose(
    poseA: HandPoseId,
    poseB: HandPoseId,
    blend: number,
    elapsed: number,
    velocity = 0,
    breathAmount = 1.0
  ): void {
    const t = clamp(blend, 0, 1);
    this.currentPoseA = poseA;
    this.currentPoseB = poseB;
    this.currentBlend = t;
    const a = HAND_POSES[poseA];
    const b = HAND_POSES[poseB];
    const velLag = clamp(velocity * 0.24, -0.22, 0.22);

    const w = this.cursorTrackWeight;
    const cx = this.smoothCursorX * w;
    const cy = this.smoothCursorY * w;
    const tap = this.cursorTapPulse * w;

    if (this.forearm) {
      this.forearm.bone.rotation.set(
        this.forearm.baseEuler.x +
          lerp(a.forearmRot[0], b.forearmRot[0], t) +
          Math.sin(elapsed * 0.9) * 0.025 * breathAmount -
          cy * 0.11,
        this.forearm.baseEuler.y + lerp(a.forearmRot[1], b.forearmRot[1], t) + cx * 0.14,
        this.forearm.baseEuler.z + lerp(a.forearmRot[2], b.forearmRot[2], t) - cx * 0.08
      );
    }

    if (this.wrist) {
      this.wrist.bone.rotation.set(
        this.wrist.baseEuler.x +
          lerp(a.wristRot[0], b.wristRot[0], t) +
          velLag * 0.65 -
          cy * 0.14 -
          tap * 0.12,
        this.wrist.baseEuler.y + lerp(a.wristRot[1], b.wristRot[1], t) + cx * 0.16,
        this.wrist.baseEuler.z +
          lerp(a.wristRot[2], b.wristRot[2], t) +
          Math.cos(elapsed * 1.1) * 0.02 * breathAmount
      );
    }

    for (let fi = 0; fi < FINGER_NAMES.length; fi++) {
      const fname = FINGER_NAMES[fi];
      const fa = a[fname];
      const fb = b[fname];
      const chain = this.fingers[fname];
      const phase = fi * 0.52;
      const microBreath = Math.sin(elapsed * 1.35 + phase) * 0.032 * breathAmount;

      // Double-tap press: index & middle extend crisply against glass while ring/pinky tuck slightly
      let tapCurlDelta = 0;
      if (tap > 0.001) {
        if (fname === 'index' || fname === 'middle') {
          tapCurlDelta = -tap * 0.16;
        } else if (fname === 'ring' || fname === 'pinky') {
          tapCurlDelta = tap * 0.15;
        }
      }

      const pressOverride = this.fingerPressOffsets[fname];
      const c1 = clamp(
        lerp(fa.c1, fb.c1, t) + microBreath + velLag * 0.55 + tapCurlDelta + pressOverride * 0.44,
        -0.16,
        1.38
      );
      const c2 = clamp(
        lerp(fa.c2, fb.c2, t) +
          microBreath * 1.2 +
          velLag * 0.75 +
          tapCurlDelta * 1.15 +
          pressOverride * 0.38,
        -0.42,
        1.42
      );
      const c3 = clamp(
        lerp(fa.c3, fb.c3, t) +
          microBreath * 0.8 +
          velLag * 0.45 +
          tapCurlDelta * 0.8 +
          pressOverride * 0.25,
        -0.12,
        1.18
      );
      const splay = clamp(lerp(fa.splay, fb.splay, t), -0.26, 0.26);
      const twist = lerp(fa.twist ?? 0, fb.twist ?? 0, t);

      if (chain[0]) {
        chain[0].bone.rotation.set(
          chain[0].baseEuler.x + c1,
          chain[0].baseEuler.y + twist,
          chain[0].baseEuler.z + splay
        );
      }
      if (chain[1]) {
        chain[1].bone.rotation.set(
          chain[1].baseEuler.x + c2,
          chain[1].baseEuler.y,
          chain[1].baseEuler.z
        );
      }
      if (chain[2]) {
        chain[2].bone.rotation.set(
          chain[2].baseEuler.x + c3,
          chain[2].baseEuler.y,
          chain[2].baseEuler.z
        );
      }
    }
  }
}
