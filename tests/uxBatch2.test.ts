import test from 'node:test';
import assert from 'node:assert/strict';

import { createInitialState } from '../src/game/save/saveState.ts';
import { ensureLeftLotGarden } from '../src/game/sideZone/gardenRules.ts';
import {
  getGardenPlotTabSummary,
  harvestAllGardenPlotsToBag,
  waterAllGardenPlots,
} from '../src/ui/modals/leftLotGardenModal.ts';
import {
  canPurchaseMarketGlobalUpgrade,
  isMarketAffordableFilterOn,
  renderMarketAffordableToggleHtml,
  renderMarketFurnitureRows,
  setMarketAffordableFilter,
} from '../src/ui/modals/marketShopModal.ts';
import {
  collectAllDoneLaundryMachines,
  countDoneLaundryMachines,
} from '../src/ui/modals/laundryPanelModal.ts';

test('#7 garden quick tabs summarize statuses and Siram Semua + Panen Semua ke Tas work in bulk', () => {
  const st = createInitialState();
  const garden = ensureLeftLotGarden(st);
  // Plot 0: growing unwatered, Plot 1: ready, Plot 2: growing unwatered, Plot 3: locked
  garden.plots[0] = { unlocked: true, crop: 'kangkung', growthDays: 0, wateredToday: false };
  garden.plots[1] = { unlocked: true, crop: 'kangkung', growthDays: 2, wateredToday: true };
  garden.plots[2] = { unlocked: true, crop: 'cabai', growthDays: 1, wateredToday: false };
  garden.plots[3] = { unlocked: false, crop: null, growthDays: 0, wateredToday: false };

  const tabs = getGardenPlotTabSummary(st);
  assert.equal(tabs.length, 4);
  assert.equal(tabs[0].icon, '💧');
  assert.equal(tabs[1].icon, '🌾');
  assert.equal(tabs[2].icon, '💧');
  assert.equal(tabs[3].icon, '🔒');

  const watered = waterAllGardenPlots(st);
  assert.deepEqual(watered.wateredIndices, [0, 2]);
  assert.equal(garden.plots[0].wateredToday, true);
  assert.equal(garden.plots[2].wateredToday, true);

  // Also make plot 0 ready and harvest all to bag
  garden.plots[0].growthDays = 2;
  const harvested = harvestAllGardenPlotsToBag(st);
  assert.deepEqual(harvested.harvestedIndices, [0, 1]);
  assert.equal(garden.plots[0].crop, null);
  assert.equal(garden.plots[1].crop, null);
  assert.equal((garden.harvestStock?.kangkung ?? 0) + (garden.goldHarvestStock?.kangkung ?? 0), 2);
});

test('#27 market shop shows Stok: X badge and Bisa Dibeli filter hides unaffordable items', () => {
  const st = createInitialState();
  st.money = 200_000;
  st.inventory.kasur = 3;

  setMarketAffordableFilter(false);
  assert.equal(isMarketAffordableFilterOn(), false);
  const allHtml = renderMarketFurnitureRows(st, ['kasur', 'kasur_mewah'], false);
  assert.ok(allHtml.includes('Stok: 3'));
  assert.ok(allHtml.includes('kasur_mewah'));

  setMarketAffordableFilter(true);
  assert.equal(isMarketAffordableFilterOn(), true);
  const filteredHtml = renderMarketFurnitureRows(st, ['kasur', 'kasur_mewah'], true);
  assert.ok(!filteredHtml.includes('kasur_mewah'));

  const toggleHtml = renderMarketAffordableToggleHtml(true);
  assert.ok(toggleHtml.includes('data-mkt-filter-affordable="1"'));
  assert.ok(toggleHtml.includes('Bisa Dibeli'));

  // Upgrades whose progression prerequisites aren't met must not pass Bisa Dibeli even with abundant cash.
  st.money = 50_000_000;
  assert.equal(canPurchaseMarketGlobalUpgrade(st, 'rak_sepatu'), false);
  assert.equal(canPurchaseMarketGlobalUpgrade(st, 'lantai_2'), false);
  assert.equal(canPurchaseMarketGlobalUpgrade(st, 'kolam_mewah'), false);

  setMarketAffordableFilter(false);
});

test('#28 laundry Ambil Semua Selesai collects all done machines, credits revenue, and resets machines to idle', () => {
  const st = createInitialState();
  st.money = 100_000;
  const laundry: NonNullable<typeof st.laundry> = {
    manuallyClosed: false,
    todayRevenue: 0,
    totalRevenue: 0,
    todayCustomersServed: 0,
    todayClothesWashed: 0,
    held: null,
    customers: [
      {
        id: 'c1',
        name: 'Budi',
        clothesCount: 4,
        status: 'waiting_pickup',
        paymentMethod: 'qris',
        serviceTier: 'reguler',
        shirtColor: 0x3b82f6,
        pantsColor: 0x1e293b,
        skinColor: 0xf1c27d,
        hairColor: 0x1c1917,
        isFemale: false,
        hasHijab: false,
      },
      {
        id: 'c2',
        name: 'Sari',
        clothesCount: 5,
        status: 'waiting_pickup',
        paymentMethod: 'cash',
        serviceTier: 'kilat',
        deadlineSeconds: 20,
        shirtColor: 0xec4899,
        pantsColor: 0x334155,
        skinColor: 0xf1c27d,
        hairColor: 0x1c1917,
        isFemale: true,
        hasHijab: true,
      },
    ],
    machines: [
      {
        status: 'done',
        customerId: 'c1',
        customerName: 'Budi',
        clothesCount: 4,
        progress: 1,
        hasDetergent: true,
        hasSoftener: true,
        stainBonus: false,
      },
      {
        status: 'done',
        customerId: 'c2',
        customerName: 'Sari',
        clothesCount: 5,
        progress: 1,
        hasDetergent: true,
        hasSoftener: false,
        stainBonus: true,
      },
      {
        status: 'washing',
        customerId: 'c3',
        customerName: 'Rina',
        clothesCount: 3,
        progress: 0.4,
        hasDetergent: true,
        hasSoftener: false,
        stainBonus: false,
      },
    ],
  };
  st.laundry = laundry;
  const risk = { loanBalance: 0, laundrySupplies: 20 };
  st.risk = risk;
  const loggedTx: Array<{ label: string; amount: number; category: string }> = [];

  assert.equal(countDoneLaundryMachines(laundry), 2);
  const res = collectAllDoneLaundryMachines(st, laundry, {
    ensureRisk: () => risk,
    logBankTx: (label, amount, category) => loggedTx.push({ label, amount, category }),
  });
  assert.equal(res.collectedCount, 2);
  assert.equal(res.servedCount, 2);
  assert.equal(res.totalClothes, 9);
  assert.ok(res.totalEarned > 0);
  assert.equal(st.money, 100_000 + res.totalEarned);
  assert.equal(risk.laundrySupplies, 11);
  assert.equal(loggedTx.length, 2);
  assert.equal(
    loggedTx.reduce((sum, tx) => sum + tx.amount, 0),
    res.totalEarned
  );
  assert.ok(loggedTx.every((tx) => tx.category === 'usaha'));
  assert.equal(laundry.todayCustomersServed, 2);
  assert.equal(laundry.customers.length, 0);
  assert.equal(laundry.machines[0].status, 'idle');
  assert.equal(laundry.machines[1].status, 'idle');
  assert.equal(laundry.machines[2].status, 'washing');
});
