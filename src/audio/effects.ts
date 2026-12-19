import type { AudioCore, FootstepSurface } from './core.ts';

/** Profil suara guntur prosedural berdasarkan jarak kilat (0 = dekat, 1 = jauh). */
export interface ThunderProfile {
  delay: number;
  volume: number;
  pan: number;
  crackFreq: number;
  rumbleFreq: number;
  rumbleDuration: number;
  lowpassFreq: number;
  subFreq: number;
  subVolume: number;
}

export function buildThunderProfile(distance: number, pan = 0): ThunderProfile {
  const d = Math.max(0, Math.min(1, Number.isFinite(distance) ? distance : 0.5));
  const p = Math.max(-0.85, Math.min(0.85, Number.isFinite(pan) ? pan : 0));
  const falloff = 1 - d * 0.62;
  const rumbleFreq = 900 - d * 330;
  return {
    delay: 0.25 + d * 2.1,
    volume: falloff,
    pan: p,
    crackFreq: 1900 - d * 550,
    rumbleFreq,
    rumbleDuration: 1.5 + d * 0.8,
    lowpassFreq: Math.max(70, rumbleFreq - 650),
    subFreq: 72 - d * 22,
    subVolume: 0.04 * falloff,
  };
}

/** One-shot gameplay sound effects. */
export class SoundEffects {
  protected readonly core: AudioCore;

  constructor(core: AudioCore) {
    this.core = core;
  }

  playFootstep(surface: FootstepSurface = 'tile') {
    if (surface === 'tile') {
      this.core.noiseBurst(0.055, 0.07, 'bandpass', 1150 + Math.random() * 220, 2.2);
      this.core.tone(135 + Math.random() * 20, 0.045, 'triangle', 0.04, 0, 75);
    } else if (surface === 'grass') {
      this.core.noiseBurst(0.075, 0.065, 'bandpass', 780 + Math.random() * 180, 1.2);
    } else {
      // Asphalt / sidewalk
      this.core.noiseBurst(0.06, 0.085, 'bandpass', 920 + Math.random() * 180, 1.6);
      this.core.tone(110 + Math.random() * 15, 0.05, 'sine', 0.045, 0, 62);
    }
  }

  /** Realistic 3-tap hollow wooden door knock (tok-tok-tok!) */
  playKnock() {
    for (let i = 0; i < 3; i++) {
      const d = i * 0.145;
      this.core.tone(240 + i * 8, 0.075, 'triangle', 0.14, d, 115, false, 650);
      this.core.noiseBurst(0.04, 0.12, 'bandpass', 580, 2.4, d);
    }
  }

  /** Crisp wall light switch mechanical click (ceklek!) */
  playSwitch(on: boolean) {
    this.core.noiseBurst(0.025, 0.16, 'highpass', 1800, 1.5, 0);
    this.core.tone(on ? 920 : 640, 0.035, 'triangle', 0.11, 0, on ? 1280 : 420);
  }

  /** Pleasant 2-tone WhatsApp notification pop */
  playWhatsapp() {
    this.core.tone(660, 0.085, 'sine', 0.11, 0, 740);
    this.core.tone(988, 0.16, 'sine', 0.12, 0.075);
  }

  /** Warm Animal-Crossing / Warung-Life style friendly NPC vocal blip */
  playNpcVoice(gender: 'male' | 'female' = 'male', mood: 'happy' | 'angry' | 'neutral' = 'neutral') {
    const base = gender === 'female' ? 360 : 215;
    const mult = mood === 'happy' ? 1.12 : mood === 'angry' ? 0.88 : 1.0;
    const syllables = mood === 'angry' ? 2 : 3;
    for (let i = 0; i < syllables; i++) {
      const f = base * mult * (0.94 + Math.random() * 0.18);
      const slide = mood === 'happy' ? f * 1.12 : mood === 'angry' ? f * 0.86 : f * 1.03;
      this.core.tone(f, 0.075, 'triangle', 0.085, i * 0.075, slide, false, 1100);
    }
  }

