import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { bankTitleMentionsRoom, getRoomRentPayments } from '../src/game/core/roomPaymentHistory.ts';
import {
  formatPaymentDate,
  renderRoomPaymentHistoryHtml,
  ROOM_PAYMENT_HISTORY_LIMIT,
} from '../src/ui/modals/tenant/paymentHistory.ts';

function withHistory(
  entries: { id: string; day: number; title: string; amount: number; category: 'sewa' | 'belanja' | 'lainnya' }[]
): GameState {
  const st = createInitialState();
  st.bankHistory = entries.map((e) => ({ ...e }));
  return st;
}

test('pencocokan judul mutasi ke kamar memakai batas nomor kamar', () => {
  assert.equal(bankTitleMentionsRoom('Sewa bulanan Kamar 101 (Budi)', 101), true);
  assert.equal(bankTitleMentionsRoom('Cat Dinding (K.101)', 101), true);
  assert.equal(bankTitleMentionsRoom('Sewa bulanan Kamar 102 (Sari)', 101), false);
  assert.equal(bankTitleMentionsRoom('Kamar 1101', 101), false);
  assert.equal(bankTitleMentionsRoom('Kamar 1010', 101), false);
  assert.equal(bankTitleMentionsRoom('', 101), false);
});

test('riwayat bayar sewa kamar mengambil transaksi sewa masuk terbaru yang menyebut kamar ini', () => {
  const st = withHistory([
    { id: 'a', day: 2, title: 'Sewa bulanan Kamar 101 (Budi)', amount: 500_000, category: 'sewa' },
    { id: 'b', day: 3, title: 'Cat Dinding (K.101)', amount: -50_000, category: 'belanja' },
    { id: 'c', day: 4, title: 'Sewa bulanan Kamar 102 (Sari)', amount: 600_000, category: 'sewa' },
    { id: 'd', day: 6, title: 'Pelunasan Sewa Kamar 101 (Budi)', amount: 500_000, category: 'sewa' },
    { id: 'e', day: 8, title: 'Pengembalian Deposit/Sewa Kamar 101 (Budi)', amount: -100_000, category: 'lainnya' },
    { id: 'f', day: 9, title: 'Tagih Paksa Kamar 101 (Budi)', amount: 500_000, category: 'sewa' },
    { id: 'g', day: 10, title: 'Sewa Harian Darurat Kamar 101', amount: 100_000, category: 'sewa' },
  ]);

  const latest = getRoomRentPayments(st, 101, 3);
  assert.deepEqual(
    latest.map((r) => r.id),
    ['g', 'f', 'd']
  );
  assert.equal(latest[0].day, 10);
  assert.equal(latest[0].amount, 100_000);

  const all = getRoomRentPayments(st, 101, 10);
  assert.deepEqual(
    all.map((r) => r.id),
    ['g', 'f', 'd', 'a']
  );
  assert.deepEqual(getRoomRentPayments(st, 203), []);
  assert.deepEqual(getRoomRentPayments(st, 101, 0), []);
});

test('ringkasan riwayat bayar menampilkan tanggal, nominal, tanda lunas, dan pesan kosong', () => {
  const empty = renderRoomPaymentHistoryHtml(createInitialState(), 101);
  assert.match(empty, /Belum ada pembayaran sewa untuk kamar ini\./);
  assert.ok(!empty.includes('rpg-pay-row'));

  const st = withHistory([
    { id: 'a', day: 2, title: 'Sewa bulanan Kamar 101 (Budi)', amount: 500_000, category: 'sewa' },
    { id: 'b', day: 6, title: 'Sewa bulanan Kamar 101 (Budi)', amount: 550_000, category: 'sewa' },
    { id: 'c', day: 9, title: 'Tagih Paksa Kamar 101 (Budi)', amount: 500_000, category: 'sewa' },
    { id: 'd', day: 11, title: 'Sewa bulanan Kamar 101 (Budi)', amount: 500_000, category: 'sewa' },
  ]);
  const html = renderRoomPaymentHistoryHtml(st, 101);
  assert.match(html, /Riwayat Bayar Sewa/);
  assert.equal((html.match(/class="rpg-pay-row"/g) || []).length, ROOM_PAYMENT_HISTORY_LIMIT);
  assert.match(html, /Tgl 11 Jan/);
  assert.match(html, /Tgl 9 Jan/);
  assert.match(html, /Tgl 6 Jan/);
  assert.match(html, /\+Rp 500\.000/);
  assert.match(html, /✓ Lunas/);
  // Transaksi lama di luar batas tidak ikut ditampilkan.
  assert.doesNotMatch(html, /Tgl 2 Jan/);
  assert.equal(formatPaymentDate(5), 'Tgl 5 Jan');
});
