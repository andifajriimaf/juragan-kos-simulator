import { recordTenantDeparture } from '../tenant/tenantDeparture.ts';
import type { GameState } from '../../types.ts';
import { formatRp, FURNITURE_CATALOG, roomHasBed } from '../../data/data.ts';
import { computeTenantLoyalty, describeMoveOutReason, loyaltyPatienceBonus } from '../tenant/tenantLoyalty.ts';

export const BASIC_BED_PRICE = FURNITURE_CATALOG.find((c) => c.id === 'kasur')?.price ?? 350_000;

/**
 * Anti-softlock pemain baru (Hari 1–3):
 * Cegah pemain menghabiskan modal awal untuk dekor/cat sebelum punya 1 Kasur agar kos bisa mulai disewa.
 */
export function shouldGuardBuyBedFirst(
  st: Pick<GameState, 'rooms' | 'money' | 'inventory' | 'testMode'>,
  purchasePrice: number,
  isBedPurchase = false
): boolean {
  if (st.testMode || isBedPurchase || purchasePrice <= 0) return false;
  const hasAnyBedOrTenant = st.rooms.some((r) => Boolean(r.tenant) || roomHasBed(r));
  if (hasAnyBedOrTenant) return false;
  const hasBedInStock = (st.inventory?.kasur ?? 0) > 0 || (st.inventory?.kasur_mewah ?? 0) > 0;
  if (hasBedInStock) return false;
  return st.money - purchasePrice < BASIC_BED_PRICE;
}

export const MAX_BANK_TX_HISTORY = 120;
export const MAX_WA_HISTORY = 60;
export const MAX_CARIKOS_REVIEWS = 50;
export const RENT_NEGO_REMIND_DAYS = 2;
export const RENT_NEGO_EXPIRE_DAYS = 3;
export const ZERO_SATISFACTION_THRESHOLD = 5;
export const ZERO_SATISFACTION_LEAVE_DAYS = 3;
export const DEFAULT_MONEY_TAP_DEBOUNCE_MS = 280;

/**
 * Guard anti double-tap untuk tombol transaksi uang di HP layar sentuh.
 * Mengembalikan `true` jika ketukan boleh dijalankan, `false` jika terlalu cepat (< windowMs).
 */
export function createTapDebounce(windowMs = DEFAULT_MONEY_TAP_DEBOUNCE_MS) {
  const lastAt = new Map<string, number>();
  return (actionKey: string, nowMs: number = Date.now()): boolean => {
    const prev = lastAt.get(actionKey);
    if (typeof prev === 'number' && nowMs - prev < windowMs) {
      return false;
    }
    lastAt.set(actionKey, nowMs);
    return true;
  };
}

export interface OvernightOjolResult {
  kind: 'none' | 'picked_up_at_door' | 'ghost_cleaned' | 'missed_overnight';
  roomIndex?: number;
  tenantName?: string;
  itemLabel?: string;
  waText?: string;
  eventText?: string;
}

/**
 * Tangani paket Ojol saat ganti hari (tidur):
 * - Sudah ditaruh di depan pintu: penghuni ambil otomatis tanpa penalti.
 * - Penghuni target sudah pindah/kosong: bersihkan paket hantu tanpa penalti.
 * - Masih dipegang pemain / tertinggal di gerbang semalaman: reset bersih + penalti kepuasan/rating.
 */
export function resolveOvernightOjolOrder(st: GameState): OvernightOjolResult {
  const ojol = st.ojolOrder;
  if (!ojol || !ojol.active) return { kind: 'none' };

  const wasAtDoor = Boolean(ojol.placedAtDoor);
  const roomIndex = ojol.roomIndex;
  const tenantName = ojol.tenantName;
  const itemLabel = ojol.itemLabel;

  ojol.active = false;
  ojol.pickedUp = false;
  ojol.placedAtDoor = false;
  ojol.notifiedViaWa = false;

  if (wasAtDoor) {
    return { kind: 'picked_up_at_door', roomIndex, tenantName, itemLabel };
  }

  const targetRoom = st.rooms[roomIndex];
  if (!targetRoom?.tenant || targetRoom.tenant.name !== tenantName) {
    return { kind: 'ghost_cleaned', roomIndex, tenantName, itemLabel };
  }

  return {
    kind: 'missed_overnight',
    roomIndex,
    tenantName,
    itemLabel,
    waText: `Juragan, paket ${itemLabel} saya kemarin belum sempat diantar ya? Tolong lain kali segera ditaruh di depan pintu kamar ya 😔`,
    eventText: `📦 Paket Ojol (${itemLabel}) untuk ${tenantName} tidak diantar semalam — kepuasan turun & Rating −0,12★.`,
  };
}

export interface RentNegoTickAction {
  kind: 'remind' | 'expired';
  roomIndex: number;
  roomId: number;
  tenantName: string;
  waText: string;
  eventText?: string;
}

