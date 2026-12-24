// Plang nama ruko Pasar RT 04: satu resep gambar untuk semua kios (ikon, judul,
// subjudul, bingkai) supaya tidak ada lagi plang yang kepotong lisplang, teksnya
// melebar keluar kanvas, atau gayanya beda antar ruko. Juga banner promo gantung.

import * as THREE from 'three';
import { makeCanvasTexture } from '../kosUtils';

export type MarketSignIcon =
  | 'seed'
  | 'fishing'
  | 'furniture'
  | 'electronics'
  | 'sanitation'
  | 'decor'
  | 'pet';

export interface MarketSignSpec {
  readonly title: string;
  readonly subtitle: string;
  readonly icon: MarketSignIcon;
  readonly bgTop: string;
  readonly bgBottom: string;
  readonly accent: string;
  readonly ink: string;
  /** Warna bingkai kayu/logam 3D di sekeliling papan (hex angka). */
  readonly frameColor: number;
}

export interface MarketSignMount {
  readonly y: number;
  /** Posisi z permukaan dinding fasad pada koordinat lokal group toko. */
  readonly wallZ: number;
  /** 1 = menghadap +Z (deretan ruko utara), -1 = menghadap -Z (ruko seberang). */
  readonly facing: 1 | -1;
}

export type MarketAddBox = (
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  parent: THREE.Object3D,
  castShadow: boolean,
  receiveShadow: boolean
) => THREE.Mesh;

/** Ukuran papan utama; rasio 5,2:0,86 sama dengan kanvas 640×106 agar teks tidak gepeng. */
const SIGN_WIDTH = 5.2;
const SIGN_HEIGHT = 0.86;
const SIGN_TEX_W = 640;
const SIGN_TEX_H = 106;
const SIGN_FRAME_DEPTH = 0.18;
const SIGN_BOARD_DEPTH = 0.07;
const SIGN_FRAME_BAR = 0.07;

/** Banner promo gantung: papan 2,24×0,72 m dengan kanvas 448×144 (rasio 3,11:1). */
export const PROMO_BANNER_WIDTH = 2.24;
export const PROMO_BANNER_HEIGHT = 0.72;

