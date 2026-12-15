precision highp float;

uniform sampler2D tMatcap;
uniform sampler2D tNoiseLut;
uniform vec3 uRimColor;
uniform float uRimPower;
uniform float uRimIntensity;
uniform float uTime;
uniform vec2 uLensNdc;
uniform float uLensRadius;
uniform vec2 uResolution;
uniform float uAspect;

varying vec3 vNormalView;
varying vec3 vViewDir;

void main() {
  vec3 N = normalize(vNormalView);
  vec3 V = normalize(vViewDir);

  vec3 r = reflect(-V, N);
  float m = 2.0 * sqrt(r.x * r.x + r.y * r.y + (r.z + 1.0) * (r.z + 1.0));
  vec2 matcapUv = mix(N.xy * 0.46 + 0.5, r.xy / max(m, 0.001) + 0.5, 0.22);
  vec3 matcapCol = texture2D(tMatcap, clamp(matcapUv, vec2(0.02), vec2(0.98))).rgb;

  // Sculptural key relief so hand contours read cleanly in dark obsidian silhouette
  float wrapKey = 0.48 + 0.38 * max(dot(N, normalize(vec3(-0.38, 0.58, 0.72))), 0.0);

  float ndotv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndotv, uRimPower);
  float pulse = 0.92 + 0.08 * sin(uTime * 2.2);

  vec3 col = matcapCol * wrapKey + uRimColor * fresnel * uRimIntensity * pulse;

  // Liquid-mercury X-Ray lens revealing cyborg endo-circuit vein layer
  if (uLensRadius > 0.004) {
    vec2 fragNdc = (gl_FragCoord.xy / max(uResolution, vec2(1.0))) * 2.0 - 1.0;
    vec2 d = fragNdc - uLensNdc;
    d.x *= uAspect;
    float ang = atan(d.y, d.x);
    float wobble = sin(ang * 5.0 + uTime * 3.4) * 0.0055
                 + cos(ang * 3.0 - uTime * 2.6) * 0.0045;
    float rLens = length(d) + wobble;
    float activeMask = smoothstep(0.004, 0.022, uLensRadius);
    float insideLens = (1.0 - smoothstep(uLensRadius - 0.006, uLensRadius + 0.002, rLens)) * activeMask;
    float mercuryRing = exp(-pow((rLens - uLensRadius) / 0.0028, 2.0)) * activeMask;

    if (insideLens > 0.001 || mercuryRing > 0.001) {
      vec2 surfCoord = N.xy * 0.85 + r.xy * 0.35 + (fragNdc - uLensNdc) * 0.45;
      vec3 nA = texture2D(tNoiseLut, surfCoord * 2.1 + vec2(0.14, -0.09)).rgb;
      vec3 nB = texture2D(tNoiseLut, surfCoord * 3.4 - vec2(uTime * 0.018, 0.12)).rgb;

      float ridge1 = 1.0 - smoothstep(0.0, 0.026, abs(nA.r - 0.5));
      float ridge2 = 1.0 - smoothstep(0.0, 0.020, abs(nB.g - 0.52));
      float neuralVein = max(ridge1, ridge2 * 0.82);

      vec2 pcbGrid = surfCoord * 16.5;
      vec2 fGrid = abs(fract(pcbGrid) - 0.5);
      float orthoTrace = 1.0 - smoothstep(0.014, 0.042, min(fGrid.x, fGrid.y));
      vec2 diagGrid = vec2(surfCoord.x + surfCoord.y, surfCoord.x - surfCoord.y) * 12.0;
      vec2 fDiag = abs(fract(diagGrid) - 0.5);
      float diagTrace = 1.0 - smoothstep(0.012, 0.038, min(fDiag.x, fDiag.y));
      float traceMask = smoothstep(0.42, 0.68, nA.b);
      float pcbTrace = max(orthoTrace, diagTrace * 0.78) * traceMask;

      float nodePad = (1.0 - smoothstep(0.035, 0.08, length(fGrid))) * traceMask;
      float veinPulse = 0.7 + 0.3 * sin(length(surfCoord) * 11.0 - uTime * 4.5 + nA.g * 3.0);

      vec3 endoChassis = vec3(0.007, 0.016, 0.014) + vec3(0.012, 0.045, 0.035) * nB.r;
      vec3 endoCol = endoChassis
                   + vec3(0.12, 0.72, 0.52) * 1.95 * veinPulse * (neuralVein * 0.9 + pcbTrace * 0.85)
                   + vec3(0.55, 0.92, 0.82) * 1.55 * nodePad * 0.75;

      col = mix(col, endoCol, insideLens);
      float specShimmer = 0.82 + 0.18 * sin(ang * 6.0 + uTime * 4.2);
      vec3 mercuryCol = (vec3(0.62, 0.78, 0.80) * 1.15 + vec3(0.12, 0.72, 0.52) * 0.9) * specShimmer;
      col += mercuryCol * mercuryRing;
    }
  }

  gl_FragColor = vec4(col, 1.0);
}
