import type {
  FurnitureCatalogItem,
  FurnitureType,
  GlobalUpgradeItem,
  GlobalUpgradeType,
  KosThemeId,
  RoomState,
  TenantArchetype,
  TenantData,
  WallPaintCatalogItem,
  WallPaintId,
} from '../types';

export const BASE_ROOM_RENT = 150_000; // + Kasur Rp 50.000 = Rp 200.000/bulan (kost paling murah)
export const MAX_ROOM_RENT = 1_800_000; // Tarif maksimal Blok A (kost standar/nyaman) per bulan
export const MAX_ROOM_RENT_BLOCK_B = 2_800_000; // Tarif maksimal Blok B VIP (furnitur mewah & balkon) per bulan

export function getMaxRoomRent(block?: 'A' | 'B'): number {
  return block === 'B' ? MAX_ROOM_RENT_BLOCK_B : MAX_ROOM_RENT;
}

export function getWallPaint(id: WallPaintId): WallPaintCatalogItem {
  return WALL_PAINT_CATALOG.find((p) => p.id === id) ?? WALL_PAINT_CATALOG[0];
}

export const WALL_PAINT_CATALOG: WallPaintCatalogItem[] = [
  {
    id: 'krem',
    name: 'Krem Hangat',
    hex: 0xf4e8d4,
    cssHex: '#f4e8d4',
    price: 0,
    ratingBonus: 0,
    description: 'Warna standar kos yang hangat & bersih.',
  },
  {
    id: 'pink',
    name: 'Pink Pastel',
    hex: 0xfbcfe8,
    cssHex: '#fbcfe8',
    price: 120_000,
    ratingBonus: 0.15,
    description: 'Estetik & lembut, incaran kreator & mahasiswi!',
  },
  {
    id: 'sage',
    name: 'Sage Green',
    hex: 0xcce8d5,
    cssHex: '#cce8d5',
    price: 120_000,
    ratingBonus: 0.15,
    description: 'Adem di mata, cocok dipadukan tanaman hias.',
  },
  {
    id: 'biru',
    name: 'Biru Langit',
    hex: 0xdbeafe,
    cssHex: '#dbeafe',
    price: 120_000,
    ratingBonus: 0.15,
    description: 'Nuansa tenang & fokus buat kerja atau belajar.',
  },
  {
    id: 'lavender',
    name: 'Lavender Lembut',
    hex: 0xe9ddff,
    cssHex: '#e9ddff',
    price: 130_000,
    ratingBonus: 0.18,
    description: 'Unik & cozy, disukai anak desain dan konten kreator.',
  },
  {
    id: 'modern',
    name: 'Abu Modern Mewah',
    hex: 0xdbe2ea,
    cssHex: '#dbe2ea',
    price: 150_000,
    ratingBonus: 0.22,
    description: 'Gaya apartemen elegan, favorit karyawan & WFH.',
  },
];

export const FURNITURE_CATALOG: FurnitureCatalogItem[] = [
  {
    id: 'kasur',
    name: 'Kasur Busa + Bantal',
    price: 350_000,
    rentBonus: 12_500,
    ratingBonus: 0.2,
    description: 'Standar wajib agar kamar bisa disewa anak kos (tarif mulai Rp 200.000/10 hari).',
    category: 'utama',
  },
  {
    id: 'kasur_mewah',
    name: 'Kasur Springbed Empuk',
    price: 750_000,
    rentBonus: 40_000,
    ratingBonus: 0.4,
    description: 'Kasur tebal empuk dengan dipan & bantal ekstra, bikin penyewa betah!',
    category: 'utama',
  },
  {
    id: 'kipas',
    name: 'Kipas Angin Berdiri',
    price: 180_000,
    rentBonus: 15_000,
    ratingBonus: 0.12,
    description: 'Biar kamar gak pengap siang-siang.',
    category: 'utama',
  },
  {
    id: 'meja',
    name: 'Meja Belajar + Kursi',
    price: 250_000,
    rentBonus: 20_000,
    ratingBonus: 0.18,
    description: 'Cocok buat mahasiswa nugas & taruh laptop.',
    category: 'utama',
  },
  {
    id: 'meja_bagus',
    name: 'Meja Setup & Lampu Estetik',
    price: 550_000,
    rentBonus: 45_000,
    ratingBonus: 0.35,
    description: 'Meja kerja lebar + lampu meja & kursi ergonomis, incaran WFH & gamer!',
    category: 'utama',
  },
  {
    id: 'lemari',
    name: 'Lemari Pakaian Kayu',
    price: 300_000,
    rentBonus: 22_500,
    ratingBonus: 0.2,
    description: 'Baju rapi, kamar makin berkelas.',
    category: 'utama',
  },
  {
    id: 'ac',
    name: 'AC 1/2 PK Dingin',
    price: 850_000,
    rentBonus: 65_000,
    ratingBonus: 0.45,
    description: 'Bikin harga sewa melonjak & bisa terima karyawan/WFH!',
    category: 'utama',
  },
  {
    id: 'karpet',
    name: 'Karpet Estetik Bulu',
    price: 200_000,
    rentBonus: 15_000,
    ratingBonus: 0.2,
    description: 'Bikin lantai kamar terasa hangat & instagramable.',
    category: 'dekorasi',
  },
  {
    id: 'tanaman',
    name: 'Tanaman Hias Monstera',
    price: 150_000,
    rentBonus: 12_500,
    ratingBonus: 0.18,
    description: 'Nuansa segar & asri di sudut kamar.',
    category: 'dekorasi',
  },
  {
    id: 'poster',
    name: 'Lukisan & Wall Art',
    price: 140_000,
    rentBonus: 12_500,
    ratingBonus: 0.16,
    description: 'Hiasan dinding estetik biar kamar gak polos.',
    category: 'dekorasi',
  },
  {
    id: 'kloset',
    name: 'Kloset Duduk Keramik',
    price: 420_000,
    rentBonus: 32_500,
    ratingBonus: 0.25,
    description: 'Kloset duduk modern untuk kamar mandi belakang tiap kamar.',
    category: 'utama',
  },
  {
    id: 'shower',
    name: 'Shower & Keran Mandi',
    price: 380_000,
    rentBonus: 32_500,
    ratingBonus: 0.25,
    description: 'Shower air hangat/dingin & kaca sekat rapi di kamar mandi belakang.',
    category: 'utama',
  },
  {
    id: 'wastafel',
    name: 'Wastafel & Cermin',
    price: 320_000,
    rentBonus: 22_500,
    ratingBonus: 0.2,
    description: 'Wastafel keramik + cermin dinding estetik untuk kamar mandi.',
    category: 'dekorasi',
  },
];

