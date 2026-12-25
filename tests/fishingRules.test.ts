import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createDefaultRiskState } from '../src/game/save/saveState.ts';
import {
  FISHING_CATCHES,
  FISHING_ENERGY_COST,
  FISHING_MAX_CASTS_PER_DAY,
  FISHING_MIN_ESCAPE_CHANCE,
  FISHING_ROD_PRO_PRICE,
  FISHING_ROD_STARTER_PRICE,
  buyFishingRodInMarket,
  canCastFishingLine,
  computeFishingCatchChances,
  computeFishingEscapeChance,
  consumeFishFromBag,
  depositAllFishFromBagToShippingBin,
  discardTrashFromBag,
  ensureLeftLotFishing,
  getFishBagStock,
  getFishingRodTier,
  getTotalFishInBag,
  hasOwnedFishingRod,
  performFishingCast,
  recordLandedFishingCatch,
  resolveFishingCatch,
  resolveFishingReelCompletion,
  rollCatchWeightKg,
  rollFishingCatch,
  rollFishingEscape,
  spendFishingCastAttempt,
  storeCatchInBag,
} from '../src/game/sideZone/fishingRules.ts';
import {
  BAG_LEVEL_SPECS,
  getBagStatus,
  hasBagSpace,
  upgradeBagInShop,
} from '../src/game/sideZone/bagRules.ts';
import { applyNpcGift, getAvailableGiftItems } from '../src/story/friendship.ts';

function makeStubState(overrides: Partial<GameState> = {}, withRod = true): GameState {
  const risk = createDefaultRiskState();
  risk.warungSupplies = 10;
  return {
    money: 200_000,
    day: 1,
    timeOfDay: 9,
    rating: 3.5,
    energy: 100,
    totalEarned: 0,
    totalSpent: 0,
    risk,
    ...(withRod
      ? {
          leftLotFishing: {
            lastFishedDay: overrides.day ?? 1,
            castsToday: 0,
            totalCaught: 0,
            bestCatchId: null,
            pendingCatchId: null,
            ownedFishingRod: true,
            fishingRodTier: 1,
          },
        }
      : {}),
    ...overrides,
  } as GameState;
}

