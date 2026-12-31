import { ownerHouseTier, type OwnerHouseTier } from './ownerHouseProgress.ts';
import { southZ } from './streetLayout.ts';
// Rumah Juragan (kamar pribadi pemilik kos): batas dunia, titik masuk/keluar, &
// aturan murni tanpa DOM/Three.js supaya bisa dites.
//
// Interior dibangun terpisah dari halaman kos (jauh di belakang blok) dan hanya
// ditampilkan saat pemain masuk, jadi tidak bentrok dengan collider, peta kamar,
// maupun sistem NPC kos. Batas kamera dan dekor mengikuti ukuran tiap level.

export const OWNER_ROOM_ORIGIN_X = 25.5;
export const OWNER_ROOM_ORIGIN_Z = -9.5;

/** Posisi lokal kasur di dalam Rumah Juragan (dipakai juga oleh pose tidur Juragan). */
export const OWNER_ROOM_BED_LOCAL = { x: -2.15, z: -1.35 } as const;

/** Batas jalan di dalam Rumah Juragan (koordinat dunia). */
export const OWNER_ROOM_WALK_BOUNDS = {
  minX: OWNER_ROOM_ORIGIN_X - 3.15,
  maxX: OWNER_ROOM_ORIGIN_X + 3.15,
  minZ: OWNER_ROOM_ORIGIN_Z - 2.2,
  maxZ: OWNER_ROOM_ORIGIN_Z + 2.3,
} as const;

/** Pintu depan dan koordinat lokal dekor lama tetap di tempat. */
export const OWNER_ROOM_ANNEX_WIDTH = 2.3;
export const OWNER_ROOM_HALF_WIDTH = 3.6;
export const OWNER_ROOM_HALF_DEPTH = 2.7;
const ANNEX_DEPTH = 2.9;
const ROOM_SIZES = ([1, 2, 3, 4] as const).map(tier => {
  const extraWidth = (tier - 1) * OWNER_ROOM_ANNEX_WIDTH;
  const extraDepth = (tier - 1) * ANNEX_DEPTH;
  return {
    extraWidth, extraDepth,
    width: 2 * OWNER_ROOM_HALF_WIDTH + extraWidth,
    depth: 2 * OWNER_ROOM_HALF_DEPTH + extraDepth,
    centerX: extraWidth / 2, centerZ: -extraDepth / 2,
    back: -OWNER_ROOM_HALF_DEPTH - extraDepth,
    right: OWNER_ROOM_HALF_WIDTH + extraWidth,
  } as const;
});

export function ownerRoomSize(house: number) {
  return ROOM_SIZES[ownerHouseTier(house) - 1];
}

const WALK_BOUNDS_BY_TIER = ROOM_SIZES.map(({ extraWidth, extraDepth }) => ({
  ...OWNER_ROOM_WALK_BOUNDS,
  maxX: OWNER_ROOM_WALK_BOUNDS.maxX + extraWidth,
  minZ: OWNER_ROOM_WALK_BOUNDS.minZ - extraDepth,
}));

export function getOwnerRoomWalkBounds(tier: OwnerHouseTier = 1) {
  return WALK_BOUNDS_BY_TIER[ownerHouseTier(tier) - 1];
}

/** Identitas bounds interior dari cache (tidak mengubah kamera zona lain). */
export function isOwnerRoomWalkBounds(value: unknown): boolean {
  return value === WALK_BOUNDS_BY_TIER[0] || value === WALK_BOUNDS_BY_TIER[1] ||
    value === WALK_BOUNDS_BY_TIER[2] || value === WALK_BOUNDS_BY_TIER[3];
}

/** Titik pijakan saat baru masuk lewat pintu depan (menghadap ke dalam ruangan). */
export const OWNER_ROOM_ENTRY = {
  x: OWNER_ROOM_ORIGIN_X,
  y: 0,
  z: OWNER_ROOM_ORIGIN_Z + 1.3,
  facingYaw: Math.PI,
} as const;

/** Lantai rumah selalu rata (tidak ikut naik-turun tinggi teras/trotoar). */
export const OWNER_ROOM_GROUND_Y = 0;

