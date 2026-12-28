import type { SkyPhase } from './lighting.ts';

/**
 * Palet pencahayaan sekunder (Hemisphere sky/ground, fill light, ground bounce PMREM,
 * & intensitas pantulan lingkungan) berdasarkan jam in-game dan cuaca.
 * Dipisahkan sebagai fungsi murni supaya mudah diuji tanpa WebGL dan nol alokasi Three.js.
 */
export interface AtmosphereColors {
  /** Warna langit untuk HemisphereLight (atas). */
  hemiSkyHex: number;
  /** Warna pantulan tanah untuk HemisphereLight (bawah) & PMREM ground dome. */
  hemiGroundHex: number;
  /** Warna fill light lembut dari sisi berlawanan matahari. */
  fillColorHex: number;
  /** Intensitas pantulan lingkungan (scene.environmentIntensity). */
  envIntensity: number;
  /** Kekuatan pendar hangat lampu teras/jendela di horizon PMREM (0 saat siang, naik saat senja/malam). */
  warmBounceStrength: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerpHex(a: number, b: number, t: number): number {
  const k = clamp01(t);
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const bl = Math.round(ab + (bb - ab) * k);
  return (r << 16) | (g << 8) | bl;
}

const HEMI_SKY_MORNING = 0xffe4c4;
const HEMI_SKY_DAY = 0xd2ebff;
const HEMI_SKY_EVENING = 0xffc694;
const HEMI_SKY_DUSK = 0x5c72a8;
const HEMI_SKY_NIGHT = 0x2a4072;
const HEMI_SKY_RAIN = 0x8d9fb2;
const HEMI_SKY_MIST = 0xe8eff6;
const HEMI_SKY_CLOUDY = 0xd6e8f8;

const HEMI_GROUND_MORNING = 0x94806c;
const HEMI_GROUND_DAY = 0xa08870;
const HEMI_GROUND_EVENING = 0xa8744c;
const HEMI_GROUND_DUSK = 0x454a5e;
const HEMI_GROUND_NIGHT = 0x1f2b42;
const HEMI_GROUND_RAIN = 0x4c5764;
const HEMI_GROUND_CLOUDY = 0x9aaec2;

const FILL_MORNING = 0xd8e2ee;
const FILL_DAY = 0xa8c8ea;
const FILL_EVENING = 0xf4b67e;
const FILL_DUSK = 0x627ba8;
const FILL_NIGHT = 0x4a6ca4;
const FILL_RAIN = 0x8a9cae;
const FILL_SNOW = 0xc6dcf2;

/**
 * Hitung warna HemisphereLight, FillLight, dan intensitas PMREM secara mulus
 * mengikuti fase hari, kekuatan matahari, hujan, kabut pagi, dan salju.
 */
export function computeAtmosphereColors(
  phase: SkyPhase,
  phaseT: number,
  sunIntensity: number,
  isRaining = false,
  mist = 0,
  isCloudy = false
): AtmosphereColors {
  const safeT = Number.isFinite(phaseT) ? phaseT : 0;
  const safeSun = Number.isFinite(sunIntensity) ? sunIntensity : 0;
  const t = clamp01(safeT);
  let hemiSkyHex: number;
  let hemiGroundHex: number;
  let fillColorHex: number;
  let warmBounceStrength: number;

  if (phase === 'morning') {
    hemiSkyHex = lerpHex(HEMI_SKY_MORNING, HEMI_SKY_DAY, t);
    hemiGroundHex = lerpHex(HEMI_GROUND_MORNING, HEMI_GROUND_DAY, t);
    fillColorHex = lerpHex(FILL_MORNING, FILL_DAY, t);
    warmBounceStrength = (1 - t) * 0.25;
  } else if (phase === 'day') {
    hemiSkyHex = HEMI_SKY_DAY;
    hemiGroundHex = HEMI_GROUND_DAY;
    fillColorHex = FILL_DAY;
    warmBounceStrength = 0;
  } else if (phase === 'evening') {
    hemiSkyHex = lerpHex(HEMI_SKY_DAY, HEMI_SKY_EVENING, t);
    hemiGroundHex = lerpHex(HEMI_GROUND_DAY, HEMI_GROUND_EVENING, t);
    fillColorHex = lerpHex(FILL_DAY, FILL_EVENING, t);
    warmBounceStrength = t * 0.55;
  } else if (phase === 'dusk') {
    hemiSkyHex = lerpHex(HEMI_SKY_EVENING, HEMI_SKY_DUSK, t);
    hemiGroundHex = lerpHex(HEMI_GROUND_EVENING, HEMI_GROUND_DUSK, t);
    fillColorHex = lerpHex(FILL_EVENING, FILL_DUSK, t);
    warmBounceStrength = 0.55 + t * 0.3;
  } else {
    hemiSkyHex = HEMI_SKY_NIGHT;
    hemiGroundHex = HEMI_GROUND_NIGHT;
    fillColorHex = FILL_NIGHT;
    warmBounceStrength = 0.85;
  }

  if (isRaining) {
    hemiSkyHex = lerpHex(hemiSkyHex, HEMI_SKY_RAIN, 0.58);
    hemiGroundHex = lerpHex(hemiGroundHex, HEMI_GROUND_RAIN, 0.52);
    fillColorHex = lerpHex(fillColorHex, FILL_RAIN, 0.55);
    warmBounceStrength = Math.max(warmBounceStrength, 0.35);
  } else if (isCloudy) {
    const cloudSkyMix = phase === 'night' ? 0.24 : 0.42;
    const cloudGroundMix = phase === 'night' ? 0.22 : 0.46;
    hemiSkyHex = lerpHex(hemiSkyHex, HEMI_SKY_CLOUDY, cloudSkyMix);
    hemiGroundHex = lerpHex(hemiGroundHex, HEMI_GROUND_CLOUDY, cloudGroundMix);
    fillColorHex = lerpHex(fillColorHex, FILL_SNOW, phase === 'night' ? 0.28 : 0.45);
  }

  const m = clamp01(Number.isFinite(mist) ? mist : 0);
  if (m > 0 && !isRaining) {
    hemiSkyHex = lerpHex(hemiSkyHex, HEMI_SKY_MIST, m * 0.35);
  }

  // Pantulan lingkungan: cerah alami saat siang, hangat saat golden hour, lembut di malam,
  // dan sedikit diangkat saat hujan/salju supaya permukaan basah & salju memantulkan langit.
  let envIntensity = Math.min(0.64, 0.11 + Math.max(0, safeSun) * 0.22);
  if (phase === 'evening') {
    envIntensity = Math.max(envIntensity, 0.42);
  }
  if (isRaining) {
    envIntensity = Math.min(0.56, envIntensity + 0.08);
  } else if (isCloudy) {
    envIntensity = Math.min(0.64, envIntensity + 0.05);
  }

  return {
    hemiSkyHex,
    hemiGroundHex,
    fillColorHex,
    envIntensity,
    warmBounceStrength,
  };
}
