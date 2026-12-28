import * as THREE from 'three';
import { getTextureMaxAnisotropy } from './stylized.ts';

/**
 * Tekstur prosedural PBR permukaan kamar: ubin keramik kamar mandi, papan kayu lantai kamar,
 * dan dinding cat berplester. Semua diffuse netral-terang supaya warnanya datang dari `color`
 * material (map dikalikan color — jadi cat dinding tetap bisa diganti warna), dilengkapi
 * bumpMap & roughnessMap ringan (128px) yang di-cache dan dibagi ke semua kamar agar hemat GPU HP.
 */
export type RoomSurfaceKind = 'bathTile' | 'woodPlank' | 'plaster';

const SIZE = 256;
const PBR_SIZE = 128;

const diffuseCache: Partial<Record<RoomSurfaceKind, THREE.CanvasTexture>> = {};
const bumpCache: Partial<Record<RoomSurfaceKind, THREE.CanvasTexture>> = {};
const roughnessCache: Partial<Record<RoomSurfaceKind, THREE.CanvasTexture>> = {};

function makeRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Ubin keramik kamar mandi 2×2: nat abu-abu cekung, variasi tonal halus per ubin, & kilap porselen. */
function drawBathTile(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#aeb7c0';
  ctx.fillRect(0, 0, w, h);
  const rand = makeRand(7711);
  const cells = 2;
  const step = w / cells;
  const pad = 4;
  const tileShades = ['#f3f6fa', '#eef3f8', '#f5f7fb', '#ecf2f7'];

  // Butiran halus di nat semen
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 102, 112, 0.22)' : 'rgba(220, 228, 236, 0.16)';
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }

  for (let gx = 0; gx < cells; gx++) {
    for (let gy = 0; gy < cells; gy++) {
      const x = gx * step + pad;
      const y = gy * step + pad;
      const sz = step - pad * 2;
      const baseShade = tileShades[(gx * cells + gy) % tileShades.length];

      // Bayangan cekung tipis di tepi nat (bawah-kanan ubin)
      ctx.fillStyle = 'rgba(96, 108, 120, 0.34)';
      ctx.beginPath();
      ctx.roundRect(x + 1.5, y + 1.5, sz, sz, 5);
      ctx.fill();

      // Permukaan ubin dengan gradasi glasir porselen halus
      const grad = ctx.createLinearGradient(x, y, x + sz, y + sz);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.28, baseShade);
      grad.addColorStop(1, '#e3eaf2');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x, y, sz, sz, 5);
      ctx.fill();

      // Motif mineral / bekas air samar agar terasa keramik nyata, bukan plastik rata
      for (let i = 0; i < 30; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(148, 160, 172, 0.13)' : 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.ellipse(
          x + rand() * sz,
          y + rand() * sz,
          4 + rand() * 14,
          3 + rand() * 9,
          rand() * Math.PI,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      // Micro-grain keramik halus
      for (let i = 0; i < 120; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 142, 154, 0.08)' : 'rgba(255, 255, 255, 0.12)';
        ctx.fillRect(x + 3 + rand() * (sz - 6), y + 3 + rand() * (sz - 6), 1.5, 1.5);
      }

      // Bevel kilap tipis di sisi atas-kiri
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + sz - 4);
      ctx.lineTo(x + 4, y + 4);
      ctx.lineTo(x + sz - 4, y + 4);
      ctx.stroke();
    }
  }
}

