// Anggaran VRAM tekstur GLTF: model nature-pack membawa PNG 2048×2048 (kulit pohon + normal
// map + daun) yang di iPhone memakan ±21 MB VRAM per tekstur. Modul ini mengecilkan gambar
// sesuai budget perangkat lalu membagikan satu THREE.Texture untuk file gambar yang sama
// (kulit & daun dipakai bersama semua varian pohon, Pasar, & Kebun/Danau), sehingga tekstur
// tidak di-upload berulang kali. ImageBitmap asli ditutup supaya memorinya benar-benar lepas.

import * as THREE from 'three';
import { resolveTextureBudget } from '../game/core/graphicsPreset.ts';

const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'lightMap',
] as const;

type TextureSlot = (typeof TEXTURE_SLOTS)[number];
type MaterialWithTextures = THREE.Material &
  Partial<Record<TextureSlot, THREE.Texture | null | undefined>>;

const sharedBudgetTextures = new Map<string, THREE.Texture>();

/** Hitung dimensi tekstur setelah dibatasi `maxSize` (rasio aspek tetap, maksSize 0 = tetap). */
export function computeBudgetedTextureSize(
  width: number,
  height: number,
  maxSize: number
): { width: number; height: number } {
  const safeW = Math.max(1, Math.floor(Number.isFinite(width) ? width : 1));
  const safeH = Math.max(1, Math.floor(Number.isFinite(height) ? height : 1));
  if (!(Number.isFinite(maxSize) && maxSize > 0)) return { width: safeW, height: safeH };
  const longest = Math.max(safeW, safeH);
  if (longest <= maxSize) return { width: safeW, height: safeH };
  const ratio = maxSize / longest;
  return {
    width: Math.max(1, Math.round(safeW * ratio)),
    height: Math.max(1, Math.round(safeH * ratio)),
  };
}

/** Sisi maksimum tekstur GLTF untuk kelas perangkat saat ini (0 = biarkan resolusi asli). */
export function getGltfTextureMaxSize(): number {
  if (typeof navigator === 'undefined') return 0;
  const ua = navigator.userAgent || '';
  const isMobile =
    /Mobi|Android|iPhone|iPad/i.test(ua) ||
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches);
  if (!isMobile) return 0;
  return resolveTextureBudget(true, /Android/i.test(ua)).maxSize;
}

function readImageSize(image: unknown): { width: number; height: number } | null {
  if (!image || typeof image !== 'object') return null;
  const img = image as { width?: unknown; height?: unknown };
  const width = typeof img.width === 'number' ? img.width : 0;
  const height = typeof img.height === 'number' ? img.height : 0;
  if (!(width > 0) || !(height > 0)) return null;
  return { width, height };
}

function isDrawableImage(image: unknown): image is CanvasImageSource {
  if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) return true;
  if (typeof HTMLImageElement !== 'undefined' && image instanceof HTMLImageElement) return true;
  if (typeof HTMLCanvasElement !== 'undefined' && image instanceof HTMLCanvasElement) return true;
  return false;
}

function drawScaledToCanvas(
  image: unknown,
  width: number,
  height: number
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!isDrawableImage(image)) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, width, height);
  return canvas;
}

function copyTextureSettings(source: THREE.Texture, target: THREE.Texture): void {
  target.name = source.name;
  target.colorSpace = source.colorSpace;
  target.flipY = source.flipY;
  target.wrapS = source.wrapS;
  target.wrapT = source.wrapT;
  target.magFilter = source.magFilter;
  target.minFilter = source.minFilter;
  target.generateMipmaps = source.generateMipmaps;
  target.anisotropy = source.anisotropy;
  target.channel = source.channel;
  target.offset.copy(source.offset);
  target.repeat.copy(source.repeat);
  target.center.copy(source.center);
  target.rotation = source.rotation;
  target.matrixAutoUpdate = source.matrixAutoUpdate;
  target.matrix.copy(source.matrix);
  target.needsUpdate = true;
}

function textureCacheKey(texture: THREE.Texture, maxSize: number): string | null {
  let source = '';
  const image = texture.image;
  if (image && typeof image === 'object') {
    const src = (image as { src?: unknown }).src;
    if (typeof src === 'string' && src.length > 0) source = src;
  }
  if (source.length === 0 && texture.name) source = texture.name;
  if (source.length === 0) return null;
  return `${source}|${maxSize}`;
}

function budgetTexture(texture: THREE.Texture, maxSize: number): THREE.Texture {
  const key = textureCacheKey(texture, maxSize);
  if (key) {
    const cached = sharedBudgetTextures.get(key);
    if (cached) return cached;
  }
  let result: THREE.Texture = texture;
  const image = texture.image;
  const size = readImageSize(image);
  if (size && maxSize > 0) {
    const target = computeBudgetedTextureSize(size.width, size.height, maxSize);
    if (target.width < size.width || target.height < size.height) {
      const canvas = drawScaledToCanvas(image, target.width, target.height);
      if (canvas) {
        const scaled = new THREE.CanvasTexture(canvas);
        copyTextureSettings(texture, scaled);
        result = scaled;
      }
    }
  }
  result.userData.shared = true;
  if (key) sharedBudgetTextures.set(key, result);
  return result;
}

function closeImageBitmap(image: unknown): void {
  if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) image.close();
}

/**
 * Terapkan anggaran tekstur ke seluruh material di `root` lalu bagikan teksturnya:
 * tekstur besar digambar ulang ke kanvas `maxSize` px & di-cache per nama file gambar,
 * sehingga pemuatan glTF berulang tidak menambah VRAM. Tekstur & ImageBitmap lama
 * dilepas setelah semua material selesai dipindai.
 */
export function applyGltfTextureBudget(
  root: THREE.Object3D,
  maxSize = getGltfTextureMaxSize()
): void {
  const seenMaterials = new Set<THREE.Material>();
  const converted = new Map<THREE.Texture, THREE.Texture>();
  const replaced = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const raw = mesh.material;
    const materials = Array.isArray(raw) ? raw : [raw];
    for (let i = 0; i < materials.length; i++) {
      const material = materials[i];
      if (!material || seenMaterials.has(material)) continue;
      seenMaterials.add(material);
      const withTextures = material as MaterialWithTextures;
      for (let s = 0; s < TEXTURE_SLOTS.length; s++) {
        const slot = TEXTURE_SLOTS[s];
        const texture = withTextures[slot];
        if (!texture) continue;
        let next = converted.get(texture);
        if (next === undefined) {
          next = budgetTexture(texture, maxSize);
          converted.set(texture, next);
        }
        if (next !== texture) {
          withTextures[slot] = next;
          replaced.add(texture);
        }
      }
    }
  });

  const closedImages = new Set<unknown>();
  for (const old of replaced) {
    const image = old.image;
    old.dispose();
    if (!closedImages.has(image)) {
      closedImages.add(image);
      closeImageBitmap(image);
    }
  }
}
