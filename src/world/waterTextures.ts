import * as THREE from 'three';

/**
 * Tekstur air kolam & air mancur: riak halus (map permukaan air), pantulan langit palsu
 * berawan (lapisan tipis di atas air), dan buih kecil di tepi kolam.
 *
 * Semua tekstur netral & tileable, dibuat sekali lalu dibagi ke semua kolam (hemat memori GPU).
 * Gerakannya hanya menggeser `offset` tekstur (tanpa shader, tanpa alokasi per frame).
 */
export type WaterTextureKind = 'ripple' | 'skyReflection' | 'edgeFoam';

const SIZE = 256;

const cache: Partial<Record<WaterTextureKind, THREE.CanvasTexture>> = {};

function makeRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Riak halus permukaan air: pita gelombang tipis + kilau kecil (tileable, hampir putih). */
function drawRipples(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#f4fbff';
  ctx.fillRect(0, 0, w, h);
  const rand = makeRand(1709);
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = rand() * h;
    const amp = 4 + rand() * 5;
    const phase = rand() * Math.PI * 2;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(118, 166, 200, 0.34)';
    ctx.beginPath();
    for (let x = 0; x <= w; x += 16) {
      const yy = y + Math.sin((x / w) * Math.PI * 4 + phase) * amp;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(rand() * w, rand() * h, 3 + rand() * 6, 1.5);
  }
}

/** Pantulan langit palsu: langit cerah pucat + awan tipis melebar (tileable, kontras rendah). */
function drawSkyReflection(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#dcefff';
  ctx.fillRect(0, 0, w, h);
  const rand = makeRand(2459);
  for (let i = 0; i < 30; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const rx = 16 + rand() * 38;
    const ry = 5 + rand() * 10;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(168, 204, 232, 0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    // Salin ke tepi seberang supaya polanya tetap nyambung saat berulang
    if (x < rx) {
      ctx.beginPath();
      ctx.ellipse(x + w, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (x > w - rx) {
      ctx.beginPath();
      ctx.ellipse(x - w, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Buih kecil di tepi kolam: gelembung putih halus pada pita lingkaran terluar (transparan di tengah). */
function drawEdgeFoam(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  const rand = makeRand(3461);
  const c = w / 2;
  for (let i = 0; i < 280; i++) {
    const ang = rand() * Math.PI * 2;
    const rr = (0.905 + rand() * 0.085) * c;
    const x = c + Math.cos(ang) * rr;
    const y = c + Math.sin(ang) * rr;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(224, 242, 254, 0.7)';
    ctx.beginPath();
    ctx.arc(x, y, 1.2 + rand() * 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

const REPEATS: Record<WaterTextureKind, readonly [number, number]> = {
  ripple: [2, 2],
  skyReflection: [1, 1],
  edgeFoam: [1, 1],
};

function makeWaterTexture(kind: WaterTextureKind): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (kind === 'ripple') drawRipples(ctx, SIZE, SIZE);
    else if (kind === 'skyReflection') drawSkyReflection(ctx, SIZE, SIZE);
    else drawEdgeFoam(ctx, SIZE, SIZE);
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

function getWaterTexture(kind: WaterTextureKind): THREE.CanvasTexture {
  const existing = cache[kind];
  if (existing) return existing;
  const tex = makeWaterTexture(kind);
  cache[kind] = tex;
  return tex;
}

/** Map riak halus untuk permukaan air kolam (dikali warna air material). */
export function getWaterRippleTexture(): THREE.CanvasTexture {
  return getWaterTexture('ripple');
}

/** Tekstur pantulan langit palsu untuk lapisan tipis di atas permukaan air. */
export function getSkyReflectionTexture(): THREE.CanvasTexture {
  return getWaterTexture('skyReflection');
}

/** Tekstur buih kecil di tepi kolam (dipakai pada bidang cincin di bibir kolam). */
export function getEdgeFoamTexture(): THREE.CanvasTexture {
  return getWaterTexture('edgeFoam');
}

/**
 * Geser riak & pantulan langit pelan-pelan (hanya offset tekstur — tanpa shader & tanpa alokasi).
 * Dipanggil dari animasi kolam/air mancur saat kolam terlihat dekat pemain.
 */
export function scrollWaterTextures(elapsed: number): void {
  const ripple = cache.ripple;
  if (ripple) {
    ripple.offset.x = (elapsed * 0.016) % 1;
    ripple.offset.y = (elapsed * 0.011) % 1;
  }
  const sky = cache.skyReflection;
  if (sky) {
    sky.offset.x = (elapsed * 0.005) % 1;
    sky.offset.y = (elapsed * 0.003) % 1;
  }
}

/** Bersihkan cache tekstur air kolam saat teardown dunia. */
export function disposeWaterTextures(): void {
  for (const key of Object.keys(cache) as WaterTextureKind[]) {
    cache[key]?.dispose();
    delete cache[key];
  }
}
