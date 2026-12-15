precision highp float;

uniform float uTime;
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uSkyColor;
uniform float uGoldenHour;
uniform vec4 uRipples[8];
uniform int uMaxRipples;
uniform int uHasActiveRipples;
uniform sampler2D tNoiseLut;
uniform vec2 uAcousticOrigin;
uniform float uAcousticEnergy;
uniform float uUnderworldGlow;

varying vec3 vWorldPos;
varying vec2 vUv;

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

// Fast 2x2 cellular Voronoi with domain-warped LUT coordinates (cuts ALU by 60% at 1080p)
float voronoiCausticFast(vec2 uv, float t) {
  vec2 warp = (texture2D(tNoiseLut, uv * 0.065 + vec2(t * 0.014, -t * 0.011)).rg - 0.5) * 0.48;
  vec2 wuv = uv + warp;
  vec2 i = floor(wuv);
  vec2 f = fract(wuv);
  float minD1 = 1.0;
  float minD2 = 1.0;
  for (int y = 0; y <= 1; y++) {
    for (int x = 0; x <= 1; x++) {
      vec2 cellOff = vec2(float(x), float(y)) + step(vec2(0.5), f) - 1.0;
      vec2 rnd = hash22(i + cellOff);
      vec2 pt = cellOff + 0.5 + 0.36 * sin(t + 6.2831853 * rnd) - f;
      float d = dot(pt, pt);
      if (d < minD1) {
        minD2 = minD1;
        minD1 = d;
      } else if (d < minD2) {
        minD2 = d;
      }
    }
  }
  return smoothstep(0.24, 0.0, sqrt(minD2) - sqrt(minD1));
}

