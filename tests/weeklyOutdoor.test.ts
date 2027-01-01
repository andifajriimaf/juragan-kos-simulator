import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { chooseWeeklyAlternative, ensureWeeklyChallengeState, evaluateWeeklyChallengeLateGame, weeklyAlternatives } from '../src/game/core/weeklyChallengeRules.ts';
import { recordLandedFishingCatch } from '../src/game/sideZone/fishingRules.ts';
import { ensureLeftLotGarden, GARDEN_CROPS, harvestGardenPlot } from '../src/game/sideZone/gardenRules.ts';

function ready() {
  const st = createInitialState();
  const plot = ensureLeftLotGarden(st).plots[0];
  plot.crop = 'kangkung';
  plot.growthDays = GARDEN_CROPS.kangkung.growDays;
  return st;
}

test('Fishing only counts real fish landed after opting in, with no double change or excess progress', () => {
  const st = ready();
  assert.deepEqual(weeklyAlternatives(st), []);
  recordLandedFishingCatch(st, 'kaleng_bekas', false, 0.2);
  assert.equal(chooseWeeklyAlternative(st, 'lake_fish', 1), false);
  recordLandedFishingCatch(st, 'lele', true, 0.5);
  assert.ok(chooseWeeklyAlternative(st, 'lake_fish', 1));
  harvestGardenPlot(st, 0, 'sell');
  assert.equal(chooseWeeklyAlternative(st, 'garden_crop', 1), false);
  recordLandedFishingCatch(st, 'ranting_kayu', false, 0.2);
  assert.equal(st.weeklyChallenge?.progress, 0);
  for (let i = 0; i < 10; i++) recordLandedFishingCatch(st, 'lele', true, 0.5);
  assert.equal(st.weeklyChallenge?.progress, 4);
  assert.equal(st.weeklyChallenge?.claimed, false);
});

test('Successful garden harvest survives reload, failed harvest and stale week do not count', () => {
  const st = ready();
  ensureLeftLotGarden(st).totalHarvested = 1;
  assert.ok(chooseWeeklyAlternative(st, 'garden_crop', 1));
  assert.ok(harvestGardenPlot(st, 0, 'sell').ok);
  assert.equal(harvestGardenPlot(st, 0, 'sell').ok, false);
  const saved = migrateSave(JSON.stringify(st));
  assert.ok(saved);
  assert.equal(saved.weeklyChallenge?.progress, 1);
  assert.equal(evaluateWeeklyChallengeLateGame(saved).expected.target, 3);
  saved.day = 8;
  assert.equal(chooseWeeklyAlternative(saved, 'garden_crop', 1), false);
  assert.equal(ensureWeeklyChallengeState(saved).week, 2);
  assert.ok(chooseWeeklyAlternative(saved, 'garden_crop', 2));
  assert.equal(saved.weeklyChallenge?.progress, 0);
});

test('Protect active progress, claimed rewards and existing late game scaling', () => {
  const st = ready();
  st.testMode = true;
  ensureLeftLotGarden(st).totalHarvested = 1;
  const current = ensureWeeklyChallengeState(st);
  assert.ok(weeklyAlternatives(st)[0].target > 3);
  current.progress = 1;
  assert.equal(chooseWeeklyAlternative(st, 'garden_crop', 1), false);
  current.progress = 0;
  current.claimed = true;
  assert.equal(chooseWeeklyAlternative(st, 'garden_crop', 1), false);
  assert.equal(st.weeklyChallenge, current);
});
