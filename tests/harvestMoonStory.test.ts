import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createInitialState } from '../src/game/save/saveState.ts';
import {
  getSeasonalFestivalForDay,
  getUpcomingFestivalTomorrow,
  pickWeeklyEventForDay,
  SEASONAL_FESTIVALS,
} from '../src/story/events.ts';
import { getNightCliffhanger } from '../src/story/hints.ts';
import {
  addNpcAffinity,
  applyNpcGift,
  canGiftNpcToday,
  formatHeartMeter,
  getAvailableGiftItems,
  getHeartLevel,
  getNpcAffinity,
  getTenantAffinityKey,
  HEART_EVENTS,
} from '../src/story/friendship.ts';
import { STORY_MILESTONES } from '../src/story/milestones.ts';
import { TENANT_SIDE_STORIES } from '../src/story/sideStories.ts';
import { CORE_LEVELS } from '../src/story/coreLevels.ts';

describe('Paket B: Festival 4 Musim RT 04 & Cliffhanger H-1', () => {
  it('memiliki 4 festival musiman (semi, panas, gugur, salju) pada hari ke-7 tiap musim', () => {
    const spring = getSeasonalFestivalForDay(7);
    const summer = getSeasonalFestivalForDay(17);
    const autumn = getSeasonalFestivalForDay(27);
    const winter = getSeasonalFestivalForDay(37);

    assert.equal(spring?.festival.id, 'festival_semi');
    assert.equal(summer?.festival.id, 'festival_panas');
    assert.equal(autumn?.festival.id, 'festival_gugur');
    assert.equal(winter?.festival.id, 'festival_salju');
    assert.equal(getSeasonalFestivalForDay(8), null);
    assert.equal(Object.keys(SEASONAL_FESTIVALS).length, 4);
  });

  it('menampilkan pengingat H-1 festival di getNightCliffhanger pada hari ke-6 musim', () => {
    const state = createInitialState();
    state.day = 6; // besok hari ke-7 = Festival Pancaroba ke Kemarau
    const tomorrow = getUpcomingFestivalTomorrow(state.day);
    assert.equal(tomorrow?.id, 'festival_semi');

    const cliffhanger = getNightCliffhanger(state);
    assert.match(cliffhanger, /Festival Pancaroba ke Kemarau/);
  });

  it('tidak memunculkan Banjir Musim Hujan saat kemarau di pickWeeklyEventForDay', () => {
    for (let day = 11; day <= 20; day++) {
      const ev = pickWeeklyEventForDay(day);
      assert.notEqual(ev.id, 'banjir_kampung');
    }
  });
});

describe('Paket C: Sistem Kedekatan (♥), Bingkisan, & Heart Events', () => {
  it('backward-compatible dengan save lama (tanpa npcAffinity) dan format ♥ meter benar', () => {
    const state = createInitialState();
    assert.equal(getNpcAffinity(state, 'bu_dewi'), 0);
    assert.equal(getHeartLevel(0), 0);
    assert.equal(formatHeartMeter(0), '♡♡♡♡♡');
    assert.equal(formatHeartMeter(35), '♥♥♡♡♡');
    assert.equal(formatHeartMeter(95), '♥♥♥♥♥');
  });

  it('membuka bingkisan sayur & ikan dari aktivitas Lahan Kiri dan membatasi 1x/hari per NPC', () => {
    const state = createInitialState();
    state.money = 100_000;
    assert.deepEqual(
      getAvailableGiftItems(state).map((g) => g.id),
      ['kopi_hangat']
    );

    state.leftLotGarden = { plots: [], totalHarvested: 2 };
    state.leftLotFishing = { lastFishedDay: 1, castsToday: 1, totalCaught: 1 };
    assert.deepEqual(
      getAvailableGiftItems(state).map((g) => g.id),
      ['sayur_kebun', 'ikan_kolam', 'kopi_hangat']
    );

    const first = applyNpcGift(state, 'bu_dewi', 'sayur_kebun');
    assert.equal(first.applied, true);
    assert.equal(first.costPaid, 0);
    assert.equal(first.delta, 28); // favorit Bu Dewi (+10 bonus favorit)!
    assert.equal(canGiftNpcToday(state, 'bu_dewi'), false);

    const secondSameDay = applyNpcGift(state, 'bu_dewi', 'kopi_hangat');
    assert.equal(secondSameDay.applied, false);
    assert.equal(secondSameDay.reason, 'already_gifted');
  });

  it('memicu Heart Event ♥2 saat kedekatan warga melewati ambang 35', () => {
    const state = createInitialState();
    state.leftLotFishing = { lastFishedDay: 1, castsToday: 1, totalCaught: 2 };
    addNpcAffinity(state, 'pak_rt', 20);
    const res = applyNpcGift(state, 'pak_rt', 'ikan_kolam');
    assert.equal(res.applied, true);
    assert.equal(res.heartsAfter, 2);
    assert.equal(res.unlockedHeartEvent?.id, 'heart_pak_rt_2');
    assert.equal(HEART_EVENTS.length, 8);
  });

  it('mendukung bingkisan ke penghuni kos dan memisahkan penghuni baru dengan nama sama', () => {
    const state = createInitialState();
    state.money = 50_000;
    const oldKey = getTenantAffinityKey('Dimas', 101, 1);
    const newKey = getTenantAffinityKey('Dimas', 101, 12);
    const blocked = applyNpcGift(state, oldKey, 'kopi_hangat');
    assert.equal(blocked.reason, 'item_unavailable');
    assert.equal(state.money, 50_000);
    assert.equal(getNpcAffinity(state, oldKey), 0);
    state.leftLotGarden = { plots: [], totalHarvested: 1 };
    const res = applyNpcGift(state, oldKey, 'sayur_kebun');
    assert.equal(res.applied, true);
    assert.equal(res.costPaid, 0);
    assert.ok(getNpcAffinity(state, oldKey) > 0);
    assert.equal(getNpcAffinity(state, newKey), 0);
    assert.equal(canGiftNpcToday(state, newKey), true);
  });
});

