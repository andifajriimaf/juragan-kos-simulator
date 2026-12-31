import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cacheRigTransforms, deferHiddenVisual, KosTransforms } from '../src/world/kosTransforms.ts';
import { KosScene } from '../src/world/kosScene.ts';
import { KosShadowVolume } from '../src/world/kosShadowVolume.ts';
import { mayHitWall } from '../src/world/cameraOcclusionSystem.ts';

test('rig caches unchanged locals and follows animation, explicit reads, reparenting and disposal', () => {
  const scene = new KosScene(), transforms = new KosTransforms(scene);
  transforms.watch(scene, false);
  const rig = new THREE.Group(), hip = new THREE.Bone(), hand = new THREE.Bone();
  scene.add(rig);
  rig.add(hip);
  hip.add(hand);
  hand.position.x = 2;
  let calls = 0;
  const compose = hand.matrix.compose;
  hand.matrix.compose = function (...args) {
    calls++;
    return compose.apply(this, args);
  };
  const release = cacheRigTransforms(rig);
  scene.updateMatrixWorld();
  scene.updateMatrixWorld();
  assert.equal(calls, 1);
  hip.rotation.y = Math.PI / 2;
  hip.getWorldPosition(new THREE.Vector3());
  scene.updateMatrixWorld();
  assert.ok(Math.abs(hand.matrixWorld.elements[14] + 2) < 1e-6);
  hand.position.x = 3;
  scene.updateMatrixWorld();
  assert.ok(Math.abs(hand.matrixWorld.elements[14] + 3) < 1e-6);
  rig.add(hand);
  scene.updateMatrixWorld();
  assert.equal(hand.matrixWorld.elements[12], 3);
  const count = calls;
  scene.updateMatrixWorld(true);
  assert.equal(calls, count + 1);
  release();
  assert.equal(hand.updateMatrix, THREE.Object3D.prototype.updateMatrix);
  transforms.dispose();
});

test('hidden props replay parent movement and swapped children on reveal, forced queries stay live', () => {
  const scene = new KosScene(), transforms = new KosTransforms(scene);
  const player = new THREE.Group(), prop = new THREE.Group(), child = new THREE.Mesh();
  scene.add(player);
  player.add(prop);
  prop.add(child);
  deferHiddenVisual(prop);
  scene.updateMatrixWorld();
  prop.visible = false;
  player.position.x = 7;
  child.position.x = 2;
  scene.updateMatrixWorld();
  assert.equal(child.matrixWorld.elements[12], 0);
  scene.updateMatrixWorld(true);
  assert.equal(child.matrixWorld.elements[12], 9);
  player.position.x = 8;
  const replacement = new THREE.Mesh();
  replacement.position.x = 4;
  prop.clear().add(replacement);
  scene.updateMatrixWorld();
  assert.equal(replacement.matrixWorld.elements[12], 0);
  prop.visible = true;
  scene.updateMatrixWorld();
  assert.equal(replacement.matrixWorld.elements[12], 12);
  transforms.dispose();
});

test('camera sweep keeps upcoming shadows and rechecks the opposite edge on reversal', () => {
  for (const side of [-1, 1]) {
    const scene = new KosScene(), player = new THREE.Group(), sun = new THREE.DirectionalLight();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    sun.position.set(0, 20, 0);
    sun.castShadow = true;
    scene.add(sun, player);
    const volume = new KosShadowVolume(sun, scene, player);
    const shadowMap = { type: THREE.PCFShadowMap, enabled: true, needsUpdate: true, autoUpdate: false };
    function draw(yaw: number) {
      camera.rotation.y = yaw;
      camera.updateMatrixWorld();
      Reflect.apply(scene.onBeforeRender, scene, [{ shadowMap }, scene, camera]);
    }
    const leading = new THREE.Sphere(new THREE.Vector3(10 * side, 1, -10), 0.1);
    const trailing = new THREE.Sphere(new THREE.Vector3(-10 * side, 1, -10), 0.1);
    draw(0);
    assert.equal(volume.keepCaster(leading), false);
    draw(-side * 0.06);
    assert.ok(volume.keepCaster(leading));
    assert.ok(volume.keepExteriorPose(leading.getBoundingBox(new THREE.Box3())));
    assert.equal(volume.keepCaster(trailing), false);
    shadowMap.needsUpdate = false;
    draw(-side * 0.3);
    assert.equal(shadowMap.needsUpdate, false);
    draw(side * 0.4);
    assert.ok(shadowMap.needsUpdate);
    volume.dispose();
  }
});

test('wall filter retains real hits under rotation, negative scale, oblique rays and custom raycasts', () => {
  const parent = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 0.2).translate(0.5, 0, 0));
  parent.add(wall);
  parent.scale.set(-1.3, 1, 0.8);
  parent.rotation.y = 0.5;
  wall.rotation.y = -0.35;
  const caster = new THREE.Raycaster();
  let hits = 0, rejected = 0;
  for (const x of [-2, 0, 3]) {
    wall.position.x = x;
    parent.updateMatrixWorld();
    for (let i = -50; i <= 50; ++i) {
      caster.set(new THREE.Vector3(0, 1, 7), new THREE.Vector3(i / 30, -0.1, -1).normalize());
      const possible = mayHitWall(caster.ray, wall);
      if (caster.intersectObject(wall).length) {
        hits++;
        assert.ok(possible);
      }
      if (!possible) rejected++;
    }
  }
  assert.ok(hits && rejected);
  wall.raycast = () => {};
  assert.ok(mayHitWall(caster.ray, wall));
});
