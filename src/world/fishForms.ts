// Bentuk & proporsi tiap spesies ikan (lele, nila, patin, gurame, koi) beserta
// helper pembentuk profil badan & sirip. Semua konstanta, tanpa DOM/Three state.

import type { BufferGeometry } from 'three';
import {
  buildRibbonFinGeometry,
  sampleFishBody,
  type FishBodyStation,
} from './fishGeometry.ts';

export type GameFishKind = 'lele' | 'nila' | 'patin' | 'gurame' | 'generic';
export type KoiPattern = 'koi_kohaku' | 'koi_sanke' | 'koi_showa' | 'koi_ogon' | 'koi_tancho';

export const BASE_STATIONS: readonly FishBodyStation[] = [
  { t: 0.0, top: 0.34, bottom: 0.34, width: 0.24 },
  { t: 0.07, top: 0.44, bottom: 0.44, width: 0.34 },
  { t: 0.18, top: 0.66, bottom: 0.64, width: 0.58 },
  { t: 0.32, top: 0.88, bottom: 0.9, width: 0.84 },
  { t: 0.45, top: 1.0, bottom: 1.0, width: 1.0 },
  { t: 0.58, top: 0.98, bottom: 0.98, width: 0.98 },
  { t: 0.7, top: 0.86, bottom: 0.84, width: 0.84 },
  { t: 0.8, top: 0.68, bottom: 0.68, width: 0.64 },
  { t: 0.88, top: 0.46, bottom: 0.46, width: 0.42 },
  { t: 0.94, top: 0.26, bottom: 0.26, width: 0.22 },
  { t: 0.98, top: 0.1, bottom: 0.1, width: 0.09 },
  { t: 1.0, top: 0.03, bottom: 0.03, width: 0.03 },
];

export interface FinSpan {
  readonly start: number;
  readonly end: number;
  readonly height: number;
  readonly sweep: number;
}

export interface FishForm {
  readonly length: number;
  readonly frontX: number;
  readonly maxHeight: number;
  readonly maxWidth: number;
  readonly radialSegments: number;
  readonly depthBulge: number;
  readonly widthBulge: number;
  readonly headFlatten: number;
  readonly tailType: 'forked' | 'rounded' | 'fan' | 'truncate';
  readonly tailLen: number;
  readonly tailSpread: number;
  readonly tailFork: number;
  readonly dorsal: FinSpan;
  readonly anal: FinSpan;
  readonly pectoralLen: number;
  readonly pectoralSpread: number;
  readonly barbels: boolean;
  readonly threadPelvic: boolean;
  readonly finColor: number;
  readonly catchScale: number;
}

export const GAME_FORMS: Readonly<Record<GameFishKind, FishForm>> = {
  lele: {
    length: 0.44,
    frontX: 0.24,
    maxHeight: 0.064,
    maxWidth: 0.05,
    radialSegments: 12,
    depthBulge: 0,
    widthBulge: 0.06,
    headFlatten: 0.5,
    tailType: 'rounded',
    tailLen: 0.12,
    tailSpread: 0.95,
    tailFork: 0,
    dorsal: { start: 0.04, end: 0.67, height: 0.36, sweep: 0.3 },
    anal: { start: 0.06, end: 0.48, height: 0.38, sweep: 0.35 },
    pectoralLen: 0.48,
    pectoralSpread: 0.8,
    barbels: true,
    threadPelvic: false,
    finColor: 0x657d8a,
    catchScale: 1.14,
  },
  nila: {
    length: 0.44,
    frontX: 0.24,
    maxHeight: 0.098,
    maxWidth: 0.046,
    radialSegments: 12,
    depthBulge: 0.08,
    widthBulge: 0,
    headFlatten: 0.16,
    tailType: 'forked',
    tailLen: 0.16,
    tailSpread: 1.18,
    tailFork: 0.18,
    dorsal: { start: 0.18, end: 0.75, height: 0.6, sweep: 0.3 },
    anal: { start: 0.22, end: 0.36, height: 0.5, sweep: 0.3 },
    pectoralLen: 0.62,
    pectoralSpread: 0.9,
    barbels: false,
    threadPelvic: false,
    finColor: 0xe68359,
    catchScale: 1.21,
  },
  patin: {
    length: 0.44,
    frontX: 0.24,
    maxHeight: 0.076,
    maxWidth: 0.044,
    radialSegments: 12,
    depthBulge: 0,
    widthBulge: 0,
    headFlatten: 0.22,
    tailType: 'forked',
    tailLen: 0.18,
    tailSpread: 1.22,
    tailFork: 0.56,
    dorsal: { start: 0.45, end: 0.66, height: 0.78, sweep: 0.32 },
    anal: { start: 0.16, end: 0.5, height: 0.36, sweep: 0.25 },
    pectoralLen: 0.58,
    pectoralSpread: 0.85,
    barbels: false,
    threadPelvic: false,
    finColor: 0x759dcc,
    catchScale: 1.32,
  },
  gurame: {
    length: 0.44,
    frontX: 0.24,
    maxHeight: 0.098,
    maxWidth: 0.048,
    radialSegments: 12,
    depthBulge: 0.28,
    widthBulge: 0.08,
    headFlatten: 0.22,
    tailType: 'fan',
    tailLen: 0.14,
    tailSpread: 1.02,
    tailFork: 0,
    dorsal: { start: 0.28, end: 0.72, height: 0.56, sweep: 0.3 },
    anal: { start: 0.16, end: 0.42, height: 0.42, sweep: 0.3 },
    pectoralLen: 0.6,
    pectoralSpread: 0.9,
    barbels: false,
    threadPelvic: true,
    finColor: 0xda8040,
    catchScale: 1.42,
  },
  generic: {
    length: 0.44,
    frontX: 0.24,
    maxHeight: 0.094,
    maxWidth: 0.045,
    radialSegments: 12,
    depthBulge: 0.03,
    widthBulge: 0,
    headFlatten: 0.14,
    tailType: 'forked',
    tailLen: 0.15,
    tailSpread: 1.12,
    tailFork: 0.42,
    dorsal: { start: 0.3, end: 0.66, height: 0.6, sweep: 0.3 },
    anal: { start: 0.22, end: 0.38, height: 0.44, sweep: 0.3 },
    pectoralLen: 0.58,
    pectoralSpread: 0.86,
    barbels: false,
    threadPelvic: false,
    finColor: 0x74808a,
    catchScale: 0.9,
  },
};

