import { LAKE_ROAD_NORTH_Z, LAKE_ROAD_WIDTH } from '../game/sideZone/lakeMapLayout.ts';
import { WALK_LIMIT_Z } from '../game/core/streetLayout.ts';
import * as THREE from 'three';
import type { ActiveZoneId } from './sideZone/sideZonePerf.ts';

/** Lama pemain berada di dalam mulut portal sebelum otomatis berpindah zona (detik). */
export const PORTAL_WALKTHROUGH_DWELL_SEC = 0.38;
/** Jeda aman pasca-spawn agar pemain tidak langsung mental balik ke zona asal (detik). */
export const PORTAL_SPAWN_COOLDOWN_SEC = 2.2;

export interface ZonePortalBox {
  readonly id: string;
  readonly fromZone: ActiveZoneId;
  readonly toZone: ActiveZoneId;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/**
 * Koordinat pita ambang walk-through antar zona (diselaraskan dengan trigger manual).
 * Sengaja dibuat tipis & menempel di batas jalan/gapura (bukan kotak lebar ke tengah peta)
 * supaya pindah zona hanya terpicu saat pemain benar-benar melewati ambang, dan titik
 * spawn tiap zona selalu berada di luar pita pulang (tidak mental balik).
 */
export const ZONE_PORTAL_BOXES: readonly ZonePortalBox[] = [
  {
    // Ambang gapura ujung gang kerikil Kos → Lahan Usaha.
    id: 'kos_to_left_lot',
    fromZone: 'kos',
    toZone: 'left_lot',
    minX: -11.35,
    maxX: -9.05,
    minZ: -6.2,
    maxZ: -4.55,
  },
  {
    // Ambang gapura ujung kanan jalan Kos → Pasar RT 04: pita tipis selebar penuh mulut
    // gapura (trotoar kos, jalan, & trotoar seberang) supaya bisa masuk dari kanan/kiri.
    id: 'kos_to_market',
    fromZone: 'kos',
    toZone: 'market',
    minX: 34.25,
    maxX: 34.9,
    minZ: 6.15,
    maxZ: WALK_LIMIT_Z,
  },
  {
    // Pita tipis tepat di dalam gapura "KOSKITA →" Lahan Kiri.
    id: 'left_lot_to_kos',
    fromZone: 'left_lot',
    toZone: 'kos',
    minX: 12.1,
    maxX: 12.9,
    minZ: 5.0,
    maxZ: 10.6,
  },
  {
    // Pita tipis di ambang gapura barat Pasar ("← PULANG KE KOSKITA") selebar penuh mulut
    // gapura: trotoar utara, jalan, & trotoar selatan semuanya bisa dipakai pulang.
    id: 'market_to_kos',
    fromZone: 'market',
    toZone: 'kos',
    minX: -22.25,
    maxX: -21.25,
    minZ: 4.45,
    maxZ: 17.6,
  },
  {
    // Gapura timur jalan utara Lahan Kiri (PASAR →) menuju gang kecil Pasar RT 04.
    id: 'left_lot_west_to_market',
    fromZone: 'left_lot',
    toZone: 'market',
    minX: 12.1,
    maxX: 12.9,
    minZ: LAKE_ROAD_NORTH_Z - LAKE_ROAD_WIDTH / 2,
    maxZ: LAKE_ROAD_NORTH_Z + LAKE_ROAD_WIDTH / 2,
  },
  {
    // Mulut gang kecil Pasar (gapura "↑ KEBUN & DANAU") → Lahan Kiri.
    id: 'market_to_left_lot',
    fromZone: 'market',
    toZone: 'left_lot',
    minX: -11.55,
    maxX: -9.25,
    minZ: -5.9,
    maxZ: -4.3,
  },
];

/**
 * Pelacak walk-through portal otomatis (pure logic, zero-allocation per frame).
 * Tetap membiarkan tombol interaksi manual berfungsi secara paralel.
 */
export class ZonePortalWalkthroughTracker {
  private cooldownRemaining = 0;
  private activePortalId: string | null = null;
  private dwellElapsed = 0;

  /** Aktifkan cooldown aman setelah berpindah zona atau saat start/load save. */
  public armSpawnCooldown(seconds: number = PORTAL_SPAWN_COOLDOWN_SEC): void {
    this.cooldownRemaining = Math.max(0, seconds);
    this.activePortalId = null;
    this.dwellElapsed = 0;
  }

  public resetDwell(): void {
    this.activePortalId = null;
    this.dwellElapsed = 0;
  }

  public getCooldownRemaining(): number {
    return this.cooldownRemaining;
  }

