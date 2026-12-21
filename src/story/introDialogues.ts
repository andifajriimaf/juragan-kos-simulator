/**
 * Teks dialog Prolog & Intro Hari 1 (ala Harvest Moon: hangat, ringkas di layar HP landscape,
 * dan memperkenalkan seluruh fitur utama game sejak awal).
 */

export function buildPakRtPrologueText(playerName: string): string {
  const name = playerName.trim() || 'Juragan';
  return (
    `"Wah, akhirnya datang juga! Selamat datang di RT 04, ${name}! Saya Pak RT Hendra. ` +
    `Almarhum orang tuamu menitipkan kosan 3 kamar Blok A ini — masih terbengkalai, ` +
    `tapi pelan-pelan bisa dirapikan, diisi penghuni, sampai buka Lantai 2 & Blok B! ` +
    `Sebelum mulai, mau kasih nama apa buat kosan ini?"`
  );
}

export function buildPakRtNameReactionText(chosenName: string, playerName: string): string {
  const kos = chosenName.trim() || 'Kos Berkah';
  const name = playerName.trim() || 'Juragan';
  return (
    `"Wah, '${kos}'! Nama yang adem, ${name}! Papan namanya sudah terpasang di gerbang. ` +
    `Di seberang ada Lahan Kiri: Kebun KosKita, Danau Mancing (membeku jadi salju pas musim dingin!), ` +
    `& Kotak Kirim hasil panen. Nanti kalau ramai, buka juga Warung Pecel Bu Dewi, Laundry Kiloan, atau Kios Teras!"`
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
    `"Resmi jadi Juragan ${kos}! Mulai dari yang dekat: sapu halaman, perbaiki lampu Kamar 103, ` +
    `lalu sambut anak kos pertama. Rajin sapa warga, beri bingkisan, & ikuti Festival 4 Musim ` +
    `biar Heart Events makin akrab. Semangat!"`
  );
}
