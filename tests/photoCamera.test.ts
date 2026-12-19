import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PHOTO_CAM_MAX_DIST,
  PHOTO_CAM_MAX_PITCH,
  PHOTO_CAM_MIN_DIST,
  PHOTO_CAM_MIN_PITCH,
  beginPhotoCamera,
  computePhotoCameraPose,
  createPhotoCameraState,
  orbitPhotoCamera,
  panPhotoCamera,
  raisePhotoCamera,
  zoomPhotoCamera,
  type PhotoVec3,
} from '../src/controls/photoCamera.ts';

function vec(x = 0, y = 0, z = 0): PhotoVec3 {
  return { x, y, z };
}

test('kamera bebas mulai dari pose kamera sekarang tanpa lompatan', () => {
  const state = createPhotoCameraState();
  assert.equal(state.active, false);

  // Kamera gameplay isometrik: di atas-depan pemain, memandang pemain.
  const camX = 7.5, camY = 9.5, camZ = 12.2;
  const lookX = 0, lookY = 1, lookZ = 2;
  beginPhotoCamera(state, camX, camY, camZ, lookX, lookY, lookZ);
  assert.equal(state.active, true);

  const pos = vec();
  const look = vec();
  computePhotoCameraPose(state, pos, look);
  assert.ok(Math.abs(pos.x - camX) < 0.001);
  assert.ok(Math.abs(pos.y - camY) < 0.001);
  assert.ok(Math.abs(pos.z - camZ) < 0.001);
  assert.deepEqual(look, { x: lookX, y: lookY, z: lookZ });

  // Titik fokus tetap di pemain; jarak awal sama dengan jarak kamera sekarang.
  const dist = Math.hypot(camX - lookX, camY - lookY, camZ - lookZ);
  assert.ok(Math.abs(state.dist - dist) < 0.001);
});

test('orbit memutar yaw dan mengunci pitch di batas aman', () => {
  const state = createPhotoCameraState();
  beginPhotoCamera(state, 0, 6, 10, 0, 1, 0);
  const yaw0 = state.yaw;
  orbitPhotoCamera(state, 0.5, 0.2);
  assert.ok(Math.abs(state.yaw - (yaw0 + 0.5)) < 1e-9);
  assert.ok(state.pitch > PHOTO_CAM_MIN_PITCH);

  orbitPhotoCamera(state, 0, 99);
  assert.equal(state.pitch, PHOTO_CAM_MAX_PITCH);
  orbitPhotoCamera(state, 0, -99);
  assert.equal(state.pitch, PHOTO_CAM_MIN_PITCH);

  // State nonaktif tidak berubah (aman dipanggil dari input kapan saja).
  const idle = createPhotoCameraState();
  orbitPhotoCamera(idle, 1, 1);
  assert.equal(idle.yaw, 0);
  assert.equal(idle.pitch, 0.45);
});

test('zoom mengubah jarak dalam batas min/max', () => {
  const state = createPhotoCameraState();
  beginPhotoCamera(state, 0, 6, 10, 0, 1, 0);
  const start = state.dist;
  zoomPhotoCamera(state, 0.5);
  assert.ok(Math.abs(state.dist - start * 0.5) < 1e-9);
  zoomPhotoCamera(state, 0.001);
  assert.equal(state.dist, PHOTO_CAM_MIN_DIST);
  zoomPhotoCamera(state, 1000);
  assert.equal(state.dist, PHOTO_CAM_MAX_DIST);
  // Faktor tidak valid diabaikan.
  zoomPhotoCamera(state, 0);
  zoomPhotoCamera(state, Number.NaN);
  assert.equal(state.dist, PHOTO_CAM_MAX_DIST);
});

test('geser fokus mengikuti arah kamera dan naik-turun fokus dibatasi', () => {
  const state = createPhotoCameraState();
  // Kamera di sisi +z menghadap -z (yaw 0).
  beginPhotoCamera(state, 0, 6, 10, 0, 1, 0);
  state.yaw = 0;
  state.targetX = 0;
  state.targetZ = 0;
  panPhotoCamera(state, 1, 0);
  assert.ok(Math.abs(state.targetX - 1) < 1e-9);
  assert.ok(Math.abs(state.targetZ) < 1e-9);
  panPhotoCamera(state, 0, 1);
  assert.ok(Math.abs(state.targetX - 1) < 1e-9);
  assert.ok(Math.abs(state.targetZ + 1) < 1e-9);

  raisePhotoCamera(state, 99);
  assert.ok(state.targetY <= 11);
  raisePhotoCamera(state, -99);
  assert.ok(state.targetY >= 0.25);
});

test('posisi kamera bebas selalu di atas titik fokus dan tidak menembus tanah', () => {
  const state = createPhotoCameraState();
  beginPhotoCamera(state, 0, 6, 10, 0, 1, 0);
  state.pitch = PHOTO_CAM_MIN_PITCH;
  state.dist = PHOTO_CAM_MIN_DIST;
  const pos = vec();
  const look = vec();
  computePhotoCameraPose(state, pos, look);
  assert.ok(pos.y > look.y);
  assert.ok(pos.y > 0);
  assert.deepEqual(look, { x: state.targetX, y: state.targetY, z: state.targetZ });
});
