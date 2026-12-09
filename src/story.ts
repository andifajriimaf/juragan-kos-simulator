import type { GameState, NamedArcId, StoryProgress, TenantData, TenantTrait } from './types';
import { ECONOMY_CONFIG } from './economyConfig.ts';

export interface StoryMission {
  id: string;
  label: string;
  progressText: (state: GameState) => string;
  isDone: (state: GameState) => boolean;
}

export interface StoryChapter {
  id: number;
  title: string;
  narrative: string;
  objectiveLabel: string;
  rewardMoney: number;
  rewardRating: number;
  missions: StoryMission[];
  isComplete: (state: GameState) => boolean;
}

export interface SideStoryDef {
  id: string;
  title: string;
  triggerRoles?: string[]; // optional filter on archetypeLabel
  requiresCompleted?: string; // optional prerequisite side-story ID for multi-part story arcs!
  intro: (tenantName: string, roomId: number) => string;
  optionA: {
    label: string;
    sublabel: string;
    cost?: number;
    rewardMoney?: number;
    rewardRating: number;
    outcome: (tenantName: string) => string;
  };
  optionB: {
    label: string;
    sublabel: string;
    rewardMoney?: number;
    rewardRating: number;
    outcome: (tenantName: string) => string;
  };
}

export function ensureStoryProgress(state: GameState): StoryProgress {
  if (!state.story) {
    state.story = {
      prologueSeen: false,
      claimedChapters: [],
      completedSideStories: [],
      complaintsResolvedCount: 0,
      rentsCollectedCount: 0,
      completedCharacterArcs: [],
      failedCharacterArcs: [],
      spawnedNamedTenants: [],
      completedDilemmas: [],
      seenWeeklyEvents: [],
    };
  }
  state.story.completedCharacterArcs ??= [];
  state.story.failedCharacterArcs ??= [];
  state.story.spawnedNamedTenants ??= [];
  state.story.completedDilemmas ??= [];
  state.story.seenWeeklyEvents ??= [];
  state.story.seenEndings ??= [];
  state.story.tenantRoster ??= {};
  state.story.alumni ??= [];
  return state.story;
}

export const MAX_STORY_LEVEL = 100;

function makeChapter(def: Omit<StoryChapter, 'isComplete'>): StoryChapter {
  return {
    ...def,
    isComplete: (st) => def.missions.every((m) => m.isDone(st)),
  };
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

const CORE_LEVELS: StoryChapter[] = [
  makeChapter({
    id: 1,
    title: 'Level 1: Warisan Kos Kumuh',
    narrative:
      'Kosan baru saja diwariskan dalam kondisi kumuh. Rapikan lingkungan dan terima anak kos pertamamu!',
    objectiveLabel: 'Selesaikan 4 misi awal merapikan kos',
    rewardMoney: 75_000,
    rewardRating: 0.15,
    missions: [
      {
        id: 'l1_trash',
        label: 'Bersihkan semua sampah di halaman & teras (klik sampah atau pakai Sapu di teras)',
        progressText: (st) => {
          const total = st.trashSpots.length || 1;
          const cleaned = st.trashSpots.filter((t) => !t.active).length;
          return `${cleaned}/${total}`;
        },
        isDone: (st) => st.trashSpots.every((t) => !t.active),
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
        progressText: (st) => `${Math.min(1, st.rooms.filter((r) => r.tenant !== null).length)}/1`,
        isDone: (st) => st.rooms.some((r) => r.tenant !== null),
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
        label: 'Pasang plang "TERIMA KOS" di pagar depan (isi kasur kamar kosong dulu lalu klik pagar)',
        progressText: (st) =>
          st.bannerInstalled || st.rooms.filter((r) => r.tenant !== null).length >= 2 ? '1/1' : '0/1',
        isDone: (st) =>
          Boolean(st.bannerInstalled) || st.rooms.filter((r) => r.tenant !== null).length >= 2,
      },
      {
        id: 'l2_tenants',
        label: 'Miliki minimal 2 penghuni aktif',
        progressText: (st) => `${Math.min(2, st.rooms.filter((r) => r.tenant !== null).length)}/2`,
        isDone: (st) => st.rooms.filter((r) => r.tenant !== null).length >= 2,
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
    title: 'Level 3: Lantai 1 Penuh & Bebas Kumuh',
    narrative:
      'Kos mulai ramai! Penuhi seluruh 3 kamar Lantai 1, naikkan reputasi, dan renovasi tampilan luar kos.',
    objectiveLabel: 'Selesaikan 3 misi renovasi Lantai 1',
    rewardMoney: 200_000,
    rewardRating: 0.25,
    missions: [
      {
        id: 'l3_full_f1',
        label: 'Isi seluruh 3 kamar Lantai 1 Blok A (belikan kasur di HP → Toko Online → Furnitur)',
        progressText: (st) => {
          const occ = st.rooms.filter((r) => r.floor === 1 && (r.block ?? 'A') === 'A' && r.tenant !== null).length;
          return `${Math.min(3, occ)}/3`;
        },
        isDone: (st) =>
          st.rooms.filter((r) => r.floor === 1 && (r.block ?? 'A') === 'A' && r.tenant !== null).length >= 3,
      },
      {
        id: 'l3_rating',
        label: 'Capai Rating Kos minimal 3.2',
        progressText: (st) => `★${st.rating.toFixed(1)}/3.2`,
        isDone: (st) => Number(st.rating.toFixed(1)) >= 3.2,
      },
      {
        id: 'l3_renovate',
        label:
          'Beli 1 Upgrade / Renovasi apa saja (CCTV, WiFi, Taman, Fasad, Cat luar, Tema, atau Tanaman Hias di Toko → Renovasi)',
        progressText: (st) => (hasAnyRenovation(st) ? '1/1' : '0/1'),
        isDone: (st) => hasAnyRenovation(st),
      },
    ],
  }),
  makeChapter({
    id: 4,
    title: 'Level 4: Sahabat Anak Kos & Peliharaan Kos',
    narrative:
      'Anak kos makin betah kalau Juragan ramah! Dengarkan cerita anak kos dan adopsi peliharaan kos (Kucing atau Anjing Pug).',
    objectiveLabel: 'Selesaikan 3 misi keakraban & peliharaan',
    rewardMoney: 250_000,
    rewardRating: 0.25,
    missions: [
      {
        id: 'l4_sidestory',
        label: 'Selesaikan 2 cerita pribadi / Side-Story (ajak ngobrol anak kos langsung)',
        progressText: (st) => `${Math.min(2, ensureStoryProgress(st).completedSideStories.length)}/2`,
        isDone: (st) => ensureStoryProgress(st).completedSideStories.length >= 2,
      },
      {
        id: 'l4_cat',
        label: 'Adopsi peliharaan kos — Kucing / Anjing Pug (HP → Toko Online → Peliharaan)',
        progressText: (st) => (st.hasPetCat || st.hasPetDog ? '1/1' : '0/1'),
        isDone: (st) => Boolean(st.hasPetCat || st.hasPetDog),
      },
      {
        id: 'l4_rating',
        label: 'Capai Rating Kos minimal 3.8',
        progressText: (st) => `★${st.rating.toFixed(1)}/3.8`,
        isDone: (st) => Number(st.rating.toFixed(1)) >= 3.8,
      },
    ],
  }),
  makeChapter({
    id: 5,
    title: 'Level 5: Naik Tingkat ke Lantai 2',
    narrative:
      'Permintaan kamar makin membludak! Buka HP → Toko Online → Renovasi → Ekspansi untuk membangun Ekspansi Lantai 2, lalu isi kasur & ramaikan kamar baru. Dana belum cukup? Ajukan KUR Lantai 2 di m-Banking → Pinjaman!',
    objectiveLabel: 'Selesaikan 2 misi ekspansi Lantai 2',
    rewardMoney: 400_000,
    rewardRating: 0.3,
    missions: [
      {
        id: 'l5_floor2',
        label: 'Bangun Ekspansi Lantai 2 (Toko Online → Renovasi → Ekspansi)',
        progressText: (st) => (st.upgrades.lantai_2 ? '1/1' : '0/1'),
        isDone: (st) => Boolean(st.upgrades.lantai_2),
      },
      {
        id: 'l5_tenants',
        label: 'Miliki minimal 4 penghuni aktif',
        progressText: (st) => `${Math.min(4, st.rooms.filter((r) => r.tenant !== null).length)}/4`,
        isDone: (st) => st.rooms.filter((r) => r.tenant !== null).length >= 4,
      },
    ],
  }),
  makeChapter({
    id: 6,
    title: 'Level 6: Juragan Blok B & Usaha Sampingan',
    narrative:
      'Lahan sebelah kos siap diakuisisi! Beli Lahan Blok B, buka Warung Makan atau Laundry Kiloan, dan layani pelanggan.',
    objectiveLabel: 'Selesaikan 3 misi Blok B & usaha sampingan',
    rewardMoney: 500_000,
    rewardRating: 0.3,
    missions: [
      {
        id: 'l6_blokb',
        label: 'Beli Lahan Baru Blok B (jalan ke trotoar kanan kos & klik papan TANAH DIJUAL)',
        progressText: (st) => (st.upgrades.lahan_baru ? '1/1' : '0/1'),
        isDone: (st) => Boolean(st.upgrades.lahan_baru),
      },
      {
        id: 'l6_biz',
        label: 'Buka usaha sampingan Warung / Laundry (HP → Toko Online → Renovasi → Usaha Blok B)',
        progressText: (st) => (st.sideBusiness !== 'none' ? '1/1' : '0/1'),
        isDone: (st) => st.sideBusiness !== 'none',
      },
      {
        id: 'l6_serve',
        label: 'Layani minimal 5 pelanggan Warung/Laundry',
        progressText: (st) => {
          const sp = ensureStoryProgress(st);
          const served =
            (sp.warungServedCount ?? 0) +
            (sp.laundryServedCount ?? 0) +
            (st.laundry?.todayCustomersServed ?? 0);
          return `${Math.min(5, served)}/5`;
        },
        isDone: (st) => {
          const sp = ensureStoryProgress(st);
          const served =
            (sp.warungServedCount ?? 0) +
            (sp.laundryServedCount ?? 0) +
            (st.laundry?.todayCustomersServed ?? 0);
          return served >= 5;
        },
      },
    ],
  }),
  makeChapter({
    id: 7,
    title: 'Level 7: Kalahkan Rival Juragan Somad',
    narrative:
      'Kos sudah besar dan sibuk! Rekrut Kang Ujang, tambah penghuni, dan salip reputasi Kos Megah Seberang.',
    objectiveLabel: 'Selesaikan 3 misi menyaingi rival',
    rewardMoney: 750_000,
    rewardRating: 0.35,
    missions: [
      {
        id: 'l7_staff',
        label: 'Rekrut Kang Ujang sebagai penjaga kos (HP → Toko Online → Staf)',
        progressText: (st) => (st.staffHired ? '1/1' : '0/1'),
        isDone: (st) => Boolean(st.staffHired),
      },
      {
        id: 'l7_tenants',
        label: 'Miliki minimal 6 penghuni aktif',
        progressText: (st) => `${Math.min(6, st.rooms.filter((r) => r.tenant !== null).length)}/6`,
        isDone: (st) => st.rooms.filter((r) => r.tenant !== null).length >= 6,
      },
      {
        id: 'l7_rating',
        label: 'Capai Rating Kos minimal 4.4',
        progressText: (st) => `★${st.rating.toFixed(1)}/4.4`,
        isDone: (st) => Number(st.rating.toFixed(1)) >= 4.4,
      },
    ],
  }),
  makeChapter({
    id: 8,
    title: 'Level 8: Juragan Kos Legendaris',
    narrative:
      'Kosanmu kini jadi kebanggaan se-kecamatan! Penuhi standar tertinggi untuk naik ke jenjang Juragan Master (Level 9–100).',
    objectiveLabel: 'Selesaikan 4 misi juragan legendaris',
    rewardMoney: 1_500_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l8_both',
        label: 'Miliki Ekspansi Lantai 2 & Lahan Blok B (HP → Toko Online → Renovasi → Ekspansi)',
        progressText: (st) => {
          const n = (st.upgrades.lantai_2 ? 1 : 0) + (st.upgrades.lahan_baru ? 1 : 0);
          return `${n}/2`;
        },
        isDone: (st) => Boolean(st.upgrades.lantai_2 && st.upgrades.lahan_baru),
      },
      {
        id: 'l8_tenants',
        label: 'Miliki minimal 7 penghuni aktif',
        progressText: (st) => `${Math.min(7, st.rooms.filter((r) => r.tenant !== null).length)}/7`,
        isDone: (st) => st.rooms.filter((r) => r.tenant !== null).length >= 7,
      },
      {
        id: 'l8_income',
        label: 'Capai total omset minimal Rp 15.000.000',
        progressText: (st) => `${Math.min(15, Math.floor(st.totalEarned / 1_000_000))}/15jt`,
        isDone: (st) => st.totalEarned >= 15_000_000,
      },
      {
        id: 'l8_rating',
        label: 'Capai Rating Kos minimal 4.8',
        progressText: (st) => `★${st.rating.toFixed(1)}/4.8`,
        isDone: (st) => Number(st.rating.toFixed(1)) >= 4.8,
      },
    ],
  }),
  makeChapter({
    id: 9,
    title: 'Level 9: Renovasi Kolam Koi Mewah',
    narrative:
      'Zona Kedua (Blok B) sudah di tangan! Bongkar kolam lama di kiri dan bangun Kolam Koi Mewah Tengah sebagai ikon kosanmu.',
    objectiveLabel: 'Bangun Kolam Koi Mewah & tambah penghuni',
    rewardMoney: 650_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l9_kolam',
        label: 'Bangun Kolam Koi Mewah Tengah (HP → Toko Online → Renovasi → Fasad & Taman)',
        progressText: (st) => (st.upgrades.kolam_mewah ? '1/1' : '0/1'),
        isDone: (st) => Boolean(st.upgrades.kolam_mewah),
      },
      {
        id: 'l9_side',
        label: 'Selesaikan minimal 4 cerita pribadi / Side-Story (ajak ngobrol anak kos)',
        progressText: (st) => `${Math.min(4, ensureStoryProgress(st).completedSideStories.length)}/4`,
        isDone: (st) => ensureStoryProgress(st).completedSideStories.length >= 4,
      },
    ],
  }),
  makeChapter({
    id: 10,
    title: 'Level 10: Menara Kembar Blok B',
    narrative:
      'Antrean pencari kos makin panjang setelah Kolam Koi viral! Bangun Lantai 2 Blok B (Kamar 303–304) untuk kapasitas 12 kamar.',
    objectiveLabel: 'Ekspansi Lantai 2 Blok B & ramaikan kamar',
    rewardMoney: 900_000,
    rewardRating: 0.25,
    missions: [
      {
        id: 'l10_b2',
        label: 'Bangun Ekspansi Lantai 2 Blok B (HP → Toko Online → Renovasi → Ekspansi)',
        progressText: (st) => (st.upgrades.blok_b_lantai_2 ? '1/1' : '0/1'),
        isDone: (st) => Boolean(st.upgrades.blok_b_lantai_2),
      },
      {
        id: 'l10_occ',
        label: 'Miliki minimal 9 penghuni aktif',
        progressText: (st) => `${Math.min(9, st.rooms.filter((r) => r.tenant !== null).length)}/9`,
        isDone: (st) => st.rooms.filter((r) => r.tenant !== null).length >= 9,
      },
    ],
  }),
  makeChapter({
    id: 11,
    title: 'Level 11: Kunjungan Vlogger & Viral Sekota',
    narrative:
      'Seorang vlogger properti penasaran dengan kosanmu yang punya taman, kolam mewah, dan usaha sampingan ramai!',
    objectiveLabel: 'Buktikan layanan prima ke warga & pelanggan',
    rewardMoney: 800_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l11_served',
        label: 'Layani total 15 pelanggan Warung/Laundry',
        progressText: (st) => {
          const sp = ensureStoryProgress(st);
          const served = (sp.warungServedCount ?? 0) + (sp.laundryServedCount ?? 0) + (st.laundry?.todayCustomersServed ?? 0);
          return `${Math.min(15, served)}/15`;
        },
        isDone: (st) => {
          const sp = ensureStoryProgress(st);
          return (sp.warungServedCount ?? 0) + (sp.laundryServedCount ?? 0) + (st.laundry?.todayCustomersServed ?? 0) >= 15;
        },
      },
      {
        id: 'l11_greet',
        label: 'Sapa total 10 warga sekitar',
        progressText: (st) => `${Math.min(10, ensureStoryProgress(st).passersbyGreetedCount ?? 0)}/10`,
        isDone: (st) => (ensureStoryProgress(st).passersbyGreetedCount ?? 0) >= 10,
      },
    ],
  }),
  makeChapter({
    id: 12,
    title: 'Level 12: Harmoni Keluarga Besar Kos',
    narrative:
      'Dengan hampir semua kamar terisi, keakraban Juragan dengan anak kos jadi kunci agar semua betah jangka panjang.',
    objectiveLabel: 'Dengarkan 6 Side-Story & jaga 10 penghuni',
    rewardMoney: 1_000_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l12_side',
        label: 'Selesaikan minimal 6 cerita pribadi / Side-Story (ajak ngobrol anak kos)',
        progressText: (st) => `${Math.min(6, ensureStoryProgress(st).completedSideStories.length)}/6`,
        isDone: (st) => ensureStoryProgress(st).completedSideStories.length >= 6,
      },
      {
        id: 'l12_occ',
        label: 'Miliki minimal 10 penghuni aktif',
        progressText: (st) => `${Math.min(10, st.rooms.filter((r) => r.tenant !== null).length)}/10`,
        isDone: (st) => st.rooms.filter((r) => r.tenant !== null).length >= 10,
      },
    ],
  }),
  makeChapter({
    id: 13,
    title: 'Level 13: Lomba Kos Terbaik se-Kecamatan',
    narrative:
      'Pak RT mendaftarkan kosanmu ke Lomba Indekos Bersih & Estetik tingkat Kecamatan! Pastikan semua fasilitas puncak aktif.',
    objectiveLabel: 'Lengkapi fasilitas unggulan & omset Rp 25jt',
    rewardMoney: 1_200_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l13_income',
        label: 'Capai total omset minimal Rp 25.000.000',
        progressText: (st) => `${Math.min(25, Math.floor(st.totalEarned / 1_000_000))}/25jt`,
        isDone: (st) => st.totalEarned >= 25_000_000,
      },
      {
        id: 'l13_pets',
        label: 'Adopsi Kucing & Anjing Pug sebagai maskot kos (HP → Toko Online → Peliharaan)',
        progressText: (st) => `${(st.hasPetCat ? 1 : 0) + (st.hasPetDog ? 1 : 0)}/2`,
        isDone: (st) => Boolean(st.hasPetCat && st.hasPetDog),
      },
    ],
  }),
  makeChapter({
    id: 14,
    title: 'Level 14: Kerajaan Bisnis Terpadu',
    narrative:
      'Kos, Warung, dan Laundry kini berjalan bak ekosistem bisnis mandiri yang disegani para pengusaha muda sekitar.',
    objectiveLabel: 'Layani 25 pelanggan & selesaikan 5 keluhan',
    rewardMoney: 1_400_000,
    rewardRating: 0.2,
    missions: [
      {
        id: 'l14_served',
        label: 'Layani total 25 pelanggan Warung/Laundry',
        progressText: (st) => {
          const sp = ensureStoryProgress(st);
          const served = (sp.warungServedCount ?? 0) + (sp.laundryServedCount ?? 0) + (st.laundry?.todayCustomersServed ?? 0);
          return `${Math.min(25, served)}/25`;
        },
        isDone: (st) => {
          const sp = ensureStoryProgress(st);
          return (sp.warungServedCount ?? 0) + (sp.laundryServedCount ?? 0) + (st.laundry?.todayCustomersServed ?? 0) >= 25;
        },
      },
      {
        id: 'l14_comp',
        label: 'Selesaikan total 5 keluhan atau perbaikan kamar',
        progressText: (st) => `${Math.min(5, ensureStoryProgress(st).complaintsResolvedCount)}/5`,
        isDone: (st) => ensureStoryProgress(st).complaintsResolvedCount >= 5,
      },
    ],
  }),
  makeChapter({
    id: 15,
    title: 'Level 15: Taipan Properti Nusantara',
    narrative:
      'Dari kos 3 kamar kumuh warisan keluarga, kini namamu melegenda di seluruh kota! Siap menembus puncak Master Level 16–100.',
    objectiveLabel: 'Tembus omset Rp 35jt & Rating 4.9',
    rewardMoney: 2_000_000,
    rewardRating: 0.25,
    missions: [
      {
        id: 'l15_income',
        label: 'Capai total omset minimal Rp 35.000.000',
        progressText: (st) => `${Math.min(35, Math.floor(st.totalEarned / 1_000_000))}/35jt`,
        isDone: (st) => st.totalEarned >= 35_000_000,
      },
      {
        id: 'l15_rating',
        label: 'Capai Rating Kos minimal 4.9',
        progressText: (st) => `★${st.rating.toFixed(1)}/4.9`,
        isDone: (st) => Number(st.rating.toFixed(1)) >= 4.9,
      },
      {
        id: 'l15_side',
        label: 'Selesaikan minimal 8 cerita pribadi / Side-Story (ajak ngobrol anak kos)',
        progressText: (st) => `${Math.min(8, ensureStoryProgress(st).completedSideStories.length)}/8`,
        isDone: (st) => ensureStoryProgress(st).completedSideStories.length >= 8,
      },
    ],
  }),
];

const MASTER_TIER_TITLES = [
  'Pengusaha Kos Mandiri',
  'Bos Properti Kecamatan',
  'Juragan Kos Favorit Kota',
  'Taipan Indekos Nusantara',
  'Raja Properti & Usaha',
  'Sultan Kosan Sejati',
  'Konglomerat Properti Kos',
];