export interface ExteriorPaintItem {
  id: 'default' | 'putih' | 'sage' | 'terakota' | 'biru' | 'krem_cerah';
  name: string;
  price: number;
  hex: number;
  swatch: string;
}

export const EXTERIOR_PAINT_CATALOG: ExteriorPaintItem[] = [
  { id: 'default', name: 'Asli Kos', price: 0, hex: 0xb5ab9a, swatch: '#b5ab9a' },
  { id: 'krem_cerah', name: 'Krem Hangat', price: 120_000, hex: 0xfff3dc, swatch: '#fff3dc' },
  { id: 'putih', name: 'Putih Minimalis', price: 120_000, hex: 0xf8fafc, swatch: '#f8fafc' },
  { id: 'sage', name: 'Hijau Sage', price: 150_000, hex: 0xcfe3cf, swatch: '#cfe3cf' },
  { id: 'terakota', name: 'Terakota Cozy', price: 150_000, hex: 0xefc3a8, swatch: '#efc3a8' },
  { id: 'biru', name: 'Biru Pastel', price: 150_000, hex: 0xcbe4f9, swatch: '#cbe4f9' },
];

export const GLOBAL_UPGRADES: GlobalUpgradeItem[] = [
  {
    id: 'rak_sepatu',
    name: 'Rak Sepatu & Keset Teras',
    price: 65_000,
    ratingBonus: 0.12,
    description: 'Teras lantai 1 langsung lebih rapi & sandal anak kos tertata (+5% kepuasan penghuni).',
  },
  {
    id: 'dispenser_bersama',
    name: 'Dispenser Galon Bersama',
    price: 110_000,
    ratingBonus: 0.16,
    description: 'Sediakan air minum bersama di teras — bisa isi ulang galon tiap hari dapat iuran anak kos (naik sesuai Level)!',
  },
  {
    id: 'wifi_pro',
    name: 'Router WiFi Fiber 100Mbps',
    price: 600_000,
    ratingBonus: 0.35,
    description: 'WiFi jauh lebih jarang gangguan & anak kos makin betah.',
  },
  {
    id: 'cctv_gerbang',
    name: 'CCTV + Lampu Teras Otomatis',
    price: 450_000,
    ratingBonus: 0.25,
    description: 'Mengurangi tamu nyelonong lewat jam malam & mencegah maling jemuran laundry.',
  },
  {
    id: 'talang_air',
    name: 'Talang Air & Pelapis Anti Bocor',
    price: 520_000,
    ratingBonus: 0.2,
    description: 'Mencegah kejadian atap bocor saat hujan deras (hemat Rp 200–400rb tiap insiden).',
  },
  {
    id: 'mcb_baru',
    name: 'Panel MCB Listrik Standar SNI',
    price: 580_000,
    ratingBonus: 0.2,
    description: 'Mencegah korsleting listrik mendadak & menjaga peralatan elektronik lebih awet.',
  },
  {
    id: 'panel_surya',
    name: 'Panel Surya Atap (-40% Listrik)',
    price: 1_250_000,
    ratingBonus: 0.35,
    description: 'Pasang panel surya ramah lingkungan di atap kos — hemat 40% biaya listrik harian & tagihan 10 hari!',
  },
  {
    id: 'filter_tandon',
    name: 'Filter Air Tandon (WC Awet & Hemat Air)',
    price: 780_000,
    ratingBonus: 0.25,
    description: 'Air tandon lebih jernih — keausan fasilitas kamar mandi 45% lebih pelan & biaya air harian/10 hari hemat 20%!',
  },
  {
    id: 'taman_mewah',
    name: 'Taman Hias & Kolam Mini',
    price: 900_000,
    ratingBonus: 0.55,
    description: 'Sulap halaman kos jadi asri dengan kolam mini, batu pijakan & lampu taman!',
  },
  {
    id: 'fasad_mewah',
    name: 'Renovasi Kos Mewah Modern (+25% Sewa)',
    price: 1_500_000,
    ratingBonus: 0.65,
    description: 'Ubah tampilan kos jadi modern mewah (kisi kayu, pilar marmer, lampu LED & papan Residence) + naikkan harga sewa 25%!',
  },
  {
    id: 'lantai_2',
    name: 'Bangun Lantai 2 (+3 Kamar: 201–203)',
    price: 2_200_000,
    ratingBonus: 0.85,
    description: 'Tambah bangunan tingkat 2 lengkap dengan tangga bisa dinaiki, balkon & 3 kamar baru!',
  },
  {
    id: 'lahan_baru',
    name: 'Beli Lahan Sebelah: Blok B & Area Usaha',
    price: 3_800_000,
    ratingBonus: 1.0,
    description: 'Beli lahan sebelah untuk Blok B (301–303) sekaligus membuka Laundry Kiloan di Blok B!',
  },
  {
    id: 'blok_b_lantai_2',
    name: 'Bangun Lantai 2 Blok B (+3 Kamar: 401–403)',
    price: 4_500_000,
    ratingBonus: 0.9,
    description: 'Tingkatkan Blok B jadi 2 lantai terhubung jembatan balkon dari Lt.2 Blok A (+3 kamar baru 401–403)! Butuh Lantai 2 & Blok B.',
  },
  {
    id: 'lift',
    name: 'Pasang Lift Antar Lantai',
    price: 3_500_000,
    ratingBonus: 0.3,
    description: 'Lift kaca penghubung Lantai 1–2 agar penghuni & Juragan naik turun tanpa tangga. Muncul di bangunan setelah dibeli! Butuh Lantai 2 Blok A & Lahan Blok B.',
  },
  {
    id: 'kolam_mewah',
    name: 'Kolam Koi Mewah Tengah (Bongkar Kolam Kiri)',
    price: 1_850_000,
    ratingBonus: 0.75,
    description: 'Hancurkan kolam kecil di kiri & bangun kolam koi marmer mewah berair mancur megah di halaman tengah antara Blok A & Blok B! Terbuka setelah beli Zona Kedua (Blok B).',
  },
  {
    id: 'laundry_mewah',
    name: 'Upgrade Laundry Premium',
    price: 3_000_000,
    ratingBonus: 0.45,
    description: 'Renovasi toko Laundry jadi Laundry Premium beraksen marmer & emas! Tarif naik jadi Rp 7.000/pcs (+40%) & cuci 25% lebih cepat. Butuh Usaha Laundry.',
  },
];

