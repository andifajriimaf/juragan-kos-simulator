import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { SAVE_KEY } from '../src/game/save/saveBackup.ts';
import { deleteSlot, listSaveSlots, readSlot, saveToSlot } from '../src/game/save/saveSlots.ts';
import { runSelfChecks } from '../src/game/core/selfChecks.ts';
import {
  advanceLeftLotGardenDay,
  buyGardenSeedsInMarket,
  ensureLeftLotGarden,
  harvestGardenPlot,
  plantGardenCrop,
  unlockGardenPlot,
  waterGardenPlot,
} from '../src/game/sideZone/gardenRules.ts';
import {
  buyFishingRodInMarket,
  depositAllFishFromBagToShippingBin,
  ensureLeftLotFishing,
  getTotalFishInBag,
  recordLandedFishingCatch,
  spendFishingCastAttempt,
  storeCatchInBag,
} from '../src/game/sideZone/fishingRules.ts';
import { getBagCapacity, getBagLevel, getBagUsedCount, upgradeBagInShop } from '../src/game/sideZone/bagRules.ts';
import {
  depositToShippingBin,
  ensureLeftLotShippingBin,
  getShippingBinItemCount,
  settleShippingBinMorning,
} from '../src/game/sideZone/shippingBinRules.ts';
import {
  advanceLeftLotExpansionDay,
  ensureLeftLotExpansion,
  harvestExpansionPlot,
  unlockExpansionPlot,
} from '../src/game/sideZone/leftLotExpansionRules.ts';
import { ensureStoryProgress } from '../src/story/story.ts';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key: string, value: string): void {
      map.set(key, value);
    },
    removeItem(key: string): void {
      map.delete(key);
    },
  };
}

