/**
 * Single source of truth for the dedicated Laundry building located on the
 * adjacent lot right next to Kos Blok B (cx = 28.4, cz = -0.2, facing the road +Z).
 * Pure module (no Three.js) so unit tests, camera, walkArea, collision, and builders share exact bounds.
 */

export const LAUNDRY_LOT = {
  centerX: 28.4,
  centerZ: -0.2,
  width: 9.8,
  depth: 7.4,
  /** Outer lot bounds (including front entry apron connecting to the sidewalk at z = 6.35). */
  lotMinX: 23.3,
  lotMaxX: 33.5,
  lotMinZ: -4.1,
  lotMaxZ: 6.35,
  /** Walkable interior bounds inside the Laundry shop. */
  interiorMinX: 23.65,
  interiorMaxX: 33.15,
  interiorMinZ: -3.7,
  interiorMaxZ: 3.35,
  /** Roof-covered footprint (slightly wider than walls for overhang). */
  roofMinX: 23.1,
  roofMaxX: 33.7,
  roofMinZ: -4.2,
  roofMaxZ: 4.1,
  /** Front double-door opening in world X (local x: -2.55 .. -0.75). */
  doorMinX: 25.85,
  doorMaxX: 27.65,
  doorZ: 3.45,
  /** Mbak Rini (laundry staff) home position behind the cashier island. */
  staffHomeX: 28.5,
  staffHomeZ: -0.25,
  /** 3 interactive washer-dryer towers world X positions (local x: -0.65, 0.45, 1.55). */
  machineWorldXs: [27.75, 28.85, 29.95] as readonly number[],
  machineStandZ: -2.35,
  /** Setrika Uap station world position (right wall). */
  ironingWorldX: 32.15,
  ironingWorldZ: -1.1,
} as const;

/**
 * Classic front-of-Blok-B Laundry kiosk (before buying `laundry_mewah`),
 * positioned at (19.65, 2.55) with rotation.y = -Math.PI / 2 (local->world: wx = 19.65 - lz, wz = 2.55 + lx).
 */
export const LAUNDRY_BASIC_LOT = {
  centerX: 19.65,
  centerZ: 2.55,
  interiorMinX: 17.6,
  interiorMaxX: 21.05,
  interiorMinZ: 0.05,
  interiorMaxZ: 5.05,
  doorMinX: 18.62,
  doorMaxX: 19.83,
  doorZ: 0.05,
  staffHomeX: 19.15,
  staffHomeZ: 2.55,
  machineStandX: 19.8,
  machineWorldZs: [1.55, 2.55, 3.55] as readonly number[],
  counterStandX: 18.65,
  customerWorldZs: [1.65, 2.55, 3.45] as readonly number[],
} as const;

export function isPointInsideLaundryInterior(x: number, z: number, isLux = true): boolean {
  if (!isLux) {
    return (
      x >= LAUNDRY_BASIC_LOT.interiorMinX &&
      x <= LAUNDRY_BASIC_LOT.interiorMaxX &&
      z >= LAUNDRY_BASIC_LOT.interiorMinZ &&
      z <= LAUNDRY_BASIC_LOT.interiorMaxZ
    );
  }
  return (
    x >= LAUNDRY_LOT.interiorMinX &&
    x <= LAUNDRY_LOT.interiorMaxX &&
    z >= LAUNDRY_LOT.interiorMinZ &&
    z <= LAUNDRY_LOT.interiorMaxZ
  );
}

/**
 * Derive a clean, catchy Laundry brand name from the player's kos name.
 * Examples:
 * - "Kos Berkah" -> "Berkah Laundry"
 * - "Kos Putri Melati" -> "Putri Melati Laundry"
 * - "Juragan Kos" -> "Juragan Laundry"
 * - "" -> "Bintang Laundry"
 */
export function formatLaundryBrandName(kosName?: string | null): string {
  const raw = (kosName ?? '').trim();
  if (!raw) return 'Bintang Laundry';
  const stripped = raw
    .replace(/^(?:kos(?:t|an)?|indekos|pondok|wisma|asrama)\s+/i, '')
    .replace(/\s+(?:kos(?:t|an)?|laundry)$/i, '')
    .trim();
  const base = stripped || raw;
  const trimmed = base.length > 18 ? `${base.slice(0, 17).trimEnd()}…` : base;
  return `${trimmed} Laundry`;
}
