import test from 'node:test';
import assert from 'node:assert/strict';
import { ECONOMY_CONFIG } from '../src/economyConfig.ts';
import { DIFFICULTY_PRESETS, type DifficultyId } from '../src/game/difficulty.ts';
import { computeEffectiveRoomRent } from '../src/game/roomRent.ts';

interface SimSummary {
  difficulty: DifficultyId;
  day30Money: number;
  day100Money: number;
  day300Money: number;
  totalEarned: number;
  minMoney: number;
}

/**
 * Simulasi deterministik 300 hari untuk menguji keseimbangan ekonomi jangka panjang:
 * - Hari 1–30: 3 kamar standar (Rp 650rb/bln) tanpa staf, biaya operasional & tagihan bulanan.
 * - Hari 31–100: ekspansi ke 6 kamar (3 AC) + Kang Ujang + usaha laundry ringan.
 * - Hari 101–300: ekspansi ke 12 kamar (6 AC) + Kang Ujang + Mbak Rini + laundry + PBB tahunan.
 */
function simulate300Days(difficulty: DifficultyId): SimSummary {
  const preset = DIFFICULTY_PRESETS[difficulty];
  const bills = ECONOMY_CONFIG.monthlyBills;
  const staff = ECONOMY_CONFIG.staff;

  let money = preset.startingMoney;
  let totalEarned = 0;
  let minMoney = money;
  let day30Money = 0;
  let day100Money = 0;

  for (let day = 1; day <= 300; day++) {
    const rooms = day <= 30 ? 3 : day <= 100 ? 6 : 12;
    const acCount = day <= 30 ? 0 : day <= 100 ? 3 : 6;
    const fanCount = rooms - acCount;
    const baseRent = day <= 30 ? 650_000 : day <= 100 ? 850_000 : 1_100_000;
    const tierMult = day <= 30 ? 1.0 : day <= 100 ? 1.08 : 1.15;
    const rentPerRoom = computeEffectiveRoomRent(baseRent, tierMult, 0);

    // Pembayaran sewa bulan pertama saat 3 penghuni awal masuk (Hari 2)
    if (day === 2) {
      const initialUpfront = 3 * rentPerRoom;
      money += initialUpfront;
      totalEarned += initialUpfront;
    }

    // Biaya operasional harian ringan
    money -= Math.round(bills.dailyMinorOpCost * preset.billMultiplier);

    // Usaha sampingan (laundry ~10–20 pcs/hari setelah hari 30, margin Rp 1.500/pcs)
    if (day > 30) {
      const pcs = day <= 100 ? 10 : 20;
      const profit = pcs * (5_000 - ECONOMY_CONFIG.sideBusiness.laundryCostPerItem);
      money += profit;
      totalEarned += profit;
    }

    // Tagihan & sewa bulanan setiap 30 hari
    if (day % 30 === 0) {
      // Asumsi 85%–90% penghuni bayar tepat waktu (sisa tertunda / rugi kecil)
      const effectiveCollectionRate = difficulty === 'ketat' ? 0.85 : difficulty === 'normal' ? 0.9 : 0.95;
      const monthlyRent = Math.round(rooms * rentPerRoom * effectiveCollectionRate);
      money += monthlyRent;
      totalEarned += monthlyRent;

      const elec =
        bills.baseElectricity +
        acCount * bills.perAcElectricity +
        fanCount * bills.perFanOrTvElectricity;
      const water = bills.baseWater + rooms * bills.perOccupiedRoomWater;
      const monthlyBill = Math.round((elec + water + bills.rtAndTrashFee) * preset.billMultiplier);
      money -= monthlyBill;

      // Gaji staf
      if (day > 30) money -= staff.kangUjangMonthlySalary;
      if (day > 100) money -= staff.mbakRiniMonthlySalary;

      // Estimasi perawatan & insiden rutin bulanan
      const estMaintenance = rooms * 45_000;
      money -= Math.round(estMaintenance * preset.billMultiplier);
    }

    // Pajak PBB tahunan (setiap 360 hari — cek juga pada hari 300 tidak minus)
    if (day % 360 === 0) {
      money -= Math.round(bills.annualPbbTax * preset.billMultiplier);
    }

    if (money < minMoney) minMoney = money;
    if (day === 30) day30Money = money;
    if (day === 100) day100Money = money;
  }

  return {
    difficulty,
    day30Money,
    day100Money,
    day300Money: money,
    totalEarned,
    minMoney,
  };
}

test('300-day economy simulation stays solvent and scales across difficulties', () => {
  const santai = simulate300Days('santai');
  const normal = simulate300Days('normal');
  const ketat = simulate300Days('ketat');

  for (const res of [santai, normal, ketat]) {
    assert.ok(Number.isFinite(res.day300Money), `${res.difficulty} money must stay finite`);
    assert.ok(res.minMoney > 0, `${res.difficulty} should not bankrupt under normal active play (min=${res.minMoney})`);
    assert.ok(res.day30Money > 0, `${res.difficulty} day 30 should be positive`);
    assert.ok(res.day100Money > res.day30Money, `${res.difficulty} should grow between day 30 and day 100`);
    assert.ok(res.day300Money > res.day100Money, `${res.difficulty} should grow between day 100 and day 300`);
    // Pastikan omset 300 hari realistis untuk progres cerita (tidak macet < 40jt dan tidak overflow > 500jt)
    assert.ok(res.totalEarned >= 40_000_000 && res.totalEarned <= 500_000_000, `${res.difficulty} totalEarned=${res.totalEarned}`);
  }

  // Urutan kesulitan harus konsisten: Santai > Normal > Ketat
  assert.ok(santai.day300Money > normal.day300Money, 'santai should end richer than normal');
  assert.ok(normal.day300Money > ketat.day300Money, 'normal should end richer than ketat');
});
