import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const fishingPondPath = resolve('src/world/sideZone/fishingPondBuilder.ts');
const leftLotPath = resolve('src/world/sideZone/leftLotScene.ts');

test('FishingPondBuilder adds 3 underwater fish silhouettes and 2 dragonflies without shadow casters or update allocations', () => {
  const src = readFileSync(fishingPondPath, 'utf8');
  assert.match(src, /lake_ambient_fish/);
  assert.match(src, /lake_ambient_dragonflies/);
  assert.match(src, /for \(let i = 0; i < 3; i\+\+\)/);
  assert.match(src, /for \(let i = 0; i < 2; i\+\+\)/);
  assert.match(src, /const clearWater = !this\.isFrozen && !this\.isRaining;/);
  assert.match(src, /const isDaytime = safeHour >= 6\.0 && safeHour < 18\.5;/);
  assert.match(src, /this\.dragonfliesGroup\.visible = showDragonflies;/);
  assert.doesNotMatch(src, /ambientFish[^;]*castShadow\s*=\s*true/);
  assert.doesNotMatch(src, /dragonfl[^;]*castShadow\s*=\s*true/);

  // Ensure update() does not allocate THREE objects
  const updateStart = src.indexOf('public update(dt: number');
  const updateEnd = src.indexOf('private updateActiveFishingAnim(');
  assert.ok(updateStart > 0 && updateEnd > updateStart);
  const updateBody = src.slice(updateStart, updateEnd);
  assert.doesNotMatch(updateBody, /\bnew THREE\./);
});

test('LeftLotZone adds 14 golden pollen sun motes (1 THREE.Points draw call) active only during sunny morning/afternoon', () => {
  const src = readFileSync(leftLotPath, 'utf8');
  assert.match(src, /const POLLEN_PARTICLE_COUNT = 14;/);
  assert.match(src, /left-lot-pollen-motes/);
  assert.match(src, /new THREE\.Points\(pollenGeo, this\.pollenMat\)/);
  assert.match(src, /this\.activeWeather === 'sunny' && isMorningOrAfternoon/);
  assert.match(src, /this\.fishingPond\.update\(safeDt, this\.lastTimeOfDay\)/);
  assert.doesNotMatch(src, /\bany\b/);

  // Ensure update() does not allocate THREE objects
  const updateStart = src.indexOf('public update(dt: number');
  const disposeStart = src.indexOf('public dispose(): void');
  assert.ok(updateStart > 0 && disposeStart > updateStart);
  const updateBody = src.slice(updateStart, disposeStart);
  assert.doesNotMatch(updateBody, /\bnew THREE\./);
});
