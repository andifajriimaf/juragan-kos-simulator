// E-37: Audit kebocoran memori untuk sesi soak 30–60 menit.
// Murni: menganalisis deret sampel (heap, geometri, tekstur, fps) yang dikumpulkan
// `scripts/phase2-benchmark.mjs --benchmark --soak-minutes=30..60` — tanpa DOM/Three.js.

export interface SoakSample {
  /** Waktu sejak awal soak (menit). */
  elapsedMin: number;
  /** Heap JS terpakai (MB) setelah GC. */
  heapMb: number;
  /** Jumlah geometri GPU aktif (`renderer.info.memory.geometries`). */
  geometries: number;
  /** Jumlah tekstur GPU aktif (`renderer.info.memory.textures`). */
  textures: number;
  /** FPS rata-rata jendela sampel (opsional). */
  fps?: number;
}

/** Durasi minimal soak agar kesimpulan kebocoran meyakinkan. */
export const SOAK_MIN_MINUTES = 30;
/** Durasi soak yang disarankan untuk rilis. */
export const SOAK_RECOMMENDED_MINUTES = 60;
/** Jumlah sampel minimal untuk menghitung tren. */
export const SOAK_MIN_SAMPLES = 4;
/** Kemiringan heap (MB/menit) yang dianggap mencurigakan. */
export const SOAK_HEAP_SLOPE_WARN_MB_PER_MIN = 0.35;
/** Pertumbuhan heap total (MB) minimal untuk memicu peringatan. */
export const SOAK_HEAP_GROWTH_WARN_MB = 8;
/** Pertumbuhan rata-rata geometri/tekstur GPU yang dianggap bocor. */
export const SOAK_GPU_GROWTH_WARN = 6;

export interface SoakVerdict {
  sampleCount: number;
  durationMin: number;
  heapStartMb: number;
  heapEndMb: number;
  heapGrowthMb: number;
  heapPeakMb: number;
  heapSlopeMbPerMin: number;
  geometryDelta: number;
  textureDelta: number;
  fpsAvg: number | null;
  fpsMin: number | null;
  /** True bila ada indikasi kebocoran (heap naik tajam atau resource GPU bertambah). */
  leaked: boolean;
  /** True bila durasi belum mencapai 30 menit / sampel belum cukup. */
  shortDuration: boolean;
  issues: string[];
  summary: string;
  advice: string;
  key: string;
}

function isFiniteNumber(value: number): boolean {
  return typeof value === 'number' && Number.isFinite(value);
}

function average(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < values.length; i++) total += values[i];
  return total / values.length;
}

function meanOfEdges(values: readonly number[], fromEnd: boolean, count: number): number {
  const n = values.length;
  const size = Math.min(count, n);
  if (size <= 0) return 0;
  const slice: number[] = [];
  for (let i = 0; i < size; i++) slice.push(values[fromEnd ? n - 1 - i : i]);
  return average(slice);
}

