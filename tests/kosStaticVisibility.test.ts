import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CloudSystem } from '../src/world/clouds.ts';
import { BoxGeometryCache } from '../src/world/geometryCache.ts';
import { KosInstancePass } from '../src/world/kosInstancePass.ts';
import { KosPanel } from '../src/world/kosOccluders.ts';
import { KosShadowVolume } from '../src/world/kosShadowVolume.ts';
import { KosStaticVisibility, KOS_COVER_LIMIT } from '../src/world/kosStaticVisibility.ts';

function viewOf(camera: THREE.Camera): THREE.Frustum {
  camera.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}

function narrow(x = 0) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  camera.position.x = x;
  return viewOf(camera);
}

test('long off-screen trim stays in the sun and reappears on a transform or material change', () => {
  const gate = new KosStaticVisibility();
  const camera = narrow(), light = narrow(4);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 12, 1), new THREE.MeshStandardMaterial());
  mesh.position.set(4, 0, -5);
  mesh.updateMatrixWorld();
  const original = mesh.intersectsFrustum;
  assert.ok(mesh.intersectsFrustum(camera), 'the ordinary sphere overlaps');
  gate.collect(mesh, false);
  gate.begin(camera.clone(), light, []);
  assert.equal(mesh.intersectsFrustum(camera), false);
  assert.ok(mesh.intersectsFrustum(light));
  assert.ok(mesh.intersectsFrustum(narrow(-0.1)), 'other passes keep their ordinary tests');
  mesh.rotation.z = Math.PI / 2;
  mesh.updateMatrixWorld();
  assert.ok(mesh.intersectsFrustum(camera));
  mesh.rotation.z = 0;
  mesh.position.x = 1.12;
  mesh.updateMatrixWorld();
  assert.ok(mesh.intersectsFrustum(camera), 'keep a margin at edges');
  mesh.position.x = 4;
  mesh.updateMatrixWorld();
  assert.equal(mesh.intersectsFrustum(camera), false);
  mesh.material.transparent = true;
  assert.ok(mesh.intersectsFrustum(camera));
  mesh.material.transparent = false;
  mesh.material.displacementMap = new THREE.Texture();
  assert.ok(mesh.intersectsFrustum(camera));
  mesh.material.displacementMap = null;
  mesh.geometry.attributes.position.needsUpdate = true;
  assert.ok(mesh.intersectsFrustum(camera));
  gate.dispose();
  assert.equal(mesh.intersectsFrustum, original);
});

test('empty space between instances, count changes, new buffers and shop retirement', () => {
  const gate = new KosStaticVisibility(), camera = narrow();
  const row = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), 2);
  const pose = new THREE.Matrix4();
  row.setMatrixAt(0, pose.makeTranslation(-4, 0, -5));
  row.setMatrixAt(1, pose.makeTranslation(4, 0, -5));
  const original = row.intersectsFrustum;
  assert.ok(row.intersectsFrustum(camera));
  gate.collect(row, true);
  gate.begin(camera, undefined, []);
  assert.equal(row.intersectsFrustum(camera), false);
  row.setMatrixAt(1, pose.makeTranslation(0, 0, -5));
  row.instanceMatrix.needsUpdate = true;
  assert.ok(row.intersectsFrustum(camera));
  row.count = 1;
  assert.equal(row.intersectsFrustum(camera), false);
  row.count = 2;
  assert.ok(row.intersectsFrustum(camera));
  row.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(32), 16);
  row.setMatrixAt(0, pose.makeTranslation(-5, 0, -5));
  row.setMatrixAt(1, pose.makeTranslation(5, 0, -5));
  assert.equal(row.intersectsFrustum(camera), false);
  row.position.x = -5;
  row.updateMatrixWorld();
  assert.ok(row.intersectsFrustum(camera));
  gate.clearShop();
  assert.equal(row.intersectsFrustum, original);
  gate.dispose();
});

test('one solid panel must hide the entire prop, with independent camera and shadow decisions', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 60);
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.position.set(0, 0, 8);
  const boxes = new BoxGeometryCache();
  const wall = new THREE.Mesh(boxes.get(5, 4, 0.2), new THREE.MeshStandardMaterial());
  const prop = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  wall.position.z = -3;
  prop.position.z = -6;
  prop.castShadow = true;
  scene.add(sun, wall, prop);
  const volume = new KosShadowVolume(sun, scene);
  const pass = new KosInstancePass(scene, [], volume);
  const shadowMap = { enabled: true, needsUpdate: true, autoUpdate: false, type: THREE.PCFShadowMap };
  function check(color: boolean, shadow: boolean) {
    const main = viewOf(camera);
    scene.updateMatrixWorld();
    sun.shadow.updateMatrices(sun);
    Reflect.apply(scene.onBeforeRender, scene, [{ shadowMap }, scene, camera]);
    assert.equal(prop.intersectsFrustum(main), color);
    assert.equal(prop.intersectsFrustum(sun.shadow.getFrustum()), shadow);
    assert.ok(prop.visible && prop.castShadow);
    Reflect.apply(scene.onAfterRender, scene, []);
    assert.ok(prop.intersectsFrustum(main));
  }
  check(false, true);
  wall.castShadow = true;
  check(false, false);
  wall.material.transparent = true;
  check(true, true);
  wall.material.transparent = false;
  const native = wall.material.onBeforeCompile;
  wall.material.onBeforeCompile = () => {};
  check(true, true);
  wall.material.onBeforeCompile = native;
  wall.position.x = 2.45;
  check(true, true);
  wall.position.x = 0;
  wall.visible = false;
  check(true, true);
  wall.visible = true;
  scene.overrideMaterial = new THREE.MeshBasicMaterial();
  check(true, true);
  scene.overrideMaterial = null;
  check(false, false);
  pass.dispose();
  volume.dispose();
  boxes.dispose();
});

