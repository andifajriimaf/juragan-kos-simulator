import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PRESETS,
  getDifficulty,
  isDifficultyId,
  scaleLateChance,
  setDifficulty,
} from '../src/game/core/difficulty.ts';

test('setiap preset punya label, deskripsi, dan angka yang wajar', () => {
  for (const id of DIFFICULTY_ORDER) {
    const p = DIFFICULTY_PRESETS[id];
    assert.equal(p.id, id);
    assert.ok(p.label.length > 0);
    assert.ok(p.desc.length > 20);
    assert.ok(p.startingMoney > 0);
    assert.ok(p.billMultiplier > 0);
    assert.ok(p.lateChanceMultiplier > 0);
    assert.ok(p.startingRating >= 1 && p.startingRating <= 5);
  }
});

test('urutan preset dari paling longgar ke paling ketat', () => {
  const santai = DIFFICULTY_PRESETS.santai;
  const normal = DIFFICULTY_PRESETS.normal;
  const ketat = DIFFICULTY_PRESETS.ketat;
  assert.ok(santai.startingMoney > normal.startingMoney);
  assert.ok(normal.startingMoney > ketat.startingMoney);
  assert.ok(santai.billMultiplier < normal.billMultiplier);
  assert.ok(normal.billMultiplier < ketat.billMultiplier);
  assert.ok(santai.lateChanceMultiplier < ketat.lateChanceMultiplier);
});

test('save lama tanpa difficulty dianggap Normal', () => {
  assert.equal(getDifficulty({}).id, 'normal');
  assert.equal(getDifficulty({ difficulty: undefined }).id, 'normal');
  assert.equal(getDifficulty({ difficulty: 'ketat' }).id, 'ketat');
});

test('setDifficulty menulis ke state dan mengembalikan preset', () => {
  const st: { difficulty?: 'santai' | 'normal' | 'ketat' } = {};
  const preset = setDifficulty(st, 'santai');
  assert.equal(st.difficulty, 'santai');
  assert.equal(preset.id, 'santai');
});

test('isDifficultyId menolak nilai asing dari save lama', () => {
  assert.equal(isDifficultyId('santai'), true);
  assert.equal(isDifficultyId('normal'), true);
  assert.equal(isDifficultyId('ketat'), true);
  assert.equal(isDifficultyId('mustahil'), false);
  assert.equal(isDifficultyId(undefined), false);
  assert.equal(isDifficultyId(2), false);
});

test('scaleLateChance mengali dan menjepit ke 0..0.95', () => {
  assert.equal(scaleLateChance(0.2, DIFFICULTY_PRESETS.normal), 0.2);
  assert.ok(Math.abs(scaleLateChance(0.2, DIFFICULTY_PRESETS.ketat) - 0.28) < 1e-9);
  assert.equal(scaleLateChance(0.9, DIFFICULTY_PRESETS.ketat), 0.95);
  assert.equal(scaleLateChance(-1, DIFFICULTY_PRESETS.normal), 0);
});
