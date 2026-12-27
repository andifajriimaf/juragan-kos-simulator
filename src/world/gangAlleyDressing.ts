// Hiasan gang kerikil kampung yang dipakai bersama gang samping kos & gang Pasar RT 04:
// tepian batu, semak rendah, pagar bambu belakang, & semak besar belakang. Bentuk, ukuran,
// material, dan posisinya sama supaya kedua gang tidak terasa beda gaya (yang satu ramai,
// yang satu kosong). Pohon di balik gapura pasar ditanam dari model pohon kos di marketScene.

import * as THREE from 'three';
import { getPropTexture } from './propTextures';

/** Host minimal: cukup scene + pabrik material milik dunia (cache material tetap terpakai). */
export interface GangAlleyDressingHost {
  readonly scene: THREE.Scene | THREE.Group;
  mat(color: number, roughness?: number, map?: THREE.Texture, mutable?: boolean): THREE.Material;
}

/** Semak rendah di tepi gang; `dx` = jarak dari tengah gang ke arah luar. */
export interface GangAlleySideShrub {
  readonly dx: number;
  readonly z: number;
  readonly scale: number;
}

export interface GangAlleyDressingOptions {
  readonly centerX: number;
  /** Z batu tepian paling depan; batu berikutnya mundur 0.68 m. */
  readonly stoneStartZ: number;
  readonly stoneCount: number;
  readonly leftShrubs: readonly GangAlleySideShrub[];
  readonly rightShrubs: readonly GangAlleySideShrub[];
}

const STONE_STEP_Z = 0.68;
const STONE_OFFSET_X = 1.5;
const STONE_Y = 0.055;

const BACK_FENCE_Z = -6.95;
const BACK_BUSH_Z = -7.45;
const BACK_BUSH_STEP_X = 1.05;

/** Opsi standar gang samping kos: tepian batu 18, semak 8, pagar bambu, semak belakang. */
export const KOS_SIDE_ALLEY_DRESSING: GangAlleyDressingOptions = {
  centerX: -10.2,
  stoneStartZ: 5.4,
  stoneCount: 18,
  leftShrubs: [
    { dx: 1.72, z: 4.6, scale: 0.95 },
    { dx: 1.68, z: 1.1, scale: 1.08 },
    { dx: 1.74, z: -1.4, scale: 0.9 },
    { dx: 1.68, z: -4.3, scale: 1.12 },
  ],
  rightShrubs: [
    { dx: 1.72, z: 4.1, scale: 1.0 },
    { dx: 1.68, z: 0.6, scale: 0.92 },
    { dx: 1.74, z: -2.3, scale: 1.05 },
    { dx: 1.68, z: -4.6, scale: 0.95 },
  ],
};

/** Opsi gang Pasar: gang lebih pendek (mulut di trotoar pasar) tapi hiasan belakang sama. */
export const MARKET_ALLEY_DRESSING: GangAlleyDressingOptions = {
  centerX: -10.4,
  stoneStartZ: 3.3,
  stoneCount: 15,
  leftShrubs: [
    { dx: 1.62, z: 3.4, scale: 0.95 },
    { dx: 1.62, z: 0.7, scale: 1.08 },
    { dx: 1.62, z: -1.6, scale: 0.9 },
    { dx: 1.62, z: -4.4, scale: 1.12 },
  ],
  rightShrubs: [
    { dx: 1.62, z: 3.1, scale: 1.0 },
    { dx: 1.62, z: 0.2, scale: 0.92 },
    { dx: 1.62, z: -2.4, scale: 1.05 },
    { dx: 1.62, z: -4.6, scale: 0.95 },
  ],
};

