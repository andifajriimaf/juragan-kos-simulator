import * as THREE from 'three';
import type { KosThemeId } from '../types';

let maxTexAnisotropy = 4;

export function setTextureMaxAnisotropy(maxSupported: number) {
  // Desktop GPU kuat: anisotropi 8 bikin tekstur lantai/jalan tajam di sudut miring.
  // (Pemanggil di main.ts sudah membatasi ke 4 di perangkat mobile demi suhu HP.)
  maxTexAnisotropy = Math.max(1, Math.min(8, Math.floor(maxSupported || 1)));
}

/** Ambil anisotropi maksimum yang sedang berlaku (dipakai juga untuk material GLB). */
export function getTextureMaxAnisotropy(): number {
  return maxTexAnisotropy;
}

let textureQualityScale = 1;
let maxProceduralTextureSize = 768;

/** Skala resolusi tekstur prosedural (1 = standar HP, 1.5 = desktop lebih tajam). */
export function setTextureQualityScale(scale: number) {
  textureQualityScale = Math.max(0.5, Math.min(2, scale));
}

/**
 * Batas maksimum dimensi (lebar/tinggi piksel) tekstur prosedural kanvas.
 * Di perangkat mobile/iOS (RAM 3–4 GB), dibatasi 256 px agar VRAM tetap hemat
 * tanpa menurunkan `pixelRatio` renderer.
 */
export function setMaxProceduralTextureSize(maxDim: number) {
  maxProceduralTextureSize = Math.max(64, Math.min(1024, Math.floor(maxDim || 256)));
}

export function getMaxProceduralTextureSize(): number {
  return maxProceduralTextureSize;
}

/** Hitung dimensi kanvas akhir dengan menghormati `scale` dan batas maksimum `maxDim` (rasio aspek tetap). */
export function computeProceduralCanvasDimensions(
  w: number,
  h: number,
  scale = textureQualityScale,
  maxDim = maxProceduralTextureSize
): { cw: number; ch: number; scaleX: number; scaleY: number } {
  const safeW = Math.max(1, w);
  const safeH = Math.max(1, h);
  let cw = Math.max(16, Math.round(safeW * scale));
  let ch = Math.max(16, Math.round(safeH * scale));
  const longest = Math.max(cw, ch);
  if (longest > maxDim) {
    const ratio = maxDim / longest;
    cw = Math.max(16, Math.round(cw * ratio));
    ch = Math.max(16, Math.round(ch * ratio));
  }
  return { cw, ch, scaleX: cw / safeW, scaleY: ch / safeH };
}

const proceduralTexCache = new Map<string, THREE.CanvasTexture>();

function getOrCreateCachedTex(
  key: string,
  create: () => THREE.CanvasTexture
): THREE.CanvasTexture {
  const existing = proceduralTexCache.get(key);
  if (existing) return existing;
  const tex = create();
  tex.userData.shared = true;
  proceduralTexCache.set(key, tex);
  return tex;
}

function createCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const { cw, ch, scaleX, scaleY } = computeProceduralCanvasDimensions(w, h);
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  // Gambar di koordinat logis (w×h) lalu di-transform: pola, kerapatan butiran, &
  // ketebalan garis tetap sama persis, hanya resolusi kanvasnya yang disesuaikan dengan
  // budget VRAM perangkat.
  if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxTexAnisotropy;
  // Tandai: pola tekstur ini boleh diturunkan menjadi normal map (genteng, bata,
  // ubin, kayu, plester) supaya relief permukaannya menangkap cahaya.
  tex.userData.relief = true;
  return tex;
}

function makeProceduralRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Shared 4 m swatch. Scale UVs on each road instead of cloning the texture. */
export function makeCozyRoadGeometry(length: number, depth: number): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(length, depth);
  const uv = geometry.getAttribute('uv');
  const swatch = 4;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * length / swatch, uv.getY(i) * depth / swatch);
  }
  return geometry;
}

export function makeCozyAsphalt(): THREE.CanvasTexture {
  return getOrCreateCachedTex('cozy-asphalt', () => {
    const tex = createCanvasTex(256, 256, (ctx, w, h) => {
      const rand = makeProceduralRand(3209);
      ctx.fillStyle = '#71696a';
      ctx.fillRect(0, 0, w, h);
      // Fine aggregate with a few larger chips, all baked into the color map.
      for (let i = 0; i < 3600; i++) {
        const size = i < 48 ? 1.5 + rand() * 2 : 0.5 + rand();
        ctx.fillStyle = rand() < 0.5 ? 'rgba(255,224,188,0.13)' : 'rgba(38,34,45,0.15)';
        ctx.fillRect(rand() * w, rand() * h, size, size * 0.72);
      }
    });
    tex.userData.relief = false;
    return tex;
  });
}

export function makeCozyPaving(): THREE.CanvasTexture {
  return getOrCreateCachedTex('cozy-paving', () => {
    const tex = createCanvasTex(256, 256, (ctx, w, h) => {
      const rand = makeProceduralRand(901);
      const colors = ['#e8c5a5', '#dfb69a', '#efd1ad', '#dca78b', '#e9bf9d'];
      const width = w / 4;
      const height = h / 8;
      ctx.fillStyle = '#ac836e';
      ctx.fillRect(0, 0, w, h);
      for (let row = 0; row < 8; row++) {
        const offset = (row % 2) * 0.5;
        const y = row * height;
        const tiles = Array.from({ length: 4 }, () => colors[Math.floor(rand() * colors.length)]);
        // Wrap the split paver at both edges of every staggered row.
        for (let col = 0; col < 4 + offset; col++) {
          const x = (col - offset) * width;
          ctx.fillStyle = tiles[col % 4];
          ctx.fillRect(x + 1, y + 1, width - 1, height - 1);
          ctx.fillStyle = 'rgba(255,247,212,0.38)';
          ctx.fillRect(x + 1, y + 1, width - 1, 1);
          ctx.fillRect(x + 1, y + 2, 1, height - 2);
          ctx.fillStyle = 'rgba(116,72,52,0.13)';
          ctx.fillRect(x + 1, y + height - 1, width - 1, 1);
        }
      }
    }, 46, 1);
    tex.userData.relief = false;
    return tex;
  });
}

