// Data bentuk & posisi tanaman 3D per jenis sayur Kebun KosKita (Lahan Kiri).
// Modul murni (tanpa Three.js/DOM): hanya menghasilkan daftar transformasi instance
// untuk tiap bagian tanaman pada fase semai, tumbuh, dan siap panen.

import type { GardenCropId } from '../../types';

/** Posisi 6 lubang tanam relatif terhadap pusat bedeng (2 baris × 3 kolom). */
export const CROP_SLOT_POSITIONS: readonly (readonly [number, number])[] = [
  [-1.04, -0.46],
  [0, -0.46],
  [1.04, -0.46],
  [-1.04, 0.46],
  [0, 0.46],
  [1.04, 0.46],
];

export const PLANT_BASE_Y = 0.25;
const TWO_PI = Math.PI * 2;

export type GeoKey = 'leaf' | 'stem' | 'sphere' | 'coneHang' | 'flower' | 'stake';
export type MatKey = 'leaf' | 'stem' | 'fruitShiny' | 'fruitMatte' | 'flower' | 'stake' | 'mound';

export interface InstanceTransform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rx?: number;
  readonly ry?: number;
  readonly rz?: number;
  readonly sx?: number;
  readonly sy?: number;
  readonly sz?: number;
  readonly color?: number;
}

export interface PartSpec {
  readonly geo: GeoKey;
  readonly mat: MatKey;
  readonly transforms: InstanceTransform[];
  readonly castShadow?: boolean;
}

interface LeafFanOptions {
  readonly count: number;
  readonly baseY: number;
  readonly tierHeight: number;
  readonly tiltMin: number;
  readonly tiltMax: number;
  readonly lenMin: number;
  readonly lenMax: number;
  readonly width: number;
  readonly radius: number;
  readonly colors: readonly number[];
}

const LEAF_YOUNG: readonly number[] = [0x51cf66, 0x69db7c, 0x40c057];
const LEAF_KANGKUNG: readonly number[] = [0x2b8a3e, 0x2f9e44, 0x37b24d, 0x40c057, 0x51cf66];
const LEAF_DEEP: readonly number[] = [0x1e7b34, 0x2b8a3e, 0x2f9e44, 0x37b24d];
const LEAF_TOMATO: readonly number[] = [0x2b8a3e, 0x2f9e44, 0x37b24d, 0x40c057];
const LEAF_CORN: readonly number[] = [0x3b7a2a, 0x4d9a3f, 0x4d7c0f, 0x65a30d];
const LEAF_SAWI: readonly number[] = [0x2b8a3e, 0x2f9e44, 0x37b24d, 0x51cf66];
const LEAF_CARROT: readonly number[] = [0x2f9e44, 0x40c057, 0x69db7c, 0x8ce99a];

const CHILI_COLORS: readonly number[] = [0xd32f2f, 0xe03131, 0xf03e3e, 0xf76707];
const TOMATO_COLORS: readonly number[] = [0xe03131, 0xdc2626, 0xef4444, 0xf97316];
const UNRIPE_GREEN: readonly number[] = [0x86efac, 0x94d82d, 0xa9e34b];
const CORN_COB_COLORS: readonly number[] = [0xfacc15, 0xf59e0b, 0xeab308];
const CORN_HUSK_COLORS: readonly number[] = [0x84cc16, 0x94d82d, 0x65a30d];
const CARROT_COLORS: readonly number[] = [0xf97316, 0xea580c, 0xfb923c];

function slotXY(slot: number): readonly [number, number] {
  return CROP_SLOT_POSITIONS[slot];
}

function pushLeafFan(out: InstanceTransform[], slot: number, opt: LeafFanOptions): void {
  const [sx, sz] = slotXY(slot);
  for (let i = 0; i < opt.count; i++) {
    const yaw = (i / opt.count) * TWO_PI + slot * 0.77;
    const tiltN = ((i * 37 + slot * 19) % 10) / 10;
    const lenN = ((i * 53 + slot * 29) % 10) / 10;
    const tilt = opt.tiltMin + tiltN * (opt.tiltMax - opt.tiltMin);
    const len = opt.lenMin + lenN * (opt.lenMax - opt.lenMin);
    out.push({
      x: sx + Math.cos(yaw) * opt.radius,
      y: opt.baseY + ((i * 3 + slot) % 3) * opt.tierHeight,
      z: sz + Math.sin(yaw) * opt.radius,
      ry: yaw,
      rz: -tilt,
      sx: opt.width,
      sy: len,
      sz: opt.width,
      color: opt.colors[(i + slot) % opt.colors.length],
    });
  }
}

