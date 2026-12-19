import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { WhatsAppMessage } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  clearPhoneBadge,
  computePhoneBadgeCount,
  pushPhoneBadge,
  syncPhoneBadgeSeen,
} from '../src/game/core/phoneBadge.ts';

function wa(id: string, read: boolean): WhatsAppMessage {
  return {
    id,
    roomIndex: 0,
    roomId: 101,
    senderName: 'Budi',
    senderRole: 'Anak Kos',
    avatarUrl: '',
    day: 1,
    timeLabel: '08.00',
    text: 'Halo Juragan',
    read,
  };
}

test('notifikasi penyewa baru, tagihan jatuh tempo, dan keluhan menambah badge', () => {
  const st = createInitialState();
  assert.equal(computePhoneBadgeCount(st), 0);

  pushPhoneBadge(st, 'tenant');
  assert.equal(computePhoneBadgeCount(st), 1);

  pushPhoneBadge(st, 'due');
  pushPhoneBadge(st, 'due');
  pushPhoneBadge(st, 'complaint');
  assert.equal(computePhoneBadgeCount(st), 4);

  for (let i = 0; i < 150; i++) pushPhoneBadge(st, 'complaint');
  assert.equal(computePhoneBadgeCount(st), 99);
});

test('badge hilang begitu HP dibuka, lalu muncul lagi untuk notifikasi baru', () => {
  const st = createInitialState();
  pushPhoneBadge(st, 'tenant');
  pushPhoneBadge(st, 'complaint');
  assert.equal(computePhoneBadgeCount(st), 2);

  assert.equal(clearPhoneBadge(st), true);
  assert.equal(computePhoneBadgeCount(st), 0);

  // Membuka HP lagi tanpa notifikasi baru tidak mengubah apa pun (aman dari kedip).
  assert.equal(clearPhoneBadge(st), false);
  assert.equal(computePhoneBadgeCount(st), 0);

  pushPhoneBadge(st, 'due');
  assert.equal(computePhoneBadgeCount(st), 1);
});

test('chat WA belum dibaca ikut dihitung, lalu badge hilang setelah HP dibuka', () => {
  const st = createInitialState();
  st.whatsappMessages = [wa('w1', false), wa('w2', false), wa('w3', true)];
  assert.equal(computePhoneBadgeCount(st), 2);

  pushPhoneBadge(st, 'complaint');
  assert.equal(computePhoneBadgeCount(st), 3);

  assert.equal(clearPhoneBadge(st), true);
  assert.equal(computePhoneBadgeCount(st), 0);

  // Chat baru masuk setelah HP dibuka → badge muncul lagi untuk yang baru saja.
  st.whatsappMessages.push(wa('w4', false));
  assert.equal(computePhoneBadgeCount(st), 1);
});

test('baca chat & klaim prestasi menurunkan penanda, notifikasi baru tetap muncul', () => {
  const st = createInitialState();
  st.whatsappMessages = [wa('w1', false), wa('w2', false)];
  clearPhoneBadge(st);
  assert.equal(computePhoneBadgeCount(st), 0);

  // Baca semua chat, lalu chat baru masuk → badge menghitung chat baru itu.
  st.whatsappMessages[0].read = true;
  st.whatsappMessages[1].read = true;
  syncPhoneBadgeSeen(st);
  st.whatsappMessages.push(wa('w3', false));
  assert.equal(computePhoneBadgeCount(st), 1);

  // Prestasi baru siap diklaim ikut menambah badge, lalu hilang setelah HP dibuka.
  st.tenantsServed = 1;
  syncPhoneBadgeSeen(st);
  assert.equal(computePhoneBadgeCount(st), 2);
  clearPhoneBadge(st);
  assert.equal(computePhoneBadgeCount(st), 0);
});

test('save lama tanpa field phoneBadge tetap menghitung chat WA & prestasi', () => {
  const st = createInitialState();
  st.whatsappMessages = [wa('w1', false), wa('w2', true)];
  st.tenantsServed = 1;
  delete st.phoneBadge;
  assert.equal(computePhoneBadgeCount(st), 2);
  // syncPhoneBadgeSeen aman dipanggil walau belum ada notifikasi.
  assert.doesNotThrow(() => syncPhoneBadgeSeen(st));
});
