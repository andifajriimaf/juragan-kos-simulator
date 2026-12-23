// Efek visual 3D ringan untuk kerusakan kamar (zero allocation di render loop):
// 1. Lampu kamar berkedip/redup saat `lampBroken` / keluhan `mati_lampu` (emissive + darknessBox, 0 shadow light).
// 2. Tetesan air pre-allocated (3 mesh berbagi 1 geometry & 1 material) jatuh ke genangan saat `ac_bocor` / `plafon_rusak`.

import * as THREE from 'three';
import type { RoomState } from '../types.ts';
import type { RoomStatusIndicatorRefs } from './roomStatusIndicator.ts';

let sharedLeakDropGeo: THREE.SphereGeometry | null = null;
let sharedLeakDropMat: THREE.MeshBasicMaterial | null = null;

function getSharedLeakDropGeo(): THREE.SphereGeometry {
  if (!sharedLeakDropGeo) {
    sharedLeakDropGeo = new THREE.SphereGeometry(0.032, 6, 5);
  }
  return sharedLeakDropGeo;
}

function getSharedLeakDropMat(): THREE.MeshBasicMaterial {
  if (!sharedLeakDropMat) {
    sharedLeakDropMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    sharedLeakDropMat.userData.shared = true;
  }
  return sharedLeakDropMat;
}

export interface RoomDamageVisualTarget {
  readonly centerX: number;
  readonly baseY: number;
  readonly bulbMat: THREE.MeshStandardMaterial;
  readonly darknessBox: THREE.Mesh;
  readonly leakPuddle: THREE.Mesh;
  readonly leakDropsGroup: THREE.Group;
  readonly leakDrops: ReadonlyArray<THREE.Mesh>;
  readonly statusIndicator?: RoomStatusIndicatorRefs;
}

/** True bila kamar sedang mengalami lampu putus atau keluhan mati lampu aktif. */
export function isRoomLampFaultActive(room: Pick<RoomState, 'lampBroken' | 'tenant'> | undefined): boolean {
  if (!room) return false;
  if (room.lampBroken) return true;
  const cmp = room.tenant?.complaint;
  return Boolean(cmp && !cmp.resolved && cmp.kind === 'mati_lampu');
}

/** True bila kamar sedang mengalami keluhan bocor (AC bocor / plafon rusak) atau reparasi aktif. */
export function isRoomLeakActive(room: Pick<RoomState, 'tenant'> | undefined): boolean {
  const cmp = room?.tenant?.complaint;
  if (!cmp || cmp.resolved) return false;
  return cmp.kind === 'ac_bocor' || cmp.kind === 'plafon_rusak' || (cmp.repairCost ?? 0) > 0;
}

/** Buat 3 tetesan air pre-allocated untuk satu kamar (berbagi 1 geometry & 1 material). */
export function createRoomLeakDrops(
  cx: number,
  baseY: number,
  parent: THREE.Object3D
): { leakDropsGroup: THREE.Group; leakDrops: THREE.Mesh[] } {
  const group = new THREE.Group();
  group.name = 'roomLeakDropsGroup';
  group.visible = false;
  const geo = getSharedLeakDropGeo();
  const mat = getSharedLeakDropMat();
  const drops: THREE.Mesh[] = [];
  const offsetsX = [0.22, 0.34, 0.44];
  const offsetsZ = [-5.14, -5.22, -5.28];
  for (let i = 0; i < 3; i++) {
    const drop = new THREE.Mesh(geo, mat);
    drop.position.set(cx + offsetsX[i], baseY + 2.4 - i * 0.7, offsetsZ[i]);
    drop.scale.set(0.85, 1.45, 0.85);
    drop.castShadow = false;
    drop.receiveShadow = false;
    drop.userData.noOcclusion = true;
    group.add(drop);
    drops.push(drop);
  }
  parent.add(group);
  return { leakDropsGroup: group, leakDrops: drops };
}

/**
 * Animasi per-frame zero-allocation untuk lampu berkedip & tetesan air bocor.
 * Aman dipanggil tiap frame dari `KosWorld.update()`.
 */
export function stepRoomDamageVisuals(
  rv: RoomDamageVisualTarget,
  room: Pick<RoomState, 'lampBroken' | 'tenant'> | undefined,
  elapsed: number,
  roomIdx: number,
  interiorCulled: boolean
): void {
  if (isRoomLampFaultActive(room)) {
    // Kedipan listrik tak beraturan yang halus (murni sin/cos, nol alokasi)
    const phase = elapsed * 13.5 + roomIdx * 2.17;
    const wave = Math.sin(phase) * Math.sin(phase * 0.37 + 1.1);
    const flicker = wave > 0.42 ? 0.56 : wave > 0.05 ? 0.24 : 0.08;
    rv.bulbMat.emissiveIntensity = flicker;
    const darkMat = rv.darknessBox.material as THREE.MeshBasicMaterial;
    darkMat.opacity = flicker > 0.4 ? 0.66 : 0.78;
  }

  // Lampu status kamar "rusak" di depan pintu berdenyut pelan agar mudah terlihat dari halaman.
  const statusRefs = rv.statusIndicator;
  if (statusRefs && statusRefs.lastStatus === 'rusak') {
    statusRefs.lampMat.emissiveIntensity = 0.72 + Math.sin(elapsed * 4.8 + roomIdx * 1.63) * 0.22;
  }

  if (rv.leakDropsGroup.visible && !interiorCulled) {
    const topY = rv.baseY + 2.75;
    const bottomY = rv.baseY + 0.19;
    const fallSpan = topY - bottomY;
    const drops = rv.leakDrops;
    for (let i = 0; i < drops.length; i++) {
      const t = (elapsed * 1.15 + i * 0.333 + roomIdx * 0.19) % 1;
      // Gravitasi ringan (t^2) agar tetesan tampak jatuh natural
      drops[i].position.y = topY - fallSpan * (t * t);
      const stretch = 1.15 + t * 0.75;
      drops[i].scale.set(0.82, stretch, 0.82);
    }
    const ripple = 0.95 + Math.sin(elapsed * 4.2 + roomIdx) * 0.055;
    rv.leakPuddle.scale.set(ripple, ripple, 1);
  }
}
