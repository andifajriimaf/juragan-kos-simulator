import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import type { GameState, RoomState, TenantData } from '../src/types.ts';
import {
  MOOD_BROKEN_CONDITION,
  TENANT_MOOD_IDS,
  TENANT_MOODS,
  countWornFurniture,
  describeTenantMoodLine,
  resolveTenantMood,
  resolveTenantMoodForRoom,
  tenantMoodLines,
} from '../src/game/tenant/tenantMood.ts';
import {
  TENANT_LINE_MEMORY,
  getRecentTenantLines,
  pickRotatingLine,
  rememberTenantLine,
  tenantLineMemoryKey,
  tenantLineSeed,
} from '../src/game/tenant/tenantDialogueRotation.ts';
import { tenantGreeting } from '../src/ui/modals/tenant/greeting.ts';

function tenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 't-mood',
    name: 'Sari',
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
    daysStayed: 4,
    missedPayments: 0,
    agreedRent: 300_000,
    matchScore: 0,
    trait: 'ramah',
    satisfaction: 74,
    ...overrides,
  } as TenantData;
}

function stateWithTenant(overrides: Partial<TenantData> = {}): { st: GameState; room: RoomState; roomIndex: number } {
  const st = createInitialState('normal');
  st.day = 4;
  st.timeOfDay = 10;
  st.trashSpots = [];
  st.wifiBroken = false;
  st.weather = 'sunny';
  st.rooms.forEach((room) => {
    room.tenant = null;
    room.lampBroken = false;
    room.furnitureCondition = {};
    room.furniture.ac = false;
  });
  const room = st.rooms[0];
  room.tenant = tenant(overrides);
  room.lampBroken = false;
  return { st, room, roomIndex: 0 };
}

test('6.5.2: mood membaik saat kamar nyaman & memburuk saat masalah menumpuk', () => {
  const happy = stateWithTenant({ satisfaction: 92 });
  happy.st.upgrades.taman_mewah = true;
  happy.room.furniture.ac = true;
  const happyMood = resolveTenantMoodForRoom(happy.st, 0);
  assert.equal(happyMood.mood.id, 'ceria');
  assert.ok(happyMood.score >= 3);
  assert.match(happyMood.reasons.join(' | '), /kepuasan tinggi|AC|taman/);

  const neutral = stateWithTenant({ satisfaction: 74 });
  const neutralMood = resolveTenantMoodForRoom(neutral.st, 0);
  assert.ok(['tenang', 'lelah'].includes(neutralMood.mood.id));

  const broken = stateWithTenant({ satisfaction: 74 });
  broken.room.lampBroken = true;
  broken.room.furniture.kasur = true;
  broken.room.furnitureCondition = { kasur: MOOD_BROKEN_CONDITION - 10 };
  broken.st.trashSpots.push({ id: 't_mood', roomIndex: 0, x: 0, z: 0, active: true });
  broken.st.wifiBroken = true;
  broken.room.tenant!.wifiSensitive = true;
  const brokenMood = resolveTenantMoodForRoom(broken.st, 0);
  assert.ok(brokenMood.score < neutralMood.score, 'masalah nyata harus menurunkan skor mood');
  assert.ok(['kesal', 'kecewa'].includes(brokenMood.mood.id), `mood harus negatif, dapat ${brokenMood.mood.id}`);
  const reasons = brokenMood.reasons.join(' | ');
  assert.match(reasons, /lampu kamar mati/);
  assert.match(reasons, /sampah menumpuk/);
});

test('6.5.2: mood negatif paling berat menghasilkan kecewa, bukan cuma kesal', () => {
  const { st, room } = stateWithTenant({ satisfaction: 20 });
  room.lampBroken = true;
  room.furniture.kasur = true;
  room.furniture.meja = true;
  room.furnitureCondition = { kasur: 5, meja: 5 };
  room.tenant!.complaint = { id: 'c-mood', kind: 'mati_lampu', message: 'Mati', resolved: false, rewardMoney: 0 };
  st.trashSpots.push({ id: 't1', roomIndex: 0, x: 0, z: 0, active: true });
  st.wifiBroken = true;
  st.weather = 'rain';
  st.timeOfDay = 22;
  assert.equal(resolveTenantMoodForRoom(st, 0).mood.id, 'kecewa');
});

test('6.5.2: hitung furnitur aus hanya untuk barang yang benar-benar terpasang', () => {
  const { room } = stateWithTenant();
  room.furniture.kasur = true;
  room.furniture.meja = false;
  room.furnitureCondition = { kasur: 90, meja: 5 };
  assert.equal(countWornFurniture(room), 0, 'meja belum terpasang tidak dihitung');
  room.furnitureCondition.kasur = 30;
  assert.equal(countWornFurniture(room), 1);
});

