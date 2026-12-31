import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KosTransforms, markRoomInterior } from '../src/world/kosTransforms.ts';
import { behindFront, RoomSight } from '../src/world/roomSight.ts';
import { KosScene } from '../src/world/kosScene.ts';
import { KosShadowVolume } from '../src/world/kosShadowVolume.ts';
import { repaintProgress } from '../src/world/kosUtils.ts';

function box(x: number, z = -7) {
  return new THREE.Box3(new THREE.Vector3(x - 0.15, 0.5, z - 0.25), new THREE.Vector3(x + 0.15, 1.9, z + 0.25));
}

test('room front preserves windows, head-on jamb gaps, near clips and cutaways', () => {
  const eye = new THREE.Vector3(0, 1.6, 14);
  assert.ok(behindFront(box(0), eye, 0, 0, -3.5));
  assert.ok(!behindFront(box(1.5), eye, 0, 0, -3.5));
  assert.ok(!behindFront(box(0.62), eye, 0, 0, -3.5));
  assert.ok(!behindFront(box(0, -3.6), eye, 0, 0, -3.5));
  assert.ok(!behindFront(box(0), eye, 0, 3.18, -3.5));
  const scene = new THREE.Scene(), front = new THREE.Group(), pivot = new THREE.Group();
  const door = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), wall = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 1);
  const frame = wall.clone();
  scene.add(front, pivot, wall, frame);
  front.position.z = -3.5;
  pivot.add(door);
  pivot.position.set(-0.52, 0.16, -3.5);
  door.position.set(0.52, 1.06, 0);
  scene.updateMatrixWorld();
  const sight = new RoomSight(front, wall, frame, pivot, door);
  const near = new THREE.Plane(new THREE.Vector3(0, 0, -1), 13);
  const covered = () => sight.covers(scene, eye, near, box(0));
  assert.ok(covered());
  for (const angle of [-0.1, 0.1]) {
    pivot.rotation.y = angle;
    assert.ok(!covered());
  }
  pivot.rotation.y = 0;
  for (const object of [front, pivot, door, wall, frame]) {
    object.visible = false;
    assert.ok(!covered());
    object.visible = true;
  }
  door.visible = false;
  assert.ok(sight.covers(scene, eye, near, box(0), [door]), "packed panel remains solid");
  door.visible = true;
  door.material.transparent = true;
  assert.ok(!covered());
  door.material.transparent = false;
  near.constant = -3.5;
  assert.ok(!covered());
});

test('stationary shadow omissions are rechecked on orbit and discarded indoors', () => {
  const scene = new KosScene(), player = new THREE.Group(), sun = new THREE.DirectionalLight();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  sun.position.set(0, 20, 0);
  sun.castShadow = true;
  scene.add(sun, player);
  const volume = new KosShadowVolume(sun, scene, player);
  const shadowMap = { type: THREE.PCFShadowMap, enabled: true, needsUpdate: true, autoUpdate: false };
  function draw() {
    camera.updateMatrixWorld();
    Reflect.apply(scene.onBeforeRender, scene, [{ shadowMap }, scene, camera]);
  }
  draw();
  assert.ok(volume.keepExteriorPose(box(0)));
  assert.ok(!volume.keepExteriorPose(box(19)));
  shadowMap.needsUpdate = false;
  draw();
  assert.equal(shadowMap.needsUpdate, false);
  camera.lookAt(19, 1, -7);
  draw();
  assert.ok(shadowMap.needsUpdate);
  assert.ok(!volume.keepExteriorPose(box(-19)));
  shadowMap.needsUpdate = false;
  scene.showOwnerRoom(new THREE.Group(), player);
  draw();
  assert.ok(shadowMap.needsUpdate);
  assert.ok(volume.keepExteriorPose(box(-19)));
  volume.dispose();
});

test('washing and drying reuse only private canvases without replacing shared labels', () => {
  const texts: string[] = [];
  const ctx = {
    clearRect() {}, beginPath() {}, roundRect() {}, fill() {}, stroke() {},
    fillText(value: string) { texts.push(value); },
  };
  const tex = new THREE.CanvasTexture();
  Object.defineProperty(tex, 'image', { value: { getContext: () => ctx } });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
  const update = (text: string) => repaintProgress(sprite, text, '#0284c7');
  assert.equal(update('C 1%'), false);
  tex.userData.machineProgress = true;
  const version = tex.version;
  assert.ok(update('C 5%'));
  assert.ok(update('K 99%'));
  assert.equal(tex.version, version + 2);
  tex.userData.shared = true;
  assert.equal(update('C 6%'), false);
  assert.deepEqual(texts, ['C 5%', 'K 99%']);
  assert.equal(sprite.material.map, tex);
  tex.dispose();
  sprite.material.dispose();
});

test('closed furniture skips traversal but edits, explicit refresh and reopening restore every child', () => {
  const scene = new KosScene(), group = new THREE.Group(), drawer = new THREE.Group();
  const base = group.updateMatrixWorld;
  scene.add(group);
  group.add(drawer);
  markRoomInterior(group);
  const cache = new KosTransforms(scene);
  cache.watch(scene, false);
  cache.watch(group, false);
  cache.watch(drawer, false);
  scene.updateMatrixWorld();
  group.visible = false;
  drawer.position.x = 1;
  scene.updateMatrixWorld();
  assert.equal(drawer.matrixWorld.elements[12], 0);
  scene.updateMatrixWorld(true);
  assert.equal(drawer.matrixWorld.elements[12], 1);
  drawer.position.x = 2;
  scene.updateMatrixWorld();
  group.position.x = 4;
  group.visible = true;
  scene.updateMatrixWorld();
  assert.equal(drawer.matrixWorld.elements[12], 6);
  cache.dispose();
  assert.equal(group.updateMatrixWorld, base);
});
