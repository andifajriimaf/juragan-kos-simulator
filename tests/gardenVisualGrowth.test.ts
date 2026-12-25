import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LeftLotGardenPlotState } from '../src/types.ts';
import {
  GARDEN_CROPS,
  GARDEN_CROP_LIST,
  getGardenDaysRemaining,
  getGardenGrowthRatio,
  getGardenGrowthStageLabel,
  getGardenPlantVisualScale,
} from '../src/game/sideZone/gardenRules.ts';
import { buildPlantParts, buildSeedlingParts } from '../src/world/sideZone/gardenCropParts.ts';

function makePlot(overrides: Partial<LeftLotGardenPlotState> = {}): LeftLotGardenPlotState {
  return {
    unlocked: true,
    crop: 'tomat',
    growthDays: 0,
    wateredToday: false,
    ...overrides,
  };
}

test('garden visual growth: rasio, skala bertahap, sisa hari, dan label tahap konsisten', () => {
  const spec = GARDEN_CROPS.tomat;
  const seedling = makePlot({ growthDays: 0 });
  assert.equal(getGardenGrowthRatio(seedling), 0);
  assert.equal(getGardenDaysRemaining(seedling), spec.growDays);
  assert.equal(getGardenGrowthStageLabel(seedling), 'Semai');
  assert.ok(getGardenPlantVisualScale(seedling) >= 0.55);

  const young = makePlot({ growthDays: 1 });
  const youngRatio = getGardenGrowthRatio(young);
  assert.ok(youngRatio > 0 && youngRatio < 0.6);
  assert.equal(getGardenGrowthStageLabel(young), 'Tunas Muda');
  assert.ok(getGardenPlantVisualScale(young) > getGardenPlantVisualScale(seedling));

  const lush = makePlot({ growthDays: 2 });
  assert.ok(getGardenGrowthRatio(lush) >= 0.6);
  assert.equal(getGardenGrowthStageLabel(lush), 'Tumbuh Subur');
  assert.ok(getGardenPlantVisualScale(lush) > getGardenPlantVisualScale(young));

  const ready = makePlot({ growthDays: spec.growDays });
  assert.equal(getGardenGrowthRatio(ready), 1);
  assert.equal(getGardenDaysRemaining(ready), 0);
  assert.equal(getGardenGrowthStageLabel(ready), 'Siap Panen');
  assert.equal(getGardenPlantVisualScale(ready), 1);

  assert.equal(getGardenGrowthStageLabel(makePlot({ unlocked: false })), 'Tersegel');
  assert.equal(getGardenGrowthStageLabel(makePlot({ crop: null })), 'Siap Ditanam');
  assert.equal(getGardenPlantVisualScale(makePlot({ crop: null })), 0);
});

test('garden crop parts: semua jenis punya model tumbuh & siap panen dengan warna instance lengkap', () => {
  for (const crop of GARDEN_CROP_LIST) {
    for (const ready of [false, true]) {
      const parts = buildPlantParts(crop.id, ready);
      assert.ok(parts.length >= 1, `${crop.id} ready=${ready} harus punya bagian 3D`);
      for (const part of parts) {
        assert.ok(part.transforms.length > 0, `${crop.id} ready=${ready} ${part.geo} punya instance`);
        const needsColor =
          part.mat === 'leaf' || part.mat === 'fruitShiny' || part.mat === 'fruitMatte';
        if (needsColor) {
          for (const t of part.transforms) {
            assert.equal(typeof t.color, 'number', `${crop.id} ${part.mat} harus punya warna instance`);
          }
        }
      }
    }
  }
  const seedlingParts = buildSeedlingParts();
  assert.ok(seedlingParts.length >= 2);
  assert.ok(seedlingParts.some((p) => p.transforms.length >= 6));
});
