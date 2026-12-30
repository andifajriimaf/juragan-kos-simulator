// Keramaian jalan depan kos mengikuti jam in-game & cuaca: trotoar terasa ramai
// saat jam berangkat/pulang kerja dan makin lengang seiring malam makin larut,
// dan warga lebih sedikit keluar saat hujan. Fungsi murni tanpa Three.js/DOM supaya
// bisa diuji tanpa WebGL dan dipakai tanpa alokasi objek baru di render loop.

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

/** Saat trotoar aktif, sisakan satu warga meski hujan. */
export const STREET_MIN_ACTORS = 1;

// Malam makin larut = makin sepi: keramaian menyusut bertahap sejak sore sampai
// tengah malam, lalu tetap lengang sampai subuh (bukan datar sepanjang malam).
const TRAFFIC_TAPER_HOUR = 16;
const EVENING_START_HOUR = 19;
const LATE_NIGHT_START_HOUR = 22;
const MIDNIGHT_HOUR = 24;
const FIRST_WALK_HOUR = 5.5;
const LAST_WALK_HOUR = 18;
const EVENING_TRAFFIC_START = 0.55;
const EVENING_TRAFFIC_END = 0.15;
const EVENING_SPEED_START = 1.04;
const EVENING_SPEED_END = 1.1;
const LATE_NIGHT_TRAFFIC_MIN = 0.04;
const LATE_NIGHT_SPEED_MAX = 1.2;

/** Beri waktu satu jam untuk mencapai ujung jalur sebelum trotoar kosong. */
export function isPedestrianNight(hour: number): boolean {
  return hour >= EVENING_START_HOUR || hour < FIRST_WALK_HOUR;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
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
    pedestrianDensity = h < FIRST_WALK_HOUR ? 0 : 0.25;
    trafficDensity = 0.45;
    trafficSpeedMultiplier = 1.12;
  } else if (h >= 7.0 && h < 9.0) {
    phase = 'morning_rush';
    pedestrianDensity = 0.75;
    trafficDensity = 1.0;
    trafficSpeedMultiplier = 0.9;
  } else if (h >= 9.0 && h < TRAFFIC_TAPER_HOUR) {
    phase = 'midday';
    pedestrianDensity = 0.5;
    trafficDensity = 0.8;
    trafficSpeedMultiplier = 1.0;
  } else if (h >= TRAFFIC_TAPER_HOUR && h < EVENING_START_HOUR) {
    phase = 'evening_rush';
    pedestrianDensity = h < LAST_WALK_HOUR ? 0.25 : 0;
    const t = (h - TRAFFIC_TAPER_HOUR) / (EVENING_START_HOUR - TRAFFIC_TAPER_HOUR);
    trafficDensity = lerp(1, EVENING_TRAFFIC_START, t);
    trafficSpeedMultiplier = 0.9;
  } else if (h >= EVENING_START_HOUR && h < LATE_NIGHT_START_HOUR) {
    // Malam: trotoar kosong, kendaraan masih berkurang bertahap.
    const t = (h - EVENING_START_HOUR) / (LATE_NIGHT_START_HOUR - EVENING_START_HOUR);
    phase = 'evening';
    pedestrianDensity = 0;
    trafficDensity = lerp(EVENING_TRAFFIC_START, EVENING_TRAFFIC_END, t);
    trafficSpeedMultiplier = lerp(EVENING_SPEED_START, EVENING_SPEED_END, t);
  } else {
    // Dini hari: jalan hampir kosong, kendaraan yang lewat melaju lebih kencang.
    // Kepadatan terus menyusut sampai tengah malam lalu bertahan lengang sampai subuh.
    const nightSpan = MIDNIGHT_HOUR - LATE_NIGHT_START_HOUR;
    const t = h >= LATE_NIGHT_START_HOUR ? Math.min(1, (h - LATE_NIGHT_START_HOUR) / nightSpan) : 1;
    phase = 'late_night';
    pedestrianDensity = 0;
    trafficDensity = lerp(EVENING_TRAFFIC_END, LATE_NIGHT_TRAFFIC_MIN, t);
    trafficSpeedMultiplier = lerp(EVENING_SPEED_END, LATE_NIGHT_SPEED_MAX, t);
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
  // Hentikan kemunculan baru tepat waktu. Warga yang sudah berjalan tetap bisa pulang.
  current.pedestrianDensity = target.pedestrianDensity === 0
    ? 0
    : clamp01(approachValue(current.pedestrianDensity, target.pedestrianDensity, safeDt));
  current.trafficDensity = clamp01(approachValue(current.trafficDensity, target.trafficDensity, safeDt));
  current.trafficSpeedMultiplier = approachValue(
    current.trafficSpeedMultiplier,
    target.trafficSpeedMultiplier,
    safeDt
  );
}

/**
 * Jumlah aktor yang aktif dari `total` slot untuk keramaian 0..1.
 * Batas bawah bawaan hanya berlaku selama jadwal aktif. Batas preset tetap diutamakan.
 */
export function activeActorCount(
  total: number,
  density: number,
  maxActive = Number.POSITIVE_INFINITY,
  minActive = density > 0 ? STREET_MIN_ACTORS : 0
): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const safeMin = Number.isFinite(minActive) ? Math.max(0, Math.floor(minActive)) : STREET_MIN_ACTORS;
  const minimum = Math.min(safeMin, total);
  // Nilai keramaian yang tidak valid dianggap "semua aktif" agar tidak ada aktor yang hilang.
  const safeDensity = Number.isFinite(density) ? clamp01(density) : 1;
  const wanted = Math.max(minimum, Math.min(total, Math.round(total * safeDensity)));
  if (!Number.isFinite(maxActive)) return wanted;
  const cap = Math.max(0, Math.min(total, Math.floor(maxActive)));
  return Math.min(wanted, cap);
}
