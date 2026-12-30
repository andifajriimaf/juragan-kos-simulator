import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { KosInstancePass } from '../src/world/kosInstancePass.ts';
import { KosScene } from '../src/world/kosScene.ts';

function fixture() {
  const scene = new KosScene(), shop = new THREE.Group();
  const prop = new THREE.Mesh(new THREE.BoxGeometry(.5, .5, .5), new THREE.MeshStandardMaterial());
  prop.position.set(2, 1.5, 0);
  scene.add(shop);
  shop.add(prop);
  return {scene, shop, prop};
}

test('unchanged automatic transforms skip composition but parents, pivots, moves and explicit updates propagate', () => {
  const {scene, shop, prop} = fixture();
  const root = scene.updateMatrixWorld, original = prop.updateMatrix;
  const compose = prop.matrix.compose;
  let calls = 0;
  prop.matrix.compose = function (...args) {
    calls++;
    return compose.apply(this, args);
  };
  const pass = new KosInstancePass(scene, []);
  scene.updateMatrixWorld();
  scene.updateMatrixWorld();
  assert.equal(calls, 1);
  shop.position.x = 10;
  scene.updateMatrixWorld();
  assert.equal(prop.matrixWorld.elements[12], 12);
  assert.equal(calls, 1);
  prop.rotation.y = .25;
  prop.scale.y = 2;
  prop.position.z = 2;
  scene.updateMatrixWorld();
  assert.equal(calls, 2);
  const moved = prop.matrixWorld.clone();
  scene.updateMatrixWorld(true);
  assert.ok(prop.matrixWorld.equals(moved));
  assert.equal(calls, 3);
  scene.updateMatrixWorld();
  prop.pivot = new THREE.Vector3(1, 0, 0);
  scene.updateMatrixWorld();
  assert.ok(!prop.matrixWorld.equals(moved));
  prop.pivot = null;
  prop.updateWorldMatrix(true, false);
  scene.updateMatrixWorld();
  assert.ok(prop.matrixWorld.equals(moved));
  scene.add(prop);
  scene.updateMatrixWorld();
  assert.equal(prop.matrixWorld.elements[12], 2);
  pass.dispose();
  assert.equal(scene.updateMatrixWorld, root);
  assert.equal(prop.updateMatrix, original);
});

test('actor position queries preserve static world matrices and replay a changed ancestor', () => {
  const {scene, shop, prop} = fixture();
  const pass = new KosInstancePass(scene, []);
  let updates = 0;
  const multiply = prop.matrixWorld.multiplyMatrices;
  prop.matrixWorld.multiplyMatrices = function (...args) {
    updates++;
    return multiply.apply(this, args);
  };
  const scratch = new THREE.Vector3();
  scene.updateMatrixWorld();
  shop.getWorldPosition(scratch);
  scene.updateMatrixWorld();
  assert.equal(updates, 1);
  shop.position.x = 5;
  shop.getWorldPosition(scratch);
  scene.updateMatrixWorld();
  assert.equal(updates, 2);
  assert.equal(prop.matrixWorld.elements[12], 7);
  pass.dispose();
});

test('a shop rebuild releases transform hooks and returning from the owner room refreshes the yard', () => {
  const {scene, shop, prop} = fixture();
  const room = new THREE.Group(), player = new THREE.Group();
  scene.add(room, player);
  const original = prop.updateMatrix;
  const pass = new KosInstancePass(scene, [shop, room, player]);
  pass.replaceShop(shop);
  assert.notEqual(prop.updateMatrix, original);
  scene.updateMatrixWorld();
  scene.showOwnerRoom(room, player);
  shop.position.x = 8;
  scene.updateMatrixWorld();
  scene.showExterior();
  assert.equal(prop.matrixWorld.elements[12], 10);
  shop.clear();
  pass.replaceShop(shop);
  assert.equal(prop.updateMatrix, original);
  pass.dispose();
});