/** Narasi cadangan per jenjang untuk level master yang tidak punya beat khusus */
const MASTER_TIER_NARRATIVES = [
  'Kosmu sudah berdiri sendiri. Sekarang soal menjaga ritme: sewa lancar, penghuni betah, dan kas tidak bocor.',
  'Nama kosmu mulai disebut di rapat kecamatan. Jaga kualitas pelayanan supaya kepercayaan warga tidak hilang.',
  'Pencari kos se-kota sudah tahu kosmu. Tinggal pertahankan fasilitas dan kebersihan setiap hari.',
  'Bisnis kosmu sudah sebesar ini — sekarang soal sistem: staf, jadwal, dan perawatan yang jalan tanpa kamu awasi terus.',
  'Properti dan usaha sampinganmu saling menopang. Fokus ke efisiensi biaya dan kepuasan penghuni.',
  'Kamu bukan lagi pemilik kos biasa, tapi penggerak ekonomi kampung. Jaga nama baik dan hubungan dengan warga.',
  'Semua mata tertuju ke kosmu sebagai contoh. Tinggal satu hal: buktikan warisan ini tetap hangat sampai akhir.',
];

/** Cerita nyata untuk Level 16-40, supaya tidak langsung jadi template angka */
const EARLY_MASTER_BEATS: Record<number, { title: string; narrative: string; objective: string }> = {
  16: {
    title: 'Papan Nama Baru & Fasad Kebanggaan',
    narrative:
      'Kosmu mulai dikenal se-kecamatan. Pak RT menantangmu memasang papan nama permanen & merapikan fasad depan biar tamu pertama langsung jatuh hati.',
    objective: 'Rapikan fasad & sambut 3 calon penghuni baru',
  },
  17: {
    title: 'Antrean di Gerbang & Sistem Booking',
    narrative:
      'Pencari kos mulai antre di gerbang tiap sore. Kamu harus mulai mengatur jadwal survei kamar biar tidak bentrok dengan jam tenang anak kos.',
    objective: 'Layani 5 calon penghuni & jaga ketenangan kos',
  },
  18: {
    title: 'Kolam Koi & Teras Jadi Spot Foto',
    narrative:
      'Teras kosmu jadi tempat foto favorit warga sekitar. Jaga kebersihan & keindahan taman supaya kos makin viral tanpa biaya iklan.',
    objective: 'Bersihkan halaman & capai Rating 4.4',
  },
  19: {
    title: 'Kerja Sama Warung & Katering Kampung',
    narrative:
      'Bu Dewi menawarkan kerja sama katering untuk anak kos. Kalau cocok, Warung kosmu bisa menyediakan menu harian tetap.',
    objective: 'Layani 30 pelanggan Warung/Laundry',
  },
  20: {
    title: 'Ujian: Kos Seberang Pasang Tarif Murah',
    narrative:
      'Kos Melati di seberang banting harga untuk merebut pencari kos. Kamu harus memilih: ikut turunkan harga atau pertahankan kualitas pelayanan.',
    objective: 'Pertahankan minimal 8 penghuni & Rating 4.5',
  },
  21: {
    title: 'Warga Minta Kos Ikut Kerja Bakti',
    narrative:
      'RT 04 mengadakan kerja bakti besar-besaran. Ikut turun atau cukup kirim konsumsi — pilihanmu memengaruhi reputasi kos di mata warga.',
    objective: 'Selesaikan 3 kegiatan warga & jaga reputasi',
  },
  22: {
    title: 'Anak Kos Baru dari Luar Kota',
    narrative:
      'Musim mahasiswa baru datang! Banyak anak rantau mencari kos. Siapkan kamar-kamar kosong biar tidak kehilangan momentum.',
    objective: 'Isi minimal 10 kamar & sapa 15 warga',
  },
  23: {
    title: 'Perbaikan Besar: Atap & Saluran Air',
    narrative:
      'Musim hujan mulai datang. Atap & saluran air kos butuh perhatian sebelum ada yang bocor dan mengeluh di grup WA.',
    objective: 'Selesaikan 6 perbaikan & jaga kepuasan penghuni',
  },
  24: {
    title: 'Kos Mulai Punya Staf Tetap',
    narrative:
      'Kang Ujang dan Mbak Rini mulai kewalahan. Waktunya memikirkan pembagian tugas & kesejahteraan staf kos.',
    objective: 'Rekrut staf kedua & capai omset Rp 42 juta',
  },
  25: {
    title: 'Rapat Warga: Kos Jadi Percontohan',
    narrative:
      'Pak RT mengusulkan kosmu jadi percontohan RT 04. Semua mata tertuju pada kebersihan, keamanan, dan keramahan kosanmu.',
    objective: 'Capai Rating 4.6 & reputasi 80',
  },
  26: {
    title: 'Anak Kos Minta Fasilitas Bersama',
    narrative:
      'Penghuni mengusulkan dispenser, jemuran, dan WiFi bersama. Keputusanmu menentukan kenyamanan jangka panjang mereka.',
    objective: 'Pasang 2 fasilitas bersama & layani 35 pelanggan',
  },
  27: {
    title: 'Lomba Kebersihan Tingkat Kelurahan',
    narrative:
      'Kosmu didaftarkan lomba kebersihan kelurahan. Juri akan datang melihat halaman, kamar, dan keramahan penghuni.',
    objective: 'Bersihkan semua sampah & capai Rating 4.7',
  },
  28: {
    title: 'Kos Seberang Bangkrut & Lahan Kosong',
    narrative:
      'Kos Melati mulai sepi. Lahan di seberang ditawarkan kepadamu — peluang ekspansi besar kalau kamu siap menanggung risikonya.',
    objective: 'Siapkan dana Rp 20 juta & tahan Rating 4.7',
  },
  29: {
    title: 'Kontrak Kerja Sama dengan Kampus',
    narrative:
      'Kampus sekitar menawarkan kerja sama penyediaan kos mahasiswa. Syaratnya ketat: kebersihan, keamanan, dan laporan penghuni rapi.',
    objective: 'Selesaikan 8 keluhan & isi 11 kamar',
  },
  30: {
    title: 'Juragan Kini Jadi Panutan Kecamatan',
    narrative:
      'Namamu mulai disebut di rapat kecamatan. Jaga warisan kos ini tetap hangat, atau kejar ekspansi berikutnya menuju Level 31-100.',
    objective: 'Capai omset Rp 46 juta & Rating 4.8',
  },
  31: {
    title: 'Kos Mulai Dikenal Se-Kota',
    narrative:
      'Antrean pencari kos makin panjang setelah kolam koi viral. Warga kota mulai membandingkan kosmu dengan kos besar di pusat kota.',
    objective: 'Isi 12 kamar & sapa 20 warga',
  },
  32: {
    title: 'Tawaran Kerja Sama Katering Kampus',
    narrative:
      'Katering kampus menawarkan kerja sama penyediaan makan anak kos. Keputusanmu menentukan pemasukan Warung jangka panjang.',
    objective: 'Layani 45 pelanggan Warung/Laundry',
  },
  33: {
    title: 'Musim Liburan & Kos Sepi',
    narrative:
      'Libur semester bikin sebagian anak kos pulang kampung. Kamu harus jaga kas tetap sehat dan kamar tidak kosong terlalu lama.',
    objective: 'Pertahankan 8 penghuni & omset Rp 49 juta',
  },
  34: {
    title: 'Renovasi Besar: Fasad & Papan Nama Baru',
    narrative:
      'Pak RT menyarankan renovasi fasad depan biar kos makin terlihat megah dari jalan raya. Warga ikut menilai hasilnya.',
    objective: 'Pasang fasad mewah & capai Rating 4.8',
  },
  35: {
    title: 'Anak Kos Minta Fasilitas Gym Kecil',
    narrative:
      'Penghuni yang rajin olahraga minta area gym sederhana di halaman. Bisa jadi daya tarik baru buat pencari kos.',
    objective: 'Bangun dekor halaman & isi 12 kamar',
  },
  36: {
    title: 'Banjir Musim Hujan & Saluran Air',
    narrative:
      'Hujan deras kembali datang. Saluran air & talang kos perlu dirawat sebelum ada yang bocor dan mengeluh.',
    objective: 'Selesaikan 8 perbaikan & jaga kepuasan penghuni',
  },
  37: {
    title: 'Kos Seberang Buka Cabang Baru',
    narrative:
      'Kos Melati membuka cabang di sisi lain jalan. Persaingan makin ketat — kamu harus pertahankan pelayanan & harga.',
    objective: 'Pertahankan Rating 4.6 & 10 penghuni',
  },
  38: {
    title: 'Pak RT Pensiun & Pengurus Baru',
    narrative:
      'Pak RT Hendra mulai pensiun dan pengurus baru RT 04 akan menilai kosmu. Jaga hubungan baik warga & kebersihan lingkungan.',
    objective: 'Selesaikan 4 kegiatan warga & jaga reputasi',
  },
  39: {
    title: 'Lomba Kos Terbaik Tingkat Kota',
    narrative:
      'Kosmu masuk nominasi lomba kos terbaik tingkat kota! Juri akan melihat fasilitas, kebersihan, dan kenyamanan penghuni.',
    objective: 'Bersihkan semua sampah & capai Rating 4.8',
  },
  40: {
    title: 'Juragan Properti Sejati',
    narrative:
      'Dari kos kumuh warisan, kosmu kini jadi rujukan se-kota. Kamu bisa terus ekspansi, atau jaga warisan ini tetap hangat menuju Level 41-100.',
    objective: 'Capai omset Rp 54 juta & Rating 4.9',
  },
};

/**
 * Beat cerita untuk Level 41-100, satu tiap 5 level.
 * Level di antaranya memakai MASTER_TIER_NARRATIVES sesuai jenjangnya,
 * jadi tidak ada lagi puluhan level dengan teks yang sama persis.
 */
const LATE_MASTER_BEATS: Record<number, { title: string; narrative: string; objective: string }> = {
  45: {
    title: 'Tawaran Mengelola Kos Gang Seberang',
    narrative:
      'Nama kosmu mulai dikenal di kecamatan. Ada tawaran mengelola rumah kos kosong di gang seberang, tapi butuh modal dan tenaga ekstra.',
    objective: 'Capai omset Rp 58 juta & isi 11 kamar',
  },
  50: {
    title: 'Syukuran Setengah Abad RT 04',
    narrative:
      'Warga RT 04 mengusulkan syukuran kecil-kecilan untuk kosmu yang makin ramai. Kesempatan menjaga hubungan baik sekaligus promosi gratis.',
    objective: 'Selesaikan 6 kegiatan warga & Rating 4.7',
  },
  55: {
    title: 'Kang Ujang & Mbak Rini Minta Kenaikan Upah',
    narrative:
      'Kedua staf sudah setahun bekerja hampir tanpa libur panjang. Mereka berharap upah naik — kalau diabaikan, pelayanan bisa melorot.',
    objective: 'Pertahankan 12 penghuni & kepuasan rata-rata 75%',
  },
  60: {
    title: 'Musim Wisuda & Kamar Mulai Kosong',
    narrative:
      'Penghuni angkatan lama wisuda lalu pindah kerja. Kamar akan banyak kosong kalau kamu tidak cepat mencari pengganti.',
    objective: 'Isi ulang 4 kamar kosong dalam 20 hari',
  },
  65: {
    title: 'Kos Melati Menawar Bagi Hasil',
    narrative:
      'Rival lama mengajak kerja sama: dia urus gedung, kamu urus pelayanan. Menarik, tapi reputasimu ikut jadi taruhannya.',
    objective: 'Capai Rating 4.8 & omset Rp 73 juta',
  },
  70: {
    title: 'Warung & Laundry Mulai Banjir Pelanggan',
    narrative:
      'Pelanggan Warung Pecel mulai berdatangan dari luar komplek. Usaha sampinganmu sudah waktunya punya cabang sendiri.',
    objective: 'Layani 120 pelanggan Warung/Laundry',
  },
  75: {
    title: 'Kos Jadi Lokasi Foto Warga',
    narrative:
      'Taman dan fasadmu sering dipakai foto prewedding warga. Bisa jadi pemasukan baru — asal tidak mengganggu kenyamanan penghuni.',
    objective: 'Pasang 3 dekor halaman & jaga Rating 4.8',
  },
  80: {
    title: 'Investor Masuk, Minta Jatah Suara',
    narrative:
      'Seorang investor properti tertarik menanam modal besar, tapi dia minta ikut menentukan keputusan kos. Hati-hati memilih.',
    objective: 'Kumpulkan omset Rp 85 juta & 12 penghuni',
  },
  85: {
    title: 'Komplek Ramai, Penghuni Komplain Bising',
    narrative:
      'Kendaraan yang lewat makin padat. Penghuni mengeluh bising dan minta kamar lebih kedap suara.',
    objective: 'Selesaikan 10 perbaikan & kepuasan 80%',
  },
  90: {
    title: 'Masuk Nominasi Juragan Kos Nasional',
    narrative:
      'Kosmu masuk daftar peserta lomba tingkat nasional. Juri menilai dari cerita, fasilitas, sampai kepuasan penghuni.',
    objective: 'Capai Rating 4.9 & omset Rp 92 juta',
  },
  95: {
    title: 'Kos Warisan untuk Generasi Kedua',
    narrative:
      'Keluarga mulai membicarakan siapa yang meneruskan kos ini. Kamu ingin membuktikan warisan ini ada di tangan yang tepat.',
    objective: 'Pertahankan 12 penghuni aktif & 3 alumni',
  },
  100: {
    title: 'Legenda Kosan: Seratus Level',
    narrative:
      'Dari kos kumuh warisan sampai jadi legenda se-kota. Warga, penghuni, dan staf menunggu pidato singkatmu di halaman.',
    objective: 'Capai Rating 5.0 & omset Rp 100 juta',
  },
};

function buildBeatMissions(level: number, objective: string): StoryMission[] {
  const out: StoryMission[] = [];
  const lower = objective.toLowerCase();

  const omsetMatch = objective.match(/omset\s+Rp\s*(\d+(?:[.,]\d+)?)\s*juta/i);
  if (omsetMatch) {
    const jt = Number(omsetMatch[1].replace(',', '.'));
    const target = Math.round(jt * 1_000_000);
    out.push({
      id: `l${level}_income`,
      label: `Capai total omset Rp ${jt} juta`,
      progressText: (st) => `${Math.min(jt, st.totalEarned / 1_000_000).toFixed(1)}/${jt}jt`,
      isDone: (st) => st.totalEarned >= target,
    });
  }

  const cashMatch = objective.match(/dana\s+Rp\s*(\d+(?:[.,]\d+)?)\s*juta/i);
  if (cashMatch) {
    const jt = Number(cashMatch[1].replace(',', '.'));
    const target = Math.round(jt * 1_000_000);
    out.push({
      id: `l${level}_cash`,
      label: `Siapkan saldo kas Rp ${jt} juta`,
      progressText: (st) => `${Math.min(jt, Math.max(0, st.money) / 1_000_000).toFixed(1)}/${jt}jt`,
      isDone: (st) => st.money >= target,
    });
  }

  const ratingMatch = objective.match(/Rating\s+(\d+(?:[.,]\d+)?)/i);
  if (ratingMatch) {
    const targetRating = Number(ratingMatch[1].replace(',', '.'));
    out.push({
      id: `l${level}_rating`,
      label: `Capai Rating kos minimal ${targetRating.toFixed(1)}★`,
      progressText: (st) => `${Math.min(targetRating, st.rating).toFixed(1)}/${targetRating.toFixed(1)}★`,
      isDone: (st) => Number(st.rating.toFixed(1)) >= targetRating,
    });
  }

  const decorMatch = objective.match(/(\d+)\s+dekor/i);
  const decorCount = decorMatch ? Number(decorMatch[1]) : lower.includes('dekor halaman') ? 1 : 0;
  if (decorCount > 0) {
    const getDecor = (st: GameState) =>
      Object.values(st.yardDecor ?? {}).filter(Boolean).length + (st.customPlants?.length ?? 0);
    out.push({
      id: `l${level}_decor`,
      label: `Pasang minimal ${decorCount} dekor/tanaman halaman (HP → Toko Online → Dekor & Cat)`,
      progressText: (st) => `${Math.min(decorCount, getDecor(st))}/${decorCount}`,
      isDone: (st) => getDecor(st) >= decorCount,
    });
  }

  if (lower.includes('rapikan fasad')) {
    const isDone = (st: GameState) =>
      Boolean(st.bannerInstalled || (st.exteriorPaint && st.exteriorPaint !== 'default') || st.upgrades.fasad_mewah);
    out.push({
      id: `l${level}_facade`,
      label: 'Rapikan fasad depan (pasang spanduk pagar / cat luar / Fasad Mewah di Toko Online → Renovasi)',
      progressText: (st) => (isDone(st) ? '1/1' : '0/1'),
      isDone,
    });
  }

  if (lower.includes('fasad mewah')) {
    const isDone = (st: GameState) => Boolean(st.upgrades.fasad_mewah);
    out.push({
      id: `l${level}_fasad_mewah`,
      label: 'Pasang upgrade Fasad Mewah kos (HP → Toko Online → Renovasi → Fasad & Taman)',
      progressText: (st) => (isDone(st) ? '1/1' : '0/1'),
      isDone,
    });
  }

  const sharedFacMatch = objective.match(/(\d+)\s+fasilitas\s+bersama/i);
  if (sharedFacMatch) {
    const count = Number(sharedFacMatch[1]);
    const sharedKeys = [
      'rak_sepatu',
      'dispenser_bersama',
      'jemuran_bersama',
      'wifi_pro',
      'cctv_gerbang',
      'talang_air',
      'mcb_baru',
      'taman_mewah',
      'kolam_mewah',
      'laundry_mewah',
    ] as const;
    const getSharedCount = (st: GameState) =>
      sharedKeys.filter((k) => Boolean(st.upgrades[k])).length;
    out.push({
      id: `l${level}_shared_facilities`,
      label: `Pasang minimal ${count} fasilitas bersama (HP → Toko Online → Renovasi → Fasilitas)`,
      progressText: (st) => `${Math.min(count, getSharedCount(st))}/${count}`,
      isDone: (st) => getSharedCount(st) >= count,
    });
  }

  if (lower.includes('bersihkan')) {
    out.push({
      id: `l${level}_clean`,
      label: 'Bersihkan semua sampah di kosan (klik sampah atau pakai Sapu di teras)',
      progressText: (st) => {
        const active = st.trashSpots.filter((s) => s.active).length;
        return active === 0 ? 'Bersih' : `Sisa ${active}`;
      },
      isDone: (st) => st.trashSpots.filter((s) => s.active).length === 0,
    });
  }

  const satMatch = objective.match(/kepuasan(?:\s+rata-rata)?\s+(\d+)%/i);
  if (satMatch) {
    const pct = Number(satMatch[1]);
    const avgSat = (st: GameState) => {
      const occ = st.rooms.filter((r) => r.tenant !== null);
      if (occ.length === 0) return 0;
      return Math.round(occ.reduce((s, r) => s + (r.tenant!.satisfaction ?? 74), 0) / occ.length);
    };
    out.push({
      id: `l${level}_satisfaction`,
      label: `Jaga kepuasan rata-rata penghuni ≥ ${pct}%`,
      progressText: (st) => `${avgSat(st)}%/${pct}%`,
      isDone: (st) => avgSat(st) >= pct,
    });
  }

  const alumniMatch = objective.match(/(\d+)\s+alumni/i);
  if (alumniMatch) {
    const count = Number(alumniMatch[1]);
    out.push({
      id: `l${level}_alumni`,
      label: `Miliki minimal ${count} alumni kos`,
      progressText: (st) => `${Math.min(count, ensureStoryProgress(st).alumni?.length ?? 0)}/${count}`,
      isDone: (st) => (ensureStoryProgress(st).alumni?.length ?? 0) >= count,
    });
  }

  if (lower.includes('rekrut staf')) {
    const isDone = (st: GameState) => Boolean(st.staffHired && st.laundryStaffHired);
    out.push({
      id: `l${level}_staff`,
      label: 'Rekrut kedua staf — Kang Ujang & Mbak Rini (HP → Toko Online → Staf)',
      progressText: (st) => `${(st.staffHired ? 1 : 0) + (st.laundryStaffHired ? 1 : 0)}/2`,
      isDone,
    });
  }

  const servedMatch = objective.match(/(\d+)\s+pelanggan/i);
  if (servedMatch) {
    const count = Number(servedMatch[1]);
    const getServed = (st: GameState) => {
      const sp = ensureStoryProgress(st);
      return (sp.warungServedCount ?? 0) + (sp.laundryServedCount ?? 0) + (st.laundry?.todayCustomersServed ?? 0);
    };
    out.push({
      id: `l${level}_served`,
      label: `Layani total ${count} pelanggan Warung/Laundry`,
      progressText: (st) => `${Math.min(count, getServed(st))}/${count}`,
      isDone: (st) => getServed(st) >= count,
    });
  }

  const complaintMatch = objective.match(/(\d+)\s+(?:perbaikan|keluhan)/i);
  if (complaintMatch) {
    const count = Number(complaintMatch[1]);
    out.push({
      id: `l${level}_complaints`,
      label: `Selesaikan total ${count} keluhan/perbaikan`,
      progressText: (st) => `${Math.min(count, ensureStoryProgress(st).complaintsResolvedCount)}/${count}`,
      isDone: (st) => ensureStoryProgress(st).complaintsResolvedCount >= count,
    });
  }

  const communityMatch = objective.match(/selesaikan\s+(\d+)\s+kegiatan\s+warga/i);
  if (communityMatch) {
    const count = Number(communityMatch[1]);
    const getCommunity = (st: GameState) => {
      const sp = ensureStoryProgress(st);
      return (sp.passersbyGreetedCount ?? 0) + (sp.communityEventsDone ?? 0);
    };
    out.push({
      id: `l${level}_community`,
      label: `Sapa warga / ikut kerja bakti total ${count}×`,
      progressText: (st) => `${Math.min(count, getCommunity(st))}/${count}`,
      isDone: (st) => getCommunity(st) >= count,
    });
  } else {
    const greetMatch = objective.match(/sapa\s+(\d+)\s+warga/i);
    if (greetMatch) {
      const count = Number(greetMatch[1]);
      out.push({
        id: `l${level}_greet`,
        label: `Sapa/bantu total ${count} warga sekitar`,
        progressText: (st) => `${Math.min(count, ensureStoryProgress(st).passersbyGreetedCount ?? 0)}/${count}`,
        isDone: (st) => (ensureStoryProgress(st).passersbyGreetedCount ?? 0) >= count,
      });
    }
  }

  const refillMatch = objective.match(/isi\s+ulang\s+(\d+)\s+kamar/i);
  if (refillMatch) {
    const extra = Number(refillMatch[1]);
    const targetServed = 12 + extra;
    out.push({
      id: `l${level}_refill`,
      label: `Isi ulang kamar (total ${targetServed} penghuni dilayani)`,
      progressText: (st) => `${Math.min(targetServed, st.tenantsServed)}/${targetServed}`,
      isDone: (st) => st.tenantsServed >= targetServed,
    });
  } else {
    const tenantMatch = objective.match(/(?:minimal\s+|isi\s+|pertahankan\s+|&\s*)(\d+)\s+(?:penghuni|kamar)/i);
    if (tenantMatch) {
      const count = Math.min(12, Number(tenantMatch[1]));
      // Objective bisa berarti "isi kamar kosong" atau "pertahankan penghuni" — misinya
      // "minimal N kamar terisi", jadi tetap masuk akal untuk dua-duanya.
      out.push({
        id: `l${level}_tenants`,
        label: `Pastikan minimal ${count} kamar terisi penghuni`,
        progressText: (st) => `${Math.min(count, st.rooms.filter((r) => r.tenant !== null).length)}/${count}`,
        isDone: (st) => st.rooms.filter((r) => r.tenant !== null).length >= count,
      });
    } else {
      const prospectMatch = objective.match(/(?:sambut|layani)\s+(\d+)\s+calon penghuni/i);
      if (prospectMatch) {
        const count = Number(prospectMatch[1]);
        out.push({
          id: `l${level}_prospects`,
          label: `Terima/layani total ${count} penghuni di kos`,
          progressText: (st) => `${Math.min(count, st.tenantsServed)}/${count}`,
          isDone: (st) => st.tenantsServed >= count,
        });
      }
    }
  }

  return out;
}

