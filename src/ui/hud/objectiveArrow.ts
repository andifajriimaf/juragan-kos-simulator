// Panah arah tepi layar tipis (off-screen objective indicator) untuk 1 objektif aktif.
// Pure math + zero per-frame allocation (tidak membuat Vector3/Matrix4 baru di render loop).

import type { GameState } from '../../types.ts';
import { isRivalSomadStageReady } from '../../game/economy/roomRent.ts';
import { fillPinTarget } from '../../game/core/questAgenda.ts';
import { getBagUsedCount } from '../../game/sideZone/bagRules.ts';
import { getRoomCenterX } from '../../game/tenant/tenantSchedule.ts';
import type { HudZoneId } from './updateHud.ts';

export interface ObjectiveWorldTarget {
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** True bila target berasal dari pin tugas harian (panah ikut menampilkan jarak). */
  readonly pinned?: boolean;
}

/** Versi mutable dari target agar pemanggil per-frame bisa memakai ulang satu objek scratch. */
export interface MutableObjectiveWorldTarget {
  label: string;
  x: number;
  y: number;
  z: number;
  pinned?: boolean;
}

export interface OffscreenArrowResult {
  readonly visible: boolean;
  readonly leftPx: number;
  readonly topPx: number;
  readonly angleDeg: number;
}

/** Versi mutable dari hasil panah untuk scratch per-frame. */
export interface MutableOffscreenArrowResult {
  visible: boolean;
  leftPx: number;
  topPx: number;
  angleDeg: number;
}

function setTarget(out: MutableObjectiveWorldTarget, label: string, x: number, y: number, z: number): true {
  out.label = label;
  out.x = x;
  out.y = y;
  out.z = z;
  return true;
}

/**
 * Isi `out` dengan 1 titik target dunia paling relevan untuk panah arah tipis (di zona aktif).
 * Mengembalikan false bila tidak ada target mendesak — tanpa mengalokasikan objek per frame.
 */
export function fillActiveObjectiveTarget(
  state: GameState,
  zone: HudZoneId,
  out: MutableObjectiveWorldTarget
): boolean {
  if (zone === 'left_lot') {
    out.pinned = false;
    if (getBagUsedCount(state) > 0) return setTarget(out, 'Kotak Kirim', -3.45, 1.0, 3.25);
    return setTarget(out, 'Kebun & Danau', -2.5, 0.9, -1.5);
  }
  if (zone === 'market') {
    out.pinned = false;
    return setTarget(out, 'Kios Pasar', 0, 1.2, -3.5);
  }
  if (fillPinTarget(state, out)) {
    out.pinned = true;
    return true;
  }
  out.pinned = false;
  // Zona utama KosKita: cek alert langsung tanpa computeHudAlerts() (yang mengalokasikan array filter).
  const hasProspective = Boolean(state.prospectiveTenant);
  const hasOjol = Boolean(state.ojolOrder?.active && !state.ojolOrder.pickedUp);
  const hasRival = isRivalSomadStageReady(state.story, state.upgrades, state.rating);
  if (hasProspective || hasRival || hasOjol) {
    return setTarget(out, 'Gerbang Kos', 0, 1.3, 7.4);
  }
  const trashSpots = state.trashSpots;
  for (let i = 0; i < trashSpots.length; i++) {
    const t = trashSpots[i];
    if (t.active) return setTarget(out, 'Sampah', t.x, 0.6, t.z);
  }
  const rooms = state.rooms;
  for (let i = 0; i < rooms.length; i++) {
    const brokenLamp = rooms[i];
    if (!brokenLamp.lampBroken) continue;
    const roomX = getRoomCenterX(i);
    const isFloor2 = brokenLamp.floor === 2 || (brokenLamp.id >= 200 && brokenLamp.id < 300) || brokenLamp.id >= 400;
    const roomY = isFloor2 ? 4.4 : 1.4;
    return setTarget(out, `Kamar ${brokenLamp.id}`, roomX, roomY, -3.6);
  }
  return false;
}

/**
 * Tentukan 1 titik target dunia paling relevan untuk panah arah tipis (di zona aktif).
 * Mengembalikan null bila tidak ada target mendesak di zona saat ini.
 */
export function resolveActiveObjectiveTarget(
  state: GameState,
  zone: HudZoneId
): ObjectiveWorldTarget | null {
  const out: MutableObjectiveWorldTarget = { label: '', x: 0, y: 0, z: 0 };
  return fillActiveObjectiveTarget(state, zone, out) ? out : null;
}

/**
 * Isi `out` dengan posisi tepi layar & sudut panah dari koordinat NDC hasil proyeksi kamera.
 * Tanpa alokasi objek: pemanggil memakai ulang `out` tiap frame.
 */
export function computeOffscreenArrowInto(
  ndcX: number,
  ndcY: number,
  behindCamera: boolean,
  viewportW: number,
  viewportH: number,
  out: MutableOffscreenArrowResult,
  marginPx = 38
): void {
  const onScreen = !behindCamera && Math.abs(ndcX) <= 0.92 && Math.abs(ndcY) <= 0.88;
  if (onScreen || viewportW <= 0 || viewportH <= 0) {
    out.visible = false;
    out.leftPx = 0;
    out.topPx = 0;
    out.angleDeg = 0;
    return;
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
  out.visible = true;
  out.leftPx = Math.round(viewportW * 0.5 + sx * dist);
  out.topPx = Math.round(viewportH * 0.5 + sy * dist);
  out.angleDeg = Math.round((Math.atan2(sy, sx) * 180) / Math.PI);
}

/**
 * Hitung posisi tepi layar & sudut panah dari koordinat NDC hasil proyeksi kamera.
 * Mengembalikan objek hasil baru; jalur render loop memakai `computeOffscreenArrowInto`.
 */
export function computeOffscreenArrow(
  ndcX: number,
  ndcY: number,
  behindCamera: boolean,
  viewportW: number,
  viewportH: number,
  marginPx = 38
): OffscreenArrowResult {
  const out: MutableOffscreenArrowResult = { visible: false, leftPx: 0, topPx: 0, angleDeg: 0 };
  computeOffscreenArrowInto(ndcX, ndcY, behindCamera, viewportW, viewportH, out, marginPx);
  return out;
}
