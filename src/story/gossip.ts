// Gosip harian warga RT 04 & sekitar kos (teks acak yang tampil di HP Juragan).
// Dipindah dari `story.ts` supaya konten gosip bisa diedit tanpa membuka logika chapter.

import type { GameState } from '../types';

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
  if (state.day >= 5) {
    pool.push(`Obrolan Ujung Trotoar: "Lahan Kiri di sebelah ${kos} makin sering dilirik warga — katanya Pak RT Hendra mau bikin acara akhir pekan di sana!"`);
    pool.push(`Gosip Warung Kopi: "Juragan Somad sewot gara-gara rencananya nebeng parkir di Lahan Kiri dekat ${kos} langsung ketahuan Kang Ujang."`);
  }
  if (pool.length === 0) {
    pool.push(`Kabar RT 04: "Warga mulai melirik ${kos} yang pelan-pelan makin bersih dan terawat."`);
  }
  return pool[state.day % pool.length];
}
