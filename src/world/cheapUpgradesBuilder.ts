// Upgrade murah awal: rak sepatu & keset teras per kamar/blok, dispenser galon,
// dan jemuran. Dipisah dari KosWorld; host menyediakan grup tujuan & material.

import * as THREE from 'three';
import { makeCanvasTexture, tagInteractable } from './kosUtils';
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
  woodMat: THREE.Material,
  darkWoodMat: THREE.Material
): void {
  // 0. UPGRADE MURAH AWAL (Rak Sepatu & Keset Teras merata per kamar & blok, Dispenser Galon) + Sapu & Penyiram Harian
  const fabricMap = getPropTexture('linen');
  const steelMap = getPropTexture('brushedSteel');
  const shoeMatBlue = host.mat(0x2563eb, 0.75, fabricMap);
  const shoeMatRed = host.mat(0xdc2626, 0.75, fabricMap);
  const shoeMatGreen = host.mat(0x16a34a, 0.75, fabricMap);
  const kesetMat = host.mat(0x92400e, 0.92, fabricMap);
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
    const bodyMat = host.mat(0xf8fafc, 0.3, getPropTexture('porcelain'));
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.35,
      metalness: 0.7,
      map: steelMap,
    });
    host.addBox(0.36, 0.86, 0.36, 0, 0.56, 0, bodyMat, host.dispenserGroup);
    host.addBox(0.28, 0.16, 0.04, 0, 0.76, 0.17, darkMat, host.dispenserGroup);
    // Dudukan galon di atas dispenser (galon terbalik, leher masuk ke soket)
    host.addBox(0.32, 0.035, 0.32, 0, 1.0, 0, darkMat, host.dispenserGroup);
    const socketRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.105, 0.022, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.55, map: steelMap })
    );
    socketRing.rotation.x = Math.PI / 2;
    socketRing.position.set(0, 1.02, 0);
    host.dispenserGroup.add(socketRing);
    // Botol galon plastik merah bening terbalik: tekstur rusuk, kilau, & label melingkar
    const galonTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      const base = ctx.createLinearGradient(0, 0, w, 0);
      base.addColorStop(0, '#9f2f2f');
      base.addColorStop(0.18, '#d94b48');
      base.addColorStop(0.36, '#f27a74');
      base.addColorStop(0.52, '#cf4341');
      base.addColorStop(0.78, '#a83533');
      base.addColorStop(1, '#7e2727');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      // Rusuk melingkar botol galon (masing-masing punya bayangan & kilau)
      for (let y = 16; y < h; y += 36) {
        const ridge = ctx.createLinearGradient(0, y, 0, y + 12);
        ridge.addColorStop(0, 'rgba(255, 190, 186, 0.45)');
        ridge.addColorStop(0.45, 'rgba(255, 255, 255, 0.28)');
        ridge.addColorStop(1, 'rgba(90, 18, 18, 0.45)');
        ctx.fillStyle = ridge;
        ctx.fillRect(0, y, w, 10);
      }
      // Kilau vertikal panjang khas plastik mengkilap
      const sheen = ctx.createLinearGradient(0, 0, w, 0);
      sheen.addColorStop(0, 'rgba(255,255,255,0)');
      sheen.addColorStop(0.26, 'rgba(255,255,255,0.38)');
      sheen.addColorStop(0.32, 'rgba(255,255,255,0.08)');
      sheen.addColorStop(0.8, 'rgba(255,255,255,0.12)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h);
      // Butiran tetesan air kecil di dinding botol
      let seed = 20261;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = 'rgba(255, 236, 234, 0.3)';
        ctx.beginPath();
        ctx.ellipse(rand() * w, rand() * h, 1.6, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const galonMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.14,
      metalness: 0.05,
      map: galonTex,
      transparent: true,
      opacity: 0.9,
    });
    // Leher & tutup menghadap ke bawah, masuk ke soket dispenser.
    const galonCap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.045, 12), host.mat(0x7f1d1d, 0.35));
    galonCap.position.set(0, 1.03, 0);
    host.dispenserGroup.add(galonCap);
    const galonNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.062, 0.09, 12), galonMat);
    galonNeck.position.set(0, 1.075, 0);
    galonNeck.rotation.y = Math.PI;
    host.dispenserGroup.add(galonNeck);
    const galonShoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.085, 0.1, 16), galonMat);
    galonShoulder.position.set(0, 1.16, 0);
    galonShoulder.rotation.y = Math.PI;
    host.dispenserGroup.add(galonShoulder);
    const galonBody = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.142, 0.34, 16), galonMat);
    galonBody.position.set(0, 1.37, 0);
    // Putar agar sambungan tekstur berada di belakang botol, bukan menghadap pemain.
    galonBody.rotation.y = Math.PI;
    host.dispenserGroup.add(galonBody);
    // Bingkai bawah botol (bagian atas saat terbalik) agar terlihat seperti galon asli
    const galonFoot = new THREE.Mesh(
      new THREE.TorusGeometry(0.128, 0.012, 6, 18),
      new THREE.MeshStandardMaterial({ color: 0xb23a3a, roughness: 0.24, metalness: 0.05 })
    );
    galonFoot.rotation.x = Math.PI / 2;
    galonFoot.position.set(0, 1.535, 0);
    host.dispenserGroup.add(galonFoot);
    // Pita label melingkar botol (label besar menghadap depan)
    const labelTex = makeCanvasTexture(256, 64, (ctx, w, h) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(0, 0, w, 4);
      ctx.fillRect(0, h - 4, w, 4);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#b91c1c';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('AIR MINUM', w * 0.5, h / 2);
      // Garis aksen merah di kiri-kanan label
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(10, h * 0.28, 28, 4);
      ctx.fillRect(10, h * 0.62, 28, 4);
      ctx.fillRect(w - 38, h * 0.28, 28, 4);
      ctx.fillRect(w - 38, h * 0.62, 28, 4);
    });
    const labelBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.148, 0.148, 0.085, 18, 1, true),
      new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.55, side: THREE.DoubleSide })
    );
    labelBand.position.set(0, 1.32, 0);
    labelBand.rotation.y = Math.PI;
    host.dispenserGroup.add(labelBand);
    // Panel "AIR MINUM" di muka dispenser
    const labelCanvasTex = makeCanvasTexture(128, 96, (ctx, w, h) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = '#fee2e2';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('AIR', w / 2, 38);
      ctx.fillText('MINUM', w / 2, 62);
    });
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.18),
      new THREE.MeshStandardMaterial({ map: labelCanvasTex, roughness: 0.6 })
    );
    label.position.set(0, 0.58, 0.183);
    host.dispenserGroup.add(label);
    // Keran air panas (merah) & dingin (biru) + baki tetes
    for (const [tx, color] of [
      [-0.09, 0xdc2626],
      [0.09, 0x2563eb],
    ] as const) {
      const tap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.024, 0.06, 10),
        new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.3 })
      );
      tap.rotation.x = Math.PI / 2;
      tap.position.set(tx, 0.5, 0.19);
      host.dispenserGroup.add(tap);
    }
    host.addBox(0.3, 0.03, 0.1, 0, 0.12, 0.2, darkMat, host.dispenserGroup);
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