void main() {
  float dist = length(vWorldPos.xz);

  // Lagoon shallows around the Citadel island (radius ~5.6 -> 15.5)
  float lagoonMask = 1.0 - smoothstep(5.4, 15.5, dist);
  vec3 shallowCol = mix(uShallowColor, vec3(0.42, 0.50, 0.38), uGoldenHour * 0.68);
  vec3 deepCol = mix(uDeepColor, vec3(0.20, 0.22, 0.24), uGoldenHour * 0.72);
  if (uUnderworldGlow > 0.01) {
    float uw = clamp(uUnderworldGlow, 0.0, 1.0);
    deepCol = mix(deepCol, vec3(0.024, 0.014, 0.048), uw * 0.78);
    shallowCol = mix(shallowCol, vec3(0.12, 0.04, 0.14), uw * 0.52);
  }
  vec3 waterBase = mix(deepCol, shallowCol, lagoonMask);

  // Distance-attenuated multi-directional wave normals to eliminate far-horizon striping
  float detailFade = 1.0 - smoothstep(9.0, 32.0, dist);
  vec2 p = vWorldPos.xz;
  float p1 = p.x * 1.45 + p.y * 0.85 + uTime * 0.95;
  float p2 = -p.x * 0.95 + p.y * 1.65 - uTime * 0.82;
  float p3 = p.x * 2.7 - p.y * 2.2 + uTime * 1.35;

  float dx = (cos(p1) * 1.45 - cos(p2) * 0.95 + cos(p3) * 1.2) * 0.032 * detailFade;
  float dz = (cos(p1) * 0.85 + cos(p2) * 1.65 - cos(p3) * 1.0) * 0.032 * detailFade;

  // 8-slot interfering concentric water ripples (Tier 1 = 8 slots, Tier 0 = 4 slots; skipped when idle)
  float rippleCrest = 0.0;
  if (uHasActiveRipples > 0) {
    for (int i = 0; i < 8; i++) {
      if (i >= uMaxRipples) break;
      vec4 rip = uRipples[i];
      if (rip.z < 0.0) continue;
      float age = uTime - rip.z;
      if (age >= 0.0 && age < 4.5) {
        vec2 rVec = p - rip.xy;
        float rDist = length(rVec);
        float waveFront = age * 3.85;
        float envelope = exp(-pow((rDist - waveFront) * 1.32, 2.0));
        float fade = (1.0 - smoothstep(1.4, 4.5, age)) * exp(-rDist * 0.065) * rip.w;
        float phase = (rDist - waveFront) * 9.5;
        float wave = cos(phase) * envelope * fade;
        rippleCrest += max(0.0, wave);

        vec2 rDir = rDist > 0.001 ? rVec / rDist : vec2(0.0);
        float slope = -sin(phase) * envelope * fade * 0.16;
        dx += rDir.x * slope;
        dz += rDir.y * slope;
      }
    }
  }
  rippleCrest = clamp(rippleCrest, 0.0, 1.35);

  vec3 N = normalize(vec3(-dx, 1.0, -dz));
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 sunDir = normalize(mix(
    normalize(vec3(0.55, 0.78, 0.45)),
    normalize(vec3(0.86, 0.42, -0.24)),
    uGoldenHour
  ));
  vec3 H = normalize(sunDir + V);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float specPower = mix(72.0, 34.0, uGoldenHour);
  float sunSpec = pow(max(dot(N, H), 0.0), specPower) * (0.3 + 0.7 * detailFade);

  // Fast dual-layer Voronoi + LUT interference caustics over the shallow lagoon
  float caustic = 0.0;
  if (lagoonMask * detailFade > 0.01) {
    float c1 = voronoiCausticFast(p * 0.48 + vec2(dx, dz) * 1.4, uTime * 0.85);
    float nA = texture2D(tNoiseLut, p * 0.095 + vec2(uTime * 0.018, -uTime * 0.014)).r;
    float nB = texture2D(tNoiseLut, p * 0.145 - vec2(uTime * 0.013, uTime * 0.019)).g;
    float c2 = pow(1.0 - clamp(abs(nA - nB) * 3.2, 0.0, 1.0), 3.0);
    caustic = (c1 * 0.7 + c2 * 0.48 + c1 * c2 * 0.35) * lagoonMask * detailFade;
  }

  vec3 causticTint = mix(vec3(0.12, 0.68, 0.56), vec3(0.45, 0.32, 0.14), uGoldenHour);
  if (uUnderworldGlow > 0.01) {
    float uw = clamp(uUnderworldGlow, 0.0, 1.0);
    float rimGlow = (1.0 - smoothstep(4.2, 11.5, dist));
    vec3 uwCaustic = mix(vec3(0.14, 0.82, 0.58), vec3(0.86, 0.18, 0.42), 0.35 + 0.35 * sin(dist * 0.9 - uTime * 1.8));
    causticTint = mix(causticTint, uwCaustic * 1.35, uw);
    waterBase += uwCaustic * rimGlow * uw * 0.26;
  }
  waterBase += causticTint * caustic * 0.48;

  vec3 rippleTint = vec3(0.16, 0.72, 0.56);
  float acousticBlend = 0.0;
  if (uAcousticEnergy > 0.01) {
    float aEnergy = clamp(uAcousticEnergy, 0.0, 1.5);
    float aDist = length(p - uAcousticOrigin);
    float aBand = 0.5 + 0.5 * sin(aDist * 3.4 - uTime * 7.5);
    vec3 pinkBio = vec3(0.925, 0.282, 0.600);
    vec3 emeraldBio = vec3(0.122, 0.722, 0.522);
    vec3 bioHarmonic = mix(emeraldBio, pinkBio, aBand) * (1.15 + 0.55 * aEnergy);
    acousticBlend = clamp(aEnergy * exp(-aDist * 0.045), 0.0, 1.0);
    rippleTint = mix(rippleTint, bioHarmonic, clamp(aEnergy * 0.85, 0.0, 1.0));
    waterBase += bioHarmonic * rippleCrest * acousticBlend * 0.55;
  }
  waterBase += rippleTint * rippleCrest * 0.72;

  // Soft shoreline foam halo around island edge
  float shoreWave = sin(dist * 7.5 - uTime * 2.2) * 0.5 + 0.5;
  float foamRing = smoothstep(6.35, 5.65, dist) * smoothstep(4.9, 5.5, dist);
  float foam = foamRing * (0.4 + 0.6 * shoreWave) + rippleCrest * 0.72;

  vec3 col = mix(waterBase, uSkyColor * mix(0.94, 1.04, uGoldenHour), fresnel * mix(0.46, 0.72, uGoldenHour));
  vec3 sunTint = mix(vec3(0.85, 0.96, 0.95), vec3(1.15, 0.62, 0.24) * 1.45, uGoldenHour);
  col += sunTint * sunSpec * mix(0.75, 1.15, uGoldenHour);
  vec3 foamTint = mix(vec3(0.68, 0.92, 0.88), vec3(0.98, 0.86, 0.70), uGoldenHour);
  if (uAcousticEnergy > 0.01) {
    vec3 pinkFoam = mix(vec3(0.122, 0.722, 0.522), vec3(0.925, 0.282, 0.600), 0.65);
    foamTint = mix(foamTint, pinkFoam * 1.35, clamp(uAcousticEnergy * (0.35 + rippleCrest * 0.65), 0.0, 0.92));
  }
  col = mix(col, foamTint, clamp(foam * 0.46, 0.0, 0.85));

  // Seamless atmospheric horizon fade
  float horizonFog = smoothstep(mix(22.0, 14.0, uGoldenHour), mix(64.0, 42.0, uGoldenHour), dist);
  col = mix(col, uSkyColor, horizonFog);

  // Lagoon translucency (~0.38..0.72 near island rim) so the submerged colossus hand shines through
  float handRevealZone = 1.0 - smoothstep(5.8, 12.8, dist);
  float lagoonAlpha = mix(0.84, 0.38, handRevealZone);
  float deepAlpha = mix(lagoonAlpha, 0.98, smoothstep(11.5, 24.0, dist));
  float alpha = clamp(max(deepAlpha, max(caustic * 0.24, max(foam * 0.55, horizonFog))), 0.38, 1.0);

  gl_FragColor = vec4(col, alpha);
}
