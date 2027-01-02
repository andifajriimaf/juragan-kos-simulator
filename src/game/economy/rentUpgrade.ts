import { recordTenantDeparture } from '../tenant/tenantDeparture.ts';
import type {
  FurnitureType,
  GameState,
  RoomState,
  TenantData,
  WallPaintId,
  WhatsAppMessage,
} from '../../types.ts';
import { computeRoomRent, formatClock, formatRp, getMaxRoomRent } from '../../data/data.ts';
import { getRatingTierInfo } from '../../data/economyConfig.ts';
import { getContractPeriodText, scaleMonthlyRentForContract } from './rentContracts.ts';
import {
  clampCustomRentDelta,
  computeEffectiveRoomRent,
  getRoomBlock,
  MIN_EFFECTIVE_ROOM_RENT,
} from './roomRent.ts';
import { syncPhoneBadgeSeen } from '../core/phoneBadge.ts';
import { getAccreditationRentCapBonus } from '../core/accreditation.ts';
import { recordTenantDecision } from '../tenant/tenantLoyalty.ts';

export interface RentUpgradeOptions {
  furnitureId?: FurnitureType;
  wallPaint?: WallPaintId;
  isGlobal?: boolean;
  /** Jika true, jangan kirim WA terpisah karena sedang memenuhi keluhan WA aktif. */
  suppressWa?: boolean;
  avatarUrl?: string;
}

export interface RentUpgradeResult {
  status: 'empty' | 'no_increase' | 'complaint_deferred' | 'accepted' | 'negotiating';
  roomId: number;
  oldRent: number;
  newRent: number;
  offerRent?: number;
  satisfactionDelta: number;
  toastText?: string;
}

export interface GlobalRentUpgradeSummary {
  affectedCount: number;
  acceptedCount: number;
  negotiatingCount: number;
}

export type RentNegotiationDecision = 'accept_offer' | 'counter_middle' | 'insist_full';

export interface RentNegotiationResolution {
  ok: boolean;
  outcome?:
    | 'accepted_offer'
    | 'accepted_middle'
    | 'countered_round2'
    | 'insisted_stayed'
    | 'insisted_story_stayed'
    | 'will_move_out';
  finalRent?: number;
  nextOfferRent?: number;
  satisfactionDelta: number;
  toastText?: string;
}

export interface CycleFinalizeResult {
  movedOut: boolean;
  tenantName: string;
  promotedRent: number | null;
}

function roundTo5k(amount: number): number {
  return Math.round(amount / 5_000) * 5_000;
}

function clampRoomRent(amount: number, block?: 'A' | 'B', accreditationCapBonus = 0): number {
  const maxRent = getMaxRoomRent(block) + Math.max(0, accreditationCapBonus);
  return Math.min(maxRent, Math.max(MIN_EFFECTIVE_ROOM_RENT, roundTo5k(amount)));
}

/** Hitung tarif efektif sebuah kamar pada state saat ini (sudah termasuk Blok B VIP +35%, tier, markup, & batas min/maks). */
export function computeRoomEffectiveRentForState(
  st: Pick<GameState, 'upgrades' | 'kosTheme' | 'rating' | 'risk'> & Partial<Pick<GameState, 'accreditation'>>,
  room: Pick<RoomState, 'id' | 'block' | 'furniture' | 'wallPaint' | 'customRentDelta'>
): number {
  const block = getRoomBlock(room);
  const baseRent = computeRoomRent(
    room.furniture,
    room.wallPaint,
    Boolean(st.upgrades?.fasad_mewah),
    st.kosTheme,
    block
  );
  const tierMult = getRatingTierInfo(st.rating ?? 2).rentMultiplier;
  const markupPct = st.risk?.rentMarkupPct ?? 0;
  const capBonus = getAccreditationRentCapBonus(st);
  return computeEffectiveRoomRent(baseRent, tierMult, markupPct, room.customRentDelta, block, capBonus);
}