/** Papan kayu lantai kamar: 4 papan per tekstur, serat berlapis, mata kayu halus, & celah bevel. */
function drawWoodPlank(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const rand = makeRand(3391);
  const boards = 4;
  const bh = h / boards;
  const tones = ['#f2e2ca', '#e7d3b4', '#eedac0', '#e3cea9'];
  const edgeTones = ['#e4cea8', '#d9c09b', '#e1c8a3', '#d6bc95'];

  for (let b = 0; b < boards; b++) {
    const y0 = b * bh;
    const grad = ctx.createLinearGradient(0, y0, 0, y0 + bh);
    grad.addColorStop(0, edgeTones[b % edgeTones.length]);
    grad.addColorStop(0.18, tones[b % tones.length]);
    grad.addColorStop(0.82, tones[b % tones.length]);
    grad.addColorStop(1, edgeTones[b % edgeTones.length]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0 + 1, w, bh - 2);

    // Pita serat lebar lembut (organic wood tone variation)
    for (let i = 0; i < 8; i++) {
      const fy = y0 + 5 + rand() * (bh - 10);
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(154, 118, 78, 0.14)' : 'rgba(255, 246, 232, 0.18)';
      ctx.lineWidth = 4 + rand() * 5;
      ctx.beginPath();
      ctx.moveTo(0, fy);
      ctx.bezierCurveTo(w * 0.33, fy + (rand() - 0.5) * 6, w * 0.66, fy + (rand() - 0.5) * 6, w, fy);
      ctx.stroke();
    }

    // Serat kayu halus searah papan (horizontal)
    for (let i = 0; i < 52; i++) {
      const fy = y0 + 3 + rand() * (bh - 6);
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(146, 110, 72, 0.34)' : 'rgba(116, 84, 48, 0.2)';
      ctx.lineWidth = i % 2 === 0 ? 1 : 1.75;
      ctx.beginPath();
      ctx.moveTo(0, fy);
      ctx.bezierCurveTo(w * 0.33, fy + (rand() - 0.5) * 4.5, w * 0.66, fy + (rand() - 0.5) * 4.5, w, fy);
      ctx.stroke();
    }

    // Mata kayu halus (1 per 2 papan)
    if (b % 2 === 0) {
      const kx = 48 + rand() * (w - 96);
      const ky = y0 + bh * (0.35 + rand() * 0.3);
      for (let ring = 8; ring >= 2; ring -= 3) {
        ctx.strokeStyle = 'rgba(112, 78, 44, 0.22)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(kx, ky, ring * 1.4, ring * 0.55, 0.08, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Celah gelap antar papan + highlight bevel tipis di sisi bawah celah
    ctx.fillStyle = 'rgba(98, 70, 40, 0.58)';
    ctx.fillRect(0, y0, w, 2);
    ctx.fillStyle = 'rgba(255, 248, 236, 0.22)';
    ctx.fillRect(0, y0 + 2, w, 1);

    // Sambungan ujung papan (staggered agar tidak tampak berulang)
    const seamX = 36 + rand() * (w - 72);
    ctx.fillStyle = 'rgba(98, 70, 40, 0.52)';
    ctx.fillRect(seamX, y0, 2, bh);

    // Micro-grain pori kayu & debu halus
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 250, 242, 0.14)' : 'rgba(110, 80, 48, 0.15)';
      ctx.fillRect(rand() * w, y0 + 2 + rand() * (bh - 4), 2.5 + rand() * 4, 1);
    }
  }
}

/** Dinding cat berplester (aci semen): elusan trowel halus, mottle hangat-dingin, & micro-grain pasir. */
function drawPlaster(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#f6f5f3';
  ctx.fillRect(0, 0, w, h);
  const rand = makeRand(5519);

  // Variasi tonal lembut ala plester acian
  for (let i = 0; i < 84; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 14 + rand() * 38;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(255, 255, 255, 0.32)'
        : i % 3 === 1
          ? 'rgba(164, 158, 150, 0.08)'
          : 'rgba(148, 152, 160, 0.06)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.48 + rand() * 0.62), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Elusan sendok semen (trowel swoops) kontras rendah
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 24; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 36 + rand() * 84;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.18)' : 'rgba(146, 144, 142, 0.09)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * 0.5, y + (rand() - 0.5) * 14, x + len, y + (rand() - 0.5) * 8);
    ctx.stroke();
  }

  // Butiran pasir plester & stipple roller cat halus
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(118, 118, 124, 0.07)' : 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(rand() * w, rand() * h, 1.5, 1.5);
  }
}

/**
 * Gambar peta bump (tinggi permukaan) atau roughness (kekasaran) untuk jenis permukaan kamar.
 * Mode 'bump': terang = menonjol, gelap = cekung (nat/celah).
 * Mode 'roughness': terang = kasar/doff (nat/celah), gelap = halus/mengkilap (ubin/kayu).
 */
