import { signatureNote, VillageArrangement } from './kampungMusic.ts';
import type { AudioBackgroundSource, AudioCore } from './core.ts';
import type { AmbienceZone } from './ambience.ts';
import { getBgmBar, getBgmMelodyNote, getBgmPhaseConfig, type BgmPhase } from './bgmScore.ts';
export { getBgmPhaseConfig, type BgmPhase, type PhaseProgression } from './bgmScore.ts';

/** Read-only view of the world state the music follows. */
export interface BgmMood {
  readonly timeOfDay: number;
  readonly isRaining: boolean;
  readonly isSnowing?: boolean;
  readonly zone?: AmbienceZone;
}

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

const LOOKAHEAD_SEC = 0.16;

/** Original procedural KosKita Nusantara BGM with lookahead scheduler. */
export class BgmPlayer {
  readonly arrangement = new VillageArrangement();
  private zone: AmbienceZone = 'kos';
  private festival = false;
  private energy = 0;
  private fadeIn = false;
  private bgmTimer: number | null = null;
  private nextBgmTime = 0;
  private loadingKos = false;
  private cinematic = false;
  setCinematic(active: boolean) {
    this.cinematic = active;
    if (active) this.stopScheduler();
    else this.startScheduler();
  }
  private bgmStep = 0;
  private lastPhase: BgmPhase | null = null;
  // Playback intent survives independent menu and background blockers.
  private bgmRequested = false;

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
      // Soft upper partial, leaving the foreground to acoustic-inspired voices.
      this.core.tone(f * 2, Math.min(0.48, dur * 0.3), 'sine', vol * 0.2, d, undefined, true, filterHz * 1.4, 'bgm', pan, 0.015, false);
    }
  }

  /** Woody soft marimba / kolintang note with warm mallet transient. */
  private playMarimbaNote(freq: number, vol: number, dur: number, delay: number, pan: number) {
    this.core.tone(freq, dur, 'sine', vol, delay, undefined, true, 1800, 'bgm', pan, 0.006, true);
    // Classic marimba 4th harmonic wooden mallet knock (decays very quickly)
    this.core.tone(freq * 3.98, 0.085, 'sine', vol * 0.32, delay, undefined, true, 4400, 'bgm', pan, 0.003, false);
  }

  /** Petikan kecapi / gitar akustik hangat dengan harmonik halus. */
  private playKecapiPluck(freq: number, vol: number, dur: number, delay: number, pan: number) {
    this.core.tone(freq, dur, 'triangle', vol, delay, undefined, true, 1700, 'bgm', pan, 0.008, true);
    this.core.tone(freq * 2, dur * 0.38, 'sine', vol * 0.32, delay, undefined, true, 3000, 'bgm', pan, 0.004, false);
    this.core.tone(freq * 3.01, 0.08, 'sine', vol * 0.19, delay, undefined, true, 3800, 'bgm', pan, 0.002, false);
  }

  /** Delicate winter celesta / music-box bell chime. */
  private playCelestaBell(freq: number, vol: number, dur: number, delay: number, pan: number) {
    this.core.tone(freq, dur, 'sine', vol, delay, undefined, true, 3600, 'bgm', pan, 0.005, true);
    this.core.tone(freq * 2, dur * 0.55, 'sine', vol * 0.34, delay, undefined, true, 4200, 'bgm', pan * 0.8, 0.004, true);
    this.core.tone(freq * 3, dur * 0.26, 'sine', vol * 0.14, delay, undefined, true, 4800, 'bgm', -pan * 0.4, 0.003, false);
  }

  /** Getaran bambu angklung lembut (double-tap oktaf ringan khas pagi Nusantara). */
  private playAngklungShimmer(freq: number, vol: number, delay: number, pan: number) {
    this.core.tone(freq, 0.24, 'triangle', vol, delay, undefined, true, 1900, 'bgm', pan, 0.01, true);
    this.core.tone(freq * 2, 0.18, 'sine', vol * 0.4, delay + 0.01, undefined, true, 2600, 'bgm', pan, 0.008, true);
    this.core.tone(freq * 1.004, 0.20, 'triangle', vol * 0.64, delay + 0.11, undefined, true, 2200, 'bgm', pan, 0.008, true);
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
    this.core.tone(freq * 2.73, dur * 0.24, 'sine', vol * 0.21, delay, undefined, true, 3200, 'bgm', pan, 0.006, false);
  }

  /** Ritme cuk/cak keroncong ringan untuk suasana siang santai. */
  private playCukChord(chord: readonly number[], delay: number) {
    for (let i = 1; i < chord.length; i++) {
      this.core.tone(chord[i] * 2, 0.15, 'triangle', 0.011, delay + i * 0.014, undefined, true, 1750, 'bgm', 0.28, 0.006, false);
    }
  }

  /** Soft pitched drum accent, no sampled asset or per-frame oscillator. */
  private playKendang(low: boolean, delay: number) {
    const freq = low ? 125 : 238;
    this.core.tone(freq, low ? 0.16 : 0.075, 'sine', 0.024, delay, freq * 0.65, true, 750, 'bgm', 0.08, 0.004, false);
    this.core.noiseBurst(0.045, 0.012, 'bandpass', low ? 480 : 1100, 1.2, delay, true, 'bgm', 0.08);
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

  private playSeasonLead(season: VillageArrangement['season'], note: number, volume: number, dur: number, delay: number) {
    switch (season) {
      case 'spring': this.playAngklungShimmer(note, volume, delay, 0.16); break;
      case 'summer': this.playKecapiPluck(note, volume, dur, delay, -0.18); break;
      case 'autumn': this.playSulingNote(note, volume, dur, delay, 0.14); break;
      case 'winter': this.playGenderNote(note, volume, dur, delay, -0.12); break;
    }
  }

  start() {
    this.bgmRequested = true;
    this.startScheduler();
  }

  setLoadingKos(active: boolean): void {
    // Web Audio terus berjalan saat kompilasi shader menahan timer JavaScript.
    this.loadingKos = active;
  }

  private startScheduler(): void {
    if (this.cinematic || !this.bgmRequested || this.core.playbackBlocked ||
        this.bgmTimer !== null || typeof window === 'undefined') return;
    // Jadwalkan dengan jam AudioContext, termasuk saat menunggu shader.
    this.bgmTimer = window.setInterval(() => {
      if (this.core.playbackBlocked || this.core.settings.muted || this.core.settings.bgm <= 0.01 ||
          !this.core.ctx || this.core.ctx.state !== 'running') {
        return;
      }
      const now = this.core.ctx.currentTime;
      if (this.nextBgmTime < now - 0.5) this.nextBgmTime = now + 0.05;
      const ahead = this.loadingKos ? 9 : LOOKAHEAD_SEC;
      while (this.nextBgmTime < now + ahead) {
        const delay = Math.max(0, this.nextBgmTime - now);
        const requestedPhase = resolveBgmPhase(
          this.mood.timeOfDay,
          this.mood.isRaining,
          Boolean(this.mood.isSnowing),
          this.mood.zone ?? 'kos'
        );
        // Finish the current bar before changing key/tempo; begin the new theme on its downbeat.
        const music = this.arrangement;
        const zone = this.mood.zone ?? 'kos';
        const change = requestedPhase !== this.lastPhase || zone !== this.zone || music.festival !== this.festival;
        if (this.lastPhase === null || (change && this.bgmStep % 4 === 0)) {
          this.fadeIn = this.lastPhase !== null;
          this.zone = zone;
          this.festival = music.festival;
          this.lastPhase = requestedPhase;
          this.bgmStep = 0;
          this.core.setBgmWarmth(getBgmPhaseConfig(requestedPhase).warmthHz);
        }
        const phase = this.lastPhase;
        const prog = getBgmPhaseConfig(phase);
        const bar = getBgmBar(this.bgmStep);
        const phraseBar = Math.floor(this.bgmStep / 4) % 8;
        const bridge = this.bgmStep >= 64 && this.bgmStep < 96;
        const beat = this.bgmStep % 4;
        if (beat === 0) this.energy += ((music.active ? 1 : 0) - this.energy) * 0.6;
        const step = this.bgmStep;
        this.bgmStep = (step + 1) % 136;
        this.nextBgmTime += prog.beatSec * (1 - this.energy * 0.045);
        // Two bars of environmental sound after both songs, including natural note tails.
        if (step >= 128) continue;
        const song = music.songAt(step, this.zone, this.festival);
        const festival = this.festival && step < 32;
        const chord = song ? song.chords[Math.floor(step / 4) % 8] : prog.chords[bar];
        const note = song ? song.notes[step % 32]
          : step < 8 ? signatureNote(phase, step) : getBgmMelodyNote(prog, step);
        const fade = change && step > 0 ? 1 - beat * 0.19 : step >= 124 ? (128 - step) / 5
          : this.fadeIn && step < 4 ? 0.55 + beat * 0.15 : 1;
        if (step === 127) this.fadeIn = true;
        const soft = phase === 'night' || phase === 'rain' || phase === 'snow';
        const accent = beat === 0 ? 1 : beat === 2 ? 0.87 : 0.72;
        const expression = fade * (0.84 + this.energy * 0.16);
        const volume = prog.melVol * accent * (bridge ? 0.87 : 1) * expression;
        // Move selected notes onto swung eighths without adding more voices.
        const lively = phase === 'day' || phase === 'market' || phase === 'morning';
        const pickup = lively && ((beat === 1 && phraseBar % 2 === 0) ||
          (beat === 3 && phraseBar % 4 === 1));
        const leadDelay = delay + (pickup ? prog.beatSec * 0.55 : beat % 2 === 1 ? 0.045 : 0.012);

        if (beat === 0) {
          this.playEpianoChord(chord, prog.padVol * fade, prog.beatSec * 3.4, prog.padFilter, delay, soft ? 0.07 : 0.045);
          this.playGentleBass(chord[0], prog.beatSec * (lively ? 1.9 : 2.8), (soft ? 0.029 : 0.036) * fade, delay, phase === 'night' && bar === 0);
        }

        // Completed chapters unlock a quiet answering voice, then a second bass accent.
        if (music.chapters >= 3 && beat === 2 && phraseBar % 2 === 1 && fade === 1) {
          this.playMarimbaNote(chord[2], 0.012, 0.36, delay + prog.beatSec * 0.55, 0.28);
        }
        if (music.chapters >= 7 && beat === 3 && phraseBar % 4 === 2 && !soft && fade === 1) {
          this.playGentleBass(chord[1], 0.32, 0.018, delay);
        }

        if (festival) {
          if (beat === 0 || beat === 2) this.playKendang(beat === 0, delay);
          if (note) this.playAngklungShimmer(note, volume, leadDelay, 0.14);
        } else if (step < 8 || song) {
          if (step < 4 && note && !soft) this.playAngklungShimmer(note, volume, leadDelay, 0.12);
          else if (note) this.playSeasonLead(music.season, note, volume, prog.melDur, leadDelay);
          if (!soft && this.energy > 0.5 && beat === 2 && fade === 1) this.playKendang(false, delay);
        } else if (step >= 24 && step < 32) {
          if (note) this.playSeasonLead(music.season, note, volume, prog.melDur, leadDelay);
        } else if (phase === 'morning') {
          if (note > 0) {
            if (beat === 3 || (bridge && beat === 0)) this.playAngklungShimmer(note, volume, leadDelay, 0.20);
            else this.playKecapiPluck(note, volume, prog.melDur, leadDelay, -0.18);
          }
          if (beat === 2) {
            if (phraseBar % 2) this.playGentleBass(chord[1], 0.46, 0.022, delay);
            else this.playMarimbaNote(chord[2], 0.015, 0.38, delay + prog.beatSec * 0.55, 0.23);
          }
        } else if (phase === 'day' || phase === 'market') {
          // Interlocking cuk/cak and low kendang-like accents, restrained for long sessions.
          const turnaround = phraseBar % 4 === 3;
          if ((beat === 1 || beat === 3) && !(bridge && beat === 1) && (this.energy > 0.4 || beat === 3)) {
            this.playCukChord(chord, delay + (pickup ? 0 : prog.beatSec * 0.55));
          }
          if (beat === 2) this.playGentleBass(chord[1], 0.42, 0.024, delay);
          if (beat === 0) this.playKendang(true, delay + 0.018);
          if (beat === (turnaround ? 3 : 2)) {
            this.playKendang(false, delay + (phase === 'market' && !turnaround ? prog.beatSec * 0.55 : 0.018));
          }
          if (note > 0) {
            if ((phase === 'market' && beat === 3) || (bridge && beat === 0)) this.playAngklungShimmer(note, volume, leadDelay, 0.23);
            else if (phase === 'market' || beat === 2) this.playMarimbaNote(note, volume, prog.melDur, leadDelay, 0.16);
            else this.playKecapiPluck(note, volume, prog.melDur, leadDelay, -0.18);
          }
        } else if (phase === 'sunset' || phase === 'left_lot') {
          if (beat === 1 || beat === 3) this.playKecapiPluck(chord[2], 0.014, 0.55, delay + 0.12, -0.22);
          if (note > 0) {
            if ((phase === 'left_lot' && phraseBar % 2 === 0) || (bridge && beat !== 0)) this.playKecapiPluck(note, volume, prog.melDur, leadDelay, -0.18);
            else this.playSulingNote(note, volume, prog.melDur, leadDelay, 0.18);
          }
        } else if (phase === 'night') {
          if (note > 0) this.playGenderNote(note, volume, prog.melDur, leadDelay, beat === 0 ? -0.22 : 0.22);
        } else if (phase === 'snow') {
          if (note > 0) this.playCelestaBell(note, volume, prog.melDur, leadDelay, beat === 0 ? -0.22 : 0.22);
        } else if (note > 0) {
          if (beat === 0) this.playSulingNote(note, volume, prog.melDur, leadDelay, 0.16);
          else this.playMarimbaNote(note, volume * 0.85, 0.65, leadDelay, -0.22);
        }
      }
    }, 25);
  }

  private stopScheduler(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    // AudioContext tertunda juga membekukan nada yang sudah dijadwalkan.
  }

  private syncPlaybackState(): void {
    if (this.core.playbackBlocked) {
      this.stopScheduler();
      this.core.suspendIfNeeded();
    } else {
      this.core.resumeIfNeeded();
      this.startScheduler();
    }
  }

  /** Pause menu is independent of browser/native background. */
  setGamePaused(paused: boolean) {
    this.core.gamePaused = paused;
    this.syncPlaybackState();
  }

  /** Stop scheduling while the tab/app is in background to save battery. */
  pauseForBackground(source: AudioBackgroundSource = 'native') {
    this.core.setBackgrounded(true, source);
    this.syncPlaybackState();
  }

  /** Resume only if the game has no remaining pause or visibility blocker. */
  resumeFromBackground(source: AudioBackgroundSource = 'native') {
    this.core.setBackgrounded(false, source);
    this.syncPlaybackState();
  }

  /** Stop the scheduler and forget playback intent when the page is closed. */
  dispose() {
    this.bgmRequested = false;
    this.nextBgmTime = 0;
    this.loadingKos = false;
    this.stopScheduler();
    this.energy = 0;
    this.fadeIn = false;
    this.lastPhase = null;
    this.bgmStep = 0;
  }
}
