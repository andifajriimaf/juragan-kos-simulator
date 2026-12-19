// Petir & guntur saat hujan: pengatur waktu kilatan langit singkat dan jarak
// guntur (dekat ↔ jauh). Murni tanpa THREE/DOM; acak memakai Math.random yang
// sudah bisa di-seed lewat ?seed= atau sumber acak yang diberikan pemanggil.
// Tidak mengalokasikan apa pun per frame.

/** Rentang jeda antar kilat (detik) saat malam/sore (lebih sering). */
export const LIGHTNING_NIGHT_MIN_GAP = 8;
export const LIGHTNING_NIGHT_MAX_GAP = 18;
/** Rentang jeda antar kilat (detik) saat siang (lebih jarang). */
export const LIGHTNING_DAY_MIN_GAP = 20;
export const LIGHTNING_DAY_MAX_GAP = 38;
/** Lama kilatan terlihat (detik). */
export const LIGHTNING_FLASH_LIFE = 0.42;

/** True saat jam malam/sore yang lebih sering berpetir (15.30–05.30). */
export function isLightningFavoredHour(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return h >= 15.5 || h < 5.5;
}

export class LightningStorm {
  /** Terjadi kilatan baru pada update terakhir. */
  struckThisFrame = false;
  /** Kekuatan kilatan 0..1 (memudar cepat setelah strike). */
  flashPower = 0;
  /** Arah langit kilatan (ternormalisasi, satuan bola langit). */
  flashDirX = 0;
  flashDirY = 1;
  flashDirZ = 0;
  /** Jarak relatif guntur 0 (dekat) .. 1 (jauh); tetap untuk satu kilatan. */
  strikeDistance = 0.5;
  /** Geser stereo suara guntur -0.7..0.7. */
  strikePan = 0;

  private rainActive = false;
  private nextStrikeIn = 0;
  private flashAge = 0;
  private flashDuration = 0;
  private flashPeak = 0;

  /** True saat kilatan sedang menyala. */
  get flashing(): boolean {
    return this.flashPower > 0.001;
  }

  /** Hentikan timer & kilatan (dipanggil saat hujan reda). */
  reset(): void {
    this.rainActive = false;
    this.nextStrikeIn = 0;
    this.flashAge = 0;
    this.flashDuration = 0;
    this.flashPeak = 0;
    this.flashPower = 0;
    this.struckThisFrame = false;
  }

  /**
   * Majukan timer petir. `random` default-nya Math.random (deterministik saat
   * `?seed=` dipasang di main). Tidak membuat objek baru per frame.
   */
  update(dt: number, raining: boolean, hour: number, random: () => number = Math.random): void {
    this.struckThisFrame = false;
    if (!raining) {
      if (this.rainActive || this.flashPower > 0.001) {
        this.reset();
      }
      return;
    }
    if (!this.rainActive) {
      this.rainActive = true;
      // Kilat pertama baru muncul sesekali setelah hujan mulai.
      this.nextStrikeIn = this.rollGap(hour, random) * (0.35 + random() * 0.45);
    }

    // Kilatan yang sedang menyala memudar cepat dengan kedipan kedua lembut.
    if (this.flashDuration > 0) {
      this.flashAge += dt;
      if (this.flashAge >= this.flashDuration) {
        this.flashDuration = 0;
        this.flashAge = 0;
        this.flashPower = 0;
      } else {
        const k = this.flashAge / this.flashDuration;
        const main = (1 - k) * (1 - k);
        const flicker = k > 0.18 && k < 0.42 ? 0.35 : 0;
        this.flashPower = Math.min(1, this.flashPeak * (main + flicker));
      }
    } else {
      this.flashPower = 0;
    }

    if (dt <= 0) return;
    this.nextStrikeIn -= dt;
    if (this.nextStrikeIn > 0) return;

    // Saatnya kilat: jadwalkan yang berikutnya dan pilih arah, jarak, & pan.
    this.nextStrikeIn = this.rollGap(hour, random);
    this.struckThisFrame = true;
    this.strikeDistance = random();
    this.strikePan = (random() * 2 - 1) * 0.7;
    this.flashAge = 0;
    this.flashDuration = LIGHTNING_FLASH_LIFE;
    // Malam/sore lebih terang; siang lebih samar; kilat jauh sedikit redup.
    const timeMul = isLightningFavoredHour(hour) ? 1 : 0.55;
    this.flashPeak = timeMul * (0.85 + random() * 0.15) * (1 - this.strikeDistance * 0.18);
    this.flashPower = this.flashPeak;

    const az = random() * Math.PI * 2;
    const elevation = 0.35 + random() * 0.5;
    const horiz = Math.sqrt(Math.max(0, 1 - elevation * elevation));
    this.flashDirX = Math.sin(az) * horiz;
    this.flashDirY = elevation;
    this.flashDirZ = Math.cos(az) * horiz;
  }

  private rollGap(hour: number, random: () => number): number {
    if (isLightningFavoredHour(hour)) {
      return LIGHTNING_NIGHT_MIN_GAP + random() * (LIGHTNING_NIGHT_MAX_GAP - LIGHTNING_NIGHT_MIN_GAP);
    }
    return LIGHTNING_DAY_MIN_GAP + random() * (LIGHTNING_DAY_MAX_GAP - LIGHTNING_DAY_MIN_GAP);
  }
}
