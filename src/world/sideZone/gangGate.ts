// Gapura gang kampung yang dipakai bersama: bentuk, material, atap genteng, papan arah,
// bingkai kayu, dan lentera dibuat identik di semua gang (gang samping kos, gang Pasar,
// dan gerbang kebun) supaya tidak ada lagi gapura yang beda gaya.

import * as THREE from 'three';
import { makeCanvasTexture } from '../kosUtils';
import { makeRoofTexture, makeWallTexture, makeWoodTexture } from '../stylized';
import { buildKampungGateFrame } from './kampungGate';
import { drawGateSignBoard } from './gateSignBoard';

export interface GangGateOptions {
  /** Titik tengah gapura di dunia. */
  x: number;
  z: number;
  /** Rotasi gapura (radian). 0 = papan menghadap +Z. */
  rotY?: number;
  /** Teks utama papan arah. */
  title: string;
  /** Teks kecil di bawah judul. */
  subtitle: string;
  /** Tiang lentera ganda di sisi gang (default true). */
  lamps?: boolean;
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = false,
  receiveShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

/** Material jalan gang kerikil perkebunan (sama dengan gang samping kos). */
export function makeGangGravelMaterial(): THREE.MeshStandardMaterial {
  const tex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#9c8365';
    ctx.fillRect(0, 0, w, h);
    let seed = 7319;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const tones = ['#7d6c58', '#b5a28a', '#6b5c4c', '#cbb99e', '#8e7a63', '#5c4e40'];
    for (let i = 0; i < 650; i++) {
      const gx = rand() * w;
      const gy = rand() * h;
      const rx = 2.6 + rand() * 5.2;
      const ry = 2.0 + rand() * 3.8;
      ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
      ctx.beginPath();
      ctx.ellipse(gx, gy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.4, 5.5);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, map: tex });
  mat.userData.mutable = true;
  return mat;
}

/**
 * Bangun gapura gang kayu + papan arah + (opsional) lentera.
 * Rangka, umpak batu, atap genteng, & bingkai identik dengan gapura gang samping kos.
 */
export function buildGangGate(scene: THREE.Scene, opts: GangGateOptions): THREE.Group {
  const postMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    map: makeWoodTexture('#6b4423', '#452a15'),
  });
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    map: makeWoodTexture('#8a5a34', '#5e3c1e'),
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.84,
    map: makeRoofTexture(),
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    map: makeWoodTexture('#4c2d17', '#2f1a0b'),
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    map: makeWallTexture(),
  });
  beamMat.userData.mutable = true;
  roofMat.userData.mutable = true;

  const gate = buildKampungGateFrame({
    scene,
    x: opts.x,
    z: opts.z,
    rotY: opts.rotY ?? 0,
    span: 2.64,
    materials: {
      post: postMat,
      beam: beamMat,
      roof: roofMat,
      darkWood: darkWoodMat,
      stone: stoneMat,
    },
    sign: { offsetX: 0, z: 0.15, y: 2.35, width: 2.35, height: 0.72 },
  });

  const signTex = makeCanvasTexture(360, 140, (ctx, w, h) => {
    drawGateSignBoard(ctx, w, h);
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillText(opts.title, w / 2 + 2, 66);
    ctx.fillStyle = '#fff7e0';
    ctx.fillText(opts.title, w / 2, 64);
    ctx.font = 'bold 21px sans-serif';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.fillText(opts.subtitle, w / 2 + 1.5, 109.5);
    ctx.fillStyle = '#fde68a';
    ctx.fillText(opts.subtitle, w / 2, 108);
  });
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.68 });
  addBox(gate, 2.35, 0.72, 0.12, 0, 2.35, 0.15, signMat, false, false);

  if (opts.lamps !== false) {
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    for (const lz of [1.9, -1.9]) {
      addBox(gate, 0.11, 2.25, 0.11, -1.32, 1.12, lz, postMat, false, false);
      addBox(gate, 0.24, 0.28, 0.24, -1.32, 2.35, lz, bulbMat, false, false);
      addBox(gate, 0.34, 0.08, 0.34, -1.32, 2.52, lz, capMat, false, false);
    }
  }

  return gate;
}
