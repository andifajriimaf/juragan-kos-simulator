// Siklus ganti hari (`advanceToNextDay`): ringkasan usaha sampingan, biaya
// operasional, penalti WiFi/tamu malam, titipan Ojol & Bu Dewi, cuaca & review,
// siklus tagihan/gaji/bunga 10 hari, moral & mogok staf, keausan furnitur,
// keputusan sewa tiap penghuni, keluhan, utang/bangkrut, sampai spawn calon
// penghuni. Dipindah dari `main.ts` supaya alur harian punya modul sendiri;
// urutan, angka, & semua teksnya tidak diubah.

import type { GameState, RoomState, TenantComplaint, TrashSpotState } from '../types.ts';
import { computeRoomRent, formatRp as formatRupiah, generateProspectiveTenant } from '../data/data.ts';
import { getRoomBlock } from '../game/economy/roomRent.ts';
import { finalizeBillingCycleForTenant } from '../game/economy/rentUpgrade.ts';
import {
  evaluateZeroSatisfactionMoveOut,
  pruneLongSessionHistory,
  resolveOvernightOjolOrder,
  tickPendingRentNegotiations,
} from '../game/core/qaResilience.ts';
import {
  BILLING_CYCLE_DAYS,
  ECONOMY_CONFIG,
  effectiveLateChance,
  getRatingTierInfo,
  nextRentBillDay,
} from '../data/economyConfig.ts';
import { ALL_FURNITURE_TYPES } from '../game/core/furniture.ts';
import { pushPhoneBadge } from '../game/core/phoneBadge.ts';
import { recordDailyReportSnapshot } from '../game/core/weeklyReport.ts';
import { growBackWeeds } from '../game/core/weedRegrow.ts';
import { getDifficulty, scaleLateChance } from '../game/core/difficulty.ts';
import { areAllTenantsHappy, isBillingDay, nextHappyStreak, settleBillingCycle } from '../game/economy/dayTick.ts';
import { decideRentDay } from '../game/economy/rentDay.ts';
import {
  getStaffMorale,
  getStaffSalary,
  isStaffOnStrike,
  setStaffStrikeUntil,
  staffProductivityRatingBonus,
  staffStrikeChance,
} from '../game/economy/staffSalary.ts';
import { getFrontOfRoomTrashCoords } from '../game/save/saveState.ts';
import { createRandomComplaintForRoom } from '../game/tenant/complaints.ts';
import { groundFloorFullyOccupied, isRoomFloorFull } from '../game/progressionRules.ts';
import { shouldWarnMoveOut } from '../game/tenant/tenantRules.ts';
import {
  createNamedArcTenant,
  ensureStoryProgress,
  getCurrentPlayerLevel,
  getRivalStats,
  pickNextNamedArcForChapter,
} from '../story/story.ts';
import { CHARACTER_ARCS } from '../story/arcs.ts';
import { sfx } from '../audio/index.ts';

/** Kategori mutasi m-Banking (sama dengan `logBankTx` di main). */
export type BankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

/** Anak kos / calon penghuni yang dipakai alur harian. */
export type DayTenant = NonNullable<GameState['prospectiveTenant']>;

/** Bagian `JuraganKosGame` yang dipakai siklus ganti hari. */
export interface AdvanceDayHost {
  currentState(): GameState;
  ensureRisk(): NonNullable<GameState['risk']>;
  ensureLaundry(): NonNullable<GameState['laundry']>;
  /** Simpan checkpoint awal bab sebelum hari berganti. */
  saveChapterCheckpoint(): void;
  logBankTx(title: string, amount: number, category: BankTxCategory): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction' | 'cleanliness'): void;
  adjustTenantSatisfaction(t: DayTenant, delta: number): void;
  addCariKosReview(author: string, stars: number, text: string, tag: string): void;
  pushWaSimple(roomIndex: number, text: string, senderOverride?: { name: string; role: string }): void;
  pushWaComplaint(roomIndex: number, complaint: TenantComplaint): void;
  scaleRewardByLevel(baseRp: number): number;
  recordWeeklyProgress(kind: 'collect_rent' | 'jastip_warung' | 'resolve_drama' | 'repair_or_clean'): void;
  ensureWeeklyChallenge(): void;
  updateSeasonEventOnNewDay(events: string[]): void;
  maybeTriggerSocialDrama(events: string[]): void;
  /** Potret 2D penghuni untuk pesan WhatsApp. */
  portraitImageForTenant(t: DayTenant): string;
  /** Bersihkan model tamu malam dari teras. */
  despawnNightGuestImmediate(): void;
  /** Reset daftar warga trotoar yang sudah disapa hari ini. */
  clearGreetedStreetNpcs(): void;
  /** Jeda spawn pelanggan Laundry berikutnya, dalam detik. */
  setLaundrySpawnTimer(seconds: number): void;
  getAvailableRoomRents(): number[];
  getExistingTenantNames(): string[];
  openBankruptcyModal(reasonTitle: string): void;
  /** Kartu ringkasan malam → pagi (modul `daySummaryModal`). */
  openDaySummaryModal(events: string[], monthlyBillSummaryHtml: string): void;
  syncAndSave(): void;
}

