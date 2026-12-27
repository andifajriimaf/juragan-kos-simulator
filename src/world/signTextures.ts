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
  vip: { boardLight: '#214e3d', boardDark: '#102e25', ink: '#ffdf91', trim: '#d8a94b' },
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

/** Palet spanduk "TERIMA KOS": kain, tinta judul, pita, & lis yang senada dengan tema kos. */
export interface BannerPalette {
  clothLight: string;
  clothDark: string;
  title: string;
  ribbon: string;
  ribbonInk: string;
  trim: string;
}

const BANNER_PALETTES: Record<string, BannerPalette> = {
  // Krem dinding kos, terakota genteng, & lis emas klasik.
  klasik: {
    clothLight: '#fff7e8',
    clothDark: '#f1d9b0',
    title: '#8a2f1c',
    ribbon: '#9a3412',
    ribbonInk: '#fff4dd',
    trim: '#d8a94b',
  },
  minimalis: {
    clothLight: '#ffffff',
    clothDark: '#e4eff9',
    title: '#263547',
    ribbon: '#3d4a52',
    ribbonInk: '#f4f8fb',
    trim: '#8fa3b8',
  },
  industrial: {
    clothLight: '#f1ebe4',
    clothDark: '#d6cfc5',
    title: '#27272a',
    ribbon: '#33312e',
    ribbonInk: '#f3efe9',
    trim: '#9a3412',
  },
  japandi: {
    clothLight: '#f8f2e4',
    clothDark: '#e6d6ba',
    title: '#4d3220',
    ribbon: '#3e2723',
    ribbonInk: '#f7edda',
    trim: '#c87d32',
  },
  sultan: {
    clothLight: '#1c1f2a',
    clothDark: '#090a0e',
    title: '#fde68a',
    ribbon: '#c88a1e',
    ribbonInk: '#1a1204',
    trim: '#e3b64c',
  },
};

/** Palet spanduk untuk tema kos (tanpa tema / 'klasik' memakai palet klasik). */
export function resolveBannerPalette(themeId?: string | null): BannerPalette {
  return (themeId ? BANNER_PALETTES[themeId] : undefined) ?? BANNER_PALETTES.klasik;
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
    subtitle: 'BLOK B · VIP',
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
    const style = !themeId || themeId === 'klasik' ? 'vip' : themeId;
    drawSignBoard(ctx, w, h, blockBSignText(name), painted, style);
  });
}

