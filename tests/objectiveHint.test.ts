import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { getActiveChapter } from '../src/story/story.ts';
import { computeObjectiveHint } from '../src/game/core/objectiveHint.ts';

const base = () => createInitialState('normal');

const hint = (state = base(), overrides: Partial<Parameters<typeof computeObjectiveHint>[0]> = {}) =>
  computeObjectiveHint({
    state,
    activeChap: getActiveChapter(state),
    chapReady: false,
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
  const chap = getActiveChapter(st);
  assert.equal(
    computeObjectiveHint({
      state: st,
      activeChap: chap,
      chapReady: false,
      day1Prefix: '',
      activeTrash: 0,
    }),
    `${chap!.title}: ${chap!.objectiveLabel} (ketuk kotak ini)`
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

test('malam hari mengingatkan pulang ke Rumah Juragan', () => {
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
});
