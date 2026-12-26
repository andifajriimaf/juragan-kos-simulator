import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMarketTreeSeason } from '../src/game/sideZone/marketTreeSeason.ts';
import { getSeasonForDay, getSeasonMeta } from '../src/game/core/seasons.ts';

test('pohon pasar memakai resep musim pohon kos: semi pink, panas alami, gugur jingga, salju beku', () => {
  const spring = resolveMarketTreeSeason(1, 'sunny');
  assert.equal(spring.seasonId, 'spring');
  // Sama persis dengan tint pohon kos (SeasonalFoliageSystem).
  assert.equal(spring.leafColorHex, 0xffc4de);
  assert.equal(spring.leafEmissiveHex, 0xf472b6);
  assert.equal(spring.leafEmissiveIntensity, 0.42);
  assert.equal(spring.showSnowCaps, false);

  const summer = resolveMarketTreeSeason(11, 'sunny');
  assert.equal(summer.seasonId, 'summer');
  assert.equal(summer.leafColorHex, 0xffffff);
  assert.equal(summer.leafEmissiveHex, 0x000000);
  assert.equal(summer.leafEmissiveIntensity, 0);
  assert.equal(summer.showSnowCaps, false);

  const autumn = resolveMarketTreeSeason(25, 'sunny');
  assert.equal(autumn.seasonId, 'autumn');
  assert.equal(autumn.leafColorHex, 0xffc069);
  assert.equal(autumn.leafEmissiveHex, 0xc2410c);
  assert.equal(autumn.leafEmissiveIntensity, 0.48);
  assert.equal(autumn.showSnowCaps, false);

  const winter = resolveMarketTreeSeason(31, 'sunny');
  assert.equal(winter.seasonId, 'winter');
  assert.equal(winter.leafColorHex, 0xdfe9f3);
  assert.equal(winter.leafEmissiveHex, 0x94b8d8);
  assert.equal(winter.leafEmissiveIntensity, 0.24);
  assert.equal(winter.showSnowCaps, true);
});

test('cuaca salju memaksa musim salju & hujan menggelapkan daun tanpa mengubah musim (sama seperti pohon kos)', () => {
  const snowInSummer = resolveMarketTreeSeason(11, 'snow');
  assert.equal(snowInSummer.seasonId, 'winter');
  assert.equal(snowInSummer.showSnowCaps, true);
  assert.equal(snowInSummer.leafColorHex, 0xdfe9f3);
  assert.equal(snowInSummer.leafEmissiveHex, 0x94b8d8);

  const rainInSpring = resolveMarketTreeSeason(3, 'rain');
  assert.equal(rainInSpring.seasonId, 'spring');
  assert.equal(rainInSpring.leafColorHex, 0xe6a1c0);
  assert.equal(rainInSpring.leafEmissiveHex, 0xf472b6);
  assert.ok(Math.abs(rainInSpring.leafEmissiveIntensity - 0.42 * 0.72) < 1e-9);
  assert.equal(rainInSpring.showSnowCaps, false);
});

test('semua hari & cuaca sama persis dengan perhitungan SeasonalFoliageSystem pohon kos', () => {
  for (let day = 1; day <= 40; day++) {
    for (const weather of ['sunny', 'rain', 'snow'] as const) {
      const base = getSeasonForDay(day);
      const meta = weather === 'snow' ? getSeasonMeta('winter', base.dayInSeason) : base;
      const isRain = weather === 'rain';
      const look = resolveMarketTreeSeason(day, weather);
      assert.equal(look.seasonId, meta.id, `musim hari ${day} cuaca ${weather}`);
      assert.equal(look.leafColorHex, isRain ? meta.foliageRainTintHex : meta.foliageTintHex);
      assert.equal(look.leafEmissiveHex, meta.foliageEmissiveHex);
      assert.equal(
        look.leafEmissiveIntensity,
        isRain ? meta.foliageEmissiveIntensity * 0.72 : meta.foliageEmissiveIntensity
      );
      assert.equal(look.showSnowCaps, meta.id === 'winter');
    }
  }
});

test('hari tidak valid tetap aman & siklus musim 40 hari sama dengan getSeasonForDay', () => {
  const fallback = resolveMarketTreeSeason(Number.NaN, 'sunny');
  assert.equal(fallback.seasonId, getSeasonForDay(1).id);
  const day41 = resolveMarketTreeSeason(41, 'sunny');
  assert.equal(day41.seasonId, 'spring');
});