describe('E2E Integration Smoke — Lahan Usaha, Save/Reload, & Kompatibilitas Save Lama', () => {
  it('gerbang regresi inti: seluruh self-checks lolos 100%', () => {
    const results = runSelfChecks();
    assert.ok(results.length > 0, 'runSelfChecks harus mengembalikan daftar cek');
    const failed = results.filter((r) => !r.pass);
    assert.deepEqual(failed, [], `Self-checks gagal: ${failed.map((f) => `${f.name}: ${f.detail}`).join('; ')}`);
  });

  it('alur terpadu Lahan Usaha: Kebun → Mancing → Tas → Kotak Kirim → Ekspansi → Cair Pagi', () => {
    const st = createInitialState();
    st.money = 10_000_000;
    st.energy = 100;

    // 1. Pasar RT 04 + Kebun KosKita: beli bibit kangkung, tanam (2 hari tumbuh), siram, maju hari, panen ke Kotak Kirim
    assert.equal(buyGardenSeedsInMarket(st, 'kangkung', 1).ok, true);
    const plantRes = plantGardenCrop(st, 0, 'kangkung');
    assert.equal(plantRes.ok, true);
    assert.equal(waterGardenPlot(st, 0).ok, true);
    advanceLeftLotGardenDay(st, false);
    assert.equal(waterGardenPlot(st, 0).ok, true);
    advanceLeftLotGardenDay(st, false);
    const harvestRes = harvestGardenPlot(st, 0, 'shipping_bin', () => 0.99);
    assert.equal(harvestRes.ok, true);
    assert.ok((ensureLeftLotGarden(st).totalHarvested ?? 0) >= 1);

    // 2. Pasar RT 04 + Danau Mancing: beli joran, lempar pancing, daratkan gurame & lele ke Tas, lalu setor semua ke Kotak Kirim
    assert.equal(buyFishingRodInMarket(st, 1).ok, true);
    assert.equal(spendFishingCastAttempt(st).ok, true);
    recordLandedFishingCatch(st, 'gurame', true, 1.8);
    const store1 = storeCatchInBag(st, 'gurame');
    assert.equal(store1.ok, true);
    assert.equal(spendFishingCastAttempt(st).ok, true);
    recordLandedFishingCatch(st, 'lele', false, 0.9);
    const store2 = storeCatchInBag(st, 'lele');
    assert.equal(store2.ok, true);
    assert.equal(getTotalFishInBag(st, true), 2);
    assert.ok(getBagUsedCount(st) >= 2);

    const shipFish = depositAllFishFromBagToShippingBin(st);
    assert.equal(shipFish.ok, true);
    assert.equal(shipFish.totalMoved, 2);
    assert.equal(getTotalFishInBag(st, true), 0);

    // 3. Upgrade Tas Juragan: kapasitas harus meningkat
    const levelBefore = getBagLevel(st);
    const capBefore = getBagCapacity(st);
    const bagUp = upgradeBagInShop(st);
    assert.equal(bagUp.ok, true);
    assert.ok(getBagLevel(st) > levelBefore);
    assert.ok(getBagCapacity(st) > capBefore);

    // 4. Ekspansi Lahan Kiri: buka bedeng kebun awal + perluasan extra_veggie, tumbuh harian, panen ke Kotak Kirim
    st.rating = 4.6;
    assert.equal(unlockGardenPlot(st, 2).ok, true);
    assert.equal(unlockGardenPlot(st, 3).ok, true);
    const unlockRes = unlockExpansionPlot(st, 'extra_veggie');
    assert.equal(unlockRes.ok, false);
    // Simulasikan save yang sudah membeli lahan sebelum penjualan ditutup.
    ensureLeftLotExpansion(st).plots.extra_veggie.unlocked = true;
    for (let d = 0; d < 4; d++) {
      advanceLeftLotExpansionDay(st, 'sunny');
    }
    const expHarvest = harvestExpansionPlot(st, 'extra_veggie', 'shipping_bin');
    assert.equal(expHarvest.ok, true);

    // 5. Settlement Kotak Kirim di pagi hari mencairkan saldo & mengosongkan kotak
    assert.ok(getShippingBinItemCount(ensureLeftLotShippingBin(st)) >= 3);
    const moneyBeforeSettle = st.money;
    const settlement = settleShippingBinMorning(st);
    assert.equal(settlement.settled, true);
    assert.ok(settlement.totalPayout > 0);
    assert.equal(st.money, moneyBeforeSettle + settlement.totalPayout);
    assert.equal(getShippingBinItemCount(ensureLeftLotShippingBin(st)), 0);
  });

  it('persistensi save/reload & slot manual mempertahankan seluruh progres Lahan Usaha & cerita', () => {
    const storage = createMemoryStorage();
    const st = createInitialState();
    st.kosName = 'Kos Harmoni E2E';
    st.day = 7;
    st.money = 3_450_000;
    st.rating = 4.25;
    ensureStoryProgress(st).prologueSeen = true;

    const dep = depositToShippingBin(st, 'garden', 'tomat', 'Tomat Segar', 95_000, 2);
    assert.equal(dep.ok, true);

    const raw = JSON.stringify(st);
    storage.setItem(SAVE_KEY, raw);

    // Simpan ke Slot 1, list, baca ulang, migrasi, & cocokkan state
    assert.equal(saveToSlot(storage, 1, Date.now(), 'Uji E2E'), true);
    const slots = listSaveSlots(storage);
    assert.equal(slots[0]?.kosName, 'Kos Harmoni E2E');
    assert.equal(slots[0]?.day, 7);

    const slotRaw = readSlot(storage, 1);
    assert.ok(slotRaw);
    const restored = migrateSave(slotRaw);
    assert.ok(restored);
    assert.equal(restored.kosName, 'Kos Harmoni E2E');
    assert.equal(restored.day, 7);
    assert.equal(restored.money, 3_450_000);
    assert.equal(getShippingBinItemCount(ensureLeftLotShippingBin(restored)), 2);
    assert.equal(ensureStoryProgress(restored).prologueSeen, true);

    // Hapus slot bekerja bersih
    deleteSlot(storage, 1);
    assert.equal(readSlot(storage, 1), null);
  });

  it('kompatibilitas save lama: JSON minimal tanpa field fitur baru dimigrasi mulus tanpa error', () => {
    const legacyPayload = JSON.stringify({
      day: 4,
      timeOfDay: 9.5,
      money: 1_500_000,
      rating: 3.4,
      kosName: 'Kos Warisan Lama',
      rooms: [101, 102, 103].map((id) => ({
        id,
        floor: 1,
        block: 'A',
        furniture: { bed: true, desk: false, wardrobe: false, ac: false, bedUpgraded: false, deskUpgraded: false },
        cleanliness: 80,
        paintColor: '#fff',
        tenant: null,
        baseRent: 500_000,
        lampBroken: false,
      })),
      player: {
        name: 'Budi',
        gender: 'male',
        skin: '#f2c9a0',
        hair: '#222222',
        shirt: '#3b82f6',
        pants: '#1e293b',
      },
    });

    const migrated = migrateSave(legacyPayload);
    assert.ok(migrated, 'Save lama harus berhasil dimigrasi');
    assert.equal(migrated.kosName, 'Kos Warisan Lama');
    assert.equal(migrated.day, 4);

    // Semua modul baru harus langsung bisa diinisialisasi & dipakai pada save lama
    assert.equal(ensureLeftLotGarden(migrated).plots.length, 4);
    assert.equal(ensureLeftLotFishing(migrated).totalCaught, 0);
    assert.equal(getShippingBinItemCount(ensureLeftLotShippingBin(migrated)), 0);
    assert.ok(ensureLeftLotExpansion(migrated).plots.extra_veggie);
    assert.equal(getBagLevel(migrated), 1);
  });
});
