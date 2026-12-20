import * as THREE from 'three';

/**
 * Tekstur prosedural untuk properti yang paling sering dilihat: kasur & sprei (kain),
 * mesin cuci/pengering & kipas angin (logam sikat), serta meja & kursi (motif kayu).
 *
 * Semua tekstur netral-terang supaya warnanya datang dari `color` material (map dikalikan color),
 * dibuat sekali lalu dibagi ke semua mesh pemakai agar hemat memori GPU di HP.
 */
export type PropTextureKind = 'linen' | 'brushedSteel' | 'wood' | 'marble' | 'porcelain';

const SIZE = 256;

const cache: Partial<Record<PropTextureKind, THREE.CanvasTexture>> = {};

function makeRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Kain tenun (sprei, sarung bantal, duvet, jok kursi): anyaman benang + kerutan lembut. */
function drawLinen(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(0, 0, w, h);
  const rand = makeRand(4127);
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = 'rgba(150, 154, 162, 0.16)';
    ctx.fillRect(0, y, w, 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(0, y + 1, w, 1);
  }
  for (let x = 0; x < w; x += 3) {
    ctx.fillStyle = 'rgba(150, 154, 162, 0.1)';
    ctx.fillRect(x, 0, 1, h);
  }
  // Kerutan & lipatan kain tipis
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 90; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 18 + rand() * 46;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.26)' : 'rgba(122, 126, 134, 0.14)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * 0.5, y + (rand() - 0.5) * 10, x + len, y + (rand() - 0.5) * 6);
    ctx.stroke();
  }
}

/** Logam sikat (badan mesin cuci/pengering, tiang & sangkar kipas): goresan searah + kilap tipis. */
function drawBrushedSteel(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#eceded';
  ctx.fillRect(0, 0, w, h);
  const rand = makeRand(8811);
  for (let i = 0; i < 420; i++) {
    const y = rand() * h;
    const x = rand() * w;
    const len = 40 + rand() * 160;
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(255, 255, 255, 0.34)' : i % 3 === 1 ? 'rgba(126, 132, 140, 0.18)' : 'rgba(92, 98, 106, 0.12)';
    ctx.fillRect(x, y, len, 1);
  }
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(0, rand() * h, w, 1);
  }
}

/** Motif kayu netral (meja & kursi kayu): serat memanjang + pita warna + mata kayu kecil. */
function drawWood(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#e7d3b7';
  ctx.fillRect(0, 0, w, h);
  const rand = makeRand(6337);
  for (let i = 0; i < 220; i++) {
    const y = rand() * h;
    ctx.strokeStyle = i % 3 === 0 ? '#c2a078' : 'rgba(120, 88, 52, 0.28)';
    ctx.globalAlpha = 0.26 + rand() * 0.3;
    ctx.lineWidth = i % 2 === 0 ? 1 : 2.4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      w * 0.33,
      y + (rand() - 0.5) * 10,
      w * 0.66,
      y + (rand() - 0.5) * 10,
      w,
      y + (rand() - 0.5) * 6
    );
    ctx.stroke();
  }
  // Mata kayu kecil
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = '#a87c4c';
  for (const [kx, ky] of [
    [66, 74],
    [196, 168],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(kx, ky, 9, 5.5, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = '#8a6236';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(kx, ky, 16, 10, 0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.34;
  }
  ctx.globalAlpha = 1;
}

/** Marmer putih hangat: dasar terang dengan urat abu-abu lembut & kilau tipis. */
function drawMarble(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#f4f5f6';
  ctx.fillRect(0, 0, w, h);
  const rand = makeRand(9231);
  for (let i = 0; i < 26; i++) {
    let x = rand() * w;
    let y = rand() * h;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(120, 135, 152, 0.32)' : 'rgba(170, 180, 192, 0.24)';
    ctx.lineWidth = i % 4 === 0 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const segs = 4 + Math.floor(rand() * 4);
    for (let s = 0; s < segs; s++) {
      x += (rand() - 0.5) * w * 0.36;
      y += (rand() - 0.35) * h * 0.3;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.16)' : 'rgba(150, 160, 172, 0.08)';
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }
  // Kilau tipis diagonal seperti permukaan marmer yang dipoles.
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.16)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
}

/** Keramik porselen putih mengkilap: halus dengan bayangan lembut di beberapa titik. */
function drawPorcelain(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#f8f9fb';
  ctx.fillRect(0, 0, w, h);
  const rand = makeRand(5507);
  for (let i = 0; i < 40; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 10 + rand() * 34;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.2)' : 'rgba(190, 200, 212, 0.1)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = 'rgba(176, 188, 202, 0.07)';
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }
}

function makePropTexture(kind: PropTextureKind): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (kind === 'linen') drawLinen(ctx, SIZE, SIZE);
    else if (kind === 'brushedSteel') drawBrushedSteel(ctx, SIZE, SIZE);
    else if (kind === 'marble') drawMarble(ctx, SIZE, SIZE);
    else if (kind === 'porcelain') drawPorcelain(ctx, SIZE, SIZE);
    else drawWood(ctx, SIZE, SIZE);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const repeat = kind === 'linen' ? 3 : 2;
  tex.repeat.set(repeat, repeat);
  tex.userData.shared = true;
  return tex;
}

/** Ambil (dan cache) tekstur properti untuk satu jenis permukaan. */
export function getPropTexture(kind: PropTextureKind): THREE.CanvasTexture {
  const existing = cache[kind];
  if (existing) return existing;
  const tex = makePropTexture(kind);
  cache[kind] = tex;
  return tex;
}

/** Bersihkan cache tekstur properti saat teardown dunia. */
export function disposePropTextures(): void {
  for (const key of Object.keys(cache) as PropTextureKind[]) {
    cache[key]?.dispose();
    delete cache[key];
  }
}
