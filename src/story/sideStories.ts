// Cerita pribadi (side-story) anak kos: teks pembuka, dua pilihan, biaya & hasilnya.
// Dipindah dari `story.ts` supaya konten side-story bisa diedit tanpa membuka logika chapter.
// Isinya tidak diubah sama sekali, hanya pindah file.

import type { SideStoryDef } from './story.ts';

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
  {
    id: 'spanduk_somad_lahan_kiri',
    title: 'Brosur Kos Melati di Portal Lahan Kiri',
    intro: (name) =>
      `"Juragan! Tadi saya (${name}) lewat dekat plang Lahan Kiri, ada orang suruhan Juragan Somad nempelin brosur diskon Kos Melati di pagar kita. Mau langsung dibereskan?"`,
    optionA: {
      label: 'Ajak Kang Ujang copot sopan & pasang papan info kos',
      sublabel: 'Biaya Rp 20.000 · +Rp 50.000 efek pendaftar · +0.24 Rating',
      cost: 20_000,
      rewardMoney: 50_000,
      rewardRating: 0.24,
      outcome: (name) =>
        `Bareng ${name} dan Kang Ujang, papan info kos jadi jauh lebih rapi! Beberapa pencari kos langsung mampir (+Rp 50.000 & +0.24 Rating).`,
    },
    optionB: {
      label: 'Foto buktinya & lapor santai ke Pak RT Hendra',
      sublabel: 'Gratis · +0.12 Rating',
      rewardRating: 0.12,
      outcome: (name) =>
        `Pak RT Hendra langsung menegur halus Juragan Somad soal etika bertetangga. ${name} salut sama sikap tenangmu (+0.12 Rating).`,
    },
  },
  {
    id: 'mbak_rini_kursus_setrika',
    title: 'Lanjutan: Pelatihan Setrika Uap Mbak Rini',
    requiresCompleted: 'staf_mbak_rini_lembur',
    intro: (name) =>
      `"Juragan, setelah kemarin kita bantu di Laundry, Mbak Rini cerita ada kursus singkat setrika uap di kelurahan biar kerjaannya 2x lebih cepat. Saya (${name}) rasa worth it banget kalau didukung!"`,
    optionA: {
      label: 'Biayai kursus setrika uap Mbak Rini!',
      sublabel: 'Biaya Rp 40.000 · +Rp 110.000 omset Laundry · +0.28 Rating',
      cost: 40_000,
      rewardMoney: 110_000,
      rewardRating: 0.28,
      outcome: (name) =>
        `Mbak Rini pulang dengan teknik baru! Cucian ${name} dan penghuni lain rapi wangi lebih cepat, omset Laundry melonjak (+Rp 110.000 & +0.28 Rating).`,
    },
    optionB: {
      label: 'Beri waktu latihan mandiri di jam sepi',
      sublabel: 'Gratis · +0.14 Rating',
      rewardRating: 0.14,
      outcome: (name) =>
        `Mbak Rini tetap semangat belajar dari video tutorial. ${name} mengapresiasi perhatian Juragan (+0.14 Rating).`,
    },
  },
  {
    id: 'bu_dewi_menu_sarapan',
    title: 'Paket Sarapan Hemat Warung Bu Dewi',
    intro: (name) =>
      `"Juragan, pagi-pagi anak kos sering telat kuliah & kerja gara-gara bingung cari sarapan. Saya (${name}) sama teman-teman usul bikin paket sarapan Rp 10rb di Warung Bu Dewi, gimana?"`,
    optionA: {
      label: 'Subsidi bahan awal & bantu promosikan!',
      sublabel: 'Biaya Rp 30.000 · +Rp 80.000 omset Warung · +0.26 Rating',
      cost: 30_000,
      rewardMoney: 80_000,
      rewardRating: 0.26,
      outcome: (name) =>
        `Paket nasi uduk & pecel pagi Bu Dewi langsung ludes diserbu ${name} dan anak kos! (+Rp 80.000 & +0.26 Rating).`,
    },
    optionB: {
      label: 'Atur lewat pre-order grup WA kos saja',
      sublabel: 'Gratis · +0.12 Rating',
      rewardRating: 0.12,
      outcome: (name) =>
        `${name} membantu catat pesanan pagi di grup WA, Bu Dewi jadi lebih gampang menyiapkan porsi (+0.12 Rating).`,
    },
  },
  {
    id: 'kebun_herbal_lahan_kiri',
    title: 'Petak Sayur & Cabai di Lahan Kiri',
    intro: (name) =>
      `"Juragan, saya (${name}) lihat sudut Lahan Kiri kena sinar matahari pagi bagus banget! Boleh nggak anak kos bikin petak kecil buat tanam cabai & kangkung biar bisa panen bareng?"`,
    optionA: {
      label: 'Belikan bibit, polybag & pupuk organik!',
      sublabel: 'Biaya Rp 25.000 · +Rp 65.000 hasil panen · +0.25 Rating',
      cost: 25_000,
      rewardMoney: 65_000,
      rewardRating: 0.25,
      outcome: (name) =>
        `Pojok Lahan Kiri jadi hijau asri! Panen pertama ${name} dibagi ke anak kos & dapur Bu Dewi (+Rp 65.000 & +0.25 Rating).`,
    },
    optionB: {
      label: 'Boleh pakai pot bekas yang ada dulu',
      sublabel: 'Gratis · +0.11 Rating',
      rewardRating: 0.11,
      outcome: (name) =>
        `${name} senang dapat izin dan mulai menata pot bekas rapi di pojok Lahan Kiri (+0.11 Rating).`,
    },
  },
  {
    id: 'masak_panen_lahan_kiri',
    title: 'Masak Bareng Hasil Panen Lahan Kiri',
    requiresCompleted: 'kebun_herbal_lahan_kiri',
    intro: (name) =>
      `"Juragan! Sayur di Lahan Kiri lagi subur banget nih. Saya (${name}) dan anak kos pengen masak tumis kangkung & sambal cabai bareng di teras, sekalian ngajak Bu Dewi cicipi!"`,
    optionA: {
      label: 'Belikan lauk tempe-tahu & makan lesehan bareng!',
      sublabel: 'Biaya Rp 25.000 · +Rp 60.000 patungan · +0.26 Rating',
      cost: 25_000,
      rewardMoney: 60_000,
      rewardRating: 0.26,
      outcome: (name) =>
        `Makan malam lesehan di teras bareng ${name} & Bu Dewi sukses besar! Suasana kos serasa rumah sendiri (+Rp 60.000 & +0.26 Rating).`,
    },
    optionB: {
      label: 'Pinjamkan kompor & tikar buat masak sederhana',
      sublabel: 'Gratis · +0.12 Rating',
      rewardRating: 0.12,
      outcome: (name) =>
        `${name} dan anak kos tetap seru masak bareng pakai bumbu seadanya (+0.12 Rating).`,
    },
  },
  {
    id: 'mancing_sore_pak_rt',
    title: 'Mancing Sore Bareng Pak RT Hendra & Kang Ujang',
    intro: (name) =>
      `"Juragan, tadi saya (${name}) lihat Pak RT Hendra sama Kang Ujang lagi siap-siap mancing santai di kolam Lahan Kiri. Boleh kita ikut gabung bawa kopi hangat buat nemenin sore ini?"`,
    optionA: {
      label: 'Bawa kopi hangat, umpan ekstra & ikut mancing bareng!',
      sublabel: 'Biaya Rp 20.000 · +Rp 55.000 hasil ikan · +0.24 Rating',
      cost: 20_000,
      rewardMoney: 55_000,
      rewardRating: 0.24,
      outcome: (name) =>
        `Sore yang adem di kolam Lahan Kiri! ${name}, Pak RT Hendra, & Kang Ujang pulang bawa ikan segar & tawa (+Rp 55.000 & +0.24 Rating).`,
    },
    optionB: {
      label: 'Titip salam saja, biar mereka mancing tenang',
      sublabel: 'Gratis · +0.10 Rating',
      rewardRating: 0.1,
      outcome: (name) =>
        `${name} tetap menyapa Pak RT Hendra dari pinggir dermaga sambil menikmati angin sore (+0.10 Rating).`,
    },
  },
  {
    id: 'antar_ikan_bu_dewi',
    title: 'Antar Ikan Segar Lahan Kiri ke Warung Bu Dewi',
    intro: (name) =>
      `"Juragan! Hasil mancing kolam Lahan Kiri hari ini lumayan banyak — saya (${name}) mau bantu antar ke Warung Bu Dewi biar dibakar pakai sambal kecap buat makan malam anak kos!"`,
    optionA: {
      label: 'Sekalian pesan nasi hangat & lalapan di Bu Dewi!',
      sublabel: 'Biaya Rp 30.000 · +Rp 75.000 traktiran warga · +0.26 Rating',
      cost: 30_000,
      rewardMoney: 75_000,
      rewardRating: 0.26,
      outcome: (name) =>
        `Ikan bakar Lahan Kiri racikan Bu Dewi laris manis! ${name} & semua penghuni makan kenyang penuh tawa (+Rp 75.000 & +0.26 Rating).`,
    },
    optionB: {
      label: 'Berikan ikannya saja sebagai tanda terima kasih ke Bu Dewi',
      sublabel: 'Gratis · +0.13 Rating',
      rewardRating: 0.13,
      outcome: (name) =>
        `Bu Dewi terharu menerima ikan segar dari ${name} dan membalas dengan sebungkus kerupuk hangat (+0.13 Rating).`,
    },
  },
  // ── C-29: cerita personal khusus penghuni lama (min. hari tinggal) ──
  {
    id: 'kenangan_penghuni_lama',
    title: 'Kenangan Setahun Tinggal di Kos',
    minDaysStayed: 30,
    intro: (name, roomId) =>
      `"Juragan, nggak kerasa saya (${name}, Kamar ${roomId}) sudah lama banget ngekos di sini. Banyak kenangan manis yang bikin saya betah — boleh saya ceritakan sambil ngopi?"`,
    optionA: {
      label: 'Dengarkan ceritanya & siapkan kopi hangat (Rp 10.000)',
      sublabel: 'Biaya Rp 10.000 · +Rp 45.000 kenangan manis · +0.24 Rating',
      cost: 10_000,
      rewardMoney: 45_000,
      rewardRating: 0.24,
      outcome: (name) =>
        `${name} bercerita panjang tentang perjalanan tinggal di kos sambil menikmati kopi hangat. Dia makin betah & bagi-bagi oleh-oleh kecil (+Rp 45.000 & +0.24 Rating)!`,
    },
    optionB: {
      label: 'Dengarkan sebentar & doakan makin kerasan',
      sublabel: 'Gratis · +0.10 Rating',
      rewardRating: 0.1,
      outcome: (name) =>
        `${name} tersenyum hangat dan berjanji terus menjaga kosan tetap nyaman (+0.10 Rating).`,
    },
  },
  {
    id: 'reuni_alumni_kos',
    title: 'Lanjutan: Reuni Alumni Kos di Teras',
    minDaysStayed: 60,
    requiresCompleted: 'kenangan_penghuni_lama',
    intro: (name) =>
      `"Juragan! Saya (${name}) mengundang alumni kos yang dulu satu angkatan buat reuni kecil di teras. Boleh pakai halaman & saya pesankan camilan?"`,
    optionA: {
      label: 'Sediakan camilan & teh hangat untuk reuni (Rp 35.000)',
      sublabel: 'Biaya Rp 35.000 · +Rp 90.000 donasi alumni · +0.28 Rating',
      cost: 35_000,
      rewardMoney: 90_000,
      rewardRating: 0.28,
      outcome: (name) =>
        `Reuni alumni di teras berjalan hangat! Banyak alumni kangen suasana kos & ikut menyumbang camilan (+Rp 90.000 & +0.28 Rating).`,
    },
    optionB: {
      label: 'Izinkan teras dipakai & ucapkan selamat datang',
      sublabel: 'Gratis · +0.14 Rating',
      rewardRating: 0.14,
      outcome: (name) =>
        `Alumni datang reuni dan mengenang masa-masa di KosKita dengan senyum lebar (+0.14 Rating).`,
    },
  },
  {
    id: 'resep_warisan_keluarga',
    title: 'Lanjutan: Resep Warisan Keluarga dari Ibunda',
    minDaysStayed: 45,
    requiresCompleted: 'masak_teras',
    intro: (name) =>
      `"Juragan, saya (${name}) dapat resep warisan keluarga buat masakan malam bersama. Boleh saya masak bareng anak kos lain di teras?"`,
    optionA: {
      label: 'Ayo, belanja bahan & masak bareng di teras (Rp 30.000)',
      sublabel: 'Biaya Rp 30.000 · +Rp 70.000 patungan warga · +0.26 Rating',
      cost: 30_000,
      rewardMoney: 70_000,
      rewardRating: 0.26,
      outcome: (name) =>
        `Masakan resep warisan ${name} diserbu anak kos! Semua kenyang & mengapresiasi kekeluargaan di kos (+Rp 70.000 & +0.26 Rating).`,
    },
    optionB: {
      label: 'Sediakan rice cooker & biarkan dia memasak sendiri',
      sublabel: 'Gratis · +0.12 Rating',
      rewardRating: 0.12,
      outcome: (name) =>
        `${name} tetap memasak & berbagi sedikit ke Juragan (+0.12 Rating).`,
    },
  },
  {
    id: 'tetangga_baru_sahabat_lama',
    title: 'Lanjutan: Bantu Penghuni Baru Betah',
    minDaysStayed: 90,
    requiresCompleted: 'kenangan_penghuni_lama',
    intro: (name, roomId) =>
      `"Juragan, saya (${name}, Kamar ${roomId}) sudah lama ngekos dan paham seluk-beluk kos ini. Boleh saya bantu sambut penghuni baru biar cepat betah?"`,
    optionA: {
      label: 'Tunjuk dia jadi Buddy Kos & traktir kopi barunya (Rp 15.000)',
      sublabel: 'Biaya Rp 15.000 · +Rp 55.000 bonus kekompakan · +0.26 Rating',
      cost: 15_000,
      rewardMoney: 55_000,
      rewardRating: 0.26,
      outcome: (name) =>
        `Penghuni baru cepat betah berkat ${name} si Buddy Kos! Suasana kos makin kekeluargaan (+Rp 55.000 & +0.26 Rating).`,
    },
    optionB: {
      label: 'Minta dia sapa & bantu seperlunya saja',
      sublabel: 'Gratis · +0.12 Rating',
      rewardRating: 0.12,
      outcome: (name) =>
        `${name} dengan senang hati membantu penghuni baru beradaptasi (+0.12 Rating).`,
    },
  },
  {
    id: 'gajian_terima_kasih',
    title: 'Lanjutan: Kabar Gajian',
    requiresCompleted: 'telat_gajian',
    requiresChoice: 'A',
    minDaysStayed: 14,
    intro: (name) => `"${name}: Terima kasih sudah memberi waktu kemarin, Juragan. Sekarang saya ingin membantu anak kos lain yang sedang kesulitan."`,
    optionA: { label: 'Ajak saling membantu', sublabel: 'Gratis · +0.08 Rating', rewardRating: 0.08, outcome: (name) => `${name} mengajak teman-temannya saling mendukung.` },
    optionB: { label: 'Cukup jaga tanggung jawab masing-masing', sublabel: 'Gratis · +0.02 Rating', rewardRating: 0.02, outcome: (name) => `${name} mengerti dan berjanji tetap disiplin.` },
  },
  {
    id: 'gajian_rencana_baru',
    title: 'Lanjutan: Rencana Keuangan Baru',
    requiresCompleted: 'telat_gajian',
    requiresChoice: 'B',
    minDaysStayed: 14,
    intro: (name) => `"${name}: Saya sudah membuat catatan pengeluaran supaya tidak terlambat lagi. Boleh minta saran Juragan?"`,
    optionA: { label: 'Dengarkan rencananya', sublabel: 'Gratis · +0.08 Rating', rewardRating: 0.08, outcome: (name) => `${name} merasa kembali dipercaya.` },
    optionB: { label: 'Ingatkan jadwal tagihan', sublabel: 'Gratis · +0.02 Rating', rewardRating: 0.02, outcome: (name) => `${name} mencatat tanggal tagihan berikutnya.` },
  },
];
