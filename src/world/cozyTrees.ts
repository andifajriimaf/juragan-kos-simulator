import * as THREE from 'three';
import { getSeasonMeta, type SeasonId } from '../game/core/seasons.ts';

export const COZY_TREE_URL = './models/props/cozy-trees-v3.glb';

const BROAD = ['cozy_bark', 'cozy_leaf_summer'];
const PINE = ['fir_bark', 'fir_pine_boughs'];

/** Gunakan geometri tajuk hijau yang sama, tint material berbeda setiap fase tropis. */
export function selectCozyLeaves(mat: THREE.MeshStandardMaterial, season: SeasonId, rain: boolean): boolean {
  if (!mat.name.startsWith('cozy_leaf_')) return false;
  mat.visible = mat.name === 'cozy_leaf_summer';
  const meta = getSeasonMeta(season);
  mat.color.setHex(rain ? meta.foliageRainTintHex : meta.foliageTintHex);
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