function buildMasterLevel(level: number): StoryChapter {
  const step = Math.max(1, level - CORE_LEVELS.length);
  const tierIdx = Math.min(MASTER_TIER_TITLES.length - 1, Math.floor((step - 1) / 13));
  const beat = EARLY_MASTER_BEATS[level] ?? LATE_MASTER_BEATS[level];
  const titleName = level === MAX_STORY_LEVEL ? 'Legenda Abadi Juragan Kos' : MASTER_TIER_TITLES[tierIdx];
  const title = beat ? `Level ${level}: ${beat.title}` : `Level ${level}: ${titleName}`;
  const narrative = beat ? beat.narrative : MASTER_TIER_NARRATIVES[tierIdx];
  // Smooth income curve from Rp 36 jt (Lv.16) to Rp 100 jt (Lv.100) so it matches late milestones
  const targetIncome = Math.round((35 + (step / 85) * 65) * 2) * 500_000;
  const targetGreets = 10 + step * 2;
  const targetServed = 25 + step * 3;
  const targetComplaints = 5 + Math.ceil(step * 0.5);
  const targetDays = 14 + step * 2;
  const targetTenants = Math.min(12, 9 + Math.floor(step / 8));

  const m1: StoryMission = {
    id: `l${level}_income`,
    label: `Capai total omset Rp ${(targetIncome / 1_000_000).toFixed(1).replace('.0', '')} juta`,
    progressText: (st) => `${Math.min(targetIncome / 1_000_000, st.totalEarned / 1_000_000).toFixed(1)}/${(targetIncome / 1_000_000).toFixed(1)}jt`,
    isDone: (st) => st.totalEarned >= targetIncome,
  };

  const m2: StoryMission =
    step % 2 === 1
      ? {
          id: `l${level}_greet`,
          label: `Sapa total ${targetGreets} warga yang lewat di depan kos`,
          progressText: (st) => `${Math.min(targetGreets, ensureStoryProgress(st).passersbyGreetedCount ?? 0)}/${targetGreets}`,
          isDone: (st) => (ensureStoryProgress(st).passersbyGreetedCount ?? 0) >= targetGreets,
        }
      : {
          id: `l${level}_served`,
          label: `Layani total ${targetServed} pelanggan Warung/Laundry`,
          progressText: (st) => {
            const sp = ensureStoryProgress(st);
            const served =
              (sp.warungServedCount ?? 0) +
              (sp.laundryServedCount ?? 0) +
              (st.laundry?.todayCustomersServed ?? 0);
            return `${Math.min(targetServed, served)}/${targetServed}`;
          },
          isDone: (st) => {
            const sp = ensureStoryProgress(st);
            const served =
              (sp.warungServedCount ?? 0) +
              (sp.laundryServedCount ?? 0) +
              (st.laundry?.todayCustomersServed ?? 0);
            return served >= targetServed;
          },
        };

  const m3: StoryMission =
    step % 3 === 0
      ? {
          id: `l${level}_complaints`,
          label: `Selesaikan total ${targetComplaints} keluhan/perbaikan`,
          progressText: (st) => `${Math.min(targetComplaints, ensureStoryProgress(st).complaintsResolvedCount)}/${targetComplaints}`,
          isDone: (st) => ensureStoryProgress(st).complaintsResolvedCount >= targetComplaints,
        }
      : step % 3 === 1
        ? {
            id: `l${level}_tenants`,
            label: `Pertahankan minimal ${targetTenants} penghuni aktif`,
            progressText: (st) => `${Math.min(targetTenants, st.rooms.filter((r) => r.tenant !== null).length)}/${targetTenants}`,
            isDone: (st) => st.rooms.filter((r) => r.tenant !== null).length >= targetTenants,
          }
        : {
            id: `l${level}_days`,
            label: `Kelola kosan hingga Hari ke-${targetDays}`,
            progressText: (st) => `Hari ${Math.min(targetDays, st.day)}/${targetDays}`,
            isDone: (st) => st.day >= targetDays,
          };

  const beatMissions = beat ? buildBeatMissions(level, beat.objective) : [];
  const missions = beatMissions.length > 0 ? beatMissions : [m1, m2, m3];

  const rewardMoney = 300_000 + Math.min(2_500_000, step * 50_000);
  return makeChapter({
    id: level,
    title,
    narrative,
    objectiveLabel: beat ? beat.objective : `Selesaikan 3 misi kenaikan Level ${level}`,
    rewardMoney,
    rewardRating: 0.1,
    missions,
  });
}

export const STORY_CHAPTERS: StoryChapter[] = [
  ...CORE_LEVELS,
  ...Array.from({ length: MAX_STORY_LEVEL - CORE_LEVELS.length }, (_, idx) =>
    buildMasterLevel(CORE_LEVELS.length + 1 + idx)
  ),
];

export function getActiveChapter(state: GameState): StoryChapter | null {
  const sp = ensureStoryProgress(state);
  return STORY_CHAPTERS.find((c) => !sp.claimedChapters.includes(c.id)) ?? null;
}

export function getCurrentPlayerLevel(state: GameState): number {
  const active = getActiveChapter(state);
  return active ? active.id : MAX_STORY_LEVEL;
}

export const TENANT_SIDE_STORIES: SideStoryDef[] = [
  {
    id: 'skripsi_begadang',
    title: 'Kisah Skripsi Begadang',
    intro: (name, roomId) =>
      `"Juragan, maaf ganggu bentar... Saya (${name}, Kamar ${roomId}) minggu depan sidang skripsi nih, lagi lembur revisi bab 4. Boleh pinjam kopi saset & izin WiFi kenceng sampai subuh?"`,
    optionA: {
      label: 'Bawakan kopi hangat & semangati!',
      sublabel: 'Biaya Rp 15.000 · +0.25 Rating · Traktiran lulus nanti',
      cost: 15_000,
      rewardMoney: 75_000,
      rewardRating: 0.25,
      outcome: (name) =>
        `${name} terharu banget! Setelah sidangnya lancar, dia langsung kasih traktiran syukuran +Rp 75.000 & Rating kos naik!`,
    },
    optionB: {
      label: 'Izinkan WiFi saja, tetap jaga jam tenang',
      sublabel: 'Gratis · +0.10 Rating',
      rewardRating: 0.1,
      outcome: (name) =>
        `${name} mengangguk paham dan berterima kasih atas pengertiannya.`,
    },
  },
  {
    id: 'telat_gajian',
    title: 'Keringanan Tempo Gajian',
    intro: (name, roomId) =>
      `"Permisi Juragan... jujur aja kantor saya lagi proses payroll jadi gaji bulan ini mundur 2 hari. Saya tetap pasti bayar penuh buat Kamar ${roomId}, boleh minta kelonggaran sebentar?"`,
    optionA: {
      label: 'Boleh, santai aja asal kabari ya',
      sublabel: '+0.25 Rating · Anak kos makin setia & kasih bonus kecil',
      rewardMoney: 50_000,
      rewardRating: 0.25,
      outcome: (name) =>
        `${name} lega banget! Begitu cair dia langsung transfer tepat waktu plus kasih oleh-oleh Rp 50.000!`,
    },
    optionB: {
      label: 'Ingatkan tegas aturan jatuh tempo',
      sublabel: 'Disiplin aturan · +0.05 Rating',
      rewardRating: 0.05,
      outcome: (name) =>
        `${name} mengerti dan berjanji segera melunasi begitu gaji masuk.`,
    },
  },
  {
    id: 'masak_teras',
    title: 'Masak Nasi Goreng Bareng',
    intro: (name) =>
      `"Juragan! Malam minggu ini anak-anak kos rencananya mau patungan masak nasi goreng & teh hangat bareng di teras. Juragan mau ikut patungan biar makin akrab?"`,
    optionA: {
      label: 'Ayo! Saya ikut patungan beli bahan',
      sublabel: 'Biaya Rp 35.000 · +0.30 Rating · Suasana kos makin hangat',
      cost: 35_000,
      rewardRating: 0.3,
      outcome: (name) =>
        `Acara makan bareng di teras bareng ${name} & penghuni lain seru banget! Semua anak kos makin betah (+0.30 Rating).`,
    },
    optionB: {
      label: 'Lain kali ya, silakan pakai terasnya',
      sublabel: 'Gratis · +0.08 Rating',
      rewardRating: 0.08,
      outcome: (name) =>
        `${name} tersenyum dan tetap membawakan sepiring nasi goreng buat Juragan.`,
    },
  },
  {
    id: 'titip_paket_kampung',
    title: 'Titip Paket Oleh-Oleh Kampung',
    intro: (name) =>
      `"Juragan, ibu saya dari kampung kirim paket kerupuk & sambal buat saya, tapi saya masih kerja sampai sore. Boleh titip simpan dulu di teras/kamar Juragan?"`,
    optionA: {
      label: 'Siap, nanti saya terima & simpan aman!',
      sublabel: 'Gratis · +Rp 40.000 tanda terima kasih · +0.20 Rating',
      rewardMoney: 40_000,
      rewardRating: 0.2,
      outcome: (name) =>
        `${name} senang paketnya aman & berbagi oleh-oleh kampung senilai Rp 40.000 (+0.20 Rating)!`,
    },
    optionB: {
      label: 'Minta kurir taruh dekat pagar saja',
      sublabel: 'Gratis · Netral',
      rewardRating: 0.02,
      outcome: (name) =>
        `${name} segera mengabari kurirnya lewat telepon.`,
    },
  },
  {
    id: 'syukuran_wisuda',
    title: 'Lanjutan: Undangan Syukuran Wisuda!',
    requiresCompleted: 'skripsi_begadang',
    intro: (name, roomId) =>
      `"JURAGAN!! Ingat pas saya lembur skripsi kemarin? Alhamdulillah saya resmi LULUS & wisuda minggu ini! Saya (${name}, Kamar ${roomId}) mau bikin tumpeng kecil di teras, Juragan wajib datang ya!"`,
    optionA: {
      label: 'Datang & kasih kado buket bunga!',
      sublabel: 'Biaya Rp 50.000 · +Rp 150.000 angpau syukuran · +0.35 Rating',
      cost: 50_000,
      rewardMoney: 150_000,
      rewardRating: 0.35,
      outcome: (name) =>
        `Suasana haru menyelimuti teras kos! Orang tua ${name} berterima kasih atas perhatian Juragan & menitipkan bingkisan Rp 150.000 (+0.35 Rating)!`,
    },
    optionB: {
      label: 'Ucapkan selamat hangat di teras',
      sublabel: 'Gratis · +0.18 Rating',
      rewardRating: 0.18,
      outcome: (name) =>
        `${name} tersenyum bangga dan membagikan potongan nasi tumpeng untuk Juragan.`,
    },
  },
  {
    id: 'promosi_kantor',
    title: 'Lanjutan: Naik Jabatan & Promosi Kos!',
    requiresCompleted: 'telat_gajian',
    intro: (name) =>
      `"Juragan, makasih banget tempo hari dikasih kelonggaran gajian! Sekarang saya (${name}) baru aja naik jabatan jadi Supervisor, dan teman-teman kantor pada nanya kos yang nyaman kayak di sini."`,
    optionA: {
      label: 'Traktir es kopi & titip brosur kos!',
      sublabel: 'Biaya Rp 25.000 · +Rp 120.000 bonus referensi · +0.30 Rating',
      cost: 25_000,
      rewardMoney: 120_000,
      rewardRating: 0.3,
      outcome: (name) =>
        `${name} langsung promosikan kosanmu di grup kantor! Nama kos makin harum (+0.30 Rating & +Rp 120.000)!`,
    },
    optionB: {
      label: 'Ucapkan selamat & doakan makin sukses',
      sublabel: 'Gratis · +0.15 Rating',
      rewardRating: 0.15,
      outcome: (name) =>
        `${name} merasa dihargai dan makin betah ngekos jangka panjang.`,
    },
  },
  {
    id: 'galau_malam_minggu',
    title: 'Curhat Patah Hati Malam Minggu',
    intro: (name, roomId) =>
      `"Huhu Juragan... saya (${name}, Kamar ${roomId}) baru aja diputusin pacar padahal malam minggu. Boleh numpang duduk di teras sambil dengerin lagu galau sebentar? Janji nggak berisik."`,
    optionA: {
      label: 'Buatkan teh manis hangat & dengarkan curhat',
      sublabel: 'Biaya Rp 10.000 · +0.25 Rating · Anak kos merasa punya keluarga',
      cost: 10_000,
      rewardMoney: 35_000,
      rewardRating: 0.25,
      outcome: (name) =>
        `${name} jadi jauh lebih lega! Esoknya dia membelikan kue pukis + tip ucapan terima kasih (+0.25 Rating).`,
    },
    optionB: {
      label: 'Kasih kata-kata semangat singkat',
      sublabel: 'Gratis · +0.10 Rating',
      rewardRating: 0.1,
      outcome: (name) =>
        `${name} menghapus air mata dan tersenyum kecil. "Makasih Juragan!"`,
    },
  },
  {
    id: 'latihan_akustik',
    title: 'Izin Latihan Gitar Akustik',
    intro: (name) =>
      `"Juragan, saya (${name}) mau ikut lomba akustik kampus lusa. Boleh nggak sore ini latihan gitar 1 jam di halaman sebelum jam 8 malam?"`,
    optionA: {
      label: 'Boleh! Sekalian hibur anak kos lain',
      sublabel: 'Gratis · +0.22 Rating · Suasana sore makin syahdu',
      rewardRating: 0.22,
      outcome: (name) =>
        `Petikan gitar ${name} di sore hari bikin suasana halaman kos adem banget! Anak kos lain ikut tepuk tangan (+0.22 Rating).`,
    },
    optionB: {
      label: 'Boleh tapi volumenya pelan saja ya',
      sublabel: 'Gratis · +0.08 Rating',
      rewardRating: 0.08,
      outcome: (name) =>
        `${name} latihan dengan tertib dan selesai tepat waktu.`,
    },
  },
  {
    id: 'rendang_kiriman',
    title: 'Kiriman Rendang Asli dari Kampung',
    intro: (name) =>
      `"Juragan! Ibu saya baru kirim satu kotak besar rendang daging asli dari kampung. Kebanyakan buat saya sendiri, Juragan mau ikut makan bareng di teras?"`,
    optionA: {
      label: 'Ayo! Saya belikan nasi hangat & kerupuk',
      sublabel: 'Biaya Rp 20.000 · +0.28 Rating · Keakraban maksimal',
      cost: 20_000,
      rewardRating: 0.28,
      outcome: (name) =>
        `Makan rendang bareng ${name} & penghuni lain terasa hangat banget seperti satu keluarga (+0.28 Rating)!`,
    },
    optionB: {
      label: 'Terima sepiring saja dengan sopan',
      sublabel: 'Gratis · +0.12 Rating',
      rewardRating: 0.12,
      outcome: (name) =>
        `${name} senang masakan ibunya disukai Juragan.`,
    },
  },
  {
    id: 'konten_review_kos',
    title: 'Anak Kos Mau Bikin Video Room Tour!',
    intro: (name, roomId) =>
      `"Juragan, akun sosmed saya (${name}) lagi naik nih! Boleh nggak saya bikin video Room Tour Kamar ${roomId} & halaman kos biar makin banyak yang tahu kosan sebagus ini?"`,
    optionA: {
      label: 'Gas! Saya bantu rapikan teras biar estetik',
      sublabel: 'Gratis · +Rp 95.000 efek viral · +0.30 Rating',
      rewardMoney: 95_000,
      rewardRating: 0.3,
      outcome: (name) =>
        `Video Room Tour buatan ${name} tembus puluhan ribu views! Nama kosmu jadi buah bibir warga (+0.30 Rating & +Rp 95.000)!`,
    },
    optionB: {
      label: 'Boleh asal jaga privasi penghuni lain',
      sublabel: 'Gratis · +0.15 Rating',
      rewardRating: 0.15,
      outcome: (name) =>
        `${name} mengedit video dengan rapi dan tetap memuji kenyamanan kos.`,
    },
  },
  {
    id: 'kipas_mati_siang',
    title: 'Kipas Kamar Mati Siang Bolong',
    intro: (name, roomId) =>
      `"Juragan, kipas di Kamar ${roomId} mendadak mati pas siang bolong. Saya (${name}) mau kerja tapi gerah banget, bisa dibantu cek?"`,
    optionA: {
      label: 'Panggil tukang & pasang kipas cadangan',
      sublabel: 'Biaya Rp 45.000 · +0.22 Rating · Kamar kembali adem',
      cost: 45_000,
      rewardRating: 0.22,
      outcome: (name) =>
        `Kipas diganti cepat! ${name} bisa kerja tenang lagi dan memuji respons Juragan (+0.22 Rating).`,
    },
    optionB: {
      label: 'Pinjamkan kipas portabel darurat',
      sublabel: 'Gratis · +0.10 Rating',
      rewardRating: 0.1,
      outcome: (name) =>
        `${name} berterima kasih, walau tetap berharap kipas kamarnya segera diperbaiki.`,
    },
  },
  {
    id: 'kucing_kos_hilang',
    title: 'Kucing Kos Hilang Dua Hari',
    intro: (name) =>
      `"Juragan... kucing kesayangan saya (${name}) belum pulang dua hari. Boleh bantu cari di sekitar pagar & warung sebelah?"`,
    optionA: {
      label: 'Cari keliling kampung & pasang poster',
      sublabel: 'Biaya Rp 20.000 · +Rp 50.000 tanda kasih · +0.30 Rating',
      cost: 20_000,
      rewardMoney: 50_000,
      rewardRating: 0.3,
      outcome: (name) =>
        `Kucingnya ditemukan di warung sebelah! ${name} menangis haru & memberi Rp 50.000 (+0.30 Rating).`,
    },
    optionB: {
      label: 'Sarankan cek pos ronda & grup WA kampung',
      sublabel: 'Gratis · +0.10 Rating',
      rewardRating: 0.1,
      outcome: (name) =>
        `${name} berterima kasih atas saran grup WA; kucingnya muncul keesokan harinya.`,
    },
  },
  {
    id: 'laundry_numpuk_akhir_pekan',
    title: 'Laundry Numpuk Akhir Pekan',
    intro: (name) =>
      `"Juragan, akhir pekan ini cucian saya (${name}) numpuk banget. Bisa bantu prioritaskan mesin Laundry biar Senin sudah wangi?"`,
    optionA: {
      label: 'Prioritaskan cucian & tambah staf lembur',
      sublabel: 'Biaya Rp 25.000 · +Rp 60.000 omset · +0.25 Rating',
      cost: 25_000,
      rewardMoney: 60_000,
      rewardRating: 0.25,
      outcome: (name) =>
        `Cucian ${name} selesai cepat! Dia langsung promosi Laundry ke teman kantornya (+Rp 60.000 & +0.25 Rating).`,
    },
    optionB: {
      label: 'Minta tunggu jadwal normal saja',
      sublabel: 'Gratis · +0.06 Rating',
      rewardRating: 0.06,
      outcome: (name) =>
        `${name} mengangguk paham, walau sempat kecewa karena Senin belum bisa pakai baju favoritnya.`,
    },
  },
  {
    id: 'staf_mbak_rini_lembur',
    title: 'Mbak Rini Kewalahan Laundry Sendirian',
    intro: (name) =>
      `"Juragan, saya (${name}) lihat Mbak Rini sampai lembur sendirian tiap malam di Laundry. Boleh kami bantu jaga konter & lipat pakaian biar dia tidak kecapekan?"`,
    optionA: {
      label: 'Terima bantuan & beri upah harian ke anak kos',
      sublabel: 'Biaya Rp 30.000 · +Rp 70.000 omset · +0.24 Rating · Staf lebih semangat',
      cost: 30_000,
      rewardMoney: 70_000,
      rewardRating: 0.24,
      outcome: (name) =>
        `Mbak Rini sangat terbantu! ${name} & teman-temannya bergantian bantu lipat pakaian (+Rp 70.000 & +0.24 Rating).`,
    },
    optionB: {
      label: 'Minta Mbak Rini tetap urus sendiri dulu',
      sublabel: 'Gratis · Reputasi +2 · Kepuasan −4',
      rewardRating: 0.02,
      outcome: (name) =>
        `${name} mengangguk, walau sempat kasihan melihat Mbak Rini lembur sendiri.`,
    },
  },
  {
    id: 'staf_kang_ujang_libur',
    title: 'Kang Ujang Minta Libur Sehari',
    intro: (name) =>
      `"Juragan, Kang Ujang sudah jaga kos & bersih-bersih tiap hari. Kami (${name}) dengar dia minta libur sehari buat urus keluarga. Boleh kita gantian jaga gerbang?"`,
    optionA: {
      label: 'Izinkan libur & bagi jadwal jaga gerbang',
      sublabel: 'Reputasi +10 · +0,12 Rating · Staf lebih loyal',
      rewardRating: 0.12,
      outcome: (name) =>
        `Kang Ujang sangat menghargai liburnya & kembali dengan semangat baru. ${name} memuji kepedulianmu (+0.12 Rating).`,
    },
    optionB: {
      label: 'Minta tunda libur sampai akhir minggu',
      sublabel: 'Gratis · +0,02 Rating · Staf sedikit kecewa',
      rewardRating: 0.02,
      outcome: (name) =>
        `${name} mengangguk, walau Kang Ujang sempat terlihat kecewa karena liburnya ditunda.`,
    },
  },
  {
    id: 'alumni_kembali',
    title: 'Alumni Kos Mampir Bawa Teman Baru',
    intro: (name) =>
      `"Juragan!! Saya (${name}) alumni kos yang dulu pernah ngekos di sini! Kamar saya dulu rapi & pelayanannya enak, jadi saya bawa teman cari kos baru ke sini. Masih ada kamar kosong?"`,
    optionA: {
      label: 'Sambut hangat & tunjukkan kamar kosong',
      sublabel: 'Gratis · +Rp 90.000 jastip alumni · +0.28 Rating · +Reputasi',
      rewardMoney: 90_000,
      rewardRating: 0.28,
      outcome: (name) =>
        `Teman ${name} langsung ambil kamar yang kosong! Alumni yang baik tidak pernah lupa kos yang nyaman (+Rp 90.000 & +0.28 Rating).`,
    },
    optionB: {
      label: 'Terima kunjungan & tawarkan promo mingguan',
      sublabel: 'Gratis · Rating +0,18★ · Reputasi +6',
      rewardRating: 0.18,
      outcome: (name) =>
        `${name} tersenyum senang dan berjanji akan merekomendasikan kos ke alumni lain.`,
    },
  },
  {
    id: 'akhir_bulan_mie',
    title: 'Tragedi Akhir Bulan Anak Kos',
    intro: (name) =>
      `"Juragan, jujur aja ini tanggal tua banget, dompet saya (${name}) tinggal cukup buat makan mie instan doang sampai gajian 3 hari lagi..."`,
    optionA: {
      label: 'Kasih beras & telur dari dapur Juragan!',
      sublabel: 'Biaya Rp 25.000 · +0.30 Rating · Kebaikan tak terlupakan',
      cost: 25_000,
      rewardMoney: 60_000,
      rewardRating: 0.3,
      outcome: (name) =>
        `${name} sampai berkaca-kaca! Begitu gajian, dia langsung traktir kopi & memberi rating bintang 5 di ulasan kos (+0.30 Rating)!`,
    },
    optionB: {
      label: 'Tawarkan bantu sapu halaman dapat uang saku',
      sublabel: 'Gratis · +0.14 Rating · Saling membantu',
      rewardRating: 0.14,
      outcome: (name) =>
        `${name} semangat ikut membantu beres-beres teras sambil bercanda.`,
    },
  },
  {
    id: 'peliharaan_nyasar',
    title: 'Bantu Cari Barang Jatuh di Depan Gang',
    intro: (name) =>
      `"Juragan, kunci motor saya (${name}) kayaknya jatuh di sekitar pagar atau taman depan waktu pulang tadi. Boleh minta tolong bantu cari sebentar?"`,
    optionA: {
      label: 'Ayo kita sisir bareng pakai senter!',
      sublabel: 'Gratis · +Rp 55.000 tanda terima kasih · +0.22 Rating',
      rewardMoney: 55_000,
      rewardRating: 0.22,
      outcome: (name) =>
        `Ketemu di dekat rumput pagar! ${name} lega banget dan membelikan martabak untuk Juragan (+Rp 55.000 & +0.22 Rating).`,
    },
    optionB: {
      label: 'Bantu cek rekaman CCTV gerbang',
      sublabel: 'Gratis · +0.15 Rating',
      rewardRating: 0.15,
      outcome: (name) =>
        `Lewat petunjuk arah jalan, ${name} akhirnya menemukan kuncinya dengan cepat.`,
    },
  },
];

