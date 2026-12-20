// Suasana hidup halaman sore (Taman/Kolam Mewah) & interaksi hangat penghuni
// dengan kucing/anjing peliharaan kos:
// - Bonus kepuasan harian (+1..+3) dari kenyamanan taman/kolam & hewan peliharaan
// - Peluang review positif CariKos dari penghuni yang betah
// - Teks reaksi hangat & bonus kepuasan saat penghuni berpapasan dengan peliharaan di halaman

import type { GameState } from '../../types.ts';
import { applySatisfactionChange } from './tenantRules.ts';

export interface YardPetHarmonySummary {
  readonly satisfactionBonus: number;
  readonly hasLuxuryYard: boolean;
  readonly hasPets: boolean;
  readonly highlights: readonly string[];
}

export interface YardPetHarmonyDailyResult {
  readonly satisfactionBonus: number;
  readonly tenantsBoosted: number;
  readonly reviewPosted: boolean;
  readonly reviewAuthor?: string;
  readonly reviewText?: string;
}

/** Bersihkan nama peliharaan agar bebas tag/karakter HTML saat dirender di ringkasan/review. */
function sanitizePetLabel(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? '').replace(/[<>&"']/g, '').trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

/** Hitung bonus kepuasan harian dari Taman Mewah, Kolam Mewah, & peliharaan kos (maks +3). */
export function computeDailyYardPetHarmonyBonus(
  state: Pick<GameState, 'upgrades' | 'hasPetCat' | 'hasPetDog' | 'petCatName' | 'petDogName'>
): YardPetHarmonySummary {
  let bonus = 0;
  const highlights: string[] = [];
  const hasTaman = Boolean(state.upgrades?.taman_mewah);
  const hasKolam = Boolean(state.upgrades?.kolam_mewah);
  const hasCat = Boolean(state.hasPetCat || state.petCatName);
  const hasDog = Boolean(state.hasPetDog || state.petDogName);

  if (hasTaman) {
    bonus += 1;
    highlights.push('Taman Mewah');
  }
  if (hasKolam) {
    bonus += 1;
    highlights.push('Kolam Koi');
  }
  if (hasCat) {
    bonus += 1;
    highlights.push(sanitizePetLabel(state.petCatName, 'Kucing Kos'));
  }
  if (hasDog) {
    bonus += 1;
    highlights.push(sanitizePetLabel(state.petDogName, 'Anjing Kos'));
  }

  return {
    satisfactionBonus: Math.min(3, bonus),
    hasLuxuryYard: hasTaman || hasKolam,
    hasPets: hasCat || hasDog,
    highlights,
  };
}

/** Susun teks review positif CariKos tentang halaman/taman/kolam atau peliharaan kos. */
export function buildYardPetPositiveReview(
  state: Pick<GameState, 'upgrades' | 'hasPetCat' | 'hasPetDog' | 'petCatName' | 'petDogName'>,
  rng: () => number = Math.random
): string {
  const pool: string[] = [];
  if (state.upgrades?.taman_mewah) {
    pool.push('Sore-sore duduk santai di Taman Mewah sambil dengar gemericik air mancur, adem banget kosannya!');
  }
  if (state.upgrades?.kolam_mewah) {
    pool.push('Nongkrong sore lihat ikan koi di Kolam Mewah bikin capek kerja langsung hilang!');
  }
  if (state.hasPetCat || state.petCatName) {
    const catName = sanitizePetLabel(state.petCatName, 'kucing kos');
    pool.push(`Ada si ${catName} yang lucu & manja di halaman, tiap pulang kerja rasanya hangat banget!`);
  }
  if (state.hasPetDog || state.petDogName) {
    const dogName = sanitizePetLabel(state.petDogName, 'anjing kos');
    pool.push(`Si ${dogName} ramah banget nyambut anak kos di halaman, suasana kos jadi makin hidup!`);
  }
  if (pool.length === 0) {
    return 'Halaman kos nyaman dan asri banget buat santai sore bareng tetangga kamar!';
  }
  return pool[Math.floor(rng() * pool.length) % pool.length];
}

/**
 * Terapkan bonus kepuasan harian dari Taman/Kolam Mewah & peliharaan ke seluruh penghuni aktif,
 * serta peluang memunculkan review positif 5★ di CariKos saat suasana kos sangat nyaman.
 */
export function applyDailyYardPetHarmony(
  state: Pick<GameState, 'rooms' | 'upgrades' | 'hasPetCat' | 'hasPetDog' | 'petCatName' | 'petDogName'>,
  addReview: (author: string, stars: number, text: string, tag: string) => void,
  events: string[],
  rng: () => number = Math.random
): YardPetHarmonyDailyResult {
  const summary = computeDailyYardPetHarmonyBonus(state);
  if (summary.satisfactionBonus <= 0) {
    return { satisfactionBonus: 0, tenantsBoosted: 0, reviewPosted: false };
  }

  const occupied = state.rooms.filter((r) => r.tenant !== null);
  if (occupied.length === 0) {
    return { satisfactionBonus: summary.satisfactionBonus, tenantsBoosted: 0, reviewPosted: false };
  }

  let totalSat = 0;
  for (let i = 0; i < occupied.length; i++) {
    const tenant = occupied[i].tenant!;
    const res = applySatisfactionChange(tenant.satisfaction, summary.satisfactionBonus);
    tenant.satisfaction = res.satisfaction;
    totalSat += res.satisfaction;
  }

  const avgSat = totalSat / occupied.length;
  let reviewPosted = false;
  let reviewAuthor: string | undefined;
  let reviewText: string | undefined;

  if (summary.satisfactionBonus >= 2 && avgSat >= 72 && rng() < 0.25) {
    const pickRoom = occupied[Math.floor(rng() * occupied.length) % occupied.length];
    reviewAuthor = pickRoom.tenant!.name;
    reviewText = buildYardPetPositiveReview(state, rng);
    addReview(reviewAuthor, 5, reviewText, summary.hasPets ? 'Peliharaan & Taman' : 'Taman Asri');
    events.push(`💚 ${reviewAuthor} tulis review 5★ di CariKos tentang ${summary.highlights.slice(0, 2).join(' & ')}!`);
    reviewPosted = true;
  }

  return {
    satisfactionBonus: summary.satisfactionBonus,
    tenantsBoosted: occupied.length,
    reviewPosted,
    reviewAuthor,
    reviewText,
  };
}

/** Teks hangat singkat saat penghuni berpapasan dengan kucing/anjing kos di halaman. */
export function getTenantPetWarmReaction(
  tenantName: string,
  petKind: 'cat' | 'dog',
  petName?: string
): { floatingText: string; satisfactionDelta: number } {
  const safePet = sanitizePetLabel(petName, petKind === 'cat' ? 'Kucing Kos' : 'Pug Kos');
  const emoji = petKind === 'cat' ? '🐱' : '🐶';
  return {
    floatingText: `❤️ ${tenantName} elus ${emoji} ${safePet}!`,
    satisfactionDelta: 2,
  };
}