/** Ikon rumah kecil di kiri-kanan judul spanduk: atap, badan, & pintu. */
function drawBannerHouseEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  roof: string,
  body: string,
  door: string
): void {
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(cx - s, cy - s * 0.1);
  ctx.lineTo(cx, cy - s);
  ctx.lineTo(cx + s, cy - s * 0.1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(cx - s * 0.68, cy - s * 0.1, s * 1.36, s * 0.98, s * 0.12);
  ctx.fill();

  ctx.fillStyle = door;
  ctx.beginPath();
  ctx.roundRect(cx - s * 0.18, cy + s * 0.3, s * 0.36, s * 0.58, s * 0.08);
  ctx.fill();
}

/**
 * Spanduk "TERIMA KOS": kain krem hangat senada dinding kos, pita samping &
 * pil terakota seperti genteng, lis emas, ikon rumah, & paku keling di sudut.
 */
function drawKosBanner(ctx: CanvasRenderingContext2D, w: number, h: number, pal: BannerPalette): void {
  const bandW = 56;
  const cloth = ctx.createLinearGradient(0, 0, 0, h);
  cloth.addColorStop(0, pal.clothLight);
  cloth.addColorStop(1, pal.clothDark);
  ctx.fillStyle = cloth;
  ctx.fillRect(0, 0, w, h);

  // Kilap kain di sisi atas.
  const gloss = ctx.createLinearGradient(0, 0, 0, h * 0.5);
  gloss.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(0, 0, w, h * 0.5);

  // Anyaman kain tipis.
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.05)';
  ctx.lineWidth = 2;
  for (let x = 28; x < w; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.restore();

  // Bayangan lipatan kain di bagian bawah.
  const foldShade = ctx.createLinearGradient(0, h * 0.76, 0, h);
  foldShade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  foldShade.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
  ctx.fillStyle = foldShade;
  ctx.fillRect(0, h * 0.76, w, h * 0.24);

  // Pita samping + garis lis, warnanya senada genteng & lis bangunan.
  ctx.fillStyle = pal.ribbon;
  ctx.fillRect(0, 0, bandW, h);
  ctx.fillRect(w - bandW, 0, bandW, h);
  const bandShade = ctx.createLinearGradient(0, 0, 0, h);
  bandShade.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  bandShade.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
  bandShade.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
  ctx.fillStyle = bandShade;
  ctx.fillRect(0, 0, bandW, h);
  ctx.fillRect(w - bandW, 0, bandW, h);
  ctx.fillStyle = pal.trim;
  ctx.fillRect(bandW - 4, 0, 4, h);
  ctx.fillRect(w - bandW, 0, 4, h);

  // Bingkai lis mengelilingi kain.
  ctx.strokeStyle = pal.trim;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(bandW + 14, 14, w - bandW * 2 - 28, h - 28, 18);
  ctx.stroke();

  // Pendaran lembut di belakang judul.
  const glow = ctx.createRadialGradient(w / 2, h * 0.36, 24, w / 2, h * 0.36, w * 0.34);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(bandW, 0, w - bandW * 2, h);

  // Ikon rumah kiri-kanan judul (atap lis, badan pita).
  drawBannerHouseEmblem(ctx, 134, 146, 34, pal.trim, pal.ribbon, pal.clothLight);
  drawBannerHouseEmblem(ctx, w - 134, 146, 34, pal.trim, pal.ribbon, pal.clothLight);

  // Judul besar.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pal.title;
  ctx.font = '900 104px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 4;
  ctx.fillText('TERIMA KOS', w / 2, 142, 640);
  ctx.restore();

  // Garis pemisah dengan intan kecil di tengah.
  ctx.strokeStyle = pal.trim;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(w / 2 + dir * 26, 206);
    ctx.lineTo(w / 2 + dir * 170, 206);
    ctx.stroke();
  }
  ctx.fillStyle = pal.trim;
  ctx.beginPath();
  ctx.moveTo(w / 2, 197);
  ctx.lineTo(w / 2 + 9, 206);
  ctx.lineTo(w / 2, 215);
  ctx.lineTo(w / 2 - 9, 206);
  ctx.closePath();
  ctx.fill();

  // Pil teks informasi di bawah judul.
  const pillW = 660;
  const pillH = 76;
  const pillX = (w - pillW) / 2;
  const pillY = 232;
  ctx.fillStyle = pal.ribbon;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.strokeStyle = pal.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(pillX + 5, pillY + 5, pillW - 10, pillH - 10, (pillH - 10) / 2);
  ctx.stroke();
  ctx.fillStyle = pal.ribbonInk;
  ctx.font = '800 31px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('KAMAR BERSIH • WIFI • STRATEGIS', w / 2, pillY + pillH / 2 + 1, pillW - 64);

  // Ornamen tiga intan kecil di bawah pil.
  for (const ox of [-20, 0, 20]) {
    const r = ox === 0 ? 7 : 4.5;
    ctx.fillStyle = pal.trim;
    ctx.beginPath();
    ctx.moveTo(w / 2 + ox, 334 - r);
    ctx.lineTo(w / 2 + ox + r, 334);
    ctx.lineTo(w / 2 + ox, 334 + r);
    ctx.lineTo(w / 2 + ox - r, 334);
    ctx.closePath();
    ctx.fill();
  }

  // Paku keling logam di keempat sudut.
  for (const [gx, gy] of [
    [28, 26],
    [w - 28, 26],
    [28, h - 26],
    [w - 28, h - 26],
  ]) {
    ctx.fillStyle = pal.trim;
    ctx.beginPath();
    ctx.arc(gx, gy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.arc(gx, gy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    ctx.arc(gx - 4, gy - 4, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Spanduk "TERIMA KOS" di pagar depan: palet kain mengikuti tema kos aktif. */
export function makeKosBannerTexture(themeId?: string | null): THREE.CanvasTexture {
  return makeCanvasTexture(1024, 384, (ctx, w, h) => {
    drawKosBanner(ctx, w, h, resolveBannerPalette(themeId));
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
