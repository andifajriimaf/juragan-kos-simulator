import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { KosInstancePass } from '../src/world/kosInstancePass.ts';
import { KosShadowVolume } from '../src/world/kosShadowVolume.ts';
import { ActorPart } from '../src/world/characters/actorLod.ts';
import { collectSkeleton } from '../src/world/characters/rigTemplate.ts';
import { prepareStall } from '../src/world/kosStall.ts';

function skin() {
  const geometry = new THREE.BoxGeometry();
  const n = geometry.attributes.position.count;
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
  const weights = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) weights[i * 4] = 1;
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  const bone = new THREE.Bone();
  mesh.bind(new THREE.Skeleton([bone]));
  const model = new THREE.Group();
  model.add(bone, mesh);
  model.updateMatrixWorld(true);
  return { mesh, bone, model };
}

test('shadow filter uses the updated sun planes and restores both culling modes', () => {
  const { mesh } = skin();
  const part = new ActorPart(mesh);
  const view = new THREE.Frustum();
  const sun = new THREE.Frustum();
  const original = mesh.intersectsFrustum;
  for (const culled of [false, true]) {
    mesh.frustumCulled = culled;
    for (const color of [false, true]) {
      part.filterShadow(sun, color, part.measure());
      sun.planes[0].setComponents(1, 0, 0, -4);
      assert.equal(mesh.intersectsFrustum(sun), false);
      assert.equal(mesh.intersectsFrustum(view), color);
      sun.planes[0].setComponents(1, 0, 0, 4);
      assert.equal(mesh.intersectsFrustum(sun), true);
      part.restore();
      assert.equal(mesh.intersectsFrustum, original);
      assert.equal(mesh.frustumCulled, culled);
    }
  }
});

test('share a palette only for identical bones and inverse binds in the same clone', () => {
  const { mesh } = skin();
  const other = skin().mesh;
  const copy = skin().mesh;
  copy.skeleton = mesh.skeleton.clone();
  const local = new Set<THREE.Skeleton>();
  collectSkeleton(mesh, local);
  collectSkeleton(copy, local);
  assert.equal(mesh.skeleton, copy.skeleton);
  other.skeleton = new THREE.Skeleton(other.skeleton.bones, mesh.skeleton.boneInverses);
  collectSkeleton(other, local);
  assert.notEqual(mesh.skeleton, other.skeleton);
  assert.equal(local.size, 2);
});

test('rigid stall retains its geometry, maps, order and transform', () => {
  const { model, mesh } = skin();
  model.add(new THREE.Group());
  model.scale.setScalar(1.25);
  model.position.set(4, 1, 12);
  prepareStall(model);
  const part = model.children[1];
  assert.ok(part instanceof THREE.Mesh && !(part instanceof THREE.SkinnedMesh));
  assert.equal(part.geometry, mesh.geometry);
  assert.equal(part.material, mesh.material);
  assert.ok(part.matrixWorld.equals(mesh.matrixWorld));
});

test('stall keeps non-identity bones and non-rigid weights skinned', () => {
  const a = skin(), b = skin();
  a.bone.position.y = 0.1;
  b.mesh.geometry.attributes.skinWeight.setX(0, 0.5);
  for (const { model, mesh } of [a, b]) {
    prepareStall(model);
    assert.equal(model.children[1], mesh);
  }
});

test('small captured props share color draws while an ordered piece retains its own draw', () => {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight();
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 100);
  const geo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  const material = new THREE.MeshStandardMaterial();
  sun.castShadow = true;
  sun.position.set(0, 20, 0);
  scene.add(sun);
  const props = [-1, 0, 1].map(x => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, 0, -5);
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  });
  props[2].userData.keepMaterialOrder = true;
  const volume = new KosShadowVolume(sun, scene);
  const pass = new KosInstancePass(scene, [], volume);
  scene.updateMatrixWorld();
  camera.updateMatrixWorld();
  const shadowMap = { enabled: true, type: THREE.PCFShadowMap, autoUpdate: false, needsUpdate: true };
  Reflect.apply(scene.onBeforeRender, scene, [{ shadowMap }, scene, camera]);
  assert.deepEqual(props.map(p => p.visible), [false, false, true]);
  assert.ok(scene.getObjectByName('kos-sun-batch')?.visible);
  assert.ok(scene.getObjectByName('kos-repeated-parts')?.visible);
  Reflect.apply(scene.onAfterRender, scene, []);
  assert.ok(props.every(p => p.visible && p.castShadow));
  pass.dispose();
  volume.dispose();
});
