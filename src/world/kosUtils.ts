import * as THREE from 'three';
import type { InteractableInfo } from '../types';

/** Creates an sRGB canvas texture and draws into it. */
export function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function disposeSprite(sprite: THREE.Sprite | null | undefined) {
  if (!sprite) return;
  const mat = sprite.material as THREE.SpriteMaterial | undefined;
  mat?.map?.dispose();
  mat?.dispose();
}

/** Rounded badge or circular icon sprite used above characters and objects. */
export function makeBadgeSprite(text: string, bg: string, fg = '#ffffff'): THREE.Sprite {
  const isLong = text.length > 3;
  const cw = isLong ? 256 : 128;
  const tex = makeCanvasTexture(cw, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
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
  });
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

export function tagInteractable(obj: THREE.Object3D, info: InteractableInfo) {
  obj.userData.interactable = info;
  obj.traverse((child) => {
    child.userData.interactable = info;
  });
}
