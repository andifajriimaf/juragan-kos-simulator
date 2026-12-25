// Fasad & etalase 4 ruko sisi utara Pasar RT 04 (menghadap +Z):
// Kios Bibit & Tani, Toko Pancing & Tas, Toko Furnitur & Mebel, Toko Elektronik.
// Tiap ruko dibuat semirip mungkin dengan tokonya: etalase kaca berisi dagangan
// khas, pintu berkusen, kanopi, lampu dinding, pajangan depan, & papan promo.

import * as THREE from 'three';
import {
  addInstancedGoods,
  addPriceTag,
  addShopBox,
  addShopCylinder,
  addShopSphere,
  addShopTorus,
  buildDisplayBay,
  buildDrainPipe,
  buildPromoBoard,
  buildPottedPlant,
  buildShopAwning,
  buildShopDoor,
  buildWallLamp,
  makeShopBoardTexture,
  makeShopColorMaterial,
  shopOutZ,
  type InstancedGoodItem,
  type MarketShopContext,
} from './marketShopfrontKit';

/** Lis/tembok bawah depan ruko: bidang tipis menempel dinding supaya tidak menutup pintu. */
function addFrontSkirt(ctx: MarketShopContext, mat: THREE.Material): void {
  addShopBox(
    ctx,
    ctx.width - 0.1,
    0.34,
    0.05,
    0,
    ctx.groundY + 0.15,
    shopOutZ(ctx, 0.025),
    mat,
    false,
    true
  );
}

/** Tanaman hias kecil di baki jendela lantai atas (khas kios bibit). */
function addWindowPlanters(ctx: MarketShopContext): void {
  const planterXs = [-2.01, 0, 2.01] as const;
  for (const px of planterXs) {
    addShopBox(ctx, 1.05, 0.14, 0.18, px, 3.95, 1.95, ctx.mats.woodLight, false, true);
  }
  const puffGeo = new THREE.IcosahedronGeometry(0.11, 0);
  const puffs: InstancedGoodItem[] = [];
  for (const px of planterXs) {
    for (let i = 0; i < 3; i++) {
      puffs.push({ x: px - 0.32 + i * 0.32, y: 4.07, z: 1.95 });
    }
  }
  addInstancedGoods(ctx, puffGeo, ctx.mats.leaf, puffs);
}

