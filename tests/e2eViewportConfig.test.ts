import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveSmokeViewport, phoneFixtureViewports } from '../scripts/e2e-viewports.ts';

test('E2E mobile-first: default landscape dan desktop hanya dipilih eksplisit', () => {
  const mobile = resolveSmokeViewport();
  assert.equal(mobile.mobile, true);
  assert.ok(mobile.width > mobile.height);
  assert.equal(mobile.screenOrientation.type, 'landscapePrimary');
  const desktop = resolveSmokeViewport('desktop');
  assert.equal(desktop.mobile, false);
  assert.equal(desktop.deviceScaleFactor, 1);
  assert.throws(() => resolveSmokeViewport('portrait'), /landscape\|desktop/);
});

test('E2E fixture HP hanya landscape, cakupan desktop opt-in', () => {
  const sizes = phoneFixtureViewports();
  assert.equal(sizes.length, 3);
  assert.ok(sizes.every(([w, h]) => w > h && w < 1200));
  assert.deepEqual(phoneFixtureViewports(true), [...sizes, [1366, 768]]);
});

test('CI PR hanya landscape; workflow_dispatch dapat mengaktifkan desktop', () => {
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
  assert.match(ci, /github\.event_name == 'workflow_dispatch' && inputs\.include_desktop/);
  assert.match(ci, /\["landscape","desktop"\].*\["landscape"\]/);
  assert.doesNotMatch(ci, /portrait/);
});
