import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInitialState } from '../src/game/save/saveState.ts';
import { getSeasonForDay } from '../src/game/core/seasons.ts';
import {
  buildWeatherForecast,
  getWeatherKosEffects,
  getWeatherMeta,
  isWeatherEveningHour,
  WEATHER_EVENING_END_HOUR,
  WEATHER_EVENING_START_HOUR,
  WEATHER_FORECAST_BLOCK_HOURS,
  WEATHER_FORECAST_HOURS,
  WEATHER_SUNRISE_HOUR,
  WEATHER_SUNSET_HOUR,
  weatherForecastRoll,
} from '../src/game/core/weatherApp.ts';
import { renderWeatherApp } from '../src/ui/phone/weatherTab.ts';
import { renderHomeTab } from '../src/ui/phone/homeTab.ts';

test('ikon & label cuaca: cerah, hujan, mendung (default cerah)', () => {
  assert.deepEqual(getWeatherMeta('sunny'), { id: 'sunny', icon: '☀️', label: 'Cerah' });
  assert.deepEqual(getWeatherMeta('rain'), { id: 'rain', icon: '🌧️', label: 'Hujan' });
  assert.deepEqual(getWeatherMeta('cloudy'), { id: 'cloudy', icon: '☁️', label: 'Mendung' });
  assert.deepEqual(getWeatherMeta(undefined), { id: 'sunny', icon: '☀️', label: 'Cerah' });
});

test('perkiraan cuaca 6 jam ke depan mengikuti siklus musim & jam berikutnya', () => {
  assert.equal(WEATHER_FORECAST_HOURS, 6);
  assert.equal(WEATHER_FORECAST_BLOCK_HOURS, 3);
  assert.equal(WEATHER_SUNRISE_HOUR, 6);
  assert.equal(WEATHER_SUNSET_HOUR, 18);

  // Jam berikutnya berurutan & lewat tengah malam tetap 0..23.
  const forecast = buildWeatherForecast(1, 21.5);
  assert.equal(forecast.length, WEATHER_FORECAST_HOURS);
  assert.deepEqual(
    forecast.map((f) => f.hour),
    [22, 23, 0, 1, 2, 3]
  );
  for (const slot of forecast) {
    assert.ok(slot.hour >= 0 && slot.hour < 24);
    const meta = getWeatherMeta(slot.weather);
    assert.ok(slot.weather === 'sunny' || slot.weather === 'rain' || slot.weather === 'cloudy');
    assert.equal(slot.icon, meta.icon);
    assert.equal(slot.label, meta.label);
  }
  // Deterministik: dibuka berkali-kali hasilnya sama (tidak berubah-ubah).
  assert.deepEqual(buildWeatherForecast(1, 21.5), forecast);

  // Roll per blok 3 jam: jam dalam blok yang sama bernilai sama & 0..1.
  for (const hour of [0, 6, 12, 18, 23]) {
    const roll = weatherForecastRoll(4, hour);
    assert.ok(roll >= 0 && roll < 1);
  }
  const day = 4;
  const alignedStart = (WEATHER_FORECAST_BLOCK_HOURS - ((day * 24) % WEATHER_FORECAST_BLOCK_HOURS)) % WEATHER_FORECAST_BLOCK_HOURS;
  assert.equal(
    weatherForecastRoll(day, alignedStart),
    weatherForecastRoll(day, alignedStart + 1),
    'jam dalam satu blok 3 jam berbagi roll yang sama'
  );

  // Peluang cuaca mengikuti musim yang sudah ada.
  // Musim dingin = hari ke-31..40: hanya salju atau cerah, bukan hujan.
  assert.equal(getSeasonForDay(31).id, 'winter');
  for (const slot of buildWeatherForecast(31, 6.0, 12)) {
    assert.ok(slot.weather === 'rain' || slot.weather === 'cloudy' || slot.weather === 'sunny', `cuaca tropis (${slot.weather})`);
  }
  // Musim semi (hari 1..10): hujan atau cerah, tidak pernah salju.
  for (const slot of buildWeatherForecast(2, 6.0, 12)) {
    assert.ok(slot.weather === 'rain' || slot.weather === 'sunny' || slot.weather === 'cloudy', `musim tropis tidak salju (${slot.weather})`);
  }
  // Lewat tengah malam ke musim berikutnya (hari 10 → 11): jam setelah 00.00 ikut musim panas.
  const crossSeason = buildWeatherForecast(10, 22.5);
  assert.equal(crossSeason[0].hour, 23);
  for (let i = 1; i < crossSeason.length; i++) {
    assert.ok(crossSeason[i].weather === 'rain' || crossSeason[i].weather === 'sunny' || crossSeason[i].weather === 'cloudy');
  }

  // Perkiraan bervariasi antar hari & jam (bukan selalu sama).
  const seen = new Set<string>();
  for (let d = 1; d <= 40; d += 2) {
    for (let h = 0; h < 24; h += 3) {
      const slot = buildWeatherForecast(d, h, 1)[0];
      seen.add(slot.weather);
    }
  }
  assert.ok(seen.size >= 2, 'perkiraan cuaca bervariasi dari siklus musim');
});

