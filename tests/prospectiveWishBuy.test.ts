import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { openProspectiveModal, type ProspectiveModalHost } from '../src/ui/modals/prospectiveModal.ts';
import { renderShopTab } from '../src/ui/phone/shopTab.ts';
import type { DialogueOpenConfig } from '../src/ui/dialogue/NpcDialogueUI.ts';

function makeState(): GameState {
  const st = createInitialState();
  st.money = 50_000_000;
  // Kamar 101: sudah ada kasur + AC + kasur springbed, hanya kurang cat Biru Langit.
  st.rooms[0].furniture.kasur = true;
  st.rooms[0].furniture.ac = true;
  st.rooms[0].furniture.kasur_mewah = true;
  st.rooms[0].wallPaint = 'krem';
  // Kamar 102: ada kasur + cat Biru Langit, kurang AC & Kasur Springbed.
  st.rooms[1].furniture.kasur = true;
  st.rooms[1].wallPaint = 'biru';
  st.prospectiveTenant = {
    id: 't_reza',
    name: 'Reza',
    archetype: 'karyawan',
    archetypeLabel: 'Desainer UI/UX',
    bio: 'Desainer UI/UX freelance',
    wishSummary: 'Pengen AC, kasur springbed empuk, & cat Biru Langit.',
    preferredPaint: 'biru',
    preferredFurniture: ['ac', 'kasur_mewah'],
    excuse: '',
    dailyBudget: 5_000_000,
    shirtColor: 0x2563eb,
    pantsColor: 0x1e293b,
    skinColor: 0xf1c29b,
    hairColor: 0x1c1917,
    hasHijab: false,
    hasCap: false,
    needsAC: true,
    wifiSensitive: false,
    messiness: 0.3,
    lateChance: 0.2,
    satisfaction: 76,
    lastSatisfactionDelta: 0,
    rentStatus: 'paid',
    daysStayed: 0,
    missedPayments: 0,
    agreedRent: 0,
    matchScore: 0,
  } as unknown as NonNullable<GameState['prospectiveTenant']>;
  return st;
}

test('modal pilih kamar menawarkan tombol Beli untuk permintaan calon penghuni yang belum ada', () => {
  const st = makeState();
  const dialogues: DialogueOpenConfig[] = [];
  const shopCalls: { kind: 'paint' | 'furniture'; id: string; roomIndex: number }[] = [];
  const host = {
    currentState: () => st,
    openRpgDialogue: (c: DialogueOpenConfig) => {
      dialogues.push(c);
    },
    closeModal: () => {},
    toast: () => {},
    syncAndSave: () => {},
    openProspectiveModal: () => {},
    logBankTx: () => {},
    clampRating: () => {},
    portraitForTenant: () => ({}),
    portraitImageForTenant: () => '',
    walkProspectiveIntoRoom: () => {},
    openShop: () => {},
    openShopForWish: (kind: 'paint' | 'furniture', id: string, roomIndex: number) => {
      shopCalls.push({ kind, id, roomIndex });
    },
    playPlayerGesture: () => {},
    spawnPlayerFeedback: () => {},
  } as unknown as ProspectiveModalHost;

  openProspectiveModal(host, 'rooms', 1);
  const cfg = dialogues[0];
  assert.ok(cfg, 'modal pilih kamar harus membuka dialog');
  const choices = cfg.choices;
  const labels = choices.map((c) => c.label);

  const acChoice = choices.find((c) => c.label.startsWith('🛒 Beli AC'));
  const bedChoice = choices.find((c) => c.label.startsWith('🛒 Beli Kasur Springbed Empuk'));
  const paintChoice = choices.find((c) => c.label.startsWith('🛒 Beli Cat Biru Langit'));
  assert.ok(acChoice, labels.join(' | '));
  assert.ok(bedChoice, labels.join(' | '));
  assert.ok(paintChoice, labels.join(' | '));
  assert.match(acChoice!.label, /Kamar 102/);
  assert.match(paintChoice!.label, /Kamar 101/);
  assert.equal(labels[labels.length - 1], 'Batalkan dulu');

  acChoice!.onSelect();
  paintChoice!.onSelect();
  assert.deepEqual(shopCalls[0], { kind: 'furniture', id: 'ac', roomIndex: 1 });
  assert.deepEqual(shopCalls[1], { kind: 'paint', id: 'biru', roomIndex: 0 });
});

test('toko menandai permintaan calon penghuni & membolehkan beli AC untuk kamar kosong', () => {
  const st = makeState();
  const furnHtml = renderShopTab(st, {
    shopCategory: 'furnitur',
    shopRoomIdx: 1,
    renovasiFilter: 'all',
    showShopGuide: false,
  });
  assert.match(furnHtml, /Diminta Calon K\.102/);
  assert.match(furnHtml, /shop-requested/);
  assert.match(furnHtml, /data-shop-buy="ac"\s*>/);

  const paintHtml = renderShopTab(st, {
    shopCategory: 'dekor_cat',
    shopRoomIdx: 0,
    renovasiFilter: 'all',
    showShopGuide: false,
  });
  assert.match(paintHtml, /phone-paint-chip[^"]*shop-requested" data-shop-paint="biru"/);
  assert.match(paintHtml, /Diminta Calon K\.101/);
});
