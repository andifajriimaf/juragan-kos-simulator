import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { computeDesiredCamera, type CameraView } from '../src/controls/camera.ts';
import { ownerRoomSize, getOwnerRoomWalkBounds, OWNER_ROOM_ORIGIN_X, OWNER_ROOM_ORIGIN_Z, OWNER_ROOM_HALF_WIDTH, OWNER_ROOM_HALF_DEPTH, OWNER_ROOM_ANNEX_WIDTH } from '../src/game/core/ownerRoom.ts';
import { KosTreeBatches } from '../src/world/kosTreeBatches.ts';

test('owner diorama centres wide shots across all house sizes without changing the close camera', () => {
  const out = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const player = new THREE.Vector3();
  const view: CameraView = {
    playerPos: player, cameraMode: 'isometric', isoZoom: 0.8, isoYaw: 0.6,
    isoPitch: 0.7, yaw: 0, pitch: 0, laundryCamView: 'free',
  };
  let lastDistance = 0;
  for (const tier of [1, 2, 3, 4] as const) {
    const bounds = getOwnerRoomWalkBounds(tier);
    player.set(bounds.maxX - 0.1, 0, bounds.maxZ - 0.1);
    const room = { ...view, customWalkBounds: bounds };
    computeDesiredCamera(room, false, out);
    assert.equal(out.look.x, player.x);
    computeDesiredCamera({ ...room, isoZoom: 1.85 }, false, out);
    assert.equal(out.look.x, (bounds.minX + bounds.maxX) / 2);
    assert.equal(out.look.z, (bounds.minZ + bounds.maxZ) / 2);
    const distance = out.pos.distanceTo(out.look);
    assert.ok(distance > lastDistance, 'larger houses allow wider shots');
    lastDistance = distance;
    player.x = bounds.minX + 0.1;
    computeDesiredCamera({ ...room, isoZoom: 1.85 }, false, out);
    assert.equal(out.look.x, (bounds.minX + bounds.maxX) / 2);
    assert.ok(Math.abs(out.pos.distanceTo(out.look) - distance) < 1e-8);
  }
  // Identical coordinates in a different map must not activate owner framing.
  computeDesiredCamera({ ...view, isoZoom: 1.85, customWalkBounds: { ...getOwnerRoomWalkBounds(1) } }, false, out);
  assert.equal(out.look.x, player.x);
});

test('max zoom fits the entire owner-room shell across camera angles on HP landscape', () => {
  const camera = new THREE.PerspectiveCamera(35, 844 / 390, 0.35, 100);
  const out = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  for (const tier of [1, 2, 3, 4] as const) {
    const bounds = getOwnerRoomWalkBounds(tier);
    for (let i = 0; i < 16; i++) {
      for (const pitch of [0.58, 0.7, 0.88]) {
        computeDesiredCamera({
          playerPos: new THREE.Vector3(bounds.maxX - 0.1, 0, bounds.maxZ - 0.1),
          camera, cameraMode: 'isometric', isoZoom: 1.85, isoYaw: i * Math.PI / 8,
          isoPitch: pitch, yaw: 0, pitch: 0, laundryCamView: 'free', customWalkBounds: bounds,
        }, false, out);
        camera.position.copy(out.pos);
        camera.lookAt(out.look);
        camera.updateMatrixWorld();
        for (const x of [OWNER_ROOM_ORIGIN_X - OWNER_ROOM_HALF_WIDTH, OWNER_ROOM_ORIGIN_X + OWNER_ROOM_HALF_WIDTH + (tier - 1) * OWNER_ROOM_ANNEX_WIDTH]) {
          for (const z of [OWNER_ROOM_ORIGIN_Z + ownerRoomSize(tier).back, OWNER_ROOM_ORIGIN_Z + OWNER_ROOM_HALF_DEPTH]) {
            for (const y of [0, 3]) {
              const screen = new THREE.Vector3(x, y, z).project(camera);
              assert.ok(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1, 'room corner fits in viewport');
            }
          }
        }
      }
    }
  }
});

test('render-time tree batching cannot resurrect exterior trees or shadow counts while inside', () => {
  const scene = new THREE.Scene();
  const batches = new KosTreeBatches(scene);
  const camera = new THREE.PerspectiveCamera(60, 2, 0.1, 60);
  const geometry = new THREE.BoxGeometry();
  const material = new THREE.MeshStandardMaterial({ name: 'cozy_leaf' });
  const mount = new THREE.Group();
  const tree = new THREE.Mesh(geometry, material);
  tree.castShadow = true;
  mount.position.z = -6;
  scene.add(mount.add(tree));
  batches.add([mount]);
  scene.updateMatrixWorld();
  batches.sync(camera, true);
  const batch = scene.getObjectByName('kos-tree-cozy_leaf');
  assert.ok(batch instanceof THREE.InstancedMesh && batch.visible);
  batches.setSuspended(true);
  batches.sync(camera, true);
  assert.equal(batch.visible, false);
  // A seasonal asset may finish loading while the player is indoors.
  batches.addSeasonal([mount]);
  batches.sync(camera, true);
  assert.ok(scene.children.filter(o => o instanceof THREE.InstancedMesh).every(o => !o.visible));
  batches.setSuspended(false);
  batches.sync(camera, true);
  assert.equal(batch.visible, true);
  assert.equal(batch.count, 1);
  batches.dispose();
  geometry.dispose();
  material.dispose();
});
