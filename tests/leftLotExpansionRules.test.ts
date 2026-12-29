import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createDefaultRiskState } from '../src/game/save/saveState.ts';
import { ensureLeftLotGarden } from '../src/game/sideZone/gardenRules.ts';
import {
  ARTISAN_PRODUCTS,
  EXPANSION_LAND_LEVELS,
  EXPANSION_LAND_MAX_LEVEL,
  EXPANSION_PLOT_SPECS,
  EXPANSION_SALE_OPEN,
  PROCESSED_SHIPPING_MULTIPLIER,
  advanceLeftLotExpansionDay,
  canUnlockExpansionPlot,
  canUpgradeExpansionLand,
  consumeExpansionHarvestFromBag,
  ensureLeftLotExpansion,
  getExpansionLandLevel,
  harvestExpansionPlot,
  processArtisanBatchToShippingBin,
  unlockExpansionPlot,
  upgradeExpansionLand,
} from '../src/game/sideZone/leftLotExpansionRules.ts';
import { computeReelTapGain } from '../src/game/sideZone/fishingRules.ts';
import { ShippingBinBuilder } from '../src/world/sideZone/shippingBinBuilder.ts';
import { EXPANSION_PLOT_PLACEMENTS } from '../src/world/sideZone/leftLotExpansionBuilder.ts';

function makeStubState(overrides: Partial<GameState> = {}): GameState {
  const risk = createDefaultRiskState();
  risk.warungSupplies = 10;
  return {
    money: 15_000_000,
    day: 1,
    timeOfDay: 9,
    rating: 4.5,
    energy: 100,
    totalEarned: 0,
    totalSpent: 0,
    risk,
    ...overrides,
  } as GameState;
}

