import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { getWhatsAppThreadKey, markWhatsAppThreadRead, renderWhatsAppTab } from '../src/ui/phone/whatsAppTab.ts';

function makeState(twoBlocks: boolean): GameState {
  const st = createInitialState();
  st.upgrades.lahan_baru = twoBlocks;
  st.rooms[0].tenant = { name: 'Budi', archetypeLabel: 'Anak Kos' } as unknown as NonNullable<
    GameState['rooms'][number]['tenant']
  >;
  st.rooms[1].tenant = { name: 'Sari', archetypeLabel: 'Anak Kos' } as unknown as NonNullable<
    GameState['rooms'][number]['tenant']
  >;
  st.whatsappMessages = [
    {
      id: 'm1',
      roomIndex: 0,
      roomId: 101,
      senderName: 'Budi',
      senderRole: 'Anak Kos',
      avatarUrl: '',
      day: 4,
      timeLabel: '09.00',
      text: 'Juragan, AC kamar saya kurang dingin nih.',
      read: false,
    },
    {
      id: 'm2',
      roomIndex: 1,
      roomId: 102,
      senderName: 'Sari',
      senderRole: 'Anak Kos',
      avatarUrl: '',
      day: 4,
      timeLabel: '09.10',
      text: 'Juragan, lampu kamar mati.',
      read: false,
    },
  ];
  return st;
}

test('sebelum punya dua blok, chat WA terpisah per penghuni', () => {
  const st = makeState(false);
  const view = renderWhatsAppTab(st, { activeWaMsgId: null, showWaGuide: false });
  assert.equal((view.html.match(/class="wa-list-item/g) ?? []).length, 2);
});

test('kos dua blok tetap memisahkan chat per penghuni (tanpa grup WA)', () => {
  const st = makeState(true);
  const view = renderWhatsAppTab(st, { activeWaMsgId: null, showWaGuide: false });
  assert.equal((view.html.match(/class="wa-list-item/g) ?? []).length, 2);
  assert.match(view.html, /Budi \(Kmr 101\)/);
  assert.match(view.html, /Sari \(Kmr 102\)/);
  assert.ok(!view.html.includes('Grup Penghuni Kos'));

  const budiKey = getWhatsAppThreadKey({ senderName: 'Budi', roomId: 101 });
  const thread = renderWhatsAppTab(st, { activeWaMsgId: budiKey, showWaGuide: false });
  assert.ok(thread.html.includes('Juragan, AC kamar saya kurang dingin nih.'));
  assert.ok(!thread.html.includes('Juragan, lampu kamar mati.'));
  assert.ok(!thread.html.includes('wa-bubble-sender'));
});

test('pesan pengumuman/sistem tetap punya ruang sendiri', () => {
  const st = makeState(true);
  st.whatsappMessages!.push({
    id: 'm3',
    roomIndex: 0,
    roomId: 101,
    senderName: 'Kang Ujang',
    senderRole: 'Penjaga & Kebersihan Kos',
    avatarUrl: '',
    day: 4,
    timeLabel: '18.00',
    text: 'Juragan, jaga gerbang malam sudah selesai.',
    read: true,
  });
  const view = renderWhatsAppTab(st, { activeWaMsgId: null, showWaGuide: false });
  assert.equal((view.html.match(/class="wa-list-item/g) ?? []).length, 3);
  assert.match(view.html, /Kang Ujang \(Kmr 101\)/);
});

test('kartu Titipan Aktif di WA hanya muncul untuk titipan yang berasal dari WA', () => {
  const st = makeState(false);
  const budiKey = getWhatsAppThreadKey({ senderName: 'Budi', roomId: 101 });
  const order: NonNullable<GameState['buDewiOrder']> = {
    roomIndex: 0,
    tenantName: 'Budi',
    itemLabel: 'Pecel Lele',
    cost: 20_000,
    tip: 4_500,
    paidUpfront: true,
    status: 'accepted',
    viaWa: false,
    pickedUp: false,
    day: st.day,
  };
  st.buDewiOrder = order;

  const directView = renderWhatsAppTab(st, { activeWaMsgId: budiKey, showWaGuide: false });
  assert.ok(!directView.html.includes('Titipan Aktif'));
  assert.ok(!directView.html.includes('budewi-cancel'));

  order.viaWa = true;
  const waView = renderWhatsAppTab(st, { activeWaMsgId: budiKey, showWaGuide: false });
  assert.ok(waView.html.includes('Titipan Aktif'));
  assert.ok(waView.html.includes('budewi-cancel'));
});

test('baca WA per pengirim, termasuk keluhan yang dipulihkan tanpa mengulang pesan', () => {
  const st = makeState(false);
  const budi = st.rooms[0].tenant;
  assert.ok(budi && st.whatsappMessages);
  budi.complaint = { id: 'c1', kind: 'ac', message: 'Minta AC', resolved: false, rewardMoney: 0 };
  st.whatsappMessages.push({ ...st.whatsappMessages[0], id: 'rt', senderName: 'Pak RT Hendra' });
  assert.equal(markWhatsAppThreadRead(st, 'Pak RT Hendra::101'), null);
  assert.equal(st.whatsappMessages[0].read, false);
  assert.deepEqual(markWhatsAppThreadRead(st, 'Budi::101'), { roomId: 101, hasUnreadWa: true });
  assert.equal(st.whatsappMessages[1].read, false);
  assert.equal(st.whatsappMessages.find(m => m.complaintId === 'c1')?.read, true);
  markWhatsAppThreadRead(st, 'Budi::101');
  assert.equal(st.whatsappMessages.length, 4);
  assert.deepEqual(markWhatsAppThreadRead(st, 'Sari::102'), { roomId: 102, hasUnreadWa: false });
});
