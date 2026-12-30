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
const SLOWER_PERIOD_CONFIRM_SAMPLES = 12;
const PERIOD_MATCH_TOLERANCE_MS = 0.8;

export interface DisplayPeriodTracker {
  /** Perkiraan periode efektif refresh layar (ms), termasuk mode adaptif 60/90/120 Hz. */
  periodMs: number;
  /** Berapa kali delta rAF berturut-turut lebih pendek dari periode saat ini. */
  shortStreak: number;
  slowerPeriodMs: number;
  slowerStreak: number;
}

export function createDisplayPeriodTracker(): DisplayPeriodTracker {
  return { periodMs: DEFAULT_DISPLAY_PERIOD_MS, shortStreak: 0, slowerPeriodMs: 0, slowerStreak: 0 };
}

/**
 * Perbarui perkiraan periode refresh dari jarak antar-callback rAF.
 * Isolated dropped frames never raise the period. A sustained, regular cadence
 * at 60/90 Hz can be a variable-refresh mode change. Accept it after 12 samples;
 * longer stalls stay excluded so they do not become the display period.
 */
export function trackDisplayPeriod(tracker: DisplayPeriodTracker, rafDeltaMs: number): void {
  if (!(rafDeltaMs >= 2) || rafDeltaMs > MAX_DISPLAY_PERIOD_MS) {
    tracker.shortStreak = 0;
    tracker.slowerStreak = 0;
    return;
  }
  if (rafDeltaMs < tracker.periodMs - 1.5) {
    tracker.slowerStreak = 0;
    tracker.shortStreak += 1;
    if (tracker.shortStreak >= PERIOD_CONFIRM_SAMPLES) {
      tracker.periodMs = Math.max(MIN_DISPLAY_PERIOD_MS, rafDeltaMs);
      tracker.shortStreak = 0;
    }
  } else {
    tracker.shortStreak = 0;
    if (rafDeltaMs > tracker.periodMs + 1.5 && rafDeltaMs <= DEFAULT_DISPLAY_PERIOD_MS + PERIOD_MATCH_TOLERANCE_MS &&
        (Math.abs(rafDeltaMs - 1000 / 60) <= PERIOD_MATCH_TOLERANCE_MS ||
         Math.abs(rafDeltaMs - 1000 / 90) <= PERIOD_MATCH_TOLERANCE_MS)) {
      if (Math.abs(rafDeltaMs - tracker.slowerPeriodMs) > PERIOD_MATCH_TOLERANCE_MS) {
        tracker.slowerPeriodMs = rafDeltaMs;
        tracker.slowerStreak = 1;
      } else {
        tracker.slowerStreak++;
      }
      if (tracker.slowerStreak >= SLOWER_PERIOD_CONFIRM_SAMPLES) {
        tracker.periodMs = tracker.slowerPeriodMs;
        tracker.slowerStreak = 0;
      }
    } else tracker.slowerStreak = 0;
  }
}

// At 4.6 m/s even a normal step exceeds 0.085 m at 30 or 45 FPS.
// Use the same sprint decision as the player animation on every map.
export function shadowIntervalSeconds(mobile: boolean, sprinting: boolean): number {
  if (mobile) return sprinting ? 0.14 : 0.25;
  return sprinting ? 0.05 : 0.12;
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
