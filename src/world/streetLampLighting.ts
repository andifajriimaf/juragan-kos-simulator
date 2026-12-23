// Helper pure pencahayaan lampu jalan depan kos (tanpa DOM/Three.js).

/** Pengali nightLampIntensity untuk PointLight lampu jalan (sama seperti lampu teras). */
export const STREET_LAMP_INTENSITY_FACTOR = 1.4;
/** Opasitas maksimum piringan pendar tanah saat malam penuh. */
export const STREET_LAMP_GLOW_MAX_OPACITY = 0.2;

/** nightLampIntensity malam penuh (lihat computeLighting di lighting.ts). */
const FULL_NIGHT_LAMP_INTENSITY = 8.5;
/** Di bawah nilai ini lampu jalan dianggap mati (siang cerah). */
const LAMP_ON_THRESHOLD = 0.02;

/**
 * Intensitas PointLight lampu jalan: 0 saat siang cerah, naik halus saat senja,
 * hujan siang, & malam penuh. Murni, tanpa alokasi.
 */
export function streetLampPointIntensity(nightLampIntensity: number): number {
  const n = Number.isFinite(nightLampIntensity) ? Math.max(0, nightLampIntensity) : 0;
  return n > LAMP_ON_THRESHOLD ? n * STREET_LAMP_INTENSITY_FACTOR : 0;
}

/**
 * Opasitas piringan pendar tanah di bawah lampu jalan: 0 saat siang cerah,
 * 0.2 saat malam penuh, ikut redup saat senja/hujan. Murni, tanpa alokasi.
 */
export function streetLampGlowOpacity(nightLampIntensity: number): number {
  const n = Number.isFinite(nightLampIntensity) ? Math.max(0, nightLampIntensity) : 0;
  if (n <= LAMP_ON_THRESHOLD) return 0;
  return Math.min(1, n / FULL_NIGHT_LAMP_INTENSITY) * STREET_LAMP_GLOW_MAX_OPACITY;
}
