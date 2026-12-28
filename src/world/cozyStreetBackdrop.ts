import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ColoredParts } from './coloredParts.ts';
import { hipRoofGeometry } from './cozyPorches.ts';
import { attachNeighborRoofSnowCap } from './snowDeco.ts';
import { makeCanvasTexture } from './kosUtils.ts';

// Pasangan barat, tengah dan timur dipangkas secara terpisah oleh frustum kamera.
const HOMES = [
  [[-34, -14, 5.8, 4.2], [-28, -22, 6.2, 4.4]],
  [[-14, -24, 7, 4.8], [6, -25, 6.8, 4.6]],
  [[26, -23, 6.4, 4.5], [43.5, -14, 6.2, 4.4]],
] as const;
const PAINT = [
  [0xffdfac, 0xb1ba83], [0xf5c49b, 0xc37e54], [0xffedc4, 0x88aa93],
] as const;

export function buildDistantHomes(scene: THREE.Scene, tiles: THREE.Material, snow: THREE.Object3D[]): void {
  const plaster = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  HOMES.forEach((pair, side) => {
    const parts = new ColoredParts();
    const roofs = pair.map(([x, z, w, d], i) => {
      const style = (side + i) % PAINT.length;
      const [wall, skirt] = PAINT[style];
      const h = [3.28, 3.6, 3.1][style];
      parts.box(skirt, w, 0.87, d, x, 0.435, z);
      parts.box(wall, w, h - 0.87, d, x, (h + 0.87) / 2, z);
      parts.box(0x844a32, w + 0.69, 0.15, d + 0.62, x, h - 0.075, z);
      // Bingkai dan kaca datar pada sisi yang terlihat dari halaman.
      for (const dir of [-1, 1]) {
        const wx = x + dir * w * 0.24;
        parts.add(new THREE.PlaneGeometry(1.32, 1.32), 0x985d38, wx, 1.92, z + d / 2 + 0.012);
        for (const pane of [-0.29, 0.29]) {
          parts.add(new THREE.PlaneGeometry(0.5, 1.08), 0x41484a, wx + pane, 1.92, z + d / 2 + 0.028);
        }
      }
      const facing = x < 0 ? 1 : -1;
      for (const dz of [-0.44, 0, 0.44]) {
        parts.add(new THREE.PlaneGeometry(0.28, 0.35).rotateY(facing * Math.PI / 2),
          0x664535, x + facing * (w / 2 + 0.015), h - 0.79, z + dz);
      }
      return hipRoofGeometry(w / 2 + 0.39, d / 2 + 0.37, [1.35, 0.52, 1.85][style],
        [1.94, 2.05, 1.68][style]).translate(x, h, z);
    });
    const walls = new THREE.Mesh(parts.finish(), plaster);
    walls.name = 'kampung-distant-walls';
    const roof = new THREE.Mesh(mergeGeometries(roofs), tiles);
    for (const piece of roofs) piece.dispose();
    roof.name = 'kampung-distant-tiles';
    snow.push(attachNeighborRoofSnowCap(roof, roof.geometry));
    scene.add(walls, roof);
  });
}

function signTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(512, 224, (ctx, w, h) => {
    ctx.fillStyle = '#5a3724';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 3; row++) {
      ctx.fillStyle = ['#325745', '#365e49', '#2e5542'][row];
      ctx.fillRect(7, 7 + row * 71, w - 14, 68);
    }
    ctx.fillStyle = '#ffe9ad';
    ctx.font = '900 66px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MAP BELUM', w / 2, 93, w - 82);
    ctx.fillText('DIBUKA', w / 2, 175);
    for (const x of [24, w - 24]) {
      for (const y of [26, h - 26]) {
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

export function buildTimberBarrier(
  walks: readonly (readonly [number, number])[], posts: readonly number[], centerZ: number,
  signMap: THREE.Texture = signTexture()
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'kampung-locked-barrier';
  const parts = new ColoredParts();
  // Hanya sisi +X yang menghadap area bermain. Buang belakang dan dasar tiang.
  function beam(w: number, h: number, d: number, rail = false) {
    const box = new THREE.BoxGeometry(w, h, d);
    const indices = box.getIndex();
    if (indices) {
      const keep = rail ? [0, 2, 3] : [0, 2, 4, 5];
      box.setIndex(keep.flatMap(face => Array.from(indices.array.slice(face * 6, face * 6 + 6))));
    }
    return box;
  }

  for (const [a, b] of walks) {
    for (const z of [a, b]) parts.add(beam(0.14, 1.05, 0.14), 0xe2a038, 0, 0.525, z);
    for (const y of [0.48, 0.82]) {
      parts.add(beam(0.1, 0.12, b - a, true), 0xffe6ae, 0, y, (a + b) / 2);
      for (let i = 1; i < 8; i += 2) {
        parts.add(new THREE.PlaneGeometry((b - a) / 8, 0.12).rotateY(Math.PI / 2),
          0xe49427, 0.053, y, a + (b - a) * i / 8);
      }
    }
  }
  for (const z of posts) {
    const dir = Math.sign(centerZ - z);
    parts.add(beam(0.24, 3.6, 0.24), 0xa25c34, 0, 1.8, z);
    parts.add(beam(0.16, 0.14, 0.98, true).rotateX(-dir * Math.PI / 4),
      0x86502e, 0, 3.13, z + dir * 0.4);
  }
  parts.add(beam(0.26, 0.26, 7.42, true), 0xbd7845, 0, 3.55, centerZ);
  parts.add(beam(0.14, 2.57, 0.14), 0x915531, 0, 1.285, 6.25);
  parts.add(beam(0.12, 0.82, 1.85), 0x74462e, 0.126, 2.35, 6.25);
  const frame = new THREE.Mesh(parts.finish(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.82),
    new THREE.MeshStandardMaterial({ map: signMap, roughness: 0.85 }));
  sign.rotation.y = Math.PI / 2;
  sign.position.set(0.19, 2.35, 6.25);
  group.add(frame, sign);
  return group;
}
