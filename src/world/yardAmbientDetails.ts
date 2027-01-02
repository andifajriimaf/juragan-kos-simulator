import { buildMailbox, buildTropicalPot, YardPalette } from './tropicalYard.ts';
// Detail dekorasi lingkungan kos (Batch 6.1.7): kotak surat di tiang gerbang &
// pot tanaman hias di sudut pagar halaman. Pot punya collider solid agar pemain
// tidak bisa menembusnya; tanpa cast shadow berlebih, geometri/material dibagi
// supaya ringan di HP.

import { tagInteractable } from './kosUtils.ts';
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
  readonly interactables?: THREE.Object3D[];
  readonly scene: THREE.Scene;
  readonly colliders: YardAmbientCollider[];
  /** Grup pot hias di bawah tangga luar; disembunyikan setelah Lantai 2 berdiri. */
  yardUnderStairsPot?: THREE.Group | null;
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

export function buildYardAmbientDetails(host: YardAmbientHost, palette = new YardPalette()): void {
  const scene = host.scene;

  // 1. Kotak surat merah di depan tiang gerbang kanan + bendera kuning.
  const mailbox = new THREE.Group();
  mailbox.name = 'yard_mailbox';
  mailbox.position.set(YARD_MAILBOX_POS.x, YARD_MAILBOX_POS.y, YARD_MAILBOX_POS.z);
  mailbox.add(buildMailbox(palette));
  scene.add(mailbox);

  // 2. Pot terakota + tanaman hias di sudut halaman dekat pagar.
  const plant = buildTropicalPot(palette);
  for (const spot of YARD_PLANT_SPOTS) {
    const g = new THREE.Group();
    g.name = 'yard_plant_pot';
    g.position.set(spot.x, POT_BASE_Y, spot.z);
    g.add(plant.clone());
    g.scale.setScalar(spot.scale);
    addPropContactShadow(g, 0, 0, 0.42);
    tagInteractable(g, {
      id: `corner_pot_${spot.x}_${spot.z}`, kind: 'yard_chore', label: 'Siram pot · mulai 14.00',
    });
    host.interactables?.push(g);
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
