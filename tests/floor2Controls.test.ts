import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { computeDesiredCamera } from '../src/controls/camera.ts';
import { clampToUpperFloor, targetGroundY } from '../src/controls/floorGuards.ts';
import { createInitialState } from '../src/game/save/saveState.ts';

test('kamera third-person di dalam kamar Lantai 2 tetap di atas lantai 2 (tidak jeblos ke plafon Lt.1)', () => {
  const out = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  computeDesiredCamera(
    {
      playerPos: new THREE.Vector3(-4.0, 3.39, -5.5),
      cameraMode: 'third_person',
      isoZoom: 1,
      isoYaw: 0,
      isoPitch: 0.7,
      yaw: 0,
      pitch: 0,
      laundryCamView: 'overview',
    },
    false,
    out
  );
  assert.ok(out.pos.y >= 3.39 + 0.9, `expected camera y >= 4.29, got ${out.pos.y}`);
  assert.ok(out.pos.y <= 3.39 + 2.85, `expected camera y <= 6.24, got ${out.pos.y}`);
});

test('targetGroundY Lantai 2 & puncak tangga pas di permukaan slab 3.32', () => {
  const state = createInitialState();
  state.upgrades.lantai_2 = true;

  assert.equal(targetGroundY({ x: -6.82, y: 3.0, z: -1.35 }, false, state), 3.32);
  assert.equal(targetGroundY({ x: 0, y: 3.32, z: -2.0 }, false, state), 3.32);
});

test('bordes tangga Lantai 2 bisa diinjak sampai pagar belakang (-3.28) tanpa tembok tak terlihat', () => {
  const state = createInitialState();
  state.upgrades.lantai_2 = true;

  const pos = { x: -6.8, y: 3.39, z: -3.1 };
  clampToUpperFloor(pos, state);
  assert.equal(pos.z, -3.1);

  const pastRail = { x: -6.8, y: 3.39, z: -4.0 };
  clampToUpperFloor(pastRail, state);
  assert.equal(pastRail.z, -3.28);
});

test('targetGroundY teras marmer Blok B Lantai 1 sejajar di 0.21', () => {
  const state = createInitialState();
  state.upgrades.lahan_baru = true;
  assert.equal(targetGroundY({ x: 14.5, y: 0.14, z: -2.2 }, false, state), 0.21);
  assert.equal(targetGroundY({ x: 0, y: 0.14, z: -2.2 }, false, state), 0.14);
});