export interface SideBusinessCatalogItem {
  id: 'laundry' | 'kios';
  name: string;
  price: number;
  dailyIncome: number;
  accentHex: number;
  signText: string;
  description: string;
}

export const SIDE_BUSINESS_CATALOG: SideBusinessCatalogItem[] = [
  {
    id: 'laundry',
    name: 'Laundry Kiloan (3 Mesin Tingkat)',
    price: 3_500_000,
    dailyIncome: 0,
    accentHex: 0x0284c7,
    signText: 'LAUNDRY 08:00–18:00',
    description: 'Modal Rp 3,5 juta lengkap 3 mesin cuci & pengering tingkat! Tuang detergen/pewangi, cuci & keringkan terpisah, plus kasir Tunai/QRIS.',
  },
];

export const LAUNDRY_PRICE_PER_ITEM = 5_000;
export const LAUNDRY_OPEN_HOUR = 8;
export const LAUNDRY_CLOSE_HOUR = 18;
export const LAUNDRY_WASH_SECONDS = 9;

export interface KosThemeCatalogItem {
  id: 'klasik' | 'minimalis' | 'industrial' | 'japandi' | 'sultan';
  name: string;
  price: number;
  unlockLevel: number;
  rentBonusPct: number;
  ratingBonus: number;
  wallHex: number;
  trimHex: number;
  roofHex: number;
  /** Warna opsional rusuk/garis genteng (fallback ke trimHex). */
  ribHex?: number;
  ridgeHex: number;
  gutterHex: number;
  fasciaHex: number;
  description: string;
}