test('6.5.2: setiap mood punya label, ikon, warna, & minimal 3 kalimat berbeda', () => {
  const labels = new Set<string>();
  const emojis = new Set<string>();
  const lines: string[] = [];
  for (const id of TENANT_MOOD_IDS) {
    const look = TENANT_MOODS[id];
    assert.equal(look.id, id);
    assert.ok(look.label.length > 0);
    assert.ok(look.emoji.length > 0);
    assert.ok(look.color.startsWith('#'));
    labels.add(look.label);
    emojis.add(look.emoji);
    const moodLines = tenantMoodLines(id);
    assert.ok(moodLines.length >= 3, `${id} butuh minimal 3 kalimat`);
    assert.equal(new Set(moodLines).size, moodLines.length, `kalimat ${id} tidak boleh duplikat`);
    for (const line of moodLines) {
      assert.ok(line.length > 12);
      lines.push(line);
    }
  }
  assert.equal(labels.size, TENANT_MOOD_IDS.length);
  assert.equal(emojis.size, TENANT_MOOD_IDS.length);
  assert.equal(new Set(lines).size, lines.length, 'tidak ada kalimat yang dipakai dua mood');
});

test('6.5.2: baris suasana untuk dialog memuat label mood & alasan utama', () => {
  const result = resolveTenantMood({
    room: { ...stateWithTenant().room, lampBroken: true },
    trashAtRoom: 0,
    yardTrashCount: 0,
    wifiBroken: false,
    weather: 'sunny',
    hour: 10,
    neighbourRelation: 'neutral',
    hasLuxuryYard: false,
  });
  const line = describeTenantMoodLine(result);
  assert.match(line, /Suasana:/);
  assert.match(line, new RegExp(result.mood.label));
  assert.match(line, /lampu kamar mati/);
});

test('6.5.7: rotasi kalimat melompati kalimat yang masih diingat & tidak pernah kosong', () => {
  const lines = ['A', 'B', 'C'];
  for (let seed = 0; seed < 9; seed++) {
    const picked = pickRotatingLine(lines, seed, ['A']);
    assert.notEqual(picked, 'A');
  }
  // Semua kalimat sudah diingat → tetap mengembalikan salah satu (tidak kosong).
  assert.ok(lines.includes(pickRotatingLine(lines, 3, lines)));
  assert.equal(pickRotatingLine([], 1, []), '');
});

test('6.5.7: memori kalimat terbatas & tersimpan per penghuni di state', () => {
  const { st, room } = stateWithTenant();
  const key = tenantLineMemoryKey(room.id, 'Sari');
  rememberTenantLine(st, key, 'kalimat 1');
  rememberTenantLine(st, key, 'kalimat 2');
  rememberTenantLine(st, key, 'kalimat 1');
  assert.deepEqual([...getRecentTenantLines(st, key)], ['kalimat 2', 'kalimat 1']);
  for (let i = 0; i < 6; i++) rememberTenantLine(st, key, `tambahan ${i}`);
  assert.equal(getRecentTenantLines(st, key).length, TENANT_LINE_MEMORY);
  assert.equal(getRecentTenantLines(st, tenantLineMemoryKey(999, 'Orang Lain')).length, 0);
  assert.notEqual(tenantLineSeed('Sari', 3, 9), tenantLineSeed('Budi', 3, 9));
});

test('6.5.2/6.5.7: sapaan memakai mood & tidak mengulang kalimat yang sama dua kali', () => {
  const { st, room } = stateWithTenant({ satisfaction: 74 });
  const t = room.tenant!;
  const first = tenantGreeting(st, room, t, 300_000);
  assert.ok(first.line.length > 0);
  assert.match(first.metaHtml, /Suasana:/);
  // Dialog belum menyimpan memori sendiri; modal yang menyimpan. Simulasikan dua kali buka.
  const second = tenantGreeting(st, room, t, 300_000);
  assert.equal(first.text, second.text, 'tanpa memori, seed sama menghasilkan kalimat sama');
  rememberTenantLine(st, first.lineKey, first.line);
  const third = tenantGreeting(st, room, t, 300_000);
  assert.notEqual(third.line, first.line, 'setelah diingat, kalimat berikutnya harus beda');

  // Kondisi mendesak tetap didahulukan di atas kalimat suasana.
  room.tenant!.rentStatus = 'due';
  assert.match(tenantGreeting(st, room, t, 300_000).text, /sewa untuk 10 hari/);
  room.tenant!.rentStatus = 'paid';
  room.lampBroken = true;
  assert.match(tenantGreeting(st, room, t, 300_000).text, /Lampu kamar/);
});


