import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { buildGardenPondsGroup, type GardenPondsHost } from '../src/world/gardenPondsBuilder.ts';
import { stepFountainAnimation } from '../src/world/yardAmbientAnimations.ts';
import { stepKoiPondAnimation } from '../src/world/sideBusinessAnimSystem.ts';
import { disposeObject3D } from '../src/world/disposeObject.ts';

test('cozy ponds keep bench hits, upgrade gates, fish motion and a small visible mesh budget', () => {
  const host: GardenPondsHost = {
    scene: new T.Scene(), tamanMewahGroup: new T.Group(), kolamMewahGroup: new T.Group(),
    tamanLampsGroup: new T.Group(), colliders: [], interactables: [], fountainDrops: [],
    fountainRipples: [], kolamMewahDrops: [], kolamMewahKoi: [], kolamMewahRipples: [],
    tamanFerns: [], kolamFerns: [], tamanButterflies: [],
    mat: color => new T.MeshStandardMaterial({ color }),
    addBox: () => { throw new Error('Static parts should be batched'); },
  };
  const mat = new T.MeshStandardMaterial();
  buildGardenPondsGroup(host, mat, mat, mat, mat);
  const { tamanMewahGroup: garden, kolamMewahGroup: pond, scene } = host;
  assert.equal(garden.visible || pond.visible || host.tamanLampsGroup!.visible, false);
  assert.equal(host.colliders.filter(c => c.requireKolamMewah).length, 3);
  assert.equal(host.colliders.filter(c => c.requireTaman).length, 1);
  assert.equal(host.kolamMewahKoi.length, 5);
  assert.equal(host.interactables.length, 2);
  host.tamanLampsGroup!.visible = true;
  for (const group of [garden, pond]) {
    group.visible = true;
    let meshes = 0;
    scene.traverseVisible(obj => { if (obj instanceof T.Mesh) meshes++; });
    assert.ok(meshes <= 42, 'visible meshes: ' + meshes);
    group.visible = false;
  }
  garden.visible = true;
  const orbit = garden.getObjectByName('garden-koi-orbit')!;
  stepFountainAnimation(host, 1, new T.Vector3(-4.3, 0, 1.35));
  assert.notEqual(orbit.rotation.y, 0);
  const angle = orbit.rotation.y;
  stepFountainAnimation(host, 2, new T.Vector3(40, 0, 0));
  assert.equal(orbit.rotation.y, angle);
  garden.visible = false;
  pond.visible = true;
  const fish = host.kolamMewahKoi[0].mesh;
  const start = fish.position.clone();
  stepKoiPondAnimation(host, 2, new T.Vector3(7.45, 0, 1.65));
  assert.ok(start.distanceTo(fish.position) > .1);
  scene.updateMatrixWorld(true);
  for (const [i, bench] of host.interactables.entries()) {
    const origin = bench.position.clone().setY(2);
    const ray = new T.Raycaster(origin, new T.Vector3(0, -1, 0));
    const hit = ray.intersectObject(bench)[0];
    assert.equal(hit.object.userData.interactable.id, 'garden_bench_pond_' + (i ? 'r' : 'l'));
  }
  disposeObject3D(scene);
  mat.dispose();
});