/** Ganti hari: semua efek pagi, tagihan, staf, penghuni, & calon penghuni baru. */
export function advanceToNextDay(host: AdvanceDayHost): void {
  const st: GameState = host.currentState();
  const rooms: RoomState[] = st.rooms;
  const trashSpots: TrashSpotState[] = st.trashSpots;
  const events: string[] = [];
  const risk = host.ensureRisk();
  const sp = ensureStoryProgress(st);
  host.saveChapterCheckpoint();
  // Simpan ringkasan hari yang berakhir untuk Laporan Mingguan di HP.
  recordDailyReportSnapshot(st);

  // Reset daily satisfaction delta trackers before computing today's changes
  rooms.forEach((r) => {
    if (r.tenant) r.tenant.lastSatisfactionDelta = 0;
  });

  const ctx: AdvanceDayCtx = { host, st, rooms, trashSpots, events, risk, sp, monthlyBillSummaryHtml: '', bankruptcyTriggered: null, occupiedCount: 0 };
  settleSideBusinessAndOvernight(ctx);
  advanceDayClockAndStreak(ctx);
  settleTenDayBillingAndStaff(ctx);
  settleTenantsAndRating(ctx);
  settleMorningSurprises(ctx);
  // Rumput liar yang dicabut beberapa hari lalu tumbuh lagi (jarang, tidak tiap hari).
  const regrownWeeds = growBackWeeds(st);
  if (regrownWeeds.length > 0) {
    events.push(
      `🌿 ${regrownWeeds.length} rumpun rumput liar tumbuh lagi di halaman — sempat dicabut beberapa hari lalu.`
    );
  }

  host.syncAndSave();
  if (ctx.bankruptcyTriggered) {
    host.openBankruptcyModal(ctx.bankruptcyTriggered);
    return;
  }
  host.openDaySummaryModal(events, ctx.monthlyBillSummaryHtml);
}

interface AdvanceDayCtx {
  host: AdvanceDayHost;
  st: GameState;
  rooms: RoomState[];
  trashSpots: TrashSpotState[];
  events: string[];
  risk: ReturnType<AdvanceDayHost['ensureRisk']>;
  sp: ReturnType<typeof ensureStoryProgress>;
  monthlyBillSummaryHtml: string;
  bankruptcyTriggered: string | null;
  occupiedCount: number;
}

function settleSideBusinessAndOvernight(ctx: AdvanceDayCtx): void {
  const { host, st, rooms, trashSpots, events, risk, sp } = ctx;
  // Side Business daily summary & Warung net income (modal bahan baku ~30% margin!)
  if (st.sideBusiness === 'laundry') {
    const l = host.ensureLaundry();
    events.push(
      `Omzet Laundry kemarin: ${l.todayCustomersServed} pelanggan (${l.todayClothesWashed} pakaian) = ${formatRupiah(l.todayRevenue)} · Sisa deterjen: ${risk.laundrySupplies ?? 0} pcs`
    );
    l.todayCustomersServed = 0;
    l.todayClothesWashed = 0;
    l.todayRevenue = 0;
    l.customers = [];
    l.held = null;
    l.machines.forEach((m, mIdx) => {
      m.status = 'idle';
      m.customerId = null;
      m.customerName = '';
      m.clothesCount = 0;
      m.progress = 0;
      // Laundry machine condition degrades faster
      const curCond = m.condition ?? 100;
      m.condition = Math.max(0, +(curCond - ECONOMY_CONFIG.maintenance.laundryMachineDailyWear).toFixed(1));
      if (m.condition < ECONOMY_CONFIG.maintenance.brokenThreshold) {
        events.push(`Mesin Cuci #${mIdx + 1} kondisinya ${Math.round(m.condition)}% (perlu servis!).`);
      }
    });
    host.setLaundrySpawnTimer(2.0);
  } else if (st.sideBusiness === 'warung') {
    const sb = ECONOMY_CONFIG.sideBusiness;
    const tier = getRatingTierInfo(st.rating);
    const gross = Math.round(sb.warungBaseDailyGross * tier.bizTrafficMultiplier);
    const modal = st.testMode ? 0 : sb.warungDailySupplyCost;
    const net = gross - modal;
    st.money += net;
    if (net > 0) st.totalEarned += net;
    host.logBankTx(`Warung Harian (Omzet ${formatRupiah(gross)} − Modal ${formatRupiah(modal)})`, net, 'usaha');
    events.push(`Warung kemarin: Omzet ${formatRupiah(gross)} − Modal ${formatRupiah(modal)} = Bersih +${formatRupiah(net)}`);
  }

  // Light daily operational cost (only non-testMode)
  ctx.occupiedCount = rooms.filter((r) => r.tenant).length;
  if (!st.testMode) {
    const minorOp = ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost;
    st.money -= minorOp;
    host.logBankTx('Biaya Kebersihan & Lampu Umum Harian', -minorOp, 'lainnya');
    events.push(`Operasional ringan harian: −${formatRupiah(minorOp)}`);
  }

  // Penalty for unresolved issues from previous day
  if (st.wifiBroken) {
    host.clampRating(-0.18, 'routine');
    events.push('WiFi masih mati semalaman (−0,18★ Rating).');
  }
  if (st.nightGuest.active) {
    st.nightGuest.active = false;
    host.despawnNightGuestImmediate();
    host.clampRating(-0.15, 'routine');
    const occRooms = rooms
      .map((r, idx) => ({ r, idx }))
      .filter((x) => Boolean(x.r.tenant));
    if (occRooms.length > 0) {
      const complainer = occRooms[Math.floor(Math.random() * occRooms.length)];
      host.adjustTenantSatisfaction(complainer.r.tenant!, -6);
      st.whatsappMessages ??= [];
      st.whatsappMessages.push({
        id: `wa_ng_${st.day}_${Date.now()}`,
        roomIndex: complainer.idx,
        roomId: complainer.r.id,
        senderName: complainer.r.tenant!.name,
        senderRole: complainer.r.tenant!.archetypeLabel || 'Anak Kos',
        avatarUrl: host.portraitImageForTenant(complainer.r.tenant!),
        day: st.day + 1,
        timeLabel: '07.05',
        text: `Juragan, semalam ada tamu lewat jam malam di teras kok nggak diusir? Berisik banget sampai subuh jadi susah tidur nih 😔`,
        read: false,
      });
      host.addCariKosReview(
        complainer.r.tenant!.name,
        2,
        'Semalam ada tamu jam malam dibiarkan di teras sampai pagi, agak berisik.',
        'Ketertiban Malam'
      );
    }
    events.push('Tamu jam malam tidak diusir semalam — paginya sudah pergi, tapi penghuni protes di WA & Rating turun (−0,15★).');
  } else {
    // Pastikan model 3D tamu malam selalu bersih saat ganti hari pagi
    host.despawnNightGuestImmediate();
  }

  // Overnight: tenant picks up any package or Bu Dewi kresek left at their door;
  // missed/ghost Ojol orders are cleanly resolved so packages never stick in hand overnight.
  const ojolRes = resolveOvernightOjolOrder(st);
  if (ojolRes.kind === 'missed_overnight' && typeof ojolRes.roomIndex === 'number') {
    const missedRoom = rooms[ojolRes.roomIndex];
    if (missedRoom?.tenant) host.adjustTenantSatisfaction(missedRoom.tenant, -8);
    host.clampRating(-0.12, 'routine');
    if (ojolRes.waText) host.pushWaSimple(ojolRes.roomIndex, ojolRes.waText);
    if (ojolRes.eventText) events.push(ojolRes.eventText);
  }
  if (st.buDewiOrder?.status === 'pending_wa') {
    // Permintaan WA yang tidak dijawab sampai tidur dibersihkan tanpa penalti berat
    st.buDewiOrder = null;
  } else if (st.buDewiOrder && st.buDewiOrder.placedAtDoor) {
    if (!st.buDewiOrder.notifiedViaWa) {
      // Uang jastip sudah dibayar di muka saat pesan → yang masuk lagi hanya tipnya,
      // sama seperti jalur antar manual (jangan sampai ongkosnya dibayar dua kali).
      const totalBack = st.buDewiOrder.paidUpfront ? st.buDewiOrder.tip : st.buDewiOrder.cost + st.buDewiOrder.tip;
      st.money += totalBack;
      st.totalEarned += st.buDewiOrder.tip;
      host.logBankTx(`Titip Beli Bu Dewi (${st.buDewiOrder.tenantName})`, totalBack, 'usaha');
    }
    st.buDewiOrder = null;
  } else if (st.buDewiOrder) {
    const missed = st.buDewiOrder;
    const missedRoom = rooms[missed.roomIndex];
    if (missedRoom?.tenant) {
      host.adjustTenantSatisfaction(missedRoom.tenant, -10);
    }
    host.clampRating(-0.15, 'routine');
    host.pushWaSimple(
      missed.roomIndex,
      `Juragan, titipan ${missed.itemLabel} semalam nggak jadi diantar ya? Saya tunggu sampai ketiduran 😔`
    );
    events.push(`Titipan Warung Bu Dewi (${missed.itemLabel}) buat ${missed.tenantName} tidak diantar semalam — Rating turun (−0,15★).`);
    st.buDewiOrder = null;
  }
}