/** Hitung ambang batas budget penghuni dengan mempertimbangkan matchScore & sifat karakter. */
export function computeTenantRentComfortCap(tenant: TenantData): number {
  const baseBudget = Number.isFinite(tenant.dailyBudget) && tenant.dailyBudget > 0 ? tenant.dailyBudget : 500_000;
  const matchAllowance = (tenant.matchScore ?? 0) * 35_000;
  let cap = baseBudget + matchAllowance + 80_000;
  if (tenant.trait === 'pelit') cap -= 60_000;
  else if (tenant.trait === 'ramah') cap += 75_000;
  return cap;
}

/** Apakah kenaikan harga ini memicu penghuni meminta negosiasi lewat WhatsApp? */
export function shouldTriggerRentNegotiation(
  tenant: TenantData,
  currentRent: number,
  targetRent: number
): boolean {
  const cap = computeTenantRentComfortCap(tenant);
  const jump = targetRent - currentRent;
  if (targetRent > cap) return true;
  if (tenant.trait === 'pelit' && jump >= 150_000) return true;
  return false;
}

/** Hitung tawaran harga nego yang realistis di antara harga lama & harga baru (maksimal potongan ~22–30% dari tarif baru). */
export function computeNegotiationOfferRent(
  tenant: TenantData,
  currentRent: number,
  targetRent: number
): number {
  const cap = computeTenantRentComfortCap(tenant);
  const jump = Math.max(0, targetRent - currentRent);
  // Batas bawah realistis agar penghuni tidak menawar anjlok (mis. 800rb jadi 300rb):
  // - pelit: minimal 70% dari tarif baru
  // - normal: minimal 74% dari tarif baru
  // - ramah: minimal 78% dari tarif baru
  const minTargetRatio = tenant.trait === 'pelit' ? 0.7 : tenant.trait === 'ramah' ? 0.78 : 0.74;
  const realisticFloor = Math.max(currentRent + jump * 0.42, targetRent * minTargetRatio);
  const midpoint = currentRent + jump * 0.58;
  const desired = Math.min(midpoint, Math.max(realisticFloor, cap));
  const rounded = clampRoomRent(Math.max(realisticFloor, desired), targetRent > getMaxRoomRent('A') ? 'B' : 'A');
  if (rounded >= targetRent) {
    return Math.max(currentRent + 5_000, targetRent - 25_000);
  }
  if (rounded <= currentRent) {
    return Math.min(targetRent - 5_000, currentRent + 25_000);
  }
  return rounded;
}

/** Hitung harga jalan tengah untuk tombol "Tawar Tengah" (ronde 2 nego). */
export function computeMiddleCounterRent(offerRent: number, proposedRent: number): number {
  if (proposedRent - offerRent < 10_000) return proposedRent;
  const mid = clampRoomRent((offerRent + proposedRent) * 0.5, proposedRent > getMaxRoomRent('A') ? 'B' : 'A');
  if (mid <= offerRent) return Math.min(proposedRent, offerRent + 5_000);
  if (mid >= proposedRent) return Math.max(offerRent, proposedRent - 5_000);
  return mid;
}

function isMatchingActiveComplaint(
  tenant: TenantData,
  opts?: RentUpgradeOptions
): boolean {
  const c = tenant.complaint;
  if (!c || c.resolved) return false;
  if (c.kind === 'ac' && opts?.furnitureId === 'ac') return true;
  if (c.kind === 'kasur_mewah' && opts?.furnitureId === 'kasur_mewah') return true;
  if (c.kind === 'paint' && opts?.wallPaint && opts.wallPaint === c.targetPaint) return true;
  return false;
}

function mergeReasons(existing: string[] | undefined, nextReason: string, sameDay: boolean): string[] {
  const base = sameDay && Array.isArray(existing) ? [...existing] : [];
  if (nextReason && !base.includes(nextReason)) {
    base.push(nextReason);
  }
  return base;
}

function formatReasonsList(reasons: string[]): string {
  if (reasons.length === 0) return 'upgrade kamar';
  if (reasons.length === 1) return reasons[0];
  if (reasons.length === 2) return `${reasons[0]} & ${reasons[1]}`;
  return `${reasons.slice(0, -1).join(', ')}, & ${reasons[reasons.length - 1]}`;
}

