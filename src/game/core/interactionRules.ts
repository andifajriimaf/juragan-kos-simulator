// Aturan "objek ini boleh dipakai atau tidak" — dulu di dalam main.ts (tidak bisa dites).
// Murni: semua masukan datang dari parameter, tanpa DOM/THREE.

import type { GameState, InteractableInfo } from '../../types';
import { WALK_AREA } from '../../world/walkArea.ts';
import { canUseLakeBench, getLakeBench } from '../sideZone/lakeBenchLayout.ts';
import { isPlayerOnFishingPier } from '../sideZone/gardenAnimState.ts';
import { roomAcNeedsRepair } from './roomAcState.ts';
import { isInsideOwnerRoomBounds } from './ownerRoom.ts';

export interface InteractionProbe {
  player: { x: number; y: number; z: number };
  isSitting: boolean;
  /** Posisi dunia objek hasil raycast (bisa tidak ada untuk interaksi lewat daftar). */
  worldPos?: { x: number; y: number; z: number };
  /** Jarak pemain→objek kalau pemanggil sudah menghitungnya. */
  dist?: number;
  /** Juragan sedang membawa pohon (stok tanaman). */
  carryingPlant: boolean;
  /** Ojol sudah berhenti & buka bagasi, siap menerima paket. */
  ojolReadyForPickup: boolean;
}

/**
 * True kalau objek ini harus DIABAIKAN: disembunyikan dari prompt & tidak bisa dipakai,
 * karena kondisi pemain/objek belum memenuhi.
 */
