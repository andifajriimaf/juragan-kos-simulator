// Kejadian acak kontekstual berdasarkan kondisi kos (B-14):
// - Katalog kejadian positif/negatif yang hanya aktif bila kondisi kos memicu
//   (sampah menumpuk, kos bersih, penghuni puas, Laundry ramai, kamar sepi).
// - Peluang mengikuti tingkat kesulitan lewat `negativeEventChanceMultiplier`.
// - `pickContextualEvent` dipakai dialog harian untuk memilih kejadian sesuai undian.
// Murni tanpa DOM/Three.js; aman untuk save lama.

import type { GameState } from '../../types.ts';
import { getDifficulty } from './difficulty.ts';

export type ContextualEventId =
  | 'warga_puji_bersih'
  | 'warga_protes_sampah'
  | 'penghuni_setia'
  | 'laundry_ramai'
  | 'kamar_sepi';

export type ContextualEventPolarity = 'positive' | 'negative';

export interface ContextualEventOutcome {
  readonly label: string;
  readonly sublabel: string;
  /** Perubahan kas (negatif = biaya, positif = hadiah). */
  readonly money: number;
  readonly ratingDelta: number;
  readonly reputationDelta: number;
  readonly satisfactionAllDelta: number;
  /** Bersihkan seluruh tumpukan sampah halaman setelah memilih opsi ini. */
  readonly clearYardTrash?: boolean;
  readonly outcome: string;
}

export interface ContextualEventDef {
  readonly id: ContextualEventId;
  readonly icon: string;
  readonly title: string;
  readonly speaker: string;
  readonly speakerRole: string;
  readonly text: string;
  readonly polarity: ContextualEventPolarity;
  readonly conditionLabel: string;
  readonly baseChance: number;
  readonly available: (state: GameState) => boolean;
  readonly optionA: ContextualEventOutcome;
  readonly optionB: ContextualEventOutcome;
}

function occupiedTenants(state: GameState): number {
  let count = 0;
  for (const room of state.rooms ?? []) if (room.tenant) count += 1;
  return count;
}

function activeYardTrash(state: GameState): number {
  let count = 0;
  for (const spot of state.trashSpots ?? []) {
    if (spot.active && spot.roomIndex === null) count += 1;
  }
  return count;
}

function emptyRooms(state: GameState): number {
  let count = 0;
  for (const room of state.rooms ?? []) if (!room.tenant) count += 1;
  return count;
}

function hasHappyTenant(state: GameState): boolean {
  for (const room of state.rooms ?? []) {
    const t = room.tenant;
    if (t && (t.satisfaction ?? 72) >= 85 && (!t.complaint || t.complaint.resolved)) {
      return true;
    }
  }
  return false;
}

