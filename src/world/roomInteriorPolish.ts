// Poles visual interior kamar (Batch 6.1.1): rumah lampu plafon berkonsep kain
// (ros plafon, tangkai, kap lampu terbuka) agar lampu tidak lagi telanjang, plus
// lis dinding kayu (plint bawah + lis plafon) di dinding kamar & sekat kamar mandi.
// Semua geometri dibagi, tanpa collider, & tanpa cast shadow agar ringan di HP.

import * as THREE from 'three';

export interface RoomInteriorPolishHost {
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.Material;
  addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
    parent?: THREE.Object3D,
    castShadow?: boolean,
    receiveShadow?: boolean
  ): THREE.Mesh;
}

/** Posisi lampu plafon kamar (sama dengan `bulbMesh` di roomInteriorBuilder). */
export const ROOM_LAMP_Z = -5.5;
export const ROOM_LAMP_BULB_Y = 2.96;
export const ROOM_LAMP_SHADE_Y = 2.97;
export const ROOM_LAMP_ROSE_Y = 3.19;
export const ROOM_LAMP_ROD_Y = 3.145;

export const ROOM_SKIRTING_HEIGHT = 0.11;
export const ROOM_CORNICE_HEIGHT = 0.07;
export const ROOM_TRIM_DEPTH = 0.035;

let lampRoseGeo: THREE.CylinderGeometry | null = null;
let lampRodGeo: THREE.CylinderGeometry | null = null;
let lampShadeGeo: THREE.CylinderGeometry | null = null;

function getLampRoseGeo(): THREE.CylinderGeometry {
  if (!lampRoseGeo) lampRoseGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.028, 10);
  return lampRoseGeo;
}

function getLampRodGeo(): THREE.CylinderGeometry {
  if (!lampRodGeo) lampRodGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.12, 6, 1, true);
  return lampRodGeo;
}

function getLampShadeGeo(): THREE.CylinderGeometry {
  if (!lampShadeGeo) lampShadeGeo = new THREE.CylinderGeometry(0.15, 0.36, 0.3, 12, 1, true);
  return lampShadeGeo;
}

/** Rumah lampu plafon: ros, tangkai, & kap lampu kain terbuka di sekeliling bohlam. */
export function buildRoomCeilingLampFixture(
  host: RoomInteriorPolishHost,
  cx: number,
  baseY: number,
  parent: THREE.Object3D
): void {
  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.76,
    metalness: 0.02,
    side: THREE.DoubleSide,
    emissive: 0xfef9c3,
    emissiveIntensity: 0.08,
  });
  const rose = new THREE.Mesh(getLampRoseGeo(), host.mat(0xf1ede6, 0.62));
  rose.position.set(cx, baseY + ROOM_LAMP_ROSE_Y, ROOM_LAMP_Z);
  parent.add(rose);

  const rod = new THREE.Mesh(getLampRodGeo(), host.mat(0x78716c, 0.42));
  rod.position.set(cx, baseY + ROOM_LAMP_ROD_Y, ROOM_LAMP_Z);
  parent.add(rod);

  const shade = new THREE.Mesh(getLampShadeGeo(), shadeMat);
  shade.position.set(cx, baseY + ROOM_LAMP_SHADE_Y, ROOM_LAMP_Z);
  shade.castShadow = false;
  shade.receiveShadow = false;
  parent.add(shade);
}

/**
 * Plint (baseboard) & lis plafon (cornice) kayu di dinding kiri/kanan kamar,
 * ditambah plint di sekat kamar mandi kiri & kanan pintu. Semua tanpa collider
 * & tanpa cast shadow (hemat draw call bayangan di HP).
 */
export function buildRoomWallTrim(
  host: RoomInteriorPolishHost,
  cx: number,
  baseY: number,
  divZ: number,
  trimMat: THREE.Material,
  parent: THREE.Object3D
): void {
  const zFront = -3.6;
  const zBack = divZ + 0.08;
  const len = Math.max(0.5, zFront - zBack);
  const zCenter = (zFront + zBack) / 2;
  const wallX = 1.86 - ROOM_TRIM_DEPTH / 2;
  const skirtY = baseY + 0.166 + ROOM_SKIRTING_HEIGHT / 2;
  const corniceY = baseY + 3.13;

  host.addBox(ROOM_TRIM_DEPTH, ROOM_SKIRTING_HEIGHT, len, cx - wallX, skirtY, zCenter, trimMat, parent, false, true);
  host.addBox(ROOM_TRIM_DEPTH, ROOM_SKIRTING_HEIGHT, len, cx + wallX, skirtY, zCenter, trimMat, parent, false, true);
  host.addBox(ROOM_TRIM_DEPTH, ROOM_CORNICE_HEIGHT, len, cx - wallX, corniceY, zCenter, trimMat, parent, false, true);
  host.addBox(ROOM_TRIM_DEPTH, ROOM_CORNICE_HEIGHT, len, cx + wallX, corniceY, zCenter, trimMat, parent, false, true);

  // Plint sekat kamar mandi (muka kamar tidur di divZ + 0.08), kiri & kanan pintu.
  const divTrimZ = divZ + 0.08 + ROOM_TRIM_DEPTH / 2;
  host.addBox(1.7, ROOM_SKIRTING_HEIGHT, ROOM_TRIM_DEPTH, cx - 1.01, skirtY, divTrimZ, trimMat, parent, false, true);
  host.addBox(0.98, ROOM_SKIRTING_HEIGHT, ROOM_TRIM_DEPTH, cx + 1.37, skirtY, divTrimZ, trimMat, parent, false, true);
}
