import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeJuraganLevel } from '../src/game/core/progression.ts';

test('an active chapter shows its cleaned title and objective', () => {
  const info = describeJuraganLevel({ title: 'Level 12: Kos Makin Ramai', objectiveLabel: 'Layani 3 tamu' }, 12, 100);
  assert.equal(info.level, 12);
  assert.equal(info.title, 'Kos Makin Ramai');
  assert.equal(info.nextHint, 'Layani 3 tamu');
});

test('a title without a level prefix is left alone', () => {
  assert.equal(describeJuraganLevel({ title: 'Prolog', objectiveLabel: 'Mulai' }, 1, 100).title, 'Prolog');
});

test('with no active chapter the HUD shows the max-level state', () => {
  const info = describeJuraganLevel(null, 0, 100);
  assert.equal(info.level, 100);
  assert.match(info.title, /Legenda Abadi/);
  assert.match(info.nextHint, /100 Level tuntas/);
});