export interface StoryMilestoneDef {
  id: string;
  speaker: string;
  speakerRole: string;
  avatarEmoji: string;
  title: string;
  body: (kosName: string) => string;
  rewardMoney?: number;
  rewardRating?: number;
  isTriggered: (state: GameState) => boolean;
}

export const STORY_MILESTONES: StoryMilestoneDef[] = [
  {
    id: 'rival_act1_taunt',
    speaker: 'Juragan Somad',
    speakerRole: 'Rival — Pemilik Kos Megah Seberang',
    avatarEmoji: '😏',
    title: 'Babak 1 Rival: Sindiran Juragan Somad',
    body: (kosName) =>
      `"Hahaha, jadi ini ${kosName} yang katanya mau bersaing sama Kos Megah saya? Kamar masih sedikit, cat kusam begini mana betah anak kuliahan! Coba lihat aja, sebulan lagi juga pada pindah ke tempat saya!"`,
    isTriggered: (st) => st.day >= 2 && st.rooms.some((r) => r.tenant !== null),
  },
  {
    id: 'milestone_floor1_full',
    speaker: 'Ibu Kos',
    speakerRole: 'Penasihat & Keluarga Juragan',
    avatarEmoji: '👩🏽',
    title: 'Lantai 1 Penuh Pertama Kali!',
    body: (kosName) =>
      `"Alhamdulillah, Nak! Ketiga kamar Lantai 1 di ${kosName} akhirnya terisi penuh! Dulu rumah ini sepi banget, sekarang tiap sore ramai tawa anak kos. Terus jaga kebersihan & kumpulkan modal buat naik ke Lantai 2 ya!"`,
    rewardMoney: 60_000,
    rewardRating: 0.1,
    isTriggered: (st) =>
      st.rooms.filter((r) => r.floor === 1 && (r.block ?? 'A') === 'A' && r.tenant !== null).length >= 3,
  },
  {
    id: 'milestone_lantai_2',
    speaker: 'Pak RT Slamet',
    speakerRole: 'Ketua RT 04',
    avatarEmoji: '👨🏽‍🦳',
    title: 'Resmi Bertingkat! Lantai 2 Berdiri Megah',
    body: (kosName) =>
      `"Wah luar biasa, Juragan! ${kosName} sekarang sudah punya Lantai 2! Warga RT 04 pada kagum lihat perubahannya dari kos sederhana jadi bangunan bertingkat rapi. Siap-siap makin banyak pencari kos datang ke sini!"`,
    rewardMoney: 100_000,
    rewardRating: 0.12,
    isTriggered: (st) => Boolean(st.upgrades.lantai_2),
  },
  {
    id: 'rival_act2_panic',
    speaker: 'Juragan Somad',
    speakerRole: 'Rival — Mulai Ketar-Ketir',
    avatarEmoji: '😰',
    title: 'Babak 2 Rival: Juragan Somad Mulai Panik!',
    body: (kosName) =>
      `"Lho?! Kok ${kosName} sudah bertingkat dan malah beli lahan Blok B segala?! Anak kos di tempat saya kemarin pada ngomongin kosanmu yang bersih & ramah... Awas ya, saya nggak akan kalah semudah itu!"`,
    isTriggered: (st) => Boolean(st.upgrades.lantai_2 && st.upgrades.lahan_baru),
  },
  {
    id: 'milestone_kolam_mewah',
    speaker: 'Ibu Kos',
    speakerRole: 'Penasihat & Keluarga Juragan',
    avatarEmoji: '✨',
    title: 'Ikon Baru: Kolam Koi Mewah Tengah!',
    body: (kosName) =>
      `"MasyaAllah indah banget, Nak! Kolam koi marmer berair mancur di tengah halaman bikin ${kosName} serasa vila mewah! Tadi anak-anak kos langsung pada foto-foto di pinggir kolam. Ini pasti bikin rating melesat!"`,
    rewardMoney: 150_000,
    rewardRating: 0.15,
    isTriggered: (st) => Boolean(st.upgrades.kolam_mewah && st.upgrades.lahan_baru),
  },
  {
    id: 'rival_act3_defeat',
    speaker: 'Juragan Somad',
    speakerRole: 'Rival — Mengakui Kekalahan',
    avatarEmoji: '🤝',
    title: 'Babak 3 Rival: Juragan Somad Angkat Topi!',
    body: (kosName) =>
      `"Oke, saya akui saya salah meremehkanmu dulu... ${kosName} memang pantas jadi kos nomor 1 di kampung ini! Pelayanannya tulus, lingkungannya asri. Ini bingkisan persahabatan Rp 250.000 dariku — lain kali kita ngopi bareng bahas bisnis properti ya!"`,
    rewardMoney: 250_000,
    rewardRating: 0.2,
    isTriggered: (st) => st.rating >= 4.4 && st.rooms.filter((r) => r.tenant !== null).length >= 5,
  },
  {
    id: 'milestone_rating_5',
    speaker: 'Pak RT Slamet',
    speakerRole: 'Ketua RT 04',
    avatarEmoji: '🏆',
    title: 'Puncak Reputasi: Bintang 5.0 Sempurna!',
    body: (kosName) =>
      `"Selamat Juragan! ${kosName} resmi meraih Rating Sempurna ★5.0 dan dinobatkan sebagai Kos Percontohan se-Kecamatan! Perjalananmu dari warisan kos kumuh sampai jadi juragan legendaris bakal terus dikenang warga!"`,
    rewardMoney: 500_000,
    isTriggered: (st) => st.rating >= 4.99,
  },
];

export function getDailyVillageGossip(state: GameState): string {
  const occ = state.rooms.filter((r) => r.tenant !== null).length;
  const kos = state.kosName || 'Kos Sejahtera';
  const pool: string[] = [];

  if (state.risk?.badReviewPenaltyUntilDay && state.day <= state.risk.badReviewPenaltyUntilDay) {
    pool.push(`Grup WA Kampung RT 04: "Hati-hati ngekos di ${kos}, katanya juragannya galak suka tagih paksa!"`);
  }
  if (state.day >= 4 && !state.story?.kosMelatiBought && !state.story?.kosMelatiDefeated) {
    pool.push(`Gosip Seberang Jalan: "Kos Melati baru buka pasang tarif murah banget! Katanya siap rebut anak kos ${kos}."`);
  } else if (state.story?.kosMelatiBought) {
    pool.push(`Kabar Kampung: "Keren! Lahan Kos Melati di seberang resmi diakuisisi ${kos}!"`);
  }
  if (state.upgrades.kolam_mewah) {
    pool.push(`Koran RT 04: "Kolam Koi Marmer di halaman ${kos} viral di grup ibu-ibu, katanya berasa staycation!"`);
  }
  if (state.rating >= 4.4 && occ >= 5) {
    pool.push(`Gosip Warung Kopi: "Juragan Somad terlihat melongo melihat antrean pencari kamar di depan ${kos}."`);
  } else if (state.day >= 2 && occ < 3) {
    pool.push(`Obrolan Pos Ronda: "Katanya Juragan Somad lagi sombong, tapi warga yakin ${kos} bakal segera bangkit!"`);
  }
  if (state.upgrades.blok_b_lantai_2) {
    pool.push(`Berita Kecamatan: "Ekspansi 12 kamar ${kos} bikin kawasan sekitar makin hidup dan ramah mahasiswa."`);
  } else if (state.upgrades.lahan_baru) {
    pool.push(`Gosip Tetangga: "Wah, ${kos} resmi beli lahan sebelah! Makin luas aja kerajaan kosannya."`);
  } else if (state.upgrades.lantai_2) {
    pool.push(`Obrolan Pagi: "Lantai 2 ${kos} sekarang kelihatan gagah dari jalan raya!"`);
  }
  if (state.sideBusiness === 'warung') {
    pool.push(`Kabar Kuliner: "Masakan Warung depan ${kos} laris manis, banyak warga mampir pas jam makan siang."`);
  } else if (state.sideBusiness === 'laundry') {
    pool.push(`Kabar Warga: "Laundry Kiloan di ${kos} wangi banget, pelanggan setia terus berdatangan."`);
  }
  if (state.hasPetCat && state.hasPetDog) {
    const cName = state.petCatName || 'Kucing';
    const dName = state.petDogName || 'Pug';
    pool.push(`Info Imut RT: "${cName} & ${dName} jadi duo maskot kesayangan warga yang lewat depan ${kos}!"`);
  }
  if (state.weather === 'snow') {
    return `Warta Kampung RT 04: Fenomena langka! Musim salju turun menyelimuti ${state.kosName || 'Kos Berkah'} — warga & anak kos ramai foto bareng pohon pinus bersalju!`;
  }
  if (state.weather === 'rain') {
    pool.push(`Cuaca Kampung: "Hujan rintik bikin suasana teras ${kos} adem, anak kos pada asyik ngopi di kamar."`);
  }
  if (pool.length === 0) {
    pool.push(`Kabar RT 04: "Warga mulai melirik ${kos} yang pelan-pelan makin bersih dan terawat."`);
  }
  return pool[state.day % pool.length];
}

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  rewardMoney: number;
  rewardRating: number;
  isUnlocked: (state: GameState) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_tenant',
    title: 'Juragan Pemula',
    desc: 'Terima penghuni kos pertamamu.',
    rewardMoney: 35_000,
    rewardRating: 0.05,
    isUnlocked: (st) => st.tenantsServed >= 1 || st.rooms.some((r) => r.tenant !== null),
  },
  {
    id: 'full_floor1',
    title: 'Lantai 1 Ludes!',
    desc: 'Isi penuh ketiga kamar di Lantai 1 (101–103).',
    rewardMoney: 90_000,
    rewardRating: 0.1,
    isUnlocked: (st) => st.rooms.filter((r) => r.floor === 1 && (r.block ?? 'A') === 'A' && r.tenant).length >= 3,
  },
  {
    id: 'side_story_friend',
    title: 'Juragan Sahabat Anak Kos',
    desc: 'Selesaikan minimal 2 Cerita Pribadi (Side-Story) anak kos.',
    rewardMoney: 80_000,
    rewardRating: 0.12,
    isUnlocked: (st) => (st.story?.completedSideStories.length ?? 0) >= 2,
  },
  {
    id: 'entrepreneur',
    title: 'Pengusaha Sampingan',
    desc: 'Layani minimal 3 pelanggan di Warung atau Laundry Blok B.',
    rewardMoney: 150_000,
    rewardRating: 0.15,
    isUnlocked: (st) =>
      (st.story?.warungServedCount ?? 0) + (st.laundry?.todayCustomersServed ?? 0) + (st.story?.laundryServedCount ?? 0) >= 3,
  },
  {
    id: 'level_up_2',
    title: 'Juragan Bertingkat',
    desc: 'Bangun Lantai 2 (Kamar 201–203).',
    rewardMoney: 250_000,
    rewardRating: 0.15,
    isUnlocked: (st) => Boolean(st.upgrades.lantai_2),
  },
  {
    id: 'full_floor2',
    title: 'Lantai 2 Penuh Sesak!',
    desc: 'Isi penuh semua kamar di Lantai 2 Blok A (201–203).',
    rewardMoney: 300_000,
    rewardRating: 0.15,
    isUnlocked: (st) => st.rooms.filter((r) => r.floor === 2 && (r.block ?? 'A') === 'A' && r.tenant).length >= 3,
  },
  {
    id: 'pet_lover',
    title: 'Pecinta Hewan Kos',
    desc: 'Adopsi Kucing dan Anjing Pug sekaligus di halaman kos.',
    rewardMoney: 200_000,
    rewardRating: 0.15,
    isUnlocked: (st) => Boolean(st.hasPetCat && st.hasPetDog),
  },
  {
    id: 'hired_staff',
    title: 'Bos Punya Karyawan',
    desc: 'Rekrut Staf Kang Ujang untuk membantu menjaga kebersihan kos.',
    rewardMoney: 180_000,
    rewardRating: 0.1,
    isUnlocked: (st) => Boolean(st.staffHired),
  },
  {
    id: 'exterior_makeover',
    title: 'Kos Estetik Kekinian',
    desc: 'Ganti cat luar bangunan kos atau renovasi Taman/Fasad Mewah.',
    rewardMoney: 220_000,
    rewardRating: 0.15,
    isUnlocked: (st) => Boolean(st.exteriorPaint || st.upgrades.taman_mewah || st.upgrades.fasad_mewah),
  },
  {
    id: 'expand_block_b',
    title: 'Ekspansi Blok B!',
    desc: 'Beli Lahan Baru di sebelah kanan untuk membuka Blok B.',
    rewardMoney: 450_000,
    rewardRating: 0.2,
    isUnlocked: (st) => Boolean(st.upgrades.lahan_baru),
  },
  {
    id: 'block_b_floor2',
    title: 'Menara Kembar Blok B',
    desc: 'Bangun Lantai 2 Blok B (Kamar 303–304) untuk kapasitas 12 kamar.',
    rewardMoney: 600_000,
    rewardRating: 0.2,
    isUnlocked: (st) => Boolean(st.upgrades.blok_b_lantai_2),
  },
  {
    id: 'full_empire_10',
    title: 'Juragan 10+ Penghuni',
    desc: 'Miliki minimal 10 kamar terisi secara bersamaan di Blok A & Blok B.',
    rewardMoney: 750_000,
    rewardRating: 0.2,
    isUnlocked: (st) => st.rooms.filter((r) => r.tenant !== null).length >= 10,
  },
  {
    id: 'beat_rival',
    title: 'Kalahkan Juragan Somad!',
    desc: 'Lampaui Rating (≥ 4.4) & jumlah penghuni (≥ 5) Kos Megah milik rival sebelah.',
    rewardMoney: 400_000,
    rewardRating: 0.2,
    isUnlocked: (st) => st.rating >= 4.4 && st.rooms.filter((r) => r.tenant !== null).length >= 5,
  },
  {
    id: 'level_10_pro',
    title: 'Juragan Senior (Lv. 10)',
    desc: 'Capai Level 10 dalam perjalanan membangun kerajaan kos.',
    rewardMoney: 350_000,
    rewardRating: 0.15,
    isUnlocked: (st) => getCurrentPlayerLevel(st) >= 10,
  },
  {
    id: 'level_25_master',
    title: 'Master Properti (Lv. 25)',
    desc: 'Capai Level 25 dengan reputasi kos yang semakin harum.',
    rewardMoney: 600_000,
    rewardRating: 0.2,
    isUnlocked: (st) => getCurrentPlayerLevel(st) >= 25,
  },
  {
    id: 'sultan_kos',
    title: 'Sultan Properti RT 04',
    desc: 'Kumpulkan total pendapatan ≥ Rp 15.000.000 & Rating ≥ 4.8.',
    rewardMoney: 800_000,
    rewardRating: 0.2,
    isUnlocked: (st) => st.totalEarned >= 15_000_000 && st.rating >= 4.8,
  },
  {
    id: 'legend_100',
    title: 'Legenda Juragan Kos (Lv. 50)',
    desc: 'Capai Level 50 dan buktikan dominasimu atas seluruh kos di kota!',
    rewardMoney: 1_500_000,
    rewardRating: 0.25,
    isUnlocked: (st) => getCurrentPlayerLevel(st) >= 50,
  },
  {
    id: 'ending_first',
    title: 'Penutup Cerita Pertama',
    desc: 'Capai ending pertamamu dan simpan di Koleksi Ending (HP → Rival & Pencapaian).',
    rewardMoney: 250_000,
    rewardRating: 0.1,
    isUnlocked: (st) => (st.story?.seenEndings?.length ?? 0) >= 1,
  },
  {
    id: 'ending_gold',
    title: 'Ending Emas Juragan Panutan',
    desc: 'Capai Ending Emas: reputasi ≥75 & 3 cerita pribadi selesai.',
    rewardMoney: 500_000,
    rewardRating: 0.15,
    isUnlocked: (st) => Boolean(st.story?.seenEndings?.includes('emas')),
  },
  {
    id: 'ending_sahabat',
    title: 'Ending Sahabat Keluarga Besar Kos',
    desc: 'Capai Ending Sahabat: semua 5 arc & 8 cerita pribadi tuntas.',
    rewardMoney: 600_000,
    rewardRating: 0.2,
    isUnlocked: (st) => Boolean(st.story?.seenEndings?.includes('sahabat')),
  },
];

