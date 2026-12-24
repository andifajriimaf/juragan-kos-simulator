// Overlay performa khusus build `dev`: FPS, draw call, jumlah geometri/tekstur, memori,
// waktu boot, & durasi pergantian hari. Tidak pernah dibuat di build test/main.
// Dipisah dari `main.ts`; host menyediakan angka mentahnya.

export interface PerfStats {
  /** FPS rata-rata jendela 0,5 dtk terakhir. */
  fps: number;
  /** Draw call per frame terakhir (`renderer.info.render.calls`). */
  calls: number;
  triangles: number;
  /** Geometri & tekstur yang masih dialokasikan GPU. */
  geometries: number;
  textures: number;
  /** Heap JS (MB) bila peramban menyediakannya. */
  heapMb: number | null;
  /** Waktu dari frame pertama sampai boot ditutup (ms). */
  bootMs: number | null;
  /** Durasi pergantian hari terakhir (ms). */
  dayMs: number | null;
  preset: string;
}

export interface PerfOverlayHost {
  readonly isDevBuild: boolean;
  stats(): PerfStats;
}

const OVERLAY_ID = 'perf-overlay';

let active = false;
let rafId = 0;
let refreshAccum = 0;
let lastPaint = 0;
let el: HTMLElement | null = null;
let lineCache = '';

function ensureElement(): HTMLElement {
  if (el && el.isConnected) return el;
  let node = document.getElementById(OVERLAY_ID);
  if (!node) {
    node = document.createElement('div');
    node.id = OVERLAY_ID;
    node.className = 'perf-overlay';
    // Jangan pernah menghalangi sentuhan pemain.
    node.style.pointerEvents = 'none';
    document.body.appendChild(node);
  }
  el = node;
  return node;
}

function formatLine(s: PerfStats): string {
  const heap = s.heapMb === null ? '–' : `${s.heapMb.toFixed(1)} MB`;
  const boot = s.bootMs === null ? '–' : `${(s.bootMs / 1000).toFixed(2)} s`;
  const day = s.dayMs === null ? '–' : `${s.dayMs.toFixed(0)} ms`;
  return (
    `FPS ${s.fps.toFixed(0)} · ${s.calls} call · ${(s.triangles / 1000).toFixed(0)}k tri\n` +
    `geo ${s.geometries} · tex ${s.textures} · heap ${heap}\n` +
    `boot ${boot} · ganti hari ${day} · ${s.preset}`
  );
}

function tick(host: PerfOverlayHost): void {
  if (!active) return;
  rafId = requestAnimationFrame(() => tick(host));
  const now = performance.now();
  // 4× per detik cukup untuk dibaca dan tidak membebani.
  if (now - lastPaint < 250) return;
  lastPaint = now;
  refreshAccum += 1;
  const node = ensureElement();
  const line = formatLine(host.stats());
  if (line !== lineCache) {
    lineCache = line;
    node.textContent = line;
  }
}

/** Nyalakan/matikan overlay. No-op total di build non-dev. */
export function setPerfOverlayVisible(host: PerfOverlayHost, visible: boolean): boolean {
  if (!host.isDevBuild) return false;
  if (visible === active) return active;
  active = visible;
  if (active) {
    ensureElement().classList.add('visible');
    lastPaint = 0;
    rafId = requestAnimationFrame(() => tick(host));
  } else {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    el?.classList.remove('visible');
  }
  return active;
}

export function togglePerfOverlay(host: PerfOverlayHost): boolean {
  return setPerfOverlayVisible(host, !active);
}

export function isPerfOverlayVisible(): boolean {
  return active;
}

/** Lepas overlay & hentikan loop (dipanggil saat dispose). */
export function disposePerfOverlay(): void {
  active = false;
  if (rafId) cancelAnimationFrame(rafId);
  rafId = 0;
  el?.remove();
  el = null;
  lineCache = '';
  refreshAccum = 0;
}

/** Jumlah pembaruan teks yang sudah dilakukan (dipakai unit test). */
export function perfOverlayRefreshCount(): number {
  return refreshAccum;
}

/** Format satu baris statistik; dipisah agar bisa diuji tanpa DOM. */
export function formatPerfStatsLine(s: PerfStats): string {
  return formatLine(s);
}

/** Hitung frame per waktu nyata, terpisah dari batas delta simulasi (50 ms). */
export class RenderFpsCounter {
  private elapsed = 0;
  private frames = 0;
  fps = 0;

  record(seconds: number): void {
    if (!(seconds > 0) || !Number.isFinite(seconds)) return;
    this.elapsed += seconds;
    this.frames++;
    if (this.elapsed >= 0.5) {
      this.fps = this.frames / this.elapsed;
      this.frames = 0;
      this.elapsed = 0;
    }
  }
}
