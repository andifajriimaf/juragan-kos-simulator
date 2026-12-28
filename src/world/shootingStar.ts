// Bintang jatuh di langit malam cerah: pengatur waktu + posisi kepala/ekor
// garis tipis yang melesat singkat lalu memudar. Murni tanpa THREE/DOM; acak
// memakai Math.random yang sudah bisa di-seed lewat ?seed=. Tanpa alokasi per
// frame dan berhenti saat hujan/salju atau saat bukan malam.

/** Rentang jeda antar bintang jatuh (detik) — sesekali saja. */
export const SHOOTING_STAR_MIN_GAP = 18;
export const SHOOTING_STAR_MAX_GAP = 42;
/** Lama satu bintang jatuh melesat (detik). */
export const SHOOTING_STAR_MIN_DURATION = 0.7;
export const SHOOTING_STAR_MAX_DURATION = 1.05;
/** Radius bola langit tempat lintasan bintang jatuh digambar (koordinat dunia). */
export const SHOOTING_STAR_RADIUS = 96;

/** True saat malam (18.30–05.30) yang memungkinkan bintang jatuh. */
export function isShootingStarNightHour(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return h >= 18.5 || h < 5.5;
}

export class ShootingStar {
  /** Sedang ada bintang jatuh yang melesat. */
  active = false;
  /** Opasitas 0..1 (terang di tengah lintasan lalu memudar). */
  alpha = 0;
  /** Titik kepala & ekor garis bintang jatuh dalam koordinat dunia. */
  headX = 0;
  headY = 0;
  headZ = 0;
  tailX = 0;
  tailY = 0;
  tailZ = 0;

  private nightReady = false;
  private nextStarIn = 0;
  private elapsed = 0;
  private duration = 0;
  private startX = 0;
  private startY = 0;
  private startZ = 0;
  private endX = 0;
  private endY = 0;
  private endZ = 0;

  /** Hentikan timer & bintang jatuh yang sedang aktif. */
  reset(): void {
    this.nightReady = false;
    this.nextStarIn = 0;
    this.elapsed = 0;
    this.duration = 0;
    this.active = false;
    this.alpha = 0;
  }

  /**
   * Majukan bintang jatuh. Hanya muncul saat cuaca cerah (`sunny`) dan jam
   * malam; langsung berhenti saat hujan/salju atau pagi. `random` default-nya
   * Math.random (deterministik saat `?seed=` dipasang). Tanpa alokasi per frame.
   */
  update(
    dt: number,
    hour: number,
    weather: 'sunny' | 'rain' | 'cloudy',
    random: () => number = Math.random
  ): void {
    const canStar = weather === 'sunny' && isShootingStarNightHour(hour);
    if (!canStar) {
      if (this.nightReady || this.active) this.reset();
      return;
    }
    if (!this.nightReady) {
      this.nightReady = true;
      // Bintang pertama baru muncul sesekali setelah malam cerah tiba.
      this.nextStarIn = this.rollGap(random) * (0.3 + random() * 0.4);
    }

    if (this.active) {
      this.elapsed += dt;
      if (this.elapsed >= this.duration) {
        this.active = false;
        this.alpha = 0;
      } else {
        this.updateStreak();
      }
    }

    if (dt <= 0) return;
    this.nextStarIn -= dt;
    if (this.nextStarIn > 0) return;

    // Mulai bintang jatuh baru.
    this.nextStarIn = this.rollGap(random);
    this.duration =
      SHOOTING_STAR_MIN_DURATION + random() * (SHOOTING_STAR_MAX_DURATION - SHOOTING_STAR_MIN_DURATION);
    this.elapsed = 0;
    this.active = true;
    this.rollPath(random);
    this.updateStreak();
  }

  private rollGap(random: () => number): number {
    return SHOOTING_STAR_MIN_GAP + random() * (SHOOTING_STAR_MAX_GAP - SHOOTING_STAR_MIN_GAP);
  }

  private rollPath(random: () => number): void {
    const R = SHOOTING_STAR_RADIUS;
    const az = random() * Math.PI * 2;
    const elevation = 0.55 + random() * 0.4; // 31°–54° di atas horizon
    const dir = (random() < 0.5 ? -1 : 1) * (0.8 + random() * 0.6);
    const span = 0.22 + random() * 0.16; // lintasan pendek di langit
    const endAz = az + dir * span;
    const endElev = Math.max(0.4, elevation - (0.1 + random() * 0.08));
    this.startX = Math.sin(az) * Math.cos(elevation) * R;
    this.startY = Math.sin(elevation) * R;
    this.startZ = Math.cos(az) * Math.cos(elevation) * R;
    this.endX = Math.sin(endAz) * Math.cos(endElev) * R;
    this.endY = Math.sin(endElev) * R;
    this.endZ = Math.cos(endAz) * Math.cos(endElev) * R;
  }

  private updateStreak(): void {
    const k = this.duration > 0 ? Math.min(1, this.elapsed / this.duration) : 1;
    // Kepala melesat dari titik awal ke titik akhir, ekor garis tertinggal di belakang.
    const tailK = Math.max(0, k - 0.24);
    this.headX = this.startX + (this.endX - this.startX) * k;
    this.headY = this.startY + (this.endY - this.startY) * k;
    this.headZ = this.startZ + (this.endZ - this.startZ) * k;
    this.tailX = this.startX + (this.endX - this.startX) * tailK;
    this.tailY = this.startY + (this.endY - this.startY) * tailK;
    this.tailZ = this.startZ + (this.endZ - this.startZ) * tailK;
    // Terang di tengah lintasan lalu memudar halus di kedua ujung.
    this.alpha = Math.sin(Math.PI * k);
  }
}