test('pengaruh cuaca ke kos: lampu teras & lonceng angin mengikuti jam & cuaca', () => {
  assert.equal(WEATHER_EVENING_START_HOUR, 18.5);
  assert.equal(WEATHER_EVENING_END_HOUR, 5.5);
  assert.equal(isWeatherEveningHour(12), false);
  assert.equal(isWeatherEveningHour(18.4), false);
  assert.equal(isWeatherEveningHour(18.5), true);
  assert.equal(isWeatherEveningHour(23), true);
  assert.equal(isWeatherEveningHour(5.4), true);
  assert.equal(isWeatherEveningHour(5.5), false);
  assert.equal(isWeatherEveningHour(-1), true);

  const rainDay = getWeatherKosEffects(12, 'rain');
  assert.equal(rainDay.terraceLightsOn, true);
  assert.equal(rainDay.windChimeQuieter, true);
  assert.match(rainDay.note, /lampu teras menyala/i);
  assert.match(rainDay.note, /lonceng angin lebih jarang/i);

  const snow = getWeatherKosEffects(12, 'cloudy');
  assert.equal(snow.terraceLightsOn, true);
  assert.match(snow.note, /mendung/i);

  const sunnyDay = getWeatherKosEffects(12, 'sunny');
  assert.equal(sunnyDay.terraceLightsOn, false);
  assert.equal(sunnyDay.windChimeQuieter, false);
  assert.match(sunnyDay.note, /lampu teras padam/i);

  const sunnyNight = getWeatherKosEffects(21, 'sunny');
  assert.equal(sunnyNight.terraceLightsOn, true);
  assert.match(sunnyNight.note, /lampu teras menyala/i);
});

test('layar Cuaca & Jam: header biru langit + tombol kembali, jam besar, cuaca, 6 perkiraan, terbit/terbenam', () => {
  const st = createInitialState('normal');
  st.day = 2;
  st.timeOfDay = 8.25;
  st.weather = 'rain';
  const html = renderWeatherApp(st);

  assert.match(html, /class="phone-app-header weather-header"/);
  assert.match(html, />Cuaca &amp; Jam</);
  assert.match(html, /data-weather-back/);
  assert.match(html, /08\.15/);
  assert.match(html, /🌧️/);
  assert.match(html, /Hujan/);
  assert.match(html, /Selasa/);
  assert.match(html, /Perkiraan 6 Jam ke Depan/);
  assert.equal((html.match(/class="weather-hour-card/g) ?? []).length, 6);
  assert.match(html, /Terbit <b>06\.00<\/b>/);
  assert.match(html, /Terbenam <b>18\.00<\/b>/);
  assert.match(html, /lampu teras menyala/i);
  assert.match(html, /lonceng angin lebih jarang/i);
});

test('aplikasi Cuaca terpasang di beranda HP, pakai tab landscape, & tombol kembali terhubung', () => {
  const st = createInitialState();
  const home = renderHomeTab(st, { phoneTheme: 'daylight', showPhoneGuide: false });
  assert.match(home, /data-app="cuaca"/);
  assert.match(home, /Cuaca &amp; Jam/);

  const uiSrc = readFileSync(resolve('src/ui/phone/JuraganPhoneUI.ts'), 'utf8');
  const landscapeBody = uiSrc.match(/export function isLandscapePhoneTab\([\s\S]*?\n\}/)?.[0] ?? '';
  assert.ok(landscapeBody.includes("tab === 'cuaca'"), 'Cuaca memakai chassis landscape agar muat di HP pendek');
  assert.ok(uiSrc.includes("this.activeTab === 'cuaca'"));
  assert.ok(uiSrc.includes('renderWeatherApp(st)'));
  assert.ok(uiSrc.includes("'cuaca'"));

  const actionsSrc = readFileSync(resolve('src/ui/phone/screenActions.ts'), 'utf8');
  assert.ok(actionsSrc.includes('handlePhoneWeatherSection(ctx)'));
  assert.ok(actionsSrc.includes("pick('[data-weather-back]')"));

  const css = readFileSync(resolve('src/style.css'), 'utf8');
  assert.ok(css.includes('.app-weather'));
  assert.ok(css.includes('.weather-header'));
  assert.ok(css.includes('.weather-hour-row'));
  assert.ok(css.includes('grid-template-columns: repeat(6, minmax(0, 1fr))'));
  assert.ok(css.includes('.weather-note'));
});