export const KOS_THEME_CATALOG: KosThemeCatalogItem[] = [
  {
    id: 'klasik',
    name: 'Klasik Kampung',
    price: 0,
    unlockLevel: 1,
    rentBonusPct: 0,
    ratingBonus: 0,
    wallHex: 0xf4e4c9,
    trimHex: 0x8d5524,
    roofHex: 0x9a3412,
    ribHex: 0xd45a2c,
    ridgeHex: 0x9e3514,
    gutterHex: 0x64748b,
    fasciaHex: 0x451a03,
    description: 'Tema bawaan kosan rumahan yang hangat dan akrab.',
  },
  {
    id: 'minimalis',
    name: 'Minimalis Putih-Abu',
    price: 950_000,
    unlockLevel: 2,
    rentBonusPct: 5,
    ratingBonus: 0.2,
    wallHex: 0xeef5fc,
    trimHex: 0x475569,
    roofHex: 0x263547,
    ribHex: 0x64748b,
    ridgeHex: 0x64748b,
    gutterHex: 0x94a3b8,
    fasciaHex: 0x475569,
    description: 'Fasad putih bersih modern & genteng slate (+5% sewa).',
  },
  {
    id: 'industrial',
    name: 'Industrial Beton & Bata',
    price: 1_850_000,
    unlockLevel: 3,
    rentBonusPct: 8,
    ratingBonus: 0.3,
    wallHex: 0x6e7681,
    trimHex: 0x27272a,
    roofHex: 0x3b231e,
    ribHex: 0x9a3412,
    ridgeHex: 0x9a3412,
    gutterHex: 0x52525b,
    fasciaHex: 0x27272a,
    description: 'Beton ekspos tegas, genteng bata-arang & trim hitam (+8% sewa).',
  },
  {
    id: 'japandi',
    name: 'Japandi Kayu Hangat',
    price: 3_200_000,
    unlockLevel: 4,
    rentBonusPct: 12,
    ratingBonus: 0.45,
    wallHex: 0x8fb996,
    trimHex: 0x9a5b2c,
    roofHex: 0x3e2723,
    ribHex: 0xc87d32,
    ridgeHex: 0xc87d32,
    gutterHex: 0xa66b3f,
    fasciaHex: 0x9a5b2c,
    description: 'Dinding hijau sage villa, genteng cedar & teras kayu oak (+12% sewa).',
  },
  {
    id: 'sultan',
    name: 'Kos Sultan Marmer & Emas',
    price: 6_500_000,
    unlockLevel: 5,
    rentBonusPct: 18,
    ratingBonus: 0.65,
    wallHex: 0xf7d788,
    trimHex: 0xc88a1e,
    roofHex: 0x0f172a,
    ribHex: 0xfbbf24,
    ridgeHex: 0xfbbf24,
    gutterHex: 0xd4a017,
    fasciaHex: 0xc88a1e,
    description: 'Dinding champagne-emas mewah, genteng obsidian & rusuk emas (+18% sewa).',
  },
];

export interface YardDecorCatalogItem {
  id: 'motor_canopy' | 'gazebo_taman' | 'lonceng_angin' | 'jam_dinding' | 'pot_gantung' | 'lampu_hias';
  name: string;
  price: number;
  unlockLevel: number;
  ratingBonus: number;
  /** Upgrade yang wajib sudah dibangun sebelum dekor boleh dibeli. */
  requiredUpgrade?: GlobalUpgradeType;
  description: string;
}

/**
 * Gazebo dihapus karena menutupi jalan halaman (save lama tetap kompatibel).
 * Lonceng angin teras, jam dinding teras, & pot gantung teras dijual di Toko
 * Online (Dekor & Cat → Taman & Hiasan) dan baru muncul di teras setelah
 * dibeli — semuanya baru bisa dibeli setelah seluruh Blok A & Blok B dibangun
 * (Blok B Lantai 2). Lampu Hias Atap & Teras juga dijual di Toko dan
 * tersembunyi sampai dibeli, tanpa syarat bangunan.
 */
export const YARD_DECOR_CATALOG: YardDecorCatalogItem[] = [
  {
    id: 'lonceng_angin',
    name: 'Lonceng Angin Teras',
    price: 45_000,
    unlockLevel: 1,
    ratingBonus: 0,
    requiredUpgrade: 'blok_b_lantai_2',
    description: 'Hiasan lonceng angin di tiang teras yang bergoyang pelan dan berbunyi "ting-ting" lembut saat angin.',
  },
  {
    id: 'jam_dinding',
    name: 'Jam Dinding Teras',
    price: 60_000,
    unlockLevel: 1,
    ratingBonus: 0,
    requiredUpgrade: 'blok_b_lantai_2',
    description: 'Jam dinding 24 jam di dinding teras yang jarumnya mengikuti waktu kos, jadi tahu jam berapa tanpa buka HP.',
  },
  {
    id: 'pot_gantung',
    name: 'Pot Gantung Teras',
    price: 55_000,
    unlockLevel: 1,
    ratingBonus: 0,
    requiredUpgrade: 'blok_b_lantai_2',
    description: 'Pot bunga gantung di balok teras yang daunnya bergoyang pelan tertiup angin, bikin teras terasa segar.',
  },
  {
    id: 'lampu_hias',
    name: 'Lampu Hias Atap & Teras',
    price: 85_000,
    unlockLevel: 1,
    ratingBonus: 0,
    description: 'Untaian lampu hias di tepi atap teras & lampu lisplang hangat yang menyala otomatis saat senja, malam, dan hujan.',
  },
];