function fontFor(weight: number, size: number): string {
  return `${weight} ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
}

/** Tulis satu baris teks di dalam lebar maksimum; font mengecil otomatis kalau kepanjangan. */
function drawFittedLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  baseline: number,
  maxWidth: number,
  maxSize: number,
  weight: number
): void {
  let size = maxSize;
  ctx.font = fontFor(weight, size);
  while (size > 12 && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = fontFor(weight, size);
  }
  ctx.fillText(text, x, baseline, maxWidth);
}

/** Ikon vektor sederhana (tanpa emoji) supaya hasil gambarnya sama di semua HP. */
function drawSignIcon(
  ctx: CanvasRenderingContext2D,
  icon: MarketSignIcon,
  cx: number,
  cy: number,
  radius: number,
  glyph: string,
  badge: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  const scale = radius / 24;
  ctx.scale(scale, scale);
  ctx.fillStyle = glyph;
  ctx.strokeStyle = glyph;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (icon === 'seed') {
    // Kecambah: tangkai + dua daun.
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.quadraticCurveTo(2, 4, 0, -2);
    ctx.stroke();
    ctx.save();
    ctx.translate(-7.5, -7);
    ctx.rotate(-0.65);
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(7.5, -10);
    ctx.rotate(0.55);
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (icon === 'fishing') {
    // Ikan: badan, ekor, mata.
    ctx.beginPath();
    ctx.ellipse(-3, 0, 12, 6.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(20, -8);
    ctx.lineTo(20, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = badge;
    ctx.beginPath();
    ctx.arc(-8, -1.5, 1.7, 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'furniture') {
    // Sofa: sandaran, dudukan, dua lengan.
    const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fill();
    };
    roundRect(-12, -10, 24, 12, 4);
    roundRect(-14, 0, 28, 8, 3);
    roundRect(-17, -4, 5.5, 11, 2.4);
    roundRect(11.5, -4, 5.5, 11, 2.4);
  } else if (icon === 'electronics') {
    // Kepingan salju: 3 sumbu + ujung bercabang.
    for (let k = 0; k < 3; k++) {
      const angle = (k * Math.PI) / 3;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      ctx.beginPath();
      ctx.moveTo(-dx * 15, -dy * 15);
      ctx.lineTo(dx * 15, dy * 15);
      ctx.stroke();
      for (const end of [-1, 1]) {
        const bx = dx * 15 * end;
        const by = dy * 15 * end;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - dx * 5 * end - dy * 4.5, by - dy * 5 * end + dx * 4.5);
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - dx * 5 * end + dy * 4.5, by - dy * 5 * end - dx * 4.5);
        ctx.stroke();
      }
    }
  } else if (icon === 'sanitation') {
    // Tetesan air.
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.bezierCurveTo(10, -5, 13, 5, 0, 15);
    ctx.bezierCurveTo(-13, 5, -10, -5, 0, -16);
    ctx.fill();
    ctx.fillStyle = badge;
    ctx.beginPath();
    ctx.ellipse(-4.5, 5, 2.2, 3.4, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'decor') {
    // Palet cat: badan bulat + lubang jempol & titik cat.
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = badge;
    ctx.beginPath();
    ctx.arc(-5.5, 3, 4, 0, Math.PI * 2);
    ctx.fill();
    for (const [px, py] of [
      [-5, -6],
      [1.5, -8],
      [7, -4],
      [7.5, 3],
    ] as const) {
      ctx.beginPath();
      ctx.arc(px, py, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Cakar kucing: bantalan besar + 4 jempol.
    ctx.beginPath();
    ctx.ellipse(0, 6.5, 9.6, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [px, py, r] of [
      [-10, -5.5, 4],
      [-3.5, -11, 4.2],
      [3.8, -11, 4.2],
      [10.4, -5.2, 4],
    ] as const) {
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function makeMarketSignTexture(spec: MarketSignSpec): THREE.CanvasTexture {
  return makeCanvasTexture(SIGN_TEX_W, SIGN_TEX_H, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, spec.bgTop);
    bg.addColorStop(1, spec.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Kilau pelan di atas & bayangan tipis di bawah supaya papan terasa berdimensi.
    const sheen = ctx.createLinearGradient(0, 0, 0, h);
    sheen.addColorStop(0, 'rgba(255,255,255,0.14)');
    sheen.addColorStop(0.42, 'rgba(255,255,255,0.02)');
    sheen.addColorStop(0.58, 'rgba(0,0,0,0)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    // Bingkai cat warna aksen + garis dalam tipis.
    ctx.strokeStyle = spec.accent;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(6, 6, w - 12, h - 12, 11);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(12, 12, w - 24, h - 24, 7);
    ctx.stroke();

    // Medali ikon di kiri.
    const cx = 58;
    const cy = h / 2;
    const r = 31;
    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.arc(cx, cy + 2, r - 4, 0, Math.PI * 2);
    ctx.fill();
    drawSignIcon(ctx, spec.icon, cx, cy, 19, spec.bgBottom, spec.accent);

    // Judul + garis aksen + subjudul (rata kiri, lebar aman 510 px).
    const textX = 105;
    const maxTextW = w - textX - 22;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = spec.ink;
    drawFittedLine(ctx, spec.title, textX, 53, maxTextW, 35, 800);
    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.roundRect(textX, 60, 100, 4, 2);
    ctx.fill();
    ctx.fillStyle = spec.ink;
    ctx.globalAlpha = 0.86;
    drawFittedLine(ctx, spec.subtitle, textX, 89, maxTextW, 19, 600);
    ctx.globalAlpha = 1;
  });
}

/**
 * Pasang papan nama ruko berbingkai di dinding fasad. Papan & bingkai selalu berada
 * di depan lisplang/kanopi supaya bacaan tidak pernah tertutup, dan material papan
 * dikembalikan agar MarketZone bisa menyalakannya pelan saat malam.
 */
export function addMarketSignboard(
  addBox: MarketAddBox,
  parent: THREE.Object3D,
  spec: MarketSignSpec,
  mount: MarketSignMount
): THREE.MeshStandardMaterial {
  const tex = makeMarketSignTexture(spec);
  const faceMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.44,
    metalness: 0.04,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0,
  });
  faceMat.userData.mutable = true;
  const frameMat = new THREE.MeshStandardMaterial({
    color: spec.frameColor,
    roughness: 0.55,
    metalness: 0.16,
  });

  const dir = mount.facing;
  const frameZ = mount.wallZ + dir * (SIGN_FRAME_DEPTH / 2);
  const boardZ = mount.wallZ + dir * (SIGN_FRAME_DEPTH - SIGN_BOARD_DEPTH / 2 - 0.035);

  // Papan teks (sedikit masuk ke dalam bingkai supaya seperti papan tanam).
  addBox(SIGN_WIDTH, SIGN_HEIGHT, SIGN_BOARD_DEPTH, 0, mount.y, boardZ, faceMat, parent, false, false);

  // Bingkai 3D: atas-bawah lalu kiri-kanan, pas mengelilingi tepi papan.
  const halfW = SIGN_WIDTH / 2;
  const halfH = SIGN_HEIGHT / 2;
  const outerW = SIGN_WIDTH + SIGN_FRAME_BAR * 2;
  const barCenterY = halfH + SIGN_FRAME_BAR / 2;
  const barCenterX = halfW + SIGN_FRAME_BAR / 2;
  addBox(outerW, SIGN_FRAME_BAR, SIGN_FRAME_DEPTH, 0, mount.y + barCenterY, frameZ, frameMat, parent, false, false);
  addBox(outerW, SIGN_FRAME_BAR, SIGN_FRAME_DEPTH, 0, mount.y - barCenterY, frameZ, frameMat, parent, false, false);
  addBox(SIGN_FRAME_BAR, SIGN_HEIGHT, SIGN_FRAME_DEPTH, -barCenterX, mount.y, frameZ, frameMat, parent, false, false);
  addBox(SIGN_FRAME_BAR, SIGN_HEIGHT, SIGN_FRAME_DEPTH, barCenterX, mount.y, frameZ, frameMat, parent, false, false);

  return faceMat;
}

/** Tekstur banner "PROMO HARI INI · DISKON 15%" untuk papan gantung ruko. */
export function makeMarketPromoTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(448, 144, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#ef4444');
    bg.addColorStop(1, '#991b1b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Pita diagonal tipis di kedua ujung.
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(54, 0);
    ctx.lineTo(0, 96);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w, h);
    ctx.lineTo(w - 54, h);
    ctx.lineTo(w, h - 96);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.roundRect(5, 5, w - 10, h - 10, 12);
    ctx.stroke();

    // Ikon label harga di kiri.
    const ix = 52;
    const iy = h / 2;
    ctx.save();
    ctx.translate(ix, iy);
    ctx.rotate(-0.42);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.roundRect(-22, -14, 44, 28, 6);
    ctx.fill();
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.arc(-12, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.font = fontFor(800, 17);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('%', 6, 1);
    ctx.restore();

    const textX = 92;
    const maxTextW = w - textX - 20;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fef08a';
    drawFittedLine(ctx, 'PROMO HARI INI', textX, 48, maxTextW, 26, 700);
    ctx.fillStyle = '#ffffff';
    drawFittedLine(ctx, 'DISKON 15%', textX, 110, maxTextW, 58, 800);
  });
}
