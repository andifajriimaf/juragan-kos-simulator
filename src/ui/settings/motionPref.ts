// Preferensi "Kurangi Animasi" untuk UI (transisi & animasi menu/HUD/modal).
// Default: ikut setelan OS (prefers-reduced-motion). Pemain bisa memaksa
// "Kurangi" tanpa mengubah setelan HP. Bebas DOM agar bisa diuji.

export const MOTION_PREF_KEY = 'juragan_kos_reduce_motion_v1';

export type MotionPreference = 'auto' | 'reduce';

export function isMotionPreference(value: unknown): value is MotionPreference {
  return value === 'auto' || value === 'reduce';
}

export function getMotionPreference(storage?: Pick<Storage, 'getItem'>): MotionPreference {
  try {
    const raw = storage?.getItem(MOTION_PREF_KEY);
    if (isMotionPreference(raw)) return raw;
  } catch {
    // storage diblokir (mode privat iOS) — pakai setelan OS
  }
  return 'auto';
}

export function setMotionPreference(
  pref: MotionPreference,
  storage?: Pick<Storage, 'setItem'>
): void {
  try {
    storage?.setItem(MOTION_PREF_KEY, pref);
  } catch {
    // abaikan
  }
}

/** "Kurangi" dipakai kalau pemain memilihnya, atau saat OS meminta. */
export function resolveReducedMotion(pref: MotionPreference, osPrefersReduced: boolean): boolean {
  return pref === 'reduce' || osPrefersReduced;
}

/**
 * Terapkan ke <body>: `reduce-motion` mematikan transisi/animasi CSS
 * (aturan di style.css). `auto` mengembalikan kontrol ke setelan OS.
 */
export function applyReducedMotionToBody(
  reduced: boolean,
  target?: Pick<DOMTokenList, 'remove' | 'add'>
): void {
  if (!target) return;
  if (reduced) target.add('reduce-motion');
  else target.remove('reduce-motion');
}

/** Cek langsung preferensi kurang-animasi (body, OS, & setelan) untuk UI maupun FX 3D. */
export function isReducedMotionActive(storage?: Pick<Storage, 'getItem'>): boolean {
  const bodyReduced =
    typeof document !== 'undefined' && Boolean(document.body?.classList.contains('reduce-motion'));
  const osReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Tanpa argumen (dipanggil efek 3D), baca preferensi tersimpan langsung agar tidak
  // bergantung pada class body yang mungkin belum terpasang.
  const store =
    storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  return bodyReduced || resolveReducedMotion(getMotionPreference(store), osReduced);
}
