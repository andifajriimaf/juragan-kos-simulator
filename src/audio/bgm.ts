import type { AudioCore } from './core.ts';

/** Read-only view of the world state the music follows. */
export interface BgmMood {
  readonly timeOfDay: number;
  readonly isRaining: boolean;
}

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
    // 4-mood cozy Indonesian acoustic / lo-fi Rhodes progressions (Pagi, Sore, Malam, Hujan)
    const dayChords: number[][] = [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 329.63], // G6
    ];
    const sunsetChords: number[][] = [
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [196.0, 246.94, 329.63, 349.23], // G13
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 440.0],  // Am
    ];
    const rainChords: number[][] = [
      [293.66, 349.23, 440.0, 523.25, 659.25], // Dm9
      [196.0, 246.94, 329.63, 392.0],          // G6
      [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
      [220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
    ];
    const dayMelody = [523.25, 659.25, 587.33, 523.25, 440.0, 523.25, 587.33, 659.25];
    const sunsetMelody = [587.33, 523.25, 440.0, 392.0, 440.0, 523.25, 493.88, 392.0];
    const rainMelody = [659.25, 587.33, 523.25, 493.88, 440.0, 392.0, 440.0, 523.25];
    const nightMelody = [392.0, 440.0, 329.63, 392.0, 349.23, 329.63, 293.66, 329.63];

    // Lookahead scheduler (25ms tick scheduling 150ms ahead on AudioContext clock — zero rhythm drift under heavy frames!)
    const BEAT_SEC = 0.68;
    const LOOKAHEAD_SEC = 0.15;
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
        const isNight = this.mood.timeOfDay >= 18.5 || this.mood.timeOfDay < 5.5;
        const isSunset = !isNight && this.mood.timeOfDay >= 15.5 && this.mood.timeOfDay < 18.5;
        const activeChords = this.mood.isRaining ? rainChords : isSunset ? sunsetChords : dayChords;
        const bar = Math.floor(this.bgmStep / 4) % activeChords.length;
        const beat = this.bgmStep % 4;
        const chord = activeChords[bar];

        // Soft warm strummed pad on beat 0
        if (beat === 0) {
          const padFilter = this.mood.isRaining ? 720 : isNight ? 780 : 950;
          chord.forEach((freq, idx) => {
            this.core.tone(freq, 2.25, 'triangle', isNight || this.mood.isRaining ? 0.022 : 0.028, delay + idx * 0.048, undefined, true, padFilter, 'bgm');
          });
          // Warm sub bass
          this.core.tone(chord[0] * 0.5, 2.3, 'sine', 0.04, delay, undefined, true, 320, 'bgm');
        }

        // Gentle pentatonic plucked melody note (skips some beats for cozy breathing room)
        const mel = this.mood.isRaining ? rainMelody : isNight ? nightMelody : isSunset ? sunsetMelody : dayMelody;
        if (beat === 0 || beat === 2 || (beat === 3 && !isNight && !this.mood.isRaining)) {
          const note = mel[this.bgmStep % mel.length];
          this.core.tone(note, isNight || this.mood.isRaining ? 0.98 : 0.65, 'sine', isNight || this.mood.isRaining ? 0.03 : 0.042, delay + 0.02, undefined, true, 1500, 'bgm');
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
