export type YardSeat = [number, number, number];

const KOLAM_MEWAH_SEATS: readonly YardSeat[] = [
  [4.88, 1.22, Math.PI / 2],
  [4.88, 2.08, Math.PI / 2],
  [10.02, 1.22, -Math.PI / 2],
  [10.02, 2.08, -Math.PI / 2],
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
