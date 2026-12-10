// Randomness yang bisa diulang: `?seed=123` membuat semua `Math.random()` deterministik,
// supaya bug "penghuni tiba-tiba keluar" / "hujan terus" bisa direproduksi persis.
// Tanpa `?seed=`, game tetap memakai `Math.random` asli seperti biasa.

export type RandomSource = () => number;

/** mulberry32 — PRNG kecil, deterministik, hasil 0..1. */
export function createSeededRandom(seed: number): RandomSource {
  let a = Math.trunc(seed) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ambil `seed` dari query string; null kalau tidak ada atau bukan angka. */
export function getSeedFromQuery(search: string): number | null {
  const raw = new URLSearchParams(search).get('seed');
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

/** Ganti `target.random` (default `Math.random`) dengan PRNG ber-seed; mengembalikan seed yang dipakai. */
export function installSeededRandom(seed: number, target: { random(): number } = Math): number {
  target.random = createSeededRandom(seed);
  return seed;
}

/** Terapkan `?seed=` kalau ada; kalau tidak, tidak ada yang berubah. */
export function installSeededRandomFromQuery(search: string, target: { random(): number } = Math): number | null {
  const seed = getSeedFromQuery(search);
  if (seed === null) return null;
  return installSeededRandom(seed, target);
}
