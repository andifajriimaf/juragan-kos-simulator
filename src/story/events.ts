import type { GameState } from '../types.ts';
// Event mingguan (7 kartu, dipilih per 7 hari di main.ts) & Festival 4 Musim RT 04 (ala Harvest Moon).
// Dipindah dari story.ts supaya teks & angka event bisa diedit tanpa membuka logika cerita.

import { DAYS_PER_SEASON, getSeasonForDay, type SeasonId } from '../game/core/seasons.ts';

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
    title: 'Event Mingguan: Pasar Kaget di Kebun!',
    speaker: 'Pak RT Hendra',
    text: '"Pagi Juragan! Warga RT 04 & Bu Dewi usul gelar Pasar Kaget Akhir Pekan di kebun belakang kos. Mau bantu sponsori tenda & listrik pasar biar makin ramai?"',
    optionA: {
      label: 'Sponsori tenda & listrik pasar (Rp 110.000)',
      sublabel: 'Biaya Rp 110.000 · Rating +0,20★ · Reputasi +16 · Kepuasan semua +12',
      cost: 110_000,
      ratingDelta: 0.2,
      reputationDelta: 16,
      satisfactionAllDelta: 12,
      outcome: 'Pasar Kaget di kebun belakang kos sukses besar! Warga berterima kasih karena kamu ikut membantu.',
    },
    optionB: {
      label: 'Izinkan pakai kebun belakang kos tanpa sponsor dekor',
      sublabel: 'Gratis · Rating +0,05★ · Reputasi +5 · Kepuasan semua +3',
      cost: 0,
      ratingDelta: 0.05,
      reputationDelta: 5,
      satisfactionAllDelta: 3,
      outcome: 'Warga tetap berterima kasih boleh memakai kebun belakang kos untuk lapak akhir pekan.',
    },
  },
];

// ============================================================================
// FESTIVAL 4 MUSIM RT 04 (ALA HARVEST MOON — TIAP HARI KE-7 DALAM MUSIM)
// ============================================================================

export type SeasonalFestivalId =
  | 'festival_semi'
  | 'festival_panas'
  | 'festival_gugur'
  | 'festival_salju';

export interface SeasonalFestivalDef {
  id: SeasonalFestivalId;
  season: SeasonId;
  dayInSeason: number;
  title: string;
  speaker: string;
  tomorrowHint: string;
  text: string;
  optionA: WeeklyEventDef['optionA'];
  optionB: WeeklyEventDef['optionB'];
}

export const SEASONAL_FESTIVAL_DAY = 7;

