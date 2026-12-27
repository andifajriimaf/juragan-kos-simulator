// Permukaan air danau yang realistis: peta riak organik mulus (seamless), peta normal
// gelombang untuk kilau cahaya, gradasi kedalaman lewat warna vertex, & tekstur pantulan awan.
// Semua tekstur dibuat sekali per zona lalu dianimasikan hanya dengan menggeser offset UV
// (tanpa shader khusus dan tanpa alokasi per frame).

import * as THREE from 'three';

export type LakeDepthPalette = 'thawed' | 'frozen';

export const LAKE_RIPPLE_REPEAT: readonly [number, number] = [6, 7];
export const LAKE_NORMAL_REPEAT: readonly [number, number] = [4.5, 5.5];
export const LAKE_CLOUD_REPEAT: readonly [number, number] = [3, 4];

const RIPPLE_SIZE = 256;
const NORMAL_SIZE = 128;
const CLOUD_SIZE = 128;
const TAU = Math.PI * 2;

// Warna permukaan per jenis cuaca (sRGB). Kedalaman dangkal di tepi memudar ke biru tua.
const SHALLOW_THAWED = 0x89e1bf;
const DEEP_THAWED = 0x348eaa;
const SHALLOW_FROZEN = 0xf4fbff;
const DEEP_FROZEN = 0xb9d7e6;
/** Jarak (meter) dari tepi barat/selatan sampai air mencapai warna paling dalam. */
const DEPTH_FALLOFF_DISTANCE = 8;

