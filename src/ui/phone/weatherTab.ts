import { isPlotReadyToHarvest } from '../../game/sideZone/gardenRules.ts';
import { agendaIcon, agendaMenu } from './agendaUi.ts';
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

  const growing = st.leftLotGarden?.plots.filter(p => p.unlocked && p.crop && !isPlotReadyToHarvest(p)) ?? [];
  const dry = growing.filter(p => !p.wateredToday).length;
  const gardenNote = st.weather === 'rain' ? 'Hujan menyiram tanaman kebun otomatis.'
    : !dry ? 'Tanaman kebun sudah tersiram.' : st.toolUpgrades?.autoSprinkler
      ? 'Penyiram otomatis bekerja saat ganti hari.' : dry + ' tanaman kebun masih perlu disiram.';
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

  const info = `<p>${season.icon} ${escapeHtml(season.label)} · Hari ${st.day}</p>
    <p>${cal.dayName}, ${cal.date} ${cal.monthName} ${cal.year}</p>
    <p>${effects.terraceLightsOn ? '💡' : '☀️'} ${escapeHtml(effects.note)}</p>
    ${growing.length ? '<p>🌱 ' + gardenNote + '</p>' : ''}`;
  return `
    <div class="phone-app-header weather-header" data-agenda="weather">
      <button type="button" data-weather-back aria-label="Kembali">${agendaIcon('back')}</button>
      <div class="agenda-copy"><span>Cuaca &amp; Jam</span><small>${cal.dayName}, ${cal.date} ${cal.monthName}</small></div>
      ${agendaMenu('Cuaca hari ini', 'info', info)}
    </div>
    <div class="phone-scroll-body agenda-body compact sky">
      <div class="sky-now ${st.weather}">
        <div><strong>${clock}</strong><small>${phase} · ${escapeHtml(season.shortLabel)}</small></div>
        <div><span aria-hidden="true">${meta.icon}</span>${meta.label}</div>
      </div>
      <strong class="mini-heading">Perkiraan ${WEATHER_FORECAST_HOURS} Jam ke Depan</strong>
      <div class="sky-hours">${hourCards}</div>
      <div class="sky-sun"><span>Terbit <b>${formatClock(WEATHER_SUNRISE_HOUR)}</b></span>
        <span>Terbenam <b>${formatClock(WEATHER_SUNSET_HOUR)}</b></span></div>
    </div>`;
}
