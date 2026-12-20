// Info label pintu kamar: nama penyewa, sisa hari sewa, & indikator kondisi
// kamar (hanya untuk kamar yang terisi). Murni tanpa DOM/Three.js supaya mudah
// dites dan dipakai ulang oleh label HUD di atas pintu kamar.

import type { FurnitureType, GameState, RoomState } from '../../types.ts';
import { nextRentBillDay } from '../../data/economyConfig.ts';
import { ALL_FURNITURE_TYPES } from './furniture.ts';

export type RoomDoorConditionSeverity = 'ok' | 'warn' | 'danger';

export interface RoomDoorInfo {
  roomId: number;
  tenantName: string;
  /** Sisa hari sampai tagihan sewa berikutnya (0 = jatuh tempo hari ini / sudah lewat). */
  daysLeft: number;
  /** Tag singkat kondisi kerusakan/keausan kamar (`null` bila prima). */
  conditionTag: string | null;
  /** Tingkat keparahan indikator kondisi kamar. */
  conditionSeverity: RoomDoorConditionSeverity;
}

const COND_OK: Readonly<{ tag: string | null; severity: RoomDoorConditionSeverity }> = {
  tag: null,
  severity: 'ok',
};
const COND_LAMP: Readonly<{ tag: string | null; severity: RoomDoorConditionSeverity }> = {
  tag: '⚡ Lampu Putus',
  severity: 'danger',
};
const COND_LEAK: Readonly<{ tag: string | null; severity: RoomDoorConditionSeverity }> = {
  tag: '💧 Bocor',
  severity: 'danger',
};
const COND_SERVICE: Readonly<{ tag: string | null; severity: RoomDoorConditionSeverity }> = {
  tag: '🔧 Perlu Servis',
  severity: 'warn',
};
const COND_WORN: Readonly<{ tag: string | null; severity: RoomDoorConditionSeverity }> = {
  tag: '⚠ Mulai Aus',
  severity: 'warn',
};

/** Hitung ringkasan kondisi fisik kamar untuk indikator pintu & HUD (zero-allocation). */
export function getRoomConditionIndicator(
  room: Pick<RoomState, 'lampBroken' | 'furniture' | 'furnitureCondition' | 'tenant'>
): Readonly<{ tag: string | null; severity: RoomDoorConditionSeverity }> {
  const cmp = room.tenant?.complaint;
  const unresolvedCmp = cmp && !cmp.resolved ? cmp : null;
  if (room.lampBroken || unresolvedCmp?.kind === 'mati_lampu') {
    return COND_LAMP;
  }
  if (unresolvedCmp?.kind === 'ac_bocor' || unresolvedCmp?.kind === 'plafon_rusak') {
    return COND_LEAK;
  }
  let minCond = 100;
  const condMap = room.furnitureCondition;
  if (condMap) {
    for (let i = 0; i < ALL_FURNITURE_TYPES.length; i++) {
      const ft: FurnitureType = ALL_FURNITURE_TYPES[i];
      if (!room.furniture[ft]) continue;
      const val = condMap[ft];
      if (typeof val === 'number' && val < minCond) {
        minCond = val;
      }
    }
  }
  if (minCond < 30 || (unresolvedCmp && (unresolvedCmp.repairCost ?? 0) > 0)) {
    return COND_SERVICE;
  }
  if (minCond < 60) {
    return COND_WORN;
  }
  return COND_OK;
}

/** Data ringkas pintu kamar terisi; `null` kalau kamar kosong atau indeks tidak valid. */
export function getRoomDoorInfo(state: GameState, roomIndex: number): RoomDoorInfo | null {
  const room = state.rooms[roomIndex];
  const tenant = room?.tenant;
  if (!room || !tenant) return null;
  const billDay = tenant.nextBillDay ?? nextRentBillDay(state.day);
  const daysLeft = Math.max(0, billDay - state.day);
  const cond = getRoomConditionIndicator(room);
  return {
    roomId: room.id,
    tenantName: tenant.name,
    daysLeft,
    conditionTag: cond.tag,
    conditionSeverity: cond.severity,
  };
}

/** Teks ringkas sisa hari sewa (+ tag kondisi bila ada) untuk label pintu kamar. */
export function formatRoomDoorDaysLeft(daysLeft: number, conditionTag?: string | null): string {
  const days = Math.max(0, Math.round(daysLeft));
  const base = `Sisa sewa ${days} hari`;
  return conditionTag ? `${base} · ${conditionTag}` : base;
}
