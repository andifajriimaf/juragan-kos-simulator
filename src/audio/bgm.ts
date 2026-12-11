import type { AudioCore } from './core.ts';

/** Read-only view of the world state the music follows. */
export interface BgmMood {
  readonly timeOfDay: number;
  readonly isRaining: boolean;
}

export type BgmPhase = 'morning' | 'day' | 'sunset' | 'night' | 'rain';

interface PhaseProgression {
  readonly chords: readonly (readonly number[])[];
  readonly phraseA: readonly number[];
  readonly phraseB: readonly number[];
  readonly padFilter: number;
  readonly padVol: number;
  readonly melVol: number;
  readonly melDur: number;
}

const PROGRESSIONS: Readonly<Record<BgmPhase, PhaseProgression>> = {
  morning: {
    chords: [
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [293.66, 369.99, 440.0, 493.88], // D6
    ],
    phraseA: [587.33, 659.25, 739.99, 587.33, 493.88, 587.33, 659.25, 587.33],
    phraseB: [783.99, 739.99, 659.25, 587.33, 523.25, 587.33, 493.88, 587.33],
    padFilter: 1080,
    padVol: 0.026,
    melVol: 0.04,
    melDur: 0.62,
  },
  day: {
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 329.63], // G6
    ],
    phraseA: [523.25, 659.25, 587.33, 523.25, 440.0, 523.25, 587.33, 659.25],
    phraseB: [659.25, 587.33, 523.25, 440.0, 392.0, 440.0, 523.25, 587.33],
    padFilter: 960,
    padVol: 0.028,
    melVol: 0.042,
    melDur: 0.65,
  },
  sunset: {
    chords: [
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [196.0, 246.94, 293.66, 349.23], // G13
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 493.88], // Am9
    ],
    phraseA: [587.33, 523.25, 440.0, 392.0, 440.0, 523.25, 493.88, 392.0],
    phraseB: [659.25, 587.33, 523.25, 493.88, 440.0, 523.25, 440.0, 392.0],
    padFilter: 880,
    padVol: 0.026,
    melVol: 0.038,
    melDur: 0.78,
  },
  night: {
    chords: [
      [220.0, 261.63, 329.63, 493.88], // Am9
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
    ],
    phraseA: [392.0, 440.0, 329.63, 392.0, 349.23, 329.63, 293.66, 329.63],
    phraseB: [440.0, 392.0, 329.63, 293.66, 329.63, 392.0, 349.23, 329.63],
    padFilter: 740,
    padVol: 0.021,
    melVol: 0.028,
    melDur: 1.05,
  },
  rain: {
    chords: [
      [293.66, 349.23, 440.0, 523.25, 659.25], // Dm9
      [196.0, 246.94, 329.63, 392.0], // G6
      [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
      [220.0, 261.63, 329.63, 392.0, 493.88], // Am9
    ],
    phraseA: [659.25, 587.33, 523.25, 493.88, 440.0, 392.0, 440.0, 523.25],
    phraseB: [587.33, 523.25, 493.88, 440.0, 392.0, 440.0, 493.88, 523.25],
    padFilter: 700,
    padVol: 0.022,
    melVol: 0.03,
    melDur: 0.98,
  },
};

export function resolveBgmPhase(timeOfDay: number, isRaining: boolean): BgmPhase {
  if (isRaining) return 'rain';
  if (timeOfDay >= 18.5 || timeOfDay < 5.5) return 'night';
  if (timeOfDay >= 15.5) return 'sunset';
  if (timeOfDay < 11.5) return 'morning';
  return 'day';
}

const BEAT_SEC = 0.68;
const LOOKAHEAD_SEC = 0.15;

/** Procedural lo-fi background music with a lookahead scheduler, paused by menus and tab visibility. */
export class BgmPlayer {
  private bgmTimer: number | null = null;
  private nextBgmTime = 0;
  private bgmStep = 0;
  private bgmPausedByVisibility = false;
  private bgmPausedByMenu = false;
  private bgmWasRunningBeforePause = false;

  private readonly core: AudioCore;
  private readonly mood: BgmMood;

  constructor(core: AudioCore, mood: BgmMood) {
    this.core = core;
    this.mood = mood;
  }

