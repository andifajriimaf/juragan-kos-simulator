import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LaundryCustomer } from '../src/types.ts';
import { createInitialState, createDefaultLaundryState, migrateSave } from '../src/game/save/saveState.ts';
import { resolveInteractionLabel } from '../src/game/core/interactionLabels.ts';
import { computeOfflineHourlyBreakdown } from '../src/game/core/retentionRules.ts';
import {
  advanceLaundryArrivals, closeLaundryShop, isLaundryOpen, isRiniOnDuty, openLaundryShop,
} from '../src/game/core/laundryShop.ts';

function setup() {
  const state = createInitialState();
  state.sideBusiness = 'laundry';
  state.laundryStaffHired = true;
  const laundry = state.laundry = createDefaultLaundryState();
  return { state, laundry };
}

function customer(id: string, status: LaundryCustomer['status']): LaundryCustomer {
  return { id, name: id, clothesCount: 1, status, shirtColor: 0, pantsColor: 0,
    skinColor: 0, hairColor: 0, isFemale: false, hasHijab: false };
}

test('Jam masuk dan pulang Rini tidak mengubah papan atau menimbun antrean', () => {
  const { state, laundry } = setup();
  const sign = { id: 'laundry_sign', kind: 'laundry_sign', label: 'Papan Laundry' } as const;
  for (const hour of [6, 8, 11, 18, 21]) {
    state.timeOfDay = hour;
    assert.equal(isRiniOnDuty(state), hour >= 8 && hour < 18);
    assert.equal(isLaundryOpen(state), false);
    assert.equal(advanceLaundryArrivals(laundry, 999, 3), false);
  }
  assert.equal(computeOfflineHourlyBreakdown(state).laundryRate, 0);
  assert.equal(resolveInteractionLabel(sign, state), 'WA Mbak Rini');
  openLaundryShop(laundry);
  assert.equal(resolveInteractionLabel(sign, state), 'WA Mbak Rini');
  assert.ok(computeOfflineHourlyBreakdown(state).laundryRate > 0);
  for (const hour of [7, 8, 17.99, 18, 22]) {
    state.timeOfDay = hour;
    assert.ok(isLaundryOpen(state));
  }
  state.laundryStaffHired = false;
  assert.equal(resolveInteractionLabel(sign, state), 'Tutup Laundry');
  state.timeOfDay = 10;
  assert.ok(!isRiniOnDuty(state) && isLaundryOpen(state));
});

test('Pelanggan pertama menunggu 5–10 detik setiap buka, jeda bertahan saat simpan dan muat', () => {
  const { state, laundry } = setup();
  for (let i = 0; i < 2; i++) {
    openLaundryShop(laundry);
    const delay = laundry.nextArrivalSeconds ?? 0;
    assert.ok(delay >= 5 && delay <= 10);
    assert.equal(advanceLaundryArrivals(laundry, 4, 3), false);
    const saved = migrateSave(JSON.stringify(state))?.laundry;
    assert.ok(saved?.acceptingOrders);
    assert.equal(saved.nextArrivalSeconds, delay - 4);
    assert.equal(advanceLaundryArrivals(saved, delay - 4, 3), true);
    closeLaundryShop(laundry);
    assert.equal(advanceLaundryArrivals(laundry, 300, 3), false);
  }
});

test('Tutup dan migrasi save lama menjaga cucian di tangan dan mesin, antrean baru pulang', () => {
  const { state, laundry } = setup();
  delete laundry.acceptingOrders;
  laundry.customers.push(customer('A', 'waiting_dropoff'), customer('B', 'waiting_pickup'), customer('C', 'waiting_pickup'));
  laundry.held = { customerId: 'B', customerName: 'B', clean: false, clothesCount: 1 };
  Object.assign(laundry.machines[0], { customerId: 'C', status: 'washing', progress: 0.5 });
  const saved = migrateSave(JSON.stringify(state))?.laundry;
  assert.ok(saved);
  openLaundryShop(laundry);
  closeLaundryShop(laundry);
  for (const shop of [saved, laundry]) {
    assert.equal(shop.acceptingOrders, false);
    assert.equal(shop.doorOpen, false);
    assert.deepEqual(shop.customers.map(c => c.id), ['B', 'C']);
    assert.equal(shop.held?.customerId, 'B');
    assert.equal(shop.machines[0].progress, 0.5);
    assert.equal(shop.machines[0].customerId, 'C');
  }
});
