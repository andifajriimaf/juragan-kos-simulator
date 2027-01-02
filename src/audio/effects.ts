import { rewardNotes } from './kampungMusic.ts';
import type { AudioCore, FootstepSurface } from './core.ts';
import { triggerHaptic } from '../ui/settings/touchControlsPref.ts';

/** Tingkat notifikasi antrean yang punya bunyi sendiri (susunan sama dengan NotificationLevel di UI). */
export type NotificationSfxLevel = 'sukses' | 'info' | 'peringatan' | 'mendesak' | 'kritis' | 'pencapaian';

/** Jarak minimum antar bunyi notifikasi per tingkat supaya beberapa toast beruntun tidak menumpuk. */
const NOTIF_SFX_COOLDOWN_MS: Readonly<Record<NotificationSfxLevel, number>> = {
  sukses: 700,
  info: 700,
  peringatan: 1500,
  mendesak: 1500,
  kritis: 0,
  pencapaian: 2000,
};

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
  private readonly lastNotifSfxAt: Partial<Record<NotificationSfxLevel, number>> = {};

  constructor(core: AudioCore) {
    this.core = core;
  }

  playFootstep(surface: FootstepSurface = 'tile') {
    if (surface === 'tile') {
      this.core.noiseBurst(0.048, 0.062, 'bandpass', 1200 + Math.random() * 240, 2.3);
      this.core.tone(150 + Math.random() * 22, 0.042, 'triangle', 0.038, 0, 78, false, 620);
    } else if (surface === 'grass') {
      this.core.noiseBurst(0.085, 0.062, 'bandpass', 760 + Math.random() * 190, 1.15);
      this.core.tone(86 + Math.random() * 14, 0.045, 'sine', 0.028, 0.008, 52, false, 240);
    } else {
      // Asphalt / sidewalk
      this.core.noiseBurst(0.058, 0.08, 'bandpass', 940 + Math.random() * 190, 1.6);
      this.core.tone(114 + Math.random() * 16, 0.048, 'sine', 0.044, 0, 60, false, 360);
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
    this.core.noiseBurst(0.025, 0.15, 'highpass', 1800, 1.5, 0);
    this.core.tone(on ? 920 : 640, 0.035, 'triangle', 0.11, 0, on ? 1280 : 420);
  }

  /** Warm cozy 2-tone marimba/waterdrop WhatsApp notification pop */
  playWhatsapp() {
    this.core.tone(698.46, 0.09, 'sine', 0.105, 0, 783.99, false, 2400, 'sfx', -0.06, 0.006, true);
    this.core.tone(1046.5, 0.2, 'sine', 0.115, 0.075, undefined, false, 2800, 'sfx', 0.06, 0.006, true);
    this.core.tone(2093.0, 0.12, 'sine', 0.035, 0.078, undefined, false, 3800, 'sfx', 0.06, 0.004, true);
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
    this.core.noiseBurst(0.28, 0.13, 'bandpass', 620, 1.8, 0);
    this.core.tone(280, 0.14, 'sine', 0.08, 0.04, 460, false, 1400, 'sfx', 0, 0.008, true);
    this.core.tone(360, 0.16, 'sine', 0.08, 0.14, 580, false, 1600, 'sfx', 0, 0.008, true);
  }

  /** Natural metallic coin clink + warm harmonic cash chime */
  playCash() {
    triggerHaptic('success');
    this.core.noiseBurst(0.032, 0.085, 'highpass', 3600, 1.5, 0, false, 'sfx', -0.08);
    this.core.tone(1046.5, 0.12, 'triangle', 0.125, 0, undefined, false, 3200, 'sfx', -0.1, 0.005, true);
    this.core.tone(1318.51, 0.17, 'sine', 0.13, 0.06, undefined, false, 3600, 'sfx', 0.08, 0.005, true);
    this.core.tone(1567.98, 0.22, 'sine', 0.11, 0.115, undefined, false, 3800, 'sfx', 0.12, 0.005, true);
    this.core.tone(2093.0, 0.32, 'sine', 0.095, 0.13, undefined, false, 4400, 'sfx', 0.04, 0.004, true);
  }

  /** Soft organic bamboo/wood UI tap */
  playClick() {
    triggerHaptic('tap');
    this.core.noiseBurst(0.016, 0.048, 'bandpass', 1900, 1.8, 0);
    this.core.tone(230, 0.032, 'sine', 0.052, 0, 165, false, 720, 'sfx', 0, 0.003, false);
    this.core.tone(520, 0.044, 'sine', 0.068, 0, 640, false, 1800, 'sfx', 0, 0.004, false);
  }

  playDoor(open: boolean) {
    triggerHaptic('light');
    // Latch click + warm wooden swing
    this.core.noiseBurst(0.028, 0.1, 'bandpass', 1450, 2.0, 0);
    this.core.tone(open ? 195 : 255, 0.17, 'triangle', 0.088, 0.02, open ? 290 : 142, false, 540, 'sfx', 0, 0.012, false);
    if (!open) {
      // Soft wooden close thud
      this.core.tone(112, 0.095, 'sine', 0.12, 0.145, 56, false, 320);
      this.core.noiseBurst(0.035, 0.07, 'lowpass', 420, 0.9, 0.145);
    }
  }

  playSweep() {
    triggerHaptic('light');
    // Natural 2-stroke bamboo broom bristle swoosh (srek-srek!)
    this.core.noiseBurst(0.16, 0.145, 'bandpass', 1320, 1.15, 0);
    this.core.noiseBurst(0.1, 0.055, 'lowpass', 460, 0.8, 0.02);
    this.core.noiseBurst(0.18, 0.135, 'bandpass', 1580, 1.15, 0.155);
  }

  playRepair() {
    triggerHaptic('light');
    // Tool ratchet clicks + warm bright done chime
    this.core.noiseBurst(0.035, 0.13, 'bandpass', 1900, 2.2, 0);
    this.core.noiseBurst(0.035, 0.13, 'bandpass', 2250, 2.2, 0.09);
    this.core.tone(523.25, 0.13, 'triangle', 0.105, 0.16, undefined, false, 2400, 'sfx', -0.08, 0.005, true);
    this.core.tone(783.99, 0.19, 'sine', 0.115, 0.235, undefined, false, 2800, 'sfx', 0.06, 0.005, true);
    this.core.tone(1046.5, 0.28, 'sine', 0.1, 0.31, undefined, false, 3400, 'sfx', 0.08, 0.005, true);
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
    triggerHaptic('warn');
    this.core.tone(520, 0.12, 'sine', 0.1, 0);
    this.core.tone(390, 0.18, 'sine', 0.1, 0.13);
  }

  /**
   * Bunyi singkat untuk notifikasi antrean sesuai tingkatnya: pop lembut (sukses/info),
   * dua nada turun (peringatan/mendesak), tiga nada rendah (kritis), dan fanfare pendek
   * (pencapaian). Cooldown per tingkat mencegah bunyi bertumpuk saat beberapa notifikasi
   * masuk beruntun.
   */
  playNotification(level: NotificationSfxLevel = 'info') {
    if (this.core.settings.muted) return;
    const now = Date.now();
    const cooldown = NOTIF_SFX_COOLDOWN_MS[level] ?? 700;
    if (cooldown > 0 && now - (this.lastNotifSfxAt[level] ?? 0) < cooldown) return;
    this.lastNotifSfxAt[level] = now;

    if (level === 'kritis') {
      for (let i = 0; i < 3; i++) {
        this.core.tone(392, 0.12, 'triangle', 0.12, i * 0.16, 330, false, 900, 'sfx', 0, 0.004, false);
      }
      return;
    }
    if (level === 'mendesak' || level === 'peringatan') {
      const v = level === 'mendesak' ? 0.11 : 0.095;
      this.core.tone(520, 0.1, 'sine', v, 0, undefined, false, 2000, 'sfx', -0.05, 0.004, true);
      this.core.tone(392, 0.16, 'sine', v, 0.1, undefined, false, 1700, 'sfx', 0.05, 0.004, true);
      return;
    }
    if (level === 'pencapaian') {
      const notes = [659.25, 783.99, 1046.5];
      for (let i = 0; i < notes.length; i++) {
        const last = i === notes.length - 1;
        this.core.tone(notes[i], last ? 0.3 : 0.14, 'sine', 0.1, i * 0.08, undefined, false, 3400, 'sfx', -0.12 + i * 0.12, 0.006, true);
      }
      return;
    }
    // Sukses & info: pop marimba lembut; info sedikit lebih rendah & lirih.
    const base = level === 'sukses' ? 880 : 740;
    const vol = level === 'sukses' ? 0.085 : 0.07;
    this.core.tone(base, 0.09, 'sine', vol, 0, base * 1.18, false, 2800, 'sfx', -0.04, 0.004, true);
    this.core.tone(base * 1.5, 0.16, 'triangle', vol * 0.8, 0.06, undefined, false, 3200, 'sfx', 0.06, 0.004, true);
  }

  /** Ceria arpeggio naik (C-E-G-B-C) ala Harvest Moon untuk perayaan / event / naik level. */
  playCheer() {
    this.core.tone(523.25, 0.14, 'triangle', 0.12, 0, undefined, false, 2600, 'sfx', -0.15, 0.006, true);
    this.core.tone(659.25, 0.14, 'triangle', 0.12, 0.09, undefined, false, 2800, 'sfx', -0.05, 0.006, true);
    this.core.tone(783.99, 0.16, 'triangle', 0.125, 0.18, undefined, false, 3000, 'sfx', 0.05, 0.006, true);
    this.core.tone(987.77, 0.16, 'sine', 0.11, 0.27, undefined, false, 3400, 'sfx', 0.12, 0.006, true);
    this.core.tone(1046.5, 0.32, 'sine', 0.135, 0.35, undefined, false, 3800, 'sfx', 0, 0.006, true);
    this.core.tone(1318.51, 0.38, 'sine', 0.095, 0.38, undefined, false, 4200, 'sfx', 0.16, 0.008, true);
    this.core.noiseBurst(0.07, 0.032, 'highpass', 5200, 1.4, 0.38);
  }

  private nextRewardAt = 0;

  playReward(kind: keyof typeof rewardNotes) {
    if (this.core.settings.muted || this.core.playbackBlocked) return;
    const now = performance.now();
    const big = kind === 'level' || kind === 'trophy';
    if (!big && now < this.nextRewardAt) return;
    this.nextRewardAt = now + (big ? 900 : 320);
    triggerHaptic(kind === 'harvest' ? 'light' : 'success');
    const notes = rewardNotes[kind];
    if (kind === 'harvest') this.core.noiseBurst(0.065, 0.065, 'highpass', 2400, 1.1, 0);
    if (kind === 'rent') this.core.noiseBurst(0.032, 0.06, 'highpass', 3600, 1.5, 0);
    if (big) this.core.tone(notes[0] / 2, 0.75, 'sine', 0.08, 0, undefined, false, 700, 'sfx', 0, 0.008, false, true);
    for (let i = 0; i < notes.length; i++) {
      const delay = big ? i * 0.11 + (i >= 4 ? 0.11 : 0) : i * 0.075;
      const last = i === notes.length - 1;
      this.core.tone(notes[i], last ? (big ? 0.62 : 0.32) : 0.16,
        kind === 'harvest' || kind === 'rent' ? 'triangle' : 'sine', 0.095,
        delay, undefined, false, 3000, 'sfx', i % 2 ? 0.12 : -0.12, 0.006, true, true);
      if (big) this.core.tone(notes[i] * 2, 0.13, 'sine', 0.028, delay, undefined, false, 4200, 'sfx', 0, 0.005, false, true);
    }
  }

  playLevelUp() {
    this.playReward('level');
  }

  /** Gemericik gembor siram tanaman yang lembut dan segar. */
  playWaterPlant() {
    triggerHaptic('light');
    this.core.noiseBurst(0.32, 0.095, 'bandpass', 1650, 1.1, 0);
    this.core.noiseBurst(0.24, 0.06, 'highpass', 2800, 1.0, 0.06);
    const drops = [620, 780, 940, 1120];
    for (let i = 0; i < drops.length; i++) {
      this.core.tone(drops[i], 0.07, 'sine', 0.05, 0.04 + i * 0.065, drops[i] * 1.32, false, 2600, 'sfx', (i % 2 === 0 ? -1 : 1) * 0.12, 0.005, true);
    }
  }

  /** Suara cebur air / pancingan jatuh ke kolam. */
  playSplash() {
    triggerHaptic('light');
    this.core.tone(175, 0.11, 'sine', 0.12, 0, 68, false, 420);
    this.core.noiseBurst(0.24, 0.135, 'bandpass', 1050, 0.9, 0.02);
    this.core.noiseBurst(0.18, 0.075, 'highpass', 2400, 1.1, 0.05);
    this.core.tone(540, 0.08, 'sine', 0.06, 0.08, 860, false, 2200, 'sfx', -0.1, 0.004, true);
    this.core.tone(680, 0.09, 'sine', 0.055, 0.15, 1020, false, 2400, 'sfx', 0.12, 0.004, true);
  }

  /** Tutup kayu Kotak Kirim + bunyi konfirmasi setor hasil panen/tangkapan. */
  playShippingBox() {
    triggerHaptic('light');
    this.core.tone(140, 0.1, 'sine', 0.145, 0, 66, false, 360);
    this.core.noiseBurst(0.045, 0.11, 'bandpass', 640, 1.6, 0.01);
    this.core.tone(587.33, 0.12, 'triangle', 0.1, 0.09, undefined, false, 2400, 'sfx', -0.06, 0.005, true);
    this.core.tone(880.0, 0.22, 'sine', 0.11, 0.16, undefined, false, 3000, 'sfx', 0.08, 0.005, true);
  }

  /** Bunyi petik panen segar (gesekan daun halus + pop ceria masuk Tas). */
  playHarvestPop() {
    this.playReward('harvest');
  }

  /** Bel selesai mesin cuci Laundry yang lembut dan mudah dikenali dari jauh. */
  playLaundryDone() {
    triggerHaptic('light');
    this.core.tone(659.25, 0.16, 'sine', 0.11, 0, undefined, false, 3200, 'sfx', -0.08, 0.005, true);
    this.core.tone(880.0, 0.22, 'sine', 0.12, 0.11, undefined, false, 3400, 'sfx', 0.06, 0.005, true);
    this.core.tone(1318.5, 0.26, 'triangle', 0.075, 0.2, undefined, false, 3800, 'sfx', 0.1, 0.006, true);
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

  /** Jam dinding teras: detak "tik-tok" kayu-logam lembut prosedural dari AudioCore. */
  playClockTick(volume = 1) {
    const v = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 1));
    if (v <= 0) return;
    const pitch = 0.97 + Math.random() * 0.06;
    // "Tik" — ketukan kayu pendek yang sedikit lebih tinggi.
    this.core.tone(1480 * pitch, 0.024, 'triangle', 0.038 * v, 0, 1080 * pitch, false, 3800);
    this.core.noiseBurst(0.014, 0.018 * v, 'bandpass', 2600 * pitch, 2.8, 0);
    // "Tok" — balasan lebih rendah & lirih, 0.17 detik kemudian.
    this.core.tone(1120 * pitch, 0.03, 'triangle', 0.028 * v, 0.17, 840 * pitch, false, 3000);
    this.core.noiseBurst(0.018, 0.014 * v, 'bandpass', 2000 * pitch, 2.8, 0.17);
  }

  // Short, gently pulsing filtered noise, released by the existing SFX bus.
  playCatPurr() {
    for (let i = 0; i < 3; i++) {
      this.core.noiseBurst(.38, .18, 'bandpass', 155 + i * 9, 1.4, i * .29, false, 'sfx', 0, 25 + i);
      this.core.tone(53 + i, .36, 'triangle', .068, i * .29, 46, false, 240, 'sfx', 0, .065);
    }
  }

  playBell() {
    triggerHaptic('tap');
    this.core.tone(784, 0.17, 'sine', 0.105, 0, undefined, false, 2800, 'sfx', -0.06, 0.005, true);
    this.core.tone(1046.5, 0.32, 'sine', 0.11, 0.11, undefined, false, 3400, 'sfx', 0.06, 0.005, true);
    this.core.tone(2093, 0.18, 'sine', 0.035, 0.115, undefined, false, 4400, 'sfx', 0.06, 0.004, true);
  }

  playPlace() {
    triggerHaptic('light');
    // Solid wood placement thud + cozy bamboo pop
    this.core.tone(148, 0.095, 'sine', 0.145, 0, 70, false, 380);
    this.core.noiseBurst(0.04, 0.095, 'bandpass', 720, 1.5, 0);
    this.core.tone(540, 0.14, 'sine', 0.095, 0.055, 680, false, 2200, 'sfx', 0, 0.005, true);
  }

  /** Tarikan reel mancing dinamis: pitch naik mengikuti progres 0..1 + haptik ringan */
  playReelTick(progress01 = 0.5) {
    const p = Math.max(0, Math.min(1, progress01));
    triggerHaptic('light');
    const freq = 320 + p * 460;
    this.core.tone(freq, 0.055, 'triangle', 0.09, 0, freq * 1.12, false, 2400, 'sfx', (p - 0.5) * 0.2, 0.003, false);
    this.core.noiseBurst(0.024, 0.045, 'highpass', 1800 + p * 900, 1.3, 0);
  }

  /** Ikan lepas di ujung joran: cipratan + nada turun lembut */
  playFishEscape() {
    triggerHaptic('warn');
    this.core.noiseBurst(0.16, 0.12, 'bandpass', 950, 0.9, 0);
    this.core.tone(520, 0.16, 'sine', 0.1, 0.02, 290, false, 1800, 'sfx', -0.06, 0.005, false);
    this.core.tone(330, 0.2, 'triangle', 0.085, 0.14, 195, false, 1400, 'sfx', 0.06, 0.006, false);
  }

  /** Jingle pagi hangat saat Ringkasan Hari Baru terbuka */
  playMorningChime() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      this.core.tone(notes[i], 0.34, 'sine', 0.085, i * 0.085, undefined, false, 3600, 'sfx', (i - 1.5) * 0.1, 0.008, true);
    }
  }

  /** Transisi zona lembut (KosKita <-> Kebun & Danau <-> Pasar RT 04) */
  playZoneTransition() {
    this.core.noiseBurst(0.24, 0.065, 'bandpass', 920, 1.1, 0);
    this.core.tone(392, 0.16, 'sine', 0.07, 0.04, 523.25, false, 2200, 'sfx', -0.08, 0.01, true);
    this.core.tone(523.25, 0.2, 'triangle', 0.06, 0.14, 659.25, false, 2400, 'sfx', 0.08, 0.01, true);
  }

  /** Nada combo naik bertahap tiap ketukan/sapuan berhasil di mini-game */
  playComboStep(combo = 1) {
    const step = Math.max(0, Math.min(10, Math.floor(combo) - 1));
    const semitones = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const freq = 440 * Math.pow(2, semitones[step] / 12);
    triggerHaptic('light');
    this.core.tone(freq, 0.095, 'sine', 0.1, 0, freq * 1.06, false, 2800, 'sfx', 0, 0.004, true);
  }
}