function advanceDayClockAndStreak(ctx: AdvanceDayCtx): void {
  const { host, st, rooms, trashSpots, events, risk, sp } = ctx;
  // Advance day & weather
  st.day += 1;
  st.timeOfDay = 7.0;
  st.weather = Math.random() < 0.35 ? 'rain' : 'sunny';
  host.ensureWeeklyChallenge();
  host.updateSeasonEventOnNewDay(events);
  host.maybeTriggerSocialDrama(events);
  const negoActions = tickPendingRentNegotiations(st);
  for (const act of negoActions) {
    host.pushWaSimple(act.roomIndex, act.waText);
    if (act.eventText) events.push(act.eventText);
  }
  pruneLongSessionHistory(st);
  if (st.day % 3 === 0) {
    const occForRev = rooms.filter((r) => r.tenant);
    if (occForRev.length > 0) {
      const pickR = occForRev[Math.floor(Math.random() * occForRev.length)];
      const sat = pickR.tenant!.satisfaction ?? 80;
      const stars = sat >= 85 ? 5 : sat >= 70 ? 4 : sat >= 50 ? 3 : 2;
      const msg =
        stars >= 5
          ? `Kamar ${pickR.id} bersih, nyaman, dan Juragan ramah banget! Recommended di CariKos.`
          : stars === 4
            ? `Kosan enak & lokasi strategis, tinggal tambah fasilitas biar makin mantap.`
            : `Lumayan oke, semoga fasilitas & respon perbaikannya bisa makin cepat ya.`;
      host.addCariKosReview(pickR.tenant!.name, stars, msg, `Kamar ${pickR.id}`);
    }
  }
  if (st.weather === 'rain') {
    events.push('Hari ini turun hujan! Warga & anak kos di luar memakai payung.');
  }

  // Happy Streak Bonus: reward consecutive days of keeping all tenants happy (>=75%) with zero unresolved complaints!
  const activeTenantsNow = rooms.filter((r) => r.tenant).map((r) => r.tenant!);
  const allHappyNow = areAllTenantsHappy(activeTenantsNow);
  st.happyStreakDays = nextHappyStreak(st.happyStreakDays ?? 0, allHappyNow);
  if (allHappyNow && st.happyStreakDays >= 2) {
    const streakBonus = host.scaleRewardByLevel(4_000) * Math.min(5, st.happyStreakDays);
    st.money += streakBonus;
    st.totalEarned += streakBonus;
    host.logBankTx(`Bonus Streak Kos Ramah (${st.happyStreakDays} Hari)`, streakBonus, 'lainnya');
    events.push(
      `Streak Kos Ramah ${st.happyStreakDays} hari berturut-turut! Anak kos kasih bonus apresiasi +${formatRupiah(streakBonus)}!`
    );
  }
}

