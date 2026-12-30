import * as THREE from 'three';
import type { OwnerHouseTier } from '../game/core/ownerHouseProgress.ts';
import { OWNER_ROOM_ANNEX_WIDTH, OWNER_ROOM_HALF_WIDTH } from '../game/core/ownerRoom.ts';
import { addBox, addRoundedBox, addCylinder, addCushion, ownerWood, type OwnerRoomMaterials } from './ownerRoomKit';
import { buildOwnerPlant } from './ownerPlant';
import type { OwnerLayout } from './ownerLayout';

// Bangun dalam koordinat ruang, lalu pusatkan pivot sebelum diputar pemain.
function place(layout: OwnerLayout, id: Parameters<OwnerLayout['add']>[0], group: THREE.Group,
  x: number, z: number, size?: [number, number]) {
  for (const child of group.children) {
    child.position.x -= x;
    child.position.z -= z;
  }
  layout.add(id, group, x, z, 0, size);
}

function buildLounge(m: OwnerRoomMaterials, layout: OwnerLayout, x: number, tier: OwnerHouseTier): void {
  const z = -1.92;
  const fabric = tier === 4 ? m.fabricCream : tier === 3 ? m.fabricGreen : m.fabricBlue;
  const wood = ownerWood(m, tier);
  const sofa = new THREE.Group();

  for (const px of [-0.7, 0.7]) for (const pz of [-0.29, 0.29]) {
    addBox(sofa, 0.09, 0.15, 0.09, px, 0.075, pz, m.woodDark);
  }
  addBox(sofa, 1.68, 0.13, 0.73, 0, 0.215, 0, wood);
  addBox(sofa, 1.68, 0.5, 0.12, 0, 0.59, -0.32, wood);
  addCushion(sofa, 1.54, tier === 1 ? 0.09 : 0.19, 0.61, 0, tier === 1 ? 0.33 : 0.38, 0.02, fabric);
  if (tier >= 2) {
    for (const px of [-0.36, 0.36]) addCushion(sofa, 0.71, 0.5, 0.17, px, 0.67, -0.24, fabric);
    for (const px of [-0.76, 0.76]) addCushion(sofa, 0.17, 0.38, 0.72, px, 0.48, 0, fabric);
  }
  if (tier >= 3) for (const px of [-0.43, 0.43]) {
    const accent = tier === 3 ? m.mustard : px < 0 ? m.fabricGreen : m.fabricRed;
    addCushion(sofa, 0.33, 0.32, 0.13, px, 0.655, -0.07, accent).rotation.z = px * 0.35;
  }
  if (tier === 4) {
    addBox(sofa, 1.56, 0.04, 0.04, 0, 0.245, 0.37, m.brass, false, false);
    addBox(sofa, 0.52, 0.035, 0.41, 0.38, 0.495, 0.04, m.linenBeige, false, false);
  }
  if (tier === 2) {
    addCushion(sofa, 0.38, 0.28, 0.13, -0.4, 0.62, -0.06, m.mustard).rotation.z = 0.2;
  }
  // Pita tenun di sandaran dan kaki kayu.
  addBox(sofa, 1.45, 0.036, 0.03, 0, 0.795, -0.147, m.linenBeige, false);
  layout.add('sofa', sofa, x, z, 0, [1.7, 0.77]);
  const mat = new THREE.Group();
  addBox(mat, 1.74, 0.025, 1.25, x, 0.014, -0.9, m.linenBeige, false, true);
  for (const side of [-1, 1]) {
    for (const inset of [0.7, 0.78]) addBox(mat, 0.035, 0.004, 1.22, x + side * inset, 0.028, -0.9, m.fabricGreen, false, true);
  }
  place(layout, 'mat', mat, x, -0.9);
  const coffee = new THREE.Group();
  // Meja kopi kecil di depan sofa; jalur lintas tetap terbuka di z = 0.4..1.4.
  addRoundedBox(coffee, 0.85, 0.075, 0.48, x, 0.4, -0.91, wood);
  for (const px of [-0.32, 0.32]) addBox(coffee, 0.065, 0.35, 0.34, x + px, 0.175, -0.91, m.woodDark);
  addCylinder(coffee, 0.06, 0.05, 0.1, x + 0.2, 0.49, -0.91, m.ceramicBlue, 12, false);
  addBox(coffee, 0.52, 0.04, 0.35, x, 0.145, -0.91, m.woodDark);
  addBox(coffee, 0.27, 0.028, 0.17, x - 0.14, 0.453, -0.91, m.fabricGreen, false).rotation.y = 0.16;
  place(layout, 'coffee', coffee, x, -0.91, [0.85, 0.48]);
}

