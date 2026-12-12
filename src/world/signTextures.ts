import * as THREE from 'three';
import { makeCanvasTexture } from './kosUtils.ts';

/** Red gate sign with the kos name. */
export function makeGateSignTexture(name: string): THREE.CanvasTexture {
  return makeCanvasTexture(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(8, 8, w - 16, h - 16, 12);
    ctx.stroke();
    ctx.fillStyle = '#fffbeb';
    const upper = name.toUpperCase().slice(0, 18);
    ctx.font = `bold ${upper.length > 12 ? 42 : 54}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(upper, w / 2, 76);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('TERIMA KOS PUTRA / PUTRI - FREE WIFI', w / 2, 126, w - 40);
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
