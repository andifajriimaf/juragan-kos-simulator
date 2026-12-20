import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  depositAllFromBagToShippingBin,
  getBagStatus,
  getBagUsedCount,
  getTotalShippableInBag,
  hasBagSpace,
} from '../src/game/sideZone/bagRules.ts';
import {
  advanceLeftLotGardenDay,
  consumeGardenHarvestFromBag,
  ensureLeftLotGarden,
  GARDEN_CROPS,
  getGardenHarvestBagStock,
  harvestGardenPlot,
  plantGardenCrop,
  waterGardenPlot,
} from '../src/game/sideZone/gardenRules.ts';
import {
  consumeExpansionHarvestFromBag,
  ensureLeftLotExpansion,
  getExpansionHarvestBagStock,
  harvestExpansionPlot,
  processArtisanBatchToBag,
} from '../src/game/sideZone/leftLotExpansionRules.ts';
import {
  recordLandedFishingCatch,
  storeCatchInBag,
} from '../src/game/sideZone/fishingRules.ts';
import {
  ensureLeftLotShippingBin,
  settleShippingBinMorning,
} from '../src/game/sideZone/shippingBinRules.ts';

describe('Panen ke Tas → Setor Sendiri ke Kotak Kirim (tanpa Usaha Warung pemain)', () => {
  it('panen kebun mode bag masuk ke Tas dulu & menolak panen bila Tas penuh tanpa merusak bedeng', () => {
    const st = createInitialState();
    const garden = ensureLeftLotGarden(st);
    garden.seedStock = { kangkung: 2, cabai: 1 };

    assert.equal(plantGardenCrop(st, 0, 'kangkung').ok, true);
    for (let d = 0; d < GARDEN_CROPS.kangkung.growDays; d++) {
      waterGardenPlot(st, 0);
      advanceLeftLotGardenDay(st, false);
    }

    // Panen ke Tas (RNG deterministik kualitas normal)
    const res = harvestGardenPlot(st, 0, 'bag', () => 0.99);
    assert.equal(res.ok, true);
    assert.equal(res.storedInBag, true);
    assert.equal(getGardenHarvestBagStock(st).kangkung, 1);
    assert.equal(getBagUsedCount(st), 1);
    assert.equal(ensureLeftLotShippingBin(st).items.length, 0);

    // Penuhi sisa slot Tas (kapasitas 10)
    garden.harvestStock = { kangkung: 10 };
    assert.equal(getBagStatus(st).isFull, true);

    // Tanam & matangkan bedeng 1, lalu coba panen saat Tas penuh
    assert.equal(plantGardenCrop(st, 1, 'cabai').ok, true);
    for (let d = 0; d < GARDEN_CROPS.cabai.growDays; d++) {
      waterGardenPlot(st, 1);
      advanceLeftLotGardenDay(st, false);
    }
    const blocked = harvestGardenPlot(st, 1, 'bag');
    assert.equal(blocked.ok, false);
    assert.equal(
      blocked.reason,
      'Tas penuh (10/10)! Setor dulu ke Kotak Kirim atau upgrade Tas.'
    );
    // Bedeng 1 tetap utuh & matang (tidak hilang)
    assert.equal(garden.plots[1].crop, 'cabai');
    assert.equal(garden.plots[1].growthDays, GARDEN_CROPS.cabai.growDays);
  });

  it('panen lahan ekspansi & olahan 2x masuk ke Tas dulu, bisa setor per item & setor semua ke Kotak Kirim + cair pagi Bang Ucok', () => {
    const st = createInitialState();
    const garden = ensureLeftLotGarden(st);
    garden.harvestStock = { tomat: 1 };

    const exp = ensureLeftLotExpansion(st);
    exp.plots.extra_veggie.unlocked = true;
    exp.plots.extra_veggie.readyBatches = 2;
    exp.plots.fruit_orchard.unlocked = true;
    exp.plots.fruit_orchard.readyBatches = 1;
    exp.plots.fish_smokehouse.unlocked = true;
    exp.plots.fish_smokehouse.readyBatches = 1;

    // Tambah 1 ikan di Tas
    recordLandedFishingCatch(st, 'gurame', true, 2.4);
    assert.equal(storeCatchInBag(st, 'gurame').ok, true);

    // Panen ekspansi ke Tas
    const vegRes = harvestExpansionPlot(st, 'extra_veggie', 'bag');
    assert.equal(vegRes.ok, true);
    assert.equal(vegRes.batchesHarvested, 2);
    assert.equal(getExpansionHarvestBagStock(st).extra_veggie, 2);

    // Olahan 2x Selai Buah masuk Tas dulu
    const jamRes = processArtisanBatchToBag(st, 'selai_buah');
    assert.equal(jamRes.ok, true);
    assert.equal(getExpansionHarvestBagStock(st).selai_buah, 1);

    // Total isi Tas: 1 tomat + 1 gurame + 2 extra_veggie + 1 selai_buah = 5
    assert.equal(getBagUsedCount(st), 5);
    assert.equal(getTotalShippableInBag(st), 5);

    // Setor per item dari Tas ke Kotak Kirim
    assert.equal(consumeGardenHarvestFromBag(st, 'tomat', 'shipping_bin', 1).ok, true);
    assert.equal(consumeExpansionHarvestFromBag(st, 'selai_buah', 1).ok, true);
    assert.equal(getBagUsedCount(st), 3);

    // Setor Semua sisa hasil panen & ikan dari Tas ke Kotak Kirim
    const shipAll = depositAllFromBagToShippingBin(st);
    assert.equal(shipAll.ok, true);
    assert.equal(shipAll.totalMoved, 3);
    assert.equal(shipAll.fishMoved, 1);
    assert.equal(shipAll.expansionMoved, 2);
    assert.equal(getBagUsedCount(st), 0);

    // Pagi hari Bang Ucok mencairkan seluruh Kotak Kirim + bonus pengepul & borongan
    const moneyBefore = st.money;
    const settled = settleShippingBinMorning(st);
    assert.ok(settled.totalPayout > 0);
    assert.ok(settled.collectorBonus > 0);
    assert.ok(settled.bulkBonus > 0);
    assert.equal(st.money, moneyBefore + settled.totalPayout);
    assert.equal(ensureLeftLotShippingBin(st).items.length, 0);
  });

  it('save lama tanpa harvestStock & dengan warungTendaOwned tetap kompatibel, serta modal bebas tombol Stok Warung', () => {
    const legacy = createInitialState();
    delete legacy.leftLotGarden;
    delete legacy.leftLotExpansion;
    legacy.warungTendaOwned = true;
    legacy.sideBusiness = 'warung';

    assert.equal(getBagUsedCount(legacy), 0);
    assert.equal(hasBagSpace(legacy, 1).ok, true);

    const gardenModal = readFileSync(resolve('src/ui/modals/leftLotGardenModal.ts'), 'utf8');
    const expModal = readFileSync(resolve('src/ui/modals/leftLotExpansionModal.ts'), 'utf8');
    const bagModal = readFileSync(resolve('src/ui/modals/leftLotBagModal.ts'), 'utf8');
    assert.equal(gardenModal.includes('Stok Warung'), false);
    assert.equal(expModal.includes('Stok Warung'), false);
    assert.equal(bagModal.includes('data-bag-act="warung"'), false);
  });
});
