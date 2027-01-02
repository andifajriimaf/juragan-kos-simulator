import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { canInviteCat, catPrompt, catVisiting, shareCatMeal } from '../src/game/core/visitingCat.ts';
import { ensureStoryProgress } from '../src/story/story.ts';

function afternoon() {
  const st = createInitialState();
  st.timeOfDay = 16;
  ensureStoryProgress(st).claimedChapters = [1, 2, 3, 4];
  return st;
}

test('Oyen berkunjung setelah bab 4 dan hanya pukul 16–20 sebelum diadopsi', () => {
  const st = afternoon();
  for (const [hour, expected] of [[15.99, false], [16, true], [19.99, true], [20, false]] as const) {
    st.timeOfDay = hour;
    assert.equal(catVisiting(st), expected);
  }
  assert.equal(shareCatMeal(st), 'away');
  st.timeOfDay = 17;
  st.story!.claimedChapters.pop();
  assert.equal(shareCatMeal(st), 'away');
  assert.equal(st.catVisits, undefined);
});

test('Makan hanya sekali sehari, tersimpan, boleh melewatkan hari dan menunda adopsi', () => {
  let st = afternoon();
  const money = st.money;
  for (const day of [5, 7, 10]) {
    st.day = day;
    assert.equal(shareCatMeal(st), 'fed');
    st = migrateSave(JSON.stringify(st))!;
    assert.equal(shareCatMeal(st), day === 10 ? 'invite' : 'full');
    assert.equal(Boolean(st.hasPetCat), false);
    assert.equal(st.petCatPettedDay, undefined);
    assert.equal(st.money, money);
  }
  assert.match(catPrompt(st), /menetap/);
  st.timeOfDay = 21;
  assert.equal(canInviteCat(st), false);
  st.day++;
  st.timeOfDay = 18;
  assert.equal(shareCatMeal(st), 'invite');
  assert.equal(st.catVisits?.meals, 3);
});

test('Save lama dan progres rusak aman, kucing adopsi tidak digandakan', () => {
  const st = afternoon();
  for (const value of [undefined, { meals: 4, lastDay: 4 }, { meals: 1, lastDay: 999 }, { meals: 1.5, lastDay: 1 }]) {
    st.catVisits = value;
    assert.equal(migrateSave(JSON.stringify(st))?.catVisits, undefined);
  }
  st.hasPetCat = true;
  st.petCatName = 'Milo';
  assert.equal(shareCatMeal(st), 'away');
  assert.match(catPrompt(st), /Elus Milo/);
});
