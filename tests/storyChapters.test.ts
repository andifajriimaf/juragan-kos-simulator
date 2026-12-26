import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBeatMissions, MAX_STORY_LEVEL, STORY_CHAPTERS } from '../src/story/story.ts';
import { EARLY_MASTER_BEATS, LATE_MASTER_BEATS } from '../src/story/masterBeats.ts';
import { TENANT_SIDE_STORIES } from '../src/story/sideStories.ts';
import {
  buildIntroClosingMonologueText,
  buildPakRtNameReactionText,
  buildPakRtPrologueText,
  buildPakRtVillageTourText,
} from '../src/story/introDialogues.ts';
import { renderIntroLetterModalHtml } from '../src/ui/modals/introLetterModal.ts';
import type { GameState } from '../src/types.ts';

function mockRichState(): GameState {
  return {
    kosName: 'Kos Tes',
    day: 160,
    money: 50_000_000,
    totalEarned: 120_000_000,
    rating: 5.0,
    reputation: 95,
    tenantsServed: 60,
    bannerInstalled: true,
    exteriorPaint: 'sage',
    staffHired: true,
    laundryStaffHired: true,
    sideBusiness: 'laundry',
    yardDecor: { lampu_taman: true, pot_bunga: true, ayunan: true },
    customPlants: [],
    trashSpots: [],
    leftLotGarden: { plots: [], totalHarvested: 50 },
    leftLotFishing: { totalCaught: 30, bestFishName: 'Gurame', bestFishWeight: 4 },
    leftLotShippingBin: { items: [], totalShippedCount: 40, totalShippedValue: 500_000 },
    upgrades: {
      fasad_mewah: true,
      lahan_baru: true,
      kolam_mewah: true,
      laundry_mewah: true,
      lantai_2: true,
      blok_b_lantai_2: true,
      wifi_pro: true,
    },
    rooms: Array.from({ length: 12 }, (_, i) => ({
      id: 101 + i,
      floor: i < 3 ? 1 : 2,
      tenant: { name: `Penghuni ${i + 1}`, satisfaction: 90 },
    })),
    story: {
      claimedChapters: [],
      complaintsResolvedCount: 50,
      passersbyGreetedCount: 150,
      communityEventsDone: 10,
      warungServedCount: 200,
      laundryServedCount: 100,
      completedSideStories: Array.from({ length: 22 }, (_, i) => `ss_${i}`),
      lastGiftDayByNpc: { bu_dewi: 5, pak_rt: 6, kang_ujang: 7 },
      npcAffinity: { bu_dewi: 60, pak_rt: 40 },
      seenHeartEvents: ['he_1', 'he_2', 'he_3', 'he_4', 'he_5', 'he_6'],
      seenSeasonalFestivals: ['semi', 'panas', 'gugur', 'dingin'],
      alumni: [
        { name: 'A', roomId: 101, day: 10, archetype: 'mahasiswa' },
        { name: 'B', roomId: 102, day: 20, archetype: 'karyawan' },
        { name: 'C', roomId: 103, day: 30, archetype: 'mahasiswa' },
      ],
    },
  } as unknown as GameState;
}

function mockLegacyMinimalState(): GameState {
  return {
    kosName: 'Kos Lama',
    day: 1,
    money: 100_000,
    totalEarned: 0,
    rating: 2.8,
    tenantsServed: 0,
    yardDecor: {},
    trashSpots: [],
    upgrades: {},
    rooms: [
      { id: 101, floor: 1, tenant: null, furniture: {} },
      { id: 102, floor: 1, tenant: null, furniture: {} },
      { id: 103, floor: 1, tenant: null, furniture: {} },
    ],
  } as unknown as GameState;
}

