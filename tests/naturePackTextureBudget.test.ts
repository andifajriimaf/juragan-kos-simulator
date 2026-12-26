import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { computeBudgetedTextureSize } from '../src/world/gltfTextureBudget.ts';

test('computeBudgetedTextureSize menjaga rasio & membatasi sisi terpanjang', () => {
  assert.deepEqual(computeBudgetedTextureSize(2048, 2048, 512), { width: 512, height: 512 });
  assert.deepEqual(computeBudgetedTextureSize(2048, 1024, 512), { width: 512, height: 256 });
  assert.deepEqual(computeBudgetedTextureSize(1024, 1024, 0), { width: 1024, height: 1024 });
  assert.deepEqual(computeBudgetedTextureSize(256, 256, 512), { width: 256, height: 256 });
  assert.deepEqual(computeBudgetedTextureSize(Number.NaN, 0, 512), { width: 1, height: 1 });
});

test('kit pohon nature-pack berbagi template & menerapkan anggaran tekstur di semua zona', () => {
  const kit = readFileSync(resolve('src/world/naturePackTrees.ts'), 'utf8');
  assert.match(kit, /applyGltfTextureBudget\(gltf\.scene\)/);
  assert.match(kit, /sharedTemplatesPromise/);
  assert.match(kit, /geometry\.userData\.shared = true/);

  const props = readFileSync(resolve('src/world/realisticPropsLoader.ts'), 'utf8');
  assert.match(props, /loadKosTreeTemplates\(loader\)/);
  assert.match(props, /COMMON_TREE_MODEL_URLS/);
  assert.match(props, /PINE_TREE_MODEL_URL/);

  const lake = readFileSync(resolve('src/world/sideZone/leftLotTrees.ts'), 'utf8');
  assert.match(lake, /loadKosTreeTemplates\(loader\)/);

  const market = readFileSync(resolve('src/world/sideZone/marketScene.ts'), 'utf8');
  assert.match(market, /loadKosTreeTemplates\(loader, false\)/);
});
