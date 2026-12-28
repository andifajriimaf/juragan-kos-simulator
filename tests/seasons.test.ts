import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAYS_PER_SEASON,
  formatSeasonBadge,
  getSeasonForDay,
  pickWeatherForSeason,
} from '../src/game/core/seasons.ts';

test('getSeasonForDay cycles 4 tropical phases every 10 days', () => {
  assert.equal(DAYS_PER_SEASON, 10);
  const d1 = getSeasonForDay(1);
  assert.equal(d1.id, 'spring');
  assert.equal(d1.dayInSeason, 1);
  assert.equal(formatSeasonBadge(d1), '🌱 Pancaroba Kering · H1');

  const d10 = getSeasonForDay(10);
  assert.equal(d10.id, 'spring');
  assert.equal(d10.dayInSeason, 10);

  const d11 = getSeasonForDay(11);
  assert.equal(d11.id, 'summer');
  assert.equal(d11.dayInSeason, 1);

  const d25 = getSeasonForDay(25);
  assert.equal(d25.id, 'autumn');
  assert.equal(d25.dayInSeason, 5);
  assert.equal(d25.particleColorHex, 0xc29c52);

  const d31 = getSeasonForDay(31);
  assert.equal(d31.id, 'winter');
  assert.equal(d31.dayInSeason, 1);

  const d41 = getSeasonForDay(41);
  assert.equal(d41.id, 'spring');
  assert.equal(d41.dayInSeason, 1);
});

test('pickWeatherForSeason matches each season weather tendencies', () => {
  assert.equal(pickWeatherForSeason('spring', 0.1), 'rain');
  assert.equal(pickWeatherForSeason('spring', 0.5), 'sunny');
  assert.equal(pickWeatherForSeason('summer', 0.1), 'rain');
  assert.equal(pickWeatherForSeason('summer', 0.3), 'sunny');
  assert.equal(pickWeatherForSeason('autumn', 0.4), 'rain');
  assert.equal(pickWeatherForSeason('autumn', 0.8), 'sunny');
  assert.equal(pickWeatherForSeason('winter', 0.5), 'rain');
  assert.equal(pickWeatherForSeason('winter', 0.9), 'sunny');
});

test('tropical phase labels, weather boundaries and old snow saves are handled', async () => {
  const { normalizeWeather, getSeasonGrassTint } = await import('../src/game/core/seasons.ts');
  assert.deepEqual([1, 11, 21, 31].map(day => getSeasonForDay(day).label), [
    'Pancaroba ke Kemarau', 'Musim Kemarau', 'Pancaroba ke Hujan', 'Musim Hujan',
  ]);
  assert.equal(normalizeWeather('snow'), 'rain');
  assert.equal(normalizeWeather('cloudy'), 'cloudy');
  assert.equal(normalizeWeather(undefined), 'sunny');
  assert.equal(pickWeatherForSeason('summer', 0.15), 'cloudy');
  assert.equal(pickWeatherForSeason('winter', 0.8), 'cloudy');
  assert.equal(pickWeatherForSeason('winter', 0.71), 'rain');
  const colors = [1, 11, 21, 31].map(day => getSeasonGrassTint(day, 'sunny'));
  assert.equal(new Set(colors).size, 4);
  assert.notEqual(getSeasonGrassTint(10, 'sunny'), getSeasonGrassTint(1, 'sunny'));
  assert.notEqual(getSeasonGrassTint(31, 'rain'), getSeasonGrassTint(31, 'sunny'));
  assert.equal(getSeasonGrassTint(41, 'sunny'), colors[0]);
});