test('STORY_CHAPTERS covers all 1..100 levels with non-empty missions and legacy-save safety', () => {
  assert.equal(STORY_CHAPTERS.length, MAX_STORY_LEVEL);
  const legacy = mockLegacyMinimalState();
  STORY_CHAPTERS.forEach((ch, idx) => {
    assert.equal(ch.id, idx + 1);
    assert.ok(ch.missions.length > 0, `Level ${ch.id} should have missions`);
    assert.ok(ch.objectiveLabel.length > 0, `Level ${ch.id} should have objectiveLabel`);
    for (const m of ch.missions) {
      assert.doesNotThrow(() => {
        m.progressText(legacy);
        m.isDone(legacy);
      }, `Level ${ch.id} mission ${m.id} must be backward-compatible with old saves`);
    }
  });
});

test('Parser buildBeatMissions parses all new Harvest Moon & reputation clauses accurately', () => {
  const rich = mockRichState();
  const parsed = buildBeatMissions(
    25,
    'Capai Rating 4.6, reputasi 80, panen 5 sayur kebun, pancing 3 ikan, setor 4 ke Kotak Kirim, beri 2 bingkisan warga, buka 2 Heart Event, & ikuti 2 Festival Musiman'
  );
  const ids = parsed.map((m) => m.id);
  for (const suffix of [
    'rating',
    'reputation',
    'harvest',
    'fishing',
    'shipping',
    'gifts',
    'hearts',
    'festivals',
  ]) {
    assert.ok(ids.includes(`l25_${suffix}`), `Expected parsed mission l25_${suffix}`);
  }
  assert.equal(parsed.every((m) => m.isDone(rich)), true);
  assert.equal(parsed.find((m) => m.id === 'l25_reputation')!.isDone({ ...rich, reputation: 79 }), false);
  assert.equal(parsed.find((m) => m.id === 'l25_harvest')!.isDone({ ...rich, leftLotGarden: undefined }), false);
  assert.equal(parsed.find((m) => m.id === 'l25_fishing')!.isDone({ ...rich, leftLotFishing: undefined }), false);
  assert.equal(parsed.find((m) => m.id === 'l25_shipping')!.isDone({ ...rich, leftLotShippingBin: undefined }), false);
  // Conversation-earned affinity alone must NOT credit gift missions
  assert.equal(
    parsed.find((m) => m.id === 'l25_gifts')!.isDone({
      ...rich,
      story: { ...rich.story!, lastGiftDayByNpc: {}, npcAffinity: { bu_dewi: 80, pak_rt: 80 } },
    }),
    false
  );

  const guardOnly = buildBeatMissions(24, 'Rekrut penjaga kos Kang Ujang & capai omset Rp 18 juta');
  assert.ok(guardOnly.some((m) => m.id === 'l24_guard_staff'));
  assert.equal(
    guardOnly.find((m) => m.id === 'l24_guard_staff')!.isDone({ ...rich, staffHired: true, laundryStaffHired: false }),
    true
  );

  // Laundry customer mission must NOT double-count todayCustomersServed + laundryServedCount
  const servedOnly = buildBeatMissions(19, 'Layani 20 pelanggan Warung/Laundry');
  assert.equal(
    servedOnly[0].isDone({
      ...rich,
      laundry: { todayCustomersServed: 10 } as GameState['laundry'],
      story: { ...rich.story!, warungServedCount: 5, laundryServedCount: 10 },
    }),
    false
  );
});

test('Zero unparseable objectives across all EARLY_MASTER_BEATS and LATE_MASTER_BEATS', () => {
  for (const [lvlStr, beat] of [...Object.entries(EARLY_MASTER_BEATS), ...Object.entries(LATE_MASTER_BEATS)]) {
    const lvl = Number(lvlStr);
    const parsed = buildBeatMissions(lvl, beat.objective);
    assert.ok(parsed.length > 0, `Beat Lv.${lvl} objective "${beat.objective}" produced 0 missions`);
  }
});

