import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SeasonalSurfaceMaterials } from '../src/world/seasonalSurfaceMaterials.ts';

test('existing exterior materials darken in rain and restore original colors without cloning meshes', () => {
  const mat = new THREE.MeshStandardMaterial({ color: 0xc57d53, roughness: 0.8 });
  const dry = mat.color.getHex();
  const surface = new SeasonalSurfaceMaterials();
  surface.add(mat);
  surface.sync(true);
  assert.ok(mat.color.getHex() !== dry);
  assert.ok(mat.roughness < 0.8);
  surface.sync(false);
  assert.equal(mat.color.getHex(), dry);
  assert.equal(mat.roughness, 0.8);
  surface.remove(new Set([mat]));
  surface.sync(true);
  assert.equal(mat.color.getHex(), dry);
  surface.clear();
  mat.dispose();
});