export function makeGrassTexture(repX = 18, repY = 18): THREE.CanvasTexture {
  return getOrCreateCachedTex(`grass|${repX}|${repY}`, () =>
    createCanvasTex(
      512,
      512,
      (ctx, w, h) => {
      const rand = makeProceduralRand(20260412);
      // Gambar satu objek di posisi x,y lalu ulangi salinannya di tepi kanvas
      // yang berlawanan supaya tekstur rumput mulus saat diulang 18×18.
      const wrapped = (x: number, y: number, margin: number, draw: (px: number, py: number) => void) => {
        const xs = [x];
        const ys = [y];
        if (x < margin) xs.push(x + w);
        else if (x > w - margin) xs.push(x - w);
        if (y < margin) ys.push(y + h);
        else if (y > h - margin) ys.push(y - h);
        for (let xi = 0; xi < xs.length; xi++) {
          for (let yi = 0; yi < ys.length; yi++) draw(xs[xi], ys[yi]);
        }
      };

      // 1) Dasar rumput tropis yang natural (tidak hijau neon).
      ctx.fillStyle = '#568642';
      ctx.fillRect(0, 0, w, h);

      // 2) Bercak tonal lembut (terang & gelap) supaya rumput tidak tampak rata.
      for (let i = 0; i < 26; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 52 + rand() * 86;
        const lightTone = i % 2 === 0;
        const inner = lightTone ? 'rgba(128, 174, 78, 0.24)' : 'rgba(40, 84, 34, 0.22)';
        wrapped(x, y, r, (px, py) => {
          const g = ctx.createRadialGradient(px, py, r * 0.12, px, py, r);
          g.addColorStop(0, inner);
          g.addColorStop(1, 'rgba(86, 134, 66, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // 3) Bercak tanah kering tipis (radial lembut, bukan elips coklat keras).
      for (let i = 0; i < 16; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 22 + rand() * 38;
        const ry = r * (0.45 + rand() * 0.4);
        const rot = rand() * Math.PI;
        wrapped(x, y, r, (px, py) => {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(rot);
          const g = ctx.createRadialGradient(0, 0, 1, 0, 0, r);
          g.addColorStop(0, i % 2 === 0 ? 'rgba(133, 112, 70, 0.19)' : 'rgba(98, 112, 62, 0.17)');
          g.addColorStop(1, 'rgba(133, 112, 70, 0)');
          ctx.fillStyle = g;
          ctx.scale(1, ry / r);
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      }

      // 4) Helai rumput halus: goresan pendek & kontras rendah (bukan garis
      //    panjang terang) supaya dari jauh rumput menyatu, bukan seperti coretan.
      ctx.lineCap = 'round';
      const bladePasses: ReadonlyArray<readonly [number, string, number]> = [
        [760, 'rgba(44, 86, 36, 0.2)', 1.0],
        [640, 'rgba(96, 146, 62, 0.15)', 0.9],
        [420, 'rgba(128, 170, 84, 0.12)', 0.8],
      ];
      for (const [count, color, baseWidth] of bladePasses) {
        ctx.strokeStyle = color;
        for (let i = 0; i < count; i++) {
          const x = rand() * w;
          const y = rand() * h;
          const len = 2.4 + rand() * 3.2;
          const lean = (rand() - 0.5) * 2.4;
          ctx.lineWidth = baseWidth * (0.7 + rand() * 0.7);
          wrapped(x, y, 8, (px, py) => {
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.quadraticCurveTo(px + lean * 0.35, py - len * 0.55, px + lean, py - len);
            ctx.stroke();
          });
        }
      }

      // 5) Butiran halus (tekstur mikro) agar bidang rumput tidak terlihat datar.
      for (let i = 0; i < 1800; i++) {
        const x = rand() * w;
        const y = rand() * h;
        ctx.fillStyle = rand() < 0.5 ? 'rgba(178, 214, 122, 0.12)' : 'rgba(34, 72, 30, 0.12)';
        const s = rand() < 0.3 ? 2 : 1;
        ctx.fillRect(x, y, s, s);
      }

      // 6) Bunga liar kecil & semanggi jarang-jarang supaya tetap hidup tapi kalem.
      //    Sengaja kecil & samar agar dari jauh tidak terlihat seperti sampah putih.
      for (let i = 0; i < 18; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const flowerColor = i % 3 === 0 ? 'rgba(255, 246, 190, 0.26)' : 'rgba(240, 248, 226, 0.22)';
        const petals = 4 + Math.floor(rand() * 2);
        wrapped(x, y, 6, (px, py) => {
          for (let p = 0; p < petals; p++) {
            const ang = (p / petals) * Math.PI * 2 + i;
            ctx.fillStyle = flowerColor;
            ctx.beginPath();
            ctx.arc(px + Math.cos(ang) * 0.85, py + Math.sin(ang) * 0.85, 0.52, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = 'rgba(232, 190, 78, 0.28)';
          ctx.beginPath();
          ctx.arc(px, py, 0.45, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      },
      repX,
      repY
    )
  );
}

export function makeAsphaltTexture(repX = 22, repY = 1, withEdgeLines = true): THREE.CanvasTexture {
  return getOrCreateCachedTex(`asphalt|${repX}|${repY}|${withEdgeLines ? 1 : 0}`, () => {
    const tex = createCanvasTex(
    1024,
    512,
    (ctx, w, h) => {
      // Deep weathered Indonesian hot-mix asphalt base
      ctx.fillStyle = '#363b42';
      ctx.fillRect(0, 0, w, h);

      // Subtle irregular wear patches (sun-faded gray vs dark bitumen)
      for (let i = 0; i < 120; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const rx = 20 + Math.random() * 64;
        const ry = 14 + Math.random() * 40;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 98, 106, 0.2)' : 'rgba(18, 20, 25, 0.26)';
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }

      if (withEdgeLines) {
        // Dusty curb-edge grit along top & bottom edges
        const topEdge = ctx.createLinearGradient(0, 0, 0, 62);
        topEdge.addColorStop(0, 'rgba(148, 138, 124, 0.45)');
        topEdge.addColorStop(1, 'rgba(148, 138, 124, 0)');
        ctx.fillStyle = topEdge;
        ctx.fillRect(0, 0, w, 62);

        const botEdge = ctx.createLinearGradient(0, h - 62, 0, h);
        botEdge.addColorStop(0, 'rgba(148, 138, 124, 0)');
        botEdge.addColorStop(1, 'rgba(148, 138, 124, 0.45)');
        ctx.fillStyle = botEdge;
        ctx.fillRect(0, h - 62, w, 62);

        // Realistic dark worn tire tracks in both lanes
        const drawTrack = (cy: number, width: number, alpha: number) => {
          const g = ctx.createLinearGradient(0, cy - width, 0, cy + width);
          g.addColorStop(0, 'rgba(15, 18, 23, 0)');
          g.addColorStop(0.5, `rgba(15, 18, 23, ${alpha})`);
          g.addColorStop(1, 'rgba(15, 18, 23, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, cy - width, w, width * 2);
        };
        drawTrack(h * 0.24, 30, 0.34);
        drawTrack(h * 0.37, 26, 0.26);
        drawTrack(h * 0.63, 26, 0.26);
        drawTrack(h * 0.76, 30, 0.34);
      }

      // Layer 1: Dense fine sand & micro-aggregate grit
      for (let i = 0; i < 38000; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const s = 1.1 + Math.random() * 1.9;
        const r = i % 7;
        ctx.fillStyle =
          r === 0
            ? 'rgba(186, 192, 198, 0.48)'
            : r === 1
              ? 'rgba(12, 14, 18, 0.62)'
              : r === 2
                ? 'rgba(132, 136, 142, 0.44)'
                : r === 3
                  ? 'rgba(214, 212, 204, 0.36)'
                  : r === 4
                    ? 'rgba(24, 28, 34, 0.56)'
                    : r === 5
                      ? 'rgba(116, 108, 96, 0.34)'
                      : 'rgba(78, 82, 88, 0.42)';
        ctx.fillRect(x, y, s, s);
      }

      // Layer 2: Distinct small angular crushed-stone pebbles with dark micro-shadow underneath
      for (let i = 0; i < 4200; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const rx = 1.6 + Math.random() * 2.4;
        const ry = 1.2 + Math.random() * 1.9;
        const rot = Math.random() * Math.PI;
        // Micro shadow pit beneath each pebble
        ctx.fillStyle = 'rgba(8, 10, 14, 0.62)';
        ctx.beginPath();
        ctx.ellipse(x + 0.9, y + 0.9, rx * 1.05, ry * 1.05, rot, 0, Math.PI * 2);
        ctx.fill();
        // Crushed granite / basalt / mineral stone top
        const t = i % 5;
        ctx.fillStyle =
          t === 0
            ? 'rgba(176, 180, 186, 0.72)'
            : t === 1
              ? 'rgba(138, 142, 148, 0.68)'
              : t === 2
                ? 'rgba(98, 102, 108, 0.72)'
                : t === 3
                  ? 'rgba(164, 154, 140, 0.58)'
                  : 'rgba(205, 208, 212, 0.52)';
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();
      }

      if (withEdgeLines) {
        // Slightly worn white roadside edge lines (garis tepi jalan)
        ctx.fillStyle = 'rgba(232, 228, 218, 0.76)';
        ctx.fillRect(0, 22, w, 12);
        ctx.fillRect(0, h - 34, w, 12);
        ctx.fillStyle = 'rgba(56, 62, 70, 0.55)';
        for (let i = 0; i < 220; i++) {
          ctx.fillRect(Math.random() * w, 22 + Math.random() * 12, 3, 3);
          ctx.fillRect(Math.random() * w, h - 34 + Math.random() * 12, 3, 3);
        }
      }

      // Tambalan aspal (bekas perbaikan jalan) — kotak gelap dengan tepi tajam
      for (let i = 0; i < 5; i++) {
        const px = Math.random() * w;
        const py = 40 + Math.random() * (h - 80);
        const pw = 60 + Math.random() * 140;
        const ph = 24 + Math.random() * 50;
        const pg = ctx.createLinearGradient(px, py, px + pw, py + ph);
        pg.addColorStop(0, 'rgba(32, 36, 42, 0.55)');
        pg.addColorStop(1, 'rgba(54, 60, 68, 0.3)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(12, 14, 18, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      // Noda oli & rembesan air kotor di badan jalan
      for (let i = 0; i < 14; i++) {
        const ox = Math.random() * w;
        const oy = 30 + Math.random() * (h - 60);
        const rx = 12 + Math.random() * 34;
        const ry = 8 + Math.random() * 18;
        const og = ctx.createRadialGradient(ox, oy, 2, ox, oy, rx);
        og.addColorStop(0, 'rgba(8, 9, 12, 0.5)');
        og.addColorStop(1, 'rgba(8, 9, 12, 0)');
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.ellipse(ox, oy, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fine weathered tar-sealed hairline cracks
      ctx.strokeStyle = 'rgba(10, 12, 15, 0.72)';
      ctx.lineWidth = 1.8;
      for (let c = 0; c < 8; c++) {
        let cx = Math.random() * w;
        let cy = 36 + Math.random() * (h - 72);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let seg = 0; seg < 7; seg++) {
          cx += (Math.random() - 0.5) * 48;
          cy += (Math.random() - 0.5) * 28;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
    },
    repX,
    repY
  );
    tex.anisotropy = maxTexAnisotropy;
    return tex;
  });
}

export function makeAsphaltBumpTexture(repX = 22, repY = 1): THREE.CanvasTexture {
  return getOrCreateCachedTex(`asphaltBump|${repX}|${repY}`, () => {
    const canvas = document.createElement('canvas');
    const { cw, ch, scaleX, scaleY } = computeProceduralCanvasDimensions(512, 512, 1);
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d')!;
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, 512, 512);
  // Dense crisp pebble relief + dark aggregate pore pits
  for (let i = 0; i < 28000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = i % 5 === 0 ? 2.2 + Math.random() * 2.0 : 1.0 + Math.random() * 1.4;
    const bright = i % 2 === 0;
    ctx.fillStyle = bright ? 'rgba(250,250,250,0.75)' : 'rgba(14,14,14,0.82)';
    ctx.fillRect(x, y, s, s);
  }
  // Raised pebble bumps for tactile stone grain under sunlight/streetlights
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1.2 + Math.random() * 2.0;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.82)' : 'rgba(215,215,215,0.68)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fine crack grooves in the bump map
  ctx.strokeStyle = '#080808';
  ctx.lineWidth = 2.0;
  for (let c = 0; c < 6; c++) {
    let cx = Math.random() * 512;
    let cy = 24 + Math.random() * 464;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let seg = 0; seg < 7; seg++) {
      cx += (Math.random() - 0.5) * 44;
      cy += (Math.random() - 0.5) * 28;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = maxTexAnisotropy;
  return tex;
  });
}

const asphaltRoughnessCache = new Map<string, THREE.CanvasTexture>();

/**
 * Roughness map prosedural untuk aspal jalan (jalur ban lebih halus, agregat & retakan lebih kasar).
 * Di-cache berdasarkan repeat agar ringan di memori GPU.
 */
export function makeAsphaltRoughnessTexture(repX = 20, repY = 2): THREE.CanvasTexture {
  const key = `${repX}x${repY}`;
  const cached = asphaltRoughnessCache.get(key);
  if (cached) return cached;

  const size = 256;
  const { cw, ch, scaleX, scaleY } = computeProceduralCanvasDimensions(size, size, 1);
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
    const rand = makeProceduralRand(8821);
    ctx.fillStyle = '#e0e0e0';
    ctx.fillRect(0, 0, size, size);

    // Jalur roda kendaraan (sedikit lebih halus & mengkilap saat kena cahaya miring)
    for (const laneY of [size * 0.28, size * 0.72]) {
      const g = ctx.createLinearGradient(0, laneY - 26, 0, laneY + 26);
      g.addColorStop(0, 'rgba(224, 224, 224, 0)');
      g.addColorStop(0.5, 'rgba(176, 176, 176, 0.52)');
      g.addColorStop(1, 'rgba(224, 224, 224, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, laneY - 26, size, 52);
    }

    // Butiran agregat batu & pori kasar
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.24)' : 'rgba(182, 182, 182, 0.2)';
      ctx.fillRect(rand() * size, rand() * size, 1.8, 1.8);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = maxTexAnisotropy;
  tex.userData.shared = true;
  asphaltRoughnessCache.set(key, tex);
  return tex;
}

export function makePuddleTexture(): THREE.CanvasTexture {
  return getOrCreateCachedTex('puddle', () => {
  const canvas = document.createElement('canvas');
  const { cw, ch, scaleX, scaleY } = computeProceduralCanvasDimensions(512, 512, 1);
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d')!;
  if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
  ctx.clearRect(0, 0, 512, 512);

  // Build organic irregular multi-lobed puddle silhouette using harmonic polar radius
  const cx = 256;
  const cy = 256;
  const traceOrganic = (scale: number) => {
    ctx.beginPath();
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wobble =
        1 +
        0.16 * Math.sin(a * 2 + 0.6) +
        0.11 * Math.cos(a * 3 - 0.4) +
        0.07 * Math.sin(a * 5 + 1.2) +
        0.04 * Math.cos(a * 7);
      const r = 165 * scale * wobble;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  // 1. Soft damp dark outer water-seepage halo
  ctx.save();
  ctx.filter = 'blur(14px)';
  traceOrganic(1.1);
  ctx.fillStyle = 'rgba(18, 26, 36, 0.52)';
  ctx.fill();
  ctx.restore();

  // 2. Main mirror-like puddle water body with depth & sky-reflection radial gradient
  ctx.save();
  traceOrganic(0.96);
  const grad = ctx.createRadialGradient(cx - 24, cy - 22, 12, cx, cy, 195);
  grad.addColorStop(0, 'rgba(116, 152, 188, 0.92)');
  grad.addColorStop(0.45, 'rgba(64, 92, 122, 0.86)');
  grad.addColorStop(0.82, 'rgba(34, 48, 66, 0.78)');
  grad.addColorStop(1, 'rgba(22, 30, 42, 0.18)');
  ctx.fillStyle = grad;
  ctx.fill();

  // 3. Subtle crisp specular meniscus rim along puddle shoreline
  ctx.strokeStyle = 'rgba(195, 222, 248, 0.34)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 4. Subtle inner water micro-ripples baked for high-detail texture
  ctx.clip();
  ctx.strokeStyle = 'rgba(210, 232, 255, 0.2)';
  ctx.lineWidth = 1.6;
  for (const [rx, ry, rr] of [
    [210, 225, 26],
    [295, 278, 34],
    [250, 315, 19],
    [310, 200, 22],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rx, ry, rr * 0.55, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.anisotropy = 1;
  return tex;
  });
}

/**
 * Pendar cahaya tanah (radial gradient): inti putih pekat lalu memudar mulus ke tepi
 * yang transparan penuh. Dipakai piringan pendar lampu jalan supaya tidak terbaca
 * sebagai lingkaran datar bertepi tajam di atas aspal.
 */
export function makeGroundGlowTexture(): THREE.CanvasTexture {
  return getOrCreateCachedTex('groundGlow', () => {
    const canvas = document.createElement('canvas');
    const { cw, ch, scaleX, scaleY } = computeProceduralCanvasDimensions(128, 128, 1);
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d')!;
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
    ctx.clearRect(0, 0, 128, 128);

    // Berhenti beberapa kali supaya penurunannya halus (tidak ada cincin/tepi terlihat).
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.82)');
    grad.addColorStop(0.6, 'rgba(255, 255, 255, 0.44)');
    grad.addColorStop(0.82, 'rgba(255, 255, 255, 0.14)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.anisotropy = 1;
    return tex;
  });
}

export function makeWarmFloorTexture(
  base = '#f2d3b8',
  alt = '#ecc9aa',
  grout = '#d9b393',
  repeatX = 6,
  repeatY = 3
): THREE.CanvasTexture {
  return getOrCreateCachedTex(`warmFloor|${base}|${alt}|${grout}|${repeatX}|${repeatY}`, () =>
    createCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      const rand = makeProceduralRand(4127);
      ctx.fillStyle = grout;
      ctx.fillRect(0, 0, w, h);

      // Butiran halus pada semen nat
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(72, 54, 40, 0.16)' : 'rgba(255, 248, 238, 0.12)';
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }

      const cells = 4;
      const step = w / cells;
      const pad = 4;
      for (let gx = 0; gx < cells; gx++) {
        for (let gy = 0; gy < cells; gy++) {
          const x = gx * step + pad;
          const y = gy * step + pad;
          const sz = step - pad * 2;

          // Bayangan cekung tipis di tepi bawah-kanan ubin (kedalaman nat)
          ctx.fillStyle = 'rgba(78, 56, 38, 0.24)';
          ctx.beginPath();
          ctx.roundRect(x + 1.5, y + 1.5, sz, sz, 5);
          ctx.fill();

          // Subtle diagonal porcelain/stone sheen gradient on each tile
          const grad = ctx.createLinearGradient(x, y, x + sz, y + sz);
          grad.addColorStop(0, (gx + gy) % 2 === 0 ? base : alt);
          grad.addColorStop(0.75, (gx + gy) % 2 === 0 ? alt : base);
          grad.addColorStop(1, grout);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(x, y, sz, sz, 5);
          ctx.fill();

          // Variasi tonal organik tipis antar ubin (supaya tidak terlihat papan catur rata)
          const tint = rand();
          ctx.fillStyle =
            tint > 0.55
              ? 'rgba(255, 250, 242, 0.09)'
              : tint < 0.35
                ? 'rgba(116, 86, 58, 0.08)'
                : 'rgba(255, 255, 255, 0.03)';
          ctx.beginPath();
          ctx.roundRect(x, y, sz, sz, 5);
          ctx.fill();

          // Urat batu / motif keramik samar
          ctx.strokeStyle = 'rgba(136, 102, 72, 0.08)';
          ctx.lineWidth = 1.4;
          for (let v = 0; v < 2; v++) {
            const vx = x + 10 + rand() * (sz - 20);
            const vy = y + 10 + rand() * (sz - 20);
            ctx.beginPath();
            ctx.moveTo(vx, vy);
            ctx.quadraticCurveTo(vx + (rand() - 0.5) * 34, vy + (rand() - 0.5) * 28, vx + (rand() - 0.5) * 44, vy + (rand() - 0.5) * 36);
            ctx.stroke();
          }

          // Crisp sunlit top-left bevel highlight
          ctx.strokeStyle = 'rgba(255, 252, 245, 0.34)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x + 4, y + sz - 4);
          ctx.lineTo(x + 4, y + 4);
          ctx.lineTo(x + sz - 4, y + 4);
          ctx.stroke();
        }
      }
      // Natural stone/ceramic micro-grain (deterministik)
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,238,0.13)' : 'rgba(126,92,64,0.09)';
        ctx.fillRect(rand() * w, rand() * h, 1.8, 1.8);
      }
    },
    repeatX,
    repeatY
  ));
}

export function makeRoofTexture(repX = 8, repY = 3): THREE.CanvasTexture {
  return getOrCreateCachedTex(`roof|${repX}|${repY}`, () =>
    createCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      const rand = makeProceduralRand(6421);
      ctx.fillStyle = '#7a2510';
      ctx.fillRect(0, 0, w, h);
      const rows = 8;
      const cols = 7;
      const rh = h / rows;
      const cw = w / cols;
      // Variasi alami tanah liat genteng Indonesia (matang hangat, oker terbakar matahari, & agak tua)
      const topTones = ['#f07e4d', '#e87242', '#ec8554', '#dd693b'];
      const midTones = ['#c94d25', '#be4620', '#cf562c', '#b4401c'];
      const botTones = ['#7d260e', '#6f200b', '#862b12', '#681d09'];
      for (let r = 0; r < rows; r++) {
        const y = r * rh;
        // Bayangan tumpang-tindih tipis di bawah setiap baris genteng
        ctx.fillStyle = 'rgba(42, 12, 4, 0.36)';
        ctx.fillRect(0, y + rh - 3, w, 3);
        for (let c = 0; c < cols; c++) {
          const x = c * cw;
          const idx = Math.floor(rand() * topTones.length);
          // Scalloped curved Indonesian genteng shading
          const grad = ctx.createLinearGradient(x, y, x + cw, y + rh);
          grad.addColorStop(0, topTones[idx]);
          grad.addColorStop(0.55, midTones[idx]);
          grad.addColorStop(1, botTones[idx]);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(x + 2, y + 1.5, cw - 4, rh - 2.5, [4, 4, 14, 14]);
          ctx.fill();

          // Warm specular highlight ridge on each clay tile
          ctx.fillStyle = 'rgba(255, 226, 192, 0.24)';
          ctx.beginPath();
          ctx.roundRect(x + 5.5, y + 3.5, cw * 0.34, rh * 0.56, 6);
          ctx.fill();

          // Noda cuaca tipis (tanah liat tua/debu halus) pada sebagian genteng
          if (rand() < 0.28) {
            ctx.fillStyle = 'rgba(54, 24, 12, 0.14)';
            ctx.beginPath();
            ctx.roundRect(x + 4, y + rh * 0.45, cw - 8, rh * 0.42, 5);
            ctx.fill();
          }
        }
      }
      // Micro-grain terakota halus
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 232, 208, 0.1)' : 'rgba(56, 18, 8, 0.12)';
        ctx.fillRect(rand() * w, rand() * h, 1.6, 1.6);
      }
    },
    repX,
    repY
  ));
}

const kosRoofTextureCache: Partial<Record<KosThemeId, THREE.CanvasTexture>> = {};

/** One shared, theme-specific roof texture for every roof tile in the kos. */
export function getKosRoofTexture(themeId: KosThemeId): THREE.CanvasTexture {
  const cached = kosRoofTextureCache[themeId];
  if (cached) return cached;
  const texture =
    themeId === 'klasik'
      ? makeRoofTexture()
      : createCanvasTex(256, 256, (ctx, w, h) => drawThemedRoof(ctx, w, h, themeId), 8, 3);
  texture.userData.shared = true;
  kosRoofTextureCache[themeId] = texture;
  return texture;
}

function drawThemedRoof(ctx: CanvasRenderingContext2D, w: number, h: number, themeId: KosThemeId): void {
  if (themeId === 'minimalis') drawSlateRoof(ctx, w, h);
  else if (themeId === 'industrial') drawCharcoalBrickRoof(ctx, w, h);
  else if (themeId === 'japandi') drawCedarRoof(ctx, w, h);
  else drawObsidianRoof(ctx, w, h);
}

function drawSlateRoof(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const tileW = 64;
  const tileH = 32;
  ctx.fillStyle = '#646b75';
  ctx.fillRect(0, 0, w, h);
  for (let row = 0; row * tileH < h; row++) {
    const offset = row % 2 === 0 ? 0 : -tileW / 2;
    for (let col = -1; col * tileW < w; col++) {
      const x = col * tileW + offset;
      const y = row * tileH;
      const gradient = ctx.createLinearGradient(x, y, x + tileW, y + tileH);
      gradient.addColorStop(0, '#f3f4f6');
      gradient.addColorStop(0.42, '#c6cbd1');
      gradient.addColorStop(1, '#777f89');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, tileW - 4, tileH - 3, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(45, 51, 60, 0.62)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.beginPath();
      ctx.moveTo(x + 5, y + tileH - 5);
      ctx.lineTo(x + 5, y + 5);
      ctx.lineTo(x + tileW - 5, y + 5);
      ctx.stroke();
    }
  }
}

function drawCharcoalBrickRoof(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const brickW = 32;
  const brickH = 16;
  ctx.fillStyle = '#484b50';
  ctx.fillRect(0, 0, w, h);
  for (let row = 0; row * brickH < h; row++) {
    const offset = row % 2 === 0 ? 0 : -brickW / 2;
    for (let col = -1; col * brickW < w; col++) {
      const x = col * brickW + offset;
      const y = row * brickH;
      const gradient = ctx.createLinearGradient(x, y, x + brickW, y + brickH);
      gradient.addColorStop(0, '#d4d5d7');
      gradient.addColorStop(0.38, '#a4a7ab');
      gradient.addColorStop(1, '#656a70');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.roundRect(x + 1.5, y + 1.5, brickW - 3, brickH - 3, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(36, 39, 43, 0.6)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(35, 38, 42, 0.28)';
      ctx.fillRect(x + 7 + ((row + col) % 3) * 9, y + 6, 2, 2);
      ctx.fillRect(x + 21, y + 15, 1.5, 2);
    }
  }
}

function drawCedarRoof(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const shingleW = 64;
  const shingleH = 32;
  ctx.fillStyle = '#615b55';
  ctx.fillRect(0, 0, w, h);
  for (let row = 0; row * shingleH < h; row++) {
    const offset = row % 2 === 0 ? 0 : -shingleW / 2;
    for (let col = -1; col * shingleW < w; col++) {
      const x = col * shingleW + offset;
      const y = row * shingleH;
      const gradient = ctx.createLinearGradient(x, y, x, y + shingleH);
      gradient.addColorStop(0, '#eee9e3');
      gradient.addColorStop(0.32, '#c8c0b7');
      gradient.addColorStop(1, '#898179');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 1, shingleW - 4, shingleH - 2, [3, 3, 11, 11]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(62, 55, 48, 0.58)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      for (let grain = 0; grain < 3; grain++) {
        const grainY = y + 9 + grain * 8;
        ctx.strokeStyle = grain % 2 === 0 ? 'rgba(255, 255, 255, 0.34)' : 'rgba(58, 48, 39, 0.18)';
        ctx.beginPath();
        ctx.moveTo(x + 9, grainY);
        ctx.quadraticCurveTo(x + shingleW * 0.52, grainY - 2 + grain, x + shingleW - 8, grainY + 1);
        ctx.stroke();
      }
    }
  }
}

function drawObsidianRoof(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const tile = 64;
  ctx.fillStyle = '#353b44';
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += tile) {
    for (let x = 0; x < w; x += tile) {
      const gradient = ctx.createLinearGradient(x, y, x + tile, y + tile);
      gradient.addColorStop(0, '#e2e4e7');
      gradient.addColorStop(0.18, '#b9bec5');
      gradient.addColorStop(0.62, '#858c96');
      gradient.addColorStop(1, '#4e5661');
      ctx.fillStyle = gradient;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(37, 42, 49, 0.72)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x + 10, y + 17);
      ctx.lineTo(x + 21, y + 12);
      ctx.lineTo(x + 30, y + 21);
      ctx.lineTo(x + 44, y + 16);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(x + 7, y + 6, tile * 0.42, 2);
    }
  }
}

const kosWallTextureCache: Partial<Record<KosThemeId, THREE.CanvasTexture>> = {};

const kosWallTextureSeeds: Record<KosThemeId, number> = {
  klasik: 5501,
  minimalis: 5513,
  industrial: 5521,
  japandi: 5531,
  sultan: 5543,
};

/** One shared procedural wall texture for every building surface in each kos theme. */
export function getKosWallTexture(themeId: KosThemeId): THREE.CanvasTexture {
  const cached = kosWallTextureCache[themeId];
  if (cached) return cached;

  const texture = createCanvasTex(
    512,
    512,
    (ctx, w, h) => drawKosWallTexture(ctx, w, h, themeId),
    4,
    2
  );
  texture.name = `kos-wall-${themeId}`;
  texture.userData.shared = true;
  texture.userData.kosThemeId = themeId;
  kosWallTextureCache[themeId] = texture;
  return texture;
}

function drawKosWallTexture(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  themeId: KosThemeId
): void {
  let seed = kosWallTextureSeeds[themeId];
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (themeId === 'klasik') {
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 115; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const radius = 10 + rand() * 35;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(178, 145, 111, 0.055)' : 'rgba(255, 255, 255, 0.2)';
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 1.35, radius * 0.62, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 52; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const length = 28 + rand() * 105;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.24)' : 'rgba(142, 112, 83, 0.045)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + length * 0.5, y + (rand() - 0.5) * 8, x + length, y + (rand() - 0.5) * 5);
      ctx.stroke();
    }
    return;
  }

  if (themeId === 'minimalis') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(71, 85, 105, 0.055)';
    for (let y = 12; y < h; y += 24) {
      ctx.fillRect(0, y, w, 1);
    }
    ctx.fillStyle = 'rgba(71, 85, 105, 0.035)';
    for (let x = 64; x < w; x += 128) {
      ctx.fillRect(x, 0, 1, h);
    }
    for (let i = 0; i < 360; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(100, 116, 139, 0.055)' : 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(rand() * w, rand() * h, 2, 1);
    }
    return;
  }

  if (themeId === 'industrial') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 128) {
      ctx.fillStyle = 'rgba(71, 85, 105, 0.055)';
      ctx.fillRect(0, y, w, 2);
      for (let x = 0; x < w; x += 128) {
        ctx.fillStyle = 'rgba(100, 116, 139, 0.035)';
        ctx.fillRect(x, y, 1, 128);
        ctx.fillStyle = 'rgba(51, 65, 85, 0.12)';
        ctx.beginPath();
        ctx.arc(x + 8, y + 8, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (let i = 0; i < 150; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(71, 85, 105, 0.045)' : 'rgba(148, 163, 184, 0.07)';
      ctx.fillRect(rand() * w, rand() * h, 3 + rand() * 13, 2 + rand() * 8);
    }
    return;
  }

  if (themeId === 'japandi') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 125; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const radius = 12 + rand() * 38;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(115, 139, 111, 0.065)' : 'rgba(184, 169, 145, 0.04)';
      ctx.beginPath();
      ctx.ellipse(x, y, radius * (0.7 + rand() * 0.7), radius * 0.58, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineWidth = 2;
    for (let i = 0; i < 36; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const length = 35 + rand() * 115;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(102, 119, 93, 0.07)' : 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + length * 0.25, y - 4, x + length * 0.7, y + 5, x + length, y + 1);
      ctx.stroke();
    }
    return;
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 24; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const length = 80 + rand() * 180;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(184, 134, 11, 0.12)' : 'rgba(148, 163, 184, 0.075)';
    ctx.lineWidth = i % 4 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + length * 0.45, y - 18 + rand() * 36, x + length, y - 30 + rand() * 60);
    ctx.stroke();
    if (i % 3 === 0) {
      ctx.beginPath();
      ctx.moveTo(x + length * 0.55, y - 5);
      ctx.lineTo(x + length * 0.72, y - 22 - rand() * 18);
      ctx.stroke();
    }
  }
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = 'rgba(184, 134, 11, 0.045)';
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }
}

export function makeNeutralWallTexture(): THREE.CanvasTexture {
  return getOrCreateCachedTex('neutralWall', () =>
    createCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#f5f5f5';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const r = 12 + Math.random() * 44;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.24)' : 'rgba(180, 185, 192, 0.14)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 1400; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(110, 116, 124, 0.08)' : 'rgba(255, 255, 255, 0.12)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    },
    4,
    2
  ));
}

export function makeWallTexture(): THREE.CanvasTexture {
  return getOrCreateCachedTex('wall', () =>
    createCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#f8e6d2';
      ctx.fillRect(0, 0, w, h);
      let seed = 5501;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = 0; i < 160; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 12 + rand() * 44;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 252, 245, 0.22)' : 'rgba(214, 178, 142, 0.15)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Fine sunlit stucco plaster grain
      for (let i = 0; i < 1400; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(128, 98, 72, 0.08)' : 'rgba(255, 255, 255, 0.11)';
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
      // Elusan plester (trowel) tipis — permukaan terasa buatan tangan, bukan bidang datar
      ctx.lineWidth = 2;
      for (let i = 0; i < 34; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const len = 60 + rand() * 140;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.12)' : 'rgba(196, 164, 132, 0.1)';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + len * 0.5, y + (rand() - 0.5) * 14, x + len, y + (rand() - 0.5) * 8);
        ctx.stroke();
      }
      // Rambut retak plester halus (tipis, kontras rendah)
      ctx.strokeStyle = 'rgba(122, 100, 82, 0.3)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        let cx = rand() * w;
        let cy = rand() * h;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 6; s++) {
          cx += (rand() - 0.5) * 26;
          cy += 12 + rand() * 16;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
    },
    4,
    2
  ));
}