export function buildSeedShopfront(ctx: MarketShopContext): void {
  const mats = ctx.mats;
  const gy = ctx.groundY;
  const darkGreen = makeShopColorMaterial(0x14532d, 0.72);
  const backMat = makeShopColorMaterial(0x2a4a33, 0.86);
  addFrontSkirt(ctx, darkGreen);
  buildShopAwning(ctx, {
    y: 2.6,
    depth: 1.35,
    kind: 'striped',
    colorA: 0x16a34a,
    colorB: 0xfef9c3,
    frameMat: mats.darkMetal,
  });

  // Etalase kaca kanan: rak bungkusan bibit & pot kecil.
  buildDisplayBay(ctx, {
    x: 1.05,
    width: 3.0,
    sillY: 0.86,
    height: 1.34,
    frameMat: darkGreen,
    backMat,
    shelfYs: [1.24, 1.66],
    mullions: 2,
  });
  const packetGeo = new THREE.BoxGeometry(0.25, 0.32, 0.055);
  const packetColors = [0x22c55e, 0xef4444, 0xf97316, 0x84cc16, 0xfacc15, 0x0ea5e9];
  const shelfYs = [1.24, 1.66] as const;
  const packets: InstancedGoodItem[] = [];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 6; i++) {
      packets.push({
        x: -0.12 + i * 0.42,
        y: shelfYs[row] + 0.2,
        z: shopOutZ(ctx, 0.14),
        color: packetColors[(i + row * 3) % packetColors.length],
      });
    }
  }
  addInstancedGoods(ctx, packetGeo, mats.goods, packets);
  for (let i = 0; i < 3; i++) {
    const px = 1.85 + i * 0.32;
    addShopCylinder(ctx, 0.07, 0.055, 0.18, 7, px, 1.01, shopOutZ(ctx, 0.13), mats.terracotta, 0, 0);
    addShopSphere(ctx, 0.08, px, 1.16, shopOutZ(ctx, 0.13), mats.leaf, 1, 0.95, 1);
  }

  buildShopDoor(ctx, {
    x: -1.65,
    width: 1.15,
    frameMat: darkGreen,
    panelMat: mats.wood,
    handleSide: 1,
  });
  buildWallLamp(ctx, -2.72, 2.24);
  buildDrainPipe(ctx, -3.45, 3.25);
  addWindowPlanters(ctx);
  const boardTex = makeShopBoardTexture('BIBIT MURAH', ['Sayur & Buah', 'Pupuk Subur'], {
    bg: '#14532d',
    bgBottom: '#0a2e1a',
    ink: '#f0fdf4',
    accent: '#fde047',
  });
  buildPromoBoard(ctx, -0.78, 0.68, boardTex, 0x14532d);

  // Rak kayu dua tingkat di depan etalase berisi bungkusan bibit & kardus.
  const rackX = 0.42;
  const rackOut = 0.62;
  for (const sy of [0.42, 0.82]) {
    addShopBox(ctx, 1.7, 0.07, 0.5, rackX, gy + sy, shopOutZ(ctx, rackOut), mats.woodLight, false, true);
  }
  for (const lx of [-0.36, 1.2]) {
    for (const lo of [0.4, 0.84]) {
      addShopBox(ctx, 0.07, 0.88, 0.07, lx, gy + 0.44, shopOutZ(ctx, lo), mats.woodDark, false, true);
    }
  }
  const rackPackets: InstancedGoodItem[] = [];
  for (let i = 0; i < 5; i++) {
    rackPackets.push({
      x: -0.15 + i * 0.29,
      y: gy + 1.03,
      z: shopOutZ(ctx, rackOut),
      scaleX: 0.85,
      scaleY: 1.05,
      scaleZ: 0.9,
      color: packetColors[i % packetColors.length],
    });
  }
  addInstancedGoods(ctx, packetGeo, mats.goods, rackPackets);
  addShopBox(ctx, 0.52, 0.26, 0.34, 0.08, gy + 0.59, shopOutZ(ctx, rackOut), mats.cardboard, false, true);
  addShopBox(ctx, 0.44, 0.06, 0.36, 0.72, gy + 0.68, shopOutZ(ctx, rackOut), mats.woodDark, false, true);
  addShopBox(ctx, 0.38, 0.2, 0.3, 1.04, gy + 0.57, shopOutZ(ctx, rackOut), mats.paper, false, true);

  // Karung pupuk bertumpuk dengan pita hijau di depan etalase.
  const sackGeo = new THREE.BoxGeometry(0.46, 0.44, 0.32);
  const sackSpots: readonly (readonly [number, number])[] = [
    [1.55, 0.22],
    [1.55, 0.66],
  ];
  for (const [sx, sy] of sackSpots) {
    const sack = new THREE.Mesh(sackGeo, mats.paper);
    sack.position.set(sx, gy + sy, shopOutZ(ctx, 0.72));
    sack.receiveShadow = true;
    ctx.g.add(sack);
    addShopBox(ctx, 0.34, 0.13, 0.03, sx, gy + sy + 0.05, shopOutZ(ctx, 0.9), darkGreen, false, false);
  }

  // Nampan polybag bibit di kiri etalase.
  addShopBox(ctx, 0.92, 0.1, 0.34, -2.85, gy + 0.05, shopOutZ(ctx, 0.78), mats.woodDark, false, true);
  const polyGeo = new THREE.CylinderGeometry(0.085, 0.07, 0.16, 7);
  const sproutGeo = new THREE.IcosahedronGeometry(0.09, 0);
  const bags: InstancedGoodItem[] = [];
  const sprouts: InstancedGoodItem[] = [];
  for (let i = 0; i < 4; i++) {
    const px = -3.17 + i * 0.21;
    bags.push({ x: px, y: gy + 0.18, z: shopOutZ(ctx, 0.78) });
    sprouts.push({ x: px, y: gy + 0.32, z: shopOutZ(ctx, 0.78) });
  }
  addInstancedGoods(ctx, polyGeo, mats.black, bags);
  addInstancedGoods(ctx, sproutGeo, mats.leaf, sprouts);

  // Gembor penyiram & cangkul/garpu yang bersandar di dinding.
  const canMat = makeShopColorMaterial(0x16a34a, 0.5, 0.15);
  addShopCylinder(ctx, 0.17, 0.2, 0.34, 10, -0.15, gy + 0.17, shopOutZ(ctx, 0.72), canMat, 0, 0);
  addShopCylinder(ctx, 0.055, 0.032, 0.42, 8, -0.39, gy + 0.24, shopOutZ(ctx, 0.72), canMat, 0, -0.95);
  addShopTorus(ctx, 0.14, 0.025, -0.15, gy + 0.38, shopOutZ(ctx, 0.72), canMat, Math.PI / 2, 0, 0);
  const toolSpots: readonly (readonly [number, number])[] = [
    [-2.35, 0],
    [-2.58, 1],
  ];
  for (const [tx, kind] of toolSpots) {
    addShopCylinder(ctx, 0.024, 0.024, 1.55, 6, tx, gy + 0.8, shopOutZ(ctx, 0.26), mats.wood, -0.16, 0, false, true);
    if (kind === 0) {
      addShopBox(ctx, 0.34, 0.05, 0.08, tx, gy + 0.06, shopOutZ(ctx, 0.38), mats.darkMetal, false, true);
      for (let i = -1; i <= 1; i++) {
        addShopBox(ctx, 0.03, 0.03, 0.14, tx + i * 0.12, gy + 0.05, shopOutZ(ctx, 0.46), mats.darkMetal, false, false);
      }
    } else {
      addShopBox(ctx, 0.24, 0.14, 0.04, tx, gy + 0.1, shopOutZ(ctx, 0.38), mats.darkMetal, false, true);
    }
  }
  buildPottedPlant(ctx, -3.0, 0.8, 1.0, mats.leaf);
  buildPottedPlant(ctx, 3.0, 0.78, 0.85, mats.leaf);
}

