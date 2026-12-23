import * as THREE from 'three';

/**
 * Animasi hiasan taman: daun pakis bergoyang pelan tertiup angin dan kupu-kupu kecil
 * terbang berputar di sekitar bunga taman.
 *
 * Semua gerakan memakai sinus dari `elapsed` yang sudah ada (tanpa alokasi per frame) dan
 * hanya dihitung saat taman dekat pemain & terlihat.
 */
export interface FernSwayRef {
  mesh: THREE.Object3D;
  baseRotX: number;
  baseRotZ: number;
  phase: number;
  amp: number;
}

export interface ButterflyRef {
  group: THREE.Object3D;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  centerX: number;
  centerZ: number;
  radius: number;
  speed: number;
  phase: number;
}

export interface GardenLifeHost {
  readonly tamanMewahGroup: THREE.Object3D;
  readonly kolamMewahGroup: THREE.Object3D;
  readonly tamanFerns: readonly FernSwayRef[];
  readonly kolamFerns: readonly FernSwayRef[];
  readonly tamanButterflies: readonly ButterflyRef[];
}

const TAMAN_CENTER_X = -4.3;
const TAMAN_CENTER_Z = 1.35;
const KOLAM_CENTER_X = 7.45;
const KOLAM_CENTER_Z = 1.65;
const GARDEN_NEAR_RADIUS = 19;

function swayFern(f: FernSwayRef, elapsed: number): void {
  const s = Math.sin(elapsed * 1.5 + f.phase);
  f.mesh.rotation.x = f.baseRotX + s * f.amp;
  f.mesh.rotation.z = f.baseRotZ + Math.sin(elapsed * 1.1 + f.phase * 1.7) * f.amp * 0.6;
}

function stepButterfly(b: ButterflyRef, elapsed: number): void {
  const ang = elapsed * b.speed + b.phase;
  // Terbang memutari bunga dengan radius yang mengembang-mengempis halus
  const r = b.radius + Math.sin(elapsed * 0.7 + b.phase) * 0.16;
  b.group.position.set(
    b.centerX + Math.cos(ang) * r,
    0.9 + Math.sin(elapsed * 2.3 + b.phase) * 0.14,
    b.centerZ + Math.sin(ang) * r
  );
  b.group.rotation.y = -ang + Math.PI / 2;
  const flap = Math.sin(elapsed * 11 + b.phase) * 0.75;
  b.wingL.rotation.z = 0.55 + flap;
  b.wingR.rotation.z = -0.55 - flap;
}

/** Goyangkan daun pakis & terbangkan kupu-kupu taman — hanya saat taman dekat & terlihat. */
export function stepGardenLifeAnimation(
  host: GardenLifeHost,
  elapsed: number,
  playerPos: THREE.Vector3
): void {
  const nearTaman =
    host.tamanMewahGroup.visible &&
    Math.hypot(playerPos.x - TAMAN_CENTER_X, playerPos.z - TAMAN_CENTER_Z) < GARDEN_NEAR_RADIUS;
  const nearKolam =
    host.kolamMewahGroup.visible &&
    Math.hypot(playerPos.x - KOLAM_CENTER_X, playerPos.z - KOLAM_CENTER_Z) < GARDEN_NEAR_RADIUS;
  if (!nearTaman && !nearKolam) return;

  if (nearTaman) {
    for (const f of host.tamanFerns) swayFern(f, elapsed);
    for (const b of host.tamanButterflies) {
      // Kupu-kupu yang disembunyikan skala liveliness tidak perlu dihitung posisi/sayapnya.
      if (!b.group.visible) continue;
      stepButterfly(b, elapsed);
    }
  }
  if (nearKolam) {
    for (const f of host.kolamFerns) swayFern(f, elapsed);
  }
}

/**
 * Tampilkan kupu-kupu taman sebanyak `scale` (0..1) dari pool yang ada — makin besar
 * kos makin hidup tamannya. Hanya menulis visibilitas saat skalanya berubah, jadi aman
 * dipanggil dari sinkronisasi state (bukan dari render loop).
 * Mengembalikan skala terakhir untuk cache pemanggil.
 */
export function syncGardenButterflyLiveliness(
  butterflies: readonly ButterflyRef[],
  scale: number,
  lastScale: number
): number {
  const safe = Number.isFinite(scale) ? Math.max(0, Math.min(1, scale)) : 1;
  if (Math.abs(safe - lastScale) < 0.02) return lastScale;
  const total = butterflies.length;
  const active = Math.max(0, Math.min(total, Math.round(total * safe)));
  for (let i = 0; i < total; i++) {
    butterflies[i].group.visible = i < active;
  }
  return safe;
}
