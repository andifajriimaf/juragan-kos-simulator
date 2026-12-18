import * as THREE from 'three';

/**
 * Tekstur prosedural permukaan kamar: ubin keramik kamar mandi, papan kayu lantai kamar,
 * dan dinding cat berplester. Semua netral-terang supaya warnanya datang dari `color`
 * material (map dikalikan color — jadi cat dinding tetap bisa diganti warna), dibuat sekali
 * lalu dibagi ke semua kamar agar hemat memori GPU di HP.
 */
export type RoomSurfaceKind = 'bathTile' | 'woodPlank' | 'plaster';

const SIZE = 256;

const cache: Partial<Record<RoomSurfaceKind, THREE.CanvasTexture>> = {};

function makeRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Ubin keramik kamar mandi 2×2 per tekstur: nat abu-abu + ubin sedikit kusam berdebu. */
function drawBathTile(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#b6bec6';
  ctx.fillRect(0, 0, w, h);
  const rand = makeRand(7711);
  const cells = 2;
  const step = w / cells;
  const pad = 4;
  for (let gx = 0; gx < cells; gx++) {
    for (let gy = 0; gy < cells; gy++) {
      const x = gx * step + pad;
      const y = gy * step + pad;
      const sz = step - pad * 2;
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.roundRect(x, y, sz, sz, 5);
      ctx.fill();
      // Kesan sedikit kusam: bekas air, debu, dan noda tipis
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(148, 158, 168, 0.16)' : 'rgba(255, 255, 255, 0.2)';
        ctx.beginPath();
        ctx.ellipse(
          x + rand() * sz,
          y + rand() * sz,
          4 + rand() * 12,
          3 + rand() * 8,
          rand() * Math.PI,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      // Bevel kilap tipis di sisi atas-kiri
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + sz - 4);
      ctx.lineTo(x + 4, y + 4);
      ctx.lineTo(x + sz - 4, y + 4);
      ctx.stroke();
    }
  }
}

/** Papan kayu lantai kamar: 4 papan per tekstur, serat searah papan + celah sambungan. */
function drawWoodPlank(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const rand = makeRand(3391);
  const boards = 4;
  const bh = h / boards;
  const tones = ['#f0e0c8', '#e8d5b8', '#efdcc0', '#e4d0b2'];
  for (let b = 0; b < boards; b++) {
    const y0 = b * bh;
    ctx.fillStyle = tones[b % tones.length];
    ctx.fillRect(0, y0 + 1, w, bh - 2);
    // Serat kayu searah papan (horizontal)
    for (let i = 0; i < 40; i++) {
      const fy = y0 + 4 + rand() * (bh - 8);
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(150, 116, 78, 0.38)' : 'rgba(120, 88, 52, 0.24)';
      ctx.lineWidth = i % 2 === 0 ? 1 : 2;
      ctx.beginPath();
      ctx.moveTo(0, fy);
      ctx.bezierCurveTo(w * 0.33, fy + (rand() - 0.5) * 4, w * 0.66, fy + (rand() - 0.5) * 4, w, fy);
      ctx.stroke();
    }
    // Celah gelap antar papan
    ctx.fillStyle = 'rgba(112, 82, 48, 0.5)';
    ctx.fillRect(0, y0, w, 2);
    // Sambungan ujung papan (bukan di ujung tekstur agar tidak terlihat berulang)
    const seamX = 40 + rand() * (w - 80);
    ctx.fillRect(seamX, y0, 2, bh);
    // Sedikit debu & serpihan halus
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.12)' : 'rgba(116, 86, 54, 0.14)';
      ctx.fillRect(rand() * w, y0 + rand() * bh, 3, 1.5);
    }
  }
}

/** Dinding cat berplester: bercak plester & jejak roller cat tipis (kontras rendah). */
function drawPlaster(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#f5f5f5';
  ctx.fillRect(0, 0, w, h);
  const rand = makeRand(5519);
  for (let i = 0; i < 70; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 14 + rand() * 34;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.3)' : 'rgba(150, 150, 150, 0.08)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Butiran plester halus
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(120, 120, 128, 0.07)' : 'rgba(255, 255, 255, 0.09)';
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }
  // Jejak roller cat ringan
  ctx.lineWidth = 3;
  for (let i = 0; i < 16; i++) {
    const y = rand() * h;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.14)' : 'rgba(140, 140, 146, 0.08)';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + (rand() - 0.5) * 10);
    ctx.stroke();
  }
}

const REPEATS: Record<RoomSurfaceKind, readonly [number, number]> = {
  bathTile: [5, 3.1],
  woodPlank: [1, 2],
  plaster: [2, 1],
};

function makeRoomSurfaceTexture(kind: RoomSurfaceKind): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (kind === 'bathTile') drawBathTile(ctx, SIZE, SIZE);
    else if (kind === 'woodPlank') drawWoodPlank(ctx, SIZE, SIZE);
    else drawPlaster(ctx, SIZE, SIZE);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const repeat = REPEATS[kind];
  tex.repeat.set(repeat[0], repeat[1]);
  tex.userData.shared = true;
  return tex;
}

/** Ambil (dan cache) tekstur permukaan kamar untuk satu jenis permukaan. */
export function getRoomSurfaceTexture(kind: RoomSurfaceKind): THREE.CanvasTexture {
  const existing = cache[kind];
  if (existing) return existing;
  const tex = makeRoomSurfaceTexture(kind);
  cache[kind] = tex;
  return tex;
}
