import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { renderRoomsTab } from '../src/ui/phone/roomsTab.ts';
import { setActiveRoomFilter } from '../src/ui/modals/roomsModal.ts';

test('aplikasi Kamar Kos tampil di layar HP seperti aplikasi lain', () => {
  const st = createInitialState();
  st.rooms[0].tenant = {
    name: 'Sari',
    rentStatus: 'paid',
  } as unknown as NonNullable<(typeof st.rooms)[number]['tenant']>;

  const html = renderRoomsTab(st);
  assert.match(html, /class="phone-app-header rooms-header"/);
  assert.match(html, /Kamar Kos/);
  assert.match(html, /class="phone-scroll-body phone-clean-body phone-rooms-body"/);
  assert.match(html, /data-room-filter="all"/);
  assert.match(html, /id="room-card-101"/);
  assert.match(html, /id="btn-rent-up"/);
  assert.match(html, /Terisi: Sari/);

  // Fokus kamar dari Peta Kos menyorot kartu kamar yang dituju di layar HP.
  const focused = renderRoomsTab(st, 102);
  assert.match(focused, /id="room-card-102"/);
  assert.match(focused, /room-card-focus/);

  // Filter status tetap bekerja di dalam layar HP.
  setActiveRoomFilter('due');
  const due = renderRoomsTab(st);
  assert.match(due, /Belum ada kamar untuk filter ini/);
  setActiveRoomFilter('all');
});