test('Zero expansion conflicts & zero impossible targets across all 100 levels', () => {
  const rich = mockRichState();
  for (let lvl = 1; lvl <= MAX_STORY_LEVEL; lvl++) {
    const ch = STORY_CHAPTERS[lvl - 1];
    const maxRoomsAtLevel = lvl < 10 ? 3 : lvl < 20 ? 6 : lvl < 40 ? 9 : 12;

    for (const m of ch.missions) {
      const roomMatch = m.label.match(/minimal\s+(\d+)\s+(?:kamar\s+terisi|penghuni\s+aktif)/i);
      if (roomMatch) {
        const reqRooms = Number(roomMatch[1]);
        assert.ok(
          reqRooms <= maxRoomsAtLevel,
          `Level ${lvl} mission "${m.label}" asks for ${reqRooms} rooms, exceeding capacity ${maxRoomsAtLevel}`
        );
      }

      if (lvl < 30) {
        assert.notEqual(
          m.id,
          `l${lvl}_staff`,
          `Level ${lvl} must not require Mbak Rini before Laundry unlocks at Lv.30`
        );
      }
      if (lvl < 70) {
        assert.notEqual(
          m.id,
          `l${lvl}_fasad_mewah`,
          `Level ${lvl} must not require Fasad Mewah before Lv.70`
        );
      }

      const sideMatch = m.label.match(/minimal\s+(\d+)\s+cerita pribadi/i);
      if (sideMatch) {
        const reqSide = Number(sideMatch[1]);
        assert.ok(
          reqSide <= TENANT_SIDE_STORIES.length,
          `Level ${lvl} asks for ${reqSide} side stories, exceeding catalog (${TENANT_SIDE_STORIES.length})`
        );
      }
    }
  }

  // Prevent trivial auto-complete on Lv.16, Lv.17, Lv.80, Lv.100
  const ch16 = STORY_CHAPTERS[15];
  assert.ok(ch16.missions.some((m) => m.id === 'l16_harvest'), 'Lv.16 must include Kebun KosKita harvest');
  const ch17 = STORY_CHAPTERS[16];
  assert.ok(ch17.missions.some((m) => m.id === 'l17_fishing'), 'Lv.17 must include Danau Lahan Kiri fishing');
  assert.equal(ch17.missions.find((m) => m.id === 'l17_prospects')!.isDone({ ...rich, tenantsServed: 6 }), false);

  const ch24 = STORY_CHAPTERS[23];
  assert.ok(ch24.missions.some((m) => m.id === 'l24_guard_staff'), 'Lv.24 must only require Kang Ujang');
  assert.equal(ch24.missions.every((m) => m.isDone({ ...rich, staffHired: true, laundryStaffHired: false })), true);

  const ch25 = STORY_CHAPTERS[24];
  assert.ok(ch25.missions.some((m) => m.id === 'l25_reputation'), 'Lv.25 must enforce reputation 80');
  assert.equal(ch25.missions.every((m) => m.isDone({ ...rich, reputation: 70 })), false);

  const ch80 = STORY_CHAPTERS[79];
  assert.equal(
    ch80.missions.find((m) => m.id === 'l80_premium')!.isDone({
      ...rich,
      upgrades: { ...rich.upgrades, fasad_mewah: false },
    }),
    false,
    'Lv.80 premium mission must require all 5/5 premium facilities'
  );

  const ch100 = STORY_CHAPTERS[99];
  assert.equal(
    ch100.missions.find((m) => m.id === 'l100_premium')!.isDone({
      ...rich,
      upgrades: { ...rich.upgrades, kolam_mewah: false },
    }),
    false,
    'Lv.100 premium mission must require all 5/5 premium facilities'
  );
  assert.equal(ch100.missions.every((m) => m.isDone(rich)), true);
});

