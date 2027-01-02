// Loyalitas penghuni & variasi alasan pindah (P4-28, P4-29, P4-30).
//
// P4-29: kepuasan bukan satu-satunya penentu bertahannya penghuni. Loyalitas dihitung
// dari kepuasan, lama tinggal, hubungan tetangga, riwayat nunggak, dan catatan keputusan
// Juragan. Penghuni yang loyal lebih sabar (tahan lebih lama saat kepuasan kritis) dan
// lebih jarang telat bayar.
// P4-30: keputusan pemain (kasih tempo, tagih penuh, turunkan tarif, usir, dll.)
// dicatat per penghuni dan memberi efek jangka panjang pada loyalitas.
// P4-28: alasan pindah dibuat bervariasi (nunggak, kepuasan anjlok, menolak tarif,
// janji dilanggar, kalah dari rival, deposit habis, pindah tugas) dengan teks WA & event
// yang berbeda supaya pemain tahu penyebabnya, bukan satu pesan generik.
// Pure logic: tanpa DOM/Three.js.

import type { GameState, TenantData } from '../../types.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { getRoomChemistrySummary } from './neighborChemistry.ts';
import { getTraitLoyaltyModifier } from './tenantPersonality.ts';

export type MoveOutReasonId =
  | 'nunggak'
  | 'kepuasan_anjlok'
  | 'tarif_naik'
  | 'janji_dilanggar'
  | 'rival_lebih_murah'
  | 'deposit_habis'
  | 'pindah_tugas';

export interface MoveOutReasonText {
  readonly id: MoveOutReasonId;
  readonly label: string;
  readonly icon: string;
}

/** Semua alasan pindah yang tersedia (untuk pengujian & UI daftar bantuan). */
export const MOVE_OUT_REASON_IDS: readonly MoveOutReasonId[] = [
  'nunggak',
  'kepuasan_anjlok',
  'tarif_naik',
  'janji_dilanggar',
  'rival_lebih_murah',
  'deposit_habis',
  'pindah_tugas',
];

export const MOVE_OUT_REASONS: Readonly<Record<MoveOutReasonId, MoveOutReasonText>> = {
  nunggak: { id: 'nunggak', label: 'Nunggak terlalu lama', icon: '🏃' },
  kepuasan_anjlok: { id: 'kepuasan_anjlok', label: 'Kepuasan anjlok', icon: '😞' },
  tarif_naik: { id: 'tarif_naik', label: 'Menolak kenaikan tarif', icon: '💸' },
  janji_dilanggar: { id: 'janji_dilanggar', label: 'Janji bayar tidak ditepati', icon: '🚪' },
  rival_lebih_murah: { id: 'rival_lebih_murah', label: 'Pindah ke kos rival yang lebih murah', icon: '🏁' },
  deposit_habis: { id: 'deposit_habis', label: 'Deposit habis dipakai menutup tunggakan', icon: '🪙' },
  pindah_tugas: { id: 'pindah_tugas', label: 'Pindah tugas / lulus kuliah', icon: '🎓' },
};

export interface MoveOutTexts {
  readonly label: string;
  readonly icon: string;
  readonly waText: string;
  readonly eventText: string;
  readonly reviewText?: string;
}