export function makeWoodTexture(base = '#874f26', grain = '#633516'): THREE.CanvasTexture {
  return getOrCreateCachedTex(`wood|${base}|${grain}`, () =>
    createCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      let seed = 9187;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      // Serat kayu halus (pores) — banyak garis tipis bergelombang searah serat
      ctx.lineWidth = 1;
      for (let i = 0; i < 180; i++) {
        const y = rand() * h;
        ctx.strokeStyle = i % 3 === 0 ? grain : 'rgba(0, 0, 0, 0.12)';
        ctx.globalAlpha = 0.08 + rand() * 0.12;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(
          w * 0.33,
          y + (rand() - 0.5) * 6,
          w * 0.66,
          y + (rand() - 0.5) * 6,
          w,
          y + (rand() - 0.5) * 4
        );
        ctx.stroke();
      }
      // Pita warna kayu bergelombang
      ctx.strokeStyle = grain;
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.26;
      for (let y = 6; y < h; y += 14) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.33, y + 4, w * 0.66, y - 4, w, y);
        ctx.stroke();
      }
      // Mata kayu (knots) — cincin gelap konsentris
      for (const [kx, ky, kr] of [
        [70, 62, 13],
        [188, 161, 9],
      ] as const) {
        ctx.strokeStyle = grain;
        ctx.lineWidth = 2;
        for (let ring = kr; ring > 0; ring -= 3) {
          ctx.globalAlpha = ring === kr ? 0.24 : 0.16;
          ctx.beginPath();
          ctx.ellipse(kx, ky, ring, ring * 0.62, 0.4, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = grain;
        ctx.beginPath();
        ctx.ellipse(kx, ky, 3.2, 2, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Sorotan serat gubal tipis & micro-grain pori kayu
      ctx.globalAlpha = 1;
      for (let i = 0; i < 360; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 240, 218, 0.09)' : 'rgba(32, 16, 6, 0.1)';
        ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 5, 1);
      }
    },
    2,
    2
  ));
}

