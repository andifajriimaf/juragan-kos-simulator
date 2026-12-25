// D-31: Rekomendasi tindakan berdasarkan kondisi kos saat ini.
// Murni (tanpa DOM/Three.js): semua nilai dihitung dari state — tidak ada tebakan statis.
// Dipakai kartu "Rekomendasi Tindakan" di Beranda HP Juragan.

import type { FurnitureType, GameState, RoomState, TenantData } from '../../types.ts';
import { FURNITURE_CATALOG, formatRp, roomHasBed } from '../../data/data.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import {
  findNearBrokenFurniture,
  forecastLeavingTenants,
  predictCashShortfall,
} from './dailyAlerts.ts';
import { ALL_FURNITURE_TYPES } from './furniture.ts';
import { computeRemainingCycleDue } from '../economy/rentContracts.ts';
import { ROOM_LAMP_REPAIR_COST } from '../economy/roomRent.ts';
import { hasPendingOnlineOrder } from '../sideZone/marketRules.ts';
import { COMPLAINT_KIND_LABELS } from '../tenant/tenantSocialAudit.ts';

export type RecommendationApp =
  | 'billing'
  | 'wa'
  | 'rooms'
  | 'bank'
  | 'shop'
  | 'renovasi'
  | 'usaha'
  | 'tugas';

export interface ActionRecommendation {
  /** ID stabil rekomendasi (mis. `late_rent`, `cash_shortfall`). */
  id: string;
  /** Semakin besar semakin mendesak. */
  priority: number;
  icon: string;
  title: string;
  reason: string;
  app: RecommendationApp;
  /** Diisi bila tindakan terkait satu kamar (tombol langsung fokus ke kartu kamar). */
  roomId?: number;
  actionLabel: string;
}

/** Ambang stok deterjen laundry dianggap menipis (sama dengan peringatan kartu usaha). */
export const LAUNDRY_LOW_SUPPLIES = 8;
/** Batas atas rekomendasi yang boleh diminta pemanggil. */
export const MAX_ACTION_RECOMMENDATIONS = 6;

function tenantDueAmount(t: TenantData): number {
  const rent = t.agreedRent ?? 0;
  return computeRemainingCycleDue(rent, t.partialRentPaid);
}

function firstRoomIndex(rooms: readonly RoomState[], predicate: (r: RoomState) => boolean): number {
  for (let i = 0; i < rooms.length; i++) {
    if (predicate(rooms[i])) return i;
  }
  return -1;
}

function hasBrokenFurniture(room: RoomState, threshold: number): FurnitureType | null {
  const cond = room.furnitureCondition;
  if (!cond) return null;
  for (const ft of ALL_FURNITURE_TYPES) {
    if (!room.furniture[ft]) continue;
    const value = cond[ft];
    if (typeof value === 'number' && value < threshold) return ft;
  }
  return null;
}

/**
 * Susun daftar rekomendasi tindakan paling mendesak untuk kondisi kos sekarang.
 * Urutan: nunggakan → penghuni akan keluar → saldo kurang → jatuh tempo → keluhan →
 * lampu mati → furnitur rusak → stok laundry → kamar tanpa kasur → servis preventif.
 */
