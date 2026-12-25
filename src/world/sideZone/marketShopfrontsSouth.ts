// Fasad & etalase 3 ruko sisi seberang Pasar RT 04 (menghadap -Z):
// Toko Sanitasi, Toko Cat/Dekor/Material, & Pet Shop.
// Masing-masing dibuat sesuai barang dagangannya: kelongsong keramik & display
// kamar mandi, rak kaleng cat & bahan bangunan, serta kandang hewan & akuarium.

import * as THREE from 'three';
import { makeCanvasTexture } from '../kosUtils';
import { makeBrickTexture, makeWarmFloorTexture } from '../stylized';
import {
  addInstancedGoods,
  addPriceTag,
  addShopBox,
  addShopCylinder,
  addShopSphere,
  buildDisplayBay,
  buildDrainPipe,
  buildPromoBoard,
  buildShopApron,
  buildShopAwning,
  buildShopDoor,
  buildWallLamp,
  makeShopBoardTexture,
  makeShopColorMaterial,
  shopOutZ,
  type InstancedGoodItem,
  type MarketShopContext,
} from './marketShopfrontKit';

/** Lis/tembok bawah ruko sisi seberang (tipis menempel dinding). */
function addSouthSkirt(ctx: MarketShopContext, mat: THREE.Material, height = 0.34): void {
  addShopBox(
    ctx,
    ctx.width - 0.1,
    height,
    0.045,
    0,
    ctx.groundY + height / 2 - 0.02,
    shopOutZ(ctx, 0.022),
    mat,
    false,
    true
  );
}

/** Tiga botol/stoples kecil di rak etalase (instanced, satu warna per item). */
function addShelfBottles(
  ctx: MarketShopContext,
  xs: readonly number[],
  y: number,
  colors: readonly number[]
): void {
  const items: InstancedGoodItem[] = [];
  for (let i = 0; i < xs.length; i++) {
    items.push({ x: xs[i], y: y + 0.12, z: shopOutZ(ctx, 0.14), color: colors[i % colors.length] });
  }
  addInstancedGoods(ctx, new THREE.CylinderGeometry(0.07, 0.075, 0.24, 8), ctx.mats.goods, items);
}