export function buildFishingShopfront(ctx: MarketShopContext): void {
  const mats = ctx.mats;
  const gy = ctx.groundY;
  const blue = makeShopColorMaterial(0x075985, 0.68);
  const red = makeShopColorMaterial(0xdc2626, 0.58);
  const orange = makeShopColorMaterial(0xf97316, 0.72);
  const backMat = makeShopColorMaterial(0x0b2f45, 0.86);
  addFrontSkirt(ctx, blue);
  buildShopAwning(ctx, {
    y: 2.6,
    depth: 1.35,
    kind: 'striped',
    colorA: 0x0284c7,
    colorB: 0xf8fafc,
    frameMat: mats.darkMetal,
  });

  // Etalase kiri: kotak tackle warna & pelampung di rak.
  buildDisplayBay(ctx, {
    x: -1.15,
    width: 3.35,
    sillY: 0.86,
    height: 1.34,
    frameMat: blue,
    backMat,
    glassMat: mats.glassBlue,
    shelfYs: [1.24, 1.66],
    mullions: 2,
  });
  const tackleGeo = new THREE.BoxGeometry(0.3, 0.2, 0.16);
  const tackleColors = [0xef4444, 0x0ea5e9, 0xf59e0b, 0x22c55e, 0x8b5cf6, 0xf8fafc];
  const tackle: InstancedGoodItem[] = [];
  for (let row = 0; row < 2; row++) {
    const sy = row === 0 ? 1.24 : 1.66;
    for (let i = 0; i < 5; i++) {
      tackle.push({
        x: -2.35 + i * 0.42,
        y: sy + 0.14,
        z: shopOutZ(ctx, 0.14),
        color: tackleColors[(i + row * 2) % tackleColors.length],
      });
    }
  }
  addInstancedGoods(ctx, tackleGeo, mats.goods, tackle);
  const bobberGeo = new THREE.SphereGeometry(0.07, 7, 5);
  const bandGeo = new THREE.CylinderGeometry(0.074, 0.074, 0.035, 8);
  const bobbers: InstancedGoodItem[] = [];
  const bands: InstancedGoodItem[] = [];
  for (let i = 0; i < 4; i++) {
    const px = -2.55 + i * 0.3;
    bobbers.push({ x: px, y: 0.99, z: shopOutZ(ctx, 0.14), color: 0xef4444 });
    bands.push({ x: px, y: 0.99, z: shopOutZ(ctx, 0.14) });
  }
  addInstancedGoods(ctx, bobberGeo, mats.goods, bobbers);
  addInstancedGoods(ctx, bandGeo, mats.white, bands);

  buildShopDoor(ctx, {
    x: 1.65,
    width: 1.15,
    frameMat: blue,
    panelMat: mats.wood,
    handleSide: -1,
  });
  buildWallLamp(ctx, 2.72, 2.24);
  buildDrainPipe(ctx, -3.45, 3.25);
  // Pelampung lingkar & rompi pelampung menempel di dinding kiri-kanan pintu.
  addShopTorus(ctx, 0.27, 0.07, 3.08, 1.78, shopOutZ(ctx, 0.13), mats.white, 0, 0, 0);
  addShopBox(ctx, 0.13, 0.1, 0.09, 3.08, 2.05, shopOutZ(ctx, 0.13), red, false, false);
  addShopBox(ctx, 0.13, 0.1, 0.09, 3.08, 1.51, shopOutZ(ctx, 0.13), red, false, false);
  addShopBox(ctx, 0.1, 0.13, 0.09, 2.81, 1.78, shopOutZ(ctx, 0.13), red, false, false);
  addShopBox(ctx, 0.1, 0.13, 0.09, 3.35, 1.78, shopOutZ(ctx, 0.13), red, false, false);
  addShopBox(ctx, 0.42, 0.56, 0.12, -3.3, 1.55, shopOutZ(ctx, 0.08), orange, false, true);
  addShopBox(ctx, 0.13, 0.12, 0.12, -3.42, 1.86, shopOutZ(ctx, 0.08), orange, false, true);
  addShopBox(ctx, 0.13, 0.12, 0.12, -3.18, 1.86, shopOutZ(ctx, 0.08), orange, false, true);
  addShopBox(ctx, 0.44, 0.05, 0.13, -3.3, 1.42, shopOutZ(ctx, 0.08), mats.black, false, false);
  addShopBox(ctx, 0.44, 0.05, 0.13, -3.3, 1.68, shopOutZ(ctx, 0.08), mats.black, false, false);

  // Rak joran di sudut kiri depan dengan 4 joran & gulungan.
  addShopBox(ctx, 0.5, 0.3, 0.34, -3.05, gy + 0.15, shopOutZ(ctx, 0.62), mats.woodDark, false, true);
  for (let i = 0; i < 4; i++) {
    const rodMat = i === 3 ? makeShopColorMaterial(0x38bdf8, 0.45) : makeShopColorMaterial(0xf59e0b, 0.5);
    const rx = -3.27 + i * 0.15;
    addShopCylinder(ctx, 0.016, 0.026, 1.95, 6, rx, gy + 1.05, shopOutZ(ctx, 0.55), rodMat, 0, -0.08 + i * 0.025, true, true);
    addShopCylinder(ctx, 0.05, 0.05, 0.05, 10, rx, gy + 0.88, shopOutZ(ctx, 0.6), mats.chrome, Math.PI / 2, 0);
  }
  // Akuarium ikan hias di meja kayu depan kiri etalase.
  addShopBox(ctx, 0.95, 0.5, 0.48, -2.0, gy + 0.25, shopOutZ(ctx, 0.62), mats.wood, false, true);
  addShopBox(ctx, 0.86, 0.44, 0.42, -2.0, gy + 0.74, shopOutZ(ctx, 0.62), mats.water, false, false);
  addShopBox(ctx, 0.78, 0.05, 0.34, -2.0, gy + 0.55, shopOutZ(ctx, 0.62), mats.stone, false, false);
  addShopSphere(ctx, 0.1, -2.3, gy + 0.67, shopOutZ(ctx, 0.62), mats.leaf, 1, 1.2, 1);
  const fishOrange = makeShopColorMaterial(0xf59e0b, 0.45);
  const fishSilver = makeShopColorMaterial(0x94a3b8, 0.45);
  const fishYellow = makeShopColorMaterial(0xfacc15, 0.45);
  addShopSphere(ctx, 0.085, -2.18, gy + 0.78, shopOutZ(ctx, 0.62), fishOrange, 1.8, 0.9, 0.6);
  addShopSphere(ctx, 0.085, -1.82, gy + 0.8, shopOutZ(ctx, 0.62), fishSilver, 1.7, 0.85, 0.6);
  addShopSphere(ctx, 0.08, -1.98, gy + 0.7, shopOutZ(ctx, 0.62), fishYellow, 1.6, 0.85, 0.6);

  // Ember umpan, kotak pendingin "UMPAN", & tas pancing di depan pintu.
  addShopCylinder(ctx, 0.24, 0.2, 0.44, 10, 0.32, gy + 0.22, shopOutZ(ctx, 0.78), makeShopColorMaterial(0x0ea5e9, 0.58), 0, 0);
  addShopBox(ctx, 0.56, 0.4, 0.4, 2.7, gy + 0.2, shopOutZ(ctx, 0.72), mats.white, false, true);
  addShopBox(ctx, 0.58, 0.09, 0.42, 2.7, gy + 0.44, shopOutZ(ctx, 0.72), blue, false, true);
  addShopBox(ctx, 0.34, 0.12, 0.02, 2.7, gy + 0.24, shopOutZ(ctx, 0.925), blue, false, false);
  addShopBox(ctx, 0.4, 0.3, 0.34, 3.22, gy + 0.15, shopOutZ(ctx, 0.58), mats.woodLight, false, true);
  addShopBox(ctx, 0.34, 0.42, 0.2, 3.22, gy + 0.51, shopOutZ(ctx, 0.58), makeShopColorMaterial(0x0f766e, 0.8), false, true);
  addShopBox(ctx, 0.35, 0.16, 0.22, 3.22, gy + 0.68, shopOutZ(ctx, 0.58), mats.black, false, false);
  addShopBox(ctx, 0.06, 0.4, 0.23, 3.22, gy + 0.5, shopOutZ(ctx, 0.58), mats.black, false, false);

  // Pelampung merah-putih tergantung di bawah kanopi (instanced).
  const buoyXs = [-2.25, -1.65, -1.05, 1.62] as const;
  const ropeGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.14, 5);
  const buoyGeo = new THREE.SphereGeometry(0.115, 8, 6);
  const buoyBandGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.05, 8);
  const ropes: InstancedGoodItem[] = [];
  const buoys: InstancedGoodItem[] = [];
  const buoyBands: InstancedGoodItem[] = [];
  for (const bx of buoyXs) {
    ropes.push({ x: bx, y: 2.44, z: shopOutZ(ctx, 0.95) });
    buoys.push({ x: bx, y: 2.32, z: shopOutZ(ctx, 0.95), color: 0xef4444 });
    buoyBands.push({ x: bx, y: 2.32, z: shopOutZ(ctx, 0.95) });
  }
  addInstancedGoods(ctx, ropeGeo, mats.woodDark, ropes);
  addInstancedGoods(ctx, buoyGeo, mats.goods, buoys);
  addInstancedGoods(ctx, buoyBandGeo, mats.white, buoyBands);

  const boardTex = makeShopBoardTexture('UMPAN SEGAR', ['Cacing · Pelet', 'Joran & Aksesoris'], {
    bg: '#075985',
    bgBottom: '#082f49',
    ink: '#e0f2fe',
    accent: '#7dd3fc',
  });
  buildPromoBoard(ctx, -0.55, 0.82, boardTex, 0x075985);
}

