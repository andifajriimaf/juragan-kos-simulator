import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { renderHomeTab } from '../src/ui/phone/homeTab.ts';
import { renderTasksTab } from '../src/ui/phone/tasksTab.ts';
import { renderQuickActionsCard } from '../src/ui/phone/quickActionsCard.ts';

test('8.01: empat aplikasi harian paling relevan tampil pertama tanpa menghilangkan aplikasi lain', () => {
  const html = renderHomeTab(createInitialState(), { phoneTheme: 'daylight', showPhoneGuide: false });
  const ids = [...html.matchAll(/class="phone-app-icon[^"]*" data-app="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids.slice(0, 4), ['wa', 'billing', 'rooms', 'tugas']);
  const expected = ['wa', 'billing', 'rooms', 'tugas', 'bank', 'laporan', 'calendar', 'peta',
    'shop', 'renovasi', 'staf', 'usaha', 'rival', 'cuaca', 'panduan', 'notices'];
  assert.deepEqual(ids.sort(), expected.sort());
});

test('8.04: agenda menampilkan progres cerita dan kelompok yang bisa dilipat tanpa kehilangan isi', () => {
  const html = renderTasksTab(createInitialState());
  assert.match(html, /data-phone-section="story"><summary>Cerita utama · Bab \d+ · \d+\/\d+/);
  assert.match(html, /data-phone-section="weekly"/);
  assert.match(html, /data-phone-section="album"[^>]*>.*Album & koleksi/s);
  assert.match(html, /data-phone-section="guidance"/);
  assert.match(html, /data-community-order/);
});

test('8.06: aksi cepat yang tidak terjangkau menyebut alasan di layar, bukan hanya tooltip', () => {
  const st = createInitialState();
  st.money = 0;
  st.sideBusiness = 'laundry';
  st.risk = { ...(st.risk ?? { loanBalance: 0 }), laundrySupplies: 0 };
  const html = renderQuickActionsCard(st);
  assert.match(html, /data-quick-action="buy_supplies"[^>]*disabled>/);
  assert.match(html, /class="phone-quick-act-reason">Saldo kurang/);
});