export function buildSanitationShopfront(ctx: MarketShopContext): void {
  const mats = ctx.mats;
  const gy = ctx.groundY;
  const teal = makeShopColorMaterial(0x0f766e, 0.68);
  const tealLight = makeShopColorMaterial(0x0d9488, 0.6);
  const backMat = makeShopColorMaterial(0x0f3d3a, 0.86);
  const tileMat = new THREE.MeshStandardMaterial({
    map: makeWarmFloorTexture('#e6f6f4', '#d3ecea', '#9fc9c6', 18, 2),
    roughness: 0.62,
  });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xbfe3ff, roughness: 0.08, metalness: 0.6 });
  buildShopApron(ctx);
  addSouthSkirt(ctx, tileMat, 0.84);
  buildShopAwning(ctx, {
    y: 2.62,
    depth: 1.3,
    kind: 'solid',
    colorA: 0x0d9488,
    colorB: 0xf0fdfa,
    frameMat: mats.darkMetal,
  });

  // Dua etalase keramik kiri-kanan dengan pintu kaca di tengah.
  buildDisplayBay(ctx, {
    x: -2.55,
    width: 2.4,
    sillY: 0.86,
    height: 1.32,
    frameMat: teal,
    backMat,
    glassMat: mats.glassBlue,
    shelfYs: [1.3],
    mullions: 1,
  });
  buildDisplayBay(ctx, {
    x: 2.55,
    width: 2.4,
    sillY: 0.86,
    height: 1.32,
    frameMat: teal,
    backMat,
    glassMat: mats.glassBlue,
    mullions: 1,
  });
  // Etalase kiri: cermin, handuk warna, & botol sabun.
  addShopBox(ctx, 0.72, 0.82, 0.02, -2.75, 1.74, shopOutZ(ctx, 0.08), mats.chrome, false, false);
  addShopBox(ctx, 0.62, 0.72, 0.02, -2.75, 1.74, shopOutZ(ctx, 0.085), mirrorMat, false, false);
  const towelColors = [0x0d9488, 0xf8fafc, 0x0ea5e9];
  const towelItems: InstancedGoodItem[] = [];
  for (let i = 0; i < 3; i++) {
    towelItems.push({
      x: -3.25 + i * 0.42,
      y: 1.39,
      z: shopOutZ(ctx, 0.14),
      color: towelColors[i],
    });
  }
  addInstancedGoods(ctx, new THREE.BoxGeometry(0.34, 0.14, 0.16), mats.goods, towelItems);
  addShelfBottles(ctx, [-2.35, -2.15, -1.95], 0.93, [0x38bdf8, 0xf8fafc, 0x14b8a6]);

  // Etalase kanan: panel shower, pemanas air, & sekat kaca.
  addShopCylinder(ctx, 0.03, 0.03, 1.32, 8, 2.25, 1.58, shopOutZ(ctx, 0.12), mats.chrome, 0, 0);
  addShopBox(ctx, 0.22, 0.04, 0.04, 2.15, 2.02, shopOutZ(ctx, 0.12), mats.chrome, false, false);
  addShopCylinder(ctx, 0.08, 0.05, 0.07, 10, 2.03, 1.98, shopOutZ(ctx, 0.13), mats.chrome, 0, 0);
  addShopBox(ctx, 0.1, 0.12, 0.1, 2.25, 1.24, shopOutZ(ctx, 0.14), mats.chrome, false, true);
  addShopBox(ctx, 0.035, 1.28, 0.15, 2.7, 1.58, shopOutZ(ctx, 0.14), mats.glassBlue, false, false);
  addShopBox(ctx, 0.34, 0.44, 0.16, 3.12, 1.72, shopOutZ(ctx, 0.14), mats.white, false, true);
  addShopBox(ctx, 0.08, 0.05, 0.012, 3.12, 1.84, shopOutZ(ctx, 0.215), makeShopColorMaterial(0xef4444, 0.5), false, false);

  buildShopDoor(ctx, {
    x: 0,
    width: 1.4,
    height: 2.2,
    frameMat: teal,
    panelMat: mats.white,
    glassMat: mats.glassBlue,
    glassInset: true,
    handleSide: 1,
  });
  buildWallLamp(ctx, -1.035, 2.34);
  buildWallLamp(ctx, 1.035, 2.34);
  buildDrainPipe(ctx, -3.98, 4.35);

  // Kloset display di kiri + tumpukan ubin.
  addShopCylinder(ctx, 0.28, 0.2, 0.42, 12, -3.05, gy + 0.21, shopOutZ(ctx, 0.62), mats.white, 0, 0);
  addShopCylinder(ctx, 0.3, 0.3, 0.05, 12, -3.05, gy + 0.45, shopOutZ(ctx, 0.62), mats.white, 0, 0);
  addShopBox(ctx, 0.5, 0.5, 0.18, -3.05, gy + 0.75, shopOutZ(ctx, 0.42), mats.white, false, true);
  addShopCylinder(ctx, 0.06, 0.06, 0.03, 10, -3.05, gy + 1.01, shopOutZ(ctx, 0.42), mats.chrome, 0, 0);
  addPriceTag(ctx, -3.05, gy + 0.78, 0.55);
  for (let i = 0; i < 5; i++) {
    const slabMat = makeShopColorMaterial(
      [0xf8fafc, 0xe6f6f4, 0xd3ecea, 0x99f6e4, 0x0d9488][i],
      0.55
    );
    addShopBox(ctx, 0.58, 0.05, 0.5, -1.95, gy + 0.03 + i * 0.052, shopOutZ(ctx, 0.62), slabMat, false, true);
  }
  // Wastafel pajangan di depan dinding kiri-tengah.
  addShopBox(ctx, 0.24, 0.62, 0.24, -1.0, gy + 0.31, shopOutZ(ctx, 0.62), mats.white, false, true);
  addShopBox(ctx, 0.66, 0.14, 0.42, -1.0, gy + 0.69, shopOutZ(ctx, 0.62), mats.white, false, true);
  addShopCylinder(ctx, 0.022, 0.022, 0.18, 8, -1.0, gy + 0.85, shopOutZ(ctx, 0.5), mats.chrome, 0, 0);
  addShopBox(ctx, 0.04, 0.04, 0.14, -1.0, gy + 0.92, shopOutZ(ctx, 0.57), mats.chrome, false, false);
  // Tandon air & shower display di kanan.
  addShopBox(ctx, 0.74, 0.16, 0.74, 1.5, gy + 0.08, shopOutZ(ctx, 0.62), mats.stone, false, true);
  addShopCylinder(ctx, 0.32, 0.34, 0.8, 12, 1.5, gy + 0.56, shopOutZ(ctx, 0.62), tealLight, 0, 0);
  addShopCylinder(ctx, 0.16, 0.16, 0.08, 10, 1.5, gy + 1.0, shopOutZ(ctx, 0.62), mats.white, 0, 0);
  addShopBox(ctx, 0.08, 0.08, 0.26, 1.84, gy + 0.2, shopOutZ(ctx, 0.48), mats.pipe, false, false);
  addShopBox(ctx, 0.86, 0.08, 0.72, 2.95, gy + 0.04, shopOutZ(ctx, 0.62), mats.white, false, true);
  addShopCylinder(ctx, 0.035, 0.035, 1.9, 8, 3.25, gy + 0.99, shopOutZ(ctx, 0.5), mats.chrome, 0, 0);
  addShopBox(ctx, 0.22, 0.04, 0.04, 3.15, gy + 1.9, shopOutZ(ctx, 0.5), mats.chrome, false, false);
  addShopCylinder(ctx, 0.14, 0.06, 0.07, 10, 3.03, gy + 1.86, shopOutZ(ctx, 0.5), mats.chrome, 0, 0);
  addShopBox(ctx, 0.04, 1.7, 0.62, 2.54, gy + 0.93, shopOutZ(ctx, 0.62), mats.glassBlue, false, false);

  const boardTex = makeShopBoardTexture('GARANSI PASANG', ['Kloset · Shower', 'Wastafel · Tandon'], {
    bg: '#0f766e',
    bgBottom: '#134e4a',
    ink: '#f0fdfa',
    accent: '#5eead4',
  });
  buildPromoBoard(ctx, 2.18, 0.88, boardTex, 0x0f766e);
}

