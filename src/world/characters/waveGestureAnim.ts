// Kurva animasi lambai tangan (murni, bebas DOM & Three.js, nol alokasi).
// Dipakai pose karakter riggedNpc: lengan atas terangkat ke samping, siku menekuk,
// telapak terbuka ke depan, lalu lengan bawah diayun halus kiri-kanan.

/** Porsi waktu 0..1 saat lengan selesai terangkat ke posisi lambai. */
export const WAVE_RAISE_END_P = 0.22;
/** Porsi waktu 0..1 saat lengan mulai diturunkan kembali. */
export const WAVE_LOWER_START_P = 0.76;

/** Arah lengan atas kanan (ruang lokal karakter) saat melambai: ke samping, sedikit ke depan. */
export const WAVE_UPPER_ARM_DIR_X = -0.72;
export const WAVE_UPPER_ARM_DIR_Y = -0.16;
export const WAVE_UPPER_ARM_DIR_Z = 0.42;
/** Arah lengan bawah saat tangan tegak di samping bahu, telapak menghadap depan. */
export const WAVE_FOREARM_DIR_X = -0.08;
export const WAVE_FOREARM_DIR_Y = 0.94;
export const WAVE_FOREARM_DIR_Z = 0.2;
/** Amplitudo ayunan lengan bawah kiri-kanan. */
export const WAVE_SWAY_AMPLITUDE_X = 0.3;
/** Lengan atas ikut bergoyang tipis mengikuti ayunan agar bahu terasa hidup. */
export const WAVE_SHOULDER_FOLLOW_X = 0.04;
/** Kecepatan ayunan (rad/detik): ~1.75 Hz, ritme lambaian santai. */
export const WAVE_SWAY_RAD_PER_SEC = 11;

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smooth01(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

/** 0..1 bobot angkat-turun lengan: naik mulus di awal, tahan saat melambai, turun mulus di akhir. */
export function waveRaiseWeight(p: number): number {
  const t = clamp01(p);
  const rise = smooth01(t / WAVE_RAISE_END_P);
  const fall = smooth01((t - WAVE_LOWER_START_P) / (1 - WAVE_LOWER_START_P));
  return rise * (1 - fall);
}

/** -1..1 ayunan lengan bawah kiri-kanan berdasarkan waktu sejak gestur dimulai (detik). */
export function waveSway(elapsedSec: number): number {
  if (!Number.isFinite(elapsedSec)) return 0;
  return Math.sin(elapsedSec * WAVE_SWAY_RAD_PER_SEC);
}
