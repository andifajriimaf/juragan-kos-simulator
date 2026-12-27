import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildMapHorizon, HORIZONS, horizonGround } from '../src/world/mapHorizon.ts';
import { STREET_TRAFFIC_PROFILE, MARKET_TRAFFIC_PROFILE } from '../src/world/roadTraffic.ts';

test('road portals conceal the vehicle before it wraps on both sides', () => {
  for (const [zone, profile] of [['kos', STREET_TRAFFIC_PROFILE], ['market', MARKET_TRAFFIC_PROFILE]] as const) {
    const { end, mouth, z } = HORIZONS[zone];
    assert.ok(end + 2.25 < Math.min(profile.wrapX, profile.respawnFarX));
    const scene = new THREE.Scene();
    buildMapHorizon(scene, zone);
    const hills = scene.getObjectByName('village-hills');
    if (!hills) throw new Error('missing portal');
    for (const sign of [-1, 1]) {
      for (const lane of [-1.75, 1.75]) {
        const ray = new THREE.Raycaster(new THREE.Vector3(sign * (mouth - 1), 1, z + lane),
          new THREE.Vector3(sign, 0, 0));
        const hit = ray.intersectObject(hills)[0];
        assert.ok(hit && Math.abs(Math.abs(hit.point.x) - end) < 0.1);
      }
    }
  }
});

test('side maps preserve grass scale and cover the far fog plane', () => {
  for (const depth of [60, 62]) {
    const geometry = horizonGround(76, depth);
    const uv = geometry.getAttribute('uv');
    const pos = geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Math.abs(pos.getY(i)) > 96 + 30);
      assert.equal(uv.getX(i), pos.getX(i) / 76 + 0.5);
      assert.equal(uv.getY(i), pos.getY(i) / depth + 0.5);
    }
  }
  const scene = new THREE.Scene();
  buildMapHorizon(scene, 'garden');
  assert.ok(HORIZONS.garden.end < 32);
  assert.ok(scene.getObjectByName('roadside-shrubs'));
});
