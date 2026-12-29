import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceSeatPhase, hipDrop, kneeWeight, lapWeight, seatLean } from '../src/world/characters/seatMotion.ts';

test('duduk: badan condong sebelum turun, tangan menyusul dan badan kembali santai', () => {
  assert.equal(seatLean(0, 0), 0);
  assert.ok(seatLean(0.2, 0) > 0);
  assert.equal(kneeWeight(0.2), 0);
  assert.ok(kneeWeight(0.55) > lapWeight(0.55));
  assert.ok(hipDrop(0.5) < 0.5);
  assert.ok(seatLean(0.55, 0) > seatLean(1, 0));
  assert.ok(Math.abs(hipDrop(kneeWeight(1)) - 1) < 1e-9);
  assert.equal(lapWeight(1), 1);
});

test('duduk: durasi konsisten di 20/30/60 FPS dan bisa berbalik sebelum selesai', () => {
  for (const fps of [20, 30, 60]) {
    let phase = 0;
    for (let i = 0; i < fps / 2; i++) phase = advanceSeatPhase(phase, true, 1 / fps);
    assert.ok(Math.abs(phase - 0.5 / 0.64) < 1e-9);
    const reverse = advanceSeatPhase(phase, false, 1 / fps);
    assert.ok(reverse < phase && reverse > 0);
    for (let i = 0; i < fps; i++) phase = advanceSeatPhase(phase, true, 1 / fps);
    assert.equal(phase, 1);
    for (let i = 0; i < fps; i++) phase = advanceSeatPhase(phase, false, 1 / fps);
    assert.equal(phase, 0);
  }
});
