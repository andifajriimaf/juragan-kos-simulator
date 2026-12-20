// Bab cerita inti (Level 1–15) + bab ekspansi besar tiap kelipatan 10 (Level 20–100).
// Dipisah dari `story.ts` supaya teks & syarat misi bisa diedit tanpa membuka logika level Master.

import type { GameState } from '../types';
import type { StoryChapter } from './story.ts';
import { ensureStoryProgress, makeChapter } from './story.ts';
import { roomEssentialsCount } from '../game/progressionRules.ts';

/** Kamar Blok A pada satu lantai. */
function blockARooms(st: GameState, floor: 1 | 2): GameState['rooms'] {
  return st.rooms.filter((r) => r.floor === floor && (r.block ?? 'A') === 'A');
}

/** Jumlah kamar Blok A di lantai itu yang sudah lengkap 5 kebutuhan pokok. */
function essentialsDone(st: GameState, floor: 1 | 2): number {
  return blockARooms(st, floor).filter((r) => roomEssentialsCount(r) >= 5).length;
}

/** Jumlah kamar Blok A di lantai itu yang sudah ada penghuninya. */
function filledRooms(st: GameState, floor: 1 | 2): number {
  return blockARooms(st, floor).filter((r) => r.tenant !== null).length;
}

/** Total penghuni aktif di seluruh kamar. */
function totalTenants(st: GameState): number {
  return st.rooms.filter((r) => r.tenant !== null).length;
}

/** Jumlah fasilitas premium yang sudah terpasang. */
function premiumCount(st: GameState): number {
  return (
    (st.upgrades.fasad_mewah ? 1 : 0) +
    (st.upgrades.kolam_mewah ? 1 : 0) +
    (st.upgrades.laundry_mewah ? 1 : 0) +
    (st.upgrades.lantai_2 ? 1 : 0) +
    (st.upgrades.lahan_baru ? 1 : 0)
  );
}

/** Renovasi apa pun dianggap sah: upgrade, cat luar, tema fasad, atau tanaman hias (stok/terpasang) */
function hasAnyRenovation(st: GameState): boolean {
  if (Object.values(st.upgrades).some(Boolean)) return true;
  if (st.exteriorPaint && st.exteriorPaint !== 'default') return true;
  if (st.kosTheme && st.kosTheme !== 'klasik') return true;
  if ((st.plantStock?.bonsai ?? 0) + (st.plantStock?.maple ?? 0) > 0) return true;
  if ((st.customPlants?.length ?? 0) > 0) return true;
  return false;
}

