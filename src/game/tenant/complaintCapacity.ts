// Kapasitas keluhan aktif per kos (P4-23 & P4-24).
//
// Dulu satu keluhan aktif memblokir SEMUA penghuni (`hasAnyActive`), sehingga kos 12
// kamar tetap hanya punya 1 keluhan sekaligus — terasa tidak wajar dan membuat masalah
// kamar lain tidak pernah muncul. Sekarang jumlah slot keluhan mengikuti jumlah penghuni:
// 1–3 penghuni = 1 slot, 4–6 = 2, 7–9 = 3, 10–12 = 4. Tiap penghuni tetap hanya punya
// satu keluhan aktif (struktur `tenant.complaint`), dan maksimal 1 keluhan baru per hari.
// Pure logic, tanpa DOM/Three.js.

import type { RoomState } from '../../types.ts';

/** Slot keluhan minimal walau kos baru berisi 1 penghuni. */
export const COMPLAINT_MIN_SLOTS = 1;
/** Slot keluhan maksimal agar HP tidak dibanjiri notifikasi di kos 12 kamar. */
export const COMPLAINT_MAX_SLOTS = 4;
/** Setiap 3 penghuni menambah 1 slot keluhan. */
export const COMPLAINT_TENANTS_PER_SLOT = 3;
/** Jumlah maksimal keluhan baru yang lahir dalam satu hari permainan. */
export const COMPLAINT_MAX_NEW_PER_DAY = 1;

/** Slot keluhan aktif yang wajar untuk jumlah penghuni saat ini (1..4). */
export function complaintCapacity(occupiedCount: number): number {
  const occupied = Math.max(0, Math.trunc(occupiedCount));
  if (occupied <= 0) return 0;
  const slots = COMPLAINT_MIN_SLOTS + Math.floor((occupied - 1) / COMPLAINT_TENANTS_PER_SLOT);
  return Math.max(COMPLAINT_MIN_SLOTS, Math.min(COMPLAINT_MAX_SLOTS, slots));
}

function occupiedRooms(rooms: readonly RoomState[]): RoomState[] {
  return rooms.filter((r) => r.tenant !== null);
}

/** Berapa keluhan yang sedang aktif (belum diselesaikan) di seluruh kamar. */
export function countActiveComplaints(rooms: readonly RoomState[]): number {
  return occupiedRooms(rooms).filter((r) => r.tenant?.complaint && !r.tenant.complaint.resolved).length;
}

/** Apakah masih ada ruang untuk keluhan baru hari ini. */
export function canSpawnComplaint(rooms: readonly RoomState[]): boolean {
  const occupied = occupiedRooms(rooms);
  if (occupied.length === 0) return false;
  return countActiveComplaints(rooms) < complaintCapacity(occupied.length);
}

/** Kamar yang boleh menerima keluhan baru: berpenghuni & belum punya keluhan aktif. */
export function complaintCandidates(rooms: readonly RoomState[]): RoomState[] {
  return occupiedRooms(rooms).filter((r) => !r.tenant?.complaint || r.tenant.complaint.resolved);
}

/**
 * Jeda antar-kemungkinan keluhan baru (detik). Kos yang lebih ramai sedikit lebih cepat
 * karena lebih banyak orang memakai fasilitas, tetapi tetap dibatasi kapasitas slot.
 */
export function complaintCheckIntervalSec(occupiedCount: number): number {
  if (occupiedCount >= 10) return 50;
  if (occupiedCount >= 7) return 55;
  if (occupiedCount >= 4) return 60;
  return 65;
}