test('retired or moved wall instances cannot leave a phantom occluder', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 60);
  const sun = new THREE.DirectionalLight();
  const wall = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1);
  wall.userData.fixedBoxes = true;
  wall.setMatrixAt(0, new THREE.Matrix4().makeScale(6, 5, 0.2).setPosition(0, 0, -3));
  scene.add(wall);
  scene.updateMatrixWorld();
  const panels: KosPanel[] = [];
  KosPanel.collect(wall, panels);
  assert.equal(panels.length, 1);
  const prepare = () => panels[0].prepare(scene, camera.position, viewOf(camera), sun, sun.position, false);
  assert.ok(prepare());
  wall.count = 0;
  assert.equal(prepare(), false);
  assert.equal(panels[0].color, false);
  wall.count = 1;
  wall.setMatrixAt(0, new THREE.Matrix4().makeTranslation(9, 0, -3));
  wall.instanceMatrix.needsUpdate = true;
  assert.equal(prepare(), false);
  assert.equal(panels[0].color, false);
});

test('custom frustum handlers and objects with render callbacks keep their own path', () => {
  const gate = new KosStaticVisibility();
  const custom = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  const callback = custom.clone();
  const testView = () => true;
  custom.intersectsFrustum = testView;
  callback.onAfterShadow = () => {};
  gate.collect(custom, false);
  gate.collect(callback, false);
  assert.equal(custom.intersectsFrustum, testView);
  assert.equal(callback.intersectsFrustum, THREE.Mesh.prototype.intersectsFrustum);
  gate.dispose();
});

test('cover search rechecks its last hit, caps new candidates and shares a strict render budget', () => {
  const gate = new KosStaticVisibility(), camera = narrow(), light = narrow();
  const panels: KosPanel[] = [];
  const boxes = new BoxGeometryCache();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  mesh.position.z = -6;
  mesh.updateMatrixWorld();
  gate.collect(mesh, false);
  let calls = 0, winning = 0;
  for (let i = 0; i < 12; i++) {
    KosPanel.collect(new THREE.Mesh(boxes.get(5, 5, 0.2)), panels);
    const panel = panels[i];
    panel.color = panel.shadow = true;
    panel.covers = () => { calls++; return winning === i; };
  }
  gate.begin(camera, light, panels);
  assert.equal(mesh.intersectsFrustum(camera), false);
  assert.equal(calls, 1);
  gate.end();
  gate.begin(camera, light, panels);
  winning = 10;
  calls = 0;
  assert.ok(mesh.intersectsFrustum(camera), 'stale occluder must not hide the prop');
  assert.equal(calls, 5);
  assert.ok(mesh.intersectsFrustum(camera));
  assert.equal(calls, 9);
  assert.equal(mesh.intersectsFrustum(camera), false, 'search rotates through the other candidates');
  winning = -1;
  for (let i = 0; i < KOS_COVER_LIMIT; i++) assert.ok(mesh.intersectsFrustum(camera));
  assert.ok(calls < KOS_COVER_LIMIT, 'reserve work for the shadow pass');
  for (let i = 0; i < KOS_COVER_LIMIT; i++) assert.ok(mesh.intersectsFrustum(light));
  assert.equal(calls, KOS_COVER_LIMIT);
  winning = 0;
  assert.ok(mesh.intersectsFrustum(camera) && mesh.intersectsFrustum(light));
  assert.equal(calls, KOS_COVER_LIMIT);
  gate.end();
  gate.begin(camera, undefined, panels);
  mesh.intersectsFrustum(camera);
  assert.ok(calls > KOS_COVER_LIMIT);
  gate.dispose();
  boxes.dispose();
});

test('cloud clusters leave an empty sky alone and keep all puffs on drift, wrap and camera turns', () => {
  const scene = new THREE.Scene(), clouds = new CloudSystem();
  clouds.build(scene);
  const mesh = scene.children[0];
  assert.ok(mesh instanceof THREE.InstancedMesh);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 180);
  camera.position.set(0, 4, 5);
  const pose = new THREE.Matrix4(), aim = new THREE.Vector3();
  for (const dt of [0, 16, 40, 120, 220]) {
    clouds.drift(dt);
    clouds.updateMatrices();
    scene.updateMatrixWorld();
    camera.lookAt(0, -5, 0);
    assert.equal(mesh.intersectsFrustum(viewOf(camera)), false);
    assert.equal(mesh.count, 54);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, pose);
      aim.setFromMatrixPosition(pose).applyMatrix4(mesh.matrixWorld);
      camera.lookAt(aim);
      assert.ok(mesh.intersectsFrustum(viewOf(camera)));
    }
    mesh.position.x += 3;
  }
  clouds.dispose();
  assert.equal(scene.children.length, 0);
});
