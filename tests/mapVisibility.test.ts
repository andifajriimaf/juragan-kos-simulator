import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GardenPlotBuilder } from '../src/world/sideZone/gardenPlotBuilder.ts';
import { normalizeGardenField } from '../src/game/sideZone/gardenField.ts';

test('expanded garden keeps soil colors, interaction indices and all instances after a turn', () => {
  const scene = new THREE.Scene();
  const garden = new GardenPlotBuilder(scene);
  scene.add(garden.group);
  const camera = new THREE.PerspectiveCamera(50, 2, .35, 180);
  const state = normalizeGardenField({fieldLevel: 5, plots: [], totalHarvested: 160});
  for (const p of state.plots) {
    p.tilled = true;
    p.crop = 'kangkung';
    p.growthDays = 25;
  }
  garden.syncState(state);
  const soil = garden.group.children.find(o => o instanceof THREE.InstancedMesh && !!o.instanceColor);
  assert.ok(soil instanceof THREE.InstancedMesh);
  assert.equal(soil.count, 50);
  garden.setWateringWetness(45, .82);
  const color = new THREE.Color();
  soil.getColorAt(45, color);
  const matrices = soil.instanceMatrix.array.slice();
  const aim = (x: number) => {
    camera.position.set(8, 4, -4);
    camera.lookAt(x,0,-4);
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    garden.prepareView(camera, false);
    return scene.children.filter(m => m instanceof THREE.InstancedMesh && m.visible);
  };
  assert.equal(aim(20).length, 0);
  assert.ok(garden.interactables[45].visible);
  garden.restoreView();
  assert.ok(soil.visible);
  assert.ok(aim(-4).length >= 2);
  garden.restoreView();
  const after = new THREE.Color();
  soil.getColorAt(45, after);
  assert.deepEqual(after, color);
  assert.deepEqual(soil.instanceMatrix.array, matrices);
  assert.equal(garden.interactables[45].userData.interactable.gardenPlotIndex, 45);
  garden.dispose();
  assert.equal(scene.children.length, 0);
});

