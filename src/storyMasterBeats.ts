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
export const LATE_MASTER_BEATS: Record<number, { title: string; narrative: string; objective: string }> = {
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
