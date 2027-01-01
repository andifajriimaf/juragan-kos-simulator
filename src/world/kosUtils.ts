import * as THREE from 'three';
import type { InteractableInfo } from '../types';
import { computeProceduralCanvasDimensions, getMaxProceduralTextureSize } from './stylized.ts';

export interface CanvasTextureOptions {
  /** Nonaktifkan mipmaps untuk sprite/badge/plang 2D agar hemat ~33% VRAM. */
  generateMipmaps?: boolean;
}

/** Creates an sRGB canvas texture and draws into it, respecting the device VRAM texture cap. */
export function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options?: CanvasTextureOptions
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const { cw, ch, scaleX, scaleY } = computeProceduralCanvasDimensions(
    w,
    h,
    1,
    getMaxProceduralTextureSize()
  );
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d')!;
  if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (options?.generateMipmaps === false) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
  }
  return tex;
}

export function disposeSprite(sprite: THREE.Sprite | null | undefined) {
  if (!sprite) return;
  const mat = sprite.material as THREE.SpriteMaterial | undefined;
  if (mat?.map && !mat.map.userData?.shared) {
    mat.map.dispose();
  }
  mat?.dispose();
}

const badgeTextureCache = new Map<string, THREE.CanvasTexture>();

/** Bersihkan cache tekstur badge sprite saat teardown dunia. */
export function disposeBadgeTextures(): void {
  for (const tex of badgeTextureCache.values()) tex.dispose();
  badgeTextureCache.clear();
}

function paintBadge(ctx: CanvasRenderingContext2D, w: number, h: number, text: string, bg: string, fg: string) {
  const isLong = text.length > 3;
  ctx.clearRect(0, 0, w, h);
  // Keep the existing private 256×128 canvas for both phases.
  const cycle = /^([CK])([1-3]) (\d+)%$/.exec(text);
  if (cycle) {
    const start = -Math.PI / 2;
    ctx.beginPath();
    ctx.arc(128, 64, 61, 0, Math.PI * 2);
    ctx.fillStyle = '#102f37';
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(128, 64, 54, 0, 2 * Math.PI);
    ctx.strokeStyle = '#48656a';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(128, 64, 54, start, start + Number(cycle[3]) * Math.PI / 50);
    ctx.strokeStyle = cycle[1] === 'C' ? '#77e8dd' : '#ffbc71';
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('M' + cycle[2], 128, 60);
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText(cycle[3] + '%', 128, 94);
    return;
  }
  if (isLong) {
    ctx.beginPath();
    ctx.roundRect(10, 16, w - 20, h - 32, 44);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.font = `bold ${text.length > 6 ? 34 : 40}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2, w - 44);
  } else {
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 48, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.font = `bold ${text.length > 2 ? 32 : 52}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 3);
  }
}

// Only repaint a private progress texture. Static labels share the badge cache.
export function repaintProgress(sprite: THREE.Sprite, text: string, bg: string): boolean {
  const texture = sprite.material.map;
  if (!(texture instanceof THREE.CanvasTexture) || !texture.userData.machineProgress ||
      texture.userData.shared || text.length <= 3) return false;
  const canvas = texture.image;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  // makeCanvasTexture already applied the device scale to this context.
  paintBadge(ctx, 256, 128, text, bg, '#ffffff');
  texture.needsUpdate = true;
  return true;
}

/** Rounded badge or circular icon sprite used above characters and objects. */
export function makeBadgeSprite(
  text: string,
  bg: string,
  fg = '#ffffff',
  cache = true
): THREE.Sprite {
  const isLong = text.length > 3;
  const key = `${text}|${bg}|${fg}`;
  let tex = cache ? badgeTextureCache.get(key) : undefined;
  if (!tex) {
    const cw = isLong ? 256 : 128;
    tex = makeCanvasTexture(
      cw,
      128,
      (ctx, w, h) => paintBadge(ctx, w, h, text, bg, fg),
      { generateMipmaps: false }
    );
    if (cache) {
      tex.userData.shared = true;
      badgeTextureCache.set(key, tex);
    }
  }
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(isLong ? 1.05 : 0.62, 0.56, 1);
  return sprite;
}

/** 2D segment vs axis-aligned box test (Liang-Barsky), used for line-of-sight checks. */
export function segmentIntersectsBox2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): boolean {
  let t0 = 0.02;
  let t1 = 0.96;
  const dx = bx - ax;
  const dz = bz - az;
  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-6) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  return (
    clip(-dx, ax - minX) &&
    clip(dx, maxX - ax) &&
    clip(-dz, az - minZ) &&
    clip(dz, maxZ - az) &&
    t0 <= t1
  );
}

/** Baca posisi dunia langsung dari matrixWorld yang sudah dihitung renderer (tanpa updateWorldMatrix). */
export function readCachedWorldPosition(obj: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
  const e = obj.matrixWorld.elements;
  return out.set(e[12], e[13], e[14]);
}

export function tagInteractable(obj: THREE.Object3D, info: InteractableInfo) {
  obj.userData.interactable = info;
  obj.traverse((child) => {
    child.userData.interactable = info;
  });
}
