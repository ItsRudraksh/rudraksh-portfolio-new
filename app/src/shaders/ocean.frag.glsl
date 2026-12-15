precision highp float;

uniform float uTime;
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uSkyColor;
uniform float uGoldenHour;

varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  float dist = length(vWorldPos.xz);

  // Lagoon shallows around the Citadel island (radius ~5.6 -> 15.5)
  float lagoonMask = 1.0 - smoothstep(5.4, 15.5, dist);
  vec3 waterBase = mix(uDeepColor, uShallowColor, lagoonMask);

  // Distance-attenuated multi-directional wave normals to eliminate far-horizon striping
  float detailFade = 1.0 - smoothstep(9.0, 32.0, dist);
  vec2 p = vWorldPos.xz;
  float p1 = p.x * 1.45 + p.y * 0.85 + uTime * 0.95;
  float p2 = -p.x * 0.95 + p.y * 1.65 - uTime * 0.82;
  float p3 = p.x * 2.7 - p.y * 2.2 + uTime * 1.35;

  float dx = (cos(p1) * 1.45 - cos(p2) * 0.95 + cos(p3) * 1.2) * 0.032 * detailFade;
  float dz = (cos(p1) * 0.85 + cos(p2) * 1.65 - cos(p3) * 1.0) * 0.032 * detailFade;
  vec3 N = normalize(vec3(-dx, 1.0, -dz));

  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 sunDir = normalize(vec3(0.55, 0.78, 0.45));
  vec3 H = normalize(sunDir + V);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
  float sunSpec = pow(max(dot(N, H), 0.0), 72.0) * (0.25 + 0.75 * detailFade);

  // Subtle sunlit caustic shimmer in shallow lagoon
  float caustic = smoothstep(0.2, 0.95, sin(p1) * cos(p2) * 0.5 + 0.5) * lagoonMask * detailFade;
  waterBase += vec3(0.06, 0.22, 0.20) * caustic * 0.32;

  // Soft shoreline foam halo around island edge
  float shoreWave = sin(dist * 7.5 - uTime * 2.2) * 0.5 + 0.5;
  float foamRing = smoothstep(6.35, 5.65, dist) * smoothstep(4.9, 5.5, dist);
  float foam = foamRing * (0.4 + 0.6 * shoreWave);

  vec3 col = mix(waterBase, uSkyColor * 0.94, fresnel * 0.46);
  vec3 sunTint = mix(vec3(1.0, 0.97, 0.90), vec3(1.0, 0.85, 0.62), uGoldenHour);
  col += sunTint * sunSpec * 0.75;
  col = mix(col, vec3(0.88, 0.96, 0.96), foam * 0.5);

  // Seamless atmospheric horizon fade
  float horizonFog = smoothstep(22.0, 64.0, dist);
  col = mix(col, uSkyColor, horizonFog);

  gl_FragColor = vec4(col, 1.0);
}