test('F6-12/13: sapaan profesi, sifat, waktu, dan cuaca bergilir lalu bertahan lintas save', () => {
  const {st, room} = stateWithTenant({archetype: 'karyawan', trait: 'rapi', satisfaction: 95});
  st.weather = 'rain';
  st.timeOfDay = 16;
  const spoken: string[] = [];
  for (let i = 0; i < 6; i++) {
    const greeting = tenantGreeting(st, room, room.tenant!, 300_000);
    assert.ok(greeting.line);
    assert.ok(!spoken.slice(-TENANT_LINE_MEMORY).includes(greeting.line));
    spoken.push(greeting.line);
    rememberTenantLine(st, greeting.lineKey, greeting.line);
  }
  assert.match(spoken.join(' '), /sore.*kerja/i);
  assert.match(spoken.join(' '), /tetap rapi/i);
  assert.match(spoken.join(' '), /hujan/i);
  const loaded = migrateSave(JSON.stringify(st));
  assert.ok(loaded);
  const greeting = tenantGreeting(loaded, loaded.rooms[0], loaded.rooms[0].tenant!, 300_000);
  assert.ok(!spoken.slice(-TENANT_LINE_MEMORY).includes(greeting.line));
  loaded.rooms[0].tenant!.rentStatus = 'late';
  const urgent = tenantGreeting(loaded, loaded.rooms[0], loaded.rooms[0].tenant!, 300_000);
  assert.match(urgent.text, /nunggak/);
  assert.equal(urgent.line, '');
});

test('obrolan santai penghuni menjaga identitas, menu asal dan kondisi penghuni', async () => {
  const { openTenantChat } = await import('../src/ui/dialogue/tenantChat.ts');
  for (const archetype of ['mahasiswa', 'gamer', 'karyawan'] as const) {
    const t = tenant({ archetype, satisfaction: 80 });
    const before = structuredClone(t);
    const lines = new Set<string>();
    for (let day = 1; day <= 3; day++) {
      const replies = new Set<string>();
      for (const index of [0, 1]) {
        const menu = { speakerName: t.name, speakerRole: 'Kamar 101', text: 'Halo', choices: [] };
        const dialogs: import('../src/ui/dialogue/NpcDialogueUI.ts').DialogueOpenConfig[] = [];
        let closed = false;
        openTenantChat(t, day, 101, menu, cfg => dialogs.push(cfg), () => { closed = true; });
        lines.add(dialogs[0].text);
        dialogs[0].choices[index].onSelect();
        assert.equal(dialogs[1].speakerName, t.name);
        replies.add(dialogs[1].text);
        dialogs[1].choices[index].onSelect();
        if (index === 0) assert.equal(dialogs[2], menu);
        assert.equal(closed, index === 1);
      }
      assert.equal(replies.size, 2);
    }
    assert.equal(lines.size, 3);
    assert.deepEqual(t, before);
  }
});

test('obrolan tujuh profil mengikuti suasana hati dan tingkat kedekatan', async () => {
  const { openTenantChat } = await import('../src/ui/dialogue/tenantChat.ts');
  const topics = new Set<string>();
  for (const archetype of ['mahasiswa', 'karyawan', 'anak_rantau', 'desainer', 'kreator', 'gamer', 'wfh'] as const) {
    const t = tenant({ archetype, satisfaction: 75 });
    const before = structuredClone(t);
    for (const mood of TENANT_MOOD_IDS) {
      for (const hearts of [0, 2, 4]) {
        for (let day = 1; day <= 4; day++) {
          const dialogs: import('../src/ui/dialogue/NpcDialogueUI.ts').DialogueOpenConfig[] = [];
          openTenantChat(t, day, 101, { speakerName: t.name, text: 'Halo', choices: [] },
            cfg => dialogs.push(cfg), () => {}, { mood, hearts });
          const chat = dialogs[0];
          assert.equal(chat.choices.length, 2);
          for (const choice of chat.choices) choice.onSelect();
          assert.notEqual(dialogs[1].text, dialogs[2].text);
          if (day === 1 && mood === 'tenang') topics.add(chat.text);
          if (day === 3 && mood === 'tenang') {
            assert.match(chat.text, hearts >= 4 ? /pulang ke kos/ : hearts >= 2 ? /foto kos/ : /goreng bawang/);
          }
          if (mood === 'lelah') assert.match(chat.text, /teh|menguap/);
          if (mood === 'kesal' || mood === 'kecewa') assert.match(chat.text, /ketus|cerita/);
          if (mood === 'ceria' && day === 4) assert.match(chat.text, /saku celana/);
        }
      }
    }
    assert.deepEqual(t, before);
  }
  assert.equal(topics.size, 7);
});
