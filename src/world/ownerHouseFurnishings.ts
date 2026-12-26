import * as THREE from 'three';
import type { OwnerHouseTier } from '../game/core/ownerHouseProgress.ts';
import { OWNER_ROOM_ANNEX_WIDTH, OWNER_ROOM_HALF_WIDTH, OWNER_ROOM_ORIGIN_X, OWNER_ROOM_ORIGIN_Z } from '../game/core/ownerRoom.ts';
import { addBox, addCylinder, type OwnerRoomMaterials } from './ownerRoomKit';
import { buildOwnerPlant } from './ownerRoomDecor';
import type { AABB } from './KosWorld';

// Tambahan bentuk, bukan sekadar recolor; ukuran dasar tetap sama agar pose & collider lama aman.
export function upgradeOwnerBed(g: THREE.Group, m: OwnerRoomMaterials, tier: OwnerHouseTier): void {
  if (tier === 1) return;
  const upholstery = tier === 4 ? m.fabricCream : tier === 3 ? m.fabricGreen : m.linenBeige;
  addBox(g, 1.14, 0.49, 0.12, 0, 0.89, -0.98, upholstery);
  // Guling dan selimut dekoratif di atas bedding asli, tanpa menaikkan permukaan pose tidur.
  addCylinder(g, 0.07, 0.07, 0.32, 0.45, 0.73, -0.49, m.fabricCream, 12, false).rotation.x = Math.PI / 2;
  if (tier >= 3) {
    for (const x of [-0.39, -0.13, 0.13, 0.39]) {
      addBox(g, 0.018, 0.46, 0.018, x, 0.89, -0.91, m.woodWarm, false, false);
    }
    addBox(g, 0.035, 0.19, 1.95, -0.61, 0.45, 0, upholstery, false, false);
    addBox(g, 0.035, 0.19, 1.95, 0.61, 0.45, 0, upholstery, false, false);
  }
  if (tier === 4) {
    addBox(g, 1.36, 0.13, 0.13, 0, 1.24, -1.06, m.woodDark);
    addBox(g, 1.22, 0.025, 0.025, 0, 1.24, -0.98, m.brass, false, false);
    for (const x of [-0.4, 0.4]) {
      addBox(g, 0.23, 0.16, 0.2, x, 0.79, -0.55, m.fabricBlue, false, false);
    }
  }
}

export function upgradeOwnerDesk(g: THREE.Group, m: OwnerRoomMaterials, tier: OwnerHouseTier): void {
  if (tier === 1) return;
  // Laci dangkal di kiri, menyisakan ruang kaki di titik kursi.
  addBox(g, 0.26, 0.2, 0.46, -0.39, 0.59, 0, m.woodMid);
  addBox(g, 0.21, 0.14, 0.025, -0.39, 0.59, 0.24, m.woodLight);
  addBox(g, 0.09, 0.02, 0.025, -0.39, 0.59, 0.26, m.brass, false, false);
  if (tier >= 3) {
    // Rak atas berdiri di pinggir meja, tidak menggantikan buku catatan interaktif.
    for (const x of [-0.53, 0.53]) addBox(g, 0.055, 0.62, 0.07, x, 1.03, -0.25, m.woodDark);
    addBox(g, 1.1, 0.055, 0.22, 0, 1.36, -0.18, m.woodLight);
    for (let i = 0; i < 5; i++) addBox(g, 0.065, 0.2, 0.15, -0.36 + i * 0.07, 1.49, -0.18, m.bookCovers[i], false, false);
  }
  if (tier === 4) {
    addBox(g, 1.04, 0.18, 0.04, 0, 1.49, -0.28, m.woodDark);
    addBox(g, 0.47, 0.28, 0.035, 0.24, 1.55, -0.17, m.dark);
    addBox(g, 0.43, 0.24, 0.015, 0.24, 1.55, -0.145, m.glass, false, false);
    addBox(g, 0.16, 0.025, 0.13, 0.24, 1.405, -0.16, m.metalSteel, false, false);
  }
}

