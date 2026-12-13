// Aturan progresi ekspansi & usaha (pure, tanpa DOM/Three.js):
// 1. Lantai 2 Blok A hanya bisa dibangun bila kamar lantai dasar (101-103) semua
//    terisi DAN semua furnitur di kamar-kamar itu sudah dibeli lengkap.
// 2. Lahan Blok B hanya bisa dibuka bila Lantai 2 Blok A sudah dibangun dan kamar
//    lantai 2-nya (201-203) semua terisi. Lantai 2 Blok B mensyaratkan hal yang sama
//    untuk kamar Blok B lantai 1 (301-303).
// 3. Laundry Kiloan hanya bisa dibuka bila penjaga kos (Kang Ujang) sudah direkrut.

import type { GameState, RoomState } from '../types.ts';
import { ALL_FURNITURE_TYPES } from './core/furniture.ts';

function roomsOf(state: GameState, block: 'A' | 'B', floor: 1 | 2): RoomState[] {
  return state.rooms.filter((r) => (r.block ?? 'A') === block && r.floor === floor);
}

export function occupiedCount(rooms: readonly RoomState[]): number {
  return rooms.filter((r) => r.tenant !== null).length;
}

/** Kamar lantai dasar Blok A (101-103) semua ada penghuninya. */
export function groundFloorFullyOccupied(state: GameState): boolean {
  const rooms = roomsOf(state, 'A', 1);
  return rooms.length >= 3 && rooms.every((r) => r.tenant !== null);
}

/** Semua jenis furnitur sudah dibeli di semua kamar lantai dasar Blok A. */
export function groundFloorFurnitureComplete(state: GameState): boolean {
  const rooms = roomsOf(state, 'A', 1);
  if (rooms.length === 0) return false;
  return rooms.every((r) => ALL_FURNITURE_TYPES.every((f) => r.furniture?.[f] === true));
}

/** Syarat bangun Lantai 2 Blok A (aturan 1). */
export function canBuildFloor2(state: GameState): boolean {
  return groundFloorFullyOccupied(state) && groundFloorFurnitureComplete(state);
}

/** Kamar Lantai 2 Blok A (201-203) semua terisi. */
export function floor2RoomsFilled(state: GameState): boolean {
  const rooms = roomsOf(state, 'A', 2);
  return rooms.length >= 3 && rooms.every((r) => r.tenant !== null);
}

/** Syarat buka Lahan Blok B (aturan 2): Lantai 2 dibangun + kamar Lt.2 penuh. */
export function canOpenBlockB(state: GameState): boolean {
  return Boolean(state.upgrades.lantai_2) && floor2RoomsFilled(state);
}

/** Kamar Blok B lantai 1 (301-303) semua terisi. */
export function blockBFloor1Filled(state: GameState): boolean {
  const rooms = roomsOf(state, 'B', 1);
  return rooms.length >= 3 && rooms.every((r) => r.tenant !== null);
}

/** Syarat bangun Lantai 2 Blok B: Blok B ada + Lt.1-nya penuh. */
export function canBuildBlockBFloor2(state: GameState): boolean {
  return (
    Boolean(state.upgrades.lantai_2) &&
    Boolean(state.upgrades.lahan_baru) &&
    blockBFloor1Filled(state)
  );
}

/** Penjaga kos (Kang Ujang) sudah direkrut — syarat buka laundry (aturan 3). */
export function hasKosGuard(state: GameState): boolean {
  return Boolean(state.staffHired);
}

/** Ringkasan syarat yang belum terpenuhi untuk Lantai 2 (untuk pesan UI). */
export function floor2MissingRequirements(state: GameState): string[] {
  const missing: string[] = [];
  if (!groundFloorFullyOccupied(state)) {
    const rooms = roomsOf(state, 'A', 1);
    missing.push(`penuhi semua kamar lantai dasar (${occupiedCount(rooms)}/${rooms.length})`);
  }
  if (!groundFloorFurnitureComplete(state)) {
    missing.push('lengkapi semua furnitur di kamar lantai dasar');
  }
  return missing;
}

/** Ringkasan syarat yang belum terpenuhi untuk Blok B (untuk pesan UI). */
export function blockBMissingRequirements(state: GameState): string[] {
  const missing: string[] = [];
  if (!state.upgrades.lantai_2) missing.push('bangun Lantai 2 Blok A dulu');
  if (!floor2RoomsFilled(state)) {
    const rooms = roomsOf(state, 'A', 2);
    missing.push(
      rooms.length
        ? `penuhi semua kamar Lantai 2 Blok A (${occupiedCount(rooms)}/${rooms.length})`
        : 'bangun Lantai 2 Blok A dulu',
    );
  }
  return missing;
}
