// Kulit & sirip ikan prosedural (kanvas kecil 128×64, di-cache per spesies).
// Pemetaan UV badan: u = 0 ekor..1 moncong, v = keliling badan dengan jahitan di
// punggung → baris atas & bawah kanvas = punggung, baris tengah = perut. Pola
// digambar di setengah atas lalu dicerminkan otomatis ke sisi seberang.

import * as THREE from 'three';
import { makeCanvasTexture } from './kosUtils';

export type FishSkinKind =
  | 'lele'
  | 'nila'
  | 'patin'
  | 'gurame'
  | 'generic'
  | 'koi_kohaku'
  | 'koi_sanke'
  | 'koi_showa'
  | 'koi_ogon'
  | 'koi_tancho';

interface SkinPalette {
  readonly back: string;
  readonly flank: string;
  readonly belly: string;
}

const SKIN_PALETTE: Readonly<Record<FishSkinKind, SkinPalette>> = {
  lele: { back: '#293b51', flank: '#798da1', belly: '#dfdfcf' },
  nila: { back: '#1b5158', flank: '#68bcb0', belly: '#e4e9e1' },
  patin: { back: '#304f77', flank: '#99c7e3', belly: '#eef3f6' },
  gurame: { back: '#804122', flank: '#dfa246', belly: '#ffe5aa' },
  generic: { back: '#485d6a', flank: '#a3b5bf', belly: '#edf2f4' },
  koi_kohaku: { back: '#e6e0d1', flank: '#f5f1e6', belly: '#fbf8ef' },
  koi_sanke: { back: '#e6e0d1', flank: '#f5f1e6', belly: '#fbf8ef' },
  koi_showa: { back: '#2c2d2b', flank: '#57544c', belly: '#d9d2c3' },
  koi_ogon: { back: '#b47712', flank: '#e5af30', belly: '#f6e0a0' },
  koi_tancho: { back: '#ebe5d7', flank: '#f7f3e9', belly: '#fcf9f1' },
};

const SKIN_TEX_W = 128;
const SKIN_TEX_H = 64;
const FIN_TEX_SIZE = 64;

const skinCache = new Map<FishSkinKind, THREE.CanvasTexture>();
let finTexCache: THREE.CanvasTexture | null = null;

function drawBaseGradient(ctx: CanvasRenderingContext2D, w: number, h: number, pal: SkinPalette): void {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, pal.back);
  grad.addColorStop(0.2, pal.flank);
  grad.addColorStop(0.5, pal.belly);
  grad.addColorStop(0.8, pal.flank);
  grad.addColorStop(1, pal.back);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

/** Gambar satu setengah badan (y 0..h/2) lalu cerminkan ke setengah lainnya. */
function drawBothHalves(ctx: CanvasRenderingContext2D, h: number, draw: () => void): void {
  ctx.save();
  draw();
  ctx.translate(0, h);
  ctx.scale(1, -1);
  draw();
  ctx.restore();
}

function drawGillAndFace(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Tutup insang melengkung di belakang kepala
  ctx.strokeStyle = 'rgba(16, 24, 28, 0.3)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.82, h * 0.1);
  ctx.quadraticCurveTo(w * 0.775, h * 0.24, w * 0.81, h * 0.45);
  ctx.stroke();
  // Garis gurat sisi halus
  ctx.strokeStyle = 'rgba(230, 244, 248, 0.16)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(w * 0.24, h * 0.18);
  ctx.quadraticCurveTo(w * 0.5, h * 0.12, w * 0.76, h * 0.17);
  ctx.stroke();
  ctx.setLineDash([]);
  // Mulut kecil di ujung moncong
  ctx.strokeStyle = 'rgba(20, 20, 22, 0.55)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(w * 0.93, h * 0.245);
  ctx.quadraticCurveTo(w * 0.965, h * 0.275, w * 0.993, h * 0.25);
  ctx.stroke();
}

