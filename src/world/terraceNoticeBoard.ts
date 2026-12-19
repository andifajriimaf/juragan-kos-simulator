// Papan pengumuman kecil di dinding teras kos: menampilkan satu pengingat
// paling penting hari ini (tagihan jatuh tempo, keluhan aktif, atau event musim).
// Papan & teksturnya dibuat sekali; teks hanya digambar ulang saat kunci isi
// pengingat berubah (tanpa kerja per frame).

import * as THREE from 'three';
import { tagInteractable } from './kosUtils.ts';
import type { TerraceNotice } from '../game/core/terraceNotice.ts';

export interface TerraceNoticeBoardRefs {
  readonly group: THREE.Group;
  readonly canvas: HTMLCanvasElement | null;
  readonly texture: THREE.CanvasTexture | null;
  /** Kunci pengingat terakhir yang sudah digambar (hemat penggambaran ulang). */
  lastKey: string;
}

/** Posisi papan di dinding depan teras (di antara jendela Kamar 102 & meteran Kamar 103). */
export const NOTICE_BOARD_POS = { x: 2.5, y: 1.9, z: -3.36 } as const;

const BOARD_W = 512;
const BOARD_H = 312;

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (let i = 0; i < words.length; i++) {
    const test = cur ? `${cur} ${words[i]}` : words[i];
    if (!cur || ctx.measureText(test).width <= maxWidth) {
      cur = test;
      continue;
    }
    lines.push(cur);
    cur = words[i];
    if (lines.length >= maxLines) break;
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

function drawNoticeBoard(ctx: CanvasRenderingContext2D, w: number, h: number, notice: TerraceNotice | null): void {
  ctx.fillStyle = '#fdf6e3';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#e7d3ab';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  // Header hijau tua
  ctx.fillStyle = '#0f766e';
  ctx.fillRect(0, 0, w, 70);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ecfdf5';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('PAPAN PENGUMUMAN', w / 2, 38);

  const title = notice ? notice.title : 'Papan Pengumuman';
  const detail = notice ? notice.detail : 'Belum ada pengingat';
  ctx.fillStyle = '#1f2937';
  ctx.font = 'bold 40px sans-serif';
  const titleLines = wrapLines(ctx, title, w - 60, 2);
  const titleY = titleLines.length > 1 ? 122 : 146;
  for (let i = 0; i < titleLines.length; i++) {
    ctx.fillText(titleLines[i], w / 2, titleY + i * 46);
  }

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 26px sans-serif';
  const detailLines = wrapLines(ctx, detail, w - 64, 2);
  const detailY = titleLines.length > 1 ? 208 : 218;
  for (let i = 0; i < detailLines.length; i++) {
    ctx.fillText(detailLines[i], w / 2, detailY + i * 34);
  }

  ctx.fillStyle = '#0f766e';
  ctx.font = 'bold 21px sans-serif';
  ctx.fillText('Ketuk untuk buka HP Juragan', w / 2, h - 26);
}

/** Bangun papan pengumuman & teksturnya sekali; dipasang di dinding teras. */
export function buildTerraceNoticeBoard(
  scene: THREE.Object3D,
  interactables: THREE.Object3D[]
): TerraceNoticeBoardRefs {
  const group = new THREE.Group();
  group.name = 'kos-terrace-notice-board';
  group.position.set(NOTICE_BOARD_POS.x, NOTICE_BOARD_POS.y, NOTICE_BOARD_POS.z);

  const backMat = new THREE.MeshStandardMaterial({ color: 0x6b3f1d, roughness: 0.8 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.56, 0.035), backMat);
  back.name = 'notice-board-backing';
  back.castShadow = true;
  group.add(back);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x8a5528, roughness: 0.72 });
  const frameHGeo = new THREE.BoxGeometry(0.88, 0.045, 0.05);
  const frameVGeo = new THREE.BoxGeometry(0.045, 0.56, 0.05);
  const topFrame = new THREE.Mesh(frameHGeo, frameMat);
  topFrame.position.set(0, 0.285, 0.008);
  const bottomFrame = new THREE.Mesh(frameHGeo, frameMat);
  bottomFrame.position.set(0, -0.285, 0.008);
  const leftFrame = new THREE.Mesh(frameVGeo, frameMat);
  leftFrame.position.set(-0.42, 0, 0.008);
  const rightFrame = new THREE.Mesh(frameVGeo, frameMat);
  rightFrame.position.set(0.42, 0, 0.008);
  group.add(topFrame, bottomFrame, leftFrame, rightFrame);

  let canvas: HTMLCanvasElement | null = null;
  let texture: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
    canvas.width = BOARD_W;
    canvas.height = BOARD_H;
    const ctx = canvas.getContext('2d');
    if (ctx) drawNoticeBoard(ctx, BOARD_W, BOARD_H, null);
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const paper = new THREE.Mesh(
      new THREE.PlaneGeometry(0.74, 0.45),
      new THREE.MeshBasicMaterial({ map: texture })
    );
    paper.name = 'notice-board-paper';
    paper.position.set(0, 0, 0.022);
    group.add(paper);
  }

  // Dua paku payung merah di pojok atas kertas
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.2 });
  const pinGeo = new THREE.SphereGeometry(0.012, 8, 6);
  for (const px of [-0.32, 0.32]) {
    const pin = new THREE.Mesh(pinGeo, pinMat);
    pin.position.set(px, 0.18, 0.026);
    group.add(pin);
  }

  tagInteractable(group, {
    id: 'terrace_notice_board',
    kind: 'notice_board',
    label: 'Lihat Papan Pengumuman',
  });
  interactables.push(group);
  scene.add(group);
  return { group, canvas, texture, lastKey: '' };
}

/** Gambar ulang teks papan hanya kalau pengingatnya benar-benar berubah. */
export function updateTerraceNoticeBoard(refs: TerraceNoticeBoardRefs | null, notice: TerraceNotice | null): void {
  if (!refs || !notice) return;
  if (refs.lastKey === notice.key) return;
  refs.lastKey = notice.key;
  if (!refs.canvas || !refs.texture) return;
  const ctx = refs.canvas.getContext('2d');
  if (!ctx) return;
  drawNoticeBoard(ctx, refs.canvas.width, refs.canvas.height, notice);
  refs.texture.needsUpdate = true;
}
