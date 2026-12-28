// Layar aplikasi Cuaca & Jam di HP Juragan: header biru langit "Cuaca & Jam"
// dengan tombol kembali, kartu besar jam in-game + cuaca sekarang + nama
// hari/tanggal, deretan 6 kartu perkiraan cuaca ke depan, lalu baris jam
// matahari terbit/terbenam & catatan pengaruh cuaca ke kos. Ringkas dan muat
// di layar HP landscape pendek.

import type { GameState } from '../../types.ts';
import { formatClock, getTimePhaseLabel } from '../../data/data.ts';
import { getSeasonForDay } from '../../game/core/seasons.ts';
import {
  buildWeatherForecast,
  getWeatherKosEffects,
  getWeatherMeta,
  WEATHER_FORECAST_HOURS,
  WEATHER_SUNRISE_HOUR,
  WEATHER_SUNSET_HOUR,
} from '../../game/core/weatherApp.ts';
import { getCalendarDate } from './calendarTab.ts';
import { escapeHtml } from '../html.ts';

/** HTML layar aplikasi Cuaca & Jam di HP Juragan. */
export function renderWeatherApp(st: GameState): string {
  const cal = getCalendarDate(st.day);
  const season = getSeasonForDay(st.day);
  const meta = getWeatherMeta(st.weather);
  const clock = formatClock(st.timeOfDay);
  const phase = getTimePhaseLabel(st.timeOfDay);
  const forecast = buildWeatherForecast(st.day, st.timeOfDay, undefined, st.weather, st.activeSeasonEvent?.kind === 'hujan_ekstrem');
  const effects = getWeatherKosEffects(st.timeOfDay, st.weather);

  const hourCards = forecast
    .map((f) => {
      const tone = f.weather === 'rain' ? ' rain' : f.weather === 'cloudy' ? ' cloudy' : '';
      return `<div class="weather-hour-card${tone}" aria-label="Perkiraan pukul ${formatClock(f.hour)}: ${f.label}">
          <span class="weather-hour-time">${formatClock(f.hour)}</span>
          <span class="weather-hour-ico" aria-hidden="true">${f.icon}</span>
          <span class="weather-hour-lbl">${f.label}</span>
        </div>`;
    })
    .join('');

  return `
      <div class="phone-app-header weather-header">
        <button type="button" class="weather-back-btn" data-weather-back aria-label="Kembali ke beranda HP">‹</button>
        <div class="phone-header-copy">
          <div>
            <div class="wa-chat-name">Cuaca &amp; Jam</div>
            <div class="wa-chat-sub">${season.icon} ${escapeHtml(season.label)} · Hari ${st.day}</div>
          </div>
        </div>
      </div>
      <div class="phone-scroll-body phone-clean-body weather-body">
        <section class="weather-hero" aria-label="Jam & cuaca sekarang">
          <div class="weather-hero-clock">
            <span class="weather-clock-big">${clock}</span>
            <span class="weather-clock-sub">${phase} · Jam in-game</span>
          </div>
          <div class="weather-hero-now">
            <span class="weather-now-ico" aria-hidden="true">${meta.icon}</span>
            <span class="weather-now-copy">
              <b>${meta.label}</b>
              <small>${cal.dayName}, ${cal.date} ${cal.monthName} ${cal.year}</small>
            </span>
          </div>
        </section>
        <section class="weather-forecast" aria-label="Perkiraan cuaca ${WEATHER_FORECAST_HOURS} jam ke depan">
          <div class="weather-forecast-head">
            <span class="weather-forecast-title">Perkiraan ${WEATHER_FORECAST_HOURS} Jam ke Depan</span>
            <span class="weather-forecast-sub">${season.icon} ${escapeHtml(season.shortLabel)}</span>
          </div>
          <div class="weather-hour-row">${hourCards}</div>
        </section>
        <div class="weather-sun-row">
          <span class="weather-sun-item">🌅 Terbit <b>${formatClock(WEATHER_SUNRISE_HOUR)}</b></span>
          <span class="weather-sun-item">🌇 Terbenam <b>${formatClock(WEATHER_SUNSET_HOUR)}</b></span>
        </div>
        <div class="weather-note" role="note">
          <span class="weather-note-ico" aria-hidden="true">${effects.terraceLightsOn ? '💡' : '☀️'}</span>
          <span class="weather-note-text">${escapeHtml(effects.note)}</span>
        </div>
      </div>
    `;
}
