// Papan nama kayu berplank & bingkai ganda hangat untuk semua papan gapura kampung
// (KOSKITA / PASAR / Pasar RT 04 / gang Pasar / gang samping kos). Satu resep tekstur
// dipakai bersama supaya bentuk papan, huruf, & ukurannya sama di semua gapura.

import * as THREE from 'three';
import { makeCanvasTexture } from '../kosUtils.ts';

/** Isi papan nama gapura kampung: judul besar & subjudul kecil (opsional). */
export interface GateSignText {
  readonly title: string;
  readonly subtitle?: string;
}

/** Kerapatan kanvas papan nama: 200 px per meter (papan 0,72 m = kanvas 144 px). */
const SIGN_PX_PER_METER = 200;
/** Jarak aman teks dari tepi kiri/kanan papan (px logis). */
const SIGN_TEXT_MARGIN = 46;

/** Gambar latar papan kayu berplank, bingkai emas ganda, & paku sudut. */
export function drawGateSignBoard(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Papan kayu vertikal dengan variasi warna & serat halus. Jumlah plank ikut lebar papan
  // supaya papan gapura yang panjang tetap terlihat seperti papan, bukan bidang gepeng.
  ctx.fillStyle = '#3b1b07';
  ctx.fillRect(0, 0, w, h);
  const planks = Math.max(5, Math.round(w / 150));
  const plankW = w / planks;
  const tones = ['#5c3318', '#4e2912', '#65391b', '#552e14', '#47240e'];
  for (let i = 0; i < planks; i++) {
    const px = i * plankW;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, tones[i % tones.length]);
    grad.addColorStop(0.5, '#4e2a12');
    grad.addColorStop(1, tones[(i + 2) % tones.length]);
    ctx.fillStyle = grad;
    ctx.fillRect(px + 1, 2, plankW - 2, h - 4);
    // Celah gelap antar papan
    ctx.fillStyle = 'rgba(12, 5, 1, 0.55)';
    ctx.fillRect(px, 0, 1.5, h);
    // Serat kayu tipis
    ctx.strokeStyle = 'rgba(255, 216, 168, 0.08)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 3; g++) {
      const gy = 18 + g * 34 + (i % 2) * 9;
      ctx.beginPath();
      ctx.moveTo(px + 5, gy);
      ctx.quadraticCurveTo(px + plankW * 0.5, gy + 3, px + plankW - 5, gy - 1);
      ctx.stroke();
    }
  }
  // Gradasi tebal papan (atas lebih terang, bawah lebih gelap).
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(255, 230, 190, 0.14)');
  shade.addColorStop(0.28, 'rgba(255, 230, 190, 0)');
  shade.addColorStop(0.82, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  // Bingkai ganda: garis luar gelap, emas hangat, lalu garis dalam tipis.
  ctx.strokeStyle = 'rgba(20, 9, 2, 0.85)';
  ctx.lineWidth = 10;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 4;
  ctx.strokeRect(7.5, 7.5, w - 15, h - 15);
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(12.5, 12.5, w - 25, h - 25);

  // Paku di keempat sudut papan.
  const bolts: readonly [number, number][] = [
    [19, 19],
    [w - 19, 19],
    [19, h - 19],
    [w - 19, h - 19],
  ];
  for (const [bx, by] of bolts) {
    ctx.fillStyle = '#1c1108';
    ctx.beginPath();
    ctx.arc(bx, by, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(253, 230, 138, 0.6)';
    ctx.beginPath();
    ctx.arc(bx - 0.8, by - 0.8, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Tulis satu baris teks papan; huruf mengecil otomatis kalau teksnya kepanjangan. */
function drawFittedSignLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  baseline: number,
  maxWidth: number,
  maxSize: number,
  fill: string
): void {
  let size = maxSize;
  ctx.font = `bold ${size}px sans-serif`;
  while (size > 10 && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = `bold ${size}px sans-serif`;
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, baseline, maxWidth);
}

/**
 * Gambar papan nama kayu berbingkai + judul (dan subjudul bila ada). Ukuran huruf
 * mengikuti tinggi papan lalu membesar mengisi papan yang panjang, jadi semua gapura
 * memakai proporsi huruf yang sama tanpa ada teks yang keluar dari papan.
 */
export function drawGateSign(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: GateSignText
): void {
  drawGateSignBoard(ctx, w, h);
  ctx.textAlign = 'center';
  const maxTextW = Math.max(40, w - SIGN_TEXT_MARGIN * 2);
  const shadow = Math.max(1, Math.round(h * 0.015));
  const titleMax = Math.max(12, Math.round(h * (text.subtitle ? 0.4 : 0.46)));
  const titleY = Math.round(h * (text.subtitle ? 0.46 : 0.63));
  drawFittedSignLine(ctx, text.title, w / 2 + shadow, titleY + shadow, maxTextW, titleMax, 'rgba(0, 0, 0, 0.45)');
  drawFittedSignLine(ctx, text.title, w / 2, titleY, maxTextW, titleMax, '#fff7e0');
  if (text.subtitle) {
    const subMax = Math.max(10, Math.round(h * 0.15));
    const subY = Math.round(h * 0.77);
    drawFittedSignLine(ctx, text.subtitle, w / 2 + shadow, subY + shadow, maxTextW, subMax, 'rgba(0, 0, 0, 0.4)');
    drawFittedSignLine(ctx, text.subtitle, w / 2, subY, maxTextW, subMax, '#fde68a');
    return;
  }
  // Garis aksen emas kecil di bawah judul untuk papan penunjuk arah tanpa subjudul.
  ctx.fillStyle = 'rgba(251, 191, 36, 0.7)';
  ctx.fillRect(
    w / 2 - titleMax * 0.78,
    Math.round(h * 0.75),
    titleMax * 1.56,
    Math.max(2, Math.round(h * 0.02))
  );
}

/** Buat tekstur papan nama gapura (ukuran papan dalam meter) dengan resep yang sama. */
export function makeGateSignTexture(
  widthMeters: number,
  heightMeters: number,
  text: GateSignText
): THREE.CanvasTexture {
  const w = Math.max(64, Math.round(widthMeters * SIGN_PX_PER_METER));
  const h = Math.max(32, Math.round(heightMeters * SIGN_PX_PER_METER));
  return makeCanvasTexture(w, h, (ctx, cw, ch) => drawGateSign(ctx, cw, ch, text));
}
