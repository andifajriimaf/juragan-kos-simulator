import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  characterColliderAabb,
  resolveNpcColliderPushout,
  resolvePlayerActorCollisions,
  steerAroundActors,
  type ActorPosition,
  type SteerOptions,
} from '../src/world/actorCollision.ts';
import type { AABB } from '../src/world/KosWorld.ts';
import type { GameState } from '../src/types.ts';

function state(overrides: Record<string, unknown> = {}): GameState {
  return {
    upgrades: { lahan_baru: false, taman_mewah: false, kolam_mewah: false },
    sideBusiness: 'laundry',
    laundry: { doorOpen: false },
    ...overrides,
  } as unknown as GameState;
}

function box(overrides: Partial<AABB> = {}): AABB {
  return { minX: -1, maxX: 1, minZ: -1, maxZ: 1, floor: 1, ...overrides };
}

function actor(x: number, y: number, z: number, obj = new THREE.Object3D()): ActorPosition {
  return { obj, x, y, z };
}

test('character collider is narrower in a doorway and uses floor 2 up high', () => {
  const normal = characterColliderAabb(new THREE.Vector3(0, 0, 0));
  assert.equal(normal.maxX - normal.minX, 0.56);
  assert.equal(normal.floor, 1);

  const doorway = characterColliderAabb(new THREE.Vector3(0, 0, -3.4));
  assert.equal(doorway.maxX - doorway.minX, 0.32);

  assert.equal(characterColliderAabb(new THREE.Vector3(0, 2.2, 0)).floor, 2);
});

test('NPC pushout moves a character out of a prop by its radius', () => {
  const pos = new THREE.Vector3(1.2, 0, 0);
  resolveNpcColliderPushout(pos, [box()], state());
  assert.ok(Math.abs(pos.x - 1.34) < 1e-9);
  assert.equal(pos.z, 0);
});

test('NPC pushout resolves a character exactly at the box center', () => {
  const pos = new THREE.Vector3(0, 0, 0);
  resolveNpcColliderPushout(pos, [box()], state());
  assert.equal(pos.x, -1.34);
});

test('NPC pushout skips upstairs, interior-facing and locked-upgrade colliders', () => {
  for (const c of [
    box({ floor: 2 }),
    box({ maxZ: -3 }),
    box({ requireBlockB: true }),
    box({ requireTaman: true }),
  ]) {
    const pos = new THREE.Vector3(1.2, 0, 0);
    resolveNpcColliderPushout(pos, [c], state());
    assert.equal(pos.x, 1.2, JSON.stringify(c));
  }
  const laundryPos = new THREE.Vector3(1.2, 0, 0);
  resolveNpcColliderPushout(laundryPos, [box({ requireLaundry: true })], state({ sideBusiness: 'warung' }));
  assert.equal(laundryPos.x, 1.2);
});

test('NPC pushout includes Block B props once the land is bought', () => {
  const pos = new THREE.Vector3(1.2, 0, 0);
  resolveNpcColliderPushout(pos, [box({ requireBlockB: true })], state({ upgrades: { lahan_baru: true } }));
  assert.ok(pos.x > 1.2);
});

test('player is pushed out of other actors and the root follows', () => {
  const playerRoot = new THREE.Object3D();
  const playerPos = new THREE.Vector3(0, 0, 0);
  const actors = [actor(99, 0, 0), actor(0.2, 0, 0)];
  resolvePlayerActorCollisions(playerPos, actors, playerRoot);
  assert.ok(Math.hypot(playerPos.x - 0.2, playerPos.z) >= 0.62 - 1e-9);
  assert.equal(playerRoot.position.x, playerPos.x);
  assert.equal(playerRoot.position.z, playerPos.z);
});

test('player collision skips the first actor and actors on another floor', () => {
  const playerPos = new THREE.Vector3(0, 0, 0);
  const actors = [actor(0, 0, 0), actor(0, 3, 0)];
  resolvePlayerActorCollisions(playerPos, actors, new THREE.Object3D());
  assert.equal(playerPos.x, 0);
  assert.equal(playerPos.z, 0);
});

function steerOpts(overrides: Partial<SteerOptions> = {}): SteerOptions {
  return { actorPositions: [], colliders: [], koiPondVisible: false, npcAvoidTurn: new WeakMap(), ...overrides };
}

test('steering returns the goal direction when nothing is in the way', () => {
  const dir = steerAroundActors(new THREE.Object3D(), new THREE.Vector3(0, 0, 0), 3, 4, steerOpts());
  assert.ok(Math.abs(dir.dirX - 0.6) < 1e-9);
  assert.ok(Math.abs(dir.dirZ - 0.8) < 1e-9);
});

test('steering sidesteps an actor directly ahead', () => {
  const dir = steerAroundActors(new THREE.Object3D(), new THREE.Vector3(0, 0, 0), 1, 0, steerOpts({ actorPositions: [actor(0.5, 0, 0)] }));
  assert.notEqual(dir.dirZ, 0);
  assert.ok(Math.abs(Math.hypot(dir.dirX, dir.dirZ) - 1) < 1e-9);
});

test('skipBench ignores seated neighbors completely', () => {
  const straight = steerAroundActors(new THREE.Object3D(), new THREE.Vector3(0, 0, 0), 1, 0, steerOpts());
  const withSeat = steerAroundActors(
    new THREE.Object3D(),
    new THREE.Vector3(0, 0, 0),
    1,
    0,
    steerOpts({ actorPositions: [actor(0.5, 0, 0)], skipBench: true })
  );
  assert.deepEqual(withSeat, straight);
});

test('steering curves around the koi pond only when it is visible', () => {
  const pos = new THREE.Vector3(7.0, 0, 1.65);
  const straight = steerAroundActors(new THREE.Object3D(), pos, 1, 0, steerOpts());
  const curved = steerAroundActors(new THREE.Object3D(), pos, 1, 0, steerOpts({ koiPondVisible: true }));
  assert.notDeepEqual(curved, straight);
});

test('steering avoids a nearby prop and locks its turn direction', () => {
  const self = new THREE.Object3D();
  const npcAvoidTurn = new WeakMap<THREE.Object3D, { sign: 1 | -1; expiresAt: number }>();
  const dir = steerAroundActors(self, new THREE.Vector3(1.2, 0, 0), -1, 0, steerOpts({ colliders: [box()], state: state(), npcAvoidTurn }));
  assert.notEqual(dir.dirZ, 0);
  assert.ok(npcAvoidTurn.has(self));
});
