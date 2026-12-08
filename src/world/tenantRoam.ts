export type YardSeat = [number, number, number];

const KOLAM_MEWAH_SEATS: readonly YardSeat[] = [
  [4.64, 1.2, Math.PI / 2],
  [4.64, 2.1, Math.PI / 2],
  [10.26, 1.2, -Math.PI / 2],
  [10.26, 2.1, -Math.PI / 2],
];

const STANDARD_BENCH_SEATS: readonly YardSeat[] = [
  [-4.85, 3.92, Math.PI],
  [-3.75, 3.92, Math.PI],
];

/** Returns available garden/poolside bench seats `[x, z, faceYaw]` for the current upgrade state. */
export function getYardBenchSeats(hasKolamMewah: boolean): readonly YardSeat[] {
  return hasKolamMewah ? KOLAM_MEWAH_SEATS : STANDARD_BENCH_SEATS;
}

/** Checks if a seat is already occupied by another tenant within 0.45m. */
export function isBenchSeatTaken(seat: YardSeat, occupiedSeats: readonly (YardSeat | undefined)[]): boolean {
  return occupiedSeats.some(
    (other) => other !== undefined && Math.hypot(other[0] - seat[0], other[1] - seat[1]) < 0.45
  );
}

/** Finds the first unoccupied bench seat, or `undefined` if all seats are taken. */
export function findFreeBenchSeat(
  seats: readonly YardSeat[],
  occupiedSeats: readonly (YardSeat | undefined)[]
): YardSeat | undefined {
  return seats.find((s) => !isBenchSeatTaken(s, occupiedSeats));
}

/**
 * Picks a consistent tangent turn sign (`+1` or `-1`) around a rectangular obstacle.
 * When `lockedSign` is already active, keeps it so the NPC never flip-flops / shuffles in place.
 */
export function chooseObstacleTurnSign(
  dot1: number,
  dot2: number,
  sideBias: number,
  lockedSign?: 1 | -1
): 1 | -1 {
  if (lockedSign === 1 || lockedSign === -1) return lockedSign;
  if (Math.abs(dot1 - dot2) > 0.18) {
    return dot1 >= dot2 ? 1 : -1;
  }
  return sideBias >= 0 ? 1 : -1;
}

/**
 * Computes a perpendicular detour point to step cleanly around an obstacle
 * when an NPC stops making net progress toward its waypoint.
 */
export function computeSideDetour(
  posX: number,
  posZ: number,
  goalDx: number,
  goalDz: number,
  turnSign: 1 | -1,
  dist = 1.65,
  hasBlockB = false
): { x: number; z: number } {
  const len = Math.hypot(goalDx, goalDz) || 1;
  const fx = goalDx / len;
  const fz = goalDz / len;
  // Perpendicular vector (turnSign = +1 -> right/CCW, -1 -> left/CW) plus slight forward advance
  const perpX = -fz * turnSign;
  const perpZ = fx * turnSign;
  const maxX = hasBlockB ? 18.8 : 6.2;
  return {
    x: Math.max(-6.2, Math.min(maxX, posX + perpX * dist + fx * 0.35)),
    z: Math.max(-1.6, Math.min(5.2, posZ + perpZ * dist + fz * 0.35)),
  };
}