export const LAUNDRY_CUSTOMER_POOL = [
  { name: 'Mbak Rina', isFemale: true, hasHijab: true, shirtColor: 0xf472b6, pantsColor: 0x1e293b, skinColor: 0xf1c27d, hairColor: 0x1f2937 },
  { name: 'Mas Dimas', isFemale: false, hasHijab: false, shirtColor: 0x38bdf8, pantsColor: 0x334155, skinColor: 0xe0ac69, hairColor: 0x1c1917 },
  { name: 'Kak Citra', isFemale: true, hasHijab: false, shirtColor: 0xa78bfa, pantsColor: 0x1e3a8a, skinColor: 0xf1c27d, hairColor: 0x292524 },
  { name: 'Pak Wahyu', isFemale: false, hasHijab: false, shirtColor: 0x34d399, pantsColor: 0x3f3f46, skinColor: 0xc68642, hairColor: 0x171717 },
  { name: 'Teh Nisa', isFemale: true, hasHijab: true, shirtColor: 0xfbbf24, pantsColor: 0x1f2937, skinColor: 0xe0ac69, hairColor: 0x1f2937 },
  { name: 'Bang Eko', isFemale: false, hasHijab: false, shirtColor: 0xfb7185, pantsColor: 0x1e293b, skinColor: 0xc68642, hairColor: 0x171717 },
  { name: 'Bu Wati', isFemale: true, hasHijab: false, shirtColor: 0x2dd4bf, pantsColor: 0x334155, skinColor: 0xe0ac69, hairColor: 0x27272a },
];

interface ArchetypeTemplate {
  archetype: TenantArchetype;
  label: string;
  namesMale: string[];
  namesFemale: string[];
  stories: {
    bio: string;
    wishSummary: string;
    preferredPaint?: WallPaintId;
    preferredFurniture: FurnitureType[];
    /** Furnitur yang WAJIB ada menurut calon penghuni ini (subset wishlist). Kosong = semua pelengkap. */
    requiredFurniture?: FurnitureType[];
    needsAC: boolean;
  }[];
  excuses: string[];
  minBudget: number;
  maxBudget: number;
  wifiSensitive: boolean;
  messiness: number;
  lateChance: number;
  shirtColors: number[];
}

