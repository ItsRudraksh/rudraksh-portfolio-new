precision highp float;

uniform sampler2D tStageA;
uniform sampler2D tStageB;
uniform float uBlend;
uniform float uWarpAberration;
uniform float uExposure;

varying vec2 vUv;

vec3 sampleStage(sampler2D tex, vec2 uv) {
  vec3 res = texture2D(tex, uv).rgb;
  if (uWarpAberration > 0.001) {
    vec2 dir = uv - 0.5;
    float dist = length(dir);
    vec2 off = dir * dist * uWarpAberration;
    float r = texture2D(tex, clamp(uv + off, vec2(0.001), vec2(0.999))).r;
    float b = texture2D(tex, clamp(uv - off, vec2(0.001), vec2(0.999))).b;
    res = vec3(r, res.g, b);
  }
  return res;
}

void main() {
  vec3 col;
  if (uBlend <= 0.001) {
    col = sampleStage(tStageA, vUv);
  } else if (uBlend >= 0.999) {
    col = sampleStage(tStageB, vUv);
  } else {
    vec3 colA = sampleStage(tStageA, vUv);
    vec3 colB = sampleStage(tStageB, vUv);
    col = mix(colA, colB, uBlend);
  }

  // Scale linear HDR radiance smoothly (preserving > 1.0 peaks for selective BloomEffect)
  col *= max(uExposure, 0.0) / 1.08;

  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
}
