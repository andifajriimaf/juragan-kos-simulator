import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveBgmPhase } from '../src/audio/bgm.ts';

test('resolveBgmPhase memilih 5 mood (pagi, siang, sore, malam, hujan) secara akurat', () => {
  assert.equal(resolveBgmPhase(7.0, false), 'morning');
  assert.equal(resolveBgmPhase(13.0, false), 'day');
  assert.equal(resolveBgmPhase(17.0, false), 'sunset');
  assert.equal(resolveBgmPhase(21.0, false), 'night');
  assert.equal(resolveBgmPhase(3.0, false), 'night');
  assert.equal(resolveBgmPhase(10.0, true), 'rain');
  assert.equal(resolveBgmPhase(22.0, true), 'rain');
});