export const CONTEXTUAL_EVENTS: readonly ContextualEventDef[] = [
  {
    id: 'warga_protes_sampah',
    icon: '🗑️',
    title: 'Warga Protes Sampah Menumpuk',
    speaker: 'Pak RT Hendra',
    speakerRole: 'Warga RT 04',
    text: '"Juragan, sampah di halaman kos numpuk dan mulai bau! Warga sebelah sudah pada nanya. Mau langsung dibersihkan atau ditunda dulu?"',
    polarity: 'negative',
    conditionLabel: 'sampah halaman aktif ≥ 3 tumpukan',
    baseChance: 0.32,
    available: (state) => activeYardTrash(state) >= 3,
    optionA: {
      label: 'Bersihkan & minta maaf (Rp 20.000)',
      sublabel: 'Biaya Rp 20.000 · Reputasi +3 · Rating +0,04★ · Halaman langsung bersih',
      money: -20_000,
      ratingDelta: 0.04,
      reputationDelta: 3,
      satisfactionAllDelta: 2,
      clearYardTrash: true,
      outcome: 'Halaman langsung bersih dan warga RT 04 mengapresiasi respons cepatmu!',
    },
    optionB: {
      label: 'Biarkan dulu, nanti dibersihkan',
      sublabel: 'Gratis · Reputasi −5 · Rating −0,08★ · Kepuasan −4',
      money: 0,
      ratingDelta: -0.08,
      reputationDelta: -5,
      satisfactionAllDelta: -4,
      outcome: 'Warga sempat mengeluh bau sampah — nama kos sedikit tercoreng.',
    },
  },
  {
    id: 'warga_puji_bersih',
    icon: '✨',
    title: 'Warga Memuji Kebersihan Kos',
    speaker: 'Pak RT Hendra',
    speakerRole: 'Warga RT 04',
    text: '"Mantap Juragan! Halaman kos rapi, bersih, dan harum. Warga RT 04 sampai ikut bangga lihat kosanmu. Mau traktir teh hangat buat warga yang ikut bantu?"',
    polarity: 'positive',
    conditionLabel: 'halaman bersih & rating ≥ 3.0',
    baseChance: 0.22,
    available: (state) =>
      occupiedTenants(state) >= 1 &&
      activeYardTrash(state) === 0 &&
      (state.rating ?? 0) >= 3.0,
    optionA: {
      label: 'Traktir teh hangat warga (Rp 25.000)',
      sublabel: 'Biaya Rp 25.000 · Rating +0,12★ · Reputasi +8 · Kepuasan +4',
      money: -25_000,
      ratingDelta: 0.12,
      reputationDelta: 8,
      satisfactionAllDelta: 4,
      outcome: 'Teh hangat sore ini bikin warga makin akrab dengan kosanmu!',
    },
    optionB: {
      label: 'Terima apresiasi dengan senyum',
      sublabel: 'Gratis · Rating +0,06★ · Reputasi +4 · Kepuasan +2',
      money: 0,
      ratingDelta: 0.06,
      reputationDelta: 4,
      satisfactionAllDelta: 2,
      outcome: 'Warga tetap senang dan menyebut kosanmu bersih di grup kampung.',
    },
  },
  {
    id: 'penghuni_setia',
    icon: '💬',
    title: 'Penghuni Setia Kasih Testimoni',
    speaker: 'Penghuni Kos',
    speakerRole: 'Anak Kos Setia',
    text: '"Juragan, saya betah banget ngekos di sini! Kamarnya nyaman dan Juragannya ramah. Boleh nih saya tulis ulasan bagus buat kosan ini?"',
    polarity: 'positive',
    conditionLabel: 'ada penghuni puas ≥ 85%',
    baseChance: 0.2,
    available: hasHappyTenant,
    optionA: {
      label: 'Minta izin tulis ulasan bintang 5',
      sublabel: 'Gratis · Rating +0,10★ · Reputasi +5',
      money: 0,
      ratingDelta: 0.1,
      reputationDelta: 5,
      satisfactionAllDelta: 2,
      outcome: 'Ulasan bagus penghuni setia langsung menaikkan nama kos di CariKos!',
    },
    optionB: {
      label: 'Belikan camilan untuk dibagi (Rp 15.000)',
      sublabel: 'Biaya Rp 15.000 · Rating +0,08★ · Reputasi +4 · Kepuasan semua +8',
      money: -15_000,
      ratingDelta: 0.08,
      reputationDelta: 4,
      satisfactionAllDelta: 8,
      outcome: 'Penghuni senang bisa menikmati camilan bersama di teras!',
    },
  },
  {
    id: 'laundry_ramai',
    icon: '🧺',
    title: 'Pelanggan Laundry Ramai Order',
    speaker: 'Pelanggan Laundry',
    speakerRole: 'Warga Sekitar',
    text: '"Juragan, Laundry-nya ramai banget hari ini! Saya mau ajak tetangga buat cuci di sini juga. Boleh dikasih promo kilat buat pelanggan setia?"',
    polarity: 'positive',
    conditionLabel: 'Laundry buka & ≥ 2 pelanggan hari ini',
    baseChance: 0.25,
    available: (state) =>
      state.sideBusiness === 'laundry' && (state.laundry?.todayCustomersServed ?? 0) >= 2,
    optionA: {
      label: 'Kasih promo kilat (Rp 20.000)',
      sublabel: 'Biaya Rp 20.000 · Rating +0,06★ · Reputasi +4',
      money: -20_000,
      ratingDelta: 0.06,
      reputationDelta: 4,
      satisfactionAllDelta: 2,
      outcome: 'Promo kilat bikin pelanggan Laundry makin ramai dan senang!',
    },
    optionB: {
      label: 'Tetap tarif normal',
      sublabel: 'Gratis · Rating +0,04★ · Reputasi +2',
      money: 0,
      ratingDelta: 0.04,
      reputationDelta: 2,
      satisfactionAllDelta: 0,
      outcome: 'Laundry tetap ramai walau tanpa promo — pelanggan setia balik lagi.',
    },
  },
  {
    id: 'kamar_sepi',
    icon: '🪧',
    title: 'Kamar Kosong Terlalu Lama',
    speaker: 'Pak RT Hendra',
    speakerRole: 'Warga RT 04',
    text: '"Juragan, kamar kosong di kosmu sudah lama belum terisi. Warga nanya apakah kosanmu masih terima penghuni? Mau pasang promo atau sebar brosur?"',
    polarity: 'negative',
    conditionLabel: '≥ 2 kamar kosong, rating < 3.2, tanpa promo',
    baseChance: 0.26,
    available: (state) =>
      emptyRooms(state) >= 2 &&
      (state.rating ?? 0) < 3.2 &&
      !state.promoDiscountActive,
    optionA: {
      label: 'Sebar brosur & promo (Rp 30.000)',
      sublabel: 'Biaya Rp 30.000 · Reputasi +3 · Rating +0,04★',
      money: -30_000,
      ratingDelta: 0.04,
      reputationDelta: 3,
      satisfactionAllDelta: 0,
      outcome: 'Brosur & promo mulai menarik calon penghuni baru ke kosanmu!',
    },
    optionB: {
      label: 'Tunggu saja, nanti ada yang datang',
      sublabel: 'Gratis · Reputasi −3 · Kepuasan −2',
      money: 0,
      ratingDelta: -0.03,
      reputationDelta: -3,
      satisfactionAllDelta: -2,
      outcome: 'Kamar tetap kosong beberapa hari lagi — warga mulai ragu.',
    },
  },
];

