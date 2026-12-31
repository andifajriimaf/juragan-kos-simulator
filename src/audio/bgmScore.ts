/** Original KosKita score: pentatonic-inspired village themes with acoustic backing.
 * Pitches are equal-tempered approximations, not a specific traditional tuning.
 * Every phrase has eight 4-beat bars; zero is a deliberate breath/rest.
 */
export type BgmPhase = 'morning' | 'day' | 'sunset' | 'night' | 'rain' | 'snow' | 'market' | 'left_lot';

export interface PhaseProgression {
  readonly chords: readonly (readonly number[])[];
  readonly phraseA: readonly number[];
  readonly phraseB: readonly number[];
  readonly bridge: readonly number[];
  readonly beatSec: number;
  readonly warmthHz: number;
  readonly padFilter: number;
  readonly padVol: number;
  readonly melVol: number;
  readonly melDur: number;
}

const hz = (midi: number): number => midi === 0 ? 0 : 440 * 2 ** ((midi - 69) / 12);
const notes = (pitches: readonly number[]): readonly number[] => pitches.map(hz);
const chords = (...voicings: readonly number[][]): readonly (readonly number[])[] => voicings.map(notes);

const PROGRESSIONS: Readonly<Record<BgmPhase, PhaseProgression>> = {
  morning: {
    chords: chords([55, 62, 69, 71], [52, 59, 67, 71], [48, 55, 64, 69], [50, 57, 62, 69]),
    phraseA: notes([
      67, 71, 74, 0, 76, 74, 71, 69, 67, 69, 71, 0, 74, 69, 0, 67,
      71, 74, 76, 74, 71, 0, 69, 67, 69, 72, 76, 0, 74, 69, 67, 0,
    ]),
    phraseB: notes([
      74, 76, 79, 0, 76, 71, 74, 0, 69, 67, 69, 71, 74, 0, 69, 0,
      67, 0, 71, 74, 76, 74, 71, 0, 69, 67, 64, 67, 69, 74, 67, 0,
    ]),
    bridge: notes([
      72, 0, 76, 79, 78, 74, 69, 0, 71, 67, 0, 64, 67, 69, 71, 0,
      76, 72, 0, 67, 71, 74, 76, 0, 79, 74, 71, 69, 74, 0, 69, 0,
    ]),
    beatSec: 0.63, warmthHz: 4200, padFilter: 1700, padVol: 0.014, melVol: 0.043, melDur: 0.68,
  },
  day: {
    chords: chords([48, 55, 64, 69], [45, 52, 60, 67], [53, 60, 65, 69], [55, 62, 64, 69]),
    phraseA: notes([
      72, 0, 76, 79, 76, 74, 72, 0, 69, 72, 77, 76, 74, 0, 67, 69,
      72, 74, 76, 0, 79, 76, 72, 69, 72, 69, 65, 0, 67, 74, 72, 0,
    ]),
    phraseB: notes([
      76, 79, 81, 79, 76, 0, 72, 69, 77, 76, 72, 69, 74, 67, 0, 72,
      69, 72, 76, 0, 74, 72, 69, 0, 65, 69, 72, 76, 74, 69, 72, 0,
    ]),
    bridge: notes([
      69, 72, 0, 77, 79, 74, 0, 71, 72, 69, 64, 0, 67, 72, 76, 0,
      77, 76, 72, 69, 0, 72, 76, 79, 76, 0, 72, 67, 69, 71, 74, 0,
    ]),
    beatSec: 0.60, warmthHz: 4000, padFilter: 1550, padVol: 0.013, melVol: 0.040, melDur: 0.58,
  },
  sunset: {
    chords: chords([50, 57, 65, 72], [48, 55, 64, 67], [53, 60, 69, 72], [57, 64, 67, 72]),
    phraseA: notes([
      69, 0, 72, 74, 76, 0, 72, 0, 69, 72, 69, 0, 67, 0, 64, 0,
      65, 69, 72, 0, 74, 72, 67, 0, 65, 69, 72, 0, 69, 67, 64, 0,
    ]),
    phraseB: notes([
      74, 0, 76, 0, 79, 76, 72, 0, 72, 69, 65, 0, 67, 0, 69, 0,
      72, 74, 69, 0, 67, 72, 76, 0, 77, 72, 69, 0, 64, 67, 69, 0,
    ]),
    bridge: notes([
      72, 0, 69, 65, 64, 0, 67, 69, 72, 0, 67, 0, 65, 0, 62, 0,
      65, 69, 0, 72, 76, 0, 72, 0, 74, 69, 65, 0, 64, 0, 69, 0,
    ]),
    beatSec: 0.77, warmthHz: 3500, padFilter: 1300, padVol: 0.014, melVol: 0.037, melDur: 1.02,
  },
  night: {
    chords: chords([50, 57, 62, 69], [55, 62, 67, 74], [52, 59, 64, 71], [57, 64, 69, 74]),
    phraseA: notes([
      62, 0, 69, 0, 67, 0, 62, 0, 64, 0, 67, 0, 69, 0, 62, 0,
      64, 0, 67, 69, 74, 0, 69, 0, 71, 0, 67, 0, 64, 0, 62, 0,
    ]),
    phraseB: notes([
      69, 0, 74, 0, 71, 0, 67, 0, 64, 0, 67, 0, 69, 0, 64, 0,
      62, 0, 64, 0, 67, 0, 69, 0, 71, 0, 67, 0, 69, 0, 62, 0,
    ]),
    bridge: notes([
      67, 0, 71, 0, 69, 0, 64, 0, 62, 0, 0, 67, 69, 0, 0, 0,
      71, 0, 67, 0, 62, 0, 67, 0, 69, 0, 74, 0, 69, 0, 0, 0,
    ]),
    beatSec: 0.92, warmthHz: 2700, padFilter: 1050, padVol: 0.010, melVol: 0.032, melDur: 1.55,
  },
  rain: {
    chords: chords([45, 52, 60, 67], [53, 60, 64, 69], [50, 57, 65, 72], [52, 59, 64, 67]),
    phraseA: notes([
      69, 0, 72, 0, 76, 0, 72, 69, 65, 0, 69, 72, 67, 0, 64, 0,
      69, 72, 76, 0, 77, 72, 69, 0, 65, 0, 69, 72, 67, 64, 69, 0,
    ]),
    phraseB: notes([
      76, 0, 72, 69, 72, 0, 69, 0, 65, 69, 72, 0, 74, 0, 67, 0,
      64, 0, 69, 72, 76, 72, 69, 0, 65, 0, 72, 69, 67, 0, 64, 0,
    ]),
    bridge: notes([
      65, 0, 69, 0, 71, 0, 67, 0, 64, 0, 65, 69, 72, 0, 0, 0,
      74, 72, 69, 0, 65, 0, 64, 0, 60, 0, 64, 67, 71, 0, 0, 0,
    ]),
    beatSec: 0.85, warmthHz: 2400, padFilter: 1050, padVol: 0.011, melVol: 0.030, melDur: 1.16,
  },
  snow: {
    chords: chords([53, 60, 65, 69], [50, 57, 65, 72], [46, 53, 62, 69], [48, 55, 64, 67]),
    phraseA: notes([
      77, 0, 79, 81, 77, 0, 74, 0, 72, 74, 77, 0, 76, 0, 72, 0,
      72, 77, 81, 0, 79, 77, 74, 0, 74, 0, 77, 0, 76, 72, 77, 0,
    ]),
    phraseB: notes([
      81, 79, 77, 0, 74, 77, 0, 72, 74, 0, 77, 79, 76, 0, 72, 0,
      77, 0, 79, 81, 77, 74, 72, 0, 74, 0, 77, 0, 76, 72, 77, 0,
    ]),
    bridge: notes([
      74, 0, 77, 0, 76, 72, 0, 67, 69, 0, 74, 0, 72, 0, 0, 0,
      70, 74, 77, 0, 81, 0, 77, 0, 72, 0, 69, 0, 67, 0, 72, 0,
    ]),
    beatSec: 0.80, warmthHz: 3600, padFilter: 1250, padVol: 0.012, melVol: 0.030, melDur: 1.12,
  },
  market: {
    chords: chords([48, 55, 64, 69], [53, 60, 65, 69], [45, 52, 60, 67], [55, 62, 65, 69]),
    phraseA: notes([
      72, 76, 79, 0, 81, 79, 77, 76, 72, 74, 76, 72, 74, 67, 69, 0,
      76, 79, 81, 79, 77, 0, 76, 72, 69, 72, 76, 0, 74, 67, 72, 0,
    ]),
    phraseB: notes([
      79, 76, 72, 0, 77, 79, 81, 0, 76, 72, 69, 72, 74, 76, 74, 0,
      72, 74, 76, 79, 81, 0, 77, 76, 72, 69, 72, 76, 74, 69, 72, 0,
    ]),
    bridge: notes([
      69, 72, 76, 0, 74, 79, 0, 74, 77, 76, 72, 69, 67, 0, 72, 0,
      76, 0, 79, 81, 77, 72, 0, 69, 72, 76, 79, 0, 74, 71, 67, 0,
    ]),
    beatSec: 0.55, warmthHz: 4500, padFilter: 1900, padVol: 0.012, melVol: 0.040, melDur: 0.49,
  },
  left_lot: {
    chords: chords([55, 62, 67, 71], [48, 55, 64, 67], [52, 59, 67, 71], [50, 57, 62, 69]),
    phraseA: notes([
      71, 0, 74, 76, 79, 76, 71, 0, 67, 69, 71, 0, 74, 0, 69, 0,
      67, 0, 71, 74, 76, 0, 72, 67, 71, 69, 67, 0, 69, 74, 67, 0,
    ]),
    phraseB: notes([
      76, 0, 79, 76, 72, 0, 67, 0, 71, 74, 76, 0, 74, 69, 67, 0,
      69, 71, 74, 0, 76, 72, 67, 0, 71, 0, 67, 69, 74, 0, 67, 0,
    ]),
    bridge: notes([
      67, 0, 71, 74, 69, 0, 66, 0, 64, 67, 72, 0, 71, 0, 67, 0,
      64, 67, 0, 71, 72, 0, 76, 0, 74, 71, 67, 0, 69, 0, 74, 0,
    ]),
    beatSec: 0.72, warmthHz: 3900, padFilter: 1450, padVol: 0.013, melVol: 0.038, melDur: 0.84,
  },
};

export function getBgmPhaseConfig(phase: BgmPhase): PhaseProgression {
  return PROGRESSIONS[phase];
}

// Eight bars away from the opening harmony, ending on the usual turnaround.
const BRIDGE_CHORDS = [2, 3, 1, 0, 2, 1, 0, 3] as const;

export function getBgmBar(step: number): number {
  const bar = Math.floor(step / 4) % 24;
  return bar < 16 ? bar % 4 : BRIDGE_CHORDS[bar - 16];
}

export function getBgmMelodyNote(prog: PhaseProgression, step: number): number {
  const section = Math.floor(step / 32) % 3;
  const phrase = section === 0 ? prog.phraseA : section === 1 ? prog.phraseB : prog.bridge;
  return phrase[step % 32];
}
