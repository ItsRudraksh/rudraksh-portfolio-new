import * as THREE from 'three';

/**
 * Generates razor-thin, asymmetric triangular & jagged prism shards
 * (replacing chunky 6-sided hexagonal stop-sign cylinders).
 */
export function createAsymmetricGlassShardGeometry(
  seed = 1,
  scale = 1.0,
  thickness = 0.022
): THREE.BufferGeometry {
  const rand = (n: number) => {
    const x = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  const shape = new THREE.Shape();
  const a = (0.35 + rand(1) * 0.45) * scale;
  const b = (0.45 + rand(2) * 0.55) * scale;
  const c = (0.25 + rand(3) * 0.45) * scale;

  shape.moveTo(0, b);
  shape.lineTo(a * 0.85, -b * 0.35);
  if (rand(4) > 0.35) {
    // 4-vertex asymmetric splinter
    shape.lineTo(-c * 0.4, -b * 0.72);
  }
  shape.lineTo(-a * 0.65, 0.08 * scale);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.35,
    bevelSize: thickness * 0.28,
    bevelSegments: 1,
    curveSegments: 1,
  });

  geo.center();
  geo.computeVertexNormals();
  return geo;
}
