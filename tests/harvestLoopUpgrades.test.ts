import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createInitialState } from '../src/game/save/saveState.ts';
import {
  SHIPPING_BIN_HOT_ITEM_BONUS_RATE,
  calculateShippingBinPayout,
  depositToShippingBin,
  getDailyHotItem,
  matchesHotItem,
  settleShippingBinMorning,
} from '../src/game/sideZone/shippingBinRules.ts';
import {
  GARDEN_CROPS,
  GOLD_HARVEST_PRICE_MULTIPLIER,
  advanceLeftLotGardenDay,
  applyFertilizerToPlot,
  buyFertilizerInMarket,
  buyGardenSeedsInMarket,
  computeGoldHarvestChance,
  consumeGardenHarvestFromBag,
  ensureLeftLotGarden,
  getGardenGoldHarvestBagStock,
  getGoldHarvestPrice,
  harvestGardenPlot,
  isCropInSeason,
  plantGardenCrop,
  waterGardenPlot,
} from '../src/game/sideZone/gardenRules.ts';
import { getBagUsedCount } from '../src/game/sideZone/bagRules.ts';
import { ensureLeftLotExpansion } from '../src/game/sideZone/leftLotExpansionRules.ts';
import {
  applyNpcGift,
  getAvailableGiftItems,
} from '../src/story/friendship.ts';
import {
  claimAlbumMilestone,
  getCollectionBookSummary,
  recordDiscoveredCrop,
  recordDiscoveredFish,
} from '../src/story/collectionBook.ts';
import {
  ensureActiveCommunityOrder,
  fulfillCommunityOrder,
  getCommunityOrderProgress,
} from '../src/game/sideZone/communityOrderRules.ts';
import { getMarketKeeperDialogue } from '../src/game/sideZone/marketRules.ts';
import { renderTasksTab } from '../src/ui/phone/tasksTab.ts';