/** Tepian batu, semak, pagar bambu, & semak besar di belakang gapura (identik kedua gang). */
export function buildGangAlleyDressing(host: GangAlleyDressingHost, opts: GangAlleyDressingOptions): void {
  const scene = host.scene;
  const cx = opts.centerX;
  const market = opts === MARKET_ALLEY_DRESSING;

  // 1. Tepian batu kali di kiri-kanan gang agar tidak tampak seperti kotak kaku.
  const stoneMats = [
    host.mat(market ? 0xad9277 : 0x78716c, 0.92),
    host.mat(market ? 0xd5b896 : 0x8c857b, 0.9),
    host.mat(market ? 0x87735e : 0x645e57, 0.93),
  ];
  const stoneGeo = market ? new THREE.DodecahedronGeometry(1).scale(0.15, 0.085, 0.26) : new THREE.BoxGeometry(0.24, 0.11, 0.44);
  stoneGeo.userData.shared = !market;
  for (let i = 0; i < opts.stoneCount; i++) {
    const sz = opts.stoneStartZ - i * STONE_STEP_Z;
    const sL = new THREE.Mesh(stoneGeo, stoneMats[i % stoneMats.length]);
    sL.position.set(cx - STONE_OFFSET_X, STONE_Y, sz);
    sL.rotation.y = ((i % 3) - 1) * 0.08;
    sL.receiveShadow = true;
    scene.add(sL);

    const sR = new THREE.Mesh(stoneGeo, stoneMats[(i + 1) % stoneMats.length]);
    sR.position.set(cx + STONE_OFFSET_X, STONE_Y, sz - 0.14);
    sR.rotation.y = (((i + 1) % 3) - 1) * 0.08;
    sR.receiveShadow = true;
    scene.add(sR);
  }

  // 2. Semak rendah di kaki dinding/pagar kiri-kanan gang.
  const shrubMats = [host.mat(market ? 0x568051 : 0x3f7d38, 0.88), host.mat(market ? 0x87aa53 : 0x4f9442, 0.86)];
  const shrubGeo = new THREE.SphereGeometry(0.32, 7, 6);
  shrubGeo.userData.shared = true;
  const addSideShrub = (shrub: GangAlleySideShrub, x: number, index: number): void => {
    const bush = new THREE.Mesh(shrubGeo, shrubMats[index % shrubMats.length]);
    bush.position.set(x, 0.2 * shrub.scale, shrub.z);
    bush.scale.set(1.15 * shrub.scale, 0.72 * shrub.scale, 1.05 * shrub.scale);
    bush.receiveShadow = true;
    scene.add(bush);
  };
  for (let i = 0; i < opts.leftShrubs.length; i++) {
    const s = opts.leftShrubs[i];
    addSideShrub(s, cx - s.dx, i);
  }
  for (let i = 0; i < opts.rightShrubs.length; i++) {
    const s = opts.rightShrubs[i];
    addSideShrub(s, cx + s.dx, i);
  }

  // 3. Pagar bambu di ujung belakang gang.
  const bambooMat = host.mat(market ? 0xd0b15f : 0x9a8453, 0.84, getPropTexture('wood'));
  const bambooTieMat = host.mat(0x5c4628, 0.88);
  const bambooFence = new THREE.Group();
  bambooFence.position.set(cx, 0, BACK_FENCE_Z);
  const slatGeo = market ? new THREE.CylinderGeometry(0.078, 0.09, 1.65, 8) : new THREE.CylinderGeometry(0.055, 0.062, 1.65, 6);
  slatGeo.userData.shared = !market;
  for (let i = -11; i <= 11; i++) {
    const slat = new THREE.Mesh(slatGeo, bambooMat);
    const jitterH = ((Math.abs(i) * 3) % 4) * 0.05;
    slat.position.set(i * 0.21, 0.82 + jitterH * 0.5, 0);
    slat.scale.y = 1 + jitterH * 0.35;
    slat.receiveShadow = true;
    bambooFence.add(slat);
  }
  const tieGeo = new THREE.BoxGeometry(4.9, 0.08, 0.09);
  tieGeo.userData.shared = true;
  for (const tieY of [0.55, 1.25]) {
    const tie = new THREE.Mesh(tieGeo, bambooTieMat);
    tie.position.set(0, tieY, 0.06);
    bambooFence.add(tie);
  }
  scene.add(bambooFence);

  // 4. Semak besar di belakang pagar supaya ujung gang tidak tampak kosong.
  for (let i = -2; i <= 2; i++) {
    const backBush = new THREE.Mesh(shrubGeo, shrubMats[Math.abs(i) % shrubMats.length]);
    backBush.position.set(cx + i * BACK_BUSH_STEP_X, 0.32, BACK_BUSH_Z);
    backBush.scale.set(1.6, 1.05, 1.3);
    backBush.receiveShadow = true;
    scene.add(backBush);
  }
}