function buildKitchen(m: OwnerRoomMaterials, layout: OwnerLayout, x: number): void {
  const z = -2.13;
  const parent = new THREE.Group();
  addBox(parent, 1.43, 0.83, 0.64, x - 0.28, 0.415, z, m.woodMid);
  addRoundedBox(parent, 1.49, 0.08, 0.7, x - 0.28, 0.87, z, m.ceramic);
  for (const dx of [-0.65, 0.02]) {
    addRoundedBox(parent, 0.58, 0.63, 0.035, x + dx, 0.43, z + 0.335, m.fabricGreen);
    addBox(parent, 0.18, 0.036, 0.031, x + dx, 0.63, z + 0.365, m.brass, false, false);
  }
  addBox(parent, 0.43, 0.025, 0.37, x - 0.62, 0.92, z, m.metalSteel, false, false);
  addCylinder(parent, 0.025, 0.025, 0.24, x - 0.62, 1.02, z - 0.23, m.metalSteel, 10, false);
  addBox(parent, 0.04, 0.045, 0.2, x - 0.62, 1.13, z - 0.15, m.metalSteel, false, false);
  addBox(parent, 0.45, 0.04, 0.42, x + 0.03, 0.93, z, m.dark, false, false);
  for (const dx of [-0.11, 0.11]) addCylinder(parent, 0.09, 0.09, 0.025, x + 0.03 + dx, 0.965, z, m.metalDark, 12, false);
  // Bilah kabinet, lis meja dan rak rempah menyatu dengan unit dapur.
  for (const dx of [-0.65, 0.02]) {
    for (let i = -2; i <= 2; i++) addBox(parent, 0.036, 0.33, 0.012, x + dx + i * 0.086, 0.36, z + 0.359, m.woodMid);
  }
  addBox(parent, 1.4, 0.18, 0.04, x - 0.28, 0.995, z - 0.32, m.ceramic);
  for (const dx of [-0.35, -0.23]) {
    addCylinder(parent, 0.045, 0.05, 0.14, x + dx, 0.98, z - 0.19, m.ceramic, 8);
    addCylinder(parent, 0.05, 0.05, 0.025, x + dx, 1.06, z - 0.19, m.woodMid, 8);
  }
  place(layout, 'kitchen', parent, x - 0.28, z, [1.49, 0.76]);
  const fridge = new THREE.Group();
  addRoundedBox(fridge, 0.54, 1.55, 0.66, x + 0.73, 0.775, z, m.fabricGreen);
  addRoundedBox(fridge, 0.5, 1.01, 0.04, x + 0.73, 0.54, z + 0.35, m.fabricCream);
  addRoundedBox(fridge, 0.5, 0.42, 0.04, x + 0.73, 1.29, z + 0.35, m.white);
  addBox(fridge, 0.05, 0.25, 0.05, x + 0.54, 0.81, z + 0.39, m.brass, false, false);
  addBox(fridge, 0.49, 0.026, 0.02, x + 0.73, 1.065, z + 0.38, m.woodMid);
  addBox(fridge, 0.15, 0.19, 0.012, x + 0.81, 1.3, z + 0.38, m.fabricCream).rotation.z = -0.12;
  addBox(fridge, 0.07, 0.04, 0.02, x + 0.82, 1.38, z + 0.394, m.brass, false, false);
  place(layout, 'fridge', fridge, x + 0.74, z, [0.55, 0.82]);
}

