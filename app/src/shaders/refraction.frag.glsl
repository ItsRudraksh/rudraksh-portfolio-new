precision highp float;

uniform sampler2D tScene;
uniform vec2 uResolution;
uniform float uChromaticAberration;
uniform float uRoughness;
uniform float uTime;

varying vec3 vNormalView;
varying vec3 vViewDir;

void main() {
  vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  vec3 N = normalize(vNormalView);
  vec3 V = normalize(vViewDir);

  float ndotv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndotv, 2.8);

  // Smooth optical Cauchy RGB dispersion with mipmapped textureLod blur
  vec2 refrOffset = N.xy * 0.042;
  float ca = uChromaticAberration * (0.38 + fresnel * 1.15);
  float lod = clamp(fresnel * 2.6 + uRoughness * 1.1, 0.0, 3.6);

  vec2 uvR = clamp(screenUv + refrOffset * (1.0 + ca), vec2(0.002), vec2(0.998));
  vec2 uvG = clamp(screenUv + refrOffset, vec2(0.002), vec2(0.998));
  vec2 uvB = clamp(screenUv + refrOffset * (1.0 - ca), vec2(0.002), vec2(0.998));

  float r = textureLod(tScene, uvR, lod).r;
  float g = textureLod(tScene, uvG, lod * 0.85).g;
  float b = textureLod(tScene, uvB, lod).b;

  // Grazing bevel specular glints (> 1.15 HDR) without washing out flat front faces
  vec3 L1 = normalize(vec3(-0.48, 0.74, 0.55));
  vec3 H1 = normalize(L1 + V);
  float spec1 = pow(max(dot(N, H1), 0.0), 160.0);

  vec3 L2 = normalize(vec3(0.62, -0.35, 0.48));
  vec3 H2 = normalize(L2 + V);
  float spec2 = pow(max(dot(N, H2), 0.0), 110.0);

  float edgeSpecMask = 0.28 + 0.72 * fresnel;
  float shimmer = 0.94 + 0.06 * sin(uTime * 1.9 + N.x * 4.0);
  vec3 prismRim = mix(vec3(1.0, 0.42, 0.54), vec3(0.55, 0.96, 1.0), clamp(N.x * 0.5 + 0.5, 0.0, 1.0));

  vec3 refracted = vec3(r, g, b) * 1.12;
  vec3 glassCol = refracted
    + prismRim * fresnel * 0.65 * shimmer
    + vec3(1.35, 1.18, 1.22) * spec1 * 1.05 * edgeSpecMask
    + vec3(1.15, 0.78, 0.88) * spec2 * 0.65 * edgeSpecMask;

  gl_FragColor = vec4(glassCol, 0.96);
}
