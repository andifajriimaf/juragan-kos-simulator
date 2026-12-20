import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';
import {
  applyGreenUpgradeDiscountsToBills,
  computeDailyUtilityBill,
  getBathroomWearScale,
  WATER_FILTER_BATHROOM_WEAR_SCALE,
} from '../src/game/economy/greenUtilities.ts';
import {
  evaluateAccreditationScore,
  getAccreditationRentCapBonus,
  getAccreditationTierInfo,
  getDaysUntilNextInspection,
  isAccreditationInspectionDay,
  runPakRtAccreditationInspection,
} from '../src/game/core/accreditation.ts';
import { computeEffectiveRoomRent } from '../src/game/economy/roomRent.ts';
import {
  buyWeekendFleaMarketOffer,
  FLEA_MARKET_USED_CONDITION,
  getDaysUntilFleaMarket,
  getWeekendFleaMarketOffers,
  isWeekendFleaMarketDay,
} from '../src/game/economy/fleaMarket.ts';
import {
  computeRepairCostWithTiming,
  evaluateLaundryFoldResult,
  LAUNDRY_RAPI_EKSTRA_TIP,
} from '../src/game/core/minigameBonuses.ts';

describe('#39 Utilitas & Upgrade Hijau', () => {
  it('tagihan harian mengikuti jumlah AC terisi & mesin Laundry, lalu hemat dengan Panel Surya & Filter Tandon', () => {
    const st = createInitialState();
    st.rooms[0].tenant = { ...generateProspectiveTenant(true), satisfaction: 80 };
    st.rooms[0].furniture.ac = true;
    st.sideBusiness = 'laundry';
    st.laundry = {
      machines: [
        { status: 'idle', customerId: null, customerName: '', clothesCount: 0, progress: 0 },
        { status: 'idle', customerId: null, customerName: '', clothesCount: 0, progress: 0 },
      ],
      customers: [],
      held: null,
      todayCustomersServed: 0,
      todayClothesWashed: 0,
      todayRevenue: 0,
      totalRevenue: 0,
    };

    const base = computeDailyUtilityBill(st);
    assert.equal(base.acCount, 1);
    assert.equal(base.laundryMachineCount, 2);
    assert.ok(base.electricity > 0);
    assert.ok(base.water > 0);

    st.upgrades.panel_surya = true;
    st.upgrades.filter_tandon = true;
    const green = computeDailyUtilityBill(st);
    assert.ok(green.solarSaved > 0);
    assert.ok(green.filterSaved > 0);
    assert.ok(green.electricity < base.electricity);
    assert.ok(green.water < base.water);

    const disc10 = applyGreenUpgradeDiscountsToBills(100_000, 50_000, st.upgrades);
    assert.equal(disc10.electricity, 60_000);
    assert.equal(disc10.solarSaved, 40_000);
    assert.equal(disc10.water, 40_000);
  });

  it('Filter Air Tandon memperlambat keausan furnitur kamar mandi saja', () => {
    const st = createInitialState();
    assert.equal(getBathroomWearScale(st, 'shower'), 1);
    st.upgrades.filter_tandon = true;
    assert.equal(getBathroomWearScale(st, 'shower'), WATER_FILTER_BATHROOM_WEAR_SCALE);
    assert.equal(getBathroomWearScale(st, 'wastafel'), WATER_FILTER_BATHROOM_WEAR_SCALE);
    assert.equal(getBathroomWearScale(st, 'ac'), 1);
  });
});