function buildDining(parent: THREE.Group, m: OwnerRoomMaterials, layout: OwnerLayout, x: number): void {
  const z = -1.7;
  const table = new THREE.Group();
  addRoundedBox(table, 1.25, 0.07, 0.73, x, 0.77, z, m.woodDark);
  for (const dx of [-0.51, 0.51]) for (const dz of [-0.27, 0.27]) {
    addBox(table, 0.08, 0.73, 0.08, x + dx, 0.365, z + dz, m.woodDark);
  }
  for (const dx of [-0.42, 0.42]) {
    const seat = new THREE.Group();
    addRoundedBox(seat, 0.4, 0.07, 0.4, x + dx, 0.46, z + 0.59, m.fabricCream);
    addRoundedBox(seat, 0.4, 0.48, 0.06, x + dx, 0.72, z + 0.76, m.woodDark);
    for (const lx of [-0.15, 0.15]) for (const lz of [-0.14, 0.14]) {
      addBox(seat, 0.05, 0.43, 0.05, x + dx + lx, 0.215, z + 0.59 + lz, m.woodDark);
    }
    for (const side of [-1, 1]) {
      addBox(seat, 0.31, 0.025, 0.01, x + dx, 0.89, z + 0.76 + side * 0.032, m.fabricCream);
    }
    addCushion(seat, 0.35, 0.064, 0.34, x + dx, 0.52, z + 0.59, m.fabricGreen);
    place(layout, dx < 0 ? 'leftSeat' : 'rightSeat', seat, x + dx, z + 0.59, [0.4, 0.4]);
  }
  addBox(table, 1.23, 0.008, 0.31, x, 0.81, z, m.fabricGreen, false, true);
  for (const dx of [-0.42, 0.42]) {
    addCylinder(table, 0.125, 0.1, 0.02, x + dx, 0.825, z + 0.1, m.ceramic, 10, false);
  }
  for (const side of [-1, 1]) {
    addCushion(table, 0.075, 0.23, 0.025, x + side * 0.055, 1.052, z, m.leaf).rotation.z = -side * 0.54;
  }
  addCylinder(table, 0.1, 0.07, 0.19, x, 0.9, z, m.terracotta, 8, false);
  addBox(parent, 1.45, 0.075, 0.23, x, 1.53, -2.43, m.woodLight);
  for (let i = 0; i < 6; i++) addBox(parent, 0.09, 0.26 + i % 3 * .025, 0.17, x - 0.55 + i * 0.1, 1.7 + i % 3 * .0125, -2.42, m.bookCovers[(i + Math.floor(i / 3)) % 3], false, false);
  for (const dx of [-0.54, 0.54]) addBox(parent, 0.065, 0.19, 0.15, x + dx, 1.405, -2.45, m.woodLight);
  addCylinder(parent, 0.105, 0.075, 0.15, x + 0.4, 1.64, -2.43, m.terracotta, 8);
  for (const dx of [-0.08, 0, 0.08]) {
    addCushion(parent, 0.082, 0.22, 0.03, x + 0.4 + dx, 1.78, -2.43, m.leaf).rotation.z = -dx * 7;
  }
  place(layout, 'dining', table, x, z, [1.25, 0.73]);
}

/** Ruang bertambah ke kanan; lorong depan kontinu, furnitur asli & pintu tetap di posisi lama. */
export function buildOwnerHouseAnnex(
  parent: THREE.Group, m: OwnerRoomMaterials, layout: OwnerLayout, house: OwnerHouseTier, lounge: OwnerHouseTier
): void {
  for (let i = 1; i < house; i++) {
    const edge = OWNER_ROOM_HALF_WIDTH + (i - 1) * OWNER_ROOM_ANNEX_WIDTH;
    const x = edge + OWNER_ROOM_ANNEX_WIDTH / 2;
    // Batas ruang visually framed dengan lis & posting di belakang, tanpa menghalangi lorong.
    addBox(parent, 0.05, 0.022, 5.18, edge, 0.012, 0, m.floorTrim, false, true);
    addBox(parent, 0.1, 2.95, 0.14, edge, 1.475, -2.48, m.wallTrim);
    if (i === 1) buildLounge(m, layout, x, lounge);
    if (i === 2) buildKitchen(m, layout, x);
    if (i === 3) buildDining(parent, m, layout, x);
    const plant = buildOwnerPlant(m);
    layout.add(i === 1 ? 'plant1' : i === 2 ? 'plant2' : 'plant3', plant, edge + 0.3, 2.08, 0, [0.4, 0.4]);
  }
}