export const CORE_LEVELS: StoryChapter[] = [
  makeChapter({
    id: 1,
    title: 'Level 1: Warisan Kos Kumuh',
    narrative:
      'Kosan baru saja diwariskan dalam kondisi kumuh. Rapikan lingkungan dan terima anak kos pertamamu!',
    objectiveLabel: 'Selesaikan 5 misi awal merapikan kos',
    rewardMoney: 75_000,
    rewardRating: 0.15,
    missions: [
      {
        id: 'l1_trash',
        label: 'Bersihkan semua sampah di halaman & teras (dekati & klik tumpukan sampah)',
        progressText: (st) => {
          const total = st.trashSpots.length || 1;
          const cleaned = st.trashSpots.filter((t) => !t.active).length;
          return `${cleaned}/${total}`;
        },
        isDone: (st) => st.trashSpots.every((t) => !t.active),
      },
      {
        id: 'l1_weeds',
        label: 'Cabut minimal 5 rumput liar di halaman & pagar (dekati & klik rumput liar)',
        progressText: (st) => {
          const autoCleared =
            (st.exteriorPaint && st.exteriorPaint !== 'default') ||
            (st.kosTheme && st.kosTheme !== 'klasik') ||
            !!st.upgrades.fasad_mewah;
          const pulled = autoCleared ? 5 : Math.min(5, st.pulledWeedIds?.length ?? 0);
          return `${pulled}/5`;
        },
        isDone: (st) =>
          (st.exteriorPaint && st.exteriorPaint !== 'default') ||
          (st.kosTheme && st.kosTheme !== 'klasik') ||
          !!st.upgrades.fasad_mewah ||
          (st.pulledWeedIds?.length ?? 0) >= 5,
      },
      {
        id: 'l1_lamp',
        label: 'Perbaiki lampu rusak di Kamar 103 (masuk kamar lalu klik saklar/lampu)',
        progressText: (st) => (st.rooms.every((r) => !r.lampBroken) ? '1/1' : '0/1'),
        isDone: (st) => st.rooms.every((r) => !r.lampBroken),
      },
      {
        id: 'l1_tenant',
        label: 'Terima minimal 1 penghuni kos pertama (sambut calon penghuni di gerbang)',
        progressText: (st) => `${Math.min(1, totalTenants(st))}/1`,
        isDone: (st) => totalTenants(st) >= 1,
      },
      {
        id: 'l1_upgrade',
        label: 'Beli & pasang min. 1 furnitur atau cat kamar (HP → Toko Online → Furnitur / Dekor & Cat)',
        progressText: (st) => {
          const totalFurn = st.rooms.reduce(
            (sum, r) => sum + Object.values(r.furniture).filter(Boolean).length,
            0
          );
          const ok = totalFurn >= 2 || st.rooms.some((r) => r.wallPaint !== 'krem');
          return ok ? '1/1' : '0/1';
        },
        isDone: (st) => {
          const totalFurn = st.rooms.reduce(
            (sum, r) => sum + Object.values(r.furniture).filter(Boolean).length,
            0
          );
          return totalFurn >= 2 || st.rooms.some((r) => r.wallPaint !== 'krem');
        },
      },
    ],
  }),
  makeChapter({
    id: 2,
    title: 'Level 2: Juragan Ramah & Tanggap',
    narrative:
      'Satu penghuni baru permulaan! Kenali fitur chat WhatsApp di HP, coba aktivitas harian berhadiah, tambah penghuni ke-2, sapa warga sekitar, & tangani keluhan kamar.',
    objectiveLabel: 'Selesaikan 6 misi plang kamar kosong, fitur baru, keakraban, & keluhan',
    rewardMoney: 150_000,
    rewardRating: 0.25,
    missions: [
      {
        id: 'l2_banner',
        label: 'Pasang plang "TERIMA KOS" di pagar depan',
        progressText: (st) => (st.bannerInstalled || totalTenants(st) >= 2 ? '1/1' : '0/1'),
        isDone: (st) => Boolean(st.bannerInstalled) || totalTenants(st) >= 2,
      },
      {
        id: 'l2_tenants',
        label: 'Miliki minimal 2 penghuni aktif',
        progressText: (st) => `${Math.min(2, totalTenants(st))}/2`,
        isDone: (st) => totalTenants(st) >= 2,
      },
      {
        id: 'l2_wa_chat',
        label: 'Buka & cek chat anak kos di HP → WhatsApp',
        progressText: (st) => `${Math.min(1, ensureStoryProgress(st).waOpenedCount ?? 0)}/1`,
        isDone: (st) => (ensureStoryProgress(st).waOpenedCount ?? 0) >= 1,
      },
      {
        id: 'l2_daily_activity',
        label: 'Coba 1 aktivitas harian (Sapu halaman / Siram tanaman / Jual kopi / Paket COD)',
        progressText: (st) => `${Math.min(1, ensureStoryProgress(st).dailyActivityCount ?? 0)}/1`,
        isDone: (st) => (ensureStoryProgress(st).dailyActivityCount ?? 0) >= 1,
      },
      {
        id: 'l2_greet',
        label: 'Sapa 2 warga di trotoar depan (klik warga yang lewat di jalan)',
        progressText: (st) => `${Math.min(2, ensureStoryProgress(st).passersbyGreetedCount ?? 0)}/2`,
        isDone: (st) => (ensureStoryProgress(st).passersbyGreetedCount ?? 0) >= 2,
      },
      {
        id: 'l2_complaints',
        label: 'Selesaikan 1 keluhan atau perbaikan kamar (cek pesan di HP → WhatsApp)',
        progressText: (st) => `${Math.min(1, ensureStoryProgress(st).complaintsResolvedCount)}/1`,
        isDone: (st) => ensureStoryProgress(st).complaintsResolvedCount >= 1,
      },
    ],
  }),
  makeChapter({
    id: 3,
    title: 'Level 3: Lantai 1 Penuh',
    narrative: 'Kos mulai ramai. Isi seluruh kamar Lantai 1 dan renovasi sedikit tampilannya.',
    objectiveLabel: 'Isi 3 kamar Lantai 1 & beli 1 renovasi',
    rewardMoney: 200_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l3_full_f1',
        label: 'Isi seluruh 3 kamar Lantai 1 Blok A (belikan kasur di HP → Toko Online → Furnitur)',
        progressText: (st) => `${Math.min(3, filledRooms(st, 1))}/3`,
        isDone: (st) => filledRooms(st, 1) >= 3,
      },
      {
        id: 'l3_renovate',
        label:
          'Beli 1 Upgrade / Renovasi apa saja (Cat luar, Taman, Fasad, WiFi, Rak Sepatu, Tema Kos, atau Tanaman Hias di HP → Renovasi)',
        progressText: (st) => (hasAnyRenovation(st) ? '1/1' : '0/1'),
        isDone: (st) => hasAnyRenovation(st),
      },
    ],
  }),
  makeChapter({
    id: 4,
    title: 'Level 4: Lengkapi Isi Kamar & Panen Perdana',
    narrative:
      'Suasana kos makin hangat, tapi beberapa anak kos curhat kalau meja belajar & lemari belum lengkap. Sekalian tengok Kebun KosKita di Lahan Kiri dan petik panen sayur pertamamu!',
    objectiveLabel: 'Lengkapi 5 pokok di 2 kamar, Rating 3.2, & panen 1 sayur',
    rewardMoney: 220_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l4_essentials',
        label: 'Lengkapi 5 kebutuhan pokok (Kasur, Kipas/AC, Meja, Lemari, Kloset) di minimal 2 kamar',
        progressText: (st) => `${Math.min(2, essentialsDone(st, 1))}/2 kamar`,
        isDone: (st) => essentialsDone(st, 1) >= 2,
      },
      {
        id: 'l4_rating',
        label: 'Capai Rating Kos minimal 3.2',
        progressText: (st) => `★${st.rating.toFixed(1)}/3.2`,
        isDone: (st) => Number(st.rating.toFixed(1)) >= 3.2,
      },
      {
        id: 'l4_harvest',
        label: 'Panen 1 sayur pertama di Kebun KosKita (seberang trotoar Lahan Kiri)',
        progressText: (st) => `${Math.min(1, st.leftLotGarden?.totalHarvested ?? 0)}/1`,
        isDone: (st) => (st.leftLotGarden?.totalHarvested ?? 0) >= 1,
      },
    ],
  }),
  makeChapter({
    id: 5,
    title: 'Level 5: Keakraban & Modal',
    narrative:
      'Sore-sore anak kos mulai sering nongkrong di halaman, dan seekor kucing kampung sering melongok di gerbang. Dengarkan cerita mereka, adopsi peliharaan kos, sambil menabung modal pelan-pelan.',
    objectiveLabel: '2 cerita pribadi, 1 peliharaan, & omset Rp 500rb',
    rewardMoney: 250_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l5_sidestory',
        label: 'Selesaikan 2 cerita pribadi (ajak ngobrol anak kos)',
        progressText: (st) => `${Math.min(2, ensureStoryProgress(st).completedSideStories.length)}/2`,
        isDone: (st) => ensureStoryProgress(st).completedSideStories.length >= 2,
      },
      {
        id: 'l5_pet',
        label: 'Adopsi 1 peliharaan kos (Kucing / Anjing Pug) di HP → Toko Online → Peliharaan',
        progressText: (st) => (st.hasPetCat || st.hasPetDog ? '1/1' : '0/1'),
        isDone: (st) => Boolean(st.hasPetCat || st.hasPetDog),
      },
      {
        id: 'l5_income',
        label: 'Kumpulkan total omset minimal Rp 500.000',
        progressText: (st) => `${Math.min(500, Math.floor(st.totalEarned / 1_000))}rb/500rb`,
        isDone: (st) => st.totalEarned >= 500_000,
      },
    ],
  }),
  makeChapter({
    id: 6,
    title: 'Level 6: Kamar Lengkap Semua',
    narrative:
      'Pak RT Hendra cerita kalau beberapa orang tua calon penghuni mulai melirik kosanmu. Pastikan seluruh 3 kamar Lantai 1 benar-benar lengkap supaya tidak ada penghuni yang merasa kurang nyaman.',
    objectiveLabel: 'Lengkapi 5 kebutuhan pokok di 3 kamar Lantai 1',
    rewardMoney: 250_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l6_essentials_all',
        label: 'Lengkapi 5 kebutuhan pokok di seluruh 3 kamar Lantai 1',
        progressText: (st) => `${Math.min(3, essentialsDone(st, 1))}/3 kamar`,
        isDone: (st) => essentialsDone(st, 1) >= 3,
      },
    ],
  }),
  makeChapter({
    id: 7,
    title: 'Level 7: Reputasi Naik & Mancing Santai',
    narrative:
      'Kabar kosanmu yang ramah mulai ramai dibahas di Warung Pecel Bu Dewi. Jaga pelayanan agar rating melejit, lalu coba memancing di Danau Lahan Kiri!',
    objectiveLabel: 'Capai Rating Kos 3.6 & pancing 1 ikan di Danau Lahan Kiri',
    rewardMoney: 260_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l7_rating',
        label: 'Capai Rating Kos minimal 3.6',
        progressText: (st) => `★${st.rating.toFixed(1)}/3.6`,
        isDone: (st) => Number(st.rating.toFixed(1)) >= 3.6,
      },
      {
        id: 'l7_fishing',
        label: 'Pancing 1 ikan pertama di Danau Lahan Kiri',
        progressText: (st) => `${Math.min(1, st.leftLotFishing?.totalCaught ?? 0)}/1`,
        isDone: (st) => (st.leftLotFishing?.totalCaught ?? 0) >= 1,
      },
    ],
  }),
  makeChapter({
    id: 8,
    title: 'Level 8: Cerita Anak Kos & Kotak Kirim',
    narrative:
      'Makin banyak penghuni, makin banyak kisah kecil yang hangat. Dengarkan cerita pribadi mereka, dan coba setor hasil panen atau tangkapan ikan ke Kotak Kirim (Shipping Bin) di Lahan Kiri!',
    objectiveLabel: 'Selesaikan 4 cerita pribadi & setor 1 hasil ke Kotak Kirim',
    rewardMoney: 300_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l8_sidestory',
        label: 'Selesaikan minimal 4 cerita pribadi',
        progressText: (st) => `${Math.min(4, ensureStoryProgress(st).completedSideStories.length)}/4`,
        isDone: (st) => ensureStoryProgress(st).completedSideStories.length >= 4,
      },
      {
        id: 'l8_shipping',
        label: 'Setor minimal 1 hasil panen/mancing ke Kotak Kirim (Shipping Bin) Lahan Kiri',
        progressText: (st) => `${Math.min(1, st.leftLotShippingBin?.totalShippedCount ?? 0)}/1`,
        isDone: (st) => (st.leftLotShippingBin?.totalShippedCount ?? 0) >= 1,
      },
    ],
  }),
  makeChapter({
    id: 9,
    title: 'Level 9: Kumpulkan Modal & Berbagi Bingkisan',
    narrative:
      'Banyak pencari kos harus balik kanan karena Lantai 1 sudah penuh. Kumpulkan modal untuk membangun Lantai 2 sambil berbagi bingkisan hasil panen/mancing ke penghuni atau warga RT 04!',
    objectiveLabel: 'Omset Rp 1.500.000 & beri 1 bingkisan ke warga/penghuni',
    rewardMoney: 320_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l9_income',
        label: 'Capai total omset minimal Rp 1.500.000',
        progressText: (st) => `${Math.min(15, Math.floor(st.totalEarned / 100_000) / 10)}jt/1,5jt`,
        isDone: (st) => st.totalEarned >= 1_500_000,
      },
      {
        id: 'l9_gift',
        label: 'Beri bingkisan (hasil kebun/mancing) ke minimal 1 penghuni atau warga RT 04',
        progressText: (st) => {
          const sp = ensureStoryProgress(st);
          const gifted = Math.max(
            Object.keys(sp.lastGiftDayByNpc ?? {}).length,
            Object.values(sp.npcAffinity ?? {}).filter((v) => v >= 20).length
          );
          return `${Math.min(1, gifted)}/1`;
        },
        isDone: (st) => {
          const sp = ensureStoryProgress(st);
          return (
            Object.keys(sp.lastGiftDayByNpc ?? {}).length >= 1 ||
            Object.values(sp.npcAffinity ?? {}).some((v) => v >= 20)
          );
        },
      },
    ],
  }),

  // === EKSPANSI BESAR PERTAMA (kelipatan 10) ===
  makeChapter({
    id: 10,
    title: 'Level 10: Ekspansi Besar — Bangun Lantai 2',
    narrative:
      'Kos Lantai 1 sudah penuh dan lengkap. Inilah saatnya ekspansi besar: bangun Lantai 2 Blok A (+3 kamar 201–203). Dana kurang? Ajukan KUR di m-Banking → Pinjaman.',
    objectiveLabel: 'Ekspansi Besar: Bangun Lantai 2 Blok A',
    rewardMoney: 600_000,
    rewardRating: 0.3,
    missions: [
      {
        id: 'l10_floor2',
        label: 'Bangun Ekspansi Lantai 2 Blok A (HP → Renovasi → Ekspansi)',
        progressText: (st) => (st.upgrades.lantai_2 ? '1/1' : '0/1'),
        isDone: (st) => Boolean(st.upgrades.lantai_2),
      },
    ],
  }),

  makeChapter({
    id: 11,
    title: 'Level 11: Isi Lantai 2 & Kebun Produktif',
    narrative:
      'Tangga menuju Lantai 2 akhirnya ramai langkah kaki! Sambut penghuni baru di lantai atas sambil rutin memanen sayur segar di Kebun KosKita.',
    objectiveLabel: 'Isi min. 2 kamar Lantai 2 & panen total 3 sayur',
    rewardMoney: 320_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l11_fill2',
        label: 'Isi minimal 2 kamar di Lantai 2 (201–203)',
        progressText: (st) => `${Math.min(2, filledRooms(st, 2))}/2`,
        isDone: (st) => filledRooms(st, 2) >= 2,
      },
      {
        id: 'l11_harvest',
        label: 'Panen total minimal 3 sayur di Kebun KosKita',
        progressText: (st) => `${Math.min(3, st.leftLotGarden?.totalHarvested ?? 0)}/3`,
        isDone: (st) => (st.leftLotGarden?.totalHarvested ?? 0) >= 3,
      },
    ],
  }),
  makeChapter({
    id: 12,
    title: 'Level 12: Penghuni Bertambah',
    narrative:
      'Dari balkon Lantai 2, obrolan anak kos tiap malam terdengar akrab dan hidup. Penuhi kosanmu hingga 6 penghuni aktif agar keluarga besar RT 04 makin ramai.',
    objectiveLabel: 'Miliki minimal 6 penghuni aktif',
    rewardMoney: 350_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l12_tenants',
        label: 'Miliki minimal 6 penghuni aktif',
        progressText: (st) => `${Math.min(6, totalTenants(st))}/6`,
        isDone: (st) => totalTenants(st) >= 6,
      },
    ],
  }),
  makeChapter({
    id: 13,
    title: 'Level 13: Rating Makin Baik & Kedekatan Warga',
    narrative:
      'Panitia Lomba Kos Bersih se-Kecamatan diam-diam sudah mulai menilai! Tembus rating ★4.0 dan pererat kedekatan dengan warga/penghuni hingga membuka Heart Event pertamamu.',
    objectiveLabel: 'Capai Rating 4.0 & buka 1 Heart Event warga',
    rewardMoney: 360_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l13_rating',
        label: 'Capai Rating Kos minimal 4.0',
        progressText: (st) => `★${st.rating.toFixed(1)}/4.0`,
        isDone: (st) => Number(st.rating.toFixed(1)) >= 4.0,
      },
      {
        id: 'l13_heart',
        label: 'Buka minimal 1 Heart Event kedekatan warga/penghuni (beri bingkisan & rutin mengobrol)',
        progressText: (st) => `${Math.min(1, ensureStoryProgress(st).seenHeartEvents?.length ?? 0)}/1`,
        isDone: (st) => (ensureStoryProgress(st).seenHeartEvents?.length ?? 0) >= 1,
      },
    ],
  }),
  makeChapter({
    id: 14,
    title: 'Level 14: Omset Meningkat',
    narrative:
      'Warung Bu Dewi, Laundry Mbak Rini, kebun & kolam Lahan Kiri, sampai kamar bertingkat semuanya berputar serasi. Mantapkan arus kasmu menuju Rp 5 juta!',
    objectiveLabel: 'Capai total omset Rp 5.000.000',
    rewardMoney: 400_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l14_income',
        label: 'Capai total omset minimal Rp 5.000.000',
        progressText: (st) => `${Math.min(5, Math.floor(st.totalEarned / 1_000_000))}jt/5jt`,
        isDone: (st) => st.totalEarned >= 5_000_000,
      },
    ],
  }),
  makeChapter({
    id: 15,
    title: 'Level 15: Taipan Properti Nusantara',
    narrative:
      'Dari kos 3 kamar kumuh warisan orang tua yang dulu diremehkan Juragan Somad, kini rumah ini jadi kebanggaan seluruh RT 04. Tuntaskan bab inti bersama warga di Festival Musiman & raih epilog perjalananmu!',
    objectiveLabel: 'Rating 4.4, 6 cerita pribadi, & ikuti 1 Festival Musiman',
    rewardMoney: 2_000_000,
    rewardRating: 0.25,
    missions: [
      {
        id: 'l15_rating',
        label: 'Capai Rating Kos minimal 4.4',
        progressText: (st) => `★${st.rating.toFixed(1)}/4.4`,
        isDone: (st) => Number(st.rating.toFixed(1)) >= 4.4,
      },
      {
        id: 'l15_side',
        label: 'Selesaikan minimal 6 cerita pribadi',
        progressText: (st) => `${Math.min(6, ensureStoryProgress(st).completedSideStories.length)}/6`,
        isDone: (st) => ensureStoryProgress(st).completedSideStories.length >= 6,
      },
      {
        id: 'l15_festival',
        label: 'Ikuti minimal 1 Festival Musiman RT 04',
        progressText: (st) => `${Math.min(1, ensureStoryProgress(st).seenSeasonalFestivals?.length ?? 0)}/1`,
        isDone: (st) => (ensureStoryProgress(st).seenSeasonalFestivals?.length ?? 0) >= 1,
      },
    ],
  }),
];