export const SEASONAL_FESTIVALS: Record<SeasonId, SeasonalFestivalDef> = {
  spring: {
    id: 'festival_semi',
    season: 'spring',
    dayInSeason: SEASONAL_FESTIVAL_DAY,
    title: '🌱 Festival Pancaroba ke Kemarau: Tanam & Gotong Royong RT 04',
    speaker: 'Pak RT Hendra',
    tomorrowHint: 'Besok 🌱 Festival Pancaroba ke Kemarau RT 04! Warga & Pak RT Hendra mau gotong royong tanam bunga & bibit di kebun belakang kos.',
    text: '"Selamat pagi Juragan! Hari ke-7 Pancaroba ke Kemarau waktunya Festival Tanam RT 04! Warga & anak kos mau menanam bunga teras dan bibit sayur bareng di kebun belakang kos. Kosanmu ikut patungan bibit & snack pagi?"',
    optionA: {
      label: 'Patungan bibit bunga & snack pagi (Rp 80.000)',
      sublabel: 'Biaya Rp 80.000 · Rating +0,20★ · Reputasi +16 · Kepuasan +14 · Halaman bersih',
      cost: 80_000,
      ratingDelta: 0.2,
      reputationDelta: 16,
      satisfactionAllDelta: 14,
      outcome: '🌱 Festival Pancaroba ke Kemarau berlangsung hangat! Bunga bermekaran di sepanjang trotoar dan halaman kos langsung kinclong.',
    },
    optionB: {
      label: 'Ikut bantu tanam dengan tenaga saja (Gratis)',
      sublabel: 'Gratis · Rating +0,07★ · Reputasi +7 · Kepuasan +5',
      cost: 0,
      ratingDelta: 0.07,
      reputationDelta: 7,
      satisfactionAllDelta: 5,
      outcome: 'Pak RT Hendra dan warga senang melihatmu ikut turun tangan menanam bersama.',
    },
  },
  summer: {
    id: 'festival_panas',
    season: 'summer',
    dayInSeason: SEASONAL_FESTIVAL_DAY,
    title: '☀️ Festival Musim Kemarau: Lomba 17-an & Pasar Malam',
    speaker: 'Panitia 17-an Kampung',
    tomorrowHint: 'Besok ☀️ Festival Musim Kemarau RT 04! Ada lomba 17-an, balap karung, & pasar malam kuliner bareng Bu Dewi.',
    text: '"Merdeka Juragan! Puncak Musim Kemarau tiba — sore ini RT 04 gelar lomba 17-an & pasar malam kuliner bareng Warung Bu Dewi! Ikut sponsori hadiah lomba & pasang lampu hias di depan kos?"',
    optionA: {
      label: 'Sponsori hadiah lomba & lampu hias (Rp 120.000)',
      sublabel: 'Biaya Rp 120.000 · Rating +0,24★ · Reputasi +18 · Kepuasan semua +16',
      cost: 120_000,
      ratingDelta: 0.24,
      reputationDelta: 18,
      satisfactionAllDelta: 16,
      outcome: '☀️ Sorak sorai menggema se-RT 04! Tim anak kosmu menang tarik tambang dan kosanmu jadi pusat keceriaan pasar malam!',
    },
    optionB: {
      label: 'Pasang bendera & ramaikan sebagai penonton (Gratis)',
      sublabel: 'Gratis · Rating +0,06★ · Reputasi +5 · Kepuasan +4',
      cost: 0,
      ratingDelta: 0.06,
      reputationDelta: 5,
      satisfactionAllDelta: 4,
      outcome: 'Suasana musim kemarau tetap seru dan meriah bersama anak kos di pinggir lapangan.',
    },
  },
  autumn: {
    id: 'festival_gugur',
    season: 'autumn',
    dayInSeason: SEASONAL_FESTIVAL_DAY,
    title: '🍃 Festival Pancaroba ke Hujan: Syukuran Panen di Kebun',
    speaker: 'Bu Dewi',
    tomorrowHint: 'Besok 🍂 Syukuran Panen Pancaroba ke Hujan di kebun belakang kos! Bu Dewi & anak kos bakal masak besar bareng warga.',
    text: '"Juragan! Angin Pancaroba ke Hujan lagi sejuk banget nih! Warga RT 04 & anak kos ngajak bikin Syukuran Panen di kebun belakang kos — bakar ikan, tumis sayur kebun, & makan lesehan bareng. Ikut sumbang bumbu & tikar?"',
    optionA: {
      label: 'Sumbang bumbu, lauk & tikar lesehan (Rp 95.000)',
      sublabel: 'Biaya Rp 95.000 · Rating +0,22★ · Reputasi +17 · Kepuasan semua +16',
      cost: 95_000,
      ratingDelta: 0.22,
      reputationDelta: 17,
      satisfactionAllDelta: 16,
      outcome: '🍂 Aroma tumis kangkung & ikan bakar memenuhi kebun belakang kos! Semua anak kos bilang malam ini seperti keluarga besar.',
    },
    optionB: {
      label: 'Pinjamkan meja & bantu siapkan tempat (Gratis)',
      sublabel: 'Gratis · Rating +0,08★ · Reputasi +6 · Kepuasan +6',
      cost: 0,
      ratingDelta: 0.08,
      reputationDelta: 6,
      satisfactionAllDelta: 6,
      outcome: 'Syukuran Panen berjalan hangat dan akrab meski digelar secara sederhana.',
    },
  },
  winter: {
    id: 'festival_salju',
    season: 'winter',
    dayInSeason: SEASONAL_FESTIVAL_DAY,
    title: '🌧️ Festival Musim Hujan: Malam Wedang Hangat & Gotong Royong',
    speaker: 'Pak RT Hendra',
    tomorrowHint: 'Besok 🌧️ Malam Wedang Hangat & Gotong Royong Musim Hujan! Siapkan suasana cozy di teras kos.',
    text: '"Brrr, hujan deras mengguyur RT 04 malam ini, Juragan! Warga, Bu Dewi, Kang Ujang, & anak kos mau ngumpul di teras kos minum wedang jahe hangat & gotong royong saat hujan. Mau sediakan wedang & kue hangat?"',
    optionA: {
      label: 'Sediakan wedang jahe, kue hangat & kado kecil (Rp 100.000)',
      sublabel: 'Biaya Rp 100.000 · Rating +0,24★ · Reputasi +18 · Kepuasan semua +18',
      cost: 100_000,
      ratingDelta: 0.24,
      reputationDelta: 18,
      satisfactionAllDelta: 18,
      outcome: '🌧️ Malam hujan terasa super hangat di teras kos! Tawa anak kos & warga jadi kenangan terindah tahun ini.',
    },
    optionB: {
      label: 'Buka teras buat ngumpul bawa bekal sendiri (Gratis)',
      sublabel: 'Gratis · Rating +0,08★ · Reputasi +6 · Kepuasan +6',
      cost: 0,
      ratingDelta: 0.08,
      reputationDelta: 6,
      satisfactionAllDelta: 6,
      outcome: 'Anak kos tetap antusias berkumpul sederhana sambil menikmati suasana hujan dari teras.',
    },
  },
};

