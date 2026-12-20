// Event mingguan (7 kartu, dipilih per 7 hari di main.ts).
// Dipindah dari story.ts supaya teks & angka event bisa diedit tanpa membuka logika cerita.

export interface WeeklyEventDef {
  id:
    | 'kerja_bakti'
    | 'mati_listrik'
    | 'tujuh_belasan'
    | 'banjir_kampung'
    | 'posyandu_donor'
    | 'bazar_umkm'
    | 'pasar_kaget_lahan_kiri';
  title: string;
  speaker: string;
  text: string;
  optionA: {
    label: string;
    sublabel: string;
    cost: number;
    ratingDelta: number;
    reputationDelta: number;
    satisfactionAllDelta: number;
    outcome: string;
  };
  optionB: {
    label: string;
    sublabel: string;
    cost: number;
    ratingDelta: number;
    reputationDelta: number;
    satisfactionAllDelta: number;
    outcome: string;
  };
}

export const WEEKLY_EVENTS: WeeklyEventDef[] = [
  {
    id: 'kerja_bakti',
    title: 'Event Mingguan: Kerja Bakti RT 04!',
    speaker: 'Pak RT Hendra',
    text: '"Pagi Juragan! Minggu ini warga RT 04 kerja bakti bersihkan selokan & jalan depan kos. Ikut turun bareng + sumbang air mineral biar nama kos makin harum?"',
    optionA: {
      label: 'Ikut kerja bakti & sumbang konsumsi (Rp 60.000)',
      sublabel: 'Biaya Rp 60.000 · Rating +0,16★ · Reputasi +14 · Sampah halaman langsung bersih',
      cost: 60_000,
      ratingDelta: 0.16,
      reputationDelta: 14,
      satisfactionAllDelta: 10,
      outcome: 'Warga & Pak RT memuji kepedulianmu! Halaman bersih kinclong dan nama kos makin disegani.',
    },
    optionB: {
      label: 'Izin absen, lagi sibuk urus kos',
      sublabel: 'Gratis · Reputasi −6 · Rating −0,04★',
      cost: 0,
      ratingDelta: -0.04,
      reputationDelta: -6,
      satisfactionAllDelta: -2,
      outcome: 'Beberapa ibu-ibu RT sempat nyindir kosanmu kurang membaur dengan warga.',
    },
  },
  {
    id: 'mati_listrik',
    title: 'Event Mingguan: Mati Listrik Sekampung!',
    speaker: 'Pengumuman PLN RT 04',
    text: 'Gardu listrik kampung mengalami gangguan pemeliharaan sampai malam! Anak kos kepanasan & WiFi ikut padam. Pilih tindakan daruratmu:',
    optionA: {
      label: 'Sewa Genset Portable (Rp 150.000)',
      sublabel: 'Biaya Rp 150.000 · Lampu & WiFi tetap nyala · Kepuasan +14 · Rating +0,14★',
      cost: 150_000,
      ratingDelta: 0.14,
      reputationDelta: 10,
      satisfactionAllDelta: 14,
      outcome: 'Cuma kosanmu yang tetap terang di RT 04! Anak kos kagum & makin betah.',
    },
    optionB: {
      label: 'Bagikan lilin & kipas tangan murah (Rp 25.000)',
      sublabel: 'Biaya Rp 25.000 · Hemat, tapi kepuasan −10 & Rating −0,06★',
      cost: 25_000,
      ratingDelta: -0.06,
      reputationDelta: -2,
      satisfactionAllDelta: -10,
      outcome: 'Anak kos bertahan pakai lilin sampai PLN menyala malam hari. Lumayan hemat, tapi banyak yang kepanasan.',
    },
  },
  {
    id: 'tujuh_belasan',
    title: 'Event Spesial: Lomba & Dekor 17-an RT 04!',
    speaker: 'Panitia 17-an Kampung',
    text: '"Merdeka Juragan! Kampung kita ngadain lomba panjat pinang, balap karung, & hias umbul-umbul 17-an. Kosanmu mau ikut patungan dekor + daftar lomba bareng anak kos?"',
    optionA: {
      label: 'Hias kos merah-putih & ikutan lomba! (Rp 120.000)',
      sublabel: 'Biaya Rp 120.000 · Rating +0,22★ · Reputasi +16 · Kepuasan semua +16',
      cost: 120_000,
      ratingDelta: 0.22,
      reputationDelta: 16,
      satisfactionAllDelta: 16,
      outcome: 'MERDEKA! Tim anak kosmu menang lomba tarik tambang & kos paling meriah se-RT 04!',
    },
    optionB: {
      label: 'Pasang bendera seadanya saja (Gratis)',
      sublabel: 'Gratis · Rating +0,02★ · Netral',
      cost: 0,
      ratingDelta: 0.02,
      reputationDelta: 0,
      satisfactionAllDelta: 0,
      outcome: 'Suasana 17-an tetap terasa dari jalan raya, kas kos aman terkendali.',
    },
  },
  {
    id: 'banjir_kampung',
    title: 'Event Mingguan: Banjir Musim Hujan!',
    speaker: 'Pos Ronda RT 04',
    text: 'Hujan deras tiga hari bikin saluran depan kos meluap! Bisa ikut gotong royong bersihkan saluran + bantu warga yang kebanjiran?',
    optionA: {
      label: 'Gotong royong + bantu sembako warga (Rp 80.000)',
      sublabel: 'Biaya Rp 80.000 · Reputasi +18 · Rating +0,14★ · Halaman kos bersih',
      cost: 80_000,
      ratingDelta: 0.14,
      reputationDelta: 18,
      satisfactionAllDelta: 8,
      outcome: 'Warga RT 04 menyebut namamu di depan kelurahan! Kos jadi panutan gotong royong.',
    },
    optionB: {
      label: 'Bersihkan saluran halaman sendiri saja (Rp 25.000)',
      sublabel: 'Biaya Rp 25.000 · Reputasi +4 · Rating +0,04★',
      cost: 25_000,
      ratingDelta: 0.04,
      reputationDelta: 4,
      satisfactionAllDelta: 2,
      outcome: 'Halaman kos aman, tapi beberapa warga sempat berharap bantuanmu.',
    },
  },
  {
    id: 'posyandu_donor',
    title: 'Event Mingguan: Posyandu & Donor Darah!',
    speaker: 'Kader Posyandu',
    text: '"Juragan, minggu ini Posyandu RT 04 juga buka donor darah & cek kesehatan gratis. Kosanmu mau ikut jadi relawan?"',
    optionA: {
      label: 'Jadi relawan & sumbang konsumsi (Rp 70.000)',
      sublabel: 'Biaya Rp 70.000 · Reputasi +16 · Rating +0,15★ · Kepuasan semua +12',
      cost: 70_000,
      ratingDelta: 0.15,
      reputationDelta: 16,
      satisfactionAllDelta: 12,
      outcome: 'Anak kos & warga ikut donor. Nama kos baik di mata kader, Pak RT sampai bangga.',
    },
    optionB: {
      label: 'Sumbang air mineral saja',
      sublabel: 'Gratis · Reputasi +4 · Rating +0,04★',
      cost: 0,
      ratingDelta: 0.04,
      reputationDelta: 4,
      satisfactionAllDelta: 2,
      outcome: 'Bantuan kecil tetap dihargai warga.',
    },
  },
  {
    id: 'bazar_umkm',
    title: 'Event Mingguan: Bazar UMKM Kampung!',
    speaker: 'Bu Dewi',
    text: '"Juragan! Bazar UMKM minggu ini ada di lapangan RT 04. Warung Pecel kita bisa ikut jualan di stan, atau lakukan promo untuk warga?"',
    optionA: {
      label: 'Ikut stan bazar & sediakan promo (Rp 90.000)',
      sublabel: 'Biaya Rp 90.000 · Reputasi +15 · Rating +0,18★ · Omset +Rp 180.000',
      cost: 90_000,
      ratingDelta: 0.18,
      reputationDelta: 15,
      satisfactionAllDelta: 10,
      outcome: 'Stan bazar Warung Pecel paling ramai dikunjungi! Omset dan nama kos makin naik.',
    },
    optionB: {
      label: 'Layani seperti biasa, tanpa bazar',
      sublabel: 'Gratis · Rating +0,02★ · Rehat sebentar',
      cost: 0,
      ratingDelta: 0.02,
      reputationDelta: 0,
      satisfactionAllDelta: -2,
      outcome: 'Kamu fokus istirahat. Warga sedikit kecewa karena Warung tidak ikut meramaikan bazar.',
    },
  },
  {
    id: 'pasar_kaget_lahan_kiri',
    title: 'Event Mingguan: Pasar Kaget Lahan Kiri!',
    speaker: 'Pak RT Hendra',
    text: '"Pagi Juragan! Warga RT 04 & Bu Dewi usul gelar Pasar Kaget Akhir Pekan di Lahan Kiri sebelah kos. Mau bantu sponsori tenda & listrik pasar biar makin ramai?"',
    optionA: {
      label: 'Sponsori tenda & listrik pasar (Rp 110.000)',
      sublabel: 'Biaya Rp 110.000 · Rating +0,20★ · Reputasi +16 · Kepuasan semua +12',
      cost: 110_000,
      ratingDelta: 0.2,
      reputationDelta: 16,
      satisfactionAllDelta: 12,
      outcome: 'Pasar Kaget di Lahan Kiri sukses besar! Warga memuji kosanmu yang ramah lingkungan sekitar, Juragan Somad sampai melongo.',
    },
    optionB: {
      label: 'Izinkan pakai Lahan Kiri tanpa sponsor dekor',
      sublabel: 'Gratis · Rating +0,05★ · Reputasi +5 · Kepuasan semua +3',
      cost: 0,
      ratingDelta: 0.05,
      reputationDelta: 5,
      satisfactionAllDelta: 3,
      outcome: 'Warga tetap berterima kasih boleh memakai Lahan Kiri untuk lapak akhir pekan.',
    },
  },
];