describe('fishingRules (Mancing Sungai Lahan Kiri)', () => {
  it('backward-compatible: save lama tanpa leftLotFishing otomatis diinisialisasi & reset tiap ganti hari', () => {
    const st = makeStubState({ day: 3 }, false);
    assert.equal(st.leftLotFishing, undefined);

    const f = ensureLeftLotFishing(st);
    assert.equal(f.lastFishedDay, 3);
    assert.equal(f.castsToday, 0);
    assert.equal(f.totalCaught, 0);

    f.castsToday = 4;
    st.day = 4;
    const fNext = ensureLeftLotFishing(st);
    assert.equal(fNext.lastFishedDay, 4);
    assert.equal(fNext.castsToday, 0);
  });

  it('cek energi & kuota harian: tolak bila energi kurang atau batas harian habis, bebas di Mode Tes', () => {
    const tired = makeStubState({ energy: FISHING_ENERGY_COST - 1 });
    assert.equal(canCastFishingLine(tired).ok, false);

    const st = makeStubState({ energy: 100 });
    const firstRes = performFishingCast(st, 0.1, true);
    assert.equal(firstRes.ok, true);
    assert.ok(firstRes.catchSpec);
    assert.equal(st.energy, 100 - FISHING_ENERGY_COST);
    assert.equal(resolveFishingCatch(st, firstRes.catchSpec.id, 'sell').ok, true);

    for (let i = 1; i < FISHING_MAX_CASTS_PER_DAY; i++) {
      st.energy = 100;
      const res = performFishingCast(st, 0.1, true);
      assert.equal(res.ok, true);
      assert.ok(res.catchSpec);
      assert.equal(resolveFishingCatch(st, res.catchSpec.id, 'sell').ok, true);
    }
    st.energy = 100;
    assert.equal(canCastFishingLine(st).ok, false);
    assert.equal(performFishingCast(st, 0.1, true).ok, false);

    // Gagal tarik (spendFishingCastAttempt tanpa recordLandedFishingCatch) tidak mengurangi kuota harian
    const missSt = makeStubState({ energy: 100 });
    const missSpend = spendFishingCastAttempt(missSt);
    assert.equal(missSpend.ok, true);
    assert.equal(missSpend.remainingCasts, FISHING_MAX_CASTS_PER_DAY);
    assert.equal(missSt.leftLotFishing?.castsToday, 0);

    // Berhasil mendaratkan ikan baru mengurangi kuota harian sebanyak 1
    const landed = recordLandedFishingCatch(missSt, 'lele', false, 0.9);
    assert.equal(landed.ok, true);
    assert.equal(missSt.leftLotFishing?.castsToday, 1);
    assert.equal(landed.remainingCasts, FISHING_MAX_CASTS_PER_DAY - 1);

    // Mode Tes selalu bisa mancing tanpa potong energi/kuota
    const testSt = makeStubState({ energy: 0, testMode: true });
    const testRes = performFishingCast(testSt, 0.5, false);
    assert.equal(testRes.ok, true);
    assert.equal(testSt.energy, 0);
  });

  it('rollFishingCatch: Zona Emas menekan peluang sampah (tetapi sampah tetap bisa dapat) & roll normal bisa dapat sepatu tua', () => {
    // 0.99 pada roll normal masuk ke sepatu_tua (entry terakhir)
    assert.equal(rollFishingCatch(0.99, false).id, 'sepatu_tua');
    // 0.99 pada sweetSpotHit tetap bisa dapat sampah (tidak lagi menyingkirkan sampah total)
    assert.equal(rollFishingCatch(0.99, true).isTrash, true);
    // 0.72 pada sweetSpotHit masuk gurame
    assert.equal(rollFishingCatch(0.72, true).id, 'gurame');
    // 0.0 masuk lele
    assert.equal(rollFishingCatch(0.0, false).id, 'lele');

    // Peluang sampah saat roll normal lebih besar daripada Zona Emas, dan keduanya tetap > 0
    let normalTrash = 0;
    let sweetTrash = 0;
    for (let i = 0; i < 200; i++) {
      const r = i / 200;
      if (rollFishingCatch(r, false).isTrash) normalTrash++;
      if (rollFishingCatch(r, true).isTrash) sweetTrash++;
    }
    assert.ok(normalTrash > sweetTrash, `Sampah normal (${normalTrash}) harus > Zona Emas (${sweetTrash})`);
    assert.ok(sweetTrash > 0, 'Zona Emas tetap sesekali dapat sampah seperti Harvest Moon');

    // Tabel peluang di popup (computeFishingCatchChances) totalnya 100% & konsisten dengan bobot roll
    const normalChances = computeFishingCatchChances(false, false);
    const sweetChances = computeFishingCatchChances(true, false);
    const totalPct = normalChances.reduce((sum, c) => sum + c.chancePct, 0);
    assert.ok(Math.abs(totalPct - 100) < 1, `Total peluang harus ~100% (dapat ${totalPct})`);
    const normalTrashPct = normalChances
      .filter((c) => c.spec.isTrash)
      .reduce((sum, c) => sum + c.chancePct, 0);
    const sweetTrashPct = sweetChances
      .filter((c) => c.spec.isTrash)
      .reduce((sum, c) => sum + c.chancePct, 0);
    assert.ok(normalTrashPct > 25, `Peluang sampah normal harus terasa (${normalTrashPct}%)`);
    assert.ok(sweetTrashPct > 0 && sweetTrashPct < normalTrashPct);
  });

  it('performFishingCast catat totalCaught & bestCatchId hanya untuk ikan (bukan sampah)', () => {
    const st = makeStubState();
    const trashCast = performFishingCast(st, 0.99, false);
    assert.equal(trashCast.ok, true);
    assert.equal(trashCast.catchSpec?.id, 'sepatu_tua');
    assert.equal(ensureLeftLotFishing(st).totalCaught, 0);
    assert.equal(ensureLeftLotFishing(st).bestCatchId, null);
    assert.equal(resolveFishingCatch(st, 'sepatu_tua', 'sell').ok, true);

    const fishCast = performFishingCast(st, 0.72, true); // gurame
    assert.equal(fishCast.ok, true);
    assert.equal(fishCast.catchSpec?.id, 'gurame');
    assert.equal(ensureLeftLotFishing(st).totalCaught, 1);
    assert.equal(ensureLeftLotFishing(st).bestCatchId, 'gurame');
  });

  it('resolveFishingCatch: jual cepat menambah saldo & totalEarned, stok Warung menambah warungSupplies & tolak sampah', () => {
    const st = makeStubState({ money: 100_000 });
    const sellRes = resolveFishingCatch(st, 'gurame', 'sell');
    assert.equal(sellRes.ok, true);
    assert.equal(sellRes.earned, FISHING_CATCHES.gurame.sellPrice);
    assert.equal(st.money, 100_000 + FISHING_CATCHES.gurame.sellPrice);
    assert.equal(st.totalEarned, FISHING_CATCHES.gurame.sellPrice);

    const warungRes = resolveFishingCatch(st, 'nila', 'warung_stock');
    assert.equal(warungRes.ok, true);
    assert.equal(warungRes.warungPortionsAdded, FISHING_CATCHES.nila.warungPortions);
    assert.equal(st.risk?.warungSupplies, 10 + FISHING_CATCHES.nila.warungPortions);

    // Sepatu tua tidak boleh masuk stok warung, tapi masih bisa dijual loak
    assert.equal(resolveFishingCatch(st, 'sepatu_tua', 'warung_stock').ok, false);
    assert.equal(resolveFishingCatch(st, 'sepatu_tua', 'sell').ok, true);
  });

  it('tangkapan yang belum diklaim tersimpan di pendingCatchId sampai dijual atau masuk stok Warung', () => {
    const st = makeStubState();
    const castRes = performFishingCast(st, 0.72, true);
    assert.equal(castRes.ok, true);
    assert.equal(castRes.catchSpec?.id, 'gurame');
    assert.equal(ensureLeftLotFishing(st).pendingCatchId, 'gurame');
    assert.equal(ensureLeftLotFishing(st).pendingSweetSpot, true);

    // Tidak bisa lempar ulang sebelum tangkapan diklaim
    assert.equal(canCastFishingLine(st).ok, false);
    assert.equal(performFishingCast(st, 0.1, false).ok, false);

    // Setelah diklaim, pendingCatchId bersih dan bisa mancing lagi
    assert.equal(resolveFishingCatch(st, 'gurame', 'warung_stock').ok, true);
    assert.equal(ensureLeftLotFishing(st).pendingCatchId, null);
    assert.equal(canCastFishingLine(st).ok, true);
  });

  it('menolak key bawaan prototype (toString/constructor) dari save impor agar saldo tidak jadi NaN', () => {
    const st = makeStubState({ money: 150_000, totalEarned: 50_000 });
    st.leftLotFishing = {
      lastFishedDay: 1,
      castsToday: 1,
      totalCaught: 1,
      bestCatchId: 'constructor' as unknown as typeof FISHING_CATCHES.lele.id,
      pendingCatchId: 'toString' as unknown as typeof FISHING_CATCHES.lele.id,
    };

    const sanitized = ensureLeftLotFishing(st);
    assert.equal(sanitized.bestCatchId, null);
    assert.equal(sanitized.pendingCatchId, null);

    const invalidSell = resolveFishingCatch(
      st,
      'toString' as unknown as typeof FISHING_CATCHES.lele.id,
      'sell'
    );
    assert.equal(invalidSell.ok, false);
    assert.equal(st.money, 150_000);
    assert.equal(st.totalEarned, 50_000);
  });

  it('Tas Mancing: tangkapan disimpan ke fishStock, lalu dikonsumsi lewat Kotak Kirim, Warung, buang sampah, & bingkisan warga', () => {
    const st = makeStubState({ money: 100_000 });
    const cast = performFishingCast(st, 0.72, true); // gurame
    assert.equal(cast.ok, true);
    assert.ok(cast.weightKg && cast.weightKg >= FISHING_CATCHES.gurame.minKg && cast.weightKg <= FISHING_CATCHES.gurame.maxKg);

    // Simpan ke Tas (tanpa jual langsung!)
    const stored = storeCatchInBag(st, 'gurame');
    assert.equal(stored.ok, true);
    assert.equal(stored.storedInBag, true);
    assert.equal(st.money, 100_000);
    assert.equal(getFishBagStock(st).gurame, 1);
    assert.equal(getTotalFishInBag(st, true), 1);

    // Tambah nila & sepatu tua ke Tas
    assert.equal(storeCatchInBag(st, 'nila').ok, true);
    assert.equal(storeCatchInBag(st, 'sepatu_tua').ok, true);
    assert.equal(getTotalFishInBag(st, false), 3);
    assert.equal(getTotalFishInBag(st, true), 2);

    // Buang sepatu tua
    assert.equal(discardTrashFromBag(st, 'sepatu_tua').ok, true);
    assert.equal(getFishBagStock(st).sepatu_tua, 0);

    // Konsumsi 1 nila ke Warung Pecel
    const toWarung = consumeFishFromBag(st, 'nila', 'warung_stock', 1);
    assert.equal(toWarung.ok, true);
    assert.equal(toWarung.warungPortionsAdded, FISHING_CATCHES.nila.warungPortions);
    assert.equal(getFishBagStock(st).nila, 0);

    // Bingkisan warga mengonsumsi 1 ikan segar dari Tas
    const gifts = getAvailableGiftItems(st);
    assert.ok(gifts.some((g) => g.id === 'ikan_kolam'));
    const giftRes = applyNpcGift(st, 'pak_rt', 'ikan_kolam');
    assert.equal(giftRes.applied, true);
    assert.equal(getFishBagStock(st).gurame, 0);

    // Setor semua ikan segar ke Kotak Kirim
    assert.equal(storeCatchInBag(st, 'lele').ok, true);
    assert.equal(storeCatchInBag(st, 'patin').ok, true);
    const shipAll = depositAllFishFromBagToShippingBin(st);
    assert.equal(shipAll.ok, true);
    assert.equal(shipAll.totalMoved, 2);
    assert.equal(getTotalFishInBag(st, true), 0);
    assert.equal(st.leftLotShippingBin?.items.length, 2);

    // rollCatchWeightKg deterministik & dalam batas
    assert.equal(rollCatchWeightKg(FISHING_CATCHES.lele, 0), FISHING_CATCHES.lele.minKg);
  });

  it('sampah danau baru (kaleng, ranting, tulang, botol) bisa masuk Tas, dibuang, & ditolak Kotak Kirim', () => {
    const st = makeStubState();
    const trashIds = ['kaleng_bekas', 'ranting_kayu', 'tulang_ikan', 'botol_kaca'] as const;
    for (const id of trashIds) {
      assert.equal(FISHING_CATCHES[id].isTrash, true);
      assert.equal(storeCatchInBag(st, id).ok, true);
    }
    assert.equal(getFishBagStock(st).kaleng_bekas, 1);
    assert.equal(getFishBagStock(st).ranting_kayu, 1);
    assert.equal(getFishBagStock(st).tulang_ikan, 1);
    assert.equal(getFishBagStock(st).botol_kaca, 1);
    assert.equal(getTotalFishInBag(st, false), 4);
    assert.equal(getTotalFishInBag(st, true), 0);
    assert.equal(consumeFishFromBag(st, 'kaleng_bekas', 'shipping_bin').ok, false);
    assert.equal(discardTrashFromBag(st, 'kaleng_bekas').ok, true);
    assert.equal(getFishBagStock(st).kaleng_bekas, 0);
  });

  it('Kapasitas Tas terbatas (Lv.1=10, Lv.2=20 Rp350rb, Lv.3=35 Rp900rb), guard saat penuh, & upgrade di Toko', () => {
    const st = makeStubState({ money: 1_500_000 });
    // Save lama tanpa bagLevel default ke Lv.1 (10 slot)
    assert.equal(st.bagLevel, undefined);
    const initBag = getBagStatus(st);
    assert.equal(initBag.level, 1);
    assert.equal(initBag.capacity, 10);
    assert.equal(initBag.nextLevel?.level, 2);
    assert.equal(initBag.nextLevel?.price, 350_000);

    // Isi sampai penuh 10 item
    for (let i = 0; i < 10; i++) {
      assert.equal(storeCatchInBag(st, 'lele').ok, true);
    }
    assert.equal(getBagStatus(st).isFull, true);
    assert.equal(hasBagSpace(st, 1).ok, false);
    assert.match(hasBagSpace(st, 1).reason ?? '', /Tas penuh \(10\/10\)/);
    assert.equal(canCastFishingLine(st).ok, false);
    assert.equal(storeCatchInBag(st, 'nila').ok, false);

    // Upgrade ke Lv.2 (20 slot, Rp350.000)
    const up2 = upgradeBagInShop(st);
    assert.equal(up2.ok, true);
    assert.equal(up2.newLevel, 2);
    assert.equal(st.bagLevel, 2);
    assert.equal(st.money, 1_500_000 - BAG_LEVEL_SPECS[2].price);
    assert.equal(getBagStatus(st).capacity, 20);
    assert.equal(canCastFishingLine(st).ok, true);

    // Upgrade ke Lv.3 (35 slot, Rp900.000)
    const up3 = upgradeBagInShop(st);
    assert.equal(up3.ok, true);
    assert.equal(up3.newLevel, 3);
    assert.equal(st.money, 1_500_000 - BAG_LEVEL_SPECS[2].price - BAG_LEVEL_SPECS[3].price);
    assert.equal(getBagStatus(st).capacity, 35);
    assert.equal(getBagStatus(st).nextLevel, null);

    // Sudah maksimal ditolak
    assert.equal(upgradeBagInShop(st).ok, false);

    // Save lama dengan item >10 tidak dihapus, hanya dicegah tambah baru sampai dikosongkan/upgrade
    const legacyOver = makeStubState({ money: 100_000 });
    legacyOver.leftLotFishing = {
      lastFishedDay: 1,
      castsToday: 0,
      totalCaught: 12,
      fishStock: { lele: 12 },
    };
    assert.equal(getFishBagStock(legacyOver).lele, 12);
    assert.equal(storeCatchInBag(legacyOver, 'nila').ok, false);
    assert.equal(getFishBagStock(legacyOver).lele, 12);
    // Saldo kurang untuk upgrade ke Lv.2 ditolak
    assert.equal(upgradeBagInShop(legacyOver).ok, false);
  });

  it('mancing hanya buka pagi–sore (06.00–18.00) dan diblokir saat malam kecuali Mode Tes', () => {
    const nightSt = makeStubState({ timeOfDay: 19.5 });
    const nightCheck = canCastFishingLine(nightSt);
    assert.equal(nightCheck.ok, false);
    assert.match(nightCheck.reason ?? '', /06\.00–18\.00/);

    const dawnSt = makeStubState({ timeOfDay: 5.5 });
    assert.equal(canCastFishingLine(dawnSt).ok, false);

    const daySt = makeStubState({ timeOfDay: 10.0 });
    assert.equal(canCastFishingLine(daySt).ok, true);

    const testNightSt = makeStubState({ timeOfDay: 22.0, testMode: true });
    assert.equal(canCastFishingLine(testNightSt).ok, true);
  });

  it('Toko Pancing Pasar RT 04: wajib beli joran dulu, upgrade Joran Pro, & kompatibel save lama', () => {
    const fresh = makeStubState({ money: 50_000 }, false);
    assert.equal(hasOwnedFishingRod(fresh), false);
    assert.equal(getFishingRodTier(fresh), 0);

    const blocked = canCastFishingLine(fresh);
    assert.equal(blocked.ok, false);
    assert.match(blocked.reason ?? '', /Toko Pancing Pasar RT 04/);

    // Saldo kurang untuk Joran Pemula (Rp120rb) ditolak
    assert.equal(buyFishingRodInMarket(fresh, 1).ok, false);

    // Tambah saldo lalu beli Joran Pemula
    fresh.money = 700_000;
    const buyStarter = buyFishingRodInMarket(fresh, 1);
    assert.equal(buyStarter.ok, true);
    assert.equal(buyStarter.costPaid, FISHING_ROD_STARTER_PRICE);
    assert.equal(fresh.money, 700_000 - FISHING_ROD_STARTER_PRICE);
    assert.equal(hasOwnedFishingRod(fresh), true);
    assert.equal(getFishingRodTier(fresh), 1);
    assert.equal(canCastFishingLine(fresh).ok, true);

    // Upgrade ke Joran Pro (Rp450rb)
    const buyPro = buyFishingRodInMarket(fresh, 2);
    assert.equal(buyPro.ok, true);
    assert.equal(buyPro.costPaid, FISHING_ROD_PRO_PRICE);
    assert.equal(getFishingRodTier(fresh), 2);
    assert.equal(Boolean(fresh.toolUpgrades?.proFishingRod), true);

    // Save lama dengan totalCaught > 0 otomatis dianggap sudah punya joran
    const legacy = makeStubState({
      leftLotFishing: { lastFishedDay: 2, castsToday: 0, totalCaught: 3 },
    }, false);
    assert.equal(hasOwnedFishingRod(legacy), true);
    assert.equal(getFishingRodTier(legacy), 1);
    ensureLeftLotFishing(legacy);
    assert.equal(legacy.leftLotFishing?.ownedFishingRod, true);
    assert.equal(canCastFishingLine(legacy).ok, true);
  });

  it('peluang ikan lepas saat reel 100%: naik sesuai kelangkaan, turun oleh joran dengan batas minimum >= 5%', () => {
    const commonT1 = computeFishingEscapeChance(FISHING_CATCHES.lele, 1);
    const freshT1 = computeFishingEscapeChance(FISHING_CATCHES.patin, 1);
    const rareT1 = computeFishingEscapeChance(FISHING_CATCHES.gurame, 1);
    const trashT1 = computeFishingEscapeChance(FISHING_CATCHES.sepatu_tua, 1);

    assert.equal(commonT1, 0.1);
    assert.equal(freshT1, 0.2);
    assert.equal(rareT1, 0.33);
    assert.equal(trashT1, 0);
    assert.ok(commonT1 < freshT1 && freshT1 < rareT1);

    // Upgrade joran (Tier 2 Joran Pro) mengurangi peluang lepas namun tidak pernah di bawah batas min (5%)
    const commonT2 = computeFishingEscapeChance(FISHING_CATCHES.lele, 2);
    const freshT2 = computeFishingEscapeChance(FISHING_CATCHES.patin, 2);
    const rareT2 = computeFishingEscapeChance(FISHING_CATCHES.gurame, 2);
    assert.ok(commonT2 < commonT1 && commonT2 >= FISHING_MIN_ESCAPE_CHANCE);
    assert.ok(freshT2 < freshT1 && freshT2 >= FISHING_MIN_ESCAPE_CHANCE);
    assert.ok(rareT2 < rareT1 && rareT2 >= FISHING_MIN_ESCAPE_CHANCE);
    // Tier sangat tinggi pun tetap menyisakan peluang lepas minimal
    assert.equal(computeFishingEscapeChance(FISHING_CATCHES.gurame, 99), FISHING_MIN_ESCAPE_CHANCE);

    // rollFishingEscape deterministik dengan rng
    assert.equal(rollFishingEscape(FISHING_CATCHES.gurame, 1, () => 0.01), true);
    assert.equal(rollFishingEscape(FISHING_CATCHES.gurame, 1, () => 0.99), false);
    assert.equal(rollFishingEscape(FISHING_CATCHES.sepatu_tua, 1, () => 0), false);
  });

  it('saat ikan lepas di 100%: kuota tangkapan harian (castsToday) & Tas tidak berubah', () => {
    const st = makeStubState({ energy: 100 });
    const spent = spendFishingCastAttempt(st);
    assert.equal(spent.ok, true);
    assert.equal(st.leftLotFishing?.castsToday, 0);

    // Paksa ikan lepas (rng = 0 < escapeChance)
    const escaped = resolveFishingReelCompletion(st, 'gurame', true, 4.2, () => 0.0);
    assert.equal(escaped.ok, true);
    assert.equal(escaped.escaped, true);
    assert.equal(st.leftLotFishing?.castsToday, 0);
    assert.equal(st.leftLotFishing?.totalCaught, 0);
    assert.equal(st.leftLotFishing?.pendingCatchId, null);
    assert.equal(getTotalFishInBag(st), 0);

    // Paksa ikan berhasil ditangkap (rng = 0.99 >= escapeChance) -> kuota & totalCaught naik
    const landed = resolveFishingReelCompletion(st, 'gurame', true, 4.2, () => 0.99);
    assert.equal(landed.ok, true);
    assert.equal(Boolean(landed.escaped), false);
    assert.equal(st.leftLotFishing?.castsToday, 1);
    assert.equal(st.leftLotFishing?.totalCaught, 1);
    assert.equal(st.leftLotFishing?.pendingCatchId, 'gurame');
  });
});
