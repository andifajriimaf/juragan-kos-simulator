import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { renderBillingTab } from '../src/ui/phone/billingTab.ts';

function setTenant(
  st: GameState,
  idx: number,
  name: string,
  rentStatus: 'paid' | 'due' | 'late',
  nextBillDay: number
): void {
  st.rooms[idx].tenant = {
    name,
    rentStatus,
    agreedRent: 500_000,
    nextBillDay,
    missedPayments: 1,
    lastScheduleReminderBillDay: -1,
    furniture: {},
  } as unknown as NonNullable<GameState['rooms'][number]['tenant']>;
}

test('layar Tagihan ringkas menampilkan nama penyewa utuh & tombol pengingat', () => {
  const st = createInitialState();
  st.day = 5;
  setTenant(st, 0, 'Budi Santoso', 'due', 6);
  const html = renderBillingTab(st, 'A');
  assert.match(html, /<div class="wa-chat-name">Tagihan<\/div>/);
  assert.match(html, /Potensi sewa 10 hari/);
  assert.match(html, /Kamar 101 · Budi Santoso/);
  assert.match(html, /Rp 500\.000\/10 hr/);
  assert.match(html, /Jatuh Tempo/);
  assert.match(html, /data-remind="0"/);
  assert.match(html, /💳 Tagih Sewa/);
});

test('layar Tagihan kosong menampilkan pesan ringkas tanpa kartu', () => {
  const st = createInitialState();
  const html = renderBillingTab(st, 'A');
  assert.match(html, /Tagihan/);
  assert.match(html, /Belum ada anak kos yang menempati kamar\./);
  assert.ok(!html.includes('bill-card late'));
  assert.ok(!html.includes('bill-card due'));
});