export const KOI_FORM: FishForm = {
  length: 0.44,
  frontX: 0.24,
  maxHeight: 0.085,
  maxWidth: 0.044,
  radialSegments: 10,
  depthBulge: 0.2,
  widthBulge: 0.05,
  headFlatten: 0.14,
  tailType: 'fan',
  tailLen: 0.19,
  tailSpread: 1.25,
  tailFork: 0.12,
  dorsal: { start: 0.26, end: 0.74, height: 0.55, sweep: 0.32 },
  anal: { start: 0.18, end: 0.38, height: 0.34, sweep: 0.3 },
  pectoralLen: 0.72,
  pectoralSpread: 0.95,
  barbels: false,
  threadPelvic: false,
  finColor: 0xe8d8c6,
  catchScale: 1,
};

export const KOI_FIN_COLORS: Readonly<Record<KoiPattern, number>> = {
  koi_kohaku: 0xead9c7,
  koi_sanke: 0xe7d6c4,
  koi_showa: 0x5a5853,
  koi_ogon: 0xd39a28,
  koi_tancho: 0xefe0cf,
};

export function buildStations(form: FishForm): FishBodyStation[] {
  const out: FishBodyStation[] = [];
  for (const s of BASE_STATIONS) {
    const bulge = Math.sin(Math.PI * s.t);
    const headF = s.t > 0.62 ? (s.t - 0.62) / 0.38 : 0;
    const depth =
      1 + form.depthBulge * Math.pow(Math.max(0, bulge), 0.9) - form.headFlatten * headF * headF;
    const width = 1 + form.widthBulge * bulge + form.headFlatten * 0.9 * headF * (1 - headF * 0.35);
    out.push({
      t: s.t,
      top: Math.max(0.02, s.top * depth),
      bottom: Math.max(0.02, s.bottom * depth),
      width: Math.max(0.02, s.width * width),
    });
  }
  return out;
}

export function makeTailOutline(form: FishForm): [number, number][] {
  const len = form.tailLen;
  const spread = form.maxHeight * form.tailSpread;
  const rootHalf = Math.min(spread * 0.32, form.maxHeight * 0.36);
  const pts: [number, number][] = [[0.006, rootHalf]];
  if (form.tailType === 'rounded') {
    // Lele memiliki cuping ekor membulat, tanpa sudut tajam seperti kipas gurame.
    for (let i = 1; i <= 9; i++) {
      const angle = Math.PI * i / 10;
      pts.push([-len * (0.52 + 0.48 * Math.sin(angle)), spread * 0.84 * Math.cos(angle)]);
    }
    pts.push([0.006, -rootHalf]);
    return pts;
  }
  pts.push([-len * 0.42, spread * 0.62], [-len * 0.82, spread * 0.92], [-len, spread]);
  if (form.tailType === 'forked') {
    const notchX = -len * (1 - form.tailFork);
    pts.push([-len * 0.82, spread * 0.42], [notchX, 0], [-len * 0.82, -spread * 0.42]);
  } else if (form.tailType === 'fan') {
    pts.push([-len * 1.03, spread * 0.62], [-len * 1.05, 0], [-len * 1.03, -spread * 0.62]);
  } else {
    pts.push([-len * 0.96, spread * 0.55], [-len, 0], [-len * 0.96, -spread * 0.55]);
  }
  pts.push([-len, -spread], [-len * 0.82, -spread * 0.92], [-len * 0.42, -spread * 0.62], [0.006, -rootHalf]);
  return pts;
}

export function makePectoralOutline(len: number, spread: number): [number, number][] {
  return [
    [0.004, 0.008],
    [-len * 0.25, spread * 0.55],
    [-len * 0.72, spread * 0.95],
    [-len, spread * 0.75],
    [-len * 0.92, spread * 0.1],
    [-len * 0.55, -spread * 0.42],
    [-len * 0.12, -spread * 0.5],
    [0.004, -0.008],
  ];
}

export function buildRibbonFinOnBody(
  form: FishForm,
  stations: readonly FishBodyStation[],
  span: FinSpan,
  dorsal: boolean
): BufferGeometry | null {
  if (span.height <= 0.001 || span.end <= span.start) return null;
  const steps = 6;
  const base: [number, number][] = [];
  const tip: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const t = span.start + (span.end - span.start) * f;
    const s = sampleFishBody(stations, t);
    const x = form.frontX - (1 - t) * form.length;
    const yTop = s.top * form.maxHeight;
    const yBottom = -s.bottom * form.maxHeight;
    const envelope = 0.22 + 0.78 * Math.sin(f * Math.PI);
    const height = span.height * form.maxHeight * envelope;
    if (dorsal) {
      base.push([x, yTop - form.maxHeight * 0.03]);
      tip.push([x - height * span.sweep, yTop + height]);
    } else {
      base.push([x, yBottom + form.maxHeight * 0.03]);
      tip.push([x - height * span.sweep, yBottom - height]);
    }
  }
  return buildRibbonFinGeometry(base, tip);
}