export function upgradeOwnerStorage(g: THREE.Group, m: OwnerRoomMaterials, tier: OwnerHouseTier): void {
  if (tier === 1) return;
  // Panel berbingkai di pintu kanan, menggantikan rupa panel polos.
  for (const z of [0.11, 0.46]) addBox(g, 0.025, 1.12, 0.045, -0.336, 1.18, z, m.woodDark, false, false);
  for (const y of [0.64, 1.72]) addBox(g, 0.025, 0.045, 0.39, -0.336, y, 0.285, m.woodDark, false, false);
  if (tier >= 3) addBox(g, 0.016, 0.99, 0.29, -0.35, 1.18, 0.285, m.mirror, false, false);
  if (tier === 4) {
    addBox(g, 0.66, 0.1, 1.25, 0, 2.06, 0, m.woodDark);
    addBox(g, 0.025, 0.027, 1.15, -0.34, 2.06, 0, m.brass, false, false);
    for (const z of [-0.56, 0.56]) addBox(g, 0.026, 1.7, 0.04, -0.342, 1.05, z, m.brass, false, false);
  }
}

function addCollider(colliders: AABB[], x: number, z: number, width: number, depth: number): void {
  colliders.push({
    minX: OWNER_ROOM_ORIGIN_X + x - width / 2,
    maxX: OWNER_ROOM_ORIGIN_X + x + width / 2,
    minZ: OWNER_ROOM_ORIGIN_Z + z - depth / 2,
    maxZ: OWNER_ROOM_ORIGIN_Z + z + depth / 2,
  });
}

function buildLounge(parent: THREE.Group, m: OwnerRoomMaterials, colliders: AABB[], x: number, tier: OwnerHouseTier): void {
  const z = -1.92;
  const fabric = tier === 4 ? m.fabricCream : tier === 3 ? m.fabricGreen : m.fabricBlue;
  const sofa = new THREE.Group();
  sofa.position.set(x, 0, z);
  for (const px of [-0.7, 0.7]) for (const pz of [-0.29, 0.29]) {
    addBox(sofa, 0.09, 0.15, 0.09, px, 0.075, pz, m.woodDark);
  }
  addBox(sofa, 1.68, 0.13, 0.73, 0, 0.215, 0, m.woodMid);
  addBox(sofa, 1.68, 0.5, 0.12, 0, 0.59, -0.32, m.woodMid);
  addBox(sofa, 1.54, tier === 1 ? 0.09 : 0.19, 0.61, 0, tier === 1 ? 0.33 : 0.38, 0.02, fabric);
  if (tier >= 2) {
    addBox(sofa, 1.55, 0.46, 0.17, 0, 0.65, -0.24, fabric);
    for (const px of [-0.76, 0.76]) addBox(sofa, 0.17, 0.38, 0.72, px, 0.48, 0, fabric);
  }
  if (tier >= 3) for (const px of [-0.43, 0.43]) {
    addBox(sofa, 0.37, 0.32, 0.13, px, 0.61, -0.1, m.fabricCream).rotation.z = px * 0.25;
  }
  if (tier === 4) {
    addBox(sofa, 1.56, 0.04, 0.04, 0, 0.245, 0.37, m.brass, false, false);
    addBox(sofa, 0.52, 0.035, 0.41, 0.38, 0.495, 0.04, m.linenBeige, false, false);
  }
  parent.add(sofa);
  addCollider(colliders, x, z, 1.7, 0.77);
  addBox(parent, 1.74, 0.025, 1.25, x, 0.014, -0.9, m.linenBeige, false, true);
  // Meja kopi kecil di depan sofa; jalur lintas tetap terbuka di z = 0.4..1.4.
  addBox(parent, 0.85, 0.075, 0.48, x, 0.4, -0.91, m.woodLight);
  for (const px of [-0.32, 0.32]) addBox(parent, 0.065, 0.35, 0.34, x + px, 0.175, -0.91, m.woodDark);
  addCylinder(parent, 0.06, 0.05, 0.1, x + 0.2, 0.49, -0.91, m.ceramicBlue, 12, false);
  addCollider(colliders, x, -0.91, 0.85, 0.48);
}

