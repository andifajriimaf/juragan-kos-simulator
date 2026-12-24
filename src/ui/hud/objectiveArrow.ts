import { pinTarget } from '../../game/core/questAgenda.ts';
// Panah arah tepi layar tipis (off-screen objective indicator) untuk 1 objektif aktif.
// Pure math + zero per-frame allocation (tidak membuat Vector3/Matrix4 baru di render loop).

import type { GameState } from '../../types.ts';
import { computeHudAlerts } from '../../game/economy/roomRent.ts';
import { getBagStatus } from '../../game/sideZone/bagRules.ts';
import { getRoomCenterX } from '../../game/tenant/tenantSchedule.ts';
import type { HudZoneId } from './updateHud.ts';

export interface ObjectiveWorldTarget {
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface OffscreenArrowResult {
  readonly visible: boolean;
  readonly leftPx: number;
  readonly topPx: number;
  readonly angleDeg: number;
}

/**
 * Tentukan 1 titik target dunia paling relevan untuk panah arah tipis (di zona aktif).
 * Mengembalikan null bila tidak ada target mendesak di zona saat ini.
 */
export function resolveActiveObjectiveTarget(
  state: GameState,
  zone: HudZoneId
): ObjectiveWorldTarget | null {
  if (zone === 'left_lot') {
    const bag = getBagStatus(state);
    if (bag.used > 0) return { label: 'Kotak Kirim', x: -3.45, y: 1.0, z: 3.25 };
    return { label: 'Kebun & Danau', x: -2.5, y: 0.9, z: -1.5 };
  }
  if (zone === 'market') {
    return { label: 'Kios Pasar', x: 0, y: 1.2, z: -3.5 };
  }
  const tracked = pinTarget(state);
  if (tracked) return tracked;
  // Zona utama KosKita
  const alerts = computeHudAlerts(state);
  if (alerts.hasProspective || alerts.hasRival || alerts.hasOjol) {
    return { label: 'Gerbang Kos', x: 0, y: 1.3, z: 7.4 };
  }
  const activeTrash = state.trashSpots.find((t) => t.active);
  if (activeTrash) {
    return { label: 'Sampah', x: activeTrash.x, y: 0.6, z: activeTrash.z };
  }
  const brokenIdx = state.rooms.findIndex((r) => r.lampBroken);
  if (brokenIdx >= 0) {
    const brokenLamp = state.rooms[brokenIdx];
    const roomX = getRoomCenterX(brokenIdx);
    const isFloor2 = brokenLamp.floor === 2 || (brokenLamp.id >= 200 && brokenLamp.id < 300) || brokenLamp.id >= 400;
    const roomY = isFloor2 ? 4.4 : 1.4;
    return { label: `Kamar ${brokenLamp.id}`, x: roomX, y: roomY, z: -3.6 };
  }
  return null;
}

/**
 * Hitung posisi tepi layar & sudut panah dari koordinat NDC hasil proyeksi kamera (`ndcX`, `ndcY`, `behind`).
 * Tidak melakukan alokasi selain objek hasil kecil (atau dapat dibandingkan oleh pemanggil sebelum update DOM).
 */
export function computeOffscreenArrow(
  ndcX: number,
  ndcY: number,
  behindCamera: boolean,
  viewportW: number,
  viewportH: number,
  marginPx = 38
): OffscreenArrowResult {
  const onScreen = !behindCamera && Math.abs(ndcX) <= 0.92 && Math.abs(ndcY) <= 0.88;
  if (onScreen || viewportW <= 0 || viewportH <= 0) {
    return { visible: false, leftPx: 0, topPx: 0, angleDeg: 0 };
  }
  const halfW = Math.max(24, viewportW * 0.5 - marginPx);
  const halfH = Math.max(24, viewportH * 0.5 - marginPx);
  let dx = behindCamera ? -ndcX : ndcX;
  let dy = behindCamera ? -ndcY : ndcY;
  // NDC Y positif ke atas, layar CSS Y positif ke bawah; proyeksikan ke ruang piksel layar agar aspek rasio akurat
  let sx = dx * halfW;
  let sy = -dy * halfH;
  const len = Math.hypot(sx, sy);
  if (len < 1e-4) {
    sx = 0;
    sy = 1;
  } else {
    sx /= len;
    sy /= len;
  }
  const scaleX = Math.abs(sx) > 1e-4 ? halfW / Math.abs(sx) : Number.POSITIVE_INFINITY;
  const scaleY = Math.abs(sy) > 1e-4 ? halfH / Math.abs(sy) : Number.POSITIVE_INFINITY;
  const dist = Math.min(scaleX, scaleY);
  const leftPx = Math.round(viewportW * 0.5 + sx * dist);
  const topPx = Math.round(viewportH * 0.5 + sy * dist);
  const angleDeg = Math.round((Math.atan2(sy, sx) * 180) / Math.PI);
  return { visible: true, leftPx, topPx, angleDeg };
}
