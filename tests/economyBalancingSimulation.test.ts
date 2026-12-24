import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DIFFICULTY_ORDER } from '../src/game/core/difficulty.ts';
import {
  ECONOMY_REPORT_DAYS,
  SIM_PLAY_STYLES,
  simulateEconomy,
  simulateLaundryDay,
  type EconomySimulationResult,
} from '../src/game/economy/economySimulator.ts';

const allCombos = (stressArrears = false): EconomySimulationResult[] => {
  const results: EconomySimulationResult[] = [];
  for (const difficulty of DIFFICULTY_ORDER) {
    for (const playStyle of SIM_PLAY_STYLES) {
      results.push(
        simulateEconomy({ difficulty, playStyle, days: 365, seed: 20261212, stressArrears })
      );
    }
  }
  return results;
};

test('P4-55: biaya pembangunan & renovasi masuk ke simulasi ekonomi 365 hari', () => {
  for (const res of allCombos()) {
    const { final } = res;
    assert.ok(Number.isFinite(final.money));
    // Total pengeluaran = tagihan + operasional harian + pembangunan + renovasi.
    assert.equal(
      final.totalExpense,
      final.billsExpense + final.dailyOpExpense + final.constructionSpend + final.renovationSpend
    );
    assert.ok(final.billsExpense > 0, 'tagihan rutin 10 hari ikut terhitung');
    assert.ok(final.dailyOpExpense > 0, 'biaya operasional harian ikut terhitung');
    // Semua gaya non-pasif membeli kasur dulu agar kamar bisa disewa (biaya renovasi nyata).
    if (res.playStyle !== 'pasif') {
      assert.ok(final.renovationSpend > 0, 'biaya renovasi (kasur/fasad/AC) ikut masuk');
    }
    if (res.playStyle === 'pasif') {
      assert.equal(final.constructionSpend, 0);
      assert.equal(final.renovationSpend, 0);
    }
  }

  // Gaya agresif (santai) membangun kamar baru → biaya pembangunan > 0.
  const agresif = simulateEconomy({
    difficulty: 'santai',
    playStyle: 'agresif',
    days: 365,
    seed: 20261212,
  });
  assert.ok(agresif.totalConstructionSpend > 0, 'biaya pembangunan kamar baru tercatat');
  assert.ok(agresif.final.roomsTotal > 3, 'kamar bertambah lewat konstruksi');
  assert.ok(agresif.final.rentPotential10Day > 0);
});

test('P4-56: pertambahan kamar mengikuti kemampuan keuangan pemain', () => {
  const santaiAgresif = simulateEconomy({
    difficulty: 'santai',
    playStyle: 'agresif',
    days: 365,
    seed: 20261212,
  });
  const pasif = simulateEconomy({
    difficulty: 'santai',
    playStyle: 'pasif',
    days: 365,
    seed: 20261212,
  });
  // Pemain pasif tidak menambah kamar; agresif menambah saat kas cukup.
  assert.equal(pasif.final.roomsTotal, 3);
  assert.equal(pasif.totalConstructionSpend, 0);
  assert.ok(santaiAgresif.final.roomsTotal > pasif.final.roomsTotal);
  // Kas tidak pernah dipakai membangun bila tidak cukup (kas tetap realistik oleh biaya).
  assert.ok(Number.isFinite(santaiAgresif.final.money));
  assert.ok(santaiAgresif.final.expansionsBuilt >= 1);
});

test('P4-57: penghuni benar-benar pindah, kamar kosong, dan menunggak', () => {
  for (const res of allCombos(true)) {
    assert.ok(res.final.tenantsMovedIn >= 2, `${res.difficulty}/${res.playStyle}: tenant masuk`);
    assert.ok(res.totalFled >= 1, `${res.difficulty}/${res.playStyle}: ada yang kabur`);
    assert.ok(res.totalMovedOut >= 1, `${res.difficulty}/${res.playStyle}: ada yang pindah`);
    assert.ok(res.totalArrearsEvents >= 1, `${res.difficulty}/${res.playStyle}: ada yang menunggak`);
    assert.ok(res.final.lateDays > 0, 'hari nunggak tercatat');
    assert.ok(res.totalVacantRoomNights > 0, 'kamar kosong tercatat');
    assert.ok(res.final.roomsVacant >= 0);
    assert.equal(res.final.roomsOccupied + res.final.roomsVacant, res.final.roomsTotal);
  }
});

