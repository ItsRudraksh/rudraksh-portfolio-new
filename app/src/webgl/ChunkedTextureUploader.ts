import * as THREE from 'three';

interface TileJob {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Stutter-free 256x256 tile-by-tile GPU texture uploader modeled after
 * why.zero.university's ChunkedTextureUploader. Prevents 60 FPS drops on
 * AMD Vega 7 iGPU when uploading the 2560x1440 / 4K isometric Citadel plate.
 */
export class ChunkedTextureUploader {
  private queue: TileJob[] = [];
  private sourceBitmap: ImageBitmap | null = null;
  private texture: THREE.Texture | null = null;
  private webglTex: WebGLTexture | null = null;
  private gl: WebGL2RenderingContext | null = null;
  public isComplete = false;

  public async prepare(
    renderer: THREE.WebGLRenderer,
    url: string,
    tileSize = 256
  ): Promise<THREE.Texture> {
    const res = await fetch(url);
    const blob = await res.blob();
    const bitmap = await createImageBitmap(blob, {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    });

    this.sourceBitmap = bitmap;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    this.gl = gl;

    const tex = new THREE.Texture();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;

    const webglTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, webglTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.SRGB8_ALPHA8, bitmap.width, bitmap.height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);

    // Register raw WebGLTexture inside Three.js renderer properties cache
    const props = renderer.properties.get(tex) as {
      __webglTexture?: WebGLTexture;
      __webglInit?: boolean;
    };
    props.__webglTexture = webglTex;
    props.__webglInit = true;

    this.texture = tex;
    this.webglTex = webglTex;

    for (let y = 0; y < bitmap.height; y += tileSize) {
      for (let x = 0; x < bitmap.width; x += tileSize) {
        this.queue.push({
          x,
          y,
          w: Math.min(tileSize, bitmap.width - x),
          h: Math.min(tileSize, bitmap.height - y),
        });
      }
    }

    return tex;
  }

  /** Upload `tilesPerFrame` chunks during idle/early-stage frames */
  public tickUpload(tilesPerFrame = 3): void {
    if (this.isComplete || !this.gl || !this.webglTex || !this.sourceBitmap) return;
    if (this.queue.length === 0) {
      this.isComplete = true;
      return;
    }

    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.webglTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

    const count = Math.min(tilesPerFrame, this.queue.length);
    for (let i = 0; i < count; i++) {
      const job = this.queue.shift()!;
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, this.sourceBitmap.width);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, job.x);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, job.y);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        job.x,
        job.y,
        job.w,
        job.h,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        this.sourceBitmap
      );
    }

    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    gl.bindTexture(gl.TEXTURE_2D, null);

    if (this.queue.length === 0) {
      this.isComplete = true;
      this.sourceBitmap.close();
      this.sourceBitmap = null;
    }
  }

  public flushAll(): void {
    while (!this.isComplete) {
      this.tickUpload(64);
    }
  }

  public dispose(): void {
    this.sourceBitmap?.close();
    this.texture?.dispose();
  }
}