export const TENANT_ARCHETYPES: ArchetypeTemplate[] = [
  {
    archetype: 'kreator',
    label: 'Beauty & Lifestyle Vlogger',
    namesMale: ['Raka', 'Bima'],
    namesFemale: ['Tasya', 'Bella', 'Nadia', 'Clarissa'],
    stories: [
      {
        bio: 'Tiap hari bikin konten room tour & skincare. Berani bayar mahal asal kamarnya estetik!',
        wishSummary: 'Minta kamar cat Pink Pastel, kasur empuk, & karpet estetik!',
        preferredPaint: 'pink',
        preferredFurniture: ['kasur_mewah', 'karpet'],
        needsAC: false,
      },
      {
        bio: 'Selebgram mahasiswa yang pengen background kamar lucu & lembut buat live TikTok.',
        wishSummary: 'Suka cat Lavender, lukisan wall art, & tanaman hias.',
        preferredPaint: 'lavender',
        preferredFurniture: ['poster', 'tanaman'],
        needsAC: false,
      },
    ],
    excuses: [
      'Endorse-an baru cair besok nih juragan, besok lunas plus saya promosiin kosnya!',
    ],
    minBudget: 170_000,
    maxBudget: 270_000,
    wifiSensitive: true,
    messiness: 0.3,
    lateChance: 0.25,
    shirtColors: [0xec4899, 0xf472b6, 0x8b5cf6, 0xf97316],
  },
  {
    archetype: 'wfh',
    label: 'Remote Worker / WFH',
    namesMale: ['Reza', 'Fikri', 'Andra', 'Bagas'],
    namesFemale: ['Siska', 'Ayu', 'Nadine'],
    stories: [
      {
        bio: 'Kerja remote dari kamar seharian, butuh ruangan dingin & meja setup yang nyaman.',
        wishSummary: 'Wajib ada AC, meja setup bagus, & suka cat Abu Modern.',
        preferredPaint: 'modern',
        preferredFurniture: ['ac', 'meja_bagus'],
        requiredFurniture: ['ac'],
        needsAC: true,
      },
      {
        bio: 'Desainer UI/UX freelance, rela bayar tinggi kalau kamar adem & kasurnya empuk banget.',
        wishSummary: 'Pengen AC, kasur springbed empuk, & cat Biru Langit.',
        preferredPaint: 'biru',
        preferredFurniture: ['ac', 'kasur_mewah'],
        requiredFurniture: ['ac'],
        needsAC: true,
      },
    ],
    excuses: [
      'Invoice klien luar negeri masih proses transfer bank, besok langsung saya lunasi ya!',
    ],
    minBudget: 200_000,
    maxBudget: 310_000,
    wifiSensitive: true,
    messiness: 0.15,
    lateChance: 0.1,
    shirtColors: [0x0f766e, 0x1e3a8a, 0x334155, 0x475569],
  },
  {
    archetype: 'desainer',
    label: 'Anak Desain Estetik',
    namesMale: ['Ilham', 'Daffa', 'Naufal'],
    namesFemale: ['Dinda', 'Keisha', 'Alya'],
    stories: [
      {
        bio: 'Suka suasana kamar ala kafe Pinterest — adem, banyak hijau, dan ada lukisan dinding.',
        wishSummary: 'Idaman: cat Sage Green, tanaman hias, & lukisan wall art!',
        preferredPaint: 'sage',
        preferredFurniture: ['tanaman', 'poster'],
        needsAC: false,
      },
      {
        bio: 'Sering lembur bikin portofolio, butuh meja bagus dan karpet buat duduk santai.',
        wishSummary: 'Minta meja setup bagus, karpet estetik, & cat Pink Pastel.',
        preferredPaint: 'pink',
        preferredFurniture: ['meja_bagus', 'karpet'],
        needsAC: false,
      },
    ],
    excuses: [
      'Honor proyek desain baru turun lusa juragan, boleh tempo sehari dulu ya?',
    ],
    minBudget: 155_000,
    maxBudget: 245_000,
    wifiSensitive: true,
    messiness: 0.25,
    lateChance: 0.22,
    shirtColors: [0x15803d, 0x14b8a6, 0xd97706, 0xbe123c],
  },
  {
    archetype: 'karyawan',
    label: 'Karyawan Eksekutif',
    namesMale: ['Agus', 'Hendra', 'Wahyu'],
    namesFemale: ['Citra', 'Maya', 'Laras'],
    stories: [
      {
        bio: 'Pulang kantor selalu capek, yang penting kamar dingin ber-AC dan kasurnya empuk.',
        wishSummary: 'Cari kamar ber-AC, kasur empuk, & lemari pakaian rapi.',
        preferredPaint: 'modern',
        preferredFurniture: ['ac', 'kasur_mewah', 'lemari'],
        requiredFurniture: ['ac'],
        needsAC: true,
      },
      {
        bio: 'Kerja 9–5 disiplin, bayar sewa selalu tepat waktu asal kamar nyaman & adem.',
        wishSummary: 'Butuh AC & lemari pakaian.',
        preferredFurniture: ['ac', 'lemari'],
        requiredFurniture: ['ac', 'lemari'],
        needsAC: true,
      },
    ],
    excuses: [
      'Maaf Pak/Bu, payroll kantor agak telat masuk hari ini, besok langsung transfer!',
    ],
    minBudget: 185_000,
    maxBudget: 290_000,
    wifiSensitive: false,
    messiness: 0.12,
    lateChance: 0.08,
    shirtColors: [0x1e3a8a, 0x334155, 0x0f766e, 0x9f1239],
  },
  {
    archetype: 'gamer',
    label: 'Gamer & Streamer',
    namesMale: ['Doni', 'Kevin', 'Aldi', 'Yogi'],
    namesFemale: ['Tia', 'Vina'],
    stories: [
      {
        bio: 'Push rank & live tiap malam! Wajib meja setup bagus biar monitor & mic muat.',
        wishSummary: 'Minta meja setup bagus + kipas/AC & WiFi lancar!',
        preferredPaint: 'biru',
        preferredFurniture: ['meja_bagus', 'kipas'],
        requiredFurniture: ['meja_bagus'],
        needsAC: false,
      },
    ],
    excuses: [
      'Waduh baru aja top-up skin kemarin juragan... kasih waktu sehari lagi ya?',
    ],
    minBudget: 140_000,
    maxBudget: 230_000,
    wifiSensitive: true,
    messiness: 0.65,
    lateChance: 0.35,
    shirtColors: [0x7c3aed, 0xef4444, 0x18181b, 0x0284c7],
  },
  {
    archetype: 'mahasiswa',
    label: 'Mahasiswa Akhir',
    namesMale: ['Budi', 'Dimas', 'Fajar', 'Rizky'],
    namesFemale: ['Rina', 'Nabila', 'Putri'],
    stories: [
      {
        bio: 'Lagi kejar revisi skripsi, gak muluk-muluk asal ada meja belajar & kipas.',
        wishSummary: 'Cukup meja belajar & kipas angin.',
        preferredFurniture: ['meja', 'kipas'],
        needsAC: false,
      },
    ],
    excuses: [
      'Bang, kiriman dari ortu baru cair besok sore... boleh tempo dulu ya?',
    ],
    minBudget: 100_000,
    maxBudget: 165_000,
    wifiSensitive: true,
    messiness: 0.4,
    lateChance: 0.42,
    shirtColors: [0x3b82f6, 0x10b981, 0xf59e0b, 0x6366f1],
  },
  {
    archetype: 'anak_rantau',
    label: 'Anak Rantau Hemat',
    namesMale: ['Eko', 'Slamet', 'Joko', 'Arif'],
    namesFemale: ['Dewi', 'Lestari', 'Fitri'],
    stories: [
      {
        bio: 'Baru merantau cari kerja, kamar standar yang penting bersih & ada kasur.',
        wishSummary: 'Kamar standar bersih sudah cukup (suka kipas).',
        preferredFurniture: ['kipas'],
        needsAC: false,
      },
    ],
    excuses: [
      'Masih nunggu gaji harian cair juragan, jangan diusir dulu ya...',
    ],
    minBudget: 90_000,
    maxBudget: 145_000,
    wifiSensitive: false,
    messiness: 0.25,
    lateChance: 0.25,
    shirtColors: [0xd97706, 0x15803d, 0x0369a1, 0xb45309],
  },
];

