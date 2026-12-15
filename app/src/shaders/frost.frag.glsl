precision highp float;

uniform sampler2D tFrost;
uniform sampler2D tFrostNormal;
uniform sampler2D tTrail;
uniform sampler2D tScene;
uniform float uRevealProgress;
uniform float uAspect;
uniform float uTime;
uniform float uGuideOpacity;

varying vec2 vUv;

void main() {
  float trailMelt = texture2D(tTrail, vUv).r;
  float melt = clamp(trailMelt + uRevealProgress, 0.0, 1.0);

  // Aspect-corrected frost UVs
  vec2 frostUv = (vUv - 0.5) * vec2(max(uAspect, 1.0), max(1.0 / max(uAspect, 0.01), 1.0)) * 0.92 + 0.5;
  vec3 rawN = texture2D(tFrostNormal, frostUv).rgb * 2.0 - 1.0;
  vec3 rawN2 = texture2D(tFrostNormal, frostUv * 1.85 + vec2(0.27, 0.41)).rgb * 2.0 - 1.0;
  vec2 normalDelta = rawN.xy * 0.65 + rawN2.xy * 0.35;

  // Soft optical glass refraction around melted opening
  float revealMask = smoothstep(0.24, 0.64, melt);
  vec2 n = normalDelta * (0.028 * (1.0 - revealMask));

  vec2 sceneUv = clamp(vUv + n, vec2(0.002), vec2(0.998));
  vec3 sceneCol = texture2D(tScene, sceneUv).rgb;

  // Soft matte crystalline frost (cool slate-mist glass, zero thick green worms)
  float frostTex = texture2D(tFrost, frostUv).r;
  float frostDetail = texture2D(tFrost, frostUv * 2.1 - vec2(0.18, 0.09)).r;
  float iceDensity = mix(frostTex, frostDetail, 0.38);

  vec3 N = normalize(vec3(normalDelta * 1.25, 1.0));
  vec3 lightDir = normalize(vec3(-0.35, 0.65, 0.68));
  float spec = pow(max(dot(N, lightDir), 0.0), 28.0) * 0.22;

  vec2 centered = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
  float r = length(centered);
  float centerRadial = exp(-dot(centered, centered) * 3.2);

  // Matte crystalline frost surface with soft vignette for crisp white guide contrast
  vec3 iceDark = vec3(0.085, 0.115, 0.135);
  vec3 iceLight = vec3(0.22, 0.28, 0.31);
  vec3 frostCol = mix(iceDark, iceLight, iceDensity * 0.78 + centerRadial * 0.22);
  frostCol += vec3(0.88, 0.94, 0.98) * spec;

  // Clean white circular guide ring centered on the frost (replaces green worms)
  float ringRadius = min(0.24, 0.22 * max(uAspect, 0.65));
  float ringDist = abs(r - ringRadius);
  float guideRing = smoothstep(0.0042, 0.0012, ringDist);
  float guideGlow = exp(-ringDist * 160.0) * 0.18;
  float pulse = 0.85 + 0.15 * sin(uTime * 2.2);
  float guideVis = uGuideOpacity * (1.0 - smoothstep(0.08, 0.35, uRevealProgress));
  frostCol = mix(frostCol, vec3(0.98, 0.99, 1.0), clamp((guideRing * 0.78 + guideGlow) * pulse * guideVis, 0.0, 0.85));

  // Soft crystalline melt edge (no harsh neon outline)
  float edgeBand = smoothstep(0.08, 0.36, revealMask) * (1.0 - smoothstep(0.55, 0.92, revealMask));
  frostCol += vec3(0.94, 0.96, 0.92) * edgeBand * 0.18;

  vec3 col = mix(frostCol, sceneCol, revealMask);
  gl_FragColor = vec4(col, 1.0);
}
