// Milestone cerita (momen besar yang memicu dialog & bonus rating/uang).
// Dipindah dari `story.ts` supaya teks & syarat milestone bisa diedit tanpa membuka
// logika bab cerita. Isinya tidak diubah sama sekali, hanya pindah file.

import type { GameState } from '../types';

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
    speakerRole: 'Rival — Pemilik Kos Melati Seberang',
    avatarEmoji: '😏',
    title: 'Babak 1 Rival: Sindiran Juragan Somad',
    body: (kosName) =>
      `"Hahaha, jadi ini ${kosName} yang katanya mau bersaing sama Kos Melati saya? Kamar masih sedikit begini mana betah anak kuliahan! Coba lihat aja, sebulan lagi juga pada pindah ke tempat saya!"`,
    isTriggered: (st) =>
      !st.story?.kosMelatiBought &&
      !st.story?.kosMelatiDefeated &&
      (st.story?.rivalSomadStage ?? 0) === 0 &&
      st.day >= 2 &&
      st.rooms.some((r) => r.tenant !== null),
  },
  {
    id: 'milestone_floor1_full',
    speaker: 'Pak RT Hendra',
    speakerRole: 'Ketua RT 04',
    avatarEmoji: '👨🏽‍🦳',
    title: 'Lantai 1 Penuh Pertama Kali!',
    body: (kosName) =>
      `"Alhamdulillah, Juragan! Ketiga kamar Lantai 1 di ${kosName} akhirnya terisi penuh! Dulu rumah warisan ini sepi banget, sekarang tiap sore ramai tawa anak kos. Terus jaga kebersihan & kumpulkan modal buat naik ke Lantai 2 ya!"`,
    rewardMoney: 60_000,
    rewardRating: 0.1,
    isTriggered: (st) =>
      st.rooms.filter((r) => r.floor === 1 && (r.block ?? 'A') === 'A' && r.tenant !== null).length >= 3,
  },
  {
    id: 'milestone_lantai_2',
    speaker: 'Pak RT Hendra',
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
    isTriggered: (st) => !st.story?.kosMelatiBought && Boolean(st.upgrades.lantai_2 && st.upgrades.lahan_baru),
  },
  {
    id: 'milestone_kolam_mewah',
    speaker: 'Pak RT Hendra',
    speakerRole: 'Ketua RT 04',
    avatarEmoji: '✨',
    title: 'Ikon Baru: Kolam Koi Mewah Tengah!',
    body: (kosName) =>
      `"MasyaAllah indah banget, Juragan! Kolam koi marmer berair mancur di tengah halaman bikin ${kosName} serasa vila mewah! Tadi anak-anak kos langsung pada foto-foto di pinggir kolam. Ini pasti bikin rating melesat!"`,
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
    isTriggered: (st) =>
      !st.story?.kosMelatiBought &&
      !st.story?.kosMelatiDefeated &&
      (st.story?.rivalSomadStage ?? 0) < 3 &&
      st.rating >= 4.4 &&
      st.rooms.filter((r) => r.tenant !== null).length >= 5,
  },
  {
    id: 'milestone_rating_5',
    speaker: 'Pak RT Hendra',
    speakerRole: 'Ketua RT 04',
    avatarEmoji: '🏆',
    title: 'Puncak Reputasi: Bintang 5.0 Sempurna!',
    body: (kosName) =>
      `"Selamat Juragan! ${kosName} resmi meraih Rating Sempurna ★5.0 dan dinobatkan sebagai Kos Percontohan se-Kecamatan! Perjalananmu dari warisan kos kumuh sampai jadi juragan legendaris bakal terus dikenang warga!"`,
    rewardMoney: 500_000,
    isTriggered: (st) => st.rating >= 4.99,
  },
  {
    id: 'milestone_lahan_kiri_panen',
    speaker: 'Bu Dewi',
    speakerRole: 'Pemilik Warung Pecel · Lahan Kiri',
    avatarEmoji: '🥬',
    title: 'Panen Perdana Kebun Lahan Kiri!',
    body: (kosName) =>
      `"Ya ampun Juragan, sayur petikan pertama dari kebun Lahan Kiri segar banget! Kangkung dan cabainya langsung Ibu olah buat tumisan makan malam bareng anak kos ${kosName}. Rasanya kayak hidup di desa yang adem & guyub!"`,
    rewardMoney: 75_000,
    rewardRating: 0.1,
    isTriggered: (st) => (st.leftLotGarden?.totalHarvested ?? 0) >= 1,
  },
  {
    id: 'milestone_lahan_kiri_mancing',
    speaker: 'Pak RT Hendra',
    speakerRole: 'Ketua RT 04 · Dermaga Lahan Kiri',
    avatarEmoji: '🎣',
    title: 'Tangkapan Ikan Pertama di Lahan Kiri!',
    body: (kosName) =>
      `"Wah mantap betul, Juragan! Baru kali ini saya lihat kolam Lahan Kiri ramai lagi — Kang Ujang sampai ikut bersorak lihat ikan pertamamu naik! Lain kali sore-sore kita mancing santai bareng sambil ngobrolin kabar ${kosName} ya!"`,
    rewardMoney: 65_000,
    rewardRating: 0.08,
    isTriggered: (st) => (st.leftLotFishing?.totalCaught ?? 0) >= 1,
  },
  {
    id: 'milestone_lahan_kiri_panen_raya',
    speaker: 'Pak RT Hendra',
    speakerRole: 'Ketua RT 04 · Kebun Komunitas',
    avatarEmoji: '🌾',
    title: 'Lahan Kiri Jadi Kebun & Kolam Komunitas RT 04!',
    body: (kosName) =>
      `"Luar biasa, Nak! Dari hasil kebun dan ikan kolam Lahan Kiri yang rutin kamu bagikan ke anak kos ${kosName} dan Warung Bu Dewi, warga RT 04 sepakat menobatkan Lahan Kiri sebagai Kebun Komunitas kebanggaan kampung!"`,
    rewardMoney: 150_000,
    rewardRating: 0.15,
    isTriggered: (st) =>
      (st.leftLotGarden?.totalHarvested ?? 0) >= 5 && (st.leftLotFishing?.totalCaught ?? 0) >= 3,
  },
];
