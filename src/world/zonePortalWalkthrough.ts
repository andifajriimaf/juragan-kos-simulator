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
 * Koordinat kotak walk-through portal antar zona (diselaraskan dengan trigger manual
 * dan dipisahkan aman dari titik spawn masing-masing zona).
 */
export const ZONE_PORTAL_BOXES: readonly ZonePortalBox[] = [
  {
    id: 'kos_to_left_lot',
    fromZone: 'kos',
    toZone: 'left_lot',
    minX: -11.55,
    maxX: -8.85,
    minZ: -6.1,
    maxZ: -3.5,
  },
  {
    id: 'kos_to_market',
    fromZone: 'kos',
    toZone: 'market',
    minX: 33.9,
    maxX: 35.6,
    minZ: 4.5,
    maxZ: 8.0,
  },
  {
    id: 'left_lot_to_kos',
    fromZone: 'left_lot',
    toZone: 'kos',
    minX: 11.75,
    maxX: 13.5,
    minZ: 4.6,
    maxZ: 7.9,
  },
  {
    id: 'market_to_kos',
    fromZone: 'market',
    toZone: 'kos',
    minX: -17.8,
    maxX: -15.35,
    minZ: 4.3,
    maxZ: 7.9,
  },
  {
    id: 'left_lot_to_market',
    fromZone: 'left_lot',
    toZone: 'market',
    minX: -3.0,
    maxX: -0.6,
    minZ: -5.7,
    maxZ: -3.9,
  },
  {
    // Gapura barat jalan Lahan Kiri (← PASAR) menuju gang kecil Pasar RT 04.
    id: 'left_lot_west_to_market',
    fromZone: 'left_lot',
    toZone: 'market',
    minX: -13.0,
    maxX: -11.8,
    minZ: 5.0,
    maxZ: 10.6,
  },
  {
    id: 'market_to_left_lot',
    fromZone: 'market',
    toZone: 'left_lot',
    minX: -11.6,
    maxX: -9.2,
    minZ: -5.6,
    maxZ: -3.8,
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

    if (this.cooldownRemaining > 0) {
      this.cooldownRemaining = Math.max(0, this.cooldownRemaining - dt);
      this.activePortalId = null;
      this.dwellElapsed = 0;
      return null;
    }

    if (!canTrigger) {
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
