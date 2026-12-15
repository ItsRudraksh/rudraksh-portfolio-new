precision highp float;

uniform sampler2D tFrost;
uniform sampler2D tFrostNormal;
uniform sampler2D tTrail;
uniform sampler2D tScene;
uniform float uRevealProgress;
uniform float uShatterProgress;
uniform vec3 uRimTint;
uniform float uAspect;
uniform float uTime;

varying vec2 vUv;

void main() {
  vec2 trailSample = texture2D(tTrail, vUv).rg;
  float trailMelt = trailSample.r;
  float trailCrack = trailSample.g;
  float melt = clamp(trailMelt + uRevealProgress, 0.0, 1.0);

  // Seamless mirrored aspect-corrected frost coordinates
  vec2 frostUv = (vUv - 0.5) * vec2(max(uAspect, 1.0), max(1.0 / max(uAspect, 0.01), 1.0)) * 0.92 + 0.5;
  vec3 rawN = texture2D(tFrostNormal, frostUv).rgb * 2.0 - 1.0;
  vec3 rawN2 = texture2D(tFrostNormal, frostUv * 2.15 + vec2(0.27, 0.41)).rgb * 2.0 - 1.0;
  vec2 normalDelta = rawN.xy * 0.65 + rawN2.xy * 0.35;

  // Radial punch-through fracture shockwave when fist breaks the frost sheet
  vec2 centered = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
  float centerDist = length(centered);
  float punchRadius = uShatterProgress * 1.15;
  float punchHole = uShatterProgress > 0.001
    ? smoothstep(punchRadius + 0.08, max(0.0, punchRadius - 0.14), centerDist + normalDelta.x * 0.08)
    : 0.0;

  // Sharp crystalline crack-edge refraction (zero chalky white blobs)
  float frostTex = texture2D(tFrost, frostUv).r;
  float frostDetail = texture2D(tFrost, frostUv * 2.35 - vec2(0.24, 0.12)).r;
  float iceDensity = mix(frostTex, frostDetail, 0.42);

  // Modulate reveal threshold by ice crystal ridges so edges fracture jaggedly
  float crystalThreshold = mix(0.24, 0.58, iceDensity);
  float revealMask = clamp(
    max(smoothstep(crystalThreshold - 0.12, crystalThreshold + 0.18, melt), punchHole),
    0.0,
    1.0
  );
  float rimBand = smoothstep(0.04, 0.34, revealMask) * (1.0 - smoothstep(0.55, 0.95, revealMask));

  // Strong optical glass refraction through frosted pane + crisp wet melt bevel
  vec2 refractOffset = normalDelta * (0.042 * (1.0 - revealMask * 0.92) + rimBand * 0.032 + trailCrack * 0.018);
  vec2 sceneUv = clamp(vUv + refractOffset, vec2(0.002), vec2(0.998));

  // Subtle chromatic dispersion on the fractured ice rim
  vec3 sceneCol;
  sceneCol.r = texture2D(tScene, clamp(sceneUv + normalDelta * rimBand * 0.009, vec2(0.002), vec2(0.998))).r;
  sceneCol.g = texture2D(tScene, sceneUv).g;
  sceneCol.b = texture2D(tScene, clamp(sceneUv - normalDelta * rimBand * 0.009, vec2(0.002), vec2(0.998))).b;

  // Architectural tinted obsidian-glacial frost (Impeccable palette, no pure white chalk)
  vec3 N = normalize(vec3(normalDelta * 1.85, 1.0));
  vec3 lightDir = normalize(vec3(-0.38, 0.64, 0.66));
  float spec = pow(max(dot(N, lightDir), 0.0), 48.0) * 0.46;

  float centerRadial = exp(-dot(centered, centered) * 9.0);

  // Translucent frosted glass lets the hand silhouette breathe faintly through the ice
  vec3 blurredBehind = (
    texture2D(tScene, clamp(vUv + normalDelta * 0.055, vec2(0.002), vec2(0.998))).rgb * 0.55 +
    texture2D(tScene, clamp(vUv - normalDelta * 0.045, vec2(0.002), vec2(0.998))).rgb * 0.45
  );

  vec3 iceBase = mix(vec3(0.016, 0.034, 0.038), vec3(0.088, 0.145, 0.155), iceDensity);
  vec3 frostCol = mix(iceBase, blurredBehind * 0.62 + iceBase * 0.55, 0.42 + centerRadial * 0.25)
                + vec3(0.68, 0.86, 0.88) * spec;

  // Delicate fracture glint along swept edges & stamped double-tap radial hairline cracks
  float edgeGlint = smoothstep(0.05, 0.16, trailMelt) * (1.0 - smoothstep(0.16, 0.34, trailMelt));
  frostCol += uRimTint * (edgeGlint * 0.28 + trailCrack * 0.85);
  frostCol += vec3(0.86, 0.96, 0.95) * trailCrack * 0.4;

  // Wet bevel darkening + razor specular ice lip (transitions emerald -> crimson before 0.16)
  frostCol *= 1.0 - rimBand * 0.28;
  vec3 col = mix(frostCol, sceneCol, revealMask);
  col += uRimTint * rimBand * (0.38 + 0.06 * sin(uTime * 2.4))
       + vec3(0.85, 0.94, 0.96) * rimBand * spec * 0.95;

  gl_FragColor = vec4(col, 1.0);
}
