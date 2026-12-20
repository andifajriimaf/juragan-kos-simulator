import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { FURNITURE_CATALOG } from '../src/data/data.ts';
import {
  FISHING_BAITS,
  FISHING_CATCHES,
  buyFishingBaitInMarket,
  computeFishSellPrice,
  computeFishingEscapeChance,
  consumeActiveFishingBait,
  consumeFishFromBag,
  getActiveFishingBait,
  getFishingBaitStock,
  isFishingGoldenHour,
  isTrophyFishWeight,
  recordLandedFishingCatch,
  rollCatchWeightKg,
  rollFishingCatch,
  selectActiveFishingBait,
  storeCatchInBag,
} from '../src/game/sideZone/fishingRules.ts';
import {
  MARKET_DAILY_PROMO_DISCOUNT_RATE,
  MARKET_DAILY_PROMO_POOL,
  applyMarketDailyPromoPrice,
  buyFurnitureInMarket,
  computeOnlinePrice,
  getDailyMarketPromo,
  orderFurnitureOnline,
} from '../src/game/sideZone/marketRules.ts';
import {
  ACTIVE_EXPANSION_PLOT_IDS,
  ensureLeftLotExpansion,
  getExpansionHarvestBagStock,
  processBagItemToArtisan,
} from '../src/game/sideZone/leftLotExpansionRules.ts';
import {
  depositToShippingBin,
  getDailyHotItem,
  getEligibleHotItemPool,
  matchesHotItem,
  settleShippingBinMorning,
} from '../src/game/sideZone/shippingBinRules.ts';
import {
  COMMUNITY_ORDER_EXPANSION_TEMPLATES,
  fulfillCommunityOrder,
} from '../src/game/sideZone/communityOrderRules.ts';
import { getCollectionBookSummary } from '../src/story/collectionBook.ts';
import { ensureLeftLotGarden } from '../src/game/sideZone/gardenRules.ts';

