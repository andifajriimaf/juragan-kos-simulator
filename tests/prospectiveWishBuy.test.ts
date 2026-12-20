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
  st.prospectiveTenant = makeReza();
  return st;
}

/** Calon penghuni yang minta AC, kasur springbed, & cat Biru Langit. */
function makeReza(): NonNullable<GameState['prospectiveTenant']> {
  return {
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
}

function openRoomsModal(st: GameState) {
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
  return { cfg, choices: cfg.choices, shopCalls };
}

test('modal pilih kamar: tombol keranjang hanya untuk yang WAJIB; opsional cuma disebut', () => {
  const st = makeState();
  // Reza wajib AC (needsAC). Cat biru & kasur springbed hanya pelengkap.
  const { choices } = openRoomsModal(st);
  const labels = choices.map((c) => c.label);

  // Tidak ada tombol Beli Cat / Beli Kasur Springbed — itu opsional.
  assert.ok(!choices.some((c) => c.label.startsWith('🛒 Beli Cat')), labels.join(' | '));
  assert.ok(!choices.some((c) => c.label.startsWith('🛒 Beli Kasur Springbed')), labels.join(' | '));
  // Tidak ada kekurangan wajib di kamar rekomendasi (101 punya AC) → tidak ada tombol Beli sama sekali.
  assert.ok(!choices.some((c) => c.label.startsWith('🛒 Beli')), labels.join(' | '));

  // Kamar 101 memenuhi AC → bisa langsung ditempati meski cat masih krem (opsional).
  const placeChoice = choices.find((c) => c.label.startsWith('Tempatkan di Kamar 101'));
  assert.ok(placeChoice && !placeChoice.disabled, labels.join(' | '));

  assert.equal(labels[labels.length - 1], 'Batalkan dulu');
});

test('kekurangan WAJIB menampilkan tombol keranjang yang mengarah ke toko', () => {
  const st = makeState();
  // Cabut AC dari kedua kamar → Reza tidak bisa masuk mana pun sampai AC dibeli.
  st.rooms[0].furniture.ac = false;
  st.rooms[1].furniture.ac = false;
  const { choices, shopCalls } = openRoomsModal(st);
  const labels = choices.map((c) => c.label);

  const acChoice = choices.find((c) => c.label.startsWith('🛒 Beli AC'));
  assert.ok(acChoice, labels.join(' | '));
  assert.match(acChoice!.label, /WAJIB/);
  acChoice!.onSelect();
  // Kamar rekomendasi = yang paling sedikit kurang, tie-break sewa termurah (102).
  assert.deepEqual(shopCalls[0], { kind: 'furniture', id: 'ac', roomIndex: 1 });
});

test('setelah cat dibeli, tombol Beli Cat hilang — tidak perlu mengecat semua kamar', () => {
  const st = makeState();
  st.rooms[0].wallPaint = 'biru'; // pemain beli cat untuk Kamar 101
  const { choices } = openRoomsModal(st);
  const labels = choices.map((c) => c.label);
  assert.ok(
    !choices.some((c) => c.label.startsWith('🛒 Beli')),
    `tidak boleh ada tombol Beli lagi: ${labels.join(' | ')}`
  );
  const placeChoice = choices.find((c) => c.label.startsWith('Tempatkan di Kamar 101'));
  assert.ok(placeChoice && !placeChoice.disabled, labels.join(' | '));
  assert.match(placeChoice!.sublabel ?? '', /✓ Cat Biru Langit/);
});

test('permintaan yang sudah ada di salah satu kamar siap huni tidak perlu dibeli lagi', () => {
  const st = createInitialState();
  st.money = 50_000_000;
  st.rooms[0].furniture.kasur = true;
  st.rooms[0].wallPaint = 'krem';
  st.rooms[1].furniture.kasur = true;
  st.rooms[1].wallPaint = 'biru';
  st.prospectiveTenant = {
    ...makeReza(),
    preferredFurniture: [],
    needsAC: false,
  } as NonNullable<GameState['prospectiveTenant']>;

  const { choices } = openRoomsModal(st);
  const labels = choices.map((c) => c.label);
  // Kamar 102 sudah Biru Langit → tidak ada lagi "Beli Cat Biru Langit".
  assert.ok(!choices.some((c) => c.label.startsWith('🛒 Beli')), labels.join(' | '));
  const k102 = choices.find((c) => c.label.startsWith('Tempatkan di Kamar 102'));
  assert.ok(k102, labels.join(' | '));
  assert.match(k102!.sublabel ?? '', /✓ Cat Biru Langit/);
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
