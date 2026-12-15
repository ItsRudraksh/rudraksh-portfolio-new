import * as THREE from 'three';

export interface XRaySharedUniforms {
  uLensNdc: { value: THREE.Vector2 };
  uLensRadius: { value: number };
  uResolution: { value: THREE.Vector2 };
  uAspect: { value: number };
  uTime: { value: number };
  tNoiseLut: { value: THREE.Texture };
  _fallbackNoiseLut: THREE.DataTexture;
}

function createFallbackNoiseLut(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n1 = Math.floor((Math.sin(x * 0.31) * Math.cos(y * 0.29) * 0.5 + 0.5) * 255);
      const n2 = Math.floor((Math.sin(x * 0.67 + y * 0.43) * 0.5 + 0.5) * 255);
      data[idx] = n1;
      data[idx + 1] = n2;
      data[idx + 2] = Math.floor((n1 + n2) * 0.5);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createXRaySharedUniforms(pixelW: number, pixelH: number): XRaySharedUniforms {
  const fallback = createFallbackNoiseLut();
  return {
    uLensNdc: { value: new THREE.Vector2(0, 0) },
    uLensRadius: { value: 0 },
    uResolution: { value: new THREE.Vector2(Math.max(1, pixelW), Math.max(1, pixelH)) },
    uAspect: { value: pixelW / Math.max(pixelH, 1) },
    uTime: { value: 0 },
    tNoiseLut: { value: fallback },
    _fallbackNoiseLut: fallback,
  };
}

export function disposeXRaySharedUniforms(uniforms: XRaySharedUniforms): void {
  uniforms._fallbackNoiseLut.dispose();
}

const SHARED_XRAY_PARS_FRAG = /* glsl */ `
uniform vec2 uLensNdc;
uniform float uLensRadius;
uniform vec2 uResolution;
uniform float uAspect;
uniform float uTime;
uniform sampler2D tNoiseLut;

void evalMercuryXRayLens(out float insideLens, out float mercuryRing, out vec2 localDelta) {
  vec2 fragNdc = (gl_FragCoord.xy / max(uResolution, vec2(1.0))) * 2.0 - 1.0;
  vec2 d = fragNdc - uLensNdc;
  d.x *= uAspect;
  localDelta = d;
  float ang = atan(d.y, d.x);
  float wobble = sin(ang * 5.0 + uTime * 3.4) * 0.0055
               + cos(ang * 3.0 - uTime * 2.6) * 0.0045;
  float r = length(d) + wobble;
  float activeMask = smoothstep(0.004, 0.022, uLensRadius);
  insideLens = (1.0 - smoothstep(uLensRadius - 0.006, uLensRadius + 0.002, r)) * activeMask;
  mercuryRing = exp(-pow((r - uLensRadius) / 0.0028, 2.0)) * activeMask;
}
`;

const HAND_XRAY_CIRCUIT_FN = /* glsl */ `
vec3 evalHandCyborgEndo(vec3 localPos, float t, sampler2D noiseLut) {
  vec2 uvA = localPos.xy * 1.85 + vec2(0.12, -0.08);
  vec2 uvB = localPos.yz * 2.45 + vec2(-0.23, 0.19);
  vec3 nA = texture2D(noiseLut, uvA).rgb;
  vec3 nB = texture2D(noiseLut, uvB * 1.8 - vec2(t * 0.015, 0.0)).rgb;

  // Organic neural veins from dual-octave FBM LUT ridge distance
  float ridge1 = 1.0 - smoothstep(0.0, 0.026, abs(nA.r - 0.5));
  float ridge2 = 1.0 - smoothstep(0.0, 0.020, abs(nB.g - 0.52));
  float neuralVein = max(ridge1, ridge2 * 0.82);

  // Geometric orthogonal + 45-deg PCB bus traces mapped across anatomy
  vec2 pcbGrid = localPos.xy * 18.0;
  vec2 fGrid = abs(fract(pcbGrid) - 0.5);
  float orthoTrace = 1.0 - smoothstep(0.014, 0.042, min(fGrid.x, fGrid.y));
  vec2 diagGrid = vec2(localPos.x + localPos.y, localPos.x - localPos.y) * 13.0;
  vec2 fDiag = abs(fract(diagGrid) - 0.5);
  float diagTrace = 1.0 - smoothstep(0.012, 0.038, min(fDiag.x, fDiag.y));
  float traceMask = smoothstep(0.42, 0.68, nA.b);
  float pcbTrace = max(orthoTrace, diagTrace * 0.78) * traceMask;

  // Glowing solder node pads at trace intersections
  float nodeDist = length(fGrid);
  float nodePad = (1.0 - smoothstep(0.035, 0.08, nodeDist)) * traceMask;

  float pulseWave = 0.70 + 0.30 * sin(length(localPos) * 10.5 - t * 4.6 + nA.g * 3.0);
  vec3 endoChassis = vec3(0.008, 0.018, 0.016) + vec3(0.012, 0.045, 0.035) * nB.r;
  vec3 emeraldHdri = vec3(0.12, 0.72, 0.52) * 1.95 * pulseWave;
  vec3 nodeCore = vec3(0.55, 0.92, 0.82) * 1.55;

  return endoChassis
       + emeraldHdri * (neuralVein * 0.9 + pcbTrace * 0.85)
       + nodeCore * nodePad * 0.75;
}
`;

/**
 * Patches Stages 2-4 `MeshStandardMaterial` hands with the circular liquid-mercury
 * X-Ray cyborg endo-circuit vein shader.
 */
export function applyHandXRayToStandardMaterial(
  mat: THREE.MeshStandardMaterial,
  uniforms: XRaySharedUniforms
): void {
  if (mat.userData.v6HandXrayPatched) return;
  mat.userData.v6HandXrayPatched = true;
  mat.customProgramCacheKey = () => 'v6-hand-xray-v1';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLensNdc = uniforms.uLensNdc;
    shader.uniforms.uLensRadius = uniforms.uLensRadius;
    shader.uniforms.uResolution = uniforms.uResolution;
    shader.uniforms.uAspect = uniforms.uAspect;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.tNoiseLut = uniforms.tNoiseLut;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vXrayLocalPos;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vXrayLocalPos = transformed;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vXrayLocalPos;
${SHARED_XRAY_PARS_FRAG}
${HAND_XRAY_CIRCUIT_FN}`
      )
      .replace(
        '#include <opaque_fragment>',
        `if (uLensRadius > 0.004) {
  float insideLens;
  float mercuryRing;
  vec2 lensD;
  evalMercuryXRayLens(insideLens, mercuryRing, lensD);
  if (insideLens > 0.001 || mercuryRing > 0.001) {
    vec3 endoCol = evalHandCyborgEndo(vXrayLocalPos, uTime, tNoiseLut);
    outgoingLight = mix(outgoingLight, endoCol, insideLens);
    float specShimmer = 0.82 + 0.18 * sin(atan(lensD.y, lensD.x) * 6.0 + uTime * 4.2);
    vec3 mercuryCol = (vec3(0.62, 0.78, 0.80) * 1.15 + vec3(0.12, 0.72, 0.52) * 0.9) * specShimmer;
    outgoingLight += mercuryCol * mercuryRing;
  }
}
#include <opaque_fragment>`
      );
  };
  mat.needsUpdate = true;
}