export function getRivalStats(state: GameState) {
  const playerOccupied = state.rooms.filter((r) => r.tenant !== null).length;
  const activeChapter = getCurrentPlayerLevel(state);
  const kosMelatiActive = activeChapter >= ECONOMY_CONFIG.kosMelati.startChapter || state.day >= 4;
  const rivalRating = Math.min(
    ECONOMY_CONFIG.kosMelati.ratingMax,
    +(ECONOMY_CONFIG.kosMelati.ratingStart + Math.min(state.day, 22) * 0.045).toFixed(2)
  );
  const rivalOccupied = Math.min(6, 2 + Math.floor(state.day / 4));
  const rivalRent = ECONOMY_CONFIG.kosMelati.baseCheapRent;
  const rivalScore = Math.round(rivalRating * 20 + rivalOccupied * 12);
  const playerScore = Math.round(
    state.rating * 20 +
      playerOccupied * 12 +
      (state.upgrades.lantai_2 ? 10 : 0) +
      (state.upgrades.lahan_baru ? 15 : 0) +
      ((state.story?.completedCharacterArcs?.length ?? 0) * 6)
  );
  const bought = Boolean(state.story?.kosMelatiBought);
  const defeated = bought || Boolean(state.story?.kosMelatiDefeated) || (kosMelatiActive && playerScore > rivalScore && state.rating >= rivalRating);
  return {
    rivalName: 'Bu Melati & Juragan Somad',
    rivalKosName: 'Kos Melati (Seberang)',
    kosMelatiActive,
    rivalRent,
    rivalRating,
    rivalOccupied,
    rivalScore,
    playerOccupied,
    playerScore,
    bought,
    defeated,
    isWinning: bought || playerScore >= rivalScore,
  };
}

// ============================================================================
// 1) 5 TOKOH ANAK KOS BERNAMA + SIFAT + ARC CERITA 3 LANGKAH
// ============================================================================

export const TRAIT_LABELS: Record<TenantTrait, { label: string; desc: string; color: string }> = {
  rapi: { label: 'Rapi', desc: 'Kamar jarang kotor, sensitif sama kebisingan & kebersihan.', color: '#0284c7' },
  jorok: { label: 'Jorok', desc: 'Sering ninggalin sampah, tapi santai soal fasilitas.', color: '#b45309' },
  berisik: { label: 'Berisik', desc: 'Sering pulang malam/rame, gampang bikin tetangga komplain.', color: '#dc2626' },
  pelit: { label: 'Pelit', desc: 'Peluang telat bayar paling tinggi, sensitif sama kenaikan sewa.', color: '#7c3aed' },
  ramah: { label: 'Ramah', desc: 'Suka bantu & kasih review bagus, tapi gampang sakit hati kalau dibentak.', color: '#15803d' },
};

export interface CharacterArcStepDef {
  step: 1 | 2 | 3;
  title: string;
  waTeaser: string;
  minDaysStayed: number;
  dialogIntro: (roomId: number, state: GameState) => string;
  optionA: {
    label: string;
    sublabel: string;
    cost?: number;
    requiresUpgradeOrFurniture?: 'ac' | 'floor1';
    moneyDelta?: number;
    ratingDelta: number;
    satisfactionDelta: number;
    reputationDelta: number;
    outcomeText: string;
    grantsFlag?:
      | 'dimas_recommend'
      | 'sari_contract6'
      | 'ucok_curfew_ok'
      | 'ucok_courier'
      | 'rina_reconcile'
      | 'mbah_recipe'
      | 'bayu_champion'
      | 'anggita_internet'
      | 'anggita_partner';
  };
  optionB: {
    label: string;
    sublabel: string;
    cost?: number;
    moneyDelta?: number;
    ratingDelta: number;
    satisfactionDelta: number;
    reputationDelta: number;
    outcomeText: string;
    causesMoveOut?: boolean;
    failsArc?: boolean;
    grantsFlag?:
      | 'dimas_recommend'
      | 'sari_contract6'
      | 'ucok_curfew_ok'
      | 'ucok_courier'
      | 'rina_reconcile'
      | 'mbah_recipe'
      | 'bayu_champion'
      | 'anggita_internet'
      | 'anggita_partner';
  };
}

export interface CharacterArcDef {
  id: NamedArcId;
  name: string;
  roleLabel: string;
  trait: TenantTrait;
  sensitive: boolean;
  bandel: boolean;
  preferredFloor?: 1 | 2;
  unlockChapter: number;
  steps: [CharacterArcStepDef, CharacterArcStepDef, CharacterArcStepDef];
}

