import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { computeDesiredCamera, type CameraView } from '../src/controls/camera.ts';
import { LAKE_WALK_BOUNDS } from '../src/game/sideZone/lakeMapLayout.ts';
import { ActorShadowClock } from '../src/world/actorShadowClock.ts';

const market = { minX: -22.2, maxX: 22, minZ: -5, maxZ: 17.5 };
const pose = () => ({ pos: new Vector3(), look: new Vector3() });
function viewAt(x: number, z: number, yaw: number, zoom: number, bounds: CameraView['customWalkBounds']): CameraView {
  return {
    cameraMode: 'third_person', playerPos: new Vector3(x, 0.34, z),
    isoYaw: yaw, isoPitch: 0.66, yaw, pitch: -0.22, isoZoom: zoom,
    laundryCamView: 'free', customWalkBounds: bounds,
  };
}

for (const zoom of [0.65, 1, 1.85]) {
  test('lake tread never overtakes the camera on the north pier, zoom ' + zoom, () => {
    const view = viewAt(8, -23, Math.PI, zoom, LAKE_WALK_BOUNDS);
    const camera = new PerspectiveCamera(58, 844/390, 0.35, 185);
    const desired = computeDesiredCamera(view, false, pose());
    const target = desired.look.clone();
    camera.position.copy(desired.pos);
    camera.lookAt(target);
    const last = camera.quaternion.clone();
    for (let i = 0; i < 105; i++) {
      view.playerPos.z += 4.6 / 30;
      computeDesiredCamera(view, false, desired);
      camera.position.lerp(desired.pos, 8/30);
      target.lerp(desired.look, 10/30);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      assert.ok(last.angleTo(camera.quaternion) < 0.01);
      last.copy(camera.quaternion);
      const screen = view.playerPos.clone().add(new Vector3(0,1,0)).project(camera);
      assert.ok(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1 && Math.abs(screen.z) < 1);
    }
  });

  test('side zones preserve outdoor framing at room thresholds and path ends, zoom ' + zoom, () => {
    for (const bounds of [LAKE_WALK_BOUNDS, market]) {
      for (const cameraMode of ['isometric', 'third_person'] as const) {
        const view = { ...viewAt(0, -3.3, 0, zoom, bounds), cameraMode };
        const start = computeDesiredCamera(view, false, pose()).pos.sub(view.playerPos);
        view.playerPos.z = -3.5;
        const end = computeDesiredCamera(view, true, pose()).pos.sub(view.playerPos);
        assert.ok(start.distanceTo(end) < 1e-6);
      }
      for (const yaw of [0, Math.PI, -Math.PI/2, Math.PI/2]) {
        const view = viewAt(bounds.minX, bounds.minZ, yaw, zoom, bounds);
        const start = computeDesiredCamera(view, false, pose()).pos.sub(view.playerPos);
        view.playerPos.set(bounds.maxX, 0, bounds.maxZ);
        const end = computeDesiredCamera(view, false, pose()).pos.sub(view.playerPos);
        assert.ok(start.distanceTo(end) < 1e-6);
      }
    }
  });
}

test('kos rooms and laundry retain their close framing', () => {
  const view = { ...viewAt(0, 0, 0, 1, null), cameraMode: 'isometric' as const };
  const distance = (laundry: boolean) => computeDesiredCamera(view, laundry, pose()).pos.distanceTo(view.playerPos);
  assert.ok(Math.abs(distance(false) - 14.5) < 1e-6);
  assert.ok(Math.abs(distance(true) - 8.12) < 1e-6);
  view.playerPos.z = -5;
  assert.ok(Math.abs(distance(false) - 8.12) < 1e-6);
});

test('phone shadow cadence is driven by sprint state at 30, 45 and 60 Hz', () => {
  for (const hz of [30, 45, 60]) {
    for (const sprint of [true, false]) {
      const clock = new ActorShadowClock();
      const scheduled = [];
      for (let i = 1; i <= 90; i++) if (clock.tick(1/hz, true, sprint, true)) scheduled.push(i);
      assert.equal(scheduled[0], 1);
      assert.equal(scheduled[1] - scheduled[0], Math.ceil(hz * (sprint ? 0.14 : 0.25)));
      if (hz === 30) assert.equal(scheduled.length, sprint ? 18 : 12);
      assert.ok(clock.tick(1/hz, true, false, false));
      assert.equal(clock.tick(1/hz, true, false, false), false);
      assert.ok(clock.tick(1/hz, true, false, true));
    }
  }
});
