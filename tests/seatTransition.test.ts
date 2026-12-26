import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSeatTransitionState,
  startSeatTransition,
  stepSeatTransition,
  stopSeatTransition,
  type SeatPose,
} from '../src/controls/seatTransition.ts';

function freshPose(): SeatPose {
  return { x: 0, y: 0, z: 0, yaw: 0 };
}

test('animasi duduk: tidak aktif secara bawaan & tidak menyentuh pose', () => {
  const state = createSeatTransitionState();
  const out = freshPose();
  out.x = 1;
  out.y = 2;
  out.z = 3;
  out.yaw = 4;
  assert.equal(stepSeatTransition(state, 0.1, out), false);
  assert.deepEqual(out, { x: 1, y: 2, z: 3, yaw: 4 });
});

test('animasi duduk: meluncur halus ke dudukan lalu mendarat tepat di kursi', () => {
  const state = createSeatTransitionState();
  startSeatTransition(state, { x: 0, y: 0, z: 0 }, 0, { x: 2, y: 0, z: -1, yaw: Math.PI }, 0.5);
  const out = freshPose();
  // Setengah durasi → smoothstep 0.5 → tepat di tengah lintasan.
  assert.equal(stepSeatTransition(state, 0.25, out), true);
  assert.ok(Math.abs(out.x - 1) < 1e-9);
  assert.ok(Math.abs(out.y) < 1e-9);
  assert.ok(Math.abs(out.z - -0.5) < 1e-9);
  assert.ok(Math.abs(out.yaw - Math.PI / 2) < 1e-9);
  // Sisa waktu: mendarat persis di dudukan & animasi selesai.
  assert.equal(stepSeatTransition(state, 0.25, out), false);
  assert.equal(out.x, 2);
  assert.equal(out.y, 0);
  assert.equal(out.z, -1);
  assert.equal(out.yaw, Math.PI);
  assert.equal(state.active, false);
});

test('animasi duduk: putaran badan lewat jalur terdekat & bisa dibatalkan saat berdiri', () => {
  const state = createSeatTransitionState();
  startSeatTransition(state, { x: 5, y: 0, z: 5 }, 3.0, { x: 5, y: 0, z: 5, yaw: -3.0 }, 1);
  const out = freshPose();
  assert.equal(stepSeatTransition(state, 0.5, out), true);
  // Selisih -6 rad dipendekkan jadi +0.283 rad → berputar lewat π, bukan lewat 0.
  assert.ok(out.yaw > 3.0 && out.yaw < 3.2);
  stopSeatTransition(state);
  assert.equal(state.active, false);
  assert.equal(stepSeatTransition(state, 0.5, out), false);
});
