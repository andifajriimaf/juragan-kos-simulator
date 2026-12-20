// Akreditasi Kos Teladan (4 Tingkat) — Inspeksi Pak RT Hendra tiap 14 hari (#40):
// Mengevaluasi 3 pilar: Kebersihan, Kelas Kamar, & Kepuasan Penghuni.
// Membuka plakat bertingkat (Kos Bintang 5 -> Kos Teladan Kota) & menaikkan
// batas plafon tarif sewa kamar.

import type { GameState } from '../../types.ts';
import { computeRoomClass } from '../economy/roomRent.ts';

export type AccreditationTierId = 0 | 1 | 2 | 3 | 4;

export interface AccreditationTierInfo {
  readonly tier: AccreditationTierId;
  readonly name: string;
  readonly badge: string;
  readonly minScore: number;
  readonly rentCapBonus: number;
  readonly color: string;
}

export const ACCREDITATION_INSPECTION_INTERVAL = 14;

export const ACCREDITATION_TIERS: readonly AccreditationTierInfo[] = [
  {
    tier: 0,
    name: 'Belum Terakreditasi',
    badge: '📋',
    minScore: 0,
    rentCapBonus: 0,
    color: '#64748b',
  },
  {
    tier: 1,
    name: 'Kos Bintang 5',
    badge: '⭐',
    minScore: 55,
    rentCapBonus: 100_000,
    color: '#ca8a04',
  },
  {
    tier: 2,
    name: 'Kos Unggulan RT 04',
    badge: '🏅',
    minScore: 70,
    rentCapBonus: 225_000,
    color: '#0284c7',
  },
  {
    tier: 3,
    name: 'Kos Favorit Kecamatan',
    badge: '🏆',
    minScore: 82,
    rentCapBonus: 375_000,
    color: '#7c3aed',
  },
  {
    tier: 4,
    name: 'Kos Teladan Kota',
    badge: '👑',
    minScore: 92,
    rentCapBonus: 550_000,
    color: '#b45309',
  },
];

export function getAccreditationTierInfo(tier: number | undefined): AccreditationTierInfo {
  const idx = Math.max(0, Math.min(4, Math.floor(tier ?? 0)));
  return ACCREDITATION_TIERS[idx];
}

/** Bonus plafon tarif sewa kamar (Rp) berdasarkan plakat Akreditasi Kos Teladan saat ini. */
export function getAccreditationRentCapBonus(
  state: Pick<GameState, 'accreditation'> | undefined
): number {
  return getAccreditationTierInfo(state?.accreditation?.tier).rentCapBonus;
}

/** True pada hari inspeksi 14-harian Pak RT Hendra (hari 14, 28, 42, ...). */
export function isAccreditationInspectionDay(day: number): boolean {
  return day >= ACCREDITATION_INSPECTION_INTERVAL && day % ACCREDITATION_INSPECTION_INTERVAL === 0;
}

/** Sisa hari menuju inspeksi Pak RT Hendra berikutnya. */
export function getDaysUntilNextInspection(day: number): number {
  const rem = day % ACCREDITATION_INSPECTION_INTERVAL;
  return rem === 0 ? ACCREDITATION_INSPECTION_INTERVAL : ACCREDITATION_INSPECTION_INTERVAL - rem;
}

export interface AccreditationScoreBreakdown {
  readonly cleanlinessScore: number; // 0..35
  readonly roomClassScore: number; // 0..35
  readonly satisfactionScore: number; // 0..30
  readonly totalScore: number; // 0..100
  readonly earnedTier: AccreditationTierId;
}