describe('Paket A & D: Milestone Lahan Kiri, Dedup Somad, Narasi Bab 4-15, & Side Stories', () => {
  it('milestone kebun & mancing Lahan Kiri terpicu dari progres nyata', () => {
    const state = createInitialState();
    const panen = STORY_MILESTONES.find((m) => m.id === 'milestone_lahan_kiri_panen');
    const mancing = STORY_MILESTONES.find((m) => m.id === 'milestone_lahan_kiri_mancing');
    const raya = STORY_MILESTONES.find((m) => m.id === 'milestone_lahan_kiri_panen_raya');
    assert.ok(panen && mancing && raya);

    assert.equal(panen.isTriggered(state), false);
    assert.equal(mancing.isTriggered(state), false);
    assert.equal(raya.isTriggered(state), false);

    state.leftLotGarden = { plots: [], totalHarvested: 1 };
    assert.equal(panen.isTriggered(state), true);

    state.leftLotFishing = { lastFishedDay: 2, castsToday: 1, totalCaught: 1 };
    assert.equal(mancing.isTriggered(state), true);

    state.leftLotGarden.totalHarvested = 5;
    state.leftLotFishing.totalCaught = 3;
    assert.equal(raya.isTriggered(state), true);
  });

  it('milestone Somad tidak terpicu ulang jika rivalitas sudah selesai', () => {
    const state = createInitialState();
    state.day = 5;
    state.rating = 4.6;
    state.story = {
      prologueSeen: true,
      claimedChapters: [],
      completedSideStories: [],
      complaintsResolvedCount: 0,
      rentsCollectedCount: 0,
      rivalSomadStage: 3,
      kosMelatiDefeated: true,
    };
    const act1 = STORY_MILESTONES.find((m) => m.id === 'rival_act1_taunt');
    const act3 = STORY_MILESTONES.find((m) => m.id === 'rival_act3_defeat');
    assert.equal(act1?.isTriggered(state), false);
    assert.equal(act3?.isTriggered(state), false);
  });

  it('narasi Bab 4-15 kaya cerita dan side-story Lahan Kiri baru terpasang', () => {
    for (let id = 4; id <= 15; id++) {
      const ch = CORE_LEVELS.find((c) => c.id === id);
      assert.ok(ch && ch.narrative.length >= 90, `Narasi Level ${id} terlalu pendek`);
    }
    const ids = new Set(TENANT_SIDE_STORIES.map((s) => s.id));
    assert.ok(ids.has('masak_panen_lahan_kiri'));
    assert.ok(ids.has('mancing_sore_pak_rt'));
    assert.ok(ids.has('antar_ikan_bu_dewi'));
  });
});