function settleTenDayBillingAndStaff(ctx: AdvanceDayCtx): void {
  const { host, st, rooms, trashSpots, events, risk, sp } = ctx;
  // Tagihan & gaji rutin tiap siklus 10 hari (hari ke-11, 21, 31, dst; Mode Tes dilewati)!
  let monthlyBillTotal = 0;
    if (isBillingDay(st.day) && !st.testMode) {
    const occRooms = rooms.filter((r) => r.tenant);
    const acCount = occRooms.filter((r) => r.furniture.ac).length;
    const fanTvCount = occRooms.filter((r) => r.furniture.kipas || r.block === 'B').length;
    const staffDue =
      (st.staffHired ? getStaffSalary(st, 'ujang') : 0) +
      (st.laundryStaffHired && st.sideBusiness === 'laundry' ? getStaffSalary(st, 'rini') : 0);
    // Tagihan, gaji staf (+ tunggakan), lalu bunga pinjaman dihitung satu pintu di dayTick.
    const unpaidCarry = risk.unpaidStaffSalary ?? 0;
    const settle = settleBillingCycle({
      day: st.day,
      money: st.money,
      occupiedRooms: occRooms.length,
      acRooms: acCount,
      fanOrTvRooms: fanTvCount,
      staffDue,
      unpaidStaffSalary: unpaidCarry,
      loanBalance: risk.loanBalance,
      loanRate: risk.loanInterestRate || ECONOMY_CONFIG.debt.bankMonthlyInterestRate,
      loanAutoDebit: Boolean(risk.loanAutoDebit),
      billMultiplier: getDifficulty(st).billMultiplier * (getCurrentPlayerLevel(st) <= 5 ? 0.65 : 1),
    });
    const bill = settle.bills!;
    const elecBill = bill.electricity;
    const waterBill = bill.water;
    const rtBill = bill.rt;
    const pbbBill = bill.pbb;
    monthlyBillTotal = bill.total;
    st.money = settle.money;
    risk.unpaidStaffSalary = settle.unpaidStaffSalary;
    host.logBankTx(
      `Tagihan Rutin 10 Hari (Listrik ${formatRupiah(elecBill)}, Air ${formatRupiah(waterBill)}, RT ${formatRupiah(rtBill)}${pbbBill > 0 ? `, PBB ${formatRupiah(pbbBill)}` : ''})`,
      -monthlyBillTotal,
      'lainnya'
    );
    ctx.monthlyBillSummaryHtml = `<div class="ds-bill-note" style="background:#fef2f2;border-color:#fca5a5;color:#991b1b;">⚡ <b>Tagihan 10 Hari:</b> Listrik ${formatRupiah(elecBill)} · Air ${formatRupiah(waterBill)} · RT ${formatRupiah(rtBill)}${pbbBill > 0 ? ` · PBB ${formatRupiah(pbbBill)}` : ''} = <b>−${formatRupiah(monthlyBillTotal)}</b></div>`;
    events.push(`Tagihan rutin 10 hari terpotong otomatis: −${formatRupiah(monthlyBillTotal)}.`);

    if (settle.staffPaid) {
      host.logBankTx(
        unpaidCarry > 0
          ? 'Gaji Staf 10 Hari + Tunggakan (Kang Ujang / Mbak Rini)'
          : 'Gaji Staf 10 Hari (Kang Ujang / Mbak Rini)',
        -settle.totalStaffDue,
        'lainnya'
      );
      events.push(
        unpaidCarry > 0
          ? `Gaji staf + tunggakan dibayarkan: −${formatRupiah(settle.totalStaffDue)}.`
          : `Gaji staf dibayarkan: −${formatRupiah(settle.totalStaffDue)}.`
      );
    } else if (settle.staffStrike) {
      risk.staffStrikeUntilDay = st.day + ECONOMY_CONFIG.staff.strikeDaysOnUnpaid;
      events.push(
        `⚠️ Saldo tidak cukup bayar gaji staf (${formatRupiah(settle.totalStaffDue)})! Dicatat sebagai tunggakan & staf mogok kerja 1 hari. Bisa dilunasi kapan saja lewat HP.`
      );
    }

    // Auto-debit cicilan + bunga pinjaman bulanan (tiap 30 hari)
    if (settle.loanAutoDebitPaid > 0) {
      risk.loanBalance = settle.loanBalance;
      host.logBankTx('Auto-Debit Cicilan Pinjaman Bulanan', -settle.loanAutoDebitPaid, 'lainnya');
      if (risk.loanBalance <= 0) {
        risk.loanBalance = 0;
        risk.loanSource = 'none';
        risk.loanInterestRate = 0;
        risk.criticalDebtStartDay = null;
        events.push(`🏦 Auto-Debit cicilan terakhir −${formatRupiah(settle.loanAutoDebitPaid)} berhasil — pinjaman LUNAS!`);
      } else {
        events.push(
          `🏦 Auto-Debit cicilan bulanan terpotong −${formatRupiah(settle.loanAutoDebitPaid)} (sisa utang: ${formatRupiah(risk.loanBalance)}).`
        );
      }
    } else if (settle.loanAutoDebitFailed) {
      events.push(`⚠️ Auto-Debit cicilan gagal karena saldo kurang — segera cicil manual lewat HP → m-Banking → Pinjaman.`);
    }
    if (settle.interest > 0) {
      risk.loanBalance = settle.loanBalance;
      events.push(
        `🏦 Bunga pinjaman bulanan (${Math.round((risk.loanInterestRate || ECONOMY_CONFIG.debt.bankMonthlyInterestRate) * 100)}%): utang naik +${formatRupiah(settle.interest)} → Total ${formatRupiah(risk.loanBalance)}.`
      );
    }
  }

  // Moral staf: yang gajinya dipotong bisa mogok kerja secara terpisah (tidak menghentikan staf lainnya)
  if (st.day > (risk.staffStrikeUntilDay ?? 0)) {
    const struckToday: string[] = [];
    if (st.staffHired && !isStaffOnStrike(st, 'ujang', st.day) && Math.random() < staffStrikeChance(st, 'ujang')) {
      setStaffStrikeUntil(st, 'ujang', st.day);
      struckToday.push('Kang Ujang');
    }
    if (
      st.laundryStaffHired &&
      st.sideBusiness === 'laundry' &&
      !isStaffOnStrike(st, 'rini', st.day) &&
      Math.random() < staffStrikeChance(st, 'rini')
    ) {
      setStaffStrikeUntil(st, 'rini', st.day);
      struckToday.push('Mbak Rini');
    }
    if (struckToday.length > 0) {
      events.push(
        `😤 ${struckToday.join(' & ')} tidak masuk kerja hari ini — moralnya rendah karena gajinya dipotong. Naikkan gajinya di HP → Staf Kos.`
      );
    }
  }

  // Kang Ujang yard sweeping (skipped if Kang Ujang is on strike!)
  if (st.staffHired && !isStaffOnStrike(st, 'ujang', st.day)) {
    trashSpots.forEach((s) => {
      if (s.roomIndex === null) s.active = false;
    });
    const moraleBonus = staffProductivityRatingBonus(st, 'ujang');
    host.clampRating(0.03 + moraleBonus, 'cleanliness');
    events.push(
      moraleBonus > 0
        ? `Kang Ujang menyapu bersih halaman kos & tampak bersemangat (moral ${getStaffMorale(st, 'ujang')}%).`
        : 'Kang Ujang menyapu bersih halaman kos pagi ini.'
    );
    // Aturan 5: sapu halaman dikerjakan sendiri tiap pagi, lalu dikabarkan lewat WA.
    host.pushWaSimple(
      0,
      'Juragan, halaman kos sudah saya sapu bersih pagi ini. Sampah di teras & halaman sudah beres semua 👍',
      { name: 'Kang Ujang', role: 'Penjaga & Kebersihan Kos' }
    );
  }

  host.clearGreetedStreetNpcs();
}