/** Tekstur bata merah ekspos khas pagar & pilar kos Indonesia (256×256 ringan untuk HP). */
export function makeBrickTexture(
  base = '#b4532a',
  alt = '#9a3f1e',
  mortar = '#cfc3b4',
  repX = 1.5,
  repY = 3.5
): THREE.CanvasTexture {
  return getOrCreateCachedTex(`brick|${base}|${alt}|${mortar}|${repX}|${repY}`, () => {
  const texture = createCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = mortar;
      ctx.fillRect(0, 0, w, h);
      const rows = 8;
      const cols = 4;
      const rowH = h / rows;
      const colW = w / cols;
      const gap = 3;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c++) {
          const bx = c * colW + offset + gap * 0.5;
          const by = r * rowH + gap * 0.5;
          const bw = colW - gap;
          const bh = rowH - gap;
          const hash = ((r * 31 + c * 17) & 7) / 7;
          ctx.fillStyle = hash > 0.5 ? base : alt;
          ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = 'rgba(255,235,215,0.08)';
          ctx.fillRect(bx, by, bw, 3);
          ctx.fillStyle = 'rgba(40,15,5,0.12)';
          ctx.fillRect(bx, by + bh - 3, bw, 3);
        }
      }
    },
    repX,
    repY
  );
  // Mortar lebih terang dari bata, tapi di dunia nyata mortar masuk (rendah) — balik reliefnya.
  texture.userData.reliefInvert = true;
  return texture;
  });
}