/** Titik lokal pijakan saat bangun tidur: di samping kanan kasur, dekat sandal. */
const OWNER_ROOM_WAKE_LOCAL = { x: -0.92, z: -0.9 } as const;

/** Titik bangun tidur (koordinat dunia): tetap di dalam kamar, menghadap ke tengah & pintu. */
export const OWNER_ROOM_WAKE_SPOT = {
  x: OWNER_ROOM_ORIGIN_X + OWNER_ROOM_WAKE_LOCAL.x,
  y: OWNER_ROOM_GROUND_Y,
  z: OWNER_ROOM_ORIGIN_Z + OWNER_ROOM_WAKE_LOCAL.z,
  facingYaw: 0,
} as const;

/** Kursi kerja di depan meja catatan (koordinat lokal interior, sama dengan `ownerRoomScene`). */
export const OWNER_ROOM_DESK_CHAIR_LOCAL = { x: 1.85, z: -1.48, facingYaw: Math.PI } as const;

/** Dudukan kursi meja catatan Juragan (koordinat dunia, menghadap meja). */
export const OWNER_ROOM_DESK_CHAIR = {
  x: OWNER_ROOM_ORIGIN_X + OWNER_ROOM_DESK_CHAIR_LOCAL.x,
  y: OWNER_ROOM_GROUND_Y,
  z: OWNER_ROOM_ORIGIN_Z + OWNER_ROOM_DESK_CHAIR_LOCAL.z,
  facingYaw: OWNER_ROOM_DESK_CHAIR_LOCAL.facingYaw,
} as const;

/** Titik pijakan saat bangkit dari kursi meja (di belakang kursi, tidak menembus meja). */
export const OWNER_ROOM_DESK_STAND = {
  x: OWNER_ROOM_DESK_CHAIR.x,
  y: OWNER_ROOM_GROUND_Y,
  z: OWNER_ROOM_ORIGIN_Z - 0.72,
  facingYaw: OWNER_ROOM_DESK_CHAIR.facingYaw,
} as const;

/** Lama animasi duduk di kursi meja sebelum popup Buku Catatan Juragan terbuka (ms). */
export const OWNER_ROOM_READ_SIT_DELAY_MS = 480;

/** True kalau posisi (x, z) berada di dudukan kursi meja catatan. */
export function isAtOwnerDeskChair(x: number, z: number): boolean {
  return Math.hypot(x - OWNER_ROOM_DESK_CHAIR.x, z - OWNER_ROOM_DESK_CHAIR.z) < 0.35;
}

/** Rumah Juragan = rumah seberang jalan di samping Warung Bu Dewi (fasad menghadap jalan). */
export const OWNER_HOME_HOUSE = {
  /** Tengah rumah seberang (rumah tetangga di `environmentBuilder`, di samping warung Bu Dewi). */
  centerX: -1.5,
  /** Garis pagar halaman depan (gerbang yang diketuk untuk masuk). */
  gateZ: southZ(18.35),
} as const;

/** Gerbang halaman Rumah Juragan di rumah seberang jalan (samping Warung Bu Dewi). */
export const EXTERIOR_OWNER_DOOR_POS = { x: OWNER_HOME_HOUSE.centerX, y: 0, z: OWNER_HOME_HOUSE.gateZ } as const;

/** Titik pijakan saat keluar rumah: trotoar seberang, menghadap jalan & kos. */
export const OWNER_ROOM_EXTERIOR_SPAWN = {
  x: EXTERIOR_OWNER_DOOR_POS.x,
  y: 0,
  z: EXTERIOR_OWNER_DOOR_POS.z - 0.5,
  facingYaw: Math.PI,
} as const;

/** True kalau posisi (x, z) berada di dalam Rumah Juragan (termasuk sedikit kelonggaran tepi). */
export function isInsideOwnerRoomBounds(x: number, z: number, tier: OwnerHouseTier = 1): boolean {
  const b = getOwnerRoomWalkBounds(ownerHouseTier(tier));
  return x >= b.minX - 0.5 && x <= b.maxX + 0.5 && z >= b.minZ - 0.5 && z <= b.maxZ + 0.5;
}
