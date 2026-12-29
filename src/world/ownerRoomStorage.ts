import * as THREE from 'three';
import type { OwnerHouseTier } from '../game/core/ownerHouseProgress.ts';
import { addBox, addRoundedBox, addCushion, addPlane, ownerWood, type OwnerRoomMaterials } from './ownerRoomKit';

export function buildOwnerWardrobe(m: OwnerRoomMaterials, tier: OwnerHouseTier): THREE.Group {
  const g = new THREE.Group();
  const wood = ownerWood(m, tier);
  const boutique = tier === 4;
  addBox(g, 0.58, 1.86, 1.16, 0, 1.01, 0, wood);
  addBox(g, 0.54, 0.08, 1.1, 0, 0.04, 0, wood);
  addRoundedBox(g, 0.64, 0.07, 1.22, 0, 1.975, 0, wood);
  for (const side of [-1, 1]) {
    const z = side * 0.287;
    addBox(g, 0.035, 1.76, 0.55, -0.3, 1.01, z, wood);
    if (tier >= 3 && side < 0) {
      // Cermin statis, tanpa kamera refleksi.
      if (boutique) addCushion(g, 0.405, 1.55, 0.018, -0.325, 1.01, z, m.brass).rotation.y = -Math.PI / 2;
      addCushion(g, 0.37, 1.51, 0.025, -0.329, 1.01, z, m.mirror).rotation.y = -Math.PI / 2;
    } else if (tier > 1) {
      // Kisi rotan di tengah panel tanpa menambah material per bilah.
      for (let i = -3; i <= 3; i++) {
        addBox(g, 0.012, 0.044, 0.32, -0.324, 1.43 + i * 0.065, z, m.woodLight);
      }
      for (const offset of [-0.195, 0.195]) {
        addBox(g, 0.025, 1.54, 0.035, -0.327, 1.01, z + offset, wood);
      }
      for (const y of [0.25, 1.77]) addBox(g, 0.025, 0.035, 0.35, -0.327, y, z, wood);
    }
    addBox(g, 0.04, boutique ? 0.29 : 0.065, 0.04, -0.337, 1.01, side * 0.056, m.brass, false);
  }
  if (tier > 1) {
    // Sisi luar terlihat dari pintu masuk dan dari kamera dekor.
    for (const z of [-0.59, 0.59]) {
      for (const y of [0.31, 0.38, 1.66, 1.73]) {
        addBox(g, 0.4, 0.022, 0.018, 0, y, z, m.woodLight);
      }
      for (const y of [0.19, 1.85]) addBox(g, 0.54, 0.044, 0.02, 0, y, z, m.woodLight);
      for (const x of [-0.22, 0.22]) addBox(g, 0.035, 1.64, 0.02, x, 1.02, z, wood);
    }
  }
  return g;
}

export function buildOwnerBookshelf(m: OwnerRoomMaterials, photo: THREE.Material, tier: OwnerHouseTier): THREE.Group {
  const g = new THREE.Group();
  const wood = ownerWood(m, tier);
  for (const x of [-0.455, 0.455]) addBox(g, 0.06, 1.24, 0.32, x, 0.62, 0, wood);
  for (const y of [0.06, 0.45, 0.84, 1.23]) addBox(g, 0.85, 0.05, 0.32, 0, y, 0, wood);
  for (let i = 0; i < 4; i++) {
    const h = 0.22 + (i % 3) * 0.035;
    addBox(g, 0.086, h, 0.18, -0.36 + i * 0.09, 0.865 + h / 2, 0, m.bookCovers[i % 2], false);
  }
  addRoundedBox(g, 0.54, 0.26, 0.29, 0, 0.215, 0, m.linenBeige);
  addBox(g, 0.14, 0.028, 0.014, 0, 0.25, 0.146, wood);
  addRoundedBox(g, 0.35, 0.14, 0.26, 0.2, 0.545, 0, m.fabricGreen);
  addBox(g, 0.31, 0.24, 0.035, 0.18, 1.375, 0, wood);
  addPlane(g, 0.26, 0.19, 0.18, 1.375, 0.019, photo);
  return g;
}

export function buildOwnerLowCabinet(m: OwnerRoomMaterials, tier: OwnerHouseTier): THREE.Group {
  const g = new THREE.Group();
  const wood = ownerWood(m, tier);
  addBox(g, 1.24, 0.5, 0.35, 0, 0.25, 0, wood);
  addBox(g, 1.3, 0.045, 0.38, 0, 0.5225, 0, wood);
  for (const x of [-0.3, 0.3]) {
    addBox(g, 0.575, 0.39, 0.02, x, 0.26, 0.184, wood);
    addBox(g, 0.13, 0.025, 0.03, x, 0.37, 0.207, m.brass, false);
  }
  return g;
}