/**
 * Cegah negosiasi kenaikan sewa WA menggantung selamanya saat pemain lupa membalas:
 * - Hari +2: kirim pengingat sopan di WA.
 * - Hari +3: kadaluarsa otomatis, kembali ke tarif lama secara adil.
 */
export function tickPendingRentNegotiations(st: GameState): RentNegoTickAction[] {
  const actions: RentNegoTickAction[] = [];
  st.rooms.forEach((room, roomIndex) => {
    const t = room.tenant;
    const nego = t?.rentNegotiation;
    if (!t || !nego || nego.status !== 'pending') return;
    const age = st.day - nego.day;
    if (age >= RENT_NEGO_EXPIRE_DAYS) {
      t.rentNegotiation = null;
      const oldRent = t.agreedRent || nego.offerRent;
      actions.push({
        kind: 'expired',
        roomIndex,
        roomId: room.id,
        tenantName: t.name,
        waText: `Karena belum ada kabar 3 hari soal nego tarif Kamar ${room.id}, saya anggap sewa tetap di ${formatRp(oldRent)}/10 hari dulu ya Juragan 🙏`,
        eventText: `💬 Nego tarif Kamar ${room.id} (${t.name}) kadaluarsa setelah 3 hari — sewa tetap ${formatRp(oldRent)}.`,
      });
    } else if (age === RENT_NEGO_REMIND_DAYS) {
      actions.push({
        kind: 'remind',
        roomIndex,
        roomId: room.id,
        tenantName: t.name,
        waText: `Halo Juragan, gimana soal nego tarif Kamar ${room.id} (${formatRp(nego.offerRent)}/10 hari) kemarin? Masih saya tunggu konfirmasinya di WA ya 🙏`,
      });
    }
  });
  return actions;
}

export interface ZeroSatisfactionMoveOutResult {
  movedOut: boolean;
  tenantName?: string;
  roomId?: number;
  waText?: string;
  eventText?: string;
  reviewText?: string;
}

/**
 * Jika kepuasan penghuni non-arc kritis (<= 5%) selama 3 hari berturut-turut,
 * penghuni pamit pindah karena tidak betah & meninggalkan ulasan ★1 di CariKos.
 * P4-29: penghuni yang loyal (kepuasan tinggi, lama tinggal, sering dibantu) diberi
 * tambahan hari sabar sebelum benar-benar pamit.
 */
export function evaluateZeroSatisfactionMoveOut(
  st: GameState,
  roomIndex: number
): ZeroSatisfactionMoveOutResult {
  const room = st.rooms[roomIndex];
  const t = room?.tenant;
  if (!room || !t) return { movedOut: false };

  const sat = t.satisfaction ?? 74;
  if (sat > 15) {
    t.zeroSatisfactionDays = 0;
    return { movedOut: false };
  }

  // Karakter cerita aktif dilindungi agar alur cerita tidak putus tiba-tiba.
  if (t.storyArcId && !t.storyArcDone) {
    return { movedOut: false };
  }

  if (sat <= ZERO_SATISFACTION_THRESHOLD) {
    t.zeroSatisfactionDays = (t.zeroSatisfactionDays ?? 0) + 1;
    const loyalty = computeTenantLoyalty(st, room.id, t);
    const patienceDays = ZERO_SATISFACTION_LEAVE_DAYS + loyaltyPatienceBonus(loyalty);
    if (t.zeroSatisfactionDays >= patienceDays) {
      const tenantName = t.name;
      const roomId = room.id;
      const texts = describeMoveOutReason('kepuasan_anjlok', tenantName, roomId);
      recordTenantDeparture(st, room, 'kepuasan_anjlok');
      room.tenant = null;
      if (st.story?.tenantRoster) {
        delete st.story.tenantRoster[String(roomId)];
      }
      return {
        movedOut: true,
        tenantName,
        roomId,
        waText: texts.waText,
        eventText: texts.eventText,
        reviewText: texts.reviewText,
      };
    }
  }
  return { movedOut: false };
}

/**
 * Pangkas array riwayat panjang agar save file sesi 100+ hari tetap kecil dan tidak memenuhi localStorage HP.
 */
export function pruneLongSessionHistory(st: GameState): void {
  if (Array.isArray(st.bankHistory) && st.bankHistory.length > MAX_BANK_TX_HISTORY) {
    st.bankHistory = st.bankHistory.slice(-MAX_BANK_TX_HISTORY);
  }
  if (Array.isArray(st.whatsappMessages) && st.whatsappMessages.length > MAX_WA_HISTORY) {
    st.whatsappMessages = st.whatsappMessages.slice(-MAX_WA_HISTORY);
  }
  if (Array.isArray(st.cariKosReviews) && st.cariKosReviews.length > MAX_CARIKOS_REVIEWS) {
    st.cariKosReviews = st.cariKosReviews.slice(-MAX_CARIKOS_REVIEWS);
  }
}
