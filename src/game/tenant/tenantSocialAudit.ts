// Audit kehidupan sosial penghuni (C-23, C-24, C-27, C-28):
// - C-23: interaksi antarpenghuni yang bermakna (ngobrol & bantu tetangga kamar).
// - C-24: variasi keluhan & cara penyelesaiannya.
// - C-27: negosiasi harga & pilihan perpanjangan kontrak.
// - C-28: variasi konflik kecil antarpenghuni yang bisa dimediasi.
// Murni tanpa DOM/Three.js; dibaca dari state & modul produksi.

import type { GameState, RoomState, TenantComplaint } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { areRoomsAdjacent, getRoomChemistrySummary } from './neighborChemistry.ts';
import { getTraitBehavior } from './tenantPersonality.ts';
import { DRAMA_KINDS, blockedDramaKinds, getRecentDramaKinds, relationBetween } from './dramaRules.ts';
import {
  buildRentContractOptions,
  getContractPeriodLabel,
} from '../economy/rentContracts.ts';
import {
  computeNegotiationOfferRent,
  computeRoomEffectiveRentForState,
  computeTenantRentComfortCap,
} from '../economy/rentUpgrade.ts';

// ── C-23: interaksi antarpenghuni ────────────────────────────────────────────

export interface TenantInteractionInfo {
  readonly partnerRoomIndex: number;
  readonly partnerRoomId: number;
  readonly partnerName: string;
  readonly relation: 'harmony' | 'clash' | 'neutral';
  readonly label: string;
  readonly satisfactionGain: number;
  readonly ratingDelta: number;
  readonly summary: string;
}

/** C-23: cari tetangga kamar yang bisa diajak ngobrol/berinteraksi (tetangga dulu, lalu penghuni lain). */
export function findTenantInteractionPartner(
  state: GameState,
  roomIndex: number
): TenantInteractionInfo | null {
  const roomA = state.rooms?.[roomIndex];
  const a = roomA?.tenant;
  if (!roomA || !a) return null;
  let partnerIndex = -1;
  for (let offset = -1; offset <= 1; offset += 2) {
    const idx = roomIndex + offset;
    const candidate = state.rooms[idx];
    if (!candidate?.tenant) continue;
    if (!areRoomsAdjacent(roomA, candidate)) continue;
    partnerIndex = idx;
    break;
  }
  if (partnerIndex < 0) {
    for (let i = 0; i < state.rooms.length; i++) {
      if (i === roomIndex || !state.rooms[i].tenant) continue;
      partnerIndex = i;
      break;
    }
  }
  if (partnerIndex < 0) return null;
  const roomB = state.rooms[partnerIndex];
  const b = roomB.tenant;
  if (!b) return null;
  const relation = relationBetween(state, roomA.id, roomB.id);
  const traitA = getTraitBehavior(a.trait);
  const traitB = getTraitBehavior(b.trait);
  let label = 'Sapa & akrabkan diri';
  let satisfactionGain = 3;
  let ratingDelta = 0.04;
  if (relation === 'clash') {
    label = 'Damaikan & ngobrol baik-baik';
    satisfactionGain = 4;
    ratingDelta = 0.05;
  } else if (relation === 'harmony' || a.trait === 'ramah' || b.trait === 'ramah') {
    label = 'Ngobrol & bantu bareng';
    satisfactionGain = 5;
    ratingDelta = 0.06;
  }
  satisfactionGain += traitA.socialBias > 0 && traitB.socialBias > 0 ? 1 : 0;
  return {
    partnerRoomIndex: partnerIndex,
    partnerRoomId: roomB.id,
    partnerName: b.name,
    relation,
    label,
    satisfactionGain,
    ratingDelta,
    summary: `${a.name} (K.${roomA.id}) & ${b.name} (K.${roomB.id}) · ${relation === 'clash' ? 'perlu didamaikan' : relation === 'harmony' ? 'sudah harmonis' : 'belum akrab'} — ${label} (+${satisfactionGain}% kepuasan, +${ratingDelta.toFixed(2)}★).`,
  };
}

