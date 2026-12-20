import test from 'node:test';
import assert from 'node:assert/strict';

import { createInitialState } from '../src/game/save/saveState.ts';
import { resolveBgmPhase, getBgmPhaseConfig } from '../src/audio/bgm.ts';
import { sfx } from '../src/audio/index.ts';
import { capHudAlertPills } from '../src/ui/hud/updateHud.ts';
import { computeOffscreenArrow, resolveActiveObjectiveTarget } from '../src/ui/hud/objectiveArrow.ts';
import { isActionJuiceReducedMotion } from '../src/ui/hud/actionJuice.ts';
import {
  clampCameraSensitivity,
  getCameraSensitivity,
  setCameraSensitivity,
  getJoystickSize,
  setJoystickSize,
} from '../src/ui/settings/touchControlsPref.ts';
import { getEligibleBillingReminderIndices, renderBillingTab } from '../src/ui/phone/billingTab.ts';
import { filterWhatsAppThreads, renderWhatsAppTab } from '../src/ui/phone/whatsAppTab.ts';
import { buildMorningHighlightHtml } from '../src/ui/modals/daySummaryModal.ts';
import { formatAutosaveRelative, pauseMenuText } from '../src/ui/modals/pauseMenu.ts';
import { renderSettingsModalHtml } from '../src/ui/settings/settingsContent.ts';

function makeMockStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    key(i: number) {
      return [...map.keys()][i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, String(v));
    },
  };
}

test('#6 capHudAlertPills caps visible pills to 3 and reports overflow count', () => {
  const three = capHudAlertPills(['a', 'b', 'c'], 3);
  assert.deepEqual(three.visible, ['a', 'b', 'c']);
  assert.equal(three.overflowCount, 0);

  const six = capHudAlertPills(['a', 'b', 'c', 'd', 'e', 'f'], 3);
  assert.deepEqual(six.visible, ['a', 'b', 'c']);
  assert.equal(six.overflowCount, 3);
});

test('#9 & #29 & #30 zone-specific BGM phases (market & left_lot) and new SFX methods exist safely', () => {
  assert.equal(resolveBgmPhase(10, false, false, 'kos'), 'morning');
  assert.equal(resolveBgmPhase(10, false, false, 'market'), 'market');
  assert.equal(resolveBgmPhase(14, false, false, 'left_lot'), 'left_lot');
  // Weather and night still take priority over zone music
  assert.equal(resolveBgmPhase(10, true, false, 'market'), 'rain');
  assert.equal(resolveBgmPhase(21, false, false, 'left_lot'), 'night');

  assert.ok(getBgmPhaseConfig('market').beatSec > 0);
  assert.ok(getBgmPhaseConfig('left_lot').beatSec > 0);

  assert.doesNotThrow(() => {
    sfx.playReelTick(0.6);
    sfx.playFishEscape();
    sfx.playMorningChime();
    sfx.playZoneTransition();
    sfx.playComboStep(4);
    sfx.pulseZoneCrossfade(400);
  });
});

test('#10 actionJuice respects motion === reduce preference', () => {
  const storage = makeMockStorage();
  assert.equal(isActionJuiceReducedMotion(storage), false);
  storage.setItem('juragan_kos_reduce_motion_v1', 'reduce');
  assert.equal(isActionJuiceReducedMotion(storage), true);
});

test('#21 camera sensitivity (0.6-1.6) & joystick size presets persist cleanly', () => {
  const storage = makeMockStorage();
  assert.equal(getCameraSensitivity(storage), 1.0);
  assert.equal(clampCameraSensitivity(0.2), 0.6);
  assert.equal(clampCameraSensitivity(2.8), 1.6);

  setCameraSensitivity(1.4, storage);
  assert.equal(getCameraSensitivity(storage), 1.4);

  assert.equal(getJoystickSize(storage), 'normal');
  setJoystickSize('large', storage);
  assert.equal(getJoystickSize(storage), 'large');
  setJoystickSize('compact', storage);
  assert.equal(getJoystickSize(storage), 'compact');

  const html = renderSettingsModalHtml({
    activeTab: 'kos',
    audio: { master: 1, sfx: 1, bgm: 1, muted: false },
    kosName: 'KosKita',
    cameraMode: 'third_person',
    graphicsLite: false,
    branchCount: 1,
    rating: 3,
    hasLandUpgrade: false,
    cameraSensitivity: 1.4,
    joystickSize: 'large',
  });
  assert.ok(html.includes('id="rng-cam-sens"'));
  assert.ok(html.includes('id="btn-joy-compact"'));
  assert.ok(html.includes('id="btn-joy-large"'));
});