test('P4-58: keuntungan laundry mengikuti pelanggan & kapasitas mesin aktual', () => {
  const machine1 = simulateLaundryDay({
    rating: 5,
    weather: 'rain',
    machineCount: 1,
  });
  const machine3 = simulateLaundryDay({
    rating: 5,
    weather: 'rain',
    machineCount: 3,
  });
  // Kapasitas 3 mesin > 1 mesin → lebih banyak pelanggan terlayani & untung.
  assert.ok(machine3.capacityCustomers > machine1.capacityCustomers);
  assert.equal(machine3.customersServed, Math.min(machine3.customersArrived, machine3.capacityCustomers));
  assert.equal(machine1.customersServed, Math.min(machine1.customersArrived, machine1.capacityCustomers));
  assert.ok(machine3.profit > machine1.profit);
  assert.equal(machine3.profit, machine3.revenue - machine3.supplyCost);
  assert.ok(machine3.revenue > 0 && machine3.supplyCost > 0);
  // Dengan 1 mesin, kapasitas (28 pelanggan) di bawah pelanggan datang (78) → sisanya hilang.
  assert.ok(machine1.customersLost > 0, 'sisanya tidak terlayani saat kapasitas kurang');
  assert.equal(machine1.customersLost, machine1.customersArrived - machine1.customersServed);

  // Rating lebih tinggi → pelanggan lebih banyak → untung lebih besar.
  const rating2 = simulateLaundryDay({ rating: 2, weather: 'sunny', machineCount: 3 });
  const rating5 = simulateLaundryDay({ rating: 5, weather: 'sunny', machineCount: 3 });
  assert.ok(rating5.customersArrived > rating2.customersArrived);
  assert.ok(rating5.profit > rating2.profit);

  // Cuaca hujan mendatangkan lebih banyak pelanggan.
  const sunny = simulateLaundryDay({ rating: 4, weather: 'sunny', machineCount: 3 });
  const rain = simulateLaundryDay({ rating: 4, weather: 'rain', machineCount: 3 });
  assert.ok(rain.customersArrived > sunny.customersArrived);

  // Upgrade Laundry Mewah menaikkan tarif & kecepatan pengering → untung lebih besar.
  const reguler = simulateLaundryDay({ rating: 4, weather: 'sunny', machineCount: 3 });
  const luxury = simulateLaundryDay({
    rating: 4,
    weather: 'sunny',
    machineCount: 3,
    luxuryUpgrade: true,
  });
  assert.ok(luxury.capacityCustomers >= reguler.capacityCustomers);
  assert.ok(luxury.profit > reguler.profit);
});

test('P4-59: gaya main boros, hemat, pasif, dan agresif berekspansi berperilaku beda', () => {
  const results = new Map(
    SIM_PLAY_STYLES.map((style) => [
      style,
      simulateEconomy({ difficulty: 'santai', playStyle: style, days: 365, seed: 20261212 }),
    ])
  );
  const pasif = results.get('pasif')!;
  const hemat = results.get('hemat')!;
  const boros = results.get('boros')!;
  const agresif = results.get('agresif')!;

  // Pasif: tidak renovasi & tidak ekspansi.
  assert.equal(pasif.final.roomsTotal, 3);
  assert.equal(pasif.totalConstructionSpend, 0);
  assert.equal(pasif.totalRenovationSpend, 0);
  assert.equal(pasif.final.acUpgrades, 0);
  assert.equal(pasif.final.fasadMewah, false);

  // Hemat: hemat (tanpa AC) tetapi tetap beli kasur & mungkin fasad/ekspansi.
  assert.ok(hemat.totalRenovationSpend > 0);
  assert.equal(hemat.final.acUpgrades, 0);
  assert.ok(hemat.final.roomsTotal >= pasif.final.roomsTotal);

  // Boros: tidak punya AC? (belanja fasad/AC lebih dulu) — renovasi melebihi pasif.
  assert.ok(boros.totalRenovationSpend > pasif.totalRenovationSpend);
  assert.ok(boros.final.roomsTotal >= pasif.final.roomsTotal);

  // Agresif: berekspansi menambah kamar.
  assert.ok(agresif.final.expansionsBuilt >= 1);
  assert.ok(agresif.final.roomsTotal > pasif.final.roomsTotal);
  assert.ok(agresif.totalConstructionSpend > 0);

  // Semua hasil masuk akal (tanpa NaN / angka negatif untuk statistik yang tak boleh negatif).
  for (const res of results.values()) {
    assert.ok(Number.isFinite(res.final.money));
    assert.ok(res.final.totalIncome >= 0);
    assert.ok(res.final.totalExpense >= 0);
    assert.ok(res.totalVacantRoomNights >= 0);
    assert.ok(res.final.rentPotential10Day > 0);
  }
});

test('P4-60: laporan ekonomi hari ke-7, 30, 90, 180, 365 untuk setiap kesulitan', () => {
  for (const difficulty of DIFFICULTY_ORDER) {
    const res = simulateEconomy({
      difficulty,
      playStyle: 'agresif',
      days: 365,
      seed: 20261212,
    });
    assert.equal(res.difficulty, difficulty);
    assert.deepEqual(
      res.reports.map((r) => r.day),
      [...ECONOMY_REPORT_DAYS]
    );
    assert.equal(res.reports.length, 5);
    assert.equal(res.reports[4].day, 365);
    assert.equal(res.final.day, 365);
    assert.equal(res.final.money, res.reports[4].money);

    let prevIncome = 0;
    let prevExpense = 0;
    for (const r of res.reports) {
      assert.ok(Number.isFinite(r.money));
      assert.ok(r.totalIncome >= prevIncome, 'pemasukan kumulatif tidak turun');
      assert.ok(r.totalExpense >= prevExpense, 'pengeluaran kumulatif tidak turun');
      assert.equal(
        r.totalExpense,
        r.billsExpense + r.dailyOpExpense + r.constructionSpend + r.renovationSpend
      );
      assert.equal(r.totalIncome, r.rentIncome);
      assert.ok(r.rentPotential10Day > 0);
      assert.equal(r.roomsOccupied + r.roomsVacant, r.roomsTotal);
      prevIncome = r.totalIncome;
      prevExpense = r.totalExpense;
    }
    assert.ok(res.reports[4].rentIncome > 0, 'ada pemasukan sewa dalam setahun');
  }
});
