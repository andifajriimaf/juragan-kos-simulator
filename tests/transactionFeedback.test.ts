import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  classifyTransactionFeedback,
  formatTransactionAmount,
  transactionIconFor,
} from '../src/ui/hud/transactionFeedback.ts';
import { renderBankTab } from '../src/ui/phone/bankTab.ts';

test('6.1.5: feedback pemasukan memakai ikon kategori & format +Rp yang benar', () => {
  const sewa = classifyTransactionFeedback('Sewa Kamar 101 (Budi)', 600_000, 'sewa');
  assert.ok(sewa);
  assert.equal(sewa.flow, 'income');
  assert.equal(sewa.icon, '🏠');
  assert.equal(sewa.amountText, '+Rp 600.000');
  assert.equal(sewa.text, '🏠 +Rp 600.000');
  assert.equal(sewa.tone, 'money');
  assert.equal(sewa.cssClass, 'float-pop cash');
  assert.equal(sewa.label, 'Sewa masuk');

  const laundry = classifyTransactionFeedback('Cucian Laundry', 45_000, 'usaha');
  assert.ok(laundry);
  assert.equal(laundry.flow, 'income');
  assert.equal(laundry.icon, '🧺');
  assert.equal(laundry.text, '🧺 +Rp 45.000');

  const usaha = classifyTransactionFeedback('Kios Galon', 30_000, 'usaha');
  assert.ok(usaha);
  assert.equal(usaha.icon, '🏪');
  assert.equal(usaha.label, 'Usaha masuk');
});

test('6.1.5: pengeluaran memakai format −Rp, ikon kategori, & tone expense', () => {
  const belanja = classifyTransactionFeedback('Beli stok deterjen', -150_000, 'belanja');
  assert.ok(belanja);
  assert.equal(belanja.flow, 'expense');
  assert.equal(belanja.icon, '🛒');
  assert.equal(belanja.amountText, '−Rp 150.000');
  assert.equal(belanja.text, '🛒 −Rp 150.000');
  assert.equal(belanja.tone, 'item');
  assert.equal(belanja.cssClass, 'float-pop expense');
  assert.equal(belanja.label, 'Bayar belanja');

  const perbaikan = classifyTransactionFeedback('Perbaikan Kamar 101', -50_000, 'perbaikan');
  assert.ok(perbaikan);
  assert.equal(perbaikan.icon, '🔧');
  assert.equal(perbaikan.label, 'Bayar perbaikan');

  const bank = classifyTransactionFeedback('Cicilan Pinjaman Bank', -200_000, 'lainnya');
  assert.ok(bank);
  assert.equal(bank.icon, '🏦');
  assert.equal(bank.label, 'Bayar bank');

  assert.equal(formatTransactionAmount(-1_250_000), '−Rp 1.250.000');
  assert.equal(formatTransactionAmount(75_000), '+Rp 75.000');
});

test('6.1.5: hadiah/ bonus punya ikon hadiah sendiri & tone harvest', () => {
  const goal = classifyTransactionFeedback('Hadiah Target Mingguan #3', 500_000, 'lainnya');
  assert.ok(goal);
  assert.equal(goal.flow, 'reward');
  assert.equal(goal.icon, '🏆');
  assert.equal(goal.tone, 'harvest');
  assert.equal(goal.label, 'Hadiah');
  assert.equal(goal.text, '🏆 +Rp 500.000');

  const bonus = classifyTransactionFeedback('Bonus Kebersihan Pagi', 2_500, 'lainnya');
  assert.ok(bonus);
  assert.equal(bonus.flow, 'reward');
  assert.equal(bonus.icon, '🎁');
  assert.equal(bonus.text, '🎁 +Rp 2.500');

  // Nominal nol / tidak valid tidak membuat feedback.
  assert.equal(classifyTransactionFeedback('Nol', 0, 'lainnya'), null);
  assert.equal(classifyTransactionFeedback('NaN', Number.NaN, 'lainnya'), null);
});

test('6.1.5: ikon kategori konsisten di baris m-Banking & teks melayang terpasang di main', () => {
  assert.deepEqual(transactionIconFor('sewa'), { icon: '🏠', label: 'Sewa' });
  assert.deepEqual(transactionIconFor('perbaikan'), { icon: '🔧', label: 'Perbaikan' });
  assert.deepEqual(transactionIconFor('belanja'), { icon: '🛒', label: 'Belanja' });
  assert.deepEqual(transactionIconFor('usaha', 'Cucian Laundry'), { icon: '🧺', label: 'Laundry' });
  assert.deepEqual(transactionIconFor('lainnya', 'Isi Ulang Galon'), { icon: '🏪', label: 'Kios' });
  assert.deepEqual(transactionIconFor('lainnya', 'Bunga Bank'), { icon: '🏦', label: 'Bank' });
  assert.deepEqual(transactionIconFor('lainnya', 'Sesuatu lain'), { icon: '💰', label: 'Lainnya' });

  const st = createInitialState();
  st.day = 3;
  st.bankHistory = [
    { id: 'tx_1', day: 3, title: 'Sewa Kamar 101', amount: 600_000, category: 'sewa' },
    { id: 'tx_2', day: 3, title: 'Beli stok deterjen', amount: -150_000, category: 'belanja' },
  ];
  const html = renderBankTab(st, { bankTab: 'mutasi', showInstallmentForm: false });
  assert.match(html, /🏠 Sewa Kamar 101/);
  assert.match(html, /🛒 Beli stok deterjen/);

  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
  assert.ok(mainSrc.includes('classifyTransactionFeedback(title, amount, category)'));
  assert.ok(mainSrc.includes("feedback.flow === 'expense' ? 'expense' : 'cash'"));
  assert.ok(mainSrc.includes("'cash' | 'rating' | 'energy' | 'expense'"));

  const css = readFileSync(resolve('src/style.css'), 'utf8');
  assert.ok(css.includes('.float-pop.expense {'));
});
