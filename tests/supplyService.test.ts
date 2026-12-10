import { test } from 'node:test';
import assert from 'node:assert/strict';
import { supplyDiscountMultiplier, supplyPackCost } from '../src/game/economy/supplyService.ts';
import { ECONOMY_CONFIG } from '../src/data/economyConfig.ts';

test('diskon bahan usaha hanya aktif kalau Bang Ucok jadi kurir', () => {
  assert.equal(supplyDiscountMultiplier(false), 1);
  assert.equal(supplyDiscountMultiplier(true), 0.8);
});

test('harga paket bahan mengikuti katalog & dibulatkan', () => {
  assert.equal(supplyPackCost('laundry', false), ECONOMY_CONFIG.sideBusiness.laundrySupplyPackCost);
  assert.equal(supplyPackCost('warung', false), ECONOMY_CONFIG.sideBusiness.warungSupplyPackCost);
  assert.equal(
    supplyPackCost('laundry', true),
    Math.round(ECONOMY_CONFIG.sideBusiness.laundrySupplyPackCost * 0.8)
  );
  assert.equal(
    supplyPackCost('warung', true),
    Math.round(ECONOMY_CONFIG.sideBusiness.warungSupplyPackCost * 0.8)
  );
  assert.ok(Number.isInteger(supplyPackCost('warung', true)));
});

test('diskon kurir selalu lebih murah dari harga normal', () => {
  assert.ok(supplyPackCost('laundry', true) < supplyPackCost('laundry', false));
  assert.ok(supplyPackCost('warung', true) < supplyPackCost('warung', false));
});
