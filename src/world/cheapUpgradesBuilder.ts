// Upgrade murah awal: rak sepatu & keset teras per kamar/blok, dispenser galon,
// dan jemuran. Dipisah dari KosWorld; host menyediakan grup tujuan & material.

import { makeRackRow } from './cozyShoeRack';
import * as THREE from 'three';
import { buildCozyDispenser } from './cozyDispenser.ts';
import { tagInteractable } from './kosUtils';
import { getPropTexture } from './propTextures';

/** Bagian KosWorld yang diisi oleh builder upgrade murah. */
export interface CheapUpgradesBuilderHost {
  readonly scene: THREE.Scene;
  readonly interactables: THREE.Object3D[];
  readonly rakSepatuGroup: THREE.Group;
  readonly rakSepatuFloor2Group: THREE.Group;
  readonly rakSepatuBlockBGroup: THREE.Group;
  readonly rakSepatuBlockBFloor2Group: THREE.Group;
  readonly dispenserGroup: THREE.Group;
  readonly jemuranGroup: THREE.Group;
  readonly jemuranClothesGroup?: THREE.Group;
  readonly jemuranShirtPivots?: THREE.Group[];
  readonly secondFloorGroup: THREE.Group;
  readonly blockBGroup: THREE.Group;
  readonly blockBSecondFloorGroup: THREE.Group;
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.MeshStandardMaterial;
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

export function buildCheapUpgradesGroup(
  host: CheapUpgradesBuilderHost,
  floor2Y: number
): void {
  // 0. UPGRADE MURAH AWAL (Rak Sepatu & Keset Teras merata per kamar & blok, Dispenser Galon) + Sapu & Penyiram Harian
  const fabricMap = getPropTexture('linen');
  const steelMap = getPropTexture('brushedSteel');
  const row = makeRackRow();
  // Surface heights include the marble overlay on both VIP terraces.
  const marbleTop = 0.2 + 0.025 / 2;
  row(host.rakSepatuGroup, 0, 0.14);
  row(host.rakSepatuFloor2Group, 0, floor2Y + 0.11);
  row(host.rakSepatuBlockBGroup, 14.5, marbleTop);
  row(host.rakSepatuBlockBFloor2Group, 14.5, floor2Y + marbleTop);
  host.scene.add(host.rakSepatuGroup);
  host.secondFloorGroup.add(host.rakSepatuFloor2Group);
  host.blockBGroup.add(host.rakSepatuBlockBGroup);
  host.blockBSecondFloorGroup.add(host.rakSepatuBlockBFloor2Group);

  host.dispenserGroup.visible = false;
  {
    // Place dispenser group origin right on the dispenser on the front veranda/teras (so yellow ring & interaction sit on the dispenser, not at world 0,0,0!)
    host.dispenserGroup.position.set(5.45, 0, -3.08);
    buildCozyDispenser(host.dispenserGroup);
    tagInteractable(host.dispenserGroup, {
      id: 'dispenser_galon',
      kind: 'dispenser_galon',
      label: 'Isi Ulang Galon Bersama',
    });
    host.scene.add(host.dispenserGroup);
    host.interactables.push(host.dispenserGroup);
  }

  host.jemuranGroup.visible = false;
  {
    const jx = -6.75;
    const jz = 1.65;
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.28,
      metalness: 0.78,
      map: steelMap,
    });
    host.addBox(0.04, 1.15, 0.04, jx - 0.65, 0.58, jz, metalMat, host.jemuranGroup);
    host.addBox(0.04, 1.15, 0.04, jx + 0.65, 0.58, jz, metalMat, host.jemuranGroup);
    host.addBox(1.36, 0.035, 0.035, jx, 1.12, jz, metalMat, host.jemuranGroup);
    host.addBox(1.36, 0.035, 0.035, jx, 0.82, jz, metalMat, host.jemuranGroup);
    // 3 baju warna-warni dijemur — kain tenun, dibungkus pivot di palang agar bisa bergoyang angin & diangkat saat hujan
    const clothesParent = host.jemuranClothesGroup ?? host.jemuranGroup;
    if (host.jemuranClothesGroup && host.jemuranClothesGroup.parent !== host.jemuranGroup) {
      host.jemuranGroup.add(host.jemuranClothesGroup);
    }
    const shirtBlue = host.mat(0x3b82f6, 0.85, fabricMap);
    const shirtAmber = host.mat(0xf59e0b, 0.85, fabricMap);
    const shirtGreen = host.mat(0x10b981, 0.85, fabricMap);
    for (const [sx, baseY, height, mat] of [
      [jx - 0.38, 0.9, 0.42, shirtBlue],
      [jx, 0.92, 0.38, shirtAmber],
      [jx + 0.38, 0.91, 0.4, shirtGreen],
    ] as const) {
      const pivot = new THREE.Group();
      pivot.position.set(sx, 1.12, jz);
      const dy = baseY - 1.12;
      host.addBox(0.26, height, 0.04, 0, dy, 0, mat, pivot);
      // Lengan baju kiri & kanan
      host.addBox(0.07, height * 0.44, 0.04, -0.165, dy + height * 0.26, 0, mat, pivot);
      host.addBox(0.07, height * 0.44, 0.04, 0.165, dy + height * 0.26, 0, mat, pivot);
      clothesParent.add(pivot);
      host.jemuranShirtPivots?.push(pivot);
    }
    host.scene.add(host.jemuranGroup);
  }
}