function upsertRentUpgradeWaMessage(
  st: GameState,
  roomIndex: number,
  room: RoomState,
  tenant: TenantData,
  text: string,
  isNegotiation: boolean,
  avatarUrl = ''
): void {
  st.whatsappMessages ??= [];
  const timeLabel = formatClock(st.timeOfDay ?? 8);
  const existing = [...st.whatsappMessages]
    .reverse()
    .find(
      (m) =>
        m.roomIndex === roomIndex &&
        m.senderName === tenant.name &&
        m.rentUpgradeDay === st.day &&
        !m.replyText
    );
  if (existing) {
    existing.text = text;
    existing.timeLabel = timeLabel;
    existing.read = false;
    existing.isRentNegotiation = isNegotiation;
    existing.waContext = isNegotiation ? 'rent_nego' : 'rent_upgrade';
    return;
  }
  const msg: WhatsAppMessage = {
    id: `wa_rent_${st.day}_${room.id}_${st.whatsappMessages.length + 1}`,
    roomIndex,
    roomId: room.id,
    senderName: tenant.name,
    senderRole: tenant.archetypeLabel || 'Anak Kos',
    avatarUrl,
    day: st.day,
    timeLabel,
    text,
    read: false,
    rentUpgradeDay: st.day,
    isRentNegotiation: isNegotiation,
    waContext: isNegotiation ? 'rent_nego' : 'rent_upgrade',
  };
  st.whatsappMessages.push(msg);
  if (st.whatsappMessages.length > 60) {
    st.whatsappMessages = st.whatsappMessages.slice(-60);
  }
}

function adjustSatisfactionClamped(tenant: TenantData, delta: number): void {
  const prev = tenant.satisfaction ?? 74;
  tenant.satisfaction = Math.max(0, Math.min(100, Math.round(prev + delta)));
  tenant.lastSatisfactionDelta = (tenant.lastSatisfactionDelta ?? 0) + delta;
}

/**
 * Evaluasi penyesuaian harga kamar saat furnitur dipasang, kamar dicat, atau fasad/tema di-upgrade.
 * - Kamar kosong: tidak kirim WA, harga baru langsung siap untuk calon berikutnya.
 * - Kamar terisi: selalu berlaku mulai siklus tagihan berikutnya (`pendingRent`) — tidak menagih dadakan
 *   di siklus berjalan ataupun menaikkan tagihan `due`/`late` yang sudah jatuh tempo.
 * - Beberapa upgrade di hari yang sama digabung jadi 1 chat WA rangkuman per kamar.
 * - Jika melewati budget (atau penghuni `pelit` / karakter cerita), memicu negosiasi WA.
 */
