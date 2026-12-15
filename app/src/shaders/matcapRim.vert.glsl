precision highp float;

#include <skinning_pars_vertex>

varying vec3 vNormalView;
varying vec3 vViewDir;
varying vec3 vViewPos;

void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>

  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
  vViewPos = mvPosition.xyz;
  vViewDir = normalize(-mvPosition.xyz);
  vNormalView = normalize(normalMatrix * objectNormal);
  gl_Position = projectionMatrix * mvPosition;
}