test('#22 billingTab Ingatkan Semua only includes eligible rooms', () => {
  const st = createInitialState();
  st.day = 10;
  st.rooms[0].tenant = {
    name: 'Budi',
    archetype: 'karyawan',
    archetypeLabel: 'Karyawan',
    rentStatus: 'due',
    nextBillDay: 10,
    satisfaction: 80,
    agreedRent: 500_000,
  } as NonNullable<(typeof st.rooms)[number]['tenant']>;
  st.rooms[1].tenant = {
    name: 'Sari',
    archetype: 'mahasiswa',
    archetypeLabel: 'Mahasiswa',
    rentStatus: 'paid',
    nextBillDay: 18, // too early (remain = 8 > 2)
    satisfaction: 85,
    agreedRent: 500_000,
  } as NonNullable<(typeof st.rooms)[number]['tenant']>;
  st.rooms[2].tenant = {
    name: 'Rina',
    archetype: 'karyawan',
    archetypeLabel: 'Karyawan',
    rentStatus: 'paid',
    nextBillDay: 11, // eligible (remain = 1 <= 2)
    satisfaction: 85,
    agreedRent: 500_000,
  } as NonNullable<(typeof st.rooms)[number]['tenant']>;

  const eligible = getEligibleBillingReminderIndices(st);
  assert.deepEqual(eligible, [0, 2]);

  const html = renderBillingTab(st, 'A');
  assert.ok(html.includes('id="btn-bill-remind-all"'));
  assert.ok(html.includes('Ingatkan Semua (2)'));
});

test('#23 whatsAppTab filter chips filter unread & complaint/billing threads', () => {
  const st = createInitialState();
  st.whatsappMessages = [
    {
      id: 'm1',
      roomIndex: 0,
      roomId: 101,
      senderName: 'Andi',
      senderRole: 'Mahasiswa',
      avatarUrl: '',
      day: 1,
      timeLabel: '08:00',
      text: 'Halo Pak, cuaca hari ini cerah ya!',
      read: true,
    },
    {
      id: 'm2',
      roomIndex: 1,
      roomId: 102,
      senderName: 'Siti',
      senderRole: 'Karyawan',
      avatarUrl: '',
      day: 1,
      timeLabel: '09:00',
      text: 'Pak, tagihan sewa bulan ini saya transfer sore ya.',
      read: false,
    },
  ];
  const allHtml = renderWhatsAppTab(st, { activeWaMsgId: null, showWaGuide: false, waFilter: 'all' }).html;
  assert.ok(allHtml.includes('data-wa-filter="all"'));
  assert.ok(allHtml.includes('data-wa-filter="unread"'));
  assert.ok(allHtml.includes('data-wa-filter="urgent"'));

  const threads = [
    { key: 'Andi::101', items: [st.whatsappMessages[0]], latest: st.whatsappMessages[0] },
    { key: 'Siti::102', items: [st.whatsappMessages[1]], latest: st.whatsappMessages[1] },
  ];
  assert.equal(filterWhatsAppThreads(st, threads, 'unread').length, 1);
  assert.equal(filterWhatsAppThreads(st, threads, 'urgent').length, 1);
  assert.equal(filterWhatsAppThreads(st, threads, 'urgent')[0].latest.senderName, 'Siti');
});

test('#24 morning summary highlights Hot Item Bang Ucok & H-X Festival countdown', () => {
  // SEASONAL_FESTIVAL_DAY = 7 -> Day 6 is H-1, Day 7 is HARI INI
  const h1 = buildMorningHighlightHtml(6);
  assert.ok(h1.includes('Hot Item Bang Ucok'));
  assert.ok(h1.includes('H-1'));

  const h0 = buildMorningHighlightHtml(7);
  assert.ok(h0.includes('HARI INI'));
});

test('#25 off-screen objective arrow hides when on-screen and clamps to edge when off-screen', () => {
  const onScreen = computeOffscreenArrow(0.2, 0.1, false, 844, 390);
  assert.equal(onScreen.visible, false);

  const offRight = computeOffscreenArrow(1.5, 0.0, false, 844, 390, 40);
  assert.equal(offRight.visible, true);
  assert.equal(offRight.leftPx, 804);

  // Wide-screen diagonal target beyond right edge (ndcX=1.2, ndcY=0.8) must land on right edge, not top edge
  const diagRight = computeOffscreenArrow(1.2, 0.8, false, 844, 390, 40);
  assert.equal(diagRight.visible, true);
  assert.equal(diagRight.leftPx, 804);

  const st = createInitialState();
  st.leftLotGarden = {
    ...(st.leftLotGarden ?? { plots: [], totalHarvested: 0, seedStock: {} }),
    harvestStock: { kangkung: 2 },
  };
  const binTarget = resolveActiveObjectiveTarget(st, 'left_lot');
  assert.ok(binTarget !== null);
  assert.equal(binTarget.x, -3.45);
  assert.equal(binTarget.z, 3.25);

  st.trashSpots.forEach((t) => {
    t.active = false;
  });
  st.rooms[0].lampBroken = true;
  st.rooms[0].floor = 2;
  const lampTarget = resolveActiveObjectiveTarget(st, 'kos');
  assert.ok(lampTarget !== null);
  assert.equal(lampTarget.x, -4.0);
  assert.equal(lampTarget.y, 4.4);
});

test('#32 pauseMenu shows Tersimpan otomatis · barusan when recently saved', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatAutosaveRelative(now - 10_000, now), 'barusan');
  assert.equal(formatAutosaveRelative(now - 180_000, now), '3 mnt lalu');

  const txt = pauseMenuText({
    day: 3,
    level: 2,
    rating: 3.5,
    money: 1_200_000,
    lastSavedClockText: '14:22',
    lastSavedAtMs: now - 5_000,
    nowMs: now,
  });
  assert.ok(txt.saveNote.includes('Tersimpan otomatis · barusan'));
});