export function applyRoomUpgradeRentAdjustment(
  st: GameState,
  roomIndex: number,
  reasonLabel: string,
  opts?: RentUpgradeOptions
): RentUpgradeResult {
  const room = st.rooms[roomIndex];
  if (!room) {
    return { status: 'empty', roomId: 0, oldRent: 0, newRent: 0, satisfactionDelta: 0 };
  }
  const baseTargetRent = computeRoomEffectiveRentForState(st, room);
  const tenant = room.tenant;
  if (!tenant) {
    return {
      status: 'empty',
      roomId: room.id,
      oldRent: baseTargetRent,
      newRent: baseTargetRent,
      satisfactionDelta: 0,
    };
  }
  if (opts?.wallPaint || opts?.furnitureId) {
    tenant.recentRenovation = { day: st.day, paint: opts.wallPaint, furniture: opts.furnitureId };
  }
  const targetRent = scaleMonthlyRentForContract(baseTargetRent, tenant.contractType, st.day);

  const currentRent = tenant.agreedRent || computeRoomRent(
    room.furniture,
    room.wallPaint,
    Boolean(st.upgrades?.fasad_mewah),
    st.kosTheme,
    getRoomBlock(room)
  );
  const baselineRent = Math.max(currentRent, tenant.pendingRent ?? 0);

  // Jangan pernah menurunkan sewa gara-gara upgrade (misal penghuni dulu dapat bonus kecocokan tinggi).
  if (targetRent <= baselineRent) {
    return {
      status: 'no_increase',
      roomId: room.id,
      oldRent: currentRent,
      newRent: baselineRent,
      satisfactionDelta: 0,
    };
  }

  // Jika upgrade ini tepat memenuhi keluhan/request aktif penghuni, simpan pendingRent tanpa WA dobel.
  if (isMatchingActiveComplaint(tenant, opts)) {
    const sameDay = tenant.pendingRentDay === st.day;
    tenant.pendingRent = targetRent;
    tenant.pendingRentReasons = mergeReasons(tenant.pendingRentReasons, reasonLabel, sameDay);
    tenant.pendingRentDay = st.day;
    tenant.rentNegotiation = null;
    tenant.moveOutOnCycleEnd = false;
    return {
      status: 'complaint_deferred',
      roomId: room.id,
      oldRent: currentRent,
      newRent: targetRent,
      satisfactionDelta: 0,
      toastText: `Permintaan ${tenant.name} terpenuhi! Konfirmasi di WA untuk klaim +0,25★ & sewa ${formatRp(targetRent)} (berlaku tagihan depan).`,
    };
  }

  const sameDay =
    tenant.pendingRentDay === st.day || tenant.rentNegotiation?.day === st.day;
  const existingReasons = tenant.rentNegotiation?.reasons ?? tenant.pendingRentReasons;
  const mergedReasons = mergeReasons(existingReasons, reasonLabel, sameDay);
  const reasonText = formatReasonsList(mergedReasons);
  const needsNego = shouldTriggerRentNegotiation(tenant, currentRent, targetRent);

  if (needsNego) {
    const offerRent = computeNegotiationOfferRent(tenant, currentRent, targetRent);
    tenant.rentNegotiation = {
      proposedRent: targetRent,
      offerRent,
      reasons: mergedReasons,
      day: st.day,
      status: 'pending',
    };
    tenant.pendingRentDay = st.day;
    tenant.moveOutOnCycleEnd = false;

    if (!opts?.suppressWa) {
      const periodText = getContractPeriodText(tenant.contractType);
      const waText = `Juragan, Kamar ${room.id} makin bagus nih (${reasonText}), tapi tarif ${formatRp(targetRent)}/${periodText} agak berat buat budget saya 😅 Boleh nego jadi ${formatRp(offerRent)} mulai tagihan depan nggak?`;
      upsertRentUpgradeWaMessage(st, roomIndex, room, tenant, waText, true, opts?.avatarUrl);
    }

    return {
      status: 'negotiating',
      roomId: room.id,
      oldRent: currentRent,
      newRent: targetRent,
      offerRent,
      satisfactionDelta: 0,
      toastText: `${tenant.name} (K.${room.id}) kirim WA minta nego tarif baru ${formatRp(targetRent)} → ${formatRp(offerRent)} (cek WhatsApp).`,
    };
  }

  // Masuk budget → langsung setuju untuk tagihan berikutnya!
  const isPremiumJump =
    opts?.furnitureId === 'kasur_mewah' ||
    opts?.furnitureId === 'meja_bagus' ||
    opts?.furnitureId === 'ac';
  const satDelta = isPremiumJump ? 8 : 5;
  adjustSatisfactionClamped(tenant, satDelta);

  tenant.pendingRent = targetRent;
  tenant.pendingRentReasons = mergedReasons;
  tenant.pendingRentDay = st.day;
  tenant.rentNegotiation = null;
  tenant.moveOutOnCycleEnd = false;

  if (!opts?.suppressWa) {
    const periodText = getContractPeriodText(tenant.contractType);
    const waText = `Wah makasih banyak Juragan, Kamar ${room.id} sekarang tambah ${reasonText}! Siap, mulai tagihan depan sewanya jadi ${formatRp(targetRent)}/${periodText} ya 😊`;
    upsertRentUpgradeWaMessage(st, roomIndex, room, tenant, waText, false, opts?.avatarUrl);
  }

  return {
    status: 'accepted',
    roomId: room.id,
    oldRent: currentRent,
    newRent: targetRent,
    satisfactionDelta: satDelta,
    toastText: `Tarif K.${room.id} naik ${formatRp(currentRent)} → ${formatRp(targetRent)} (berlaku tagihan depan).`,
  };
}

/**
 * Terapkan penyesuaian sewa untuk upgrade global (Fasad Mewah / Ganti Tema Kos) ke semua kamar terisi
 * yang tarif barunya memang lebih tinggi.
 */
