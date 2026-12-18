import * as THREE from 'three';

/**
 * Tekstur detail mikro prosedural untuk material polos (warna datar tanpa tekstur)
 * supaya permukaannya tidak terlihat seperti plastik/karton.
 *
 * Tekstur dipakai sebagai `map` yang dikalikan dengan warna material — jadi warnanya
 * nyaris putih dengan kontras rendah. Semua tekstur dibagi ke seluruh material
 * (shared) dan dibuat sekali saat pertama dipakai agar hemat memori GPU di HP.
 */
export type DetailTextureKind = 'matte' | 'weave' | 'brushed';

const SIZE = 128;

const cache: Partial<Record<DetailTextureKind, THREE.CanvasTexture>> = {};

/** Pilih jenis detail permukaan dari roughness material: kain (kasar), logam mengkilap (halus), atau matte umum. */
export function pickDetailKind(roughness: number): DetailTextureKind {
  if (roughness >= 0.86) return 'weave';
  if (roughness <= 0.45) return 'brushed';
  return 'matte';
}

function makeRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawDetail(ctx: CanvasRenderingContext2D, w: number, h: number, kind: DetailTextureKind): void {
  if (kind === 'weave') {
    // Anyaman kain: benang horizontal & vertikal tipis + bulu kain halus.
    ctx.fillStyle = '#f6f6f6';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) {
      ctx.fillStyle = 'rgba(102, 106, 114, 0.1)';
      ctx.fillRect(0, y, w, 1.5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fillRect(0, y + 2, w, 1);
    }
    for (let x = 0; x < w; x += 4) {
      ctx.fillStyle = 'rgba(102, 106, 114, 0.07)';
      ctx.fillRect(x, 0, 1.5, h);
    }
    const rand = makeRand(2718);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(86, 90, 98, 0.07)' : 'rgba(255, 255, 255, 0.09)';
      ctx.fillRect(rand() * w, rand() * h, 1, 1);
    }
    return;
  }

  if (kind === 'brushed') {
    // Logam/plastik mengkilap: goresan sikat halus searah + kilap tipis.
    ctx.fillStyle = '#fafafa';
    ctx.fillRect(0, 0, w, h);
    const rand = makeRand(9001);
    for (let i = 0; i < 220; i++) {
      const len = 18 + rand() * 88;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(126, 132, 140, 0.09)' : 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(rand() * w, rand() * h, len, 1);
    }
    for (let y = 0; y < h; y += 8) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fillRect(0, y, w, 3);
    }
    return;
  }

  // Matte umum: plester/kayu dicat/plastik doff — bercak halus + butiran permukaan.
  ctx.fillStyle = '#f7f7f7';
  ctx.fillRect(0, 0, w, h);
  const rand = makeRand(1337);
  for (let i = 0; i < 64; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 10 + rand() * 20;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(120, 124, 132, 0.06)' : 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 96, 104, 0.07)' : 'rgba(255, 255, 255, 0.09)';
    ctx.fillRect(rand() * w, rand() * h, 1.5, 1.5);
  }
}

function makeDetailTexture(kind: DetailTextureKind): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) drawDetail(ctx, SIZE, SIZE, kind);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const repeat = kind === 'weave' ? 3 : 2;
  tex.repeat.set(repeat, repeat);
  // Shared: jangan di-dispose saat satu mesh pemakai dibuang (lihat disposeObject3D).
  tex.userData.shared = true;
  return tex;
}

/** Ambil (dan cache) tekstur detail mikro untuk satu jenis permukaan. */
export function getDetailTexture(kind: DetailTextureKind): THREE.CanvasTexture {
  const existing = cache[kind];
  if (existing) return existing;
  const tex = makeDetailTexture(kind);
  cache[kind] = tex;
  return tex;
}