export function isInteractionSkipped(
  info: InteractableInfo,
  state: Pick<GameState, 'rooms' | 'upgrades' | 'tenantsServed' | 'bannerInstalled' | 'ownerHouse'>,
  probe: InteractionProbe
): boolean {
  const p = probe.player;
  if (info.kind === 'lake_bench') {
    const bench = getLakeBench(info.id);
    return !bench || !canUseLakeBench(bench, p.x, p.z, probe.isSitting);
  }
  // Pasang furnitur lewat HP Toko Online saja (berlaku semua blok)
  if (info.kind === 'furniture_slot') return true;

  if (info.kind === 'elevator') {
    if (!state.upgrades.lantai_2 || !state.upgrades.lahan_baru || !state.upgrades.lift) return true;
    const onFloor2 = p.y > 1.8;
    if (info.id === 'elevator_f1' && onFloor2) return true;
    if (info.id === 'elevator_f2' && !onFloor2) return true;
  }

  const anyTenant = state.rooms.some((r) => r.tenant !== null);
  const hasEmptyRoom = state.rooms.some((r) => !r.tenant);
  const bannerUnlocked = state.tenantsServed > 0 || anyTenant;
  if (info.kind === 'banner_kos' && (!bannerUnlocked || state.bannerInstalled || !hasEmptyRoom)) return true;

  if (info.kind === 'garden_bench') {
    // Batas halaman diambil dari walkArea (satu sumber) supaya area yang bisa didatangi
    // pemain sama dengan area yang interaksinya hidup.
    const rightYardMaxX = state.upgrades.lahan_baru
      ? WALK_AREA.yardMaxXWithBlockB
      : WALK_AREA.yardMaxXWithoutBlockB;
    if (p.z > WALK_AREA.yardMaxZ || p.x < WALK_AREA.yardMinX || p.x > rightYardMaxX) return true;
  }

  if (info.kind === 'adjacent_lot_sale' && Boolean(state.upgrades.lahan_baru)) return true;
  if (info.kind === 'placed_plant' && probe.carryingPlant) return true;

  // Rumah Juragan: pintu masuk hanya di luar rumah; pintu keluar, kasur, meja, & saklar hanya di dalam.
  if (info.kind === 'owner_room_entry') {
    if (isInsideOwnerRoomBounds(p.x, p.z, state.ownerHouse?.house)) return true;
    // Dari dalam kamar kos (di balik dinding teras) pintu rumah tidak bisa dijangkau.
    return p.z < WALK_AREA.frontWallZ;
  }
  if (
    info.kind === 'owner_room_exit' ||
    info.kind === 'owner_room_bed' ||
    info.kind === 'owner_room_desk' ||
    info.kind === 'owner_room_activity' ||
    info.kind === 'owner_room_switch'
  ) {
    return !isInsideOwnerRoomBounds(p.x, p.z, state.ownerHouse?.house);
  }

  // Saat Juragan di dalam kamar (di balik dinding depan), objek luar (sapu halaman,
  // bangku, galon, warga luar, dll.) tidak boleh mencuri fokus lewat dinding.
  if (
    info.kind !== 'door' &&
    p.z < WALK_AREA.frontWallZ &&
    probe.worldPos &&
    probe.worldPos.z > WALK_AREA.outsideFrontWallZ
  ) {
    return true;
  }

  if (info.kind === 'wifi') {
    // Router di dinding teras — jangan terpicu dari dalam kamar di baliknya.
    const wallZ = probe.worldPos ? probe.worldPos.z - 0.12 : -3.55;
    if (p.z < wallZ) return true;
  }

  if (info.kind === 'notice_board') {
    // Papan pengumuman di dinding teras — jangan terpicu dari dalam kamar di baliknya.
    const wallZ = probe.worldPos ? probe.worldPos.z - 0.12 : -3.5;
    if (p.z < wallZ) return true;
  }

  if (info.kind === 'lamp') {
    // Saklar lampu ada di dinding DALAM kamar — hanya muncul saat Juragan benar-benar di dalam.
    if (p.z > -3.72) return true;
    const room = info.roomIndex !== undefined ? state.rooms[info.roomIndex] : undefined;
    const isBroken = Boolean(room?.lampBroken);
    if (probe.worldPos) {
      const dx = probe.worldPos.x - p.x;
      if (Math.abs(dx) > 1.85) return true;
      const maxLampDist = isBroken ? 2.2 : 1.65;
      if (Math.hypot(dx, probe.worldPos.z - p.z) > maxLampDist) return true;
    }
  }

  if (info.kind === 'bed_sleep') {
    // Kasur ada di dalam kamar: hanya muncul saat Juragan benar-benar di dalam & dekat kasur.
    if (p.z > -3.72) return true;
    const room = info.roomIndex !== undefined ? state.rooms[info.roomIndex] : undefined;
    if (!room) return true;
    if (probe.worldPos) {
      const dx = probe.worldPos.x - p.x;
      if (Math.abs(dx) > 1.85) return true;
      if (Math.hypot(dx, probe.worldPos.z - p.z) > 2.45) return true;
    }
    return false;
  }

  if (info.kind === 'ac') {
    // AC kamar: tombol "Perbaiki AC" hanya saat AC rusak & pemain di dalam kamar dekat AC.
    const room = info.roomIndex !== undefined ? state.rooms[info.roomIndex] : undefined;
    if (!roomAcNeedsRepair(room)) return true;
    if (p.z > -3.72) return true;
    if (probe.worldPos) {
      const dx = probe.worldPos.x - p.x;
      if (Math.abs(dx) > 2.25) return true;
      if (Math.hypot(dx, probe.worldPos.z - p.z) > 2.65) return true;
    }
    return false;
  }

  if (info.kind === 'street_npc') {
    // Jangan ajak ngobrol warga trotoar saat duduk di bangku, terlalu jauh, atau terhalang pagar depan.
    if (probe.isSitting) return true;
    if (probe.dist !== undefined && probe.dist > 2.3) return true;
    if (probe.worldPos && p.z < 5.95 && probe.worldPos.z > WALK_AREA.roadZ) return true;
  }

  // Jangan tampilkan "Terima paket" saat ojol masih melaju / turun / buka bagasi.
  if (info.kind === 'ojol_courier' && !probe.ojolReadyForPickup) return true;

  // Tombol Mancing hanya aktif saat pemain benar-benar sudah naik/berdiri di atas dek jembatan dermaga.
  if (info.kind === 'left_lot_fishing_spot' && (probe.isSitting || !isPlayerOnFishingPier(p.x, p.z))) return true;

  return false;
}
