import { MapLoadingScreen, type LoadingMap } from './mapLoadingScreen';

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
  private loading: MapLoadingScreen | null = null;
  private firstFade?: Promise<void>;

  // Mulai dari ketukan pemain dan gunakan transisi yang sama setelah modul siap.
  beginKosLoad(): Promise<void> {
    return this.firstFade ??= new Promise<void>(resolve => this.toBlack(resolve, 'kos'));
  }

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
  public toBlack(onBlack: () => void, target?: LoadingMap): void {
    this.clearTimers();
    const el = this.ensureEl();
    if (target) {
      if (!this.loading) {
        this.loading = new MapLoadingScreen();
        el.append(this.loading.root);
      }
      this.loading.show(target);
      el.removeAttribute('aria-hidden');
    } else {
      this.loading?.hide();
      el.setAttribute('aria-hidden', 'true');
    }
    el.classList.remove('visible');
    // Paksa reflow supaya transisi opacity selalu berjalan dari 0 → 1.
    void el.offsetWidth;
    el.classList.add('visible');
    this.outTimer = window.setTimeout(() => {
      this.outTimer = 0;
      onBlack();
    }, ZONE_FADE_OUT_MS + ZONE_FADE_HOLD_MS);
  }

  public mapStage(message: string, progress?: number): void {
    this.loading?.setStage(message, progress);
  }

  /** Buka layar dari hitam ke peta baru; `onDone` dipanggil setelah layar kembali terang. */
  public fromBlack(onDone?: () => void): void {
    if (this.inTimer) {
      window.clearTimeout(this.inTimer);
      this.inTimer = 0;
    }
    if (this.el) this.el.classList.remove('visible');
    this.inTimer = window.setTimeout(() => {
      this.inTimer = 0;
      this.loading?.hide();
      this.el?.setAttribute('aria-hidden', 'true');
      onDone?.();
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
      this.loading = null;
    }
  }
}
