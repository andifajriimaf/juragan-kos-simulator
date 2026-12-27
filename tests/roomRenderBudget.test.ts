import { disposeObject3D } from '../src/world/disposeObject.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RoomFrontRows } from '../src/world/roomFrontRows.ts';
import { showRoomDetails } from '../src/world/roomDetailVisibility.ts';
import { batchBuildingParts } from '../src/world/ownerHouseBatch.ts';

test('front rows stay per floor, compact hidden rooms and restore exact transforms', () => {
  const rows = new RoomFrontRows();
  const geometry = new THREE.BoxGeometry();
  const material = new THREE.MeshStandardMaterial();
  const floors = [new THREE.Group(), new THREE.Group()];
  const groups = floors.map((floor, level) => [-4, 0, 4].map(x => {
    const front = new THREE.Group();
    front.position.set(x, level * 3.28, -3.5);
    const fixed = new THREE.Mesh(geometry, material);
    fixed.position.set(1.275, 1.71, 0);
    front.add(fixed);
    floor.add(front);
    rows.mount(floor, front, [fixed]);
    return front;
  }));
  const [lower, upper] = floors.map(p => p.children.find(o => o instanceof THREE.InstancedMesh));
  assert.ok(lower && upper);
  assert.equal(lower.count, 3);
  groups[0][1].visible = false;
  rows.sync();
  assert.equal(lower.count, 2);
  assert.equal(upper.count, 3);
  const matrix = new THREE.Matrix4();
  lower.getMatrixAt(1, matrix);
  assert.ok(Math.abs(matrix.elements[12] - 5.275) < 1e-5);
  const version = lower.instanceMatrix.version;
  rows.sync();
  assert.equal(lower.instanceMatrix.version, version);
  for (const front of groups[0]) front.visible = false;
  rows.sync();
  assert.equal(lower.count, 0);
  for (const front of groups[0]) front.visible = true;
  rows.sync();
  assert.equal(lower.count, 3);
  lower.getMatrixAt(1, matrix);
  assert.ok(Math.abs(matrix.elements[12] - 1.275) < 1e-5);
  let disposed = 0;
  lower.addEventListener('dispose', () => disposed++);
  rows.clear();
  for (const floor of floors) disposeObject3D(floor);
  assert.equal(disposed, 1);
});

test('details return for doors, cutaway and nearby camera or player in either block', () => {
  for (const x of [-4, 14.5]) {
    assert.equal(showRoomDetails(true, true, x, 8, x, 3, x), false);
    assert.ok(showRoomDetails(false, true, x, 8, x, 3, x));
    assert.ok(showRoomDetails(true, false, x, 8, x, 3, x));
    assert.ok(showRoomDetails(true, true, x, -1, x, 3, x));
    assert.ok(showRoomDetails(true, true, x, 8, x, -1, x));
  }
});

test('small static trim batches preserve camera obstacles, instances and shared buffers', () => {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial();
  const box = new THREE.BoxGeometry(0.2, 0.2, 0.2);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 0.15), material);
  const instances = new THREE.InstancedMesh(box, material, 4);
  group.add(wall, instances, new THREE.Mesh(box, material), new THREE.Mesh(box, material));
  box.addEventListener('dispose', () => assert.fail('shared box disposed during batching'));
  batchBuildingParts(group);
  assert.equal(group.children.length, 3);
  assert.equal(wall.parent, group);
  assert.equal(instances.parent, group);
  assert.equal(instances.count, 4);
});
