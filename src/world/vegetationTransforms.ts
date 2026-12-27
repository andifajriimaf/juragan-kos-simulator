import * as THREE from 'three';

// Hanya untuk klon yang sudah ditempatkan. Matriks dunia tetap mengikuti induk.
// Di kos, biarkan mesh bergerak mengikuti SeasonalFoliageSystem.
export function cacheVegetationTransforms(root: THREE.Group, wind: boolean): void {
  root.traverse(node => {
    if (!node.matrixAutoUpdate || (wind && node instanceof THREE.Mesh)) return;
    node.updateMatrix();
    node.matrixAutoUpdate = false;
  });
}
