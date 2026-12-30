import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { KosScene } from '../src/world/kosScene.ts';
import { KosInstancePass } from '../src/world/kosInstancePass.ts';
import { KosShadowVolume } from '../src/world/kosShadowVolume.ts';
import { actorViews } from '../src/world/characters/actorLod.ts';

test('owner room keeps player bones, light and decor current while the yard moves off screen', () => {
  const scene = new KosScene();
  const room = new THREE.Group(), player = new THREE.Group(), yard = new THREE.Group();
  const chair = new THREE.Mesh(), npc = new THREE.Group(), bone = new THREE.Bone();
  const sun = new THREE.DirectionalLight();
  const closed = new THREE.Group();
  closed.visible = room.visible = false;
  room.add(chair);
  yard.add(npc);
  player.add(bone);
  scene.add(room, player, yard, closed, sun);
  scene.updateMatrixWorld();
  for (let i = 1; i <= 4; i++) {
    scene.showOwnerRoom(room, player);
    scene.position.x = i;
    chair.position.x = 2;
    player.position.x = 3;
    bone.position.x = 4;
    sun.position.x = 5;
    yard.position.x = 6;
    npc.position.x += 1;
    const previous = npc.matrixWorld.elements[12];
    const late = new THREE.Group();
    scene.add(late);
    scene.showOwnerRoom(room, player);
    scene.updateMatrixWorld();
    assert.ok(room.visible && !yard.visible && !late.visible && sun.visible);
    assert.equal(npc.matrixWorld.elements[12], previous);
    assert.equal(chair.matrixWorld.elements[12], i + 2);
    assert.equal(bone.matrixWorld.elements[12], i + 7);
    assert.equal(sun.matrixWorld.elements[12], i + 5);
    scene.showExterior();
    scene.showExterior();
    assert.ok(!room.visible && yard.visible && late.visible && !closed.visible);
    assert.equal(npc.matrixWorld.elements[12], 6 + 2 * i, 'ready before first outside frame');
    scene.remove(late);
  }
});

test('replacement room, explicit matrix updates and exit before the next frame', () => {
  const scene = new KosScene();
  const old = new THREE.Group(), next = new THREE.Group(), player = new THREE.Group(), yard = new THREE.Group();
  scene.add(old, player, yard);
  scene.showOwnerRoom(old, player);
  const departing = new THREE.Group();
  scene.add(departing);
  scene.showOwnerRoom(old, player);
  assert.equal(departing.visible, false);
  departing.removeFromParent();
  assert.equal(departing.visible, true);
  departing.visible = false;
  scene.remove(old);
  scene.add(next);
  scene.showOwnerRoom(next, player);
  yard.position.z = 17;
  scene.updateMatrixWorld(true);
  assert.equal(yard.matrixWorld.elements[14], 17);
  assert.ok(next.visible && !yard.visible);
  scene.showExterior();
  assert.ok(!next.visible && yard.visible && !scene.inOwnerRoom);
  assert.equal(departing.visible, false, 'do not change objects that have left the scene');
});

test('exterior render filters stop indoors and resume with the original scene hooks intact', () => {
  const scene = new KosScene(), camera = new THREE.PerspectiveCamera();
  const room = new THREE.Group(), player = new THREE.Group(), sun = new THREE.DirectionalLight();
  scene.add(room, player, sun);
  let frames = 0;
  scene.onBeforeRender = () => { frames++; };
  const volume = new KosShadowVolume(sun, scene);
  const pass = new KosInstancePass(scene, [room, player], volume);
  const renderer = { shadowMap: { enabled: false } };
  scene.showOwnerRoom(room, player);
  for (const inside of [true, false]) {
    if (!inside) scene.showExterior();
    scene.updateMatrixWorld();
    Reflect.apply(scene.onBeforeRender, scene, [renderer, scene, camera]);
    assert.equal(actorViews.has(camera), !inside);
    Reflect.apply(scene.onAfterRender, scene, [renderer, scene, camera]);
    assert.equal(actorViews.has(camera), false);
  }
  assert.equal(frames, 2);
  pass.dispose();
  volume.dispose();
});
