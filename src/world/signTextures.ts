import * as THREE from 'three';
import { makeCanvasTexture } from './kosUtils.ts';

/** Shared wood-plank background painter for gate signs (brown gradient, seams, grain, nails). */
function paintSignWood(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#96683f');
  grad.addColorStop(0.5, '#855a34');
  grad.addColorStop(1, '#744a2a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(60, 38, 18, 0.5)';
  ctx.lineWidth = 3;
  const seams = Math.max(2, Math.round(h / 42));
  for (let i = 1; i < seams; i++) {
    const seamY = (h / seams) * i;
    ctx.beginPath();
    ctx.moveTo(4, seamY);
    ctx.lineTo(w - 4, seamY);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 226, 170, 0.15)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 30; i++) {
    const gy = 6 + ((i * 37) % Math.max(8, h - 12));
    const gx = (i * 91) % w;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(Math.min(w - 8, gx + 40 + (i % 5) * 14), gy);
    ctx.stroke();
  }
  ctx.fillStyle = '#d9c9a8';
  for (const [nx, ny] of [[16, 16], [w - 16, 16], [16, h - 16], [w - 16, h - 16]] as const) {
    ctx.beginPath();
    ctx.arc(nx, ny, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Draw text letter-by-letter along a circular arc (center below the canvas). */
function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  letterSpacing: number
): void {
  const totalAngle = ((text.length - 1) * letterSpacing) / radius;
  let angle = -Math.PI / 2 - totalAngle / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const ch of text) {
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    angle += letterSpacing / radius;
  }
}

/** Arched carved-wood gate sign texture with the kos name curved along the arch. */
export function makeGateSignTexture(name: string): THREE.CanvasTexture {
  return makeCanvasTexture(1024, 320, (ctx, w, h) => {
    paintSignWood(ctx, w, h);
    // Inner cream pinstripe following the arch (matches the extruded board silhouette)
    ctx.strokeStyle = 'rgba(255, 247, 224, 0.75)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(26, h - 14);
    ctx.lineTo(26, h * 0.42);
    ctx.quadraticCurveTo(26, 26, w / 2, 22);
    ctx.quadraticCurveTo(w - 26, 26, w - 26, h * 0.42);
    ctx.lineTo(w - 26, h - 14);
    ctx.stroke();
    const upper = name.toUpperCase().slice(0, 18);
    const fontPx = upper.length > 12 ? 84 : 108;
    ctx.font = `bold ${fontPx}px sans-serif`;
    // Gentle arch with tight letter spacing so the whole name fits inside the pillars.
    ctx.fillStyle = 'rgba(46, 28, 12, 0.85)';
    drawArcText(ctx, upper, w / 2, h * 3.55, h * 3.3, fontPx * 0.62);
    ctx.fillStyle = '#fff7e0';
    drawArcText(ctx, upper, w / 2, h * 3.55 - 5, h * 3.3, fontPx * 0.62);
  });
}

/** Small curved ribbon sub-sign texture under the main gate sign. */
export function makeGateSubSignTexture(text: string): THREE.CanvasTexture {
  return makeCanvasTexture(768, 128, (ctx, w, h) => {
    paintSignWood(ctx, w, h);
    ctx.strokeStyle = 'rgba(255, 247, 224, 0.7)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(14, h - 10);
    ctx.quadraticCurveTo(w / 2, -h * 0.55, w - 14, h - 10);
    ctx.stroke();
    ctx.font = 'bold 40px sans-serif';
    ctx.fillStyle = 'rgba(46, 28, 12, 0.85)';
    drawArcText(ctx, text.toUpperCase(), w / 2, h * 3.4, h * 3.15, 15);
    ctx.fillStyle = '#ffd98a';
    drawArcText(ctx, text.toUpperCase(), w / 2, h * 3.4 - 3, h * 3.15, 15);
  });
}

/** Plain flat wooden plank texture (the shabby starting gate sign, pre-renovation). */
export function makeFlatGateSignTexture(name: string): THREE.CanvasTexture {
  return makeCanvasTexture(512, 160, (ctx, w, h) => {
    paintSignWood(ctx, w, h);
    ctx.strokeStyle = 'rgba(255, 247, 224, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    const upper = name.toUpperCase().slice(0, 18);
    ctx.textAlign = 'center';
    ctx.font = `bold ${upper.length > 12 ? 44 : 56}px sans-serif`;
    ctx.fillStyle = 'rgba(46, 28, 12, 0.85)';
    ctx.fillText(upper, w / 2, 80);
    ctx.fillStyle = '#fff7e0';
    ctx.fillText(upper, w / 2, 76);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = 'rgba(46, 28, 12, 0.85)';
    ctx.fillText('TERIMA KOS PUTRA / PUTRI - FREE WIFI', w / 2, 128, w - 40);
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('TERIMA KOS PUTRA / PUTRI - FREE WIFI', w / 2, 125, w - 40);
  });
}

/** Dark residence plaque shown on the building. */
export function makeResidenceSignTexture(name: string): THREE.CanvasTexture {
  return makeCanvasTexture(512, 110, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(6, 6, w - 12, h - 12, 12);
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    const label = `★ ${name.toUpperCase().slice(0, 14)} RESIDENCE ★`;
    ctx.font = `bold ${label.length > 24 ? 26 : 32}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, h / 2 + 2);
  });
}

/** Warm speech-bubble sprite used for tenant complaints. */
export function makeOmelanSprite(text: string): THREE.Sprite {
  const tex = makeCanvasTexture(560, 144, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const bx = 16;
    const by = 12;
    const bw = w - 32;
    const bh = h - 42;
    const r = 28;
    const tailX = w / 2;
    const tailY = by + bh;

    // Helper path for unified rounded speech bubble + seamless pointer tail
    const drawBubblePath = () => {
      ctx.beginPath();
      ctx.moveTo(bx + r, by);
      ctx.lineTo(bx + bw - r, by);
      ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + r);
      ctx.lineTo(bx + bw, by + bh - r);
      ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - r, by + bh);
      ctx.lineTo(tailX + 16, tailY);
      ctx.lineTo(tailX, h - 8);
      ctx.lineTo(tailX - 16, tailY);
      ctx.lineTo(bx + r, by + bh);
      ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - r);
      ctx.lineTo(bx, by + r);
      ctx.quadraticCurveTo(bx, by, bx + r, by);
      ctx.closePath();
    };

    // Soft elevated shadow
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.42)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    const bg = ctx.createLinearGradient(0, by, 0, by + bh);
    bg.addColorStop(0, '#fffdf7');
    bg.addColorStop(1, '#ffedd5');
    ctx.fillStyle = bg;
    drawBubblePath();
    ctx.fill();
    ctx.restore();

    // Crisp warm coral-red outer border + inner top gloss highlight
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    drawBubblePath();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(bx + 5, by + 5, bw - 10, bh - 10, r - 4);
    ctx.stroke();

    // Left vibrant alert badge (!)
    const cx = bx + 42;
    const cy = by + bh / 2;
    const badgeGrad = ctx.createLinearGradient(cx - 20, cy - 20, cx + 20, cy + 20);
    badgeGrad.addColorStop(0, '#fb923c');
    badgeGrad.addColorStop(1, '#dc2626');
    ctx.fillStyle = badgeGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', cx, cy + 1);

    // Bold readable dialog text (auto-fitted so never clipped)
    const textCenterX = bx + 74 + (bw - 94) / 2;
    ctx.fillStyle = '#7f1d1d';
    ctx.font = '800 27px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, textCenterX, cy + 1, bw - 104);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sp.scale.set(2.15, 0.55, 1);
  return sp;
}
