import * as THREE from 'three';
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import fullscreenVert from '../shaders/fullscreen.vert.glsl';
import compositeFrag from '../shaders/composite.frag.glsl';

/**
 * Selective HDR post-processing composite pipeline powered by pmndrs/postprocessing.
 * Blends adjacent stage FBOs in linear HDR space, applies radial breach aberration,
 * sunlit whiteout flashes, and runs mipmap HDR Bloom, Vignette, Film Grain, and ACES Filmic.
 */
export class PostCompositePass {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadGeo = new THREE.PlaneGeometry(2, 2);
  private readonly material: THREE.ShaderMaterial;

  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly effectPass: EffectPass;
  private readonly bloomEffect: BloomEffect;
  private readonly vignetteEffect: VignetteEffect;
  private readonly noiseEffect: NoiseEffect;
  private readonly toneMappingEffect: ToneMappingEffect;

  constructor(
    renderer: THREE.WebGLRenderer,
    _width: number,
    _height: number,
    _dpr: number,
    frameBufferType: THREE.TextureDataType = THREE.HalfFloatType
  ) {
    this.material = new THREE.ShaderMaterial({
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tStageA: { value: null },
        tStageB: { value: null },
        uBlend: { value: 0 },
        uWarpAberration: { value: 0 },
        uExposure: { value: 1.08 },
        uOpticalPulse: { value: 0 },
        uWhiteout: { value: 0 },
      },
      vertexShader: fullscreenVert,
      fragmentShader: compositeFrag,
    });

    const quad = new THREE.Mesh(this.quadGeo, this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);

    this.composer = new EffectComposer(renderer, {
      frameBufferType,
      multisampling: 0,
    });

    this.bloomEffect = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 1.0,
      luminanceSmoothing: 0.18,
      intensity: 0.65,
      radius: 0.78,
    });
    this.vignetteEffect = new VignetteEffect({
      darkness: 0.36,
      offset: 0.35,
    });
    this.noiseEffect = new NoiseEffect({
      premultiply: true,
    });
    this.noiseEffect.blendMode.opacity.value = 0.032;
    this.toneMappingEffect = new ToneMappingEffect({
      mode: ToneMappingMode.ACES_FILMIC,
    });

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.effectPass = new EffectPass(
      this.camera,
      this.bloomEffect,
      this.vignetteEffect,
      this.noiseEffect,
      this.toneMappingEffect
    );

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.effectPass);
  }

  public precompile(renderer: THREE.WebGLRenderer): void {
    renderer.compile(this.scene, this.camera);
  }

  public resize(width: number, height: number, _dpr: number): void {
    this.composer.setSize(Math.max(1, Math.floor(width)), Math.max(1, Math.floor(height)), false);
  }

  public render(
    _renderer: THREE.WebGLRenderer,
    texA: THREE.Texture,
    texB: THREE.Texture,
    blend: number,
    dt: number,
    vignetteStrength: number,
    warpAberration: number,
    exposure: number,
    opticalPulse = 0,
    whiteout = 0
  ): void {
    this.material.uniforms.tStageA.value = texA;
    this.material.uniforms.tStageB.value = texB;
    this.material.uniforms.uBlend.value = blend;
    this.material.uniforms.uWarpAberration.value = warpAberration;
    this.material.uniforms.uExposure.value = exposure;
    this.material.uniforms.uOpticalPulse.value = opticalPulse;
    this.material.uniforms.uWhiteout.value = whiteout;

    this.vignetteEffect.darkness = vignetteStrength;

    this.composer.render(dt);
  }

  public dispose(): void {
    this.composer.dispose();
    this.quadGeo.dispose();
    this.material.dispose();
  }
}
