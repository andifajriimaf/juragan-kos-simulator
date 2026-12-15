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

/**
 * Tangga nada & progresi Nusantara Cozy:
 * - morning: Kecapi Sunda & Angklung (Slendro-Major cerah di G)
 * - day:     Gitar akustik & Keroncong santai (cuk-cak ritmis di C)
 * - sunset:  Suling bambu & arpeggio hangat (senja di Dm/C)
 * - night:   Gender / Gamelan Slendro lembut & Gong Kempul (ruang lapang untuk jangkrik)
 * - rain:    Suling pelan & petikan kecapi teduh (minor pentatonik hangat)
 */
const PROGRESSIONS: Readonly<Record<BgmPhase, PhaseProgression>> = {
  morning: {
    chords: [
      [196.0, 246.94, 293.66, 329.63], // G6 (Slendro cerah)
      [164.81, 196.0, 246.94, 293.66], // Em7
      [261.63, 293.66, 392.0, 440.0], // Cadd9 / C6
      [293.66, 329.63, 392.0, 440.0], // Dsus4/6
    ],
    phraseA: [587.33, 659.25, 587.33, 493.88, 440.0, 493.88, 587.33, 392.0],
    phraseB: [783.99, 659.25, 587.33, 493.88, 587.33, 659.25, 587.33, 440.0],
    padFilter: 1180,
    padVol: 0.024,
    melVol: 0.036,
    melDur: 0.58,
  },
  day: {
    chords: [
      [261.63, 329.63, 392.0, 440.0], // C6 (Keroncong santai)
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0], // G6
    ],
    phraseA: [523.25, 587.33, 659.25, 523.25, 440.0, 523.25, 587.33, 392.0],
    phraseB: [659.25, 587.33, 523.25, 440.0, 392.0, 440.0, 523.25, 587.33],
    padFilter: 1050,
    padVol: 0.022,
    melVol: 0.038,
    melDur: 0.56,
  },
  sunset: {
    chords: [
      [293.66, 349.23, 440.0, 523.25], // Dm7 (Senja hangat)
      [196.0, 246.94, 293.66, 329.63], // G6
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
    ],
    phraseA: [587.33, 523.25, 440.0, 392.0, 440.0, 523.25, 440.0, 392.0],
    phraseB: [659.25, 587.33, 523.25, 440.0, 392.0, 440.0, 523.25, 392.0],
    padFilter: 900,
    padVol: 0.022,
    melVol: 0.036,
    melDur: 0.92,
  },
  night: {
    // Slendro malam (D - E - G - A - B) yang tenang & lapang untuk suara jangkrik
    chords: [
      [146.83, 220.0, 293.66, 329.63], // D5/9 (Slendro)
      [196.0, 246.94, 293.66, 392.0], // G5/6
      [164.81, 246.94, 293.66, 329.63], // Em7(no3)
      [220.0, 293.66, 329.63, 440.0], // Asus4
    ],
    phraseA: [440.0, 392.0, 329.63, 293.66, 329.63, 392.0, 329.63, 293.66],
    phraseB: [493.88, 440.0, 392.0, 329.63, 293.66, 329.63, 392.0, 293.66],
    padFilter: 720,
    padVol: 0.017,
    melVol: 0.025,
    melDur: 1.15,
  },
  rain: {
    chords: [
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [164.81, 196.0, 246.94, 293.66], // Em7
    ],
    phraseA: [523.25, 440.0, 392.0, 329.63, 392.0, 440.0, 392.0, 329.63],
    phraseB: [587.33, 523.25, 440.0, 392.0, 329.63, 392.0, 440.0, 329.63],
    padFilter: 680,
    padVol: 0.018,
    melVol: 0.027,
    melDur: 1.05,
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

/** Procedural Indonesian cozy BGM (angklung, kecapi, keroncong, suling, & soft gamelan) with lookahead scheduler. */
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

  /** Petikan kecapi / gitar akustik hangat dengan harmonik halus. */
  private playKecapiPluck(freq: number, vol: number, dur: number, delay: number, pan: number) {
    this.core.tone(freq, dur, 'triangle', vol, delay, undefined, true, 1650, 'bgm', pan);
    this.core.tone(freq * 2, dur * 0.45, 'sine', vol * 0.28, delay, undefined, true, 2400, 'bgm', pan);
  }

  /** Getaran bambu angklung lembut (double-tap oktaf ringan khas pagi Nusantara). */
  private playAngklungShimmer(freq: number, vol: number, delay: number, pan: number) {
    this.core.tone(freq, 0.24, 'triangle', vol, delay, undefined, true, 1900, 'bgm', pan);
    this.core.tone(freq * 2, 0.18, 'sine', vol * 0.42, delay + 0.01, undefined, true, 2600, 'bgm', pan);
    this.core.tone(freq, 0.22, 'triangle', vol * 0.72, delay + 0.09, undefined, true, 1800, 'bgm', pan);
    this.core.tone(freq * 2, 0.16, 'sine', vol * 0.3, delay + 0.1, undefined, true, 2400, 'bgm', pan);
  }

  /** Suling bambu lembut dengan sedikit grace-slide & hembusan napas halus. */
  private playSulingNote(freq: number, vol: number, dur: number, delay: number, pan: number) {
    this.core.tone(freq * 0.96, 0.09, 'sine', vol * 0.75, delay, freq, true, 1700, 'bgm', pan);
    this.core.tone(freq, dur, 'sine', vol, delay + 0.06, freq * 1.004, true, 1600, 'bgm', pan);
    this.core.tone(freq * 2, dur * 0.55, 'sine', vol * 0.16, delay + 0.08, undefined, true, 2200, 'bgm', pan);
    this.core.noiseBurst(0.08, vol * 0.25, 'bandpass', freq * 1.4, 3.0, delay + 0.02, true, 'bgm', pan);
  }

  /** Gender / gamelan perunggu lembut untuk suasana malam yang tenang. */
  private playGenderNote(freq: number, vol: number, dur: number, delay: number, pan: number) {
    this.core.tone(freq, dur, 'sine', vol, delay, undefined, true, 1200, 'bgm', pan);
    // Detune tipis 0.6% memberi kilau ombak perunggu khas gamelan tanpa keras
    this.core.tone(freq * 1.006, dur * 0.85, 'sine', vol * 0.55, delay + 0.01, undefined, true, 1100, 'bgm', pan);
    this.core.tone(freq * 2.01, dur * 0.32, 'triangle', vol * 0.18, delay, undefined, true, 2100, 'bgm', pan);
  }

  /** Ritme cuk/cak keroncong ringan untuk suasana siang santai. */
  private playCukChord(chord: readonly number[], delay: number) {
    for (let i = 1; i < chord.length; i++) {
      this.core.tone(chord[i] * 2, 0.16, 'triangle', 0.011, delay + i * 0.014, undefined, true, 1750, 'bgm', 0.28);
    }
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
        const mel = usePhraseB ? prog.phraseB : prog.phraseA;
        const note = mel[this.bgmStep % mel.length];

        if (beat === 0) {
          // Warm strummed acoustic / kecapi foundation on beat 0
          for (let idx = 0; idx < chord.length; idx++) {
            const strumGap = phase === 'night' || phase === 'rain' ? 0.075 : 0.045;
            this.core.tone(
              chord[idx],
              phase === 'night' ? 2.5 : 2.1,
              'triangle',
              prog.padVol,
              delay + idx * strumGap,
              undefined,
              true,
              prog.padFilter,
              'bgm',
              -0.22 + idx * 0.14
            );
          }
          // Deep bass / Gong Kempul on bar 0 at night
          if (phase === 'night' && bar === 0) {
            this.core.tone(chord[0] * 0.5, 3.2, 'sine', 0.045, delay, chord[0] * 0.495, true, 240, 'bgm', 0);
          } else {
            this.core.tone(chord[0] * 0.5, 1.9, 'sine', 0.036, delay, undefined, true, 300, 'bgm', -0.1);
          }
        }

        // Phase-specific Indonesian accompaniment & melody voice
        if (phase === 'morning') {
          if (beat === 0 || beat === 2) {
            this.playKecapiPluck(note, prog.melVol, prog.melDur, delay + 0.02, -0.2);
          } else if (beat === 3) {
            this.playAngklungShimmer(note, prog.melVol * 0.72, delay + 0.03, 0.28);
          }
        } else if (phase === 'day') {
          // Keroncong-style gentle off-beat cuk/cak & walking cello pizzicato
          if (beat === 1 || beat === 3) {
            this.playCukChord(chord, delay + 0.02);
          }
          if (beat === 2) {
            this.core.tone(chord[1] * 0.5, 0.55, 'sine', 0.03, delay, undefined, true, 280, 'bgm', -0.15);
          }
          if (beat === 0 || beat === 2 || beat === 3) {
            this.playKecapiPluck(note, prog.melVol, prog.melDur, delay + 0.015, -0.18);
          }
        } else if (phase === 'sunset') {
          if (beat === 2) {
            this.playKecapiPluck(chord[chord.length - 1], 0.016, 0.7, delay + 0.04, 0.25);
          }
          if (beat === 0 || beat === 2) {
            this.playSulingNote(note, prog.melVol, prog.melDur, delay + 0.03, 0.18);
          }
        } else if (phase === 'night') {
          // Sparse peaceful Javanese gender melody so night crickets breathe naturally
          if (beat === 0 || (beat === 2 && bar % 2 === 0)) {
            this.playGenderNote(note, prog.melVol, prog.melDur, delay + 0.04, beat === 0 ? -0.24 : 0.24);
          }
        } else {
          // Rain: tender bamboo suling + occasional soft kecapi droplet
          if (beat === 0) {
            this.playSulingNote(note, prog.melVol, prog.melDur, delay + 0.04, 0.16);
          } else if (beat === 2) {
            this.playKecapiPluck(note, prog.melVol * 0.78, 0.72, delay + 0.03, -0.22);
          }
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
