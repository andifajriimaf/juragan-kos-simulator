// Rumput liar halaman tumbuh lagi secara alami: setelah dicabut, satu rumpun
// baru muncul lagi setelah beberapa hari (tidak setiap hari), memakai hari
// in-game yang sudah ada. Murni tanpa DOM/Three.js supaya mudah diuji.

/** Jeda paling cepat & paling lambat (hari in-game) sampai rumput tumbuh lagi. */
export const WEED_REGROW_MIN_DAYS = 4;
export const WEED_REGROW_MAX_DAYS = 9;

/** Peluang satu rumpun yang dicabut benar-benar tumbuh lagi (sisanya tetap bersih). */
export const WEED_REGROW_CHANCE = 0.6;

/** Bagian state yang dipakai penjadwal rumput liar. */
export interface WeedRegrowState {
  day: number;
  pulledWeedIds?: string[];
  weedRegrowAt?: Record<string, number>;
}

/**
 * Hari in-game saat rumpun yang baru dicabut akan tumbuh lagi; `null` berarti
 * rumpun itu tidak tumbuh lagi (halaman makin rapi seiring waktu).
 */
export function scheduleWeedRegrow(day: number, random: () => number = Math.random): number | null {
  if (random() > WEED_REGROW_CHANCE) return null;
  const span = WEED_REGROW_MAX_DAYS - WEED_REGROW_MIN_DAYS + 1;
  return day + WEED_REGROW_MIN_DAYS + Math.floor(random() * span);
}

/** Catat satu rumpun yang dicabut beserta jadwal tumbuhnya lagi. */
export function markWeedPulled(st: WeedRegrowState, weedId: string, random: () => number = Math.random): void {
  (st.pulledWeedIds ??= []).push(weedId);
  const regrowAt = scheduleWeedRegrow(st.day, random);
  st.weedRegrowAt ??= {};
  if (regrowAt === null) delete st.weedRegrowAt[weedId];
  else st.weedRegrowAt[weedId] = regrowAt;
}

/**
 * Munculkan lagi rumpun yang jadwalnya sudah lewat. Dipanggil sekali saat ganti
 * hari; mengembalikan daftar id yang tumbuh lagi supaya pemanggil bisa memberi
 * kabar ke pemain.
 */
export function growBackWeeds(st: WeedRegrowState): string[] {
  const schedule = st.weedRegrowAt;
  if (!schedule || !st.pulledWeedIds) return [];
  const grown: string[] = [];
  for (const weedId of Object.keys(schedule)) {
    if (schedule[weedId] > st.day) continue;
    const idx = st.pulledWeedIds.indexOf(weedId);
    if (idx >= 0) st.pulledWeedIds.splice(idx, 1);
    grown.push(weedId);
  }
  for (const weedId of grown) delete schedule[weedId];
  return grown;
}

/** Sisa hari sampai satu rumpun tumbuh lagi (untuk petunjuk/uji); null bila tidak dijadwalkan. */
export function daysUntilWeedRegrow(st: WeedRegrowState, weedId: string): number | null {
  const at = st.weedRegrowAt?.[weedId];
  if (at === undefined) return null;
  return Math.max(0, at - st.day);
}
