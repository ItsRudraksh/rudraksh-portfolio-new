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

  // Subtle central fracture ring + translucent crystalline aperture revealing monolith silhouette
  float r = length(p);
  float angle = atan(p.y, p.x);
  float crackNoise = noise2(vec2(angle * 4.5, r * 14.0 + uTime * 0.02));
  float ringDist = abs(r - 0.195 - (crackNoise - 0.5) * 0.018);
  float seedRing = smoothstep(0.026, 0.0, ringDist) * 0.42;
  float centerHint = smoothstep(0.175, 0.05, r) * 0.68;

  float baseFloor = max(seedRing, centerHint);
  if (uSeed > 0.5) {
    prev = max(prev, baseFloor);
  }

  // Continuous capsule stroke between uPrevPointer and uPointer
  float brush = 0.0;
  if (uPointerActive > 0.5) {
    vec2 a = vec2((uPrevPointer.x - 0.5) * uAspect, uPrevPointer.y - 0.5);
    vec2 b = vec2((uPointer.x - 0.5) * uAspect, uPointer.y - 0.5);
    vec2 pa = p - a;
    vec2 ba = b - a;
    float denom = max(dot(ba, ba), 1e-6);
    float h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
    float dist = length(pa - ba * h);

    float crystalEdge = (noise2(p * 26.0 + uTime * 0.25) - 0.5) * 0.028;
    brush = smoothstep(uBrushRadius, uBrushRadius * 0.28, dist + crystalEdge);
  }

  float nextVal = clamp(max(max(prev, baseFloor), brush), 0.0, 1.0);
  gl_FragColor = vec4(nextVal, nextVal, nextVal, 1.0);
}