  public getDwellProgress(): number {
    if (!this.activePortalId) return 0;
    return Math.min(1, this.dwellElapsed / PORTAL_WALKTHROUGH_DWELL_SEC);
  }

  /**
   * Evaluasi posisi pemain setiap frame.
   * Mengembalikan zona tujuan saat dwell >= 0.38s (dan otomatis mengaktifkan cooldown).
   */
  public update(
    dt: number,
    activeZone: ActiveZoneId,
    playerX: number,
    playerZ: number,
    canTrigger: boolean
  ): ActiveZoneId | null {
    if (dt <= 0) return null;

    // Saat pemain terkunci (transisi/modal/cutscene), dwell di-reset dan cooldown
    // tidak ikut berkurang — jeda aman penuh terpakai setelah pemain bisa berjalan lagi.
    if (!canTrigger) {
      this.activePortalId = null;
      this.dwellElapsed = 0;
      return null;
    }

    if (this.cooldownRemaining > 0) {
      this.cooldownRemaining = Math.max(0, this.cooldownRemaining - dt);
      this.activePortalId = null;
      this.dwellElapsed = 0;
      return null;
    }

    let matched: ZonePortalBox | null = null;
    for (let i = 0; i < ZONE_PORTAL_BOXES.length; i++) {
      const box = ZONE_PORTAL_BOXES[i];
      if (box.fromZone !== activeZone) continue;
      if (playerX >= box.minX && playerX <= box.maxX && playerZ >= box.minZ && playerZ <= box.maxZ) {
        matched = box;
        break;
      }
    }

    if (!matched) {
      this.activePortalId = null;
      this.dwellElapsed = 0;
      return null;
    }

    if (this.activePortalId !== matched.id) {
      this.activePortalId = matched.id;
      this.dwellElapsed = 0;
    }
    this.dwellElapsed += dt;

    if (this.dwellElapsed >= PORTAL_WALKTHROUGH_DWELL_SEC) {
      this.armSpawnCooldown();
      return matched.toZone;
    }
    return null;
  }
}

export interface PortalFloorMarker {
  readonly group: THREE.Group;
  readonly material: THREE.MeshBasicMaterial;
}

/**
 * Buat penanda panah lantai ringan (2 chevron + garis ambang) di mulut gang/gapura portal.
 * Aman dari z-fighting (`polygonOffset`) & tidak ikut tersembunyi oleh camera occlusion.
 */
export function createPortalFloorMarker(
  x: number,
  y: number,
  z: number,
  yawRad: number,
  accentHex: number
): PortalFloorMarker {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = yawRad;
  group.userData.noOcclusion = true;

  const material = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Dua chevron mengarah ke +Z lokal (diputar sesuai yawRad)
  const armGeo = new THREE.PlaneGeometry(0.62, 0.14);
  armGeo.rotateX(-Math.PI / 2);

  for (let c = 0; c < 2; c++) {
    const zOff = -0.35 + c * 0.62;
    const leftArm = new THREE.Mesh(armGeo, material);
    leftArm.position.set(-0.2, 0, zOff);
    leftArm.rotation.y = -Math.PI / 4;
    leftArm.userData.noOcclusion = true;
    group.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, material);
    rightArm.position.set(0.2, 0, zOff);
    rightArm.rotation.y = Math.PI / 4;
    rightArm.userData.noOcclusion = true;
    group.add(rightArm);
  }

  // Garis ambang tipis di belakang chevron
  const stripGeo = new THREE.PlaneGeometry(1.5, 0.1);
  stripGeo.rotateX(-Math.PI / 2);
  const strip = new THREE.Mesh(stripGeo, material);
  strip.position.set(0, 0, -0.78);
  strip.userData.noOcclusion = true;
  group.add(strip);

  return { group, material };
}

/** Animasi denyut halus opasitas 1 penanda panah portal (zero-allocation). */
export function pulsePortalFloorMarker(
  marker: PortalFloorMarker,
  elapsedSec: number
): void {
  marker.material.opacity = 0.44 + 0.24 * (0.5 + 0.5 * Math.sin(elapsedSec * 3.1));
}

/** Animasi denyut halus opasitas penanda panah portal (zero-allocation). */
export function pulsePortalFloorMarkers(
  markers: readonly PortalFloorMarker[],
  elapsedSec: number
): void {
  if (markers.length === 0) return;
  const opacity = 0.44 + 0.24 * (0.5 + 0.5 * Math.sin(elapsedSec * 3.1));
  for (let i = 0; i < markers.length; i++) {
    markers[i].material.opacity = opacity;
  }
}
