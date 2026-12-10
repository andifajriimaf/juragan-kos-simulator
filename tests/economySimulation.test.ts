import test from 'node:test';
import assert from 'node:assert/strict';
import { BILLING_CYCLE_DAYS, computeDeposit, ECONOMY_CONFIG } from '../src/data/economyConfig.ts';
import { isBillingDay, settleBillingCycle } from '../src/game/economy/dayTick.ts';
import { DIFFICULTY_PRESETS, scaleLateChance, type DifficultyId } from '../src/game/core/difficulty.ts';
import { computeEffectiveRoomRent } from '../src/game/economy/roomRent.ts';

interface SimSummary {
  difficulty: DifficultyId;
  day30Money: number;
  day100Money: number;
  day365Money: number;
  totalEarned: number;
  minMoney: number;
  pbbChargedCount: number;
  staffStrikeCount: number;
}

/**
 * Simulasi deterministik 365 hari memakai fungsi produksi asli (`isBillingDay`,
 * `settleBillingCycle`, siklus `BILLING_CYCLE_DAYS = 10` hari, deposit, skala telat bayar,
 * dan PBB tahunan pada `day % 360 === 1`):
 * - Hari 1–30: 3 kamar standar (Rp 650rb/siklus) tanpa staf.
 * - Hari 31–100: ekspansi ke 6 kamar (3 AC) + Kang Ujang + usaha laundry ringan.
 * - Hari 101–365: ekspansi ke 12 kamar (6 AC) + Kang Ujang + Mbak Rini + laundry + PBB Hari ke-361.
 */
function simulate365Days(difficulty: DifficultyId): SimSummary {
  const preset = DIFFICULTY_PRESETS[difficulty];
  const bills = ECONOMY_CONFIG.monthlyBills;
  const staff = ECONOMY_CONFIG.staff;

  let money = preset.startingMoney;
  let totalEarned = 0;
  let minMoney = money;
  let day30Money = 0;
  let day100Money = 0;
  let unpaidStaffSalary = 0;
  let pbbChargedCount = 0;
  let staffStrikeCount = 0;

  for (let day = 1; day <= 365; day++) {
    const rooms = day <= 30 ? 3 : day <= 100 ? 6 : 12;
    const acCount = day <= 30 ? 0 : day <= 100 ? 3 : 6;
    const fanCount = rooms - acCount;
    const baseRent = day <= 30 ? 650_000 : day <= 100 ? 850_000 : 1_100_000;
    const tierMult = day <= 30 ? 1.0 : day <= 100 ? 1.08 : 1.15;
    const rentPerRoom = computeEffectiveRoomRent(baseRent, tierMult, 0);

    // Sewa awal + deposit saat 3 penghuni pertama masuk (Hari 2)
    if (day === 2) {
      const initialUpfront = 3 * (rentPerRoom + computeDeposit(rentPerRoom));
      money += initialUpfront;
      totalEarned += initialUpfront;
    }

    // Biaya operasional harian ringan
    money -= Math.round(bills.dailyMinorOpCost * preset.billMultiplier);

    // Usaha sampingan (laundry ~10–20 pcs/hari setelah hari 30)
    if (day > 30) {
      const pcs = day <= 100 ? 10 : 20;
      const profit = pcs * (5_000 - ECONOMY_CONFIG.sideBusiness.laundryCostPerItem);
      money += profit;
      totalEarned += profit;
    }

    // Siklus sewa & tagihan periodik produksi (tiap BILLING_CYCLE_DAYS = 10 hari: Hari 11, 21, 31, ...)
    if (isBillingDay(day)) {
      const lateChance = scaleLateChance(0.14, preset);
      const collectionRate = Math.max(0.7, 1 - lateChance * 0.5);
      const cycleRent = Math.round(rooms * rentPerRoom * collectionRate);
      money += cycleRent;
      totalEarned += cycleRent;

      const staffDue =
        (day > 30 ? staff.kangUjangMonthlySalary : 0) +
        (day > 100 ? staff.mbakRiniMonthlySalary : 0);

      const settlement = settleBillingCycle({
        day,
        money,
        occupiedRooms: rooms,
        acRooms: acCount,
        fanOrTvRooms: fanCount,
        staffDue,
        unpaidStaffSalary,
        loanBalance: 0,
        loanRate: 0,
        billMultiplier: preset.billMultiplier,
      });

      assert.equal(settlement.applied, true);
      money = settlement.money;
      unpaidStaffSalary = settlement.unpaidStaffSalary;
      if (settlement.bills && settlement.bills.pbb > 0) pbbChargedCount++;
      if (settlement.staffStrike) staffStrikeCount++;

      // Estimasi perawatan rutin proporsional terhadap panjang siklus
      const estMaintenance = Math.round(rooms * 45_000 * (BILLING_CYCLE_DAYS / 30) * preset.billMultiplier);
      money -= estMaintenance;
    }

    if (money < minMoney) minMoney = money;
    if (day === 30) day30Money = money;
    if (day === 100) day100Money = money;
  }

  return {
    difficulty,
    day30Money,
    day100Money,
    day365Money: money,
    totalEarned,
    minMoney,
    pbbChargedCount,
    staffStrikeCount,
  };
}

test('365-day production economy simulation stays solvent, charges annual PBB, and scales across difficulties', () => {
  const santai = simulate365Days('santai');
  const normal = simulate365Days('normal');
  const ketat = simulate365Days('ketat');

  for (const res of [santai, normal, ketat]) {
    assert.ok(Number.isFinite(res.day365Money), `${res.difficulty} money must stay finite`);
    assert.ok(res.minMoney > 0, `${res.difficulty} should not bankrupt under normal active play (min=${res.minMoney})`);
    assert.ok(res.day30Money > 0, `${res.difficulty} day 30 should be positive`);
    assert.ok(res.day100Money > res.day30Money, `${res.difficulty} should grow between day 30 and day 100`);
    assert.ok(res.day365Money > res.day100Money, `${res.difficulty} should grow between day 100 and day 365`);
    assert.equal(res.pbbChargedCount, 1, `${res.difficulty} should trigger annual PBB on day 361`);
    assert.equal(res.staffStrikeCount, 0, `${res.difficulty} active play should not miss staff payroll`);
  }

  assert.ok(santai.day365Money > normal.day365Money, 'santai should end richer than normal');
  assert.ok(normal.day365Money > ketat.day365Money, 'normal should end richer than ketat');
});
