precision highp float;

uniform sampler2D tBlueprint;
uniform sampler2D tNoiseLut;
uniform float uBurnProgress;
uniform float uTime;
uniform float uSeedOffset;

varying vec2 vUv;

void main() {
  vec3 noiseSample = texture2D(tNoiseLut, vUv * 1.45 + vec2(uSeedOffset, uSeedOffset * 0.37)).rgb;
  float fbm = noiseSample.r * 0.62 + noiseSample.g * 0.28 + noiseSample.b * 0.10;
  float edge = (vUv.y * 0.72 + fbm * 0.48) - (uBurnProgress * 1.32 - 0.14);

  // Early discard before lighting/color math
  if (edge < 0.0) discard;

  vec4 bp = texture2D(tBlueprint, vUv);

  // Darkened char zone behind ember frontier
  float charZone = smoothstep(0.0, 0.13, edge);
  vec3 charredCol = mix(vec3(0.012, 0.01, 0.01), bp.rgb, charZone);

  // Incandescent #FF5A1F -> #FFE082 HDR ember frontier (> 2.0 for organic optical bloom)
  float flicker = 0.88 + 0.12 * sin(uTime * 9.5 + fbm * 18.0);
  float emberOuter = 1.0 - smoothstep(0.0, 0.095, edge);
  float emberInner = 1.0 - smoothstep(0.0, 0.028, edge);
  vec3 emberOuterCol = vec3(1.0, 0.28, 0.04) * 2.3;
  vec3 emberCoreCol = vec3(1.0, 0.88, 0.44) * 3.1;
  vec3 emberCol = mix(emberOuterCol, emberCoreCol, emberInner);

  vec3 finalCol = mix(charredCol, emberCol * flicker, emberOuter);
  gl_FragColor = vec4(finalCol, bp.a);
}
