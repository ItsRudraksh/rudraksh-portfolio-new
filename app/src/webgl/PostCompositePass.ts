import * as THREE from 'three';
import fullscreenVert from '../shaders/fullscreen.vert.glsl';
import compositeFrag from '../shaders/composite.frag.glsl';

/**
 * Single-pass final film composite pass.
 * Blends adjacent stage FBOs seamlessly, applies optional radial breach aberration,
 * vignette, 2.5% animated film grain, and final ACES Filmic + sRGB output encoding.
 */
export class PostCompositePass {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadGeo = new THREE.PlaneGeometry(2, 2);
  private readonly material: THREE.ShaderMaterial;

  constructor(width: number, height: number, dpr: number) {
    this.material = new THREE.ShaderMaterial({
      toneMapped: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tStageA: { value: null },
        tStageB: { value: null },
        uBlend: { value: 0 },
        uTime: { value: 0 },
        uGrainIntensity: { value: 0.025 },
        uVignetteStrength: { value: 0.34 },
        uWarpAberration: { value: 0 },
        uResolution: { value: new THREE.Vector2(width * dpr, height * dpr) },
      },
      vertexShader: fullscreenVert,
      fragmentShader: compositeFrag,
    });

    const quad = new THREE.Mesh(this.quadGeo, this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  public precompile(renderer: THREE.WebGLRenderer): void {
    renderer.compile(this.scene, this.camera);
  }

  public resize(width: number, height: number, dpr: number): void {
    (this.material.uniforms.uResolution.value as THREE.Vector2).set(
      Math.max(1, Math.floor(width * dpr)),
      Math.max(1, Math.floor(height * dpr))
    );
  }

  public render(
    renderer: THREE.WebGLRenderer,
    texA: THREE.Texture,
    texB: THREE.Texture,
    blend: number,
    elapsed: number,
    vignetteStrength: number,
    warpAberration: number
  ): void {
    this.material.uniforms.tStageA.value = texA;
    this.material.uniforms.tStageB.value = texB;
    this.material.uniforms.uBlend.value = blend;
    this.material.uniforms.uTime.value = elapsed;
    this.material.uniforms.uVignetteStrength.value = vignetteStrength;
    this.material.uniforms.uWarpAberration.value = warpAberration;

    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.quadGeo.dispose();
    this.material.dispose();
  }
}
