precision highp float;

uniform sampler2D tScene;
uniform vec2 uResolution;
uniform float uChromaticAberration;

varying vec3 vNormalView;
varying vec3 vViewDir;

void main() {
  vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  vec3 N = normalize(vNormalView);
  vec3 V = normalize(vViewDir);

  float ndotv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndotv, 2.8);

  vec2 refrOffset = N.xy * 0.068;
  float ca = uChromaticAberration * (0.65 + fresnel * 1.75);

  vec2 uvR = clamp(screenUv + refrOffset * (1.0 + ca), vec2(0.002), vec2(0.998));
  vec2 uvG = clamp(screenUv + refrOffset, vec2(0.002), vec2(0.998));
  vec2 uvB = clamp(screenUv + refrOffset * (1.0 - ca), vec2(0.002), vec2(0.998));

  float r = texture2D(tScene, uvR).r;
  float g = texture2D(tScene, uvG).g;
  float b = texture2D(tScene, uvB).b;

  // Specular shard edge reflection + subtle rainbow caustic rim
  vec3 L = normalize(vec3(-0.45, 0.72, 0.52));
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 42.0);
  vec3 prismRim = mix(vec3(0.95, 0.72, 0.78), vec3(0.42, 0.96, 0.92), clamp(N.x * 0.5 + 0.5, 0.0, 1.0));

  vec3 refracted = vec3(r, g, b) * 1.12;
  vec3 glassCol = refracted + prismRim * fresnel * 0.58 + vec3(1.0, 0.94, 0.96) * spec * 0.9;
  gl_FragColor = vec4(glassCol, 0.96);
}
