import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { attachActorLod } from '../src/world/characters/actorLod.ts';
import { batchBuildingBoxes } from '../src/world/buildingBoxBatch.ts';
import { BoxGeometryCache } from '../src/world/geometryCache.ts';
import { KosInstancePass } from '../src/world/kosInstancePass.ts';
import { KosShadowVolume } from '../src/world/kosShadowVolume.ts';

function rig() {
  const geo = new THREE.BoxGeometry(0.8, 1.8, 0.6);
  const n = geo.attributes.position.count;
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n*4), 4));
  const weights = new Float32Array(n*4);
  for (let i = 0; i < n; i++) weights[4*i] = 1;
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  const root = new THREE.Group(), model = new THREE.Group(), bone = new THREE.Bone();
  const skin = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
  const hit = new THREE.Mesh();
  root.add(hit);
  model.add(bone, skin);
  skin.bind(new THREE.Skeleton([bone]));
  skin.castShadow = true;
  const lod = attachActorLod(root, model, './models/smooth/gamer.glb');
  assert.ok(lod);
  root.add(model);
  root.position.z = -6;
  return { root, skin, bone, lod, hit };
}

function setup() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 60);
  const sun = new THREE.DirectionalLight();
  sun.position.set(0, 20, 0);
  sun.castShadow = true;
  const actor = rig();
  scene.add(sun, actor.root);
  const cache = new BoxGeometryCache();
  const material = new THREE.MeshStandardMaterial();
  const shadowMap: Pick<THREE.WebGLShadowMap, 'enabled' | 'type' | 'needsUpdate' | 'autoUpdate'> = {
    enabled: true, type: THREE.PCFShadowMap, needsUpdate: true, autoUpdate: false,
  };
  function mount() {
    const volume = new KosShadowVolume(sun, scene);
    const pass = new KosInstancePass(scene, [actor.root], volume);
    function project(refresh = true) {
      shadowMap.needsUpdate = refresh;
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      Reflect.apply(scene.onBeforeRender, scene, [{ shadowMap }, scene, camera]);
      actor.lod.update(camera);
      assert.ok(actor.root.visible && actor.hit.visible);
    }
    function after() {
      Reflect.apply(scene.onAfterRender, scene, []);
      assert.ok(actor.skin.visible && actor.skin.castShadow);
    }
    function dispose() { pass.dispose(); volume.dispose(); cache.dispose(); }
    return { project, after, dispose, pass };
  }
  return { scene, camera, sun, cache, material, shadowMap, mount, ...actor };
}

test('a wall can block the camera without removing the animated shadow or changing the rig test', () => {
  const { scene, cache, material, sun, skin, mount } = setup();
  const wall = new THREE.Mesh(cache.get(5, 4, 0.2), material);
  wall.position.z = -3;
  scene.add(wall);
  const { project, after, dispose } = mount();
  const main = new THREE.Frustum();
  const light = sun.shadow.getFrustum();
  let allow = true;
  const original = () => allow;
  skin.intersectsFrustum = original;
  for (const culled of [false, true]) {
    skin.frustumCulled = culled;
    allow = true;
    project();
    assert.ok(skin.visible && skin.castShadow && skin.frustumCulled);
    assert.equal(skin.intersectsFrustum(main), false);
    assert.equal(skin.intersectsFrustum(light), true);
    allow = false;
    assert.equal(skin.intersectsFrustum(light), !culled);
    after();
    assert.equal(skin.frustumCulled, culled);
    assert.equal(skin.intersectsFrustum, original);
  }
  project(false);
  assert.equal(skin.visible, false);
  after();
  material.transparent = true;
  project();
  assert.equal(skin.intersectsFrustum, original, 'see through the faded wall');
  after();
  material.transparent = false;
  project();
  dispose();
  assert.equal(skin.intersectsFrustum, original, 'dispose during a render');
});

test('sun must be blocked across the entire animated pose, even on a sloped roof', () => {
  const { scene, cache, material, sun, skin, bone, mount } = setup();
  const roof = new THREE.Mesh(cache.get(6, 0.2, 6), material);
  roof.position.set(0, 3, -6);
  roof.rotation.x = 0.34;
  roof.castShadow = true;
  scene.add(roof);
  const { project, after, dispose } = mount();
  project();
  assert.ok(skin.visible && !skin.castShadow);
  after();
  bone.position.x = 2.9;
  project();
  assert.ok(skin.castShadow, 'partial cover on a stride');
  after();
  bone.position.x = 0;
  sun.position.set(18, 5, 0);
  project();
  assert.ok(skin.castShadow, 'low sun through the side');
  after();
  sun.position.set(0, 20, 0);
  roof.visible = false;
  project();
  assert.ok(skin.castShadow, 'roof cutaway');
  after();
  roof.visible = true;
  roof.castShadow = false;
  project();
  assert.ok(skin.castShadow, 'non-casting ceiling');
  after();
  dispose();
});

