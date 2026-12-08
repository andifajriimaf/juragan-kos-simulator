import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_STORY_LEVEL, STORY_CHAPTERS } from '../src/story.ts';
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
  assert.ok(ch80.missions.some((m) => m.id === 'l80_income'), 'Lv.80 must check omset Rp 80 juta');
  assert.ok(ch80.missions.some((m) => m.id === 'l80_tenants'), 'Lv.80 must check 12 tenants');
  assert.equal(isDone(ch80, { ...rich, totalEarned: 80_000_000 }), true);
  assert.equal(isDone(ch80, { ...rich, totalEarned: 79_000_000 }), false);

  const ch100 = STORY_CHAPTERS[99];
  assert.ok(ch100.missions.some((m) => m.id === 'l100_rating'), 'Lv.100 must check Rating 5.0');
  assert.ok(ch100.missions.some((m) => m.id === 'l100_income'), 'Lv.100 must check omset Rp 100 juta');
  assert.equal(isDone(ch100, { ...rich, totalEarned: 100_000_000, rating: 5.0 }), true);
  assert.equal(isDone(ch100, { ...rich, totalEarned: 99_000_000, rating: 5.0 }), false);
  assert.equal(isDone(ch100, { ...rich, totalEarned: 100_000_000, rating: 4.9 }), false);
});
