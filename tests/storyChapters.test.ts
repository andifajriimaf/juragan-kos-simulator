import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_STORY_LEVEL, STORY_CHAPTERS } from '../src/story/story.ts';
import type { GameState } from '../src/types.ts';

function mockRichState(): GameState {
  return {
    kosName: 'Kos Tes',
    day: 120,
    money: 50_000_000,
    totalEarned: 120_000_000,
    rating: 5.0,
    tenantsServed: 50,
    bannerInstalled: true,
    exteriorPaint: 'sage',
    staffHired: true,
    laundryStaffHired: true,
    yardDecor: { lampu_taman: true, pot_bunga: true, ayunan: true },
    customPlants: [],
    trashSpots: [],
    upgrades: {
      fasad_mewah: true,
      lahan_baru: true,
      kolam_mewah: true,
      lantai_2: true,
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
      warungServedCount: 200,
      laundryServedCount: 100,
      alumni: [
        { name: 'A', roomId: 101, day: 10, archetype: 'mahasiswa' },
        { name: 'B', roomId: 102, day: 20, archetype: 'karyawan' },
        { name: 'C', roomId: 103, day: 30, archetype: 'mahasiswa' },
      ],
    },
  } as unknown as GameState;
}

test('STORY_CHAPTERS covers all 1..100 levels with non-empty missions', () => {
  assert.equal(STORY_CHAPTERS.length, MAX_STORY_LEVEL);
  STORY_CHAPTERS.forEach((ch, idx) => {
    assert.equal(ch.id, idx + 1);
    assert.ok(ch.missions.length > 0, `Level ${ch.id} should have missions`);
    assert.ok(ch.objectiveLabel.length > 0, `Level ${ch.id} should have objectiveLabel`);
  });
});

test('Level 75, 80, and 100 missions match their stated objectiveLabel requirements', () => {
  const rich = mockRichState();
  const isDone = (ch: (typeof STORY_CHAPTERS)[number], st: GameState) =>
    ch.missions.every((m) => m.isDone(st));

  const ch75 = STORY_CHAPTERS[74];
  assert.ok(ch75.missions.some((m) => m.id === 'l75_decor'), 'Lv.75 must check yard decor');
  assert.ok(ch75.missions.some((m) => m.id === 'l75_rating'), 'Lv.75 must check Rating 4.8');
  assert.equal(isDone(ch75, rich), true);
  assert.equal(isDone(ch75, { ...rich, yardDecor: {} }), false);

  const ch80 = STORY_CHAPTERS[79];
  assert.ok(ch80.missions.some((m) => m.id === 'l80_income'), 'Lv.80 must check omset Rp 85 juta');
  assert.ok(ch80.missions.some((m) => m.id === 'l80_tenants'), 'Lv.80 must check 12 tenants');
  assert.equal(isDone(ch80, { ...rich, totalEarned: 85_000_000 }), true);
  assert.equal(isDone(ch80, { ...rich, totalEarned: 84_000_000 }), false);

  const ch100 = STORY_CHAPTERS[99];
  assert.ok(ch100.missions.some((m) => m.id === 'l100_rating'), 'Lv.100 must check Rating 5.0');
  assert.ok(ch100.missions.some((m) => m.id === 'l100_income'), 'Lv.100 must check omset Rp 100 juta');
  assert.equal(isDone(ch100, { ...rich, totalEarned: 100_000_000, rating: 5.0 }), true);
  assert.equal(isDone(ch100, { ...rich, totalEarned: 99_000_000, rating: 5.0 }), false);
  assert.equal(isDone(ch100, { ...rich, totalEarned: 100_000_000, rating: 4.9 }), false);
});

test('Level 26, 34, 35 special clauses and monotonic income curve Lv.16..100', () => {
  const rich = mockRichState();
  const ch26 = STORY_CHAPTERS[25];
  assert.ok(ch26.missions.some((m) => m.id === 'l26_shared_facilities'));
  assert.equal(ch26.missions.every((m) => m.isDone(rich)), true);
  assert.equal(
    ch26.missions.every((m) => m.isDone({ ...rich, upgrades: { ...rich.upgrades, wifi_pro: false, kolam_mewah: false } })),
    false
  );

  const ch34 = STORY_CHAPTERS[33];
  assert.ok(ch34.missions.some((m) => m.id === 'l34_fasad_mewah'));
  assert.equal(ch34.missions.every((m) => m.isDone(rich)), true);
  assert.equal(
    ch34.missions.every((m) => m.isDone({ ...rich, upgrades: { ...rich.upgrades, fasad_mewah: false } })),
    false
  );

  const ch35 = STORY_CHAPTERS[34];
  assert.ok(ch35.objectiveLabel.includes('12 kamar'), 'Lv.35 objective must match max 12 rooms');
  assert.ok(ch35.missions.some((m) => m.id === 'l35_decor'), 'Lv.35 must include dekor halaman mission');
  assert.equal(
    ch35.missions.find((m) => m.id === 'l35_decor')!.isDone({ ...rich, yardDecor: {}, customPlants: [] }),
    false
  );

  const ch21 = STORY_CHAPTERS[20];
  const m21 = ch21.missions.find((m) => m.id === 'l21_community');
  assert.ok(m21, 'Lv.21 must track kegiatan warga (greet + kerja bakti)');
  assert.equal(
    m21!.isDone({ ...rich, story: { ...rich.story!, passersbyGreetedCount: 1, communityEventsDone: 2 } }),
    true
  );
  assert.equal(
    m21!.isDone({ ...rich, story: { ...rich.story!, passersbyGreetedCount: 1, communityEventsDone: 1 } }),
    false
  );

  const ch60 = STORY_CHAPTERS[59];
  const m60 = ch60.missions.find((m) => m.id === 'l60_refill');
  assert.ok(m60, 'Lv.60 must track isi ulang kamar via tenantsServed rather than trivial 4 occupied');
  assert.equal(m60!.isDone({ ...rich, tenantsServed: 12 }), false);
  assert.equal(m60!.isDone({ ...rich, tenantsServed: 16 }), true);

  let prevIncomeJt = 0;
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
    prevIncomeJt = jt;
  }
});
