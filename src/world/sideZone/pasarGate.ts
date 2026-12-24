// Gapura Pasar RT 04 di ujung kanan jalan depan kos (x = +35.5): gapura kayu kampung
// beratap genteng — umpak batu, tiang berkerah, siku penopang, kaso, bubungan 3D, &
// lentera gantung dari buildKampungGateFrame — plus papan penunjuk arah bergaya papan
// gapura kampung (PASAR RT 04 →). Bentangnya melintang jalan dengan tiga tiang:
// tepi trotoar kos, kanstin jalan, & seberang jalan, sehingga kendaraan tetap lewat
// di bawah balok tanpa menghalangi pejalan kaki yang masuk ke pasar.

import * as THREE from 'three';
import { tagInteractable } from '../kosUtils';
import { makeRoofTexture, makeWallTexture, makeWoodTexture } from '../stylized';
import { buildKampungGateFrame } from './kampungGate';
import { makeGateSignTexture } from './gateSignBoard';

export interface PasarGateCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floor?: 1 | 2;
}

export interface PasarStreetGateHost {
  readonly scene: THREE.Scene;
  readonly colliders: PasarGateCollider[];
  readonly interactables: THREE.Object3D[];
  readonly porchBulbMats?: THREE.MeshStandardMaterial[];
  addRainWetExt?(mat: THREE.Material | null | undefined): void;
}

/** Titik tengah gapura Pasar di ujung kanan jalan depan kos. */
const GATE_X = 35.5;
/** Tiga tiang gapura sepanjang sumbu Z: tepi trotoar kos, kanstin jalan, & seberang jalan. */
const SIDEWALK_POST_Z = 4.7;
const CURB_POST_Z = 7.75;
const FAR_POST_Z = 14.68;
/** Tengah bentang gapura (antara tiang trotoar & tiang seberang jalan). */
const GATE_CENTER_Z = (SIDEWALK_POST_Z + FAR_POST_Z) / 2;
const GATE_SPAN = FAR_POST_Z - SIDEWALK_POST_Z;
/** Diputar 90° supaya bentang gapura melintang jalan (sepanjang sumbu Z). */
const GATE_ROT_Y = Math.PI / 2;
/** Papan "PASAR RT 04 →" menggantung di tengah mulut trotoar gapura, menghadap pemain dari arah kos. */
const SIGN_WORLD_Z = (SIDEWALK_POST_Z + CURB_POST_Z) / 2;
const SIGN_LOCAL_X = GATE_CENTER_Z - SIGN_WORLD_Z;
/** Bidang papan digeser ke sisi kos (barat) supaya tidak z-fighting dengan bingkainya. */
const SIGN_LOCAL_Z = -0.18;
const BOARD_WIDTH = 2.35;
const BOARD_HEIGHT = 0.72;
const BOARD_DEPTH = 0.12;
const BOARD_Y = 2.35;
/** Setengah lebar collider tiang (sedikit lebih lebar dari tiang 0.3 m). */
const POST_COLLIDER_HALF = 0.16;
/** Kotak trigger portal masuk Pasar Kampung RT 04: pita tipis tepat di ambang gapura. */
const PORTAL_TRIGGER_X = GATE_X - 0.95;
const PORTAL_TRIGGER_Y = 1.2;
const PORTAL_TRIGGER_Z = 7.05;
const PORTAL_TRIGGER_SIZE = { w: 0.9, h: 2.4, d: 1.8 } as const;

/** Bangun gapura Pasar RT 04 (gapura kampung beratap genteng) + papan arah + portal masuk pasar. */
export function buildPasarStreetGate(host: PasarStreetGateHost): void {
  const postMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    map: makeWoodTexture('#6b4423', '#452a15'),
  });
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    map: makeWoodTexture('#8a5a34', '#5e3c1e'),
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    map: makeWoodTexture('#4c2d17', '#2f1a0b'),
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    map: makeWallTexture(),
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.84,
    map: makeRoofTexture(),
  });
  roofMat.userData.mutable = true;
  host.addRainWetExt?.(beamMat);
  host.addRainWetExt?.(roofMat);

  // Bohlam lentera gapura ikut menyala hangat saat senja, malam, & hujan.
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
    roughness: 0.25,
  });
  bulbMat.userData.mutable = true;
  host.porchBulbMats?.push(bulbMat);

  const gate = buildKampungGateFrame({
    scene: host.scene,
    x: GATE_X,
    z: GATE_CENTER_Z,
    rotY: GATE_ROT_Y,
    span: GATE_SPAN,
    innerPosts: [GATE_CENTER_Z - CURB_POST_Z],
    materials: {
      post: postMat,
      beam: beamMat,
      roof: roofMat,
      darkWood: darkWoodMat,
      stone: stoneMat,
      bulb: bulbMat,
    },
    sign: {
      offsetX: SIGN_LOCAL_X,
      z: SIGN_LOCAL_Z,
      y: BOARD_Y,
      width: BOARD_WIDTH,
      height: BOARD_HEIGHT,
    },
  });

  const signTex = makeGateSignTexture(BOARD_WIDTH, BOARD_HEIGHT, {
    title: 'PASAR RT 04  →',
    subtitle: 'Toko Bibit & Toko Pancing',
  });
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.68 });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(BOARD_WIDTH, BOARD_HEIGHT, BOARD_DEPTH),
    signMat
  );
  board.position.set(SIGN_LOCAL_X, BOARD_Y, SIGN_LOCAL_Z);
  board.castShadow = false;
  board.receiveShadow = false;
  gate.add(board);

  // Tiga tiang gapura solid supaya pemain tidak bisa menembusnya.
  for (const postZ of [SIDEWALK_POST_Z, CURB_POST_Z, FAR_POST_Z]) {
    host.colliders.push({
      minX: GATE_X - POST_COLLIDER_HALF,
      maxX: GATE_X + POST_COLLIDER_HALF,
      minZ: postZ - POST_COLLIDER_HALF,
      maxZ: postZ + POST_COLLIDER_HALF,
      floor: 1,
    });
  }

  const portalTrigger = new THREE.Mesh(
    new THREE.BoxGeometry(PORTAL_TRIGGER_SIZE.w, PORTAL_TRIGGER_SIZE.h, PORTAL_TRIGGER_SIZE.d),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  portalTrigger.position.set(PORTAL_TRIGGER_X, PORTAL_TRIGGER_Y, PORTAL_TRIGGER_Z);
  tagInteractable(portalTrigger, {
    id: 'zone_portal_market',
    kind: 'zone_portal_market',
    label: '→ Masuk Pasar Kampung RT 04 (Toko Bibit & Pancing)',
  });
  host.scene.add(portalTrigger);
  host.interactables.push(portalTrigger);
}