const SKIN_TONES = [0xf1c29b, 0xe0ac69, 0xc68642, 0xfce0c8];
const HAIR_COLORS = [0x1c1917, 0x292524, 0x451a03, 0x3f2e21];
const PANTS_COLORS = [0x1e293b, 0x334155, 0x44403c, 0x1e3a5f];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function roomHasBed(room: RoomState): boolean {
  return Boolean(room.furniture.kasur || room.furniture.kasur_mewah);
}

export function evaluateTenantRoomMatch(
  tenant: TenantData,
  room: RoomState
): { matchedCount: number; totalWishes: number; bonusRent: number; labels: string[] } {
  const labels: string[] = [];
  let matchedCount = 0;
  let totalWishes = 0;

  if (tenant.preferredPaint) {
    totalWishes++;
    const paintItem = WALL_PAINT_CATALOG.find((p) => p.id === tenant.preferredPaint);
    const ok = room.wallPaint === tenant.preferredPaint;
    if (ok) matchedCount++;
    labels.push(`${ok ? '✓' : '○'} Cat ${paintItem?.name ?? tenant.preferredPaint}`);
  }

  for (const fId of tenant.preferredFurniture || []) {
    totalWishes++;
    const fItem = FURNITURE_CATALOG.find((f) => f.id === fId);
    // Upgraded versions also satisfy basic wishes (e.g. meja_bagus satisfies meja, ac satisfies kipas)
    const ok =
      Boolean(room.furniture[fId]) ||
      (fId === 'kasur' && Boolean(room.furniture.kasur_mewah)) ||
      (fId === 'meja' && Boolean(room.furniture.meja_bagus)) ||
      (fId === 'kipas' && Boolean(room.furniture.ac));
    if (ok) matchedCount++;
    labels.push(`${ok ? '✓' : '○'} ${fItem?.name ?? fId}`);
  }

  const allMatched = totalWishes > 0 && matchedCount === totalWishes;
  const bonusRent = matchedCount * 15_000 + (allMatched ? 25_000 : 0);
  return { matchedCount, totalWishes, bonusRent, labels };
}

