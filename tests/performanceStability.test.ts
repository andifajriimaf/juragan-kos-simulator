import test from 'node:test';
import assert from 'node:assert/strict';
import { boundedSimulationDelta, boundedPoseDelta, movementStepCount, MAX_MOVEMENT_STEP } from '../src/game/core/simulationTiming.ts';
import { GardenRainSync } from '../src/game/sideZone/gardenRainSync.ts';
import { canonicalRoomLayout } from '../src/game/core/canonicalRoomLayout.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { SideZoneIdleDisposer } from '../src/world/sideZone/sideZonePerf.ts';

test('ordinary lost frames retain elapsed motion with bounded collision steps', () => {
  const dt = boundedSimulationDelta(.11);
  assert.equal(dt, .11);
  assert.ok(dt / movementStepCount(dt) <= MAX_MOVEMENT_STEP);
  assert.equal(boundedSimulationDelta(100), .15);
  assert.equal(boundedSimulationDelta(NaN), 0);
  assert.equal(boundedPoseDelta(.13), .13);
});

test('rain sync runs once per weather/day unless player actions dirty the garden', () => {
  const state = createInitialState();
  const gate = new GardenRainSync();
  state.weather = 'rain';
  assert.equal(gate.shouldSync(state), true);
  assert.equal(gate.shouldSync(state), false);
  assert.equal(gate.shouldSync(state, true), true);
  state.day++;
  assert.equal(gate.shouldSync(state), true);
  state.weather = 'sunny';
  assert.equal(gate.shouldSync(state), false);
  state.weather = 'rain';
  assert.equal(gate.shouldSync(state), true);
});

test('canonical room layout fast path rejects missing/reordered upgrade rooms', () => {
  const state = createInitialState();
  assert.equal(canonicalRoomLayout(state.rooms, state.upgrades), true);
  assert.equal(canonicalRoomLayout([...state.rooms].reverse(), state.upgrades), false);
  state.upgrades.lantai_2 = true;
  assert.equal(canonicalRoomLayout(state.rooms, state.upgrades), false);
});

test('idle side zone release never disposes the active side zone', () => {
  const disposer = new SideZoneIdleDisposer();
  disposer.touch('market', 1000);
  disposer.touch('left_lot', 1000);
  assert.equal(disposer.shouldDispose('market', 'left_lot', 'tinggi', true, 200000), true);
  assert.equal(disposer.shouldDispose('left_lot', 'left_lot', 'tinggi', true, 200000), false);
});
