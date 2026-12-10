import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatClock, formatRp, getTimePhaseLabel, getWallPaint, WALL_PAINT_CATALOG } from '../src/data/data.ts';

test('rupiah formatting rounds and uses the Indonesian separators', () => {
  assert.equal(formatRp(1_250_000), 'Rp 1.250.000');
  assert.equal(formatRp(0), 'Rp 0');
  assert.equal(formatRp(1_999.6), 'Rp 2.000');
});

test('clock formatting wraps hours and pads minutes', () => {
  assert.equal(formatClock(0), '00.00');
  assert.equal(formatClock(8.5), '08.30');
  assert.equal(formatClock(25.25), '01.15');
});

test('time phases cover the whole day', () => {
  assert.equal(getTimePhaseLabel(6), 'Pagi');
  assert.equal(getTimePhaseLabel(12), 'Siang');
  assert.equal(getTimePhaseLabel(17), 'Sore');
  assert.equal(getTimePhaseLabel(21), 'Malam');
});

test('unknown wall paint falls back to the first catalog entry', () => {
  assert.equal(getWallPaint('tidak-ada' as never), WALL_PAINT_CATALOG[0]);
  assert.equal(getWallPaint(WALL_PAINT_CATALOG[1].id), WALL_PAINT_CATALOG[1]);
});