  /** Bubbly laundry washing start SFX */
  playLaundryWash() {
    this.core.noiseBurst(0.28, 0.14, 'bandpass', 620, 1.8, 0);
    this.core.tone(280, 0.14, 'sine', 0.08, 0.04, 460);
    this.core.tone(360, 0.16, 'sine', 0.08, 0.14, 580);
  }

  playCash() {
    // Crisp metallic coin clink + register bell
    this.core.noiseBurst(0.04, 0.1, 'highpass', 3200, 1.5, 0);
    this.core.tone(1046.5, 0.11, 'triangle', 0.14, 0);
    this.core.tone(1318.5, 0.16, 'triangle', 0.15, 0.065);
    this.core.tone(2093.0, 0.28, 'sine', 0.11, 0.13);
  }

  playClick() {
    this.core.noiseBurst(0.018, 0.07, 'highpass', 2200, 1.4, 0);
    this.core.tone(560, 0.042, 'triangle', 0.075, 0, 680);
  }

  playDoor(open: boolean) {
    // Latch click + warm wooden swing
    this.core.noiseBurst(0.03, 0.11, 'bandpass', 1400, 2.0, 0);
    this.core.tone(open ? 190 : 250, 0.16, 'triangle', 0.09, 0.02, open ? 285 : 145, false, 520);
    if (!open) {
      // Soft wooden close thud
      this.core.tone(110, 0.09, 'sine', 0.12, 0.14, 58);
    }
  }

  playSweep() {
    // Realistic soft broom bristle swoosh (srek-srek!)
    this.core.noiseBurst(0.16, 0.16, 'bandpass', 1350, 1.1, 0);
    this.core.noiseBurst(0.18, 0.15, 'bandpass', 1550, 1.1, 0.15);
  }

  playRepair() {
    // Tool ratchet clicks + bright done chime
    this.core.noiseBurst(0.035, 0.14, 'bandpass', 1900, 2.2, 0);
    this.core.noiseBurst(0.035, 0.14, 'bandpass', 2200, 2.2, 0.09);
    this.core.tone(523.25, 0.11, 'triangle', 0.11, 0.16);
    this.core.tone(783.99, 0.18, 'triangle', 0.12, 0.24);
    this.core.tone(1046.5, 0.24, 'sine', 0.1, 0.32);
  }

  /** Realistic Indonesian vehicle horn — clearly distinct between motor (high sharp beep) & mobil (deep dual-tone) */
  public playHorn(kind: 'car' | 'motor' = 'car') {
    if (kind === 'motor') {
      // High, punchy Indonesian scooter/motor horn (TIIIT-TIIT!)
      this.core.tone(860, 0.12, 'square', 0.13, 0, 845, false, 2200);
      this.core.tone(1720, 0.12, 'triangle', 0.06, 0, 1690, false, 2800);
      this.core.tone(860, 0.19, 'square', 0.14, 0.16, 835, false, 2200);
      this.core.tone(1720, 0.19, 'triangle', 0.06, 0.16, 1670, false, 2800);
    } else {
      // Deep, rich dual-tone Indonesian car/MPV horn (TIIIIN-TIIIIN!!)
      this.core.tone(330, 0.18, 'sawtooth', 0.14, 0, 326, false, 1050);
      this.core.tone(415, 0.18, 'sawtooth', 0.13, 0, 411, false, 1150);
      this.core.tone(330, 0.42, 'sawtooth', 0.15, 0.22, 324, false, 1050);
      this.core.tone(415, 0.42, 'sawtooth', 0.14, 0.22, 409, false, 1150);
    }
  }

