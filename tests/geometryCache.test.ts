import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometryCache } from '../src/world/geometryCache.ts';

test('BoxGeometryCache reuses identical dimensions and marks geometries shared', () => {
  const cache = new BoxGeometryCache();
  const a = cache.get(1.2, 2.4, 0.15);
  const b = cache.get(1.2, 2.4, 0.15);
  const c = cache.get(2.0, 2.4, 0.15);

  assert.strictEqual(a, b, 'identical dimensions should return same BoxGeometry instance');
  assert.notStrictEqual(a, c, 'different dimensions should allocate separate BoxGeometry');
  assert.equal(a.userData.shared, true, 'cached geometry must be marked shared');
  assert.deepEqual(cache.getStats(), { unique: 2, hits: 1, misses: 2 });

  cache.dispose();
  assert.equal(cache.getStats().unique, 0, 'dispose should clear cache');
});
