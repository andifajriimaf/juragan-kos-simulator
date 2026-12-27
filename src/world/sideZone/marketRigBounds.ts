import * as THREE from 'three';

// Three tests a SkinnedMesh's own local sphere against each render camera.
// A standing market character can extend a full arm or stride beyond idle bounds.
// Convert once, never skin vertices each frame or hide the interaction root.
export function setMarketRigBounds(root: THREE.Group, height: number): void {
  root.updateWorldMatrix(true, true);
  const center = new THREE.Vector3(0, height * 0.5, 0).applyMatrix4(root.matrixWorld);
  const inverse = new THREE.Matrix4();
  root.traverse(part => {
    if (!(part instanceof THREE.SkinnedMesh)) return;
    inverse.copy(part.matrixWorld).invert();
    part.boundingSphere = new THREE.Sphere(center.clone(), height * 0.95).applyMatrix4(inverse);
    part.frustumCulled = true;
  });
}
