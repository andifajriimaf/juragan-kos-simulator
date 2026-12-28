import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMarketTreeSeason } from '../src/game/sideZone/marketTreeSeason.ts';
import { getSeasonForDay } from '../src/game/core/seasons.ts';

test('pohon pasar memakai resep musim pohon kos: hijau segar, kemarau, pancaroba basah, hujan', () => {
  const spring = resolveMarketTreeSeason(1, 'sunny');
  assert.equal(spring.seasonId, 'spring');
  // Sama persis dengan tint pohon kos (SeasonalFoliageSystem).
  assert.equal(spring.leafColorHex, 0xd5efb4);
  assert.equal(spring.leafEmissiveHex, 0x000000);
  assert.equal(spring.leafEmissiveIntensity, 0);
  assert.equal(spring.showSnowCaps, false);

  const summer = resolveMarketTreeSeason(11, 'sunny');
  assert.equal(summer.seasonId, 'summer');
  assert.equal(summer.leafColorHex, 0xf2de9c);
  assert.equal(summer.leafEmissiveHex, 0x000000);
  assert.equal(summer.leafEmissiveIntensity, 0);
  assert.equal(summer.showSnowCaps, false);

  const autumn = resolveMarketTreeSeason(25, 'sunny');
  assert.equal(autumn.seasonId, 'autumn');
  assert.equal(autumn.leafColorHex, 0xd7ce92);
  assert.equal(autumn.leafEmissiveHex, 0x000000);
  assert.equal(autumn.leafEmissiveIntensity, 0);
  assert.equal(autumn.showSnowCaps, false);

  const winter = resolveMarketTreeSeason(31, 'sunny');
  assert.equal(winter.seasonId, 'winter');
  assert.equal(winter.leafColorHex, 0xa8d899);
  assert.equal(winter.leafEmissiveHex, 0x000000);
  assert.equal(winter.leafEmissiveIntensity, 0);
  assert.equal(winter.showSnowCaps, false);
});

test('cuaca mendung tidak mengubah musim & hujan menggelapkan daun tanpa mengubah musim (sama seperti pohon kos)', () => {
  const snowInSummer = resolveMarketTreeSeason(11, 'cloudy');
  assert.equal(snowInSummer.seasonId, 'summer');
  assert.equal(snowInSummer.showSnowCaps, false);
  assert.equal(snowInSummer.leafColorHex, 0xf2de9c);
  assert.equal(snowInSummer.leafEmissiveHex, 0x000000);

  const rainInSpring = resolveMarketTreeSeason(3, 'rain');
  assert.equal(rainInSpring.seasonId, 'spring');
  assert.equal(rainInSpring.leafColorHex, 0xb4cd99);
  assert.equal(rainInSpring.leafEmissiveHex, 0x000000);
  assert.ok(Math.abs(rainInSpring.leafEmissiveIntensity - 0 * 0.72) < 1e-9);
  assert.equal(rainInSpring.showSnowCaps, false);
});

test('semua hari & cuaca sama persis dengan perhitungan SeasonalFoliageSystem pohon kos', () => {
  for (let day = 1; day <= 40; day++) {
    for (const weather of ['sunny', 'rain', 'cloudy'] as const) {
      const base = getSeasonForDay(day);
      const meta = base;
      const isRain = weather === 'rain';
      const look = resolveMarketTreeSeason(day, weather);
      assert.equal(look.seasonId, meta.id, `musim hari ${day} cuaca ${weather}`);
      assert.equal(look.leafColorHex, isRain ? meta.foliageRainTintHex : meta.foliageTintHex);
      assert.equal(look.leafEmissiveHex, meta.foliageEmissiveHex);
      assert.equal(
        look.leafEmissiveIntensity,
        isRain ? meta.foliageEmissiveIntensity * 0.72 : meta.foliageEmissiveIntensity
      );
      assert.equal(look.showSnowCaps, false);
    }
  }
});

test('hari tidak valid tetap aman & siklus musim 40 hari sama dengan getSeasonForDay', () => {
  const fallback = resolveMarketTreeSeason(Number.NaN, 'sunny');
  assert.equal(fallback.seasonId, getSeasonForDay(1).id);
  const day41 = resolveMarketTreeSeason(41, 'sunny');
  assert.equal(day41.seasonId, 'spring');
});
