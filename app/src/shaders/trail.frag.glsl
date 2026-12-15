precision highp float;

uniform sampler2D tPrev;
uniform vec2 uPointer;
uniform vec2 uPrevPointer;
uniform float uPointerActive;
uniform float uBrushRadius;
uniform float uAspect;
uniform float uDecay;
uniform float uTime;
uniform float uSeed;

varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  float prev = texture2D(tPrev, vUv).r * uDecay;
  vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);

  // Subtle central aperture seed (no thick neon-green worm outlines)
  float r = length(p);
  float centerHint = smoothstep(0.14, 0.0, r) * 0.18;
  if (uSeed > 0.5) {
    prev = max(prev, centerHint);
  }

  // Smooth capsule brush stroke between uPrevPointer and uPointer
  float brush = 0.0;
  if (uPointerActive > 0.5) {
    vec2 a = vec2((uPrevPointer.x - 0.5) * uAspect, uPrevPointer.y - 0.5);
    vec2 b = vec2((uPointer.x - 0.5) * uAspect, uPointer.y - 0.5);
    vec2 pa = p - a;
    vec2 ba = b - a;
    float denom = max(dot(ba, ba), 1e-6);
    float h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
    float dist = length(pa - ba * h);

    float crystalEdge = (noise2(p * 18.0 + uTime * 0.15) - 0.5) * 0.022;
    brush = smoothstep(uBrushRadius, uBrushRadius * 0.22, dist + crystalEdge);
  }

  float nextVal = clamp(max(prev, brush), 0.0, 1.0);
  gl_FragColor = vec4(nextVal, nextVal, nextVal, 1.0);
}
