import { formatRp as formatRupiah } from '../../data/data.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { getDifficulty } from '../../game/core/difficulty.ts';
import { isBillingDay, settleBillingCycle } from '../../game/economy/dayTick.ts';
import {
  applyGreenUpgradeDiscountsToBills,
  computeDailyUtilityBill,
} from '../../game/economy/greenUtilities.ts';
import {
  getStaffMorale,
  getStaffSalary,
  isStaffOnStrike,
  setStaffStrikeUntil,
  staffProductivityRatingBonus,
  staffStrikeChance,
} from '../../game/economy/staffSalary.ts';
import { getCurrentPlayerLevel } from '../../story/story.ts';
import type { AdvanceDayCtx } from './types.ts';

/** Fase 3: tagihan rutin 10 hari, gaji & moral/mogok staf, bunga pinjaman, & sapu halaman Kang Ujang. */
export function settleTenDayBillingAndStaff(ctx: AdvanceDayCtx): void {
  const { host, st, rooms, trashSpots, events, risk } = ctx;
  // Utilitas harian (listrik AC/mesin Laundry & air) dengan diskon Panel Surya & Filter Air Tandon
  const dailyUtil = computeDailyUtilityBill(st);
  if (!st.testMode && dailyUtil.total > 0) {
    st.money -= dailyUtil.total;
    const savedParts: string[] = [];
    if (dailyUtil.solarSaved > 0) savedParts.push(`Panel Surya hemat ${formatRupiah(dailyUtil.solarSaved)}`);
    if (dailyUtil.filterSaved > 0) savedParts.push(`Filter Tandon hemat ${formatRupiah(dailyUtil.filterSaved)}`);
    const savedSuffix = savedParts.length > 0 ? ` (${savedParts.join(', ')})` : '';
    host.logBankTx(
      `Utilitas Harian (Listrik ${formatRupiah(dailyUtil.electricity)}, Air ${formatRupiah(dailyUtil.water)})`,
      -dailyUtil.total,
      'lainnya'
    );
    events.push(
      `⚡ Utilitas harian: Listrik ${formatRupiah(dailyUtil.electricity)} · Air ${formatRupiah(dailyUtil.water)} = −${formatRupiah(dailyUtil.total)}${savedSuffix}.`
    );
  }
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
    const greenDisc = applyGreenUpgradeDiscountsToBills(bill.electricity, bill.water, st.upgrades);
    const elecBill = greenDisc.electricity;
    const waterBill = greenDisc.water;
    const greenRefund = greenDisc.solarSaved + greenDisc.filterSaved;
    const rtBill = bill.rt;
    const pbbBill = bill.pbb;
    monthlyBillTotal = Math.max(0, bill.total - greenRefund);
    st.money = settle.money + greenRefund;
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
