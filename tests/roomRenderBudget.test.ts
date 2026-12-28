import { disposeObject3D } from '../src/world/disposeObject.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RoomFrontRows } from '../src/world/roomFrontRows.ts';
import { RoomAmbientDetails } from '../src/world/roomAmbientDetails.ts';
import { roomDoorOpenForView, showRoomDetails } from '../src/world/roomDetailVisibility.ts';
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

test('either swing direction reveals the interior, leaving closed doors culled', () => {
  assert.equal(roomDoorOpenForView(0), false);
  for (const sign of [-1, 1]) {
    assert.equal(roomDoorOpenForView(sign * 0.04), false);
    assert.equal(roomDoorOpenForView(sign * 0.06), true);
    assert.equal(roomDoorOpenForView(sign * Math.PI / 2), true);
  }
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

test('ambient room batches share two textures, follow visibility and release resources once', t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const ctx = new Proxy({}, { get: () => () => undefined });
  Object.defineProperty(globalThis, 'document', {
    configurable: true, value: { createElement: () => ({ getContext: () => ctx }) },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else Reflect.deleteProperty(globalThis, 'document');
  });
  const kit = new RoomAmbientDetails();
  const scene = new THREE.Scene();
  const rooms: THREE.Group[] = [];
  const batches: THREE.InstancedMesh[] = [];
  for (let row = 0; row < 4; row++) {
    const floor = new THREE.Group();
    scene.add(floor);
    const vip = row >= 2;
    for (let i = 0; i < 3; i++) {
      const details = new THREE.Group();
      floor.add(details);
      rooms.push(details);
      kit.mount(floor, details, (i - 1) * 4 + (vip ? 14.5 : 0), row % 2 * 3.18, vip ? -9.35 : -8.15);
    }
    const parts = floor.children.filter(child => child instanceof THREE.InstancedMesh);
    assert.equal(parts.length, 3);
    batches.push(...parts);
  }
  const textures = new Set<THREE.Texture>();
  const geometry = new Set<THREE.BufferGeometry>();
  for (const mesh of batches) {
    assert.equal(mesh.count, 3);
    assert.ok(!mesh.castShadow);
    geometry.add(mesh.geometry);
    if (!Array.isArray(mesh.material) && 'map' in mesh.material && mesh.material.map instanceof THREE.Texture) {
      textures.add(mesh.material.map);
    }
  }
  assert.equal(geometry.size, 3);
  assert.equal(textures.size, 2);
  assert.equal(kit.sunShaftMats.length, 1);
  const triangles = () => batches.reduce((sum, mesh) =>
    sum + (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) * mesh.count / 3, 0);
  assert.equal(triangles(), 144);
  for (const room of rooms) room.visible = false;
  kit.rows.sync();
  assert.equal(triangles(), 0);
  rooms[11].visible = true;
  kit.rows.sync();
  assert.equal(triangles(), 12);
  const wall = batches.find(mesh => mesh.count && !Array.isArray(mesh.material) && mesh.material.alphaTest > 0);
  assert.ok(wall);
  const pose = new THREE.Matrix4();
  wall.getMatrixAt(0, pose);
  assert.ok(new THREE.Vector3().setFromMatrixPosition(pose).distanceTo(new THREE.Vector3(18.5, 3.18, -9.22)) < 1e-5);
  const version = wall.instanceMatrix.version;
  kit.rows.sync();
  assert.equal(wall.instanceMatrix.version, version);
  let released = 0;
  for (const texture of textures) texture.addEventListener('dispose', () => released++);
  for (const geo of geometry) geo.addEventListener('dispose', () => released++);
  kit.rows.clear();
  disposeObject3D(scene);
  assert.equal(released, 5);
});
