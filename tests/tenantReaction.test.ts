import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import type { GameState, RoomState, TenantData } from '../src/types.ts';
import {
  activeTrashCount,
  buildCleanlinessGripe,
  buildDefectGripe,
  buildDefectThanks,
  buildFacilityReaction,
  describeRoomDefects,
  detectNewFacilities,
  facilityReactionSpec,
  listHomeFacilities,
  trashAtRoom,
} from '../src/game/tenant/tenantReactionRules.ts';
import { MAX_REACTIONS_PER_TICK, tickTenantReactions } from '../src/game/tenant/tenantReactionTick.ts';

function tenant(name: string, overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: `t-${name}`,
    name,
    archetype: 'mahasiswa',
    archetypeLabel: 'Mahasiswa',
    bio: '',
    wishSummary: '',
    preferredFurniture: [],
    excuse: 'Belum gajian',
    dailyBudget: 0,
    shirtColor: 0,
    pantsColor: 0,
    skinColor: 0,
    hairColor: 0,
    hasHijab: false,
    hasCap: false,
    needsAC: false,
    wifiSensitive: false,
    messiness: 0.2,
    lateChance: 0.2,
    rentStatus: 'paid',
    daysStayed: 5,
    missedPayments: 0,
    agreedRent: 300_000,
    matchScore: 0,
    trait: 'ramah',
    satisfaction: 74,
    ...overrides,
  } as TenantData;
}

function stateWith(names: string[]): GameState {
  const st = createInitialState('normal');
  st.day = 3;
  st.timeOfDay = 10;
  // Kondisi awal diseragamkan supaya tiap tes hanya menguji masalah yang ia siapkan.
  st.trashSpots = [];
  st.wifiBroken = false;
  st.weather = 'sunny';
  st.rooms.forEach((room) => {
    room.tenant = null;
    room.lampBroken = false;
    room.furnitureCondition = {};
  });
  names.forEach((name, index) => {
    const room = st.rooms[index];
    if (room) room.tenant = tenant(name);
  });
  return st;
}

interface Recorded {
  wa: { roomIndex: number; text: string }[];
  notices: string[];
  saves: number;
}

function makeHost(st: GameState): { host: Parameters<typeof tickTenantReactions>[0]; log: Recorded } {
  const log: Recorded = { wa: [], notices: [], saves: 0 };
  return {
    log,
    host: {
      state: st,
      pushWa: (roomIndex, text) => {
        log.wa.push({ roomIndex, text });
      },
      notify: (message) => {
        log.notices.push(message);
      },
      syncAndSave: () => {
        log.saves += 1;
      },
    },
  };
}

test('6.5.3: fasilitas baru terdeteksi sekali lalu reaksi penghuni dikirim lewat WA', () => {
  const st = stateWith(['Sari', 'Budi']);
  assert.deepEqual(listHomeFacilities(st), []);
  const { host, log } = makeHost(st);

  st.upgrades.wifi_pro = true;
  st.upgrades.lift = true;
  tickTenantReactions(host);
  assert.equal(log.wa.length, 1, 'satu reaksi per tick supaya tidak membanjiri HP');
  assert.match(log.wa[0].text, /WiFi|Router/);
  assert.equal(log.notices.length, 1);
  assert.ok(log.saves >= 1);

  // Tick berikutnya tidak mengulang fasilitas yang sama, tapi fasilitas kedua tetap direaksi.
  tickTenantReactions(host);
  assert.equal(log.wa.length, 2);
  assert.match(log.wa[1].text, /lift/i);

  // Sudah semua direaksi → diam.
  tickTenantReactions(host);
  assert.equal(log.wa.length, 2, 'reaksi fasilitas tidak boleh berulang');
});

test('6.5.3: fasilitas yang dipasang saat belum ada penghuni dicatat tanpa WA palsu', () => {
  const st = stateWith([]);
  st.upgrades.taman_mewah = true;
  const { host, log } = makeHost(st);
  tickTenantReactions(host);
  assert.equal(log.wa.length, 0);
  assert.deepEqual(st.story?.seenFacilityReactions ?? [], ['taman_mewah']);

  st.rooms[0].tenant = tenant('Sari');
  tickTenantReactions(host);
  assert.equal(log.wa.length, 0, 'fasilitas lama tidak boleh muncul sebagai "baru"');
});

