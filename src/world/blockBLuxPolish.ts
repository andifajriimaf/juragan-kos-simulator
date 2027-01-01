import { ColoredParts } from './coloredParts.ts';
import { porchPlanters } from './cozyVeranda.ts';
import * as THREE from 'three';
import type { NightLampHalos } from './nightLampHalos.ts';

/**
 * Poles mewah tambahan khusus Blok B (Blok B lebih mahal dari Blok A, jadi harus
 * terlihat lebih premium): pot marmer + tanaman tropis di kedua sisi tangga masuk, garis
 * emas di tepi teras, dan lampu gantung kuningan di bawah kanopi Lt.1.
 *
 * Semua geometri & material dibuat sekali dan dibagikan; globe lampu memakai satu
 * material yang didorong ke daftar lampu teras sehingga otomatis nyala saat gelap
 * tanpa kode per-frame.
 */
export interface BlockBLuxPolishHost {
  /** Grup Blok B (ikut tersembunyi sebelum Blok B dibeli). */
  readonly parent: THREE.Group;
  readonly scene: THREE.Scene;
  readonly colliders: { push(box: { minX: number; maxX: number; minZ: number; maxZ: number; floor: 1; requireBlockB?: boolean }): void } | { minX: number; maxX: number; minZ: number; maxZ: number; floor: 1; requireBlockB?: boolean }[];
  readonly marbleMat: THREE.Material;
  readonly goldMat: THREE.Material;
  readonly bulbMat: THREE.MeshStandardMaterial;
  readonly halos?: NightLampHalos | null;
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

/** Titik tengah Blok B (sama dengan `bx` di blokBBuilder). */
export const BLOCK_B_CENTER_X = 14.5;
/** Bibir teras Lt.1 Blok B (z) dan titik gantung lampu di bawah kanopi. */
export const BLOCK_B_VERANDA_EDGE_Z = -1.15;
// Gantung di depan jendela, dekat dinding agar tidak menutupi angka saat dilihat serong.
const PENDANT_Z = -2.52;
const PENDANT_TOP_Y = 3.0;
const PENDANT_XS: readonly number[] = [-3, 1, 5];
/** Posisi pot marmer di kedua sisi undakan masuk. */
const PLANTER_XS: readonly number[] = [-5.4, 5.4];
const PLANTER_Z = -0.75;
/** Lebar undakan marmer tengah; pot diletakkan di sisinya agar tidak bertumpuk. */
const STEP_WIDTH = 8.4;

export function buildBlockBLuxPolish(host: BlockBLuxPolishHost): void {
  const bx = BLOCK_B_CENTER_X;
  const parent = host.parent;

  // 1. Garis emas tipis di bibir teras: aksen mewah yang tidak dimiliki Blok A.
  host.addBox(12.3, 0.05, 0.07, bx, 0.25, BLOCK_B_VERANDA_EDGE_Z, host.goldMat, parent, false, false);

  // 2. Anak tangga marmer berundak + hidung tangga emas (selebar area masuk saja).
  host.addBox(STEP_WIDTH, 0.12, 0.5, bx, 0.06, -0.86, host.marbleMat, parent, false, true);
  host.addBox(STEP_WIDTH, 0.05, 0.08, bx, 0.13, -0.62, host.goldMat, parent, false, false);

  // 3. Pot marmer + tanaman tropis di kedua sisi undakan, dengan bibir emas.
  const foliage = new ColoredParts();
  for (let i = 0; i < 9; i++) {
    const angle = i * Math.PI * 2 / 9;
    const leaf = new THREE.SphereGeometry(1, 5, 3).scale(0.14, 0.47, 0.042)
      .rotateX(i % 2 ? 0.8 : 0.42).rotateY(angle);
    foliage.add(leaf, i % 2 ? 0x749534 : 0x517133, Math.sin(angle) * 0.19,
      i % 2 ? 0.96 : 1.08, Math.cos(angle) * 0.19);
  }
  const leaves = foliage.finish();
  const green = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 });
  // Material sama agar batchBuildingParts menyatukannya dengan dedaunan di ujung teras.
  const accents = porchPlanters(true, green);
  accents.position.x = bx;
  parent.add(accents);
  const pot = new THREE.CylinderGeometry(0.39, 0.29, 0.64, 10);
  const rim = new THREE.CylinderGeometry(0.42, 0.42, 0.05, 10, 1, true);
  for (const px of PLANTER_XS) {
    const x = bx + px;
    const planter = new THREE.Mesh(pot, host.marbleMat);
    planter.position.set(x, 0.32, PLANTER_Z);
    const lip = new THREE.Mesh(rim, host.goldMat);
    lip.position.set(x, 0.61, PLANTER_Z);
    const plant = new THREE.Mesh(leaves, green);
    plant.position.set(x, 0, PLANTER_Z);
    parent.add(planter, lip, plant);
    host.colliders.push({
      minX: x - 0.5,
      maxX: x + 0.5,
      minZ: PLANTER_Z - 0.5,
      maxZ: PLANTER_Z + 0.5,
      floor: 1,
      requireBlockB: true,
    });
  }

  // 4. Lampu gantung kuningan di bawah kanopi Lt.1 (Blok A hanya punya lantern dinding).
  const chainGeo = new THREE.BoxGeometry(0.03, 0.42, 0.03);
  const shadeGeo = new THREE.ConeGeometry(0.26, 0.22, 8, 1, true);
  const globeGeo = new THREE.SphereGeometry(0.135, 7, 5);
  for (const offsetX of PENDANT_XS) {
    const x = bx + offsetX;
    const chain = new THREE.Mesh(chainGeo, host.goldMat);
    chain.position.set(x, PENDANT_TOP_Y - 0.21, PENDANT_Z);
    parent.add(chain);
    const shade = new THREE.Mesh(shadeGeo, host.goldMat);
    shade.position.set(x, 2.6, PENDANT_Z);
    shade.rotation.x = Math.PI;
    parent.add(shade);
    const globe = new THREE.Mesh(globeGeo, host.bulbMat);
    globe.position.set(x, 2.44, PENDANT_Z);
    parent.add(globe);
    host.halos?.add(host.scene, x, 2.44, PENDANT_Z, 1.5);
  }
}
