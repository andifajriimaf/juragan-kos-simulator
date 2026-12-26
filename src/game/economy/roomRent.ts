import type { FurnitureType, GameState, RoomState } from '../../types';
import { FURNITURE_CATALOG, getMaxRoomRent, roomHasBed } from '../../data/data.ts';
import { ECONOMY_CONFIG, nextRentBillDay } from '../../data/economyConfig.ts';
import { roomLampNeedsRepair, repairRoomLamp } from '../core/roomLampState.ts';
import { ALL_FURNITURE_TYPES } from '../core/furniture.ts';
import { isStaffOnStrike } from './staffSalary.ts';

export const MIN_CUSTOM_RENT_DELTA = -100_000;
export const MAX_CUSTOM_RENT_DELTA = 150_000;
export const MIN_EFFECTIVE_ROOM_RENT = 250_000;

export function getRoomBlock(room: Pick<RoomState, 'id' | 'block'>): 'A' | 'B' {
  return room.block === 'B' || room.id >= 300 ? 'B' : 'A';
}

export type RoomClassId = 'ekonomis' | 'nyaman' | 'vip';

export interface RoomClassInfo {
  readonly id: RoomClassId;
  readonly label: string;
  readonly badgeBg: string;
  readonly badgeColor: string;
  readonly score: number;
  readonly segmentLabel: string;
}

const PREMIUM_FURNITURE: ReadonlySet<FurnitureType> = new Set([
  'ac',
  'kasur_mewah',
  'meja_bagus',
  'shower',
  'wastafel',
]);

/**
 * Hitung kelas kamar otomatis (Ekonomis -> Nyaman -> VIP) berdasarkan
 * kelengkapan furnitur, cat dinding, kondisi barang, & blok kamar.
 */
export function computeRoomClass(room: RoomState): RoomClassInfo {
  let score = 0;
  let installedCount = 0;
  let brokenCount = 0;

  for (let i = 0; i < ALL_FURNITURE_TYPES.length; i++) {
    const ft = ALL_FURNITURE_TYPES[i];
    if (!room.furniture[ft]) continue;
    installedCount += 1;
    score += PREMIUM_FURNITURE.has(ft) ? 16 : 9;
    const cond = room.furnitureCondition?.[ft] ?? 100;
    if (cond < ECONOMY_CONFIG.maintenance.brokenThreshold) {
      brokenCount += 1;
      score -= 10;
    } else if (cond >= 80) {
      score += 2;
    }
  }

  if (room.wallPaint && room.wallPaint !== 'krem') {
    score += 10;
  }
  if (roomLampNeedsRepair(room)) {
    score -= 12;
  }
  if (getRoomBlock(room) === 'B') {
    score += 14;
  }
  if (installedCount === 0) {
    score = 0;
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(score)));
  if (clampedScore >= 70 && brokenCount === 0 && !roomLampNeedsRepair(room)) {
    return {
      id: 'vip',
      label: 'VIP',
      badgeBg: '#fef3c7',
      badgeColor: '#92400e',
      score: clampedScore,
      segmentLabel: 'Remote Worker / Profesional',
    };
  }
  if (clampedScore >= 36) {
    return {
      id: 'nyaman',
      label: 'Nyaman',
      badgeBg: '#dbeafe',
      badgeColor: '#1d4ed8',
      score: clampedScore,
      segmentLabel: 'Pekerja Kantoran / Kreator',
    };
  }
  return {
    id: 'ekonomis',
    label: 'Ekonomis',
    badgeBg: '#f1f5f9',
    badgeColor: '#475569',
    score: clampedScore,
    segmentLabel: 'Mahasiswa / Anak Rantau',
  };
}

/** Cari kelas tertinggi dari kamar kosong yang siap disewa (untuk menarik segmen calon penyewa). */
export function getHighestAvailableRoomClass(rooms: readonly RoomState[]): RoomClassId {
  let best: RoomClassId = 'ekonomis';
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    if (r.tenant || !roomHasBed(r)) continue;
    const cls = computeRoomClass(r).id;
    if (cls === 'vip') return 'vip';
    if (cls === 'nyaman') best = 'nyaman';
  }
  return best;
}