/** Kembalikan festival musiman jika hari ini tepat hari festival (hari ke-7 tiap musim). */
export function getSeasonalFestivalForDay(day: number): {
  festival: SeasonalFestivalDef;
  seasonCycleKey: string;
} | null {
  const safeDay = Math.max(1, Math.floor(Number.isFinite(day) ? day : 1));
  const meta = getSeasonForDay(safeDay);
  if (meta.dayInSeason !== SEASONAL_FESTIVAL_DAY) return null;
  const cycle = Math.floor((safeDay - 1) / DAYS_PER_SEASON);
  return {
    festival: SEASONAL_FESTIVALS[meta.id],
    seasonCycleKey: `${meta.id}_${cycle}`,
  };
}

/** Kembalikan festival musiman yang akan berlangsung besok (untuk pengingat H-1 ala Harvest Moon). */
export function getUpcomingFestivalTomorrow(day: number): SeasonalFestivalDef | null {
  const tomorrow = getSeasonalFestivalForDay(day + 1);
  return tomorrow ? tomorrow.festival : null;
}

/** Pilih event mingguan sesuai musim (hindari Banjir Musim Hujan saat kemarau). */
export function pickWeeklyEventForDay(day: number): WeeklyEventDef {
  const meta = getSeasonForDay(day);
  const pool =
    meta.id === 'summer'
      ? WEEKLY_EVENTS.filter((e) => e.id !== 'banjir_kampung')
      : WEEKLY_EVENTS;
  const idx = Math.max(0, Math.floor(day / 7 - 1)) % pool.length;
  return pool[idx];
}

/** Contextual rotation with a three-event cooldown, including compatibility with old saves. */
export function pickWeeklyEventForState(state: GameState): WeeklyEventDef {
  const recent = state.story?.recentWeeklyEvents ?? [];
  const eligible = WEEKLY_EVENTS.filter(e => getSeasonForDay(state.day).id !== 'summer' || state.weather === 'rain' || e.id !== 'banjir_kampung');
  const fresh = eligible.filter(e => !recent.slice(-3).includes(e.id));
  const pool = fresh.length ? fresh : eligible;
  const preference = state.weather === 'rain' ? 'banjir_kampung' :
    (state.reputation ?? 60) >= 80 ? 'posyandu_donor' :
    state.rooms.some(r => r.tenant) ? null : 'bazar_umkm';
  const preferred = pool.find(e => e.id === preference);
  return preferred ?? pool[Math.floor(state.day / 7) % pool.length];
}