/** Kemiringan garis regresi linear (least squares) heap terhadap waktu. */
function heapSlope(samples: readonly SoakSample[]): number {
  const n = samples.length;
  if (n < 2) return 0;
  let sumX = 0;
  let sumY = 0;
  for (const s of samples) {
    sumX += s.elapsedMin;
    sumY += s.heapMb;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let numerator = 0;
  let denominator = 0;
  for (const s of samples) {
    const dx = s.elapsedMin - meanX;
    numerator += dx * (s.heapMb - meanY);
    denominator += dx * dx;
  }
  if (denominator <= 0) return 0;
  return numerator / denominator;
}

/**
 * Analisis sampel soak: hitung tren heap, pertumbuhan resource GPU, & FPS,
 * lalu tentukan apakah ada dugaan kebocoran memori.
 */
export function analyzeSoakSamples(samples: readonly SoakSample[]): SoakVerdict {
  const valid = samples
    .filter(
      (s) =>
        isFiniteNumber(s.elapsedMin) &&
        isFiniteNumber(s.heapMb) &&
        isFiniteNumber(s.geometries) &&
        isFiniteNumber(s.textures) &&
        s.elapsedMin >= 0 &&
        s.heapMb >= 0
    )
    .slice()
    .sort((a, b) => a.elapsedMin - b.elapsedMin);

  const n = valid.length;
  if (n === 0) {
    return {
      sampleCount: 0,
      durationMin: 0,
      heapStartMb: 0,
      heapEndMb: 0,
      heapGrowthMb: 0,
      heapPeakMb: 0,
      heapSlopeMbPerMin: 0,
      geometryDelta: 0,
      textureDelta: 0,
      fpsAvg: null,
      fpsMin: null,
      leaked: false,
      shortDuration: true,
      issues: [],
      summary: '🧠 Belum ada sampel soak.',
      advice: 'Jalankan benchmark dengan --soak-minutes=30..60 untuk mengumpulkan sampel.',
      key: 'soak:0',
    };
  }

  const durationMin = valid[n - 1].elapsedMin - valid[0].elapsedMin;
  const heaps = valid.map((s) => s.heapMb);
  const heapStartMb = meanOfEdges(heaps, false, 2);
  const heapEndMb = meanOfEdges(heaps, true, 2);
  const heapGrowthMb = heapEndMb - heapStartMb;
  let heapPeakMb = 0;
  for (const h of heaps) if (h > heapPeakMb) heapPeakMb = h;
  const slope = n >= 2 ? heapSlope(valid) : 0;

  const half = Math.max(1, Math.floor(n / 2));
  const geos = valid.map((s) => s.geometries);
  const texs = valid.map((s) => s.textures);
  const geometryDelta = Math.round(average(geos.slice(n - half)) - average(geos.slice(0, half)));
  const textureDelta = Math.round(average(texs.slice(n - half)) - average(texs.slice(0, half)));

  const fpsValues = valid
    .map((s) => s.fps)
    .filter((f): f is number => typeof f === 'number' && Number.isFinite(f) && f > 0);
  const fpsAvg = fpsValues.length > 0 ? average(fpsValues) : null;
  let fpsMin: number | null = null;
  if (fpsValues.length > 0) {
    fpsMin = fpsValues[0];
    for (const f of fpsValues) if (f < fpsMin) fpsMin = f;
  }

  const shortDuration = durationMin < SOAK_MIN_MINUTES || n < SOAK_MIN_SAMPLES;
  const issues: string[] = [];
  if (!shortDuration) {
    if (slope > SOAK_HEAP_SLOPE_WARN_MB_PER_MIN && heapGrowthMb > SOAK_HEAP_GROWTH_WARN_MB) {
      issues.push(
        `Heap naik ${heapGrowthMb.toFixed(1)} MB selama ${durationMin.toFixed(0)} mnt (~${slope.toFixed(2)} MB/mnt) — dugaan kebocoran objek/listener.`
      );
    }
    if (geometryDelta > SOAK_GPU_GROWTH_WARN) {
      issues.push(`Geometri GPU bertambah ${geometryDelta} — cek jalur dispose() geometri.`);
    }
    if (textureDelta > SOAK_GPU_GROWTH_WARN) {
      issues.push(`Tekstur GPU bertambah ${textureDelta} — cek jalur dispose() tekstur.`);
    }
  }
  const leaked = issues.length > 0;

  let advice: string;
  if (leaked) {
    advice = 'Ada indikasi kebocoran — periksa dispose geometri/tekstur, listener, & timer yang tidak dilepas, lalu ulangi soak.';
  } else if (shortDuration) {
    advice = `Durasi soak ${durationMin.toFixed(1)} mnt (${n} sampel) — jalankan --soak-minutes=30..60 untuk uji kebocoran penuh.`;
  } else {
    advice = `Tidak ada indikasi kebocoran selama ${durationMin.toFixed(0)} mnt — heap & resource GPU stabil.`;
  }

  const fpsPart = fpsAvg !== null ? ` · FPS ${fpsAvg.toFixed(1)}${fpsMin !== null ? ` (min ${fpsMin.toFixed(1)})` : ''}` : '';
  const summary =
    `🧠 Soak ${durationMin.toFixed(1)} mnt · heap ${heapStartMb.toFixed(1)} → ${heapEndMb.toFixed(1)} MB` +
    ` (${heapGrowthMb >= 0 ? '+' : ''}${heapGrowthMb.toFixed(1)} MB · ${slope.toFixed(2)} MB/mnt)` +
    ` · geo ${geometryDelta >= 0 ? '+' : ''}${geometryDelta} · tex ${textureDelta >= 0 ? '+' : ''}${textureDelta}${fpsPart}`;

  return {
    sampleCount: n,
    durationMin,
    heapStartMb,
    heapEndMb,
    heapGrowthMb,
    heapPeakMb,
    heapSlopeMbPerMin: slope,
    geometryDelta,
    textureDelta,
    fpsAvg,
    fpsMin,
    leaked,
    shortDuration,
    issues,
    summary,
    advice,
    key: `soak:${n}:${durationMin.toFixed(1)}:${heapGrowthMb.toFixed(1)}:${geometryDelta}:${textureDelta}:${leaked ? 1 : 0}`,
  };
}
