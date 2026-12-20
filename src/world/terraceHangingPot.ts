// Pot gantung kecil di balok teras kos: hiasan 3D yang baru muncul setelah
// dibeli di Toko Online dan daunnya bergoyang pelan tertiup angin. Geometri &
// material dibuat sekali lalu dibagi; ayunan memakai `elapsed` yang sudah ada
// tanpa alokasi per frame.

import * as THREE from 'three';

/** Titik gantung di balok teras (bawah balok y 3.01, di antara tiang x 2 & 6). */
export const HANGING_POT_X = 5.0;
export const HANGING_POT_Z = -1.25;
export const HANGING_POT_PIVOT_Y = 3.01;
export const HANGING_POT_ROPE_LENGTH = 0.46;
/** Jumlah daun mahkota di atas pot. */
export const HANGING_POT_LEAF_COUNT = 7;
/** Sulur menjuntai di tepi pot & jumlah daun per sulur. */
export const HANGING_POT_VINE_COUNT = 3;
export const HANGING_POT_LEAVES_PER_VINE = 4;

/** Ayunan pelan pot 2 sumbu: sudut kecil (radian) dari sinus waktu yang ada. */
export const HANGING_POT_SWING_AMP_Z = 0.045;
export const HANGING_POT_SWING_SPEED_Z = 0.8;
export const HANGING_POT_SWING_AMP_X = 0.028;
export const HANGING_POT_SWING_SPEED_X = 0.61;
/** Goyangan daun sulur (radian) memakai waktu yang sama. */
export const HANGING_POT_LEAF_SWAY_AMP = 0.075;
export const HANGING_POT_LEAF_SWAY_SPEED = 0.95;

/** Ayunan pelan kiri-kanan pot (radian) dari waktu yang sudah ada. */
export function computeHangingPotSwingZ(elapsed: number): number {
  return Math.sin(elapsed * HANGING_POT_SWING_SPEED_Z) * HANGING_POT_SWING_AMP_Z;
}

/** Ayunan pelan depan-belakang pot (radian) dari waktu yang sudah ada. */
export function computeHangingPotSwingX(elapsed: number): number {
  return Math.sin(elapsed * HANGING_POT_SWING_SPEED_X + 1.1) * HANGING_POT_SWING_AMP_X;
}

/** Goyangan daun sulur ke-i (radian); tiap sulur beda fase agar tidak serempak. */
export function computeHangingPotLeafSway(elapsed: number, index: number): number {
  return Math.sin(elapsed * HANGING_POT_LEAF_SWAY_SPEED + index * 1.7) * HANGING_POT_LEAF_SWAY_AMP;
}

export interface TerraceHangingPotRefs {
  readonly group: THREE.Group;
  readonly potMat: THREE.MeshStandardMaterial;
  readonly leafMat: THREE.MeshStandardMaterial;
  readonly leafGeo: THREE.BufferGeometry;
  /** Semua daun (mahkota + sulur) — satu geometri & satu material bersama. */
  readonly leaves: readonly THREE.Mesh[];
  /** Sulur menjuntai yang bergoyang pelan mengikuti waktu. */
  readonly vines: readonly THREE.Group[];
}

/** Arah satuan sumbu +Y untuk mengarahkan tali hanger (dipakai saat membangun). */
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Bangun pot gantung sekali: tali dari balok teras, cincin & tiga tali hanger,
 * pot terakota, tanah, daun mahkota, tiga sulur menjuntai, & bunga kecil.
 * Tersembunyi sampai dibeli di Toko Online.
 */
