/**
 * Teks dialog Prolog & Intro Hari 1 (ala Harvest Moon: hangat, ringkas di layar HP landscape,
 * dan memperkenalkan seluruh fitur utama game sejak awal).
 */

export function buildPakRtPrologueText(playerName: string): string {
  const name = playerName.trim() || 'Juragan';
  return (
    `"Wah, akhirnya datang juga! Selamat datang di RT 04, ${name}! Saya Pak RT Hendra. ` +
    `Almarhum orang tuamu menitipkan kosan 3 kamar Blok A ini untukmu — sekarang memang masih terbengkalai, ` +
    `tapi pelan-pelan dibersihkan, diisi penghuni, lalu direnovasi sampai Lantai 2 & Blok B pasti ramai lagi! ` +
    `Sebelum mulai, mau kasih nama apa buat kosan ini?"`
  );
}

export function buildPakRtNameReactionText(chosenName: string, playerName: string): string {
  const kos = chosenName.trim() || 'Kos Berkah';
  const name = playerName.trim() || 'Juragan';
  return (
    `"Wah, '${kos}'! Nama yang adem dan bawa hoki, ${name}! Papan namanya sudah langsung terpasang di gerbang. ` +
    `Oh iya, di seberang trotoar kiri ada Lahan Kiri peninggalan orang tuamu: ada Kebun KosKita buat tanam-panen sayur, ` +
    `Danau Mancing (yang bisa membeku jadi es pas musim salju!), plus Kotak Kirim buat setor hasil panen & ikan tiap ganti hari."`
  );
}

export function buildPakRtVillageTourText(chosenName: string): string {
  const kos = chosenName.trim() || 'Kos Berkah';
  return (
    `"Nanti kalau ${kos} sudah berkembang, kamu juga bisa buka usaha sampingan — Warung Pecel Bu Dewi, Laundry Kiloan, atau Kios Teras. ` +
    `Jangan lupa sering sapa anak kos & warga RT 04, kasih bingkisan hasil kebun atau mancing biar makin akrab (buka momen akrab / Heart Events), ` +
    `dan ikuti Festival 4 Musim tiap pergantian musim ya!"`
  );
}

export function buildIntroClosingMonologueText(kosName: string): string {
  const kos = kosName.trim() || 'Kos Berkah';
  return (
    `"Resmi jadi Juragan ${kos}! Yuk mulai dari yang paling dekat: sapu halaman, cabut rumput liar, ` +
    `dan perbaiki lampu Kamar 103 supaya siap menyambut anak kos pertama — setelah itu sempatkan tengok kebun & danau di Lahan Kiri juga!"`
  );
}
