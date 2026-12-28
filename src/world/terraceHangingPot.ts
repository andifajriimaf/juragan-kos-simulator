// Pot gantung kecil di balok teras kos: hiasan 3D yang baru muncul setelah
// dibeli di Toko Online dan daunnya bergoyang pelan tertiup angin. Geometri &
// material dibuat sekali lalu dibagi; ayunan memakai `elapsed` yang sudah ada
// tanpa alokasi per frame.

import * as THREE from 'three';
import { ColoredParts } from './coloredParts.ts';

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
  readonly leaves: readonly THREE.InstancedMesh[];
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

  const parts = new ColoredParts();
  const hangerY = -HANGING_POT_ROPE_LENGTH;
  const potY = hangerY - 0.26;
  const lip = 0.085;
  const twine = 0xb7824d;
  // Tali, gerabah dan bunga berada pada pivot yang sama. Semua koordinat lokal terhadap pot.
  parts.add(new THREE.CylinderGeometry(0.008, 0.008, -hangerY, 5, 1, true), twine, 0, hangerY / 2 - potY, 0);
  parts.add(new THREE.SphereGeometry(0.024, 6, 3), 0x815738, 0, hangerY - potY, 0);
  const end = new THREE.Vector3();
  const q = new THREE.Quaternion();
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + Math.PI / 6;
    end.set(Math.cos(a) * 0.137, lip - (hangerY - potY), Math.sin(a) * 0.137);
    const cord = new THREE.CylinderGeometry(0.005, 0.005, end.length(), 4, 1, true);
    q.setFromUnitVectors(UP, end.clone().normalize());
    parts.add(cord.applyQuaternion(q), twine, end.x / 2, lip - end.y / 2, end.z / 2);
  }
  parts.add(new THREE.CylinderGeometry(0.136, 0.095, 0.17, 12), 0xc66640, 0, 0, 0);
  parts.add(new THREE.CylinderGeometry(0.126, 0.122, 0.016, 12, 1, true), 0xffd48e, 0, 0.031, 0);
  parts.add(new THREE.CylinderGeometry(0.15, 0.146, 0.032, 12), 0xe78d58, 0, lip, 0);
  parts.add(new THREE.CircleGeometry(0.128, 12).rotateX(-Math.PI / 2), 0x55331f, 0, lip + 0.017, 0);

  const flowers = [[0.096, 0.16, 0.09], [-0.11, 0.14, 0.05], [0, 0.19, -0.075]] as const;
  flowers.forEach(([x, y, z], i) => {
    parts.add(new THREE.SphereGeometry(0.031, 6, 3), i === 1 ? 0xffad45 : 0xff876a, x, lip + y, z);
    parts.add(new THREE.SphereGeometry(0.014, 5, 2), 0xffde82, x, lip + y + 0.009, z + 0.024);
  });
  const potMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 });
  const body = new THREE.Mesh(parts.finish(), potMat);
  body.name = 'terrace-hanging-pot-body';
  body.position.y = potY;
  body.castShadow = true;
  group.add(body);

  const leafGeo = new THREE.SphereGeometry(1, 6, 2);
  const leafMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.86 });
  const leaves: THREE.InstancedMesh[] = [];
  const pose = new THREE.Object3D();
  const greens = [0x387354, 0x6b9d47, 0x91b653, 0x418562].map(c => new THREE.Color(c));
  const addLeaves = (parent: THREE.Group, count: number) => {
    const batch = new THREE.InstancedMesh(leafGeo, leafMat, count);
    batch.name = 'terrace-hanging-pot-leaves';
    parent.add(batch);
    leaves.push(batch);
    return batch;
  };
  const setLeaf = (batch: THREE.InstancedMesh, i: number, scale: number) => {
    pose.scale.set(0.077 * scale, 0.034 * scale, 0.132 * scale);
    pose.updateMatrix();
    batch.setMatrixAt(i, pose.matrix);
    batch.setColorAt(i, greens[i % greens.length]);
  };
  const crown = addLeaves(group, HANGING_POT_LEAF_COUNT);
  for (let i = 0; i < crown.count; i++) {
    const a = i * Math.PI * 2 / crown.count;
    pose.position.set(Math.sin(a) * 0.082, potY + lip + 0.08, Math.cos(a) * 0.082);
    pose.rotation.set(-0.48 - (i % 3) * 0.2, a, 0.12, 'YXZ');
    setLeaf(crown, i, 1);
  }

  // Satu batch per sulur. Animasi cukup memutar grup tanpa mengunggah matriks daun lagi.
  const vines: THREE.Group[] = [];
  const stemGeo = new THREE.CylinderGeometry(0.005, 0.004, 0.255, 4, 1, true);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x487840 });
  for (let v = 0; v < HANGING_POT_VINE_COUNT; v++) {
    const a = v * Math.PI * 2 / HANGING_POT_VINE_COUNT + 0.85;
    const vine = new THREE.Group();
    vine.name = `terrace-hanging-pot-vine-${v}`;
    vine.position.set(Math.cos(a) * 0.151, potY + lip + 0.016, Math.sin(a) * 0.151);
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.y = -0.127;
    vine.add(stem);
    const trail = addLeaves(vine, HANGING_POT_LEAVES_PER_VINE);
    for (let i = 0; i < trail.count; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      pose.position.set(0.036 * side, -0.05 - i * 0.062, 0.013);
      pose.rotation.set(0.72, side * 1.2, 0.24, 'YXZ');
      setLeaf(trail, i, 0.6 - i * 0.05);
    }
    group.add(vine);
    vines.push(vine);
  }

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