describe('Kebun & Danau + Pasar RT 04 Depth (#1, #2, #3, 2-Petak Ekspansi)', () => {
  it('#1 Umpan pancing: beli di Pasar, pilih aktif, kurangi lepas/sampah, & habis pakai saat lempar', () => {
    const st = createInitialState();
    st.money = 500_000;
    st.day = 1; // promo day 1 = pet (bukan fishing)

    const buyWorm = buyFishingBaitInMarket(st, 'cacing', 2);
    assert.equal(buyWorm.ok, true);
    assert.equal(getFishingBaitStock(st).cacing, 2);

    const buyPellet = buyFishingBaitInMarket(st, 'pelet_emas', 1);
    assert.equal(buyPellet.ok, true);
    assert.equal(getFishingBaitStock(st).pelet_emas, 1);

    assert.equal(selectActiveFishingBait(st, 'cacing'), true);
    assert.equal(getActiveFishingBait(st), 'cacing');

    // Umpan Cacing menurunkan peluang ikan lepas
    const baseEsc = computeFishingEscapeChance(FISHING_CATCHES.gurame, 1, null);
    const wormEsc = computeFishingEscapeChance(FISHING_CATCHES.gurame, 1, 'cacing');
    assert.ok(wormEsc < baseEsc, 'Umpan cacing harus menurunkan peluang lepas');

    // Konsumsi umpan 2x → habis & activeBait otomatis kembali null
    assert.equal(consumeActiveFishingBait(st), 'cacing');
    assert.equal(getFishingBaitStock(st).cacing, 1);
    assert.equal(consumeActiveFishingBait(st), 'cacing');
    assert.equal(getFishingBaitStock(st).cacing, 0);
    assert.equal(getActiveFishingBait(st), null);

    // Pelet Emas & Golden Hour menaikkan bobot ikan langka secara nyata
    let rareBase = 0;
    let rareBoosted = 0;
    for (let i = 0; i < 200; i++) {
      const r = i / 200;
      if (rollFishingCatch(r, false, false, { timeOfDay: 12, baitId: null }).id === 'gurame') rareBase++;
      if (rollFishingCatch(r, false, false, { timeOfDay: 7, baitId: 'pelet_emas' }).id === 'gurame') rareBoosted++;
    }
    assert.ok(rareBoosted > rareBase, `Peluang gurame boosted (${rareBoosted}) harus > normal (${rareBase})`);
  });

  it('#1 Promo Harian Pasar RT 04: bergilir 7 kategori, diskon 15% belanja langsung saja, online tetap +15% ongkir', () => {
    const seen = new Set<string>();
    for (let day = 1; day <= MARKET_DAILY_PROMO_POOL.length; day++) {
      const promo = getDailyMarketPromo(day);
      assert.equal(promo.discountRate, MARKET_DAILY_PROMO_DISCOUNT_RATE);
      seen.add(promo.category);
    }
    assert.equal(seen.size, MARKET_DAILY_PROMO_POOL.length);

    // Cari hari di mana 'furniture' sedang promo
    let furniturePromoDay = 1;
    for (let d = 1; d <= 14; d++) {
      if (getDailyMarketPromo(d).category === 'furniture') {
        furniturePromoDay = d;
        break;
      }
    }

    const st = createInitialState();
    st.day = furniturePromoDay;
    st.money = 5_000_000;
    const kasurSpec = FURNITURE_CATALOG.find((c) => c.id === 'kasur')!;
    const basePrice = kasurSpec.price;
    const discounted = applyMarketDailyPromoPrice(basePrice, furniturePromoDay, 'furniture');
    assert.ok(discounted < basePrice, 'Harga promo langsung harus lebih murah 15%');

    const beforeDirect = st.money;
    const directRes = buyFurnitureInMarket(st, 'kasur', 1);
    assert.equal(directRes.ok, true);
    assert.equal(beforeDirect - st.money, discounted);

    // Pesanan Online di hari yang sama TIDAK kena diskon promo & tetap +15% ongkir dari harga normal
    const beforeOnline = st.money;
    const onlineRes = orderFurnitureOnline(st, 'kasur', 1);
    assert.equal(onlineRes.ok, true);
    assert.equal(beforeOnline - st.money, computeOnlinePrice(basePrice).totalPrice);

    // Beli umpan di hari promo fishing juga dapat diskon 15%
    let fishingPromoDay = 1;
    for (let d = 1; d <= 14; d++) {
      if (getDailyMarketPromo(d).category === 'fishing') {
        fishingPromoDay = d;
        break;
      }
    }
    st.day = fishingPromoDay;
    const expectedBaitPrice = applyMarketDailyPromoPrice(FISHING_BAITS.pelet_emas.price, fishingPromoDay, 'fishing');
    const beforeBait = st.money;
    assert.equal(buyFishingBaitInMarket(st, 'pelet_emas', 1).ok, true);
    assert.equal(beforeBait - st.money, expectedBaitPrice);
  });

  it('#2 Ekspansi 2 petak besar, migrasi save lama, olah dari Tas 2×, Hot Item, & Pesanan Komunitas tier tinggi', () => {
    assert.deepEqual([...ACTIVE_EXPANSION_PLOT_IDS], ['greenhouse', 'extra_veggie']);

    const st = createInitialState();
    // Awal belum ada petak terbuka -> Hot Item hanya pool dasar (tanpa item ekspansi)
    const basePool = getEligibleHotItemPool(st);
    assert.equal(basePool.some((it) => it.itemId.startsWith('exp_') || it.itemId.startsWith('artisan_')), false);

    // Simulasikan save lama yang membuka fruit_orchard & fish_smokehouse -> migrasi otomatis buka 2 petak besar
    const exp = ensureLeftLotExpansion(st);
    exp.plots.fruit_orchard.unlocked = true;
    exp.plots.fish_smokehouse.unlocked = true;
    ensureLeftLotExpansion(st);
    assert.equal(exp.plots.extra_veggie.unlocked, true);
    assert.equal(exp.plots.greenhouse.unlocked, true);

    // Sesudah terbuka -> Hot Item menyertakan hasil Full Lahan Tanah, Rumah Kaca, Selai Buah, & Ikan Asap
    const expandedPool = getEligibleHotItemPool(st);
    assert.equal(expandedPool.some((it) => it.itemId === 'exp_extra_veggie'), true);
    assert.equal(expandedPool.some((it) => it.itemId === 'artisan_ikan_asap'), true);
    assert.equal(expandedPool.some((it) => it.itemId === 'artisan_selai_buah'), true);

    // Olah dari Tas -> 2× nilai jual
    recordLandedFishingCatch(st, 'nila', true, 1.0);
    assert.equal(storeCatchInBag(st, 'nila', 1.0).ok, true);
    const fishArtisan = processBagItemToArtisan(st, 'ikan_asap');
    assert.equal(fishArtisan.ok, true);
    assert.equal(getExpansionHarvestBagStock(st).ikan_asap, 1);

    const garden = ensureLeftLotGarden(st);
    garden.harvestStock = { tomat: 2 };
    const jamArtisan = processBagItemToArtisan(st, 'selai_buah');
    assert.equal(jamArtisan.ok, true);
    assert.equal(getExpansionHarvestBagStock(st).selai_buah, 1);
    assert.equal(garden.harvestStock.tomat, 1);

    // Pesanan Komunitas tier tinggi memakai item ekspansi di Tas
    const sultanTpl = COMMUNITY_ORDER_EXPANSION_TEMPLATES[1];
    st.communityOrder = {
      id: `order-${sultanTpl.key}`,
      requester: sultanTpl.requester,
      title: sultanTpl.title,
      description: sultanTpl.description,
      requirements: sultanTpl.requirements.map((r) => ({ ...r })),
      rewardMoney: sultanTpl.rewardMoney,
      rewardReputation: sultanTpl.rewardReputation,
      rewardSeedCropId: sultanTpl.rewardSeedCropId,
      rewardSeedQty: sultanTpl.rewardSeedQty,
      startDay: st.day,
      deadlineDay: st.day + 2,
      completed: false,
    };
    const moneyBefore = st.money;
    const fulfill = fulfillCommunityOrder(st);
    assert.equal(fulfill.ok, true);
    assert.equal(st.money - moneyBefore, sultanTpl.rewardMoney);
    assert.equal(getExpansionHarvestBagStock(st).ikan_asap, 0);
    assert.equal(getExpansionHarvestBagStock(st).selai_buah, 0);
  });

  it('#3 Golden Hour, bonus berat hujan, Ikan Babon (+20%), & rekor berat di Album Koleksi', () => {
    assert.equal(isFishingGoldenHour(6.5), true);
    assert.equal(isFishingGoldenHour(9.0), true);
    assert.equal(isFishingGoldenHour(12.0), false);
    assert.equal(isFishingGoldenHour(15.5), true);
    assert.equal(isFishingGoldenHour(18.0), true);

    const gurame = FISHING_CATCHES.gurame;
    const wSun = rollCatchWeightKg(gurame, 0.5, 'sunny');
    const wRain = rollCatchWeightKg(gurame, 0.5, 'rain');
    assert.ok(wRain > wSun, `Berat saat hujan (${wRain}) harus > cerah (${wSun})`);

    const trophyW = gurame.maxKg * 0.9;
    assert.equal(isTrophyFishWeight(gurame, trophyW), true);
    assert.equal(isTrophyFishWeight(gurame, gurame.minKg), false);
    assert.equal(computeFishSellPrice(gurame, trophyW), Math.round(gurame.sellPrice * 1.2));

    // Rekor berat terbesar tersimpan di state & muncul di Album Koleksi
    const st = createInitialState();
    const rec1 = recordLandedFishingCatch(st, 'gurame', true, gurame.minKg);
    assert.equal(rec1.isNewRecord, true);
    assert.equal(rec1.isTrophy, false);
    const rec2 = recordLandedFishingCatch(st, 'gurame', true, trophyW);
    assert.equal(rec2.isNewRecord, true);
    assert.equal(rec2.isTrophy, true);
    const rec3 = recordLandedFishingCatch(st, 'gurame', true, gurame.minKg + 0.1);
    assert.equal(rec3.isNewRecord, false);

    const album = getCollectionBookSummary(st);
    const gurameEntry = album.fish.find((f) => f.id === 'gurame');
    assert.equal(gurameEntry?.bestWeightKg, Math.round(trophyW * 100) / 100);

    // Simpan Ikan Babon ke Tas lalu setor ke Kotak Kirim -> harga dasar memakai bonus +20%
    assert.equal(storeCatchInBag(st, 'gurame', trophyW).ok, true);
    const shipRes = consumeFishFromBag(st, 'gurame', 'shipping_bin', 1);
    assert.equal(shipRes.ok, true);
    assert.equal(st.leftLotShippingBin?.items[0].itemId, 'gurame:trophy');
    assert.equal(st.leftLotShippingBin?.items[0].basePrice, computeFishSellPrice(gurame, gurame.maxKg));
    assert.equal(matchesHotItem('gurame:trophy', 'gurame'), true);
  });

  it('Regresi: campuran Babon + ikan normal tidak saling timpa harga, trophy ter-clamp, & Hot Item terkunci saat setor', () => {
    const gurame = FISHING_CATCHES.gurame;
    const trophyW = gurame.maxKg * 0.9;
    const st = createInitialState();
    st.day = 9; // sebelum buka petak, day 9 != day 9 setelah buka petak (pool membesar)

    // 1. Campuran 1 Babon + 1 normal -> 2 baris terpisah di Kotak Kirim dengan harga masing-masing
    assert.equal(storeCatchInBag(st, 'gurame', trophyW).ok, true);
    assert.equal(storeCatchInBag(st, 'gurame', gurame.minKg).ok, true);
    assert.equal(consumeFishFromBag(st, 'gurame', 'shipping_bin', 2).ok, true);
    const items = st.leftLotShippingBin?.items ?? [];
    const trophyRow = items.find((it) => it.itemId === 'gurame:trophy');
    const normalRow = items.find((it) => it.itemId === 'gurame');
    assert.equal(trophyRow?.quantity, 1);
    assert.equal(trophyRow?.basePrice, computeFishSellPrice(gurame, gurame.maxKg));
    assert.equal(normalRow?.quantity, 1);
    assert.equal(normalRow?.basePrice, gurame.sellPrice);

    // 2. Konsumsi Babon lewat bingkisan/olahan men-clamp trophyFishStock agar ikan normal berikutnya tidak dapat harga Babon
    const st2 = createInitialState();
    assert.equal(storeCatchInBag(st2, 'gurame', trophyW).ok, true);
    assert.equal(consumeFishFromBag(st2, 'gurame', 'gift', 1).ok, true);
    assert.equal(st2.leftLotFishing?.trophyFishStock?.gurame ?? 0, 0);
    assert.equal(storeCatchInBag(st2, 'gurame', gurame.minKg).ok, true);
    assert.equal(consumeFishFromBag(st2, 'gurame', 'shipping_bin', 1).ok, true);
    assert.equal(st2.leftLotShippingBin?.items[0].itemId, 'gurame');
    assert.equal(st2.leftLotShippingBin?.items[0].basePrice, gurame.sellPrice);

    // 3. Hot Item terkunci saat setoran pertama hari itu meski petak ekspansi dibuka sore harinya
    const st3 = createInitialState();
    st3.day = 10;
    const quotedHot = getDailyHotItem(st3.day, st3);
    depositToShippingBin(st3, 'garden', quotedHot.itemId, quotedHot.label, 50_000, 1);
    ensureLeftLotExpansion(st3).plots.extra_veggie.unlocked = true;
    ensureLeftLotExpansion(st3).plots.greenhouse.unlocked = true;
    assert.equal(getDailyHotItem(st3.day, st3).itemId, quotedHot.itemId);
    const settled = settleShippingBinMorning(st3, st3.day);
    assert.ok(settled.hotItemBonus > 0, 'Bonus Hot Item +35% harus tetap cair setelah buka petak di hari yang sama');
  });
});
