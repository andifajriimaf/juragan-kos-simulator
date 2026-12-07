import { test } from 'node:test';
import assert from 'node:assert/strict';
import { segmentIntersectsBox2D } from '../src/world/kosUtils.ts';

const box: [number, number, number, number] = [-1, 1, -1, 1];

test('segment crossing the box intersects', () => {
  assert.equal(segmentIntersectsBox2D(-3, 0, 3, 0, ...box), true);
  assert.equal(segmentIntersectsBox2D(0, -3, 0, 3, ...box), true);
});

test('segment fully outside the box does not intersect', () => {
  assert.equal(segmentIntersectsBox2D(-5, 5, 5, 5, ...box), false);
  assert.equal(segmentIntersectsBox2D(-5, -5, -2, -2, ...box), false);
});

test('segment starting or ending inside the box intersects', () => {
  assert.equal(segmentIntersectsBox2D(0, 0, 5, 5, ...box), true);
  assert.equal(segmentIntersectsBox2D(-5, -5, 0, 0, ...box), true);
});

test('segment stopping just short of the box does not intersect', () => {
  assert.equal(segmentIntersectsBox2D(-5, 0, -1.2, 0, ...box), false);
});
