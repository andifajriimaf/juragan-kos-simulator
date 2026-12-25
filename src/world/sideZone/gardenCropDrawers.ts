// Bentuk tanaman realistis per jenis bibit Kebun KosKita untuk 3 tahap tumbuh:
// - kangkung : rumpun batang berongga + daun lanset menjuntai
// - cabai    : semak bercabang + daun kecil + cabai merah menggantung
// - tomat    : sulur bertiang bambu + buah bulat merah/oranye & bunga kuning
// - jagung   : batang tinggi + daun panjang melengkung + tongkol & malai
// - sawi     : roset daun lebar bertangkai pucat (pakcoy/bayam)
// - wortel   : akar oranye/lobak putih mengintip + daun rimbun halus
// Semua koordinat lokal relatif terhadap pusat petak tanaman (tanah y = baseY).

import type {
  CropPartMerger,
  CropTemplates,
  GardenCropVisualStage,
} from './gardenCropGeometry.ts';

export type GardenCropPlantDrawer = (
  stage: GardenCropVisualStage,
  merger: CropPartMerger,
  templates: CropTemplates,
  baseX: number,
  baseY: number,
  baseZ: number,
  plantIndex: number,
  variation: number
) => void;

const STEM_PALE = 0x9fbf62;
const STEM_GREEN = 0x568c3c;
const STEM_DARK = 0x3f742f;
const STEM_WOOD = 0x7a6547;
const PALE_STEM = 0xcfe3a3;
const LEAF_DARK = 0x2e6b35;
const LEAF_MID = 0x3f8c3e;
const LEAF_LIGHT = 0x5da64b;
const LEAF_FRESH = 0x76b852;
const FLOWER_CREAM = 0xf7f3c6;
const FLOWER_YELLOW = 0xf4d35e;
const CHILI_RED = 0xd62828;
const CHILI_ORANGE = 0xeb6a2a;
const TOMATO_RED = 0xe23b3b;
const TOMATO_ORANGE = 0xf08a3c;
const CORN_YELLOW = 0xf2c14e;
const CORN_TASSEL = 0xd9b86a;
const HUSK_GREEN = 0x9dbf63;
const CARROT_ORANGE = 0xe8721f;
const RADISH_WHITE = 0xeef2e2;
const RADISH_PINK = 0xd98bb0;
const STAKE_BAMBOO = 0xc7a56a;