export interface TenantInteractionAudit {
  readonly pairs: readonly TenantInteractionInfo[];
  readonly tenantCount: number;
  readonly harmonyPairs: number;
  readonly clashPairs: number;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** C-23: evaluasi interaksi bermakna antar seluruh pasangan penghuni. */
export function evaluateTenantInteractions(state: GameState): TenantInteractionAudit {
  const pairs: TenantInteractionInfo[] = [];
  const rooms = state.rooms ?? [];
  let tenantCount = 0;
  for (const room of rooms) if (room.tenant) tenantCount += 1;
  for (let i = 0; i < rooms.length; i++) {
    const a = rooms[i].tenant;
    if (!a) continue;
    for (let j = i + 1; j < rooms.length; j++) {
      const b = rooms[j].tenant;
      if (!b) continue;
      const relation = relationBetween(state, rooms[i].id, rooms[j].id);
      const traitA = getTraitBehavior(a.trait);
      const traitB = getTraitBehavior(b.trait);
      let label = 'Sapa & akrabkan diri';
      let satisfactionGain = 3;
      let ratingDelta = 0.04;
      if (relation === 'clash') {
        label = 'Damaikan & ngobrol baik-baik';
        satisfactionGain = 4;
        ratingDelta = 0.05;
      } else if (relation === 'harmony' || a.trait === 'ramah' || b.trait === 'ramah') {
        label = 'Ngobrol & bantu bareng';
        satisfactionGain = 5;
        ratingDelta = 0.06;
      }
      if (traitA.socialBias > 0 && traitB.socialBias > 0) satisfactionGain += 1;
      pairs.push({
        partnerRoomIndex: j,
        partnerRoomId: rooms[j].id,
        partnerName: b.name,
        relation,
        label,
        satisfactionGain,
        ratingDelta,
        summary: `${a.name} (K.${rooms[i].id}) & ${b.name} (K.${rooms[j].id}) · ${label}`,
      });
    }
  }
  let harmonyPairs = 0;
  let clashPairs = 0;
  for (const p of pairs) {
    if (p.relation === 'harmony') harmonyPairs += 1;
    else if (p.relation === 'clash') clashPairs += 1;
  }
  const summary =
    tenantCount < 2
      ? `${tenantCount} penghuni aktif — interaksi antarpenghuni butuh minimal 2 penghuni.`
      : `${tenantCount} penghuni · ${pairs.length} pasangan bisa berinteraksi · ${harmonyPairs} harmoni · ${clashPairs} bentrok.`;
  const advice =
    tenantCount < 2
      ? 'Isi kamar lain agar penghuni punya teman ngobrol & saling bantu.'
      : clashPairs > 0
        ? `${clashPairs} pasangan bentrok — ajak ngobrol baik-baik lewat modal penghuni untuk meredakan sebelum jadi drama.`
        : 'Ajak penghuni ngobrol & bantu tetangga kamar lewat modal penghuni (1×/hari) agar kepuasan & rating naik.';
  return {
    pairs,
    tenantCount,
    harmonyPairs,
    clashPairs,
    summary,
    advice,
    key: `interact:${state.day}:${tenantCount}:${pairs.length}:${harmonyPairs}:${clashPairs}`,
  };
}

// ── C-24: variasi keluhan & cara penyelesaiannya ─────────────────────────────

export const COMPLAINT_KIND_LABELS: Readonly<Record<TenantComplaint['kind'], string>> = {
  ac: 'Minta pasang AC',
  kasur_mewah: 'Minta kasur springbed',
  paint: 'Minta ganti cat tembok',
  wifi_pro: 'Minta WiFi Pro',
  rak_sepatu: 'Minta rak sepatu',
  mati_lampu: 'Lampu mati',
  atap_bocor: 'Atap bocor',
  pipa_bocor: 'Pipa bocor',
  ac_bocor: 'AC bocor',
  plafon_rusak: 'Plafon rusak',
};

/** C-24: teks singkat cara menyelesaikan satu keluhan (untuk modal/WA). */
export function describeComplaintResolutionHint(complaint: TenantComplaint): string {
  if (complaint.repairCost && complaint.repairCost > 0) {
    return '🧰 Cara selesai: Mini-game 4 dtk (hemat 40%) · Panggil tukang instan · atau Tunda (−0,15★).';
  }
  switch (complaint.kind) {
    case 'ac':
      return '🧰 Cara selesai: pasang AC dingin lewat Toko [B], lalu konfirmasi (+0,25★ & sewa naik).';
    case 'kasur_mewah':
      return '🧰 Cara selesai: upgrade Kasur Springbed lewat Toko [B], lalu konfirmasi (+0,25★ & sewa naik).';
    case 'paint':
      return '🧰 Cara selesai: cat tembok sesuai warna pilihan lewat Toko, lalu konfirmasi (+0,25★).';
    case 'wifi_pro':
      return '🧰 Cara selesai: pasang Router WiFi Fiber lewat Renovasi, lalu konfirmasi (+0,25★).';
    case 'rak_sepatu':
      return '🧰 Cara selesai: pasang Rak Sepatu lewat Renovasi, lalu konfirmasi (+0,25★).';
    default:
      return '🧰 Cara selesai: penuhi permintaan lewat Toko [B], lalu konfirmasi.';
  }
}

export interface ComplaintVarietyAudit {
  readonly activeCount: number;
  readonly activeKinds: readonly TenantComplaint['kind'][];
  readonly totalKinds: number;
  readonly resolvedByEmergency: number;
  readonly resolvedByRequest: number;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** C-24: evaluasi variasi keluhan aktif & jalur penyelesaiannya. */
export function evaluateComplaintVariety(state: GameState): ComplaintVarietyAudit {
  const activeKinds: TenantComplaint['kind'][] = [];
  let activeCount = 0;
  let resolvedByEmergency = 0;
  let resolvedByRequest = 0;
  for (const room of state.rooms ?? []) {
    const c = room.tenant?.complaint;
    if (!c) continue;
    if (c.resolved) {
      if ((c.repairCost ?? 0) > 0) resolvedByEmergency += 1;
      else resolvedByRequest += 1;
    } else {
      activeCount += 1;
      if (!activeKinds.includes(c.kind)) activeKinds.push(c.kind);
    }
  }
  const totalKinds = Object.keys(COMPLAINT_KIND_LABELS).length;
  const summary =
    activeCount === 0
      ? `Tidak ada keluhan aktif · ${resolvedByEmergency + resolvedByRequest} keluhan pernah selesai (${resolvedByEmergency} darurat, ${resolvedByRequest} permintaan).`
      : `${activeCount} keluhan aktif (${activeKinds.map((k) => COMPLAINT_KIND_LABELS[k]).join(', ')}) · ${resolvedByEmergency + resolvedByRequest} pernah selesai · ${totalKinds} jenis keluhan tersedia.`;
  const advice =
    activeCount === 0
      ? 'Tidak ada keluhan menumpuk — jaga kebersihan & fasilitas agar variasi keluhan tetap terkelola.'
      : 'Setiap keluhan punya cara selesai berbeda: darurat bisa mini-game (hemat 40%) / panggil tukang / tunda; permintaan fasilitas lewat Toko [B] lalu konfirmasi (+0,25★).';
  return {
    activeCount,
    activeKinds,
    totalKinds,
    resolvedByEmergency,
    resolvedByRequest,
    summary,
    advice,
    key: `complaint:${state.day}:${activeCount}:${activeKinds.join(',')}:${resolvedByEmergency}:${resolvedByRequest}`,
  };
}

// ── C-27: negosiasi harga & perpanjangan kontrak ─────────────────────────────

export interface TenantNegotiationInsight {
  readonly roomId: number;
  readonly tenantName: string;
  readonly currentRent: number;
  readonly effectiveRent: number;
  readonly comfortCap: number;
  readonly offerRent: number | null;
  readonly suggestedCounter: number;
  readonly renewalOptions: readonly string[];
  readonly line: string;
}

/** C-27: wawasan negosiasi & opsi perpanjangan kontrak untuk satu penghuni. */
export function getTenantNegotiationInsight(
  state: GameState,
  roomId: number
): TenantNegotiationInsight | null {
  const room = (state.rooms ?? []).find((r) => r.id === roomId);
  const t = room?.tenant;
  if (!room || !t) return null;
  const effectiveRent = computeRoomEffectiveRentForState(state, room);
  const currentRent = t.agreedRent || effectiveRent;
  const comfortCap = computeTenantRentComfortCap(t);
  const offerRent = t.rentNegotiation?.offerRent ?? null;
  const suggestedCounter =
    offerRent !== null
      ? computeNegotiationOfferRent(t, offerRent, effectiveRent)
      : computeNegotiationOfferRent(t, currentRent, effectiveRent);
  const options = buildRentContractOptions(effectiveRent, state.day);
  const renewalOptions = options.map(
    (o) => `${getContractPeriodLabel(o.type)}: ${formatRp(o.cycleRent)} (ekuiv. 10 hr ${formatRp(o.equivalent10Day)})`
  );
  const line = `💬 Nego & kontrak: sewa sekarang ${formatRp(currentRent)} · tarif efektif ${formatRp(effectiveRent)} · batas nyaman ${formatRp(comfortCap)} · tawaran wajar ${formatRp(suggestedCounter)}${offerRent !== null ? ` (tawaran penghuni ${formatRp(offerRent)})` : ''}.`;
  return {
    roomId,
    tenantName: t.name,
    currentRent,
    effectiveRent,
    comfortCap,
    offerRent,
    suggestedCounter,
    renewalOptions,
    line,
  };
}

export interface ContractNegotiationAudit {
  readonly insights: readonly TenantNegotiationInsight[];
  readonly negotiatingCount: number;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** C-27: evaluasi negosiasi harga & opsi perpanjangan kontrak seluruh penghuni. */
export function evaluateContractNegotiations(state: GameState): ContractNegotiationAudit {
  const insights: TenantNegotiationInsight[] = [];
  for (const room of state.rooms ?? []) {
    if (!room.tenant) continue;
    const insight = getTenantNegotiationInsight(state, room.id);
    if (insight) insights.push(insight);
  }
  const negotiatingCount = insights.filter((i) => i.offerRent !== null).length;
  const summary =
    insights.length === 0
      ? 'Belum ada penghuni — negosiasi harga & perpanjangan kontrak muncul setelah kamar terisi.'
      : `${insights.length} penghuni · ${negotiatingCount} sedang negosiasi harga · opsi kontrak: Bulanan 10 hr, Mingguan 5 hr (+20%/25% musim ramai), 3 Bulan DP (−5%).`;
  const advice =
    negotiatingCount > 0
      ? `${negotiatingCount} penghuni sedang menawar — pertimbangkan tawaran tengah antara sewa lama & tarif efektif sebelum memutuskan.`
      : 'Saat menaikkan tarif, cek batas nyaman penghuni; tawarkan 3 Bulan DP (hemat 5%) atau Mingguan saat musim ramai.';
  return {
    insights,
    negotiatingCount,
    summary,
    advice,
    key: `nego:${state.day}:${insights.length}:${negotiatingCount}`,
  };
}

// ── C-28: variasi konflik kecil yang bisa dimediasi ──────────────────────────

export interface DramaVarietyAudit {
  readonly totalKinds: number;
  readonly recentKinds: readonly string[];
  readonly blockedKinds: readonly string[];
  readonly activeTitle: string | null;
  readonly verdict: 'bervariasi' | 'cukup' | 'monoton';
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** C-28: evaluasi variasi konflik/drama kecil antarpenghuni yang bisa dimediasi. */
export function evaluateDramaVariety(state: GameState): DramaVarietyAudit {
  const recent = getRecentDramaKinds(state);
  const recentKinds = recent.map((r) => r.kind);
  const blocked = blockedDramaKinds(state);
  const active = state.activeDrama && !state.activeDrama.resolved ? state.activeDrama : null;
  let verdict: DramaVarietyAudit['verdict'];
  if (!active && recentKinds.length === 0) verdict = 'cukup';
  else if (blocked.length < DRAMA_KINDS.length - 1) verdict = 'bervariasi';
  else verdict = 'monoton';
  const summary = `${DRAMA_KINDS.length} jenis konflik kecil tersedia · ${recentKinds.length} pernah muncul${blocked.length > 0 ? ` · ${blocked.length} masih jeda` : ''}${active ? ` · aktif: ${active.title}` : ''}.`;
  const advice = active
    ? 'Ada konflik aktif — temui penghuni di kamar lalu pilih "Selesaikan Drama" untuk mediasi (+rating & review).'
    : verdict === 'bervariasi'
      ? 'Variasi konflik & mediasi sudah hidup — selesaikan drama dengan adil agar suasana kos tetap rukun.'
      : 'Konflik kecil (parkir motor, piring numpuk, antre jemuran, musik malam, dll.) muncul otomatis — mediasi lewat modal penghuni.';
  return {
    totalKinds: DRAMA_KINDS.length,
    recentKinds,
    blockedKinds: blocked,
    activeTitle: active ? active.title : null,
    verdict,
    summary,
    advice,
    key: `dramavar:${state.day}:${DRAMA_KINDS.length}:${recentKinds.join(',')}:${blocked.length}:${active ? 1 : 0}`,
  };
}

// ── util kecil: ringkasan interaksi untuk satu kamar ──────────────────────────

export function getRoomInteractionLabel(
  state: GameState,
  room: Pick<RoomState, 'id'>
): string {
  const idx = (state.rooms ?? []).findIndex((r) => r.id === room.id);
  if (idx < 0) return '';
  const partner = findTenantInteractionPartner(state, idx);
  return partner ? `🤝 ${partner.label} ${partner.partnerName} (+${partner.satisfactionGain}%)` : '';
}

/** Alias kecil agar pemanggil UI tidak perlu mengimpor chemistry langsung. */
export function roomChemistryLabel(state: GameState, roomId: number): string {
  return getRoomChemistrySummary(state.rooms, roomId).label ?? '';
}
