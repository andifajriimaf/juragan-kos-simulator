// Kartu dilema keputusan harian (1x per 1-2 hari, selalu 2 pilihan untung-rugi).
// Dipindah dari story.ts supaya teks & angka kartu bisa diedit tanpa membuka logika cerita.
// Isinya tidak diubah sama sekali, hanya pindah file.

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
  {
    id: 'gorengan_sore_hujan',
    title: 'Momen Hangat: Traktir Gorengan & Teh Sore',
    speaker: 'Penghuni Kos',
    role: 'Suasana Kos Cozy',
    text: 'Sore ini angin sejuk banget dan anak kos lagi ngumpul santai di teras. Mau sekalian traktir gorengan hangat & teh manis biar makin akrab?',
    minDay: 3,
    optionA: {
      label: 'Traktir gorengan & teh manis (−Rp 35.000)',
      sublabel: 'Kepuasan semua penghuni +10 · Rating +0,07★ · Reputasi +5',
      moneyDelta: -35_000,
      ratingDelta: 0.07,
      satisfactionAllDelta: 10,
      reputationDelta: 5,
      outcome: 'Teras kos langsung ramai canda tawa! Anak kos bilang kosan ini rasanya kayak rumah sendiri.',
    },
    optionB: {
      label: 'Ikut ngobrol santai aja (Gratis)',
      sublabel: 'Hemat kas · Kepuasan +4 · Reputasi +2',
      ratingDelta: 0.02,
      satisfactionAllDelta: 4,
      reputationDelta: 2,
      outcome: 'Obrolan sore di teras tetap hangat tanpa keluar biaya tambahan.',
    },
  },
  {
    id: 'kucing_oren_teras',
    title: 'Tamu Lucu: Kucing Oren Mampir ke Teras',
    speaker: 'Anak Kos Lantai 1',
    role: 'Kejadian Harian',
    text: 'Ada kucing oren jinak tiduran di teras kos dan anak kos gemes banget! Mau belikan pakan & mangkuk di pojok halaman atau usir halus keluar pagar?',
    minDay: 4,
    optionA: {
      label: 'Belikan pakan & mangkuk pojok (−Rp 25.000)',
      sublabel: 'Kepuasan +9 · Rating +0,06★ · Halaman makin hidup & cozy',
      moneyDelta: -25_000,
      ratingDelta: 0.06,
      satisfactionAllDelta: 9,
      reputationDelta: 4,
      outcome: 'Si Oren resmi jadi maskot teras kos! Anak kos sering foto bareng dan rating ikut naik.',
    },
    optionB: {
      label: 'Giring halus keluar biar teras tetap steril',
      sublabel: 'Rp 0 · Teras tetap bersih · Kepuasan −2',
      satisfactionAllDelta: -2,
      reputationDelta: 2,
      outcome: 'Teras tetap rapi tanpa bulu kucing, meski beberapa anak kos kelihatan sedikit sedih.',
    },
  },
  {
    id: 'lomba_kamar_rapi',
    title: 'Inisiatif Kos: Lomba Kamar Terbersih Bulanan',
    speaker: 'Grup WA Kos',
    role: 'Komunitas Kos',
    text: 'Anak kos usul bikin lomba kamar terbersih dengan hadiah voucher potongan Rp 50.000 supaya semua makin rajin jaga kebersihan kamar & koridor.',
    minDay: 6,
    optionA: {
      label: 'Setujui & siapkan hadiah voucher (−Rp 50.000)',
      sublabel: 'Kepuasan +11 · Rating +0,09★ · Reputasi +6',
      moneyDelta: -50_000,
      ratingDelta: 0.09,
      satisfactionAllDelta: 11,
      reputationDelta: 6,
      outcome: 'Semua anak kos semangat beberes kamar! Koridor wangi dan ulasan kos makin bagus.',
    },
    optionB: {
      label: 'Cukup umumkan pemenang tanpa hadiah uang',
      sublabel: 'Rp 0 · Kepuasan +3 · Rating +0,03★',
      ratingDelta: 0.03,
      satisfactionAllDelta: 3,
      reputationDelta: 2,
      outcome: 'Tetap ada apresiasi di grup WA kos, lumayan menjaga semangat kebersihan.',
    },
  },
  {
    id: 'dispenser_koridor',
    title: 'Usulan Fasilitas: Galon Air Minum Bersama',
    speaker: 'Anak Kos Lantai 1',
    role: 'Usulan Penghuni',
    text: 'Anak kos usul ada isi ulang galon air minum di teras belakang biar gak repot angkat galon tiap minggu. Mau subsidi isi ulang pertama?',
    minDay: 8,
    optionA: {
      label: 'Subsidi galon bersama (−Rp 45.000)',
      sublabel: 'Kepuasan +10 · Rating +0,08★ · Reputasi +5',
      moneyDelta: -45_000,
      ratingDelta: 0.08,
      satisfactionAllDelta: 10,
      reputationDelta: 5,
      outcome: 'Anak kos super terbantu! Banyak yang langsung kasih review positif tentang perhatian Juragan.',
    },
    optionB: {
      label: 'Biar patungan mandiri antar anak kos',
      sublabel: 'Rp 0 · Kepuasan +2 · Kas tetap aman',
      satisfactionAllDelta: 2,
      reputationDelta: 1,
      outcome: 'Anak kos sepakat patungan sendiri dengan jadwal gantian beli galon.',
    },
  },
];
