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
};

type FingerName = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';
const FINGER_NAMES: FingerName[] = ['thumb', 'index', 'middle', 'ring', 'pinky'];

/**
 * Controls all 17 bones of `loader_hand_monolith.glb` with named poses,
 * smooth interpolation, breathing micro-motion, and scroll-velocity finger lag.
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
  private readonly meshMaterials: THREE.Material[] = [];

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
   * Blends smoothly between two named poses with organic breathing and
   * optional scroll-velocity finger trailing.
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
    const a = HAND_POSES[poseA];
    const b = HAND_POSES[poseB];
    const velLag = clamp(velocity * 0.24, -0.22, 0.22);

    if (this.forearm) {
      this.forearm.bone.rotation.set(
        this.forearm.baseEuler.x + lerp(a.forearmRot[0], b.forearmRot[0], t) + Math.sin(elapsed * 0.9) * 0.025 * breathAmount,
        this.forearm.baseEuler.y + lerp(a.forearmRot[1], b.forearmRot[1], t),
        this.forearm.baseEuler.z + lerp(a.forearmRot[2], b.forearmRot[2], t)
      );
    }

    if (this.wrist) {
      this.wrist.bone.rotation.set(
        this.wrist.baseEuler.x + lerp(a.wristRot[0], b.wristRot[0], t) + velLag * 0.65,
        this.wrist.baseEuler.y + lerp(a.wristRot[1], b.wristRot[1], t),
        this.wrist.baseEuler.z + lerp(a.wristRot[2], b.wristRot[2], t) + Math.cos(elapsed * 1.1) * 0.02 * breathAmount
      );
    }

    for (let fi = 0; fi < FINGER_NAMES.length; fi++) {
      const fname = FINGER_NAMES[fi];
      const fa = a[fname];
      const fb = b[fname];
      const chain = this.fingers[fname];
      const phase = fi * 0.52;
      const microBreath = Math.sin(elapsed * 1.35 + phase) * 0.032 * breathAmount;

      const c1 = clamp(lerp(fa.c1, fb.c1, t) + microBreath + velLag * 0.55, -0.1, 1.35);
      const c2 = clamp(lerp(fa.c2, fb.c2, t) + microBreath * 1.2 + velLag * 0.75, -0.05, 1.38);
      const c3 = clamp(lerp(fa.c3, fb.c3, t) + microBreath * 0.8 + velLag * 0.45, -0.05, 1.15);
      const splay = clamp(lerp(fa.splay, fb.splay, t), -0.22, 0.22);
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
