import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createDefaultRiskState } from '../src/game/save/saveState.ts';
import {
  FISHING_CATCHES,
  FISHING_ENERGY_COST,
  FISHING_MAX_CASTS_PER_DAY,
  canCastFishingLine,
  ensureLeftLotFishing,
  performFishingCast,
  resolveFishingCatch,
  rollFishingCatch,
} from '../src/game/sideZone/fishingRules.ts';

function makeStubState(overrides: Partial<GameState> = {}): GameState {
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
    ...overrides,
  } as GameState;
}

describe('fishingRules (Mancing Sungai Lahan Kiri)', () => {
  it('backward-compatible: save lama tanpa leftLotFishing otomatis diinisialisasi & reset tiap ganti hari', () => {
    const st = makeStubState({ day: 3 });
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
    for (let i = 0; i < FISHING_MAX_CASTS_PER_DAY; i++) {
      const res = performFishingCast(st, 0.1, true);
      assert.equal(res.ok, true);
      assert.ok(res.catchSpec);
      assert.equal(resolveFishingCatch(st, res.catchSpec.id, 'sell').ok, true);
    }
    assert.equal(st.energy, 100 - FISHING_MAX_CASTS_PER_DAY * FISHING_ENERGY_COST);
    assert.equal(canCastFishingLine(st).ok, false);
    assert.equal(performFishingCast(st, 0.1, true).ok, false);

    // Mode Tes selalu bisa mancing tanpa potong energi/kuota
    const testSt = makeStubState({ energy: 0, testMode: true });
    const testRes = performFishingCast(testSt, 0.5, false);
    assert.equal(testRes.ok, true);
    assert.equal(testSt.energy, 0);
  });

  it('rollFishingCatch: sweetSpotHit menyingkirkan sampah & roll biasa bisa dapat sepatu tua', () => {
    // 0.99 pada roll normal masuk ke sepatu_tua (entry terakhir)
    assert.equal(rollFishingCatch(0.99, false).id, 'sepatu_tua');
    // 0.99 pada sweetSpotHit tidak pernah dapat sampah (masuk gurame)
    assert.equal(rollFishingCatch(0.99, true).id, 'gurame');
    // 0.0 masuk lele
    assert.equal(rollFishingCatch(0.0, false).id, 'lele');
  });

  it('performFishingCast catat totalCaught & bestCatchId hanya untuk ikan (bukan sampah)', () => {
    const st = makeStubState();
    const trashCast = performFishingCast(st, 0.99, false);
    assert.equal(trashCast.ok, true);
    assert.equal(trashCast.catchSpec?.id, 'sepatu_tua');
    assert.equal(ensureLeftLotFishing(st).totalCaught, 0);
    assert.equal(ensureLeftLotFishing(st).bestCatchId, null);
    assert.equal(resolveFishingCatch(st, 'sepatu_tua', 'sell').ok, true);

    const fishCast = performFishingCast(st, 0.99, true); // gurame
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
    const castRes = performFishingCast(st, 0.99, true);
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
});