function pushStems(out: InstanceTransform[], height: number, radius: number, lean = 0): void {
  for (let s = 0; s < CROP_SLOT_POSITIONS.length; s++) {
    const [sx, sz] = slotXY(s);
    out.push({
      x: sx,
      y: PLANT_BASE_Y,
      z: sz,
      rz: lean * ((s % 3) - 1),
      sx: radius,
      sy: height,
      sz: radius,
    });
  }
}

export function buildSeedlingParts(): PartSpec[] {
  const mounds: InstanceTransform[] = [];
  const stems: InstanceTransform[] = [];
  const leaves: InstanceTransform[] = [];
  for (let s = 0; s < CROP_SLOT_POSITIONS.length; s++) {
    const [sx, sz] = slotXY(s);
    mounds.push({
      x: sx,
      y: PLANT_BASE_Y + 0.05,
      z: sz,
      sx: 0.22,
      sy: 0.1,
      sz: 0.2,
    });
    stems.push({
      x: sx,
      y: PLANT_BASE_Y + 0.04,
      z: sz,
      sx: 0.016,
      sy: 0.09,
      sz: 0.016,
    });
    for (let k = 0; k < 2; k++) {
      leaves.push({
        x: sx,
        y: PLANT_BASE_Y + 0.11,
        z: sz,
        ry: k * Math.PI + s * 0.9,
        rz: -0.82,
        sx: 0.12,
        sy: 0.13,
        sz: 0.12,
        color: k === 0 ? 0x69db7c : 0x8ce99a,
      });
    }
  }
  return [
    { geo: 'sphere', mat: 'mound', transforms: mounds },
    { geo: 'stem', mat: 'stem', transforms: stems },
    { geo: 'leaf', mat: 'leaf', transforms: leaves },
  ];
}

