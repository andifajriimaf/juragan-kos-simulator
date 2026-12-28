import * as THREE from 'three';
import { riverStone } from './lakeStaticDetails.ts';

/** Decorative, flat stones. The last landing sits in the gap between garden rows
 * west of the wooden ramp, so neither crops nor ramp geometry is covered. */
export const LAKE_APPROACH_STONES: readonly (readonly [x: number, z: number, width: number, depth: number, yaw: number])[] = [
  [1.92,4.5,.90,.62,-.05], [1.96,3.86,.82,.62,.08], [2.08,3.22,.86,.62,-.15],
  [2.44,2.63,.88,.62,.15], [3.02,2.13,.86,.62,-.14], [3.63,1.73,.88,.62,.15],
  [4.12,1.17,.83,.60,-.12], [4.29,.53,.82,.60,.08], [4.30,-.11,.82,.60,-.10],
  [4.29,-.73,.80,.56,.08], [4.05,-1.07,.44,.16,0],
  [3.57,-1.84,.58,.52,-.10],
] as const;

const STONE_TONES = [0xd9c4a4, 0xcbb598, 0xe1ceb1, 0xc6b39b] as const;

/** Rounding and natural color variation share one geometry and material. */
export function buildLakeApproachPath(): THREE.InstancedMesh {
  const geometry = riverStone(.5, 1);
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .94 });
  const batch = new THREE.InstancedMesh(geometry, material, LAKE_APPROACH_STONES.length);
  batch.name = 'lake_approach_path';
  const transform = new THREE.Matrix4(), scale = new THREE.Vector3(), color = new THREE.Color();
  for (let i = 0; i < LAKE_APPROACH_STONES.length; i++) {
    const [x,z,w,d,yaw] = LAKE_APPROACH_STONES[i];
    transform.makeRotationY(yaw).scale(scale.set(w,.09,d)).setPosition(x,.022,z);
    batch.setMatrixAt(i,transform);
    batch.setColorAt(i,color.setHex(STONE_TONES[i % STONE_TONES.length]));
  }
  batch.receiveShadow = true;
  batch.updateMatrix();
  batch.matrixAutoUpdate = false;
  batch.computeBoundingSphere();
  return batch;
}
