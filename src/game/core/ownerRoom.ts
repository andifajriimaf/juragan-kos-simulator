// Rumah Juragan (kamar pribadi pemilik kos): batas dunia, titik masuk/keluar, &
// aturan murni tanpa DOM/Three.js supaya bisa dites.
//
// Interior dibangun terpisah dari halaman kos (jauh di belakang blok) dan hanya
// ditampilkan saat pemain masuk, jadi tidak bentrok dengan collider, peta kamar,
// maupun sistem NPC kos. Koordinatnya dipilih agar tetap di dalam clamp kamera
// third-person (x -11.5..36, z -14..25.5) dan memicu framing dekat "inRoom"
// kamera isometrik (z < -3.35).

export const OWNER_ROOM_ORIGIN_X = 25.5;
export const OWNER_ROOM_ORIGIN_Z = -9.5;

/** Batas jalan di dalam Rumah Juragan (koordinat dunia). */
export const OWNER_ROOM_WALK_BOUNDS = {
  minX: OWNER_ROOM_ORIGIN_X - 3.15,
  maxX: OWNER_ROOM_ORIGIN_X + 3.15,
  minZ: OWNER_ROOM_ORIGIN_Z - 2.2,
  maxZ: OWNER_ROOM_ORIGIN_Z + 2.3,
} as const;

/** Titik pijakan saat baru masuk lewat pintu depan (menghadap ke dalam ruangan). */
export const OWNER_ROOM_ENTRY = {
  x: OWNER_ROOM_ORIGIN_X,
  y: 0,
  z: OWNER_ROOM_ORIGIN_Z + 1.3,
  facingYaw: Math.PI,
} as const;

/** Lantai rumah selalu rata (tidak ikut naik-turun tinggi teras/trotoar). */
export const OWNER_ROOM_GROUND_Y = 0;

/** Rumah Juragan = rumah seberang jalan di samping Warung Bu Dewi (fasad menghadap jalan). */
export const OWNER_HOME_HOUSE = {
  /** Tengah rumah seberang (rumah tetangga di `environmentBuilder`, di samping warung Bu Dewi). */
  centerX: -1.5,
  /** Garis pagar halaman depan (gerbang yang diketuk untuk masuk). */
  gateZ: 18.35,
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
export function isInsideOwnerRoomBounds(x: number, z: number): boolean {
  const b = OWNER_ROOM_WALK_BOUNDS;
  return x >= b.minX - 0.5 && x <= b.maxX + 0.5 && z >= b.minZ - 0.5 && z <= b.maxZ + 0.5;
}