  start() {
    if (this.bgmTimer !== null) return;
    // Lookahead scheduler (25ms tick scheduling 150ms ahead on AudioContext clock — zero rhythm drift under heavy frames!)
    this.nextBgmTime = 0;
    this.bgmTimer = window.setInterval(() => {
      if (this.core.settings.muted || this.core.settings.bgm <= 0.01 || !this.core.ctx || this.core.ctx.state !== 'running') {
        this.nextBgmTime = 0;
        return;
      }
      const now = this.core.ctx.currentTime;
      if (this.nextBgmTime < now - 0.5) this.nextBgmTime = now + 0.05;
      while (this.nextBgmTime < now + LOOKAHEAD_SEC) {
        const delay = Math.max(0, this.nextBgmTime - now);
        const phase = resolveBgmPhase(this.mood.timeOfDay, this.mood.isRaining);
        const prog = PROGRESSIONS[phase];
        const bar = Math.floor(this.bgmStep / 4) % prog.chords.length;
        const beat = this.bgmStep % 4;
        const chord = prog.chords[bar];
        const usePhraseB = Math.floor(this.bgmStep / 16) % 2 === 1;

        // Soft warm strummed pad on beat 0
        if (beat === 0) {
          for (let idx = 0; idx < chord.length; idx++) {
            this.core.tone(chord[idx], 2.25, 'triangle', prog.padVol, delay + idx * 0.048, undefined, true, prog.padFilter, 'bgm');
          }
          // Warm sub bass
          this.core.tone(chord[0] * 0.5, 2.3, 'sine', 0.04, delay, undefined, true, 320, 'bgm');
        } else if (beat === 2 && (phase === 'morning' || phase === 'sunset')) {
          // Gentle acoustic/Rhodes off-beat harmonic shimmer
          const shimmerFreq = chord[chord.length - 1];
          this.core.tone(shimmerFreq, 0.85, 'triangle', 0.014, delay + 0.04, undefined, true, 1200, 'bgm');
        }

        // Alternating A/B pentatonic plucked melody (16-beat cycle for cozy non-repetitive feel)
        const mel = usePhraseB ? prog.phraseB : prog.phraseA;
        const playBeat3 = beat === 3 && phase !== 'night' && phase !== 'rain';
        if (beat === 0 || beat === 2 || playBeat3) {
          const note = mel[this.bgmStep % mel.length];
          this.core.tone(note, prog.melDur, 'sine', prog.melVol, delay + 0.02, undefined, true, 1500, 'bgm');
        }

        this.bgmStep++;
        this.nextBgmTime += BEAT_SEC;
      }
    }, 25);
  }

  /** Hentikan sementara BGM & AudioContext saat menu Pause dibuka, lalu lanjutkan saat ditutup. */
  setGamePaused(paused: boolean) {
    if (paused === this.bgmPausedByMenu) return;
    this.bgmPausedByMenu = paused;
    if (paused) {
      if (this.bgmTimer !== null) {
        window.clearInterval(this.bgmTimer);
        this.bgmTimer = null;
        this.bgmWasRunningBeforePause = true;
      }
      this.nextBgmTime = 0;
      if (this.core.ctx && this.core.ctx.state === 'running') {
        this.core.ctx.suspend().catch(() => {});
      }
    } else if (!this.bgmPausedByVisibility) {
      if (this.core.ctx && this.core.ctx.state === 'suspended') {
        this.core.ctx.resume().catch(() => {});
      }
      if (this.bgmWasRunningBeforePause) {
        this.bgmWasRunningBeforePause = false;
        this.start();
      }
    }
  }

  /** Hentikan sementara scheduler BGM 25ms & suspend AudioContext saat tab/aplikasi masuk background (hemat baterai HP). */
  pauseForBackground() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
      this.bgmPausedByVisibility = true;
    }
    this.nextBgmTime = 0;
    if (this.core.ctx && this.core.ctx.state === 'running') {
      this.core.ctx.suspend().catch(() => {});
    }
  }

  /** Lanjutkan AudioContext & scheduler BGM saat pemain kembali ke tab/aplikasi. */
  resumeFromBackground() {
    if (this.bgmPausedByMenu) {
      this.bgmPausedByVisibility = false;
      return;
    }
    if (this.core.ctx && this.core.ctx.state === 'suspended') {
      this.core.ctx.resume().catch(() => {});
    }
    if (this.bgmPausedByVisibility) {
      this.bgmPausedByVisibility = false;
      this.start();
    }
  }

  /** Stop the scheduler and reset its position when the page is closed. */
  dispose() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.bgmPausedByVisibility = false;
    this.nextBgmTime = 0;
    this.bgmStep = 0;
  }
}
