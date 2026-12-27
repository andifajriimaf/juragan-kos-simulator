import * as THREE from 'three';
import type { OwnerHouseTier } from '../game/core/ownerHouseProgress.ts';
import { OWNER_ROOM_ANNEX_WIDTH, OWNER_ROOM_HALF_WIDTH } from '../game/core/ownerRoom.ts';
import { addBox, addCylinder, addCushion, ownerWood, type OwnerRoomMaterials } from './ownerRoomKit';
import { buildOwnerPlant } from './ownerRoomDecor';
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
  layout.add('sofa', sofa, x, z, 0, [1.7, 0.77]);
  const mat = new THREE.Group();
  addBox(mat, 1.74, 0.025, 1.25, x, 0.014, -0.9, m.linenBeige, false, true);
  place(layout, 'mat', mat, x, -0.9);
  const coffee = new THREE.Group();
  // Meja kopi kecil di depan sofa; jalur lintas tetap terbuka di z = 0.4..1.4.
  addBox(coffee, 0.85, 0.075, 0.48, x, 0.4, -0.91, wood);
  for (const px of [-0.32, 0.32]) addBox(coffee, 0.065, 0.35, 0.34, x + px, 0.175, -0.91, m.woodDark);
  addCylinder(coffee, 0.06, 0.05, 0.1, x + 0.2, 0.49, -0.91, m.ceramicBlue, 12, false);
  place(layout, 'coffee', coffee, x, -0.91, [0.85, 0.48]);
}

function buildKitchen(m: OwnerRoomMaterials, layout: OwnerLayout, x: number): void {
  const z = -2.13;
  const parent = new THREE.Group();
  addBox(parent, 1.43, 0.83, 0.64, x - 0.28, 0.415, z, m.woodMid);
  addBox(parent, 1.49, 0.08, 0.7, x - 0.28, 0.87, z, m.ceramic);
  for (const dx of [-0.65, 0.02]) {
    addBox(parent, 0.58, 0.63, 0.035, x + dx, 0.43, z + 0.335, m.fabricGreen);
    addBox(parent, 0.15, 0.027, 0.025, x + dx, 0.63, z + 0.365, m.brass, false, false);
  }
  addBox(parent, 0.43, 0.025, 0.37, x - 0.62, 0.92, z, m.metalSteel, false, false);
  addCylinder(parent, 0.025, 0.025, 0.24, x - 0.62, 1.02, z - 0.23, m.metalSteel, 10, false);
  addBox(parent, 0.04, 0.045, 0.2, x - 0.62, 1.13, z - 0.15, m.metalSteel, false, false);
  addBox(parent, 0.45, 0.04, 0.42, x + 0.03, 0.93, z, m.dark, false, false);
  for (const dx of [-0.11, 0.11]) addCylinder(parent, 0.09, 0.09, 0.025, x + 0.03 + dx, 0.965, z, m.metalDark, 12, false);
  place(layout, 'kitchen', parent, x - 0.28, z, [1.49, 0.76]);
  const fridge = new THREE.Group();
  addBox(fridge, 0.54, 1.55, 0.66, x + 0.73, 0.775, z, m.white);
  addBox(fridge, 0.5, 1.01, 0.04, x + 0.73, 0.54, z + 0.35, m.fabricCream);
  addBox(fridge, 0.5, 0.42, 0.04, x + 0.73, 1.29, z + 0.35, m.white);
  addBox(fridge, 0.04, 0.2, 0.04, x + 0.53, 0.81, z + 0.39, m.brass, false, false);
  place(layout, 'fridge', fridge, x + 0.74, z, [0.55, 0.82]);
}

function buildDining(parent: THREE.Group, m: OwnerRoomMaterials, layout: OwnerLayout, x: number): void {
  const z = -1.7;
  const table = new THREE.Group();
  addBox(table, 1.25, 0.07, 0.73, x, 0.77, z, m.woodDark);
  for (const dx of [-0.51, 0.51]) for (const dz of [-0.27, 0.27]) {
    addBox(table, 0.08, 0.73, 0.08, x + dx, 0.365, z + dz, m.woodDark);
  }
  for (const dx of [-0.42, 0.42]) {
    const seat = new THREE.Group();
    addBox(seat, 0.4, 0.07, 0.4, x + dx, 0.46, z + 0.59, m.fabricCream);
    addBox(seat, 0.4, 0.48, 0.06, x + dx, 0.72, z + 0.76, m.woodDark);
    for (const lx of [-0.15, 0.15]) addBox(seat, 0.045, 0.43, 0.35, x + dx + lx, 0.215, z + 0.59, m.woodDark);
    place(layout, dx < 0 ? 'leftSeat' : 'rightSeat', seat, x + dx, z + 0.59, [0.4, 0.4]);
  }
  addCylinder(table, 0.1, 0.07, 0.19, x, 0.9, z, m.terracotta, 8, false);
  addBox(parent, 1.45, 0.075, 0.23, x, 1.53, -2.43, m.woodLight);
  for (let i = 0; i < 6; i++) addBox(parent, 0.09, 0.26, 0.17, x - 0.55 + i * 0.1, 1.7, -2.42, m.bookCovers[i % 3], false, false);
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