/**
 * Tekstur tiang gerbang bata tua/kusam sebelum upgrade cat tembok dibeli:
 * bata pudar belang, mortar kotor retak, rembesan hujan dari atas, & lumut lembap di bawah.
 */
export function makeAbandonedBrickTexture(repX = 1, repY = 1): THREE.CanvasTexture {
  return getOrCreateCachedTex(`abandonedBrick|${repX}|${repY}`, () => {
  const texture = createCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#ffedce';
      ctx.fillRect(0, 0, w, h);
      let seed = 8821;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      const rows = 12;
      const cols = 2;
      const rowH = h / rows;
      const colW = w / cols;
      const gap = 2.1;
      const fadedColors = ['#fc985d', '#f08451', '#ffad75', '#db7547', '#f58b59'];
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c++) {
          const bx = c * colW + offset + gap * 0.5;
          const by = r * rowH + gap * 0.5;
          const bw = colW - gap;
          const bh = rowH - gap;
          const toneIdx = Math.abs(r * 13 + c * 7) % fadedColors.length;
          ctx.fillStyle = fadedColors[toneIdx];
          ctx.fillRect(bx, by, bw, bh);
          // Beberapa bata gompal / tambalan semen kusam tidak rata
          if (((r * 17 + c * 29) & 7) === 0) {
            ctx.fillStyle = 'rgba(229,187,149,0.28)';
            ctx.fillRect(bx + 4, by + 3, bw * 0.55, bh * 0.6);
          }
          ctx.fillStyle = 'rgba(32,24,18,0.22)';
          ctx.fillRect(bx, by + bh - 3, bw, 3);
        }
      }
      // Bercak cuaca kusam & debu jalanan
      for (let i = 0; i < 48; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(64,58,46,0.18)' : 'rgba(160,152,136,0.14)';
        ctx.fillRect(rand() * (w - 18), rand() * (h - 18), 8 + rand() * 26, 6 + rand() * 22);
      }
      // Rembesan air hujan vertikal dari puncak tiang
      for (let i = 0; i < 12; i++) {
        const x = rand() * (w - 6);
        const sh = 42 + rand() * 98;
        const grd = ctx.createLinearGradient(0, 0, 0, sh);
        grd.addColorStop(0, 'rgba(94,50,26,0.14)');
        grd.addColorStop(1, 'rgba(44,40,32,0)');
        ctx.fillStyle = grd;
        ctx.fillRect(x, 0, 3 + rand() * 6, sh);
      }
      // Lembap & lumut hijau tua merambat dari bawah tiang
      const moss = ctx.createLinearGradient(0, h * 0.54, 0, h);
      moss.addColorStop(0, 'rgba(48,62,34,0)');
      moss.addColorStop(0.55, 'rgba(58,68,40,0.12)');
      moss.addColorStop(1, 'rgba(36,48,24,0.28)');
      ctx.fillStyle = moss;
      ctx.fillRect(0, h * 0.54, w, h * 0.46);
      // Retakan tipis di plester/mortar tiang
      ctx.strokeStyle = 'rgba(34,28,22,0.19)';
      ctx.lineWidth = 1.3;
      for (let k = 0; k < 5; k++) {
        let x = rand() * (w - 16);
        let y = rand() * (h - 32);
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s = 0; s < 5; s++) {
          x += (rand() - 0.5) * 14;
          y += 5 + rand() * 12;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
    repX,
    repY
  );
  texture.userData.reliefInvert = true;
  return texture;
  });
}