export function applyGlobalUpgradeRentAdjustment(
  st: GameState,
  reasonLabel: string,
  avatarForTenant?: (t: TenantData) => string
): GlobalRentUpgradeSummary {
  let affectedCount = 0;
  let acceptedCount = 0;
  let negotiatingCount = 0;
  st.rooms.forEach((room, idx) => {
    if (!room.tenant) return;
    const res = applyRoomUpgradeRentAdjustment(st, idx, reasonLabel, {
      isGlobal: true,
      avatarUrl: avatarForTenant ? avatarForTenant(room.tenant) : '',
    });
    if (res.status === 'accepted') {
      affectedCount += 1;
      acceptedCount += 1;
    } else if (res.status === 'negotiating') {
      affectedCount += 1;
      negotiatingCount += 1;
    }
  });
  return { affectedCount, acceptedCount, negotiatingCount };
}

/**
 * Keputusan Juragan di WhatsApp untuk nego kenaikan sewa penghuni:
 * - `accept_offer`: kasih harga nego → penghuni senang (+6% kepuasan), `pendingRent = offerRent`.
 * - `insist_full`: tetap harga penuh →
 *    - karakter cerita aktif (`storyArcId && !storyArcDone`): tetap bertahan (-10% kepuasan) agar arc tidak putus;
 *    - jauh di atas budget atau sifat `pelit`: pamit pindah sopan di akhir siklus (`moveOutOnCycleEnd = true`);
 *    - masih tipis di atas budget: terpaksa setuju harga penuh (-8% kepuasan).
 */