export function buildFurnitureShopfront(ctx: MarketShopContext): void {
  const mats = ctx.mats;
  const gy = ctx.groundY;
  const woodFrame = makeShopColorMaterial(0x7c2d12, 0.74);
  const fabric = makeShopColorMaterial(0x0f766e, 0.82);
  const fabricLight = makeShopColorMaterial(0xfef3c7, 0.86);
  const backMat = makeShopColorMaterial(0x4a3020, 0.86);
  addFrontSkirt(ctx, woodFrame);
  for (const side of [-1, 1] as const) {
    addShopBox(ctx, 0.14, 2.5, 0.06, side * 3.52, 1.27, shopOutZ(ctx, 0.03), mats.woodDark, false, true);
  }
  buildShopAwning(ctx, {
    y: 2.6,
    depth: 1.35,
    kind: 'solid',
    colorA: 0x9a3412,
    colorB: 0xfef3c7,
    frameMat: mats.woodDark,
  });

  // Etalase showroom mebel: sofa, meja kopi, lampu lantai, & pigura.
  buildDisplayBay(ctx, {
    x: 1.1,
    width: 3.4,
    sillY: 0.72,
    height: 1.5,
    frameMat: mats.woodDark,
    backMat,
    shelfYs: [1.92],
    mullions: 2,
  });
  addShopBox(ctx, 1.3, 0.22, 0.16, 0.55, 0.92, shopOutZ(ctx, 0.14), fabric, false, true);
  addShopBox(ctx, 1.3, 0.5, 0.08, 0.55, 1.17, shopOutZ(ctx, 0.1), fabric, false, true);
  for (const side of [-1, 1] as const) {
    addShopBox(ctx, 0.14, 0.34, 0.16, 0.55 + side * 0.72, 1.04, shopOutZ(ctx, 0.14), fabric, false, true);
  }
  addShopBox(ctx, 0.45, 0.12, 0.08, 0.2, 1.02, shopOutZ(ctx, 0.17), fabricLight, false, false);
  addShopBox(ctx, 0.45, 0.12, 0.08, 0.9, 1.02, shopOutZ(ctx, 0.17), fabricLight, false, false);
  addShopBox(ctx, 0.62, 0.05, 0.14, 1.74, 0.98, shopOutZ(ctx, 0.14), mats.woodLight, false, true);
  for (const lx of [1.49, 1.99]) {
    for (const lo of [0.09, 0.19]) {
      addShopBox(ctx, 0.05, 0.3, 0.05, lx, 0.8, shopOutZ(ctx, lo), mats.woodDark, false, false);
    }
  }
  addShopCylinder(ctx, 0.04, 0.055, 0.18, 8, 1.74, 1.1, shopOutZ(ctx, 0.14), mats.terracotta, 0, 0);
  addShopSphere(ctx, 0.06, 1.74, 1.23, shopOutZ(ctx, 0.14), mats.leaf);
  addShopCylinder(ctx, 0.03, 0.035, 0.9, 6, 2.55, 1.26, shopOutZ(ctx, 0.14), mats.darkMetal, 0, 0);
  addShopCylinder(ctx, 0.05, 0.08, 0.22, 10, 2.55, 1.74, shopOutZ(ctx, 0.14), mats.warmGlow, 0, 0);
  addShopCylinder(ctx, 0.08, 0.08, 0.03, 10, 2.55, 0.8, shopOutZ(ctx, 0.14), mats.darkMetal, 0, 0);
  for (const fx of [1.0, 1.55] as const) {
    addShopBox(ctx, 0.42, 0.26, 0.02, fx, 1.62, shopOutZ(ctx, 0.08), mats.chrome, false, false);
    addShopBox(ctx, 0.34, 0.18, 0.02, fx, 1.62, shopOutZ(ctx, 0.085), fabricLight, false, false);
  }

  buildShopDoor(ctx, {
    x: -2.0,
    width: 1.15,
    frameMat: woodFrame,
    panelMat: mats.wood,
    handleSide: 1,
  });
  buildWallLamp(ctx, -3.15, 2.24);
  buildDrainPipe(ctx, 3.45, 3.25);

  // Tempat tidur display di depan etalase.
  for (const lx of [-0.22, 1.38]) {
    for (const lo of [0.39, 0.85]) {
      addShopBox(ctx, 0.06, 0.18, 0.06, lx, gy + 0.09, shopOutZ(ctx, lo), mats.woodDark, false, true);
    }
  }
  addShopBox(ctx, 1.8, 0.16, 0.62, 0.58, gy + 0.26, shopOutZ(ctx, 0.62), mats.woodDark, false, true);
  addShopBox(ctx, 1.7, 0.22, 0.56, 0.58, gy + 0.43, shopOutZ(ctx, 0.62), mats.white, false, true);
  addShopBox(ctx, 0.42, 0.12, 0.36, 0.03, gy + 0.56, shopOutZ(ctx, 0.62), fabricLight, false, true);
  addShopBox(ctx, 0.85, 0.035, 0.57, 1.0, gy + 0.55, shopOutZ(ctx, 0.62), fabric, false, true);
  addPriceTag(ctx, 0.9, gy + 0.48, 0.95);

  // Lemari pakaian di sisi kanan + harga.
  addShopBox(ctx, 0.82, 1.44, 0.48, 3.08, gy + 0.79, shopOutZ(ctx, 0.62), mats.wood, false, true);
  for (const lx of [2.73, 3.43]) {
    addShopBox(ctx, 0.06, 0.14, 0.06, lx, gy + 0.07, shopOutZ(ctx, 0.62), mats.woodDark, false, true);
  }
  addShopBox(ctx, 0.38, 1.28, 0.05, 2.86, gy + 0.8, shopOutZ(ctx, 0.87), mats.woodLight, false, true);
  addShopBox(ctx, 0.38, 1.28, 0.05, 3.3, gy + 0.8, shopOutZ(ctx, 0.87), mats.woodLight, false, true);
  addShopBox(ctx, 0.04, 0.22, 0.04, 3.03, gy + 0.82, shopOutZ(ctx, 0.9), mats.chrome, false, false);
  addShopBox(ctx, 0.04, 0.22, 0.04, 3.13, gy + 0.82, shopOutZ(ctx, 0.9), mats.chrome, false, false);
  addShopBox(ctx, 0.9, 0.07, 0.54, 3.08, gy + 1.55, shopOutZ(ctx, 0.62), mats.woodDark, false, true);
  addPriceTag(ctx, 3.08, gy + 1.0, 0.93);

  // Meja makan + kursi di kiri pintu.
  addShopBox(ctx, 0.82, 0.07, 0.46, -3.05, gy + 0.72, shopOutZ(ctx, 0.62), mats.wood, false, true);
  for (const lx of [-3.39, -2.71]) {
    for (const lo of [0.43, 0.81]) {
      addShopBox(ctx, 0.06, 0.7, 0.06, lx, gy + 0.35, shopOutZ(ctx, lo), mats.woodDark, false, true);
    }
  }
  addShopBox(ctx, 0.12, 0.02, 0.47, -3.05, gy + 0.76, shopOutZ(ctx, 0.62), fabricLight, false, false);
  addShopCylinder(ctx, 0.05, 0.07, 0.18, 8, -3.05, gy + 0.84, shopOutZ(ctx, 0.62), mats.terracotta, 0, 0);
  addShopSphere(ctx, 0.09, -3.05, gy + 0.98, shopOutZ(ctx, 0.62), mats.leaf);
  addPriceTag(ctx, -2.8, gy + 0.76, 0.88);

  // Kursi & bangku kecil di sela pintu dan etalase.
  addShopBox(ctx, 0.46, 0.08, 0.42, -1.03, gy + 0.46, shopOutZ(ctx, 0.56), mats.wood, false, true);
  addShopBox(ctx, 0.46, 0.52, 0.07, -1.03, gy + 0.78, shopOutZ(ctx, 0.36), mats.wood, false, true);
  for (const cx of [-1.21, -0.85]) {
    for (const co of [0.38, 0.74]) {
      addShopBox(ctx, 0.05, 0.44, 0.05, cx, gy + 0.22, shopOutZ(ctx, co), mats.woodDark, false, true);
    }
  }
  addShopBox(ctx, 0.42, 0.28, 0.4, 2.32, gy + 0.32, shopOutZ(ctx, 0.62), fabric, false, true);
  for (const ox of [2.16, 2.48]) {
    for (const oo of [0.48, 0.76]) {
      addShopBox(ctx, 0.05, 0.18, 0.05, ox, gy + 0.09, shopOutZ(ctx, oo), mats.woodDark, false, true);
    }
  }
}

