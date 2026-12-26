import { FAR_WALK_Z } from './streetLayout.ts';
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

export type FastTravelTargetId = 'gerbang' | 'lahan_kiri' | 'pasar' | 'laundry' | 'warung_pecel';

export interface FastTravelSpot {
  readonly id: FastTravelTargetId;
  readonly label: string;
  readonly zone: 'kos' | 'left_lot' | 'market';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly unlocked: boolean;
  readonly lockReason?: string;
}

/** Daftar titik lompat cepat (fast travel) di Peta Kos dengan koordinat aman bebas collider. */
export function buildFastTravelSpots(
  state: Pick<GameState, 'upgrades' | 'sideBusiness'>
): FastTravelSpot[] {
  const hasLaundry = Boolean(state.upgrades?.lahan_baru && state.sideBusiness === 'laundry');
  const isLuxLaundry = Boolean(state.upgrades?.laundry_mewah);
  return [
    {
      id: 'gerbang',
      label: 'Gerbang Kos',
      zone: 'kos',
      x: 0,
      y: 0,
      z: 4.5,
      yaw: Math.PI,
      unlocked: true,
    },
    {
      id: 'lahan_kiri',
      label: 'Kebun & Danau',
      zone: 'left_lot',
      x: 11.4,
      y: 0,
      z: 6.25,
      yaw: -Math.PI / 2,
      unlocked: true,
    },
    {
      id: 'pasar',
      label: 'Pasar RT 04',
      zone: 'market',
      x: -18.8,
      y: 0,
      z: 6.1,
      yaw: Math.PI / 2,
      unlocked: true,
    },
    {
      id: 'laundry',
      label: 'Laundry',
      zone: 'kos',
      x: isLuxLaundry ? 26.75 : 19.2,
      y: 0,
      z: isLuxLaundry ? 4.7 : -1.1,
      yaw: isLuxLaundry ? Math.PI : 0,
      unlocked: hasLaundry,
      lockReason: hasLaundry ? undefined : 'Buka usaha Laundry di Blok B dulu',
    },
    {
      id: 'warung_pecel',
      label: 'Warung Bu Dewi',
      zone: 'kos',
      x: 4.7,
      y: 0,
      z: FAR_WALK_Z,
      yaw: 0,
      unlocked: true,
    },
  ];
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
