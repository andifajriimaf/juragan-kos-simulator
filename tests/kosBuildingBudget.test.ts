import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CloudSystem } from '../src/world/clouds.ts';
import { buildMapHorizon } from '../src/world/mapHorizon.ts';
import { buildRoomShellAndBathroom, type RoomShellBuilderHost } from '../src/world/roomShellBuilder.ts';
import { updateWallCutawayState } from '../src/world/wallCutaway.ts';
import { batchBuildingBoxes } from '../src/world/buildingBoxBatch.ts';
import { stepCameraOcclusionFade, type CameraOcclusionHost } from '../src/world/cameraOcclusionSystem.ts';

function budget(root: THREE.Object3D) {
  let calls = 0;
  let triangles = 0;
  root.traverseVisible(mesh => {
    if (!(mesh instanceof THREE.Mesh) || !mesh.material.visible) return;
    const count = mesh instanceof THREE.InstancedMesh ? mesh.count : 1;
    calls++;
    triangles += count * (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
  });
  return { calls, triangles };
}

test('kos retains all cloud puffs and four horizon draws', () => {
  const scene = new THREE.Scene();
  const clouds = new CloudSystem();
  clouds.build(scene);
  const puffs = scene.children[0];
  assert.ok(puffs instanceof THREE.InstancedMesh);
  assert.equal(puffs.count, 54);
  assert.deepEqual(budget(scene), { calls: 1, triangles: 4320 });
  clouds.dispose();
  buildMapHorizon(scene, 'kos');
  const horizon = budget(scene);
  assert.equal(horizon.calls, 4);
  assert.ok(horizon.triangles <= 7200);
});

test('facade boxes keep local transforms and fade individually before rebatching', () => {
  const scene = new THREE.Scene();
  const house = new THREE.Group();
  house.rotation.y = Math.PI;
  scene.add(house);
  const mat = new THREE.MeshStandardMaterial();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 0.1), mat);
  wall.position.set(0, 1.5, 0);
  const other = wall.clone();
  other.position.x = 4;
  house.add(wall, other);
  batchBuildingBoxes(house);
  scene.updateMatrixWorld(true);
  const batch = house.children.find(o => o instanceof THREE.InstancedMesh);
  assert.ok(batch instanceof THREE.InstancedMesh);
  const pose = new THREE.Matrix4();
  batch.getMatrixAt(1, pose);
  assert.equal(pose.elements[12], 4);
  assert.equal(pose.elements[5], 3);
  const host: CameraOcclusionHost = {
    scene, playerRoot: new THREE.Group(), rainGroup: new THREE.Group(), puddlesGroup: new THREE.Group(),
    snowGroup: null, snowCoverGroup: null, customPlantsGroup: new THREE.Group(), groundPlane: new THREE.Mesh(),
    isMobileGpu: true, occRaycaster: new THREE.Raycaster(), occDir: new THREE.Vector3(),
    occTarget: new THREE.Vector3(), occWorldPos: new THREE.Vector3(),
    lastOccCamPos: new THREE.Vector3(), lastOccPlayerPos: new THREE.Vector3(),
    occludingMeshes: new Set(), occlusionMissStreak: new Map(), occlusionCandidates: [],
    occlusionCandidatePos: new Float32Array(0), occFrameCount: 0, occlusionCacheDirty: true,
  };
  const player = new THREE.Vector3(0, 0, -2);
  const cam = new THREE.Vector3(0, 1.5, 2);
  stepCameraOcclusionFade(host, cam, player);
  assert.ok(wall.material.opacity < 1);
  assert.equal(other.material, mat);
  assert.equal(budget(scene).calls, 2);
  cam.z = -4;
  // Stop immediately once the camera is clear, including on a throttled mobile frame.
  for (let i = 0; i < 96; i++) stepCameraOcclusionFade(host, cam, player);
  assert.equal(wall.material, mat);
  assert.equal(budget(scene).calls, 1);
});

