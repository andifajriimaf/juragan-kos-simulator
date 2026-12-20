// Teks & beat cerita untuk Level 16-100 (judul jenjang, narasi cadangan per jenjang,
// dan beat tiap 5 level). Dipindah dari `story.ts` supaya konten cerita bisa diedit
// tanpa membuka logika chapter. Isinya tidak diubah sama sekali, hanya pindah file.

export const MASTER_TIER_TITLES = [
  'Pengusaha Kos Mandiri',
  'Bos Properti Kecamatan',
  'Juragan Kos Favorit Kota',
  'Taipan Indekos Nusantara',
  'Raja Properti & Usaha',
  'Sultan Kosan Sejati',
  'Konglomerat Properti Kos',
];

/** Narasi cadangan per jenjang untuk level master yang tidak punya beat khusus */
export const MASTER_TIER_NARRATIVES = [
  'Kosmu sudah berdiri sendiri. Sekarang soal menjaga ritme: sewa lancar, penghuni betah, dan kas tidak bocor.',
  'Nama kosmu mulai disebut di rapat kecamatan. Jaga kualitas pelayanan supaya kepercayaan warga tidak hilang.',
  'Pencari kos se-kota sudah tahu kosmu. Tinggal pertahankan fasilitas dan kebersihan setiap hari.',
  'Bisnis kosmu sudah sebesar ini — sekarang soal sistem: staf, jadwal, dan perawatan yang jalan tanpa kamu awasi terus.',
  'Properti dan usaha sampinganmu saling menopang. Fokus ke efisiensi biaya dan kepuasan penghuni.',
  'Kamu bukan lagi pemilik kos biasa, tapi penggerak ekonomi kampung. Jaga nama baik dan hubungan dengan warga.',
  'Semua mata tertuju ke kosmu sebagai contoh. Tinggal satu hal: buktikan warisan ini tetap hangat sampai akhir.',
];