function drawRoomPbrMap(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: RoomSurfaceKind,
  mode: 'bump' | 'roughness'
): void {
  const rand = makeRand(kind === 'bathTile' ? 7711 : kind === 'woodPlank' ? 3391 : 5519);
  if (kind === 'bathTile') {
    // Nat cekung & sangat kasar; bidang ubin menonjol & halus berglasir
    ctx.fillStyle = mode === 'bump' ? '#363636' : '#f4f4f4';
    ctx.fillRect(0, 0, w, h);
    const cells = 2;
    const step = w / cells;
    const pad = Math.max(2, Math.round(w * (4 / SIZE)));
    for (let gx = 0; gx < cells; gx++) {
      for (let gy = 0; gy < cells; gy++) {
        const x = gx * step + pad;
        const y = gy * step + pad;
        const sz = step - pad * 2;
        ctx.fillStyle = mode === 'bump' ? '#dcdcdc' : '#a8a8a8';
        ctx.beginPath();
        ctx.roundRect(x, y, sz, sz, 3);
        ctx.fill();
        for (let i = 0; i < 18; i++) {
          ctx.fillStyle =
            mode === 'bump'
              ? i % 2 === 0
                ? 'rgba(255,255,255,0.08)'
                : 'rgba(180,180,180,0.08)'
              : i % 2 === 0
                ? 'rgba(210,210,210,0.16)'
                : 'rgba(140,140,140,0.14)';
          ctx.beginPath();
          ctx.ellipse(x + rand() * sz, y + rand() * sz, 3 + rand() * 8, 2 + rand() * 5, rand() * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    return;
  }

  if (kind === 'woodPlank') {
    const boards = 4;
    const bh = h / boards;
    ctx.fillStyle = mode === 'bump' ? '#c8c8c8' : '#c6c6c6';
    ctx.fillRect(0, 0, w, h);
    for (let b = 0; b < boards; b++) {
      const y0 = b * bh;
      // Variasi halus per papan
      ctx.fillStyle =
        mode === 'bump'
          ? b % 2 === 0
            ? '#d2d2d2'
            : '#c6c6c6'
          : b % 2 === 0
            ? '#bdbdbd'
            : '#cecece';
      ctx.fillRect(0, y0 + 1, w, bh - 2);
      // Alur serat kayu (sedikit cekung & sedikit lebih kasar)
      for (let i = 0; i < 34; i++) {
        const fy = y0 + 2 + rand() * (bh - 4);
        ctx.strokeStyle =
          mode === 'bump' ? 'rgba(110, 110, 110, 0.28)' : 'rgba(232, 232, 232, 0.24)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, fy);
        ctx.bezierCurveTo(w * 0.33, fy + (rand() - 0.5) * 2.5, w * 0.66, fy + (rand() - 0.5) * 2.5, w, fy);
        ctx.stroke();
      }
      // Celah antar papan
      ctx.fillStyle = mode === 'bump' ? '#2e2e2e' : '#f2f2f2';
      ctx.fillRect(0, y0, w, 1.5);
      const seamX = 18 + rand() * (w - 36);
      ctx.fillRect(seamX, y0, 1.5, bh);
    }
    return;
  }

  // Plaster: permukaan doff dengan gelombang trowel & butiran halus
  ctx.fillStyle = mode === 'bump' ? '#9a9a9a' : '#dedede';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 42; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 7 + rand() * 18;
    ctx.fillStyle =
      mode === 'bump'
        ? i % 2 === 0
          ? 'rgba(215,215,215,0.22)'
          : 'rgba(105,105,105,0.16)'
        : i % 2 === 0
          ? 'rgba(248,248,248,0.22)'
          : 'rgba(198,198,198,0.18)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rand() * 0.55), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 520; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(95,95,95,0.12)' : 'rgba(245,245,245,0.12)';
    ctx.fillRect(rand() * w, rand() * h, 1.2, 1.2);
  }
}

const REPEATS: Record<RoomSurfaceKind, readonly [number, number]> = {
  bathTile: [5, 3.1],
  woodPlank: [1, 2],
  plaster: [2, 1],
};

function configureRepeat(tex: THREE.CanvasTexture, kind: RoomSurfaceKind): void {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const repeat = REPEATS[kind];
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = getTextureMaxAnisotropy();
  tex.userData.shared = true;
}

function makeRoomSurfaceTexture(kind: RoomSurfaceKind): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    if (kind === 'bathTile') drawBathTile(ctx, SIZE, SIZE);
    else if (kind === 'woodPlank') drawWoodPlank(ctx, SIZE, SIZE);
    else drawPlaster(ctx, SIZE, SIZE);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  configureRepeat(tex, kind);
  tex.userData.relief = true;
  return tex;
}

function makeRoomPbrTexture(kind: RoomSurfaceKind, mode: 'bump' | 'roughness'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = PBR_SIZE;
  canvas.height = PBR_SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawRoomPbrMap(ctx, PBR_SIZE, PBR_SIZE, kind, mode);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  configureRepeat(tex, kind);
  return tex;
}

/** Ambil (dan cache) tekstur diffuse permukaan kamar untuk satu jenis permukaan. */
export function getRoomSurfaceTexture(kind: RoomSurfaceKind): THREE.CanvasTexture {
  const existing = diffuseCache[kind];
  if (existing) return existing;
  const tex = makeRoomSurfaceTexture(kind);
  diffuseCache[kind] = tex;
  return tex;
}

/** Ambil (dan cache) bumpMap ringan (128px) untuk satu jenis permukaan kamar. */
export function getRoomSurfaceBumpTexture(kind: RoomSurfaceKind): THREE.CanvasTexture {
  const existing = bumpCache[kind];
  if (existing) return existing;
  const tex = makeRoomPbrTexture(kind, 'bump');
  bumpCache[kind] = tex;
  return tex;
}

/** Ambil (dan cache) roughnessMap ringan (128px) untuk satu jenis permukaan kamar. */
export function getRoomSurfaceRoughnessTexture(kind: RoomSurfaceKind): THREE.CanvasTexture {
  const existing = roughnessCache[kind];
  if (existing) return existing;
  const tex = makeRoomPbrTexture(kind, 'roughness');
  roughnessCache[kind] = tex;
  return tex;
}

/** Bersihkan cache tekstur permukaan kamar saat teardown dunia. */
export function disposeRoomSurfaceTextures(): void {
  for (const cache of [diffuseCache, bumpCache, roughnessCache]) {
    for (const key of Object.keys(cache) as RoomSurfaceKind[]) {
      cache[key]?.dispose();
      delete cache[key];
    }
  }
}