/**
 * Converts geometry to non-indexed and populates per-triangle `aBarycentric`
 * coordinates so Citadel stone/titanium/emerald materials can dissolve cleanly
 * into anti-aliased emerald wireframes inside the X-Ray lens.
 */
export function attachBarycentricAttribute(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const posAttr = nonIndexed.getAttribute('position');
  if (!posAttr) return nonIndexed;

  const count = posAttr.count;
  const bary = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 3) {
    // Vertex 0: (1, 0, 0)
    bary[i * 3] = 1;
    bary[i * 3 + 1] = 0;
    bary[i * 3 + 2] = 0;
    // Vertex 1: (0, 1, 0)
    if (i + 1 < count) {
      bary[(i + 1) * 3] = 0;
      bary[(i + 1) * 3 + 1] = 1;
      bary[(i + 1) * 3 + 2] = 0;
    }
    // Vertex 2: (0, 0, 1)
    if (i + 2 < count) {
      bary[(i + 2) * 3] = 0;
      bary[(i + 2) * 3 + 1] = 0;
      bary[(i + 2) * 3 + 2] = 1;
    }
  }
  nonIndexed.setAttribute('aBarycentric', new THREE.BufferAttribute(bary, 3));
  return nonIndexed;
}

/**
 * Patches Citadel island & landmark materials via `onBeforeCompile` so inside
 * the X-Ray lens basalt/obsidian dissolves into live emerald barycentric
 * wireframe + cavity AO shading + liquid-mercury border ring.
 */
