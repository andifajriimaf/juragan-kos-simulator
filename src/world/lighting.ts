// Perhitungan pencahayaan & langit siang-malam sebagai fungsi murni.
// Dipisah dari KosWorld supaya bisa diuji tanpa WebGL dan gampang diatur.

export type SkyPhase = 'morning' | 'day' | 'evening' | 'dusk' | 'night';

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
}

/**
 * Pencahayaan untuk satu jam in-game (0..24) dengan opsi hujan.
 * Nilai dikembalikan apa adanya; pemanggil yang menerapkan ke THREE.
 */
export function computeLighting(hour: number, isRaining = false): LightingState {
  let phase: SkyPhase;
  let t: number;
  let sunIntensity: number;
  let hemiIntensity: number;
  let ambientIntensity: number;
  let nightLampIntensity = 0;

  if (hour >= 6 && hour < 9) {
    phase = 'morning';
    t = (hour - 6) / 3;
    sunIntensity = 1.55 + t * 0.5;
    hemiIntensity = 0.74 + t * 0.14;
    ambientIntensity = 0.42;
  } else if (hour >= 9 && hour < 16) {
    phase = 'day';
    t = (hour - 9) / 7;
    sunIntensity = 2.05;
    hemiIntensity = 0.88;
    ambientIntensity = 0.42;
  } else if (hour >= 16 && hour < 19) {
    phase = 'evening';
    t = (hour - 16) / 3;
    sunIntensity = 2.05 - t * 1.1;
    hemiIntensity = 0.88 - t * 0.42;
    ambientIntensity = 0.38 - t * 0.14;
    nightLampIntensity = t * 4.8;
  } else if (hour >= 19 && hour < 21) {
    phase = 'dusk';
    t = (hour - 19) / 2;
    sunIntensity = 0.95 - t * 0.73;
    hemiIntensity = 0.46 - t * 0.24;
    ambientIntensity = 0.24 - t * 0.1;
    nightLampIntensity = 4.8 + t * 3.7;
  } else {
    phase = 'night';
    t = 1;
    sunIntensity = 0.22;
    hemiIntensity = 0.24;
    ambientIntensity = 0.16;
    nightLampIntensity = 8.5;
  }

  const rainMix = isRaining ? 0.52 : 0;
  if (isRaining) {
    sunIntensity *= 0.68;
    hemiIntensity *= 0.9;
    ambientIntensity = Math.max(ambientIntensity, 0.22);
    nightLampIntensity = Math.max(nightLampIntensity, 4.2);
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
    fillLightIntensity: isLateNight ? 0.1 : 0.42,
    haloOpacity: Math.min(0.62, (nightLampIntensity / 8.5) * 0.62),
    zenithHex,
    horizonHex,
    sunStrength: isRaining || hour >= 19 || hour < 6 ? 0.05 : 1.0,
  };
}
