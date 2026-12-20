// #35 Chemistry Antar-Kamar: tetangga kamar bersebelahan dengan arketipe cocok
// memberi Bonus Harmoni Blok (+5% sewa & kepuasan stabil), sedangkan bentrok kebiasaan
// (mis. gamer begadang sebelah karyawan/mahasiswa) memicu mediasi ringan di WA.

import type { GameState, RoomState } from '../../types.ts';
import { getRoomBlock } from '../economy/roomRent.ts';

export type NeighborRelationKind = 'harmony' | 'clash' | 'neutral';

export interface NeighborPairStatus {
  readonly roomAId: number;
  readonly roomBId: number;
  readonly tenantAName: string;
  readonly tenantBName: string;
  readonly kind: NeighborRelationKind;
  readonly label: string;
}

export interface RoomChemistrySummary {
  readonly hasHarmony: boolean;
  readonly hasClash: boolean;
  readonly rentBonusMultiplier: number; // 1.05 saat harmoni, 1.00 lainnya
  readonly satisfactionDailyDelta: number; // +1 saat harmoni, -1 saat bentrok
  readonly label: string | null;
}

const HARMONY_PAIRS: ReadonlyArray<readonly [string, string, string]> = [
  ['mahasiswa', 'mahasiswa', 'Duo Pejuang Skripsi'],
  ['wfh', 'wfh', 'Duo Remote Worker Tenang'],
  ['wfh', 'desainer', 'Kolaborasi Kreatif WFH'],
  ['kreator', 'desainer', 'Studio Kreatif Sebelah'],
  ['karyawan', 'karyawan', 'Tetangga Kantoran Tertib'],
  ['mahasiswa', 'anak_rantau', 'Sahabat Anak Rantau'],
  ['gamer', 'gamer', 'Duo Mabar Kompak'],
  ['gamer', 'kreator', 'Konten & Streaming Kompak'],
];

const CLASH_PAIRS: ReadonlyArray<readonly [string, string, string]> = [
  ['gamer', 'karyawan', 'Suara Mabar vs Jam Tidur Kantor'],
  ['gamer', 'wfh', 'Suara Mabar vs Meeting WFH'],
  ['kreator', 'karyawan', 'Konten Malam vs Jam Istirahat'],
  ['gamer', 'mahasiswa', 'Suara Mabar vs Fokus Belajar'],
];

function matchArchetypePair(
  archA: string,
  archB: string,
  table: ReadonlyArray<readonly [string, string, string]>
): string | null {
  for (const [x, y, label] of table) {
    if ((archA === x && archB === y) || (archA === y && archB === x)) {
      return label;
    }
  }
  return null;
}

/** Cek apakah dua kamar bersebelahan di blok & lantai yang sama (mis. 101-102, 102-103, 201-202). */
export function areRoomsAdjacent(a: RoomState, b: RoomState): boolean {
  if (a.id === b.id) return false;
  if (getRoomBlock(a) !== getRoomBlock(b)) return false;
  if (a.floor !== b.floor) return false;
  return Math.abs(a.id - b.id) === 1;
}

/** Daftar seluruh pasangan kamar bersebelahan yang sama-sama berpenghuni beserta chemistry-nya. */
export function evaluateAllNeighborPairs(rooms: readonly RoomState[]): NeighborPairStatus[] {
  const pairs: NeighborPairStatus[] = [];
  for (let i = 0; i < rooms.length; i++) {
    const a = rooms[i];
    if (!a.tenant) continue;
    for (let j = i + 1; j < rooms.length; j++) {
      const b = rooms[j];
      if (!b.tenant) continue;
      if (!areRoomsAdjacent(a, b)) continue;
      const harmonyLabel = matchArchetypePair(a.tenant.archetype, b.tenant.archetype, HARMONY_PAIRS);
      if (harmonyLabel) {
        pairs.push({
          roomAId: a.id,
          roomBId: b.id,
          tenantAName: a.tenant.name,
          tenantBName: b.tenant.name,
          kind: 'harmony',
          label: harmonyLabel,
        });
        continue;
      }
      const clashLabel = matchArchetypePair(a.tenant.archetype, b.tenant.archetype, CLASH_PAIRS);
      if (clashLabel) {
        pairs.push({
          roomAId: a.id,
          roomBId: b.id,
          tenantAName: a.tenant.name,
          tenantBName: b.tenant.name,
          kind: 'clash',
          label: clashLabel,
        });
      }
    }
  }
  return pairs;
}

/** Ringkasan efek chemistry untuk satu kamar tertentu (dipakai di modal kamar & perhitungan sewa). */
export function getRoomChemistrySummary(
  rooms: readonly RoomState[],
  roomId: number
): RoomChemistrySummary {
  const pairs = evaluateAllNeighborPairs(rooms).filter(
    (p) => p.roomAId === roomId || p.roomBId === roomId
  );
  const harmony = pairs.find((p) => p.kind === 'harmony');
  const clash = pairs.find((p) => p.kind === 'clash');
  if (harmony && !clash) {
    return {
      hasHarmony: true,
      hasClash: false,
      rentBonusMultiplier: 1.05,
      satisfactionDailyDelta: 1,
      label: `🤝 Harmoni Blok (+5% sewa): ${harmony.label}`,
    };
  }
  if (clash) {
    return {
      hasHarmony: Boolean(harmony),
      hasClash: true,
      rentBonusMultiplier: harmony ? 1.05 : 1,
      satisfactionDailyDelta: harmony ? 0 : -1,
      label: `⚡ Gesekan Tetangga: ${clash.label}`,
    };
  }
  return {
    hasHarmony: false,
    hasClash: false,
    rentBonusMultiplier: 1,
    satisfactionDailyDelta: 0,
    label: null,
  };
}

/** Hitung bonus Harmoni Blok (+5% sewa) untuk kamar saat ini. */
export function computeHarmonyRentBonus(rooms: readonly RoomState[], roomId: number, baseRent: number): number {
  const chem = getRoomChemistrySummary(rooms, roomId);
  if (!chem.hasHarmony) return 0;
  return Math.round((baseRent * 0.05) / 1_000) * 1_000;
}

/** Pilih 1 pasangan tetangga yang sedang bentrok untuk dipicu mediasi ringan via WA (cooldown 4 hari). */
export function pickNeighborClashForWaMediation(
  state: Pick<GameState, 'day' | 'rooms' | 'story'>
): NeighborPairStatus | null {
  const lastDay = state.story?.lastNeighborMediationDay ?? -99;
  if (state.day - lastDay < 4) return null;
  const clashes = evaluateAllNeighborPairs(state.rooms).filter((p) => p.kind === 'clash');
  if (clashes.length === 0) return null;
  return clashes[state.day % clashes.length];
}
