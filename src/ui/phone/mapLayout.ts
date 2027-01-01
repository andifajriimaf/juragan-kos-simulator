import type { FastTravelTargetId, KosMapPlayerPos } from '../../game/core/kosMap.ts';

import { FIELD_EAST_X, LAKE_ROAD_NORTH_Z, LAKE_ROAD_SOUTH_Z } from '../../game/sideZone/lakeMapLayout.ts';

export type MapPinId = FastTravelTargetId | 'kompleks' | 'rumah_juragan';
export type MapZoneId = 'kos' | 'left_lot' | 'market';

export interface MapPoint {
  /** Posisi kiri→kanan pada kanvas peta (persen). */
  readonly left: number;
  /** Posisi atas→bawah pada kanvas peta (persen). */
  readonly top: number;
}

// Diagram kampung memutar zona danau agar kedua akses mengarah ke atas.
// Jalan selatan (Kos) ada di kiri dan jalan utara (Pasar) di kanan.
export function playerMarker(zone: MapZoneId, home: boolean, pos?: KosMapPlayerPos | null): MapPoint {
  if (home) return { left: 30, top: 84 };
  const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
  if (zone === 'left_lot') {
    if (!pos) return { left: 30, top: 44 };
    const fraction = (LAKE_ROAD_SOUTH_Z - pos.z) / (LAKE_ROAD_SOUTH_Z - LAKE_ROAD_NORTH_Z);
    const left = 30 + 36 * clamp(fraction, 0, 1);
    // Jangan menutupi nama lokasi pada dermaga.
    return { left, top: pos.x <= FIELD_EAST_X ? 18 : 44 };
  }
  if (zone === 'market') {
    return { left: clamp(79 + (pos?.x ?? 0) * .72, 62, 94), top: (pos?.z ?? 0) > 14 ? 85 : 70 };
  }
  if (!pos) return { left: 40, top: 54 };
  if (pos.z > 16) return { left: clamp(32 + pos.x * 1.5, 27, 92), top: 84 };
  if (pos.x < -8) return { left: 30, top: 55 };
  return { left: clamp(40 + pos.x * .78, 34, 61), top: pos.z > 6 ? 79 : 54 };
}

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