function hash01(a: number, b: number): number {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function pickGreen(seed: number, light = LEAF_LIGHT, mid = LEAF_MID, dark = LEAF_DARK): number {
  const r = hash01(seed, 71);
  if (r < 0.28) return dark;
  if (r < 0.72) return mid;
  return light;
}

export const drawKangkung: GardenCropPlantDrawer = (
  stage,
  m,
  t,
  bx,
  by,
  bz,
  plantIndex,
  variation
) => {
  const young = stage === 'seedling';
  const growing = stage === 'growing';
  const stems = young ? 3 : growing ? 5 : 7;
  const stemHeight = (young ? 0.09 : growing ? 0.2 : 0.32) * (0.9 + variation * 0.2);
  const leafLen = young ? 0.11 : growing ? 0.19 : 0.27;
  const leafWid = leafLen * 0.58;
  const stemRad = young ? 0.008 : 0.013;
  const baseYaw = plantIndex * 0.83 + variation * 1.2;

  for (let s = 0; s < stems; s++) {
    const yaw = baseYaw + (s / stems) * Math.PI * 2 + hash01(s, plantIndex + 5) * 0.35;
    const lean = (young ? 0.18 : 0.34) + hash01(s, plantIndex + 11) * 0.26;
    const h = stemHeight * (0.82 + hash01(s, plantIndex + 17) * 0.32);
    const dirX = Math.sin(yaw) * Math.sin(lean);
    const dirY = Math.cos(lean);
    const dirZ = Math.cos(yaw) * Math.sin(lean);

    m.add(t.unitTaper, STEM_PALE, bx, by, bz, lean, yaw, 0, stemRad, h, stemRad);

    const topColor = pickGreen(s + plantIndex * 3, LEAF_LIGHT, LEAF_MID, LEAF_MID);
    m.add(
      t.lanceLeaf,
      topColor,
      bx + dirX * h,
      by + dirY * h,
      bz + dirZ * h,
      0.75 + variation * 0.35,
      yaw,
      0,
      leafWid,
      leafLen,
      leafLen
    );

    if (!young) {
      const midH = h * 0.55;
      const sideColor = pickGreen(s + plantIndex * 5 + 1, LEAF_LIGHT, LEAF_MID, LEAF_DARK);
      m.add(
        t.lanceLeaf,
        sideColor,
        bx + dirX * midH,
        by + dirY * midH,
        bz + dirZ * midH,
        0.85 + variation * 0.25,
        yaw + Math.PI * 0.72,
        0,
        leafWid * 0.82,
        leafLen * 0.78,
        leafLen * 0.78
      );
    }
  }
};

export const drawCabai: GardenCropPlantDrawer = (
  stage,
  m,
  t,
  bx,
  by,
  bz,
  plantIndex,
  variation
) => {
  const young = stage === 'seedling';
  const growing = stage === 'growing';
  const mainH = (young ? 0.085 : growing ? 0.26 : 0.4) * (0.92 + variation * 0.16);
  const stemRad = young ? 0.007 : 0.014;
  const baseYaw = plantIndex * 1.13 + variation * 1.5;

  m.add(t.unitTaper, STEM_WOOD, bx, by, bz, 0.04, baseYaw, 0, stemRad, mainH, stemRad);

  const leafBase = young ? 0.1 : growing ? 0.14 : 0.17;
  if (young) {
    for (let l = 0; l < 3; l++) {
      const yaw = baseYaw + (l / 3) * Math.PI * 2 + 0.4;
      m.add(
        t.smallLeaf,
        pickGreen(plantIndex + l, LEAF_LIGHT, LEAF_MID, LEAF_DARK),
        bx,
        by + 0.02,
        bz,
        0.75,
        yaw,
        0,
        0.08,
        0.11,
        0.11
      );
    }
    return;
  }

  // Pucuk daun di ujung batang utama
  const topY = by + mainH;
  const topColor = pickGreen(plantIndex + 51, LEAF_LIGHT, LEAF_MID, LEAF_DARK);
  m.add(t.smallLeaf, topColor, bx, topY, bz, 0.35, baseYaw, 0, leafBase * 0.72, leafBase * 1.02, leafBase * 1.02);
  m.add(
    t.smallLeaf,
    topColor,
    bx,
    topY,
    bz,
    0.52,
    baseYaw + Math.PI * 0.8,
    0,
    leafBase * 0.62,
    leafBase * 0.9,
    leafBase * 0.9
  );

  const branches = growing ? 2 : 4;
  for (let b = 0; b < branches; b++) {
    const yaw = baseYaw + (b / branches) * Math.PI * 2 + hash01(b, plantIndex + 9) * 0.4;
    const attachY = by + mainH * (0.34 + (b / branches) * 0.45);
    const branchLen = mainH * (0.5 + hash01(b, plantIndex + 23) * 0.16);
    const lean = 0.62 + hash01(b, plantIndex + 31) * 0.18;
    m.add(t.unitTaper, STEM_GREEN, bx, attachY, bz, lean, yaw, 0, stemRad * 0.62, branchLen, stemRad * 0.62);

    const dirX = Math.sin(yaw) * Math.sin(lean);
    const dirY = Math.cos(lean);
    const dirZ = Math.cos(yaw) * Math.sin(lean);
    const tipX = bx + dirX * branchLen;
    const tipY = attachY + dirY * branchLen;
    const tipZ = bz + dirZ * branchLen;

    const c1 = pickGreen(plantIndex + b * 3, LEAF_MID, LEAF_DARK, LEAF_DARK);
    m.add(t.smallLeaf, c1, tipX, tipY, tipZ, 0.7, yaw + 0.35, 0, leafBase * 0.72, leafBase, leafBase);
    m.add(t.smallLeaf, c1, tipX, tipY, tipZ, 0.85, yaw - 0.55, 0, leafBase * 0.66, leafBase * 0.9, leafBase * 0.9);

    const midFrac = 0.55;
    const midX = bx + dirX * branchLen * midFrac;
    const midY = attachY + dirY * branchLen * midFrac;
    const midZ = bz + dirZ * branchLen * midFrac;
    const c2 = pickGreen(plantIndex + b * 3 + 1, LEAF_MID, LEAF_DARK, LEAF_DARK);
    m.add(t.smallLeaf, c2, midX, midY, midZ, 0.9, yaw + Math.PI * 0.65, 0, leafBase * 0.62, leafBase * 0.85, leafBase * 0.85);

    if (growing) {
      if (b === 0) {
        m.add(t.tinySphere, FLOWER_CREAM, tipX, tipY + 0.015, tipZ, 0, 0, 0, 0.013, 0.011, 0.013);
      }
    } else {
      const chiliCount = b < 2 ? 2 : 1;
      for (let c = 0; c < chiliCount; c++) {
        const hangX = tipX - dirX * (0.015 + c * 0.03) + (hash01(b + c, 5) - 0.5) * 0.05;
        const hangY = tipY - 0.012 - c * 0.012;
        const hangZ = tipZ - dirZ * (0.015 + c * 0.03) + (hash01(b + c, 13) - 0.5) * 0.05;
        const chiliColor = (b + c) % 3 === 2 ? CHILI_ORANGE : CHILI_RED;
        // unitCone: pangkal lebar di y=0, ujung runcing di y=1; dibalik rx=PI agar menggantung.
        m.add(t.unitCone, chiliColor, hangX, hangY, hangZ, Math.PI + 0.12, yaw, 0, 0.019, 0.095 + c * 0.012, 0.019);
        m.add(t.tinySphere, STEM_DARK, hangX, hangY, hangZ, 0, 0, 0, 0.017, 0.012, 0.017);
      }
    }
  }
};

export const drawTomat: GardenCropPlantDrawer = (
  stage,
  m,
  t,
  bx,
  by,
  bz,
  plantIndex,
  variation
) => {
  const young = stage === 'seedling';
  const growing = stage === 'growing';
  const mainH = (young ? 0.1 : growing ? 0.42 : 0.68) * (0.94 + variation * 0.12);
  const stemRad = young ? 0.008 : 0.017;
  const baseYaw = plantIndex * 0.91 + variation * 1.4;

  if (!young) {
    const stakeH = growing ? 0.46 : 0.78;
    m.add(t.unitCylinder, STAKE_BAMBOO, bx + 0.07, by, bz - 0.03, 0.02, baseYaw, 0.02, 0.017, stakeH, 0.017);
  }

  m.add(t.unitTaper, STEM_GREEN, bx, by, bz, 0.03, baseYaw + 0.3, 0, stemRad, mainH, stemRad);

  const nodes = young ? 2 : growing ? 3 : 5;
  const leafLen = young ? 0.1 : growing ? 0.14 : 0.18;
  const leafWid = leafLen * 0.72;

  for (let n = 0; n < nodes; n++) {
    const tPos = young ? 0.5 + n * 0.35 : 0.24 + (n / nodes) * 0.7;
    const nodeY = by + mainH * Math.min(0.94, tPos);
    const dir = n % 2 === 0 ? 1 : -1;
    const yaw = baseYaw + dir * (0.9 + hash01(n, plantIndex + 7) * 0.5);
    const leafColor = pickGreen(plantIndex + n * 2, LEAF_MID, LEAF_MID, LEAF_DARK);

    // Satu tangkai majemuk: 3 anak daun
    m.add(t.smallLeaf, leafColor, bx, nodeY, bz, 0.85, yaw, 0, leafWid, leafLen, leafLen);
    m.add(t.smallLeaf, leafColor, bx, nodeY, bz, 0.7, yaw + dir * 0.55, 0, leafWid * 0.72, leafLen * 0.82, leafLen * 0.82);
    m.add(t.smallLeaf, leafColor, bx, nodeY, bz, 0.95, yaw - dir * 0.5, 0, leafWid * 0.68, leafLen * 0.78, leafLen * 0.78);

    if (growing) {
      if (n === 1 || n === 2) {
        m.add(
          t.tinySphere,
          FLOWER_YELLOW,
          bx + Math.sin(yaw) * 0.06,
          nodeY + 0.035,
          bz + Math.cos(yaw) * 0.06,
          0,
          0,
          0,
          0.013,
          0.013,
          0.013
        );
      }
    } else if (!young && n >= 1 && n <= 3) {
      const fruits = n === 2 ? 3 : 2;
      for (let f = 0; f < fruits; f++) {
        const fruitYaw = yaw + (f - (fruits - 1) / 2) * 0.42;
        const out = 0.09 + f * 0.012;
        const fx = bx + Math.sin(fruitYaw) * out;
        const fy = nodeY - 0.06 - (f % 2) * 0.035;
        const fz = bz + Math.cos(fruitYaw) * out;
        const fruitColor = (n + f + plantIndex) % 4 === 0 ? TOMATO_ORANGE : TOMATO_RED;
        const r = 0.045 + hash01(n + f, plantIndex + 3) * 0.008;
        m.add(t.unitSphere, fruitColor, fx, fy, fz, 0, fruitYaw, 0, r, r * 0.88, r);
        m.add(t.tinySphere, LEAF_DARK, fx, fy + r * 0.78, fz, 0, 0, 0, r * 0.42, r * 0.2, r * 0.42);
      }
    }
  }

  if (young) return;
  const topColor = pickGreen(plantIndex + 41, LEAF_LIGHT, LEAF_MID, LEAF_DARK);
  m.add(t.smallLeaf, topColor, bx, by + mainH * 0.96, bz, 0.4, baseYaw + 1.1, 0, leafWid * 0.7, leafLen * 0.85, leafLen * 0.85);
};

export const drawJagung: GardenCropPlantDrawer = (
  stage,
  m,
  t,
  bx,
  by,
  bz,
  plantIndex,
  variation
) => {
  const young = stage === 'seedling';
  const growing = stage === 'growing';
  const baseYaw = plantIndex * 0.77 + variation * 1.6;

  if (young) {
    const shoots = 4;
    for (let s = 0; s < shoots; s++) {
      const yaw = baseYaw + (s / shoots) * Math.PI * 2;
      const len = 0.14 + hash01(s, plantIndex + 4) * 0.06;
      m.add(
        t.bladeLeaf,
        pickGreen(plantIndex + s, LEAF_FRESH, LEAF_MID, LEAF_DARK),
        bx,
        by,
        bz,
        0.15 + hash01(s, plantIndex + 8) * 0.2,
        yaw,
        0,
        0.032,
        len,
        len
      );
    }
    return;
  }

  const stalkH = (growing ? 0.42 : 0.86) * (0.94 + variation * 0.12);
  const stalkRad = growing ? 0.022 : 0.03;
  m.add(t.unitTaper, STEM_GREEN, bx, by, bz, 0.02, baseYaw, 0, stalkRad, stalkH, stalkRad);

  const leaves = growing ? 5 : 8;
  const bladeLen = growing ? 0.28 : 0.38;
  for (let l = 0; l < leaves; l++) {
    const frac = (l + 0.6) / (leaves + 1);
    const ly = by + stalkH * (0.12 + frac * 0.82);
    const side = l % 2 === 0 ? 1 : -1;
    const yaw = baseYaw + side * (0.65 + hash01(l, plantIndex + 15) * 0.55) + (l > 3 ? Math.PI : 0);
    const len = bladeLen * (1.05 - frac * 0.35) * (0.9 + hash01(l, plantIndex + 19) * 0.2);
    const width = growing ? 0.05 : 0.062;
    const rx = 0.52 + hash01(l, plantIndex + 27) * 0.28;
    m.add(
      t.bladeLeaf,
      pickGreen(plantIndex + l, LEAF_LIGHT, LEAF_MID, LEAF_DARK),
      bx,
      ly,
      bz,
      rx,
      yaw,
      0,
      width,
      len,
      len
    );
  }

  if (growing) return;

  // Malai bunga jantan di pucuk batang
  for (let s = 0; s < 4; s++) {
    const yaw = baseYaw + (s / 4) * Math.PI * 2;
    m.add(t.unitTaper, CORN_TASSEL, bx, by + stalkH * 0.98, bz, 0.35, yaw, 0, 0.008, 0.1, 0.008);
  }

  // Tongkol jagung berkelobot
  for (let c = 0; c < 2; c++) {
    const yaw = baseYaw + c * Math.PI * 0.85 + 0.6;
    const attachY = by + stalkH * (0.42 + c * 0.16);
    const tilt = 0.42 + c * 0.08;
    const out = 0.06;
    const cobX = bx + Math.sin(yaw) * out;
    const cobZ = bz + Math.cos(yaw) * out;
    m.add(t.unitSphere, CORN_YELLOW, cobX, attachY + 0.055, cobZ, tilt, yaw, 0, 0.044, 0.095, 0.042);
    const huskX = bx + Math.sin(yaw) * out * 0.6;
    const huskZ = bz + Math.cos(yaw) * out * 0.6;
    m.add(t.bladeLeaf, HUSK_GREEN, huskX, attachY + 0.01, huskZ, tilt * 0.9, yaw + 0.35, 0, 0.075, 0.15, 0.15);
    m.add(t.bladeLeaf, HUSK_GREEN, huskX, attachY + 0.01, huskZ, tilt * 0.9, yaw - 0.35, 0, 0.07, 0.14, 0.14);
  }
};

interface SawiLeafRing {
  readonly count: number;
  readonly rx: number;
  readonly len: number;
  readonly wid: number;
}

const SAWI_SEEDLING_RINGS: readonly SawiLeafRing[] = [{ count: 4, rx: 0.55, len: 0.1, wid: 0.075 }];
const SAWI_GROWING_RINGS: readonly SawiLeafRing[] = [
  { count: 5, rx: 0.92, len: 0.16, wid: 0.115 },
  { count: 3, rx: 0.38, len: 0.115, wid: 0.08 },
];
const SAWI_READY_RINGS: readonly SawiLeafRing[] = [
  { count: 6, rx: 0.98, len: 0.215, wid: 0.15 },
  { count: 5, rx: 0.6, len: 0.18, wid: 0.125 },
  { count: 3, rx: 0.24, len: 0.13, wid: 0.085 },
];

export const drawSawi: GardenCropPlantDrawer = (
  stage,
  m,
  t,
  bx,
  by,
  bz,
  plantIndex,
  variation
) => {
  const young = stage === 'seedling';
  const growing = stage === 'growing';
  const baseYaw = plantIndex * 1.31 + variation * 2.1;

  if (!young) {
    const heartH = growing ? 0.045 : 0.07;
    m.add(t.unitTaper, PALE_STEM, bx, by, bz, 0, baseYaw, 0, 0.032, heartH, 0.032);
  }

  const rings = young ? SAWI_SEEDLING_RINGS : growing ? SAWI_GROWING_RINGS : SAWI_READY_RINGS;
  let leafIndex = 0;
  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    for (let l = 0; l < ring.count; l++) {
      const yaw = baseYaw + (l / ring.count) * Math.PI * 2 + r * 0.45 + hash01(l + r * 7, plantIndex + 6) * 0.2;
      const rx = ring.rx + hash01(l, plantIndex + 13 + r) * 0.16;
      const len = ring.len * (0.88 + hash01(l, plantIndex + 21) * 0.24) * (0.94 + variation * 0.12);
      const wid = ring.wid * (0.9 + hash01(l, plantIndex + 33) * 0.2);
      const color =
        r === 0
          ? pickGreen(plantIndex + leafIndex, LEAF_MID, LEAF_MID, LEAF_DARK)
          : pickGreen(plantIndex + leafIndex + 4, LEAF_FRESH, LEAF_LIGHT, LEAF_MID);
      m.add(t.broadLeaf, color, bx, by + 0.01, bz, rx, yaw, 0, wid, len, len);
      leafIndex++;
    }
  }
};

