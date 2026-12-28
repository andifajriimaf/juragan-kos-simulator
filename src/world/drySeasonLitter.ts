import * as THREE from 'three';
import { getSeasonForDay, type WeatherId } from '../game/core/seasons.ts';

/** Small folded leaves, fixed to the ground and rendered in one instanced batch.
 * No textures, shadows, colliders or per-frame allocations. */
export class DrySeasonLitter {
  readonly mesh: THREE.InstancedMesh;
  constructor(parent: THREE.Object3D, patches: readonly (readonly [number, number, number])[]) {
    // Four triangles form the curled leaf with a raised central vein.
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, -0.09, -0.045, 0.004, 0, 0, 0.019, 0,
      0, 0, -0.09, 0, 0.019, 0, 0.045, 0.004, 0,
      -0.045, 0.004, 0, 0, 0, 0.085, 0, 0.019, 0,
      0, 0.019, 0, 0, 0, 0.085, 0.045, 0.004, 0,
    ], 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    mat.userData.mutable = true;
    const leavesPerPatch = 8;
    this.mesh = new THREE.InstancedMesh(geo, mat, patches.length * leavesPerPatch);
    this.mesh.name = 'dry-season-fallen-leaves';
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const colors = [0xc58c41, 0xb66e34, 0x97734b, 0xd7ae55];
    for (let p = 0; p < patches.length; p++) {
      const [x, y, z] = patches[p];
      for (let i = 0; i < leavesPerPatch; i++) {
        const index = p * leavesPerPatch + i;
        const angle = index * 2.39996;
        const r = 0.15 + (i % 4) * 0.16;
        dummy.position.set(x + Math.cos(angle) * r, y, z + Math.sin(angle) * r);
        dummy.rotation.y = angle;
        dummy.scale.setScalar(0.72 + (i % 3) * 0.18);
        dummy.updateMatrix();
        this.mesh.setMatrixAt(index, dummy.matrix);
        this.mesh.setColorAt(index, tint.setHex(colors[index % colors.length]));
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.computeBoundingSphere();
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  sync(day: number, weather: WeatherId, enabled: boolean): void {
    this.mesh.visible = enabled && weather !== 'rain' && getSeasonForDay(day).id === 'summer';
  }
}
