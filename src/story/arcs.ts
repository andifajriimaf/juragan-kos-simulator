// Arc cerita penghuni bernama (Dimas, Sari, Bang Ucok, Rina & Tono, Mbah Darmi, Bayu,
// Anggita, Fajar, Lintang). Dipindah dari `story.ts` supaya teks dialog & efek tiap
// langkah bisa diedit tanpa membuka logika bab. Isinya tidak diubah, hanya pindah file.

import { SARI_ADVANCE_DAYS } from '../game/economy/rentContracts.ts';
import type { GameState, NamedArcId, TenantTrait } from '../types';

export interface CharacterArcStepDef {
  step: 1 | 2 | 3;
  title: string;
  waTeaser: string;
  minDaysStayed: number;
  dialogIntro: (roomId: number, state: GameState) => string;
  optionA: {
    label: string;
    /** Detail efek lengkap (arsip); dialog hanya menampilkan 2 efek utama (biaya + Rating). */
    sublabel: string;
    cost?: number;
    requiresUpgradeOrFurniture?: 'ac' | 'floor1';
    moneyDelta?: number;
    ratingDelta: number;
    satisfactionDelta: number;
    reputationDelta: number;
    outcomeText: string;
    grantsFlag?:
      | 'dimas_recommend'
      | 'sari_contract6'
      | 'ucok_curfew_ok'
      | 'ucok_courier'
      | 'rina_reconcile'
      | 'mbah_recipe'
      | 'bayu_champion'
      | 'anggita_internet'
      | 'anggita_partner';
  };
  optionB: {
    label: string;
    /** Detail efek lengkap (arsip); dialog hanya menampilkan 2 efek utama (biaya + Rating). */
    sublabel: string;
    cost?: number;
    moneyDelta?: number;
    ratingDelta: number;
    satisfactionDelta: number;
    reputationDelta: number;
    outcomeText: string;
    causesMoveOut?: boolean;
    failsArc?: boolean;
    grantsFlag?:
      | 'dimas_recommend'
      | 'sari_contract6'
      | 'ucok_curfew_ok'
      | 'ucok_courier'
      | 'rina_reconcile'
      | 'mbah_recipe'
      | 'bayu_champion'
      | 'anggita_internet'
      | 'anggita_partner';
  };
}

export interface CharacterArcDef {
  id: NamedArcId;
  name: string;
  roleLabel: string;
  trait: TenantTrait;
  sensitive: boolean;
  bandel: boolean;
  preferredFloor?: 1 | 2;
  unlockChapter: number;
  steps: [CharacterArcStepDef, CharacterArcStepDef, CharacterArcStepDef];
}

