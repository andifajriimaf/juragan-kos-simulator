import * as THREE from 'three';
import { makeCanvasTexture } from './kosUtils.ts';

/** Carved wooden-plank gate sign with the kos name (hangs from the iron gate frame). */
export function makeGateSignTexture(name: string): THREE.CanvasTexture {
  return makeCanvasTexture(512, 160, (ctx, w, h) => {
    // Wooden plank base: warm brown gradient + horizontal plank seams + grain streaks
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#96683f');
    grad.addColorStop(0.5, '#855a34');
    grad.addColorStop(1, '#744a2a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 38, 18, 0.55)';
    ctx.lineWidth = 3;
    for (const seamY of [40, 80, 120]) {
      ctx.beginPath();
      ctx.moveTo(6, seamY);
      ctx.lineTo(w - 6, seamY);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 226, 170, 0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      const gy = 8 + ((i * 37) % (h - 16));
      const gx = (i * 91) % w;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(Math.min(w - 8, gx + 40 + (i % 5) * 14), gy);
      ctx.stroke();
    }
    // Corner nails
    ctx.fillStyle = '#d9c9a8';
    for (const [nx, ny] of [[18, 18], [w - 18, 18], [18, h - 18], [w - 18, h - 18]] as const) {
      ctx.beginPath();
      ctx.arc(nx, ny, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Painted carved lettering with a dark drop shadow for depth
    const upper = name.toUpperCase().slice(0, 18);
    ctx.textAlign = 'center';
    ctx.font = `bold ${upper.length > 12 ? 42 : 54}px sans-serif`;
    ctx.fillStyle = 'rgba(46, 28, 12, 0.85)';
    ctx.fillText(upper, w / 2, 78);
    ctx.fillStyle = '#fff7e0';
    ctx.fillText(upper, w / 2, 74);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = 'rgba(46, 28, 12, 0.85)';
    ctx.fillText('TERIMA KOS PUTRA / PUTRI - FREE WIFI', w / 2, 127, w - 40);
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('TERIMA KOS PUTRA / PUTRI - FREE WIFI', w / 2, 124, w - 40);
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