export function resolveRentNegotiation(
  st: GameState,
  roomIndex: number,
  decision: RentNegotiationDecision,
  avatarUrl = ''
): RentNegotiationResolution {
  const room = st.rooms[roomIndex];
  const tenant = room?.tenant;
  const nego = tenant?.rentNegotiation;
  if (!room || !tenant || !nego || nego.status !== 'pending') {
    return { ok: false, satisfactionDelta: 0 };
  }

  // Semua nominal nego mengikuti siklus kontrak penyewa (5/10/30 hari) — jangan hardcode 10 hari.
  const periodText = getContractPeriodText(tenant.contractType);

  const waList = (st.whatsappMessages ??= []);
  const negoWa = [...waList]
    .reverse()
    .find((m) => m.roomIndex === roomIndex && m.senderName === tenant.name && m.isRentNegotiation);

  const timeLabel = formatClock(st.timeOfDay ?? 8);
  const pushFollowUp = (juraganReply: string, tenantReply: string, keepNegotiating = false) => {
    if (negoWa) {
      negoWa.replyText = juraganReply;
      negoWa.isRentNegotiation = false;
      negoWa.read = true;
    }
    waList.push({
      id: `wa_rent_res_${st.day}_${room.id}_${waList.length + 1}`,
      roomIndex,
      roomId: room.id,
      senderName: tenant.name,
      senderRole: tenant.archetypeLabel || 'Anak Kos',
      avatarUrl: avatarUrl || negoWa?.avatarUrl || '',
      day: st.day,
      timeLabel,
      text: tenantReply,
      read: true,
      isRentNegotiation: keepNegotiating || undefined,
      waContext: 'rent_nego_followup',
    });
    if (waList.length > 60) {
      st.whatsappMessages = waList.slice(-60);
    }
    syncPhoneBadgeSeen(st);
  };

  if (decision === 'accept_offer') {
    tenant.pendingRent = nego.offerRent;
    tenant.pendingRentReasons = [...nego.reasons];
    tenant.rentNegotiation = null;
    tenant.moveOutOnCycleEnd = false;
    adjustSatisfactionClamped(tenant, 6);
    // P4-30: menuruti tawaran penghuni membangun loyalitas jangka panjang.
    recordTenantDecision(st, room.id, tenant, 'turunkan_tarif');
    pushFollowUp(
      `Boleh, khusus buat ${tenant.name} saya kasih ${formatRp(nego.offerRent)}/${periodText} mulai tagihan depan ya 👍`,
      `Asik makasih banget Juragan baik hati! Deal ${formatRp(nego.offerRent)} mulai tagihan depan ya 😊🙏`
    );
    return {
      ok: true,
      outcome: 'accepted_offer',
      finalRent: nego.offerRent,
      satisfactionDelta: 6,
      toastText: `Nego disepakati! Sewa K.${room.id} (${tenant.name}) jadi ${formatRp(nego.offerRent)} mulai tagihan depan (+6% kepuasan).`,
    };
  }

  if (decision === 'counter_middle' && (nego.round ?? 1) < 2) {
    const middleRent = computeMiddleCounterRent(nego.offerRent, nego.proposedRent);
    if (middleRent > nego.offerRent && middleRent < nego.proposedRent) {
      const cap = computeTenantRentComfortCap(tenant);
      const acceptsMiddle = tenant.trait === 'ramah' || (tenant.trait !== 'pelit' && middleRent <= cap + 140_000);
      if (acceptsMiddle) {
        tenant.pendingRent = middleRent;
        tenant.pendingRentReasons = [...nego.reasons];
        tenant.rentNegotiation = null;
        tenant.moveOutOnCycleEnd = false;
        adjustSatisfactionClamped(tenant, 2);
        pushFollowUp(
          `Kalau ${formatRp(nego.offerRent)} belum masuk nih ${tenant.name}, gimana kalau kita ambil tengah di ${formatRp(middleRent)}/${periodText} mulai tagihan depan?`,
          `Oke deh Juragan, ${formatRp(middleRent)} masih adil buat saya soalnya kamarnya makin nyaman. Deal ya! 🤝😊`
        );
        return {
          ok: true,
          outcome: 'accepted_middle',
          finalRent: middleRent,
          satisfactionDelta: 2,
          toastText: `Tawar tengah deal! Sewa K.${room.id} (${tenant.name}) jadi ${formatRp(middleRent)} mulai tagihan depan (+2% kepuasan).`,
        };
      }

      // Ronde 2: penghuni naikkan tawarannya satu langkah lagi sebagai tawaran terakhir
      const rawFinal = clampRoomRent(
        (nego.offerRent + middleRent) * 0.5,
        getRoomBlock(room),
        getAccreditationRentCapBonus(st)
      );
      const finalOffer =
        rawFinal > nego.offerRent && rawFinal < middleRent
          ? rawFinal
          : Math.min(middleRent - 5_000, nego.offerRent + 5_000);
      const nextOffer = finalOffer > nego.offerRent && finalOffer < nego.proposedRent ? finalOffer : middleRent;
      const prevOffer = nego.offerRent;
      nego.offerRent = nextOffer;
      nego.round = 2;
      nego.day = st.day;
      nego.remindedDay = undefined;
      pushFollowUp(
        `Kalau ${formatRp(prevOffer)} masih terlalu rendah ${tenant.name}, gimana kalau kita ketemu tengah di ${formatRp(middleRent)}/${periodText}?`,
        `Aduh masih agak mepet buat saya Juragan 😅 Mentok banget saya sanggup di ${formatRp(nextOffer)}/${periodText} mulai tagihan depan, gimana bisa? 🙏`,
        true
      );
      return {
        ok: true,
        outcome: 'countered_round2',
        nextOfferRent: nextOffer,
        satisfactionDelta: 0,
        toastText: `${tenant.name} menaikkan tawarannya jadi ${formatRp(nextOffer)} (tawaran terakhir).`,
      };
    }
  }

  // decision === 'insist_full'
  const isActiveStoryTenant = Boolean(tenant.storyArcId && !tenant.storyArcDone);
  const cap = computeTenantRentComfortCap(tenant);
  const cannotAfford = !isActiveStoryTenant && (nego.proposedRent > cap + 100_000 || tenant.trait === 'pelit');

  if (isActiveStoryTenant) {
    tenant.pendingRent = nego.proposedRent;
    tenant.pendingRentReasons = [...nego.reasons];
    tenant.rentNegotiation = null;
    tenant.moveOutOnCycleEnd = false;
    adjustSatisfactionClamped(tenant, -10);
    pushFollowUp(
      `Maaf ya ${tenant.name}, fasilitasnya sudah naik kelas jadi tarif tetap ${formatRp(nego.proposedRent)} mulai tagihan depan.`,
      `Waduh lumayan berat sih Juragan, tapi saya masih butuh banget tinggal di sini. Saya usahakan ${formatRp(nego.proposedRent)} mulai tagihan depan ya 😔`
    );
    return {
      ok: true,
      outcome: 'insisted_story_stayed',
      finalRent: nego.proposedRent,
      satisfactionDelta: -10,
      toastText: `${tenant.name} tetap bertahan dengan tarif ${formatRp(nego.proposedRent)} mulai tagihan depan (kepuasan −10%).`,
    };
  }

  if (cannotAfford) {
    tenant.pendingRent = undefined;
    tenant.pendingRentReasons = undefined;
    tenant.rentNegotiation = null;
    tenant.moveOutOnCycleEnd = true;
    adjustSatisfactionClamped(tenant, -8);
    // P4-30: tetap menagih harga penuh sampai penghuni memilih pergi → loyalitas turun.
    recordTenantDecision(st, room.id, tenant, 'naikkan_tarif');
    pushFollowUp(
      `Maaf ya ${tenant.name}, tarif Kamar ${room.id} sudah fix di ${formatRp(nego.proposedRent)}/${periodText} mulai tagihan depan.`,
      `Waduh berat banget buat kantong saya Juragan 😅 Saya lanjut sampai siklus tagihan ini selesai dulu, habis itu saya pamit pindah ya. Makasih selama ini 🙏`
    );
    return {
      ok: true,
      outcome: 'will_move_out',
      satisfactionDelta: -8,
      toastText: `${tenant.name} (K.${room.id}) tidak sanggup & akan pamit pindah setelah siklus tagihan ini selesai.`,
    };
  }

  tenant.pendingRent = nego.proposedRent;
  tenant.pendingRentReasons = [...nego.reasons];
  tenant.rentNegotiation = null;
  tenant.moveOutOnCycleEnd = false;
  adjustSatisfactionClamped(tenant, -8);
  // P4-30: penghuni tetap setuju walau berat — catat sebagai kenaikan tarif.
  recordTenantDecision(st, room.id, tenant, 'naikkan_tarif');
  pushFollowUp(
    `Maaf ya ${tenant.name}, tarif Kamar ${room.id} tetap ${formatRp(nego.proposedRent)}/${periodText} mulai tagihan depan.`,
    `Baik Juragan, agak berat sih tapi kamarnya memang makin nyaman. Saya coba usahakan ${formatRp(nego.proposedRent)} mulai tagihan depan ya.`
  );
  return {
    ok: true,
    outcome: 'insisted_stayed',
    finalRent: nego.proposedRent,
    satisfactionDelta: -8,
    toastText: `${tenant.name} setuju mencoba tarif ${formatRp(nego.proposedRent)} mulai tagihan depan (kepuasan −8%).`,
  };
}

