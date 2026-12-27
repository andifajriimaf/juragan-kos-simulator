// Papan "TUTUP" yang digantung di pintu ruko Pasar RT 04 saat tokonya tutup.
// Tekstur kecil digambar sekali per ruko dan dipakai ulang untuk seluruh masa tutup.

import * as THREE from 'three';
import type { MarketShopId } from '../../types.ts';
import { formatMarketShopHours } from '../../game/sideZone/marketHours.ts';
import { makeCanvasTexture } from '../kosUtils';

const CLOSED_SIGN_TEX_W = 384;
const CLOSED_SIGN_TEX_H = 168;

function closedSignFont(weight: number, size: number): string {
  return `${weight} ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
}

/** Tekstur papan gantung "TUTUP — BUKA 07.00 – 17.00" untuk ruko `shop`. */
export function makeMarketClosedSignTexture(shop: MarketShopId): THREE.CanvasTexture {
  const hoursLabel = formatMarketShopHours(shop);
  return makeCanvasTexture(CLOSED_SIGN_TEX_W, CLOSED_SIGN_TEX_H, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#337866');
    bg.addColorStop(1, '#163e3c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const sheen = ctx.createLinearGradient(0, 0, 0, h);
    sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0.02)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#eeb56c';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(8, 8, w - 16, h - 16, 14);
    ctx.stroke();

    ctx.fillStyle = '#ffde99';
    for (const x of [38, w-38]) {
      ctx.save();
      ctx.translate(x, 78);
      ctx.rotate(Math.PI/4);
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
    }

    // Lubang tali gantungan pintu di bagian atas papan.
    ctx.fillStyle = '#eeb56c';
    ctx.beginPath();
    ctx.arc(w / 2, 19, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffefce';
    ctx.font = closedSignFont(800, 62);
    ctx.fillText('TUTUP', w / 2, h * 0.44, w - 48);

    ctx.fillStyle = '#ffe1a3';
    ctx.font = closedSignFont(700, 27);
    ctx.fillText(`BUKA ${hoursLabel}`, w / 2, h * 0.77, w - 48);

    // Ikon jam kecil di tengah atas sebagai penanda jam buka.
    ctx.translate(w/2-38, -19);
    ctx.fillStyle = '#21564c';
    ctx.beginPath();
    ctx.arc(38, 42, 16, 0, Math.PI*2);
    ctx.fill();
    ctx.strokeStyle = '#ffe1a3';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(38, 42, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(38, 42);
    ctx.lineTo(38, 33);
    ctx.moveTo(38, 42);
    ctx.lineTo(45, 46);
    ctx.stroke();
  });
}
