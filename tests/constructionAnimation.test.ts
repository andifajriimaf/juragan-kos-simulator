import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ConstructionAnimation } from '../src/world/constructionAnimation.ts';

function setup() {
  const scene = new THREE.Scene();
  const target = new THREE.Group();
  const roof = new THREE.Group();
  const anim = new ConstructionAnimation();
  return { scene, target, roof, anim };
}

test('start shows the target small and adds the FX group', () => {
  const { scene, target, roof, anim } = setup();
  anim.start(scene, 'lahan_baru', target, roof, 0, 14.5);
  assert.equal(target.visible, true);
  assert.equal(target.scale.y, 0.05);
  assert.equal(scene.children.length, 1);
});

test('update rises the building and finishes after the 6s duration', () => {
  const { scene, target, roof, anim } = setup();
  anim.start(scene, 'lahan_baru', target, roof, 0, 14.5);
  assert.equal(anim.update(2.5, scene), false);
  assert.ok(target.scale.y > 0.05);
  assert.ok(target.scale.y < 1);

  assert.equal(anim.update(4.0, scene), true);
  assert.equal(target.scale.y, 1);
  assert.equal(target.position.y, 0);
  assert.equal(scene.children.length, 0);
});

test('cancel restores the target and removes the FX immediately', () => {
  const { scene, target, roof, anim } = setup();
  anim.start(scene, 'lantai_2', target, roof, 3.18, 0);
  anim.update(1, scene);
  anim.cancel(scene);
  assert.equal(target.scale.y, 1);
  assert.equal(target.position.y, 0);
  assert.equal(roof.position.y, 3.18);
  assert.equal(scene.children.length, 0);
  assert.equal(anim.update(1, scene), false);
});

test('starting again replaces the previous animation instead of stacking FX', () => {
  const { scene, target, roof, anim } = setup();
  anim.start(scene, 'lahan_baru', target, roof, 0, 14.5);
  anim.start(scene, 'blok_b_lantai_2', target, roof, 3.18, 14.5);
  assert.equal(scene.children.length, 1);
});
