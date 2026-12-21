// Gapura gang kampung yang dipakai bersama: bentuk, material, atap genteng, papan arah,
// bingkai kayu, dan lentera dibuat identik di semua gang (gang samping kos, gang Pasar,
// dan gerbang kebun) supaya tidak ada lagi gapura yang beda gaya.

import * as THREE from 'three';
import { makeCanvasTexture } from '../kosUtils';
import { makeRoofTexture, makeWoodTexture } from '../stylized';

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
 * Geometri & material identik dengan gapura gang samping kos.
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
    map: makeWoodTexture('#9a6337', '#6f4723'),
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.84,
    map: makeRoofTexture(),
  });
  beamMat.userData.mutable = true;
  roofMat.userData.mutable = true;

  const gate = new THREE.Group();
  gate.position.set(opts.x, 0, opts.z);
  if (opts.rotY) gate.rotation.y = opts.rotY;

  addBox(gate, 0.22, 3.1, 0.22, -1.32, 1.55, 0, postMat, true, true);
  addBox(gate, 0.22, 3.1, 0.22, 1.32, 1.55, 0, postMat, true, true);
  addBox(gate, 3.1, 0.22, 0.26, 0, 3.05, 0, beamMat, true, true);
  const slopeA = addBox(gate, 3.25, 0.09, 0.86, 0, 3.3, 0.36, roofMat, true, true);
  slopeA.rotation.x = -0.3;
  const slopeB = addBox(gate, 3.25, 0.09, 0.86, 0, 3.3, -0.36, roofMat, true, true);
  slopeB.rotation.x = 0.3;
  addBox(gate, 3.3, 0.12, 0.18, 0, 3.45, 0, roofMat, true, true);

  const signTex = makeCanvasTexture(360, 140, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#451a03');
    grad.addColorStop(1, '#6b3410');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(opts.title, w / 2, 64);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText(opts.subtitle, w / 2, 108);
  });
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.65 });
  addBox(gate, 2.35, 0.72, 0.12, 0, 2.35, 0.15, signMat, false, false);
  addBox(gate, 2.55, 0.08, 0.16, 0, 2.75, 0.15, beamMat, false, false);
  addBox(gate, 2.55, 0.08, 0.16, 0, 1.95, 0.15, beamMat, false, false);
  addBox(gate, 0.08, 0.88, 0.16, -1.235, 2.35, 0.15, beamMat, false, false);
  addBox(gate, 0.08, 0.88, 0.16, 1.235, 2.35, 0.15, beamMat, false, false);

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

  scene.add(gate);
  return gate;
}
