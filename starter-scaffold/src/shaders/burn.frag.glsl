precision highp float;
uniform sampler2D tBlueprint;
uniform sampler2D tNoiseLut;
uniform float uBurnProgress;
varying vec2 vUv;

void main() {
  vec3 noiseSample = texture2D(tNoiseLut, vUv * 1.5).rgb;
  float fbm = noiseSample.r * 0.65 + noiseSample.g * 0.35;
  float edge = (vUv.y * 0.75 + fbm * 0.45) - (uBurnProgress * 1.35 - 0.15);

  // Early discard before lighting/color math
  if (edge < 0.0) discard;

  vec4 bp = texture2D(tBlueprint, vUv);
  float emberOuter = 1.0 - smoothstep(0.0, 0.085, edge);
  float emberInner = 1.0 - smoothstep(0.0, 0.025, edge);
  vec3 emberCol = mix(vec3(1.0, 0.35, 0.12), vec3(1.0, 0.88, 0.51), emberInner);
  vec3 finalCol = mix(bp.rgb, emberCol * 2.2, emberOuter);
  gl_FragColor = vec4(finalCol, bp.a);
}