export const CHARACTER_ARCS: Record<NamedArcId, CharacterArcDef> = {
  dimas: {
    id: 'dimas',
    name: 'Dimas',
    roleLabel: 'Mahasiswa Skripsi',
    trait: 'ramah',
    sensitive: true,
    bandel: false,
    unlockChapter: 1,
    steps: [
      {
        step: 1,
        title: 'Skripsi Dimas & Kiriman Telat',
        waTeaser: 'Juragan, maaf banget... kiriman ortu buat bayar kos periode ini telat 3 hari karena proyek skripsi. Boleh minta jeda sebentar ya? 🙏',
        minDaysStayed: 2,
        dialogIntro: (roomId) =>
          `"Juragan, maaf banget ganggu... Saya Dimas (Kamar ${roomId}). Skripsi lagi revisi berat, kiriman dari rumah telat 3 hari. Boleh minta tempo sebentar?"`,
        optionA: {
          label: 'Kasih tempo santai, fokus skripsi dulu',
          sublabel: 'Kepuasan +15 · Reputasi +8 · Rating +0,08★',
          ratingDelta: 0.08,
          satisfactionDelta: 15,
          reputationDelta: 8,
          outcomeText: 'Dimas langsung berkaca-kaca: "Makasih banyak Juragan! Janji begitu kiriman masuk langsung saya lunasi."',
        },
        optionB: {
          label: 'Tagih tegas, aturan kos tetap jalan',
          sublabel: '+Rp 120.000 langsung · Kepuasan −20 · Reputasi −8',
          moneyDelta: 120_000,
          ratingDelta: -0.06,
          satisfactionDelta: -20,
          reputationDelta: -8,
          outcomeText: 'Dimas terpaksa gadai jam tangannya untuk bayar sebagian. Dia jadi tertekan & agak menjauh.',
        },
      },
      {
        step: 2,
        title: 'Sidang Skripsi Dimas Besok!',
        waTeaser: 'Juragan! Besok saya sidang skripsi jam 8 pagi, deg-degan banget. Boleh minta doa & kopi hangat?',
        minDaysStayed: 4,
        dialogIntro: () =>
          `"Juragan, besok jadwal sidang akhir saya! Semalaman begadang print berkas, badan rasanya mau tumbang. Juragan sempat kasih semangat bentar?"`,
        optionA: {
          label: 'Belikan kopi & roti sarapan sidang (Rp 25.000)',
          sublabel: 'Biaya Rp 25.000 · Kepuasan +18 · Rating +0,12★ · Reputasi +10',
          cost: 25_000,
          ratingDelta: 0.12,
          satisfactionDelta: 18,
          reputationDelta: 10,
          outcomeText: 'Dimas makin percaya diri! "Kalau saya lulus, saya bakal cerita ke semua adik tingkat soal kos Juragan!"',
        },
        optionB: {
          label: 'Cukup doakan singkat dari teras',
          sublabel: 'Gratis · Kepuasan +4 · Rating +0,03★',
          ratingDelta: 0.03,
          satisfactionDelta: 4,
          reputationDelta: 2,
          outcomeText: 'Dimas mengangguk sopan lalu kembali ke kamar mempersiapkan slide presentasinya.',
        },
      },
      {
        step: 3,
        title: 'Dimas Lulus & Review Bintang 5!',
        waTeaser: 'ALHAMDULILLAH JURAGAN, SAYA LULUS CUM LAUDE!! Mau ketemu langsung kasih kabar baik!',
        minDaysStayed: 6,
        dialogIntro: () =>
          `"JURAGAN!! Saya resmi LULUS skripsi! Makasih banget udah jadi rumah kedua yang sabar selama ini. Saya tulis review bintang 5 di grup kampus & ajak teman-teman ngekos di sini!"`,
        optionA: {
          label: 'Rayakan kecil-kecilan & terima rekomendasinya!',
          sublabel: '+Rp 150.000 traktiran · Rating +0,28★ · Reputasi +12 · Calon penghuni makin ramai',
          moneyDelta: 150_000,
          ratingDelta: 0.28,
          satisfactionDelta: 20,
          reputationDelta: 12,
          grantsFlag: 'dimas_recommend',
          outcomeText: 'Arc Dimas SELESAI! Review bintang 5 Dimas viral di grup mahasiswa — reputasi kos melonjak!',
        },
        optionB: {
          label: 'Ucapkan selamat saja dengan rendah hati',
          sublabel: '+Rp 75.000 bingkisan · Rating +0,18★ · Reputasi +8',
          moneyDelta: 75_000,
          ratingDelta: 0.18,
          satisfactionDelta: 12,
          reputationDelta: 8,
          grantsFlag: 'dimas_recommend',
          outcomeText: 'Arc Dimas SELESAI! Dimas tetap menulis testimoni bintang 5 yang membuat nama kos makin dikenal.',
        },
      },
    ],
  },

  sari: {
    id: 'sari',
    name: 'Sari',
    roleLabel: 'Karyawati Kantoran',
    trait: 'rapi',
    sensitive: false,
    bandel: false,
    unlockChapter: 2,
    steps: [
      {
        step: 1,
        title: 'Sari Komplain Berisik',
        waTeaser: 'Halo Juragan, semalam kamar sebelah agak berisik pas saya lagi meeting Zoom kantor. Bisa dibantu tegur?',
        minDaysStayed: 2,
        dialogIntro: (roomId) =>
          `"Juragan, maaf nih... saya Sari (Kamar ${roomId}). Saya butuh istirahat & fokus buat kerja kantoran, tapi semalam suara dari luar keras banget."`,
        optionA: {
          label: 'Pasang stiker aturan jam tenang & tegur halus',
          sublabel: 'Biaya Rp 20.000 · Kepuasan +12 · Rating +0,08★',
          cost: 20_000,
          ratingDelta: 0.08,
          satisfactionDelta: 12,
          reputationDelta: 6,
          outcomeText: 'Sari puas melihat respons cepat Juragan: "Nah gini dong, berasa kos profesional!"',
        },
        optionB: {
          label: 'Bilang wajar namanya juga kos ramai',
          sublabel: 'Gratis · Kepuasan −16 · Rating −0,06★',
          ratingDelta: -0.06,
          satisfactionDelta: -16,
          reputationDelta: -6,
          outcomeText: 'Sari menghela napas kecewa. "Ya sudah deh, saya pakai earphone dulu..."',
        },
      },
      {
        step: 2,
        title: 'Sari Minta Peredam & AC Kamar',
        waTeaser: 'Juragan, kalau kamar saya dipasang peredam suara / AC, saya siap tambah sewa & betah lama di sini!',
        minDaysStayed: 4,
        dialogIntro: (_roomId, st) => {
          const hasAc = st.rooms.some((r) => r.tenant?.storyArcId === 'sari' && r.furniture.ac);
          return hasAc
            ? `"AC kamar udah dingin banget Juragan! Tinggal tambah busa peredam pintu Rp 80.000 biar suara jalan raya gak masuk pas meeting."`
            : `"Juragan, siang hari agak gerah & berisik dari jalan. Bisa bantu pasang busa peredam + servis ventilasi (atau AC) biar kamar makin kedap?"`;
        },
        optionA: {
          label: 'Pasang peredam pintu & rapikan kamar Sari (Rp 80.000)',
          sublabel: 'Biaya Rp 80.000 · Kepuasan +18 · Rating +0,14★',
          cost: 80_000,
          ratingDelta: 0.14,
          satisfactionDelta: 18,
          reputationDelta: 8,
          outcomeText: 'Kamar Sari sekarang hening & adem! Sari langsung senyum lebar.',
        },
        optionB: {
          label: 'Tunda dulu, anggaran lagi ketat',
          sublabel: 'Gratis · Kepuasan −14 · Rating −0,05★',
          ratingDelta: -0.05,
          satisfactionDelta: -14,
          reputationDelta: -4,
          outcomeText: 'Sari mulai melirik brosur Kos Melati di seberang, tapi masih memberi satu kesempatan lagi.',
        },
      },
      {
        step: 3,
        title: `Sari Perpanjang Kontrak ${SARI_ADVANCE_DAYS} Hari!`,
        waTeaser: `Juragan, saya betah di sini! Mau perpanjang ${SARI_ADVANCE_DAYS} hari dan bayar lunas di muka.`,
        minDaysStayed: 6,
        dialogIntro: () =>
          `"Juragan, berkat kamar yang tenang & rapi, kerjaan saya lancar banget! Saya mau perpanjang kontrak ${SARI_ADVANCE_DAYS} hari biar gak usah pindah-pindah!"`,
        optionA: {
          label: `Setujui kontrak ${SARI_ADVANCE_DAYS} hari (lunas di muka)`,
          sublabel: 'Bayar lunas untuk 6 siklus standar di muka · Rating +0,25★',
          moneyDelta: 0,
          ratingDelta: 0.25,
          satisfactionDelta: 20,
          reputationDelta: 10,
          grantsFlag: 'sari_contract6',
          outcomeText: 'Arc Sari SELESAI! Sari sudah membayar perpanjangan kontrak di muka!',
        },
        optionB: {
          label: 'Tetap pakai jadwal sewa sekarang',
          sublabel: '+Rp 120.000 tip · Rating +0,15★',
          moneyDelta: 120_000,
          ratingDelta: 0.15,
          satisfactionDelta: 10,
          reputationDelta: 6,
          outcomeText: 'Arc Sari SELESAI! Sari tetap loyal ngekos di sini dan rutin bayar tepat waktu.',
        },
      },
    ],
  },

  ucok: {
    id: 'ucok',
    name: 'Bang Ucok',
    roleLabel: 'Driver Ojol',
    trait: 'berisik',
    sensitive: false,
    bandel: true,
    unlockChapter: 2,
    steps: [
      {
        step: 1,
        title: 'Aturan Jam Malam Bang Ucok',
        waTeaser: 'Bos Juragan! Saya Bang Ucok, sering narik orderan sampai jam 11 malam. Boleh dapat kunci gerbang buat pulang malam?',
        minDaysStayed: 2,
        dialogIntro: () =>
          `"Horas Juragan! Orderan ojol paling gacor tuh justru malam hari. Boleh nggak saya diizinkan pulang lewat jam 10 malam asal mesin motor dimatikan pas masuk gerbang?"`,
        optionA: {
          label: 'Izinkan pulang malam asal dorong motor pelan',
          sublabel: 'Kepuasan +15 · Reputasi +6 · Rating +0,06★ (syarat: tidak bising)',
          ratingDelta: 0.06,
          satisfactionDelta: 15,
          reputationDelta: 6,
          grantsFlag: 'ucok_curfew_ok',
          outcomeText: 'Bang Ucok hormat: "Siap Bos! Pasti saya matikan mesin di depan pagar, aman jaya!"',
        },
        optionB: {
          label: 'Larang tegas, jam 10 malam gerbang dikunci',
          sublabel: 'Kepuasan −18 · Penghuni lain senang tenang (+0,04★)',
          ratingDelta: 0.04,
          satisfactionDelta: -18,
          reputationDelta: -4,
          outcomeText: 'Bang Ucok cemberut: "Waduh susah cari makan dong Bos... ya udah saya coba atur jam narik."',
        },
      },
      {
        step: 2,
        title: 'Parkir Motor & Kanopi Bang Ucok',
        waTeaser: 'Juragan, motor saya sering kehujanan di halaman nih. Boleh atur sudut parkir teduh buat motor ojol saya?',
        minDaysStayed: 4,
        dialogIntro: () =>
          `"Juragan, motor tuh nyawa saya cari nafkah. Kalau kehujanan terus joknya basah & cepat karatan. Bisa bantu bikinkan terpal/sudut parkir khusus?"`,
        optionA: {
          label: 'Pasang terpal parkir motor rapi (Rp 60.000)',
          sublabel: 'Biaya Rp 60.000 · Kepuasan +16 · Rating +0,12★',
          cost: 60_000,
          ratingDelta: 0.12,
          satisfactionDelta: 16,
          reputationDelta: 8,
          outcomeText: 'Bang Ucok kegirangan: "Mantap kali Bos! Nanti kalau Bos perlu antar-jemput barang, panggil Ucok aja!"',
        },
        optionB: {
          label: 'Parkir seadanya di pinggir pagar dulu',
          sublabel: 'Gratis · Kepuasan −10',
          ratingDelta: -0.02,
          satisfactionDelta: -10,
          reputationDelta: -3,
          outcomeText: 'Bang Ucok cuma beli jas hujan plastik sendiri buat nutupin jok motornya.',
        },
      },
      {
        step: 3,
        title: 'Bang Ucok Jadi Kurir Langganan Juragan!',
        waTeaser: 'Bos! Saya mau tawarin kerja sama: biar saya yang antar stok belanjaan & promo kos Bos keliling kampung!',
        minDaysStayed: 6,
        dialogIntro: () =>
          `"Bos Juragan, utang budi saya banyak nih! Mulai hari ini saya siap jadi kurir langganan belanja stok Warung/Laundry & sebar info kos ke penumpang ojol saya!"`,
        optionA: {
          label: 'Deal! Jadi kurir langganan & partner promo!',
          sublabel: '+Rp 120.000 komisi awal · Diskon stok usaha 20% · Rating +0,24★',
          moneyDelta: 120_000,
          ratingDelta: 0.24,
          satisfactionDelta: 20,
          reputationDelta: 10,
          grantsFlag: 'ucok_courier',
          outcomeText: 'Arc Bang Ucok SELESAI! Bang Ucok resmi jadi kurir langganan (belanja stok lebih hemat 20%)!',
        },
        optionB: {
          label: 'Terima kasih, cukup bantu promosi dari mulut ke mulut',
          sublabel: 'Gratis · Rating +0,16★ · Reputasi +6',
          ratingDelta: 0.16,
          satisfactionDelta: 10,
          reputationDelta: 6,
          grantsFlag: 'ucok_courier',
          outcomeText: 'Arc Bang Ucok SELESAI! Bang Ucok rajin mempromosikan kosanmu ke penumpangnya.',
        },
      },
    ],
  },


  rina_tono: {
    id: 'rina_tono',
    name: 'Rina & Tono',
    roleLabel: 'Pasangan Muda',
    trait: 'jorok',
    sensitive: false,
    bandel: false,
    unlockChapter: 3,
    steps: [
      {
        step: 1,
        title: 'Cekcok Kecil di Kamar Rina & Tono',
        waTeaser: 'Maaf Juragan, tadi kami agak adu mulut soal cucian piring. Semoga gak ganggu kamar sebelah ya...',
        minDaysStayed: 2,
        dialogIntro: (roomId) =>
          `"Aduh maaf banget Juragan (Kamar ${roomId})... Mas Tono pulang kerja capek, saya juga capek ngurus rumah, jadi tadi sempat cekcok kecil."`,
        optionA: {
          label: 'Dengarkan keduanya & kasih nasihat adem',
          sublabel: 'Gratis · Kepuasan +12 · Rating +0,08★ · Reputasi +6',
          ratingDelta: 0.08,
          satisfactionDelta: 12,
          reputationDelta: 6,
          outcomeText: 'Rina & Tono saling minta maaf. "Makasih Juragan udah mau dengerin tanpa menghakimi."',
        },
        optionB: {
          label: 'Peringatkan keras jangan bikin ribut di kos',
          sublabel: 'Gratis · Kepuasan −15 · Rating +0,02★',
          ratingDelta: 0.02,
          satisfactionDelta: -15,
          reputationDelta: -4,
          outcomeText: 'Keduanya terdiam canggung dan menutup pintu kamar.',
        },
      },
      {
        step: 2,
        title: 'Ribut Tengah Malam!',
        waTeaser: 'JURAGAN! Gawat, Rina & Tono lagi ribut keras banget tengah malam, tetangga kamar mulai kebangun!',
        minDaysStayed: 4,
        dialogIntro: () =>
          `"Tono: Aku udah kerja lembur tiap hari!\nRina: Tapi kamu gak pernah dengerin aku!\n(Penghuni lain mulai melongok keluar pintu. Juragan harus menengahi sekarang!)"`,
        optionA: {
          label: 'Ajak duduk di teras, buatkan teh manis & tengahi baik-baik',
          sublabel: 'Biaya Rp 15.000 · Peluang baikan · Rating +0,18★ · Reputasi +10',
          cost: 15_000,
          ratingDelta: 0.18,
          satisfactionDelta: 22,
          reputationDelta: 10,
          grantsFlag: 'rina_reconcile',
          outcomeText: 'Setelah ngobrol pelan di teras, Rina & Tono akhirnya berpelukan dan berjanji saling mengerti! Tetangga ikut lega.',
        },
        optionB: {
          label: 'Suruh diam sekarang atau besok pindah!',
          sublabel: 'Risiko pindah · Kamar bisa kosong · Rating −0,10★',
          ratingDelta: -0.1,
          satisfactionDelta: -30,
          reputationDelta: -10,
          causesMoveOut: true,
          failsArc: true,
          outcomeText: 'Rina & Tono tersinggung dan memutuskan pindah besok pagi. Kamar menjadi kosong.',
        },
      },
      {
        step: 3,
        title: 'Syukuran Damai Rina & Tono',
        waTeaser: 'Juragan! Kami udah akur banget sekarang, mau kasih kue bolu & review hangat buat kosan!',
        minDaysStayed: 6,
        dialogIntro: () =>
          `"Juragan, makasih banget kemarin udah jadi penengah kami! Hubungan kami jauh lebih harmonis sekarang, dan kamar juga kami jaga tetap bersih!"`,
        optionA: {
          label: 'Terima kue bolu & doakan langgeng terus!',
          sublabel: '+Rp 100.000 bingkisan · Rating +0,26★ · Reputasi +12',
          moneyDelta: 100_000,
          ratingDelta: 0.26,
          satisfactionDelta: 20,
          reputationDelta: 12,
          outcomeText: 'Arc Rina & Tono SELESAI! Suasana kos makin hangat seperti keluarga besar (+0,26★ Rating)!',
        },
        optionB: {
          label: 'Bagikan kuenya ke seluruh anak kos',
          sublabel: 'Rating +0,30★ · Reputasi +15 (semua penghuni senang)',
          ratingDelta: 0.3,
          satisfactionDelta: 24,
          reputationDelta: 15,
          outcomeText: 'Arc Rina & Tono SELESAI! Semua anak kos makan bolu bareng di teras, reputasi kos melejit!',
        },
      },
    ],
  },

  mbah_darmi: {
    id: 'mbah_darmi',
    name: 'Mbah Darmi',
    roleLabel: 'Nenek Pensiunan',
    trait: 'ramah',
    sensitive: true,
    bandel: false,
    preferredFloor: 1,
    unlockChapter: 4,
    steps: [
      {
        step: 1,
        title: 'Mbah Darmi Butuh Kamar Lantai 1 yang Nyaman',
        waTeaser: 'Nak Juragan, Mbah senang banget dapat kamar di bawah soalnya lutut Mbah udah gak kuat naik tangga...',
        minDaysStayed: 2,
        dialogIntro: (roomId) =>
          `"Nak Juragan, makasih ya udah kasih Mbah Kamar ${roomId}. Boleh Mbah titip pasang pegangan kecil di kamar mandi biar gak licin?"`,
        optionA: {
          label: 'Pasangkan pegangan & keset anti slip (Rp 50.000)',
          sublabel: 'Biaya Rp 50.000 · Kepuasan +20 · Rating +0,12★ · Reputasi +10',
          cost: 50_000,
          ratingDelta: 0.12,
          satisfactionDelta: 20,
          reputationDelta: 10,
          outcomeText: 'Mbah Darmi tersenyum haru: "Duh baiknya kayak cucu sendiri. Nanti Mbah masakin gudeg ya!"',
        },
        optionB: {
          label: 'Nanti dulu ya Mbah, kalau ada tukang lewat',
          sublabel: 'Gratis · Kepuasan −10',
          ratingDelta: -0.04,
          satisfactionDelta: -10,
          reputationDelta: -4,
          outcomeText: 'Mbah Darmi mengangguk pelan: "Iya Nak, Mbah hati-hati aja jalannya."',
        },
      },
      {
        step: 2,
        title: 'Mbah Darmi Bawa Masakan Rumahan',
        waTeaser: 'Nak Juragan, Mbah bikin sayur lodeh & sambal goreng ati buat anak-anak kos. Cicipin yuk!',
        minDaysStayed: 4,
        dialogIntro: () =>
          `"Nak, ini Mbah masak kebanyakan. Anak-anak kos pada suka banget katanya berasa masakan ibu di kampung! Juragan mau cicip?"`,
        optionA: {
          label: 'Cicipi & belikan bahan belanjaan Mbah (Rp 40.000)',
          sublabel: 'Biaya Rp 40.000 · Kepuasan +18 · Rating +0,15★ · Reputasi +10',
          cost: 40_000,
          ratingDelta: 0.15,
          satisfactionDelta: 18,
          reputationDelta: 10,
          outcomeText: 'Mbah Darmi senang sekali: "Wah kalau Juragan punya Warung, Mbah ajarin resep andalan Mbah mau?"',
        },
        optionB: {
          label: 'Cicipi seporsi & ucapkan terima kasih',
          sublabel: 'Gratis · Kepuasan +8 · Rating +0,06★',
          ratingDelta: 0.06,
          satisfactionDelta: 8,
          reputationDelta: 4,
          outcomeText: 'Masakannya enak banget! Anak kos lain ikut memuji suasana kos yang hangat.',
        },
      },
      {
        step: 3,
        title: 'Resep Rahasia Warung Mbah Darmi!',
        waTeaser: 'Nak Juragan! Mbah udah catatkan Resep Rahasia Rawon & Nasi Goreng Kampung buat Warung Juragan!',
        minDaysStayed: 6,
        dialogIntro: () =>
          `"Ini Nak, buku resep rahasia Mbah dari zaman muda. Pakai buat menu Warung Kos ya, dijamin warga sekampung antre!"`,
        optionA: {
          label: 'Terima Resep Rahasia Warung Mbah Darmi!',
          sublabel: 'Buka Resep Spesial Warung (+Rp 8.000/porsi) · Rating +0,30★ · Reputasi +15',
          ratingDelta: 0.3,
          satisfactionDelta: 25,
          reputationDelta: 15,
          grantsFlag: 'mbah_recipe',
          outcomeText: 'Arc Mbah Darmi SELESAI! Resep Rahasia Mbah Darmi terbuka — keuntungan Warung melonjak permanen!',
        },
        optionB: {
          label: 'Jadikan menu khusus anak kos tiap akhir pekan',
          sublabel: 'Buka Resep Spesial Warung (+Rp 8.000/porsi) · Rating +0,26★ · Reputasi +12',
          ratingDelta: 0.26,
          satisfactionDelta: 22,
          reputationDelta: 12,
          grantsFlag: 'mbah_recipe',
          outcomeText: 'Arc Mbah Darmi SELESAI! Resep Rahasia Mbah Darmi terbuka & anak kos makin betah!',
        },
      },
    ],
  },


  bayu: {
    id: 'bayu',
    name: 'Bayu',
    roleLabel: 'Mahasiswa Baru Rantau',
    trait: 'ramah',
    sensitive: false,
    bandel: false,
    unlockChapter: 2,
    steps: [
      {
        step: 1,
        title: 'Bayu Bingung Cari Kamar Pertama',
        waTeaser: 'Halo Juragan! Saya Bayu, maba dari luar kota. Boleh tanya-tanya soal kamar & lingkungan kos dulu?',
        minDaysStayed: 1,
        dialogIntro: (roomId) =>
          `"Juragan, saya Bayu (Kamar ${roomId}), maba rantau dari luar kota. Masih bingung cari makan, laundry, & warung terdekat — boleh dibantujelasin?"`,
        optionA: {
          label: 'Antar keliling kos & kenalkan fasilitas (gratis)',
          sublabel: 'Gratis · Kepuasan +16 · Rating +0,14★ · Reputasi +6',
          ratingDelta: 0.14,
          satisfactionDelta: 16,
          reputationDelta: 6,
          outcomeText: 'Bayu langsung betah! Dia mengajak teman satu angkatannya ikut survei kosmu.',
        },
        optionB: {
          label: 'Beri peta kos & nomor WA Juragan',
          sublabel: 'Gratis · Kepuasan +8 · Rating +0,06★',
          ratingDelta: 0.06,
          satisfactionDelta: 8,
          reputationDelta: 2,
          outcomeText: 'Bayu mengangguk paham dan mulai menyesuaikan diri perlahan.',
        },
      },
      {
        step: 2,
        title: 'Bayu Kangen Masakan Kampung',
        waTeaser: 'Juragan, saya kangen masakan ibu di kampung. Boleh masak bareng di dapur teras?',
        minDaysStayed: 3,
        dialogIntro: () =>
          `"Juragan, saya Bayu! Boleh ikut masak bareng anak kos lain di teras? Saya bawa resep sambal kampung dari Mama."`,
        optionA: {
          label: 'Ayo masak bareng & sediakan bahan (Rp 20.000)',
          sublabel: 'Biaya Rp 20.000 · Kepuasan +18 · Rating +0,18★ · Reputasi +8',
          cost: 20_000,
          ratingDelta: 0.18,
          satisfactionDelta: 18,
          reputationDelta: 8,
          outcomeText: 'Masak bareng Bayu jadi acara mingguan favorit di kos! Semua anak kos makin akrab.',
        },
        optionB: {
          label: 'Pinjamkan dapur & alat masak saja',
          sublabel: 'Gratis · Kepuasan +8 · Rating +0,08★',
          ratingDelta: 0.08,
          satisfactionDelta: 8,
          reputationDelta: 3,
          outcomeText: 'Bayu masak sendiri dan berbagi sepiring buat Juragan.',
        },
      },
      {
        step: 3,
        title: 'Bayu Ikut Lomba & Bawa Nama Kos',
        waTeaser: 'JURAGAN! Saya lolos final lomba debat antar kampus! Boleh Juragan dukung & pasang banner kos di acara?',
        minDaysStayed: 5,
        dialogIntro: () =>
          `"Juragan, saya Bayu! Alhamdulillah lolos final lomba debat antar kampus. Boleh kos kita jadi sponsor kecil & Juragan datang nonton?"`,
        optionA: {
          label: 'Dukung & pasang banner kos (Rp 40.000)',
          sublabel: 'Biaya Rp 40.000 · +Rp 120.000 hadiah · Rating +0,28★ · Reputasi +12',
          cost: 40_000,
          moneyDelta: 120_000,
          ratingDelta: 0.28,
          satisfactionDelta: 22,
          reputationDelta: 12,
          grantsFlag: 'bayu_champion',
          outcomeText: 'Arc Bayu SELESAI! Banner kos tampil di acara kampus & Bayu jadi duta kos di kampusnya!',
        },
        optionB: {
          label: 'Doakan & bagikan info ke grup kos (gratis)',
          sublabel: 'Gratis · Rating +0,16★ · Reputasi +6',
          ratingDelta: 0.16,
          satisfactionDelta: 12,
          reputationDelta: 6,
          grantsFlag: 'bayu_champion',
          outcomeText: 'Arc Bayu SELESAI! Dia bangga dan rajin merekomendasikan kos ke teman kampusnya.',
        },
      },
    ],
  },

  anggita: {
    id: 'anggita',
    name: 'Anggita',
    roleLabel: 'Karyawati Pindah Tugas',
    trait: 'rapi',
    sensitive: true,
    bandel: false,
    unlockChapter: 3,
    steps: [
      {
        step: 1,
        title: 'Anggita Butuh Kamar Dekat Kantor',
        waTeaser: 'Halo Juragan, saya Anggita, baru pindah tugas ke kantor dekat kos. Boleh tanya kamar yang paling tenang?',
        minDaysStayed: 2,
        dialogIntro: (roomId) =>
          `"Juragan, saya Anggita (Kamar ${roomId}). Saya baru dipindahtugaskan ke kantor dekat sini, butuh kamar yang rapi & tenang buat istirahat."`,
        optionA: {
          label: 'Bantu rapikan kamar & jelaskan area tenang (gratis)',
          sublabel: 'Gratis · Kepuasan +18 · Rating +0,14★ · Reputasi +8',
          ratingDelta: 0.14,
          satisfactionDelta: 18,
          reputationDelta: 8,
          outcomeText: 'Anggita puas dengan kamar rapi & area tenang. Dia langsung betah dan berencana lama tinggal.',
        },
        optionB: {
          label: 'Tawarkan kamar yang tersedia apa adanya',
          sublabel: 'Gratis · Kepuasan +6 · Rating +0,04★',
          ratingDelta: 0.04,
          satisfactionDelta: 6,
          reputationDelta: 2,
          outcomeText: 'Anggita menerima kamar yang ada, walau masih berharap bisa lebih tenang.',
        },
      },
      {
        step: 2,
        title: 'Anggita Lembur & Butuh WiFi Kencang',
        waTeaser: 'Juragan, kantor saya penuh deadline. Bisa pasang WiFi Pro biar meeting online dari kamar lancar?',
        minDaysStayed: 4,
        dialogIntro: () =>
          `"Juragan, maaf nih, minggu ini saya lembur & meeting online tiap malam. Kalau WiFi kos bisa di-upgrade, saya siap bayar iurannya."`,
        optionA: {
          label: 'Pasang WiFi Pro & iuran dibagi (Rp 60.000)',
          sublabel: 'Biaya Rp 60.000 · Kepuasan +20 · Rating +0,18★ · Reputasi +10',
          cost: 60_000,
          ratingDelta: 0.18,
          satisfactionDelta: 20,
          reputationDelta: 10,
          grantsFlag: 'anggita_internet',
          outcomeText: 'Meeting online Anggita lancar! Anak kos lain ikut memuji WiFi kos yang kencang.',
        },
        optionB: {
          label: 'Minta tethering HP & sabar sedikit',
          sublabel: 'Gratis · Kepuasan −6 · Rating −0,04★',
          ratingDelta: -0.04,
          satisfactionDelta: -6,
          reputationDelta: -2,
          outcomeText: 'Anggita agak kecewa karena meeting online tetap tersendat.',
        },
      },
      {
        step: 3,
        title: 'Anggita Resign & Buka Usaha Sendiri',
        waTeaser: 'JURAGAN! Saya Anggita, mau resign & buka katering sehat. Boleh kerja sama dengan Warung kos?',
        minDaysStayed: 6,
        dialogIntro: () =>
          `"Juragan, saya sudah mantap resign dan buka katering sehat. Kalau Warung kos mau jadi mitra pertama, untungnya bisa dibagi!"`,
        optionA: {
          label: 'Jadi mitra katering & sediakan stan Warung (Rp 50.000)',
          sublabel: 'Biaya Rp 50.000 · +Rp 100.000 bonus · Rating +0,26★ · Reputasi +12',
          cost: 50_000,
          moneyDelta: 100_000,
          ratingDelta: 0.26,
          satisfactionDelta: 22,
          reputationDelta: 12,
          grantsFlag: 'anggita_partner',
          outcomeText: 'Arc Anggita SELESAI! Katering sehatnya jadi mitra Warung kos & omset naik permanen.',
        },
        optionB: {
          label: 'Beri selamat & pesan katering tiap Jumat (gratis)',
          sublabel: 'Gratis · Rating +0,16★ · Reputasi +6',
          ratingDelta: 0.16,
          satisfactionDelta: 12,
          reputationDelta: 6,
          grantsFlag: 'anggita_partner',
          outcomeText: 'Arc Anggita SELESAI! Anak kos tiap Jumat dapat makan sehat dari katering Anggita.',
        },
      },
    ],
  },

  fajar: {
    id: 'fajar',
    name: 'Fajar',
    roleLabel: 'Mahasiswa Akhir',
    trait: 'rapi',
    sensitive: true,
    bandel: false,
    unlockChapter: 1,
    steps: [
      {
        step: 1,
        title: 'Fajar Deadline Skripsi & Butuh Kamar Tenang',
        waTeaser: 'Juragan, saya Fajar, mahasiswa akhir yang lagi kejar deadline skripsi. Butuh kamar paling tenang buat nugas.',
        minDaysStayed: 1,
        dialogIntro: (roomId) =>
          `"Juragan, saya Fajar (Kamar ${roomId}). Semester ini harus lulus, tapi kamar sebelah agak ramai. Boleh bantu carikan jam tenang & meja belajar?"`,
        optionA: {
          label: 'Pasang meja belajar & atur jam tenang (Rp 35.000)',
          sublabel: 'Biaya Rp 35.000 · Kepuasan +18 · Rating +0,16★ · Reputasi +8',
          cost: 35_000,
          ratingDelta: 0.16,
          satisfactionDelta: 18,
          reputationDelta: 8,
          outcomeText: 'Fajar akhirnya bisa fokus! Dia janji kasih review bagus begitu lulus (+0.16 Rating).',
        },
        optionB: {
          label: 'Beri tips jam tenang saja (gratis)',
          sublabel: 'Gratis · Kepuasan +6 · Rating +0,05★',
          ratingDelta: 0.05,
          satisfactionDelta: 6,
          reputationDelta: 2,
          outcomeText: 'Fajar mengangguk dan mulai atur jadwal nugasnya sendiri.',
        },
      },
      {
        step: 2,
        title: 'Fajar Nugas Sampai Subuh Butuh Kopi',
        waTeaser: 'Juragan, saya nugas sampai subuh. Boleh titip kopi saset & air panas di teras buat begadang?',
        minDaysStayed: 3,
        dialogIntro: () =>
          `"Juragan, saya Fajar. Revisi bab 4 makin mepet, boleh titip kopi saset & air panas biar kuat sampai subuh?"`,
        optionA: {
          label: 'Bawakan kopi hangat & camilan (Rp 15.000)',
          sublabel: 'Biaya Rp 15.000 · Kepuasan +16 · Rating +0,14★',
          cost: 15_000,
          ratingDelta: 0.14,
          satisfactionDelta: 16,
          reputationDelta: 4,
          outcomeText: 'Fajar terharu dan makin semangat ngerjain skripsinya.',
        },
        optionB: {
          label: 'Pinjamkan dispenser & saset kopi',
          sublabel: 'Gratis · Kepuasan +8 · Rating +0,06★',
          ratingDelta: 0.06,
          satisfactionDelta: 8,
          reputationDelta: 2,
          outcomeText: 'Fajar berterima kasih dan lanjut nugas dengan sisa kopi.',
        },
      },
      {
        step: 3,
        title: 'Fajar Lulus & Traktir Anak Kos',
        waTeaser: 'JURAGAN!! Saya LULUS sidang skripsi! Mau traktir anak kos di teras kos, Juragan wajib datang ya!',
        minDaysStayed: 5,
        dialogIntro: () =>
          `"Juragan! Alhamdulillah saya lulus sidang! Terima kasih kamar & fasilitasnya. Saya mau traktir anak kos di teras, boleh?"`,
        optionA: {
          label: 'Ikut syukuran & bantu siapkan konsumsi (Rp 40.000)',
          sublabel: 'Biaya Rp 40.000 · +Rp 100.000 traktiran · Rating +0,26★ · Reputasi +12',
          cost: 40_000,
          moneyDelta: 100_000,
          ratingDelta: 0.26,
          satisfactionDelta: 22,
          reputationDelta: 12,
          outcomeText: 'Arc Fajar SELESAI! Syukuran lulus jadi acara hangat kos & dia tulis review bintang 5!',
        },
        optionB: {
          label: 'Cukup doakan & terima nasi kotaknya',
          sublabel: 'Gratis · Rating +0,16★ · Reputasi +6',
          ratingDelta: 0.16,
          satisfactionDelta: 12,
          reputationDelta: 6,
          outcomeText: 'Arc Fajar SELESAI! Dia tetap membagikan nasi kotak ke penghuni lain.',
        },
      },
    ],
  },

  lintang: {
    id: 'lintang',
    name: 'Lintang',
    roleLabel: 'Kreator Konten',
    trait: 'ramah',
    sensitive: false,
    bandel: false,
    unlockChapter: 2,
    steps: [
      {
        step: 1,
        title: 'Lintang Butuh Studio Kecil Buat Konten',
        waTeaser: 'Halo Juragan! Saya Lintang, kreator konten. Boleh bikin konten di kamar & teras kos yang estetik?',
        minDaysStayed: 2,
        dialogIntro: (roomId) =>
          `"Juragan, saya Lintang (Kamar ${roomId}). Saya bikin konten tiap hari, boleh tanya area kos yang boleh dipakai & aman buat alat?"`,
        optionA: {
          label: 'Tunjukkan spot estetik & izinkan konten (gratis)',
          sublabel: 'Gratis · Kepuasan +16 · Rating +0,14★ · Reputasi +6',
          ratingDelta: 0.14,
          satisfactionDelta: 16,
          reputationDelta: 6,
          outcomeText: 'Konten Lintang bikin kos makin dikenal tanpa biaya iklan!',
        },
        optionB: {
          label: 'Minta konten hanya di dalam kamar',
          sublabel: 'Gratis · Kepuasan +6 · Rating +0,05★',
          ratingDelta: 0.05,
          satisfactionDelta: 6,
          reputationDelta: 2,
          outcomeText: 'Lintang mengangguk dan tetap menghormati privasi penghuni.',
        },
      },
      {
        step: 2,
        title: 'Lintang Kekurangan Alat Konten',
        waTeaser: 'Juragan, lampu ring light saya rusak. Boleh pinjam lampu teras atau bantu beli yang murah?',
        minDaysStayed: 4,
        dialogIntro: () =>
          `"Juragan, ring light & mic saya rusak. Kalau bisa bantu beli yang sederhana, konten kos bisa makin rapi hasilnya."`,
        optionA: {
          label: 'Bantu beli ring light & mic murah (Rp 55.000)',
          sublabel: 'Biaya Rp 55.000 · +Rp 80.000 promosi kos · Rating +0,20★ · Reputasi +10',
          cost: 55_000,
          moneyDelta: 80_000,
          ratingDelta: 0.2,
          satisfactionDelta: 18,
          reputationDelta: 10,
          outcomeText: 'Hasil konten makin bagus, kos makin viral & rating ikut naik!',
        },
        optionB: {
          label: 'Pinjamkan lampu teras kos',
          sublabel: 'Gratis · Rating +0,08★',
          ratingDelta: 0.08,
          satisfactionDelta: 8,
          reputationDelta: 2,
          outcomeText: 'Lintang tetap berkarya dengan alat seadanya.',
        },
      },
      {
        step: 3,
        title: 'Lintang Ikut Lomba Kreator Kampung',
        waTeaser: 'JURAGAN! Saya ikut lomba kreator kampung & pakai kos sebagai latar! Boleh dukung voting?',
        minDaysStayed: 6,
        dialogIntro: () =>
          `"Juragan, saya ikut lomba kreator kampung. Kos kita mau jadi latar video? Kalau menang, nama kos makin dikenal se-kecamatan!"`,
        optionA: {
          label: 'Dukung lomba & bantu properti video (Rp 45.000)',
          sublabel: 'Biaya Rp 45.000 · +Rp 150.000 hadiah · Rating +0,28★ · Reputasi +14',
          cost: 45_000,
          moneyDelta: 150_000,
          ratingDelta: 0.28,
          satisfactionDelta: 20,
          reputationDelta: 14,
          outcomeText: 'Arc Lintang SELESAI! Video kos menang lomba & nama kos viral se-kecamatan!',
        },
        optionB: {
          label: 'Bagikan video ke grup WA (gratis)',
          sublabel: 'Gratis · Rating +0,18★ · Reputasi +8',
          ratingDelta: 0.18,
          satisfactionDelta: 12,
          reputationDelta: 8,
          outcomeText: 'Arc Lintang SELESAI! Video kos banyak dibagikan warga.',
        },
      },
    ],
  },
};
