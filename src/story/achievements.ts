// Daftar prestasi (achievement) HP Juragan: judul, hadiah uang/rating, dan syarat buka.
// Dipindah dari `story.ts` supaya konten prestasi bisa diedit tanpa membuka logika chapter.
// Isinya tidak diubah sama sekali, hanya pindah file.

import type { GameState } from '../types';
import { getCurrentPlayerLevel } from './story.ts';

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  rewardMoney: number;
  rewardRating: number;
  trophy?: string;
  secret?: boolean;
  progress?: (state: GameState) => { current: number; target: number };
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
    desc: 'Selesaikan minimal 2 cerita pribadi anak kos.',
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
    isUnlocked: (st) => Boolean((st.exteriorPaint && st.exteriorPaint !== 'default') || st.upgrades.taman_mewah || st.upgrades.fasad_mewah),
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
    desc: 'Bangun Lantai 2 Blok B (Kamar 401–403) untuk kapasitas 12 kamar.',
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
    desc: 'Lampaui Rating (≥ 4.4) & jumlah penghuni (≥ 5) Kos Melati milik rival sebelah.',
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
    desc: 'Capai ending pertamamu dan simpan di Koleksi Ending (HP → Rival & Misi).',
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
    desc: 'Capai Ending Sahabat: 5 cerita arc & 8 cerita pribadi tuntas.',
    rewardMoney: 600_000,
    rewardRating: 0.2,
    isUnlocked: (st) => Boolean(st.story?.seenEndings?.includes('sahabat')),
  },
  {
    id: 'level_75', title: 'Maestro Properti (Lv. 75)',
    desc: 'Capai level 75.', trophy: 'Medali Maestro', rewardMoney: 0, rewardRating: 0,
    progress: (st) => ({ current: getCurrentPlayerLevel(st), target: 75 }),
    isUnlocked: (st) => getCurrentPlayerLevel(st) >= 75,
  },
  {
    id: 'level_100_complete', title: 'Legenda Abadi (Lv. 100)',
    desc: 'Tuntaskan seluruh 100 bab.', trophy: 'Piala Legenda Abadi', rewardMoney: 0, rewardRating: 0,
    progress: (st) => ({ current: new Set((st.story?.claimedChapters ?? []).filter((id) => id >= 1 && id <= 100)).size, target: 100 }),
    isUnlocked: (st) => Array.from({ length: 100 }, (_, i) => i + 1).every((id) => st.story?.claimedChapters.includes(id)),
  },
  {
    id: 'warung_100', title: 'Langganan Warung', desc: 'Layani 100 pesanan Warung.',
    trophy: 'Medali Warung', rewardMoney: 0, rewardRating: 0,
    progress: (st) => ({ current: st.story?.warungServedCount ?? 0, target: 100 }),
    isUnlocked: (st) => (st.story?.warungServedCount ?? 0) >= 100,
  },
  {
    id: 'laundry_100', title: 'Ahli Laundry', desc: 'Layani 100 pelanggan Laundry.',
    trophy: 'Medali Laundry', rewardMoney: 0, rewardRating: 0,
    progress: (st) => ({ current: st.story?.laundryServedCount ?? 0, target: 100 }),
    isUnlocked: (st) => (st.story?.laundryServedCount ?? 0) >= 100,
  },
  {
    id: 'prestige_first', title: 'Juragan Generasi Kedua', desc: 'Mulai cabang Prestige kedua.',
    trophy: 'Medali Warisan Kos', rewardMoney: 0, rewardRating: 0,
    isUnlocked: (st) => (st.branchCount ?? 1) >= 2,
  },
  {
    id: 'story_master' , title: 'Penutur Segala Kisah', desc: 'Tuntaskan sembilan arc penghuni.',
    trophy: 'Piala Sahabat Kos', secret: true, rewardMoney: 0, rewardRating: 0,
    isUnlocked: (st) => new Set(st.story?.completedCharacterArcs ?? []).size >= 9,
  },
];