export const ROOM_LAMP_REPAIR_COST = 25_000;

export function getFurnitureRepairCost(ft: FurnitureType): number {
  const cat = FURNITURE_CATALOG.find((c) => c.id === ft);
  return Math.max(20_000, Math.round(((cat?.price ?? 250_000) * 0.25) / 5_000) * 5_000);
}

export interface BulkRoomMaintenanceSummary {
  readonly brokenFurnitureCount: number;
  readonly brokenLampCount: number;
  readonly totalItems: number;
  readonly totalCost: number;
}

/** Ringkasan seluruh barang aus & lampu mati di semua kamar (untuk Aksi Massal). */
export function computeBulkRoomMaintenanceSummary(
  state: Pick<GameState, 'rooms'>
): BulkRoomMaintenanceSummary {
  let brokenFurnitureCount = 0;
  let brokenLampCount = 0;
  let totalCost = 0;

  for (let i = 0; i < state.rooms.length; i++) {
    const r = state.rooms[i];
    for (let j = 0; j < ALL_FURNITURE_TYPES.length; j++) {
      const ft = ALL_FURNITURE_TYPES[j];
      if (r.furniture[ft] && (r.furnitureCondition?.[ft] ?? 100) < ECONOMY_CONFIG.maintenance.brokenThreshold) {
        brokenFurnitureCount += 1;
        totalCost += getFurnitureRepairCost(ft);
      }
    }
    if (roomLampNeedsRepair(r)) {
      brokenLampCount += 1;
      totalCost += ROOM_LAMP_REPAIR_COST;
    }
  }

  return {
    brokenFurnitureCount,
    brokenLampCount,
    totalItems: brokenFurnitureCount + brokenLampCount,
    totalCost,
  };
}

export interface BulkRoomMaintenanceResult {
  readonly ok: boolean;
  readonly repairedFurniture: number;
  readonly fixedLamps: number;
  readonly totalCost: number;
  readonly affectedRooms: number;
  readonly reason?: string;
}

/** Aksi Massal: servis semua furnitur aus & ganti semua lampu mati di seluruh kamar sekaligus. */
export function performBulkRoomMaintenance(state: GameState): BulkRoomMaintenanceResult {
  const summary = computeBulkRoomMaintenanceSummary(state);
  if (summary.totalItems === 0) {
    return {
      ok: false,
      repairedFurniture: 0,
      fixedLamps: 0,
      totalCost: 0,
      affectedRooms: 0,
      reason: 'Semua kamar sudah rapi & tidak ada barang aus.',
    };
  }
  if (!state.testMode && state.money < summary.totalCost) {
    return {
      ok: false,
      repairedFurniture: 0,
      fixedLamps: 0,
      totalCost: summary.totalCost,
      affectedRooms: 0,
      reason: `Saldo belum cukup untuk servis massal (butuh Rp ${summary.totalCost.toLocaleString('id-ID')}).`,
    };
  }

  if (!state.testMode) {
    state.money -= summary.totalCost;
    state.totalSpent = (state.totalSpent ?? 0) + summary.totalCost;
  }

  let repairedFurniture = 0;
  let fixedLamps = 0;
  let affectedRooms = 0;

  for (let i = 0; i < state.rooms.length; i++) {
    const r = state.rooms[i];
    let roomFixed = false;
    for (let j = 0; j < ALL_FURNITURE_TYPES.length; j++) {
      const ft = ALL_FURNITURE_TYPES[j];
      if (r.furniture[ft] && (r.furnitureCondition?.[ft] ?? 100) < ECONOMY_CONFIG.maintenance.brokenThreshold) {
        r.furnitureCondition = { ...(r.furnitureCondition ?? {}), [ft]: 100 };
        if (r.cheapRepairRiskUntilDay) delete r.cheapRepairRiskUntilDay[ft];
        repairedFurniture += 1;
        roomFixed = true;
      }
    }
    if (repairRoomLamp(state, r)) {
      fixedLamps += 1;
      roomFixed = true;
    }
    if (roomFixed) {
      affectedRooms += 1;
      if (r.tenant) {
        r.tenant.satisfaction = Math.max(0, Math.min(100, Math.round((r.tenant.satisfaction ?? 75) + 6)));
      }
    }
  }

  return {
    ok: true,
    repairedFurniture,
    fixedLamps,
    totalCost: summary.totalCost,
    affectedRooms,
  };
}

