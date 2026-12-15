precision highp float;
varying vec2 vUv;

uniform sampler2D uTexture;
uniform float uMaxBlur;        // 6.0 default
uniform float uProgress;       // 0..1 (outExpo on appear, smoothstep on exit)
uniform float uScrollVelocity; // normalized virtual scroll velocity (-1..1)
uniform vec2 uAtlasOffset;
uniform vec2 uAtlasScale;
uniform float uNoiseSeed;
uniform float uAspect;
uniform float uOpacity;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

vec3 flareBoost(vec3 rgb, float flare) {
  float luma = dot(rgb, vec3(0.299, 0.587, 0.114));
  return mix(vec3(luma), rgb, 1.0 + 3.0 * flare) * (1.0 + 0.25 * flare);
}

void main() {
  if (uOpacity <= 0.005 || uProgress <= 0.005) discard;

  vec2 suv = vUv;
  vec2 aUv = uAtlasOffset + suv * uAtlasScale;

  // Zero-cost fast path once headline has settled
  if (uProgress >= 0.999 && abs(uScrollVelocity) < 0.02) {
    vec4 settled = texture2D(uTexture, aUv);
    if (settled.a * uOpacity < 0.005) discard;
    gl_FragColor = vec4(settled.rgb, settled.a * uOpacity);
    return;
  }

  float effectiveProgress = uProgress * 1.3;
  float n = vnoise(vec2(suv.x * uAspect, suv.y) * 4.0 + uNoiseSeed);
  float mask = suv.x * 0.5 + n * 0.5;

  float flare = smoothstep(effectiveProgress - 0.85, effectiveProgress + 0.1, mask);
  flare *= 1.0 - smoothstep(0.8, 1.0, uProgress);
  float alpha = smoothstep(effectiveProgress + 0.3, effectiveProgress - 0.1, mask) * uOpacity;
  if (alpha < 0.005) discard;

#ifdef LITE_TEXT
  vec4 c0 = texture2D(uTexture, aUv);
  gl_FragColor = vec4(flareBoost(c0.rgb, flare), c0.a * alpha);
#else
  float blurFactor = smoothstep(effectiveProgress - 0.5, effectiveProgress + 0.3, mask);
  float smearX = clamp(uScrollVelocity * 0.025, -0.04, 0.04);

  if (blurFactor < 0.03 && abs(smearX) < 0.002) {
    vec4 c0 = texture2D(uTexture, aUv);
    gl_FragColor = vec4(flareBoost(c0.rgb, flare), c0.a * alpha);
    return;
  }

  float r = blurFactor * uMaxBlur * 0.0032;
  vec4 color = texture2D(uTexture, aUv) * 2.0;

  // 6 hexagonal ring taps + horizontal scroll-velocity motion smear
  vec2 offsets[6];
  offsets[0] = vec2( r + smearX,        0.0);
  offsets[1] = vec2( r * 0.5 + smearX,  r * 0.866);
  offsets[2] = vec2(-r * 0.5 - smearX,  r * 0.866);
  offsets[3] = vec2(-r - smearX,        0.0);
  offsets[4] = vec2(-r * 0.5 - smearX, -r * 0.866);
  offsets[5] = vec2( r * 0.5 + smearX, -r * 0.866);

  for (int i = 0; i < 6; i++) {
    vec2 tapUv = clamp(suv + offsets[i], 0.0, 1.0);
    color += texture2D(uTexture, uAtlasOffset + tapUv * uAtlasScale);
  }
  color /= 8.0;

  gl_FragColor = vec4(flareBoost(color.rgb, flare), color.a * alpha);
#endif
}