export const CHARACTER_ARCS: Record<NamedArcId, CharacterArcDef> = {
  dimas: {
    id: 'dimas',
    name: 'Dimas',
    roleLabel: 'Mahasiswa Skripsi',
    trait: 'ramah',
    sensitive: true,
    bandel: false,
    unlockChapter: 1,
    steps: [
      {
        step: 1,
        title: 'Skripsi Dimas & Kiriman Telat',
        waTeaser: 'Juragan, maaf banget... kiriman ortu buat bayar kos bulan ini telat 3 hari karena proyek skripsi. Bisa ngobrol bentar?',
        minDaysStayed: 2,
        dialogIntro: (roomId) =>
          `"Juragan, maaf banget ganggu... Saya Dimas (Kamar ${roomId}). Skripsi lagi revisi berat, kiriman dari rumah telat 3 hari. Boleh minta tempo sebentar?"`,
        optionA: {
          label: 'Kasih tempo santai, fokus skripsi dulu',
          sublabel: 'Kepuasan +15 · Reputasi +8 · Rating +0,08★',
          ratingDelta: 0.08,
          satisfactionDelta: 15,
          reputationDelta: 8,
          outcomeText: 'Dimas langsung berkaca-kaca: "Makasih banyak Juragan! Janji begitu kiriman masuk langsung saya lunasi."',
        },
        optionB: {
          label: 'Tagih tegas, aturan kos tetap jalan',
          sublabel: '+Rp 120.000 langsung · Kepuasan −20 · Reputasi −8',
          moneyDelta: 120_000,
          ratingDelta: -0.06,
          satisfactionDelta: -20,
          reputationDelta: -8,
          outcomeText: 'Dimas terpaksa gadai jam tangannya untuk bayar sebagian. Dia jadi tertekan & agak menjauh.',
        },
      },
      {
        step: 2,
        title: 'Sidang Skripsi Dimas Besok!',
        waTeaser: 'Juragan! Besok saya sidang skripsi jam 8 pagi, deg-degan banget. Boleh minta doa & kopi hangat?',
        minDaysStayed: 4,
        dialogIntro: () =>
          `"Juragan, besok jadwal sidang akhir saya! Semalaman begadang print berkas, badan rasanya mau tumbang. Juragan sempat kasih semangat bentar?"`,
        optionA: {
          label: 'Belikan kopi & roti sarapan sidang (Rp 25.000)',
          sublabel: 'Biaya Rp 25.000 · Kepuasan +18 · Rating +0,12★ · Reputasi +10',
          cost: 25_000,
          ratingDelta: 0.12,
          satisfactionDelta: 18,
          reputationDelta: 10,
          outcomeText: 'Dimas makin percaya diri! "Kalau saya lulus, saya bakal cerita ke semua adik tingkat soal kos Juragan!"',
        },
        optionB: {
          label: 'Cukup doakan singkat dari teras',
          sublabel: 'Gratis · Kepuasan +4 · Rating +0,03★',
          ratingDelta: 0.03,
          satisfactionDelta: 4,
          reputationDelta: 2,
          outcomeText: 'Dimas mengangguk sopan lalu kembali ke kamar mempersiapkan slide presentasinya.',
        },
      },
      {
        step: 3,
        title: 'Dimas Lulus & Review Bintang 5!',
        waTeaser: 'ALHAMDULILLAH JURAGAN, SAYA LULUS CUM LAUDE!! Mau ketemu langsung kasih kabar baik!',
        minDaysStayed: 6,
        dialogIntro: () =>
          `"JURAGAN!! Saya resmi LULUS skripsi! Makasih banget udah jadi rumah kedua yang sabar selama ini. Saya tulis review bintang 5 di grup kampus & ajak teman-teman ngekos di sini!"`,
        optionA: {
          label: 'Rayakan kecil-kecilan & terima rekomendasinya!',
          sublabel: '+Rp 150.000 traktiran · Rating +0,28★ · Reputasi +12 · Calon penghuni makin ramai',
          moneyDelta: 150_000,
          ratingDelta: 0.28,
          satisfactionDelta: 20,
          reputationDelta: 12,
          grantsFlag: 'dimas_recommend',
          outcomeText: 'Arc Dimas SELESAI! Review bintang 5 Dimas viral di grup mahasiswa — reputasi kos melonjak!',
        },
        optionB: {
          label: 'Ucapkan selamat saja dengan rendah hati',
          sublabel: '+Rp 75.000 bingkisan · Rating +0,18★ · Reputasi +8',
          moneyDelta: 75_000,
          ratingDelta: 0.18,
          satisfactionDelta: 12,
          reputationDelta: 8,
          grantsFlag: 'dimas_recommend',
          outcomeText: 'Arc Dimas SELESAI! Dimas tetap menulis testimoni bintang 5 yang membuat nama kos makin dikenal.',
        },
      },
    ],
  },

  sari: {
    id: 'sari',
    name: 'Sari',
    roleLabel: 'Karyawati Kantoran',
    trait: 'rapi',
    sensitive: false,
    bandel: false,
    unlockChapter: 2,
    steps: [
      {
        step: 1,
        title: 'Sari Komplain Berisik',
        waTeaser: 'Halo Juragan, semalam kamar sebelah agak berisik pas saya lagi meeting Zoom kantor. Bisa dibantu tegur?',
        minDaysStayed: 2,
        dialogIntro: (roomId) =>
          `"Juragan, maaf nih... saya Sari (Kamar ${roomId}). Saya butuh istirahat & fokus buat kerja kantoran, tapi semalam suara dari luar keras banget."`,
        optionA: {
          label: 'Pasang stiker aturan jam tenang & tegur halus',
          sublabel: 'Biaya Rp 20.000 · Kepuasan +12 · Rating +0,08★',
          cost: 20_000,
          ratingDelta: 0.08,
          satisfactionDelta: 12,
          reputationDelta: 6,
          outcomeText: 'Sari puas melihat respons cepat Juragan: "Nah gini dong, berasa kos profesional!"',
        },
        optionB: {
          label: 'Bilang wajar namanya juga kos ramai',
          sublabel: 'Gratis · Kepuasan −16 · Rating −0,06★',
          ratingDelta: -0.06,
          satisfactionDelta: -16,
          reputationDelta: -6,
          outcomeText: 'Sari menghela napas kecewa. "Ya sudah deh, saya pakai earphone dulu..."',
        },
      },
      {
        step: 2,
        title: 'Sari Minta Peredam & AC Kamar',
        waTeaser: 'Juragan, kalau kamar saya dipasang peredam suara / AC, saya siap tambah sewa & betah lama di sini!',
        minDaysStayed: 4,
        dialogIntro: (_roomId, st) => {
          const hasAc = st.rooms.some((r) => r.tenant?.storyArcId === 'sari' && r.furniture.ac);
          return hasAc
            ? `"AC kamar udah dingin banget Juragan! Tinggal tambah busa peredam pintu Rp 80.000 biar suara jalan raya gak masuk pas meeting."`
            : `"Juragan, siang hari agak gerah & berisik dari jalan. Bisa bantu pasang busa peredam + servis ventilasi (atau AC) biar kamar makin kedap?"`;
        },
        optionA: {
          label: 'Pasang peredam pintu & rapikan kamar Sari (Rp 80.000)',
          sublabel: 'Biaya Rp 80.000 · Kepuasan +18 · Rating +0,14★',
          cost: 80_000,
          ratingDelta: 0.14,
          satisfactionDelta: 18,
          reputationDelta: 8,
          outcomeText: 'Kamar Sari sekarang hening & adem! Sari langsung senyum lebar.',
        },
        optionB: {
          label: 'Tunda dulu, anggaran lagi ketat',
          sublabel: 'Gratis · Kepuasan −14 · Rating −0,05★',
          ratingDelta: -0.05,
          satisfactionDelta: -14,
          reputationDelta: -4,
          outcomeText: 'Sari mulai melirik brosur Kos Melati di seberang, tapi masih memberi satu kesempatan lagi.',
        },
      },
      {
        step: 3,
        title: 'Sari Perpanjang Kontrak 6 Bulan!',
        waTeaser: 'Juragan! Saya cocok banget sama kamar sekarang, mau langsung perpanjang kontrak 6 bulan & bayar DP bonus!',
        minDaysStayed: 6,
        dialogIntro: () =>
          `"Juragan, berkat kamar yang tenang & rapi, kerjaan saya lancar banget! Saya mau kunci kontrak 6 bulan langsung biar gak usah pindah-pindah!"`,
        optionA: {
          label: 'Setujui kontrak 6 bulan (bayar lunas di muka)!',
          sublabel: 'Bayar lunas 6× sewa kamar sekaligus · Jatuh tempo maju +180 hari · Rating +0,25★',
          moneyDelta: 0,
          ratingDelta: 0.25,
          satisfactionDelta: 20,
          reputationDelta: 10,
          grantsFlag: 'sari_contract6',
          outcomeText: 'Arc Sari SELESAI! Sari resmi perpanjang kontrak 6 bulan lunas di muka!',
        },
        optionB: {
          label: 'Bayar bulanan biasa aja biar fleksibel',
          sublabel: '+Rp 120.000 tip · Rating +0,15★',
          moneyDelta: 120_000,
          ratingDelta: 0.15,
          satisfactionDelta: 10,
          reputationDelta: 6,
          outcomeText: 'Arc Sari SELESAI! Sari tetap loyal ngekos di sini dan rutin bayar tepat waktu.',
        },
      },
    ],
  },

  ucok: {
    id: 'ucok',
    name: 'Bang Ucok',
    roleLabel: 'Driver Ojol',
    trait: 'berisik',
    sensitive: false,
    bandel: true,
    unlockChapter: 2,
    steps: [
      {
        step: 1,
        title: 'Aturan Jam Malam Bang Ucok',
        waTeaser: 'Bos Juragan! Saya Bang Ucok, sering narik orderan sampai jam 11 malam. Boleh dapat kunci gerbang buat pulang malam?',
        minDaysStayed: 2,
        dialogIntro: () =>
          `"Horas Juragan! Orderan ojol paling gacor tuh justru malam hari. Boleh nggak saya diizinkan pulang lewat jam 10 malam asal mesin motor dimatikan pas masuk gerbang?"`,
        optionA: {
          label: 'Izinkan pulang malam asal dorong motor pelan',
          sublabel: 'Kepuasan +15 · Reputasi +6 · Rating +0,06★ (syarat: tidak bising)',
          ratingDelta: 0.06,
          satisfactionDelta: 15,
          reputationDelta: 6,
          grantsFlag: 'ucok_curfew_ok',
          outcomeText: 'Bang Ucok hormat: "Siap Bos! Pasti saya matikan mesin di depan pagar, aman jaya!"',
        },
        optionB: {
          label: 'Larang tegas, jam 10 malam gerbang dikunci',
          sublabel: 'Kepuasan −18 · Penghuni lain senang tenang (+0,04★)',
          ratingDelta: 0.04,
          satisfactionDelta: -18,
          reputationDelta: -4,
          outcomeText: 'Bang Ucok cemberut: "Waduh susah cari makan dong Bos... ya udah saya coba atur jam narik."',
        },
      },
      {
        step: 2,
        title: 'Parkir Motor & Kanopi Bang Ucok',
        waTeaser: 'Juragan, motor saya sering kehujanan di halaman nih. Boleh atur sudut parkir teduh buat motor ojol saya?',
        minDaysStayed: 4,
        dialogIntro: () =>
          `"Juragan, motor tuh nyawa saya cari nafkah. Kalau kehujanan terus joknya basah & cepat karatan. Bisa bantu bikinkan terpal/sudut parkir khusus?"`,
        optionA: {
          label: 'Pasang terpal parkir motor rapi (Rp 60.000)',
          sublabel: 'Biaya Rp 60.000 · Kepuasan +16 · Rating +0,12★',
          cost: 60_000,
          ratingDelta: 0.12,
          satisfactionDelta: 16,
          reputationDelta: 8,
          outcomeText: 'Bang Ucok kegirangan: "Mantap kali Bos! Nanti kalau Bos perlu antar-jemput barang, panggil Ucok aja!"',
        },
        optionB: {
          label: 'Parkir seadanya di pinggir pagar dulu',
          sublabel: 'Gratis · Kepuasan −10',
          ratingDelta: -0.02,
          satisfactionDelta: -10,
          reputationDelta: -3,
          outcomeText: 'Bang Ucok cuma beli jas hujan plastik sendiri buat nutupin jok motornya.',
        },
      },
      {
        step: 3,
        title: 'Bang Ucok Jadi Kurir Langganan Juragan!',
        waTeaser: 'Bos! Saya mau tawarin kerja sama: biar saya yang antar stok belanjaan & promo kos Bos keliling kampung!',
        minDaysStayed: 6,
        dialogIntro: () =>
          `"Bos Juragan, utang budi saya banyak nih! Mulai hari ini saya siap jadi kurir langganan belanja stok Warung/Laundry & sebar info kos ke penumpang ojol saya!"`,
        optionA: {
          label: 'Deal! Jadi kurir langganan & partner promo!',
          sublabel: '+Rp 120.000 komisi awal · Diskon stok usaha 20% · Rating +0,24★',
          moneyDelta: 120_000,
          ratingDelta: 0.24,
          satisfactionDelta: 20,
          reputationDelta: 10,
          grantsFlag: 'ucok_courier',
          outcomeText: 'Arc Bang Ucok SELESAI! Bang Ucok resmi jadi kurir langganan (belanja stok lebih hemat 20%)!',
        },
        optionB: {
          label: 'Terima kasih, cukup bantu promosi dari mulut ke mulut',
          sublabel: 'Gratis · Rating +0,16★ · Reputasi +6',
          ratingDelta: 0.16,
          satisfactionDelta: 10,
          reputationDelta: 6,
          grantsFlag: 'ucok_courier',
          outcomeText: 'Arc Bang Ucok SELESAI! Bang Ucok rajin mempromosikan kosanmu ke penumpangnya.',
        },
      },
    ],
  },

  rina_tono: {
    id: 'rina_tono',
    name: 'Rina & Tono',
    roleLabel: 'Pasangan Muda',
    trait: 'jorok',
    sensitive: false,
    bandel: false,
    unlockChapter: 3,
    steps: [
      {
        step: 1,
        title: 'Cekcok Kecil di Kamar Rina & Tono',
        waTeaser: 'Maaf Juragan, tadi kami agak adu mulut soal cucian piring. Semoga gak ganggu kamar sebelah ya...',
        minDaysStayed: 2,
        dialogIntro: (roomId) =>
          `"Aduh maaf banget Juragan (Kamar ${roomId})... Mas Tono pulang kerja capek, saya juga capek ngurus rumah, jadi tadi sempat cekcok kecil."`,
        optionA: {
          label: 'Dengarkan keduanya & kasih nasihat adem',
          sublabel: 'Gratis · Kepuasan +12 · Rating +0,08★ · Reputasi +6',
          ratingDelta: 0.08,
          satisfactionDelta: 12,
          reputationDelta: 6,
          outcomeText: 'Rina & Tono saling minta maaf. "Makasih Juragan udah mau dengerin tanpa menghakimi."',
        },
        optionB: {
          label: 'Peringatkan keras jangan bikin ribut di kos',
          sublabel: 'Gratis · Kepuasan −15 · Rating +0,02★',
          ratingDelta: 0.02,
          satisfactionDelta: -15,
          reputationDelta: -4,
          outcomeText: 'Keduanya terdiam canggung dan menutup pintu kamar.',
        },
      },
      {
        step: 2,
        title: 'Ribut Tengah Malam!',
        waTeaser: 'JURAGAN! Gawat, Rina & Tono lagi ribut keras banget tengah malam, tetangga kamar mulai kebangun!',
        minDaysStayed: 4,
        dialogIntro: () =>
          `"Tono: Aku udah kerja lembur tiap hari!\nRina: Tapi kamu gak pernah dengerin aku!\n(Penghuni lain mulai melongok keluar pintu. Juragan harus menengahi sekarang!)"`,
        optionA: {
          label: 'Ajak duduk di teras, buatkan teh manis & tengahi baik-baik',
          sublabel: 'Biaya Rp 15.000 · Peluang baikan · Rating +0,18★ · Reputasi +10',
          cost: 15_000,
          ratingDelta: 0.18,
          satisfactionDelta: 22,
          reputationDelta: 10,
          grantsFlag: 'rina_reconcile',
          outcomeText: 'Setelah ngobrol pelan di teras, Rina & Tono akhirnya berpelukan dan berjanji saling mengerti! Tetangga ikut lega.',
        },
        optionB: {
          label: 'Suruh diam sekarang atau besok pindah!',
          sublabel: 'Risiko pindah · Kamar bisa kosong · Rating −0,10★',
          ratingDelta: -0.1,
          satisfactionDelta: -30,
          reputationDelta: -10,
          causesMoveOut: true,
          failsArc: true,
          outcomeText: 'Rina & Tono tersinggung dan memutuskan pindah besok pagi. Kamar menjadi kosong.',
        },
      },
      {
        step: 3,
        title: 'Syukuran Damai Rina & Tono',
        waTeaser: 'Juragan! Kami udah akur banget sekarang, mau kasih kue bolu & review hangat buat kosan!',
        minDaysStayed: 6,
        dialogIntro: () =>
          `"Juragan, makasih banget kemarin udah jadi penengah kami! Hubungan kami jauh lebih harmonis sekarang, dan kamar juga kami jaga tetap bersih!"`,
        optionA: {
          label: 'Terima kue bolu & doakan langgeng terus!',
          sublabel: '+Rp 100.000 bingkisan · Rating +0,26★ · Reputasi +12',
          moneyDelta: 100_000,
          ratingDelta: 0.26,
          satisfactionDelta: 20,
          reputationDelta: 12,
          outcomeText: 'Arc Rina & Tono SELESAI! Suasana kos makin hangat seperti keluarga besar (+0,26★ Rating)!',
        },
        optionB: {
          label: 'Bagikan kuenya ke seluruh anak kos',
          sublabel: 'Rating +0,30★ · Reputasi +15 (semua penghuni senang)',
          ratingDelta: 0.3,
          satisfactionDelta: 24,
          reputationDelta: 15,
          outcomeText: 'Arc Rina & Tono SELESAI! Semua anak kos makan bolu bareng di teras, reputasi kos melejit!',
        },
      },
    ],
  },

  mbah_darmi: {
    id: 'mbah_darmi',
    name: 'Mbah Darmi',
    roleLabel: 'Nenek Pensiunan',
    trait: 'ramah',
    sensitive: true,
    bandel: false,
    preferredFloor: 1,
    unlockChapter: 4,
    steps: [
      {
        step: 1,
        title: 'Mbah Darmi Butuh Kamar Lantai 1 yang Nyaman',
        waTeaser: 'Nak Juragan, Mbah senang banget dapat kamar di bawah soalnya lutut Mbah udah gak kuat naik tangga...',
        minDaysStayed: 2,
        dialogIntro: (roomId) =>
          `"Nak Juragan, makasih ya udah kasih Mbah Kamar ${roomId}. Boleh Mbah titip pasang pegangan kecil di kamar mandi biar gak licin?"`,
        optionA: {
          label: 'Pasangkan pegangan & keset anti slip (Rp 50.000)',
          sublabel: 'Biaya Rp 50.000 · Kepuasan +20 · Rating +0,12★ · Reputasi +10',
          cost: 50_000,
          ratingDelta: 0.12,
          satisfactionDelta: 20,
          reputationDelta: 10,
          outcomeText: 'Mbah Darmi tersenyum haru: "Duh baiknya kayak cucu sendiri. Nanti Mbah masakin gudeg ya!"',
        },
        optionB: {
          label: 'Nanti dulu ya Mbah, kalau ada tukang lewat',
          sublabel: 'Gratis · Kepuasan −10',
          ratingDelta: -0.04,
          satisfactionDelta: -10,
          reputationDelta: -4,
          outcomeText: 'Mbah Darmi mengangguk pelan: "Iya Nak, Mbah hati-hati aja jalannya."',
        },
      },
      {
        step: 2,
        title: 'Mbah Darmi Bawa Masakan Rumahan',
        waTeaser: 'Nak Juragan, Mbah bikin sayur lodeh & sambal goreng ati buat anak-anak kos. Cicipin yuk!',
        minDaysStayed: 4,
        dialogIntro: () =>
          `"Nak, ini Mbah masak kebanyakan. Anak-anak kos pada suka banget katanya berasa masakan ibu di kampung! Juragan mau cicip?"`,
        optionA: {
          label: 'Cicipi & belikan bahan belanjaan Mbah (Rp 40.000)',
          sublabel: 'Biaya Rp 40.000 · Kepuasan +18 · Rating +0,15★ · Reputasi +10',
          cost: 40_000,
          ratingDelta: 0.15,
          satisfactionDelta: 18,
          reputationDelta: 10,
          outcomeText: 'Mbah Darmi senang sekali: "Wah kalau Juragan punya Warung, Mbah ajarin resep andalan Mbah mau?"',
        },
        optionB: {
          label: 'Cicipi seporsi & ucapkan terima kasih',
          sublabel: 'Gratis · Kepuasan +8 · Rating +0,06★',
          ratingDelta: 0.06,
          satisfactionDelta: 8,
          reputationDelta: 4,
          outcomeText: 'Masakannya enak banget! Anak kos lain ikut memuji suasana kos yang hangat.',
        },
      },
      {
        step: 3,
        title: 'Resep Rahasia Warung Mbah Darmi!',
        waTeaser: 'Nak Juragan! Mbah udah catatkan Resep Rahasia Rawon & Nasi Goreng Kampung buat Warung Juragan!',
        minDaysStayed: 6,
        dialogIntro: () =>
          `"Ini Nak, buku resep rahasia Mbah dari zaman muda. Pakai buat menu Warung Kos ya, dijamin warga sekampung antre!"`,
        optionA: {
          label: 'Terima Resep Rahasia Warung Mbah Darmi!',
          sublabel: 'Buka Resep Spesial Warung (+Rp 8.000/porsi) · Rating +0,30★ · Reputasi +15',
          ratingDelta: 0.3,
          satisfactionDelta: 25,
          reputationDelta: 15,
          grantsFlag: 'mbah_recipe',
          outcomeText: 'Arc Mbah Darmi SELESAI! Resep Rahasia Mbah Darmi terbuka — keuntungan Warung melonjak permanen!',
        },
        optionB: {
          label: 'Jadikan menu khusus anak kos tiap akhir pekan',
          sublabel: 'Buka Resep Spesial Warung (+Rp 8.000/porsi) · Rating +0,26★ · Reputasi +12',
          ratingDelta: 0.26,
          satisfactionDelta: 22,
          reputationDelta: 12,
          grantsFlag: 'mbah_recipe',
          outcomeText: 'Arc Mbah Darmi SELESAI! Resep Rahasia Mbah Darmi terbuka & anak kos makin betah!',
        },
      },
    ],
  },

  bayu: {
    id: 'bayu',
    name: 'Bayu',
    roleLabel: 'Mahasiswa Baru Rantau',
    trait: 'ramah',
    sensitive: false,
    bandel: false,
    unlockChapter: 2,
    steps: [
      {
        step: 1,
        title: 'Bayu Bingung Cari Kamar Pertama',
        waTeaser: 'Halo Juragan! Saya Bayu, maba dari luar kota. Boleh tanya-tanya soal kamar & lingkungan kos dulu?',
        minDaysStayed: 1,
        dialogIntro: (roomId) =>
          `"Juragan, saya Bayu (Kamar ${roomId}), maba rantau dari luar kota. Masih bingung cari makan, laundry, & warung terdekat — boleh dibantujelasin?"`,
        optionA: {
          label: 'Antar keliling kos & kenalkan fasilitas (gratis)',
          sublabel: 'Gratis · Kepuasan +16 · Rating +0,14★ · Reputasi +6',
          ratingDelta: 0.14,
          satisfactionDelta: 16,
          reputationDelta: 6,
          outcomeText: 'Bayu langsung betah! Dia mengajak teman satu angkatannya ikut survei kosmu.',
        },
        optionB: {
          label: 'Beri peta kos & nomor WA Juragan',
          sublabel: 'Gratis · Kepuasan +8 · Rating +0,06★',
          ratingDelta: 0.06,
          satisfactionDelta: 8,
          reputationDelta: 2,
          outcomeText: 'Bayu mengangguk paham dan mulai menyesuaikan diri perlahan.',
        },
      },
      {
        step: 2,
        title: 'Bayu Kangen Masakan Kampung',
        waTeaser: 'Juragan, saya kangen masakan ibu di kampung. Boleh masak bareng di dapur teras?',
        minDaysStayed: 3,
        dialogIntro: () =>
          `"Juragan, saya Bayu! Boleh ikut masak bareng anak kos lain di teras? Saya bawa resep sambal kampung dari Mama."`,
        optionA: {
          label: 'Ayo masak bareng & sediakan bahan (Rp 20.000)',
          sublabel: 'Biaya Rp 20.000 · Kepuasan +18 · Rating +0,18★ · Reputasi +8',
          cost: 20_000,
          ratingDelta: 0.18,
          satisfactionDelta: 18,
          reputationDelta: 8,
          outcomeText: 'Masak bareng Bayu jadi acara mingguan favorit di kos! Semua anak kos makin akrab.',
        },
        optionB: {
          label: 'Pinjamkan dapur & alat masak saja',
          sublabel: 'Gratis · Kepuasan +8 · Rating +0,08★',
          ratingDelta: 0.08,
          satisfactionDelta: 8,
          reputationDelta: 3,
          outcomeText: 'Bayu masak sendiri dan berbagi sepiring buat Juragan.',
        },
      },
      {
        step: 3,
        title: 'Bayu Ikut Lomba & Bawa Nama Kos',
        waTeaser: 'JURAGAN! Saya lolos final lomba debat antar kampus! Boleh Juragan dukung & pasang banner kos di acara?',
        minDaysStayed: 5,
        dialogIntro: () =>
          `"Juragan, saya Bayu! Alhamdulillah lolos final lomba debat antar kampus. Boleh kos kita jadi sponsor kecil & Juragan datang nonton?"`,
        optionA: {
          label: 'Dukung & pasang banner kos (Rp 40.000)',
          sublabel: 'Biaya Rp 40.000 · +Rp 120.000 hadiah · Rating +0,28★ · Reputasi +12',
          cost: 40_000,
          moneyDelta: 120_000,
          ratingDelta: 0.28,
          satisfactionDelta: 22,
          reputationDelta: 12,
          grantsFlag: 'bayu_champion',
          outcomeText: 'Arc Bayu SELESAI! Banner kos tampil di acara kampus & Bayu jadi duta kos di kampusnya!',
        },
        optionB: {
          label: 'Doakan & bagikan info ke grup kos (gratis)',
          sublabel: 'Gratis · Rating +0,16★ · Reputasi +6',
          ratingDelta: 0.16,
          satisfactionDelta: 12,
          reputationDelta: 6,
          grantsFlag: 'bayu_champion',
          outcomeText: 'Arc Bayu SELESAI! Dia bangga dan rajin merekomendasikan kos ke teman kampusnya.',
        },
      },
    ],
  },

  anggita: {
    id: 'anggita',
    name: 'Anggita',
    roleLabel: 'Karyawati Pindah Tugas',
    trait: 'rapi',
    sensitive: true,
    bandel: false,
    unlockChapter: 3,
    steps: [
      {
        step: 1,
        title: 'Anggita Butuh Kamar Dekat Kantor',
        waTeaser: 'Halo Juragan, saya Anggita, baru pindah tugas ke kantor dekat kos. Boleh tanya kamar yang paling tenang?',
        minDaysStayed: 2,
        dialogIntro: (roomId) =>
          `"Juragan, saya Anggita (Kamar ${roomId}). Saya baru dipindahtugaskan ke kantor dekat sini, butuh kamar yang rapi & tenang buat istirahat."`,
        optionA: {
          label: 'Bantu rapikan kamar & jelaskan area tenang (gratis)',
          sublabel: 'Gratis · Kepuasan +18 · Rating +0,14★ · Reputasi +8',
          ratingDelta: 0.14,
          satisfactionDelta: 18,
          reputationDelta: 8,
          outcomeText: 'Anggita puas dengan kamar rapi & area tenang. Dia langsung betah dan berencana lama tinggal.',
        },
        optionB: {
          label: 'Tawarkan kamar yang tersedia apa adanya',
          sublabel: 'Gratis · Kepuasan +6 · Rating +0,04★',
          ratingDelta: 0.04,
          satisfactionDelta: 6,
          reputationDelta: 2,
          outcomeText: 'Anggita menerima kamar yang ada, walau masih berharap bisa lebih tenang.',
        },
      },
      {
        step: 2,
        title: 'Anggita Lembur & Butuh WiFi Kencang',
        waTeaser: 'Juragan, kantor saya penuh deadline. Bisa pasang WiFi Pro biar meeting online dari kamar lancar?',
        minDaysStayed: 4,
        dialogIntro: () =>
          `"Juragan, maaf nih, minggu ini saya lembur & meeting online tiap malam. Kalau WiFi kos bisa di-upgrade, saya siap bayar iurannya."`,
        optionA: {
          label: 'Pasang WiFi Pro & iuran dibagi (Rp 60.000)',
          sublabel: 'Biaya Rp 60.000 · Kepuasan +20 · Rating +0,18★ · Reputasi +10',
          cost: 60_000,
          ratingDelta: 0.18,
          satisfactionDelta: 20,
          reputationDelta: 10,
          grantsFlag: 'anggita_internet',
          outcomeText: 'Meeting online Anggita lancar! Anak kos lain ikut memuji WiFi kos yang kencang.',
        },
        optionB: {
          label: 'Minta tethering HP & sabar sedikit',
          sublabel: 'Gratis · Kepuasan −6 · Rating −0,04★',
          ratingDelta: -0.04,
          satisfactionDelta: -6,
          reputationDelta: -2,
          outcomeText: 'Anggita agak kecewa karena meeting online tetap tersendat.',
        },
      },
      {
        step: 3,
        title: 'Anggita Resign & Buka Usaha Sendiri',
        waTeaser: 'JURAGAN! Saya Anggita, mau resign & buka katering sehat. Boleh kerja sama dengan Warung kos?',
        minDaysStayed: 6,
        dialogIntro: () =>
          `"Juragan, saya sudah mantap resign dan buka katering sehat. Kalau Warung kos mau jadi mitra pertama, untungnya bisa dibagi!"`,
        optionA: {
          label: 'Jadi mitra katering & sediakan stan Warung (Rp 50.000)',
          sublabel: 'Biaya Rp 50.000 · +Rp 100.000 bonus · Rating +0,26★ · Reputasi +12',
          cost: 50_000,
          moneyDelta: 100_000,
          ratingDelta: 0.26,
          satisfactionDelta: 22,
          reputationDelta: 12,
          grantsFlag: 'anggita_partner',
          outcomeText: 'Arc Anggita SELESAI! Katering sehatnya jadi mitra Warung kos & omset naik permanen.',
        },
        optionB: {
          label: 'Beri selamat & pesan katering tiap Jumat (gratis)',
          sublabel: 'Gratis · Rating +0,16★ · Reputasi +6',
          ratingDelta: 0.16,
          satisfactionDelta: 12,
          reputationDelta: 6,
          grantsFlag: 'anggita_partner',
          outcomeText: 'Arc Anggita SELESAI! Anak kos tiap Jumat dapat makan sehat dari katering Anggita.',
        },
      },
    ],
  },

  fajar: {
    id: 'fajar',
    name: 'Fajar',
    roleLabel: 'Mahasiswa Akhir',
    trait: 'rapi',
    sensitive: true,
    bandel: false,
    unlockChapter: 1,
    steps: [
      {
        step: 1,
        title: 'Fajar Deadline Skripsi & Butuh Kamar Tenang',
        waTeaser: 'Juragan, saya Fajar, mahasiswa akhir yang lagi kejar deadline skripsi. Butuh kamar paling tenang buat nugas.',
        minDaysStayed: 1,
        dialogIntro: (roomId) =>
          `"Juragan, saya Fajar (Kamar ${roomId}). Semester ini harus lulus, tapi kamar sebelah agak ramai. Boleh bantu carikan jam tenang & meja belajar?"`,
        optionA: {
          label: 'Pasang meja belajar & atur jam tenang (Rp 35.000)',
          sublabel: 'Biaya Rp 35.000 · Kepuasan +18 · Rating +0,16★ · Reputasi +8',
          cost: 35_000,
          ratingDelta: 0.16,
          satisfactionDelta: 18,
          reputationDelta: 8,
          outcomeText: 'Fajar akhirnya bisa fokus! Dia janji kasih review bagus begitu lulus (+0.16 Rating).',
        },
        optionB: {
          label: 'Beri tips jam tenang saja (gratis)',
          sublabel: 'Gratis · Kepuasan +6 · Rating +0,05★',
          ratingDelta: 0.05,
          satisfactionDelta: 6,
          reputationDelta: 2,
          outcomeText: 'Fajar mengangguk dan mulai atur jadwal nugasnya sendiri.',
        },
      },
      {
        step: 2,
        title: 'Fajar Nugas Sampai Subuh Butuh Kopi',
        waTeaser: 'Juragan, saya nugas sampai subuh. Boleh titip kopi saset & air panas di teras buat begadang?',
        minDaysStayed: 3,
        dialogIntro: () =>
          `"Juragan, saya Fajar. Revisi bab 4 makin mepet, boleh titip kopi saset & air panas biar kuat sampai subuh?"`,
        optionA: {
          label: 'Bawakan kopi hangat & camilan (Rp 15.000)',
          sublabel: 'Biaya Rp 15.000 · Kepuasan +16 · Rating +0,14★',
          cost: 15_000,
          ratingDelta: 0.14,
          satisfactionDelta: 16,
          reputationDelta: 4,
          outcomeText: 'Fajar terharu dan makin semangat ngerjain skripsinya.',
        },
        optionB: {
          label: 'Pinjamkan dispenser & saset kopi',
          sublabel: 'Gratis · Kepuasan +8 · Rating +0,06★',
          ratingDelta: 0.06,
          satisfactionDelta: 8,
          reputationDelta: 2,
          outcomeText: 'Fajar berterima kasih dan lanjut nugas dengan sisa kopi.',
        },
      },
      {
        step: 3,
        title: 'Fajar Lulus & Traktir Anak Kos',
        waTeaser: 'JURAGAN!! Saya LULUS sidang skripsi! Mau traktir anak kos di teras kos, Juragan wajib datang ya!',
        minDaysStayed: 5,
        dialogIntro: () =>
          `"Juragan! Alhamdulillah saya lulus sidang! Terima kasih kamar & fasilitasnya. Saya mau traktir anak kos di teras, boleh?"`,
        optionA: {
          label: 'Ikut syukuran & bantu siapkan konsumsi (Rp 40.000)',
          sublabel: 'Biaya Rp 40.000 · +Rp 100.000 traktiran · Rating +0,26★ · Reputasi +12',
          cost: 40_000,
          moneyDelta: 100_000,
          ratingDelta: 0.26,
          satisfactionDelta: 22,
          reputationDelta: 12,
          outcomeText: 'Arc Fajar SELESAI! Syukuran lulus jadi acara hangat kos & dia tulis review bintang 5!',
        },
        optionB: {
          label: 'Cukup doakan & terima nasi kotaknya',
          sublabel: 'Gratis · Rating +0,16★ · Reputasi +6',
          ratingDelta: 0.16,
          satisfactionDelta: 12,
          reputationDelta: 6,
          outcomeText: 'Arc Fajar SELESAI! Dia tetap membagikan nasi kotak ke penghuni lain.',
        },
      },
    ],
  },

  lintang: {
    id: 'lintang',
    name: 'Lintang',
    roleLabel: 'Kreator Konten',
    trait: 'ramah',
    sensitive: false,
    bandel: false,
    unlockChapter: 2,
    steps: [
      {
        step: 1,
        title: 'Lintang Butuh Studio Kecil Buat Konten',
        waTeaser: 'Halo Juragan! Saya Lintang, kreator konten. Boleh bikin konten di kamar & teras kos yang estetik?',
        minDaysStayed: 2,
        dialogIntro: (roomId) =>
          `"Juragan, saya Lintang (Kamar ${roomId}). Saya bikin konten tiap hari, boleh tanya area kos yang boleh dipakai & aman buat alat?"`,
        optionA: {
          label: 'Tunjukkan spot estetik & izinkan konten (gratis)',
          sublabel: 'Gratis · Kepuasan +16 · Rating +0,14★ · Reputasi +6',
          ratingDelta: 0.14,
          satisfactionDelta: 16,
          reputationDelta: 6,
          outcomeText: 'Konten Lintang bikin kos makin dikenal tanpa biaya iklan!',
        },
        optionB: {
          label: 'Minta konten hanya di dalam kamar',
          sublabel: 'Gratis · Kepuasan +6 · Rating +0,05★',
          ratingDelta: 0.05,
          satisfactionDelta: 6,
          reputationDelta: 2,
          outcomeText: 'Lintang mengangguk dan tetap menghormati privasi penghuni.',
        },
      },
      {
        step: 2,
        title: 'Lintang Kekurangan Alat Konten',
        waTeaser: 'Juragan, lampu ring light saya rusak. Boleh pinjam lampu teras atau bantu beli yang murah?',
        minDaysStayed: 4,
        dialogIntro: () =>
          `"Juragan, ring light & mic saya rusak. Kalau bisa bantu beli yang sederhana, konten kos bisa makin rapi hasilnya."`,
        optionA: {
          label: 'Bantu beli ring light & mic murah (Rp 55.000)',
          sublabel: 'Biaya Rp 55.000 · +Rp 80.000 promosi kos · Rating +0,20★ · Reputasi +10',
          cost: 55_000,
          moneyDelta: 80_000,
          ratingDelta: 0.2,
          satisfactionDelta: 18,
          reputationDelta: 10,
          outcomeText: 'Hasil konten maklin bagus, kos makin viral & rating ikut naik!',
        },
        optionB: {
          label: 'Pinjamkan lampu teras kos',
          sublabel: 'Gratis · Rating +0,08★',
          ratingDelta: 0.08,
          satisfactionDelta: 8,
          reputationDelta: 2,
          outcomeText: 'Lintang tetap berkarya dengan alat seadanya.',
        },
      },
      {
        step: 3,
        title: 'Lintang Ikut Lomba Kreator Kampung',
        waTeaser: 'JURAGAN! Saya ikut lomba kreator kampung & pakai kos sebagai latar! Boleh dukung voting?',
        minDaysStayed: 6,
        dialogIntro: () =>
          `"Juragan, saya ikut lomba kreator kampung. Kos kita mau jadi latar video? Kalau menang, nama kos makin dikenal se-kecamatan!"`,
        optionA: {
          label: 'Dukung lomba & bantu properti video (Rp 45.000)',
          sublabel: 'Biaya Rp 45.000 · +Rp 150.000 hadiah · Rating +0,28★ · Reputasi +14',
          cost: 45_000,
          moneyDelta: 150_000,
          ratingDelta: 0.28,
          satisfactionDelta: 20,
          reputationDelta: 14,
          outcomeText: 'Arc Lintang SELESAI! Video kos menang lomba & nama kos viral se-kecamatan!',
        },
        optionB: {
          label: 'Bagikan video ke grup WA (gratis)',
          sublabel: 'Gratis · Rating +0,18★ · Reputasi +8',
          ratingDelta: 0.18,
          satisfactionDelta: 12,
          reputationDelta: 8,
          outcomeText: 'Arc Lintang SELESAI! Video kos banyak dibagikan warga.',
        },
      },
    ],
  },
};

