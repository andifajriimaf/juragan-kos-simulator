// Redaman suara hujan saat pemain berada di dalam kamar: lapisan hujan &
// drizzle di ambience diturunkan volumenya dan filter bandpass-nya digeser ke
// frekuensi rendah, sehingga terdengar seperti dari balik atap. Bunyi tetesan
// air hujan sesekali (rain drop) juga dibuat lebih lirih, lebih rendah, &
// lebih teredam saat di dalam kamar. Murni angka tanpa DOM/Web Audio; objek
// mix dibagikan supaya tidak ada alokasi baru tiap frame.

export interface RainAmbienceMix {
  /** Volume dasar lapisan hujan utama (sebelum pengali volume ambience). */
  readonly rainGain: number;
  /** Frekuensi filter bandpass lapisan hujan utama (Hz). */
  readonly rainFilterHz: number;
  /** Volume dasar lapisan drizzle tipis. */
  readonly drizzleGain: number;
  /** Frekuensi filter bandpass lapisan drizzle (Hz). */
  readonly drizzleFilterHz: number;
  /** Volume dasar lapisan salju (dipakai saat bukan hujan). */
  readonly snowGain: number;
  /** Frekuensi filter bandpass lapisan salju (Hz). */
  readonly snowFilterHz: number;
}

export interface RainOneShotMix {
  /** Pengali volume bunyi tetes/gemericik air (1 = luar, <1 = dalam kamar). */
  readonly volumeMul: number;
  /** Pengali nada bunyi tetes air (1 = luar, <1 = dalam kamar). */
  readonly toneMul: number;
  /** Frekuensi filter bunyi tetes air (Hz) — lebih rendah = lebih teredam. */
  readonly filterHz: number;
  /** Lama bunyi tetes air (detik) — lebih panjang & lembut saat teredam. */
  readonly decaySec: number;
}

/** Mix hujan di halaman/teras: jernih & terdengar jelas (nilai lama dipertahankan). */
export const RAIN_AMBIENCE_OUTDOOR: RainAmbienceMix = {
  rainGain: 0.165,
  rainFilterHz: 840,
  drizzleGain: 0.062,
  drizzleFilterHz: 2350,
  snowGain: 0.075,
  snowFilterHz: 380,
};

/** Mix hujan di dalam kamar: lebih lirih & filter lebih rendah (teredam dari balik atap). */
export const RAIN_AMBIENCE_INDOOR: RainAmbienceMix = {
  rainGain: 0.072,
  rainFilterHz: 440,
  drizzleGain: 0.022,
  drizzleFilterHz: 1450,
  snowGain: 0.028,
  snowFilterHz: 240,
};

export const RAIN_ONESHOT_OUTDOOR: RainOneShotMix = {
  volumeMul: 1,
  toneMul: 1,
  filterHz: 2400,
  decaySec: 0.055,
};

export const RAIN_ONESHOT_INDOOR: RainOneShotMix = {
  volumeMul: 0.38,
  toneMul: 0.62,
  filterHz: 1150,
  decaySec: 0.075,
};

/** Mix ambience hujan/salju sesuai status indoor (objek dibagikan, tanpa alokasi). */
export function getRainAmbienceMix(indoors: boolean): RainAmbienceMix {
  return indoors ? RAIN_AMBIENCE_INDOOR : RAIN_AMBIENCE_OUTDOOR;
}

/** Mix bunyi tetes/gemericik air hujan sesekali sesuai status indoor. */
export function getRainOneShotMix(indoors: boolean): RainOneShotMix {
  return indoors ? RAIN_ONESHOT_INDOOR : RAIN_ONESHOT_OUTDOOR;
}
