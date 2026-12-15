precision highp float;
uniform sampler2D tScene;
uniform vec2 uResolution;
uniform float uChromaticAberration;
varying vec3 vNormalView;
varying vec3 vViewDir;

void main() {
  vec2 screenUv = gl_FragCoord.xy / uResolution;
  vec3 N = normalize(vNormalView);
  vec3 V = normalize(vViewDir);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

  vec2 refrOffset = N.xy * 0.055;
  float ca = uChromaticAberration * (0.6 + fresnel * 1.4);
  float r = texture2D(tScene, screenUv + refrOffset * (1.0 + ca)).r;
  float g = texture2D(tScene, screenUv + refrOffset).g;
  float b = texture2D(tScene, screenUv + refrOffset * (1.0 - ca)).b;

  vec3 glassCol = vec3(r, g, b) + vec3(0.95, 0.82, 0.88) * fresnel * 0.42;
  gl_FragColor = vec4(glassCol, 0.94);
}
