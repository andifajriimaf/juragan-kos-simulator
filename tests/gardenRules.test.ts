import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createDefaultRiskState } from '../src/game/save/saveState.ts';
import {
  FERTILIZER_PRICE,
  GARDEN_CROPS,
  GARDEN_PLOT_COUNT,
  GARDEN_PLOT_UNLOCK_COSTS,
  advanceLeftLotGardenDay,
  applyFertilizerToPlot,
  buyFertilizerInMarket,
  buyGardenSeedsInMarket,
  ensureLeftLotGarden,
  getGardenFertilizerStock,
  getGardenPlotInteractLabel,
  getGardenSeedStock,
  getPlotVisualStage,
  harvestGardenPlot,
  isPlotReadyToHarvest,
  plantGardenCrop,
  syncRainAutoWater,
  unlockGardenPlot,
  waterGardenPlot,
} from '../src/game/sideZone/gardenRules.ts';

function makeStubState(overrides: Partial<GameState> = {}): GameState {
  const risk = createDefaultRiskState();
  risk.warungSupplies = 10;
  return {
    money: 500_000,
    day: 1,
    timeOfDay: 8,
    rating: 3.5,
    totalEarned: 0,
    totalSpent: 0,
    risk,
    ...overrides,
  } as GameState;
}

describe('gardenRules (Kebun KosKita Lahan Kiri)', () => {
  it('backward-compatible: save lama tanpa leftLotGarden otomatis dapat 4 bedeng (2 terbuka, 2 terkunci)', () => {
    const st = makeStubState();
    assert.equal(st.leftLotGarden, undefined);

    const garden = ensureLeftLotGarden(st);
    assert.equal(garden.plots.length, GARDEN_PLOT_COUNT);
    assert.equal(garden.plots[0].unlocked, true);
    assert.equal(garden.plots[1].unlocked, true);
    assert.equal(garden.plots[2].unlocked, false);
    assert.equal(garden.plots[3].unlocked, false);
    assert.equal(garden.totalHarvested, 0);
    assert.equal(getPlotVisualStage(garden.plots[0]), 'empty');
    assert.equal(getPlotVisualStage(garden.plots[2]), 'locked');
  });

  it('buka bedeng terkunci potong saldo, tolak jika saldo kurang, dan gratis di Mode Tes', () => {
    const poor = makeStubState({ money: 50_000 });
    const fail = unlockGardenPlot(poor, 2);
    assert.equal(fail.ok, false);
    assert.equal(ensureLeftLotGarden(poor).plots[2].unlocked, false);

    const okState = makeStubState({ money: 300_000 });
    const res = unlockGardenPlot(okState, 2);
    assert.equal(res.ok, true);
    assert.equal(res.cost, GARDEN_PLOT_UNLOCK_COSTS[2]);
    assert.equal(okState.money, 300_000 - GARDEN_PLOT_UNLOCK_COSTS[2]);
    assert.equal(ensureLeftLotGarden(okState).plots[2].unlocked, true);

    const testModeState = makeStubState({ money: 0, testMode: true });
    const testRes = unlockGardenPlot(testModeState, 3);
    assert.equal(testRes.ok, true);
    assert.equal(testRes.cost, 0);
    assert.equal(ensureLeftLotGarden(testModeState).plots[3].unlocked, true);
  });

  it('tanam kangkung/cabai/tomat validasi bedeng terkunci, terisi, dan stok bibit dari Pasar RT 04', () => {
    const st = makeStubState({ money: 20_000 });
    assert.equal(plantGardenCrop(st, 2, 'kangkung').ok, false); // terkunci
    // Belum punya stok bibit -> ditolak dengan arahan ke Pasar RT 04
    const noSeed = plantGardenCrop(st, 0, 'kangkung');
    assert.equal(noSeed.ok, false);
    assert.match(noSeed.reason ?? '', /Toko Tanaman Pasar RT 04/);
    // Saldo kurang untuk beli bibit tomat (35rb) ditolak
    assert.equal(buyGardenSeedsInMarket(st, 'tomat', 1).ok, false);

    // Beli 1 bibit kangkung (15rb) lalu tanam
    const bought = buyGardenSeedsInMarket(st, 'kangkung', 1);
    assert.equal(bought.ok, true);
    assert.equal(st.money, 20_000 - GARDEN_CROPS.kangkung.seedCost);
    assert.equal(getGardenSeedStock(st).kangkung, 1);

    const planted = plantGardenCrop(st, 0, 'kangkung');
    assert.equal(planted.ok, true);
    assert.equal(getGardenSeedStock(st).kangkung, 0);
    assert.equal(getPlotVisualStage(ensureLeftLotGarden(st).plots[0]), 'seedling');

    // Bedeng sudah terisi tidak bisa ditanami ulang
    assert.equal(plantGardenCrop(st, 0, 'kangkung').ok, false);
  });

  it('siram harian & ganti hari: hanya tumbuh bila disiram atau hujan, lalu reset wateredToday', () => {
    const st = makeStubState({ money: 200_000 });
    buyGardenSeedsInMarket(st, 'kangkung', 1);
    buyGardenSeedsInMarket(st, 'cabai', 1);
    plantGardenCrop(st, 0, 'kangkung'); // 2 hari tumbuh
    plantGardenCrop(st, 1, 'cabai'); // 3 hari tumbuh

    // Hari 1: cuma siram bedeng 0, tidak hujan
    const w0 = waterGardenPlot(st, 0);
    assert.equal(w0.ok, true);
    assert.equal(waterGardenPlot(st, 0).ok, false); // sudah disiram hari ini

    const day1 = advanceLeftLotGardenDay(st, false);
    assert.equal(day1.grownCount, 1);
    assert.equal(day1.readyCount, 0);
    const garden = ensureLeftLotGarden(st);
    assert.equal(garden.plots[0].growthDays, 1);
    assert.equal(garden.plots[0].wateredToday, false);
    assert.equal(garden.plots[1].growthDays, 0); // tidak disiram, tidak tumbuh
    assert.equal(getPlotVisualStage(garden.plots[0]), 'growing');

    // Hari 2: hujan (isRain = true) -> keduanya tumbuh walau tidak disiram manual
    const day2 = advanceLeftLotGardenDay(st, true);
    assert.equal(day2.grownCount, 2);
    assert.equal(day2.readyCount, 1); // kangkung (2/2) siap panen!
    assert.equal(isPlotReadyToHarvest(garden.plots[0]), true);
    assert.equal(getPlotVisualStage(garden.plots[0]), 'ready');
    assert.equal(garden.plots[1].growthDays, 1);
    assert.equal(waterGardenPlot(st, 0).ok, false); // sudah siap panen tidak perlu disiram
  });

  it('panen mode sell menambah uang & totalEarned, mode warung_stock menambah warungSupplies', () => {
    const st = makeStubState({ money: 100_000 });
    buyGardenSeedsInMarket(st, 'kangkung', 1);
    buyGardenSeedsInMarket(st, 'tomat', 1);
    plantGardenCrop(st, 0, 'kangkung'); // 2 hari
    plantGardenCrop(st, 1, 'tomat'); // 3 hari

    // Belum siap panen -> tolak
    assert.equal(harvestGardenPlot(st, 0, 'sell').ok, false);

    // 3 hari hujan supaya keduanya siap panen
    advanceLeftLotGardenDay(st, true);
    advanceLeftLotGardenDay(st, true);
    advanceLeftLotGardenDay(st, true);

    const moneyBeforeSell = st.money;
    const sellRes = harvestGardenPlot(st, 0, 'sell', () => 0.99);
    assert.equal(sellRes.ok, true);
    assert.equal(sellRes.earned, GARDEN_CROPS.kangkung.sellPrice);
    assert.equal(st.money, moneyBeforeSell + GARDEN_CROPS.kangkung.sellPrice);
    assert.equal(st.totalEarned, GARDEN_CROPS.kangkung.sellPrice);
    assert.equal(ensureLeftLotGarden(st).plots[0].crop, null);

    const stockRes = harvestGardenPlot(st, 1, 'warung_stock');
    assert.equal(stockRes.ok, true);
    assert.equal(stockRes.warungPortionsAdded, GARDEN_CROPS.tomat.warungPortions);
    assert.equal(st.risk?.warungSupplies, 10 + GARDEN_CROPS.tomat.warungPortions);
    assert.equal(ensureLeftLotGarden(st).totalHarvested, 2);
  });

  it('label interaksi mencerminkan status bedeng dengan jelas', () => {
    const st = makeStubState();
    const garden = ensureLeftLotGarden(st);
    assert.match(getGardenPlotInteractLabel(garden.plots[2], 2), /Buka Bedeng #3/);
    assert.match(getGardenPlotInteractLabel(garden.plots[0], 0), /Tanam di Bedeng #1/);

    buyGardenSeedsInMarket(st, 'cabai', 1);
    plantGardenCrop(st, 0, 'cabai');
    assert.match(getGardenPlotInteractLabel(garden.plots[0], 0), /Siram Cabai Rawit/);

    waterGardenPlot(st, 0);
    assert.match(getGardenPlotInteractLabel(garden.plots[0], 0), /Sudah Disiram/);

    advanceLeftLotGardenDay(st, true);
    advanceLeftLotGardenDay(st, true);
    advanceLeftLotGardenDay(st, true);
    assert.match(getGardenPlotInteractLabel(garden.plots[0], 0), /Panen Cabai Rawit/);
  });

  it('saat hujan (weather === rain), tanaman otomatis tersiram termasuk yang baru ditanam', () => {
    const st = makeStubState({ money: 200_000, weather: 'sunny' });
    buyGardenSeedsInMarket(st, 'kangkung', 1);
    buyGardenSeedsInMarket(st, 'tomat', 1);
    plantGardenCrop(st, 0, 'kangkung');
    assert.equal(ensureLeftLotGarden(st).plots[0].wateredToday, false);

    // Begitu cuaca berubah hujan, syncRainAutoWater otomatis menyiram bedeng yang sedang tumbuh
    st.weather = 'rain';
    assert.equal(syncRainAutoWater(st), 1);
    assert.equal(ensureLeftLotGarden(st).plots[0].wateredToday, true);
    assert.equal(syncRainAutoWater(st), 0); // idempoten

    // Menanam bibit baru di hari hujan langsung berstatus tersiram
    const plantRes = plantGardenCrop(st, 1, 'tomat');
    assert.equal(plantRes.ok, true);
    assert.equal(ensureLeftLotGarden(st).plots[1].wateredToday, true);
  });

  it('Toko Tanaman Pasar RT 04: beli & pakai Pupuk Subur (+1 hari tumbuh) + Mode Tes bebas stok', () => {
    const st = makeStubState({ money: 200_000 });
    buyGardenSeedsInMarket(st, 'kangkung', 1);
    plantGardenCrop(st, 0, 'kangkung'); // 2 hari tumbuh

    const buyFert = buyFertilizerInMarket(st, 2);
    assert.equal(buyFert.ok, true);
    assert.equal(buyFert.costPaid, FERTILIZER_PRICE * 2);
    assert.equal(getGardenFertilizerStock(st), 2);

    assert.equal(applyFertilizerToPlot(st, 0).ok, true);
    assert.equal(ensureLeftLotGarden(st).plots[0].growthDays, 1);
    assert.equal(getGardenFertilizerStock(st), 1);

    // Mode Tes bisa menanam tanpa stok bibit
    const testSt = makeStubState({ money: 0, testMode: true });
    assert.equal(plantGardenCrop(testSt, 0, 'tomat').ok, true);
  });
});
