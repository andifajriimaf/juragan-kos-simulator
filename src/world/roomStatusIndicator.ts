// Indikator visual status kamar di depan pintu (lampu + ikon):
// prioritas rusak > kotor > terisi > kosong.
// Bagian resolusi murni (mudah dites); builder & sinkronisasi material
// hanya menulis warna/tekstur saat status benar-benar berubah (tanpa alokasi
// di render loop).

import * as THREE from 'three';
import type { RoomState, TrashSpotState } from '../types.ts';
import { getRoomConditionIndicator } from '../game/core/roomDoorLabel.ts';
import { makeBadgeSprite } from './kosUtils.ts';

export type RoomStatusVisual = 'rusak' | 'kotor' | 'terisi' | 'kosong';

export interface RoomStatusLook {
  readonly status: RoomStatusVisual;
  readonly label: string;
  readonly colorHex: number;
  readonly emissiveHex: number;
  readonly icon: string | null;
  readonly iconBg: string;
  readonly pulse: boolean;
}

export const ROOM_STATUS_RUSAK: RoomStatusLook = {
  status: 'rusak',
  label: 'Rusak',
  colorHex: 0xf97316,
  emissiveHex: 0xea580c,
  icon: '🔧',
  iconBg: '#ea580c',
  pulse: true,
};

export const ROOM_STATUS_KOTOR: RoomStatusLook = {
  status: 'kotor',
  label: 'Kotor',
  colorHex: 0xfacc15,
  emissiveHex: 0xca8a04,
  icon: '🧹',
  iconBg: '#ca8a04',
  pulse: false,
};

export const ROOM_STATUS_TERISI: RoomStatusLook = {
  status: 'terisi',
  label: 'Terisi',
  colorHex: 0x22c55e,
  emissiveHex: 0x16a34a,
  icon: null,
  iconBg: '#16a34a',
  pulse: false,
};

export const ROOM_STATUS_KOSONG: RoomStatusLook = {
  status: 'kosong',
  label: 'Kosong',
  colorHex: 0x94a3b8,
  emissiveHex: 0x64748b,
  icon: '🔑',
  iconBg: '#64748b',
  pulse: false,
};

export const ROOM_STATUS_LOOKS: Readonly<Record<RoomStatusVisual, RoomStatusLook>> = {
  rusak: ROOM_STATUS_RUSAK,
  kotor: ROOM_STATUS_KOTOR,
  terisi: ROOM_STATUS_TERISI,
  kosong: ROOM_STATUS_KOSONG,
};

/** True bila kamar punya tumpukan sampah aktif di depan pintunya (kotor). */
export function isRoomTrashDirty(
  roomIndex: number,
  trashSpots?: readonly TrashSpotState[]
): boolean {
  if (!trashSpots) return false;
  for (let i = 0; i < trashSpots.length; i++) {
    const spot = trashSpots[i];
    if (spot.active && spot.roomIndex === roomIndex) return true;
  }
  return false;
}

/** True bila kamar butuh perhatian: lampu putus, bocor, atau furnitur aus/rusak. */
export function isRoomDamaged(
  room: Pick<RoomState, 'lampBroken' | 'furniture' | 'furnitureCondition' | 'tenant'>
): boolean {
  return getRoomConditionIndicator(room).severity !== 'ok';
}

/** Tentukan status visual kamar teratas untuk indikator pintu (zero-allocation). */
export function resolveRoomStatusVisual(
  room: RoomState,
  roomIndex: number,
  trashSpots?: readonly TrashSpotState[]
): RoomStatusLook {
  if (isRoomDamaged(room)) return ROOM_STATUS_RUSAK;
  if (isRoomTrashDirty(roomIndex, trashSpots)) return ROOM_STATUS_KOTOR;
  if (room.tenant) return ROOM_STATUS_TERISI;
  return ROOM_STATUS_KOSONG;
}

export interface RoomStatusIndicatorHost {
  mat(color: number, roughness?: number): THREE.MeshStandardMaterial;
  addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
    parent?: THREE.Object3D,
    castShadow?: boolean,
    receiveShadow?: boolean
  ): THREE.Mesh;
}

