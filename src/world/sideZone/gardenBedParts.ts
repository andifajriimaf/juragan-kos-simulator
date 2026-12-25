// Susunan bagian kayu & tanah bedeng Kebun KosKita (Lahan Kiri).
// Modul murni tanpa Three.js/DOM: hanya menghitung posisi/skala kotak instance
// agar gardenPlotBuilder tetap ringkas dan bebas alokasi saat sinkronisasi.

export interface BedBoxTransform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly ry?: number;
}

export const GARDEN_BED_WIDTH = 3.4;
export const GARDEN_BED_DEPTH = 2.1;

const POST_X = GARDEN_BED_WIDTH / 2 - 0.095;
const POST_Z = GARDEN_BED_DEPTH / 2 - 0.095;
const LONG_PLANK_LEN = GARDEN_BED_WIDTH - 0.38;
const SHORT_PLANK_LEN = GARDEN_BED_DEPTH - 0.38;
const LONG_PLANK_Z = GARDEN_BED_DEPTH / 2 - 0.065;
const SHORT_PLANK_X = GARDEN_BED_WIDTH / 2 - 0.065;

/** Papan sisi kiri-kanan & depan-belakang dua tingkat (celah gelap alami). */
export function buildGardenPlankParts(): BedBoxTransform[] {
  const parts: BedBoxTransform[] = [];
  for (const zSign of [-1, 1]) {
    parts.push({
      x: 0,
      y: 0.09,
      z: zSign * LONG_PLANK_Z,
      sx: LONG_PLANK_LEN,
      sy: 0.15,
      sz: 0.13,
    });
    parts.push({
      x: 0,
      y: 0.265,
      z: zSign * LONG_PLANK_Z,
      sx: LONG_PLANK_LEN,
      sy: 0.17,
      sz: 0.13,
    });
  }
  for (const xSign of [-1, 1]) {
    parts.push({
      x: xSign * SHORT_PLANK_X,
      y: 0.09,
      z: 0,
      sx: 0.13,
      sy: 0.15,
      sz: SHORT_PLANK_LEN,
    });
    parts.push({
      x: xSign * SHORT_PLANK_X,
      y: 0.265,
      z: 0,
      sx: 0.13,
      sy: 0.17,
      sz: SHORT_PLANK_LEN,
    });
  }
  return parts;
}

/** Empat tiang sudut kokoh beserta tutup atasnya. */
export function buildGardenPostParts(): BedBoxTransform[] {
  const parts: BedBoxTransform[] = [];
  for (const xSign of [-1, 1]) {
    for (const zSign of [-1, 1]) {
      parts.push({
        x: xSign * POST_X,
        y: 0.22,
        z: zSign * POST_Z,
        sx: 0.19,
        sy: 0.44,
        sz: 0.19,
      });
      parts.push({
        x: xSign * POST_X,
        y: 0.4625,
        z: zSign * POST_Z,
        sx: 0.23,
        sy: 0.045,
        sz: 0.23,
      });
    }
  }
  return parts;
}

/** Dua guludan tanah membulat tempat 6 lubang tanam berada. */
export function buildGardenRidgeParts(): BedBoxTransform[] {
  return [
    {
      x: 0,
      y: 0.215,
      z: -0.46,
      sx: GARDEN_BED_WIDTH - 0.62,
      sy: 0.072,
      sz: 0.31,
    },
    {
      x: 0,
      y: 0.215,
      z: 0.46,
      sx: GARDEN_BED_WIDTH - 0.62,
      sy: 0.072,
      sz: 0.31,
    },
  ];
}

/** Gumpalan tanah deterministik agar permukaan bedeng terasa alami. */
export function buildGardenClodParts(plotIndex: number): BedBoxTransform[] {
  const parts: BedBoxTransform[] = [];
  for (let c = 0; c < 10; c++) {
    const ax = (c * 0.73 + plotIndex * 0.19) % 1;
    const az = (c * 0.47 + plotIndex * 0.31) % 1;
    const s = 0.032 + ((c * 7 + plotIndex * 3) % 5) * 0.009;
    parts.push({
      x: -1.32 + ax * 2.64,
      y: 0.23,
      z: -0.76 + az * 1.52,
      sx: s * 1.35,
      sy: s * 0.72,
      sz: s,
      ry: (c * 1.13 + plotIndex) % Math.PI,
    });
  }
  return parts;
}

/** Kerikil kecil di sela tanah bedeng (satu geometri bersama). */
export function buildGardenPebbleParts(plotIndex: number): BedBoxTransform[] {
  const parts: BedBoxTransform[] = [];
  for (let p = 0; p < 4; p++) {
    const ax = (p * 0.61 + plotIndex * 0.23 + 0.17) % 1;
    const az = (p * 0.83 + plotIndex * 0.13 + 0.07) % 1;
    const s = 0.03 + ((p + plotIndex) % 3) * 0.008;
    parts.push({
      x: -1.28 + ax * 2.56,
      y: 0.232,
      z: -0.72 + az * 1.44,
      sx: s * 1.2,
      sy: s * 0.7,
      sz: s,
      ry: (p * 1.7 + plotIndex * 0.6) % Math.PI,
    });
  }
  return parts;
}

/** Butiran Pupuk Subur yang tampil di atas guludan saat bedeng dipupuk. */
export function buildGardenFertilizerParts(): BedBoxTransform[] {
  const parts: BedBoxTransform[] = [];
  for (let f = 0; f < 12; f++) {
    const row = f % 2 === 0 ? -0.46 : 0.46;
    const x = -1.05 + Math.floor(f / 2) * 0.44 + ((f * 3) % 4) * 0.035;
    const z = row + (((f * 5) % 3) - 1) * 0.1;
    parts.push({ x, y: 0.296, z, sx: 0.036, sy: 0.028, sz: 0.036 });
  }
  return parts;
}
