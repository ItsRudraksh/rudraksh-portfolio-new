precision highp float;

uniform vec3 uHighlightColor;
uniform vec3 uShadowColor;
uniform float uTime;
uniform vec2 uPointer;

varying vec2 vUv;

void main() {
  // Vertical velvet folds with organic multi-frequency wave modulation
  float foldPhase = vUv.x * 26.0 + sin(vUv.y * 2.2 + uTime * 0.22) * 0.45 + uPointer.x * 0.35;
  float fold = 0.5 + 0.5 * sin(foldPhase);
  float fineFold = 0.5 + 0.5 * sin(vUv.x * 54.0 + 1.2);
  float curtainMask = pow(fold, 1.8) * 0.82 + pow(fineFold, 2.4) * 0.18;

  // Velvet sheen on mid-folds
  float sheen = pow(sin(fold * 3.14159265), 3.0) * 0.28;

  // Dramatic diagonal stage spotlight from upper-left
  vec2 spotDir = vUv - vec2(0.22 + uPointer.x * 0.05, 0.88);
  float beam = exp(-dot(spotDir, spotDir) * 2.8);
  float centerGlow = exp(-length((vUv - vec2(0.5, 0.5)) * vec2(1.15, 0.9)) * 2.4);

  vec3 baseCol = mix(uShadowColor, uHighlightColor, curtainMask);
  baseCol += uHighlightColor * sheen;
  baseCol += uHighlightColor * (beam * 1.45 + centerGlow * 0.65);

  // Subtle dark theater edge framing
  float edgeDark = smoothstep(0.92, 0.22, length(vUv - 0.5));
  baseCol *= mix(0.32, 1.0, edgeDark);

  gl_FragColor = vec4(baseCol, 1.0);
}
