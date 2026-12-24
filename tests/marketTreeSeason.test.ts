import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMarketTreeSeason } from '../src/game/sideZone/marketTreeSeason.ts';
import { getSeasonForDay } from '../src/game/core/seasons.ts';

test('pohon pasar mengikuti musim pohon kos: semi pink, panas hijau, gugur jingga, salju bertutup', () => {
  const spring = resolveMarketTreeSeason(1, 'sunny');
  assert.equal(spring.seasonId, 'spring');
  // Selaras pohon kos: shade tergelap 0xe88db4 & tint penuh 0xffc4de.
  assert.deepEqual(spring.colors, [0xe88db4, 0xf6a8ca, 0xffc4de]);
  assert.equal(spring.emissiveHex, 0xf472b6);
  assert.equal(spring.emissiveIntensity, 0.42);
  assert.equal(spring.showSnowCaps, false);

  const summer = resolveMarketTreeSeason(11, 'sunny');
  assert.equal(summer.seasonId, 'summer');
  assert.deepEqual(summer.colors, [0x2e6f38, 0x418d40, 0x5ca647]);
  assert.equal(summer.emissiveIntensity, 0);
  assert.equal(summer.showSnowCaps, false);

  const autumn = resolveMarketTreeSeason(25, 'sunny');
  assert.equal(autumn.seasonId, 'autumn');
  assert.deepEqual(autumn.colors, [0xb45309, 0xd97706, 0xf59e0b]);
  assert.equal(autumn.showSnowCaps, false);

  const winter = resolveMarketTreeSeason(31, 'sunny');
  assert.equal(winter.seasonId, 'winter');
  assert.deepEqual(winter.colors, [0x82a097, 0x9cb9b0, 0xb8d3ca]);
  assert.equal(winter.showSnowCaps, true);
});

test('cuaca salju memaksa musim salju & hujan menggelapkan musim berjalan (sama seperti pohon kos)', () => {
  const snowInSummer = resolveMarketTreeSeason(11, 'snow');
  assert.equal(snowInSummer.seasonId, 'winter');
  assert.equal(snowInSummer.showSnowCaps, true);
  assert.deepEqual(snowInSummer.colors, [0x82a097, 0x9cb9b0, 0xb8d3ca]);

  const rainInSpring = resolveMarketTreeSeason(3, 'rain');
  assert.equal(rainInSpring.seasonId, 'spring');
  assert.deepEqual(rainInSpring.colors, [0xd17da3, 0xe093b5, 0xe6a1c0]);
  assert.ok(Math.abs(rainInSpring.emissiveIntensity - 0.42 * 0.72) < 1e-9);
  assert.equal(rainInSpring.showSnowCaps, false);
});

test('hari tidak valid tetap aman & siklus musim 40 hari sama dengan getSeasonForDay', () => {
  const fallback = resolveMarketTreeSeason(Number.NaN, 'sunny');
  assert.equal(fallback.seasonId, getSeasonForDay(1).id);
  const day41 = resolveMarketTreeSeason(41, 'sunny');
  assert.equal(day41.seasonId, 'spring');
});
