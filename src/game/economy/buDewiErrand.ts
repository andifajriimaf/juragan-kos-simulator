import type { GameState } from '../../types';

export const BU_DEWI_DEFAULT_DEADLINE_HOUR = 21.5; // 21:30
export const BU_DEWI_WA_WINDOW_START = 17.0;
export const BU_DEWI_WA_WINDOW_END = 20.5;

export interface BuDewiCombo {
  readonly itemLabel: string;
  readonly cost: number;
}

export const BU_DEWI_ERRAND_COMBOS: readonly BuDewiCombo[] = [
  { itemLabel: 'Pecel Ayam + Es Teh Manis', cost: 23_000 },
  { itemLabel: 'Pecel Lele + Es Teh Manis', cost: 20_000 },
  { itemLabel: 'Sate Usus + Kopi', cost: 16_000 },
  { itemLabel: 'Sate Kulit Ayam + Susu', cost: 18_000 },
  { itemLabel: 'Pecel Ayam + Kopi', cost: 24_000 },
  { itemLabel: 'Pecel Lele + Susu', cost: 22_000 },
];

export type BuDewiOrder = NonNullable<GameState['buDewiOrder']>;

export function isBuDewiOrderAccepted(order: GameState['buDewiOrder']): order is BuDewiOrder {
  return Boolean(order && order.status !== 'pending_wa');
}

export function isBuDewiOrderPendingWa(order: GameState['buDewiOrder']): order is BuDewiOrder {
  return Boolean(order && order.status === 'pending_wa');
}