describe('#40 Akreditasi Kos Teladan (4 Tingkat)', () => {
  it('inspeksi Pak RT setiap 14 hari menaikkan plakat bertingkat & plafon tarif sewa', () => {
    assert.equal(isAccreditationInspectionDay(1), false);
    assert.equal(isAccreditationInspectionDay(14), true);
    assert.equal(isAccreditationInspectionDay(28), true);
    assert.equal(getDaysUntilNextInspection(10), 4);

    const st = createInitialState();
    // Kompatibel save lama tanpa field accreditation
    assert.equal(getAccreditationRentCapBonus(st), 0);

    st.day = 14;
    // Sampah yang sudah dibersihkan (active: false) tidak boleh mengurangi skor kebersihan
    st.trashSpots = st.trashSpots.map((t) => ({ ...t, active: false }));
    st.rating = 4.9;
    st.upgrades.rak_sepatu = true;
    st.upgrades.filter_tandon = true;
    for (const r of st.rooms) {
      r.furniture.kasur_mewah = true;
      r.furniture.ac = true;
      r.furniture.lemari = true;
      r.furniture.meja = true;
      r.furniture.meja_bagus = true;
      r.furniture.karpet = true;
      r.furniture.kloset = true;
      r.furniture.shower = true;
      r.furniture.wastafel = true;
      r.wallPaint = 'sage';
      r.tenant = { ...generateProspectiveTenant(true), satisfaction: 96 };
    }

    const score = evaluateAccreditationScore(st);
    assert.ok(score.totalScore >= 82);

    const events: string[] = [];
    const res = runPakRtAccreditationInspection(st, events);
    assert.equal(res.inspected, true);
    assert.equal(res.promoted, true);
    assert.ok(res.currentTier >= 3);
    assert.ok(events.some((e) => e.includes('Pak RT Hendra')));

    const capBonus = getAccreditationRentCapBonus(st);
    assert.equal(capBonus, getAccreditationTierInfo(res.currentTier).rentCapBonus);
    const baseMax = computeEffectiveRoomRent(5_000_000, 1, 0, 0, 'A', 0);
    const liftedRent = computeEffectiveRoomRent(5_000_000, 1, 0, 0, 'A', capBonus);
    assert.ok(liftedRent > baseMax);
  });
});

describe('#37 Pasar Loak Akhir Pekan RT 04', () => {
  it('hanya muncul di Sabtu–Minggu (hari ke-6 & 7 tiap pekan) dengan diskon 35–50% & kondisi 65%', () => {
    assert.equal(isWeekendFleaMarketDay(5), false);
    assert.equal(getDaysUntilFleaMarket(5), 1);
    assert.equal(isWeekendFleaMarketDay(6), true);
    assert.equal(isWeekendFleaMarketDay(7), true);
    assert.equal(isWeekendFleaMarketDay(13), true);

    const st = createInitialState();
    st.day = 5;
    assert.equal(getWeekendFleaMarketOffers(st).length, 0);

    st.day = 6;
    st.money = 5_000_000;
    const offers = getWeekendFleaMarketOffers(st);
    assert.equal(offers.length, 3);
    for (const o of offers) {
      assert.ok(o.price < o.originalPrice, `harga diskon ${o.name} harus di bawah harga normal`);
    }
    const furnOffer = offers.find((o) => o.kind === 'furniture')!;
    assert.ok(furnOffer);
    assert.ok(furnOffer.discountPct >= 35 && furnOffer.discountPct <= 50);
    assert.equal(furnOffer.conditionPct, FLEA_MARKET_USED_CONDITION);

    st.rooms[0].furniture[furnOffer.itemId as keyof typeof st.rooms[0]['furniture']] = false;
    const buy = buyWeekendFleaMarketOffer(st, furnOffer.id, 0);
    assert.equal(buy.ok, true);
    assert.equal(st.rooms[0].furnitureCondition?.[furnOffer.itemId as keyof typeof st.rooms[0]['furniture']], 65);

    const buyAgain = buyWeekendFleaMarketOffer(st, furnOffer.id, 1);
    assert.equal(buyAgain.ok, false);
  });
});

describe('#36 Mini-Game Servis 4 Detik & #42 Lipat Setrika Kilat', () => {
  it('servis sempurna hemat 40% biaya; bayar instan tetap biaya penuh', () => {
    assert.equal(computeRepairCostWithTiming(50_000, true), 30_000);
    assert.equal(computeRepairCostWithTiming(50_000, false), 50_000);
    assert.equal(computeRepairCostWithTiming(25_000, true), 15_000);
  });

  it('3 ketukan ritme <= 4 detik memberi label Rapi Ekstra +Rp 3.000; serah cepat/timeout tidak', () => {
    const win = evaluateLaundryFoldResult(3, 2.8);
    assert.equal(win.rapiEkstra, true);
    assert.equal(win.tipBonus, LAUNDRY_RAPI_EKSTRA_TIP);
    assert.ok(win.ratingBonus > 0);
    assert.equal(win.badgeLabel, '✨ Rapi Ekstra');

    const skip = evaluateLaundryFoldResult(1, 5.0);
    assert.equal(skip.rapiEkstra, false);
    assert.equal(skip.tipBonus, 0);
    assert.equal(skip.badgeLabel, null);
  });
});