describe('Paket 5 Upgrade Gameplay Loop D1–D30 (#1–#5)', () => {
  it('#1 Hot Item Harian Bang Ucok (+35% di Kotak Kirim) & rekor setoran', () => {
    const st = createInitialState();
    st.day = 1;
    const hotDay1 = getDailyHotItem(1);
    assert.equal(hotDay1.bonusRate, SHIPPING_BIN_HOT_ITEM_BONUS_RATE);
    assert.equal(matchesHotItem(hotDay1.itemId, hotDay1.itemId), true);
    assert.equal(matchesHotItem(`${hotDay1.itemId}:gold`, hotDay1.itemId), true);

    depositToShippingBin(st, hotDay1.source, hotDay1.itemId, hotDay1.label, 100_000, 2);
    const quote = calculateShippingBinPayout(st.leftLotShippingBin, 1);
    assert.equal(quote.hotItemBonus, 70_000);
    assert.equal(quote.hotItemLabel, hotDay1.label);

    // Pagi hari 2: mencairkan setoran hari 1 dengan Hot Item hari 1 + rekor perdana (>=150rb)
    st.day = 2;
    const settled = settleShippingBinMorning(st);
    assert.equal(settled.settled, true);
    assert.equal(settled.hotItemBonus, 70_000);
    assert.equal(settled.isNewRecord, true);
    assert.ok(settled.bangUcokDialogue && settled.bangUcokDialogue.includes('Bang Ucok'));

    // Pecah rekor kedua: lebih besar dari rekor pertama
    depositToShippingBin(st, 'garden', 'tomat', 'Tomat Segar', 200_000, 3);
    st.day = 3;
    const record2 = settleShippingBinMorning(st);
    assert.equal(record2.isNewRecord, true);
    assert.ok(record2.bangUcokDialogue?.includes('pecah rekor'));
  });

  it('#2 Tanaman Musiman Eksklusif di Kios Bibit & Panen Kualitas Emas (★ 1,5×)', () => {
    const st = createInitialState();
    st.money = 1_000_000;

    // Hari 1 (Musim Semi, sunny): Jagung tersedia, Wortel Salju tutup
    st.day = 1;
    st.weather = 'sunny';
    assert.equal(isCropInSeason(GARDEN_CROPS.jagung, st.day, st.weather), true);
    assert.equal(isCropInSeason(GARDEN_CROPS.wortel, st.day, st.weather), false);
    assert.equal(buyGardenSeedsInMarket(st, 'wortel', 1).ok, false);
    assert.equal(buyGardenSeedsInMarket(st, 'jagung', 2).ok, true);

    // Musim Salju (Hari 31, snow): Wortel tersedia
    st.day = 31;
    st.weather = 'snow';
    assert.equal(isCropInSeason(GARDEN_CROPS.wortel, st.day, st.weather), true);
    assert.equal(buyGardenSeedsInMarket(st, 'wortel', 1).ok, true);

    // Hujan: Sawi tersedia
    st.day = 5;
    st.weather = 'rain';
    assert.equal(isCropInSeason(GARDEN_CROPS.sawi, st.day, st.weather), true);
    assert.equal(buyGardenSeedsInMarket(st, 'sawi', 1).ok, true);

    // Tanam jagung, siram + beri Pupuk Subur -> peluang Kualitas Emas ★ naik signifikan
    st.weather = 'sunny';
    assert.equal(plantGardenCrop(st, 0, 'jagung').ok, true);
    assert.equal(buyFertilizerInMarket(st, 2).ok, true);
    assert.equal(waterGardenPlot(st, 0).ok, true);
    assert.equal(applyFertilizerToPlot(st, 0).ok, true);
    advanceLeftLotGardenDay(st, false);
    assert.equal(waterGardenPlot(st, 0).ok, true);
    advanceLeftLotGardenDay(st, false);

    const plot = ensureLeftLotGarden(st).plots[0];
    assert.ok(computeGoldHarvestChance(plot) >= 0.5);

    // Panen deterministik Kualitas Emas ★ masuk Tas
    const harv = harvestGardenPlot(st, 0, 'bag', () => 0.01);
    assert.equal(harv.ok, true);
    assert.equal(harv.isGold, true);
    assert.equal(getGardenGoldHarvestBagStock(st).jagung, 1);
    assert.equal(getBagUsedCount(st), 1);

    // Setor panen Emas ★ ke Kotak Kirim -> harga dasar 1,5× & itemId :gold
    const shipRes = consumeGardenHarvestFromBag(st, 'jagung', 'shipping_bin', 1, true);
    assert.equal(shipRes.ok, true);
    assert.equal(st.leftLotShippingBin?.items[0]?.itemId, 'jagung:gold');
    assert.equal(
      st.leftLotShippingBin?.items[0]?.basePrice,
      Math.round(GARDEN_CROPS.jagung.sellPrice * GOLD_HARVEST_PRICE_MULTIPLIER)
    );
    assert.equal(getGoldHarvestPrice(GARDEN_CROPS.jagung), 180_000);
  });

  it('#3 Bingkisan hasil kebun/olahan dari Tas & pengungkapan Favorit NPC di Album RT 04', () => {
    const st = createInitialState();
    st.day = 3;
    const garden = ensureLeftLotGarden(st);
    garden.harvestStock = { kangkung: 1 };
    const exp = ensureLeftLotExpansion(st);
    exp.harvestStock = { selai_buah: 1 };

    const gifts = getAvailableGiftItems(st);
    assert.ok(gifts.some((g) => g.id === 'sayur_kebun' && g.sublabel.includes('Stok di Tas: 1')));
    assert.ok(gifts.some((g) => g.id === 'olahan_kebun'));

    // Sebelum memberi bingkisan favorit: favorit Bu Dewi belum terungkap di Album
    const beforeAlbum = getCollectionBookSummary(st);
    const buDewiBefore = beforeAlbum.npcFavorites.find((f) => f.key === 'bu_dewi');
    assert.equal(buDewiBefore?.discovered, false);

    // Beri sayur dari Tas ke Bu Dewi (favoritnya!) -> stok Tas berkurang & terungkap di Album
    const giftRes = applyNpcGift(st, 'bu_dewi', 'sayur_kebun');
    assert.equal(giftRes.applied, true);
    assert.equal(giftRes.isFavorite, true);
    assert.equal(garden.harvestStock?.kangkung ?? 0, 0);

    const afterAlbum = getCollectionBookSummary(st);
    const buDewiAfter = afterAlbum.npcFavorites.find((f) => f.key === 'bu_dewi');
    assert.equal(buDewiAfter?.discovered, true);
    assert.ok(buDewiAfter?.favoriteLabel.includes('Sayur'));

    // Beri olahan dari Tas ke Mbak Rini -> stok olahan Tas berkurang
    const expGift = applyNpcGift(st, 'mbak_rini', 'olahan_kebun');
    assert.equal(expGift.applied, true);
    assert.equal(exp.harvestStock?.selai_buah ?? 0, 0);
  });

  it('#4 Pesanan Komunitas Mingguan RT 04 di HP Juragan', () => {
    const st = createInitialState();
    st.day = 1;
    const order = ensureActiveCommunityOrder(st);
    assert.equal(order.completed, false);
    assert.equal(getCommunityOrderProgress(st).canFulfill, false);

    // Penuhi stok Tas sesuai requirement pesanan pertama (2 Kangkung + 2 Lele)
    const garden = ensureLeftLotGarden(st);
    garden.harvestStock = { kangkung: 2 };
    st.leftLotFishing = {
      lastFishedDay: 1,
      castsToday: 2,
      totalCaught: 2,
      fishStock: { lele: 2 },
    };

    const prog = getCommunityOrderProgress(st);
    assert.equal(prog.canFulfill, true);

    const moneyBefore = st.money;
    const repBefore = st.reputation ?? 0;
    const res = fulfillCommunityOrder(st);
    assert.equal(res.ok, true);
    assert.equal(st.communityOrder?.completed, true);
    assert.equal(st.money, moneyBefore + order.rewardMoney);
    assert.equal(st.reputation, Math.min(100, repBefore + order.rewardReputation));
    assert.equal(garden.seedStock?.[order.rewardSeedCropId], order.rewardSeedQty);
    assert.equal(garden.harvestStock?.kangkung ?? 0, 0);
    assert.equal(st.leftLotFishing.fishStock?.lele ?? 0, 0);
  });

  it('#5 Obrolan Penjaga Kios Pasar H-2 Festival & Milestone Album RT 04 (50%/100%)', () => {
    // Hari 5 = H-2 menuju Festival Hari 7 Musim Semi (SEASONAL_FESTIVAL_DAY = 7)
    const h2 = getMarketKeeperDialogue(5, 'sunny', 'seed');
    assert.equal(h2.isFestivalCountdown, true);
    assert.ok(h2.quote.includes('H-2'));

    const normal = getMarketKeeperDialogue(3, 'rain', 'fishing');
    assert.equal(normal.isFestivalCountdown, false);

    // Milestone Album RT 04: buka >=50% koleksi lalu klaim hadiah + bonus pengepul permanen
    const st = createInitialState();
    recordDiscoveredFish(st, 'lele');
    recordDiscoveredFish(st, 'nila');
    recordDiscoveredFish(st, 'patin');
    recordDiscoveredFish(st, 'gurame');
    recordDiscoveredCrop(st, 'kangkung');
    recordDiscoveredCrop(st, 'cabai');
    recordDiscoveredCrop(st, 'tomat');
    recordDiscoveredCrop(st, 'jagung');
    recordDiscoveredCrop(st, 'sawi');
    recordDiscoveredCrop(st, 'wortel');

    const summary = getCollectionBookSummary(st);
    assert.ok(summary.percent >= 50);

    const moneyBefore = st.money;
    const claim50 = claimAlbumMilestone(st, 'half');
    assert.equal(claim50.ok, true);
    assert.equal(st.money, moneyBefore + 350_000);
    assert.equal(claimAlbumMilestone(st, 'half').ok, false); // tidak bisa klaim 2x

    // Bonus pengepul permanen +5% aktif saat settlement Kotak Kirim
    depositToShippingBin(st, 'garden', 'cabai', 'Cabai Rawit', 100_000, 1);
    st.day = 2;
    const settled = settleShippingBinMorning(st);
    assert.equal(settled.albumBonus, 5_000);

    // Tab Tugas HP Juragan merender Pesanan Komunitas, Favorit NPC, & Milestone Album
    const html = renderTasksTab(st);
    assert.ok(html.includes('Pesanan Komunitas RT 04'));
    assert.ok(html.includes('Favorit Bingkisan Warga'));
    assert.ok(html.includes('Milestone Koleksi Album RT 04'));
  });
});
