import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { createScenarioState, normalizeScenarioSeed } from '../src/game/core/newRunScenario.ts';
import { recordRunActivity, recordRunTransaction } from '../src/game/core/lifetimeStats.ts';
import { getMonthlyCareProgress, recordMonthlyCareDay, MONTHLY_CARE_TARGET } from '../src/game/core/monthlyGoals.ts';
import { getRivalStats, ensureStoryProgress } from '../src/story/story.ts';
import { pickWeeklyEventForState } from '../src/story/events.ts';
import { pickDilemmaForState, scheduleCheapRepairFailure } from '../src/story/dilemmas.ts';
import type { TenantData } from '../src/types.ts';

test('scenario seed deterministically selects a scenario; standard keeps original balance', () => {
  const seed = normalizeScenarioSeed('42');
  const first = createScenarioState('normal', 'acak', seed);
  const second = createScenarioState('normal', 'acak', seed);
  assert.deepEqual(first.startScenario, second.startScenario);
  assert.equal(first.money, second.money);
  assert.equal(createScenarioState('normal', 'standar', seed).money, createInitialState().money);
  const repaired = createScenarioState('normal', 'renovasi', seed);
  assert.equal(repaired.rooms[0].lampBroken, false);
  assert.equal(repaired.rooms[1].lampBroken, true);
  assert.equal(repaired.rooms[2].lampBroken, true);
  assert.equal(createScenarioState('normal', 'utang', seed).risk?.loanBalance, 200_000);
});
test('old saves start lifetime tracking lazily and omit background-sized time spikes', () => {
  const state = createInitialState();
  state.day = 15;
  assert.equal(state.runStats, undefined);
  recordRunActivity(state, 20);
  recordRunActivity(state, Number.NaN);
  state.rating = 4;
  recordRunActivity(state, 0.1);
  recordRunTransaction(state, 25);
  recordRunTransaction(state, 0);
  assert.deepEqual(state.runStats, { activeSeconds: 0.35, bestRating: 4, transactions: 1, trackingSinceDay: 15 });
});
test('monthly care awards one badge for nonconsecutive qualifying completed days', () => {
  const state = createInitialState();
  state.rating = 4;
  state.rooms[0].tenant = { satisfaction: 90 } as TenantData;
  for (let day = 1; day <= MONTHLY_CARE_TARGET * 2; day += 2) {
    state.day = day;
    assert.equal(recordMonthlyCareDay(state), day === MONTHLY_CARE_TARGET * 2 - 1);
    assert.equal(recordMonthlyCareDay(state), false);
  }
  assert.equal(getMonthlyCareProgress(state).badges, 1);
  state.day = 11;
  assert.equal(getMonthlyCareProgress(state).qualifyingDays, 0);
  assert.equal(getMonthlyCareProgress(state).badges, 1);
  state.rooms[0].tenant.satisfaction = 30;
  assert.equal(recordMonthlyCareDay(state), false);
  assert.equal(getMonthlyCareProgress(state).qualifyingDays, 0);
});
test('rival responds to reputation and strong competition only after early game', () => {
  const state = createInitialState();
  state.day = 12;
  state.reputation = 30;
  const low = getRivalStats(state);
  state.reputation = 90;
  const high = getRivalStats(state);
  assert.ok(low.rivalOccupied > high.rivalOccupied);
  state.rating = 4.5;
  state.rooms[0].tenant = {} as TenantData;
  state.rooms[1].tenant = {} as TenantData;
  const strong = getRivalStats(state);
  assert.ok(strong.rivalRating >= high.rivalRating);
  assert.ok(strong.rivalRent < high.rivalRent);
  state.day = 2;
  assert.equal(getRivalStats(state).rivalRent, high.rivalRent);
});
test('weekly rotation avoids recent events and floods in winter', () => {
  const state = createInitialState();
  state.day = 14;
  state.weather = 'rain';
  const sp = ensureStoryProgress(state);
  assert.equal(pickWeeklyEventForState(state).id, 'banjir_kampung');
  sp.recentWeeklyEvents = ['banjir_kampung'];
  assert.notEqual(pickWeeklyEventForState(state).id, 'banjir_kampung');
  state.day = 35;
  sp.recentWeeklyEvents = [];
  assert.notEqual(pickWeeklyEventForState(state).id, 'banjir_kampung');
});
test('dilemma picks contextual cards and schedules cheap repair at most once', () => {
  const state = createInitialState();
  const sp = ensureStoryProgress(state);
  state.day = 18;
  const first = pickDilemmaForState(state);
  assert.ok(first);
  sp.recentDilemmas = [first.id];
  assert.notEqual(pickDilemmaForState(state)?.id, first.id);
  for (let day = 15; day < 100; day++) {
    state.day = day;
    assert.notEqual(pickDilemmaForState(state)?.id, 'utang_vs_renovasi');
  }
  state.day = 20;
  scheduleCheapRepairFailure(state, () => 0.4);
  assert.equal(sp.cheapRepairDueDay, undefined);
  scheduleCheapRepairFailure(state, () => 0.39);
  assert.equal(sp.cheapRepairDueDay, 23);
  state.day = 21;
  scheduleCheapRepairFailure(state, () => 0);
  assert.equal(sp.cheapRepairDueDay, 23);
});
