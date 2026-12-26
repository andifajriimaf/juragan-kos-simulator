import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { YARD_DECOR_CATALOG } from '../src/data/data.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { buildRoofEdgeLights } from '../src/world/roofEdgeLights.ts';
import { buildTerraceStringLights } from '../src/world/terraceStringLights.ts';

test('lampu hias atap & teras dijual di Toko dan belum terpasang di kos baru', () => {
  const item = YARD_DECOR_CATALOG.find((d) => d.id === 'lampu_hias');
  assert.ok(item, 'lampu hias ada di katalog dekor Toko');
  assert.ok(item.price > 0);
  assert.equal(item.unlockLevel, 1);
  assert.equal(item.requiredUpgrade, undefined);
  assert.ok(item.name.length > 0 && item.description.length > 0);

  const st = createInitialState();
  assert.equal(Boolean(st.yardDecor?.lampu_hias), false, 'belum terpasang sebelum dibeli');
});

test('fixture lampu hias tersembunyi sampai dibeli', () => {
  const roofLights = buildRoofEdgeLights(new THREE.Group(), false);
  assert.equal(roofLights.group.visible, false, 'lampu tepi atap tersembunyi sebelum dibeli');

  const stringLights = buildTerraceStringLights(new THREE.Group());
  assert.equal(stringLights.group.visible, false, 'untaian lampu teras tersembunyi sebelum dibeli');
});