export function buildDecorMaterialShopfront(ctx: MarketShopContext): void {
  const mats = ctx.mats;
  const gy = ctx.groundY;
  const amber = makeShopColorMaterial(0xb45309, 0.72);
  const backMat = makeShopColorMaterial(0x3a2415, 0.86);
  const brickMat = new THREE.MeshStandardMaterial({
    map: makeBrickTexture('#b4532a', '#9a3f1e', '#cfc3b4', 6, 1.5),
    roughness: 0.86,
  });
  buildShopApron(ctx);
  addSouthSkirt(ctx, brickMat, 0.84);
  buildShopAwning(ctx, {
    y: 2.62,
    depth: 1.25,
    kind: 'striped',
    colorA: 0xd97706,
    colorB: 0xfff7ed,
    frameMat: mats.darkMetal,
  });

  // Etalase kiri: rak kaleng cat berjajar.
  buildDisplayBay(ctx, {
    x: -2.55,
    width: 2.4,
    sillY: 0.86,
    height: 1.32,
    frameMat: amber,
    backMat,
    shelfYs: [1.28, 1.66],
    mullions: 1,
  });
  // Etalase kanan: contoh dekorasi, lampu meja, & tanaman hias.
  buildDisplayBay(ctx, {
    x: 2.55,
    width: 2.4,
    sillY: 0.86,
    height: 1.32,
    frameMat: amber,
    backMat,
    mullions: 1,
  });
  const canGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.18, 10);
  const lidGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.02, 10);
  const paintColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x22c55e, 0xf8fafc, 0x8b5cf6, 0x0ea5e9, 0xec4899];
  const shelfYs = [1.28, 1.66] as const;
  const shelfCans: InstancedGoodItem[] = [];
  const shelfLids: InstancedGoodItem[] = [];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 4; i++) {
      const cx = -3.3 + i * 0.44;
      const cy = shelfYs[row] + 0.11;
      shelfCans.push({ x: cx, y: cy, z: shopOutZ(ctx, 0.14), color: paintColors[(row * 4 + i) % paintColors.length] });
      shelfLids.push({ x: cx, y: cy + 0.1, z: shopOutZ(ctx, 0.14) });
    }
  }
  addInstancedGoods(ctx, canGeo, mats.goods, shelfCans);
  addInstancedGoods(ctx, lidGeo, mats.metal, shelfLids);
  addShelfBottles(ctx, [-2.25, -2.05, -1.85], 0.93, [0xf59e0b, 0x14b8a6, 0xf8fafc]);

  // Dekorasi etalase kanan: panel contoh warna, lampu meja, & pot tanaman.
  const panelColors = [0x14b8a6, 0xc2410c, 0xfef3c7];
  for (let i = 0; i < 3; i++) {
    addShopBox(
      ctx,
      0.46,
      0.56,
      0.02,
      1.92 + i * 0.56,
      1.72,
      shopOutZ(ctx, 0.08),
      makeShopColorMaterial(panelColors[i], 0.72),
      false,
      false
    );
  }
  addShopCylinder(ctx, 0.07, 0.08, 0.04, 10, 2.35, 0.94, shopOutZ(ctx, 0.14), mats.darkMetal, 0, 0);
  addShopCylinder(ctx, 0.025, 0.025, 0.34, 6, 2.35, 1.13, shopOutZ(ctx, 0.14), mats.darkMetal, 0, 0);
  addShopCylinder(ctx, 0.05, 0.08, 0.18, 10, 2.35, 1.39, shopOutZ(ctx, 0.14), mats.warmGlow, 0, 0);
  for (const [px, leafMat] of [
    [2.95, mats.leafRed],
    [3.42, mats.leaf],
  ] as const) {
    addShopCylinder(ctx, 0.08, 0.06, 0.22, 8, px, 1.03, shopOutZ(ctx, 0.14), mats.terracotta, 0, 0);
    addShopSphere(ctx, 0.08, px, 1.22, shopOutZ(ctx, 0.14), leafMat, 1, 1.1, 1);
  }

  buildShopDoor(ctx, {
    x: 0,
    width: 1.4,
    height: 2.2,
    frameMat: amber,
    panelMat: mats.wood,
    glassMat: mats.glass,
    glassInset: true,
    handleSide: 1,
  });
  buildWallLamp(ctx, -1.035, 2.34);
  buildWallLamp(ctx, 1.035, 2.34);
  buildDrainPipe(ctx, 3.98, 4.35);

  // Piramida kaleng cat di depan etalase kiri + ember & kuas.
  const floorCans: InstancedGoodItem[] = [];
  const floorLids: InstancedGoodItem[] = [];
  const canLayers: readonly (readonly [number, readonly number[], number])[] = [
    [gy + 0.09, [-3.4, -3.1, -2.8], 3],
    [gy + 0.27, [-3.25, -2.95], 4],
    [gy + 0.45, [-3.1], 5],
  ];
  for (const [layerY, xs, colorOffset] of canLayers) {
    for (let i = 0; i < xs.length; i++) {
      floorCans.push({
        x: xs[i],
        y: layerY,
        z: shopOutZ(ctx, 0.62),
        color: paintColors[(i + colorOffset) % paintColors.length],
      });
      floorLids.push({ x: xs[i], y: layerY + 0.1, z: shopOutZ(ctx, 0.62) });
    }
  }
  addInstancedGoods(ctx, canGeo, mats.goods, floorCans);
  addInstancedGoods(ctx, lidGeo, mats.metal, floorLids);
  addShopCylinder(ctx, 0.17, 0.14, 0.28, 10, -2.28, gy + 0.14, shopOutZ(ctx, 0.68), mats.white, 0, 0);
  addShopCylinder(ctx, 0.15, 0.15, 0.03, 10, -2.28, gy + 0.28, shopOutZ(ctx, 0.68), makeShopColorMaterial(0x2563eb, 0.4), 0, 0);
  addShopCylinder(ctx, 0.022, 0.022, 0.34, 6, -2.28, gy + 0.42, shopOutZ(ctx, 0.66), mats.woodLight, 0, 0.3);
  buildPromoBoard(ctx, 2.05, 0.88, makeShopBoardTexture('CAT READY STOCK', ['10 Warna Pilihan', 'Dekor & Material'], {
    bg: '#b45309',
    bgBottom: '#78350f',
    ink: '#fffbeb',
    accent: '#fde68a',
  }), 0xb45309);

  // Papan contoh warna (swatch) + chip warna instanced.
  addShopBox(ctx, 1.0, 1.36, 0.05, 2.85, gy + 0.78, shopOutZ(ctx, 0.62), mats.woodDark, false, true);
  addShopBox(ctx, 1.04, 0.08, 0.26, 2.85, gy + 0.04, shopOutZ(ctx, 0.66), mats.woodDark, false, true);
  const swatchColors = [
    0xef4444, 0xf59e0b, 0xfde047, 0x22c55e, 0x14b8a6, 0x3b82f6, 0x8b5cf6, 0xec4899, 0xf8fafc, 0x94a3b8, 0x78350f, 0x0f172a,
  ] as const;
  const chips: InstancedGoodItem[] = [];
  for (let i = 0; i < swatchColors.length; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    chips.push({
      x: 2.61 + col * 0.24,
      y: gy + 0.32 + row * 0.3,
      z: shopOutZ(ctx, 0.655),
      color: swatchColors[i],
    });
  }
  addInstancedGoods(ctx, new THREE.BoxGeometry(0.2, 0.2, 0.02), mats.goods, chips);

  // Tangga kayu bersandar di kanan papan swatch.
  for (const rail of [-0.2, 0.2]) {
    const r = addShopBox(ctx, 0.05, 1.85, 0.06, 3.63 + rail, gy + 0.95, shopOutZ(ctx, 0.34), mats.woodLight, false, true);
    r.rotation.x = -0.2 * ctx.facing;
  }
  for (let i = 0; i < 5; i++) {
    const ry = gy + 0.28 + i * 0.31;
    const outDist = 0.34 - Math.sin(0.2) * (ry - (gy + 0.95));
    addShopBox(ctx, 0.44, 0.05, 0.07, 3.63, ry, shopOutZ(ctx, outDist), mats.wood, false, true);
  }

  // Karung semen bertumpuk & lembaran triplek di sela pintu-etalase.
  addShopBox(ctx, 0.5, 0.2, 0.34, 1.35, gy + 0.1, shopOutZ(ctx, 0.62), mats.concrete, false, true);
  addShopBox(ctx, 0.5, 0.2, 0.34, 1.83, gy + 0.1, shopOutZ(ctx, 0.62), mats.concrete, false, true);
  addShopBox(ctx, 0.5, 0.2, 0.34, 1.59, gy + 0.31, shopOutZ(ctx, 0.62), mats.concrete, false, true);
  addShopBox(ctx, 0.36, 0.09, 0.02, 1.35, gy + 0.1, shopOutZ(ctx, 0.8), mats.paper, false, false);
  addShopBox(ctx, 0.36, 0.09, 0.02, 1.59, gy + 0.31, shopOutZ(ctx, 0.8), mats.paper, false, false);
  for (const [px, mat] of [
    [1.06, mats.woodLight],
    [1.14, mats.wood],
  ] as const) {
    const sheet = addShopBox(ctx, 0.5, 1.5, 0.045, px, gy + 0.78, shopOutZ(ctx, 0.34), mat, false, true);
    sheet.rotation.x = -0.15 * ctx.facing;
  }
  // Tanaman hias (maple merah & hijau) di ujung kiri-kanan.
  buildPottedPlantSouth(ctx, -1.05, 0.68, 0.9, mats.leafRed);
  buildPottedPlantSouth(ctx, -3.85, 0.55, 0.8, mats.leaf);
}