export const drawWortel: GardenCropPlantDrawer = (
  stage,
  m,
  t,
  bx,
  by,
  bz,
  plantIndex,
  variation
) => {
  const young = stage === 'seedling';
  const growing = stage === 'growing';
  const isRadish = plantIndex % 3 === 2;
  const baseYaw = plantIndex * 1.17 + variation * 1.9;

  // Bahu akar mengintip dari tanah (wortel oranye / lobak putih kemerahan)
  if (!young) {
    const rootR = growing ? (isRadish ? 0.032 : 0.025) : isRadish ? 0.058 : 0.046;
    const rootY = by + (growing ? 0.004 : 0.016);
    m.add(t.unitSphere, isRadish ? RADISH_WHITE : CARROT_ORANGE, bx, rootY, bz, 0, baseYaw, 0, rootR, rootR * (isRadish ? 0.95 : 0.85), rootR);
    if (isRadish && !growing) {
      m.add(t.unitSphere, RADISH_PINK, bx, rootY + rootR * 0.55, bz, 0, 0, 0, rootR * 0.72, rootR * 0.42, rootR * 0.72);
    }
    m.add(t.tinySphere, STEM_DARK, bx, rootY + rootR * 0.78, bz, 0, 0, 0, rootR * 0.5, rootR * 0.3, rootR * 0.5);
  }

  const stems = young ? 2 : growing ? 3 : 5;
  const stemH = (young ? 0.07 : growing ? 0.12 : 0.19) * (0.9 + variation * 0.2);
  const leafletPairs = young ? 1 : 2;
  const crownY = young ? by : by + (growing ? 0.01 : 0.035);

  for (let s = 0; s < stems; s++) {
    const yaw = baseYaw + (s / stems) * Math.PI * 2 + hash01(s, plantIndex + 12) * 0.3;
    const lean = 0.25 + hash01(s, plantIndex + 18) * 0.3;
    const h = stemH * (0.85 + hash01(s, plantIndex + 25) * 0.3);
    m.add(t.unitTaper, STEM_GREEN, bx, crownY, bz, lean, yaw, 0, 0.006, h, 0.006);

    const dirX = Math.sin(yaw) * Math.sin(lean);
    const dirY = Math.cos(lean);
    const dirZ = Math.cos(yaw) * Math.sin(lean);
    const leafLen = young ? 0.045 : growing ? 0.06 : 0.085;

    for (let p = 0; p < leafletPairs; p++) {
      const frac = 0.45 + p * 0.5;
      const sx = bx + dirX * h * frac;
      const sy = crownY + dirY * h * frac;
      const sz = bz + dirZ * h * frac;
      const sideYaw = yaw + (p % 2 === 0 ? 0.85 : -0.85);
      const color = pickGreen(plantIndex + s + p, LEAF_FRESH, LEAF_MID, LEAF_DARK);
      m.add(t.featherLeaf, color, sx, sy, sz, 0.7 + p * 0.15, sideYaw, 0, 0.03, leafLen, leafLen);
      m.add(t.featherLeaf, color, sx, sy, sz, 0.55, sideYaw - Math.PI * 0.9, 0, 0.026, leafLen * 0.85, leafLen * 0.85);
    }

    const tipLen = young ? 0.05 : growing ? 0.07 : 0.095;
    m.add(
      t.featherLeaf,
      pickGreen(plantIndex + s + 9, LEAF_FRESH, LEAF_MID, LEAF_DARK),
      bx + dirX * h,
      crownY + dirY * h,
      bz + dirZ * h,
      0.25,
      yaw,
      0,
      0.028,
      tipLen,
      tipLen
    );
  }
};