export function generateProspectiveTenant(
  hasACRoom: boolean,
  availableRents?: number[],
  existingNames?: Iterable<string>,
  preferredRoomClass?: 'ekonomis' | 'nyaman' | 'vip'
): TenantData {
  // Never spawn AC-demanding prospective tenants when no empty AC room exists yet (prevents impossible Day 1 demands!)
  const isNonAcStory = (s: { needsAC?: boolean; preferredFurniture: FurnitureType[] }) =>
    !s.needsAC && !s.preferredFurniture.includes('ac');
  const basePool = hasACRoom
    ? TENANT_ARCHETYPES
    : TENANT_ARCHETYPES.filter((a) => a.stories.some(isNonAcStory));
  // Tarik segmen calon penyewa sesuai kelas kamar kosong (Ekonomis -> mahasiswa, Nyaman -> pekerja, VIP -> remote worker/profesional)
  const classArchetypeMap: Record<'ekonomis' | 'nyaman' | 'vip', readonly string[]> = {
    ekonomis: ['mahasiswa', 'anak_rantau'],
    nyaman: ['karyawan', 'gamer', 'desainer', 'mahasiswa'],
    vip: ['wfh', 'kreator', 'desainer', 'karyawan'],
  };
  const classFiltered = preferredRoomClass
    ? basePool.filter((a) => classArchetypeMap[preferredRoomClass].includes(a.archetype))
    : [];
  const pool = classFiltered.length > 0 ? classFiltered : basePool;
  const usedNames = new Set(
    Array.from(existingNames ?? [], (n) => n.trim().toLowerCase()).filter(Boolean)
  );
  const tpl = pick(pool.length ? pool : TENANT_ARCHETYPES);
  const validStories = hasACRoom ? tpl.stories : tpl.stories.filter(isNonAcStory);
  const story = pick(validStories.length ? validStories : tpl.stories);
  let isFemale =
    tpl.archetype === 'kreator' ? Math.random() < 0.78 : Math.random() < 0.5;
  const pickUnused = (list: string[]) => {
    const fresh = list.filter((n) => !usedNames.has(n.trim().toLowerCase()));
    return fresh.length > 0 ? pick(fresh) : null;
  };
  let name = pickUnused(isFemale ? tpl.namesFemale : tpl.namesMale);
  if (!name) {
    isFemale = !isFemale;
    name = pickUnused(isFemale ? tpl.namesFemale : tpl.namesMale);
  }
  if (!name) {
    const allPool = (pool.length ? pool : TENANT_ARCHETYPES).flatMap((a) =>
      isFemale ? a.namesFemale : a.namesMale
    );
    name = pickUnused(allPool) ?? pick(isFemale ? tpl.namesFemale : tpl.namesMale);
  }

  // Match prospective tenant's requested monthly budget to available rooms in the kos!
  let monthlyBudget: number;
  const classBudgetBonus = preferredRoomClass === 'vip' ? 1.1 : preferredRoomClass === 'nyaman' ? 1.04 : 1;
  if (availableRents && availableRents.length > 0) {
    // Bila calon penyewa butuh AC atau tertarik kamar VIP, cocokkan budget ke tarif kamar teratas agar tidak mentok di kamar ekonomis
    const sortedRents = [...availableRents].sort((a, b) => a - b);
    const pickedRent =
      story.needsAC || preferredRoomClass === 'vip'
        ? sortedRents[sortedRents.length - 1]
        : preferredRoomClass === 'nyaman'
          ? sortedRents[Math.floor(sortedRents.length / 2)]
          : pick(sortedRents);
    const wiggle = Math.round((Math.random() * 60_000) / 10_000) * 10_000;
    const baseCeiling = pickedRent > MAX_ROOM_RENT ? MAX_ROOM_RENT_BLOCK_B : MAX_ROOM_RENT;
    // Izinkan budget calon penyewa mengikuti tarif kamar terakreditasi di atas plafon dasar
    const budgetCeiling = Math.max(baseCeiling, pickedRent + 50_000);
    monthlyBudget = Math.min(
      budgetCeiling,
      Math.max(200_000, Math.round((pickedRent * classBudgetBonus + wiggle) / 5_000) * 5_000)
    );
  } else {
    monthlyBudget = hasACRoom
      ? Math.round(((600_000 + Math.random() * 900_000) * classBudgetBonus) / 10_000) * 10_000
      : Math.round(((200_000 + Math.random() * 80_000) * classBudgetBonus) / 10_000) * 10_000;
  }

  return {
    id: `t_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    name,
    gender: isFemale ? 'female' : 'male',
    archetype: tpl.archetype,
    archetypeLabel: tpl.label,
    bio: story.bio,
    wishSummary: story.wishSummary,
    preferredPaint: story.preferredPaint,
    preferredFurniture: [...story.preferredFurniture],
    requiredFurniture: [...(story.requiredFurniture ?? [])],
    excuse: pick(tpl.excuses),
    dailyBudget: monthlyBudget, // Budget bulanan calon anak kos sesuai kamar yang tersedia
    shirtColor: pick(tpl.shirtColors),
    pantsColor: pick(PANTS_COLORS),
    skinColor: pick(SKIN_TONES),
    hairColor: pick(HAIR_COLORS),
    hasHijab: isFemale && Math.random() < 0.45,
    hasCap: !isFemale && Math.random() < 0.35,
    needsAC: story.needsAC,
    wifiSensitive: tpl.wifiSensitive,
    messiness: tpl.messiness,
    lateChance: tpl.lateChance,
    trait: pick(['rapi', 'jorok', 'berisik', 'pelit', 'ramah'] as const),
    satisfaction: 74,
    lastSatisfactionDelta: 0,
    rentStatus: 'paid',
    daysStayed: 0,
    missedPayments: 0,
    agreedRent: 0,
    matchScore: 0,
  };
}

export const BLOCK_B_VIP_MULTIPLIER = 1.35;

export function computeRoomRent(
  furniture: Record<FurnitureType, boolean>,
  wallPaint?: WallPaintId,
  isModernLuxury = false,
  kosTheme?: KosThemeId,
  block?: 'A' | 'B'
): number {
  let total = BASE_ROOM_RENT;
  for (const item of FURNITURE_CATALOG) {
    // Avoid double-counting basic + upgraded bed/desk
    if (item.id === 'kasur' && furniture.kasur_mewah) continue;
    if (item.id === 'meja' && furniture.meja_bagus) continue;
    if (furniture[item.id]) {
      total += item.rentBonus * 4;
    }
  }
  if (wallPaint && wallPaint !== 'krem') {
    total += 100_000;
  }
  if (isModernLuxury) {
    total = Math.round(total * 1.25);
  }
  if (kosTheme && kosTheme !== 'klasik') {
    const theme = KOS_THEME_CATALOG.find((t) => t.id === kosTheme);
    if (theme && theme.rentBonusPct > 0) {
      total = Math.round(total * (1 + theme.rentBonusPct / 100));
    }
  }
  if (block === 'B') {
    total = Math.round(total * BLOCK_B_VIP_MULTIPLIER);
  }
  return Math.min(getMaxRoomRent(block), Math.round(total / 5_000) * 5_000);
}

export function formatRp(amount: number): string {
  return 'Rp ' + Math.round(amount).toLocaleString('id-ID');
}

export function formatClock(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}.${String(m).padStart(2, '0')}`;
}

export function getTimePhaseLabel(hours: number): string {
  if (hours < 11) return 'Pagi';
  if (hours < 15.5) return 'Siang';
  if (hours < 18.5) return 'Sore';
  return 'Malam';
}
