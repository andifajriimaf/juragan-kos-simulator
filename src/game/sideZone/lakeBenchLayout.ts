import { PIER_NORTH, PIER_SOUTH, PIER_WEST, onLongDeck } from './pierLayout.ts';

export const LAKE_BOARDWALK_SPANS = [
  [-3.14, -1.26, true],
  [-1.26, PIER_SOUTH, false],
  [-4.4, -3.14, false],
  [-9.4, -4.4, false],
  [-14.4, -9.4, false],
  [PIER_NORTH, -14.4, false],
] as const;

export const LAKE_BENCH_X = PIER_WEST + 0.34;
export const LAKE_BENCH_YAW = Math.PI / 2;
export const LAKE_BENCH_SEAT_TOP = 0.80;

export interface LakeBench {
  id: string;
  x: number;
  z: number;
}

export const LAKE_BENCHES: readonly LakeBench[] = LAKE_BOARDWALK_SPANS
  .filter(([from, to, entrance]) => !entrance && to - from >= 2)
  .map(([from, to], i) => ({ id: 'lake_bench_' + i, x: LAKE_BENCH_X, z: (from + to) / 2 }));

export function getLakeBench(id: string): LakeBench | undefined {
  for (const bench of LAKE_BENCHES) if (bench.id === id) return bench;
  return undefined;
}

/** Only the front of a nearby bench on the deck is usable; never pull a player across water. */
export function canUseLakeBench(bench: LakeBench, x: number, z: number, sitting: boolean): boolean {
  if (!onLongDeck(x, z)) return false;
  const dx = x - bench.x, dz = z - bench.z;
  if (sitting) return Math.abs(dx) < 0.14 && Math.abs(dz) < 0.48;
  return dx >= 0.04 && dx <= 1.14 && Math.abs(dz) <= 0.88 && Math.hypot(dx, dz) <= 1.25;
}
