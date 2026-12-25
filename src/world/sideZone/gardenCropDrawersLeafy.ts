// Model tanaman kebun berdaun (kangkung, sawi & bayam, wortel & lobak).
// Koordinat lokal relatif terhadap pusat rumpun tanaman (permukaan tanah = baseY).

import {
  CARROT_ORANGE,
  LEAF_DARK,
  LEAF_FRESH,
  LEAF_LIGHT,
  LEAF_MID,
  PALE_STEM,
  RADISH_PINK,
  RADISH_WHITE,
  STEM_DARK,
  STEM_GREEN,
  STEM_PALE,
  hash01,
  pickGreen,
  type GardenCropPlantDrawer,
} from './gardenCropPalette.ts';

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
    m.add(
      t.unitSphere,
      isRadish ? RADISH_WHITE : CARROT_ORANGE,
      bx,
      rootY,
      bz,
      0,
      baseYaw,
      0,
      rootR,
      rootR * (isRadish ? 0.95 : 0.85),
      rootR
    );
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
