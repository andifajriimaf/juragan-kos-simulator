import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { enableGardenField, ensureLeftLotGarden, hoeGardenPlot, plantGardenCrop, waterGardenPlot, advanceLeftLotGardenDay, harvestGardenPlot, upgradeGardenField, getGardenSeedStock, getGardenHarvestBagStock, applyFertilizerToPlot } from '../src/game/sideZone/gardenRules.ts';
import { GARDEN_FIELD_CELLS, GARDEN_FIELD_LEVELS, isGardenAreaCleared } from '../src/game/sideZone/gardenField.ts';
import { canUnlockExpansionPlot } from '../src/game/sideZone/leftLotExpansionRules.ts';

test('new garden grows 6 to 72 unique cells; all remain west of lake and inside stage cleanup',()=>{
  const st=createInitialState();
  const garden=enableGardenField(st);
  assert.equal(garden.plots.filter(p=>p.unlocked).length,6);
  assert.equal(garden.plots.length,72);
  assert.equal(new Set(GARDEN_FIELD_CELLS.map(c=>`${c.x},${c.z}`)).size,72);
  for(const spec of GARDEN_FIELD_LEVELS){
    const cells=GARDEN_FIELD_CELLS.filter(c=>c.tier<=spec.level);
    assert.equal(cells.length,spec.count);
    for(const c of cells) {assert.ok(c.x+.68<3.95);assert.ok(isGardenAreaCleared(c.x,c.z,spec.level));}
  }
  assert.equal(isGardenAreaCleared(4,-2,5),false);
  assert.equal(isGardenAreaCleared(-8,-14,1),false);
  assert.equal(canUnlockExpansionPlot(st,'extra_veggie').ok,false);
});
test('legacy migration retains crop, stock, progress, paid land, and does not duplicate',()=>{
 const st=createInitialState(), old=ensureLeftLotGarden(st);
 old.plots[2]={unlocked:true,crop:'tomat',growthDays:2,wateredToday:true,careCount:2};old.totalHarvested=13;old.seedStock={tomat:7};old.harvestStock={cabai:2};
 const g=enableGardenField(st);
 assert.equal(g.fieldLevel,2);assert.equal(g.plots[2].crop,'tomat');assert.equal(g.plots[2].growthDays,2);assert.equal(g.plots[2].tilled,true);assert.equal(g.totalHarvested,13);
 assert.equal(g.plots.filter(p=>p.crop).length,1);assert.equal(getGardenSeedStock(st).tomat,7);assert.equal(getGardenHarvestBagStock(st).cabai,2);
 const restored=JSON.parse(JSON.stringify(st));const loaded=enableGardenField(restored);
 assert.deepEqual(loaded,g);
});
test('hoe before seed, dry day blocks growth, rainy day & harvest work above legacy index',()=>{
 const st=createInitialState();st.money=5_000_000;
 const g=enableGardenField(st);g.seedStock={kangkung:3};g.fertilizerStock=1;
 assert.equal(plantGardenCrop(st,5,'kangkung').ok,false);
 assert.equal(hoeGardenPlot(st,6).ok,false);
 assert.equal(hoeGardenPlot(st,5).ok,true);
 assert.equal(plantGardenCrop(st,5,'kangkung').ok,true);
 assert.equal(getGardenSeedStock(st).kangkung,2);
 assert.equal(advanceLeftLotGardenDay(st,false).grownCount,0);
 assert.equal(waterGardenPlot(st,5).ok,true);assert.equal(waterGardenPlot(st,5).ok,false);
 advanceLeftLotGardenDay(st,false);
 assert.equal(applyFertilizerToPlot(st,5).ok,true);
 assert.equal(harvestGardenPlot(st,5,'bag',()=>1).ok,true);
 assert.equal(harvestGardenPlot(st,5,'bag',()=>1).ok,false);
 assert.equal(g.plots[5].tilled,true);assert.equal(getGardenHarvestBagStock(st).kangkung,1);
});
test('upgrades sequential, level or harvest milestone and cash required, no double charge',()=>{
 const st=createInitialState();st.money=5_000_000;const g=enableGardenField(st);
 assert.equal(upgradeGardenField(st,6).ok,false);
 g.totalHarvested=160;
 assert.equal(upgradeGardenField(st,18).ok,false);
 let expected=st.money;
 for(const spec of GARDEN_FIELD_LEVELS.slice(1)){
   const oldCount=g.plots.filter(p=>p.unlocked).length;
   assert.equal(upgradeGardenField(st,oldCount).ok,true);expected-=spec.cost;
   assert.equal(st.money,expected);assert.equal(g.plots.filter(p=>p.unlocked).length,spec.count);
   assert.equal(upgradeGardenField(st,oldCount).ok,false);
 }
 assert.equal(upgradeGardenField(st,72).ok,false);
});

test('48-slot saves keep crops in their old world positions after widening', () => {
  const state = createInitialState();
  const garden = enableGardenField(state);
  garden.fieldLevel = 5;
  garden.plots = Array.from({ length: 48 }, (_, i) => ({
    unlocked: true, crop: 'tomat' as const, growthDays: i, wateredToday: true,
  }));
  const original = garden.plots.slice();
  enableGardenField(state);
  enableGardenField(state);
  assert.equal(garden.plots.length, 72);
  assert.equal(garden.plots.filter(p => p.crop).length, 48);
  original.forEach((plot, i) => {
    const row = i < 12 ? Math.floor(i / 3) % 2 : Math.floor(i / 6);
    const col = i < 12 ? i % 3 + (i >= 6 ? 3 : 0) : i % 6;
    const cell = GARDEN_FIELD_CELLS[garden.plots.indexOf(plot)];
    assert.equal(cell.x, -9.65 + col * 1.48 + (col >= 3 ? .88 : 0));
    assert.equal(cell.z, -.6 - row * 2.48);
  });
});