export function getActionRecommendations(state: GameState, limit = 3): ActionRecommendation[] {
  const rooms = state.rooms ?? [];
  const recs: ActionRecommendation[] = [];
  const brokenThreshold = ECONOMY_CONFIG.maintenance.brokenThreshold;

  // 1. Penghuni menunggak (paling mendesak: bisa keluar & rating turun).
  const lateIdx = rooms.reduce((best, room, idx) => {
    const tenant = room.tenant;
    if (!tenant || tenant.rentStatus !== 'late') return best;
    const prev = rooms[best]?.tenant;
    return !prev || (tenant.nextBillDay ?? state.day) < (prev.nextBillDay ?? state.day) ||
      ((tenant.nextBillDay ?? state.day) === (prev.nextBillDay ?? state.day) && tenantDueAmount(tenant) > tenantDueAmount(prev)) ? idx : best;
  }, -1);
  if (lateIdx >= 0) {
    const room = rooms[lateIdx];
    const tenant = room.tenant;
    if (tenant) {
      const due = tenantDueAmount(tenant);
      recs.push({
        id: 'late_rent',
        priority: 100,
        icon: '💰',
        title: `Tagih ${tenant.name} (K.${room.id})`,
        reason: `Menunggak ${tenant.missedPayments ?? 1}× · sisa ${formatRp(due)}`,
        app: 'billing',
        roomId: room.id,
        actionLabel: `Buka Tagihan untuk ${tenant.name}`,
      });
    }
  }

  // 2. Penghuni yang hampir pasti keluar (nunggak mendekati batas / janji bayar / pamit).
  const leaving = forecastLeavingTenants(state).find(f => f.roomIndex !== lateIdx);
  if (leaving) {
    const reason =
      leaving.reason === 'nunggak'
        ? 'Nunggak mendekati batas keluar — tagih sekarang'
        : leaving.reason === 'janji_bayar'
          ? 'Janji bayar hari ini — pastikan ditepati'
          : 'Akan pamit pindah — siapkan penghuni baru';
    recs.push({
      id: 'leaving_tenant',
      priority: 90,
      icon: '🚪',
      title: `${leaving.reason === 'pamit' ? 'Siapkan pengganti' : 'Cek pembayaran'} ${leaving.tenantName} (K.${leaving.roomId})`,
      reason,
      app: 'billing',
      roomId: leaving.roomId,
      actionLabel: `Buka Tagihan untuk ${leaving.tenantName}`,
    });
  }

  // 3. Proyeksi saldo tidak cukup untuk biaya rutin besok.
  const shortfall = predictCashShortfall(state);
  if (shortfall) {
    recs.push({
      id: 'cash_shortfall',
      priority: 85,
      icon: '🏦',
      title: `Siapkan dana ${formatRp(shortfall.shortfall)}`,
      reason: `Biaya rutin besok ${formatRp(shortfall.dueTotal)} · saldo ${formatRp(state.money)}`,
      app: 'bank',
      actionLabel: 'Buka m-Banking',
    });
  }

  // 4. Tagihan jatuh tempo hari ini / besok.
  const dueToday = firstRoomIndex(rooms, (r) => r.tenant?.rentStatus === 'due');
  const dueIdx = dueToday >= 0 ? dueToday : firstRoomIndex(rooms, (r) =>
    Boolean(r.tenant?.rentStatus === 'paid' && r.tenant.nextBillDay !== undefined && r.tenant.nextBillDay === state.day + 1 &&
      r.tenant.lastScheduleReminderBillDay !== r.tenant.nextBillDay));
  if (dueIdx >= 0) {
    const room = rooms[dueIdx];
    const tenant = room.tenant;
    if (tenant) {
      recs.push({
        id: 'due_bill',
        priority: 80,
        icon: '🧾',
        title: `Tagih sewa ${tenant.name} (K.${room.id})`,
        reason: tenant.rentStatus === 'due' ? `Jatuh tempo hari ini · sisa ${formatRp(tenantDueAmount(tenant))}` : `Jatuh tempo besok · ingatkan lewat WA`,
        app: 'billing',
        roomId: room.id,
        actionLabel: `Buka Tagihan untuk ${tenant.name}`,
      });
    }
  }

  // 5. Keluhan penghuni yang belum ditangani.
  const complaintIdx = firstRoomIndex(rooms, (r) => Boolean(r.tenant?.complaint && !r.tenant.complaint.resolved));
  if (complaintIdx >= 0) {
    const room = rooms[complaintIdx];
    const tenant = room.tenant;
    const complaint = tenant?.complaint;
    if (tenant && complaint) {
      recs.push({
        id: 'open_complaint',
        priority: 75,
        icon: '💬',
        title: `Tangani keluhan ${tenant.name} (K.${room.id})`,
        reason: `${COMPLAINT_KIND_LABELS[complaint.kind] ?? complaint.kind} · balas WA atau servis`,
        app: 'wa',
        roomId: room.id,
        actionLabel: `Buka WhatsApp untuk ${tenant.name}`,
      });
    }
  }

  // 6. Lampu kamar mati (murah, cepat, kepuasan penghuni naik).
  const lampIdx = firstRoomIndex(rooms, (r) => r.lampBroken);
  if (lampIdx >= 0) {
    const room = rooms[lampIdx];
    recs.push({
      id: 'broken_lamp',
      priority: 70,
      icon: '💡',
      title: `Ganti lampu Kamar ${room.id}`,
      reason: `Lampu mati · biaya ${formatRp(ROOM_LAMP_REPAIR_COST)}`,
      app: 'rooms',
      roomId: room.id,
      actionLabel: `Buka Kamar ${room.id}`,
    });
  }

  // 7. Furnitur rusak (kondisi di bawah ambang rusak).
  const brokenIdx = firstRoomIndex(rooms, (r) => hasBrokenFurniture(r, brokenThreshold) !== null);
  if (brokenIdx >= 0) {
    const room = rooms[brokenIdx];
    const ft = hasBrokenFurniture(room, brokenThreshold);
    if (ft) {
      const spec = FURNITURE_CATALOG.find((f) => f.id === ft);
      const cond = Math.round(room.furnitureCondition?.[ft] ?? 0);
      recs.push({
        id: 'broken_furniture',
        priority: 65,
        icon: '🔧',
        title: `Servis ${spec?.name ?? ft} (K.${room.id})`,
        reason: `Kondisi ${cond}% — di bawah ${brokenThreshold}%`,
        app: 'rooms',
        roomId: room.id,
        actionLabel: `Buka Kamar ${room.id}`,
      });
    }
  }

  // 8. Stok deterjen laundry menipis.
  const hasLaundry = state.sideBusiness === 'laundry';
  const supplies = state.risk?.laundrySupplies ?? 0;
  if (hasLaundry && supplies < LAUNDRY_LOW_SUPPLIES) {
    recs.push({
      id: 'laundry_supplies',
      priority: 60,
      icon: '🧴',
      title: 'Restok deterjen laundry',
      reason: `Stok deterjen tinggal ${supplies} pcs`,
      app: 'usaha',
      actionLabel: 'Buka Usaha Saya',
    });
  }

  // 9. Kamar kosong tanpa kasur (belum bisa disewa).
  const noBedIdx = rooms.findIndex((r, idx) => !r.tenant && !roomHasBed(r) &&
    !hasPendingOnlineOrder(state, 'furniture', 'kasur', idx) &&
    !hasPendingOnlineOrder(state, 'furniture', 'kasur_mewah', idx));
  if (noBedIdx >= 0) {
    const room = rooms[noBedIdx];
    const stockBed = (state.inventory?.kasur ?? 0) + (state.inventory?.kasur_mewah ?? 0);
    const orderedBed =
      hasPendingOnlineOrder(state, 'furniture', 'kasur', noBedIdx) ||
      hasPendingOnlineOrder(state, 'furniture', 'kasur_mewah', noBedIdx);
    if (!orderedBed) {
      recs.push({
        id: 'empty_room_no_bed',
        priority: 50,
        icon: '🛏️',
        title: `Lengkapi kasur Kamar ${room.id}`,
        reason: stockBed > 0 ? 'Stok kasur tersedia — pasang tanpa membeli lagi' : 'Kamar kosong belum bisa disewa — butuh kasur',
        app: stockBed > 0 ? 'rooms' : 'shop',
        roomId: room.id,
        actionLabel: stockBed > 0 ? `Buka Kamar ${room.id}` : `Buka Toko untuk Kamar ${room.id}`,
      });
    }
  }

  // 10. Servis preventif: furnitur hampir rusak (>= ambang rusak, < 40%).
  const nearBroken = findNearBrokenFurniture(state).find((f) => f.condition >= brokenThreshold);
  if (nearBroken) {
    recs.push({
      id: 'preventive_service',
      priority: 40,
      icon: '🛠️',
      title: `Servis ${nearBroken.name} (K.${nearBroken.roomId})`,
      reason: `Kondisi ${nearBroken.condition}% — servis murah sebelum rusak`,
      app: 'rooms',
      roomId: nearBroken.roomId,
      actionLabel: `Buka Kamar ${nearBroken.roomId}`,
    });
  }

  recs.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  const safeLimit = Math.max(1, Math.min(MAX_ACTION_RECOMMENDATIONS, Math.floor(limit)));
  return recs.slice(0, safeLimit);
}