describe('leftLotExpansionRules (Opsi C: Hybrid 2+2 Bertahap)', () => {
  it('backward-compatible: save lama tanpa leftLotExpansion otomatis inisialisasi 4 petak terkunci & tolak array', () => {
    const st = makeStubState();
    assert.equal(st.leftLotExpansion, undefined);
    const exp = ensureLeftLotExpansion(st);
    assert.equal(exp.plots.extra_veggie.unlocked, false);
    assert.equal(exp.plots.fruit_orchard.unlocked, false);
    assert.equal(exp.plots.greenhouse.unlocked, false);
    assert.equal(exp.plots.fish_smokehouse.unlocked, false);

    // Save impor korup berbentuk array tidak merusak state
    st.leftLotExpansion = [] as unknown as GameState['leftLotExpansion'];
    const recovered = ensureLeftLotExpansion(st);
    assert.equal(recovered.plots.extra_veggie.unlocked, false);

    // Save lama yang hanya membuka Rumah Kaca ikut membuka lahan lebar utama (1 lahan)
    const legacyGh = makeStubState();
    ensureLeftLotExpansion(legacyGh).plots.greenhouse.unlocked = true;
    ensureLeftLotExpansion(legacyGh);
    assert.equal(legacyGh.leftLotExpansion?.plots.extra_veggie.unlocked, true);
  });

  it('syarat & urutan buka 4 petak (2 kiri mid-game Rp1,2jt/2jt + 2 seberang late-game >=4.3★ Rp3,8jt/5jt)', () => {
    const st = makeStubState({ money: 15_000_000, rating: 4.0 });
    // Awal hanya 2 bedeng kebun terbuka -> belum boleh beli petak ekspansi
    assert.equal(canUnlockExpansionPlot(st, 'extra_veggie').ok, false);

    // Buka ke-4 bedeng awal
    const garden = ensureLeftLotGarden(st);
    for (const p of garden.plots) p.unlocked = true;

    // Beli Petak Kiri 1 (Rp 1.200.000)
    const u1 = unlockExpansionPlot(st, 'extra_veggie');
    assert.equal(u1.ok, true);
    assert.equal(u1.costPaid, EXPANSION_PLOT_SPECS.extra_veggie.price);
    assert.equal(st.money, 15_000_000 - 1_200_000);

    // Beli Petak Kiri 2 (Rp 2.000.000)
    const u2 = unlockExpansionPlot(st, 'fruit_orchard');
    assert.equal(u2.ok, true);
    assert.equal(st.money, 15_000_000 - 1_200_000 - 2_000_000);

    // Petak Seberang 1 (Rumah Kaca) butuh rating >= 4.3★
    assert.equal(canUnlockExpansionPlot(st, 'greenhouse').ok, false);
    st.rating = 4.3;
    const u3 = unlockExpansionPlot(st, 'greenhouse');
    assert.equal(u3.ok, true);
    assert.equal(u3.costPaid, 3_800_000);

    // Petak Seberang 2 (Tambak & Gubuk Olahan, Rp 5.000.000)
    const u4 = unlockExpansionPlot(st, 'fish_smokehouse');
    assert.equal(u4.ok, true);
    assert.equal(u4.costPaid, 5_000_000);
    assert.equal(st.money, 15_000_000 - 1_200_000 - 2_000_000 - 3_800_000 - 5_000_000);
  });

  it('bonus Rumah Kaca saat hujan deras: tetap panen tiap hari (1 hari) sementara petak luar melambat', () => {
    const st = makeStubState({ testMode: true });
    assert.equal(unlockExpansionPlot(st, 'extra_veggie').ok, true);
    assert.equal(unlockExpansionPlot(st, 'greenhouse').ok, true);

    // 1 hari hujan deras: Rumah Kaca langsung siap panen 1 batch, petak luar baru 0.5/2
    st.day = 2;
    advanceLeftLotExpansionDay(st, 'rain');
    const exp = ensureLeftLotExpansion(st);
    assert.equal(exp.plots.greenhouse.readyBatches, 1);
    assert.equal(exp.plots.extra_veggie.readyBatches, 0);
    assert.equal(exp.plots.extra_veggie.growthProgress, 0.5);

    // Panen Rumah Kaca ke Warung Pecel & ikut dihitung ke misi Kebun KosKita
    const h = harvestExpansionPlot(st, 'greenhouse', 'warung_stock');
    assert.equal(h.ok, true);
    assert.equal(h.warungPortionsAdded, EXPANSION_PLOT_SPECS.greenhouse.warungPortions);
    assert.equal(st.leftLotGarden?.totalHarvested, 1);
  });

  it('Gubuk Olahan & Tambak: Ikan Asap & Selai Buah masuk Kotak Kirim dengan nilai jual 2x', () => {
    const st = makeStubState({ testMode: true });
    assert.equal(unlockExpansionPlot(st, 'fruit_orchard').ok, true);
    assert.equal(unlockExpansionPlot(st, 'fish_smokehouse').ok, true);

    // Maju 2 hari cerah -> petak aktif (Full Lahan Tanah 1 batch, Rumah Kaca 2 batch) tumbuh; petak lama tidak tumbuh ganda
    st.day = 2;
    advanceLeftLotExpansionDay(st, 'sunny');
    st.day = 3;
    advanceLeftLotExpansionDay(st, 'sunny');
    assert.equal(st.leftLotExpansion?.plots.fruit_orchard.readyBatches, 0);
    assert.equal(st.leftLotExpansion?.plots.fish_smokehouse.readyBatches, 0);

    const jamRes = processArtisanBatchToShippingBin(st, 'selai_buah');
    assert.equal(jamRes.ok, true);
    assert.equal(jamRes.shippedValue, ARTISAN_PRODUCTS.selai_buah.basePrice * PROCESSED_SHIPPING_MULTIPLIER);

    const smokedRes = processArtisanBatchToShippingBin(st, 'ikan_asap');
    assert.equal(smokedRes.ok, true);
    assert.equal(
      smokedRes.shippedValue,
      ARTISAN_PRODUCTS.ikan_asap.basePrice * PROCESSED_SHIPPING_MULTIPLIER * (smokedRes.batchesHarvested ?? 1)
    );

    assert.equal(st.leftLotExpansion?.totalProcessedShipped, 1 + (smokedRes.batchesHarvested ?? 0));
    assert.equal(st.leftLotShippingBin?.items.length, 2);
    assert.equal(st.leftLotShippingBin?.items[0].basePrice, ARTISAN_PRODUCTS.selai_buah.shippedPrice);
    assert.equal(st.leftLotShippingBin?.items[1].basePrice, ARTISAN_PRODUCTS.ikan_asap.shippedPrice);
  });

  it('lahan utama bisa diperluas ke belakang bertahap (Lv.1 → Lv.3), hasil panen ikut naik, & aman untuk save lama', () => {
    const st = makeStubState({ money: 10_000_000 });
    // Belum dibeli -> belum bisa diperluas
    assert.equal(canUpgradeExpansionLand(st).ok, false);

    const garden = ensureLeftLotGarden(st);
    for (const p of garden.plots) p.unlocked = true;
    assert.equal(unlockExpansionPlot(st, 'extra_veggie').ok, true);
    const exp = ensureLeftLotExpansion(st);
    assert.equal(getExpansionLandLevel(exp.plots.extra_veggie), 1);

    // Upgrade ke Lv.2: lahan memanjang ke belakang, saldo terpotong, hasil panen ×1,5
    const moneyBefore = st.money;
    const up2 = upgradeExpansionLand(st);
    assert.equal(up2.ok, true);
    assert.equal(up2.newLevel, 2);
    assert.equal(up2.costPaid, EXPANSION_LAND_LEVELS[1].upgradeCost);
    assert.equal(st.money, moneyBefore - EXPANSION_LAND_LEVELS[1].upgradeCost);
    assert.equal(getExpansionLandLevel(exp.plots.extra_veggie), 2);
    assert.ok(EXPANSION_LAND_LEVELS[1].depthMeters > EXPANSION_LAND_LEVELS[0].depthMeters);
    assert.ok(EXPANSION_LAND_LEVELS[1].bedRows > EXPANSION_LAND_LEVELS[0].bedRows);

    exp.plots.extra_veggie.readyBatches = 1;
    const h2 = harvestExpansionPlot(st, 'extra_veggie', 'sell_quick');
    assert.equal(h2.ok, true);
    assert.equal(h2.earned, Math.round(EXPANSION_PLOT_SPECS.extra_veggie.baseHarvestPrice * 1.5));

    // Upgrade ke Lv.3 lalu mentok (tidak bisa diperluas lagi)
    const up3 = upgradeExpansionLand(st);
    assert.equal(up3.ok, true);
    assert.equal(up3.newLevel, 3);
    assert.equal(EXPANSION_LAND_MAX_LEVEL, 3);
    assert.equal(canUpgradeExpansionLand(st).ok, false);
    assert.equal(upgradeExpansionLand(st).ok, false);

    // Hasil lahan di Tas ikut dihargai 2× saat disetor ke Kotak Kirim
    exp.plots.extra_veggie.readyBatches = 1;
    assert.equal(harvestExpansionPlot(st, 'extra_veggie', 'bag').ok, true);
    const deposit = consumeExpansionHarvestFromBag(st, 'extra_veggie', 1);
    assert.equal(deposit.ok, true);
    assert.equal(deposit.shippedValue, EXPANSION_PLOT_SPECS.extra_veggie.baseHarvestPrice * 2);

    // Save lama tanpa landLevel tetap aman (default Lv.1) & nilai aneh diklem ke batas
    const legacy = makeStubState();
    const legacyExp = ensureLeftLotExpansion(legacy);
    assert.equal(getExpansionLandLevel(legacyExp.plots.extra_veggie), 1);
    legacyExp.plots.extra_veggie.unlocked = true;
    legacyExp.plots.extra_veggie.landLevel = 99;
    assert.equal(getExpansionLandLevel(ensureLeftLotExpansion(legacy).plots.extra_veggie), 3);
  });

  it('Mode Tes: perluasan lahan ke belakang gratis & saldo tidak berkurang', () => {
    const st = makeStubState({ testMode: true, money: 0 });
    assert.equal(unlockExpansionPlot(st, 'extra_veggie').ok, true);
    const res = upgradeExpansionLand(st);
    assert.equal(res.ok, true);
    assert.equal(res.costPaid, 0);
    assert.equal(st.money, 0);
    assert.equal(getExpansionLandLevel(ensureLeftLotExpansion(st).plots.extra_veggie), 2);
  });

  it('Kotak Kirim tetap interaktif dan jalur bekas papan bebas hambatan', () => {
    const bin = new ShippingBinBuilder();
    assert.equal(bin.interactables.length, 1);
    assert.equal(bin.colliders.length, 1);
    const bounds = bin.colliders[0];
    assert.ok(bounds.maxX < bin.group.position.x + 1);
    assert.ok(bounds.minX > bin.group.position.x - 1);
    bin.dispose();
  });

  it('guard layout: 1 lahan TANAH DIJUAL lebar di dalam walkBounds & mancing tap-tap adil', () => {
    // 2) 1 lahan ekspansi tunggal yang dilebarkan (kiri–kanan) berada dalam walkBounds & dekat tepi jalan (Z=13.0)
    assert.equal(EXPANSION_PLOT_PLACEMENTS.length, 1);
    const lot = EXPANSION_PLOT_PLACEMENTS[0];
    assert.equal(lot.id, 'extra_veggie');
    assert.equal(lot.x, 0);
    assert.ok(lot.halfWidth >= 10, `Lahan tunggal harus dilebarkan, halfWidth=${lot.halfWidth}`);
    assert.ok(
      lot.x - lot.halfWidth >= -11.5 && lot.x + lot.halfWidth <= 11.5,
      `Lahan X=${lot.x}±${lot.halfWidth} di luar area pandang`
    );
    assert.ok(lot.z >= 12.0 && lot.z <= 14.5, `Lahan Z=${lot.z} terlalu jauh dari jalan`);

    // 2b) Tiap tingkat upgrade memanjangkan lahan ke belakang & menambah bedeng, tetap di dalam walkBounds (maxZ 19.2)
    assert.equal(EXPANSION_LAND_LEVELS[0].depthMeters, lot.halfDepth * 2);
    for (let i = 1; i < EXPANSION_LAND_LEVELS.length; i++) {
      assert.ok(
        EXPANSION_LAND_LEVELS[i].depthMeters > EXPANSION_LAND_LEVELS[i - 1].depthMeters,
        'lahan harus makin dalam ke belakang tiap tingkat'
      );
      assert.ok(
        EXPANSION_LAND_LEVELS[i].bedRows > EXPANSION_LAND_LEVELS[i - 1].bedRows,
        'bedeng lahan harus bertambah tiap tingkat'
      );
    }
    const maxBackZ =
      lot.z - lot.halfDepth + EXPANSION_LAND_LEVELS[EXPANSION_LAND_LEVELS.length - 1].depthMeters;
    assert.ok(maxBackZ <= 19.0, `Ujung belakang lahan Lv.max (${maxBackZ}) harus di dalam walkBounds`);

    // 3) Penjualan lahan sudah dibuka lewat tab "Lahan Ekspansi" di halaman Kebun KosKita
    assert.equal(EXPANSION_SALE_OPEN, true);

    // 4) Mini-game mancing tap-tap (tanpa zona hijau): common >= fresh >= rare >= 10%
    assert.equal(computeReelTapGain(0.9), 16);
    assert.equal(computeReelTapGain(1.2), 14);
    assert.equal(computeReelTapGain(1.45), 11);
  });
});
