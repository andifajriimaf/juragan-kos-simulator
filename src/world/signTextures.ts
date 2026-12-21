import * as THREE from 'three';
import { makeCanvasTexture } from './kosUtils.ts';
import { createSeededRandom } from '../game/core/rng.ts';

/** Palet plang kosan yang sudah dicat rapi, mengikuti tema kos aktif. */
export interface GateSignPalette {
  boardLight: string;
  boardDark: string;
  ink: string;
  trim: string;
}

const GATE_SIGN_PALETTES: Record<string, GateSignPalette> = {
  klasik: { boardLight: '#7b3428', boardDark: '#4a1f18', ink: '#fdf4e0', trim: '#d8a94b' },
  minimalis: { boardLight: '#3d4a52', boardDark: '#22303a', ink: '#f4f8fb', trim: '#c2ced6' },
  industrial: { boardLight: '#33312e', boardDark: '#1c1b1a', ink: '#f3efe9', trim: '#a49a90' },
  japandi: { boardLight: '#523d2c', boardDark: '#32261b', ink: '#f7edda', trim: '#bd8d60' },
  sultan: { boardLight: '#1b1d24', boardDark: '#0a0b0f', ink: '#fde68a', trim: '#e3b64c' },
};

/** Palet plang untuk tema kos (tanpa tema / 'klasik' memakai palet klasik). */
export function resolveGateSignPalette(themeId?: string | null): GateSignPalette {
  return (themeId ? GATE_SIGN_PALETTES[themeId] : undefined) ?? GATE_SIGN_PALETTES.klasik;
}

/** Isi teks satu plang: judul besar + baris kecil di bawahnya. */
interface SignBoardText {
  title: string;
  subtitle: string;
}

/** Huruf plang: kecilkan font kalau namanya panjang supaya tetap muat. */
function gateSignFont(size: number, length: number): string {
  return `bold ${length > 12 ? size * 0.78 : size}px "Plus Jakarta Sans", system-ui, sans-serif`;
}

