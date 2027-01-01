import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { targetGroundY } from '../src/controls/floorGuards.ts';
import { createInitialState, createDefaultLaundryState } from '../src/game/save/saveState.ts';
import { laundryLoad, waitingSofa, simpleTill } from '../src/world/laundryTierProps.ts';
import { simulateLaundryDay } from '../src/game/economy/laundryDaySim.ts';
import { laundryPricePerItem, pickLaundryServiceTier, showLaundryKilatReport } from '../src/game/economy/laundryService.ts';

test('Laundry biasa hanya menerima Reguler baru, tarif Kilat lama tetap tersedia', () => {
  for (const weather of ['sunny', 'rain', 'cloudy'] as const) {
    assert.equal(pickLaundryServiceTier(weather, () => 0, false), 'reguler');
    const day = simulateLaundryDay({ weather, machineCount: 3, rating: 4 });
    assert.equal(day.revenue, day.clothesWashed * 5000);
  }
  assert.equal(laundryPricePerItem(false, 'kilat'), 7000);
});

test('Upgrade membuka Kilat, peluang naik saat hujan dan kedua fase lebih cepat', () => {
  assert.equal(pickLaundryServiceTier('sunny', () => 0.29, true), 'kilat');
  assert.equal(pickLaundryServiceTier('sunny', () => 0.30, true), 'reguler');
  assert.equal(pickLaundryServiceTier('rain', () => 0.44, true), 'kilat');
  assert.equal(pickLaundryServiceTier('rain', () => 0.45, true), 'reguler');
  assert.equal(laundryPricePerItem(true), 7000);
  assert.equal(laundryPricePerItem(true, 'kilat'), 10000);
  const input = { weather: 'rain', machineCount: 3, rating: 4 } as const;
  const day = simulateLaundryDay({ ...input, luxuryUpgrade: true });
  assert.ok(day.capacityCustomers > simulateLaundryDay(input).capacityCustomers);
  assert.ok(day.revenue > day.clothesWashed * 7000);
});

test('Setiap bawaan, sofa dan kasir biasa hanya memakai satu mesh dan satu material', () => {
  for (const prop of [laundryLoad(false, false, 4), laundryLoad(false, true, 4),
    laundryLoad(true, false, 4), laundryLoad(true, true, 4), waitingSofa(), simpleTill()]) {
    assert.equal(prop.children.length, 1);
    const mesh = prop.children[0];
    assert.ok(mesh instanceof THREE.Mesh);
    assert.ok(!Array.isArray(mesh.material));
    assert.ok(mesh.geometry.index.count / 3 < 600);
  }
});

test('Roda troli menyentuh lantai, tinggi pijakan tidak berubah di lorong mesin', () => {
  const state = createInitialState();
  state.sideBusiness = 'laundry';
  const pos = new THREE.Vector3(19.25, 0, 2.55);
  assert.equal(targetGroundY(pos, false, state), 0.14);
  state.upgrades.laundry_mewah = true;
  assert.equal(targetGroundY(pos, false, state), 0);
  const cart = laundryLoad(true, false);
  cart.position.y = 0.92;
  assert.ok(Math.abs(new THREE.Box3().setFromObject(cart).min.y) < 0.01);
  for (const z of [-2.35, -0.25, 2.2]) {
    pos.set(28.4, 0, z);
    assert.equal(targetGroundY(pos, false, state), 0.14);
  }
  pos.y = 0.55;
  assert.equal(targetGroundY(pos, true, state), 0.55);
});

test('Ringkasan Kilat di kios biasa tetap terlihat selama ada order lama atau catatan terlambat', () => {
  const state = createInitialState();
  state.laundry = createDefaultLaundryState();
  assert.equal(showLaundryKilatReport(state), false);
  state.laundry.customers.push({
    id: '1', name: 'Sari', status: 'waiting_pickup', serviceTier: 'kilat', deadlineSeconds: 16,
    clothesCount: 2, shirtColor: 0, pantsColor: 0, hairColor: 0, skinColor: 0, isFemale: true, hasHijab: false,
  });
  assert.equal(showLaundryKilatReport(state), true);
  state.laundry.customers.pop();
  state.laundry.todayLate = 1;
  assert.equal(showLaundryKilatReport(state), true);
  state.laundry.todayLate = 0;
  assert.equal(showLaundryKilatReport(state), false);
  state.upgrades.laundry_mewah = true;
  assert.equal(showLaundryKilatReport(state), true);
});
