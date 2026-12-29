import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Each rigid pair spins around the same Z axis. Preserve the original pivot
// and both tyre profiles, even when left and right have different geometry.
export function marketAxles(wheels: THREE.Object3D[]): THREE.Object3D[] {
  if (wheels.length !== 4) return wheels;
  const result: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i += 2) {
    const a = wheels[i], b = wheels[i + 1];
    if (!(a instanceof THREE.Mesh && b instanceof THREE.Mesh) || !a.parent || a.parent !== b.parent ||
        a.material !== b.material || a.position.x !== b.position.x || a.position.y !== b.position.y ||
        a.quaternion.w !== 1 || b.quaternion.w !== 1 || !a.scale.equals(b.scale) ||
        a.scale.z === 0 || a.children.length || b.children.length ||
        a.userData.radiansPerMeter !== b.userData.radiansPerMeter) {
      result.push(a,b);
      continue;
    }
    const other = b.geometry.clone().translate(0, 0, (b.position.z - a.position.z) / a.scale.z);
    const merged = mergeGeometries([a.geometry, other]);
    other.dispose();
    if (!merged) { result.push(a,b); continue; }
    a.geometry.dispose();
    b.geometry.dispose();
    a.geometry = merged;
    b.removeFromParent();
    result.push(a);
  }
  return result;
}
