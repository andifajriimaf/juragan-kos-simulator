import test from 'node:test';
import assert from 'node:assert/strict';
import { DIFFICULTY_ORDER, DIFFICULTY_PRESETS } from '../src/game/core/difficulty.ts';
import { SIM_PLAY_STYLES, simulateEconomy } from '../src/game/economy/economySimulator.ts';

const SEEDS = [1, 42, 12_345, 98_765, 20_261_212];
const CHECKPOINTS = [7, 30, 90, 365];

test('matriks ekonomi: 120 skenario kontrak campuran, buku kas & okupansi konsisten', () => {
  for (const difficulty of DIFFICULTY_ORDER) {
    for (const playStyle of SIM_PLAY_STYLES) {
      for (const stressArrears of [false, true]) {
        for (const seed of SEEDS) {
          const label = [difficulty, playStyle, stressArrears, seed].join('/');
          const result = simulateEconomy({
            difficulty, playStyle, stressArrears, seed, days: 365,
            contract: 'mixed', reportDays: CHECKPOINTS,
          });
          assert.deepEqual(result.reports.map(r => r.day), CHECKPOINTS, label);
          let previousIncome = 0;
          let previousExpense = 0;
          for (const report of result.reports) {
            for (const value of Object.values(report)) {
              if (typeof value === 'number') assert.ok(Number.isFinite(value), label);
            }
            assert.equal(report.money, DIFFICULTY_PRESETS[difficulty].startingMoney + report.totalIncome - report.totalExpense, label);
            assert.equal(report.roomsTotal, report.roomsOccupied + report.roomsVacant, label);
            assert.equal(report.roomsTotal, 3 + report.expansionsBuilt * 3, label);
            assert.ok(report.roomsOccupied >= 0 && report.roomsVacant >= 0, label);
            assert.ok(report.totalIncome >= previousIncome && report.totalExpense >= previousExpense, label);
            assert.equal(report.totalExpense, report.billsExpense + report.dailyOpExpense + report.constructionSpend + report.renovationSpend, label);
            previousIncome = report.totalIncome;
            previousExpense = report.totalExpense;
          }
          assert.deepEqual(result.final, result.reports.at(-1), label);
          // Tanpa stres buatan, kelima seed dasar tidak boleh bangkrut.
          if (!stressArrears) assert.equal(result.final.bankruptcyDay, null, label);
        }
      }
    }
  }
});
