// QA-only: summarize bounded sampling windows; never called by the production render loop.
import { analyzeFrameTimes, FPS_MIN_SAMPLES } from '../src/game/core/fpsStability.ts';

export function summarizeFrameWindow(deltas: readonly number[], targetFps: number) {
  const valid = deltas.filter(value => Number.isFinite(value) && value > 0);
  const analysis = analyzeFrameTimes(valid, { targetFps });
  let longestObservedMs = 0;
  let stallsOver10s = 0;
  for (const delta of valid) {
    if (delta > longestObservedMs) longestObservedMs = delta;
    if (delta > 10_000) stallsOver10s++;
  }
  return {
    ...analysis,
    sufficient: analysis.frames >= FPS_MIN_SAMPLES,
    observedIntervals: valid.length,
    longestObservedMs,
    stallsOver10s,
  };
}

/** Android dumpsys battery values: temperature is in tenths of a degree C.
 * Do not infer battery drain rate, watts or GPU/CPU temperature. */
export function parseAndroidBattery(text: string) {
  const level = /^\s*level:\s*(\d+)\s*$/m.exec(text);
  const temperature = /^\s*temperature:\s*(-?\d+)\s*$/m.exec(text);
  const percent = level ? Number(level[1]) : null;
  const celsius = temperature ? Number(temperature[1]) / 10 : null;
  return {
    levelPercent: percent !== null && percent <= 100 ? percent : null,
    batteryTemperatureC: celsius,
  };
}

export function transitionPlan(cycles: number, soakMinutes: number) {
  if (!Number.isInteger(cycles) || cycles < 1 || cycles > 100) throw new RangeError('Transition cycles must be 1–100');
  if (!Number.isFinite(soakMinutes) || !(soakMinutes === 0 || (soakMinutes >= 30 && soakMinutes <= 60))) {
    throw new RangeError('Soak must be 0 or 30–60 minutes');
  }
  const warmupCycles = soakMinutes ? 3 : 0;
  const measuredCycles = Math.max(cycles, soakMinutes ? 4 : 1);
  return { warmupCycles, measuredCycles, minimumTransitions: measuredCycles * 3 };
}
