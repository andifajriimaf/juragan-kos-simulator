import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatLaundryBrandName,
  isPointInsideLaundryInterior,
  LAUNDRY_LOT,
} from '../src/world/laundryBounds.ts';
import { clampWalkArea } from '../src/world/walkArea.ts';

test('formatLaundryBrandName menyesuaikan nama laundry dengan nama kost', () => {
  assert.equal(formatLaundryBrandName('Kos Berkah'), 'Berkah Laundry');
  assert.equal(formatLaundryBrandName('Kost Putri Melati'), 'Putri Melati Laundry');
  assert.equal(formatLaundryBrandName('Wisma Nusantara'), 'Nusantara Laundry');
  assert.equal(formatLaundryBrandName(''), 'Bintang Laundry');
});

test('LAUNDRY_LOT berada di lahan sebelah kanan Blok B dan bisa dimasuki saat aktif', () => {
  assert.ok(LAUNDRY_LOT.interiorMinX > 21.5);
  assert.equal(isPointInsideLaundryInterior(LAUNDRY_LOT.centerX, LAUNDRY_LOT.centerZ), true);
  assert.equal(isPointInsideLaundryInterior(19.5, 2.5), false);

  const blocked = clampWalkArea(LAUNDRY_LOT.centerX, LAUNDRY_LOT.centerZ, true, false);
  assert.equal(blocked.z, 6.35);

  const allowed = clampWalkArea(LAUNDRY_LOT.centerX, LAUNDRY_LOT.centerZ, true, true);
  assert.equal(allowed.x, LAUNDRY_LOT.centerX);
  assert.equal(allowed.z, LAUNDRY_LOT.centerZ);
});
