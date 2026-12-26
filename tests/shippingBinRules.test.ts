import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createDefaultRiskState } from '../src/game/save/saveState.ts';
import {
  GARDEN_CROPS,
  buyGardenSeedsInMarket,
  harvestGardenPlot,
  plantGardenCrop,
} from '../src/game/sideZone/gardenRules.ts';
import {
  FISHING_CATCHES,
  buyFishingRodInMarket,
  performFishingCast,
  resolveFishingCatch,
} from '../src/game/sideZone/fishingRules.ts';
import {
  SHIPPING_BIN_BULK_BONUS_RATE,
  SHIPPING_BIN_COLLECTOR_BONUS_RATE,
  calculateShippingBinPayout,
  depositToShippingBin,
  ensureLeftLotShippingBin,
  settleShippingBinMorning,
} from '../src/game/sideZone/shippingBinRules.ts';

function makeStubState(overrides: Partial<GameState> = {}): GameState {
  const risk = createDefaultRiskState();
  return {
    money: 200_000,
    day: 5,
    timeOfDay: 10,
    rating: 3.5,
    energy: 100,
    totalEarned: 0,
    totalSpent: 0,
    risk,
    ...overrides,
  } as GameState;
}

describe('shippingBinRules (Kotak Kirim Lahan Kiri)', () => {
  it('backward-compatible: save lama tanpa leftLotShippingBin diinisialisasi & data rusak dibersihkan', () => {
    const st = makeStubState();
    assert.equal(st.leftLotShippingBin, undefined);

    const bin = ensureLeftLotShippingBin(st);
    assert.equal(bin.items.length, 0);
    assert.equal(bin.totalShippedCount, 0);
    assert.equal(bin.totalShippedEarned, 0);

    // Simulasikan save impor dengan item tidak valid
    st.leftLotShippingBin = {
      items: [
        { source: 'garden', itemId: 'kangkung', label: 'Kangkung', basePrice: 40_000, quantity: 2 },
        { source: 'invalid' as 'garden', itemId: 'x', label: 'Rusak', basePrice: 10_000, quantity: 1 },
        { source: 'fishing', itemId: 'lele', label: 'Lele', basePrice: -500, quantity: 1 },
      ],
      totalShippedCount: -5,
      totalShippedEarned: Number.NaN,
    };
    const cleaned = ensureLeftLotShippingBin(st);
    assert.equal(cleaned.items.length, 1);
    assert.equal(cleaned.items[0].itemId, 'kangkung');
    assert.equal(cleaned.totalShippedCount, 0);
    assert.equal(cleaned.totalShippedEarned, 0);
  });

  it('setor & akumulasi: item sama digabung, bonus +15% untuk <3 item & +25% (borongan) untuk >=3 item', () => {
    const st = makeStubState();
    const dep1 = depositToShippingBin(st, 'garden', 'kangkung', 'Kangkung', 40_000, 1);
    assert.equal(dep1.ok, true);
    assert.equal(dep1.quote.itemCount, 1);
    assert.equal(dep1.quote.baseTotal, 40_000);
    assert.equal(dep1.quote.collectorBonus, Math.round(40_000 * SHIPPING_BIN_COLLECTOR_BONUS_RATE));
    assert.equal(dep1.quote.bulkBonus, 0);
    assert.equal(dep1.quote.bonusPercent, 15);

    // Setor item sama lagi -> quantity terakumulasi jadi 2
    depositToShippingBin(st, 'garden', 'kangkung', 'Kangkung', 40_000, 1);
    assert.equal(ensureLeftLotShippingBin(st).items.length, 1);
    assert.equal(ensureLeftLotShippingBin(st).items[0].quantity, 2);

    // Tambah 1 ikan -> total 3 item, bonus borongan +10% aktif (total +25%)
    const dep3 = depositToShippingBin(st, 'fishing', 'gurame', 'Gurame Babon', 90_000, 1);
    assert.equal(dep3.ok, true);
    assert.equal(dep3.quote.itemCount, 3);
    assert.equal(dep3.quote.baseTotal, 170_000);
    assert.equal(dep3.quote.collectorBonus, Math.round(170_000 * SHIPPING_BIN_COLLECTOR_BONUS_RATE));
    assert.equal(dep3.quote.bulkBonus, Math.round(170_000 * SHIPPING_BIN_BULK_BONUS_RATE));
    assert.equal(dep3.quote.bonusPercent, 25);
    assert.equal(
      dep3.quote.totalPayout,
      170_000 + dep3.quote.collectorBonus + dep3.quote.bulkBonus
    );
  });

  it('integrasi panen kebun & tangkapan mancing: bisa masuk Kotak Kirim, sampah mancing ditolak', () => {
    const st = makeStubState({ money: 250_000 });
    assert.equal(buyGardenSeedsInMarket(st, 'tomat', 1).ok, true);
    assert.equal(buyFishingRodInMarket(st, 1).ok, true);
    assert.equal(plantGardenCrop(st, 0, 'tomat').ok, true);
    st.leftLotGarden!.plots[0].growthDays = GARDEN_CROPS.tomat.growDays;

    const harvRes = harvestGardenPlot(st, 0, 'shipping_bin', () => 0.99);
    assert.equal(harvRes.ok, true);
    assert.equal(harvRes.shipped, true);

    // Ikan segar bisa masuk kotak kirim & membersihkan pendingCatchId
    const fishCast = performFishingCast(st, 0.72, true); // gurame
    assert.equal(fishCast.ok, true);
    const shipFish = resolveFishingCatch(st, 'gurame', 'shipping_bin');
    assert.equal(shipFish.ok, true);
    assert.equal(shipFish.shipped, true);
    assert.equal(st.leftLotFishing?.pendingCatchId, null);

    // Sampah sepatu tua ditolak masuk kotak kirim
    const trashCast = performFishingCast(st, 0.99, false); // sepatu_tua
    assert.equal(trashCast.ok, true);
    assert.equal(resolveFishingCatch(st, 'sepatu_tua', 'shipping_bin').ok, false);

    const quote = calculateShippingBinPayout(st.leftLotShippingBin);
    assert.equal(quote.itemCount, 2);
    assert.equal(quote.baseTotal, GARDEN_CROPS.tomat.sellPrice + FISHING_CATCHES.gurame.sellPrice);
  });

  it('settleShippingBinMorning: cairkan saldo & totalEarned saat ganti hari, kosongkan kotak, dan no-op bila kosong', () => {
    const st = makeStubState({ money: 50_000, totalEarned: 10_000, day: 7 });

    // Kotak kosong -> no-op
    const emptyRes = settleShippingBinMorning(st);
    assert.equal(emptyRes.settled, false);
    assert.equal(st.money, 50_000);

    // Isi 3 item lalu cairkan pagi
    depositToShippingBin(st, 'garden', 'cabai', 'Cabai Rawit', 70_000, 2);
    depositToShippingBin(st, 'fishing', 'patin', 'Ikan Patin Sungai', 55_000, 1);
    const expectedPayout = calculateShippingBinPayout(st.leftLotShippingBin).totalPayout;

    const settled = settleShippingBinMorning(st);
    assert.equal(settled.settled, true);
    assert.equal(settled.itemCount, 3);
    assert.equal(settled.totalPayout, expectedPayout);
    assert.equal(st.money, 50_000 + expectedPayout);
    assert.equal(st.totalEarned, 10_000 + expectedPayout);
    assert.ok(settled.itemSummary.includes('Cabai Rawit ×2'));
    assert.ok(settled.itemSummary.includes('Ikan Patin Sungai ×1'));

    // Setelah cair, kotak kosong dan statistik terakumulasi
    const bin = ensureLeftLotShippingBin(st);
    assert.equal(bin.items.length, 0);
    assert.equal(bin.totalShippedCount, 3);
    assert.equal(bin.totalShippedEarned, expectedPayout);
    assert.equal(bin.lastPayoutDay, 7);
    assert.equal(bin.lastPayoutAmount, expectedPayout);
  });

  it('sanitasi label dari save impor membuang karakter HTML agar aman dari XSS', () => {
    const st = makeStubState();
    st.leftLotShippingBin = {
      items: [
        {
          source: 'garden',
          itemId: 'kangkung',
          label: '<img src=x onerror=alert(1)>Kangkung',
          basePrice: 40_000,
          quantity: 1,
        },
      ],
      totalShippedCount: 0,
      totalShippedEarned: 0,
    };
    const cleaned = ensureLeftLotShippingBin(st);
    assert.equal(cleaned.items.length, 1);
    assert.ok(!cleaned.items[0].label.includes('<'));
    assert.ok(!cleaned.items[0].label.includes('>'));
  });

  it('menolak leftLotShippingBin berbentuk array dari save impor agar setor bertahan setelah JSON save/reload', () => {
    const st = makeStubState();
    st.leftLotShippingBin = [] as unknown as GameState['leftLotShippingBin'];

    depositToShippingBin(st, 'garden', 'kangkung', 'Kangkung', 40_000, 1);
    assert.equal(Array.isArray(st.leftLotShippingBin), false);

    const reloaded = JSON.parse(JSON.stringify(st)) as GameState;
    assert.equal(ensureLeftLotShippingBin(reloaded).items.length, 1);
    assert.equal(ensureLeftLotShippingBin(reloaded).items[0].itemId, 'kangkung');
  });
});

it('harga setoran lama tetap terkunci saat harga satuan panen naik', () => {
  const st = makeStubState();
  depositToShippingBin(st, 'garden', 'exp_extra_veggie', 'Panen', 100_000, 2);
  const after = depositToShippingBin(st, 'garden', 'exp_extra_veggie', 'Panen', 150_000, 1);
  assert.equal(after.quote.baseTotal, 350_000);
  assert.equal(after.quote.itemCount, 3);
  const settled = settleShippingBinMorning(st);
  assert.equal(settled.baseTotal, 350_000);
  const cash = st.money;
  assert.equal(settleShippingBinMorning(st).settled, false);
  assert.equal(st.money, cash);
});

it('menolak kuantitas non-finite tanpa menambah isi kotak', () => {
  const st = makeStubState();
  assert.equal(depositToShippingBin(st, 'garden', 'tomat', 'Tomat', 50_000, NaN).ok, false);
  assert.equal(depositToShippingBin(st, 'garden', 'tomat', 'Tomat', 50_000, Infinity).ok, false);
  assert.equal(ensureLeftLotShippingBin(st).items.length, 0);
});