export function buildTerraceHangingPot(parent: THREE.Object3D): TerraceHangingPotRefs {
  const group = new THREE.Group();
  group.name = 'kos-terrace-hanging-pot';
  group.position.set(HANGING_POT_X, HANGING_POT_PIVOT_Y, HANGING_POT_Z);
  group.visible = false;

  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x7c6648, roughness: 0.92 });
  const potMat = new THREE.MeshStandardMaterial({ color: 0xc26a45, roughness: 0.82 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xa2532f, roughness: 0.78 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3f2d20, roughness: 0.96 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f8a45, roughness: 0.84 });
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf5a8c4, roughness: 0.7 });

  // Tali penggantung dari balok teras ke simpul di atas pot.
  const ropeGeo = new THREE.CylinderGeometry(0.007, 0.007, HANGING_POT_ROPE_LENGTH, 6);
  const rope = new THREE.Mesh(ropeGeo, ropeMat);
  rope.name = 'terrace-hanging-pot-rope';
  rope.position.y = -HANGING_POT_ROPE_LENGTH / 2;
  group.add(rope);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), ropeMat);
  knot.name = 'terrace-hanging-pot-knot';
  knot.position.y = -0.018;
  group.add(knot);

  // Tiga tali hanger dari simpul ke bibir pot.
  const hangerTopY = -HANGING_POT_ROPE_LENGTH;
  const cordLen = 0.2;
  const cordGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 1, 5);
  cordGeo.translate(0, 0.5, 0);
  const cordDir = new THREE.Vector3();
  const cordQuat = new THREE.Quaternion();
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + Math.PI / 6;
    cordDir.set(Math.cos(angle) * 0.115, -0.16, Math.sin(angle) * 0.115).normalize();
    cordQuat.setFromUnitVectors(UP, cordDir);
    const cord = new THREE.Mesh(cordGeo, ropeMat);
    cord.name = `terrace-hanging-pot-cord-${i}`;
    cord.position.set(0, hangerTopY, 0);
    cord.quaternion.copy(cordQuat);
    cord.scale.y = cordLen;
    group.add(cord);
  }

  // Pot terakota (badan + bibir tebal + tanah).
  const potTopY = hangerTopY - 0.175;
  const potY = potTopY - 0.085;
  const potBody = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.095, 0.17, 16), potMat);
  potBody.name = 'terrace-hanging-pot-body';
  potBody.position.y = potY;
  potBody.castShadow = true;
  group.add(potBody);
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.136, 0.018, 8, 20), rimMat);
  potRim.name = 'terrace-hanging-pot-rim';
  potRim.rotation.x = Math.PI / 2;
  potRim.position.y = potTopY - 0.004;
  potRim.castShadow = true;
  group.add(potRim);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.02, 16), soilMat);
  soil.name = 'terrace-hanging-pot-soil';
  soil.position.y = potTopY - 0.012;
  group.add(soil);

  // Daun mahkota: satu geometri & satu material bersama, diskalakan per daun.
  const leafGeo = new THREE.DodecahedronGeometry(1, 0);
  const leaves: THREE.Mesh[] = [];
  const addLeaf = (parent: THREE.Object3D, x: number, y: number, z: number, rx: number, ry: number, rz: number, s: number) => {
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.name = `terrace-hanging-pot-leaf-${leaves.length}`;
    leaf.position.set(x, y, z);
    leaf.rotation.set(rx, ry, rz);
    leaf.scale.set(0.1 * s, 0.036 * s, 0.17 * s);
    leaf.castShadow = true;
    parent.add(leaf);
    leaves.push(leaf);
  };
  const crown: readonly [number, number, number, number, number, number, number][] = [
    [0.02, 0.19, 0.0, 0, 0, 0.1, 1.0],
    [0.11, 0.14, 0.05, 0.2, -0.4, 0.9, 0.86],
    [-0.12, 0.15, 0.04, 0.15, 0.5, -0.85, 0.9],
    [0.06, 0.16, -0.11, -0.4, 0.2, 0.5, 0.85],
    [-0.07, 0.13, -0.1, -0.35, -0.5, -0.45, 0.8],
    [0.01, 0.22, 0.03, 0.1, 1.1, 0.15, 0.76],
    [-0.04, 0.11, 0.12, 0.55, 0.25, -0.2, 0.8],
  ];
  for (const [lx, ly, lz, rx, ry, rz, ls] of crown) {
    addLeaf(group, lx, potTopY + ly, lz, rx, ry, rz, ls);
  }

  // Tiga sulur menjuntai di tepi pot — masing-masing grup sendiri agar bisa bergoyang.
  const vines: THREE.Group[] = [];
  const stemGeo = new THREE.CylinderGeometry(0.005, 0.004, 0.22, 5);
  for (let v = 0; v < HANGING_POT_VINE_COUNT; v++) {
    const angle = (v / HANGING_POT_VINE_COUNT) * Math.PI * 2 + 0.8;
    const vine = new THREE.Group();
    vine.name = `terrace-hanging-pot-vine-${v}`;
    vine.position.set(Math.cos(angle) * 0.118, potTopY - 0.02, Math.sin(angle) * 0.118);
    const stem = new THREE.Mesh(stemGeo, leafMat);
    stem.name = `terrace-hanging-pot-vine-stem-${v}`;
    stem.position.y = -0.1;
    vine.add(stem);
    for (let i = 0; i < HANGING_POT_LEAVES_PER_VINE; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      addLeaf(
        vine,
        side * 0.035,
        -0.04 - i * 0.055,
        side * 0.02,
        0.3 * side,
        i * 0.9 + v,
        0.9 * side,
        0.58 - i * 0.05
      );
    }
    group.add(vine);
    vines.push(vine);
  }

  // Bunga kecil warna pastel di sela daun supaya pot terlihat hangat.
  const flowerGeo = new THREE.SphereGeometry(0.024, 8, 6);
  const flowers: readonly [number, number, number][] = [
    [0.07, 0.23, 0.06],
    [-0.08, 0.2, -0.04],
    [0.0, 0.26, -0.05],
  ];
  flowers.forEach(([fx, fy, fz], i) => {
    const flower = new THREE.Mesh(flowerGeo, flowerMat);
    flower.name = `terrace-hanging-pot-flower-${i}`;
    flower.position.set(fx, potTopY + fy, fz);
    group.add(flower);
  });

  parent.add(group);
  return { group, potMat, leafMat, leafGeo, leaves, vines };
}

/**
 * Perbarui pot gantung tiap frame: terlihat hanya jika sudah dimiliki, pot
 * bergoyang pelan memakai `elapsed` yang sudah ada, & daun sulur ikut bergoyang
 * pelan. Tanpa alokasi per frame.
 */
export function updateTerraceHangingPot(
  refs: TerraceHangingPotRefs | null,
  elapsed: number,
  owned: boolean
): void {
  if (!refs) return;
  refs.group.visible = owned;
  if (!owned) return;
  refs.group.rotation.z = computeHangingPotSwingZ(elapsed);
  refs.group.rotation.x = computeHangingPotSwingX(elapsed);
  for (let i = 0; i < refs.vines.length; i++) {
    refs.vines[i].rotation.x = computeHangingPotLeafSway(elapsed, i);
  }
}
