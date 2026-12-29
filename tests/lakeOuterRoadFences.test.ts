import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { addLakeOuterRoadFences } from '../src/world/sideZone/lakeMapBoundaries.ts';
import { Kit } from '../src/world/sideZone/gardenKit.ts';
import { resolvePlayerCollisions } from '../src/controls/collision.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { LAKE_GATE_X, LAKE_ROAD_NORTH_Z, LAKE_ROAD_SOUTH_Z, LAKE_ROAD_WIDTH,
  LAKE_WALK_BOUNDS, LAKE_KOS_SPAWN, LAKE_MARKET_SPAWN,
  FIELD_CENTER_X, FIELD_FRONT_Z } from '../src/game/sideZone/lakeMapLayout.ts';
import type { AABB } from '../src/world/KosWorld.ts';
import { disposeObject3D } from '../src/world/disposeObject.ts';

test('both outside shoulders use continuous colliders and one static timber batch', () => {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true });
  const kit = new Kit(group, material);
  const colliders: AABB[] = [];
  addLakeOuterRoadFences(kit, colliders);
  kit.finish();
  assert.equal(group.children.length, 1);
  const mesh = group.children[0];
  assert.ok(mesh instanceof THREE.Mesh);
  assert.equal(mesh.material, material);
  assert.equal(mesh.castShadow, false);
  const vertices = mesh.geometry.getAttribute('position');
  assert.ok(vertices.count / 3 <= 1000);
  const outer = [LAKE_ROAD_NORTH_Z - LAKE_ROAD_WIDTH / 2, LAKE_ROAD_SOUTH_Z + LAKE_ROAD_WIDTH / 2];
  for (let i = 0; i < vertices.count; i++) {
    assert.ok(outer.some(z => Math.abs(vertices.getZ(i) - z) <= .126));
  }
  assert.equal(colliders.length, 2);
  for (const [index, c] of colliders.entries()) {
    assert.ok(c.minX < -LAKE_GATE_X && c.maxX > LAKE_GATE_X);
    assert.ok(c.minZ < outer[index] && c.maxZ > outer[index]);
    assert.equal(c.floor, 1);
  }
  const state = createInitialState();
  for (const x of [LAKE_WALK_BOUNDS.minX, -10, -5, 0, 5, 10, LAKE_WALK_BOUNDS.maxX]) {
    for (const [z, direction] of [[LAKE_ROAD_NORTH_Z, -1], [LAKE_ROAD_SOUTH_Z, 1]]) {
      const pos = { x, y: 0, z };
      for (let step = 0; step < 65; step++) {
        pos.z += direction * .1;
        resolvePlayerCollisions(pos, .25, colliders, state, false);
      }
      assert.ok(direction * (pos.z - z) < LAKE_ROAD_WIDTH / 2 - .25,
        'player crossed outer fence at x=' + x);
    }
  }
  // Walk toward both portal thresholds and through the garden-facing side.
  for (const spawn of [LAKE_KOS_SPAWN, LAKE_MARKET_SPAWN]) {
    const pos: { x: number; y: number; z: number } = { ...spawn, y: 0 };
    while (pos.x < LAKE_WALK_BOUNDS.maxX) {
      pos.x = Math.min(pos.x + .1, LAKE_WALK_BOUNDS.maxX);
      assert.equal(resolvePlayerCollisions(pos, .25, colliders, state, false), false);
    }
  }
  for (const [startZ, endZ] of [[LAKE_ROAD_SOUTH_Z, FIELD_FRONT_Z], [LAKE_ROAD_NORTH_Z, -25]]) {
    for (let z = startZ; Math.abs(z - endZ) > .1; z += Math.sign(endZ - startZ) * .1) {
      assert.equal(resolvePlayerCollisions({ x: FIELD_CENTER_X, y: 0, z }, .25, colliders, state, false), false);
    }
  }
  disposeObject3D(group);
});