/** Plang kosan lapuk: papan kayu pudar, sisa cat lama mengelupas, huruf pudar & berkarat. */
function drawWeatheredGateSign(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: SignBoardText
): void {
  const rand = createSeededRandom(9137);
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#7a6a57');
  base.addColorStop(0.58, '#6c5c49');
  base.addColorStop(1, '#584a3a');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Serat kayu memanjang (tipis & melengkung, bukan garis lurus sempurna).
  for (let i = 0; i < 64; i++) {
    const y = rand() * h;
    ctx.strokeStyle = rand() > 0.45 ? 'rgba(38, 30, 22, 0.16)' : 'rgba(214, 200, 178, 0.10)';
    ctx.lineWidth = 1 + rand() * 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 64; x <= w; x += 64) {
      ctx.lineTo(x, y + Math.sin((x / w) * 6 + i) * 2.4);
    }
    ctx.stroke();
  }

  // Sambungan tiga papan: celah gelap dengan pantulan tipis di atasnya.
  for (const ty of [h / 3, (2 * h) / 3]) {
    ctx.fillStyle = 'rgba(28, 20, 14, 0.45)';
    ctx.fillRect(0, ty - 1.5, w, 3);
    ctx.fillStyle = 'rgba(226, 214, 192, 0.13)';
    ctx.fillRect(0, ty - 3.5, w, 2);
  }

  // Sisa cat merah kusam yang mengelupas — tidak menutupi seluruh papan.
  for (let i = 0; i < 26; i++) {
    const px = rand() * w;
    const py = rand() * h;
    const pr = 18 + rand() * 70;
    ctx.globalAlpha = 0.10 + rand() * 0.16;
    ctx.fillStyle = '#7d352a';
    ctx.beginPath();
    ctx.ellipse(px, py, pr, pr * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Lumut kehijauan di bagian bawah & aliran air kotor dari atas.
  for (let i = 0; i < 16; i++) {
    const px = rand() * w;
    const py = h * 0.62 + rand() * h * 0.4;
    const pr = 14 + rand() * 42;
    ctx.globalAlpha = 0.10 + rand() * 0.10;
    ctx.fillStyle = '#56683f';
    ctx.beginPath();
    ctx.ellipse(px, py, pr, pr * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const sx of [0.12, 0.38, 0.66, 0.86]) {
    ctx.fillStyle = 'rgba(60, 45, 30, 0.15)';
    ctx.fillRect(w * sx, 0, 6 + rand() * 12, 30 + rand() * 70);
  }

  // Huruf lama: pudar, tulisan tangan papan reklame sekadarnya.
  const upper = text.title;
  ctx.save();
  ctx.globalAlpha = 0.66;
  ctx.fillStyle = '#efe3c9';
  ctx.font = gateSignFont(54, upper.length);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(upper, w / 2, 76);
  ctx.globalAlpha = 0.4;
  ctx.font = 'bold 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(text.subtitle, w / 2, 126, w - 40);
  ctx.restore();

  // Cat huruf terkelupas: bintik papan menutupi sebagian huruf.
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(96, 82, 64, ${0.35 + rand() * 0.5})`;
    ctx.fillRect(rand() * w, 30 + rand() * (h - 44), 2 + rand() * 9, 2 + rand() * 7);
  }

  // Bingkai cat emas yang hampir habis.
  ctx.strokeStyle = 'rgba(216, 169, 75, 0.34)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(11, 11, w - 22, h - 22, 12);
  ctx.stroke();

  // Paku berkarat di keempat sudut + aliran karat ke bawah.
  for (const [nx, ny] of [
    [22, 22],
    [w - 22, 22],
    [22, h - 22],
    [w - 22, h - 22],
  ]) {
    ctx.fillStyle = 'rgba(58, 40, 28, 0.85)';
    ctx.beginPath();
    ctx.arc(nx, ny, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(126, 74, 38, 0.28)';
    ctx.fillRect(nx - 1.5, ny, 3, 8 + rand() * 16);
  }

  // Tepi lebih gelap supaya papan terlihat kusam & tua.
  const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.62);
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(24, 18, 12, 0.4)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

/** Plang kosan rapi setelah dicat: enamel baru, huruf tegas, bingkai & keling ikut tema kos. */
function drawPaintedGateSign(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: SignBoardText,
  themeId?: string | null
): void {
  const pal = resolveGateSignPalette(themeId);
  const board = ctx.createLinearGradient(0, 0, 0, h);
  board.addColorStop(0, pal.boardLight);
  board.addColorStop(1, pal.boardDark);
  ctx.fillStyle = board;
  ctx.fillRect(0, 0, w, h);

  // Kilap enamel di bagian atas.
  const gloss = ctx.createLinearGradient(0, 0, 0, h * 0.55);
  gloss.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
  gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(0, 0, w, h * 0.55);

  // Bingkai ganda: lis tema + garis dalam gelap.
  ctx.strokeStyle = pal.trim;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.roundRect(9, 9, w - 18, h - 18, 12);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(17, 17, w - 34, h - 34, 8);
  ctx.stroke();

  const upper = text.title;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = pal.ink;
  ctx.font = gateSignFont(54, upper.length);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(upper, w / 2, 74);
  ctx.restore();

  ctx.fillStyle = pal.trim;
  ctx.font = 'bold 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text.subtitle, w / 2, 127, w - 46);

  // Keling logam di tiap sudut.
  for (const [nx, ny] of [
    [24, 24],
    [w - 24, 24],
    [24, h - 24],
    [w - 24, h - 24],
  ]) {
    ctx.fillStyle = pal.trim;
    ctx.beginPath();
    ctx.arc(nx, ny, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.arc(nx, ny, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pantulan tipis menyilang supaya terlihat seperti papan dicat baru.
  const sheen = ctx.createLinearGradient(0, h, w, 0);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.07)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
}

/** Susunan teks plang Blok A (gerbang): nama kos + informasi kos. */
export function gateSignText(name: string): SignBoardText {
  return {
    title: name.toUpperCase().slice(0, 18),
    subtitle: 'TERIMA KOS PUTRA / PUTRI - FREE WIFI',
  };
}

/** Susunan teks plang Blok B: nama kos yang sama, ditandai bloknya. */
export function blockBSignText(name: string): SignBoardText {
  return {
    title: name.toUpperCase().slice(0, 18),
    subtitle: 'BLOK B · VIP RESIDENCE - FREE WIFI',
  };
}

/**
 * Gambar papan plang dengan gaya yang sama untuk Blok A maupun Blok B:
 * sebelum kos dicat papannya kayu lapuk, setelah upgrade cat/tema jadi enamel rapi
 * dengan palet tema aktif.
 */
function drawSignBoard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: SignBoardText,
  painted: boolean,
  themeId?: string | null
): void {
  if (painted) {
    drawPaintedGateSign(ctx, w, h, text, themeId);
  } else {
    drawWeatheredGateSign(ctx, w, h, text);
  }
}

/**
 * Plang nama kos di gerbang Blok A. Sebelum kos dicat, plangnya papan kayu lapuk
 * dengan sisa cat mengelupas (`painted = false`); setelah upgrade cat / tema /
 * fasad mewah dipakai, plangnya ikut rapi & warnanya menyatu dengan tema kos.
 */
export function makeGateSignTexture(
  name: string,
  painted = false,
  themeId?: string | null
): THREE.CanvasTexture {
  return makeCanvasTexture(512, 160, (ctx, w, h) => {
    drawSignBoard(ctx, w, h, gateSignText(name), painted, themeId);
  });
}

/**
 * Plang Blok B — gaya & progresinya sama dengan plang Blok A supaya kedua
 * bangunan tidak terlihat berbeda gaya.
 */
export function makeBlockBSignTexture(
  name: string,
  painted = true,
  themeId?: string | null
): THREE.CanvasTexture {
  return makeCanvasTexture(512, 160, (ctx, w, h) => {
    drawSignBoard(ctx, w, h, blockBSignText(name), painted, themeId);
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
