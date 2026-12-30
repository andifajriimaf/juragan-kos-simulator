import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { KosInstancePass } from '../src/world/kosInstancePass.ts';
import { batchBuildingBoxes, refreshBoxBatch } from '../src/world/buildingBoxBatch.ts';

function fixture() {
  const scene = new THREE.Scene(), shop = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(62, 2, .1, 90);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(.12, 3, 4), new THREE.MeshLambertMaterial());
  wall.position.y = 1.5;
  wall.userData.kosSidePanel = true;
  const prop = new THREE.Mesh(new THREE.BoxGeometry(.5, .5, .5), new THREE.MeshStandardMaterial());
  prop.position.set(2, 1.5, 0);
  prop.castShadow = true;
  camera.position.set(-5, 1.5, 0);
  camera.lookAt(0, 1.5, 0);
  scene.add(wall, shop);
  shop.add(prop);
  const color = new THREE.Frustum();
  const check = (mesh: THREE.Mesh = prop) => {
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    color.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const light = color.clone();
    light.planes[0].constant += 1;
    Reflect.apply(scene.onBeforeRender, scene, [{ shadowMap: {enabled: true, needsUpdate: true} }, scene, camera]);
    try {
      const visible = mesh.intersectsFrustum(color);
      assert.ok(mesh.intersectsFrustum(light), 'the shadow view still sees the caster');
      return visible;
    } finally {
      Reflect.apply(scene.onAfterRender, scene, []);
    }
  };
  return {scene, shop, wall, prop, camera, check, color};
}

test('opaque side panels need full coverage in the active camera and never change picking or shadows', () => {
  const {scene, shop, wall, prop, camera, check, color} = fixture();
  const pass = new KosInstancePass(scene, [shop]);
  pass.replaceShop(shop);
  assert.equal(check(), false);
  assert.ok(prop.visible && prop.castShadow && prop.intersectsFrustum(color));
  const ray = new THREE.Raycaster(camera.position, new THREE.Vector3(1,0,0));
  assert.ok(ray.intersectObject(prop).length);
  prop.position.z = 2.7;
  assert.ok(check(), 'part of the prop sticks out');
  prop.position.z = 0;
  wall.material.transparent = true;
  assert.ok(check());
  wall.material.transparent = false;
  wall.material.depthWrite = false;
  assert.ok(check());
  wall.material.depthWrite = true;
  wall.visible = false;
  assert.ok(check());
  wall.visible = true;
  wall.rotation.y = .1;
  assert.ok(check());
  wall.rotation.y = 0;
  camera.position.x = -.15;
  assert.ok(check(), 'near plane slices the wall');
  camera.position.x = 5;
  camera.lookAt(0, 1.5, 0);
  assert.ok(check(), 'behind the prop');
  prop.position.x = -2;
  assert.equal(check(), false, 'view from the other side');
  prop.material.depthTest = false;
  assert.ok(check());
  pass.dispose();
});

test('a cutaway restores props behind batched walls and a rebuilt shop drops the old tests', () => {
  const {scene, shop, wall, prop, check} = fixture();
  const another = wall.clone();
  another.position.z = 10;
  scene.add(another);
  batchBuildingBoxes(scene);
  const original = prop.intersectsFrustum, update = prop.updateMatrix;
  const pass = new KosInstancePass(scene, [shop]);
  pass.replaceShop(shop);
  assert.equal(check(), false);
  wall.visible = false;
  refreshBoxBatch(wall);
  assert.ok(check());
  wall.visible = true;
  refreshBoxBatch(wall);
  assert.equal(check(), false);
  prop.geometry.attributes.position.needsUpdate = true;
  assert.ok(check(), 'bounds no longer match');
  shop.clear();
  pass.replaceShop(shop);
  assert.equal(prop.intersectsFrustum, original);
  assert.equal(prop.updateMatrix, update);
  pass.dispose();
});

test('fixed instances with new matrices or counts fall back to their live mesh', () => {
  const {scene, shop, prop, check} = fixture();
  const fixed = new THREE.InstancedMesh(prop.geometry, prop.material, 2);
  fixed.userData.fixedBoxes = true;
  fixed.count = 1;
  fixed.setMatrixAt(0, new THREE.Matrix4().makeTranslation(2, 1.5, 0));
  shop.clear().add(fixed);
  const pass = new KosInstancePass(scene, [shop]);
  pass.replaceShop(shop);
  assert.equal(check(fixed), false);
  fixed.count = 2;
  assert.ok(check(fixed));
  fixed.count = 1;
  fixed.instanceMatrix.needsUpdate = true;
  assert.ok(check(fixed));
  pass.dispose();
});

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

test('tenant phones follow a moving parent and the ordinary camera test resumes outside a render', () => {
  const {scene, shop, prop, check, color} = fixture();
  const pass = new KosInstancePass(scene, [shop]);
  pass.tenantView.trackPhonePart?.(prop);
  assert.equal(check(), false);
  shop.position.x = -4;
  assert.ok(check());
  shop.position.x = 0;
  assert.equal(check(), false);
  pass.dispose();
  assert.ok(prop.intersectsFrustum(color));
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
