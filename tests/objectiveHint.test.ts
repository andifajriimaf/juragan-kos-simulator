import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';
import { getActiveChapter, STORY_CHAPTERS } from '../src/story/story.ts';
import { computeObjectiveHint } from '../src/game/core/objectiveHint.ts';

const base = () => createInitialState('normal');

const hint = (state = base(), overrides: Partial<Parameters<typeof computeObjectiveHint>[0]> = {}) =>
  computeObjectiveHint({
    state,
    activeChap: getActiveChapter(state),
    chapReady: false,
    brokenLamp: state.rooms.find((r) => r.lampBroken),
    day1Prefix: '',
    activeTrash: state.trashSpots.filter((t) => t.active).length,
    ...overrides,
  });

test('paket yang sedang dibawa didahulukan di atas semua petunjuk lain', () => {
  const st = base();
  st.ojolOrder = { ...st.ojolOrder, active: true, pickedUp: true, placedAtDoor: false, roomIndex: 1, tenantName: 'Dimas' };
  assert.match(hint(st), /Bawa Paket/);
});

test('kresek Bu Dewi yang dibawa muncul kalau tidak ada paket ojol', () => {
  const st = base();
  st.buDewiOrder = {
    pickedUp: true,
    placedAtDoor: false,
    notifiedViaWa: false,
    roomIndex: 0,
    tenantName: 'Sari',
    itemLabel: 'Kresek',
    cost: 0,
    tip: 0,
    day: 1,
  };
  assert.match(hint(st), /Bawa Kresek/);
});

test('paket yang sudah di depan pintu minta kabari lewat WA', () => {
  const st = base();
  st.ojolOrder = { ...st.ojolOrder, active: true, pickedUp: true, placedAtDoor: true, notifiedViaWa: false, roomIndex: 1 };
  assert.match(hint(st), /Buka HP \(WA\)/);
});

test('tamu jam malam & router rusak muncul sebelum petunjuk sampah', () => {
  const nightGuest = base();
  nightGuest.nightGuest = { ...nightGuest.nightGuest, active: true };
  assert.match(hint(nightGuest), /tamu lewat jam malam/);

  const wifi = base();
  wifi.wifiBroken = true;
  assert.match(hint(wifi), /Router WiFi/);
});

test('tanpa gangguan lain, petunjuk jatuh ke sampah / bab / fallback', () => {
  const st = base();
  st.trashSpots = st.trashSpots.map((t) => ({ ...t, active: false }));
  st.rooms = st.rooms.map((r) => ({ ...r, lampBroken: false }));
  st.prospectiveTenant = null;
  // Misi furnitur Bab 1 (l1_upgrade) sudah selesai supaya tidak menutupi petunjuk bab.
  st.rooms[0].furniture.kipas = true;
  const chap = getActiveChapter(st);
  const chapHint = computeObjectiveHint({
    state: st,
    activeChap: chap,
    chapReady: false,
    day1Prefix: '',
    activeTrash: 0,
  });
  assert.equal(chapHint, `Lv ${chap!.id} · ${chap!.objectiveLabel}`);
  // Kotak misi HUD hanya 2–3 baris di HP landscape: ringkas, tanpa judul bab yang dobel.
  assert.ok(chapHint.length <= 90, `petunjuk bab terlalu panjang (${chapHint.length} karakter)`);
  assert.ok(
    STORY_CHAPTERS.every((ch) => `Lv ${ch.id} · ${ch.objectiveLabel}`.length <= 90),
    'semua petunjuk bab harus muat di kotak misi HUD'
  );

  assert.equal(
    computeObjectiveHint({
      state: st,
      activeChap: null,
      chapReady: false,
      day1Prefix: '',
      activeTrash: 0,
    }),
    'Semua Bab Cerita tamat! Kamu adalah Juragan Sultan Kos Berkah!'
  );
});

test('setelah sampah & lampu beres, petunjuk menyarankan furnitur dulu sebelum menyambut calon', () => {
  const st = base();
  st.trashSpots = st.trashSpots.map((t) => ({ ...t, active: false }));
  st.rooms = st.rooms.map((r) => ({ ...r, lampBroken: false }));
  st.prospectiveTenant = generateProspectiveTenant(false);

  const furnitureHint = hint(st, { activeTrash: 0 });
  assert.match(furnitureHint, /Panduan Toko Online/);
  assert.match(furnitureHint, /furnitur pertama/);
  assert.match(furnitureHint, /sebelum menyambut calon penghuni/);

  // Begitu furnitur pertama dibeli, petunjuk beralih ke menyambut calon di gerbang.
  st.rooms[0].furniture.kipas = true;
  assert.match(hint(st, { activeTrash: 0 }), /Temui calon anak kos/);
});

test('sampah & lampu tetap didahulukan sebelum petunjuk furnitur', () => {
  const st = base();
  st.prospectiveTenant = generateProspectiveTenant(false);
  assert.match(hint(st), /Bersihkan .* tumpukan sampah/);

  st.trashSpots = st.trashSpots.map((t) => ({ ...t, active: false }));
  assert.match(hint(st, { activeTrash: 0 }), /Perbaiki lampu rusak di Kamar 103/);
});

test('stamina habis mengingatkan pulang ke Rumah Juragan untuk tidur', () => {
  const st = base();
  st.energy = 0;
  st.trashSpots = st.trashSpots.map((t) => ({ ...t, active: false }));
  st.rooms = st.rooms.map((r) => ({ ...r, lampBroken: false }));
  st.prospectiveTenant = null;
  st.rooms[0].furniture.kipas = true;
  st.timeOfDay = 10;
  const text = hint(st, { activeTrash: 0 });
  assert.match(text, /Stamina habis/);
  assert.match(text, /Rumah Juragan/);
  assert.match(text, /tidur di kasur/);
});

test('malam hari mengingatkan pulang tidur di Rumah Juragan', () => {
  const st = base();
  st.trashSpots = st.trashSpots.map((t) => ({ ...t, active: false }));
  st.rooms = st.rooms.map((r) => ({ ...r, lampBroken: false }));
  st.prospectiveTenant = null;
  st.timeOfDay = 22;
  const text = computeObjectiveHint({
    state: st,
    activeChap: null,
    chapReady: false,
    day1Prefix: '',
    activeTrash: 0,
  });
  assert.match(text, /Rumah Juragan/);
  assert.match(text, /tidur di kasur/);
});