export function clampCustomRentDelta(delta?: number): number {
  if (!Number.isFinite(delta)) return 0;
  return Math.max(MIN_CUSTOM_RENT_DELTA, Math.min(MAX_CUSTOM_RENT_DELTA, Math.round(delta!)));
}

export function computeEffectiveRoomRent(
  baseRent: number,
  tierMultiplier: number,
  markupPct: number,
  customDelta?: number,
  block?: 'A' | 'B',
  accreditationCapBonus = 0
): number {
  const safeBase = Math.max(0, baseRent);
  const clampedMarkup = Math.max(-20, Math.min(25, markupPct || 0));
  const roundedBase = Math.round((safeBase * tierMultiplier * (1 + clampedMarkup / 100)) / 5_000) * 5_000;
  const maxRent = getMaxRoomRent(block) + Math.max(0, accreditationCapBonus);
  return Math.min(
    maxRent,
    Math.max(MIN_EFFECTIVE_ROOM_RENT, roundedBase + clampCustomRentDelta(customDelta))
  );
}

export interface HudAlertSummary {
  hasProspective: boolean;
  hasOjol: boolean;
  hasRival: boolean;
  buDewiStatus: 'none' | 'buy' | 'deliver' | 'wa';
  complaintCount: number;
  brokenLampCount: number;
  dueCount: number;
  /** Jumlah penghuni yang tagihannya jatuh tempo H-1/H-2 (belum due/late). */
  upcomingDueCount: number;
  /** Sisa hari paling dekat menuju jatuh tempo (1–2, 0 bila tidak ada). */
  upcomingDueDays: number;
  staffStrikeCount: number;
  laundryDoneCount: number;
  laundryWaitingCount: number;
  key: string;
}

export function isRivalSomadAtGate(
  state: Pick<GameState, 'story' | 'upgrades' | 'rating'>
): boolean {
  return isRivalSomadStageReady(state.story, state.upgrades, state.rating);
}

/** Varian tanpa objek argumen (dipakai jalur per-frame agar bebas alokasi). */
export function isRivalSomadStageReady(
  story: GameState['story'] | undefined,
  upgrades: GameState['upgrades'] | undefined,
  rating: number | undefined
): boolean {
  if (story?.kosMelatiBought) return false;
  const claimedCnt = story?.claimedChapters?.length ?? 0;
  const somadStage = story?.rivalSomadStage ?? 0;
  return (
    (somadStage === 0 && claimedCnt >= 2) ||
    (somadStage === 1 && (claimedCnt >= 5 || Boolean(upgrades?.lahan_baru))) ||
    (somadStage === 2 && claimedCnt >= 6 && (rating ?? 0) >= 4.25)
  );
}

