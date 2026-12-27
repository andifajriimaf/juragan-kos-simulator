import * as THREE from 'three';
import type { SeasonId } from '../game/core/seasons.ts';

export const COZY_TREE_URL = './models/props/cozy-trees-v3.glb';

const BROAD = ['cozy_bark', 'cozy_leaf_spring', 'cozy_leaf_summer', 'cozy_leaf_autumn', 'cozy_snow_cap'];
const PINE = ['fir_bark', 'fir_pine_boughs', 'fir_snow_cap'];

/** Palet & bunga sudah tertanam pada vertex. Jangan kalikan daun hijau dengan tint sakura. */
export function selectCozyLeaves(mat: THREE.MeshStandardMaterial, season: SeasonId, rain: boolean): boolean {
  if (!mat.name.startsWith('cozy_leaf_')) return false;
  mat.visible = mat.name === 'cozy_leaf_' + season;
  mat.color.setScalar(rain ? 0.76 : 1);
  return true;
}

/** Satu unduhan, pangkal di nol. Validasi seluruh kit sebelum memisahkan pohon dan pinus. */
export function splitCozyTrees(scene: THREE.Group) {
  const parts = new Map<string, THREE.Mesh>();
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial &&
        obj.geometry.hasAttribute('color')) parts.set(obj.material.name, obj);
  });
  const assemble = (names: string[]) => {
    const root = new THREE.Group();
    for (const name of names) {
      const mesh = parts.get(name);
      if (!mesh || !(mesh.material instanceof THREE.MeshStandardMaterial)) throw new Error('Bagian pohon Cozy hilang: ' + name);
      mesh.geometry.userData.shared = true;
      mesh.visible = !name.includes('snow_cap');
      selectCozyLeaves(mesh.material, 'spring', false);
      root.add(mesh);
    }
    return root;
  };
  const broad = assemble(BROAD);
  const pine = assemble(PINE);
  // Variasi proporsi, geometri tetap dibagi. Pembungkus menjaga skala saat mount diatur.
  const common = [1, 0.91, 1.06].map((width) => {
    const tree = broad.clone(true);
    tree.scale.set(width, 1, width);
    return new THREE.Group().add(tree);
  });
  return { common, pine };
}
