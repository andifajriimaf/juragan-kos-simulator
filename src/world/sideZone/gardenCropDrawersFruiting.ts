// Model tanaman kebun berbuah (cabai, tomat, jagung).
// Koordinat lokal relatif terhadap pusat rumpun tanaman (permukaan tanah = baseY).

import {
  CHILI_ORANGE,
  CHILI_RED,
  CORN_TASSEL,
  CORN_YELLOW,
  FLOWER_CREAM,
  FLOWER_YELLOW,
  HUSK_GREEN,
  LEAF_DARK,
  LEAF_FRESH,
  LEAF_LIGHT,
  LEAF_MID,
  STAKE_BAMBOO,
  STEM_DARK,
  STEM_GREEN,
  STEM_WOOD,
  TOMATO_ORANGE,
  TOMATO_RED,
  hash01,
  pickGreen,
  type GardenCropPlantDrawer,
} from './gardenCropPalette.ts';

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
