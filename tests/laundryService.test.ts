import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consumeLaundrySupplies, laundryPricePerItem } from '../src/game/economy/laundryService.ts';
import { LAUNDRY_PRICE_PER_ITEM } from '../src/data/data.ts';

test('harga laundry naik setelah upgrade Laundry Mewah', () => {
  assert.equal(laundryPricePerItem(false), LAUNDRY_PRICE_PER_ITEM);
  assert.equal(laundryPricePerItem(true), 7_000);
  assert.ok(laundryPricePerItem(true) > laundryPricePerItem(false));
});

test('potongan deterjen mengurangi stok sebanyak pakaian yang dicuci', () => {
  assert.equal(consumeLaundrySupplies(20, 4), 16);
  assert.equal(consumeLaundrySupplies(20, 0), 20);
});

test('stok deterjen tidak pernah negatif & tahan input aneh', () => {
  assert.equal(consumeLaundrySupplies(2, 9), 0);
  assert.equal(consumeLaundrySupplies(-3, 5), 0);
  assert.equal(consumeLaundrySupplies(10, -4), 10);
  assert.equal(consumeLaundrySupplies(10, 3.8), 7);
});
