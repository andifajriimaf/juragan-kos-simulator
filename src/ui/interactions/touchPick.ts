// Pemilihan objek interaktif berbasis layar untuk jari (mode sentuh): objek kecil
// (sakelar, router WiFi, papan pengumuman, kotak paket) sulit dikenai karena hanya
// geometri aslinya yang kena raycast. Di sini posisi dunia objek diproyeksikan ke
// koordinat panggung, lalu tap diterima bila jatuh dalam radius piksel dari objek
// yang lolos aturan `isInteractionSkipped`. Objek di balik dinding tetap dilewati
// karena aturan skip yang sama dipakai.

import * as THREE from 'three';
import type { InteractableInfo } from '../../types.ts';
import { isPlayerNearBenchFront, WEED_INTERACT_MAX_DIST } from './raycastTargetSystem.ts';

/** Radius jari minimum (piksel panggung) untuk menerima tap pada objek kecil. */
export const TOUCH_PICK_RADIUS_PX = 40;
/** Batas jarak dunia pemain→objek: sama dengan fallback raycast. */
export const TOUCH_PICK_MAX_DIST = 2.35;
export const TOUCH_PICK_MAX_DIST_ISO = 2.65;
export const TOUCH_PICK_PET_MAX_DIST = 1.45;
export const TOUCH_PICK_DOOR_MAX_DIST = 1.55;

/** Titik tap dalam koordinat panggung (sudah memperhitungkan mode auto-landscape-rotated). */
export interface StagePoint {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TouchPickHost {
  readonly interactables: ReadonlyArray<THREE.Object3D>;
  readonly camera: THREE.Camera;
  readonly playerPos: THREE.Vector3;
  readonly isIsometric: boolean;
  isInteractableSkipped(info: InteractableInfo, worldPos?: THREE.Vector3, dist?: number): boolean;
}

const pickWorldScratch = new THREE.Vector3();
const pickProjScratch = new THREE.Vector3();

/**
 * Tap layar (clientX/Y) → koordinat panggung. Saat body diputar 90° (auto-landscape-rotated),
 * sumbu layar tertukar seperti `mapTouch` di `touchInput.ts`.
 */
export function toStagePoint(
  clientX: number,
  clientY: number,
  rotated: boolean,
  viewportW: number,
  viewportH: number
): StagePoint {
  return rotated
    ? { x: clientY, y: viewportW - clientX, w: viewportH, h: viewportW }
    : { x: clientX, y: clientY, w: viewportW, h: viewportH };
}

function isPetKind(kind: InteractableInfo['kind']): boolean {
  return kind === 'pet_cat' || kind === 'pet_dog';
}

function isDoorKind(kind: InteractableInfo['kind']): boolean {
  return kind === 'door' || kind === 'bath_door';
}

export function pickTouchInteractable(
  host: TouchPickHost,
  clientX: number,
  clientY: number,
  rotated: boolean,
  viewportW: number,
  viewportH: number,
  radiusPx: number = TOUCH_PICK_RADIUS_PX
): InteractableInfo | null {
  const tap = toStagePoint(clientX, clientY, rotated, viewportW, viewportH);
  if (tap.w <= 0 || tap.h <= 0) return null;
  const maxRadius = Math.max(1, radiusPx);

  let best: InteractableInfo | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const obj of host.interactables) {
    const info = obj.userData.interactable as InteractableInfo | undefined;
    if (!info) continue;

    // Objek tersembunyi (atau induknya) tidak boleh terpilih.
    let visible = true;
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) {
        visible = false;
        break;
      }
      cur = cur.parent;
    }
    if (!visible) continue;

    obj.getWorldPosition(pickWorldScratch);
    const dy = pickWorldScratch.y - host.playerPos.y;
    if (dy < -1.15 || dy > 2.85) continue;
    const d = Math.hypot(pickWorldScratch.x - host.playerPos.x, pickWorldScratch.z - host.playerPos.z);
    const infoRange = isPetKind(info.kind)
      ? TOUCH_PICK_PET_MAX_DIST
      : isDoorKind(info.kind)
        ? TOUCH_PICK_DOOR_MAX_DIST
        : info.kind === 'weed'
          ? WEED_INTERACT_MAX_DIST
          : host.isIsometric
            ? TOUCH_PICK_MAX_DIST_ISO
            : TOUCH_PICK_MAX_DIST;
    if (d >= infoRange) continue;
    if (host.isInteractableSkipped(info, pickWorldScratch, d)) continue;
    if (info.kind === 'garden_bench' && !isPlayerNearBenchFront(obj, host.playerPos)) continue;

    // Proyeksikan ke koordinat panggung; objek di belakang kamera dilewati.
    pickProjScratch.copy(pickWorldScratch).project(host.camera);
    if (pickProjScratch.z < -1 || pickProjScratch.z > 1) continue;
    const px = (pickProjScratch.x * 0.5 + 0.5) * tap.w;
    const py = (-pickProjScratch.y * 0.5 + 0.5) * tap.h;
    const screenDist = Math.hypot(px - tap.x, py - tap.y);
    if (screenDist > maxRadius) continue;

    // Pemenang: paling dekat di layar, dengan sedikit bobot jarak dunia.
    const score = screenDist + d * 4;
    if (score < bestScore) {
      bestScore = score;
      best = info;
    }
  }

  return best;
}
