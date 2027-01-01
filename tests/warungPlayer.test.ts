import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera } from 'three';
import { WarungPlayer } from '../src/world/warungPlayer.ts';
import { WarungVisits } from '../src/world/warungVisits.ts';
import type { AnimatedFbxCharacter } from '../src/world/characters/types.ts';

function setup(aspect = 2, fps = 30) {
  const gestures: string[] = [];
  const noop = () => {};
  const rig = {
    group: new Group(),
    setWalking: noop,
    setUmbrella: noop,
    setCarrying: noop,
    setSitting: noop,
    playGesture: (name: string) => gestures.push(name),
  } as unknown as AnimatedFbxCharacter;
  const dewi = { ...rig, group: new Group(), playGesture: noop } as AnimatedFbxCharacter;
  const camera = new PerspectiveCamera(58, aspect);
  camera.position.set(-5, 7, 27);
  camera.lookAt(4, 1, 20);
  const original = camera.clone();
  const root = rig.group;
  root.position.set(4.6, 0.13, 19);
  root.rotation.y = 0.76;
  const home = root.position.clone();
  const visits = new WarungVisits();
  const overlay = { dataset: {} } as HTMLElement;
  const visit = new WarungPlayer();
  visit.begin(camera, overlay, root, rig, dewi, visits, false);
  function run(seconds: number) {
    for (let i = 0; i < fps * seconds && visit.active; i++) {
      visit.update(1 / fps);
      visit.props();
      assert.ok(camera.position.toArray().every(Number.isFinite));
    }
  }
  function finish() {
    run(16);
    assert.equal(visit.active, false);
    assert.equal(visits.playerHere, false);
    assert.equal(overlay.dataset.warung, undefined);
    assert.ok(camera.position.equals(original.position));
    assert.ok(camera.quaternion.equals(original.quaternion));
    assert.equal(camera.fov, original.fov);
    assert.ok(root.position.equals(home));
    assert.equal(root.rotation.y, 0.76);
  }
  return { visit, gestures, visits, run, finish };
}

test('Warung: two bites or one sip, then restore view and movement', () => {
  for (const fps of [20, 60]) {
    const { visit, gestures, run, finish } = setup(fps === 20 ? 0.5 : 2, fps);
    run(2);
    assert.equal(visit.stationary, true);
    assert.ok(visit.play(fps === 20 ? 'meal' : 'drink', null));
    assert.equal(visit.stationary, false);
    assert.equal(visit.play('meal', null), false);
    finish();
    assert.deepEqual(gestures, fps === 20 ? ['serve_coffee', 'eat', 'eat'] : ['serve_coffee', 'sip']);
  }
});

test('Warung: wait for counter and free seat, allow skip during meal', () => {
  const { visit, visits, run, gestures, finish } = setup();
  Object.defineProperty(visits, 'counterBusy', { value: true, configurable: true });
  Object.defineProperty(visits, 'freeSeat', { value: null, configurable: true });
  visit.play('meal', null);
  run(3);
  Object.defineProperty(visits, 'counterBusy', { value: false });
  run(3);
  assert.deepEqual(gestures, []);
  Object.defineProperty(visits, 'freeSeat', { value: 20.94 });
  run(5);
  assert.deepEqual(gestures, ['serve_coffee', 'eat']);
  visit.leave();
  visit.leave();
  finish();
  assert.deepEqual(gestures, ['serve_coffee', 'eat']);
});

test('Warung: immediate exit and completed takeaway both keep the same bag', () => {
  for (const skip of [true, false]) {
    const { visit, finish } = setup();
    const bag = new Group();
    assert.equal(visit.play('takeaway', null), false);
    assert.ok(visit.play('takeaway', bag));
    assert.equal(bag.visible, false);
    if (skip) visit.leave();
    finish();
    assert.ok(bag.visible);
  }
});
