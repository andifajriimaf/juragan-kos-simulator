import type { FastTravelTargetId, KosMapPlayerPos } from '../../game/core/kosMap.ts';

import { FIELD_EAST_X } from '../../game/sideZone/lakeMapLayout.ts';
import { PIER_NORTH, PIER_SOUTH, PIER_WEST, PIER_EAST } from '../../game/sideZone/pierLayout.ts';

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
    // Kedua jalan batu mengikuti tepi danau, dermaga kayu menghubungkan keduanya.
    const fraction = (PIER_SOUTH - pos.z) / (PIER_SOUTH - PIER_NORTH);
    const left = 30 + 36 * clamp(fraction, 0, 1);
    if (fraction < 0 || fraction > 1) {
      return { left, top: clamp(25 + (pos.x - (PIER_WEST + PIER_EAST) / 2) * 5, 22, 44) };
    }
    if (pos.x >= PIER_WEST && pos.x <= PIER_EAST) return { left, top: 25 };
    return { left: clamp(left, 35, 61), top: pos.x <= FIELD_EAST_X ? 18 : 44 };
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
