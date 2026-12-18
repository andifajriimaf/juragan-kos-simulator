import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decalPlaneBounds } from '../src/world/buildingContactShadows.ts';

test('decal bayangan kontak mengikuti footprint dengan tepi pudar di luar bangunan', () => {
  const footprint = { centerX: 14.5, centerZ: -6.935, halfWidth: 6.11, halfDepth: 5.835 };
  const bounds = decalPlaneBounds(footprint);
  assert.equal(bounds.centerX, footprint.centerX);
  assert.equal(bounds.centerZ, footprint.centerZ);
  assert.ok(bounds.halfWidth > footprint.halfWidth);
  assert.ok(bounds.halfDepth > footprint.halfDepth);
  // Tepi pudar tetap tipis (bukan bayangan raksasa yang menutupi halaman).
  assert.ok(bounds.halfWidth - footprint.halfWidth <= 1);
  assert.ok(bounds.halfDepth - footprint.halfDepth <= 1);
});
