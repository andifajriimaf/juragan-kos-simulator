import * as THREE from 'three';
import { getTextureMaxAnisotropy } from './stylized.ts';

/**
 * Normal map & roughness map yang diturunkan dari pola tekstur dunia (genteng, bata,
 * ubin, kayu, plester, rumput). Jadi mortar bata masuk & lebih kasar, lengkung genteng
 * menangkap cahaya, dan nat ubin terlihat cekung & doff sementara permukaan ubin lebih halus.
 *
 * Hasil di-cache per sumber (uuid + invert) & dibatasi 128 px supaya hemat memori GPU.
 * Dipanggil hanya dari `mat()` KosWorld (desktop / HP non-Android), jadi tidak menambah
 * beban saat boot di HP Android.
 */
const normalCache = new Map<string, THREE.CanvasTexture>();
const roughnessCache = new Map<string, THREE.CanvasTexture>();
const MAX_DIM = 128;

interface SampledHeightField {
  w: number;
  h: number;
  height: Float32Array;
}

function sampleSmoothedHeight(source: THREE.Texture, invert: boolean): SampledHeightField | null {
  const img = source.image as HTMLCanvasElement | undefined;
  if (!img || typeof img.getContext !== 'function' || !img.width || !img.height) return null;

  const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
  const w = Math.max(8, Math.round(img.width * scale));
  const h = Math.max(8, Math.round(img.height * scale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!sctx) return null;
  sctx.drawImage(img, 0, 0, w, h);
  const data = sctx.getImageData(0, 0, w, h).data;

  // Tinggi permukaan = terang-gelap pola (dibalik untuk mortar bata yang lebih terang).
  const raw = new Float32Array(w * h);
  const sign = invert ? -1 : 1;
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const lum = (data[o] * 0.299 + data[o + 1] * 0.587 + data[o + 2] * 0.114) / 255;
    raw[i] = invert ? 1 - lum : lum;
    if (sign < 0 && raw[i] < 0) raw[i] = 0;
  }

  // Blur 3×3 supaya kemiringan halus (bukan relief per-piksel yang berisik).
  const height = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          sum += raw[ny * w + nx];
          cnt++;
        }
      }
      height[y * w + x] = sum / cnt;
    }
  }

  return { w, h, height };
}

function finalizeLinearPatternMap(
  canvas: HTMLCanvasElement,
  source: THREE.Texture
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = source.wrapS;
  tex.wrapT = source.wrapT;
  tex.repeat.copy(source.repeat);
  tex.offset.copy(source.offset);
  tex.anisotropy = getTextureMaxAnisotropy();
  tex.userData.shared = true;
  return tex;
}

export function getPatternNormalTexture(
  source: THREE.Texture,
  invert = false
): THREE.CanvasTexture | null {
  const key = `${source.uuid}|${invert ? 'i' : 'n'}`;
  const existing = normalCache.get(key);
  if (existing) return existing;

  const field = sampleSmoothedHeight(source, invert);
  if (!field) return null;
  const { w, h, height } = field;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d');
  if (!octx) return null;
  const imgOut = octx.createImageData(w, h);
  const d = imgOut.data;
  const at = (x: number, y: number): number =>
    height[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  const strength = 0.22;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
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
      const o = (y * w + x) * 4;
      d[o] = Math.round((nx * 0.5 + 0.5) * 255);
      d[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[o + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      d[o + 3] = 255;
    }
  }
  octx.putImageData(imgOut, 0, 0);

  const tex = finalizeLinearPatternMap(out, source);
  normalCache.set(key, tex);
  return tex;
}

/**
 * Roughness map ringan (128px) yang diturunkan dari tinggi pola tekstur:
 * bagian cekung (nat ubin, celah papan, mortar bata, bayangan genteng) dibuat lebih kasar
 * (~0.97), sedangkan permukaan menonjol sedikit lebih halus (~0.75) agar pantulan cahaya
 * mengikuti relief material tanpa menggandakan material.
 */
export function getPatternRoughnessTexture(
  source: THREE.Texture,
  invert = false
): THREE.CanvasTexture | null {
  const key = `${source.uuid}|${invert ? 'i' : 'n'}`;
  const existing = roughnessCache.get(key);
  if (existing) return existing;

  const field = sampleSmoothedHeight(source, invert);
  if (!field) return null;
  const { w, h, height } = field;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d');
  if (!octx) return null;
  const imgOut = octx.createImageData(w, h);
  const d = imgOut.data;
  for (let i = 0; i < w * h; i++) {
    // Tinggi 0 (celah/nat) → ~248 (kasar); Tinggi 1 (permukaan halus) → ~190 (multiplier ~0.75)
    const v = Math.round(248 - height[i] * 58);
    const o = i * 4;
    d[o] = v;
    d[o + 1] = v;
    d[o + 2] = v;
    d[o + 3] = 255;
  }
  octx.putImageData(imgOut, 0, 0);

  const tex = finalizeLinearPatternMap(out, source);
  roughnessCache.set(key, tex);
  return tex;
}

/** Bersihkan cache normal/roughness pola saat teardown dunia. */
export function disposePatternTextures(): void {
  for (const tex of normalCache.values()) tex.dispose();
  normalCache.clear();
  for (const tex of roughnessCache.values()) tex.dispose();
  roughnessCache.clear();
}
