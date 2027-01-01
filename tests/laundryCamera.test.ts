import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { LaundryCamera } from '../src/controls/laundryCamera.ts';
import { LAUNDRY_LOT, LAUNDRY_BASIC_LOT } from '../src/world/laundryBounds.ts';

for (const luxury of [false, true]) {
  const room = luxury ? LAUNDRY_LOT : LAUNDRY_BASIC_LOT;
  const front = luxury ? 0 : -Math.PI / 2;
  const playerPos = new Vector3(room.centerX + 1, 0, room.centerZ);
  const makeOrbit = () => ({
    isoYaw: 4, isoPitch: 0.45, isoZoom: 1.15, playerPos,
    camera: { aspect: 2 }, cancelAutoCamera() {}, clearZoomTarget() {},
  });
  const title = luxury ? 'mewah' : 'biasa';
  test('Kamera laundry ' + title + ' mengikuti 30%, membatasi geser dan mengembalikan orbit luar', () => {
    const camera = new LaundryCamera();
    const orbit = makeOrbit();
    camera.update(orbit, true, luxury, 0);
    const pose = camera.pose(orbit, { pos: new Vector3(), look: new Vector3() });
    assert.equal(pose.look.x, room.centerX + 0.3);
    assert.equal(orbit.isoPitch, Math.PI / 4);
    orbit.isoYaw += 9;
    orbit.isoPitch -= 2;
    orbit.isoZoom = 0.01;
    camera.update(orbit, true, luxury, 0.016);
    assert.ok(Math.abs(orbit.isoYaw - front - Math.PI / 3) < 1e-6);
    assert.ok(orbit.isoPitch >= 0.61 && orbit.isoZoom >= 0.63);
    camera.view = 'overview';
    camera.update(orbit, true, luxury, 0.016);
    assert.equal(orbit.isoZoom, 1);
    camera.update(orbit, false, luxury, 0.016);
    assert.deepEqual(orbitValues(orbit), orbitValues(makeOrbit()));
  });

  test('Fokus laundry ' + title + ' selesai otomatis dan bisa dibatalkan dengan geser', () => {
    const camera = new LaundryCamera();
    const orbit = makeOrbit();
    camera.update(orbit, true, luxury, 0);
    orbit.isoYaw -= 0.4;
    camera.update(orbit, true, luxury, 0.016);
    const original = orbitValues(orbit);
    for (const shot of ['machines', 'ironing', 'rack', 'counter'] as const) {
      camera.view = shot;
      camera.update(orbit, true, luxury, 0.016);
      assert.equal(camera.view, shot);
      const pose = camera.pose(orbit, { pos: new Vector3(), look: new Vector3() });
      assert.ok(pose.pos.distanceTo(pose.look) < 9);
      camera.update(orbit, true, luxury, 2);
      assert.equal(camera.view, 'free');
      assert.deepEqual(orbitValues(orbit), original);
    }
    camera.view = 'machines';
    orbit.isoYaw += 0.1;
    camera.update(orbit, true, luxury, 0.016);
    assert.equal(camera.view, 'free');
  });
}

function orbitValues(o: { isoYaw: number; isoPitch: number; isoZoom: number }) {
  return [o.isoYaw, o.isoPitch, o.isoZoom];
}
