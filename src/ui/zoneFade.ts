// Fade layar penuh antar peta (gaya Harvest Moon): layar menggelap cepat saat pemain
// melewati gapura, peta baru disiapkan saat layar gelap, lalu layar menguat perlahan
// ke peta baru. Elemen overlay dibuat sekali & semua timer dibersihkan lewat dispose().

/** Lama layar menggelap (ms) — disamakan dengan transisi CSS `#zone-transition-overlay.visible`. */
export const ZONE_FADE_OUT_MS = 200;
/** Jeda layar hitam penuh sebelum peta baru dibuka (ms). */
export const ZONE_FADE_HOLD_MS = 60;
/** Lama layar menguat kembali ke peta baru (ms) — disamakan dengan transisi CSS dasarnya. */
export const ZONE_FADE_IN_MS = 340;

export class ZoneFadeOverlay {
  private el: HTMLDivElement | null = null;
  private outTimer = 0;
  private inTimer = 0;

  private ensureEl(): HTMLDivElement {
    if (!this.el) {
      const el = document.createElement('div');
      el.id = 'zone-transition-overlay';
      el.setAttribute('aria-hidden', 'true');
      document.body.appendChild(el);
      this.el = el;
    }
    return this.el;
  }

  /** Gelapkan layar ke hitam; `onBlack` dipanggil saat layar sudah pekat (siap tukar peta). */
  public toBlack(onBlack: () => void): void {
    this.clearTimers();
    const el = this.ensureEl();
    el.classList.remove('visible');
    // Paksa reflow supaya transisi opacity selalu berjalan dari 0 → 1.
    void el.offsetWidth;
    el.classList.add('visible');
    this.outTimer = window.setTimeout(() => {
      this.outTimer = 0;
      onBlack();
    }, ZONE_FADE_OUT_MS + ZONE_FADE_HOLD_MS);
  }

  /** Buka layar dari hitam ke peta baru; `onDone` dipanggil setelah layar kembali terang. */
  public fromBlack(onDone?: () => void): void {
    if (this.inTimer) {
      window.clearTimeout(this.inTimer);
      this.inTimer = 0;
    }
    if (this.el) this.el.classList.remove('visible');
    if (!onDone) return;
    this.inTimer = window.setTimeout(() => {
      this.inTimer = 0;
      onDone();
    }, ZONE_FADE_IN_MS);
  }

  private clearTimers(): void {
    if (this.outTimer) {
      window.clearTimeout(this.outTimer);
      this.outTimer = 0;
    }
    if (this.inTimer) {
      window.clearTimeout(this.inTimer);
      this.inTimer = 0;
    }
  }

  /** Batalkan transisi yang sedang berjalan & lepas elemen overlay (dipanggil saat dispose). */
  public dispose(): void {
    this.clearTimers();
    if (this.el) {
      this.el.remove();
      this.el = null;
    }
  }
}