function drawScaleTexture(ctx: CanvasRenderingContext2D, w: number, h: number, alpha: number): void {
  ctx.strokeStyle = `rgba(18, 30, 34, ${alpha})`;
  ctx.lineWidth = 0.8;
  let row = 0;
  for (let y = h * 0.15; y <= h * 0.44; y += 3.4) {
    const offset = (row % 2) * 2.6;
    for (let x = 5 + offset; x <= w * 0.78; x += 5.2) {
      ctx.beginPath();
      ctx.arc(x, y, 2.2, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
    }
    row++;
  }
  ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.85})`;
  row = 0;
  for (let y = h * 0.15 + 0.8; y <= h * 0.44; y += 3.4) {
    const offset = (row % 2) * 2.6;
    for (let x = 5.6 + offset; x <= w * 0.78; x += 5.2) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
    }
    row++;
  }
}

function fillEllipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawKoiPatches(ctx: CanvasRenderingContext2D, w: number, h: number, kind: FishSkinKind): void {
  const red = 'rgba(214, 82, 26, 0.92)';
  const redBright = 'rgba(240, 122, 40, 0.72)';
  const sumi = 'rgba(26, 28, 30, 0.9)';
  const white = 'rgba(246, 242, 232, 0.94)';
  if (kind === 'koi_kohaku' || kind === 'koi_sanke') {
    fillEllipse(ctx, w * 0.16, h * 0.09, 9, 5.5, red);
    fillEllipse(ctx, w * 0.31, h * 0.05, 11, 6.5, red);
    fillEllipse(ctx, w * 0.31, h * 0.08, 5, 3, redBright);
    fillEllipse(ctx, w * 0.47, h * 0.13, 8, 5.5, red);
    fillEllipse(ctx, w * 0.63, h * 0.06, 10, 6, red);
    fillEllipse(ctx, w * 0.78, h * 0.1, 8, 5, red);
    if (kind === 'koi_sanke') {
      fillEllipse(ctx, w * 0.24, h * 0.17, 3, 2, sumi);
      fillEllipse(ctx, w * 0.4, h * 0.1, 2.6, 1.8, sumi);
      fillEllipse(ctx, w * 0.55, h * 0.18, 3.2, 2.1, sumi);
      fillEllipse(ctx, w * 0.7, h * 0.12, 2.4, 1.6, sumi);
      fillEllipse(ctx, w * 0.86, h * 0.17, 2.8, 1.8, sumi);
    }
  } else if (kind === 'koi_showa') {
    fillEllipse(ctx, w * 0.22, h * 0.13, 12, 7, white);
    fillEllipse(ctx, w * 0.48, h * 0.06, 13, 7.5, white);
    fillEllipse(ctx, w * 0.72, h * 0.14, 11, 6.5, white);
    fillEllipse(ctx, w * 0.34, h * 0.06, 9, 5.5, red);
    fillEllipse(ctx, w * 0.6, h * 0.12, 8.5, 5, red);
    fillEllipse(ctx, w * 0.84, h * 0.06, 7, 4.5, red);
  } else if (kind === 'koi_ogon') {
    for (let i = 0; i < 7; i++) {
      const x = w * (0.14 + i * 0.115);
      fillEllipse(ctx, x, h * (0.06 + (i % 2) * 0.1), 10, 2.2, 'rgba(255, 244, 196, 0.3)');
    }
  } else if (kind === 'koi_tancho') {
    // Bulatan merah khas Tancho di ubun-ubun (menyentuh jahitan punggung agar menyatu)
    fillEllipse(ctx, w * 0.79, h * 0.035, 9.5, 6.5, red);
    fillEllipse(ctx, w * 0.79, h * 0.03, 5, 3, redBright);
  }
}

function drawSkinPattern(ctx: CanvasRenderingContext2D, w: number, h: number, kind: FishSkinKind): void {
  if (kind === 'lele') {
    for (let i = 0; i < 26; i++) {
      const x = ((i * 37 + 11) % 100) / 100 * w;
      const y = h * (0.04 + ((i * 13) % 24) / 100);
      const rx = 3 + ((i * 7) % 5);
      const ry = 1.2 + ((i * 3) % 3) * 0.5;
      fillEllipse(ctx, x, y, rx, ry, i % 2 === 0 ? 'rgba(17, 29, 46, 0.32)' : 'rgba(223, 236, 235, 0.42)');
    }
  } else if (kind === 'nila') {
    const barXs = [0.17, 0.29, 0.41, 0.53, 0.65, 0.77];
    for (let i = 0; i < barXs.length; i++) {
      const bx = w * barXs[i];
      fillEllipse(ctx, bx, h * 0.21, 4.2, h * 0.2, 'rgba(18, 56, 62, 0.4)');
      fillEllipse(ctx, bx, h * 0.19, 2.1, h * 0.17, 'rgba(22, 46, 38, 0.28)');
    }
  } else if (kind === 'gurame') {
    for (let i = 0; i < 5; i++) {
      const x = w * (0.3 + i * 0.12);
      fillEllipse(ctx, x, h * (0.16 + (i % 2) * 0.04), 2.4, 1.6, 'rgba(42, 26, 14, 0.34)');
    }
  } else if (kind === 'patin' || kind === 'generic') {
    if (kind === 'patin') {
      fillEllipse(ctx, w * 0.39, h * 0.19, w * 0.39, 2.1, 'rgba(27, 55, 91, 0.6)');
    }
    fillEllipse(ctx, w * 0.45, h * 0.1, w * 0.26, 1.7, 'rgba(232, 244, 250, 0.16)');
  } else {
    drawKoiPatches(ctx, w, h, kind);
  }
}

function getFishSkinTexture(kind: FishSkinKind): THREE.CanvasTexture {
  const existing = skinCache.get(kind);
  if (existing) return existing;
  const pal = SKIN_PALETTE[kind];
  const tex = makeCanvasTexture(SKIN_TEX_W, SKIN_TEX_H, (ctx, w, h) => {
    drawBaseGradient(ctx, w, h, pal);
    drawBothHalves(ctx, h, () => {
      if (kind !== 'koi_ogon' && kind !== 'lele' && kind !== 'patin') {
        const scaleAlpha = kind.startsWith('koi_') ? 0.08 : kind === 'gurame' ? 0.2 : 0.14;
        drawScaleTexture(ctx, w, h, scaleAlpha);
      }
      drawGillAndFace(ctx, w, h);
      drawSkinPattern(ctx, w, h, kind);
    });
  });
  tex.userData.shared = true;
  skinCache.set(kind, tex);
  return tex;
}

function getFishFinTexture(): THREE.CanvasTexture {
  if (finTexCache) return finTexCache;
  const tex = makeCanvasTexture(FIN_TEX_SIZE, FIN_TEX_SIZE, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.74)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.24)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Jari-jari sirip menjalar dari akar (u=0) ke tepi (u=1)
    ctx.lineWidth = 1;
    for (let y = 2; y < h; y += 4) {
      ctx.strokeStyle = 'rgba(46, 58, 66, 0.34)';
      ctx.beginPath();
      ctx.moveTo(1, y);
      ctx.lineTo(w - 1, y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.beginPath();
      ctx.moveTo(1, y + 1);
      ctx.lineTo(w - 1, y + 1);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(38, 46, 54, 0.24)';
    ctx.fillRect(0, 0, w, 1);
    ctx.fillRect(0, h - 1, w, 1);
  });
  tex.userData.shared = true;
  finTexCache = tex;
  return tex;
}

export { getFishFinTexture, getFishSkinTexture };

/** Bersihkan cache tekstur ikan saat teardown dunia. */
export function disposeFishTextures(): void {
  for (const tex of skinCache.values()) tex.dispose();
  skinCache.clear();
  finTexCache?.dispose();
  finTexCache = null;
}