export function createNamedArcTenant(arcId: NamedArcId, availableRents?: number[]): TenantData {
  const def = CHARACTER_ARCS[arcId];
  const baseRent =
    availableRents && availableRents.length > 0
      ? Math.min(...availableRents)
      : arcId === 'sari'
      ? 600_000
      : 260_000;
  const presets: Record<
    NamedArcId,
    {
      archetype: TenantData['archetype'];
      bio: string;
      wishSummary: string;
      preferredFurniture: TenantData['preferredFurniture'];
      excuse: string;
      shirtColor: number;
      pantsColor: number;
      skinColor: number;
      hairColor: number;
      hasHijab: boolean;
      hasCap: boolean;
      needsAC: boolean;
      wifiSensitive: boolean;
      messiness: number;
    }
  > = {
    dimas: {
      archetype: 'mahasiswa',
      bio: 'Mahasiswa semester akhir pejuang skripsi. Ramah, rajin, tapi kadang kiriman dari kampung agak telat.',
      wishSummary: 'Butuh kamar tenang buat nugas skripsi (Meja Belajar sangat membantu!)',
      preferredFurniture: ['kasur', 'meja'],
      excuse: 'Kiriman dari orang tua telat 2 hari Juragan, lagi kebut revisi skripsi...',
      shirtColor: 0x3b82f6,
      pantsColor: 0x1e293b,
      skinColor: 0xe6b89c,
      hairColor: 0x1c1917,
      hasHijab: false,
      hasCap: false,
      needsAC: false,
      wifiSensitive: true,
      messiness: 0.25,
    },
    sari: {
      archetype: 'karyawan',
      bio: 'Karyawati kantoran yang super rapi dan disiplin. Butuh kamar hening dan nyaman untuk istirahat & meeting.',
      wishSummary: 'Cari kamar rapi, tenang, dan kalau bisa ada AC / Kipas',
      preferredFurniture: ['kasur', 'lemari', 'kipas'],
      excuse: 'Payroll kantor lagi mundur sehari Juragan, besok pasti langsung transfer.',
      shirtColor: 0xec4899,
      pantsColor: 0x334155,
      skinColor: 0xf1c27d,
      hairColor: 0x292524,
      hasHijab: true,
      hasCap: false,
      needsAC: false,
      wifiSensitive: true,
      messiness: 0.1,
    },
    ucok: {
      archetype: 'anak_rantau',
      bio: 'Driver ojol pekerja keras asal Medan. Suaranya lantang & sering pulang malam, tapi setia kawan!',
      wishSummary: 'Butuh kamar praktis & parkiran motor aman buat narik ojol',
      preferredFurniture: ['kasur', 'kipas'],
      excuse: 'Orderan lagi anyep minggu ini Bos, kasih waktu bentar ya!',
      shirtColor: 0x16a34a,
      pantsColor: 0x1e293b,
      skinColor: 0xc68642,
      hairColor: 0x171717,
      hasHijab: false,
      hasCap: true,
      needsAC: false,
      wifiSensitive: false,
      messiness: 0.45,
    },
    rina_tono: {
      archetype: 'wfh',
      bio: 'Pasangan muda baru menikah yang merantau kerja. Kadang agak berantakan & emosian kalau capek, tapi hatinya baik.',
      wishSummary: 'Cari kamar nyaman buat berdua (Kasur & Lemari)',
      preferredFurniture: ['kasur', 'lemari'],
      excuse: 'Baru kepake buat cicilan motor Juragan, dua hari lagi gajian cair kok.',
      shirtColor: 0xf59e0b,
      pantsColor: 0x334155,
      skinColor: 0xe0ac69,
      hairColor: 0x1f2937,
      hasHijab: true,
      hasCap: false,
      needsAC: false,
      wifiSensitive: false,
      messiness: 0.55,
    },
    mbah_darmi: {
      archetype: 'anak_rantau',
      bio: 'Nenek pensiunan yang ramah dan jago masak masakan Jawa. Butuh kamar Lantai 1 karena lutut tidak kuat tangga.',
      wishSummary: 'WAJIB Kamar Lantai 1 (lutut tidak kuat naik tangga) · Suka berbagi masakan',
      preferredFurniture: ['kasur', 'kipas'],
      excuse: 'Uang pensiun Mbah baru bisa diambil besok pagi di kantor pos ya Nak.',
      shirtColor: 0x8b5cf6,
      pantsColor: 0x3f3f46,
      skinColor: 0xd9a074,
      hairColor: 0x9ca3af,
      hasHijab: true,
      hasCap: false,
      needsAC: false,
      wifiSensitive: false,
      messiness: 0.08,
    },
    bayu: {
      archetype: 'mahasiswa',
      bio: 'Mahasiswa baru rantau dari luar kota. Ramah, antusias, tapi masih bingung soal kos & lingkungan barunya.',
      wishSummary: 'Cari kamar dekat kampus dengan meja belajar & WiFi lancar',
      preferredFurniture: ['kasur', 'meja', 'kipas'],
      excuse: 'Kiriman dari orang tua baru masuk besok Juragan, sabar ya!',
      shirtColor: 0x0ea5e9,
      pantsColor: 0x1e293b,
      skinColor: 0xe6b89c,
      hairColor: 0x1c1917,
      hasHijab: false,
      hasCap: true,
      needsAC: false,
      wifiSensitive: true,
      messiness: 0.35,
    },
    anggita: {
      archetype: 'karyawan',
      bio: 'Karyawati yang baru pindah tugas ke kantor dekat kos. Rapi, disiplin, dan butuh kamar tenang untuk lembur.',
      wishSummary: 'Cari kamar rapi & tenang, kalau bisa ada AC / WiFi Pro',
      preferredFurniture: ['kasur', 'lemari', 'ac'],
      excuse: 'Payroll kantor baru cair tanggal 5 Juragan, saya transfer tepat waktu.',
      shirtColor: 0x8b5cf6,
      pantsColor: 0x334155,
      skinColor: 0xf1c27d,
      hairColor: 0x292524,
      hasHijab: true,
      hasCap: false,
      needsAC: true,
      wifiSensitive: true,
      messiness: 0.12,
    },
    fajar: {
      archetype: 'mahasiswa',
      bio: 'Mahasiswa akhir yang sedang kejar deadline skripsi. Rapi, fokus, dan butuh kamar paling tenang.',
      wishSummary: 'Butuh kamar tenang + meja belajar buat nugas skripsi',
      preferredFurniture: ['kasur', 'meja'],
      excuse: 'Kiriman orang tua telat 2 hari Juragan, lagi kebut revisi bab 4.',
      shirtColor: 0x3b82f6,
      pantsColor: 0x334155,
      skinColor: 0xe6b89c,
      hairColor: 0x1c1917,
      hasHijab: false,
      hasCap: true,
      needsAC: false,
      wifiSensitive: true,
      messiness: 0.15,
    },
    lintang: {
      archetype: 'kreator',
      bio: 'Kreator konten yang ramah dan kreatif. Sering bikin video di area kos, butuh tempat estetik & izin penghuni.',
      wishSummary: 'Cari kamar terang & estetik buat bikin konten, WiFi lancar',
      preferredFurniture: ['kasur', 'meja', 'kipas'],
      excuse: 'Pendapatan konten baru cair besok Juragan, aman kok.',
      shirtColor: 0xec4899,
      pantsColor: 0x1e293b,
      skinColor: 0xf1c27d,
      hairColor: 0x292524,
      hasHijab: true,
      hasCap: false,
      needsAC: false,
      wifiSensitive: true,
      messiness: 0.3,
    },
  };
  const p = presets[arcId];
  return {
    id: `named_${arcId}_${Date.now()}`,
    name: def.name,
    archetype: p.archetype,
    archetypeLabel: `${def.roleLabel} · ${TRAIT_LABELS[def.trait].label}`,
    bio: p.bio,
    wishSummary: p.wishSummary,
    preferredFurniture: [...p.preferredFurniture],
    excuse: p.excuse,
    dailyBudget: Math.max(250_000, baseRent + 80_000),
    shirtColor: p.shirtColor,
    pantsColor: p.pantsColor,
    skinColor: p.skinColor,
    hairColor: p.hairColor,
    hasHijab: p.hasHijab,
    hasCap: p.hasCap,
    needsAC: p.needsAC,
    wifiSensitive: p.wifiSensitive,
    messiness: p.messiness,
    lateChance: ECONOMY_CONFIG.rentAndArrears.traitLateChance[def.trait],
    trait: def.trait,
    satisfaction: 78,
    lastSatisfactionDelta: 0,
    rentStatus: 'paid',
    daysStayed: 0,
    missedPayments: 0,
    agreedRent: 0,
    matchScore: 0,
    storyArcId: arcId,
    storyArcStep: 0,
    storyArcDone: false,
  };
}

export function pickNextNamedArcForChapter(state: GameState): NamedArcId | null {
  const sp = ensureStoryProgress(state);
  const level = getCurrentPlayerLevel(state);
  const existingArcs = new Set<string>([
    ...(sp.spawnedNamedTenants ?? []),
    ...(sp.completedCharacterArcs ?? []),
    ...state.rooms.map((r) => r.tenant?.storyArcId).filter((x): x is NamedArcId => Boolean(x)),
  ]);
  const order: NamedArcId[] = ['dimas', 'sari', 'ucok', 'rina_tono', 'mbah_darmi'];
  for (const id of order) {
    if (existingArcs.has(id)) continue;
    const def = CHARACTER_ARCS[id];
    // Dimas always appears first (Bab 1), Sari & Ucok Bab 2 (or day >= 2), Rina & Tono Bab 3 (or day >= 4), Mbah Darmi Bab 4 (or day >= 6)
    const dayUnlock = id === 'dimas' ? 1 : id === 'sari' ? 2 : id === 'ucok' ? 3 : id === 'rina_tono' ? 4 : 6;
    if (level >= def.unlockChapter || state.day >= dayUnlock || state.testMode) {
      // Mbah Darmi needs an empty floor 1 room
      if (id === 'mbah_darmi' && !state.rooms.some((r) => !r.tenant && r.floor === 1)) continue;
      return id;
    }
  }
  return null;
}

// ============================================================================
// 2) KARTU DILEMA / KEPUTUSAN (1x per 1-2 hari, selalu 2 pilihan untung-rugi)
// ============================================================================

export interface DilemmaCardDef {
  id: string;
  title: string;
  speaker: string;
  role: string;
  text: string;
  minDay: number;
  optionA: {
    label: string;
    sublabel: string;
    moneyDelta?: number;
    ratingDelta?: number;
    satisfactionAllDelta?: number;
    reputationDelta?: number;
    rentMarkupDeltaPct?: number;
    spawnNightGuest?: boolean;
    outcome: string;
  };
  optionB: {
    label: string;
    sublabel: string;
    moneyDelta?: number;
    ratingDelta?: number;
    satisfactionAllDelta?: number;
    reputationDelta?: number;
    outcome: string;
  };
}

export const DILEMMA_CARDS: DilemmaCardDef[] = [
  {
    id: 'naik_sewa_10',
    title: 'Dilema Tarif: Naikkan Sewa 10%?',
    speaker: 'Catatan Keuangan',
    role: 'Keputusan Juragan',
    text: 'Harga listrik & bahan pokok mulai naik! Kalau kamu menaikkan tarif sewa 10%, pemasukan bulanan meningkat, tapi anak kos pasti bakal protes.',
    minDay: 3,
    optionA: {
      label: 'Naikkan sewa +10% sekarang',
      sublabel: 'Sewa kamar +10% · Kepuasan semua penghuni −14 · Rating −0,12★',
      ratingDelta: -0.12,
      satisfactionAllDelta: -14,
      reputationDelta: -8,
      rentMarkupDeltaPct: 10,
      outcome: 'Tarif sewa resmi naik 10%! Dompet makin tebal, tapi grup WA kos mulai ramai keluhan.',
    },
    optionB: {
      label: 'Pertahankan harga lama dulu',
      sublabel: 'Pemasukan tetap · Kepuasan semua penghuni +8 · Reputasi +6',
      ratingDelta: 0.05,
      satisfactionAllDelta: 8,
      reputationDelta: 6,
      outcome: 'Anak kos lega tarif tidak naik! Mereka makin betah bertahan di kosanmu.',
    },
  },
  {
    id: 'tamu_malam_bayar',
    title: 'Dilema Jam Malam: Tamu Menginap Berbayar',
    speaker: 'Tamu Tengah Malam',
    role: 'Keputusan Juragan',
    text: 'Seorang tamu mengetuk pagar malam-malam, menawarkan uang Rp 120.000 asal boleh menginap di kamar temannya tanpa lapor Pak RT. Risiko bikin berisik & ditegur tetangga!',
    minDay: 2,
    optionA: {
      label: 'Terima & ambil Rp 120.000',
      sublabel: '+Rp 120.000 langsung · Risiko keributan (Rating −0,18★, Reputasi −10)',
      moneyDelta: 120_000,
      ratingDelta: -0.18,
      satisfactionAllDelta: -8,
      reputationDelta: -10,
      spawnNightGuest: true,
      outcome: 'Uang Rp 120.000 masuk kantong, tapi malamnya suara tawa mereka bikin kamar sebelah komplain!',
    },
    optionB: {
      label: 'Tolak tegas sesuai aturan kos',
      sublabel: 'Rp 0 · Reputasi +8 · Rating +0,06★ · Penghuni tenang',
      ratingDelta: 0.06,
      satisfactionAllDelta: 6,
      reputationDelta: 8,
      outcome: 'Aturan jam malam terjaga! Tetangga & anak kos menghargai ketegasanmu.',
    },
  },
  {
    id: 'tukang_murah_vs_mahal',
    title: 'Dilema Perawatan: Tukang Murah vs Teknisi Resmi',
    speaker: 'Kang Servis Keliling',
    role: 'Keputusan Juragan',
    text: 'Saluran air & kelistrikan kos perlu perawatan berkala. Ada tukang keliling murah (Rp 90.000, tapi kualitas untung-untungan) vs teknisi resmi (Rp 210.000, bergaransi).',
    minDay: 4,
    optionA: {
      label: 'Pakai tukang keliling murah (−Rp 90.000)',
      sublabel: 'Hemat Rp 120rb · 40% risiko rusak lagi & bikin komplain',
      moneyDelta: -90_000,
      ratingDelta: -0.05,
      satisfactionAllDelta: -5,
      reputationDelta: -2,
      outcome: 'Hemat di awal, tapi pekerjaannya agak asal-asalan — semoga awet beberapa hari ke depan.',
    },
    optionB: {
      label: 'Panggil teknisi resmi bergaransi (−Rp 210.000)',
      sublabel: 'Biaya Rp 210.000 · Aman awet · Kepuasan +10 · Rating +0,08★',
      moneyDelta: -210_000,
      ratingDelta: 0.08,
      satisfactionAllDelta: 10,
      reputationDelta: 6,
      outcome: 'Teknisi resmi membereskan instalasi dengan rapi! Anak kos merasa aman dan nyaman.',
    },
  },
  {
    id: 'perang_harga_melati',
    title: 'Dilema Saingan: Kos Melati Banting Harga!',
    speaker: 'Berita Kampung',
    role: 'Persaingan Kos Melati',
    text: 'Kos Melati di seberang baru sebar brosur diskon besar-besaran! Mau ikut banting harga (uang berkurang) atau tingkatkan layanan biar tetap unggul?',
    minDay: 5,
    optionA: {
      label: 'Beri cashback kebersihan ke penghuni (−Rp 100.000)',
      sublabel: 'Keluar Rp 100.000 · Kepuasan +15 · Rating +0,12★ · Tahan penghuni pindah',
      moneyDelta: -100_000,
      ratingDelta: 0.12,
      satisfactionAllDelta: 15,
      reputationDelta: 10,
      outcome: 'Anak kos batal melirik Kos Melati! Mereka bilang pelayanan di sini jauh lebih manusiawi.',
    },
    optionB: {
      label: 'Biarkan saja, jaga kas tetap aman',
      sublabel: 'Rp 0 · Kepuasan −8 · Rating −0,08★ (Kos Melati mencuri perhatian)',
      ratingDelta: -0.08,
      satisfactionAllDelta: -8,
      reputationDelta: -4,
      outcome: 'Kas memang aman, tapi beberapa penghuni mulai membandingkan harga dengan Kos Melati.',
    },
  },
  {
    id: 'hemat_wifi_vs_upgrade',
    title: 'Dilema Internet: Turunkan Paket WiFi?',
    speaker: 'Tagihan Provider',
    role: 'Keputusan Juragan',
    text: 'Provider menawarkan paket hemat (hemat Rp 80.000/bulan tapi kecepatan dipangkas separuh) atau tetap paket cepat untuk anak kos yang kuliah online & WFH.',
    minDay: 6,
    optionA: {
      label: 'Pindah ke paket hemat (+Rp 80.000 hemat)',
      sublabel: '+Rp 80.000 kas · Kepuasan −12 · Rating −0,10★ (WiFi lemot)',
      moneyDelta: 80_000,
      ratingDelta: -0.1,
      satisfactionAllDelta: -12,
      reputationDelta: -6,
      outcome: 'Pengeluaran internet turun, tapi anak kos yang WFH & kuliah online langsung mengeluh buffering!',
    },
    optionB: {
      label: 'Pertahankan paket kencang (−Rp 60.000 maintenance)',
      sublabel: 'Keluar Rp 60.000 · Kepuasan +10 · Rating +0,08★',
      moneyDelta: -60_000,
      ratingDelta: 0.08,
      satisfactionAllDelta: 10,
      reputationDelta: 6,
      outcome: 'Internet ngebut lancar jaya! Anak kos memuji WiFi kos yang stabil.',
    },
  },
  {
    id: 'naik_sewa_20',
    title: 'Dilema Tarif: Naikkan 20% atau Bertahap?',
    speaker: 'Catatan Keuangan',
    role: 'Keputusan Juragan',
    text: 'Biaya air & listrik naik dua kali lipat bulan ini. Naikkan sewa 20% sekaligus biar kas aman, atau bertahap 5% supaya anak kos tidak kabur?',
    minDay: 7,
    optionA: {
      label: 'Naikkan 20% sekaligus (kas langsung aman)',
      sublabel: 'Sewa +20% · Kepuasan −22 · Rating −0,18★ · Reputasi −10',
      ratingDelta: -0.18,
      satisfactionAllDelta: -22,
      reputationDelta: -10,
      rentMarkupDeltaPct: 20,
      outcome: 'Kas kos aman, tapi grup WA anak kos ramai membahas kenaikan tarif yang mendadak.',
    },
    optionB: {
      label: 'Naikkan bertahap 5% per 2 bulan',
      sublabel: 'Sewa tetap dulu · Kepuasan +4 · Rating +0,06★ · Reputasi +8',
      ratingDelta: 0.06,
      satisfactionAllDelta: 4,
      reputationDelta: 8,
      outcome: 'Anak kos menghargai kenaikan bertahap yang masuk akal. Kas tetap sehat.',
    },
  },
  {
    id: 'tamu_vip_dua_hari',
    title: 'Dilema Tamu: VIP Ingin Menginap 2 Hari',
    speaker: 'Kolega Pak RT',
    role: 'Keputusan Juragan',
    text: 'Kolega Pak RT ingin menginap 2 hari di kamar kosong dengan bayaran Rp 400.000, tapi tanpa lapor buku tamu dan minta jangan diganggu.',
    minDay: 9,
    optionA: {
      label: 'Terima Rp 400.000 & siapkan kamar terbaik',
      sublabel: '+Rp 400.000 · Rating −0,10★ · Reputasi −8 (aturan buku tamu dilanggar)',
      moneyDelta: 400_000,
      ratingDelta: -0.1,
      satisfactionAllDelta: -6,
      reputationDelta: -8,
      outcome: 'Uang masuk, tapi Pak RT sempat menegur soal buku tamu yang kosong.',
    },
    optionB: {
      label: 'Tolak halus, minta lapor buku tamu dulu',
      sublabel: 'Reputasi +10 · Rating +0,08★ · Aman aturan',
      ratingDelta: 0.08,
      satisfactionAllDelta: 6,
      reputationDelta: 10,
      outcome: 'Pak RT memuji ketertiban kos. Koleganya menginap lewat prosedur resmi.',
    },
  },
  {
    id: 'warung_buka_malam',
    title: 'Dilema Warung: Buka Sampai Jam 1 Malam?',
    speaker: 'Bu Dewi',
    role: 'Keputusan Juragan',
    text: 'Anak kos minta Warung buka sampai jam 1 malam biar bisa pesan makan setelah lembur. Tapi tetangga mulai terganggu suara & lampu terang.',
    minDay: 11,
    optionA: {
      label: 'Buka sampai 01.00 (omset ekstra)',
      sublabel: '+Rp 150.000 omset · Rating −0,12★ · Reputasi −6 (tetangga protes)',
      moneyDelta: 150_000,
      ratingDelta: -0.12,
      satisfactionAllDelta: 12,
      reputationDelta: -6,
      outcome: 'Omset Warung naik, tapi tetangga mengeluh lampu terang sampai larut malam.',
    },
    optionB: {
      label: 'Tutup seperti biasa jam 22.00',
      sublabel: 'Reputasi +8 · Rating +0,05★ · Tetangga tenang',
      ratingDelta: 0.05,
      satisfactionAllDelta: -4,
      reputationDelta: 8,
      outcome: 'Jam tenang terjaga. Anak kos yang lembur memesan lewat layanan antar saja.',
    },
  },
  {
    id: 'anak_kos_merokok',
    title: 'Dilema Aturan: Anak Kos Merokok di Teras',
    speaker: 'Anak Kos Lantai 1',
    role: 'Keputusan Juragan',
    text: 'Seorang anak kos merokok di teras tengah malam. Kalau ditegur tegas dia bisa pindah, kalau dibiarkan anak kos lain mulai tidak nyaman.',
    minDay: 13,
    optionA: {
      label: 'Tegur tegas & buat aturan tertulis',
      sublabel: 'Reputasi +8 · Rating +0,08★ · Risiko penghuni tersinggung pindah',
      ratingDelta: 0.08,
      satisfactionAllDelta: -6,
      reputationDelta: 8,
      outcome: 'Aturan kos jadi jelas. Anak kos lain lega, tapi yang merokok sempat terlihat bete.',
    },
    optionB: {
      label: 'Tegur halus & siapkan area merokok jauh dari kamar',
      sublabel: 'Kepuasan +10 · Rating +0,10★ · Reputasi +4',
      ratingDelta: 0.1,
      satisfactionAllDelta: 10,
      reputationDelta: 4,
      outcome: 'Semua senang: yang merokok tetap dihormati, penghuni lain tidak terganggu asap.',
    },
  },
  {
    id: 'utang_vs_renovasi',
    title: 'Dilema Kas: Bayar Utang atau Renovasi?',
    speaker: 'Catatan Keuangan',
    role: 'Keputusan Juragan',
    text: 'Ada utang Modal Lantai 2 yang bunganya jalan terus, tapi kamar mulai rusak dan AC butuh servis. Kas hanya cukup untuk satu.',
    minDay: 15,
    optionA: {
      label: 'Lunasi utang Modal Lantai 2 dulu',
      sublabel: 'Reputasi +10 · Rating +0,06★ · Bunga berhenti, perawatan tertunda',
      ratingDelta: 0.06,
      satisfactionAllDelta: 4,
      reputationDelta: 10,
      outcome: 'Bunga utang berhenti! Beberapa kamar perlu perbaikan kecil minggu depan.',
    },
    optionB: {
      label: 'Perbaiki kamar & AC dulu',
      sublabel: 'Kepuasan +14 · Rating +0,12★ · Utang tetap berjalan',
      ratingDelta: 0.12,
      satisfactionAllDelta: 14,
      reputationDelta: 2,
      outcome: 'Anak kos betah karena kamar sejuk dan rapi, tapi utang tetap berbunga.',
    },
  },
];

