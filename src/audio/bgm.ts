import type { AudioCore } from './core.ts';
import type { AmbienceZone } from './ambience.ts';

/** Read-only view of the world state the music follows. */
export interface BgmMood {
  readonly timeOfDay: number;
  readonly isRaining: boolean;
  readonly isSnowing?: boolean;
  readonly zone?: AmbienceZone;
}

export type BgmPhase = 'morning' | 'day' | 'sunset' | 'night' | 'rain' | 'snow' | 'market' | 'left_lot';

export interface PhaseProgression {
  readonly chords: readonly (readonly number[])[];
  readonly phraseA: readonly number[];
  readonly phraseB: readonly number[];
  readonly beatSec: number;
  readonly warmthHz: number;
  readonly padFilter: number;
  readonly padVol: number;
  readonly melVol: number;
  readonly melDur: number;
}

/**
 * Tangga nada & progresi Harvest Moon / Nusantara Cozy (6 suasana):
 * - morning: Electric piano hangat, kecapi Sunda, marimba kayu, & angklung (cerah di G)
 * - day:     Gitar akustik / keroncong santai + marimba & bass berjalan (di C)
 * - sunset:  Electric piano senja, suling bambu ekspresif, & arpeggio hangat (Dm/C)
 * - night:   Lullaby tenang: pad lembut, gender Slendro, & Gong Kempul (ruang lapang jangkrik)
 * - rain:    Lo-fi teduh ber-filter hangat: e-piano redup, suling pelan, & rintik marimba
 * - snow:    Winter Harvest Moon: denting lonceng celesta lembut + e-piano hangat (di F/Dm)
 */
