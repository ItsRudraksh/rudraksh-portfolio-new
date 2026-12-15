import * as THREE from 'three';
import textFocusBlurFrag from '../shaders/textFocusBlur.frag.glsl?raw';
import { buildHeadlineAtlas, type NarrativeBeat } from './HeadlineAtlas';

const TEXT_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * Center-stage 3D WebGL narrative typography plane.
 * Position in world space (e.g. z = -0.35 behind glass shards or inside clouds)
 * so hands, prism shards, and clouds physically interleave with the letters.
 */
export class WorldNarrativeText {
  public readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private beats: Record<string, NarrativeBeat>;
  private activeBeatId: string | null = null;
  private progress = 0;
  private disposed = false;

  constructor(maxBlur = 6.0, liteMode = false) {
    const { texture, beats } = buildHeadlineAtlas();
    this.beats = beats;

    this.material = new THREE.ShaderMaterial({
      vertexShader: TEXT_VERT,
      fragmentShader: liteMode
        ? `#define LITE_TEXT
${textFocusBlurFrag}`
        : textFocusBlurFrag,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      uniforms: {
        uTexture: { value: texture },
        uMaxBlur: { value: maxBlur },
        uProgress: { value: 0 },
        uScrollVelocity: { value: 0 },
        uAtlasOffset: { value: new THREE.Vector2(0, 0) },
        uAtlasScale: { value: new THREE.Vector2(0.5, 0.25) },
        uNoiseSeed: { value: 1.73 },
        uAspect: { value: 2.0 },
        uOpacity: { value: 1.0 },
      },
    });

    const geo = new THREE.PlaneGeometry(5.6, 2.8);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.renderOrder = 4;
    this.mesh.frustumCulled = false;

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!this.disposed) this.refreshAtlas();
      });
    }
  }

  public refreshAtlas(): void {
    if (this.disposed) return;
    const prevTex = this.material.uniforms.uTexture.value as THREE.Texture | null;
    const { texture, beats } = buildHeadlineAtlas();
    this.beats = beats;
    this.material.uniforms.uTexture.value = texture;
    if (this.activeBeatId && this.beats[this.activeBeatId]) {
      const beat = this.beats[this.activeBeatId];
      this.material.uniforms.uAtlasOffset.value.copy(beat.uvOffset);
      this.material.uniforms.uAtlasScale.value.copy(beat.uvScale);
    }
    prevTex?.dispose();
  }

  public setAspectScale(viewportAspect: number): void {
    const scale = viewportAspect < 1.0 ? Math.max(0.42, Math.min(1.0, viewportAspect * 1.15)) : 1.0;
    this.mesh.scale.setScalar(scale);
  }

  public setBeat(
    beatId: string | null,
    localProgress: number,
    scrollVelocity: number,
    worldPos?: THREE.Vector3
  ): void {
    if (!beatId || !this.beats[beatId]) {
      this.mesh.visible = false;
      this.activeBeatId = null;
      return;
    }

    const beat = this.beats[beatId];
    if (this.activeBeatId !== beatId) {
      this.activeBeatId = beatId;
      this.material.uniforms.uAtlasOffset.value.copy(beat.uvOffset);
      this.material.uniforms.uAtlasScale.value.copy(beat.uvScale);
      this.material.uniforms.uAspect.value = beat.aspect;
      this.material.uniforms.uNoiseSeed.value = (beatId.length * 1.37) % 10;
    }

    // Smooth outExpo reveal on entry, soft fade at end of beat
    const clamped = Math.max(0, Math.min(1, localProgress));
    const enter = 1 - Math.pow(2, -10 * Math.min(1, clamped * 1.65));
    const exitFade = clamped > 0.84 ? 1 - (clamped - 0.84) / 0.16 : 1;

    this.progress = enter;
    this.material.uniforms.uProgress.value = this.progress;
    this.material.uniforms.uOpacity.value = Math.max(0, exitFade);
    this.material.uniforms.uScrollVelocity.value = scrollVelocity;
    this.mesh.visible = exitFade > 0.01;

    if (worldPos) {
      this.mesh.position.copy(worldPos);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh.geometry.dispose();
    (this.material.uniforms.uTexture.value as THREE.Texture).dispose();
    this.material.dispose();
  }
}
