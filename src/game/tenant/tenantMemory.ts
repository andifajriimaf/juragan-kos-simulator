// C-25 & C-26: ingatan penghuni terhadap keputusan Juragan & alasan bertahan/pindah.
// - C-25: ringkasan keputusan yang diingat tiap penghuni (dari `tenantDecisionLog`).
// - C-26: faktor nyata mengapa penghuni betah, ragu, atau ingin pindah.
// Murni tanpa DOM/Three.js; semua data dibaca dari state & log yang sudah tersimpan.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import {
  computeTenantLoyalty,
  describeLoyalty,
  getTenantDecisionLog,
  type TenantDecisionKind,
} from './tenantLoyalty.ts';
import { getRoomChemistrySummary } from './neighborChemistry.ts';

// ── C-25: ingatan keputusan ──────────────────────────────────────────────────

const DECISION_MEMORY_LABELS: Readonly<Record<TenantDecisionKind, string>> = {
  kasih_tempo: 'pernah dikasih tempo',
  tagih_penuh: 'pernah ditagih penuh',
  turunkan_tarif: 'pernah diturunkan tarifnya',
  naikkan_tarif: 'pernah dinaikkan tarifnya',
  usir: 'pernah diusir',
  selesaikan_keluhan: 'keluhannya pernah diselesaikan',
  abaikan_keluhan: 'keluhannya pernah diabaikan',
  dukung_cerita: 'pernah didukung saat bercerita',
  tolak_cerita: 'pernah ditolak saat bercerita',
};

export interface TenantDecisionMemory {
  readonly roomId: number;
  readonly tenantName: string;
  readonly total: number;
  readonly positive: number;
  readonly negative: number;
  readonly byKind: Partial<Record<TenantDecisionKind, number>>;
  readonly lastDay: number | null;
  readonly lastKind: TenantDecisionKind | null;
  readonly lastLoyaltyDelta: number;
  readonly line: string;
  readonly key: string;
}

/** C-25: ringkasan ingatan keputusan Juragan untuk satu penghuni di satu kamar. */
export function getTenantDecisionMemory(
  state: GameState,
  roomId: number,
  tenantName: string,
  sinceDay?: number
): TenantDecisionMemory {
  const log = getTenantDecisionLog(state);
  const byKind: Partial<Record<TenantDecisionKind, number>> = {};
  let positive = 0;
  let negative = 0;
  let total = 0;
  let lastDay: number | null = null;
  let lastKind: TenantDecisionKind | null = null;
  let lastLoyaltyDelta = 0;
  for (const entry of log) {
    if (sinceDay !== undefined && (entry.day < sinceDay || entry.day > state.day)) continue;
    if (entry.roomId !== roomId || entry.tenantName !== tenantName) continue;
    total += 1;
    byKind[entry.kind] = (byKind[entry.kind] ?? 0) + 1;
    if (entry.loyaltyDelta > 0) positive += 1;
    else if (entry.loyaltyDelta < 0) negative += 1;
    if (lastDay === null || entry.day >= lastDay) {
      lastDay = entry.day;
      lastKind = entry.kind;
      lastLoyaltyDelta = entry.loyaltyDelta;
    }
  }
  const parts: string[] = [];
  for (const kind of Object.keys(byKind) as TenantDecisionKind[]) {
    const count = byKind[kind] ?? 0;
    if (count > 0) parts.push(`${count}× ${DECISION_MEMORY_LABELS[kind]}`);
  }
  const line =
    total === 0
      ? ''
      : `🧠 Ingatan: ${positive} baik · ${negative} kurang · ${parts.join(' · ')}${lastDay !== null ? ` · terakhir Hari ${lastDay}` : ''}.`;
  return {
    roomId,
    tenantName,
    total,
    positive,
    negative,
    byKind,
    lastDay,
    lastKind,
    lastLoyaltyDelta,
    line,
    key: `memory:${roomId}:${tenantName}:${total}:${positive}:${negative}:${lastDay ?? 0}:${lastKind ?? '-'}`,
  };
}

