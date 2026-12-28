// Perhitungan pencahayaan & langit siang-malam sebagai fungsi murni.
// Dipisah dari KosWorld supaya bisa diuji tanpa WebGL dan gampang diatur.

export type SkyPhase = 'morning' | 'day' | 'evening' | 'dusk' | 'night';
export type MistWeather = 'sunny' | 'rain' | 'cloudy';

/** Rentang kabut pagi tipis (jam in-game) dan warna pucat campurannya. */
export const MORNING_MIST_START_HOUR = 5.0;
export const MORNING_MIST_END_HOUR = 7.5;
export const MORNING_MIST_SKY_HEX = 0xe6eef5;

function smoothMist(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

/**
 * Kekuatan kabut pagi 0..1 dari jam & cuaca yang sudah ada: naik halus
 * 05.00–05.45, puncak 05.45–06.30, memudar halus 06.30–07.30, dan nol saat
 * hujan/salju atau di luar rentang pagi. Murni, tanpa alokasi.
 */
export function computeMorningMist(hour: number, weather: MistWeather = 'sunny'): number {
  if (weather !== 'sunny') return 0;
  const h = ((hour % 24) + 24) % 24;
  if (h < MORNING_MIST_START_HOUR || h >= MORNING_MIST_END_HOUR) return 0;
  if (h < 5.75) return smoothMist((h - MORNING_MIST_START_HOUR) / 0.75);
  if (h < 6.5) return 1;
  return 1 - smoothMist((h - 6.5) / (MORNING_MIST_END_HOUR - 6.5));
}

export interface LightingState {
  phase: SkyPhase;
  /** 0..1 campuran di dalam fase (pagi→siang, siang→sore, sore→malam). */
  t: number;
  sunIntensity: number;
  hemiIntensity: number;
  ambientIntensity: number;
  /** Intensitas lampu teras & jalan (0 saat siang). */
  nightLampIntensity: number;
  /** Emissive jendela hangat (0 saat siang). */
  cozyGlow: number;
  /** Emissive bohlam teras. */
  bulbGlow: number;
  /** 0..1 seberapa banyak warna hujan menutup langit. */
  rainMix: number;
  /** Sudut matahari untuk posisi directional light. */
  sunAngle: number;
  /** Warna matahari: biru dingin saat malam, jingga saat senja. */
  sunColorHex: number;
  ambientColorHex: number;
  /** Intensitas fill light (diredam saat malam). */
  fillLightIntensity: number;
  /** Opasitas halo lampu jalan. */
  haloOpacity: number;
  /** Warna zenith kubah langit; null = pakai warna langit yang diredupkan. */
  zenithHex: number | null;
  horizonHex: number | null;
  /** Kekuatan halo matahari di kubah langit. */
  sunStrength: number;
  /** Eksposur tone-mapping: lebih rendah di siang (tidak over-bright), sedikit naik di malam (tidak gelap total). */
  exposure: number;
  /** Jarak fog near/far: renggang di siang, merapat di senja/malam & saat hujan. */
  fogNear: number;
  fogFar: number;
}

/**
 * Pencahayaan untuk satu jam in-game (0..24) dengan opsi hujan & salju.
 * Nilai dikembalikan apa adanya; pemanggil yang menerapkan ke THREE.
 */
export function computeLighting(hour: number, isRaining = false, isCloudy = false): LightingState {
  let phase: SkyPhase;
  let t: number;
  let sunIntensity: number;
  let hemiIntensity: number;
  let ambientIntensity: number;
  let nightLampIntensity = 0;
  let exposure: number;
  let fogNear: number;
  let fogFar: number;

  if (hour >= 6 && hour < 9) {
    phase = 'morning';
    t = (hour - 6) / 3;
    sunIntensity = 1.7 + t * 0.72;
    hemiIntensity = 0.38 + t * 0.06;
    ambientIntensity = 0.2;
    exposure = 1.06 + t * 0.02;
    fogNear = 26 + t * 10;
    fogFar = 70 + t * 26;
  } else if (hour >= 9 && hour < 16) {
    phase = 'day';
    t = (hour - 9) / 7;
    sunIntensity = 2.42;
    hemiIntensity = 0.44;
    ambientIntensity = 0.2;
    exposure = 1.08;
    fogNear = 36;
    fogFar = 96;
  } else if (hour >= 16 && hour < 19) {
    phase = 'evening';
    t = (hour - 16) / 3;
    sunIntensity = 2.42 - t * 1.42;
    hemiIntensity = 0.44 - t * 0.22;
    ambientIntensity = 0.2 - t * 0.06;
    nightLampIntensity = t * 4.8;
    exposure = 1.08 + t * 0.06;
    fogNear = 36 - t * 6;
    fogFar = 96 - t * 14;
  } else if (hour >= 19 && hour < 21) {
    phase = 'dusk';
    t = (hour - 19) / 2;
    // Nilai akhir fase senja menyambung mulus ke fase malam (tanpa lompatan cahaya di 21.00).
    sunIntensity = 1.0 - t * 0.72;
    hemiIntensity = 0.22 + t * 0.12;
    ambientIntensity = 0.14 + t * 0.02;
    nightLampIntensity = 4.8 + t * 3.7;
    exposure = 1.14 + t * 0.12;
    fogNear = 30 - t * 4;
    fogFar = 82 - t * 6;
  } else {
    phase = 'night';
    t = 1;
    // Malam bulanan yang jelas: cukup terang untuk membaca jalan sampai ujung gapura
    // dari jauh, tapi lampu jalan & jendela hangat tetap mendominasi.
    sunIntensity = 0.28;
    hemiIntensity = 0.34;
    ambientIntensity = 0.16;
    nightLampIntensity = 8.5;
    exposure = 1.26;
    fogNear = 26;
    fogFar = 76;
  }

  const rainMix = isRaining ? 0.52 : 0;
  if (isRaining) {
    sunIntensity *= 0.68;
    hemiIntensity *= 0.9;
    ambientIntensity = Math.max(ambientIntensity, 0.22);
    nightLampIntensity = Math.max(nightLampIntensity, 4.2);
    exposure = Math.min(1.34, exposure + 0.06);
    fogNear *= 0.7;
    fogFar *= 0.68;
  } else if (isCloudy) {
    // Mendung menurunkan intensitas matahari tanpa menambah efek hujan.
    sunIntensity *= 0.78;
    hemiIntensity *= 0.96;
    fogNear *= 0.84;
    fogFar *= 0.82;
  }

  const cozyGlow = isRaining ? 0.48 : hour >= 17.0 || hour < 6.2 ? 0.58 : 0;
  const bulbGlow = isRaining || hour >= 17.5 || hour < 6.2 ? 1.22 : 0.35;

  const sunAngle = ((hour - 6) / 12) * Math.PI;
  const isLateNight = nightLampIntensity > 4.0;
  const sunColorHex = isLateNight ? 0x93c5fd : hour >= 16.5 && hour < 19.5 ? 0xffbd75 : 0xfff5e4;
  const ambientColorHex = isLateNight
    ? 0x3b5998
    : phase === 'evening'
      ? 0xffdfc2
      : phase === 'morning'
        ? 0xfff3e2
        : 0xf6f7fb;

  let zenithHex: number | null;
  let horizonHex: number | null;
  if (hour >= 9 && hour < 16 && !isRaining) {
    zenithHex = 0x3a8fd9;
    horizonHex = 0xffe9cf;
  } else if (hour >= 16 && hour < 19 && !isRaining) {
    zenithHex = 0x4b5c9e;
    horizonHex = 0xf9a466;
  } else if (hour >= 6 && hour < 9 && !isRaining) {
    zenithHex = 0x63a4de;
    horizonHex = 0xffe1b8;
  } else if (hour >= 19 || hour < 6) {
    zenithHex = 0x0b132b;
    horizonHex = 0x1f2e4f;
  } else {
    zenithHex = null;
    horizonHex = null;
  }

  return {
    phase,
    t,
    sunIntensity,
    hemiIntensity,
    ambientIntensity,
    nightLampIntensity,
    cozyGlow,
    bulbGlow,
    rainMix,
    sunAngle,
    sunColorHex,
    ambientColorHex,
    fillLightIntensity: isLateNight ? 0.05 : 0.18,
    haloOpacity: Math.min(0.62, (nightLampIntensity / 8.5) * 0.62),
    zenithHex,
    horizonHex,
    sunStrength: isRaining || hour >= 19 || hour < 6 ? 0.05 : 1.0,
    exposure,
    fogNear,
    fogFar,
  };
}
