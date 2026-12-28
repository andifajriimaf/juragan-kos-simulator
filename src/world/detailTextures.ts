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

const SIZE = 256;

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

const normalCache: Partial<Record<DetailTextureKind, THREE.CanvasTexture>> = {};

/**
 * Kekuatan normal map per jenis permukaan. Sengaja halus: pola detail dipakai dengan
 * repeat tetap, sementara `map` pemanggil sering punya repeat lain, jadi tonjolan yang
 * terlalu kuat akan terbaca sebagai tiling yang salah. Cukup untuk memecah kilap rata.
 */
export function detailNormalScale(kind: DetailTextureKind): number {
  if (kind === 'weave') return 0.3;
  if (kind === 'brushed') return 0.12;
  return 0.2;
}

/**
 * Normal map prosedural yang diturunkan dari pola detail yang sama, supaya cahaya
 * benar-benar menangkap butiran/anyaman permukaan (bukan cuma warna rata).
 * Dibuat sekali per jenis (128²) dan dibagi ke semua material pemakainya.
 */
function makeDetailNormalTexture(kind: DetailTextureKind): THREE.CanvasTexture {
  const src = document.createElement('canvas');
  src.width = SIZE;
  src.height = SIZE;
  const sctx = src.getContext('2d', { willReadFrequently: true });
  if (sctx) drawDetail(sctx, SIZE, SIZE, kind);

  const out = document.createElement('canvas');
  out.width = SIZE;
  out.height = SIZE;
  const octx = out.getContext('2d');
  if (octx && sctx) {
    const srcData = sctx.getImageData(0, 0, SIZE, SIZE).data;
    const img = octx.createImageData(SIZE, SIZE);
    const d = img.data;
    // Tinggi permukaan = kecerahan pola detail; samarkan dulu agar tidak bergerigi.
    const height = new Float32Array(SIZE * SIZE);
    for (let i = 0; i < SIZE * SIZE; i++) {
      const o = i * 4;
      height[i] = (srcData[o] * 0.299 + srcData[o + 1] * 0.587 + srcData[o + 2] * 0.114) / 255;
    }
    const strength = detailNormalScale(kind);
    const at = (x: number, y: number): number => {
      const cx = x < 0 ? 0 : x >= SIZE ? SIZE - 1 : x;
      const cy = y < 0 ? 0 : y >= SIZE ? SIZE - 1 : y;
      return height[cy * SIZE + cx];
    };
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        // Sobel: kemiringan permukaan ke arah X dan Y.
        const dx =
          at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) -
          (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
        const dy =
          at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) -
          (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
        let nx = -dx * strength * 4;
        let ny = -dy * strength * 4;
        const nz = 1;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx /= len;
        ny /= len;
        const nzn = nz / len;
        const o = (y * SIZE + x) * 4;
        d[o] = Math.round((nx * 0.5 + 0.5) * 255);
        d[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        d[o + 2] = Math.round((nzn * 0.5 + 0.5) * 255);
        d[o + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(out);
  // Normal map = data linier, bukan warna sRGB.
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  // Repeat lebih rapat dari tekstur detail: normal map ini menempel di permukaan besar
  // (tanah, jalan, dinding) maupun kotak kecil, jadi butirannya harus tetap halus di
  // dua skala itu — beda frekuensi dari warna justru terbaca sebagai grain, bukan tiling.
  const repeat = kind === 'weave' ? 4 : 6;
  tex.repeat.set(repeat, repeat);
  tex.userData.shared = true;
  return tex;
}

/** Ambil (dan cache) normal map mikro untuk satu jenis permukaan. */
export function getDetailNormalTexture(kind: DetailTextureKind): THREE.CanvasTexture {
  const existing = normalCache[kind];
  if (existing) return existing;
  const tex = makeDetailNormalTexture(kind);
  normalCache[kind] = tex;
  return tex;
}

const roughnessCache: Partial<Record<DetailTextureKind, THREE.CanvasTexture>> = {};

/**
 * Roughness map sederhana dari pola detail yang sama: mencerahkan/menggelapkan
 * kilap permukaan secara halus (nilai mendekati 1.0 supaya roughness material tidak
 * ikut turun drastis). Dipakai sebagai `roughnessMap` sehingga glossy tidak rata.
 */
function makeDetailRoughnessTexture(kind: DetailTextureKind): THREE.CanvasTexture {
  const src = document.createElement('canvas');
  src.width = SIZE;
  src.height = SIZE;
  const sctx = src.getContext('2d', { willReadFrequently: true });
  if (sctx) drawDetail(sctx, SIZE, SIZE, kind);

  const out = document.createElement('canvas');
  out.width = SIZE;
  out.height = SIZE;
  const octx = out.getContext('2d');
  if (octx && sctx) {
    const srcData = sctx.getImageData(0, 0, SIZE, SIZE).data;
    const img = octx.createImageData(SIZE, SIZE);
    const d = img.data;
    for (let i = 0; i < SIZE * SIZE; i++) {
      const o = i * 4;
      const y = (srcData[o] * 0.299 + srcData[o + 1] * 0.587 + srcData[o + 2] * 0.114) / 255;
      // Petakan ke 200..255 (~0.78..1.0) supaya roughness tetap dekat nilai material.
      const v = Math.round(200 + y * 55);
      d[o] = v;
      d[o + 1] = v;
      d[o + 2] = v;
      d[o + 3] = 255;
    }
    octx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(out);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const repeat = kind === 'weave' ? 4 : 6;
  tex.repeat.set(repeat, repeat);
  tex.userData.shared = true;
  return tex;
}

/** Ambil (dan cache) roughness map mikro untuk satu jenis permukaan. */
export function getDetailRoughnessTexture(kind: DetailTextureKind): THREE.CanvasTexture {
  const existing = roughnessCache[kind];
  if (existing) return existing;
  const tex = makeDetailRoughnessTexture(kind);
  roughnessCache[kind] = tex;
  return tex;
}

const metalnessCache: Partial<Record<DetailTextureKind, THREE.CanvasTexture>> = {};

/**
 * Metalness map sangat ringan (0.0–0.15) supaya hanya permukaan logam/keramik yang
 * sedikit mengkilap lebih kuat. Dipakai sebagai `metalnessMap` dengan multiplier kecil.
 */
function makeDetailMetalnessTexture(kind: DetailTextureKind): THREE.CanvasTexture {
  const src = document.createElement('canvas');
  src.width = SIZE;
  src.height = SIZE;
  const sctx = src.getContext('2d', { willReadFrequently: true });
  if (sctx) drawDetail(sctx, SIZE, SIZE, kind);

  const out = document.createElement('canvas');
  out.width = SIZE;
  out.height = SIZE;
  const octx = out.getContext('2d');
  if (octx && sctx) {
    const srcData = sctx.getImageData(0, 0, SIZE, SIZE).data;
    const img = octx.createImageData(SIZE, SIZE);
    const d = img.data;
    for (let i = 0; i < SIZE * SIZE; i++) {
      const o = i * 4;
      const y = (srcData[o] * 0.299 + srcData[o + 1] * 0.587 + srcData[o + 2] * 0.114) / 255;
      // Hanya bagian paling terang yang sedikit naik metalness (maks 0.15).
      const v = Math.round(y * 38);
      d[o] = v;
      d[o + 1] = v;
      d[o + 2] = v;
      d[o + 3] = 255;
    }
    octx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(out);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const repeat = kind === 'weave' ? 4 : 6;
  tex.repeat.set(repeat, repeat);
  tex.userData.shared = true;
  return tex;
}

/** Ambil (dan cache) metalness map mikro untuk satu jenis permukaan. */
export function getDetailMetalnessTexture(kind: DetailTextureKind): THREE.CanvasTexture {
  const existing = metalnessCache[kind];
  if (existing) return existing;
  const tex = makeDetailMetalnessTexture(kind);
  metalnessCache[kind] = tex;
  return tex;
}

/** Bersihkan seluruh cache tekstur detail mikro saat teardown dunia. */
export function disposeDetailTextures(): void {
  for (const map of [cache, normalCache, roughnessCache, metalnessCache]) {
    for (const key of Object.keys(map) as DetailTextureKind[]) {
      map[key]?.dispose();
      delete map[key];
    }
  }
}
