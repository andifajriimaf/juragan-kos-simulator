import * as THREE from 'three';

/**
 * Sistem warna & motif sprei per tema kos.
 *
 * 3 tekstur kain bermotif tipis (garis, kotak, batik kawung) dipakai bersama semua kamar,
 * sedangkan warnanya datang dari palet tema (map dikalikan `color` material) — jadi ganti
 * tema kos cukup mengganti warna material sprei, tanpa membuat tekstur baru (hemat GPU HP).
 * Motif tiap kamar dipilih deterministik dari nomor kamar supaya tidak ada kamar kembar.
 */
export type SheetPattern = 'stripes' | 'checks' | 'batik';
export type SheetRole = 'main' | 'accent' | 'deep';

export interface SheetPalette {
  main: number;
  accent: number;
  deep: number;
}

type SheetThemeId = 'klasik' | 'minimalis' | 'industrial' | 'japandi' | 'sultan';

const PALETTES: Record<SheetThemeId, SheetPalette> = {
  // Biru standar (bawaan)
  klasik: { main: 0x0284c7, accent: 0xbae6fd, deep: 0x075985 },
  // Putih-abu minimalis
  minimalis: { main: 0x94a3b8, accent: 0xe2e8f0, deep: 0x64748b },
  // Arang beton industrial
  industrial: { main: 0x57534e, accent: 0xd6d3d1, deep: 0x292524 },
  // Hijau jawa / sage japandi
  japandi: { main: 0x2f855a, accent: 0xc6f6d5, deep: 0x1c6b4a },
  // Pink mewah sultan
  sultan: { main: 0xf472b6, accent: 0xfce7f3, deep: 0xbe185d },
};

/** Palet sprei untuk tema kos aktif (tema tak dikenal jatuh ke biru standar). */
export function sheetPaletteForTheme(themeId: string): SheetPalette {
  return PALETTES[themeId as SheetThemeId] ?? PALETTES.klasik;
}

/** Warna kain untuk satu peran (sprei utama, lipatan/turn-back, atau aksen dalam/runner). */
export function sheetRoleColor(palette: SheetPalette, role: SheetRole): number {
  if (role === 'accent') return palette.accent;
  if (role === 'deep') return palette.deep;
  return palette.main;
}

/** Motif kain ditentukan dari nomor kamar (deterministik: bergilir garis → kotak → batik). */
export function sheetPatternForRoom(roomIndex: number): SheetPattern {
  const m = ((Math.trunc(roomIndex) % 3) + 3) % 3;
  if (m === 1) return 'checks';
  if (m === 2) return 'batik';
  return 'stripes';
}

const PATTERNS: readonly SheetPattern[] = ['stripes', 'checks', 'batik'];
const SIZE = 256;

const cache: Partial<Record<SheetPattern, THREE.CanvasTexture>> = {};

function makeRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Kain tenun netral-terang + motif tipis bergaris. */
function drawStripes(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  for (let x = 10; x < w; x += 24) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.fillRect(x, 0, 5, h);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.07)';
    ctx.fillRect(x - 3, 0, 2, h);
  }
}

/** Kain tenun netral-terang + motif tipis kotak-kotak. */
function drawChecks(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  for (let p = 0; p < w; p += 32) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.fillRect(p, 0, 3, h);
    ctx.fillRect(0, p, w, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
    ctx.fillRect(p + 3, 0, 2, h);
    ctx.fillRect(0, p + 3, w, 2);
  }
  for (let px = 16; px < w; px += 32) {
    for (let py = 16; py < h; py += 32) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
      ctx.fillRect(px - 2, py - 2, 4, 4);
    }
  }
}

/** Kain tenun netral-terang + motif batik kawung sederhana (belah ketupat + kelopak). */
function drawBatik(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const step = 42;
  for (let py = 0; py < h; py += step) {
    for (let px = 0; px < w; px += step) {
      const cx = px + step / 2;
      const cy = py + step / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(-8, -8, 16, 16);
      ctx.restore();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
      for (const [kx, ky] of [
        [-12, 0],
        [12, 0],
        [0, -12],
        [0, 12],
      ] as const) {
        ctx.beginPath();
        ctx.ellipse(cx + kx, cy + ky, 4.6, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function makeSheetTexture(pattern: SheetPattern): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Dasar kain: netral-terang supaya warna tema (color material) tetap keluar
    ctx.fillStyle = '#f7f7f7';
    ctx.fillRect(0, 0, SIZE, SIZE);
    const rand = makeRand(pattern === 'stripes' ? 1201 : pattern === 'checks' ? 2311 : 3421);
    // Anyaman benang kain halus
    for (let y = 0; y < SIZE; y += 3) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.04)';
      ctx.fillRect(0, y, SIZE, 1);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(0, y + 1, SIZE, 1);
    }
    for (let x = 0; x < SIZE; x += 3) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.03)';
      ctx.fillRect(x, 0, 1, SIZE);
    }
    // Kerutan kain tipis
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 46; i++) {
      const x = rand() * SIZE;
      const y = rand() * SIZE;
      const len = 20 + rand() * 46;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.05)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len * 0.5, y + (rand() - 0.5) * 10, x + len, y + (rand() - 0.5) * 6);
      ctx.stroke();
    }
    // Motif tipis di atas kain
    if (pattern === 'stripes') drawStripes(ctx, SIZE, SIZE);
    else if (pattern === 'checks') drawChecks(ctx, SIZE, SIZE);
    else drawBatik(ctx, SIZE, SIZE);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.userData.shared = true;
  return tex;
}

/** Ambil (dan cache) tekstur kain bermotif untuk satu motif sprei. */
export function getSheetPatternTexture(pattern: SheetPattern): THREE.CanvasTexture {
  const existing = cache[pattern];
  if (existing) return existing;
  const tex = makeSheetTexture(pattern);
  cache[pattern] = tex;
  return tex;
}

/** Ketiga motif sprei yang tersedia (berguna untuk cek/iterasi tanpa menyentuh canvas). */
export function allSheetPatterns(): readonly SheetPattern[] {
  return PATTERNS;
}

/** Bersihkan cache tekstur motif sprei saat teardown dunia. */
export function disposeBedSheetTextures(): void {
  for (const key of Object.keys(cache) as SheetPattern[]) {
    cache[key]?.dispose();
    delete cache[key];
  }
}