test('Level 21, 26, 35, 60, 75 special clauses, smooth income curve, and Master Lv.41..100 variety', () => {
  const rich = mockRichState();

  const ch21 = STORY_CHAPTERS[20];
  assert.ok(ch21.missions.some((m) => m.id === 'l21_community'));
  assert.ok(ch21.missions.some((m) => m.id === 'l21_gifts'));

  const ch26 = STORY_CHAPTERS[25];
  assert.ok(ch26.missions.some((m) => m.id === 'l26_shared_facilities'));
  assert.equal(ch26.missions.every((m) => m.isDone(rich)), true);

  const ch35 = STORY_CHAPTERS[34];
  assert.ok(ch35.missions.some((m) => m.id === 'l35_decor'));
  assert.ok(ch35.missions.some((m) => m.id === 'l35_shipping'));

  const ch60 = STORY_CHAPTERS[59];
  const m60 = ch60.missions.find((m) => m.id === 'l60_refill');
  assert.ok(m60);
  assert.equal(m60!.isDone({ ...rich, tenantsServed: 12 }), false);
  assert.equal(m60!.isDone({ ...rich, tenantsServed: 16 }), true);

  const ch75 = STORY_CHAPTERS[74];
  assert.ok(ch75.missions.some((m) => m.id === 'l75_decor'));
  assert.ok(ch75.missions.some((m) => m.id === 'l75_rating'));
  assert.ok(ch75.missions.some((m) => m.id === 'l75_shipping'));

  // Smooth monotonic income curve from Lv.16..100 (no Rp 5jt -> 42jt jump)
  let prevIncomeJt = 5;
  for (let lvl = 16; lvl <= 100; lvl++) {
    const ch = STORY_CHAPTERS[lvl - 1];
    const m = ch.missions.find((x) => x.id.endsWith('_income') || x.id.endsWith('_inc'));
    if (!m) continue;
    const match = m.label.match(/Rp\s*(\d+(?:\.\d+)?)\s*juta/i);
    if (!match) continue;
    const jt = Number(match[1]);
    assert.ok(
      jt >= prevIncomeJt,
      `Level ${lvl} income (${jt}jt) must not regress below previous (${prevIncomeJt}jt)`
    );
    assert.ok(
      jt - prevIncomeJt <= 15,
      `Level ${lvl} income jump (${prevIncomeJt}jt -> ${jt}jt) should be smooth`
    );
    prevIncomeJt = jt;
  }

  // Master Lv.41..100 must include all Harvest Moon gameplay pillars
  const lateMissionSuffixes = new Set<string>();
  for (let lvl = 41; lvl <= 100; lvl++) {
    for (const m of STORY_CHAPTERS[lvl - 1].missions) {
      lateMissionSuffixes.add(m.id.replace(/^l\d+_/, ''));
    }
  }
  for (const required of ['income', 'harvest', 'fishing', 'shipping', 'reputation', 'hearts', 'festivals']) {
    assert.ok(
      lateMissionSuffixes.has(required),
      `Master Lv.41..100 must include varied "${required}" missions`
    );
  }
});

test('Intro / prologue dialogues introduce all major features concisely for mobile landscape', () => {
  const letterHtml = renderIntroLetterModalHtml('Andi', 'ramah');
  const p1 = buildPakRtPrologueText('Andi');
  const p2 = buildPakRtNameReactionText('Kos Harmoni', 'Andi');
  const p3 = buildPakRtVillageTourText('Kos Harmoni');
  const p4 = buildIntroClosingMonologueText('Kos Harmoni');

  const intro = `${letterHtml} ${p1} ${p2} ${p4}`;
  for (const keyword of ['Pak RT Hendra', 'Blok A', 'di belakang kos', 'Danau', 'Pasar RT 04', 'Ayah', 'Ibu']) {
    assert.ok(intro.toLowerCase().includes(keyword.toLowerCase()), `Intro harus menyebut "${keyword}"`);
  }
  assert.doesNotMatch(intro, /kebun sayur &amp; danau mancing kecil di seberang/i);
  assert.doesNotMatch(p2, /Laundry|Festival 4 Musim|Heart Events/);
  for (const keyword of ['Lantai 2', 'Blok B', 'Kotak Kirim', 'Warung Pecel Bu Dewi', 'Laundry', 'Kios Teras', 'Heart Events', 'Festival 4 Musim']) {
    assert.ok(p3.includes(keyword), `Tur lanjutan menyebut "${keyword}"`);
  }

  // Keep each RPG dialogue bubble concise for short mobile landscape screens
  for (const [label, text] of [
    ['prologue', p1],
    ['nameReaction', p2],
    ['villageTour', p3],
    ['closingMonologue', p4],
  ]) {
    assert.ok(text.length <= 420, `Intro bubble "${label}" too long for mobile landscape (${text.length} chars)`);
  }
});
