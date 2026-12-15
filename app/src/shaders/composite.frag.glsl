precision highp float;

uniform sampler2D tStageA;
uniform sampler2D tStageB;
uniform float uBlend;
uniform float uTime;
uniform float uGrainIntensity;
uniform float uVignetteStrength;
uniform float uWarpAberration;
uniform vec2 uResolution;

varying vec2 vUv;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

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

  // Subtle aspect-aware radial vignette in linear space
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 centered = (vUv - 0.5) * vec2(max(aspect, 1.0), max(1.0 / max(aspect, 0.01), 1.0));
  float vig = smoothstep(0.45, 1.38, length(centered));
  col *= 1.0 - vig * uVignetteStrength;

  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>

  // Apply 2.5% animated film grain in display sRGB space so dark shadows stay silky-clean
  float grain = hash12(vUv * uResolution + fract(uTime * 19.7) * 257.0) - 0.5;
  gl_FragColor.rgb = clamp(gl_FragColor.rgb + grain * uGrainIntensity, 0.0, 1.0);
}