/**
 * Penyesuaian tarif khusus manual dari menu Kamar Kos (`customRentDelta`).
 * - Jika diturunkan (`deltaDiff < 0`): langsung menurunkan `agreedRent` (dan `pendingRent` jika ada) + kepuasan +6%.
 * - Jika dinaikkan (`deltaDiff > 0`): dijadwalkan ke `pendingRent` (berlaku siklus depan, tidak menagih dadakan tagihan `due`/`late`) + kepuasan −3%.
 */
export function applyManualCustomRentDelta(
  st: GameState,
  roomIndex: number,
  nextDeltaRaw: number
): { changed: boolean; nextDelta: number; satisfactionDelta: number } {
  const room = st.rooms[roomIndex];
  if (!room) return { changed: false, nextDelta: 0, satisfactionDelta: 0 };
  const prevDelta = clampCustomRentDelta(room.customRentDelta);
  const nextDelta = clampCustomRentDelta(nextDeltaRaw);
  if (nextDelta === prevDelta) return { changed: false, nextDelta, satisfactionDelta: 0 };

  const deltaDiff = nextDelta - prevDelta;
  room.customRentDelta = nextDelta;
  const tenant = room.tenant;
  if (!tenant) return { changed: true, nextDelta, satisfactionDelta: 0 };

  const block = getRoomBlock(room);
  const capBonus = getAccreditationRentCapBonus(st);
  const isFlexibleContract = tenant.contractType === 'quarterly' || tenant.contractType === 'weekly';
  if (isFlexibleContract) {
    const scaledNext = scaleMonthlyRentForContract(
      computeRoomEffectiveRentForState(st, room),
      tenant.contractType,
      st.day
    );
    if (deltaDiff < 0) {
      const curAgreed = tenant.agreedRent || scaledNext;
      tenant.agreedRent = Math.min(curAgreed, scaledNext);
      if (typeof tenant.pendingRent === 'number' && tenant.pendingRent > 0) {
        tenant.pendingRent = Math.min(tenant.pendingRent, scaledNext);
      }
      const gain = nextDelta < 0 ? 6 : 2;
      adjustSatisfactionClamped(tenant, gain);
      return { changed: true, nextDelta, satisfactionDelta: gain };
    }
    tenant.pendingRent = scaledNext;
    adjustSatisfactionClamped(tenant, -3);
    return { changed: true, nextDelta, satisfactionDelta: -3 };
  }
  if (deltaDiff < 0) {
    tenant.agreedRent = clampRoomRent((tenant.agreedRent || 350_000) + deltaDiff, block, capBonus);
    if (typeof tenant.pendingRent === 'number' && tenant.pendingRent > 0) {
      tenant.pendingRent = clampRoomRent(tenant.pendingRent + deltaDiff, block, capBonus);
    }
    const gain = nextDelta < 0 ? 6 : 2;
    adjustSatisfactionClamped(tenant, gain);
    return { changed: true, nextDelta, satisfactionDelta: gain };
  }

  // Kenaikan manual berlaku di siklus berikutnya agar adil bagi penghuni yang sedang due/late
  const baseForNext = tenant.pendingRent ?? tenant.agreedRent ?? 350_000;
  tenant.pendingRent = clampRoomRent(baseForNext + deltaDiff, block, capBonus);
  adjustSatisfactionClamped(tenant, -3);
  return { changed: true, nextDelta, satisfactionDelta: -3 };
}