test('6.5.3: tiap fasilitas punya label ramah & kalimat reaksi berbeda', () => {
  const seen = new Set<string>();
  for (const id of ['rak_sepatu', 'wifi_pro', 'taman_mewah', 'lift', 'laundry_mewah'] as const) {
    const spec = facilityReactionSpec(id);
    assert.ok(spec.label.length > 0);
    assert.ok(spec.lines.length >= 2);
    for (const line of spec.lines) seen.add(line);
    assert.ok(buildFacilityReaction(id, 'Sari', 4));
  }
  assert.equal(seen.size >= 10, true, 'kalimat reaksi antar fasilitas tidak boleh sama');
  assert.match(buildFacilityReaction('tema:sultan', 'Sari', 2) ?? '', /tema/);
  assert.match(buildFacilityReaction('cat:sage', 'Sari', 2) ?? '', /mengecat/);
  assert.equal(buildFacilityReaction('tidak_ada', 'Sari', 2), null);
  assert.deepEqual(detectNewFacilities(['a'], ['a', 'b']), ['b']);
  assert.deepEqual(detectNewFacilities(undefined, ['a']), ['a']);
});

test('6.5.4: tanda masalah kamar mendeteksi lampu, furnitur, keluhan, & sampah', () => {
  const st = stateWith(['Sari']);
  const room: RoomState = st.rooms[0];
  assert.equal(describeRoomDefects(room, 0).signature, '-');
  assert.deepEqual(describeRoomDefects(room, 0).tokens, []);

  room.lampBroken = true;
  room.furniture.kasur = true;
  room.furnitureCondition = { kasur: 20 };
  st.trashSpots.push({ id: 't_r0', roomIndex: 0, x: 0, z: 0, active: true });
  const summary = describeRoomDefects(room, trashAtRoom(st.trashSpots, 0));
  assert.equal(summary.signature, 'lampu|furnitur|sampah');
  assert.deepEqual(summary.labels, ['lampu mati', 'furnitur rusak', 'sampah menumpuk']);

  room.tenant!.complaint = { id: 'c1', kind: 'plafon_rusak', message: 'Bocor', resolved: false, rewardMoney: 0 };
  assert.match(describeRoomDefects(room, 0).signature, /bocor/);
  room.tenant!.complaint = { id: 'c1', kind: 'plafon_rusak', message: 'Bocor', resolved: true, rewardMoney: 0 };
  assert.doesNotMatch(describeRoomDefects(room, 0).signature, /bocor/);
});

test('6.5.4: penghuni mengeluh saat masalah baru muncul & berterima kasih saat beres', () => {
  assert.match(buildDefectGripe(['lampu'], 'Sari', 3) ?? '', /lampu/i);
  assert.match(buildDefectGripe(['sampah'], 'Sari', 3) ?? '', /sampah/i);
  assert.match(buildDefectThanks(['lampu'], 'Sari', 3) ?? '', /Makasih|Terima kasih/i);
  assert.equal(buildDefectGripe([], 'Sari', 3), null);
  assert.equal(buildDefectThanks([], 'Sari', 3), null);
  assert.equal(buildCleanlinessGripe(2, 'Sari', 3), null);
  assert.match(buildCleanlinessGripe(3, 'Sari', 3) ?? '', /sampah.*halaman|halaman.*sampah|halaman kosan/i);
});

test('6.5.4: keluhan hanya sekali per kamar per hari, ucapan syukur muncul saat diperbaiki', () => {
  const st = stateWith(['Sari']);
  const room = st.rooms[0];
  const { host, log } = makeHost(st);

  room.lampBroken = true;
  tickTenantReactions(host);
  assert.equal(log.wa.length, 1);
  assert.match(log.wa[0].text, /lampu/i);

  // Masih rusak di jam berikutnya → tidak mengulang keluhan di hari yang sama.
  tickTenantReactions(host);
  assert.equal(log.wa.length, 1);

  // Besok lampu diperbaiki → ucapan terima kasih.
  st.day = 4;
  room.lampBroken = false;
  tickTenantReactions(host);
  assert.equal(log.wa.length, 2);
  assert.match(log.wa[1].text, /Makasih|Terima kasih/i);
  assert.ok(log.wa[1].text.length > 20);
});

