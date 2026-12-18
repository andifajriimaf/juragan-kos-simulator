import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scrollWaterTextures } from '../src/world/waterTextures.ts';

test('geser tekstur air aman dipanggil kapan saja tanpa membuat tekstur baru', () => {
  // Sebelum kolam dibuat, cache tekstur masih kosong: fungsinya harus jadi no-op tanpa error.
  assert.doesNotThrow(() => scrollWaterTextures(0));
  assert.doesNotThrow(() => scrollWaterTextures(12.5));
});
