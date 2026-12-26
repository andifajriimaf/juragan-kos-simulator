import { NEAR_CURB_Z, FAR_CURB_Z } from '../game/core/streetLayout.ts';
// Hiasan musim salju: tumpukan salju di sudut/tepi halaman yang tersebar
// (tidak berjejer & tidak menutupi jalur pemain/NPC), plus tutup salju di
// genteng Blok A (Lt.1/Lt.2) dan Blok B (Lt.1/Lt.2). Semua geometri dan
// material dibuat sekali; perubahan cuaca hanya menulis `visible`.

import * as THREE from 'three';

export interface SnowRoofRefs {
  readonly group: THREE.Group;
  lastVisible: boolean;
}

export interface NeighborRoofSnowRefs {
  readonly caps: THREE.Object3D[];
  lastVisible: boolean;
}

export interface SnowMoundZone {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export type SnowMoundSpot = readonly [x: number, z: number, radius: number, height: number];

/** Jalur yang dilewati pemain/NPC: gerbang, halaman, trotoar, teras, & depan kamar. */
export const SNOW_PATH_ZONES: readonly SnowMoundZone[] = [
  { minX: -2.0, maxX: 2.0, minZ: 3.4, maxZ: 6.2 }, // gerbang → halaman
  { minX: -1.8, maxX: 1.8, minZ: -1.4, maxZ: 3.4 }, // halaman → pintu kos
  { minX: -8.2, maxX: 8.2, minZ: 6.0, maxZ: NEAR_CURB_Z + 0.18 }, // trotoar sisi kos
  { minX: -1.6, maxX: 1.6, minZ: NEAR_CURB_Z, maxZ: FAR_CURB_Z }, // zebra cross
  { minX: 7.65, maxX: 8.8, minZ: 0.5, maxZ: 3.8 }, // lorong masuk Blok B
  { minX: 8.4, maxX: 20.6, minZ: -1.8, maxZ: 0.1 }, // depan pintu kamar Blok B
  { minX: -6.2, maxX: 6.2, minZ: -3.9, maxZ: -1.0 }, // teras & pintu kamar Blok A
];

function circleIntersectsZone(x: number, z: number, r: number, zone: SnowMoundZone): boolean {
  const cx = Math.max(zone.minX, Math.min(zone.maxX, x));
  const cz = Math.max(zone.minZ, Math.min(zone.maxZ, z));
  const dx = x - cx;
  const dz = z - cz;
  return dx * dx + dz * dz < r * r;
}

/** True bila tumpukan salju (x, z, radius) tidak menutupi jalur pemain/NPC. */
export function isSnowMoundSpotClear(x: number, z: number, radius = 0): boolean {
  for (let i = 0; i < SNOW_PATH_ZONES.length; i++) {
    if (circleIntersectsZone(x, z, radius, SNOW_PATH_ZONES[i])) return false;
  }
  return true;
}

/** Kluster sudut/tepi halaman; posisi & ukuran disebar acak-deterministik, bukan berjejer. */
const MOUND_CLUSTERS: ReadonlyArray<SnowMoundZone & { count: number }> = [
  { minX: -7.2, maxX: -5.9, minZ: 3.8, maxZ: 5.1, count: 3 }, // sudut pagar kiri-depan
  { minX: 5.9, maxX: 6.95, minZ: 3.8, maxZ: 5.1, count: 3 }, // sudut pagar kanan-depan
  { minX: -7.35, maxX: -6.75, minZ: 0.6, maxZ: 3.0, count: 2 }, // tepi pagar kiri
  { minX: 6.75, maxX: 7.05, minZ: 0.2, maxZ: 2.6, count: 2 }, // tepi pagar kanan
  { minX: -7.0, maxX: -5.9, minZ: -0.4, maxZ: -0.1, count: 1 }, // sudut teras kiri
  { minX: 5.9, maxX: 7.0, minZ: -0.4, maxZ: -0.1, count: 1 }, // sudut teras kanan
  { minX: -9.5, maxX: -8.55, minZ: 1.2, maxZ: 4.9, count: 3 }, // rumput luar pagar kiri
  { minX: 8.9, maxX: 9.9, minZ: 4.8, maxZ: 5.4, count: 2 }, // sudut pagar Blok B kiri-depan
  { minX: 20.1, maxX: 21.1, minZ: 4.3, maxZ: 5.3, count: 2 }, // sudut pagar Blok B kanan-depan
  { minX: 21.3, maxX: 21.9, minZ: 0.4, maxZ: 2.4, count: 2 }, // tepi kanan Blok B
  { minX: 22.5, maxX: 23.4, minZ: 2.4, maxZ: 4.6, count: 2 }, // rumput luar kanan
];

function makeSnowRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Susun tumpukan salju acak-deterministik di sudut/tepi; semua lolos cek jalur NPC. */
export function buildSnowMoundSpecs(): SnowMoundSpot[] {
  const rand = makeSnowRand(7319);
  const spots: SnowMoundSpot[] = [];
  for (let c = 0; c < MOUND_CLUSTERS.length; c++) {
    const cluster = MOUND_CLUSTERS[c];
    let placed = 0;
    for (let attempt = 0; attempt < cluster.count * 8 && placed < cluster.count; attempt++) {
      const x = cluster.minX + rand() * (cluster.maxX - cluster.minX);
      const z = cluster.minZ + rand() * (cluster.maxZ - cluster.minZ);
      const radius = 0.28 + rand() * 0.3;
      const height = 0.14 + radius * 0.26;
      if (!isSnowMoundSpotClear(x, z, radius)) continue;
      spots.push([x, z, radius, height]);
      placed++;
    }
  }
  return spots;
}

let snowCapMaterial: THREE.MeshStandardMaterial | null = null;

/** Satu material salju bersama untuk tumpukan & tutup atap (hemat memori GPU). */
function getSnowMaterial(): THREE.MeshStandardMaterial {
  if (!snowCapMaterial) {
    snowCapMaterial = new THREE.MeshStandardMaterial({
      color: 0xf4f8fd,
      roughness: 0.94,
      metalness: 0,
    });
    snowCapMaterial.userData.shared = true;
  }
  return snowCapMaterial;
}

/** Bangun tumpukan salju (satu InstancedMesh) ke grup penutup salju halaman. */
export function buildSnowMounds(coverGroup: THREE.Group): void {
  const spots = buildSnowMoundSpecs();
  const moundGeo = new THREE.SphereGeometry(1, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.5);
  moundGeo.userData.shared = true;
  const moundInst = new THREE.InstancedMesh(moundGeo, getSnowMaterial(), spots.length);
  moundInst.name = 'snow-mounds';
  moundInst.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < spots.length; i++) {
    const [mx, mz, rad, h] = spots[i];
    dummy.position.set(mx, 0.015, mz);
    dummy.rotation.set(0, i * 1.37, 0);
    dummy.scale.set(rad, h, rad * (0.82 + (i % 3) * 0.14));
    dummy.updateMatrix();
    moundInst.setMatrixAt(i, dummy.matrix);
  }
  moundInst.instanceMatrix.needsUpdate = true;
  moundInst.castShadow = false;
  moundInst.receiveShadow = true;
  coverGroup.add(moundInst);
}