/** Pot tanaman versi ringkas untuk ruko seberang (tinggi mengikuti groundY). */
function buildPottedPlantSouth(
  ctx: MarketShopContext,
  x: number,
  outDist: number,
  scale: number,
  leafMat: THREE.Material
): void {
  const y0 = ctx.groundY;
  const z = shopOutZ(ctx, outDist);
  addShopCylinder(ctx, 0.2 * scale, 0.15 * scale, 0.3 * scale, 8, x, y0 + 0.15 * scale, z, ctx.mats.terracotta, 0, 0);
  addShopCylinder(ctx, 0.025 * scale, 0.04 * scale, 0.36 * scale, 6, x, y0 + 0.48 * scale, z, ctx.mats.woodDark, 0, 0);
  addShopSphere(ctx, 0.22 * scale, x, y0 + 0.78 * scale, z, leafMat, 1, 1.05, 1);
  addShopSphere(ctx, 0.15 * scale, x + 0.16 * scale, y0 + 0.66 * scale, z, leafMat);
}

export function buildPetShopfront(ctx: MarketShopContext): void {
  const mats = ctx.mats;
  const gy = ctx.groundY;
  const rose = makeShopColorMaterial(0xbe123c, 0.68);
  const backMat = makeShopColorMaterial(0x4a1d2e, 0.86);
  const catMat = makeShopColorMaterial(0xe8933f, 0.85);
  const birdMat = makeShopColorMaterial(0xfacc15, 0.7);
  buildShopApron(ctx);
  addSouthSkirt(ctx, rose);
  buildShopAwning(ctx, {
    y: 2.62,
    depth: 1.25,
    kind: 'striped',
    colorA: 0xe11d48,
    colorB: 0xfff1f2,
    frameMat: mats.darkMetal,
  });

  // Etalase kiri: rak makanan hewan kalengan.
  buildDisplayBay(ctx, {
    x: -2.55,
    width: 2.4,
    sillY: 0.86,
    height: 1.32,
    frameMat: rose,
    backMat,
    shelfYs: [1.28, 1.66],
    mullions: 1,
  });
  // Etalase kanan: akuarium ikan hias di atas meja pajangan.
  buildDisplayBay(ctx, {
    x: 2.55,
    width: 2.4,
    sillY: 0.86,
    height: 1.32,
    frameMat: rose,
    backMat,
    mullions: 1,
  });
  const petCanGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.18, 9);
  const petCanColors = [0xf97316, 0x22c55e, 0xef4444, 0x0ea5e9, 0xfacc15, 0xec4899];
  const petCans: InstancedGoodItem[] = [];
  for (let row = 0; row < 2; row++) {
    const sy = row === 0 ? 1.28 : 1.66;
    for (let i = 0; i < 4; i++) {
      petCans.push({
        x: -3.3 + i * 0.44,
        y: sy + 0.11,
        z: shopOutZ(ctx, 0.14),
        color: petCanColors[(row * 4 + i) % petCanColors.length],
      });
    }
  }
  addInstancedGoods(ctx, petCanGeo, mats.goods, petCans);

  // Akuarium dalam etalase kanan.
  addShopBox(ctx, 1.02, 0.08, 0.16, 2.55, 0.96, shopOutZ(ctx, 0.13), mats.woodDark, false, true);
  addShopBox(ctx, 0.94, 0.44, 0.14, 2.55, 1.22, shopOutZ(ctx, 0.14), mats.glassBlue, false, false);
  addShopBox(ctx, 0.86, 0.05, 0.12, 2.55, 1.02, shopOutZ(ctx, 0.14), mats.stone, false, false);
  addShopSphere(ctx, 0.075, 2.24, 1.13, shopOutZ(ctx, 0.14), mats.leaf, 1, 1.25, 1);
  addShopSphere(ctx, 0.08, 2.42, 1.2, shopOutZ(ctx, 0.14), makeShopColorMaterial(0xf59e0b, 0.45), 1.8, 0.9, 0.6);
  addShopSphere(ctx, 0.08, 2.72, 1.28, shopOutZ(ctx, 0.14), makeShopColorMaterial(0xe2e8f0, 0.45), 1.7, 0.85, 0.6);

  buildShopDoor(ctx, {
    x: 0,
    width: 1.4,
    height: 2.2,
    frameMat: rose,
    panelMat: mats.white,
    glassMat: mats.glass,
    glassInset: true,
    handleSide: 1,
  });
  buildWallLamp(ctx, -1.035, 2.34);
  buildWallLamp(ctx, 1.035, 2.34);
  buildDrainPipe(ctx, -3.98, 4.35);

  // Kandang kucing tidur di kiri etalase.
  addShopBox(ctx, 0.92, 0.09, 0.66, -3.05, gy + 0.045, shopOutZ(ctx, 0.62), mats.darkMetal, false, true);
  addShopBox(ctx, 0.92, 0.06, 0.66, -3.05, gy + 0.86, shopOutZ(ctx, 0.62), mats.darkMetal, false, true);
  for (const bx of [-3.44, -2.66]) {
    for (const bo of [0.36, 0.88]) {
      addShopBox(ctx, 0.055, 0.78, 0.055, bx, gy + 0.45, shopOutZ(ctx, bo), mats.metal, false, false);
    }
  }
  const cageBars: InstancedGoodItem[] = [];
  for (let i = 0; i < 5; i++) {
    const bx = -3.32 + i * 0.14;
    cageBars.push({ x: bx, y: gy + 0.45, z: shopOutZ(ctx, 0.88), scaleY: 1 });
  }
  for (let i = 0; i < 5; i++) {
    const bo = 0.42 + i * 0.1;
    cageBars.push({ x: -3.44, y: gy + 0.45, z: shopOutZ(ctx, bo) });
    cageBars.push({ x: -2.66, y: gy + 0.45, z: shopOutZ(ctx, bo) });
  }
  addInstancedGoods(ctx, new THREE.BoxGeometry(0.022, 0.72, 0.022), mats.metal, cageBars);
  addShopBox(ctx, 0.5, 0.07, 0.36, -3.05, gy + 0.12, shopOutZ(ctx, 0.62), makeShopColorMaterial(0xfca5a5, 0.88), false, true);
  addShopSphere(ctx, 0.14, -3.0, gy + 0.25, shopOutZ(ctx, 0.62), catMat, 1.5, 0.8, 0.95);
  addShopSphere(ctx, 0.1, -3.2, gy + 0.27, shopOutZ(ctx, 0.66), catMat);
  addShopCylinder(ctx, 0, 0.045, 0.1, 5, -3.25, gy + 0.37, shopOutZ(ctx, 0.66), catMat, 0, 0.25);
  addShopCylinder(ctx, 0, 0.045, 0.1, 5, -3.15, gy + 0.37, shopOutZ(ctx, 0.66), catMat, 0, -0.25);

  // Akuarium display di atas meja kayu (kiri).
  addShopBox(ctx, 0.9, 0.46, 0.44, -2.05, gy + 0.23, shopOutZ(ctx, 0.62), mats.wood, false, true);
  addShopBox(ctx, 0.84, 0.42, 0.4, -2.05, gy + 0.69, shopOutZ(ctx, 0.62), mats.glassBlue, false, false);
  addShopBox(ctx, 0.76, 0.05, 0.32, -2.05, gy + 0.5, shopOutZ(ctx, 0.62), mats.stone, false, false);
  addShopSphere(ctx, 0.09, -2.32, gy + 0.62, shopOutZ(ctx, 0.62), mats.leaf, 1, 1.3, 1);
  addShopSphere(ctx, 0.08, -2.2, gy + 0.72, shopOutZ(ctx, 0.62), makeShopColorMaterial(0xf59e0b, 0.45), 1.8, 0.9, 0.6);
  addShopSphere(ctx, 0.08, -1.84, gy + 0.76, shopOutZ(ctx, 0.62), makeShopColorMaterial(0xe2e8f0, 0.45), 1.7, 0.85, 0.6);

  // Kandang burung gantung di dinding kiri pintu.
  addShopBox(ctx, 0.05, 0.05, 0.4, -1.035, 2.26, shopOutZ(ctx, 0.2), mats.darkMetal, false, false);
  addShopCylinder(ctx, 0.012, 0.012, 0.2, 5, -1.035, 2.12, shopOutZ(ctx, 0.38), mats.darkMetal, 0, 0);
  addShopCylinder(ctx, 0.17, 0.15, 0.04, 10, -1.035, 1.86, shopOutZ(ctx, 0.38), mats.woodDark, 0, 0);
  addShopCylinder(ctx, 0.16, 0.16, 0.04, 10, -1.035, 2.03, shopOutZ(ctx, 0.38), mats.woodDark, 0, 0);
  addShopCylinder(ctx, 0.03, 0.16, 0.1, 10, -1.035, 2.1, shopOutZ(ctx, 0.38), mats.woodDark, 0, 0);
  const birdBars: InstancedGoodItem[] = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    birdBars.push({
      x: -1.035 + Math.cos(ang) * 0.14,
      y: 1.945,
      z: shopOutZ(ctx, 0.38) + Math.sin(ang) * 0.14,
    });
  }
  addInstancedGoods(ctx, new THREE.BoxGeometry(0.018, 0.19, 0.018), mats.metal, birdBars);
  addShopBox(ctx, 0.22, 0.02, 0.02, -1.035, 1.94, shopOutZ(ctx, 0.38), mats.woodLight, false, false);
  addShopSphere(ctx, 0.055, -1.0, 1.97, shopOutZ(ctx, 0.38), birdMat);
  addShopCylinder(ctx, 0, 0.022, 0.06, 5, -0.95, 1.98, shopOutZ(ctx, 0.38), makeShopColorMaterial(0xf97316, 0.6), 0, -Math.PI / 2);

  // Karung pakan, mangkuk makan-minum, & tiang cakar di kanan pintu.
  const bagSpecs: readonly (readonly [number, number])[] = [
    [0.6, 0x22c55e],
    [0.6, 0xf97316],
    [0.6, 0xbe123c],
  ];
  for (let i = 0; i < 3; i++) {
    const bx = 1.28 + (i % 2) * 0.46;
    const by = gy + 0.28 + Math.floor(i / 2) * 0.52;
    addShopBox(ctx, 0.44, 0.5, 0.26, bx, by, shopOutZ(ctx, bagSpecs[i][0]), makeShopColorMaterial(bagSpecs[i][1], 0.82), false, true);
    addShopBox(ctx, 0.32, 0.13, 0.02, bx, by + 0.05, shopOutZ(ctx, bagSpecs[i][0] + 0.14), mats.paper, false, false);
  }
  addShopCylinder(ctx, 0.17, 0.14, 0.12, 10, 2.15, gy + 0.06, shopOutZ(ctx, 0.68), makeShopColorMaterial(0x0ea5e9, 0.55), 0, 0);
  addShopCylinder(ctx, 0.13, 0.13, 0.03, 10, 2.15, gy + 0.12, shopOutZ(ctx, 0.68), makeShopColorMaterial(0x92400e, 0.85), 0, 0);
  addShopCylinder(ctx, 0.17, 0.14, 0.12, 10, 2.55, gy + 0.06, shopOutZ(ctx, 0.68), makeShopColorMaterial(0xef4444, 0.55), 0, 0);
  addShopCylinder(ctx, 0.13, 0.13, 0.03, 10, 2.55, gy + 0.12, shopOutZ(ctx, 0.68), mats.water, 0, 0);
  addShopBox(ctx, 0.55, 0.08, 0.5, 3.05, gy + 0.04, shopOutZ(ctx, 0.62), mats.woodDark, false, true);
  addShopCylinder(ctx, 0.075, 0.085, 0.74, 8, 3.05, gy + 0.45, shopOutZ(ctx, 0.62), makeShopColorMaterial(0xd6c2a1, 0.9), 0, 0);
  addShopBox(ctx, 0.42, 0.06, 0.36, 3.05, gy + 0.85, shopOutZ(ctx, 0.62), mats.woodLight, false, true);
  addShopCylinder(ctx, 0.01, 0.01, 0.2, 4, 3.2, gy + 0.72, shopOutZ(ctx, 0.58), mats.black, 0, 0);
  addShopSphere(ctx, 0.065, 3.2, gy + 0.58, shopOutZ(ctx, 0.58), makeShopColorMaterial(0xec4899, 0.7));

  // Papan paw print bersandar di ujung kanan.
  const pawTex = makeCanvasTexture(128, 128, (ctx2, w, h) => {
    ctx2.fillStyle = '#fef3c7';
    ctx2.fillRect(0, 0, w, h);
    ctx2.fillStyle = '#78350f';
    ctx2.beginPath();
    ctx2.ellipse(w / 2, h * 0.66, w * 0.23, h * 0.19, 0, 0, Math.PI * 2);
    ctx2.fill();
    for (const [tx, ty] of [
      [0.26, 0.42],
      [0.42, 0.25],
      [0.6, 0.25],
      [0.76, 0.42],
    ] as const) {
      ctx2.beginPath();
      ctx2.ellipse(w * tx, h * ty, w * 0.1, h * 0.12, 0, 0, Math.PI * 2);
      ctx2.fill();
    }
  });
  const pawMat = new THREE.MeshStandardMaterial({ map: pawTex, roughness: 0.62 });
  addShopBox(ctx, 0.64, 0.78, 0.05, 3.68, gy + 0.45, shopOutZ(ctx, 0.38), mats.woodDark, false, true);
  addShopBox(ctx, 0.54, 0.66, 0.02, 3.68, gy + 0.45, shopOutZ(ctx, 0.405), pawMat, false, false);
  addShopBox(ctx, 0.7, 0.06, 0.24, 3.68, gy + 0.03, shopOutZ(ctx, 0.4), mats.woodDark, false, true);
}
