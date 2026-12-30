// Kurva animasi lempar joran ala Harvest Moon (murni, bebas DOM & Three.js, nol alokasi).
// Dipakai bersama oleh pose karakter (riggedNpc), animator joran 3D (fishingActionAnimator),
// dan timing overlay modal supaya ancang-ancang -> pecut -> pelampung mendarat selalu sinkron.

export const FISHING_CAST_DURATION_SEC = 0.9;
export const FISHING_CAST_DURATION_MS = Math.round(FISHING_CAST_DURATION_SEC * 1000);
/** Porsi waktu 0..1 saat tali & pelampung dilepas dari ujung joran. */
export const FISHING_CAST_RELEASE_P = 0.46;
/** Porsi waktu 0..1 saat pelampung menyentuh permukaan air. */
export const FISHING_CAST_LAND_P = 0.9;

// Fase gerakan: angkat joran ke belakang (ancang-ancang), pecut ke depan, lalu redam ke pose menunggu.
const CAST_RAISE_END_P = 0.34;
const CAST_SWING_END_P = 0.56;

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smooth01(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** 0..1: seberapa tinggi joran diangkat ke belakang saat ancang-ancang (turun lagi saat pecut). */
export function fishingCastRaise(p: number): number {
  const t = clamp01(p);
  if (t <= CAST_RAISE_END_P) return smooth01(t / CAST_RAISE_END_P);
  if (t <= CAST_SWING_END_P) {
    return 1 - smooth01((t - CAST_RAISE_END_P) / (CAST_SWING_END_P - CAST_RAISE_END_P));
  }
  return 0;
}

/** 0..1: posisi pecut ke depan (0 = belum dilempar, 1 = terulur penuh, lalu redam kembali). */
export function fishingCastSwing(p: number): number {
  const t = clamp01(p);
  if (t <= CAST_RAISE_END_P) return 0;
  if (t <= CAST_SWING_END_P) {
    return smooth01((t - CAST_RAISE_END_P) / (CAST_SWING_END_P - CAST_RAISE_END_P));
  }
  return 1 - smooth01((t - CAST_SWING_END_P) / (1 - CAST_SWING_END_P));
}

/** Pitch batang joran (rad, relatif tegak): positif = condong ke belakang, negatif = ke danau. */
export function fishingCastRodPitch(p: number): number {
  const t = clamp01(p);
  if (t <= CAST_RAISE_END_P) return lerp(-0.82, 0.65, smooth01(t / CAST_RAISE_END_P));
  if (t <= CAST_SWING_END_P) {
    return lerp(0.65, -1.3, smooth01((t - CAST_RAISE_END_P) / (CAST_SWING_END_P - CAST_RAISE_END_P)));
  }
  const settle = clamp01((t - CAST_SWING_END_P) / (1 - CAST_SWING_END_P));
  return lerp(-1.3, -0.92, smooth01(settle)) + Math.sin(settle * Math.PI * 2) * 0.03 * (1 - settle);
}

/** Kelengkungan ujung joran: tertinggal saat ancang-ancang lalu mencambuk saat dilepas. */
export function fishingCastRodBend(p: number): number {
  const t = clamp01(p);
  if (t <= CAST_RAISE_END_P) return lerp(-0.05, 0.22, smooth01(t / CAST_RAISE_END_P));
  if (t < FISHING_CAST_RELEASE_P) {
    return lerp(0.22, -0.26, smooth01((t - CAST_RAISE_END_P) / (FISHING_CAST_RELEASE_P - CAST_RAISE_END_P)));
  }
  const settle = clamp01((t - FISHING_CAST_RELEASE_P) / (1 - FISHING_CAST_RELEASE_P));
  return lerp(-0.26, 0.08, smooth01(settle)) + Math.sin(settle * Math.PI * 3) * 0.07 * (1 - settle);
}

/** Satu ketukan mengangkat tangan dan joran bersamaan, lalu mereda saat tali digulung. */
export function fishingReelPull(seconds: number): number {
  const t = clamp01(seconds / 0.36);
  return smooth01(t / 0.25) * (1 - smooth01((t - 0.25) / 0.75));
}

/** Sentakan pertama saat ikan menyambar, diikuti tarikan kecil selama menunggu pemain. */
export function fishingBiteTug(seconds: number): number {
  const t = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  return lerp(fishingReelPull(t), 0.28 + 0.18 * Math.sin(t * 9), smooth01((t - 0.09) / 0.27));
}

/** Angkat cepat, lalu tahan joran saat hasil tangkapan berayun. */
export function fishingCatchLift(seconds: number): number {
  return smooth01(seconds / 0.5);
}
