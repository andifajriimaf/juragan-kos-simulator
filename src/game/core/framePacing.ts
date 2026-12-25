// Pembatas FPS mobile berbasis kelipatan vsync (periode refresh layar): frame hanya digambar
// setelah lewat N periode refresh penuh, sehingga ritme tetap rata di layar 60/90/120 Hz
// dan tidak ada beat stutter saat frame meleset. Murni, tanpa DOM/Three.js, aman diuji.

/** Periode refresh layar bawaan (60 Hz) sebelum terukur dari callback rAF. */
export const DEFAULT_DISPLAY_PERIOD_MS = 16.67;
export const MIN_DISPLAY_PERIOD_MS = 4;
export const MAX_DISPLAY_PERIOD_MS = 100;
/** Toleransi jitter timestamp rAF (ms) supaya frame pas-vsync tidak ikut terlewat. */
export const FRAME_PACING_TOLERANCE_MS = 2.5;
/** Jumlah delta pendek berturut-turut sebelum periode refresh layar diperbarui. */
const PERIOD_CONFIRM_SAMPLES = 3;

export interface DisplayPeriodTracker {
  /** Perkiraan periode refresh layar (ms); hanya turun bila layar lebih cepat dari perkiraan. */
  periodMs: number;
  /** Berapa kali delta rAF berturut-turut lebih pendek dari periode saat ini. */
  shortStreak: number;
}

export function createDisplayPeriodTracker(): DisplayPeriodTracker {
  return { periodMs: DEFAULT_DISPLAY_PERIOD_MS, shortStreak: 0 };
}

/**
 * Perbarui perkiraan periode refresh dari jarak antar-callback rAF.
 * Frame yang lambat (delta besar) tidak menaikkan periode — hanya layar yang lebih cepat
 * (90/120 Hz) yang menurunkannya, dan itu pun harus terkonfirmasi beberapa sampel.
 */
export function trackDisplayPeriod(tracker: DisplayPeriodTracker, rafDeltaMs: number): void {
  if (!(rafDeltaMs >= 2) || rafDeltaMs > MAX_DISPLAY_PERIOD_MS) {
    tracker.shortStreak = 0;
    return;
  }
  if (rafDeltaMs < tracker.periodMs - 1.5) {
    tracker.shortStreak += 1;
    if (tracker.shortStreak >= PERIOD_CONFIRM_SAMPLES) {
      tracker.periodMs = Math.max(MIN_DISPLAY_PERIOD_MS, rafDeltaMs);
      tracker.shortStreak = 0;
    }
  } else {
    tracker.shortStreak = 0;
  }
}

/** Berapa periode refresh yang harus dilewati agar FPS tidak melewati target `minFrameMs`. */
export function frameCadencePeriods(minFrameMs: number, displayPeriodMs: number): number {
  const period = Math.min(MAX_DISPLAY_PERIOD_MS, Math.max(MIN_DISPLAY_PERIOD_MS, displayPeriodMs));
  return Math.max(1, Math.ceil((minFrameMs - FRAME_PACING_TOLERANCE_MS) / period));
}

/** True bila sudah waktunya menggambar frame berikutnya (kelipatan vsync penuh). */
export function isFrameDue(
  nowMs: number,
  lastRenderMs: number,
  minFrameMs: number,
  displayPeriodMs: number
): boolean {
  const period = Math.min(MAX_DISPLAY_PERIOD_MS, Math.max(MIN_DISPLAY_PERIOD_MS, displayPeriodMs));
  const cadence = frameCadencePeriods(minFrameMs, period);
  return nowMs - lastRenderMs >= cadence * period - FRAME_PACING_TOLERANCE_MS;
}