function settleTenantsAndRating(ctx: AdvanceDayCtx): void {
  const { host, st, rooms, trashSpots, events, risk, sp } = ctx;
  // Furniture condition degradation + Tenant billing, polite-pay, keluar setelah nunggak kelamaan, & WA arc teasers!
  const disciplineActive = st.day <= (risk.evictDisciplineUntilDay ?? 0);
  const difficulty = getDifficulty(st);
  const rival = getRivalStats(st);
  rooms.forEach((r, rIdx) => {
    const roomHasBroken = applyFurnitureWearRoom(host, st, r, events);
    settleRoomRentDay(ctx, r, rIdx, roomHasBroken, disciplineActive, difficulty, rival);
  });
  settleCleanlinessRatingBump(ctx);
}
function applyFurnitureWearRoom(host: AdvanceDayHost, st: GameState, r: RoomState, events: string[]): boolean {
    // Furniture wear & cheap-repair rebreak check
    if (!r.furnitureCondition) r.furnitureCondition = {};
    let roomHasBroken = false;
    const earlyWearScale = getCurrentPlayerLevel(st) <= 5 ? 0.4 : 1;
    for (const fId of ALL_FURNITURE_TYPES) {
      if (!r.furniture[fId]) continue;
      const cur = r.furnitureCondition[fId] ?? 100;
      const wear =
        (fId === 'ac'
          ? ECONOMY_CONFIG.maintenance.acDailyWear
          : ECONOMY_CONFIG.maintenance.dailyWearMin +
            Math.random() * (ECONOMY_CONFIG.maintenance.dailyWearMax - ECONOMY_CONFIG.maintenance.dailyWearMin)) *
        earlyWearScale;
      let nextCond = Math.max(0, +(cur - wear).toFixed(1));
      if (
        r.cheapRepairRiskUntilDay?.[fId] &&
        st.day <= r.cheapRepairRiskUntilDay[fId]! &&
        Math.random() < ECONOMY_CONFIG.maintenance.cheapTechRebreakChance * 0.45
      ) {
        nextCond = 20;
        delete r.cheapRepairRiskUntilDay[fId];
        events.push(`🔧 Servis tukang murah di Kamar ${r.id} (${fId}) kambuh rusak lagi!`);
      }
      r.furnitureCondition[fId] = nextCond;
      if (nextCond < ECONOMY_CONFIG.maintenance.brokenThreshold) {
        roomHasBroken = true;
      }
    }
  return roomHasBroken;
}

