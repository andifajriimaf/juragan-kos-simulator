// Upgrade murah awal: rak sepatu & keset teras per kamar/blok, dispenser galon,
// dan jemuran. Dipisah dari KosWorld; host menyediakan grup tujuan & material.

import * as THREE from 'three';
import { tagInteractable } from './kosUtils';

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
  woodMat: THREE.Material,
  darkWoodMat: THREE.Material
): void {
  // 0. UPGRADE MURAH AWAL (Rak Sepatu & Keset Teras merata per kamar & blok, Dispenser Galon) + Sapu & Penyiram Harian
  const shoeMatBlue = host.mat(0x2563eb, 0.75);
  const shoeMatRed = host.mat(0xdc2626, 0.75);
  const shoeMatGreen = host.mat(0x16a34a, 0.75);
  const kesetMat = host.mat(0x92400e, 0.92);
  const addRoomRackAndMat = (
    cx: number,
    baseY: number,
    pairAlt: boolean,
    target: THREE.Group
  ) => {
    const rx = cx - 1.18;
    const rz = -3.18;
    host.addBox(0.72, 0.035, 0.28, rx, baseY + 0.14, rz, woodMat, target);
    host.addBox(0.72, 0.035, 0.28, rx, baseY + 0.40, rz, woodMat, target);
    host.addBox(0.72, 0.035, 0.28, rx, baseY + 0.66, rz, woodMat, target);
    host.addBox(0.045, 0.70, 0.28, rx - 0.34, baseY + 0.35, rz, darkWoodMat, target);
    host.addBox(0.045, 0.70, 0.28, rx + 0.34, baseY + 0.35, rz, darkWoodMat, target);
    const s1 = pairAlt ? shoeMatGreen : shoeMatBlue;
    const s2 = pairAlt ? shoeMatBlue : shoeMatRed;
    host.addBox(0.10, 0.04, 0.20, rx - 0.18, baseY + 0.18, rz, s1, target);
    host.addBox(0.10, 0.04, 0.20, rx - 0.06, baseY + 0.18, rz, s1, target);
    host.addBox(0.10, 0.04, 0.20, rx + 0.08, baseY + 0.44, rz, s2, target);
    host.addBox(0.10, 0.04, 0.20, rx + 0.20, baseY + 0.44, rz, s2, target);
    host.addBox(0.75, 0.02, 0.45, cx, baseY + 0.16, -2.55, kesetMat, target);
  };

  host.rakSepatuGroup.visible = false;
  host.rakSepatuFloor2Group.visible = false;
  host.rakSepatuBlockBGroup.visible = false;
  host.rakSepatuBlockBFloor2Group.visible = false;
  [-4.0, 0, 4.0].forEach((cx, i) => {
    addRoomRackAndMat(cx, 0, i % 2 === 1, host.rakSepatuGroup);
    addRoomRackAndMat(cx, 3.18, i % 2 === 0, host.rakSepatuFloor2Group);
  });
  [10.5, 14.5, 18.5].forEach((cx, i) => {
    addRoomRackAndMat(cx, 0, i % 2 === 0, host.rakSepatuBlockBGroup);
    addRoomRackAndMat(cx, 3.18, i % 2 === 1, host.rakSepatuBlockBFloor2Group);
  });
  host.scene.add(host.rakSepatuGroup);
  host.secondFloorGroup.add(host.rakSepatuFloor2Group);
  host.blockBGroup.add(host.rakSepatuBlockBGroup);
  host.blockBSecondFloorGroup.add(host.rakSepatuBlockBFloor2Group);

  host.dispenserGroup.visible = false;
  {
    // Place dispenser group origin right on the dispenser on the front veranda/teras (so yellow ring & interaction sit on the dispenser, not at world 0,0,0!)
    host.dispenserGroup.position.set(5.45, 0, -3.08);
    const bodyMat = host.mat(0xf8fafc, 0.32);
    const galonMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 });
    host.addBox(0.36, 0.86, 0.36, 0, 0.56, 0, bodyMat, host.dispenserGroup);
    host.addBox(0.28, 0.16, 0.04, 0, 0.76, 0.17, host.mat(0x1e293b, 0.5), host.dispenserGroup);
    const galon = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.44, 10), galonMat);
    galon.position.set(0, 1.21, 0);
    host.dispenserGroup.add(galon);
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
    const metalMat = host.mat(0xcbd5e1, 0.28);
    host.addBox(0.04, 1.15, 0.04, jx - 0.65, 0.58, jz, metalMat, host.jemuranGroup);
    host.addBox(0.04, 1.15, 0.04, jx + 0.65, 0.58, jz, metalMat, host.jemuranGroup);
    host.addBox(1.36, 0.035, 0.035, jx, 1.12, jz, metalMat, host.jemuranGroup);
    host.addBox(1.36, 0.035, 0.035, jx, 0.82, jz, metalMat, host.jemuranGroup);
    // 3 baju warna-warni dijemur
    host.addBox(0.32, 0.42, 0.04, jx - 0.38, 0.90, jz, host.mat(0x3b82f6, 0.85), host.jemuranGroup);
    host.addBox(0.32, 0.38, 0.04, jx, 0.92, jz, host.mat(0xf59e0b, 0.85), host.jemuranGroup);
    host.addBox(0.32, 0.40, 0.04, jx + 0.38, 0.91, jz, host.mat(0x10b981, 0.85), host.jemuranGroup);
    host.scene.add(host.jemuranGroup);
  }
}
