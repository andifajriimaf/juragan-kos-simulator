import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { ensureStoryProgress, MAX_STORY_LEVEL } from '../src/story/story.ts';
import { captureFinale, paths, selectPath } from '../src/story/legacy.ts';
import { claimEndgameGoal, getEndgamePlan } from '../src/game/core/endgameGoals.ts';
import { letter, pathPicker, nextStep } from '../src/ui/legacy.ts';

function finished() {
  const st = createInitialState();
  ensureStoryProgress(st).claimedChapters = Array.from({ length: MAX_STORY_LEVEL }, (_, i) => i + 1);
  return st;
}

test('Legacy requires every chapter and a known focus', () => {
  const st = finished();
  assert.equal(selectPath(st, 'unknown'), false);
  ensureStoryProgress(st).claimedChapters[4] = 100;
  assert.equal(selectPath(st, 'home'), false);
  assert.equal(pathPicker(st), '');
});

test('All 12 goals stay available, focus reorders them without granting or resetting rewards', () => {
  const st = finished();
  st.totalEarned = 160_000_000;
  const all = getEndgamePlan(st).goals.map(g => g.def.id).sort();
  assert.deepEqual(paths.flatMap(p => p.goals).sort(), all);
  assert.equal(claimEndgameGoal(st, 'legend_income_150').ok, true);
  const balance = st.money;
  for (const p of paths) {
    assert.ok(selectPath(st, p.id));
    const plan = getEndgamePlan(st);
    assert.deepEqual(plan.goals.map(g => g.def.id).sort(), all);
    assert.ok(p.goals.some(id => id === plan.next?.def.id));
    assert.equal(claimEndgameGoal(st, 'legend_income_150').ok, false);
    assert.equal(st.money, balance);
  }
});

test('Final letter keeps the original day and name on reload, older saves do not invent the day', () => {
  const st = finished();
  assert.match(letter(st), /sejauh ini/);
  st.day = 81;
  st.kosName = '<b>Melur</b>';
  captureFinale(st);
  selectPath(st, 'village');
  st.day++;
  st.kosName = 'Baru';
  captureFinale(st);
  const saved = migrateSave(JSON.stringify(st));
  assert.ok(saved?.story);
  assert.match(letter(saved), /Hari ke-81/);
  assert.match(letter(saved), /&lt;b&gt;Melur/);
  assert.equal(saved.story.legacyPath, 'village');
  assert.match(nextStep(saved), /Reputasi Juragan 100/);
});

test('Letters reflect prologue and thank-you notes unlock only after claims', () => {
  const st = finished();
  const letters = (['sukses', 'awal_baru', 'warisan'] as const).map(motivation => {
    st.introNarrative = { motivation, memories: [] };
    return letter(st);
  });
  assert.equal(new Set(letters).size, 3);
  assert.doesNotMatch(pathPicker(st), /🏅/);
  ensureStoryProgress(st).claimedEndgameGoals = paths.flatMap(p => p.goals);
  assert.equal(pathPicker(st).match(/🏅/g)?.length, 3);
  assert.match(nextStep(st), /Semua target/);
});
