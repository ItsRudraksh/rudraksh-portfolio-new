precision highp float;

uniform sampler2D tStageA;
uniform sampler2D tStageB;
uniform float uBlend;
uniform float uWarpAberration;
uniform float uExposure;
uniform float uOpticalPulse;
uniform float uWhiteout;

varying vec2 vUv;

vec3 sampleStage(sampler2D tex, vec2 uv) {
  vec2 clampedUv = clamp(uv, vec2(0.001), vec2(0.999));
  vec3 res = texture2D(tex, clampedUv).rgb;
  if (uWarpAberration > 0.001) {
    vec2 dir = clampedUv - 0.5;
    float dist = length(dir);
    vec2 off = dir * dist * uWarpAberration;
    float r = texture2D(tex, clamp(clampedUv + off, vec2(0.001), vec2(0.999))).r;
    float b = texture2D(tex, clamp(clampedUv - off, vec2(0.001), vec2(0.999))).b;
    res = vec3(r, res.g, b);
  }
  return res;
}

void main() {
  float pulse = clamp(uOpticalPulse, 0.0, 1.0);
  vec2 d = vUv - 0.5;
  float r = length(d);

  // Aperture push-through radial UV warp during boundary crossings
  vec2 uvA = d * (1.0 - pulse * 0.12) + 0.5;
  vec2 uvB = d * (1.0 + (1.0 - uBlend) * pulse * 0.09) + 0.5;

  vec3 col;
  if (uBlend <= 0.001) {
    col = sampleStage(tStageA, uvA);
  } else if (uBlend >= 0.999) {
    col = sampleStage(tStageB, uvB);
  } else {
    vec3 colA = sampleStage(tStageA, uvA);
    vec3 colB = sampleStage(tStageB, uvB);
    col = mix(colA, colB, uBlend);
  }

  // Subtle concentric aperture refraction glint on optical pulse
  if (pulse > 0.002) {
    float ring = exp(-pow((r - 0.34) * 5.2, 2.0)) * pulse;
    col += vec3(0.08, 0.24, 0.18) * ring * 0.45;
  }

  // Scale linear HDR radiance smoothly (preserving > 1.0 peaks for selective BloomEffect)
  col *= max(uExposure, 0.0) / 1.08;

  // Blinding sunlit whiteout flash (Gate 1 completion into Act I daylight)
  if (uWhiteout > 0.001) {
    col = mix(col, vec3(1.25, 1.21, 1.14), clamp(uWhiteout, 0.0, 1.0));
  }

  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
}
