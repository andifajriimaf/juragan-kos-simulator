import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  countRoomsByStatus,
  getActiveRoomFilter,
  isRoomStatusFilter,
  renderRoomStatusFilterHtml,
  roomMatchesStatusFilter,
  setActiveRoomFilter,
} from '../src/ui/modals/roomsModal.ts';

function setTenant(st: GameState, idx: number, rentStatus: 'paid' | 'due' | 'late'): void {
  st.rooms[idx].tenant = {
    name: `Penghuni ${idx + 1}`,
    rentStatus,
  } as unknown as NonNullable<GameState['rooms'][number]['tenant']>;
}

test('chip filter menghitung kamar Semua, Terisi, Kosong, dan Jatuh Tempo', () => {
  const st = createInitialState();
  const emptyCounts = countRoomsByStatus(st.rooms);
  assert.deepEqual(emptyCounts, { all: st.rooms.length, occupied: 0, empty: st.rooms.length, due: 0 });

  setTenant(st, 0, 'paid');
  setTenant(st, 1, 'due');
  setTenant(st, 2, 'late');
  assert.deepEqual(countRoomsByStatus(st.rooms), { all: 3, occupied: 3, empty: 0, due: 2 });
});

test('filter memilih kamar yang sesuai status penghuni & sewa', () => {
  const st = createInitialState();
  setTenant(st, 0, 'paid');
  setTenant(st, 1, 'due');
  setTenant(st, 2, 'late');

  assert.equal(st.rooms.every((r) => roomMatchesStatusFilter(r, 'all')), true);
  assert.equal(st.rooms.filter((r) => roomMatchesStatusFilter(r, 'occupied')).length, 3);
  assert.equal(st.rooms.filter((r) => roomMatchesStatusFilter(r, 'empty')).length, 0);
  assert.equal(st.rooms.filter((r) => roomMatchesStatusFilter(r, 'due')).length, 2);

  st.rooms[2].tenant = null;
  assert.equal(roomMatchesStatusFilter(st.rooms[2], 'empty'), true);
  assert.equal(roomMatchesStatusFilter(st.rooms[2], 'occupied'), false);
  assert.equal(roomMatchesStatusFilter(st.rooms[2], 'due'), false);
});

test('baris chip menyorot filter aktif dan menampilkan jumlah kamar', () => {
  const st = createInitialState();
  setTenant(st, 0, 'due');
  const counts = countRoomsByStatus(st.rooms);
  const html = renderRoomStatusFilterHtml(counts, 'due');

  assert.match(html, /role="group" aria-label="Filter status kamar"/);
  assert.match(html, /data-room-filter="all"/);
  assert.match(html, /data-room-filter="occupied"/);
  assert.match(html, /data-room-filter="empty"/);
  assert.match(html, /data-room-filter="due"/);
  assert.match(html, /class="room-filter-chip active" data-room-filter="due" aria-pressed="true"/);
  assert.match(html, /class="room-filter-chip" data-room-filter="all" aria-pressed="false"/);
  assert.equal(isRoomStatusFilter('due'), true);
  assert.equal(isRoomStatusFilter('unknown'), false);
});

test('pilihan filter terakhir diingat selama sesi', () => {
  assert.equal(getActiveRoomFilter(), 'all');
  setActiveRoomFilter('occupied');
  assert.equal(getActiveRoomFilter(), 'occupied');
  setActiveRoomFilter('all');
});