const PROGRESSIONS: Readonly<Record<BgmPhase, PhaseProgression>> = {
  morning: {
    chords: [
      [196.0, 246.94, 293.66, 329.63], // G6
      [164.81, 196.0, 246.94, 293.66], // Em7
      [261.63, 293.66, 392.0, 440.0], // Cadd9 / C6
      [293.66, 329.63, 392.0, 440.0], // Dsus4/6
    ],
    phraseA: [587.33, 659.25, 587.33, 493.88, 440.0, 493.88, 587.33, 392.0],
    phraseB: [783.99, 659.25, 587.33, 493.88, 587.33, 659.25, 587.33, 440.0],
    beatSec: 0.6,
    warmthHz: 3900,
    padFilter: 1320,
    padVol: 0.024,
    melVol: 0.036,
    melDur: 0.56,
  },
  day: {
    chords: [
      [261.63, 329.63, 392.0, 440.0], // C6
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0], // G6
    ],
    phraseA: [523.25, 587.33, 659.25, 523.25, 440.0, 523.25, 587.33, 392.0],
    phraseB: [659.25, 587.33, 523.25, 440.0, 392.0, 440.0, 523.25, 587.33],
    beatSec: 0.64,
    warmthHz: 3600,
    padFilter: 1180,
    padVol: 0.022,
    melVol: 0.038,
    melDur: 0.54,
  },
  sunset: {
    chords: [
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [196.0, 246.94, 293.66, 329.63], // G6
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
    ],
    phraseA: [587.33, 523.25, 440.0, 392.0, 440.0, 523.25, 440.0, 392.0],
    phraseB: [659.25, 587.33, 523.25, 440.0, 392.0, 440.0, 523.25, 392.0],
    beatSec: 0.72,
    warmthHz: 2800,
    padFilter: 980,
    padVol: 0.023,
    melVol: 0.036,
    melDur: 0.94,
  },
  night: {
    chords: [
      [146.83, 220.0, 293.66, 329.63], // D5/9 (Slendro lullaby)
      [196.0, 246.94, 293.66, 392.0], // G5/6
      [164.81, 246.94, 293.66, 329.63], // Em7(no3)
      [220.0, 293.66, 329.63, 440.0], // Asus4
    ],
    phraseA: [440.0, 392.0, 329.63, 293.66, 329.63, 392.0, 329.63, 293.66],
    phraseB: [493.88, 440.0, 392.0, 329.63, 293.66, 329.63, 392.0, 293.66],
    beatSec: 0.84,
    warmthHz: 2100,
    padFilter: 760,
    padVol: 0.017,
    melVol: 0.025,
    melDur: 1.2,
  },
  rain: {
    chords: [
      [220.0, 261.63, 329.63, 392.0], // Am7 (Lo-fi hujan hangat)
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [164.81, 196.0, 246.94, 293.66], // Em7
    ],
    phraseA: [523.25, 440.0, 392.0, 329.63, 392.0, 440.0, 392.0, 329.63],
    phraseB: [587.33, 523.25, 440.0, 392.0, 329.63, 392.0, 440.0, 329.63],
    beatSec: 0.78,
    warmthHz: 1850,
    padFilter: 740,
    padVol: 0.019,
    melVol: 0.027,
    melDur: 1.08,
  },
  snow: {
    // Winter Harvest Moon: Fmaj7 - Dm7 - Bbmaj7 - C6 dengan denting celesta/kotak musik lembut
    chords: [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [146.83, 220.0, 261.63, 349.23], // Dm7
      [233.08, 293.66, 349.23, 440.0], // Bbmaj7
      [196.0, 261.63, 329.63, 392.0], // C/G
    ],
    phraseA: [698.46, 659.25, 587.33, 523.25, 587.33, 659.25, 523.25, 440.0],
    phraseB: [880.0, 783.99, 698.46, 659.25, 587.33, 659.25, 587.33, 523.25],
    beatSec: 0.76,
    warmthHz: 3400,
    padFilter: 960,
    padVol: 0.019,
    melVol: 0.028,
    melDur: 1.05,
  },
  market: {
    // Pasar RT 04: ritme marimba & keroncong akustik ceria hangat (di F/C)
    chords: [
      [174.61, 220.0, 261.63, 349.23], // F6
      [261.63, 329.63, 392.0, 440.0], // C6
      [233.08, 293.66, 349.23, 392.0], // Bb6
      [196.0, 261.63, 329.63, 392.0], // C/G
    ],
    phraseA: [698.46, 783.99, 659.25, 587.33, 523.25, 587.33, 659.25, 523.25],
    phraseB: [880.0, 783.99, 698.46, 659.25, 587.33, 659.25, 698.46, 523.25],
    beatSec: 0.54,
    warmthHz: 4100,
    padFilter: 1380,
    padVol: 0.021,
    melVol: 0.036,
    melDur: 0.44,
  },
  left_lot: {
    // Kebun & Danau: petikan gitar/kecapi pastoral & suling bambu santai (di G/D)
    chords: [
      [196.0, 246.94, 293.66, 392.0], // Gmaj
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [164.81, 246.94, 293.66, 392.0], // Em7
      [293.66, 369.99, 440.0, 523.25], // D7/9
    ],
    phraseA: [587.33, 659.25, 783.99, 659.25, 587.33, 493.88, 587.33, 440.0],
    phraseB: [783.99, 739.99, 659.25, 587.33, 493.88, 587.33, 659.25, 587.33],
    beatSec: 0.68,
    warmthHz: 3350,
    padFilter: 1120,
    padVol: 0.021,
    melVol: 0.033,
    melDur: 0.74,
  },
};

export function resolveBgmPhase(
  timeOfDay: number,
  isRaining: boolean,
  isSnowing = false,
  zone: AmbienceZone = 'kos'
): BgmPhase {
  if (isSnowing) return 'snow';
  if (isRaining) return 'rain';
  if (timeOfDay >= 18.5 || timeOfDay < 5.5) return 'night';
  if (zone === 'market') return 'market';
  if (zone === 'left_lot') return 'left_lot';
  if (timeOfDay >= 15.5) return 'sunset';
  if (timeOfDay < 11.5) return 'morning';
  return 'day';
}

export function getBgmPhaseConfig(phase: BgmPhase): PhaseProgression {
  return PROGRESSIONS[phase];
}

const LOOKAHEAD_SEC = 0.16;

/** Procedural Harvest-Moon & Nusantara cozy BGM (warm e-piano, marimba, kecapi, suling, celesta) with lookahead scheduler. */
export class BgmPlayer {
  private bgmTimer: number | null = null;
  private nextBgmTime = 0;
  private bgmStep = 0;
  private lastPhase: BgmPhase | null = null;
  private bgmPausedByVisibility = false;
  private bgmPausedByMenu = false;
  private bgmWasRunningBeforePause = false;

