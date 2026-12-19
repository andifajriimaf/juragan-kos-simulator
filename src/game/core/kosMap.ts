// Data Peta Kos di HP Juragan: denah ringkas blok & lantai yang sudah dimiliki,
// status tiap kamar (terisi/kosong/jatuh tempo), dan posisi pemain. Murni tanpa
// DOM/Three.js supaya bisa dites; mengikuti data kamar & ekspansi yang ada.

import type { GameState, RoomState } from '../../types.ts';
import { getRoomBlock } from '../economy/roomRent.ts';

export type KosMapBlock = 'A' | 'B';
export type KosMapStatus = 'occupied' | 'empty' | 'due';

export const KOS_MAP_STATUS_LABELS: Readonly<Record<KosMapStatus, string>> = {
  occupied: 'Terisi',
  empty: 'Kosong',
  due: 'Jatuh Tempo',
};

export interface KosMapRoom {
  id: number;
  roomIndex: number;
  block: KosMapBlock;
  floor: 1 | 2;
  status: KosMapStatus;
}

export interface KosMapFloor {
  block: KosMapBlock;
  floor: 1 | 2;
  rooms: readonly KosMapRoom[];
  occupiedCount: number;
  dueCount: number;
}

export interface KosMapPlayer {
  /** 'block' = di dalam denah blok/lantai; 'yard' = halaman/teras. */
  area: 'block' | 'yard';
  block: KosMapBlock | null;
  floor: 1 | 2 | null;
  /** Posisi kiri→kanan 0..1 di denah untuk ikon penanda pemain. */
  xRatio: number;
}

export interface KosMapData {
  floors: readonly KosMapFloor[];
  rooms: readonly KosMapRoom[];
  occupiedCount: number;
  totalCount: number;
  dueCount: number;
  emptyCount: number;
  player: KosMapPlayer;
  key: string;
}

export interface KosMapPlayerPos {
  x: number;
  y: number;
  z: number;
}

/** Status satu kamar untuk kotak peta: terisi, kosong, atau jatuh tempo. */
export function roomMapStatus(room: RoomState): KosMapStatus {
  const tenant = room.tenant;
  if (!tenant) return 'empty';
  if (tenant.rentStatus === 'due' || tenant.rentStatus === 'late') return 'due';
  return 'occupied';
}

/** Tentukan posisi penanda pemain di denah blok/lantai atau halaman. */
export function locateMapPlayer(floors: readonly KosMapFloor[], pos?: KosMapPlayerPos | null): KosMapPlayer {
  const hasB = floors.some((f) => f.block === 'B');
  if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z)) {
    return { area: 'yard', block: null, floor: null, xRatio: 0.5 };
  }
  const xmin = -8;
  const xmax = hasB ? 21 : 8;
  const rawRatio = (pos.x - xmin) / (xmax - xmin);
  // Sisakan ruang di kiri untuk label "Halaman & Teras" pada pita halaman.
  const yardRatio = Math.max(0.22, Math.min(0.94, rawRatio));
  // Bangunan kos dimulai di belakang teras (z < -2.35); di luar itu halaman/teras.
  if (pos.z >= -2.35) return { area: 'yard', block: null, floor: null, xRatio: yardRatio };
  const floor: 1 | 2 = pos.y > 1.8 ? 2 : 1;
  const block: KosMapBlock = hasB && pos.x > 7.8 ? 'B' : 'A';
  const section = floors.find((f) => f.block === block && f.floor === floor);
  if (!section) return { area: 'yard', block: null, floor: null, xRatio: yardRatio };
  // Penanda di lorong mengikuti kolom kamar terdekat dengan posisi pemain.
  const centers = block === 'B' ? [10.5, 14.5, 18.5] : [-4, 0, 4];
  let nearestCol = 1;
  let nearestDist = Infinity;
  for (let i = 0; i < centers.length; i++) {
    const dist = Math.abs(centers[i] - pos.x);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearestCol = i;
    }
  }
  return { area: 'block', block, floor, xRatio: (nearestCol + 0.5) / 3 };
}

/** Susun denah peta kos dari data kamar & ekspansi yang sudah dimiliki. */
export function buildKosMap(state: Pick<GameState, 'rooms'>, playerPos?: KosMapPlayerPos | null): KosMapData {
  const rooms: KosMapRoom[] = [];
  const groups = new Map<string, KosMapRoom[]>();
  const order: Array<{ block: KosMapBlock; floor: 1 | 2 }> = [];
  let occupiedCount = 0;
  let dueCount = 0;

  for (let i = 0; i < state.rooms.length; i++) {
    const room = state.rooms[i];
    const status = roomMapStatus(room);
    const block = getRoomBlock(room);
    const item: KosMapRoom = {
      id: room.id,
      roomIndex: i,
      block,
      floor: room.floor,
      status,
    };
    rooms.push(item);
    if (status !== 'empty') occupiedCount++;
    if (status === 'due') dueCount++;
    const groupKey = `${block}:${room.floor}`;
    let list = groups.get(groupKey);
    if (!list) {
      list = [];
      groups.set(groupKey, list);
      order.push({ block, floor: room.floor });
    }
    list.push(item);
  }

  // Urutkan denah: Blok A lalu Blok B, Lantai 1 lalu Lantai 2.
  order.sort((a, b) => (a.block === b.block ? a.floor - b.floor : a.block === 'A' ? -1 : 1));
  const floors: KosMapFloor[] = [];
  for (let i = 0; i < order.length; i++) {
    const entry = order[i];
    const list = groups.get(`${entry.block}:${entry.floor}`) ?? [];
    list.sort((a, b) => a.id - b.id);
    let floorOccupied = 0;
    let floorDue = 0;
    for (let j = 0; j < list.length; j++) {
      if (list[j].status !== 'empty') floorOccupied++;
      if (list[j].status === 'due') floorDue++;
    }
    floors.push({
      block: entry.block,
      floor: entry.floor,
      rooms: list,
      occupiedCount: floorOccupied,
      dueCount: floorDue,
    });
  }

  const player = locateMapPlayer(floors, playerPos ?? null);
  const totalCount = rooms.length;
  return {
    floors,
    rooms,
    occupiedCount,
    totalCount,
    dueCount,
    emptyCount: totalCount - occupiedCount,
    player,
    key: `${totalCount}:${occupiedCount}:${dueCount}:${player.area}:${player.block ?? ''}${player.floor ?? ''}:${Math.round(player.xRatio * 100)}`,
  };
}