export function buildPlantParts(crop: GardenCropId, ready: boolean): PartSpec[] {
  const stems: InstanceTransform[] = [];
  const leaves: InstanceTransform[] = [];
  const husks: InstanceTransform[] = [];
  const flowers: InstanceTransform[] = [];
  const stakes: InstanceTransform[] = [];
  const shinyCones: InstanceTransform[] = [];
  const shinySpheres: InstanceTransform[] = [];
  const matteSpheres: InstanceTransform[] = [];

  switch (crop) {
    case 'kangkung': {
      pushStems(stems, ready ? 0.24 : 0.14, 0.026, 0.03);
      for (let s = 0; s < CROP_SLOT_POSITIONS.length; s++) {
        pushLeafFan(leaves, s, {
          count: ready ? 17 : 9,
          baseY: PLANT_BASE_Y + 0.02,
          tierHeight: 0.018,
          tiltMin: 0.42,
          tiltMax: 1.05,
          lenMin: ready ? 0.34 : 0.24,
          lenMax: ready ? 0.56 : 0.38,
          width: ready ? 0.27 : 0.21,
          radius: 0.04,
          colors: ready ? LEAF_KANGKUNG : LEAF_YOUNG,
        });
        if (ready) {
          const [sx, sz] = slotXY(s);
          leaves.push({
            x: sx,
            y: PLANT_BASE_Y + 0.21,
            z: sz,
            ry: s * 1.1,
            rz: -0.18,
            sx: 0.2,
            sy: 0.34,
            sz: 0.2,
            color: 0x8ce99a,
          });
        }
      }
      break;
    }
    case 'cabai': {
      pushStems(stems, ready ? 0.42 : 0.23, ready ? 0.034 : 0.026, 0.04);
      for (let s = 0; s < CROP_SLOT_POSITIONS.length; s++) {
        const [sx, sz] = slotXY(s);
        if (ready) {
          for (let b = 0; b < 2; b++) {
            const yaw = s * 1.3 + b * Math.PI;
            stems.push({
              x: sx + Math.cos(yaw) * 0.04,
              y: PLANT_BASE_Y + 0.13,
              z: sz + Math.sin(yaw) * 0.04,
              ry: yaw,
              rz: -0.52,
              sx: 0.022,
              sy: 0.24,
              sz: 0.022,
            });
          }
        }
        pushLeafFan(leaves, s, {
          count: ready ? 12 : 8,
          baseY: PLANT_BASE_Y + (ready ? 0.16 : 0.09),
          tierHeight: 0.028,
          tiltMin: 0.5,
          tiltMax: 1.1,
          lenMin: ready ? 0.22 : 0.15,
          lenMax: ready ? 0.34 : 0.24,
          width: ready ? 0.17 : 0.14,
          radius: 0.04,
          colors: LEAF_DEEP,
        });
        const flowerCount = ready ? 2 : 4;
        for (let f = 0; f < flowerCount; f++) {
          const yaw = f * 2.1 + s * 0.8;
          const rr = 0.1 + (f % 2) * 0.06;
          flowers.push({
            x: sx + Math.cos(yaw) * rr,
            y: PLANT_BASE_Y + (ready ? 0.36 : 0.19) + ((f + s) % 3) * 0.025,
            z: sz + Math.sin(yaw) * rr,
            sx: 0.085,
            sy: 0.06,
            sz: 0.085,
          });
        }
        if (ready) {
          for (let c = 0; c < 7; c++) {
            const yaw = c * 1.57 + s * 0.9;
            const rr = 0.09 + ((c * 3 + s) % 4) * 0.035;
            const len = 0.125 + ((c + s) % 3) * 0.025;
            shinyCones.push({
              x: sx + Math.cos(yaw) * rr,
              y: PLANT_BASE_Y + 0.33 - ((c + s) % 3) * 0.04,
              z: sz + Math.sin(yaw) * rr,
              ry: yaw * 0.35,
              rz: -0.16 + ((c + s) % 3) * 0.1,
              sx: 0.062,
              sy: len,
              sz: 0.062,
              color: CHILI_COLORS[(c + s) % CHILI_COLORS.length],
            });
          }
        }
      }
      break;
    }
    case 'tomat': {
      for (let s = 0; s < CROP_SLOT_POSITIONS.length; s++) {
        const [sx, sz] = slotXY(s);
        stakes.push({
          x: sx + 0.16,
          y: PLANT_BASE_Y,
          z: sz + 0.06,
          rz: -0.04,
          sx: 0.04,
          sy: ready ? 0.85 : 0.5,
          sz: 0.04,
        });
        pushLeafFan(leaves, s, {
          count: ready ? 13 : 9,
          baseY: PLANT_BASE_Y + 0.12,
          tierHeight: 0.03,
          tiltMin: 0.55,
          tiltMax: 1.1,
          lenMin: ready ? 0.22 : 0.16,
          lenMax: ready ? 0.35 : 0.25,
          width: ready ? 0.19 : 0.15,
          radius: 0.05,
          colors: LEAF_TOMATO,
        });
        const flowerCount = ready ? 1 : 2;
        for (let f = 0; f < flowerCount; f++) {
          const yaw = f * 2.2 + s * 1.1;
          flowers.push({
            x: sx + Math.cos(yaw) * 0.1,
            y: PLANT_BASE_Y + (ready ? 0.48 : 0.24),
            z: sz + Math.sin(yaw) * 0.1,
            sx: 0.08,
            sy: 0.06,
            sz: 0.08,
          });
        }
        const fruitCount = ready ? 6 : 3;
        for (let f = 0; f < fruitCount; f++) {
          const yaw = f * 2.0 + s * 1.3;
          const rr = 0.09 + ((f * 2 + s) % 3) * 0.05;
          if (ready) {
            const diameter = 0.105 + ((f + s) % 3) * 0.022;
            shinySpheres.push({
              x: sx + Math.cos(yaw) * rr,
              y: PLANT_BASE_Y + 0.27 + ((f + s) % 3) * 0.075,
              z: sz + Math.sin(yaw) * rr,
              sx: diameter,
              sy: diameter * 0.95,
              sz: diameter,
              color: TOMATO_COLORS[(f + s) % TOMATO_COLORS.length],
            });
          } else {
            matteSpheres.push({
              x: sx + Math.cos(yaw) * rr * 0.8,
              y: PLANT_BASE_Y + 0.16 + ((f + s) % 3) * 0.045,
              z: sz + Math.sin(yaw) * rr * 0.8,
              sx: 0.06,
              sy: 0.055,
              sz: 0.06,
              color: UNRIPE_GREEN[(f + s) % UNRIPE_GREEN.length],
            });
          }
        }
      }
      pushStems(stems, ready ? 0.55 : 0.32, 0.03, 0.03);
      break;
    }
    case 'jagung': {
      const h = ready ? 1.12 : 0.62;
      pushStems(stems, h, ready ? 0.045 : 0.036, 0);
      for (let s = 0; s < CROP_SLOT_POSITIONS.length; s++) {
        const [sx, sz] = slotXY(s);
        const leafCount = ready ? 11 : 7;
        for (let i = 0; i < leafCount; i++) {
          const yaw = i * 2.399 + s * 0.8;
          const frac = leafCount > 1 ? i / (leafCount - 1) : 0;
          const y = PLANT_BASE_Y + 0.11 + frac * (h * 0.78);
          const len = (ready ? 0.44 : 0.28) + (1 - frac) * 0.18;
          leaves.push({
            x: sx,
            y,
            z: sz,
            ry: yaw,
            rz: -(0.78 + (i % 3) * 0.15),
            sx: 0.15,
            sy: len,
            sz: 0.15,
            color: LEAF_CORN[(i + s) % LEAF_CORN.length],
          });
        }
        if (ready) {
          for (let c = 0; c < 2; c++) {
            const yaw = s * 1.4 + c * Math.PI;
            const cy = PLANT_BASE_Y + 0.5 + c * 0.22;
            matteSpheres.push({
              x: sx + Math.cos(yaw) * 0.08,
              y: cy,
              z: sz + Math.sin(yaw) * 0.08,
              ry: yaw,
              rz: -0.38,
              sx: 0.09,
              sy: 0.24,
              sz: 0.09,
              color: CORN_COB_COLORS[(c + s) % CORN_COB_COLORS.length],
            });
            husks.push({
              x: sx + Math.cos(yaw) * 0.07,
              y: cy - 0.02,
              z: sz + Math.sin(yaw) * 0.07,
              ry: yaw,
              rz: -0.34,
              sx: 0.075,
              sy: 0.31,
              sz: 0.075,
              color: CORN_HUSK_COLORS[(c + s) % CORN_HUSK_COLORS.length],
            });
          }
          for (let t = 0; t < 3; t++) {
            leaves.push({
              x: sx,
              y: PLANT_BASE_Y + h - 0.02,
              z: sz,
              ry: t * 2.1 + s,
              rz: -0.2 - t * 0.12,
              sx: 0.06,
              sy: 0.17,
              sz: 0.06,
              color: 0xd6b17a,
            });
          }
        }
      }
      break;
    }
    case 'sawi': {
      pushStems(stems, ready ? 0.09 : 0.06, 0.04, 0);
      for (let s = 0; s < CROP_SLOT_POSITIONS.length; s++) {
        const [sx, sz] = slotXY(s);
        pushLeafFan(leaves, s, {
          count: ready ? 18 : 9,
          baseY: PLANT_BASE_Y + 0.03,
          tierHeight: 0.015,
          tiltMin: ready ? 0.42 : 0.55,
          tiltMax: ready ? 0.95 : 0.85,
          lenMin: ready ? 0.26 : 0.18,
          lenMax: ready ? 0.42 : 0.27,
          width: ready ? 0.3 : 0.23,
          radius: 0.05,
          colors: ready ? LEAF_SAWI : LEAF_YOUNG,
        });
        if (ready) {
          matteSpheres.push({
            x: sx,
            y: PLANT_BASE_Y + 0.18,
            z: sz,
            sx: 0.22,
            sy: 0.18,
            sz: 0.22,
            color: 0xd8f5a2,
          });
        }
      }
      break;
    }
    default: {
      // wortel & lobak: rimbunan daun halus + bahu umbi oranye mengintip dari tanah
      pushStems(stems, ready ? 0.06 : 0.04, 0.022, 0);
      for (let s = 0; s < CROP_SLOT_POSITIONS.length; s++) {
        const [sx, sz] = slotXY(s);
        pushLeafFan(leaves, s, {
          count: ready ? 15 : 9,
          baseY: PLANT_BASE_Y + 0.02,
          tierHeight: 0.012,
          tiltMin: 0.3,
          tiltMax: 0.95,
          lenMin: ready ? 0.3 : 0.2,
          lenMax: ready ? 0.46 : 0.3,
          width: ready ? 0.13 : 0.11,
          radius: 0.03,
          colors: LEAF_CARROT,
        });
        if (ready) {
          for (let r = 0; r < 2; r++) {
            const yaw = r * Math.PI + s * 0.7;
            matteSpheres.push({
              x: sx + Math.cos(yaw) * 0.11,
              y: PLANT_BASE_Y + 0.055,
              z: sz + Math.sin(yaw) * 0.11,
              sx: 0.1,
              sy: 0.085,
              sz: 0.1,
              color: CARROT_COLORS[(r + s) % CARROT_COLORS.length],
            });
          }
        }
      }
      break;
    }
  }

  const parts: PartSpec[] = [];
  if (stems.length > 0) parts.push({ geo: 'stem', mat: 'stem', transforms: stems, castShadow: true });
  if (leaves.length > 0) parts.push({ geo: 'leaf', mat: 'leaf', transforms: leaves, castShadow: true });
  if (husks.length > 0) parts.push({ geo: 'leaf', mat: 'leaf', transforms: husks, castShadow: true });
  if (stakes.length > 0) parts.push({ geo: 'stake', mat: 'stake', transforms: stakes, castShadow: true });
  if (flowers.length > 0) parts.push({ geo: 'flower', mat: 'flower', transforms: flowers });
  if (shinyCones.length > 0) {
    parts.push({ geo: 'coneHang', mat: 'fruitShiny', transforms: shinyCones });
  }
  if (shinySpheres.length > 0) {
    parts.push({ geo: 'sphere', mat: 'fruitShiny', transforms: shinySpheres });
  }
  if (matteSpheres.length > 0) {
    parts.push({ geo: 'sphere', mat: 'fruitMatte', transforms: matteSpheres });
  }
  return parts;
}
