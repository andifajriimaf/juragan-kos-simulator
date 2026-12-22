// E-38: Analisis stabilitas FPS untuk benchmark perangkat (termasuk Android fisik).
// Murni: menerima deret waktu antar-frame (ms) yang direkam benchmark/perangkat,
// lalu menghitung FPS rata-rata, 1% low, p95/p99, jank, & vonis kestabilan.

export const FPS_MIN_SAMPLES = 30;
export const FPS_JANK_FACTOR = 1.5;
/** 1% low dianggap halus bila >= 70% target FPS. */
export const FPS_LOW1_SMOOTH_RATIO = 0.7;
/** 1% low dianggap masih cukup bila >= 45% target FPS. */
export const FPS_LOW1_ACCEPTABLE_RATIO = 0.45;
/** Persentase frame jank yang masih dapat diterima. */
export const FPS_JANK_PCT_WARN = 5;
/** Persentase frame jank yang dianggap berat. */
export const FPS_JANK_PCT_HEAVY = 12;
/** Target FPS bawaan untuk perangkat mobile. */
export const FPS_DEFAULT_TARGET = 30;

export type FpsVerdictId = 'halus' | 'cukup' | 'berat';

export interface FpsStabilityReport {
  frames: number;
  durationSec: number;
  targetFps: number;
  avgFps: number;
  /** Rata-rata FPS dari 1% frame terburuk. */
  low1Fps: number;
  p95FrameMs: number;
  p99FrameMs: number;
  worstFrameMs: number;
  /** Jumlah frame yang lebih lambat dari 1.5× budget frame target. */
  jankFrames: number;
  jankPct: number;
  verdict: FpsVerdictId;
  issues: string[];
  summary: string;
  advice: string;
  key: string;
}

function isFiniteNumber(value: number): boolean {
  return typeof value === 'number' && Number.isFinite(value);
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const rank = Math.ceil(p * sorted.length);
  const idx = Math.max(0, Math.min(sorted.length - 1, rank - 1));
  return sorted[idx];
}

function average(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < values.length; i++) total += values[i];
  return total / values.length;
}

/**
 * Analisis stabilitas FPS dari delta antar-frame (ms).
 * Frame di atas 10 detik (tab tersembunyi / jeda aplikasi) diabaikan agar tidak
 * merusak rata-rata; 1% low dihitung dari rata-rata frame terburuk.
 */
export function analyzeFrameTimes(
  frameDeltasMs: readonly number[],
  options?: { targetFps?: number }
): FpsStabilityReport {
  const rawTarget = options?.targetFps;
  const targetFps =
    typeof rawTarget === 'number' && Number.isFinite(rawTarget) && rawTarget > 0
      ? rawTarget
      : FPS_DEFAULT_TARGET;
  const deltas = frameDeltasMs.filter((d) => isFiniteNumber(d) && d > 0 && d <= 10_000);

  if (deltas.length === 0) {
    return {
      frames: 0,
      durationSec: 0,
      targetFps,
      avgFps: 0,
      low1Fps: 0,
      p95FrameMs: 0,
      p99FrameMs: 0,
      worstFrameMs: 0,
      jankFrames: 0,
      jankPct: 0,
      verdict: 'cukup',
      issues: [],
      summary: '🎮 Belum ada sampel frame.',
      advice: 'Rekam delta frame saat benchmark untuk menghitung stabilitas FPS.',
      key: `fps:0:${targetFps}`,
    };
  }

  const n = deltas.length;
  let totalMs = 0;
  let worstFrameMs = 0;
  for (const d of deltas) {
    totalMs += d;
    if (d > worstFrameMs) worstFrameMs = d;
  }
  const durationSec = totalMs / 1000;
  const avgFps = durationSec > 0 ? n / durationSec : 0;

  const sorted = deltas.slice().sort((a, b) => a - b);
  const p95FrameMs = percentile(sorted, 0.95);
  const p99FrameMs = percentile(sorted, 0.99);
  const worstCount = Math.max(1, Math.ceil(n * 0.01));
  let worstSum = 0;
  for (let i = 0; i < worstCount; i++) worstSum += sorted[n - 1 - i];
  const worstAvgMs = worstSum / worstCount;
  const low1Fps = worstAvgMs > 0 ? 1000 / worstAvgMs : 0;

  const budgetMs = 1000 / targetFps;
  const jankThresholdMs = budgetMs * FPS_JANK_FACTOR;
  let jankFrames = 0;
  for (const d of deltas) if (d > jankThresholdMs) jankFrames++;
  const jankPct = (jankFrames / n) * 100;

  const issues: string[] = [];
  if (n < FPS_MIN_SAMPLES) {
    issues.push(`Sampel frame sedikit (${n}) — rekam minimal ${FPS_MIN_SAMPLES} frame untuk vonis stabil.`);
  }
  if (avgFps < targetFps * FPS_LOW1_ACCEPTABLE_RATIO) {
    issues.push(`FPS rata-rata ${avgFps.toFixed(1)} jauh di bawah target ${targetFps} — perangkat kewalahan.`);
  }
  if (jankPct > FPS_JANK_PCT_HEAVY) {
    issues.push(`Frame jank ${jankPct.toFixed(1)}% (> ${FPS_JANK_PCT_HEAVY}%) — banyak frame tersendat.`);
  }

  let verdict: FpsVerdictId;
  if (
    avgFps < targetFps * 0.6 ||
    jankPct > FPS_JANK_PCT_HEAVY ||
    low1Fps < targetFps * 0.35
  ) {
    verdict = 'berat';
  } else if (
    avgFps < targetFps * 0.85 ||
    jankPct > FPS_JANK_PCT_WARN ||
    low1Fps < targetFps * FPS_LOW1_SMOOTH_RATIO
  ) {
    verdict = 'cukup';
  } else {
    verdict = 'halus';
  }

  let advice: string;
  if (verdict === 'halus') {
    advice = `Stabil — pertahankan preset grafis & batas FPS saat ini (${targetFps} FPS).`;
  } else if (verdict === 'cukup') {
    advice = 'Masih cukup — coba preset grafis lebih ringan atau batas 30 FPS bila terasa panas.';
  } else {
    advice = 'Perangkat kewalahan — pakai preset Hemat/batas 30 FPS, tutup aplikasi lain, & uji ulang.';
  }

  const verdictEmoji = verdict === 'halus' ? '✅' : verdict === 'cukup' ? '⚠️' : '⛔';
  const summary =
    `🎮 ${n} frame (${durationSec.toFixed(1)} dtk) · ${avgFps.toFixed(1)} FPS rata-rata · ` +
    `1% low ${low1Fps.toFixed(1)} · p95 ${p95FrameMs.toFixed(0)} ms · jank ${jankPct.toFixed(1)}% · ` +
    `target ${targetFps} FPS → ${verdictEmoji} ${verdict}`;

  return {
    frames: n,
    durationSec,
    targetFps,
    avgFps,
    low1Fps,
    p95FrameMs,
    p99FrameMs,
    worstFrameMs,
    jankFrames,
    jankPct,
    verdict,
    issues,
    summary,
    advice,
    key: `fps:${n}:${avgFps.toFixed(1)}:${low1Fps.toFixed(1)}:${jankPct.toFixed(1)}:${verdict}`,
  };
}
