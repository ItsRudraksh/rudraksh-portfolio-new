precision highp float;

uniform float uTime;
uniform float uSeedOffset;

varying vec2 vUv;

void main() {
  vUv = uv;
  vec3 pos = position;

  // Subtle suspended blueprint sheet curvature & thermal flutter
  float bow = sin(uv.x * 3.14159265) * 0.085;
  float flutter = sin(uv.y * 3.8 + uTime * 1.3 + uSeedOffset * 6.2831) * 0.032;
  pos.z += bow + flutter;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
