import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  WA_GROUP_THREAD_KEY,
  isWaGroupActive,
  renderWhatsAppTab,
} from '../src/ui/phone/whatsAppTab.ts';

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

test('sebelum punya dua blok, chat WA tetap terpisah per penghuni', () => {
  const st = makeState(false);
  assert.equal(isWaGroupActive(st), false);
  const view = renderWhatsAppTab(st, { activeWaMsgId: null, showWaGuide: false });
  assert.equal((view.html.match(/class="wa-list-item/g) ?? []).length, 2);
  assert.ok(!view.html.includes(WA_GROUP_THREAD_KEY));
});

test('kos dua blok menggabungkan chat penghuni jadi satu Grup Penghuni Kos', () => {
  const st = makeState(true);
  assert.equal(isWaGroupActive(st), true);
  const view = renderWhatsAppTab(st, { activeWaMsgId: null, showWaGuide: false });
  assert.equal((view.html.match(/class="wa-list-item/g) ?? []).length, 1);
  assert.ok(view.html.includes(`data-mid="${WA_GROUP_THREAD_KEY}"`));
  assert.match(view.html, /Grup Penghuni Kos/);
  assert.match(view.html, /Sari: Juragan, lampu kamar mati\./);

  const thread = renderWhatsAppTab(st, { activeWaMsgId: WA_GROUP_THREAD_KEY, showWaGuide: false });
  assert.match(thread.html, /Grup Penghuni Kos/);
  assert.match(thread.html, /2 penghuni/);
  assert.ok(thread.html.includes('Juragan, AC kamar saya kurang dingin nih.'));
  assert.ok(thread.html.includes('Juragan, lampu kamar mati.'));
  assert.match(thread.html, /wa-bubble-sender">Budi · K\.101/);
  assert.match(thread.html, /wa-bubble-sender">Sari · K\.102/);
});

test('pesan pengumuman/sistem tetap punya ruang sendiri di luar grup', () => {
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
  assert.equal((view.html.match(/class="wa-list-item/g) ?? []).length, 2);
  assert.match(view.html, /Kang Ujang \(Kmr 101\)/);
});
