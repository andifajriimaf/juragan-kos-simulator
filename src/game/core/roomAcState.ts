// Keadaan AC kamar: kapan perlu diperbaiki & apa efek perbaikannya.
// Murni (tanpa DOM/THREE) supaya label interaksi & aturan skip bisa dites.

import type { RoomState } from '../../types.ts';

/** Di bawah kondisi ini AC dianggap rusak / tidak dingin lagi. */
export const AC_BROKEN_CONDITION = 55;

/** True kalau AC kamar perlu diperbaiki (kondisi rendah atau ada keluhan AC). */
export function roomAcNeedsRepair(room: RoomState | undefined): boolean {
  if (!room || !room.furniture.ac) return false;
  const cmp = room.tenant?.complaint;
  if (cmp && !cmp.resolved && (cmp.kind === 'ac_bocor' || cmp.kind === 'ac')) return true;
  const cond = room.furnitureCondition?.ac ?? 100;
  return cond < AC_BROKEN_CONDITION;
}

/** Perbaiki AC kamar: pulihkan kondisi & selesaikan keluhan AC. True kalau ada yang diperbaiki. */
export function repairRoomAc(room: RoomState | undefined): boolean {
  if (!room || !room.furniture.ac) return false;
  let fixed = false;
  if (room.furnitureCondition) {
    room.furnitureCondition.ac = 100;
    fixed = true;
  }
  const cmp = room.tenant?.complaint;
  if (cmp && !cmp.resolved && (cmp.kind === 'ac_bocor' || cmp.kind === 'ac')) {
    cmp.resolved = true;
    fixed = true;
  }
  return fixed;
}
