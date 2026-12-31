import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createInitialState } from '../src/game/save/saveState.ts';
import { togglePin } from '../src/game/core/questAgenda.ts';
import { renderTasksTab } from '../src/ui/phone/tasksTab.ts';
import { renderCalendarTab } from '../src/ui/phone/calendarTab.ts';
import { renderBankTab } from '../src/ui/phone/bankTab.ts';

test('Tugas Harian memakai tanggal game dan menampilkan pin tanpa menambah progres', () => {
  const st = createInitialState('normal');
  st.day = 44;
  togglePin(st, 'water');
  const html = renderTasksTab(st);
  assert.match(html, /Minggu, 14 Februari/);
  assert.match(html, /0 dari 3 selesai/);
  assert.match(html, /data-pin-task="water"[^>]*aria-pressed="true"/);
  assert.match(html, /Dilacak/);
  st.day++;
  assert.doesNotMatch(renderTasksTab(st), /data-pinned="true"/);
});

test('Kalender membedakan tanggal pilihan dan hari ini saat berganti tahun', () => {
  const st = createInitialState('normal');
  st.day = 361;
  const { html } = renderCalendarTab(st, 15);
  assert.match(html, /Januari 2025/);
  const days = Array.from(html.matchAll(/class="cal-cell-day" aria-hidden="true">([^<]+)/g), m => m[1]);
  assert.equal(days.length, 30);
  assert.deepEqual(days.slice(0, 7), ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']);
  assert.match(html, /aria-pressed="true" data-cal-date="15"/);
  assert.match(html, /data-cal-date="1"[^>]*aria-current="date"/);
  assert.match(html, /Kembali ke hari ini/);
  assert.match(html, /Inspeksi Pak RT Hendra/);
});

test('Ringkasan Bank menjaga total historis dan Mutasi menampilkan tanggal transaksi yang aman', () => {
  const st = createInitialState('normal');
  st.day = 31;
  st.totalSpent = 500000;
  st.bankHistory = [{ id: 'a', day: 30, title: 'Beli <kipas>', category: 'belanja', amount: -100000 }];
  const summary = renderBankTab(st, { bankTab: 'ringkasan', showInstallmentForm: false });
  assert.match(summary, /Rp 500\.000/);
  assert.match(summary, /1 transaksi/);
  assert.doesNotMatch(summary, /data-tx-amount/);
  const history = renderBankTab(st, { bankTab: 'mutasi', showInstallmentForm: false });
  assert.match(history, /30 Januari/);
  assert.match(history, /data-flow="out" data-cat="belanja" data-age="1"/);
  assert.match(history, /Beli &lt;kipas&gt;/);
  assert.doesNotMatch(history, /<kipas>|data-invest-goal/);
});
