// Tata letak peta ilustrasi Peta Kos: koordinat persen tiap pin, baris jendela
// kamar di fasad blok, dan pita halaman di atas kanvas bergambar (viewBox
// 640×240) + tipe zona aktif untuk penanda "Kamu".

import type { FastTravelTargetId, KosMapBlock } from '../../game/core/kosMap.ts';

export type MapPinId = FastTravelTargetId | 'kompleks' | 'rumah_juragan';
export type MapZoneId = 'kos' | 'left_lot' | 'market';

export interface MapPoint {
  /** Posisi kiri→kanan pada kanvas peta (persen). */
  readonly left: number;
  /** Posisi atas→bawah pada kanvas peta (persen). */
  readonly top: number;
}

/** Wilayah persen satu baris kamar di fasad bangunan (selaras ilustrasi). */
export interface MapFloorRect extends MapPoint {
  readonly width: number;
}

export type MapFloorKey = `${KosMapBlock}-1` | `${KosMapBlock}-2`;

/** Koordinat pin diselaraskan dengan ilustrasi di `mapIllustration.ts` (640×240). */
export const MAP_PIN_POINTS: Readonly<Record<MapPinId, MapPoint>> = {
  lahan_kiri: { left: 10, top: 22 },
  pasar: { left: 9, top: 63 },
  kompleks: { left: 50, top: 8 },
  laundry: { left: 88, top: 35 },
  gerbang: { left: 50, top: 67 },
  rumah_juragan: { left: 43.5, top: 90 },
  warung_pecel: { left: 61, top: 90 },
};

/** Baris jendela kamar menempel di dinding Blok A/B (persen kanvas 640×240). */
export const MAP_FLOOR_RECTS: Readonly<Record<MapFloorKey, MapFloorRect>> = {
  'A-1': { left: 23.75, top: 35, width: 23.125 },
  'A-2': { left: 23.75, top: 20.8, width: 23.125 },
  'B-1': { left: 50.94, top: 35, width: 23.125 },
  'B-2': { left: 50.94, top: 20.8, width: 23.125 },
};

/** Pita halaman & teras depan kos untuk penanda "Kamu" saat di luar kamar. */
export const MAP_YARD_RECT = { left: 21.25, top: 52, width: 56.25, height: 12 } as const;

const MAP_PIN_ID_SET: ReadonlySet<string> = new Set<string>([
  'gerbang',
  'lahan_kiri',
  'pasar',
  'laundry',
  'warung_pecel',
  'kompleks',
  'rumah_juragan',
]);

export function isMapPinId(value: string | null | undefined): value is MapPinId {
  return typeof value === 'string' && MAP_PIN_ID_SET.has(value);
}
