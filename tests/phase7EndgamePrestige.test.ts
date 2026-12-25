import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, createRoom, migrateSave } from '../src/game/save/saveState.ts';
import { createNamedArcTenant, ensureStoryProgress, syncAlumni } from '../src/story/story.ts';
import { recordTenantDeparture } from '../src/game/tenant/tenantDeparture.ts';
import { tryTriggerAlumniGiftEvent } from '../src/story/socialLifeEvents.ts';
import { tickEndgameService } from '../src/game/core/endgameService.ts';
import { areAllChaptersClaimed, claimEndgameGoal } from '../src/game/core/endgameGoals.ts';
import { buildPrestigeState, getPrestigeEligibility } from '../src/game/core/prestige.ts';
import { recordEndingAtMilestone } from '../src/story/endings.ts';

test('P7-04 conflict departure never gives alumni bonus and records reason', () => {
  const st = createInitialState();
  const room = st.rooms[0];
  const tenant = createNamedArcTenant('sari');
  room.tenant = tenant;
  assert.equal(syncAlumni(st), null);
  recordTenantDeparture(st, room, 'nunggak');
  room.tenant = null;
  assert.equal(syncAlumni(st), null);
  assert.equal(st.story?.alumni?.length, 0);
  assert.equal(st.story?.departures?.[0]?.reason, 'nunggak');
  assert.equal(tryTriggerAlumniGiftEvent(st, () => 0).triggered, false);
});

test('P7-04 same name replacement is detected; relationship affects reunion', () => {
  const st = createInitialState();
  const room = st.rooms[0];
  const tenant = createNamedArcTenant('sari');
  tenant.loyalty = 90;
  tenant.satisfaction = 90;
  room.tenant = tenant;
  syncAlumni(st);
  room.tenant = { ...tenant, id: 'new-sari' };
  assert.equal(syncAlumni(st)?.relationship, 90);
  assert.equal(syncAlumni(st), null);
  let i = 0;
  const event = tryTriggerAlumniGiftEvent(st, () => [0.1, 0, 0.9][i++] ?? 0.9);
  assert.equal(event.kind, 'kunjungan_alumni');
  assert.match(event.waMessage ?? '', /reuni/);
  assert.equal(event.ratingDelta, 0.1);
});

test('P7-05 service streak counts once daily, resets on failure, project is paid once', () => {
  const st = createInitialState();
  const sp = ensureStoryProgress(st);
  sp.claimedChapters = Array(100).fill(1);
  assert.equal(areAllChaptersClaimed(st), false);
  sp.claimedChapters = Array.from({ length: 100 }, (_, i) => i + 1);
  assert.equal(areAllChaptersClaimed(st), true);
  st.rooms = Array.from({ length: 12 }, (_, i) => createRoom(101 + i, 1, 'A', false, false));
  for (const room of st.rooms) {
    room.tenant = { ...createNamedArcTenant('sari'), id: 't' + room.id, satisfaction: 85 };
  }
  st.rating = 4.9;
  st.money = 6_000_000;
  for (st.day = 1; st.day <= 30; st.day++) {
    tickEndgameService(st);
    tickEndgameService(st);
  }
  assert.equal(sp.endgameService?.best, 30);
  st.rating = 4.0;
  tickEndgameService(st);
  assert.equal(sp.endgameService?.streak, 0);
  assert.equal(sp.endgameService?.best, 30);
  st.money = 4_999_999;
  assert.equal(claimEndgameGoal(st, 'legend_community_project').ok, false);
  st.money = 6_000_000;
  assert.equal(claimEndgameGoal(st, 'legend_community_project').costRp, 5_000_000);
  assert.equal(st.money, 1_000_000);
  assert.equal(claimEndgameGoal(st, 'legend_community_project').ok, false);
});

test('P7-06 Prestige requires a real ending and keeps collections without old wealth', () => {
  const st = createInitialState('ketat');
  st.rating = 4.9;
  st.upgrades.lahan_baru = true;
  assert.equal(getPrestigeEligibility(st).ok, false);
  const sp = ensureStoryProgress(st);
  sp.endingSeen = true;
  // Force the positive ending via reputation and arcs.
  st.reputation = 80;
  sp.completedCharacterArcs = ['dimas', 'sari', 'ucok'];
  recordEndingAtMilestone(st, 'rival');
  sp.claimedAchievements = ['first_tenant', 'level_75'];
  st.money = 50_000_000;
  const next = buildPrestigeState(st);
  assert.ok(next);
  assert.equal(next.day, 1);
  assert.equal(next.branchCount, 2);
  assert.equal(next.money, 250_000);
  assert.equal(next.inventory.kasur, 1);
  assert.equal(next.upgrades.lahan_baru, false);
  assert.deepEqual(next.story?.claimedAchievements, sp.claimedAchievements);
  assert.deepEqual(next.story?.seenEndings, ['emas']);
  assert.equal(next.prestigeHistory?.[0]?.branch, 1);
  assert.equal(getPrestigeEligibility(next).ok, false);
  assert.equal(st.money, 50_000_000);
  assert.equal(migrateSave(JSON.stringify(next))?.prestigeHistory?.[0]?.branch, 1);
});