export function applyCitadelXRayToMaterial(
  mat: THREE.MeshStandardMaterial,
  uniforms: XRaySharedUniforms
): void {
  if (mat.userData.v6CitadelXrayPatched) return;
  mat.userData.v6CitadelXrayPatched = true;
  mat.customProgramCacheKey = () => 'v6-citadel-xray-v1';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLensNdc = uniforms.uLensNdc;
    shader.uniforms.uLensRadius = uniforms.uLensRadius;
    shader.uniforms.uResolution = uniforms.uResolution;
    shader.uniforms.uAspect = uniforms.uAspect;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.tNoiseLut = uniforms.tNoiseLut;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 aBarycentric;
varying vec3 vBarycentric;
varying vec3 vXrayWorldPos;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vBarycentric = aBarycentric;
vXrayWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vBarycentric;
varying vec3 vXrayWorldPos;
${SHARED_XRAY_PARS_FRAG}`
      )
      .replace(
        '#include <opaque_fragment>',
        `if (uLensRadius > 0.004) {
  float insideLens;
  float mercuryRing;
  vec2 lensD;
  evalMercuryXRayLens(insideLens, mercuryRing, lensD);
  if (insideLens > 0.001 || mercuryRing > 0.001) {
    vec3 fw = fwidth(vBarycentric);
    vec3 edgeA = smoothstep(vec3(0.0), fw * 1.45, vBarycentric);
    float wire = 1.0 - min(min(edgeA.x, edgeA.y), edgeA.z);

    float lum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
    float cavityAo = clamp(0.16 + lum * 0.55, 0.12, 0.92);
    float scanLine = 0.78 + 0.22 * sin(vXrayWorldPos.y * 12.0 - uTime * 3.2);
    float lutTex = texture2D(tNoiseLut, vXrayWorldPos.xz * 0.32).r;

    vec3 aoBase = vec3(0.015, 0.036, 0.032) * (0.65 + 0.55 * cavityAo)
                + vec3(0.02, 0.12, 0.09) * lutTex * cavityAo;
    vec3 emeraldWire = vec3(0.12, 0.72, 0.52) * wire * 2.15 * scanLine;
    vec3 xrayCol = aoBase + emeraldWire;

    outgoingLight = mix(outgoingLight, xrayCol, insideLens);
    float specShimmer = 0.82 + 0.18 * sin(atan(lensD.y, lensD.x) * 6.0 + uTime * 4.2);
    vec3 mercuryCol = (vec3(0.62, 0.78, 0.80) * 1.15 + vec3(0.12, 0.72, 0.52) * 0.9) * specShimmer;
    outgoingLight += mercuryCol * mercuryRing;
  }
}
#include <opaque_fragment>`
      );
  };
  mat.needsUpdate = true;
}
