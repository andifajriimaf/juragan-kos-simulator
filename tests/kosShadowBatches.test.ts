import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { KosInstancePass } from '../src/world/kosInstancePass.ts';
import { KosScene } from '../src/world/kosScene.ts';
import { KosShadowVolume } from '../src/world/kosShadowVolume.ts';

function setup() {
  const scene = new KosScene(), player = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 100);
  const sun = new THREE.DirectionalLight();
  sun.position.set(0, 15, 0);
  sun.castShadow = true;
  scene.add(sun, player);
  const map = { enabled: true, type: THREE.PCFShadowMap, needsUpdate: true, autoUpdate: false };
  const volume = new KosShadowVolume(sun, scene, player);
  function begin(refresh = true) {
    map.needsUpdate = refresh;
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    Reflect.apply(scene.onBeforeRender, scene, [{ shadowMap: map }, scene, camera]);
    sun.shadow.updateMatrices(sun);
  }
  const end = () => Reflect.apply(scene.onAfterRender, scene, []);
  function mount() { return new KosInstancePass(scene, [player], volume); }
  return { scene, sun, player, camera, volume, map, begin, end, mount, light: sun.shadow.getFrustum() };
}

for (const shop of [true, false]) {
  test('daytime paired casters preserve camera order, fades, custom materials and low sun, shop=' + shop, () => {
    const { scene, sun, light, begin, end, mount, volume } = setup();
    const a = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    a.position.z = -3;
    a.castShadow = true;
    const b = a.clone();
    b.position.x = 1;
    const group = new THREE.Group();
    group.add(a, b);
    if (!shop) scene.add(group);
    const pass = mount();
    if (shop) { scene.add(group); pass.replaceShop(group); }
    const draw = scene.getObjectByName('kos-sun-batch');
    assert.ok(draw instanceof THREE.InstancedMesh);
    begin();
    assert.ok(a.visible && b.visible && !a.castShadow && !b.castShadow);
    assert.ok(draw.visible && !draw.intersectsFrustum(light.clone()));
    assert.ok(draw.intersectsFrustum(light));
    assert.equal(draw.count, 2);
    end();
    assert.ok(a.castShadow && b.castShadow && !draw.visible);
    const version = draw.instanceMatrix.version;
    begin();
    assert.ok(draw.intersectsFrustum(light));
    assert.equal(draw.instanceMatrix.version, version);
    end();
    a.material.opacity = 0.5;
    begin();
    assert.ok(!draw.visible && a.castShadow && b.castShadow);
    end();
    a.material.opacity = 1;
    a.customDepthMaterial = new THREE.MeshDepthMaterial();
    begin();
    assert.ok(a.castShadow && !b.castShadow);
    end();
    begin(false);
    assert.equal(draw.visible, false);
    end();
    sun.position.set(0, 2, 15);
    begin();
    assert.ok(!draw.visible && a.castShadow && b.castShadow);
    end();
    if (shop) {
      pass.replaceShop(new THREE.Group());
      assert.equal(draw.parent, null);
    }
    pass.dispose();
    volume.dispose();
    assert.equal(draw.parent, null);
  });
}

test('trees and lamps share 64 checks including off-camera trees, with no partial fallback', () => {
  const { scene, light, begin, end, mount, volume } = setup();
  const geometry = new THREE.BoxGeometry(), material = new THREE.MeshStandardMaterial();
  const tree = new THREE.InstancedMesh(geometry, material, 62);
  tree.name = 'kos-tree-fir';
  tree.frustumCulled = false;
  tree.castShadow = true;
  tree.count = 1;
  tree.userData.shadowCount = 62;
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < 62; i++) tree.setMatrixAt(i, matrix.makeTranslation(i === 61 ? 5.52 : 12, 0, -2));
  const lamps = new THREE.Group();
  lamps.name = 'kos-street-lamps';
  const row = (n: number) => {
    const poles = new THREE.InstancedMesh(geometry, material, n);
    poles.castShadow = true;
    for (let i = 0; i < n; i++) poles.setMatrixAt(i, matrix.makeTranslation(i ? 12 : 0, 0, -2));
    lamps.add(poles);
    return poles;
  };
  const large = row(3), small = row(2), extra = row(2);
  scene.add(tree, lamps);
  const pass = mount();
  begin();
  assert.ok(!tree.castShadow && tree.visible);
  assert.ok(large.castShadow, 'three do not fit');
  assert.ok(!small.castShadow, 'two still fit');
  assert.ok(extra.castShadow, 'no tests left');
  const draws = scene.children.filter(o => o.visible && o.name === 'kos-sun-row' && o.intersectsFrustum(light));
  assert.equal(draws.length, 2);
  assert.ok(draws[0] instanceof THREE.InstancedMesh && draws[0].count === 1);
  draws[0].getMatrixAt(0, matrix);
  assert.equal(matrix.elements[12], Math.fround(5.52), 'keep the 4 cm boundary');
  tree.getMatrixAt(0, matrix);
  assert.equal(matrix.elements[12], 12, 'do not rewrite camera data');
  assert.equal(tree.count, 1);
  end();
  assert.ok(tree.castShadow && small.castShadow && draws.every(o => !o.visible));
  pass.dispose();
  volume.dispose();
});

const far = new THREE.Box3(new THREE.Vector3(15, 0, -4), new THREE.Vector3(16, 2, -3));
function walking() {
  const game = setup();
  const { camera, player, begin } = game;
  function step(refresh: boolean) {
    player.position.x += 0.1;
    camera.position.x += 0.1;
    begin(refresh);
  }
  begin();
  step(false);
  step(true);
  return { ...game, step };
}

test('32 pose checks include retained poses, stop on exhaustion and reset on refresh', () => {
  const { volume, step, map } = walking();
  const visible = new THREE.Box3(new THREE.Vector3(0, 0, -4), new THREE.Vector3(1, 1, -3));
  assert.ok(volume.keepPose(visible));
  for (let i = 1; i < 32; i++) assert.equal(volume.keepPose(far), false);
  assert.ok(volume.keepPose(far));
  step(false);
  assert.ok(!map.needsUpdate && volume.keepPose(far));
  step(true);
  assert.ok(!volume.keepPose(far));
  for (let i = 0; i < 14; i++) step(false);
  assert.equal(map.needsUpdate, false);
  step(false);
  assert.ok(map.needsUpdate, 'do not reuse beyond the padded view');
  volume.dispose();
});

for (const event of ['orbit', 'zoom', 'stop', 'floor', 'owner', 'jump']) {
  test('restore cached poses before ' + event + ' without forcing continuous refreshes', () => {
    const { player, camera, map, volume, scene, step, begin } = walking();
    assert.equal(volume.keepPose(far), false);
    if (event === 'orbit') camera.rotation.y += 0.02;
    if (event === 'zoom') { camera.zoom = 1.2; camera.updateProjectionMatrix(); }
    if (event === 'floor') player.position.y += 3;
    if (event === 'owner') scene.showOwnerRoom(new THREE.Group(), player);
    if (event === 'jump') camera.position.z += 1;
    if (event === 'stop') begin(false);
    else step(false);
    assert.ok(map.needsUpdate && volume.keepPose(far));
    for (let i = 0; i < 10; i++) {
      camera.rotation.y += 0.02;
      step(false);
      assert.ok(!map.needsUpdate);
      step(true);
      assert.ok(volume.keepPose(far));
    }
    volume.dispose();
  });
}