function settleRoomRentDay(ctx: AdvanceDayCtx, r: RoomState, rIdx: number, roomHasBroken: boolean, disciplineActive: boolean, difficulty: ReturnType<typeof getDifficulty>, rival: ReturnType<typeof getRivalStats>): void {
  const { host, st, trashSpots, events, sp } = ctx;
    if (!r.tenant) return;
    const t = r.tenant;
    t.daysStayed += 1;
    if (!t.nextBillDay) {
      t.nextBillDay = nextRentBillDay(st.day);
    } else if (!t.contractBonusMonths && t.nextBillDay > st.day + BILLING_CYCLE_DAYS) {
      // Clamp legacy 30-day saves so existing tenants switch smoothly to the 10-day billing cycle
      t.nextBillDay = st.day + BILLING_CYCLE_DAYS;
    }

    if (roomHasBroken) {
      host.adjustTenantSatisfaction(t, -ECONOMY_CONFIG.maintenance.brokenSatisfactionDropPerDay);
      if (st.day % 2 === 0) {
        host.pushWaSimple(
          rIdx,
          `Juragan, ada barang di Kamar ${r.id} kondisinya udah rusak (<30%)! Tolong segera diservis dong biar nyaman.`
        );
      }
    }

    const zeroSatRes = evaluateZeroSatisfactionMoveOut(st, rIdx);
    if (zeroSatRes.movedOut) {
      if (zeroSatRes.waText && zeroSatRes.tenantName) {
        host.pushWaSimple(rIdx, zeroSatRes.waText, {
          name: zeroSatRes.tenantName,
          role: t.archetypeLabel || 'Anak Kos',
        });
      }
      if (zeroSatRes.reviewText && zeroSatRes.tenantName) {
        host.addCariKosReview(zeroSatRes.tenantName, 1, zeroSatRes.reviewText, 'Pindah');
      }
      if (zeroSatRes.eventText) events.push(zeroSatRes.eventText);
      return;
    }

    // Keputusan harian sewa dihitung modul murni `decideRentDay` (bisa dites), efeknya tetap di sini.
    const dayReachesBill = t.rentStatus !== 'late' && typeof t.nextBillDay === 'number' && st.day >= t.nextBillDay;
    const rentDay = decideRentDay({
      day: st.day,
      rentStatus: t.rentStatus,
      missedPayments: t.missedPayments,
      politePayDay: t.politePayDay,
      politeEvictOnMiss: t.politeEvictOnMiss,
      nextBillDay: t.nextBillDay,
      // Undian hanya diambil saat tagihan benar-benar jatuh tempo, supaya urutan acak tidak bergeser.
      isLateRoll: dayReachesBill
        ? Math.random() < scaleLateChance(effectiveLateChance(t.trait, t.lateChance, disciplineActive), difficulty)
        : false,
    });

    if (rentDay.kind === 'evict_promise_broken') {
      // Janji "bayar besok" tidak ditepati → penghuni dipersilakan keluar, deposit jadi pengaman.
      const deposit = t.depositPaid ?? 0;
      if (deposit > 0) {
        st.money += deposit;
        st.totalEarned += deposit;
        host.logBankTx(`Deposit Penghuni Keluar Kamar ${r.id} (${t.name})`, deposit, 'sewa');
      }
      events.push(
        `🚪 ${t.name} (Kamar ${r.id}) dipersilakan keluar karena tidak menepati janji bayar besoknya. Deposit +${formatRupiah(deposit)} jadi pengaman.`
      );
      // Kabari juga lewat WA, jangan cuma di ringkasan pagi, biar Juragan tahu kamar kosong.
      host.pushWaSimple(
        rIdx,
        'Maaf Juragan, saya belum bisa bayar sampai besok. Saya pamit keluar dulu ya. Terima kasih selama ini 🙏',
        { name: t.name, role: t.archetypeLabel || 'Anak Kos' }
      );
      // Sama seperti diusir: yang keluar karena nunggak BUKAN alumni yang merekomendasikan kos.
      if (sp.tenantRoster) delete sp.tenantRoster[String(r.id)];
      r.tenant = null;
      return;
    } else if (rentDay.kind === 'pay_promise') {
      const fullRent = t.agreedRent || computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme, getRoomBlock(r));
      const rent = Math.max(0, fullRent - (t.partialRentPaid ?? 0));
      t.rentStatus = 'paid';
      host.recordWeeklyProgress('collect_rent');
      t.missedPayments = 0;
      t.politePayDay = undefined;
      t.politeEvictOnMiss = false;
      t.partialRentPaid = 0;
      t.nextBillDay = nextRentBillDay(st.day);
      st.money += rent;
      st.totalEarned += rent;
      host.logBankTx(`Pelunasan Sewa Kamar ${r.id} (${t.name})`, rent, 'sewa');
      events.push(`✅ ${t.name} (Kamar ${r.id}) menepati janji melunasi sisa sewa +${formatRupiah(rent)}!`);
      if (t.graceBonusEligible && Math.random() < ECONOMY_CONFIG.collection.graceTipBonusChance) {
        const tip = ECONOMY_CONFIG.collection.graceTipBonusAmount;
        st.money += tip;
        st.totalEarned += tip;
        host.clampRating(0.08, 'satisfaction');
        host.logBankTx(`Tip Terima Kasih Tempo (${t.name})`, tip, 'sewa');
        events.push(`💛 ${t.name} kasih bonus terima kasih +${formatRupiah(tip)} & review bagus!`);
      }
      t.graceBonusEligible = false;
      const cycleRes = finalizeBillingCycleForTenant(st, rIdx);
      if (cycleRes.movedOut) {
        events.push(`👋 ${cycleRes.tenantName} (Kamar ${r.id}) pamit pindah sopan setelah siklus tagihannya lunas.`);
        host.pushWaSimple(
          rIdx,
          'Terima kasih Juragan, sewa siklus terakhir sudah lunas. Saya pamit pindah hari ini ya, semoga kosnya makin ramai 🙏',
          { name: cycleRes.tenantName, role: t.archetypeLabel || 'Anak Kos' }
        );
        return;
      } else if (cycleRes.promotedRent) {
        events.push(`📈 Tarif baru Kamar ${r.id} (${cycleRes.tenantName}) mulai aktif: ${formatRupiah(cycleRes.promotedRent)}/10 hari.`);
      }
    } else if (rentDay.kind === 'keep_late') {
      t.missedPayments = rentDay.missedPayments;
    } else if (rentDay.kind === 'flee') {
      // Nunggak kelamaan (fleeAfterLateDays) → keluar tanpa bayar.
      t.missedPayments = rentDay.missedPayments;
      const deposit = t.depositPaid ?? 0;
      if (deposit > 0) {
        st.money += deposit;
        st.totalEarned += deposit;
        host.logBankTx(`Deposit Penghuni Kabur Kamar ${r.id} (${t.name})`, deposit, 'sewa');
      }
      events.push(
        `🏃 ${t.name} (Kamar ${r.id}) KABUR diam-diam setelah nunggak ${ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays} hari! Deposit +${formatRupiah(deposit)} jadi pengaman.`
      );
      // Pesan perpisahan di WA supaya kaburnya kelihatan di HP, bukan cuma di ringkasan pagi.
      host.pushWaSimple(
        rIdx,
        'Juragan, maaf banget saya harus pergi diam-diam. Tunggakan belum bisa saya bayar 🙏',
        { name: t.name, role: t.archetypeLabel || 'Anak Kos' }
      );
      // Kabur tanpa bayar juga bukan alumni: jangan sampai dapat bonus +0,05★ rekomendasi.
      if (sp.tenantRoster) delete sp.tenantRoster[String(r.id)];
      r.tenant = null;
      return;
    } else if (rentDay.kind === 'start_late' || rentDay.kind === 'start_due') {
      const isLate = rentDay.kind === 'start_late';
      t.rentStatus = isLate ? 'late' : 'due';
      t.missedPayments = rentDay.missedPayments;
      // Notifikasi badge HP: tagihan sewa jatuh tempo.
      pushPhoneBadge(st, 'due');
      events.push(
        isLate
          ? `Tagihan bulanan Kamar ${r.id} (${t.name}) jatuh tempo & mulai nunggak!`
          : `Tagihan bulanan Kamar ${r.id} (${t.name}) jatuh tempo hari ini!`
      );
    }

    // Send WA teaser when a named tenant's next 3-step arc unlocks!
    if (t.storyArcId && !t.storyArcDone && !t.storyArcFailed) {
      const arcDef = CHARACTER_ARCS[t.storyArcId];
      const nextStep = arcDef?.steps[t.storyArcStep ?? 0];
      if (
        nextStep &&
        t.daysStayed >= nextStep.minDaysStayed &&
        t.lastArcTriggerDay !== st.day &&
        (t.lastArcTriggerDay ?? 0) < st.day - 1
      ) {
        t.lastArcTriggerDay = st.day;
        host.pushWaSimple(rIdx, nextStep.waTeaser);
        events.push(`💬 WA baru dari ${t.name} (Kamar ${r.id}): ingin ngobrol soal cerita pribadinya!`);
      }
    }

    // Kos Melati rivalry / low-rating move-out threat (1.5-2.4★ or losing to Kos Melati)
    const tierNow = getRatingTierInfo(st.rating);
    if (
      shouldWarnMoveOut({
        testMode: Boolean(st.testMode),
        tierId: tierNow.id,
        rivalActive: rival.kosMelatiActive,
        rivalWinning: rival.isWinning,
        rating: st.rating,
        rivalRating: rival.rivalRating,
        day: st.day,
        satisfaction: t.satisfaction,
      })
    ) {
      host.pushWaSimple(
        rIdx,
        `Juragan, jujur saya lagi mikir pindah ke Kos Melati di seberang karena lebih murah & di sini fasilitasnya lagi turun. Tolong perbaiki ya!`
      );
      events.push(`⚠️ ${t.name} (Kamar ${r.id}) kirim WA mengancam pindah ke Kos Melati!`);
    }

    // Cleanliness & Satisfaction -> natural Rating contribution!
    const dirtyCount = trashSpots.filter((s) => s.active).length;
    if (dirtyCount === 0 && !roomHasBroken && !st.wifiBroken) {
      host.adjustTenantSatisfaction(t, 2);
    } else if (dirtyCount >= 3) {
      host.adjustTenantSatisfaction(t, -4);
    }
    if (Math.random() < t.messiness * 0.65) {
      let spot = trashSpots.find((s) => s.roomIndex === rIdx);
      if (!spot) {
        const pos = getFrontOfRoomTrashCoords(r);
        spot = { id: `t_r${rIdx}`, roomIndex: rIdx, x: pos.x, z: pos.z, active: false };
        trashSpots.push(spot);
      }
      spot.active = true;
    }
}

