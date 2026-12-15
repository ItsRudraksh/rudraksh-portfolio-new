precision highp float;
uniform sampler2D tFrost;
uniform sampler2D tFrostNormal;
uniform sampler2D tTrail;
uniform sampler2D tScene;
uniform float uRevealProgress;
varying vec2 vUv;

void main() {
  float melt = clamp(texture2D(tTrail, vUv).r + uRevealProgress, 0.0, 1.0);
  vec2 n = (texture2D(tFrostNormal, vUv * 2.0).rg * 2.0 - 1.0) * 0.025 * (1.0 - melt);
  vec3 sceneCol = texture2D(tScene, vUv + n).rgb;
  vec3 frostCol = texture2D(tFrost, vUv * 2.0).rgb * vec3(0.78, 0.94, 0.90);

  // Glowing emerald melt rim
  float rim = smoothstep(0.25, 0.52, melt) * (1.0 - smoothstep(0.52, 0.78, melt));
  vec3 col = mix(frostCol, sceneCol, smoothstep(0.32, 0.68, melt));
  col += vec3(0.06, 0.88, 0.50) * rim * 0.65;
  gl_FragColor = vec4(col, 1.0);
}
