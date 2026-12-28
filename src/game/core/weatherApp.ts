// Aturan aplikasi Cuaca & Jam di HP Juragan: label/ikon cuaca, perkiraan
// beberapa jam ke depan dari siklus musim & cuaca yang sudah ada
// (`pickWeatherForSeason`), jam matahari terbit/terbenam, serta pengaruh
// cuaca ke kos. Murni tanpa DOM/Three.js; perkiraan deterministik per
// blok jam supaya tidak berubah-ubah tiap kali layar dibuka.

import { getSeasonForDay, pickWeatherForSeason, type WeatherId } from './seasons.ts';

export interface WeatherMeta {
  readonly id: WeatherId;
  readonly icon: string;
  readonly label: string;
}

const WEATHER_META: Record<WeatherId, WeatherMeta> = {
  sunny: { id: 'sunny', icon: '☀️', label: 'Cerah' },
  rain: { id: 'rain', icon: '🌧️', label: 'Hujan' },
  cloudy: { id: 'cloudy', icon: '☁️', label: 'Mendung' },
};

/** Ikon & label cuaca (default cerah bila data cuaca belum ada). */
export function getWeatherMeta(weather: WeatherId | undefined): WeatherMeta {
  return weather === 'rain' || weather === 'cloudy' ? WEATHER_META[weather] : WEATHER_META.sunny;
}

/** Jumlah kartu perkiraan cuaca ke depan di aplikasi Cuaca & Jam. */
export const WEATHER_FORECAST_HOURS = 6;
/** Cuaca perkiraan bertahan per blok 3 jam agar terasa seperti siklus cuaca nyata. */
export const WEATHER_FORECAST_BLOCK_HOURS = 3;
/** Jam matahari terbit & terbenam mengikuti siklus pagi (06.00) & malam (18.00) yang sudah ada. */
export const WEATHER_SUNRISE_HOUR = 6;
export const WEATHER_SUNSET_HOUR = 18;
/** Jam senja/malam saat lampu teras & hiasan menyala (18.30–05.30, senada hiasan teras). */
export const WEATHER_EVENING_START_HOUR = 18.5;
export const WEATHER_EVENING_END_HOUR = 5.5;

export interface WeatherForecastHour {
  /** Jam in-game 0..23 untuk kartu perkiraan. */
  readonly hour: number;
  readonly weather: WeatherId;
  readonly icon: string;
  readonly label: string;
}

/**
 * Roll deterministik 0..1 dari hari & jam untuk perkiraan cuaca. Nilainya
 * sama untuk jam-jam dalam satu blok 3 jam, jadi perkiraan stabil tiap dibuka.
 */
export function weatherForecastRoll(day: number, hour: number): number {
  const safeDay = Math.max(1, Math.floor(Number.isFinite(day) ? day : 1));
  const safeHour = ((Math.floor(Number.isFinite(hour) ? hour : 0) % 24) + 24) % 24;
  const block = Math.floor((safeDay * 24 + safeHour) / WEATHER_FORECAST_BLOCK_HOURS);
  const x = Math.sin(block * 12.9898 + 78.233) * 43758.5453;
  const frac = x - Math.floor(x);
  return Number.isFinite(frac) ? frac : 0.5;
}

/** Jadwal cuaca aktual dan prakiraan memakai roll yang sama, termasuk setelah reload. */
export function weatherAtHour(day: number, hour: number, extremeRain = false): WeatherId {
  if (day <= 1 && hour < 12) return 'sunny'; // jaga tutorial pagi Hari 1
  const season = getSeasonForDay(day).id;
  const roll = weatherForecastRoll(day, hour);
  if (extremeRain && season !== 'summer') return roll < 0.75 ? 'rain' : 'cloudy';
  return pickWeatherForSeason(season, roll);
}

/**
 * Perkiraan cuaca beberapa jam ke depan dari siklus musim & cuaca yang sudah
 * ada (`getSeasonForDay` + `pickWeatherForSeason`), dimulai dari jam berikutnya.
 */
export function buildWeatherForecast(
  day: number,
  timeOfDay: number,
  hours: number = WEATHER_FORECAST_HOURS,
  currentWeather?: WeatherId,
  extremeRain = false
): WeatherForecastHour[] {
  const safeHours = Math.max(
    1,
    Math.min(12, Math.floor(Number.isFinite(hours) ? hours : WEATHER_FORECAST_HOURS))
  );
  const safeTime = Number.isFinite(timeOfDay) ? timeOfDay : 0;
  const currentHour = ((Math.floor(safeTime) % 24) + 24) % 24;
  const baseDay = Math.max(1, Math.floor(Number.isFinite(day) ? day : 1));
  const forecast: WeatherForecastHour[] = [];
  for (let i = 1; i <= safeHours; i++) {
    const totalHour = currentHour + i;
    const hour = totalHour % 24;
    const targetDay = baseDay + Math.floor(totalHour / 24);
    const sameBlock = targetDay === baseDay && Math.floor(hour / WEATHER_FORECAST_BLOCK_HOURS) === Math.floor(currentHour / WEATHER_FORECAST_BLOCK_HOURS);
    const weather = sameBlock && currentWeather ? currentWeather : weatherAtHour(targetDay, hour, extremeRain && targetDay === baseDay);
    const meta = WEATHER_META[weather];
    forecast.push({ hour, weather, icon: meta.icon, label: meta.label });
  }
  return forecast;
}

/** True saat jam senja/malam (18.30–05.30) yang membuat lampu teras menyala. */
export function isWeatherEveningHour(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return h >= WEATHER_EVENING_START_HOUR || h < WEATHER_EVENING_END_HOUR;
}

export interface WeatherKosEffects {
  /** Lampu teras & hiasan menyala (senja, malam, hujan, atau mendung). */
  readonly terraceLightsOn: boolean;
  /** Lonceng angin berbunyi lebih jarang saat hujan. */
  readonly windChimeQuieter: boolean;
  /** Catatan singkat pengaruh cuaca ke kos hari ini. */
  readonly note: string;
}

/** Pengaruh cuaca & jam ke kos dari aturan yang sudah ada (lampu teras & lonceng angin). */
export function getWeatherKosEffects(hour: number, weather: WeatherId | undefined): WeatherKosEffects {
  const meta = getWeatherMeta(weather);
  if (meta.id === 'rain') {
    return {
      terraceLightsOn: true,
      windChimeQuieter: true,
      note: 'Hujan: lampu teras menyala, lonceng angin lebih jarang berbunyi, jemuran diangkat & kebun tersiram.',
    };
  }
  if (meta.id === 'cloudy') {
    return {
      terraceLightsOn: true,
      windChimeQuieter: false,
      note: 'Mendung: awan menutupi matahari, lampu teras menyala.',
    };
  }
  if (isWeatherEveningHour(hour)) {
    return {
      terraceLightsOn: true,
      windChimeQuieter: false,
      note: 'Malam cerah: lampu teras menyala hangat & lonceng angin pelan.',
    };
  }
  return {
    terraceLightsOn: false,
    windChimeQuieter: false,
    note: 'Cerah: lampu teras padam & lonceng angin berbunyi sesekali.',
  };
}
