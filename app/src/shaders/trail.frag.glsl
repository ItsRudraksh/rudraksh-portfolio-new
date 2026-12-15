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
uniform float uTapImpact;
uniform vec2 uTapOrigin;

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
  vec2 prevSample = texture2D(tPrev, vUv).rg;
  float prev = prevSample.r * uDecay;
  float prevCrack = prevSample.g * mix(uDecay, 1.0, 0.25);

  vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);

  // Subtle central aperture so the hand pressed behind glass is faintly discernible immediately
  float r = length(p);
  float angle = atan(p.y, p.x);
  float crackNoise = fbm(vec2(angle * 4.0, r * 12.0 + uTime * 0.015));
  float ringDist = abs(r - 0.19 - (crackNoise - 0.5) * 0.036);
  float seedRing = smoothstep(0.012, 0.0, ringDist) * 0.18;
  float centerHint = smoothstep(0.18, 0.02, r) * 0.42;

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

  // Double-tap radial hairline crystal fractures (7 jagged spokes radiating from uTapOrigin)
  float tapCrack = 0.0;
  float tapMelt = 0.0;
  if (uTapImpact > 0.01) {
    vec2 tapOriginWorld = vec2((uTapOrigin.x - 0.5) * uAspect, uTapOrigin.y - 0.5);
    vec2 tp = p - tapOriginWorld;
    float tDist = length(tp);
    float tAng = atan(tp.y, tp.x);

    float zigzag = (fbm(vec2(tDist * 26.0, tAng * 2.5 + uTime * 0.3)) - 0.5) * 0.62;
    float spokeCoord = (tAng + 3.14159265) / (6.2831853 / 7.0) + zigzag;
    float spokeDist = abs(fract(spokeCoord) - 0.5) * max(tDist, 0.02);

    // Secondary branching hairline sub-fractures
    float subCoord = (tAng + 1.1) / (6.2831853 / 14.0) - zigzag * 1.4;
    float subDist = abs(fract(subCoord) - 0.5) * max(tDist, 0.02);

    float maxReach = 0.24 + 0.08 * fbm(vec2(tAng * 3.0, 1.7));
    float radialAtten = (1.0 - smoothstep(0.03, maxReach, tDist));
    float primaryLine = (1.0 - smoothstep(0.0022, 0.0085, spokeDist)) * radialAtten;
    float branchLine = (1.0 - smoothstep(0.0015, 0.0058, subDist))
                     * smoothstep(0.045, 0.10, tDist) * radialAtten * 0.72;
    float impactHub = smoothstep(0.042, 0.006, tDist);

    tapCrack = clamp((max(primaryLine, branchLine) + impactHub * 0.85) * uTapImpact, 0.0, 1.0);
    tapMelt = clamp((impactHub * 0.48 + primaryLine * 0.32) * uTapImpact, 0.0, 1.0);
  }

  float nextMelt = clamp(max(max(max(prev, baseFloor), brush), tapMelt), 0.0, 1.0);
  float nextCrack = clamp(max(prevCrack, tapCrack), 0.0, 1.0);
  gl_FragColor = vec4(nextMelt, nextCrack, nextMelt, 1.0);
}
