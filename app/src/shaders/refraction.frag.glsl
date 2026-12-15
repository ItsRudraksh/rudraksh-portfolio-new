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
  if (!gl_FrontFacing) {
    N = -N;
  }
  vec3 V = normalize(vViewDir);

  float ndotv = clamp(dot(N, V), 0.0, 1.0);

  // Schlick Fresnel (eta = 2.40) + sharp grazing rim dispersion (zero flat-face grey wash)
  float fresnel = 0.1695 + (1.0 - 0.1695) * pow(1.0 - ndotv, 5.0);
  float grazingRim = pow(1.0 - ndotv, 3.4);

  // Snell refraction + Cauchy RGB spectral edge dispersion (IOR 2.32 / 2.40 / 2.52)
  vec3 refrR = refract(-V, N, 1.0 / 2.32);
  vec3 refrG = refract(-V, N, 1.0 / 2.40);
  vec3 refrB = refract(-V, N, 1.0 / 2.52);
  vec3 reflVec = reflect(-V, N);

  vec3 rayR = mix(reflVec, refrR, step(0.0001, dot(refrR, refrR)));
  vec3 rayG = mix(reflVec, refrG, step(0.0001, dot(refrG, refrG)));
  vec3 rayB = mix(reflVec, refrB, step(0.0001, dot(refrB, refrB)));

  float caScale = 0.105 * (0.78 + uChromaticAberration * 0.95);
  vec2 uvR = clamp(screenUv + rayR.xy * caScale, vec2(0.002), vec2(0.998));
  vec2 uvG = clamp(screenUv + rayG.xy * caScale, vec2(0.002), vec2(0.998));
  vec2 uvB = clamp(screenUv + rayB.xy * caScale, vec2(0.002), vec2(0.998));

  // Razor-clear interior optical transmission (0.0..0.55 LOD)
  float lod = clamp((1.0 - ndotv) * 0.32 + uRoughness * 1.4, 0.0, 0.55);
  float r = textureLod(tScene, uvR, lod).r;
  float g = textureLod(tScene, uvG, lod * 0.85).g;
  float b = textureLod(tScene, uvB, lod).b;

  // Volumetric Beer-Lambert absorption: crystal-clear ruby tint in interiors, rich crimson bevels
  float thickness = mix(0.28, 1.05, pow(ndotv, 1.1));
  vec3 absorption = exp(-vec3(0.18, 0.95, 0.72) * thickness);
  vec3 refracted = vec3(r, g, b) * absorption * 1.32;

  // Grazing specular facet glints
  vec3 L1 = normalize(vec3(-0.48, 0.74, 0.55));
  vec3 H1 = normalize(L1 + V);
  float spec1 = pow(max(dot(N, H1), 0.0), 185.0);

  vec3 L2 = normalize(vec3(0.62, -0.35, 0.48));
  vec3 H2 = normalize(L2 + V);
  float spec2 = pow(max(dot(N, H2), 0.0), 120.0);

  float edgeSpecMask = 0.2 + 0.8 * grazingRim;
  float shimmer = 0.94 + 0.06 * sin(uTime * 1.9 + N.x * 4.0);
  vec3 prismRim = mix(vec3(1.0, 0.24, 0.42), vec3(0.62, 0.94, 1.0), clamp(reflVec.x * 0.5 + 0.5, 0.0, 1.0));

  vec3 glassCol = refracted
    + prismRim * grazingRim * 0.92 * shimmer
    + vec3(1.42, 1.18, 1.24) * spec1 * 1.2 * edgeSpecMask
    + vec3(1.2, 0.68, 0.82) * spec2 * 0.78 * edgeSpecMask;

  gl_FragColor = vec4(glassCol, 0.97);
}