export function computeHudAlerts(
  state: Pick<GameState, 'rooms' | 'prospectiveTenant' | 'ojolOrder'> &
    Partial<
      Pick<
        GameState,
        'story' | 'upgrades' | 'rating' | 'buDewiOrder' | 'day' | 'risk' | 'staffHired' | 'laundryStaffHired' | 'laundry'
      >
    >
): HudAlertSummary {
  let complaintCount = 0;
  let brokenLampCount = 0;
  let dueCount = 0;
  for (let i = 0; i < state.rooms.length; i++) {
    const room = state.rooms[i];
    const tenant = room.tenant;
    if (tenant?.complaint && !tenant.complaint.resolved) complaintCount += 1;
    if (roomLampNeedsRepair(room)) brokenLampCount += 1;
    if (tenant && (tenant.rentStatus === 'due' || tenant.rentStatus === 'late')) dueCount += 1;
  }
  // Tagihan mendekati jatuh tempo (H-2/H-1): penghuni aktif yang belum due/late.
  let upcomingDueCount = 0;
  let upcomingDueDays = 0;
  if (typeof state.day === 'number' && Number.isFinite(state.day)) {
    let minDays = 99;
    for (const r of state.rooms) {
      const t = r.tenant;
      if (!t) continue;
      if (t.rentStatus === 'due' || t.rentStatus === 'late') continue;
      const billDay =
        typeof t.nextBillDay === 'number' && Number.isFinite(t.nextBillDay)
          ? t.nextBillDay
          : nextRentBillDay(state.day);
      const daysLeft = Math.max(0, billDay - state.day);
      if (daysLeft >= 1 && daysLeft <= 2) {
        upcomingDueCount += 1;
        if (daysLeft < minDays) minDays = daysLeft;
      }
    }
    if (upcomingDueCount > 0) upcomingDueDays = minDays;
  }
  const hasProspective = Boolean(state.prospectiveTenant);
  const hasOjol = Boolean(state.ojolOrder?.active && !state.ojolOrder.pickedUp);
  const hasRival = isRivalSomadStageReady(state.story, state.upgrades, state.rating);
  const bd = state.buDewiOrder;
  const buDewiStatus: HudAlertSummary['buDewiStatus'] =
    !bd || bd.status === 'pending_wa'
      ? 'none'
      : !bd.pickedUp
        ? 'buy'
        : !bd.placedAtDoor
          ? 'deliver'
          : !bd.notifiedViaWa
            ? 'wa'
            : 'none';
  let staffStrikeCount = 0;
  if (typeof state.day === 'number' && state.risk) {
    const strikeState = { risk: state.risk };
    if (state.staffHired && isStaffOnStrike(strikeState, 'ujang', state.day)) staffStrikeCount += 1;
    if (state.laundryStaffHired && isStaffOnStrike(strikeState, 'rini', state.day)) staffStrikeCount += 1;
  }
  let laundryDoneCount = 0;
  let laundryWaitingCount = 0;
  if (state.laundry) {
    for (let i = 0; i < state.laundry.machines.length; i++) {
      if (state.laundry.machines[i].status === 'done') laundryDoneCount += 1;
    }
    for (let i = 0; i < state.laundry.customers.length; i++) {
      const cStatus = state.laundry.customers[i].status;
      if (cStatus === 'waiting_dropoff' || cStatus === 'waiting_pickup') {
        laundryWaitingCount += 1;
      }
    }
  }
  const baseKey = `${hasProspective ? 1 : 0}|${hasOjol ? 1 : 0}|${hasRival ? 1 : 0}|${buDewiStatus}|${complaintCount}|${brokenLampCount}|${dueCount}|${staffStrikeCount}`;
  const upcomingKeySuffix =
    upcomingDueCount > 0 ? `|U${upcomingDueCount}:${upcomingDueDays}` : '';
  const laundryKeySuffix =
    laundryDoneCount > 0 || laundryWaitingCount > 0 ? `|L${laundryDoneCount}:${laundryWaitingCount}` : '';
  return {
    hasProspective,
    hasOjol,
    hasRival,
    buDewiStatus,
    complaintCount,
    brokenLampCount,
    dueCount,
    upcomingDueCount,
    upcomingDueDays,
    staffStrikeCount,
    laundryDoneCount,
    laundryWaitingCount,
    key: `${baseKey}${upcomingKeySuffix}${laundryKeySuffix}`,
  };
}