/**
 * Dipanggil setiap kali penghuni melunasi tagihan siklus berjalan dan masuk ke siklus berikutnya.
 * - Jika `moveOutOnCycleEnd`: penghuni pamit pindah sopan setelah lunas, kamar jadi kosong siap diisi penghuni baru.
 * - Jika `pendingRent`: promosikan `agreedRent = pendingRent` untuk siklus baru.
 */
export function finalizeBillingCycleForTenant(
  st: GameState,
  roomIndex: number
): CycleFinalizeResult {
  const room = st.rooms[roomIndex];
  const tenant = room?.tenant;
  if (!room || !tenant) {
    return { movedOut: false, tenantName: '', promotedRent: null };
  }
  const tenantName = tenant.name;
  // Siklus berjalan sudah lunas → reset catatan cicilan agar tidak mengurangi tagihan siklus berikutnya.
  tenant.partialRentPaid = 0;
  if (tenant.moveOutOnCycleEnd) {
    recordTenantDeparture(st, room, 'tarif_naik');
    room.tenant = null;
    if (st.story?.tenantRoster) {
      delete st.story.tenantRoster[String(room.id)];
    }
    return { movedOut: true, tenantName, promotedRent: null };
  }
  if (typeof tenant.pendingRent === 'number' && tenant.pendingRent > 0) {
    tenant.agreedRent = clampRoomRent(tenant.pendingRent, getRoomBlock(room), getAccreditationRentCapBonus(st));
    tenant.pendingRent = undefined;
    tenant.pendingRentReasons = undefined;
    return { movedOut: false, tenantName, promotedRent: tenant.agreedRent };
  }
  return { movedOut: false, tenantName, promotedRent: null };
}

/** Selesaikan dulu tagihan lama jika tarif berubah, ada cicilan, atau penghuni akan pindah. */
export function canRenewQuarterly(t: TenantData): boolean {
  return t.rentStatus === 'due' && t.contractType !== 'quarterly' && !t.moveOutOnCycleEnd &&
    (t.pendingRent ?? 0) <= 0 && (t.partialRentPaid ?? 0) <= 0;
}
