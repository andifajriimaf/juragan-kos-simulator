import test from 'node:test';
import assert from 'node:assert/strict';
import { StabilityMonitor } from '../src/game/core/stabilityMonitor.ts';
import { SafePlayerPosition } from '../src/controls/safePlayerPosition.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { SideZoneIdleDisposer } from '../src/world/sideZone/sideZonePerf.ts';

test('watchdog detects a stall only during active play, not intentional pauses', () => {
  const monitor = new StabilityMonitor();
  assert.equal(monitor.heartbeat(100, true), false);
  assert.equal(monitor.heartbeat(2100, true), true);
  monitor.heartbeat(2200, false);
  assert.equal(monitor.heartbeat(60000, true), false);
  assert.equal(monitor.repeatedError('failure', 100), false);
  assert.equal(monitor.repeatedError('failure', 200), false);
  assert.equal(monitor.repeatedError('failure', 300), true);
  assert.equal(monitor.repeatedError('other', 301), false);
});

test('render budget and growth require sustained excess, log rate bounded', () => {
  const monitor = new StabilityMonitor();
  const base = { calls: 100, triangles: 50_000, geometries: 200, textures: 20 };
  const heavy = { ...base, calls: 1000 };
  assert.equal(monitor.sample('kos', base), null);
  assert.equal(monitor.sample('kos', heavy), null);
  assert.equal(monitor.sample('kos', heavy), null);
  assert.equal(monitor.sample('kos', heavy), 'render-budget');
  assert.equal(monitor.sample('market', heavy), null);
  const growth = { ...base, geometries: 750 };
  monitor.sample('market', growth);
  monitor.sample('market', growth);
  assert.equal(monitor.sample('market', growth), 'resource-growth');
  assert.equal(monitor.canReport(100), true);
  assert.equal(monitor.canReport(200), false);
  assert.equal(monitor.canReport(60100), true);
});

test('invalid player coordinates recover only within the current map', () => {
  const guard = new SafePlayerPosition();
  const p = { x: 4, y: 0, z: 3 };
  guard.reset(p, null);
  p.x = NaN;
  assert.equal(guard.recoverInvalid(p, null), true);
  assert.deepEqual(p, { x: 4, y: 0, z: 3 });
  const bounds = { minX: -15, maxX: 15, minZ: -10, maxZ: 20 };
  p.x = 11; p.z = 6;
  guard.reset(p, bounds);
  p.z = Infinity;
  assert.equal(guard.recoverInvalid(p, bounds), true);
  assert.deepEqual(p, { x: 11, y: 0, z: 6 });
});

test('persistent overlap restores a previously valid spot, ordinary open position is untouched', () => {
  const guard = new SafePlayerPosition();
  const p = { x: 2, y: 0, z: 1 };
  const bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  const state = createInitialState();
  guard.reset(p, bounds);
  const colliders = [{ minX: -1, maxX: 1, minZ: -1, maxZ: 1 }];
  assert.equal(guard.check(p, bounds, colliders, state, 0.3, 0.4), false);
  p.x = 0; p.z = 0;
  for (let i = 0; i < 3; i++) assert.equal(guard.check(p, bounds, colliders, state, 0.3, 0.4), false);
  assert.equal(guard.check(p, bounds, colliders, state, 0.3, 0.4), true);
  assert.deepEqual(p, { x: 2, y: 0, z: 1 });
});

test('100 side-zone retention cycles never release the active map', () => {
  const disposer = new SideZoneIdleDisposer();
  for (let i = 1; i <= 100; i++) {
    const now = i * 300_000;
    disposer.touch('left_lot', now);
    disposer.touch('market', now);
    assert.equal(disposer.shouldDispose('left_lot', 'left_lot', 'hemat', true, now + 200_000), false);
    assert.equal(disposer.shouldDispose('market', 'left_lot', 'hemat', true, now + 200_000), true);
    assert.equal(disposer.shouldDispose('left_lot', 'market', 'hemat', true, now + 200_000), true);
    disposer.clear('market');
    assert.equal(disposer.shouldDispose('market', 'left_lot', 'hemat', true, now + 200_000), false);
  }
});
