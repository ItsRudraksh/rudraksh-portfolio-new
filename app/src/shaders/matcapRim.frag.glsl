precision highp float;
varying vec3 vNormalView;
varying vec3 vViewPos;

uniform vec3 uSkinBase;     // Warm skin / stone tone e.g. #D9B39B
uniform vec3 uSkinShadow;   // Warm subsurface shadow e.g. #6B3B2E
uniform vec3 uRimColor;     // Stage-driven key rim (sunlight cream or crimson)
uniform float uRimPower;
uniform float uSssStrength; // Subsurface wrap intensity (0.35 - 0.65)

void main() {
  vec3 N = normalize(vNormalView);
  vec3 V = normalize(-vViewPos);

  // Studio 3-point lighting with warm subsurface wrap
  vec3 keyDir = normalize(vec3(0.55, 0.75, 0.65));
  vec3 fillDir = normalize(vec3(-0.7, 0.25, 0.45));

  float keyDot = dot(N, keyDir);
  float wrapDiff = clamp((keyDot + 0.45) / 1.45, 0.0, 1.0);
  float fillDiff = clamp(dot(N, fillDir) * 0.5 + 0.5, 0.0, 1.0) * 0.35;

  // Subsurface scattering terminator glow
  float sss = pow(clamp(1.0 - abs(keyDot), 0.0, 1.0), 2.2) * uSssStrength;
  vec3 albedo = mix(uSkinShadow, uSkinBase, wrapDiff + fillDiff);
  albedo += vec3(0.85, 0.32, 0.20) * sss;

  // Soft velvet specular + Fresnel studio rim (never wet black latex)
  vec3 H = normalize(keyDir + V);
  float spec = pow(max(dot(N, H), 0.0), 18.0) * 0.14;
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), uRimPower);

  vec3 color = albedo + vec3(spec) + uRimColor * fresnel * 0.55;
  gl_FragColor = vec4(color, 1.0);
}