export function buildElectronicsShopfront(ctx: MarketShopContext): void {
  const mats = ctx.mats;
  const gy = ctx.groundY;
  const teal = makeShopColorMaterial(0x0f766e, 0.68);
  const cyan = makeShopColorMaterial(0x22d3ee, 0.45, 0.2);
  const backMat = makeShopColorMaterial(0x0b1420, 0.86);
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.6,
    roughness: 0.2,
  });
  ctx.registerGlow(screenMat);
  addFrontSkirt(ctx, teal);
  buildShopAwning(ctx, {
    y: 2.6,
    depth: 1.35,
    kind: 'metal',
    colorA: 0x22d3ee,
    frameMat: mats.darkMetal,
  });

  // Etalase elektronik: dinding TV menyala & rak gadget.
  buildDisplayBay(ctx, {
    x: 1.15,
    width: 3.45,
    sillY: 0.8,
    height: 1.42,
    frameMat: teal,
    backMat,
    glassMat: mats.glassBlue,
    shelfYs: [1.16],
    mullions: 2,
  });
  const tvSpecs: readonly (readonly [number, number, number, number])[] = [
    [0.85, 1.66, 0.98, 0.56],
    [1.86, 1.55, 0.62, 0.4],
    [2.5, 1.52, 0.5, 0.34],
  ];
  for (const [tx, ty, tw, th] of tvSpecs) {
    addShopBox(ctx, tw + 0.08, th + 0.08, 0.07, tx, ty, shopOutZ(ctx, 0.1), mats.black, false, false);
    addShopBox(ctx, tw, th, 0.04, tx, ty, shopOutZ(ctx, 0.13), screenMat, false, false);
  }
  for (const sx of [-0.25, 0.1] as const) {
    addShopBox(ctx, 0.22, 0.3, 0.13, sx, 1.33, shopOutZ(ctx, 0.125), mats.black, false, false);
    addShopSphere(ctx, 0.05, sx, 1.28, shopOutZ(ctx, 0.2), mats.metal, 1, 1, 0.35);
  }
  addShopCylinder(ctx, 0.08, 0.08, 0.2, 10, 0.95, 1.31, shopOutZ(ctx, 0.14), mats.white, 0, 0);
  addShopCylinder(ctx, 0.07, 0.07, 0.04, 10, 0.95, 1.43, shopOutZ(ctx, 0.14), mats.darkMetal, 0, 0);
  const gadgetGeo = new THREE.BoxGeometry(0.24, 0.18, 0.14);
  const gadgetColors = [0x334155, 0xf8fafc, 0x0ea5e9, 0x22c55e];
  const gadgets: InstancedGoodItem[] = [];
  for (let i = 0; i < 4; i++) {
    gadgets.push({
      x: 1.6 + i * 0.3,
      y: 1.29,
      z: shopOutZ(ctx, 0.14),
      color: gadgetColors[i],
    });
  }
  addInstancedGoods(ctx, gadgetGeo, mats.goods, gadgets);

  buildShopDoor(ctx, {
    x: -2.0,
    width: 1.15,
    frameMat: teal,
    panelMat: mats.darkMetal,
    glassMat: mats.glassBlue,
    glassInset: true,
    handleSide: 1,
  });
  buildWallLamp(ctx, -2.95, 2.24);
  buildDrainPipe(ctx, 3.45, 3.25);

  // AC dinding lantai atas + antena atap.
  addShopBox(ctx, 0.82, 0.5, 0.28, 2.3, 4.25, 1.98, mats.white, false, true);
  addShopCylinder(ctx, 0.17, 0.17, 0.05, 12, 2.1, 4.25, 2.13, mats.darkMetal, Math.PI / 2, 0);
  for (const bx of [1.98, 2.62]) {
    addShopBox(ctx, 0.06, 0.14, 0.34, bx, 3.94, 1.98, mats.darkMetal, false, false);
  }
  addShopBox(ctx, 0.06, 0.7, 0.06, 2.66, 3.76, 1.92, mats.pipe, false, false);
  addShopCylinder(ctx, 0.025, 0.025, 1.15, 6, 2.4, 6.1, 0.6, mats.darkMetal, 0, 0);
  addShopBox(ctx, 0.72, 0.03, 0.03, 2.4, 6.42, 0.6, mats.darkMetal, false, false);
  addShopBox(ctx, 0.54, 0.03, 0.03, 2.4, 6.55, 0.6, mats.darkMetal, false, false);

  // AC outdoor di kiri pintu + TV display + kipas berdiri + kardus + papan promo.
  addShopBox(ctx, 0.82, 0.6, 0.34, -3.05, gy + 0.4, shopOutZ(ctx, 0.6), mats.white, false, true);
  for (const fx of [-3.34, -2.76]) {
    addShopBox(ctx, 0.1, 0.1, 0.36, fx, gy + 0.05, shopOutZ(ctx, 0.6), mats.darkMetal, false, false);
  }
  addShopCylinder(ctx, 0.17, 0.17, 0.05, 12, -3.22, gy + 0.42, shopOutZ(ctx, 0.79), mats.darkMetal, Math.PI / 2, 0);
  addShopBox(ctx, 0.34, 0.05, 0.02, -2.9, gy + 0.62, shopOutZ(ctx, 0.785), cyan, false, false);
  addShopBox(ctx, 0.07, 0.5, 0.07, -2.62, gy + 0.35, shopOutZ(ctx, 0.46), mats.pipe, false, false);
  addShopBox(ctx, 1.4, 0.4, 0.44, 0.55, gy + 0.2, shopOutZ(ctx, 0.6), mats.black, false, true);
  addShopBox(ctx, 1.25, 0.7, 0.07, 0.55, gy + 0.75, shopOutZ(ctx, 0.6), mats.black, false, true);
  addShopBox(ctx, 1.12, 0.58, 0.03, 0.55, gy + 0.75, shopOutZ(ctx, 0.64), screenMat, false, false);
  addShopBox(ctx, 0.8, 0.06, 0.12, 0.55, gy + 0.47, shopOutZ(ctx, 0.78), mats.darkMetal, false, false);
  addPriceTag(ctx, 1.0, gy + 0.46, 0.86);
  addShopCylinder(ctx, 0.22, 0.24, 0.05, 12, 3.2, gy + 0.03, shopOutZ(ctx, 0.62), mats.darkMetal, 0, 0);
  addShopCylinder(ctx, 0.028, 0.028, 0.95, 8, 3.2, gy + 0.5, shopOutZ(ctx, 0.62), mats.white, 0, 0);
  addShopCylinder(ctx, 0.17, 0.17, 0.06, 12, 3.2, gy + 1.1, shopOutZ(ctx, 0.62), mats.darkMetal, Math.PI / 2, 0);
  addShopTorus(ctx, 0.24, 0.025, 3.2, gy + 1.1, shopOutZ(ctx, 0.67), mats.white, 0, 0, 0);
  addShopSphere(ctx, 0.06, 3.2, gy + 1.1, shopOutZ(ctx, 0.67), mats.white);
  addShopBox(ctx, 0.34, 0.32, 0.34, -0.72, gy + 0.16, shopOutZ(ctx, 0.62), mats.cardboard, false, true);
  addShopBox(ctx, 0.3, 0.26, 0.3, -0.72, gy + 0.45, shopOutZ(ctx, 0.62), mats.cardboard, false, true);
  addShopBox(ctx, 0.06, 0.64, 0.02, -0.72, gy + 0.3, shopOutZ(ctx, 0.94), cyan, false, false);

  const boardTex = makeShopBoardTexture('SERVIS ELEKTRONIK', ['Pasang & Perbaikan', 'Garansi Toko'], {
    bg: '#0f172a',
    bgBottom: '#020617',
    ink: '#e2e8f0',
    accent: '#22d3ee',
  });
  buildPromoBoard(ctx, 2.35, 0.85, boardTex, 0x0f766e);
}