/** Baris ingatan keputusan untuk modal/HP (kosong bila belum ada keputusan). */
export function describeTenantMemoryLine(
  state: GameState,
  roomId: number,
  tenantName: string
): string {
  return getTenantDecisionMemory(state, roomId, tenantName).line;
}

export interface TenantMemoryAudit {
  readonly rows: readonly TenantDecisionMemory[];
  readonly tenantCount: number;
  readonly rememberedCount: number;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** C-25: evaluasi ingatan keputusan seluruh penghuni aktif. */
export function evaluateTenantMemory(state: GameState): TenantMemoryAudit {
  const rows: TenantDecisionMemory[] = [];
  let tenantCount = 0;
  for (const room of state.rooms ?? []) {
    const t = room.tenant;
    if (!t) continue;
    tenantCount += 1;
    const memory = getTenantDecisionMemory(state, room.id, t.name);
    if (memory.total > 0) rows.push(memory);
  }
  const summary =
    tenantCount === 0
      ? 'Belum ada penghuni — ingatan keputusan muncul setelah ada yang menempati kamar.'
      : rows.length === 0
        ? `${tenantCount} penghuni aktif · belum ada keputusan Juragan yang tercatat.`
        : `${rows.length}/${tenantCount} penghuni menyimpan ingatan keputusan · ${rows.reduce((s, r) => s + r.positive, 0)} baik · ${rows.reduce((s, r) => s + r.negative, 0)} kurang.`;
  const advice =
    rows.length === 0
      ? 'Setiap keputusan (kasih tempo, turunkan tarif, tagih penuh, usir) akan diingat penghuni & memengaruhi loyalitas jangka panjang.'
      : 'Ingatan penghuni terbawa beberapa siklus — perbanyak keputusan baik (tempo/turun tarif/selesaikan keluhan) sebelum menagih keras.';
  return {
    rows,
    tenantCount,
    rememberedCount: rows.length,
    summary,
    advice,
    key: `memoryaudit:${state.day}:${tenantCount}:${rows.reduce((s, r) => s + r.total, 0)}`,
  };
}

// ── C-26: alasan penghuni bertahan atau pindah ───────────────────────────────

export type StayVerdict = 'betah' | 'ragu' | 'ingin_pindah';

export interface TenantStayReasonRow {
  readonly roomId: number;
  readonly tenantName: string;
  readonly verdict: StayVerdict;
  readonly stayScore: number;
  readonly loyalty: number;
  readonly factors: readonly string[];
  readonly summary: string;
  readonly advice: string;
}

export interface TenantStayReasonsAudit {
  readonly rows: readonly TenantStayReasonRow[];
  readonly tenantCount: number;
  readonly betahCount: number;
  readonly raguCount: number;
  readonly pindahCount: number;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** C-26: jelaskan alasan nyata tiap penghuni bertahan, ragu, atau ingin pindah. */
export function evaluateTenantStayReasons(
  state: GameState,
  roomId?: number
): TenantStayReasonsAudit {
  const rows: TenantStayReasonRow[] = [];
  for (const room of state.rooms ?? []) {
    if (roomId !== undefined && room.id !== roomId) continue;
    const t = room.tenant;
    if (!t) continue;
    const loyalty = computeTenantLoyalty(state, room.id, t);
    const sat = t.satisfaction ?? 74;
    const factors: string[] = [
      `Kepuasan ${sat}%`,
      `Loyalitas ${loyalty}/100 (${describeLoyalty(loyalty).label})`,
    ];
    let score = loyalty;
    const rent = t.agreedRent ?? 0;
    const budget = t.dailyBudget ?? 0;
    if (rent > 0 && budget > 0) {
      if (rent <= budget) {
        score += 8;
        factors.push(`Sewa ${formatRp(rent)} sesuai budget ${formatRp(budget)}`);
      } else {
        score -= 12;
        factors.push(`Sewa ${formatRp(rent)} melebihi budget ${formatRp(budget)}`);
      }
    }
    if (t.moveOutOnCycleEnd) {
      score -= 30;
      factors.push('Sudah pamit pindah setelah siklus ini');
    }
    if (t.complaint && !t.complaint.resolved) {
      score -= 8;
      factors.push('Keluhan belum selesai');
    }
    if (t.rentStatus === 'late' || (t.missedPayments ?? 0) > 0) {
      score -= 6;
      factors.push(`Menunggak ${Math.max(1, t.missedPayments ?? 0)} hari`);
    }
    if (typeof t.depositPaid === 'number' && t.depositPaid > 0) {
      score += 3;
      factors.push(`Deposit ${formatRp(t.depositPaid)} masih tertahan`);
    }
    if ((t.daysStayed ?? 0) >= 30) {
      score += 4;
      factors.push(`Sudah tinggal ${Math.floor(t.daysStayed)} hari`);
    }
    const chemistry = getRoomChemistrySummary(state.rooms, room.id);
    if (chemistry.hasHarmony) {
      score += 4;
      factors.push('Harmoni dengan tetangga kamar');
    }
    if (chemistry.hasClash) {
      score -= 4;
      factors.push('Bentrok kebiasaan dengan tetangga kamar');
    }
    if ((state.rating ?? 2) < 2.5) {
      score -= 4;
      factors.push(`Rating kos ${Number(state.rating ?? 0).toFixed(1)}★ sedang rendah`);
    }
    score = Math.max(0, Math.min(100, Math.round(score)));
    const verdict: StayVerdict = t.moveOutOnCycleEnd
      ? 'ingin_pindah'
      : score >= 65
        ? 'betah'
        : score >= 40
          ? 'ragu'
          : 'ingin_pindah';
    const summary = `${t.name} (K.${room.id}) · skor ${score}/100 → ${verdict}.`;
    const advice =
      verdict === 'betah'
        ? `Pertahankan kenyamanan ${t.name}: ${factors.slice(0, 3).join(' · ')}.`
        : verdict === 'ragu'
          ? `${t.name} masih ragu — bereskan keluhan/tunggakan & jaga hubungan baik agar tidak pindah.`
          : `${t.name} berisiko pindah — segera bereskan faktor: ${factors.slice(-3).join(' · ')}.`;
    rows.push({
      roomId: room.id,
      tenantName: t.name,
      verdict,
      stayScore: score,
      loyalty,
      factors,
      summary,
      advice,
    });
  }
  let betahCount = 0;
  let raguCount = 0;
  let pindahCount = 0;
  for (const row of rows) {
    if (row.verdict === 'betah') betahCount += 1;
    else if (row.verdict === 'ragu') raguCount += 1;
    else pindahCount += 1;
  }
  const summary =
    rows.length === 0
      ? 'Belum ada penghuni — alasan bertahan/pindah muncul setelah kamar terisi.'
      : `${rows.length} penghuni · ${betahCount} betah · ${raguCount} ragu · ${pindahCount} ingin pindah.`;
  const advice =
    pindahCount > 0
      ? `${pindahCount} penghuni berisiko pindah — cek alasan di daftar & bereskan sebelum akhir siklus.`
      : raguCount > 0
        ? `${raguCount} penghuni masih ragu — beri perhatian (tempo/keluhan) supaya betah.`
        : rows.length > 0
          ? 'Semua penghuni punya alasan kuat untuk bertahan — pertahankan pelayanan & hubungan baik.'
          : 'Isi kamar dulu untuk melihat alasan penghuni bertahan atau pindah.';
  return {
    rows,
    tenantCount: rows.length,
    betahCount,
    raguCount,
    pindahCount,
    summary,
    advice,
    key: `stay:${state.day}:${rows.length}:${betahCount}:${raguCount}:${pindahCount}`,
  };
}
