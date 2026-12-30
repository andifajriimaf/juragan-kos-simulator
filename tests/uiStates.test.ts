import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  UI_STATE_META,
  renderPhoneErrorState,
  renderUiState,
} from '../src/ui/uiStates.ts';
import { renderNotices } from '../src/ui/phone/hubViews.ts';
import { renderBillingTab } from '../src/ui/phone/billingTab.ts';
import { renderReportTab } from '../src/ui/phone/reportTab.ts';
import { renderFinanceTab } from '../src/ui/phone/financeTab.ts';
import { renderBankTab } from '../src/ui/phone/bankTab.ts';
import { renderWhatsAppTab } from '../src/ui/phone/whatsAppTab.ts';
import { renderRoomsTab } from '../src/ui/phone/roomsTab.ts';
import { setActiveRoomFilter } from '../src/ui/modals/roomsModal.ts';

test('6.1.6: renderUiState menampilkan loading/empty/error dengan peran aksesibilitas benar', () => {
  const empty = renderUiState('empty', 'Belum ada <kamar>', {
    hint: 'Coba <lagi> & cek.',
    extraClass: 'phone-empty',
  });
  assert.ok(empty.includes('class="ui-state ui-state-empty phone-empty"'));
  assert.ok(empty.includes('role="status"'));
  assert.ok(empty.includes('aria-live="polite"'));
  assert.ok(empty.includes('Belum ada &lt;kamar&gt;'));
  assert.ok(empty.includes('Coba &lt;lagi&gt; &amp; cek.'));
  assert.equal(empty.includes('<kamar>'), false, 'judul & petunjuk harus di-escape');

  const loading = renderUiState('loading', 'Memuat karakter...', { hint: 'Menyiapkan pratinjau' });
  assert.ok(loading.includes('ui-state-loading'));
  assert.ok(loading.includes(UI_STATE_META.loading.icon));
  assert.ok(loading.includes('role="status"'));
  assert.equal(loading.includes('ui-state-hint'), true);

  const error = renderUiState('error', 'Gagal memuat', { actionHtml: '<button>Coba lagi</button>' });
  assert.ok(error.includes('ui-state-error'));
  assert.ok(error.includes('role="alert"'));
  assert.ok(error.includes('aria-live="assertive"'));
  assert.ok(error.includes('<button>Coba lagi</button>'));

  // Ikon kustom & tanpa petunjuk tetap aman.
  const custom = renderUiState('empty', 'Kosong', { icon: '🔎' });
  assert.ok(custom.includes('🔎'));
  assert.equal(custom.includes('ui-state-hint'), false);
  assert.equal(custom.includes('NaN'), false);
});

test('6.1.6: layar HP memakai state empty yang konsisten & pesan lama tetap terbaca', () => {
  const st = createInitialState();
  st.day = 5;
  st.money = 500_000;
  st.bankHistory = [];

  const billing = renderBillingTab(st, 'A');
  assert.ok(billing.includes('ui-state-empty'));
  assert.match(billing, /Belum ada anak kos yang menempati kamar\./);

  const report = renderReportTab(st, { weekOffset: 0, selectedDay: null });
  assert.ok(report.includes('ui-state-empty'));
  assert.match(report, /Belum ada data laporan minggu ini\./);

  const finance = renderFinanceTab(st);
  assert.ok(finance.includes('ui-state-empty'));
  assert.match(finance, /Belum ada transaksi bulan ini\./);

  const bank = renderBankTab(st, { bankTab: 'mutasi', showInstallmentForm: false });
  assert.ok(bank.includes('ui-state-empty'));
  assert.match(bank, /Belum ada mutasi transaksi rekening\./);

  const wa = renderWhatsAppTab(st, { activeWaMsgId: null, showWaGuide: false, waFilter: 'all' });
  assert.ok(wa.html.includes('ui-state-empty'));
  assert.match(wa.html, /Belum ada pesan WhatsApp\./);

  const notices = renderNotices([]);
  assert.ok(notices.includes('ui-state-empty'));
  assert.match(notices, /Belum ada kabar/);

  setActiveRoomFilter('due');
  const rooms = renderRoomsTab(st);
  assert.ok(rooms.includes('ui-state-empty'));
  assert.match(rooms, /Belum ada kamar untuk filter ini\./);
  setActiveRoomFilter('all');
});

test('6.1.6: notifikasi HP memakai ikon & label tingkat yang konsisten + aman dari HTML liar', () => {
  const html = renderNotices([
    { level: 'kritis', message: '<b>Rusak</b> parah' },
    { level: 'peringatan', message: 'Kipas Kamar 102 tinggal 35% — servis preventif' },
    { level: 'info', message: 'Info ringan' },
  ]);
  assert.match(html, /data-notice-level="kritis"/);
  assert.match(html, /notif-kritis/);
  assert.match(html, /⛔/);
  assert.match(html, /Kritis/);
  assert.match(html, /&lt;b&gt;Rusak&lt;\/b&gt; parah/);
  assert.match(html, /data-map-room="102"/);
  assert.match(html, /Buka Kamar Kos/);
  assert.equal(html.includes('<b>Rusak</b>'), false, 'pesan tidak boleh disisipkan mentah');
  // Info tetap tanpa tombol aksi (perilaku lama).
  const infoOnly = renderNotices([{ level: 'info', message: 'Info ringan' }]);
  assert.equal(infoOnly.includes('phone-notice-action'), false);
});

test('6.1.6: loading di picker karakter & error state di layar HP terpasang', () => {
  const creatorSrc = readFileSync(resolve('src/ui/CharacterCreator.ts'), 'utf8');
  assert.ok(creatorSrc.includes("renderUiState('loading', 'Memuat karakter...'"));
  assert.ok(creatorSrc.includes("extraClass: 'picker-loading'"));

  const phoneSrc = readFileSync(resolve('src/ui/phone/JuraganPhoneUI.ts'), 'utf8');
  assert.ok(phoneSrc.includes('renderPhoneErrorState()'));
  assert.ok(phoneSrc.includes('try {'));
  assert.ok(phoneSrc.includes('} catch {'));

  const err = renderPhoneErrorState();
  assert.ok(err.includes('ui-state-error'));
  assert.ok(err.includes('Layar HP gagal dimuat'));
  assert.ok(err.includes('role="alert"'));
});

test('Notifikasi memisahkan pemasukan dan pengeluaran serta mengamankan teks transaksi', () => {
  const html = renderNotices([], { rooms: [], bankHistory: [
    { id: '1', day: 1, title: 'Sewa', amount: 300000, category: 'sewa' },
    { id: '2', day: 2, title: '<kipas>', amount: -50000, category: 'belanja' },
  ] });
  assert.match(html, /Keluhan penghuni \(0\)/);
  assert.match(html, /Pengeluaran −Rp/);
  assert.match(html, /Pemasukan \+Rp/);
  assert.ok(html.indexOf('Pengeluaran') < html.indexOf('Pemasukan +'));
  assert.ok(html.includes('&lt;kipas&gt;'));
});