/** Teks perpisahan & ringkasan pagi sesuai alasan pindah (P4-28). */
export function describeMoveOutReason(reason: MoveOutReasonId, tenantName: string, roomId: number): MoveOutTexts {
  const meta = MOVE_OUT_REASONS[reason];
  switch (reason) {
    case 'nunggak':
      return {
        label: meta.label,
        icon: meta.icon,
        waText: 'Juragan, maaf banget saya harus pergi diam-diam. Tunggakan belum bisa saya bayar 🙏',
        eventText: `🏃 ${tenantName} (Kamar ${roomId}) kabur setelah menunggak terlalu lama — deposit jadi pengaman.`,
      };
    case 'kepuasan_anjlok':
      return {
        label: meta.label,
        icon: meta.icon,
        waText: `Maaf Juragan, saya sudah beberapa hari nggak nyaman di Kamar ${roomId}. Hari ini saya pamit pindah cari kos lain ya 🙏`,
        eventText: `😞 ${tenantName} (Kamar ${roomId}) pindah karena kepuasan anjlok beberapa hari berturut-turut & menulis ulasan ★1 di CariKos!`,
        reviewText: `Keluhan & kenyamanan di Kamar ${roomId} kurang diperhatikan, akhirnya saya pindah cari kos lain.`,
      };
    case 'tarif_naik':
      return {
        label: meta.label,
        icon: meta.icon,
        waText:
          'Terima kasih Juragan, sewa siklus terakhir sudah lunas. Kenaikan tarifnya terlalu berat buat saya, jadi saya pamit pindah ya 🙏',
        eventText: `👋 ${tenantName} (Kamar ${roomId}) pamit pindah sopan setelah lunas karena menolak kenaikan tarif.`,
      };
    case 'janji_dilanggar':
      return {
        label: meta.label,
        icon: meta.icon,
        waText: 'Maaf Juragan, saya belum bisa bayar sampai besok. Saya pamit keluar dulu ya. Terima kasih selama ini 🙏',
        eventText: `🚪 ${tenantName} (Kamar ${roomId}) dipersilakan keluar karena tidak menepati janji bayar besoknya.`,
      };
    case 'rival_lebih_murah':
      return {
        label: meta.label,
        icon: meta.icon,
        waText:
          'Juragan, maaf ya saya pindah ke Kos Melati seberang. Tarifnya lebih murah dan kamarnya dekat tempat kerja saya 😔',
        eventText: `🏁 ${tenantName} (Kamar ${roomId}) pindah ke Kos Melati karena tarif rival lebih murah.`,
      };
    case 'deposit_habis':
      return {
        label: meta.label,
        icon: meta.icon,
        waText:
          'Juragan, deposit saya sudah habis dipakai menutup tunggakan, jadi saya tidak punya pegangan lagi di sini. Saya pindah ya 🙏',
        eventText: `🪙 ${tenantName} (Kamar ${roomId}) pindah setelah depositnya habis menutup tunggakan sewa.`,
      };
    case 'pindah_tugas':
      return {
        label: meta.label,
        icon: meta.icon,
        waText:
          'Juragan, saya dapat pindahan tugas ke luar kota bulan ini. Makasih banyak sudah nyaman tinggal di sini ya 🙏',
        eventText: `🎓 ${tenantName} (Kamar ${roomId}) pamit pindah karena tugas/kuliahnya pindah kota — kamar siap diisi lagi.`,
      };
  }
}

export const LOYALTY_MIN = 0;
export const LOYALTY_MAX = 100;
/** Batas umpan balik catatan keputusan agar loyalitas tidak melompat ekstrem. */
export const DECISION_LEDGER_LIMIT = 40;

export type TenantDecisionKind =
  | 'kasih_tempo'
  | 'tagih_penuh'
  | 'turunkan_tarif'
  | 'naikkan_tarif'
  | 'usir'
  | 'selesaikan_keluhan'
  | 'abaikan_keluhan'
  | 'dukung_cerita'
  | 'tolak_cerita';

/** Dampak loyalitas tiap keputusan Juragan (P4-30). */
export const DECISION_LOYALTY_DELTA: Readonly<Record<TenantDecisionKind, number>> = {
  kasih_tempo: 8,
  tagih_penuh: -6,
  turunkan_tarif: 6,
  naikkan_tarif: -8,
  usir: -18,
  selesaikan_keluhan: 5,
  abaikan_keluhan: -7,
  dukung_cerita: 3,
  tolak_cerita: -2,
};

export interface TenantDecisionLogEntry {
  tenantName: string;
  roomId: number;
  kind: TenantDecisionKind;
  day: number;
  loyaltyDelta: number;
}

/**
 * Baris log keputusan seperti yang tersimpan di save (`kind` berupa string agar save
 * lama/asing tidak merusak tipe) — diubah ke `TenantDecisionLogEntry` saat dibaca.
 */
interface StoredTenantDecision {
  tenantName: string;
  roomId: number;
  kind: string;
  day: number;
  loyaltyDelta: number;
}

function clampLoyalty(value: number): number {
  return Math.max(LOYALTY_MIN, Math.min(LOYALTY_MAX, Math.round(value)));
}

function isTenantDecisionKind(value: string): value is TenantDecisionKind {
  return value in DECISION_LOYALTY_DELTA;
}

/** Riwayat keputusan Juragan terhadap penghuni (disimpan di `story.tenantDecisionLog`). */
export function getTenantDecisionLog(state: GameState): TenantDecisionLogEntry[] {
  const sp = ensureStoryProgress(state);
  const raw: StoredTenantDecision[] = (sp.tenantDecisionLog ??= []);
  const out: TenantDecisionLogEntry[] = [];
  for (const entry of raw) {
    if (!isTenantDecisionKind(entry.kind)) continue;
    out.push({
      tenantName: entry.tenantName,
      roomId: entry.roomId,
      kind: entry.kind,
      day: entry.day,
      loyaltyDelta: entry.loyaltyDelta,
    });
  }
  return out;
}

