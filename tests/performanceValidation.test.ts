import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAndroidBattery, summarizeFrameWindow, transitionPlan } from '../scripts/performance-validation.ts';

test('stalls above ten seconds remain visible despite fps statistic filtering', () => {
  const report = summarizeFrameWindow([...Array(60).fill(33.33), 12_500, NaN, -1], 30);
  assert.equal(report.frames, 60);
  assert.equal(report.observedIntervals, 61);
  assert.equal(report.longestObservedMs, 12_500);
  assert.equal(report.stallsOver10s, 1);
  assert.equal(report.sufficient, true);
});

test('few software-rendered frames are not enough for a stability conclusion', () => {
  const report = summarizeFrameWindow([500, 600], 30);
  assert.equal(report.sufficient, false);
  assert.equal(report.frames, 2);
});

test('long soak keeps the requested 100+ transitions instead of overriding count', () => {
  assert.deepEqual(transitionPlan(34, 30), { warmupCycles: 3, measuredCycles: 34, minimumTransitions: 102 });
  assert.deepEqual(transitionPlan(2, 0), { warmupCycles: 0, measuredCycles: 2, minimumTransitions: 6 });
  assert.throws(() => transitionPlan(0, 30));
  assert.throws(() => transitionPlan(2, 15));
});

test('Android battery readings are optional and in correct units', () => {
  assert.deepEqual(parseAndroidBattery('  level: 73\n  temperature: 386\n  voltage: 4000'), {
    levelPercent: 73, batteryTemperatureC: 38.6,
  });
  assert.deepEqual(parseAndroidBattery('  level: 101\n  temperature: unavailable'), {
    levelPercent: null, batteryTemperatureC: null,
  });
});
