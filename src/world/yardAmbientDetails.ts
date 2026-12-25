// Detail dekorasi lingkungan kos (Batch 6.1.7): kotak surat di tiang gerbang &
// pot tanaman hias di sudut pagar halaman. Pot punya collider solid agar pemain
// tidak bisa menembusnya; tanpa cast shadow berlebih, geometri/material dibagi
// supaya ringan di HP.

import * as THREE from 'three';
import { addPropContactShadow } from './buildingContactShadows.ts';

export interface YardAmbientCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floor?: 1 | 2;
  /** Pot di bawah tangga: collider nonaktif setelah tangga Lantai 2 dibangun. */
  requireNoLantai2?: boolean;
}

export interface YardAmbientHost {
  readonly scene: THREE.Scene;
  readonly colliders: YardAmbientCollider[];
  /** Grup pot hias di bawah tangga luar; disembunyikan setelah Lantai 2 berdiri. */
  yardUnderStairsPot?: THREE.Group | null;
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

/** Kotak surat di depan tiang gerbang kanan (menghadap jalan). */
export const YARD_MAILBOX_POS = { x: 1.65, y: 1.36, z: 6.17 } as const;

/** Satu titik pot hias: posisi, skala, & penanda pot yang berada di bawah tangga luar. */
export interface YardPlantSpot {
  readonly x: number;
  readonly z: number;
  readonly scale: number;
  /** Pot di bawah tangga luar Blok A: disembunyikan begitu Lantai 2 berdiri. */
  readonly underStairs?: boolean;
}

/** Pot tanaman hias di sudut pagar halaman (kiri/kanan, depan/tengah). */
export const YARD_PLANT_SPOTS: readonly YardPlantSpot[] = [
  { x: -7.25, z: 5.25, scale: 1.0 },
  { x: 7.25, z: 5.25, scale: 1.0 },
  { x: -7.25, z: 1.4, scale: 0.88, underStairs: true },
  { x: 7.25, z: 1.4, scale: 0.88 },
];

const POT_BASE_Y = 0.02;
/** Setengah sisi collider pot (sebelum skala) — menutup bibir pot terlebar. */
export const YARD_POT_COLLIDER_HALF = 0.25;

export function buildYardAmbientDetails(host: YardAmbientHost): void {
  const scene = host.scene;

  // 1. Kotak surat merah di depan tiang gerbang kanan + bendera kuning.
  const mailbox = new THREE.Group();
  mailbox.name = 'yard_mailbox';
  mailbox.position.set(YARD_MAILBOX_POS.x, YARD_MAILBOX_POS.y, YARD_MAILBOX_POS.z);
  const redMat = host.mat(0xdc2626, 0.45);
  const darkMat = host.mat(0x1e293b, 0.5);
  const whiteMat = host.mat(0xf8fafc, 0.4);
  const flagMat = host.mat(0xf59e0b, 0.4);
  host.addBox(0.28, 0.34, 0.12, 0, 0, 0, redMat, mailbox, false, false);
  host.addBox(0.22, 0.035, 0.13, 0, 0.09, 0.005, darkMat, mailbox, false, false);
  host.addBox(0.16, 0.07, 0.02, 0, -0.05, 0.065, whiteMat, mailbox, false, false);
  const flagPole = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.02), flagMat);
  flagPole.position.set(0.17, 0.06, 0);
  mailbox.add(flagPole);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.05, 0.02), flagMat);
  flag.position.set(0.21, 0.11, 0);
  mailbox.add(flag);
  scene.add(mailbox);

  // 2. Pot terakota + tanaman hias di sudut halaman dekat pagar.
  const potMat = host.mat(0xb45309, 0.82);
  const potRimMat = host.mat(0x92400e, 0.84);
  const soilMat = host.mat(0x4d3a2a, 0.95);
  const leafMat = host.mat(0x3f7d3a, 0.86);
  const leafLightMat = host.mat(0x4f9442, 0.84);
  const potGeo = new THREE.CylinderGeometry(0.22, 0.16, 0.3, 12);
  const rimGeo = new THREE.CylinderGeometry(0.245, 0.24, 0.05, 12);
  const soilGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.03, 12);
  const leafGeo = new THREE.SphereGeometry(0.22, 8, 6);
  for (const spot of YARD_PLANT_SPOTS) {
    const g = new THREE.Group();
    g.name = 'yard_plant_pot';
    g.position.set(spot.x, POT_BASE_Y, spot.z);
    const pot = new THREE.Mesh(potGeo, potMat);
    pot.position.y = 0.15;
    g.add(pot);
    const rim = new THREE.Mesh(rimGeo, potRimMat);
    rim.position.y = 0.31;
    g.add(rim);
    const soil = new THREE.Mesh(soilGeo, soilMat);
    soil.position.y = 0.335;
    g.add(soil);
    const crown = new THREE.Mesh(leafGeo, leafMat);
    crown.position.set(0, 0.55, 0);
    crown.scale.set(1, 1.25, 1);
    crown.castShadow = false;
    g.add(crown);
    const leafA = new THREE.Mesh(leafGeo, leafLightMat);
    leafA.position.set(0.18, 0.5, 0.05);
    leafA.scale.setScalar(0.7);
    g.add(leafA);
    const leafB = new THREE.Mesh(leafGeo, leafMat);
    leafB.position.set(-0.16, 0.48, -0.08);
    leafB.scale.setScalar(0.62);
    g.add(leafB);
    g.scale.setScalar(spot.scale);
    addPropContactShadow(g, 0, 0, 0.42);
    scene.add(g);
    if (spot.underStairs) host.yardUnderStairsPot = g;
    const half = YARD_POT_COLLIDER_HALF * spot.scale;
    const collider: YardAmbientCollider = {
      minX: spot.x - half,
      maxX: spot.x + half,
      minZ: spot.z - half,
      maxZ: spot.z + half,
      floor: 1,
    };
    if (spot.underStairs) collider.requireNoLantai2 = true;
    host.colliders.push(collider);
  }
}