/** Tekstur dinding kos terbengkalai (plester retak, rembesan hujan, lumut bawah, & bata kelupas — 256×256 ringan untuk HP). */
export function makeAbandonedWallTexture(): THREE.CanvasTexture {
  return getOrCreateCachedTex('abandonedWall', () =>
    createCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#f4dfc1';
      ctx.fillRect(0, 0, w, h);
      let seed = 4219;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      // Blotchy weathering
      for (let i = 0; i < 95; i++) {
        ctx.fillStyle =
          i % 3 === 0
            ? 'rgba(90,82,66,0.06)'
            : i % 3 === 1
              ? 'rgba(65,74,52,0.045)'
              : 'rgba(215,208,192,0.15)';
        ctx.fillRect(rand() * (w - 20), rand() * (h - 20), 10 + rand() * 34, 8 + rand() * 26);
      }
      // Vertical rainwater streaks from roof eaves
      for (let i = 0; i < 16; i++) {
        const x = rand() * (w - 8);
        const sh = 45 + rand() * 110;
        const grd = ctx.createLinearGradient(0, 0, 0, sh);
        grd.addColorStop(0, 'rgba(92,65,46,0.12)');
        grd.addColorStop(1, 'rgba(56,52,42,0)');
        ctx.fillStyle = grd;
        ctx.fillRect(x, 0, 3 + rand() * 7, sh);
      }
      // Rising damp & moss near bottom
      const bot = ctx.createLinearGradient(0, h * 0.58, 0, h);
      bot.addColorStop(0, 'rgba(54,66,38,0)');
      bot.addColorStop(0.55, 'rgba(99,72,46,0.1)');
      bot.addColorStop(1, 'rgba(79,65,43,0.24)');
      ctx.fillStyle = bot;
      ctx.fillRect(0, h * 0.58, w, h * 0.42);

      // Plaster cracks
      ctx.strokeStyle = 'rgba(88,55,32,0.23)';
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 3; k++) {
        let x = rand() * (w - 20);
        let y = rand() * (h - 40);
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s = 0; s < 5; s++) {
          x += (rand() - 0.5) * 20;
          y += 8 + rand() * 14;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // Satu baris bata di dasar tembok, tetap satu tekstur dengan plester.
      ctx.fillStyle = '#edc39d';
      ctx.fillRect(0, h - 18, w, 18);
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = x % 48 ? '#ce7548' : '#b8613a';
        ctx.fillRect(x, h - 17, 15, 16);
      }
      // Tepi plester mengikuti susunan bata, tanpa bidang transparan tambahan.
      for (const [x, y, count] of [[28, 180, 3], [168, 104, 2], [143, 216, 3]]) {
        for (let row = 0; row < 2; row++) {
          for (let j = 0; j < count - row; j++) {
            const bx = x + j * 21 + row * 10;
            const by = y - row * 13;
            ctx.fillStyle = '#bf9677';
            ctx.fillRect(bx - 1, by - 1, 22, 14);
            ctx.fillStyle = (j + row) % 2 ? '#d57b50' : '#c97146';
            ctx.fillRect(bx, by, 19, 11);
            ctx.fillStyle = '#efaa7c';
            ctx.fillRect(bx, by, 19, 1.5);
          }
        }
      }
    },
    2,
    1
  ));
}

