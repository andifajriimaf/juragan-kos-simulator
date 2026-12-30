// Bar progres kecil di HUD untuk aktivitas berdurasi (mis. "Mengecat Fasad — 3,4 dtk"):
// satu bar untuk semua aktivitas yang sedang berjalan, hilang otomatis saat selesai
// atau dibatalkan. Tanpa alokasi di render loop: pembaca mengisi objek snapshot
// yang dipakai ulang, & DOM hanya ditulis saat nilainya berubah.

export interface HudActivityElements {
  readonly root: HTMLElement | null;
  readonly name: HTMLElement | null;
  readonly time: HTMLElement | null;
  readonly fill: HTMLElement | null;
}

export interface HudActivitySnapshot {
  active: boolean;
  label: string;
  pct: number;
  remainingSec: number;
}

export interface HudActivityCache {
  shown: boolean;
  aria: string;
  label: string;
  timeText: string;
  pct: number;
}

export function createHudActivitySnapshot(): HudActivitySnapshot {
  return { active: false, label: '', pct: 0, remainingSec: 0 };
}

export function createHudActivityCache(): HudActivityCache {
  return { shown: false, aria: '', label: '', timeText: '', pct: -1 };
}

/** Sisa waktu singkat: "4,2 dtk" (di bawah 10 detik) atau "12 dtk". */
export function formatActivityRemaining(remainingSec: number): string {
  if (!Number.isFinite(remainingSec) || remainingSec <= 0) return '0 dtk';
  if (remainingSec < 10) return `${remainingSec.toFixed(1).replace('.', ',')} dtk`;
  return `${Math.ceil(remainingSec)} dtk`;
}

/** Persentase & sisa waktu aktivitas berdurasi (detik). */
export function computeTimedActivity(
  elapsedSec: number,
  durationSec: number
): { pct: number; remainingSec: number; done: boolean } {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return { pct: 100, remainingSec: 0, done: true };
  const elapsed = Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : 0);
  const clamped = Math.min(elapsed, durationSec);
  return {
    pct: Math.round((clamped / durationSec) * 100),
    remainingSec: Math.max(0, durationSec - clamped),
    done: elapsed >= durationSec,
  };
}

// ── Aktivitas berdurasi yang didaftarkan (pembangunan, renovasi, pasang router) ──
let timedLabel = '';
let timedStartMs = 0;
let timedDurationMs = 0;

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/** Mulai aktivitas berdurasi: label bebas (mis. "Mengecat Fasad") + durasinya (detik). */
export function beginHudActivity(label: string, durationSec: number, atMs: number = nowMs()): void {
  timedLabel = label;
  timedStartMs = atMs;
  timedDurationMs = Math.max(0.1, Number.isFinite(durationSec) ? durationSec : 0.1) * 1000;
}

/** Hentikan lebih awal (mis. tombol Lewati) supaya bar langsung hilang. */
export function endHudActivity(): void {
  timedLabel = '';
  timedStartMs = 0;
  timedDurationMs = 0;
}

// Hanya pekerjaan Juragan. Timer mesin Laundry tetap berjalan saat pemain pergi.
export function isTimedActivityActive(atMs?: number): boolean {
  return timedLabel !== '' && (atMs ?? nowMs()) - timedStartMs < timedDurationMs;
}

/** Isi snapshot dari aktivitas berdurasi yang sedang berjalan; selesai → otomatis berhenti. */
export function readTimedActivity(atMs: number, out: HudActivitySnapshot): void {
  out.active = false;
  out.label = '';
  out.pct = 0;
  out.remainingSec = 0;
  if (!timedLabel) return;
  const elapsedSec = (atMs - timedStartMs) / 1000;
  const durationSec = timedDurationMs / 1000;
  if (!isTimedActivityActive(atMs)) {
    endHudActivity();
    return;
  }
  const clamped = Math.max(0, elapsedSec);
  out.active = true;
  out.label = timedLabel;
  out.pct = Math.round((clamped / durationSec) * 100);
  out.remainingSec = Math.max(0, durationSec - clamped);
}

/** Tulis bar HUD; hanya menyentuh DOM saat label / sisa waktu / persentase berubah. */
export function renderHudActivity(
  elements: HudActivityElements,
  cache: HudActivityCache,
  snapshot: HudActivitySnapshot
): void {
  const root = elements.root;
  if (!root) return;

  if (!snapshot.active) {
    if (cache.shown) {
      cache.shown = false;
      cache.aria = '';
      cache.label = '';
      cache.timeText = '';
      cache.pct = -1;
      root.classList.add('hidden');
      root.setAttribute('aria-hidden', 'true');
    }
    return;
  }

  if (!cache.shown) {
    cache.shown = true;
    root.classList.remove('hidden');
    root.setAttribute('aria-hidden', 'false');
  }

  const pct = Math.max(0, Math.min(100, Math.round(snapshot.pct)));
  const timeText = formatActivityRemaining(snapshot.remainingSec);
  const aria = `${snapshot.label} — ${timeText} lagi`;
  if (aria !== cache.aria) {
    cache.aria = aria;
    root.setAttribute('aria-label', aria);
  }
  if (snapshot.label !== cache.label) {
    cache.label = snapshot.label;
    if (elements.name) elements.name.textContent = snapshot.label;
  }
  if (timeText !== cache.timeText) {
    cache.timeText = timeText;
    if (elements.time) elements.time.textContent = timeText;
  }
  if (pct !== cache.pct) {
    cache.pct = pct;
    if (elements.fill) elements.fill.style.width = `${pct}%`;
  }
}