/** Hitung skor inspeksi Pak RT Hendra (0..100) dari kebersihan, kelas kamar, & kepuasan. */
export function evaluateAccreditationScore(
  state: Pick<GameState, 'rooms' | 'trashSpots' | 'rating' | 'upgrades'>
): AccreditationScoreBreakdown {
  const trashCount = state.trashSpots ? state.trashSpots.filter((t) => t.active).length : 0;
  let cleanlinessScore = Math.max(0, 28 - trashCount * 5);
  if (state.upgrades?.rak_sepatu) cleanlinessScore += 3;
  if (state.upgrades?.filter_tandon) cleanlinessScore += 4;
  cleanlinessScore = Math.min(35, Math.round(cleanlinessScore));

  const rooms = state.rooms ?? [];
  let roomScoreSum = 0;
  let roomSampleCount = 0;
  let satSum = 0;
  let occupiedCount = 0;

  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    const cls = computeRoomClass(r);
    if (r.tenant || cls.score > 0) {
      roomScoreSum += cls.score;
      roomSampleCount += 1;
    }
    if (r.tenant) {
      satSum += r.tenant.satisfaction ?? 75;
      occupiedCount += 1;
    }
  }

  const avgRoomScore = roomSampleCount > 0 ? roomScoreSum / roomSampleCount : 0;
  const roomClassScore = Math.min(35, Math.round((avgRoomScore / 100) * 35));

  const avgSat = occupiedCount > 0 ? satSum / occupiedCount : Math.min(100, (state.rating ?? 3) * 18);
  const ratingBonus = Math.max(0, Math.min(5, Math.round(((state.rating ?? 3) - 3) * 2.5)));
  const satisfactionScore = Math.min(30, Math.round((avgSat / 100) * 25 + ratingBonus));

  const totalScore = Math.max(0, Math.min(100, cleanlinessScore + roomClassScore + satisfactionScore));
  let earnedTier: AccreditationTierId = 0;
  for (let i = ACCREDITATION_TIERS.length - 1; i >= 1; i--) {
    if (totalScore >= ACCREDITATION_TIERS[i].minScore) {
      earnedTier = ACCREDITATION_TIERS[i].tier;
      break;
    }
  }

  return {
    cleanlinessScore,
    roomClassScore,
    satisfactionScore,
    totalScore,
    earnedTier,
  };
}

export interface AccreditationInspectionResult {
  readonly inspected: boolean;
  readonly promoted: boolean;
  readonly previousTier: AccreditationTierId;
  readonly currentTier: AccreditationTierId;
  readonly breakdown: AccreditationScoreBreakdown;
}

/**
 * Jalankan inspeksi Akreditasi Kos Teladan 14-harian oleh Pak RT Hendra.
 * Plakat yang sudah diraih tidak diturunkan; promosi plakat memberi bonus rating +0,15★.
 */
export function runPakRtAccreditationInspection(
  state: GameState,
  events: string[]
): AccreditationInspectionResult {
  const breakdown = evaluateAccreditationScore(state);
  const prevTier = (state.accreditation?.tier ?? 0) as AccreditationTierId;
  const lastDay = state.accreditation?.lastInspectionDay ?? 0;

  if (!isAccreditationInspectionDay(state.day) || lastDay >= state.day) {
    return {
      inspected: false,
      promoted: false,
      previousTier: prevTier,
      currentTier: prevTier,
      breakdown,
    };
  }

  const nextTier = Math.max(prevTier, breakdown.earnedTier) as AccreditationTierId;
  const promoted = nextTier > prevTier;
  state.accreditation = {
    tier: nextTier,
    lastInspectionDay: state.day,
    lastScore: breakdown.totalScore,
  };

  const info = getAccreditationTierInfo(nextTier);
  if (promoted) {
    events.push(
      `${info.badge} Inspeksi 14-Harian Pak RT Hendra (Skor ${breakdown.totalScore}/100): Selamat! Kos naik plakat jadi "${info.name}" — plafon tarif sewa naik +Rp ${info.rentCapBonus.toLocaleString('id-ID')}!`
    );
  } else {
    events.push(
      `${info.badge} Inspeksi 14-Harian Pak RT Hendra: Skor ${breakdown.totalScore}/100 (Kebersihan ${breakdown.cleanlinessScore}/35 · Kelas Kamar ${breakdown.roomClassScore}/35 · Kepuasan ${breakdown.satisfactionScore}/30) — Plakat: ${info.name}.`
    );
  }

  return {
    inspected: true,
    promoted,
    previousTier: prevTier,
    currentTier: nextTier,
    breakdown,
  };
}