/** Tekstur lantai teras semen kasar retak untuk kondisi awal terbengkalai (256×256 ringan untuk HP). */
export function makeCrackedCementTexture(): THREE.CanvasTexture {
  return getOrCreateCachedTex('crackedCement', () =>
    createCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#ddd1bb';
      ctx.fillRect(0, 0, w, h);
      let seed = 7331;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = 0; i < 75; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(65,70,52,0.18)' : 'rgba(165,160,150,0.15)';
        ctx.fillRect(rand() * (w - 20), rand() * (h - 20), 10 + rand() * 34, 8 + rand() * 28);
      }
      ctx.strokeStyle = 'rgba(76,56,36,0.38)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 8; i++) {
        let x = rand() * (w - 16);
        let y = rand() * (h - 16);
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s = 0; s < 5; s++) {
          x += (rand() - 0.5) * 32;
          y += (rand() - 0.5) * 32;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
    4,
    1.5
  ));
}

/** Bersihkan seluruh cache tekstur prosedural stylized saat teardown dunia. */
export function disposeStylizedTextures(): void {
  const seen = new Set<THREE.CanvasTexture>();
  const release = (tex: THREE.CanvasTexture | undefined) => {
    if (!tex || seen.has(tex)) return;
    seen.add(tex);
    tex.dispose();
  };
  for (const tex of proceduralTexCache.values()) release(tex);
  proceduralTexCache.clear();
  for (const tex of asphaltRoughnessCache.values()) release(tex);
  asphaltRoughnessCache.clear();
  for (const key of Object.keys(kosRoofTextureCache) as KosThemeId[]) {
    release(kosRoofTextureCache[key]);
    delete kosRoofTextureCache[key];
  }
  for (const key of Object.keys(kosWallTextureCache) as KosThemeId[]) {
    release(kosWallTextureCache[key]);
    delete kosWallTextureCache[key];
  }
}