  private readonly core: AudioCore;
  private readonly mood: BgmMood;

  constructor(core: AudioCore, mood: BgmMood) {
    this.core = core;
    this.mood = mood;
  }

  /** Warm Rhodes / electric piano chord strummed softly with tine sparkle. */
  private playEpianoChord(
    chord: readonly number[],
    vol: number,
    dur: number,
    filterHz: number,
    delay: number,
    strumGap: number
  ) {
    for (let idx = 0; idx < chord.length; idx++) {
      const f = chord[idx];
      const d = delay + idx * strumGap;
      const pan = -0.24 + idx * 0.16;
      // Warm fundamental body
      this.core.tone(f, dur, 'sine', vol, d, undefined, true, filterHz, 'bgm', pan, 0.04, true);
      // Gentle chorus detune + soft electric-piano tine attack
      this.core.tone(f * 1.003, dur * 0.85, 'triangle', vol * 0.42, d + 0.005, undefined, true, filterHz * 0.9, 'bgm', -pan * 0.5, 0.05, true);
      this.core.tone(f * 2, Math.min(0.32, dur * 0.22), 'sine', vol * 0.22, d, undefined, true, filterHz * 1.4, 'bgm', pan, 0.01, false);
    }
  }

  /** Woody soft marimba / kolintang note with warm mallet transient. */
  private playMarimbaNote(freq: number, vol: number, dur: number, delay: number, pan: number) {
    this.core.tone(freq, dur, 'sine', vol, delay, undefined, true, 1800, 'bgm', pan, 0.006, true);
    // Classic marimba 4th harmonic wooden mallet knock (decays very quickly)
    this.core.tone(freq * 4, 0.05, 'sine', vol * 0.24, delay, undefined, true, 3200, 'bgm', pan, 0.003, false);
  }

  /** Petikan kecapi / gitar akustik hangat dengan harmonik halus. */
  private playKecapiPluck(freq: number, vol: number, dur: number, delay: number, pan: number) {
    this.core.tone(freq, dur, 'triangle', vol, delay, undefined, true, 1700, 'bgm', pan, 0.008, true);
    this.core.tone(freq * 2, dur * 0.42, 'sine', vol * 0.28, delay, undefined, true, 2400, 'bgm', pan, 0.006, true);
  }

  /** Delicate winter celesta / music-box bell chime ala Harvest Moon Winter. */
  private playCelestaBell(freq: number, vol: number, dur: number, delay: number, pan: number) {
    this.core.tone(freq, dur, 'sine', vol, delay, undefined, true, 3600, 'bgm', pan, 0.005, true);
    this.core.tone(freq * 2, dur * 0.55, 'sine', vol * 0.34, delay, undefined, true, 4200, 'bgm', pan * 0.8, 0.004, true);
    this.core.tone(freq * 3, dur * 0.26, 'sine', vol * 0.14, delay, undefined, true, 4800, 'bgm', -pan * 0.4, 0.003, false);
  }

  /** Getaran bambu angklung lembut (double-tap oktaf ringan khas pagi Nusantara). */
  private playAngklungShimmer(freq: number, vol: number, delay: number, pan: number) {
    this.core.tone(freq, 0.24, 'triangle', vol, delay, undefined, true, 1900, 'bgm', pan, 0.01, true);
    this.core.tone(freq * 2, 0.18, 'sine', vol * 0.4, delay + 0.01, undefined, true, 2600, 'bgm', pan, 0.008, true);
    this.core.tone(freq, 0.22, 'triangle', vol * 0.7, delay + 0.09, undefined, true, 1800, 'bgm', pan, 0.01, true);
  }

  /** Suling bambu lembut dengan sedikit grace-slide & hembusan napas halus. */
  private playSulingNote(freq: number, vol: number, dur: number, delay: number, pan: number) {
    this.core.tone(freq * 0.96, 0.09, 'sine', vol * 0.72, delay, freq, true, 1750, 'bgm', pan, 0.025, true);
    this.core.tone(freq, dur, 'sine', vol, delay + 0.06, freq * 1.004, true, 1650, 'bgm', pan, 0.04, true);
    this.core.tone(freq * 2, dur * 0.52, 'sine', vol * 0.15, delay + 0.08, undefined, true, 2200, 'bgm', pan, 0.05, true);
    this.core.noiseBurst(0.08, vol * 0.22, 'bandpass', freq * 1.4, 3.0, delay + 0.02, true, 'bgm', pan);
  }