  /** Crisp frying-oil sizzle & charcoal grill crackle for Warung Tenda cooking */
  public playSizzle(kind: 'fry' | 'fan' = 'fry') {
    if (!this.core.ctx || this.core.settings.muted) return;
    if (kind === 'fry') {
      this.core.noiseBurst(0.55, 0.085, 'highpass', 2400, 0.9, 0, false);
      this.core.noiseBurst(0.42, 0.055, 'bandpass', 4200, 1.4, 0.06, false);
    } else {
      // Bamboo fan whoosh + ember crackle
      this.core.noiseBurst(0.28, 0.075, 'bandpass', 900, 0.8, 0, false);
      this.core.noiseBurst(0.18, 0.05, 'highpass', 3200, 1.1, 0.08, false);
    }
  }

  playAlert() {
    this.core.tone(520, 0.12, 'sine', 0.1, 0);
    this.core.tone(390, 0.18, 'sine', 0.1, 0.13);
  }

  /** Ceria arpeggio naik (C-E-G-C) untuk perayaan kecil, mis. semua tugas harian tuntas. */
  playCheer() {
    this.core.tone(523.25, 0.12, 'triangle', 0.13, 0);
    this.core.tone(659.25, 0.12, 'triangle', 0.13, 0.1);
    this.core.tone(783.99, 0.14, 'triangle', 0.13, 0.2);
    this.core.tone(1046.5, 0.2, 'triangle', 0.14, 0.3);
    this.core.tone(1318.51, 0.34, 'sine', 0.1, 0.42);
    this.core.noiseBurst(0.08, 0.04, 'highpass', 5200, 1.4, 0.42);
  }

  /**
   * Guntur lembut prosedural dari AudioCore. `distance` 0..1: 0 = dekat (lebih
   * keras, crack singkat, jeda pendek), 1 = jauh (lirih, gemuruh dalam, jeda lama).
   */
  playThunder(distance = 0.5, pan = 0) {
    const p = buildThunderProfile(distance, pan);
    this.core.noiseBurst(0.14, 0.09 * p.volume, 'bandpass', p.crackFreq, 1.35, p.delay, false, 'ambience', p.pan);
    this.core.noiseBurst(0.38, 0.085 * p.volume, 'bandpass', p.rumbleFreq, 0.9, p.delay + 0.06, false, 'ambience', p.pan);
    this.core.noiseBurst(
      p.rumbleDuration,
      0.15 * p.volume,
      'lowpass',
      p.lowpassFreq,
      0.8,
      p.delay + 0.12,
      false,
      'ambience',
      p.pan
    );
    this.core.tone(
      p.subFreq,
      p.rumbleDuration * 0.85,
      'sine',
      p.subVolume,
      p.delay + 0.14,
      p.subFreq * 0.55,
      false,
      150,
      'ambience',
      p.pan
    );
  }

  /** Lonceng angin teras: dua denting logam lembut "ting-ting" prosedural dari AudioCore. */
  playWindChime(volume = 1) {
    const v = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 1));
    if (v <= 0) return;
    const pitch = 0.98 + Math.random() * 0.04;
    // Denting pertama ("ting") lalu denting kedua sedikit lebih tinggi & lirih ("ting").
    this.core.tone(1568 * pitch, 0.22, 'sine', 0.055 * v, 0);
    this.core.tone(2349 * pitch, 0.16, 'triangle', 0.02 * v, 0);
    this.core.tone(1661 * pitch, 0.2, 'sine', 0.045 * v, 0.15);
    this.core.tone(2489 * pitch, 0.15, 'triangle', 0.016 * v, 0.15);
    this.core.noiseBurst(0.025, 0.025 * v, 'highpass', 5200, 1.2, 0);
  }

  playBell() {
    this.core.tone(784, 0.15, 'sine', 0.11, 0);
    this.core.tone(1046.5, 0.3, 'sine', 0.11, 0.12);
  }

  playPlace() {
    // Solid wood placement thud + cozy pop
    this.core.tone(145, 0.09, 'sine', 0.15, 0, 72);
    this.core.noiseBurst(0.04, 0.1, 'bandpass', 720, 1.5, 0);
    this.core.tone(540, 0.13, 'triangle', 0.1, 0.055, 680);
  }
}
