import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ActiveBuffer } from '../src/world/activeBuffer.ts';
import { BoxGeometryCache } from '../src/world/geometryCache.ts';
import { KosInstancePass } from '../src/world/kosInstancePass.ts';
import { KosSceneryRow } from '../src/world/kosSceneryRow.ts';
import { KosShadowVolume, reachesView } from '../src/world/kosShadowVolume.ts';

function viewOf(camera: THREE.PerspectiveCamera) {
  camera.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}

function fixture() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 30);
  const shadowMap = { enabled: true, type: THREE.PCFShadowMap, needsUpdate: true, autoUpdate: false };
  function before() {
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    Reflect.apply(scene.onBeforeRender, scene, [{ shadowMap }, scene, camera]);
  }
  return { scene, camera, shadowMap, before, after: () => Reflect.apply(scene.onAfterRender, scene, []) };
}

test('caster behind camera is retained if its shadow reaches a receiver, including PCF padding', () => {
  const view = viewOf(new THREE.PerspectiveCamera(60, 1, 0.1, 30));
  const sphere = new THREE.Sphere(new THREE.Vector3(0, 0, 5), 0.1);
  assert.ok(reachesView(view, sphere, new THREE.Vector3(0, 0, -1), 0));
  assert.ok(!reachesView(view, sphere, new THREE.Vector3(0, -1, 0), 0));
  sphere.center.set(0, 0, 0.2);
  assert.ok(reachesView(view, sphere, new THREE.Vector3(0, -1, 0), 0.25));
});

test('rotate toward missing caster invalidates cache before rendering, and dispose restores hooks', () => {
  const { scene, camera, shadowMap, before } = fixture();
  const sun = new THREE.DirectionalLight();
  sun.position.set(0, 20, 0);
  sun.castShadow = true;
  const f = sun.shadow.getFrustum();
  const original = f.intersectsSphere, hook = scene.onBeforeRender;
  const volume = new KosShadowVolume(sun, scene);
  before();
  const s = new THREE.Sphere(new THREE.Vector3(0, 0, 10), 1);
  assert.ok(original.call(f, s));
  assert.equal(f.intersectsSphere(s), false);
  shadowMap.needsUpdate = false;
  s.center.z = -1;
  before();
  assert.equal(shadowMap.needsUpdate, false);
  camera.rotation.y = Math.PI;
  before();
  assert.ok(shadowMap.needsUpdate);
  volume.dispose();
  assert.equal(f.intersectsSphere, original);
  assert.equal(scene.onBeforeRender, hook);
});

test('same-material boxes retain transforms, raycast targets, cutaways and fades without repeated uploads', () => {
  const { scene, before, after } = fixture();
  const cache = new BoxGeometryCache(), mat = new THREE.MeshStandardMaterial();
  const pivot = new THREE.Group();
  const a = new THREE.Mesh(cache.get(2, 1, 0.5), mat);
  const b = new THREE.Mesh(cache.get(1, 1, 1), mat);
  pivot.position.set(0, 0, -5);
  pivot.add(a,b);
  scene.add(pivot);
  const pass = new KosInstancePass(scene, []);
  before();
  const batch = scene.children.find(m => m instanceof THREE.InstancedMesh);
  assert.ok(batch instanceof THREE.InstancedMesh && batch.visible && batch.count === 2);
  assert.ok(!a.visible && !b.visible && a.parent === pivot);
  const m = new THREE.Matrix4();
  batch.getMatrixAt(0, m);
  assert.deepEqual(m.elements, new THREE.Matrix4().makeScale(2, 1, 0.5).setPosition(0,0,-5).elements);
  const version = batch.instanceMatrix.version;
  after();
  assert.ok(a.visible && b.visible && !batch.visible);
  before();
  assert.equal(batch.instanceMatrix.version, version);
  after();
  b.visible = false;
  before();
  assert.ok(a.visible && !batch.visible);
  after();
  b.visible = true;
  b.material = mat.clone();
  before();
  assert.ok(a.visible && b.visible && !batch.visible);
  after();
  b.material = mat;
  pivot.visible = false;
  before();
  assert.ok(!batch.visible);
  after();
  pass.dispose();
  assert.equal(batch.parent, null);
  cache.dispose();
});

test('seasonal colors follow packed rows and original shadow casters remain available', () => {
  const { scene, camera } = fixture();
  const source = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2);
  source.setMatrixAt(0, new THREE.Matrix4().makeTranslation(50, 0, -6));
  source.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, 0, -6));
  source.setColorAt(0, new THREE.Color(0xff0000));
  source.setColorAt(1, new THREE.Color(0x00ff00));
  scene.add(source);
  const row = new KosSceneryRow(source);
  row.mount(scene);
  const view = viewOf(camera);
  row.sync(view, false);
  const draw = scene.children[1];
  assert.ok(draw instanceof THREE.InstancedMesh && draw.count === 1 && draw.visible);
  const color = new THREE.Color();
  draw.getColorAt(0, color);
  assert.equal(color.getHex(), 0x00ff00);
  row.restore();
  source.setColorAt(1, color.setHex(0x0000ff));
  assert.ok(source.instanceColor);
  source.instanceColor.needsUpdate = true;
  row.sync(view, false);
  draw.getColorAt(0, color);
  assert.equal(color.getHex(), 0x0000ff);
  row.restore();
  source.castShadow = true;
  row.sync(view, true);
  assert.ok(source.visible && !draw.visible);
  row.dispose();
  assert.equal(scene.children.length, 1);
});

test('partial uploads replace pending ranges and restore the entire buffer at full density', () => {
  const stream = new ActiveBuffer(), attr = new THREE.BufferAttribute(new Float32Array(60), 3);
  stream.upload(attr, 4);
  stream.upload(attr, 12);
  assert.deepEqual(attr.updateRanges, [{ start: 0, count: 36 }]);
  stream.upload(attr, 20);
  assert.deepEqual(attr.updateRanges, []);
});

test('cached sun batches share matching plaster but respect paint, fades and real shadow refreshes', () => {
  const { scene, shadowMap, before, after } = fixture();
  const cache = new BoxGeometryCache(), mat = new THREE.MeshLambertMaterial();
  mat.userData.roomPlaster = true;
  const a = new THREE.Mesh(cache.get(1, 2, 0.2), mat);
  const b = new THREE.Mesh(cache.get(2, 2, 0.2), mat.clone());
  a.castShadow = b.castShadow = true;
  a.position.set(-1, 0, -4);
  b.position.set(1, 0, -4);
  scene.add(a, b);
  const pass = new KosInstancePass(scene, []);
  const batch = scene.children.find(o => o instanceof THREE.InstancedMesh);
  assert.ok(batch instanceof THREE.InstancedMesh);
  before();
  assert.ok(!batch.visible && a.visible && b.visible);
  after();
  shadowMap.needsUpdate = false;
  before();
  assert.ok(batch.visible && !a.visible && !b.visible);
  after();
  b.material.color.multiplyScalar(0.16);
  before();
  assert.ok(!batch.visible && a.visible && b.visible);
  after();
  b.material.color.copy(mat.color);
  b.material = mat.clone();
  b.material.transparent = true;
  before();
  assert.ok(!batch.visible && a.visible && b.visible);
  after();
  pass.dispose();
  cache.dispose();
});
