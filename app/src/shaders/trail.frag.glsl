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

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise2(p);
    p = p * 2.07 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return v;
}

void main() {
  float prev = texture2D(tPrev, vUv).r * uDecay;
  vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);

  // Subtle central aperture so the hand pressed behind glass is faintly discernible immediately
  float r = length(p);
  float angle = atan(p.y, p.x);
  float crackNoise = fbm(vec2(angle * 4.0, r * 12.0 + uTime * 0.015));
  float ringDist = abs(r - 0.205 - (crackNoise - 0.5) * 0.026);
  float seedRing = smoothstep(0.018, 0.0, ringDist) * 0.36;
  float centerHint = smoothstep(0.19, 0.04, r) * 0.54;

  float baseFloor = max(seedRing, centerHint);
  if (uSeed > 0.5) {
    prev = max(prev, baseFloor);
  }

  // Crisp organic crystalline stroke between uPrevPointer and uPointer
  float brush = 0.0;
  if (uPointerActive > 0.5) {
    vec2 a = vec2((uPrevPointer.x - 0.5) * uAspect, uPrevPointer.y - 0.5);
    vec2 b = vec2((uPointer.x - 0.5) * uAspect, uPointer.y - 0.5);
    vec2 pa = p - a;
    vec2 ba = b - a;
    float denom = max(dot(ba, ba), 1e-6);
    float h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
    float dist = length(pa - ba * h);

    // Multi-octave jagged crystalline edge rather than a round circle
    float crystalEdge = (fbm(p * 24.0 + uTime * 0.15) - 0.5) * 0.048;
    float radius = uBrushRadius * 0.82;
    brush = smoothstep(radius, radius * 0.18, dist + crystalEdge);
  }

  float nextVal = clamp(max(max(prev, baseFloor), brush), 0.0, 1.0);
  gl_FragColor = vec4(nextVal, nextVal, nextVal, 1.0);
}
