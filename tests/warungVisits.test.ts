import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { WarungVisits } from '../src/world/warungVisits.ts';
import type { StreetWalkerEntity } from '../src/world/streetTrafficSystem.ts';

function walker(id: string): StreetWalkerEntity {
  const group = new Group();
  group.visible = false;
  const noop = () => {};
  return {
    id,
    rig: {
      group,
      setSitting: noop,
      setWalking: noop,
      setCarrying: noop,
      setUmbrella: noop,
      update: noop,
      isWalking: false,
      isSitting: false,
      setBuildAndHeight: noop,
    },
    dir: 1,
    speed: 1.35,
    laneZ: 18,
    zOffset: 0,
    spawnT: 1,
    pecelPhase: 'walk',
    pecelTimer: 0,
    pecelCooldown: 0,
    kresekMesh: new Group(),
    umbrellaColor: 0,
  };
}

test('warung reuses parked walkers and table settings, respecting the mobile limit and conversations', () => {
  for (const limit of [2, 5]) {
    const service = new WarungVisits();
    const dewi = walker('dewi').rig;
    const walkers = ['talking', 'a', 'b', 'c'].map(walker);
    const props = service.group.children.slice();
    let maxMeals = 0;
    let departures = 0;
    for (let i = 0; i < 1800; i++) {
      service.update(1 / 30, dewi, true, true, walkers, true, limit, 'talking');
      assert.equal(walkers[0].pecelPhase, 'walk');
      const meals = props.filter((p) => p.name.includes('nasi pecel') && p.visible);
      maxMeals = Math.max(maxMeals, meals.length);
      if (walkers.some((w) => w.pecelCooldown > 0 && w.pecelPhase === 'walk')) departures++;
    }
    assert.ok(departures > 0);
    assert.equal(maxMeals, limit === 2 ? 1 : 2);
    service.update(1 / 30, dewi, false, true, walkers, false, limit, null);
    assert.ok(walkers.every((w) => !w.rig.group.visible && w.pecelPhase === 'walk'));
    assert.equal(service.group.visible, false);
    service.update(1 / 30, dewi, true, false, walkers, false, limit, null);
    assert.equal(service.group.visible, false);
    assert.ok(props.every((p, i) => p === service.group.children[i]));
  }
});

test('last diners finish eating and leave without admitting another customer', () => {
  const service = new WarungVisits();
  const walkers = ['first', 'second'].map(walker);
  const dewi = walker('dewi').rig;
  const tick = (admit: boolean) => service.update(1 / 30, dewi, true, true, walkers, false, 5, null, admit, admit);
  tick(true);
  assert.ok(service.occupied);
  let ate = false;
  for (let i = 0; i < 1200; i++) {
    tick(false);
    if (service.group.children.some((p) => p.name.includes('nasi pecel') && p.visible)) ate = true;
    assert.equal(walkers[1].pecelPhase, 'walk');
  }
  assert.ok(ate);
  assert.equal(service.occupied, false);
  assert.equal(walkers[0].pecelPhase, 'walk');
});
