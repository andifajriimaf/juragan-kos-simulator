import type { FishingFishId, GardenCropId, GameState } from '../../types.ts';

interface Recipe {
  id: string;
  name: string;
  icon: string;
  note: string;
  extra: number;
  crop?: GardenCropId;
  fish?: FishingFishId;
  unlock?: { hint: string; ready: (state: GameState) => boolean };
}

export const homeRecipes: readonly Recipe[] = [
  { id: 'nasi', name: 'Nasi goreng kampung', icon: '🍳', extra: 0,
    note: 'Aroma bawang dan kecap memenuhi dapur. Telur ceploknya masih hangat.' },
  { id: 'asem', name: 'Sayur asem', icon: '🥣', extra: 0,
    note: 'Kuahnya segar, jagungnya manis. Persis masakan di rumah dulu.' },
  { id: 'mi', name: 'Mi rebus telur', icon: '🍜', extra: 0,
    note: 'Uap mi mengepul di jendela. Paling enak disantap sambil mendengar hujan.' },
  { id: 'tumis', name: 'Tumis kangkung', icon: '🥬', crop: 'kangkung', extra: 6,
    note: 'Kangkung dari kebun masih renyah. Wangi bawangnya sampai ke teras.' },
  { id: 'bakwan', name: 'Bakwan jagung', icon: '🌽', crop: 'jagung', extra: 6,
    note: 'Pinggirnya garing, tengahnya manis. Satu piring rasanya kurang.' },
  { id: 'sup', name: 'Sup wortel', icon: '🥕', crop: 'wortel', extra: 6,
    note: 'Semangkuk kuah hangat untuk menutup hari yang panjang.',
    unlock: { hint: 'Coba 2 resep berbeda.', ready: st => (st.cookedRecipes?.length ?? 0) >= 2 } },
  { id: 'pepes', name: 'Pepes nila', icon: '🍃', fish: 'nila', crop: 'tomat', extra: 12,
    note: 'Buka daun pisangnya pelan-pelan. Harum kemangi langsung tercium.' },
  { id: 'pindang', name: 'Pindang patin', icon: '🐟', fish: 'patin', crop: 'cabai', extra: 14,
    note: 'Kuah asam pedasnya mengingatkan pada sore di dermaga.',
    unlock: { hint: 'Coba 4 resep berbeda.', ready: st => (st.cookedRecipes?.length ?? 0) >= 4 } },
  { id: 'dewi', name: 'Pecel lele Bu Dewi', icon: '🌶️', fish: 'lele', crop: 'cabai', extra: 16,
    note: 'Pesan Bu Dewi, sambalnya baru diulek saat lele sudah garing.',
    unlock: { hint: 'Serahkan bahan menu harian di Warung Bu Dewi sekali.', ready: st => (st.warungSpecialCount ?? 0) > 0 } },
  { id: 'darmi', name: 'Gurame Mbah Darmi', icon: '🍲', fish: 'gurame', crop: 'sawi', extra: 20,
    note: 'Daun jeruknya diremas dulu, begitu pesan Mbah. Harumnya bikin kangen.',
    unlock: { hint: 'Dapatkan resep rahasia dari cerita Mbah Darmi.', ready: st => !!st.story?.mbahDarmiRecipeUnlocked } },
];

export function favoriteRecipe(tenant: { id: string; name: string }) {
  let key = 0;
  for (const char of tenant.id || tenant.name || '') key = (key * 31 + char.charCodeAt(0)) >>> 0;
  return homeRecipes[key % homeRecipes.length];
}

export function readCookedRecipes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return homeRecipes.filter(recipe => raw.includes(recipe.id)).map(recipe => recipe.id);
}