/** Cerita nyata untuk Level 16-40, supaya tidak langsung jadi template angka */
export const EARLY_MASTER_BEATS: Record<number, { title: string; narrative: string; objective: string }> = {
  16: {
    title: 'Papan Nama Baru & Panen Kebun',
    narrative:
      'Kosmu mulai dikenal se-kecamatan. Pak RT Hendra menyarankan merapikan fasad depan sambil memanen sayur segar di Kebun KosKita biar halaman & Lahan Kiri sama-sama hidup.',
    objective: 'Rapikan fasad & panen 5 sayur kebun',
  },
  17: {
    title: 'Antrean di Gerbang & Danau Sore',
    narrative:
      'Pencari kos mulai antre di gerbang tiap sore. Setelah sibuk melayani penghuni kos, luangkan soremu memancing di Danau Lahan Kiri.',
    objective: 'Layani 10 penghuni kos & pancing 3 ikan',
  },
  18: {
    title: 'Teras Asri & Kiriman Lahan Kiri',
    narrative:
      'Teras kosmu jadi tempat foto favorit warga sekitar. Jaga kebersihan halaman sambil rutin menyetor hasil kebun & ikan ke Kotak Kirim.',
    objective: 'Bersihkan halaman, setor 4 ke Kotak Kirim, & capai Rating 4.4',
  },
  19: {
    title: 'Kerja Sama Katering Bu Dewi & Lahan Usaha',
    narrative:
      'Bu Dewi menawarkan kerja sama pasokan bahan segar dari Lahan Usaha. Setor hasil kebun atau mancing ke Kotak Kirim biar arus kas makin mantap menjelang ekspansi Blok B.',
    objective: 'Setor 6 hasil ke Kotak Kirim & omset Rp 10 juta',
  },
  20: {
    title: 'Ujian: Kos Seberang Pasang Tarif Murah',
    narrative:
      'Kos Melati di seberang banting harga untuk merebut pencari kos. Kamu harus memilih: ikut turunkan harga atau pertahankan kualitas pelayanan.',
    objective: 'Pertahankan minimal 6 penghuni & Rating 4.5',
  },
  21: {
    title: 'Warga Minta Kos Ikut Kerja Bakti',
    narrative:
      'RT 04 mengadakan kerja bakti besar-besaran. Ikut turun bersama warga dan bagikan bingkisan hasil panen biar kedekatan kampung makin hangat.',
    objective: 'Selesaikan 3 kegiatan warga & beri 2 bingkisan warga',
  },
  22: {
    title: 'Anak Kos Baru dari Luar Kota',
    narrative:
      'Musim mahasiswa baru datang! Blok B sudah berdiri — siapkan kamar-kamar baru dan sambut warga sekitar biar kosanmu makin ramai.',
    objective: 'Isi minimal 8 kamar & sapa 15 warga',
  },
  23: {
    title: 'Perbaikan Besar: Atap & Kebun Musim Hujan',
    narrative:
      'Musim hujan mulai datang. Rawat saluran air & keluhan kamar, sambil manfaatkan tanah subur Kebun KosKita untuk panen lebih banyak.',
    objective: 'Selesaikan 6 perbaikan & panen 8 sayur kebun',
  },
  24: {
    title: 'Penjaga Kos Pertama: Kang Ujang',
    narrative:
      'Dengan 9 kamar di Blok A dan Blok B, kamu butuh bantuan menjaga gerbang & kebersihan. Waktunya merekrut Kang Ujang sebagai penjaga kos tetap!',
    objective: 'Rekrut penjaga kos Kang Ujang & capai omset Rp 18 juta',
  },
  25: {
    title: 'Rapat Warga: Kos Jadi Percontohan',
    narrative:
      'Pak RT Hendra mengusulkan kosmu jadi percontohan RT 04. Semua mata tertuju pada kebersihan, keamanan, dan reputasi keramahan kosanmu.',
    objective: 'Capai Rating 4.6 & reputasi 80',
  },
  26: {
    title: 'Anak Kos Minta Fasilitas Bersama',
    narrative:
      'Penghuni mengusulkan dispenser, jemuran, dan WiFi bersama. Keputusanmu menentukan kenyamanan jangka panjang mereka.',
    objective: 'Pasang 2 fasilitas bersama & layani 35 pelanggan',
  },
  27: {
    title: 'Lomba Kebersihan & Momen Akrab RT 04',
    narrative:
      'Kosmu didaftarkan lomba kebersihan kelurahan. Bersihkan halaman dan eratkan hubungan dengan warga hingga membuka lebih banyak Heart Event.',
    objective: 'Bersihkan semua sampah, buka 2 Heart Event, & capai Rating 4.7',
  },
  28: {
    title: 'Siapkan Dana Cadangan Usaha',
    narrative:
      'Usaha kos makin besar dan biaya operasional ikut naik. Sisihkan dana kas cadangan menjelang pembukaan Laundry Kiloan di Level 30.',
    objective: 'Siapkan dana Rp 6 juta & tahan Rating 4.7',
  },
  29: {
    title: 'Kontrak Kerja Sama dengan Kampus',
    narrative:
      'Kampus sekitar menawarkan kerja sama penyediaan kos mahasiswa. Penuhi seluruh 9 kamar Blok A & Blok B dengan pelayanan rapi.',
    objective: 'Selesaikan 8 keluhan & isi 9 kamar',
  },
  30: {
    title: 'Juragan Kini Jadi Panutan Kecamatan',
    narrative:
      'Namamu mulai disebut di rapat kecamatan. Jaga warisan kos ini tetap hangat, atau kejar ekspansi berikutnya menuju Level 31-100.',
    objective: 'Capai omset Rp 26 juta & Rating 4.7',
  },
  31: {
    title: 'Staf Laundry & Kos Dikenal Se-Kota',
    narrative:
      'Laundry Kiloan sudah buka! Rekrut Mbak Rini sebagai staf kedua, jaga semua 9 kamar Blok A & B tetap penuh, dan sapa warga sekitar.',
    objective: 'Rekrut staf kedua, isi 9 kamar, & sapa 20 warga',
  },
  32: {
    title: 'Tawaran Kerja Sama Katering & Ikan Segar',
    narrative:
      'Katering kampus dan Bu Dewi melirik kerja sama bareng kosanmu. Layani pelanggan Laundry sambil memancing ikan segar di Danau Lahan Kiri.',
    objective: 'Layani 45 pelanggan Laundry & pancing 6 ikan',
  },
  33: {
    title: 'Musim Liburan & Kos Sepi',
    narrative:
      'Libur semester bikin sebagian anak kos pulang kampung. Kamu harus jaga kas tetap sehat dan kamar tidak kosong terlalu lama.',
    objective: 'Pertahankan 8 penghuni & omset Rp 30 juta',
  },
  34: {
    title: 'Wajah Rapi & Semarak Festival RT 04',
    narrative:
      'Pak RT Hendra mengajakmu merapikan fasad depan dan ikut memeriahkan Festival Musiman kampung biar nama kos makin harum.',
    objective: 'Rapikan fasad, ikuti 2 Festival Musiman, & capai Rating 4.7',
  },
  35: {
    title: 'Halaman Asri & Kiriman Borongan',
    narrative:
      'Penghuni minta taman halaman makin nyaman buat santai sore. Pasang dekor halaman, kirim hasil Lahan Kiri lewat Kotak Kirim, dan jaga 9 kamar terisi.',
    objective: 'Bangun dekor halaman, setor 8 ke Kotak Kirim, & isi 9 kamar',
  },
  36: {
    title: 'Banjir Musim Hujan & Panen Subur',
    narrative:
      'Hujan deras kembali datang. Rawat saluran air sebelum ada yang bocor, sambil memetik panen kebun yang tumbuh subur di Lahan Kiri.',
    objective: 'Selesaikan 8 perbaikan & panen 12 sayur kebun',
  },
  37: {
    title: 'Kos Seberang Buka Cabang Baru',
    narrative:
      'Kos Melati membuka cabang di sisi lain jalan. Persaingan makin ketat — pertahankan kualitas pelayanan dan penuh 9 kamar Blok A & B.',
    objective: 'Pertahankan Rating 4.7 & 9 penghuni',
  },
  38: {
    title: 'Pak RT Hendra & Estafet Pengurus RT 04',
    narrative:
      'Pengurus baru RT 04 ikut menilai kontribusi kosmu bagi kampung. Ikut kegiatan warga dan pertahankan reputasi baikmu.',
    objective: 'Selesaikan 4 kegiatan warga & reputasi 82',
  },
  39: {
    title: 'Lomba Kos Terbaik Tingkat Kota',
    narrative:
      'Kosmu masuk nominasi lomba kos terbaik tingkat kota! Kebersihan halaman, Rating tinggi, dan kedekatan dengan warga jadi nilai plus utama.',
    objective: 'Bersihkan semua sampah, buka 3 Heart Event, & capai Rating 4.8',
  },
  40: {
    title: 'Juragan Properti Sejati',
    narrative:
      'Dari kos kumuh warisan, kosmu kini jadi rujukan se-kota. Kamu bisa terus ekspansi, atau jaga warisan ini tetap hangat menuju Level 41-100.',
    objective: 'Capai omset Rp 38 juta & Rating 4.8',
  },
};

