import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { resolvePlayerCollisions } from '../src/controls/collision.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import type { AABB } from '../src/world/KosWorld.ts';
import { patioFence } from '../src/world/sideZone/marketStreetDecor.ts';

test('pagar belakang pasar menahan pemain sampai kedua ujung patio dan menyisakan gang', () => {
  const scene = new Scene();
  const colliders: AABB[] = [];
  const bounds = { minX: -22.2, maxX: 22, minZ: -5, maxZ: 17.5 };
  patioFence(scene, colliders, bounds);
  assert.equal(scene.getObjectByName('marketPatioFence')?.children.length, 1);
  const state = createInitialState();
  function walkNorth(x: number) {
    const pos = { x, y: 0.04, z: -1.5 };
    for (let i = 0; i < 20; i++) {
      pos.z -= 0.1;
      resolvePlayerCollisions(pos, 0.25, colliders, state, false);
    }
    return pos.z;
  }
  for (const x of [bounds.minX, -16, -11.95, -8.85, 0, 19, bounds.maxX]) {
    assert.ok(walkNorth(x) > -2.2, 'pagar bocor di x=' + x);
  }
  for (const x of [-11.5, -10.4, -9.3]) assert.ok(walkNorth(x) < -3);
});
