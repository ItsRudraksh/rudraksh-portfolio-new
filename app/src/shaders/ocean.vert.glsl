precision highp float;

uniform float uTime;

varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec3 pos = position;
  vec4 worldPos = modelMatrix * vec4(pos, 1.0);

  // Gentle sunlit ocean swell
  float swell = sin(worldPos.x * 0.62 + uTime * 1.05) * 0.045
              + cos(worldPos.z * 0.78 - uTime * 0.85) * 0.04;
  pos.z += swell;

  worldPos = modelMatrix * vec4(pos, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