export interface RoomStatusIndicatorRefs {
  readonly lampMat: THREE.MeshStandardMaterial;
  readonly iconMat: THREE.SpriteMaterial;
  readonly iconSprite: THREE.Sprite;
  readonly iconMaps: Partial<Record<RoomStatusVisual, THREE.Texture | null>>;
  lastStatus?: RoomStatusVisual;
}

/** Posisi indikator di panel dinding kiri depan pintu (di atas meteran PLN). */
export const ROOM_STATUS_LAMP_X_OFFSET = -0.88;
export const ROOM_STATUS_LAMP_Y_OFFSET = 2.58;
export const ROOM_STATUS_LAMP_Z = -3.365;

function badgeTextureFor(look: RoomStatusLook): THREE.Texture | null {
  if (!look.icon) return null;
  const tmp = makeBadgeSprite(look.icon, look.iconBg);
  const mat = tmp.material as THREE.SpriteMaterial;
  const map = mat.map;
  mat.dispose();
  return map;
}

/** Bangun lampu indikator + ikon status di luar pintu kamar (sekali saat dunia dibuat). */
export function buildRoomStatusIndicator(
  host: RoomStatusIndicatorHost,
  cx: number,
  baseY: number,
  parent: THREE.Object3D
): RoomStatusIndicatorRefs {
  const x = cx + ROOM_STATUS_LAMP_X_OFFSET;
  const y = baseY + ROOM_STATUS_LAMP_Y_OFFSET;
  // Rumah lampu kotak gelap supaya lampu tidak terlihat mengambang di dinding.
  host.addBox(0.24, 0.24, 0.05, x, y, ROOM_STATUS_LAMP_Z, host.mat(0x1e293b, 0.46), parent, false, false);
  host.addBox(0.15, 0.15, 0.03, x, y, ROOM_STATUS_LAMP_Z + 0.03, host.mat(0x0f172a, 0.38), parent, false, false);

  const lampMat = new THREE.MeshStandardMaterial({
    color: ROOM_STATUS_KOSONG.colorHex,
    emissive: ROOM_STATUS_KOSONG.emissiveHex,
    emissiveIntensity: 0.62,
    roughness: 0.3,
    metalness: 0.25,
  });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), lampMat);
  lamp.position.set(x, y, ROOM_STATUS_LAMP_Z + 0.055);
  lamp.castShadow = false;
  lamp.receiveShadow = false;
  parent.add(lamp);

  const iconMat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false });
  const iconSprite = new THREE.Sprite(iconMat);
  iconSprite.position.set(x, y + 0.28, ROOM_STATUS_LAMP_Z + 0.055);
  iconSprite.scale.set(0.34, 0.34, 1);
  iconSprite.visible = false;
  parent.add(iconSprite);

  const iconMaps: Partial<Record<RoomStatusVisual, THREE.Texture | null>> = {
    rusak: badgeTextureFor(ROOM_STATUS_RUSAK),
    kotor: badgeTextureFor(ROOM_STATUS_KOTOR),
    kosong: badgeTextureFor(ROOM_STATUS_KOSONG),
  };

  return { lampMat, iconMat, iconSprite, iconMaps, lastStatus: undefined };
}

/** Terapkan tampilan status ke lampu & ikon; hanya menulis saat status berubah. */
export function applyRoomStatusIndicator(refs: RoomStatusIndicatorRefs, look: RoomStatusLook): void {
  if (refs.lastStatus === look.status) return;
  refs.lastStatus = look.status;
  refs.lampMat.color.setHex(look.colorHex);
  refs.lampMat.emissive.setHex(look.emissiveHex);
  refs.lampMat.emissiveIntensity = look.pulse ? 0.85 : 0.62;
  const iconTex = look.icon ? refs.iconMaps[look.status] ?? null : null;
  if (iconTex) {
    refs.iconMat.map = iconTex;
    refs.iconMat.needsUpdate = true;
    refs.iconSprite.visible = true;
  } else {
    refs.iconSprite.visible = false;
  }
}
