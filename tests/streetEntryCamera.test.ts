import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { alignStreetEntryCamera, computeDesiredCamera } from '../src/controls/camera.ts';
import { CAMERA_PRESETS, cameraPresetZoom } from '../src/controls/cameraPresets.ts';
import type { CameraDistancePreset } from '../src/types.ts';

for (const destination of ['market', 'kos'] as const) {
  const market = destination === 'market';
  for (const cameraMode of ['third_person', 'isometric'] as const) {
    for (const preset of CAMERA_PRESETS) {
      test(`gapura menuju ${destination}, ${cameraMode}, ${preset.id}`, () => {
        let cancelled = false;
        const view = {
          cameraMode, cameraPreset: preset.id, laundryCamView: 'free' as const,
          playerPos: market ? new Vector3(-18.8, 0, 6.1) : new Vector3(33.5, 0, 6.25),
          customWalkBounds: market ? { minX: -22.2, maxX: 22, minZ: -5, maxZ: 17.5 } : null,
          isoYaw: 3, isoPitch: 0.36, yaw: 0, pitch: 0.4, isoZoom: 1.85,
          cancelAutoCamera() { cancelled = true; },
          setCameraPreset(id: CameraDistancePreset, instant: boolean) {
            assert.ok(instant);
            this.isoZoom = cameraPresetZoom(id);
          },
        };
        alignStreetEntryCamera(view, destination);
        assert.ok(cancelled);
        assert.equal(view.isoZoom, preset.zoom);
        const { pos, look } = computeDesiredCamera(view, false, { pos: new Vector3(), look: new Vector3() });
        assert.ok(market ? pos.x < view.playerPos.x : pos.x > view.playerPos.x);
        const camera = new PerspectiveCamera(cameraMode === 'isometric' ? 35 : 58, 2622 / 1206, 0.1, 100);
        camera.position.copy(pos);
        camera.lookAt(look);
        camera.updateMatrixWorld();
        for (const y of [0.9, 1.75]) {
          const point = view.playerPos.clone().setY(y);
          const screen = point.clone().project(camera);
          assert.ok(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1 && Math.abs(screen.z) < 1);
        }
        if (cameraMode === 'isometric') {
          // Atap gapura menjorok sekitar 0,8 m ke arah pemain.
          const edge = market ? -20.8 : 34.7;
          const t = (edge - view.playerPos.x) / (pos.x - view.playerPos.x);
          assert.ok(t > 1 || t * pos.y > 4.6);
        }
      });
    }
  }
}
