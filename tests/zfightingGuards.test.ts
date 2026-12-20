import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GardenPlotBuilder } from '../src/world/sideZone/gardenPlotBuilder.ts';

test('main PerspectiveCamera keeps near >= 0.35 for mobile depth-buffer precision', () => {
  const src = fs.readFileSync(path.resolve('src/main.ts'), 'utf8');
  const m = src.match(/new THREE\.PerspectiveCamera\(\s*[\d.]+,\s*[^,]+,\s*([\d.]+),\s*([\d.]+)\s*\)/);
  assert.ok(m, 'PerspectiveCamera constructor call must exist in src/main.ts');
  const near = Number(m[1]);
  const far = Number(m[2]);
  assert.ok(near >= 0.35, `camera.near (${near}) must be >= 0.35 to prevent mobile z-fighting`);
  assert.ok(far / near <= 700, `camera far/near ratio (${far / near}) should stay <= 700`);
});

test('GardenPlotBuilder locked cross planks are vertically separated to avoid z-fighting', () => {
  const builder = new GardenPlotBuilder();
  try {
    let checkedOverlays = 0;
    for (const child of builder.group.children) {
      for (const sub of child.children) {
        if (sub.children.length === 2 && sub.children[0].position.y > 0.2 && sub.children[1].position.y > 0.2) {
          const dy = Math.abs(sub.children[0].position.y - sub.children[1].position.y);
          assert.ok(dy >= 0.005, `locked cross planks should differ in Y by >= 0.005m, got ${dy}`);
          checkedOverlays++;
        }
      }
    }
    assert.ok(checkedOverlays >= 2, 'expected at least 2 locked garden plot plank overlays');
  } finally {
    builder.dispose();
  }
});
