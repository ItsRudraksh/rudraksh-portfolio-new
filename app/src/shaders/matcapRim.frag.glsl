precision highp float;

uniform sampler2D tMatcap;
uniform vec3 uRimColor;
uniform float uRimPower;
uniform float uRimIntensity;
uniform float uTime;

varying vec3 vNormalView;
varying vec3 vViewDir;

void main() {
  vec3 N = normalize(vNormalView);
  vec3 V = normalize(vViewDir);

  vec3 r = reflect(-V, N);
  float m = 2.0 * sqrt(r.x * r.x + r.y * r.y + (r.z + 1.0) * (r.z + 1.0));
  vec2 matcapUv = mix(N.xy * 0.46 + 0.5, r.xy / max(m, 0.001) + 0.5, 0.22);
  vec3 matcapCol = texture2D(tMatcap, clamp(matcapUv, vec2(0.02), vec2(0.98))).rgb;

  // Sculptural key relief so marble contours read cleanly in dark obsidian silhouette
  float wrapKey = 0.48 + 0.38 * max(dot(N, normalize(vec3(-0.38, 0.58, 0.72))), 0.0);

  float ndotv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndotv, uRimPower);
  float pulse = 0.92 + 0.08 * sin(uTime * 2.2);

  vec3 col = matcapCol * wrapKey + uRimColor * fresnel * uRimIntensity * pulse;
  gl_FragColor = vec4(col, 1.0);
}