function clampChannel(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/** Peta riak air danau: dasar nyaris putih dengan pita gelombang lembut & kilau tipis (tileable). */
export function createLakeWaterRippleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = RIPPLE_SIZE;
  canvas.height = RIPPLE_SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(RIPPLE_SIZE, RIPPLE_SIZE);
    const d = img.data;
    for (let y = 0; y < RIPPLE_SIZE; y++) {
      const v = y / RIPPLE_SIZE;
      for (let x = 0; x < RIPPLE_SIZE; x++) {
        const u = x / RIPPLE_SIZE;
        const swell =
          Math.sin(TAU * (u * 2 + v) + 0.4) * 0.42 +
          Math.sin(TAU * (u * 3 - v * 2) + 1.7) * 0.28 +
          Math.sin(TAU * (u * 5 + v * 4) + 2.6) * 0.18 +
          Math.sin(TAU * (u * 7 - v * 3) + 0.9) * 0.12;
        const crest = swell > 0 ? swell * swell : 0;
        const trough = swell < 0 ? swell * swell : 0;
        // Hue air ditentukan warna kedalaman (vertex color); tekstur hanya riak terang/gelap.
        const r = 244 + crest * 14 - trough * 50;
        const g = 250 + crest * 8 - trough * 38;
        const b = 253 + crest * 4 - trough * 24;
        const o = (y * RIPPLE_SIZE + x) * 4;
        d[o] = clampChannel(r);
        d[o + 1] = clampChannel(g);
        d[o + 2] = clampChannel(b);
        d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(LAKE_RIPPLE_REPEAT[0], LAKE_RIPPLE_REPEAT[1]);
  return tex;
}

/** Peta normal gelombang periodik untuk kilau permukaan air (digeser pelan di update()). */
export function createLakeWaterNormalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = NORMAL_SIZE;
  canvas.height = NORMAL_SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(NORMAL_SIZE, NORMAL_SIZE);
    const d = img.data;
    const heightAt = (u: number, v: number): number =>
      Math.sin(TAU * (u * 3 + v * 2) + 0.2) * 0.45 +
      Math.sin(TAU * (u * 2 - v * 3) + 1.4) * 0.3 +
      Math.sin(TAU * (u * 5 + v * 4) + 2.2) * 0.18 +
      Math.sin(TAU * (u * 7 - v * 5) + 0.8) * 0.12;
    const step = 1 / NORMAL_SIZE;
    for (let y = 0; y < NORMAL_SIZE; y++) {
      const v = y / NORMAL_SIZE;
      for (let x = 0; x < NORMAL_SIZE; x++) {
        const u = x / NORMAL_SIZE;
        const dx = heightAt(u + step, v) - heightAt(u - step, v);
        const dy = heightAt(u, v + step) - heightAt(u, v - step);
        const nx = -dx * 1.55;
        const ny = -dy * 1.55;
        const nz = 1;
        const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        const o = (y * NORMAL_SIZE + x) * 4;
        d[o] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
        d[o + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
        d[o + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
        d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(LAKE_NORMAL_REPEAT[0], LAKE_NORMAL_REPEAT[1]);
  return tex;
}

/** Pantulan langit berawan tipis di atas air (pola awan periodik, tileable). */
export function createLakeCloudReflectionTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = CLOUD_SIZE;
  canvas.height = CLOUD_SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(CLOUD_SIZE, CLOUD_SIZE);
    const d = img.data;
    for (let y = 0; y < CLOUD_SIZE; y++) {
      const v = y / CLOUD_SIZE;
      for (let x = 0; x < CLOUD_SIZE; x++) {
        const u = x / CLOUD_SIZE;
        const n =
          Math.sin(TAU * (u * 2 + v) + 0.5) * 0.5 +
          Math.sin(TAU * (u * 3 - v * 2) + 2.1) * 0.3 +
          Math.sin(TAU * (u * 5 + v * 3) + 1.2) * 0.2;
        const cloud = Math.max(0, (n + 0.35) / 1.35);
        const o = (y * CLOUD_SIZE + x) * 4;
        // Kabut langit pucat dengan puncak awan putih lembut.
        d[o] = clampChannel(208 + cloud * 47);
        d[o + 1] = clampChannel(230 + cloud * 25);
        d[o + 2] = clampChannel(247 + cloud * 8);
        d[o + 3] = clampChannel(50 + cloud * 145);
      }
    }
    ctx.putImageData(img, 0, 0);
    // Broken glints move with the cloud UVs, without another transparent layer.
    ctx.fillStyle = '#f6fff5';
    for (let i = 0; i < 24; i++) {
      const x = 10 + (i * 47) % 108, y = 6 + (i * 31) % 116;
      ctx.beginPath();
      ctx.ellipse(x, y, 2 + i % 5, 0.85, 0, 0, TAU);
      ctx.fill();
      if (i % 3 === 0) ctx.fillRect(x - 4, y + 3, 3, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(LAKE_CLOUD_REPEAT[0], LAKE_CLOUD_REPEAT[1]);
  return tex;
}

function fillLakeDepthColors(
  colors: Float32Array,
  posAttr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  count: number,
  width: number,
  length: number,
  palette: LakeDepthPalette
): void {
  const shallow = new THREE.Color(palette === 'frozen' ? SHALLOW_FROZEN : SHALLOW_THAWED);
  const deep = new THREE.Color(palette === 'frozen' ? DEEP_FROZEN : DEEP_THAWED);
  const halfW = width * 0.5;
  const halfL = length * 0.5;
  for (let i = 0; i < count; i++) {
    const lx = posAttr.getX(i);
    const ly = posAttr.getY(i);
    const shoreDist = Math.min(lx + halfW, ly + halfL, halfW - lx, halfL - ly);
    const t = Math.min(1, Math.max(0, shoreDist / DEPTH_FALLOFF_DISTANCE));
    const smooth = t * t * (3 - 2 * t);
    // Sedikit variasi organik agar gradasi kedalaman tidak terlihat seperti pita cetak.
    const mottle = 0.95 + 0.05 * Math.sin(lx * 1.7 + ly * 0.9);
    const o = i * 3;
    colors[o] = (shallow.r + (deep.r - shallow.r) * smooth) * mottle;
    colors[o + 1] = (shallow.g + (deep.g - shallow.g) * smooth) * mottle;
    colors[o + 2] = (shallow.b + (deep.b - shallow.b) * smooth) * mottle;
  }
}

/**
 * Isi atribut warna vertex bidang air dengan gradasi kedalaman:
 * dangkal & terang di tepi barat/selatan, memudar ke biru tua makin ke tengah danau.
 * Koordinat lokal PlaneGeometry dipakai sebelum rotasi -90° (tepi barat = -X, selatan = -Y).
 */
export function applyLakeDepthColors(
  geometry: THREE.BufferGeometry,
  width: number,
  length: number,
  palette: LakeDepthPalette
): void {
  const posAttr = geometry.getAttribute('position');
  if (!posAttr) return;
  const count = posAttr.count;
  const existing = geometry.getAttribute('color');
  if (existing instanceof THREE.BufferAttribute && existing.count === count) {
    const existingColors = existing.array;
    if (existingColors instanceof Float32Array) {
      fillLakeDepthColors(existingColors, posAttr, count, width, length, palette);
      existing.needsUpdate = true;
      return;
    }
  }
  const colors = new Float32Array(count * 3);
  fillLakeDepthColors(colors, posAttr, count, width, length, palette);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** Material air danau: jernih, memantulkan lingkungan, dengan peta normal riak yang hidup. */
export function createLakeWaterMaterial(
  rippleMap: THREE.Texture,
  normalMap: THREE.Texture
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: rippleMap,
    normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    color: 0xffffff,
    roughness: 0.64,
    metalness: 0.02,
    envMapIntensity: 1.35,
    transparent: true,
    opacity: 0.9,
    vertexColors: true,
  });
}

/** Skala terang permukaan air/buih mengikuti jam (malam tidak ikut menyala). */
export function lakeDaylightFactor(hour: number): number {
  const h = Number.isFinite(hour) ? hour : 10;
  if (h < 5.5 || h >= 19.2) return 0.14;
  if (h < 7.2) return 0.14 + ((h - 5.5) / 1.7) * 0.56;
  if (h >= 16.8) return Math.max(0.25, 1 - ((h - 16.8) / 2.4) * 0.7);
  return 1;
}
