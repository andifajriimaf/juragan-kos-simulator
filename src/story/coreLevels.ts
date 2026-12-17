// Bab cerita inti (Level 1–15). Dipindah dari `story.ts` supaya teks & syarat misi
// bisa diedit tanpa membuka logika level Master. Isinya tidak diubah, hanya pindah file.

import type { GameState } from '../types';
import type { StoryChapter } from './story.ts';
import { ensureStoryProgress, makeChapter } from './story.ts';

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
        label: 'Pasang plang "TERIMA KOS" di pagar depan',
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
          'Beli 1 Upgrade / Renovasi apa saja (Cat luar, Taman, Fasad, WiFi, Rak Sepatu, Tema Kos, atau Tanaman Hias di HP → Renovasi)',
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
      'Permintaan kamar makin membludak! Buka HP → Renovasi → Ekspansi untuk membangun Ekspansi Lantai 2, lalu isi kasur & ramaikan kamar baru. Dana belum cukup? Ajukan KUR Lantai 2 di m-Banking → Pinjaman!',
    objectiveLabel: 'Selesaikan 2 misi ekspansi Lantai 2',
    rewardMoney: 400_000,
    rewardRating: 0.3,
    missions: [
      {
        id: 'l5_floor2',
        label: 'Bangun Ekspansi Lantai 2 (HP → Renovasi → Ekspansi)',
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
        label: 'Buka usaha sampingan Warung / Laundry (HP → Renovasi → Ekspansi)',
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
      'Kos sudah besar dan sibuk! Rekrut Kang Ujang, tambah penghuni, dan salip reputasi Kos Melati Seberang.',
    objectiveLabel: 'Selesaikan 3 misi menyaingi rival',
    rewardMoney: 750_000,
    rewardRating: 0.35,
    missions: [
      {
        id: 'l7_staff',
        label: 'Rekrut Kang Ujang sebagai penjaga kos (HP → Staf Kos)',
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
        label: 'Miliki Ekspansi Lantai 2 & Lahan Blok B (HP → Renovasi → Ekspansi)',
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
        label: 'Bangun Kolam Koi Mewah Tengah (HP → Renovasi → Taman & Hiasan)',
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
      'Antrean pencari kos makin panjang setelah Kolam Koi viral! Bangun Lantai 2 Blok B (Kamar 401–403) untuk kapasitas 12 kamar.',
    objectiveLabel: 'Ekspansi Lantai 2 Blok B & ramaikan kamar',
    rewardMoney: 900_000,
    rewardRating: 0.25,
    missions: [
      {
        id: 'l10_b2',
        label: 'Bangun Ekspansi Lantai 2 Blok B (HP → Renovasi → Ekspansi)',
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