  /** Gender / gamelan perunggu lembut untuk suasana malam yang tenang. */
  private playGenderNote(freq: number, vol: number, dur: number, delay: number, pan: number) {
    this.core.tone(freq, dur, 'sine', vol, delay, undefined, true, 1250, 'bgm', pan, 0.018, true);
    // Detune tipis 0.6% memberi kilau ombak perunggu khas gamelan tanpa keras
    this.core.tone(freq * 1.006, dur * 0.85, 'sine', vol * 0.55, delay + 0.01, undefined, true, 1150, 'bgm', -pan * 0.6, 0.02, true);
    this.core.tone(freq * 2.01, dur * 0.3, 'triangle', vol * 0.16, delay, undefined, true, 2100, 'bgm', pan, 0.01, false);
  }

  /** Ritme cuk/cak keroncong ringan untuk suasana siang santai. */
  private playCukChord(chord: readonly number[], delay: number) {
    for (let i = 1; i < chord.length; i++) {
      this.core.tone(chord[i] * 2, 0.15, 'triangle', 0.011, delay + i * 0.014, undefined, true, 1750, 'bgm', 0.28, 0.006, false);
    }
  }

  /** Gentle warm bass foundation (upright bass / Gong Kempul at night). */
  private playGentleBass(rootFreq: number, dur: number, vol: number, delay: number, isGong = false) {
    const bassFreq = rootFreq * 0.5;
    if (isGong) {
      this.core.tone(bassFreq, dur, 'sine', vol, delay, bassFreq * 0.992, true, 240, 'bgm', 0, 0.06, true);
      this.core.tone(bassFreq * 2, dur * 0.5, 'sine', vol * 0.22, delay + 0.02, undefined, true, 420, 'bgm', 0, 0.05, true);
      return;
    }
    this.core.tone(bassFreq, dur, 'sine', vol, delay, undefined, true, 310, 'bgm', -0.08, 0.025, false);
    this.core.tone(bassFreq * 2, Math.min(0.45, dur * 0.35), 'triangle', vol * 0.2, delay, undefined, true, 460, 'bgm', -0.08, 0.015, false);
  }