function buildKitchen(parent: THREE.Group, m: OwnerRoomMaterials, colliders: AABB[], x: number): void {
  const z = -2.13;
  addBox(parent, 1.43, 0.83, 0.64, x - 0.28, 0.415, z, m.woodMid);
  addBox(parent, 1.49, 0.08, 0.7, x - 0.28, 0.87, z, m.ceramic);
  for (const dx of [-0.65, 0.02]) {
    addBox(parent, 0.58, 0.63, 0.035, x + dx, 0.43, z + 0.335, m.woodLight);
    addBox(parent, 0.15, 0.027, 0.025, x + dx, 0.63, z + 0.365, m.brass, false, false);
  }
  addBox(parent, 0.43, 0.025, 0.37, x - 0.62, 0.92, z, m.metalSteel, false, false);
  addCylinder(parent, 0.025, 0.025, 0.24, x - 0.62, 1.02, z - 0.23, m.metalSteel, 10, false);
  addBox(parent, 0.04, 0.045, 0.2, x - 0.62, 1.13, z - 0.15, m.metalSteel, false, false);
  addBox(parent, 0.45, 0.04, 0.42, x + 0.03, 0.93, z, m.dark, false, false);
  for (const dx of [-0.11, 0.11]) addCylinder(parent, 0.09, 0.09, 0.025, x + 0.03 + dx, 0.965, z, m.metalDark, 12, false);
  addBox(parent, 0.54, 1.55, 0.66, x + 0.73, 0.775, z, m.white);
  addBox(parent, 0.5, 1.01, 0.04, x + 0.73, 0.54, z + 0.35, m.metalSteel);
  addBox(parent, 0.5, 0.42, 0.04, x + 0.73, 1.29, z + 0.35, m.white);
  addBox(parent, 0.04, 0.2, 0.04, x + 0.53, 0.81, z + 0.39, m.dark, false, false);
  addCollider(colliders, x, z, 2.08, 0.75);
}

function buildDining(parent: THREE.Group, m: OwnerRoomMaterials, colliders: AABB[], x: number): void {
  const z = -1.7;
  addBox(parent, 1.25, 0.07, 0.73, x, 0.77, z, m.woodWarm);
  for (const dx of [-0.51, 0.51]) for (const dz of [-0.27, 0.27]) {
    addBox(parent, 0.08, 0.73, 0.08, x + dx, 0.365, z + dz, m.woodDark);
  }
  for (const dx of [-0.42, 0.42]) {
    addBox(parent, 0.4, 0.07, 0.4, x + dx, 0.46, z + 0.53, m.fabricCream);
    addBox(parent, 0.4, 0.48, 0.06, x + dx, 0.72, z + 0.7, m.woodMid);
    for (const lx of [-0.15, 0.15]) addBox(parent, 0.045, 0.43, 0.35, x + dx + lx, 0.215, z + 0.53, m.woodDark);
  }
  addCylinder(parent, 0.1, 0.07, 0.19, x, 0.9, z, m.ceramicBlue, 14, false);
  addBox(parent, 1.45, 0.075, 0.23, x, 1.53, -2.43, m.woodLight);
  for (let i = 0; i < 6; i++) addBox(parent, 0.09, 0.26, 0.17, x - 0.55 + i * 0.1, 1.7, -2.42, m.bookCovers[i], false, false);
  addCollider(colliders, x, z + 0.18, 1.3, 1.15);
}

/** Ruang bertambah ke kanan; lorong depan kontinu, furnitur asli & pintu tetap di posisi lama. */
export function buildOwnerHouseAnnex(
  parent: THREE.Group, m: OwnerRoomMaterials, colliders: AABB[], house: OwnerHouseTier, lounge: OwnerHouseTier
): void {
  for (let i = 1; i < house; i++) {
    const edge = OWNER_ROOM_HALF_WIDTH + (i - 1) * OWNER_ROOM_ANNEX_WIDTH;
    const x = edge + OWNER_ROOM_ANNEX_WIDTH / 2;
    // Batas ruang visually framed dengan lis & posting di belakang, tanpa menghalangi lorong.
    addBox(parent, 0.05, 0.022, 5.18, edge, 0.012, 0, m.floorTrim, false, true);
    addBox(parent, 0.1, 2.95, 0.14, edge, 1.475, -2.48, m.wallTrim);
    if (i === 1) buildLounge(parent, m, colliders, x, lounge);
    if (i === 2) buildKitchen(parent, m, colliders, x);
    if (i === 3) buildDining(parent, m, colliders, x);
    const plant = buildOwnerPlant(m);
    plant.position.set(edge + 0.3, 0, 2.08);
    parent.add(plant);
    addCollider(colliders, edge + 0.3, 2.08, 0.4, 0.4);
  }
}