/**
 * Tutup salju di genteng Blok A (anak `roofGroup`): ikut naik saat Lantai 2
 * dibuka dan ikut tersembunyi saat atap dipotong kamera.
 */
export function buildKosRoofSnowCaps(roofGroup: THREE.Group): SnowRoofRefs {
  const group = new THREE.Group();
  group.name = 'kos-roof-snow-caps';
  group.visible = false;
  const mat = getSnowMaterial();

  // Lereng belakang mengikuti atap belakang (y 3.98, z -7.65, rotasi -0.22).
  const backSnow = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.09, 6.62), mat);
  backSnow.position.set(0, 3.98 + 0.135 * Math.cos(-0.22), -7.65 + 0.135 * Math.sin(-0.22));
  backSnow.rotation.x = -0.22;
  backSnow.receiveShadow = true;
  group.add(backSnow);

  // Lereng depan mengikuti atap depan (y 3.92, z -2.55, rotasi 0.34).
  const frontSnow = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.09, 4.38), mat);
  frontSnow.position.set(0, 3.92 + 0.155 * Math.cos(0.34), -2.55 + 0.155 * Math.sin(0.34));
  frontSnow.rotation.x = 0.34;
  frontSnow.receiveShadow = true;
  group.add(frontSnow);

  // Bubungan salju lembut di atas genteng ridge (z -4.45, puncak ±4.72).
  const ridgeSnow = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 13.2, 4, 8), mat);
  ridgeSnow.rotation.z = Math.PI / 2;
  ridgeSnow.position.set(0, 4.8, -4.45);
  ridgeSnow.receiveShadow = true;
  group.add(ridgeSnow);

  roofGroup.add(group);
  return { group, lastVisible: false };
}

