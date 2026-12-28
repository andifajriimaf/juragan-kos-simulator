// Hiasan gang kerikil kampung yang dipakai bersama gang samping kos & gang Pasar RT 04:
// tepian batu, semak rendah, pagar bambu belakang, & semak besar belakang. Bentuk, ukuran,
// material, dan posisinya sama supaya kedua gang tidak terasa beda gaya (yang satu ramai,
// yang satu kosong). Pohon di balik gapura pasar ditanam dari model pohon kos di marketScene.

import { batchRigidChildren } from './rigidBatches';
import { ColoredParts } from './coloredParts';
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
  const market = opts === MARKET_ALLEY_DRESSING;
  const decor = new THREE.Group();
  const scene = market ? host.scene : decor;
  const cx = opts.centerX;

  // 1. Tepian batu kali di kiri-kanan gang agar tidak tampak seperti kotak kaku.
  const stoneMats = [
    host.mat(market ? 0xad9277 : 0xc09d79, 0.92),
    host.mat(market ? 0xd5b896 : 0xd6bb95, 0.9),
    host.mat(market ? 0x87735e : 0x947855, 0.93),
  ];
  const stoneGeo = market ? new THREE.DodecahedronGeometry(1).scale(0.15, 0.085, 0.26) : new THREE.BoxGeometry(0.23, 0.12, 0.56);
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
  const shrubMats = [host.mat(market ? 0x568051 : 0x508647, 0.88), host.mat(market ? 0x87aa53 : 0x87a841, 0.86)];
  const shrubGeo = market ? new THREE.SphereGeometry(0.32, 7, 6) : new THREE.IcosahedronGeometry(0.37);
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
  const bambooMat = host.mat(market ? 0xd0b15f : 0xd6a55d, 0.84, getPropTexture('wood'));
  const bambooTieMat = host.mat(0x5c4628, 0.88);
  const bambooFence = new THREE.Group();
  bambooFence.position.set(cx, 0, BACK_FENCE_Z);
  const slatGeo = market ? new THREE.CylinderGeometry(0.078, 0.09, 1.65, 8) : new THREE.CylinderGeometry(0.079, 0.09, 1.65, 5, 1, true);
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
  if (!market) batchRigidChildren(bambooFence);
  scene.add(bambooFence);

  // 4. Semak besar di belakang pagar supaya ujung gang tidak tampak kosong.
  for (let i = -2; i <= 2; i++) {
    const backBush = new THREE.Mesh(shrubGeo, shrubMats[Math.abs(i) % shrubMats.length]);
    backBush.position.set(cx + i * BACK_BUSH_STEP_X, 0.32, BACK_BUSH_Z);
    backBush.scale.set(1.6, 1.05, 1.3);
    backBush.receiveShadow = true;
    scene.add(backBush);
  }
  if (!market) {
    batchRigidChildren(decor);
    const leaves = new ColoredParts();
    for (const side of [-1, 1]) {
      const shrubs = side < 0 ? opts.leftShrubs : opts.rightShrubs;
      for (const shrub of shrubs) {
        for (let i = -2; i <= 2; i++) {
          const blade = new THREE.PlaneGeometry(0.22, 0.68 * shrub.scale, 1, 2);
          const pos = blade.getAttribute('position');
          for (let j = 0; j < pos.count; j++) {
            if (j < 2 || j > 3) pos.setX(j, pos.getX(j) * 0.05);
            else pos.setZ(j, 0.07);
          }
          blade.computeVertexNormals();
          blade.rotateZ(i * 0.46).rotateY(-side * 0.93);
          leaves.add(blade, [0x62953e, 0x96bc57, 0x396d42, 0xdb7242, 0x739e39][i + 2],
            cx + side * shrub.dx, 0.44 * shrub.scale, shrub.z + i * 0.09);
        }
      }
    }
    decor.add(new THREE.Mesh(leaves.finish(), new THREE.MeshStandardMaterial({
      vertexColors: true, side: THREE.DoubleSide, roughness: 0.92,
    })));
    host.scene.add(decor);
  }
}