test('an open sightline through windows, cutaways, near clips and faded walls keeps the skin', () => {
  const { scene, cache, material, skin, mount, camera } = setup();
  const wall = new THREE.Mesh(cache.get(4, 3, 0.2), material);
  wall.position.z = -3;
  scene.add(wall);
  const { project, after, dispose } = mount();
  project(false);
  assert.equal(skin.visible, false);
  after();
  project();
  assert.ok(skin.visible && skin.castShadow, 'the sun can still see the hidden actor');
  after();
  wall.position.x = 1.9;
  project(false);
  assert.ok(skin.visible, 'sliver of a window');
  after();
  wall.position.x = 0;
  material.transparent = true;
  project(false);
  assert.ok(skin.visible);
  after();
  material.transparent = false;
  camera.near = 3.2;
  camera.updateProjectionMatrix();
  project(false);
  assert.ok(skin.visible);
  after();
  camera.near = 0.1;
  camera.updateProjectionMatrix();
  project(false);
  assert.equal(skin.visible, false);
  dispose();
  assert.ok(skin.visible, 'dispose during a draw restores the skin');
});

test('batched panels follow each storey and never seal the gap between two pieces', () => {
  const { scene, cache, material, skin, mount } = setup();
  const level = new THREE.Group();
  for (const x of [-2.5, 2.5]) {
    const side = new THREE.Mesh(cache.get(4, 4, 0.22), material);
    side.position.set(x, 0, -3);
    level.add(side);
  }
  batchBuildingBoxes(level);
  scene.add(level);
  const { project, after, dispose } = mount();
  project(false);
  assert.ok(skin.visible);
  after();
  level.position.x = 2.5;
  project(false);
  assert.equal(skin.visible, false);
  after();
  level.position.y = 3.18;
  project(false);
  assert.ok(skin.visible);
  after();
  level.position.y = 0;
  level.visible = false;
  project(false);
  assert.ok(skin.visible);
  after();
  dispose();
});

test('late laundry rebuild, off-screen motion and unsupported render paths keep original picking and shadows', () => {
  const { scene, cache, material, skin, mount, bone, shadowMap } = setup();
  const { project, after, dispose, pass } = mount();
  const shop = new THREE.Group();
  const wall = new THREE.Mesh(cache.get(8, 4, 0.2), material);
  wall.position.z = -3;
  shop.add(wall);
  scene.add(shop);
  pass.replaceShop(shop);
  project(false);
  assert.equal(skin.visible, false);
  after();
  shop.clear();
  pass.replaceShop(shop);
  project(false);
  assert.ok(skin.visible);
  after();
  bone.position.x = 8;
  project(false);
  assert.equal(skin.visible, false);
  after();
  shadowMap.type = THREE.VSMShadowMap;
  project();
  assert.ok(skin.visible && skin.castShadow);
  after();
  bone.position.x = 0;
  project(false);
  assert.ok(skin.visible);
  after();
  dispose();
});

test('camera turn refreshes a cached shadow skipped using the animated bounds', () => {
  const { mount, shadowMap, skin, bone, camera } = setup();
  const { project, after, dispose } = mount();
  bone.position.x = 10;
  project();
  assert.equal(skin.visible, false);
  after();
  project(false);
  assert.equal(shadowMap.needsUpdate, false);
  after();
  camera.lookAt(10, 0, -6);
  project(false);
  assert.ok(shadowMap.needsUpdate && skin.visible && skin.castShadow);
  after();
  dispose();
});

test('a movable instance or a clipped box cannot become a phantom wall', () => {
  const { scene, cache, material, skin, mount } = setup();
  const geo = cache.get(5, 3, 0.2);
  const moving = new THREE.InstancedMesh(geo, material, 1);
  moving.setMatrixAt(0, new THREE.Matrix4().makeTranslation(20, 0, 0));
  moving.position.z = -3;
  const solid = new THREE.Mesh(cache.get(6, 4, 0.2), material);
  solid.position.z = -3;
  scene.add(moving, solid);
  const { project, after, dispose } = mount();
  solid.geometry.setDrawRange(0, 3);
  project(false);
  assert.ok(skin.visible);
  after();
  dispose();
});
