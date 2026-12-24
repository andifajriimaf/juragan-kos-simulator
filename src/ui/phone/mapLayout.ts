// Tata letak peta ilustrasi Peta Kos: koordinat persen tiap pin di atas kanvas
// bergambar (viewBox 640×256) + tipe zona aktif untuk penanda "Kamu".

import type { FastTravelTargetId } from '../../game/core/kosMap.ts';

export type MapPinId = FastTravelTargetId | 'kompleks' | 'rumah_juragan';
export type MapZoneId = 'kos' | 'left_lot' | 'market';

export interface MapPoint {
  /** Posisi kiri→kanan pada kanvas peta (persen). */
  readonly left: number;
  /** Posisi atas→bawah pada kanvas peta (persen). */
  readonly top: number;
}

/** Koordinat pin diselaraskan dengan ilustrasi di `mapIllustration.ts`. */
export const MAP_PIN_POINTS: Readonly<Record<MapPinId, MapPoint>> = {
  pasar: { left: 8, top: 35 },
  lahan_kiri: { left: 19, top: 76 },
  rumah_juragan: { left: 20, top: 48 },
  kompleks: { left: 50, top: 6 },
  laundry: { left: 83, top: 27 },
  warung_pecel: { left: 82, top: 64 },
  gerbang: { left: 50, top: 84 },
};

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