test('three rooms share slabs but keep paint, cutaways, door pivots and colliders independent', t => {
  Object.defineProperty(globalThis, 'document', { configurable: true,
    value: { createElement: () => ({ getContext: () => null }) } });
  t.after(() => { Reflect.deleteProperty(globalThis, 'document'); });
  const parent = new THREE.Group();
  const mats = new Map<number, THREE.Material>();
  const host: RoomShellBuilderHost = {
    isAndroidGpu: true, vipBedFloorTex: new THREE.Texture(), interactables: [], colliders: [],
    mat(color) {
      const mat = mats.get(color) ?? new THREE.MeshLambertMaterial({ color });
      mats.set(color, mat);
      return mat;
    },
    addBox(w, h, d, x, y, z, material, root = parent, cast = true, receive = true) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = cast && Math.max(w, h, d) >= 1.5;
      mesh.receiveShadow = receive;
      root.add(mesh);
      return mesh;
    },
  };
  const rooms = [0, 1, 2].map(idx => buildRoomShellAndBathroom(host, {
    cx: idx * 4, idx, roomNum: 101 + idx, parent, baseY: 0, addColliders: true, floor: 1, block: 'A',
  }));
  assert.deepEqual(budget(parent), { calls: 12, triangles: 780 });
  assert.notEqual(rooms[0].wallMat, rooms[1].wallMat);
  assert.equal(host.interactables.length, 3);
  for (const [i, room] of rooms.entries()) {
    assert.equal(host.interactables[i].parent, room.bathDoorPivot);
    assert.ok(host.colliders.some(c => c.bathDoorRoomIndex === i));
  }
  const row = parent.getObjectByName('bath-door-row');
  assert.ok(row instanceof THREE.InstancedMesh);
  assert.equal(row.count, 3);
  const pose = new THREE.Matrix4();
  const panel = host.interactables[0];
  assert.ok(panel instanceof THREE.Mesh);
  const material = panel.material;
  const first = rooms[0];
  first.bathDoorPivot.rotation.y = Math.PI / 2;
  parent.updateMatrixWorld(true);
  row.getMatrixAt(0, pose);
  assert.ok(Math.abs(pose.elements[0]) < 1e-6);
  row.getMatrixAt(1, pose);
  assert.equal(pose.elements[0], 1);
  const center = panel.getWorldPosition(new THREE.Vector3());
  const ray = new THREE.Raycaster(center.clone().add(new THREE.Vector3(1, 0, 0)), new THREE.Vector3(-1, 0, 0));
  assert.ok(ray.intersectObject(panel).length > 0);
  panel.material = material.clone();
  panel.material.transparent = true;
  parent.updateMatrixWorld(true);
  row.getMatrixAt(0, pose);
  assert.equal(pose.determinant(), 0);
  assert.ok(panel.material.visible);
  panel.material.dispose();
  panel.material = material;
  first.bathDoorPivot.rotation.y = 0;
  parent.updateMatrixWorld(true);
  row.getMatrixAt(0, pose);
  assert.equal(pose.determinant(), 1);
  const camera = new THREE.Vector3(-4, 1.6, -5);
  const player = new THREE.Vector3(0, 0, -5);
  const world = {
    currentSideBusiness: '', laundryBackWall: null, laundryRightWall: null, laundryLeftWallGroup: null,
    roofGroup: new THREE.Group(), blockBRoof: new THREE.Group(), ceilingMesh: new THREE.Mesh(),
    rooms: [{ ...first, block: 'A' as const, floor: 1 as const, centerX: 0, frontWallGroup: new THREE.Group() }],
  };
  updateWallCutawayState(world, camera, player, false, true, 1);
  assert.equal(first.leftWallMesh.visible, false);
  assert.equal(budget(parent).triangles, 768);
  camera.set(0, 1.6, 1);
  updateWallCutawayState(world, camera, player, false, true, 1);
  assert.deepEqual(budget(parent), { calls: 12, triangles: 780 });
});