/**
 * Tutup salju di atap datar Blok B (anak `blockBRoof`): ikut naik saat
 * Lantai 2 Blok B dibuka dan ikut tersembunyi saat Blok B belum dimiliki.
 */
export function buildBlockBRoofSnowCaps(blockBRoof: THREE.Group): SnowRoofRefs {
  const group = new THREE.Group();
  group.name = 'block-b-roof-snow-caps';
  group.visible = false;
  const mat = getSnowMaterial();

  // Lapisan di atas bidang atap bawah (13.8 x 0.26 x 12.4 di x 14.5, y 3.36, z -6.9).
  const lowerSnow = new THREE.Mesh(new THREE.BoxGeometry(13.35, 0.08, 11.95), mat);
  lowerSnow.position.set(14.5, 3.52, -6.9);
  lowerSnow.receiveShadow = true;
  group.add(lowerSnow);

  // Lapisan di atas atap penthouse (puncak lis metal ±3.88) dengan bibir tebal.
  const upperSnow = new THREE.Mesh(new THREE.BoxGeometry(11.95, 0.09, 10.2), mat);
  upperSnow.position.set(14.5, 3.93, -7.2);
  upperSnow.receiveShadow = true;
  group.add(upperSnow);
  const rimSnow = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.055, 10.7), mat);
  rimSnow.position.set(14.5, 3.89, -7.2);
  rimSnow.receiveShadow = true;
  group.add(rimSnow);

  blockBRoof.add(group);
  return { group, lastVisible: false };
}

/** Tampilkan/sembunyikan tutup salju atap hanya saat status salju berubah. */
export function updateSnowRoofCaps(refs: SnowRoofRefs | null, snowing: boolean): void {
  if (!refs) return;
  if (refs.lastVisible === snowing) return;
  refs.lastVisible = snowing;
  refs.group.visible = snowing;
}

/**
 * Pasang tutup salju mengikuti bidang atap sebagai anak mesh genteng rumah tetangga (`simsRoof`),
 * terangkat +0.08m agar nol z-fighting dan otomatis ikut tersembunyi saat occlusion.
 */
export function attachNeighborRoofSnowCap(roof: THREE.Mesh, shape: number | THREE.BufferGeometry, height = 2.25): THREE.Mesh {
  // Siluet jauh tetap limas. Rumah depan berbagi geometri genteng agar salju mengikuti bubungan.
  const geometry = typeof shape === 'number' ? new THREE.ConeGeometry(shape * 0.99, height, 4) : shape;
  const cap = new THREE.Mesh(geometry, getSnowMaterial());
  cap.name = 'neighbor-roof-snow-cap';
  cap.position.y = 0.08;
  cap.receiveShadow = true;
  cap.visible = false;
  cap.userData.noOcclusion = true;
  roof.add(cap);
  return cap;
}

/**
 * Pasang lapisan salju tipis sebagai anak kanopi teras rumah tetangga,
 * terangkat +0.095m agar nol z-fighting dan ikut tersembunyi saat occlusion.
 */
export function attachNeighborCanopySnowCap(canopy: THREE.Mesh, width: number, depth: number): THREE.Mesh {
  const cap = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, depth), getSnowMaterial());
  cap.name = 'neighbor-canopy-snow-cap';
  cap.position.y = 0.095;
  cap.receiveShadow = true;
  cap.visible = false;
  cap.userData.noOcclusion = true;
  canopy.add(cap);
  return cap;
}

/** Tampilkan/sembunyikan seluruh tutup salju atap rumah tetangga tanpa alokasi per frame. */
export function updateNeighborRoofSnowCaps(refs: NeighborRoofSnowRefs | null, snowing: boolean): void {
  if (!refs) return;
  if (refs.lastVisible === snowing) return;
  refs.lastVisible = snowing;
  const caps = refs.caps;
  for (let i = 0; i < caps.length; i++) {
    caps[i].visible = snowing;
  }
}