/**
 * Bab ekspansi besar — hanya di level kelipatan 10 (20, 30, … 100).
 * Level lain (16–100) tetap dihasilkan otomatis oleh `buildMasterLevel` di `story.ts`.
 */
export const EXPANSION_LEVELS: Record<number, StoryChapter> = {
  20: makeChapter({
    id: 20,
    title: 'Level 20: Ekspansi Besar — Lahan Blok B',
    narrative:
      'Antrean pencari kos makin panjang. Ekspansi besar berikutnya: akuisisi lahan sebelah dan bangun Blok B (+3 kamar VIP 301–303).',
    objectiveLabel: 'Ekspansi Besar: Beli Lahan Blok B',
    rewardMoney: 1_200_000,
    rewardRating: 0.3,
    missions: [
      {
        id: 'l20_blokb',
        label: 'Beli Lahan Baru Blok B (jalan ke trotoar kanan kos & klik papan TANAH DIJUAL)',
        progressText: (st) => (st.upgrades.lahan_baru ? '1/1' : '0/1'),
        isDone: (st) => Boolean(st.upgrades.lahan_baru),
      },
    ],
  }),
  30: makeChapter({
    id: 30,
    title: 'Level 30: Ekspansi Besar — Laundry Kiloan',
    narrative:
      'Blok B sudah berdiri dan terisi. Ekspansi besar berikutnya: buka usaha Laundry Kiloan (butuh penjaga kos Kang Ujang).',
    objectiveLabel: 'Ekspansi Besar: Buka Laundry Kiloan',
    rewardMoney: 1_500_000,
    rewardRating: 0.3,
    missions: [
      {
        id: 'l30_laundry',
        label: 'Buka Laundry Kiloan di Blok B (butuh Kang Ujang sebagai penjaga kos)',
        progressText: (st) => (st.sideBusiness === 'laundry' ? '1/1' : '0/1'),
        isDone: (st) => st.sideBusiness === 'laundry',
      },
    ],
  }),
  40: makeChapter({
    id: 40,
    title: 'Level 40: Ekspansi Besar — Lantai 2 Blok B',
    narrative:
      'Kapasitas Blok B masih bisa digandakan. Ekspansi besar berikutnya: bangun Lantai 2 Blok B (Kamar 401–403) — total 12 kamar.',
    objectiveLabel: 'Ekspansi Besar: Bangun Lantai 2 Blok B',
    rewardMoney: 1_800_000,
    rewardRating: 0.3,
    missions: [
      {
        id: 'l40_b2',
        label: 'Bangun Ekspansi Lantai 2 Blok B (HP → Renovasi → Ekspansi)',
        progressText: (st) => (st.upgrades.blok_b_lantai_2 ? '1/1' : '0/1'),
        isDone: (st) => Boolean(st.upgrades.blok_b_lantai_2),
      },
    ],
  }),
  50: makeChapter({
    id: 50,
    title: 'Level 50: Ekspansi Besar — Kolam Koi Mewah',
    narrative:
      'Kos 12 kamar butuh ikon. Ekspansi besar berikutnya: bangun Kolam Koi Mewah Tengah sebagai wajah kosanmu.',
    objectiveLabel: 'Ekspansi Besar: Bangun Kolam Koi Mewah',
    rewardMoney: 2_200_000,
    rewardRating: 0.35,
    missions: [
      {
        id: 'l50_kolam',
        label: 'Bangun Kolam Koi Mewah Tengah (HP → Renovasi → Taman & Hiasan)',
        progressText: (st) => (st.upgrades.kolam_mewah ? '1/1' : '0/1'),
        isDone: (st) => Boolean(st.upgrades.kolam_mewah),
      },
    ],
  }),
  60: makeChapter({
    id: 60,
    title: 'Level 60: Ekspansi Besar — Laundry Premium',
    narrative:
      'Laundry makin ramai. Ekspansi besar berikutnya: naikkan ke gedung Laundry Premium.',
    objectiveLabel: 'Ekspansi Besar: Upgrade Laundry Premium',
    rewardMoney: 2_600_000,
    rewardRating: 0.35,
    missions: [
      {
        id: 'l60_premium',
        label: 'Upgrade Laundry Premium (butuh Mbak Rini & min. 10 pelanggan)',
        progressText: (st) => (st.upgrades.laundry_mewah ? '1/1' : '0/1'),
        isDone: (st) => Boolean(st.upgrades.laundry_mewah),
      },
      {
        id: 'l60_refill',
        label: 'Isi ulang kamar (total 16 penghuni dilayani)',
        progressText: (st) => `${Math.min(16, st.tenantsServed)}/16`,
        isDone: (st) => st.tenantsServed >= 16,
      },
    ],
  }),
  70: makeChapter({
    id: 70,
    title: 'Level 70: Ekspansi Besar — Fasad Mewah',
    narrative:
      'Saatnya kos terlihat sekelas hotel butik. Ekspansi besar berikutnya: Renovasi Kos Mewah Modern.',
    objectiveLabel: 'Ekspansi Besar: Pasang Fasad Mewah',
    rewardMoney: 3_000_000,
    rewardRating: 0.4,
    missions: [
      {
        id: 'l70_fasad',
        label: 'Pasang Renovasi Kos Mewah Modern / Fasad Mewah (HP → Renovasi → Cat & Fasad)',
        progressText: (st) => (st.upgrades.fasad_mewah ? '1/1' : '0/1'),
        isDone: (st) => Boolean(st.upgrades.fasad_mewah),
      },
    ],
  }),
  80: makeChapter({
    id: 80,
    title: 'Level 80: Ekspansi Besar — Kapasitas Maksimal',
    narrative:
      'Semua blok berdiri. Ekspansi besar berikutnya: penuhi seluruh 12 kamar dan tembus omset Rp 85 juta.',
    objectiveLabel: 'Ekspansi Besar: isi semua 12 kamar & omset Rp 85 juta',
    rewardMoney: 3_500_000,
    rewardRating: 0.4,
    missions: [
      {
        id: 'l80_income',
        label: 'Capai total omset Rp 85 juta',
        progressText: (st) => `${Math.min(85, Math.floor(st.totalEarned / 1_000_000))}/85jt`,
        isDone: (st) => st.totalEarned >= 85_000_000,
      },
      {
        id: 'l80_tenants',
        label: 'Miliki 12 kamar terisi penghuni',
        progressText: (st) => `${Math.min(12, totalTenants(st))}/12`,
        isDone: (st) => totalTenants(st) >= 12,
      },
      {
        id: 'l80_premium',
        label: 'Lengkapi seluruh 5 fasilitas premium (Fasad Mewah, Kolam Koi, Laundry Premium, Lt.2, Blok B)',
        progressText: (st) => `${Math.min(5, premiumCount(st))}/5`,
        isDone: (st) => premiumCount(st) >= 5,
      },
    ],
  }),
  90: makeChapter({
    id: 90,
    title: 'Level 90: Ekspansi Besar — Reputasi Kota',
    narrative:
      'Kosmu mulai dibicarakan se-kota. Ekspansi besar berikutnya: reputasi puncak, kedekatan hangat, dan kisah anak kos yang tak terlupakan.',
    objectiveLabel: 'Ekspansi Besar: Rating 4.9, 20 cerita pribadi, & Reputasi 85',
    rewardMoney: 4_000_000,
    rewardRating: 0.45,
    missions: [
      {
        id: 'l90_rating',
        label: 'Capai Rating Kos minimal 4.9',
        progressText: (st) => `★${st.rating.toFixed(1)}/4.9`,
        isDone: (st) => Number(st.rating.toFixed(1)) >= 4.9,
      },
      {
        id: 'l90_side',
        label: 'Selesaikan minimal 20 cerita pribadi',
        progressText: (st) => `${Math.min(20, ensureStoryProgress(st).completedSideStories.length)}/20`,
        isDone: (st) => ensureStoryProgress(st).completedSideStories.length >= 20,
      },
      {
        id: 'l90_reputation',
        label: 'Capai Reputasi Juragan minimal 85',
        progressText: (st) => `${Math.min(85, Math.round(st.reputation ?? 50))}/85`,
        isDone: (st) => Math.round(st.reputation ?? 50) >= 85,
      },
    ],
  }),
  100: makeChapter({
    id: 100,
    title: 'Level 100: Ekspansi Besar — Juragan Sejati',
    narrative: 'Puncak perjalanan: kos legendaris dengan omset Rp 100 juta, seluruh fasilitas premium, dan kedekatan sejati bersama warga RT 04.',
    objectiveLabel: 'Ekspansi Besar: omset Rp 100 juta, Rating 5.0, & 5/5 fasilitas premium',
    rewardMoney: 5_000_000,
    rewardRating: 0.5,
    missions: [
      {
        id: 'l100_income',
        label: 'Capai total omset Rp 100 juta',
        progressText: (st) => `${Math.min(100, Math.floor(st.totalEarned / 1_000_000))}/100jt`,
        isDone: (st) => st.totalEarned >= 100_000_000,
      },
      {
        id: 'l100_rating',
        label: 'Capai Rating Kos 5.0',
        progressText: (st) => `★${st.rating.toFixed(1)}/5.0`,
        isDone: (st) => Number(st.rating.toFixed(1)) >= 5.0,
      },
      {
        id: 'l100_premium',
        label: 'Lengkapi seluruh 5 fasilitas premium (Fasad Mewah, Kolam Koi, Laundry Premium, Lt.2, Blok B)',
        progressText: (st) => `${Math.min(5, premiumCount(st))}/5`,
        isDone: (st) => premiumCount(st) >= 5,
      },
      {
        id: 'l100_hearts',
        label: 'Buka minimal 4 Heart Event kedekatan warga/penghuni',
        progressText: (st) => `${Math.min(4, ensureStoryProgress(st).seenHeartEvents?.length ?? 0)}/4`,
        isDone: (st) => (ensureStoryProgress(st).seenHeartEvents?.length ?? 0) >= 4,
      },
    ],
  }),
};
