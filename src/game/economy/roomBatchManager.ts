// D-35: Pengelolaan banyak kamar sekaligus (12 kamar: Blok A/B Lt.1–2).
// Murni: ringkasan kondisi semua kamar, rencana pasang stok massal, & kunci cache UI.

import type { FurnitureType, GameState, RoomState } from '../../types.ts';
import { FURNITURE_CATALOG, roomHasBed } from '../../data/data.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { roomLampNeedsRepair } from '../core/roomLampState.ts';
import { ALL_FURNITURE_TYPES } from '../core/furniture.ts';
import { getRoomBlock } from './roomRent.ts';

/** Ambang furnitur "hampir rusak" (sama dengan peringatan harian). */
export const NEAR_BROKEN_CONDITION = 40;

export interface RoomBatchRoomRow {
  roomIndex: number;
  roomId: number;
  block: 'A' | 'B';
  floor: 1 | 2;
  occupied: boolean;
  tenantName: string | null;
  rentStatus: 'paid' | 'due' | 'late' | null;
  /** Kosong & sudah ada kasur → siap disewa. */
  readyToRent: boolean;
  /** Kosong & belum ada kasur → butuh kasur dulu. */
  needsBed: boolean;
  lampBroken: boolean;
  damagedFurniture: number;
  nearBrokenFurniture: number;
}

export interface RoomBatchOverview {
  total: number;
  occupied: number;
  empty: number;
  ready: number;
  needsBed: number;
  due: number;
  late: number;
  brokenLamps: number;
  damagedFurniture: number;
  nearBrokenFurniture: number;
  /** Item stok yang bisa langsung dipasang ke kamar-kamar sekarang. */
  installableItems: number;
  rows: RoomBatchRoomRow[];
  summary: string;
  key: string;
}

export interface BulkInstallStep {
  roomIndex: number;
  roomId: number;
  furnitureId: FurnitureType;
  name: string;
}

export interface BulkStockInstallPlan {
  totalItems: number;
  roomsTouched: number;
  steps: BulkInstallStep[];
}

function countFurnitureByCondition(
  room: RoomState,
  brokenThreshold: number
): { damaged: number; nearBroken: number } {
  let damaged = 0;
  let nearBroken = 0;
  const cond = room.furnitureCondition;
  if (!cond) return { damaged, nearBroken };
  for (const ft of ALL_FURNITURE_TYPES) {
    if (!room.furniture[ft]) continue;
    const value = cond[ft];
    if (typeof value !== 'number') continue;
    if (value < brokenThreshold) damaged += 1;
    else if (value < NEAR_BROKEN_CONDITION) nearBroken += 1;
  }
  return { damaged, nearBroken };
}

/**
 * Rencana pasang semua stok furnitur ke kamar yang belum memilikinya.
 * Deterministik: urut tipe furnitur, lalu urut kamar; stok dihitung mundur sesuai stok.
 */
const SUPERIOR_FURNITURE: Partial<Record<FurnitureType, FurnitureType>> = {
  kasur: 'kasur_mewah', meja: 'meja_bagus', kipas: 'ac',
};

export function planBulkStockInstall(state: GameState): BulkStockInstallPlan {
  const steps: BulkInstallStep[] = [];
  const rooms = state.rooms ?? [];
  const touched = new Set<number>();
  for (const ft of ALL_FURNITURE_TYPES) {
    let stock = state.inventory?.[ft] ?? 0;
    if (stock <= 0) continue;
    const spec = FURNITURE_CATALOG.find((f) => f.id === ft);
    for (let rIdx = 0; rIdx < rooms.length && stock > 0; rIdx++) {
      const room = rooms[rIdx];
      const superior = SUPERIOR_FURNITURE[ft];
      if (room.furniture[ft] || (superior && room.furniture[superior])) continue;
      steps.push({
        roomIndex: rIdx,
        roomId: room.id,
        furnitureId: ft,
        name: spec?.name ?? ft,
      });
      touched.add(rIdx);
      stock -= 1;
    }
  }
  return { totalItems: steps.length, roomsTouched: touched.size, steps };
}

/** Ringkas kondisi seluruh kamar untuk kartu "Kelola Semua Kamar". */
export function buildRoomBatchOverview(state: GameState): RoomBatchOverview {
  const rooms = state.rooms ?? [];
  const brokenThreshold = ECONOMY_CONFIG.maintenance.brokenThreshold;
  const rows: RoomBatchRoomRow[] = [];
  let occupied = 0;
  let ready = 0;
  let needsBed = 0;
  let due = 0;
  let late = 0;
  let brokenLamps = 0;
  let damagedFurniture = 0;
  let nearBrokenFurniture = 0;

  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    const tenant = room.tenant;
    const cond = countFurnitureByCondition(room, brokenThreshold);
    const readyToRent = !tenant && roomHasBed(room);
    const roomNeedsBed = !tenant && !readyToRent;
    if (tenant) occupied += 1;
    if (readyToRent) ready += 1;
    if (roomNeedsBed) needsBed += 1;
    if (tenant?.rentStatus === 'due') due += 1;
    if (tenant?.rentStatus === 'late') late += 1;
    const lampBroken = roomLampNeedsRepair(room);
    if (lampBroken) brokenLamps += 1;
    damagedFurniture += cond.damaged;
    nearBrokenFurniture += cond.nearBroken;

    rows.push({
      roomIndex: i,
      roomId: room.id,
      block: getRoomBlock(room),
      floor: room.floor === 2 ? 2 : 1,
      occupied: Boolean(tenant),
      tenantName: tenant?.name ?? null,
      rentStatus: tenant ? tenant.rentStatus : null,
      readyToRent,
      needsBed: roomNeedsBed,
      lampBroken,
      damagedFurniture: cond.damaged,
      nearBrokenFurniture: cond.nearBroken,
    });
  }

  const installableItems = planBulkStockInstall(state).totalItems;
  const empty = rooms.length - occupied;

  const parts: string[] = [
    `${rooms.length} kamar`,
    `${occupied} terisi`,
    `${empty} kosong`,
    `${ready} siap disewa`,
  ];
  if (needsBed > 0) parts.push(`${needsBed} butuh kasur`);
  if (late > 0) parts.push(`${late} nunggak`);
  if (due > 0) parts.push(`${due} jatuh tempo`);
  if (brokenLamps > 0) parts.push(`${brokenLamps} lampu mati`);
  if (damagedFurniture > 0) parts.push(`${damagedFurniture} barang rusak`);
  if (installableItems > 0) parts.push(`${installableItems} stok siap dipasang`);

  return {
    total: rooms.length,
    occupied,
    empty,
    ready,
    needsBed,
    due,
    late,
    brokenLamps,
    damagedFurniture,
    nearBrokenFurniture,
    installableItems,
    rows,
    summary: parts.join(' · '),
    key: `rooms:${rooms.length}:${occupied}:${ready}:${needsBed}:${due}:${late}:${brokenLamps}:${damagedFurniture}:${nearBrokenFurniture}:${installableItems}`,
  };
}