  start() {
    if (this.bgmTimer !== null) return;
    // Lookahead scheduler (25ms tick scheduling 160ms ahead on AudioContext clock — zero rhythm drift under heavy frames!)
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
        const phase = resolveBgmPhase(
          this.mood.timeOfDay,
          this.mood.isRaining,
          Boolean(this.mood.isSnowing),
          this.mood.zone ?? 'kos'
        );
        const prog = PROGRESSIONS[phase];
        if (phase !== this.lastPhase) {
          this.lastPhase = phase;
          this.core.setBgmWarmth(prog.warmthHz);
        }
        const bar = Math.floor(this.bgmStep / 4) % prog.chords.length;
        const beat = this.bgmStep % 4;
        const chord = prog.chords[bar];
        const usePhraseB = Math.floor(this.bgmStep / 16) % 2 === 1;
        const mel = usePhraseB ? prog.phraseB : prog.phraseA;
        const note = mel[this.bgmStep % mel.length];

        if (beat === 0) {
          const strumGap = phase === 'night' || phase === 'rain' || phase === 'snow' ? 0.075 : 0.042;
          this.playEpianoChord(
            chord,
            prog.padVol,
            phase === 'night' || phase === 'snow' ? 2.6 : 2.15,
            prog.padFilter,
            delay,
            strumGap
          );
          if (phase === 'night' && bar === 0) {
            this.playGentleBass(chord[0], 3.3, 0.044, delay, true);
          } else {
            this.playGentleBass(chord[0], 1.95, phase === 'rain' || phase === 'snow' ? 0.032 : 0.038, delay);
          }
        }

        // Phase-specific arrangement & melodic voices
        if (phase === 'morning') {
          if (beat === 0 || beat === 2) {
            this.playKecapiPluck(note, prog.melVol, prog.melDur, delay + 0.02, -0.2);
          } else if (beat === 1) {
            this.playMarimbaNote(chord[2], prog.melVol * 0.56, 0.34, delay + 0.02, 0.16);
          } else if (beat === 3) {
            this.playAngklungShimmer(note, prog.melVol * 0.72, delay + 0.03, 0.28);
          }
        } else if (phase === 'day') {
          if (beat === 1 || beat === 3) {
            this.playCukChord(chord, delay + 0.02);
          }
          if (beat === 2) {
            this.playGentleBass(chord[1], 0.58, 0.03, delay);
            this.playMarimbaNote(note, prog.melVol * 0.85, prog.melDur, delay + 0.015, 0.2);
          } else if (beat === 0 || beat === 3) {
            this.playKecapiPluck(note, prog.melVol, prog.melDur, delay + 0.015, -0.18);
          }
        } else if (phase === 'sunset') {
          if (beat === 2) {
            this.playKecapiPluck(chord[chord.length - 1], 0.017, 0.72, delay + 0.04, -0.24);
          }
          if (beat === 0 || beat === 2) {
            this.playSulingNote(note, prog.melVol, prog.melDur, delay + 0.03, 0.18);
          } else if (beat === 3 && bar % 2 === 1) {
            this.playMarimbaNote(chord[1] * 2, 0.015, 0.45, delay + 0.03, 0.26);
          }
        } else if (phase === 'night') {
          // Sparse peaceful Javanese gender melody so night crickets breathe naturally
          if (beat === 0 || (beat === 2 && bar % 2 === 0)) {
            this.playGenderNote(note, prog.melVol, prog.melDur, delay + 0.04, beat === 0 ? -0.24 : 0.24);
          }
        } else if (phase === 'market') {
          // Pasar RT 04: marimba ceria + cuk keroncong ringan
          if (beat === 1 || beat === 3) {
            this.playCukChord(chord, delay + 0.015);
          }
          if (beat === 0 || beat === 2) {
            this.playMarimbaNote(note, prog.melVol, prog.melDur, delay + 0.015, beat === 0 ? -0.18 : 0.22);
          } else if (beat === 3) {
            this.playAngklungShimmer(note, prog.melVol * 0.62, delay + 0.02, 0.24);
          }
        } else if (phase === 'left_lot') {
          // Kebun & Danau: petikan kecapi pastoral + suling bambu teduh
          if (beat === 0 || beat === 2) {
            this.playKecapiPluck(note, prog.melVol, prog.melDur, delay + 0.02, -0.2);
          } else if (beat === 1 && bar % 2 === 0) {
            this.playSulingNote(note, prog.melVol * 0.85, prog.melDur * 1.15, delay + 0.03, 0.2);
          } else if (beat === 3) {
            this.playMarimbaNote(chord[2], prog.melVol * 0.5, 0.36, delay + 0.02, 0.16);
          }
        } else if (phase === 'snow') {
          // Sparkling Harvest Moon winter music-box / celesta melody
          if (beat === 0 || beat === 2) {
            this.playCelestaBell(note, prog.melVol, prog.melDur, delay + 0.02, beat === 0 ? -0.24 : 0.24);
          } else if (beat === 3 && bar % 2 === 0) {
            this.playCelestaBell(chord[chord.length - 1] * 2, prog.melVol * 0.52, 0.75, delay + 0.04, 0.32);
          }
        } else {
          // Rain: mellow lo-fi suling + soft marimba raindrop plucks
          if (beat === 0) {
            this.playSulingNote(note, prog.melVol, prog.melDur, delay + 0.04, 0.16);
          } else if (beat === 2) {
            this.playMarimbaNote(note, prog.melVol * 0.72, 0.65, delay + 0.03, -0.22);
          }
        }

        this.bgmStep++;
        this.nextBgmTime += prog.beatSec;
      }
    }, 25);
  }

  /** Hentikan sementara BGM & AudioContext saat menu Pause dibuka, lalu lanjutkan saat ditutup. */
  setGamePaused(paused: boolean) {
    if (paused === this.bgmPausedByMenu) return;
    this.bgmPausedByMenu = paused;
    this.core.gamePaused = paused;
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
    this.lastPhase = null;
    this.nextBgmTime = 0;
    this.bgmStep = 0;
  }
}
