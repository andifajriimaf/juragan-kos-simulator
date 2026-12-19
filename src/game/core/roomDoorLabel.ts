// Info label pintu kamar: nama penyewa & sisa hari sewa (hanya untuk kamar
// yang terisi). Murni tanpa DOM/Three.js supaya mudah dites dan dipakai ulang
// oleh label HUD di atas pintu kamar.

import type { GameState } from '../../types.ts';
import { nextRentBillDay } from '../../data/economyConfig.ts';

export interface RoomDoorInfo {
  roomId: number;
  tenantName: string;
  /** Sisa hari sampai tagihan sewa berikutnya (0 = jatuh tempo hari ini / sudah lewat). */
  daysLeft: number;
}

/** Data ringkas pintu kamar terisi; `null` kalau kamar kosong atau indeks tidak valid. */
export function getRoomDoorInfo(state: GameState, roomIndex: number): RoomDoorInfo | null {
  const room = state.rooms[roomIndex];
  const tenant = room?.tenant;
  if (!room || !tenant) return null;
  const billDay = tenant.nextBillDay ?? nextRentBillDay(state.day);
  const daysLeft = Math.max(0, billDay - state.day);
  return {
    roomId: room.id,
    tenantName: tenant.name,
    daysLeft,
  };
}

/** Teks ringkas sisa hari sewa untuk label pintu kamar. */
export function formatRoomDoorDaysLeft(daysLeft: number): string {
  const days = Math.max(0, Math.round(daysLeft));
  return `Sisa sewa ${days} hari`;
}
