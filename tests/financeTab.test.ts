import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { BankTransaction } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  financeMonthIndexOf,
  financeMonthlyTrend,
  renderFinanceTab,
  summarizeFinanceMonth,
} from '../src/ui/phone/financeTab.ts';

function tx(id: string, day: number, amount: number, category: BankTransaction['category']): BankTransaction {
  return { id, day, title: `Transaksi ${id}`, amount, category };
}

test('ringkasan bulanan memisahkan pemasukan, pengeluaran, dan kategori per bulan kos', () => {
  const history: BankTransaction[] = [
    tx('a', 5, 1_200_000, 'sewa'),
    tx('b', 8, -150_000, 'belanja'),
    tx('c', 40, 1_000_000, 'sewa'),
    tx('d', 41, 250_000, 'usaha'),
    tx('e', 45, -500_000, 'perbaikan'),
    tx('f', 46, -75_000, 'perbaikan'),
  ];
  // Bulan kos = 30 hari, sama seperti Kalender.
  assert.equal(financeMonthIndexOf(1), 0);
  assert.equal(financeMonthIndexOf(30), 0);
  assert.equal(financeMonthIndexOf(31), 1);

  const jan = summarizeFinanceMonth(history, 0);
  assert.equal(jan.monthName, 'Januari');
  assert.equal(jan.year, 2024);
  assert.equal(jan.label, 'Jan');
  assert.equal(jan.income, 1_200_000);
  assert.equal(jan.expense, 150_000);
  assert.equal(jan.net, 1_050_000);
  assert.deepEqual(jan.incomeByCategory.map((c) => [c.category, c.amount]), [['sewa', 1_200_000]]);
  assert.deepEqual(jan.expenseByCategory.map((c) => [c.category, c.amount]), [['belanja', 150_000]]);

  const feb = summarizeFinanceMonth(history, 1);
  assert.equal(feb.monthName, 'Februari');
  assert.equal(feb.income, 1_250_000);
  assert.equal(feb.expense, 575_000);
  assert.equal(feb.net, 675_000);
  assert.deepEqual(feb.incomeByCategory.map((c) => c.category), ['sewa', 'usaha']);
  assert.deepEqual(feb.expenseByCategory.map((c) => [c.category, c.amount]), [['perbaikan', 575_000]]);

  const mar = summarizeFinanceMonth(history, 2);
  assert.equal(mar.monthName, 'Maret');
  assert.equal(mar.income, 0);
  assert.equal(mar.expense, 0);
  assert.deepEqual(mar.incomeByCategory, []);
  assert.deepEqual(mar.expenseByCategory, []);
});

test('grafik bulanan memakai jendela 6 bulan dan tidak mundur sebelum bulan pertama', () => {
  const history: BankTransaction[] = [tx('a', 5, 900_000, 'sewa')];

  const early = financeMonthlyTrend(history, 12);
  assert.equal(early.length, 1);
  assert.equal(early[0].monthIdx, 0);
  assert.equal(early[0].income, 900_000);

  const mid = financeMonthlyTrend(history, 62);
  assert.deepEqual(mid.map((m) => m.monthIdx), [0, 1, 2]);

  const late = financeMonthlyTrend(history, 400);
  assert.equal(late.length, 6);
  assert.deepEqual(late.map((m) => m.monthIdx), [8, 9, 10, 11, 12, 13]);
  assert.equal(late[0].monthName, 'September');
  assert.equal(late[5].monthName, 'Februari');
  assert.equal(late[5].year, 2025);
});

test('layar Keuangan menampilkan ringkasan, grafik batang, dan rincian kategori', () => {
  const st = createInitialState();
  st.day = 62; // Maret 2024, hari ke-2 (hari pertama Maret = hari ke-61)
  st.money = 2_500_000;
  st.bankHistory = [
    tx('a', 40, 1_000_000, 'sewa'),
    tx('b', 45, 300_000, 'usaha'),
    tx('c', 61, -200_000, 'perbaikan'),
    tx('d', 62, 1_200_000, 'sewa'),
  ];
  const html = renderFinanceTab(st);
  assert.match(html, /Arus Kas Maret 2024/);
  assert.match(html, /Hari ke-2 dari 30/);
  assert.match(html, /Grafik Arus Kas/);
  assert.match(html, /Rincian Maret 2024/);
  assert.ok(html.includes('Rp 2.500.000'));
  assert.ok(html.includes('+Rp 1.200.000'));
  assert.ok(html.includes('−Rp 200.000'));
  assert.ok(html.includes('+Rp 1.000.000'));
  assert.equal((html.match(/class="fin-chart-col/g) ?? []).length, 3);
  assert.match(html, /class="fin-chart-col current"/);
  assert.ok(html.includes('Sewa Kos'));
  assert.ok(html.includes('Perbaikan'));
  assert.ok(!html.includes('Belum ada transaksi bulan ini.'));
});

test('layar Keuangan menampilkan keadaan kosong saat belum ada transaksi bulan ini', () => {
  const st = createInitialState();
  st.day = 5;
  st.money = 500_000;
  st.bankHistory = [];
  const html = renderFinanceTab(st);
  assert.match(html, /Arus Kas Januari 2024/);
  assert.ok(html.includes('Belum ada transaksi bulan ini.'));
  assert.ok(!html.includes('fin-cat-row'));
  // Batang grafik tetap kosong (0%) saat belum ada pemasukan/pengeluaran.
  assert.ok(html.includes('class="fin-bar in" style="height:0%"'));
  assert.ok(html.includes('class="fin-bar out" style="height:0%"'));
});