test('6.5.4: halaman kotor dikeluhkan maksimal sekali sehari & jumlah dibatasi per tick', () => {
  const st = stateWith(['Sari', 'Budi', 'Rina']);
  st.trashSpots.push(
    { id: 'a', roomIndex: null, x: 0, z: 0, active: true },
    { id: 'b', roomIndex: null, x: 1, z: 0, active: true },
    { id: 'c', roomIndex: null, x: 2, z: 0, active: true }
  );
  assert.equal(activeTrashCount(st.trashSpots), 3);
  const { host, log } = makeHost(st);
  tickTenantReactions(host);
  assert.ok(log.wa.length <= MAX_REACTIONS_PER_TICK);
  const yardWa = log.wa.filter((entry) => /halaman|sampah/i.test(entry.text));
  assert.ok(yardWa.length >= 1, 'harus ada keluhan sampah');

  const before = log.wa.length;
  tickTenantReactions(host);
  const after = log.wa.length;
  assert.equal(after, before, 'keluhan halaman tidak berulang di hari yang sama');
});

test('6.5.3/6.5.4: reaksi aman untuk save lama tanpa StoryProgress & tanpa kamar terisi', () => {
  const st = createInitialState('normal');
  st.story = undefined;
  st.rooms.forEach((room) => {
    room.tenant = null;
  });
  st.trashSpots.push({ id: 'a', roomIndex: null, x: 0, z: 0, active: true });
  const { host, log } = makeHost(st);
  assert.doesNotThrow(() => tickTenantReactions(host));
  assert.equal(log.wa.length, 0);
  assert.equal(log.saves, 0, 'tanpa reaksi tidak perlu menyimpan');
});


test('F6-19: reaksi yang tertunda karena batas tick tetap dikirim pada tick selanjutnya', () => {
  const st = stateWith(['Sari', 'Budi', 'Rina']);
  for (const room of st.rooms) room.lampBroken = true;
  st.upgrades.wifi_pro = true;
  st.upgrades.lift = true;
  const { host, log } = makeHost(st);
  tickTenantReactions(host);
  assert.equal(log.wa.length, MAX_REACTIONS_PER_TICK);
  tickTenantReactions(host);
  tickTenantReactions(host);
  assert.equal(log.wa.length, 5);
  assert.equal(log.wa.filter(entry => /lampu/i.test(entry.text)).length, 3);
  tickTenantReactions(host);
  assert.equal(log.wa.length, 5);
});

test('F6-19: save lama tidak memicu pujian palsu dan memori rusak dibersihkan', () => {
  const st = stateWith(['Sari']);
  st.upgrades.wifi_pro = true;
  st.story = undefined;
  const loaded = migrateSave(JSON.stringify(st));
  assert.ok(loaded);
  assert.deepEqual(loaded.story?.seenFacilityReactions, ['wifi_pro']);
  const {host, log} = makeHost(loaded);
  tickTenantReactions(host);
  assert.equal(log.wa.length, 0);
  const bad = JSON.parse(JSON.stringify(loaded));
  bad.story.recentTenantLines = {'r101:sari': ['lama', 7, 'baru'], 'r999:bekas': ['hapus']};
  bad.story.roomDefectSignatures = {'101': 99, '999': 'lampu'};
  bad.story.tenantReactionDayByKey = {'room:101': 9999, yard: 2};
  const sanitized = migrateSave(JSON.stringify(bad));
  assert.ok(sanitized);
  assert.deepEqual(sanitized.story?.recentTenantLines, {'r101:sari': ['lama', 'baru']});
  assert.deepEqual(sanitized.story?.roomDefectSignatures, {});
  assert.deepEqual(sanitized.story?.tenantReactionDayByKey, {yard: 2});
  assert.doesNotThrow(() => tickTenantReactions(makeHost(sanitized).host));
});
