import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTER_ARCS } from '../src/story/arcs.ts';
import { DILEMMA_CARDS } from '../src/story/dilemmas.ts';
import { WEEKLY_EVENTS } from '../src/story/events.ts';
import { getDailyVillageGossip } from '../src/story/gossip.ts';
import { TENANT_SIDE_STORIES } from '../src/story/sideStories.ts';
import { createNamedArcTenant, pickNextNamedArcForChapter } from '../src/story/story.ts';
import type { GameState, NamedArcId } from '../src/types.ts';

function mockArcState(day: number, spawned: NamedArcId[]): GameState {
  return {
    kosName: 'KosKita',
    day,
    money: 1_000_000,
    totalEarned: 2_000_000,
    rating: 4.2,
    weather: 'sunny',
    upgrades: {},
    rooms: [
      { id: 101, floor: 1, tenant: null },
      { id: 201, floor: 2, tenant: null },
    ],
    story: {
      prologueSeen: true,
      claimedChapters: [1, 2, 3],
      completedSideStories: [],
      complaintsResolvedCount: 0,
      rentsCollectedCount: 0,
      completedCharacterArcs: [],
      failedCharacterArcs: [],
      spawnedNamedTenants: [...spawned],
      completedDilemmas: [],
      seenWeeklyEvents: [],
    },
  } as unknown as GameState;
}

test('pickNextNamedArcForChapter mengaktifkan seluruh 9 arc tokoh bernama termasuk bayu, anggita, fajar, lintang', () => {
  const expectedOrder: NamedArcId[] = [
    'dimas',
    'sari',
    'ucok',
    'rina_tono',
    'mbah_darmi',
    'bayu',
    'anggita',
    'fajar',
    'lintang',
  ];
  const spawned: NamedArcId[] = [];
  for (const expected of expectedOrder) {
    const picked = pickNextNamedArcForChapter(mockArcState(20, spawned));
    assert.equal(picked, expected);
    const tenant = createNamedArcTenant(expected);
    assert.equal(tenant.storyArcId, expected);
    assert.equal(CHARACTER_ARCS[expected].steps.length, 3);
    spawned.push(expected);
  }
  assert.equal(pickNextNamedArcForChapter(mockArcState(20, spawned)), null);
});

test('WEEKLY_EVENTS lengkap, id unik, dan memuat Pasar Kaget Lahan Kiri', () => {
  assert.ok(WEEKLY_EVENTS.length >= 7);
  const ids = new Set<string>();
  for (const ev of WEEKLY_EVENTS) {
    assert.ok(!ids.has(ev.id), `duplicate weekly event id: ${ev.id}`);
    ids.add(ev.id);
    assert.ok(ev.title.trim().length > 0);
    assert.ok(ev.speaker.trim().length > 0);
    assert.ok(ev.text.trim().length > 0);
    assert.ok(ev.optionA.label.trim().length > 0 && ev.optionA.outcome.trim().length > 0);
    assert.ok(ev.optionB.label.trim().length > 0 && ev.optionB.outcome.trim().length > 0);
  }
  assert.ok(ids.has('pasar_kaget_lahan_kiri'));
});

test('DILEMMA_CARDS memuat 4 dilema baru Lahan Kiri & RT 04', () => {
  const ids = new Set(DILEMMA_CARDS.map((d) => d.id));
  for (const id of [
    'lahan_kiri_parkir_liar',
    'lahan_kiri_tenda_bu_dewi',
    'syuting_konten_teras',
    'iuran_ronda_pak_rt',
  ]) {
    assert.ok(ids.has(id), `missing dilemma id: ${id}`);
  }
});

test('TENANT_SIDE_STORIES unik, rantai requiresCompleted valid, dan memuat 4 cerita staf & Lahan Kiri baru', () => {
  const ids = new Set<string>();
  for (const s of TENANT_SIDE_STORIES) {
    assert.ok(!ids.has(s.id), `duplicate side story id: ${s.id}`);
    ids.add(s.id);
    assert.ok(s.title.trim().length > 0);
    assert.ok(s.intro('Budi', 101).trim().length > 0);
    assert.ok(s.optionA.outcome('Budi').trim().length > 0);
    assert.ok(s.optionB.outcome('Budi').trim().length > 0);
  }
  for (const s of TENANT_SIDE_STORIES) {
    if (s.requiresCompleted) {
      assert.ok(ids.has(s.requiresCompleted), `invalid requiresCompleted: ${s.requiresCompleted}`);
    }
  }
  for (const id of [
    'spanduk_somad_lahan_kiri',
    'mbak_rini_kursus_setrika',
    'bu_dewi_menu_sarapan',
    'kebun_herbal_lahan_kiri',
  ]) {
    assert.ok(ids.has(id), `missing side story id: ${id}`);
  }
});

test('getDailyVillageGossip menempatkan kebun di belakang kos mulai hari ke-5', () => {
  const seen = new Set<string>();
  for (let day = 5; day <= 15; day++) {
    seen.add(getDailyVillageGossip(mockArcState(day, [])));
  }
  assert.ok([...seen].some((line) => line.includes('Kebun di belakang')));
});
