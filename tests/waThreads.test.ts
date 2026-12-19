import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { getWhatsAppThreadKey, renderWhatsAppTab } from '../src/ui/phone/whatsAppTab.ts';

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