/**
 * Beat cerita untuk Level 41-100, satu tiap 5 level.
 * Level di antaranya memakai MASTER_TIER_NARRATIVES sesuai jenjangnya,
 * jadi tidak ada lagi puluhan level dengan teks yang sama persis.
 */
export const LATE_MASTER_BEATS: Record<number, { title: string; narrative: string; objective: string }> = {
  45: {
    title: 'Tawaran Mengelola Kos Gang Seberang',
    narrative:
      'Nama kosmu mulai dikenal di kecamatan. Ada tawaran mengelola rumah kos kosong di gang seberang, tapi butuh modal dan tenaga ekstra.',
    objective: 'Capai omset Rp 44 juta & isi 11 kamar',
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
      'Kedua staf sudah setahun bekerja hampir tanpa libur panjang. Jaga kepuasan penghuni & hasil panen Kebun KosKita biar ekonomi kos tetap kokoh.',
    objective: 'Pertahankan 12 penghuni, kepuasan rata-rata 75%, & panen 18 sayur kebun',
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
      'Rival lama mengajak kerja sama: dia urus gedung, kamu urus pelayanan. Jaga Rating, omset, & nikmati sore tenang memancing di Danau Lahan Kiri.',
    objective: 'Capai Rating 4.8, omset Rp 67 juta, & pancing 12 ikan',
  },
  70: {
    title: 'Warung & Laundry Mulai Banjir Pelanggan',
    narrative:
      'Pelanggan Warung Pecel mulai berdatangan dari luar komplek. Usaha sampinganmu sudah waktunya punya cabang sendiri.',
    objective: 'Layani 120 pelanggan Laundry',
  },
  75: {
    title: 'Kos Jadi Lokasi Foto & Kiriman Borongan',
    narrative:
      'Taman dan fasadmu sering dipakai foto prewedding warga, sementara hasil Lahan Kiri laris manis di Kotak Kirim.',
    objective: 'Pasang 3 dekor halaman, setor 15 ke Kotak Kirim, & jaga Rating 4.8',
  },
  80: {
    title: 'Investor Masuk, Minta Jatah Suara',
    narrative:
      'Seorang investor properti tertarik menanam modal besar, tapi dia minta ikut menentukan keputusan kos. Hati-hati memilih.',
    objective: 'Kumpulkan omset Rp 85 juta & 12 penghuni',
  },
  85: {
    title: 'Komplek Ramai & Semarak Festival Tahunan',
    narrative:
      'Kendaraan makin padat, jadi perawatan kamar perlu sigap. Rangkul warga lewat Festival Musiman biar suasana RT 04 tetap hangat.',
    objective: 'Selesaikan 10 perbaikan, kepuasan 80%, & ikuti 3 Festival Musiman',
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
      'Keluarga mulai membicarakan siapa yang meneruskan kos ini. Buktikan kehangatan kosanmu lewat penghuni aktif, alumni, dan kedekatan mendalam bersama warga.',
    objective: 'Pertahankan 12 penghuni aktif, 3 alumni, & buka 4 Heart Event',
  },
  100: {
    title: 'Legenda Kosan: Seratus Level',
    narrative:
      'Dari kos kumuh warisan sampai jadi legenda se-kota. Warga, penghuni, dan staf menunggu pidato singkatmu di halaman.',
    objective: 'Capai Rating 5.0 & omset Rp 100 juta',
  },
};
