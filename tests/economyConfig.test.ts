import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getRatingTierInfo } from '../src/data/economyConfig.ts';

test('rating tier boundaries map to the documented tiers', () => {
  assert.equal(getRatingTierInfo(5).id, 'sultan');
  assert.equal(getRatingTierInfo(4.5).id, 'sultan');
  assert.equal(getRatingTierInfo(4.49).id, 'normal');
  assert.equal(getRatingTierInfo(3.5).id, 'normal');
  assert.equal(getRatingTierInfo(3.49).id, 'slump');
  assert.equal(getRatingTierInfo(2.5).id, 'slump');
  assert.equal(getRatingTierInfo(2.49).id, 'crisis');
  assert.equal(getRatingTierInfo(1.5).id, 'crisis');
  assert.equal(getRatingTierInfo(1.49).id, 'emergency');
  assert.equal(getRatingTierInfo(0).id, 'emergency');
});

test('lower rating never gives better multipliers', () => {
  const ratings = [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0];
  const tiers = ratings.map((r) => getRatingTierInfo(r));
  for (let i = 1; i < tiers.length; i++) {
    const better = tiers[i - 1];
    const worse = tiers[i];
    assert.ok(worse.rentMultiplier <= better.rentMultiplier);
    assert.ok(worse.spawnMultiplier <= better.spawnMultiplier);
    assert.ok(worse.bizTrafficMultiplier <= better.bizTrafficMultiplier);
  }
});

test('only good tiers allow loans and land purchases', () => {
  assert.equal(getRatingTierInfo(5).loanAllowed, true);
  assert.equal(getRatingTierInfo(5).canBuyLand, true);
  assert.equal(getRatingTierInfo(3).loanAllowed, true);
  assert.equal(getRatingTierInfo(3).canBuyLand, false);
  assert.equal(getRatingTierInfo(1).loanAllowed, false);
  assert.equal(getRatingTierInfo(1).canBuyLand, false);
});
