import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { WarungShift } from '../src/world/warungShift.ts';
import { updateBuDewiWalkState, type BuDewiWalkHost } from '../src/world/buDewiWalkSystem.ts';
import { canStartWarungVisit, isBuDewiPreparing } from '../src/game/economy/businessHours.ts';

function harness() {
  const shift = new WarungShift();
  const group = new Group();
  const gestures: string[] = [];
  const noop = () => {};
  const host: BuDewiWalkHost = {
    buDewiRig: {
      group,
      isWalking: false,
      isSitting: false,
      setWalking: noop,
      setSitting: noop,
      setUmbrella: noop,
      setCarrying: noop,
      setBuildAndHeight: noop,
      update: noop,
      playGesture: (g) => gestures.push(g),
    },
    buDewiWalkState: 'away',
    buDewiRouteIdx: 0,
    isRaining: true,
    buDewiRoute: [
      { x: 14.5, y: 0.13, z: 18.75 },
      { x: 7.25, y: 0.13, z: 18.75 },
      { x: 7.25, y: 0, z: 22.8 },
      { x: 4.6, y: 0, z: 22.8 },
      { x: 4.6, y: 0, z: 21.12 },
    ],
  };
  function tick(hour: number, occupied = false, day = 1) {
    const duty = shift.update(1 / 30, day, hour, host, occupied);
    updateBuDewiWalkState(host, 1 / 30, duty, shift.approachSpeed);
  }
  return { tick, host, group, gestures, shift };
}

test('preparation precedes service and dusk light increases gradually', () => {
  const { tick, host, gestures, shift } = harness();
  assert.equal(isBuDewiPreparing(16.24), false);
  assert.equal(isBuDewiPreparing(16.25), true);
  assert.equal(isBuDewiPreparing(17), false);
  tick(16.25);
  assert.equal(host.buDewiWalkState, 'arriving');
  for (let i = 0; i < 650; i++) tick(16.25 + i / 1350);
  assert.deepEqual(gestures, ['wipe', 'serve_coffee']);
  assert.equal(shift.lid, 1);
  assert.equal(shift.admit, false);
  tick(17);
  assert.equal(shift.admit, true);
  assert.equal(shift.lamp, 0);
  tick(17.6);
  assert.ok(shift.lamp > 0 && shift.lamp < 1);
  tick(18.25);
  assert.equal(shift.lamp, 1);
  assert.equal(canStartWarungVisit(22.499), true);
  assert.equal(canStartWarungVisit(22.5), false);
});

test('wait for guests, pack once and reach home even with clock capped at 23.30', () => {
  const { tick, host, group, gestures, shift } = harness();
  tick(22.9);
  assert.equal(host.buDewiWalkState, 'present');
  assert.equal(shift.admit, false);
  for (let i = 0; i < 300; i++) tick(23.5, true);
  assert.equal(shift.phase, 'last');
  assert.equal(shift.lamp, 1);
  assert.equal(shift.heat, false);
  tick(23.5);
  assert.equal(shift.phase, 'packing');
  for (let i = 0; i < 660; i++) tick(23.5);
  assert.deepEqual(gestures, ['serve_coffee', 'wipe']);
  assert.equal(host.buDewiWalkState, 'away');
  assert.equal(group.visible, false);
  assert.equal(shift.lid + shift.lamp, 0);
});

test('overnight skip clears the shift and a closed save never spawns Bu Dewi', () => {
  const { tick, host, group, shift } = harness();
  tick(23.5);
  assert.equal(group.visible, false);
  tick(18, false, 2);
  assert.equal(group.visible, true);
  tick(6, true, 3);
  assert.equal(host.buDewiWalkState, 'away');
  assert.equal(group.visible, false);
  assert.equal(shift.phase, 'closed');
});

test('at 3x speed Bu Dewi still walks round the counter and prepares before opening', () => {
  const { tick, host, gestures } = harness();
  for (let i = 0; i < 337; i++) tick(16.25 + i / 450);
  assert.equal(host.buDewiWalkState, 'present');
  assert.deepEqual(gestures, ['wipe', 'serve_coffee']);
});
