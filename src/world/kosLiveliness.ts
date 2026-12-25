// Seberapa "hidup" halaman kos seiring perkembangan: makin banyak kamar terisi
// dan makin banyak area yang sudah dibangun, makin banyak kunang-kunang, burung
// yang melintas, dan kupu-kupu taman. Fungsi murni tanpa Three.js supaya bisa
// diuji tanpa WebGL; hasilnya hanya menskala pool efek yang sudah dialokasikan,
// jadi render loop tetap bebas alokasi.

export interface KosLivelinessInput {
  totalRooms: number;
  occupiedRooms: number;
  /** Taman mewah atau kolam mewah sudah dibangun. */
  hasGarden: boolean;
  hasSecondFloor: boolean;
  hasBlockB: boolean;
  hasSideBusiness: boolean;
}

export interface KosLiveliness {
  /** 0..1 skala kunang-kunang malam & kawanan burung. */
  nightLifeScale: number;
  /** 0..1 skala kupu-kupu taman; 0 saat taman/kolam belum dibangun. */
  gardenLifeScale: number;
}

/** Kos yang masih kosong pun tetap punya sedikit suasana hidup (bukan nol). */
const BASE_NIGHT_LIFE = 0.35;
const BASE_GARDEN_LIFE = 0.4;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/** Hitung skala suasana halaman dari progres & tingkat hunian kos. */
export function computeKosLiveliness(input: KosLivelinessInput): KosLiveliness {
  const total = Number.isFinite(input.totalRooms) ? Math.max(0, input.totalRooms) : 0;
  const occupied = Number.isFinite(input.occupiedRooms) ? Math.max(0, input.occupiedRooms) : 0;
  const occupancy = total > 0 ? clamp01(Math.min(occupied, total) / total) : 0;

  let nightLifeScale = BASE_NIGHT_LIFE + 0.4 * occupancy;
  if (input.hasGarden) nightLifeScale += 0.1;
  if (input.hasSecondFloor) nightLifeScale += 0.08;
  if (input.hasBlockB) nightLifeScale += 0.07;
  if (input.hasSideBusiness) nightLifeScale += 0.05;

  let gardenLifeScale = 0;
  if (input.hasGarden) {
    gardenLifeScale = BASE_GARDEN_LIFE + 0.45 * occupancy;
    if (input.hasBlockB) gardenLifeScale += 0.1;
    if (input.hasSideBusiness) gardenLifeScale += 0.05;
  }

  return {
    nightLifeScale: clamp01(nightLifeScale),
    gardenLifeScale: clamp01(gardenLifeScale),
  };
}