/** Peluang satu kejadian kontekstual (0..0.95) mengikuti kondisi kos & kesulitan. */
export function getContextualEventChance(def: ContextualEventDef, state: GameState): number {
  if (!def.available(state)) return 0;
  const preset = getDifficulty(state);
  const factor = def.polarity === 'negative' ? preset.negativeEventChanceMultiplier : 1;
  return Math.max(0, Math.min(0.95, def.baseChance * factor));
}

export interface ContextualEventChanceRow {
  readonly id: ContextualEventId;
  readonly icon: string;
  readonly title: string;
  readonly polarity: ContextualEventPolarity;
  readonly available: boolean;
  readonly chancePct: number;
  readonly conditionLabel: string;
  readonly note: string;
}

export interface ContextualEventsAudit {
  readonly rows: readonly ContextualEventChanceRow[];
  readonly availableCount: number;
  readonly totalChancePct: number;
  readonly bestId: ContextualEventId | null;
  readonly verdict: 'banyak_variasi' | 'cukup' | 'sedikit';
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** B-14: evaluasi kejadian acak kontekstual yang aktif berdasarkan kondisi kos. */
export function evaluateContextualEvents(state: GameState): ContextualEventsAudit {
  const rows: ContextualEventChanceRow[] = [];
  let availableCount = 0;
  let totalChance = 0;
  let bestId: ContextualEventId | null = null;
  let bestChance = 0;

  for (const def of CONTEXTUAL_EVENTS) {
    const available = def.available(state);
    const chance = available ? getContextualEventChance(def, state) : 0;
    const chancePct = Math.round(chance * 100);
    if (available) {
      availableCount += 1;
      totalChance += chance;
      if (chance > bestChance) {
        bestChance = chance;
        bestId = def.id;
      }
    }
    rows.push({
      id: def.id,
      icon: def.icon,
      title: def.title,
      polarity: def.polarity,
      available,
      chancePct,
      conditionLabel: def.conditionLabel,
      note: available
        ? `Peluang ${chancePct}% — ${def.conditionLabel}.`
        : `Belum aktif — butuh ${def.conditionLabel}.`,
    });
  }

  const totalChancePct = Math.round(totalChance * 100);
  const best = bestId ? rows.find((r) => r.id === bestId) : undefined;
  const verdict: ContextualEventsAudit['verdict'] =
    availableCount >= 3 ? 'banyak_variasi' : availableCount >= 1 ? 'cukup' : 'sedikit';
  const summary = `${availableCount}/${rows.length} kejadian kontekstual aktif · total peluang ${totalChancePct}%${
    best ? ` · paling mungkin: ${best.icon} ${best.title} (${best.chancePct}%)` : ''
  }.`;
  const advice =
    verdict === 'sedikit'
      ? 'Kondisi kos belum memicu event kontekstual — isi kamar, bersihkan sampah halaman, atau buka Laundry agar variasi kejadian bertambah.'
      : verdict === 'cukup'
        ? 'Beberapa event kontekstual sudah aktif — jaga kebersihan & kepuasan penghuni supaya event positif (puji bersih, testimoni, Laundry ramai) lebih sering muncul.'
        : 'Variasi event kontekstual sudah kaya — kejadian mengikuti kondisi kos (sampah, kebersihan, penghuni puas, Laundry, kamar sepi) tanpa mengganggu event mingguan.';

  return {
    rows,
    availableCount,
    totalChancePct,
    bestId,
    verdict,
    summary,
    advice,
    key: `ctxev:${state.day}:${availableCount}:${totalChancePct}:${bestId ?? '-'}`,
  };
}

/**
 * Pilih satu kejadian kontekstual dari undian `roll` (0..1). Kejadian negatif
 * dilewati bila `allowNegative` false (batas event negatif harian).
 */
export function pickContextualEvent(
  state: GameState,
  roll: number,
  allowNegative = true
): ContextualEventDef | null {
  const r = Number.isFinite(roll) ? Math.max(0, Math.min(0.999999, roll)) : 0;
  let acc = 0;
  for (const def of CONTEXTUAL_EVENTS) {
    if (def.polarity === 'negative' && !allowNegative) continue;
    const chance = getContextualEventChance(def, state);
    if (chance <= 0) continue;
    acc += chance;
    if (r < acc) return def;
  }
  return null;
}
