export type PlantSeason = 'spring' | 'summer' | 'autumn' | 'winter';

export type PlantCategory =
  | 'tree'
  | 'bush'
  | 'grass'
  | 'flower'
  | 'plant'
  | 'mushroom'
  | 'rock'
  | 'path'
  | 'prop';

export interface NaturePackEntry {
  readonly id: string; // basename file glTF (tanpa .gltf)
  readonly category: PlantCategory;
  /** Musim saat aset ini layak ditampilkan. */
  readonly seasons: readonly PlantSeason[];
  /** Pinus/evergreen: daun tetap hijau saat winter. */
  readonly evergreen?: boolean;
}

export const NATURE_PACK_BASE_PATH = './models/props/nature-pack/';

const SPRING_SUMMER = ['spring', 'summer'] as const;
const SPRING_SUMMER_AUTUMN = ['spring', 'summer', 'autumn'] as const;
const AUTUMN_WINTER = ['autumn', 'winter'] as const;
const ALL_SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;

export const NATURE_PACK_ENTRIES: readonly NaturePackEntry[] = [
  // Trees (deciduous)
  { id: 'CommonTree_1', category: 'tree', seasons: SPRING_SUMMER_AUTUMN },
  { id: 'CommonTree_2', category: 'tree', seasons: SPRING_SUMMER_AUTUMN },
  { id: 'CommonTree_3', category: 'tree', seasons: SPRING_SUMMER_AUTUMN },
  { id: 'CommonTree_4', category: 'tree', seasons: SPRING_SUMMER_AUTUMN },
  { id: 'CommonTree_5', category: 'tree', seasons: SPRING_SUMMER_AUTUMN },
  { id: 'TwistedTree_1', category: 'tree', seasons: SPRING_SUMMER_AUTUMN },
  { id: 'TwistedTree_2', category: 'tree', seasons: SPRING_SUMMER_AUTUMN },
  { id: 'TwistedTree_3', category: 'tree', seasons: SPRING_SUMMER_AUTUMN },
  { id: 'TwistedTree_4', category: 'tree', seasons: SPRING_SUMMER_AUTUMN },
  { id: 'TwistedTree_5', category: 'tree', seasons: SPRING_SUMMER_AUTUMN },

  // Trees (evergreen)
  { id: 'Pine_1', category: 'tree', seasons: ALL_SEASONS, evergreen: true },
  { id: 'Pine_2', category: 'tree', seasons: ALL_SEASONS, evergreen: true },
  { id: 'Pine_3', category: 'tree', seasons: ALL_SEASONS, evergreen: true },
  { id: 'Pine_4', category: 'tree', seasons: ALL_SEASONS, evergreen: true },
  { id: 'Pine_5', category: 'tree', seasons: ALL_SEASONS, evergreen: true },

  // Trees (bare/dead)
  { id: 'DeadTree_1', category: 'tree', seasons: AUTUMN_WINTER },
  { id: 'DeadTree_2', category: 'tree', seasons: AUTUMN_WINTER },
  { id: 'DeadTree_3', category: 'tree', seasons: AUTUMN_WINTER },
  { id: 'DeadTree_4', category: 'tree', seasons: AUTUMN_WINTER },
  { id: 'DeadTree_5', category: 'tree', seasons: AUTUMN_WINTER },

  // Bushes
  { id: 'Bush_Common', category: 'bush', seasons: SPRING_SUMMER_AUTUMN },
  { id: 'Bush_Common_Flowers', category: 'bush', seasons: SPRING_SUMMER },

  // Small plants / ground cover
  { id: 'Grass_Common_Short', category: 'grass', seasons: SPRING_SUMMER },
  { id: 'Grass_Common_Tall', category: 'grass', seasons: SPRING_SUMMER },
  { id: 'Grass_Wispy_Short', category: 'grass', seasons: SPRING_SUMMER },
  { id: 'Grass_Wispy_Tall', category: 'grass', seasons: SPRING_SUMMER },
  { id: 'Clover_1', category: 'plant', seasons: SPRING_SUMMER },
  { id: 'Clover_2', category: 'plant', seasons: SPRING_SUMMER },
  { id: 'Fern_1', category: 'plant', seasons: SPRING_SUMMER },
  { id: 'Plant_1', category: 'plant', seasons: SPRING_SUMMER },
  { id: 'Plant_1_Big', category: 'plant', seasons: SPRING_SUMMER },
  { id: 'Plant_7', category: 'plant', seasons: SPRING_SUMMER },
  { id: 'Plant_7_Big', category: 'plant', seasons: SPRING_SUMMER },

  // Flowers / petals
  { id: 'Flower_3_Single', category: 'flower', seasons: SPRING_SUMMER },
  { id: 'Flower_3_Group', category: 'flower', seasons: SPRING_SUMMER },
  { id: 'Flower_4_Single', category: 'flower', seasons: SPRING_SUMMER },
  { id: 'Flower_4_Group', category: 'flower', seasons: SPRING_SUMMER },
  { id: 'Petal_1', category: 'flower', seasons: ['spring', 'autumn'] as const },
  { id: 'Petal_2', category: 'flower', seasons: ['spring', 'autumn'] as const },
  { id: 'Petal_3', category: 'flower', seasons: ['spring', 'autumn'] as const },
  { id: 'Petal_4', category: 'flower', seasons: ['spring', 'autumn'] as const },
  { id: 'Petal_5', category: 'flower', seasons: ['spring', 'autumn'] as const },

  // Mushrooms
  { id: 'Mushroom_Common', category: 'mushroom', seasons: ['summer', 'autumn'] as const },
  { id: 'Mushroom_Laetiporus', category: 'mushroom', seasons: ['summer', 'autumn'] as const },

  // Rocks / pebbles / paths (all-season)
  { id: 'Rock_Medium_1', category: 'rock', seasons: ALL_SEASONS },
  { id: 'Rock_Medium_2', category: 'rock', seasons: ALL_SEASONS },
  { id: 'Rock_Medium_3', category: 'rock', seasons: ALL_SEASONS },
  { id: 'Pebble_Round_1', category: 'rock', seasons: ALL_SEASONS },
  { id: 'Pebble_Round_2', category: 'rock', seasons: ALL_SEASONS },
  { id: 'Pebble_Round_3', category: 'rock', seasons: ALL_SEASONS },
  { id: 'Pebble_Round_4', category: 'rock', seasons: ALL_SEASONS },
  { id: 'Pebble_Round_5', category: 'rock', seasons: ALL_SEASONS },
  { id: 'Pebble_Square_1', category: 'rock', seasons: ALL_SEASONS },
  { id: 'Pebble_Square_2', category: 'rock', seasons: ALL_SEASONS },
  { id: 'Pebble_Square_3', category: 'rock', seasons: ALL_SEASONS },
  { id: 'Pebble_Square_4', category: 'rock', seasons: ALL_SEASONS },
  { id: 'Pebble_Square_5', category: 'rock', seasons: ALL_SEASONS },
  { id: 'Pebble_Square_6', category: 'rock', seasons: ALL_SEASONS },
  { id: 'RockPath_Round_Small_1', category: 'path', seasons: ALL_SEASONS },
  { id: 'RockPath_Round_Small_2', category: 'path', seasons: ALL_SEASONS },
  { id: 'RockPath_Round_Small_3', category: 'path', seasons: ALL_SEASONS },
  { id: 'RockPath_Round_Thin', category: 'path', seasons: ALL_SEASONS },
  { id: 'RockPath_Round_Wide', category: 'path', seasons: ALL_SEASONS },
  { id: 'RockPath_Square_Small_1', category: 'path', seasons: ALL_SEASONS },
  { id: 'RockPath_Square_Small_2', category: 'path', seasons: ALL_SEASONS },
  { id: 'RockPath_Square_Small_3', category: 'path', seasons: ALL_SEASONS },
  { id: 'RockPath_Square_Thin', category: 'path', seasons: ALL_SEASONS },
  { id: 'RockPath_Square_Wide', category: 'path', seasons: ALL_SEASONS },
] as const;

const BY_ID = new Map<string, NaturePackEntry>(NATURE_PACK_ENTRIES.map((e) => [e.id, e]));

export function getNaturePackEntry(id: string): NaturePackEntry | undefined {
  return BY_ID.get(id);
}

export function entriesForSeason(season: PlantSeason): readonly NaturePackEntry[] {
  return NATURE_PACK_ENTRIES.filter((e) => e.seasons.includes(season));
}

export function entriesForCategory(category: PlantCategory): readonly NaturePackEntry[] {
  return NATURE_PACK_ENTRIES.filter((e) => e.category === category);
}

export function naturePackUrl(id: string): string {
  return `${NATURE_PACK_BASE_PATH}${id}.gltf`;
}
