precision highp float;

uniform sampler2D tFrost;
uniform sampler2D tFrostNormal;
uniform sampler2D tTrail;
uniform sampler2D tScene;
uniform float uRevealProgress;
uniform float uAspect;
uniform float uTime;

varying vec2 vUv;

void main() {
  float trailMelt = texture2D(tTrail, vUv).r;
  float melt = clamp(trailMelt + uRevealProgress, 0.0, 1.0);

  // Seamless mirrored aspect-corrected frost coordinates
  vec2 frostUv = (vUv - 0.5) * vec2(max(uAspect, 1.0), max(1.0 / max(uAspect, 0.01), 1.0)) * 0.92 + 0.5;
  vec3 rawN = texture2D(tFrostNormal, frostUv).rgb * 2.0 - 1.0;
  vec3 rawN2 = texture2D(tFrostNormal, frostUv * 1.85 + vec2(0.27, 0.41)).rgb * 2.0 - 1.0;
  vec2 normalDelta = rawN.xy * 0.68 + rawN2.xy * 0.32;

  // Wet glacial rim normal distortion around melted opening
  float revealMask = smoothstep(0.22, 0.60, melt);
  float edgeBand = smoothstep(0.06, 0.38, revealMask) * (1.0 - smoothstep(0.56, 0.94, revealMask));
  vec2 n = normalDelta * (0.036 * (1.0 - melt * 0.85) + edgeBand * 0.028);

  vec2 sceneUv = clamp(vUv + n, vec2(0.002), vec2(0.998));
  vec3 sceneCol = texture2D(tScene, sceneUv).rgb;

  // Deep moody obsidian-slate frost sheet (meanLuma ~50..75 after ACES)
  float frostTex = texture2D(tFrost, frostUv).r;
  float frostDetail = texture2D(tFrost, frostUv * 2.15 - vec2(0.24, 0.12)).r;
  float iceDensity = mix(frostTex, frostDetail, 0.36);

  vec3 N = normalize(vec3(normalDelta * 1.65, 1.0));
  vec3 lightDir = normalize(vec3(-0.35, 0.65, 0.68));
  float spec = pow(max(dot(N, lightDir), 0.0), 36.0) * 0.55;

  vec2 centered = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
  float centerRadial = exp(-dot(centered, centered) * 10.5);
  vec3 iceBase = mix(vec3(0.012, 0.032, 0.042), vec3(0.082, 0.15, 0.17), iceDensity);
  vec3 frostCol = iceBase + vec3(0.008, 0.075, 0.056) * centerRadial * 0.22 + vec3(0.75, 0.95, 1.0) * spec;

  // Crisp #10E080 glow along the seeded central crystalline fracture ring
  float fractureGlow = smoothstep(0.06, 0.18, trailMelt) * (1.0 - smoothstep(0.18, 0.42, trailMelt));
  frostCol += vec3(0.03, 1.05, 0.44) * fractureGlow * 0.55;

  // Darkened wet ice bevel + HDR #10E080 melted ring edge (> 1.35 for optical bloom halo)
  frostCol *= 1.0 - edgeBand * 0.38;
  vec3 col = mix(frostCol, sceneCol, revealMask);
  col += vec3(0.04, 1.75, 0.72) * edgeBand * (1.0 + 0.12 * sin(uTime * 3.0));

  gl_FragColor = vec4(col, 1.0);
}
