// Keramaian jalan depan kos mengikuti jam in-game & cuaca: trotoar terasa ramai
// saat jam berangkat/pulang kerja dan lengang dini hari, dan warga lebih sedikit
// keluar saat hujan. Fungsi murni tanpa Three.js/DOM supaya bisa diuji tanpa
// WebGL dan dipakai tanpa alokasi objek baru di render loop.

export type StreetCrowdPhase = 'dawn' | 'morning_rush' | 'midday' | 'evening_rush' | 'evening' | 'late_night';

export interface StreetCrowdLevels {
  phase: StreetCrowdPhase;
  /** 0..1 keramaian trotoar (skala jumlah pejalan kaki yang aktif). */
  pedestrianDensity: number;
  /** 0..1 keramaian jalan (skala jumlah kendaraan yang aktif). */
  trafficDensity: number;
  /** Pengali kecepatan kendaraan: jalan lengang → laju lebih tinggi. */
  trafficSpeedMultiplier: number;
}

/** Saat hujan warga lebih memilih berteduh, jadi jalan lebih sepi. */
const RAIN_CROWD_SCALE = 0.55;

/** Minimal satu aktor tetap ada walau hujan deras di dini hari. */
export const STREET_MIN_ACTORS = 1;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * Isi `out` dengan tingkat keramaian jalan untuk jam in-game `hour` (0..24).
 * Memakai objek yang sudah ada agar bisa dipanggil tiap frame tanpa alokasi.
 */
export function computeStreetCrowdLevelsInto(
  out: StreetCrowdLevels,
  hour: number,
  isRaining = false
): StreetCrowdLevels {
  const h = Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : 12;
  let phase: StreetCrowdPhase;
  let pedestrianDensity: number;
  let trafficDensity: number;
  let trafficSpeedMultiplier: number;

  if (h >= 5.3 && h < 7.0) {
    // Subuh: beberapa warga berangkat kerja, jalan masih lengang.
    phase = 'dawn';
    pedestrianDensity = 0.4;
    trafficDensity = 0.45;
    trafficSpeedMultiplier = 1.12;
  } else if (h >= 7.0 && h < 9.0) {
    phase = 'morning_rush';
    pedestrianDensity = 1.0;
    trafficDensity = 1.0;
    trafficSpeedMultiplier = 0.9;
  } else if (h >= 9.0 && h < 16.0) {
    phase = 'midday';
    pedestrianDensity = 0.75;
    trafficDensity = 0.8;
    trafficSpeedMultiplier = 1.0;
  } else if (h >= 16.0 && h < 19.0) {
    phase = 'evening_rush';
    pedestrianDensity = 1.0;
    trafficDensity = 1.0;
    trafficSpeedMultiplier = 0.9;
  } else if (h >= 19.0 && h < 22.0) {
    phase = 'evening';
    pedestrianDensity = 0.6;
    trafficDensity = 0.6;
    trafficSpeedMultiplier = 1.04;
  } else {
    // Dini hari: jalan nyaris kosong, kendaraan yang lewat melaju lebih kencang.
    phase = 'late_night';
    pedestrianDensity = 0.25;
    trafficDensity = 0.3;
    trafficSpeedMultiplier = 1.16;
  }

  if (isRaining) {
    pedestrianDensity *= RAIN_CROWD_SCALE;
    trafficDensity *= RAIN_CROWD_SCALE;
  }

  out.phase = phase;
  out.pedestrianDensity = clamp01(pedestrianDensity);
  out.trafficDensity = clamp01(trafficDensity);
  out.trafficSpeedMultiplier = trafficSpeedMultiplier;
  return out;
}

/** Versi praktis untuk pembacaan sekali jalan (tes & UI): mengembalikan objek baru. */
export function computeStreetCrowdLevels(hour: number, isRaining = false): StreetCrowdLevels {
  return computeStreetCrowdLevelsInto(
    { phase: 'midday', pedestrianDensity: 1, trafficDensity: 1, trafficSpeedMultiplier: 1 },
    hour,
    isRaining
  );
}

/** Kecepatan (1/detik) perpindahan halus kepadatan saat jam atau cuaca berubah. */
export const STREET_CROWD_BLEND_RATE = 0.8;

function approachValue(current: number, target: number, safeDt: number): number {
  const from = Number.isFinite(current) ? current : target;
  const next = from + (target - from) * (1 - Math.exp(-STREET_CROWD_BLEND_RATE * safeDt));
  return Math.abs(target - next) < 0.002 ? target : next;
}

/**
 * Geser kepadatan `current` mendekati `target` dengan halus (tanpa lompatan saat jam
 * atau cuaca berubah). Zero-allocation, aman untuk dt/NaN, dan `phase` langsung mengikuti.
 */
export function approachStreetCrowdLevelsInto(
  current: StreetCrowdLevels,
  target: StreetCrowdLevels,
  dt: number
): void {
  current.phase = target.phase;
  if (!Number.isFinite(dt) || dt <= 0) return;
  const safeDt = Math.min(dt, 0.25);
  current.pedestrianDensity = clamp01(approachValue(current.pedestrianDensity, target.pedestrianDensity, safeDt));
  current.trafficDensity = clamp01(approachValue(current.trafficDensity, target.trafficDensity, safeDt));
  current.trafficSpeedMultiplier = approachValue(
    current.trafficSpeedMultiplier,
    target.trafficSpeedMultiplier,
    safeDt
  );
}

/**
 * Jumlah aktor yang aktif dari `total` slot untuk keramaian 0..1.
 * Selalu menyisakan `STREET_MIN_ACTORS` supaya jalan tidak pernah benar-benar mati,
 * lalu dibatasi `maxActive` (mis. batas NPC preset grafis Hemat) bila diisi.
 */
export function activeActorCount(
  total: number,
  density: number,
  maxActive = Number.POSITIVE_INFINITY
): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const minimum = Math.min(STREET_MIN_ACTORS, total);
  // Nilai keramaian yang tidak valid dianggap "semua aktif" agar tidak ada aktor yang hilang.
  const safeDensity = Number.isFinite(density) ? clamp01(density) : 1;
  const wanted = Math.max(minimum, Math.min(total, Math.round(total * safeDensity)));
  if (!Number.isFinite(maxActive)) return wanted;
  const cap = Math.max(0, Math.min(total, Math.floor(maxActive)));
  return Math.min(wanted, cap);
}