export function formatDeadlineClock(deadlineHour = BU_DEWI_DEFAULT_DEADLINE_HOUR): string {
  const h = Math.floor(deadlineHour);
  const m = Math.round((deadlineHour - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export interface SpawnWaRequestResult {
  roomIndex: number;
  tenantName: string;
  itemLabel: string;
  cost: number;
  tip: number;
  waText: string;
}

/**
 * Mencoba memunculkan 1 permintaan WA titip makan Warung Bu Dewi (17:00–20:30).
 * Tidak langsung memindahkan uang — Juragan bebas Terima atau Tolak lewat WA.
 */
export function trySpawnWaBuDewiRequest(
  state: GameState,
  scaleReward: (base: number) => number,
  rng: () => number = Math.random
): SpawnWaRequestResult | null {
  if (state.buDewiOrder) return null;
  if (state.buDewiWaPromptDay === state.day) return null;
  if (state.timeOfDay < BU_DEWI_WA_WINDOW_START || state.timeOfDay > BU_DEWI_WA_WINDOW_END) return null;

  const eligible: number[] = [];
  for (let i = 0; i < state.rooms.length; i++) {
    const r = state.rooms[i];
    const t = r.tenant;
    if (!t) continue;
    if (t.lastBuDewiDay === state.day) continue;
    if (t.rentStatus !== 'paid') continue;
    if ((t.satisfaction ?? 75) < 35) continue;
    if (t.complaint) continue;
    eligible.push(i);
  }
  if (eligible.length === 0) return null;

  const roomIndex = eligible[Math.floor(rng() * eligible.length)];
  const room = state.rooms[roomIndex];
  const tenant = room.tenant!;
  const pick = BU_DEWI_ERRAND_COMBOS[Math.floor(rng() * BU_DEWI_ERRAND_COMBOS.length)];
  const tip = scaleReward(4_500);

  state.buDewiWaPromptDay = state.day;
  state.buDewiOrder = {
    roomIndex,
    tenantName: tenant.name,
    itemLabel: pick.itemLabel,
    cost: pick.cost,
    tip,
    paidUpfront: false,
    status: 'pending_wa',
    viaWa: true,
    deadlineHour: BU_DEWI_DEFAULT_DEADLINE_HOUR,
    pickedUp: false,
    payoutReceived: false,
    day: state.day,
  };

  const deadlineStr = formatDeadlineClock(BU_DEWI_DEFAULT_DEADLINE_HOUR);
  const waText =
    `Juragan, lagi santai nggak? Boleh titip ${pick.itemLabel} di Warung Bu Dewi seberang (sebelum ${deadlineStr})? ` +
    `Kalau sanggup nanti langsung saya transfer Rp ${pick.cost.toLocaleString('id-ID')} + tip Rp ${tip.toLocaleString('id-ID')} pas diantar!`;

  return {
    roomIndex,
    tenantName: tenant.name,
    itemLabel: pick.itemLabel,
    cost: pick.cost,
    tip,
    waText,
  };
}

export interface AcceptWaResult {
  ok: boolean;
  cost: number;
  tip: number;
  tenantName: string;
  itemLabel: string;
  roomIndex: number;
}

/** Juragan menyanggupi titipan WA → penghuni transfer uang makan di muka & misi aktif. */
export function acceptWaBuDewiRequest(state: GameState, roomIndex: number): AcceptWaResult | null {
  const order = state.buDewiOrder;
  if (!isBuDewiOrderPendingWa(order) || order.roomIndex !== roomIndex ||
      order.day !== state.day || state.timeOfDay >= (order.deadlineHour ?? BU_DEWI_DEFAULT_DEADLINE_HOUR)) return null;
  const room = state.rooms[roomIndex];
  if (!room?.tenant) {
    state.buDewiOrder = null;
    return null;
  }

  order.status = 'accepted';
  order.paidUpfront = true;
  order.viaWa = true;
  room.tenant.lastBuDewiDay = state.day;
  state.money += order.cost;

  return {
    ok: true,
    cost: order.cost,
    tip: order.tip,
    tenantName: order.tenantName,
    itemLabel: order.itemLabel,
    roomIndex,
  };
}

/** Juragan menolak titipan WA karena sedang sibuk → 0 uang berubah, 0 penalti rating/kepuasan. */
export function declineWaBuDewiRequest(
  state: GameState,
  roomIndex: number
): { tenantName: string; itemLabel: string; roomIndex: number } | null {
  const order = state.buDewiOrder;
  if (!isBuDewiOrderPendingWa(order) || order.roomIndex !== roomIndex ||
      order.day !== state.day || state.timeOfDay >= (order.deadlineHour ?? BU_DEWI_DEFAULT_DEADLINE_HOUR)) return null;
  const room = state.rooms[roomIndex];
  if (room?.tenant) {
    room.tenant.lastBuDewiDay = state.day;
  }
  const info = { tenantName: order.tenantName, itemLabel: order.itemLabel, roomIndex };
  state.buDewiOrder = null;
  return info;
}

export type CancelOrderResult =
  | { ok: true; refunded: number; tenantName: string; itemLabel: string; roomIndex: number }
  | { ok: false; reason: 'no_order' | 'already_picked_up' | 'insufficient_funds'; needed?: number };

/** Batalkan titipan yang sudah diterima tetapi belum dibeli di Warung Bu Dewi (kembalikan uang titipan). */
export function cancelAcceptedBuDewiOrder(state: GameState, roomIndex: number): CancelOrderResult {
  const order = state.buDewiOrder;
  if (!isBuDewiOrderAccepted(order) || order.roomIndex !== roomIndex) {
    return { ok: false, reason: 'no_order' };
  }
  if (order.pickedUp || order.placedAtDoor) {
    return { ok: false, reason: 'already_picked_up' };
  }

  const refund = order.paidUpfront ? order.cost : 0;
  if (refund > 0 && state.money < refund) {
    return { ok: false, reason: 'insufficient_funds', needed: refund };
  }
  if (refund > 0) {
    state.money -= refund;
  }

  const info = {
    ok: true as const,
    refunded: refund,
    tenantName: order.tenantName,
    itemLabel: order.itemLabel,
    roomIndex,
  };
  state.buDewiOrder = null;
  return info;
}

export type DeadlineEvalResult =
  | { kind: 'none' }
  | { kind: 'expired_pending_wa'; roomIndex: number; tenantName: string; itemLabel: string; waText: string }
  | {
      kind: 'expired_unbought';
      roomIndex: number;
      tenantName: string;
      itemLabel: string;
      refunded: number;
      satisfactionDelta: number;
      waText: string;
    };

/**
 * Mengevaluasi batas waktu titipan Bu Dewi (default 21:30):
 * - Pending WA tak dijawab → batal halus (0 penalti).
 * - Sudah diterima tapi belum dibeli → batal otomatis, uang titipan dikembalikan, -4% kepuasan (tanpa potong rating berat).
 * - Sudah dibeli (pickedUp) → TIDAK hangus; tetap bisa diserahkan dengan tip 50%.
 */
export function evaluateBuDewiDeadline(state: GameState): DeadlineEvalResult {
  const order = state.buDewiOrder;
  if (!order) return { kind: 'none' };
  const deadline = order.deadlineHour ?? BU_DEWI_DEFAULT_DEADLINE_HOUR;
  if (state.timeOfDay < deadline) return { kind: 'none' };

  if (order.status === 'pending_wa') {
    const res: DeadlineEvalResult = {
      kind: 'expired_pending_wa',
      roomIndex: order.roomIndex,
      tenantName: order.tenantName,
      itemLabel: order.itemLabel,
      waText: `Gapapa Juragan, kayaknya lagi sibuk ya. Saya sudah masak mie aja buat makan malam hehe.`,
    };
    state.buDewiOrder = null;
    return res;
  }

  if (!order.pickedUp && !order.placedAtDoor) {
    const refund = refundUnboughtOrder(state, order);
    const res: DeadlineEvalResult = {
      kind: 'expired_unbought',
      roomIndex: order.roomIndex,
      tenantName: order.tenantName,
      itemLabel: order.itemLabel,
      refunded: refund,
      satisfactionDelta: -4,
      waText:
        `Sudah lewat ${formatDeadlineClock(deadline)} nih Juragan, saya makan mie instan aja. ` +
        `Uang titipan ${order.itemLabel} saya ambil balik ya.`,
    };
    state.buDewiOrder = null;
    return res;
  }

  // Sudah dibeli (pickedUp) → tetap bisa diantar sebagai makanan agak dingin dengan tip 50%
  return { kind: 'none' };
}

export interface BuDewiDeliveryPayout {
  isLate: boolean;
  effectiveTip: number;
  totalBack: number;
  satisfactionDelta: number;
  ratingDelta: number;
}

/** Hitung imbalan serah terima titipan Bu Dewi (tepat waktu = 100% tip; lewat batas 21:30 = 50% tip). */
export function computeBuDewiDeliveryPayout(order: BuDewiOrder, timeOfDay: number): BuDewiDeliveryPayout {
  const deadline = order.deadlineHour ?? BU_DEWI_DEFAULT_DEADLINE_HOUR;
  const isLate = (order.deliveredHour ?? timeOfDay) > deadline;
  const effectiveTip = isLate ? Math.max(1_000, Math.round((order.tip * 0.5) / 500) * 500) : order.tip;
  const totalBack = order.paidUpfront ? effectiveTip : order.cost + effectiveTip;
  return {
    isLate,
    effectiveTip,
    totalBack,
    satisfactionDelta: isLate ? 6 : 12,
    ratingDelta: isLate ? 0.03 : 0.06,
  };
}

/** Bersihkan titipan Bu Dewi jika penghuni kamar tersebut pindah/diusir agar tidak ada kresek/HUD nyangkut. */
export function cleanupBuDewiOrderForVacatedRoom(
  state: GameState,
  roomIndex: number
): { cleared: boolean; refunded: number; itemLabel?: string } {
  const order = state.buDewiOrder;
  if (!order || order.roomIndex !== roomIndex) {
    return { cleared: false, refunded: 0 };
  }
  const refund = refundUnboughtOrder(state, order);
  const itemLabel = order.itemLabel;
  state.buDewiOrder = null;
  return { cleared: true, refunded: refund, itemLabel };
}

// Save lama menandai WA terkirim juga saat penghuni masih tidur.
// Balasan berisi teks menandakan transfer yang sudah benar-benar diterima.
export function hasBuDewiPayout(state: GameState, order: BuDewiOrder): boolean {
  return order.payoutReceived ?? Boolean(order.notifiedViaWa && state.whatsappMessages?.some(m =>
    m.id.startsWith('wa_bdpkg_' + order.day + '_') && m.roomIndex === order.roomIndex && m.text));
}

export function settleBuDewiDelivery(state: GameState, order: BuDewiOrder) {
  if (state.buDewiOrder !== order || !order.pickedUp || hasBuDewiPayout(state, order)) return null;
  const payout = computeBuDewiDeliveryPayout(order, state.timeOfDay);
  order.payoutReceived = true;
  state.money += payout.totalBack;
  state.totalEarned += payout.effectiveTip;
  return payout;
}

/** Refund wajib saat tidur, termasuk bila uang muka sudah terpakai. */
export function refundUnboughtOrder(state: GameState, order: BuDewiOrder): number {
  if (state.buDewiOrder !== order || !isBuDewiOrderAccepted(order) ||
      order.pickedUp || order.placedAtDoor || !order.paidUpfront) return 0;
  order.paidUpfront = false;
  state.money -= order.cost;
  return order.cost;
}