/** Total efek keputusan untuk satu penghuni di satu kamar (maks ±25). */
export function decisionLoyaltyBonus(state: GameState, tenantName: string, roomId: number): number {
  let sum = 0;
  for (const entry of getTenantDecisionLog(state)) {
    if (entry.tenantName !== tenantName || entry.roomId !== roomId) continue;
    sum += entry.loyaltyDelta;
  }
  return Math.max(-25, Math.min(25, sum));
}

/**
 * Loyalitas penghuni 0..100 (P4-29): kepuasan (60%), lama tinggal (maks 20),
 * hubungan tetangga (±5), riwayat nunggak (maks −15), dan catatan keputusan (±25).
 */
export function computeTenantLoyalty(state: GameState, roomId: number, tenant: TenantData): number {
  const sat = tenant.satisfaction ?? 74;
  let score = sat * 0.6;

  const daysStayed = Math.max(0, tenant.daysStayed ?? 0);
  score += Math.min(20, daysStayed * 0.7);

  const chemistry = getRoomChemistrySummary(state.rooms, roomId);
  if (chemistry.hasHarmony) score += 5;
  if (chemistry.hasClash) score -= 5;

  // C-21: sifat penghuni (ramah/rapi vs pelit/berisik/jorok) ikut memengaruhi loyalitas.
  score += getTraitLoyaltyModifier(tenant.trait);

  score -= Math.min(15, Math.max(0, tenant.missedPayments ?? 0) * 3);
  score += decisionLoyaltyBonus(state, tenant.name, roomId);
  if (state.kosIdentity === 'keluarga') score += 5;
  // Sharing renews the two-day boost, never stacks it.
  if (tenant.sharedHarvestDay && [0, 1].includes(state.day - tenant.sharedHarvestDay)) score += 2;

  return clampLoyalty(score);
}

export interface LoyaltyLabel {
  readonly label: string;
  readonly icon: string;
}

/** Label singkat loyalitas untuk UI & WA. */
export function describeLoyalty(loyalty: number): LoyaltyLabel {
  if (loyalty >= 80) return { label: 'Setia', icon: '💚' };
  if (loyalty >= 60) return { label: 'Betah', icon: '🙂' };
  if (loyalty >= 40) return { label: 'Ragu-ragu', icon: '😐' };
  if (loyalty >= 20) return { label: 'Mulai pindah', icon: '😟' };
  return { label: 'Hampir pergi', icon: '🚪' };
}

/** Tambahan hari sabar sebelum pamit saat kepuasan kritis (loyalitas tinggi = lebih sabar). */
export function loyaltyPatienceBonus(loyalty: number): number {
  if (loyalty >= 80) return 2;
  if (loyalty >= 60) return 1;
  return 0;
}

/** Pengali peluang telat bayar: penghuni loyal lebih disiplin (0.6×..1.15×). */
export function loyaltyLateChanceMultiplier(loyalty: number): number {
  const clamped = Math.max(LOYALTY_MIN, Math.min(LOYALTY_MAX, loyalty));
  // 100 → 0.60×, 50 → 0.875×, 0 → 1.15×
  return Math.round((1.15 - (clamped / LOYALTY_MAX) * 0.55) * 1000) / 1000;
}

/** Catat keputusan Juragan & terapkan efek jangka panjangnya (P4-30). */
export function recordTenantDecision(
  state: GameState,
  roomId: number,
  tenant: Pick<TenantData, 'name' | 'loyalty'>,
  kind: TenantDecisionKind
): { loyaltyDelta: number; loyalty: number } {
  const delta = DECISION_LOYALTY_DELTA[kind];
  const sp = ensureStoryProgress(state);
  const raw: StoredTenantDecision[] = (sp.tenantDecisionLog ??= []);
  raw.push({ tenantName: tenant.name, roomId, kind, day: state.day ?? 1, loyaltyDelta: delta });
  if (raw.length > DECISION_LEDGER_LIMIT) {
    raw.splice(0, raw.length - DECISION_LEDGER_LIMIT);
  }
  const current = tenant.loyalty ?? 50;
  const next = clampLoyalty(current + delta);
  tenant.loyalty = next;
  return { loyaltyDelta: delta, loyalty: next };
}

/** Baris ringkas loyalitas untuk modal kamar / HP. */
export function describeTenantLoyaltyLine(state: GameState, roomId: number, tenant: TenantData): string {
  const loyalty = computeTenantLoyalty(state, roomId, tenant);
  const info = describeLoyalty(loyalty);
  const patience = loyaltyPatienceBonus(loyalty);
  const patienceNote = patience > 0 ? ` · sabar +${patience} hari` : '';
  return `${info.icon} Kesetiaan: ${info.label} (${loyalty}/100)${patienceNote}`;
}
