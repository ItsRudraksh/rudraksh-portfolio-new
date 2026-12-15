precision highp float;

uniform float uTime;
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uSkyColor;
uniform float uGoldenHour;
uniform vec2 uRippleOrigin;
uniform float uRippleTime;

varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  float dist = length(vWorldPos.xz);

  // Lagoon shallows around the Citadel island (radius ~5.6 -> 15.5)
  float lagoonMask = 1.0 - smoothstep(5.4, 15.5, dist);
  vec3 shallowCol = mix(uShallowColor, vec3(0.42, 0.50, 0.38), uGoldenHour * 0.68);
  vec3 deepCol = mix(uDeepColor, vec3(0.22, 0.23, 0.24), uGoldenHour * 0.72);
  vec3 waterBase = mix(deepCol, shallowCol, lagoonMask);

  // Distance-attenuated multi-directional wave normals to eliminate far-horizon striping
  float detailFade = 1.0 - smoothstep(9.0, 32.0, dist);
  vec2 p = vWorldPos.xz;
  float p1 = p.x * 1.45 + p.y * 0.85 + uTime * 0.95;
  float p2 = -p.x * 0.95 + p.y * 1.65 - uTime * 0.82;
  float p3 = p.x * 2.7 - p.y * 2.2 + uTime * 1.35;

  float dx = (cos(p1) * 1.45 - cos(p2) * 0.95 + cos(p3) * 1.2) * 0.032 * detailFade;
  float dz = (cos(p1) * 0.85 + cos(p2) * 1.65 - cos(p3) * 1.0) * 0.032 * detailFade;

  // Interactive click/drag concentric caustic water ripples
  float rippleCrest = 0.0;
  if (uRippleTime >= 0.0 && uRippleTime < 4.5) {
    vec2 rVec = p - uRippleOrigin;
    float rDist = length(rVec);
    float waveFront = uRippleTime * 3.8;
    float envelope = exp(-pow((rDist - waveFront) * 1.35, 2.0));
    float fade = (1.0 - smoothstep(1.4, 4.5, uRippleTime)) * exp(-rDist * 0.065);
    float phase = (rDist - waveFront) * 9.5;
    float wave = cos(phase) * envelope * fade;
    rippleCrest = max(0.0, wave);

    vec2 rDir = rDist > 0.001 ? rVec / rDist : vec2(0.0);
    float slope = -sin(phase) * envelope * fade * 0.16;
    dx += rDir.x * slope;
    dz += rDir.y * slope;
  }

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

  // Subtle sunlit caustic shimmer in shallow lagoon
  float caustic = smoothstep(0.2, 0.95, sin(p1) * cos(p2) * 0.5 + 0.5) * lagoonMask * detailFade;
  vec3 causticTint = mix(vec3(0.06, 0.22, 0.20), vec3(0.32, 0.24, 0.10), uGoldenHour);
  waterBase += causticTint * caustic * 0.34;
  waterBase += vec3(0.18, 0.55, 0.48) * rippleCrest * 0.65;

  // Soft shoreline foam halo around island edge
  float shoreWave = sin(dist * 7.5 - uTime * 2.2) * 0.5 + 0.5;
  float foamRing = smoothstep(6.35, 5.65, dist) * smoothstep(4.9, 5.5, dist);
  float foam = foamRing * (0.4 + 0.6 * shoreWave) + rippleCrest * 0.72;

  vec3 col = mix(waterBase, uSkyColor * mix(0.94, 1.04, uGoldenHour), fresnel * mix(0.46, 0.72, uGoldenHour));
  vec3 sunTint = mix(vec3(1.0, 0.97, 0.90), vec3(1.15, 0.62, 0.24) * 1.45, uGoldenHour);
  col += sunTint * sunSpec * mix(0.75, 1.15, uGoldenHour);
  vec3 foamTint = mix(vec3(0.88, 0.96, 0.96), vec3(0.98, 0.86, 0.70), uGoldenHour);
  col = mix(col, foamTint, clamp(foam * 0.5, 0.0, 0.85));

  // Seamless atmospheric horizon fade (pulls closer in Stage 6 golden hour)
  float horizonFog = smoothstep(mix(22.0, 14.0, uGoldenHour), mix(64.0, 42.0, uGoldenHour), dist);
  col = mix(col, uSkyColor, horizonFog);

  gl_FragColor = vec4(col, 1.0);
}