// ============================================================================
// 3) EVENT MINGGUAN (Min. 3: Kerja Bakti RT, Mati Listrik, 17-an)
// ============================================================================

export interface WeeklyEventDef {
  id:
    | 'kerja_bakti'
    | 'mati_listrik'
    | 'tujuh_belasan'
    | 'banjir_kampung'
    | 'posyandu_donor'
    | 'bazar_umkm';
  title: string;
  speaker: string;
  text: string;
  optionA: {
    label: string;
    sublabel: string;
    cost: number;
    ratingDelta: number;
    reputationDelta: number;
    satisfactionAllDelta: number;
    outcome: string;
  };
  optionB: {
    label: string;
    sublabel: string;
    cost: number;
    ratingDelta: number;
    reputationDelta: number;
    satisfactionAllDelta: number;
    outcome: string;
  };
}

export const WEEKLY_EVENTS: WeeklyEventDef[] = [
  {
    id: 'kerja_bakti',
    title: 'Event Mingguan: Kerja Bakti RT 04!',
    speaker: 'Pak RT Hendra',
    text: '"Pagi Juragan! Minggu ini warga RT 04 kerja bakti bersihkan selokan & jalan depan kos. Ikut turun bareng + sumbang air mineral biar nama kos makin harum?"',
    optionA: {
      label: 'Ikut kerja bakti & sumbang konsumsi (Rp 60.000)',
      sublabel: 'Biaya Rp 60.000 · Rating +0,16★ · Reputasi +14 · Sampah halaman langsung bersih',
      cost: 60_000,
      ratingDelta: 0.16,
      reputationDelta: 14,
      satisfactionAllDelta: 10,
      outcome: 'Warga & Pak RT memuji kepedulianmu! Halaman bersih kinclong dan nama kos makin disegani.',
    },
    optionB: {
      label: 'Izin absen, lagi sibuk urus kos',
      sublabel: 'Gratis · Reputasi −6 · Rating −0,04★',
      cost: 0,
      ratingDelta: -0.04,
      reputationDelta: -6,
      satisfactionAllDelta: -2,
      outcome: 'Beberapa ibu-ibu RT sempat nyindir kosanmu kurang membaur dengan warga.',
    },
  },
  {
    id: 'mati_listrik',
    title: 'Event Mingguan: Mati Listrik Sekampung!',
    speaker: 'Pengumuman PLN RT 04',
    text: 'Gardu listrik kampung mengalami gangguan pemeliharaan sampai malam! Anak kos kepanasan & WiFi ikut padam. Pilih tindakan daruratmu:',
    optionA: {
      label: 'Sewa Genset Portable (Rp 150.000)',
      sublabel: 'Biaya Rp 150.000 · Lampu & WiFi tetap nyala · Kepuasan +14 · Rating +0,14★',
      cost: 150_000,
      ratingDelta: 0.14,
      reputationDelta: 10,
      satisfactionAllDelta: 14,
      outcome: 'Cuma kosanmu yang tetap terang di RT 04! Anak kos kagum & makin betah.',
    },
    optionB: {
      label: 'Bagikan lilin & kipas tangan murah (Rp 25.000)',
      sublabel: 'Biaya Rp 25.000 · Hemat, tapi kepuasan −10 & Rating −0,06★',
      cost: 25_000,
      ratingDelta: -0.06,
      reputationDelta: -2,
      satisfactionAllDelta: -10,
      outcome: 'Anak kos bertahan pakai lilin sampai PLN menyala malam hari. Lumayan hemat, tapi banyak yang kepanasan.',
    },
  },
  {
    id: 'tujuh_belasan',
    title: 'Event Spesial: Lomba & Dekor 17-an RT 04!',
    speaker: 'Panitia 17-an Kampung',
    text: '"Merdeka Juragan! Kampung kita ngadain lomba panjat pinang, balap karung, & hias umbul-umbul 17-an. Kosanmu mau ikut patungan dekor + daftar lomba bareng anak kos?"',
    optionA: {
      label: 'Hias kos merah-putih & ikutan lomba! (Rp 120.000)',
      sublabel: 'Biaya Rp 120.000 · Rating +0,22★ · Reputasi +16 · Kepuasan semua +16',
      cost: 120_000,
      ratingDelta: 0.22,
      reputationDelta: 16,
      satisfactionAllDelta: 16,
      outcome: 'MERDEKA! Tim anak kosmu menang lomba tarik tambang & kos paling meriah se-RT 04!',
    },
    optionB: {
      label: 'Pasang bendera seadanya saja (Gratis)',
      sublabel: 'Gratis · Rating +0,02★ · Netral',
      cost: 0,
      ratingDelta: 0.02,
      reputationDelta: 0,
      satisfactionAllDelta: 0,
      outcome: 'Suasana 17-an tetap terasa dari jalan raya, kas kos aman terkendali.',
    },
  },
  {
    id: 'banjir_kampung',
    title: 'Event Mingguan: Banjir Musim Hujan!',
    speaker: 'Pos Ronda RT 04',
    text: 'Hujan deras tiga hari bikin saluran depan kos meluap! Bisa ikut gotong royong bersihkan saluran + bantu warga yang kebanjiran?',
    optionA: {
      label: 'Gotong royong + bantu sembako warga (Rp 80.000)',
      sublabel: 'Biaya Rp 80.000 · Reputasi +18 · Rating +0,14★ · Halaman kos bersih',
      cost: 80_000,
      ratingDelta: 0.14,
      reputationDelta: 18,
      satisfactionAllDelta: 8,
      outcome: 'Warga RT 04 menyebut namamu di depan kelurahan! Kos jadi panutan gotong royong.',
    },
    optionB: {
      label: 'Bersihkan saluran halaman sendiri saja (Rp 25.000)',
      sublabel: 'Biaya Rp 25.000 · Reputasi +4 · Rating +0,04★',
      cost: 25_000,
      ratingDelta: 0.04,
      reputationDelta: 4,
      satisfactionAllDelta: 2,
      outcome: 'Halaman kos aman, tapi beberapa warga sempat berharap bantuanmu.',
    },
  },
  {
    id: 'posyandu_donor',
    title: 'Event Mingguan: Posyandu & Donor Darah!',
    speaker: 'Kader Posyandu',
    text: '"Juragan, minggu ini Posyandu RT 04 juga buka donor darah & cek kesehatan gratis. Kosanmu mau ikut jadi relawan?"',
    optionA: {
      label: 'Jadi relawan & sumbang konsumsi (Rp 70.000)',
      sublabel: 'Biaya Rp 70.000 · Reputasi +16 · Rating +0,15★ · Kepuasan semua +12',
      cost: 70_000,
      ratingDelta: 0.15,
      reputationDelta: 16,
      satisfactionAllDelta: 12,
      outcome: 'Anak kos & warga ikut donor. Nama kos baik di mata kader, Pak RT sampai bangga.',
    },
    optionB: {
      label: 'Sumbang air mineral saja',
      sublabel: 'Gratis · Reputasi +4 · Rating +0,04★',
      cost: 0,
      ratingDelta: 0.04,
      reputationDelta: 4,
      satisfactionAllDelta: 2,
      outcome: 'Bantuan kecil tetap dihargai warga.',
    },
  },
  {
    id: 'bazar_umkm',
    title: 'Event Mingguan: Bazar UMKM Kampung!',
    speaker: 'Bu Dewi',
    text: '"Juragan! Bazar UMKM minggu ini ada di lapangan RT 04. Warung Pecel kita bisa ikut jualan di stan, atau lakukan promo untuk warga?"',
    optionA: {
      label: 'Ikut stan bazar & sediakan promo (Rp 90.000)',
      sublabel: 'Biaya Rp 90.000 · Reputasi +15 · Rating +0,18★ · Omset +Rp 180.000',
      cost: 90_000,
      ratingDelta: 0.18,
      reputationDelta: 15,
      satisfactionAllDelta: 10,
      outcome: 'Stan bazar Warung Pecel paling ramai dikunjungi! Omset dan nama kos makin naik.',
    },
    optionB: {
      label: 'Layani seperti biasa, tanpa bazar',
      sublabel: 'Gratis · Rating +0,02★ · Rehat sebentar',
      cost: 0,
      ratingDelta: 0.02,
      reputationDelta: 0,
      satisfactionAllDelta: -2,
      outcome: 'Kamu fokus istirahat. Warga sedikit kecewa karena Warung tidak ikut meramaikan bazar.',
    },
  },
];

// ============================================================================
// 4) TARGET BESOK & CLIFFHANGER RINGKASAN MALAM + ENDING BAB 6
// ============================================================================

export function getTomorrowTargets(state: GameState): string[] {
  const targets: string[] = [];
  const risk = state.risk;
  if (risk?.emergencyRescueStartDay) {
    const left = Math.max(0, ECONOMY_CONFIG.ratingTiers.emergencyRescueDays - (state.day - risk.emergencyRescueStartDay));
    targets.push(`DARURAT (${left} hari lagi): Naikkan Rating minimal ke ★${ECONOMY_CONFIG.ratingTiers.emergencyTargetRating.toFixed(1)} untuk "Selamatkan Nama Kos"!`);
  }
  if (risk?.criticalDebtStartDay) {
    const left = Math.max(0, ECONOMY_CONFIG.debt.criticalDebtDays - (state.day - risk.criticalDebtStartDay));
    targets.push(`KRITIS UTANG (${left} hari lagi): Lunasi utang / saldo minus agar kos tidak disita!`);
  }
  const lateRoom = state.rooms.find((r) => r.tenant && (r.tenant.rentStatus === 'late' || r.tenant.rentStatus === 'due'));
  if (lateRoom?.tenant) {
    targets.push(`Tagih sewa Kamar ${lateRoom.id} (${lateRoom.tenant.name}) — pilih cara menagih dengan bijak.`);
  }
  const brokenFurn = state.rooms.find((r) =>
    r.furnitureCondition && Object.entries(r.furnitureCondition).some(([k, v]) => r.furniture[k as keyof typeof r.furniture] && (v ?? 100) < ECONOMY_CONFIG.maintenance.brokenThreshold)
  );
  if (brokenFurn) {
    targets.push(`Servis barang rusak di Kamar ${brokenFurn.id} agar kepuasan penghuni tidak terus turun.`);
  }
  const arcTenant = state.rooms.find((r) => r.tenant?.storyArcId && !r.tenant.storyArcDone && !r.tenant.storyArcFailed);
  if (arcTenant?.tenant) {
    targets.push(`Ajak ngobrol ${arcTenant.tenant.name} (Kamar ${arcTenant.id}) untuk lanjutkan cerita pribadinya.`);
  }
  const dirtyCount = state.trashSpots.filter((t) => t.active).length;
  if (dirtyCount > 0 && targets.length < 3) {
    targets.push(`Bersihkan ${dirtyCount} titik sampah agar kebersihan & rating terjaga.`);
  }
  if (targets.length === 0) {
    const lvl = getCurrentPlayerLevel(state);
    const ch = STORY_CHAPTERS.find((c) => c.id === lvl) ?? STORY_CHAPTERS[0];
    const pendingMission = ch?.missions.find((m) => !m.isDone(state));
    if (pendingMission) targets.push(`Misi ${ch.title}: ${pendingMission.label}`);
  }
  return targets.slice(0, 3);
}

export function getNightCliffhanger(state: GameState): string {
  // Check if any named tenant is about to trigger their next arc step tomorrow
  for (const r of state.rooms) {
    const t = r.tenant;
    if (!t || !t.storyArcId || t.storyArcDone || t.storyArcFailed) continue;
    const step = (t.storyArcStep ?? 0) + 1;
    const def = CHARACTER_ARCS[t.storyArcId];
    const stepDef = def?.steps[step - 1];
    if (stepDef && t.daysStayed + 1 >= stepDef.minDaysStayed) {
      return `Besok ${t.name} (Kamar ${r.id}) kelihatannya mau ngomong sesuatu yang penting...`;
    }
  }
  if (state.day % 10 === 0) {
    return 'Besok hari tagihan 10 harian! Tagihan listrik, air, iuran RT, & gaji staf siap jatuh tempo...';
  }
  const rival = getRivalStats(state);
  if (rival.kosMelatiActive && !rival.bought && !rival.isWinning) {
    return 'Dari seberang jalan, Kos Melati terlihat memasang spanduk promo baru untuk besok...';
  }
  if (state.money < 150_000 && !state.testMode) {
    return 'Saldo kas mulai menipis. Besok harus cermat mengatur pengeluaran agar tidak minus...';
  }
  const nextArc = pickNextNamedArcForChapter(state);
  if (nextArc && state.rooms.some((r) => !r.tenant)) {
    return `Kabarnya besok ada calon penghuni spesial (${CHARACTER_ARCS[nextArc].name}) yang mau survei kamar...`;
  }
  return 'Suasana malam kampung mulai sepi... kira-kira kejutan apa yang menunggu besok pagi?';
}

export type EndingId = 'bangkrut' | 'kalah_rival' | 'sahabat' | 'emas' | 'bisnis' | 'seimbang';

export interface EndingSummary {
  id: EndingId;
  title: string;
  subtitle: string;
  body: string;
}

export function getEndingSummary(state: GameState): EndingSummary {
  const rep = state.reputation ?? 60;
  const sp = ensureStoryProgress(state);
  const arcsDone = state.story?.completedCharacterArcs?.length ?? 0;
  const arcsFailed = state.story?.failedCharacterArcs?.length ?? 0;
  const sideDone = sp.completedSideStories.length;
  const boughtMelati = Boolean(state.story?.kosMelatiBought);
  const rival = getRivalStats(state);

  // 1) Bangkrut / kos disita karena utang kritis
  if ((state.money < 0 && (state.risk?.loanBalance ?? 0) > 0) || state.risk?.criticalDebtStartDay) {
    return {
      id: 'bangkrut',
      title: 'Ending Pahit: Kos Disita Penagih Utang',
      subtitle: 'Kas Minus · Kepercayaan Warga Hilang',
      body: `Utang yang dibiarkan menumpuk akhirnya menenggelamkan ${state.kosName}. Kamar satu per satu kosong, dan papan nama kos akhirnya diturunkan. Pelajaran mahal: jaga kas, tagih sewa tepat waktu, dan jangan pakai rentenir untuk menutup utang.`,
    };
  }

  // 2) Kalah dari Kos Melati
  if (rival.kosMelatiActive && rival.isWinning && state.rating < 3.4) {
    return {
      id: 'kalah_rival',
      title: 'Ending Rival: Kalah dari Kos Melati',
      subtitle: 'Anak Kos Berpindah Seberang Jalan',
      body: `Satu per satu penghuni ${state.kosName} pindah ke ${rival.rivalKosName} karena tarif dan pelayanan lebih menarik. Juragan Somad menang tanpa perlu sombong — kali ini kesabaran dan pelayanan yang menentukan.`,
    };
  }

  // 3) Sahabat anak kos: semua cerita pribadi tuntas
  if (arcsDone >= 5 && sideDone >= 8) {
    return {
      id: 'sahabat',
      title: 'Ending Hangat: Keluarga Besar Kos',
      subtitle: 'Semua Cerita Pribadi Tuntas',
      body: `${state.kosName} bukan cuma bisnis — semua anak kos punya cerita yang tuntas: skripsi, wisuda, sampai Mbah Darmi dan cucu-cucunya. Warga RT 04 menyebut kosmu sebagai rumah kedua sejati${boughtMelati ? ', bahkan Kos Melati ikut jadi bagian keluarga besar ini' : ''}.`,
    };
  }

  // 4) Ending Emas
  if (rep >= 75 && arcsDone >= 3) {
    return {
      id: 'emas',
      title: 'Ending Emas: Juragan Panutan RT 04!',
      subtitle: 'Reputasi Tinggi · Dicintai Anak Kos & Warga',
      body: `Berkat kebijaksanaanmu, ${state.kosName} bukan cuma sukses besar${boughtMelati ? ' dan berhasil mengakuisisi Kos Melati' : ' mengalahkan Kos Melati'}, tapi juga jadi rumah kedua yang dirindukan semua anak kos!`,
    };
  }

  // 5) Ending bisnis keras
  if (rep < 40 || arcsFailed >= 3) {
    return {
      id: 'bisnis',
      title: 'Ending Bisnis: Taipan Kos Bertangan Besi',
      subtitle: 'Kaya Raya · Tegas Tanpa Kompromi',
      body: `Kosanmu merajai bisnis properti RT 04 dan ${boughtMelati ? 'membeli Kos Melati' : 'menumbangkan saingan'}, meski warga mengenalmu sebagai juragan yang super ketat soal uang — beberapa anak kos pergi dengan cerita kurang enak.`,
    };
  }

  // 6) Ending seimbang
  return {
    id: 'seimbang',
    title: 'Ending Seimbang: Juragan Properti Sukses!',
    subtitle: 'Bisnis Lancar · Reputasi Terjaga',
    body: `Dari kos kumuh warisan, kamu berhasil membawa ${state.kosName} jadi kos idaman di RT 04${boughtMelati ? ' hingga mengambil alih Kos Melati' : ''}! Kamu tetap bisa lanjut bermain & ekspansi cabang baru.`,
  };
}


// ============================================================================
// 5) KOLEKSI ENDING (ditampilkan di HP Juragan → Rival & Pencapaian)
// ============================================================================

export interface EndingCatalogEntry {
  id: EndingId;
  title: string;
  hint: string;
}

export const ENDING_CATALOG: EndingCatalogEntry[] = [
  { id: 'emas', title: 'Ending Emas: Juragan Panutan', hint: 'Reputasi ≥ 75 & 3 cerita pribadi selesai' },
  { id: 'seimbang', title: 'Ending Seimbang: Juragan Sukses', hint: 'Bisnis lancar & reputasi terjaga' },
  { id: 'bisnis', title: 'Ending Bisnis: Taipan Bertangan Besi', hint: 'Reputasi < 40 atau 3 cerita pribadi gagal' },
  { id: 'sahabat', title: 'Ending Sahabat: Keluarga Besar Kos', hint: '5 arc & 8 cerita pribadi tuntas' },
  { id: 'kalah_rival', title: 'Ending Kalah Rival: Kos Melati Unggul', hint: 'Kos Melati unggul & Rating < 3,4' },
  { id: 'bangkrut', title: 'Ending Bangkrut: Kos Disita', hint: 'Kas minus dengan utang menumpuk' },
];

/** Catat ending yang baru pertama kali tercapai (hanya setelah ending benar-benar tampil). */
export function recordEndingIfNeeded(state: GameState): EndingId | null {
  const sp = ensureStoryProgress(state);
  if (!sp.endingSeen) return null;
  const id = getEndingSummary(state).id;
  if (sp.seenEndings!.includes(id)) return null;
  sp.seenEndings!.push(id);
  return id;
}


// ============================================================================
// 6) ALUMNI KOS (deteksi penghuni pindah lewat snapshot per kamar)
// ============================================================================

/**
 * Bandingkan snapshot penghuni per kamar dengan kondisi sekarang.
 * Penghuni yang hilang dari kamar dicatat sebagai alumni.
 * Mengembalikan alumni baru (atau null).
 */
export function syncAlumni(state: GameState): { name: string; roomId: number; day: number; archetype: string } | null {
  if (state.testMode) return null;
  const sp = ensureStoryProgress(state);
  const roster = sp.tenantRoster!;
  let newest: { name: string; roomId: number; day: number; archetype: string } | null = null;
  for (const room of state.rooms) {
    const key = String(room.id);
    const current = room.tenant?.name ?? null;
    const prevRaw = roster[key] ?? null;
    const [prevName, prevArchetype] = prevRaw ? prevRaw.split('|') : [null, 'anak_kos'];
    if (prevName && prevName !== current) {
      const entry = { name: prevName, roomId: room.id, day: state.day, archetype: prevArchetype || 'anak_kos' };
      sp.alumni!.push(entry);
      if (sp.alumni!.length > 20) sp.alumni!.splice(0, sp.alumni!.length - 20);
      newest = entry;
    }
    if (room.tenant) roster[key] = `${room.tenant.name}|${room.tenant.archetype || 'anak_kos'}`;
    else delete roster[key];
  }
  return newest;
}
