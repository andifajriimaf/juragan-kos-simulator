import { PIER_DECK_NORTH, PIER_DECK_SOUTH, PIER_WEST, onLongDeck } from './pierLayout.ts';

export const LAKE_BOARDWALK_SPANS = [
  [PIER_DECK_NORTH, -21.4, false],
  [-21.4, -16.4, false],
  [-16.4, -11.4, false],
  [-11.4, -6.4, false],
  [-6.4, -1.4, false],
  [-1.4, PIER_DECK_SOUTH, false],
] as const;

export const LAKE_BENCH_X = PIER_WEST + 0.34;
export const LAKE_BENCH_YAW = Math.PI / 2;
export const LAKE_BENCH_SEAT_TOP = 0.80;

export interface LakeBench {
  id: string;
  x: number;
  z: number;
}

// Keep two benches spaced along the deck, with stable IDs from the V7 layout.
const LAKE_BENCH_SPAN_INDICES = [1, 4] as const;

export const LAKE_BENCHES: readonly LakeBench[] = LAKE_BOARDWALK_SPANS
  .filter(([from, to, entrance]) => !entrance && to - from >= 2)
  .map(([from, to], i) => ({ id: 'lake_bench_' + i, x: LAKE_BENCH_X, z: (from + to) / 2 }))
  .filter((_, i) => LAKE_BENCH_SPAN_INDICES.some(index => index === i));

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
