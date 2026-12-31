// Alasan singkat saat objek terdekat tidak bisa dipakai (objek sedang dilewati aturan
// `isInteractionSkipped`). Murni: tanpa DOM/THREE, dipakai tiap frame dari raycast.
// Hanya mengembalikan alasan untuk penghalang yang jelas (kunci/fase/keadaan),
// bukan sekadar "terlalu jauh" supaya label bawah tidak berisik.

import type { GameState, InteractableInfo } from '../../types.ts';
import { WALK_AREA } from '../../world/walkArea.ts';
import { isPlayerOnFishingPier } from '../sideZone/gardenAnimState.ts';
import type { InteractionProbe } from './interactionRules.ts';
import { isInsideOwnerRoomBounds } from './ownerRoom.ts';

export function interactionUnavailableReason(
  info: InteractableInfo,
  state: Pick<GameState, 'rooms' | 'upgrades' | 'tenantsServed' | 'bannerInstalled' | 'ownerHouse'>,
  probe: InteractionProbe
): string | null {
  const p = probe.player;

  if (info.kind === 'lake_bench') return null;

  if (info.kind === 'furniture_slot') return 'Pasang furnitur lewat HP → Toko Online';

  if (info.kind === 'elevator') {
    if (!state.upgrades.lantai_2 || !state.upgrades.lahan_baru) return 'Lift belum aktif — buka Lantai 2 dulu';
    // Lift yang salah lantai: pemain di Lt.2 tapi yang terdekat lift Lt.1 (atau sebaliknya).
    const onFloor2 = p.y > 1.8;
    if (info.id === 'elevator_f1' && onFloor2) return 'Naik lift dulu ke Lt.1';
    if (info.id === 'elevator_f2' && !onFloor2) return 'Naik lift dulu ke Lt.2';
    return null;
  }

  if (info.kind === 'banner_kos') {
    if (state.bannerInstalled) return 'Spanduk TERIMA KOS sudah terpasang';
    const anyTenant = state.rooms.some((r) => r.tenant !== null);
    const bannerUnlocked = state.tenantsServed > 0 || anyTenant;
    if (!bannerUnlocked) return 'Terima penghuni pertama dulu';
    if (!state.rooms.some((r) => !r.tenant)) return 'Kamar penuh — belum ada kamar kosong';
    return null;
  }

  if (info.kind === 'garden_bench') {
    const rightYardMaxX = state.upgrades.lahan_baru
      ? WALK_AREA.yardMaxXWithBlockB
      : WALK_AREA.yardMaxXWithoutBlockB;
    if (p.z > WALK_AREA.yardMaxZ || p.x < WALK_AREA.yardMinX || p.x > rightYardMaxX) {
      return 'Bangku taman cuma bisa dipakai di halaman';
    }
    return null;
  }

  if (info.kind === 'adjacent_lot_sale') {
    return state.upgrades.lahan_baru ? 'Lahan Blok B sudah jadi milikmu' : null;
  }

  if (info.kind === 'placed_plant') {
    return probe.carryingPlant ? 'Turunkan tanaman yang sedang dibawa dulu' : null;
  }

  if (info.kind === 'owner_room_entry') {
    return isInsideOwnerRoomBounds(p.x, p.z, state.ownerHouse?.house) ? 'Sudah di dalam Rumah Juragan' : null;
  }
  if (
    info.kind === 'owner_room_exit' ||
    info.kind === 'owner_room_bed' ||
    info.kind === 'owner_room_desk' ||
    info.kind === 'owner_room_activity' ||
    info.kind === 'owner_room_switch'
  ) {
    return isInsideOwnerRoomBounds(p.x, p.z, state.ownerHouse?.house) ? null : 'Masuk ke Rumah Juragan dulu';
  }

  // Pemain di dalam kamar: objek luar tidak boleh mencuri fokus lewat dinding.
  if (
    info.kind !== 'door' &&
    p.z < WALK_AREA.frontWallZ &&
    probe.worldPos &&
    probe.worldPos.z > WALK_AREA.outsideFrontWallZ
  ) {
    return 'Objek di luar kamar — keluar dulu';
  }

  if (info.kind === 'wifi' || info.kind === 'notice_board') {
    const wallZ = probe.worldPos ? probe.worldPos.z - 0.12 : -3.55;
    if (p.z < wallZ) return 'Ada di balik dinding — keluar dari kamar dulu';
    return null;
  }

  if (info.kind === 'lamp') {
    // Sakelar lampu ada di dinding DALAM kamar.
    if (p.z > -3.72) return 'Masuk ke kamar dulu';
    return null;
  }

  if (info.kind === 'street_npc') {
    if (probe.isSitting) return 'Berdiri dulu untuk mengobrol';
    if (probe.worldPos && p.z < 5.95 && probe.worldPos.z > WALK_AREA.roadZ) {
      return 'Pagar depan menghalangi — dekati dari trotoar';
    }
    return null;
  }

  if (info.kind === 'ojol_courier') {
    return probe.ojolReadyForPickup ? null : 'Tunggu kurir berhenti & buka bagasi';
  }

  if (info.kind === 'left_lot_fishing_spot') {
    return !probe.isSitting && isPlayerOnFishingPier(p.x, p.z) ? null : 'Berdiri di dek dermaga untuk memancing';
  }

  return null;
}