function settleCleanlinessRatingBump(ctx: AdvanceDayCtx): void {
  const { host, st, rooms, trashSpots } = ctx;
  // Cleanliness & high-satisfaction daily rating bump (slow & meaningful!)
  const dirtyNow = trashSpots.filter((s) => s.active).length;
  if (dirtyNow === 0 && ctx.occupiedCount > 0) {
    const avgSat =
      rooms.filter((r) => r.tenant).reduce((a, r) => a + (r.tenant!.satisfaction ?? 74), 0) / ctx.occupiedCount;
    if (avgSat >= 75) {
      host.clampRating(0.04, 'cleanliness');
    }
  }
}

function settleMorningSurprises(ctx: AdvanceDayCtx): void {
  const { host, st, rooms, trashSpots, events, risk, sp } = ctx;
  // Room renovation request / maintenance complaint via WA (every 2-3 days)
  const hasAnyUnresolvedComplaint = rooms.some((r) => r.tenant?.complaint && !r.tenant.complaint.resolved);
  const daysSinceLastComplaint = st.day - (sp.lastComplaintDay ?? -99);
  const activeRooms = rooms.filter((r) => r.tenant && (!r.tenant.complaint || r.tenant.complaint.resolved));
  if (
    !hasAnyUnresolvedComplaint &&
    daysSinceLastComplaint >= 2 &&
    activeRooms.length > 0 &&
    Math.random() < (st.weather === 'rain' ? 0.55 : 0.45)
  ) {
    const targetRoom = activeRooms[Math.floor(Math.random() * activeRooms.length)];
    const targetIdx = rooms.indexOf(targetRoom);
    const cmp = createRandomComplaintForRoom(targetRoom, st.day, Math.random, getCurrentPlayerLevel(st), {
      blockAFull: groundFloorFullyOccupied(st),
      floorFull: isRoomFloorFull(st, targetRoom),
      hasWifiPro: Boolean(st.upgrades.wifi_pro),
      hasRakSepatu: Boolean(st.upgrades.rak_sepatu),
      occupiedCount: ctx.occupiedCount,
    });
    targetRoom.tenant!.complaint = cmp;
    sp.lastComplaintDay = st.day;
    host.pushWaComplaint(targetIdx, cmp);
    events.push(`💬 Permintaan renovasi / keluhan baru via WA dari ${targetRoom.tenant!.name} (Kamar ${targetRoom.id})!`);
  }

  // Reset Energy to 100% after sleep
  st.energy = 100;

  // Random yard trash (if no Kang Ujang or Kang Ujang on strike)
  if ((!st.staffHired || isStaffOnStrike(st, 'ujang', st.day)) && Math.random() < 0.6) {
    const yardSpots = trashSpots.filter((s) => s.roomIndex === null && !s.active);
    if (yardSpots.length > 0) yardSpots[Math.floor(Math.random() * yardSpots.length)].active = true;
  }

  // Random WiFi outage & broken lamp
  if (!st.wifiBroken && ctx.occupiedCount > 0 && Math.random() < (st.upgrades.wifi_pro ? 0.12 : 0.3)) {
    st.wifiBroken = true;
    events.push('Router WiFi di teras mendadak merah! Segera restart.');
  }
  if (Math.random() < 0.2) {
    const workingRooms = rooms.filter((r) => !r.lampBroken);
    if (workingRooms.length > 0) {
      const picked = workingRooms[Math.floor(Math.random() * workingRooms.length)];
      picked.lampBroken = true;
      events.push(`Lampu Kamar ${picked.id} putus!`);
    }
  }

  // Debt & Negative Balance progression (1: minus -> power cut + strike; 2: 14-day critical mission; 3: Juragan Bangkrut!)
    if (!st.testMode) {
    if (st.money < 0) {
      risk.powerCutUntilDay = st.day + ECONOMY_CONFIG.debt.powerCutDaysOnMinus;
      risk.staffStrikeUntilDay = st.day + 1;
      st.wifiBroken = true;
      if (risk.criticalDebtStartDay == null) {
        risk.criticalDebtStartDay = st.day;
        host.pushWaSimple(
          0,
          'Juragan, saldo kos minus! Listrik diputus 1 hari & staf mogok. Kamu punya 14 hari untuk melunasi utang atau kos terancam disita!',
          { name: 'Pak RT Hendra', role: 'Peringatan Keuangan' }
        );
      }
      const elapsed = st.day - risk.criticalDebtStartDay;
      events.push(
        `🚨 SALDO MINUS! Listrik diputus 1 hari & masa kritis "Lunasi Utang" (${Math.max(0, ECONOMY_CONFIG.debt.criticalDebtDays - elapsed)} hari lagi).`
      );
      if (elapsed >= ECONOMY_CONFIG.debt.criticalDebtDays) {
        ctx.bankruptcyTriggered = 'Gagal melunasi saldo minus & utang dalam 14 hari masa kritis.';
      }
    } else if (risk.loanBalance <= 0) {
      risk.criticalDebtStartDay = null;
    }

    // Rating < 1.5 Emergency Mission ("Selamatkan Nama Kos" 7 days)
    if (st.rating < ECONOMY_CONFIG.ratingTiers.crisisMin) {
      if (risk.emergencyRescueStartDay == null) {
        risk.emergencyRescueStartDay = st.day;
        host.pushWaSimple(
          0,
          'GAWAT! Nama kos viral jelek di grup WA kampung (Rating <1,5★)! Naikkan rating ke 2,0★ dalam 7 hari atau kos bangkrut!',
          { name: 'Grup WA Kampung RT 04', role: 'Misi Darurat' }
        );
        // Mass move-out: 1 tenant leaves immediately
        const leaveRoom = rooms.find((r) => r.tenant);
        if (leaveRoom?.tenant) {
          events.push(`😱 ${leaveRoom.tenant.name} (Kamar ${leaveRoom.id}) langsung pindah karena rating kos <1,5★!`);
          // Pindah karena kos jelek juga bukan alumni yang merekomendasikan kos.
          if (sp.tenantRoster) delete sp.tenantRoster[String(leaveRoom.id)];
          leaveRoom.tenant = null;
        }
      } else {
        const left = ECONOMY_CONFIG.ratingTiers.emergencyRescueDays - (st.day - risk.emergencyRescueStartDay);
        if (left <= 0) {
          ctx.bankruptcyTriggered = 'Gagal menyelesaikan misi darurat "Selamatkan Nama Kos" dalam 7 hari.';
        }
      }
    } else if (st.rating >= ECONOMY_CONFIG.ratingTiers.emergencyTargetRating && risk.emergencyRescueStartDay != null) {
      risk.emergencyRescueStartDay = null;
      events.push('🎉 Misi Darurat "Selamatkan Nama Kos" BERHASIL! Reputasi kos mulai pulih.');
    }
  }

  // Spawn new prospective tenant (prefer Named Arc tenants first, affected by Rating Tier & Kos Melati & Bad Review!)
  const hasEmptyRoom = rooms.some((r) => !r.tenant);
  const hasACRoom = rooms.some((r) => !r.tenant && Boolean(r.furniture.ac));
  const tierFinal = getRatingTierInfo(st.rating);
  let spawnChance = Math.min(1, 0.85 * tierFinal.spawnMultiplier);
  if (risk.badReviewPenaltyUntilDay && st.day <= risk.badReviewPenaltyUntilDay) {
    spawnChance *= 0.45;
  }
  if (st.promoDiscountActive || st.bannerInstalled) {
    spawnChance = Math.min(1, spawnChance * 1.45);
  }
  if (hasEmptyRoom && (st.day <= 2 || st.testMode || Math.random() < spawnChance)) {
    const nextNamed = pickNextNamedArcForChapter(st);
    if (nextNamed) {
      st.prospectiveTenant = createNamedArcTenant(nextNamed, host.getAvailableRoomRents());
      st.prospectiveArrivedDay = st.day;
      st.prospectiveArrivedHour = st.timeOfDay;
      events.push(`⭐ Calon anak kos spesial (${st.prospectiveTenant.name} — ${CHARACTER_ARCS[nextNamed].roleLabel}) menunggu di gerbang!`);
    } else {
      st.prospectiveTenant = generateProspectiveTenant(hasACRoom, host.getAvailableRoomRents(), host.getExistingTenantNames());
      st.prospectiveArrivedDay = st.day;
      st.prospectiveArrivedHour = st.timeOfDay;
      events.push(`Calon anak kos baru (${st.prospectiveTenant.name}) menunggu di gerbang!`);
    }
    sfx.playBell();
  } else if (!hasEmptyRoom) {
    st.prospectiveTenant = null;
  } else {
    st.prospectiveTenant = null;
    events.push('Hari ini belum ada calon penghuni datang (cek Rating / aktifkan Promo di HP → m-Banking).');
  }
}

