import test from 'node:test';
import assert from 'node:assert/strict';
import { getBgmPhaseConfig, resolveBgmPhase, type BgmPhase } from '../src/audio/bgm.ts';

test('resolveBgmPhase memilih 6 mood (pagi, siang, sore, malam, hujan, salju) secara akurat', () => {
  assert.equal(resolveBgmPhase(7.0, false), 'morning');
  assert.equal(resolveBgmPhase(13.0, false), 'day');
  assert.equal(resolveBgmPhase(17.0, false), 'sunset');
  assert.equal(resolveBgmPhase(21.0, false), 'night');
  assert.equal(resolveBgmPhase(3.0, false), 'night');
  assert.equal(resolveBgmPhase(10.0, true), 'rain');
  assert.equal(resolveBgmPhase(22.0, true), 'rain');
  assert.equal(resolveBgmPhase(9.0, false, true), 'snow');
  assert.equal(resolveBgmPhase(20.0, false, true), 'snow');
});

test('setiap mood BGM punya progresi chord, frasa A/B, tempo, dan filter hangat yang valid', () => {
  const phases: BgmPhase[] = ['morning', 'day', 'sunset', 'night', 'rain', 'snow'];
  for (const phase of phases) {
    const cfg = getBgmPhaseConfig(phase);
    assert.equal(cfg.chords.length, 4);
    assert.equal(cfg.phraseA.length, 8);
    assert.equal(cfg.phraseB.length, 8);
    assert.ok(cfg.beatSec >= 0.5 && cfg.beatSec <= 1.0);
    assert.ok(cfg.warmthHz >= 1200 && cfg.warmthHz <= 4500);
  }
  // Tempo malam lebih lambat daripada pagi, dan filter hujan lebih teduh daripada pagi.
  assert.ok(getBgmPhaseConfig('night').beatSec > getBgmPhaseConfig('morning').beatSec);
  assert.ok(getBgmPhaseConfig('rain').warmthHz < getBgmPhaseConfig('morning').warmthHz);
});
