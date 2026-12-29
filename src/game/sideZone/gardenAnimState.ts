import { onLongDeck, PIER_WEST, PIER_EAST, PIER_NORTH, PIER_SOUTH, PIER_DECK_NORTH, PIER_DECK_SOUTH } from './pierLayout.ts';
// State machine murni untuk animasi 3D Kebun Lahan Kiri (Tanam, Siram, & Panen).
// Nol alokasi di loop update(dt), bebas DOM & Three.js, mudah diuji unit test.

export type GardenActionKind = 'hoe' | 'plant' | 'water' | 'harvest';

export const GARDEN_ANIM_DURATIONS: Readonly<Record<GardenActionKind, number>> = {
  hoe: 1.15,
  plant: 1.25,
  water: 1.35,
  harvest: 1.15,
};

export interface GardenAnimState {
  active: boolean;
  kind: GardenActionKind | null;
  targetX: number;
  targetZ: number;
  /** Indeks bedeng 0..3 untuk Kebun KosKita, atau -1 untuk petak ekspansi. */
  plotIndex: number;
  elapsed: number;
  duration: number;
  colorHex: number;
  startPlayerX: number;
  startPlayerZ: number;
}

export function createGardenAnimState(): GardenAnimState {
  return {
    active: false,
    kind: null,
    targetX: 0,
    targetZ: 0,
    plotIndex: -1,
    elapsed: 0,
    duration: 1.25,
    colorHex: 0x4ade80,
    startPlayerX: 0,
    startPlayerZ: 0,
  };
}

export function startGardenAnim(
  state: GardenAnimState,
  kind: GardenActionKind,
  targetX: number,
  targetZ: number,
  plotIndex: number,
  colorHex: number,
  playerX = targetX,
  playerZ = targetZ + 1.4
): void {
  state.active = true;
  state.kind = kind;
  state.targetX = targetX;
  state.targetZ = targetZ;
  state.plotIndex = plotIndex;
  state.elapsed = 0;
  state.duration = GARDEN_ANIM_DURATIONS[kind];
  state.colorHex = colorHex;
  state.startPlayerX = playerX;
  state.startPlayerZ = playerZ;
}

export function cancelGardenAnim(state: GardenAnimState): void {
  state.active = false;
  state.kind = null;
  state.elapsed = 0;
  state.plotIndex = -1;
}

/**
 * Majukan state animasi sebesar `dt` detik.
 * Jika pemain berjalan menjauh (> 0.25 m) setelah masa jeda 0.2s, animasi langsung batal
 * dengan aman agar kontrol pemain tidak pernah terasa terkunci/macet.
 * Mengembalikan progres ternormalisasi `t` dalam [0, 1], atau -1 jika sudah selesai/batal.
 */
export function stepGardenAnim(
  state: GardenAnimState,
  dt: number,
  playerX?: number,
  playerZ?: number
): number {
  if (!state.active || !state.kind) return -1;
  const safeDt = Math.max(0, Math.min(0.1, Number.isFinite(dt) ? dt : 0));
  state.elapsed += safeDt;

  if (
    state.elapsed > 0.2 &&
    playerX !== undefined &&
    playerZ !== undefined
  ) {
    const dx = playerX - state.startPlayerX;
    const dz = playerZ - state.startPlayerZ;
    if (dx * dx + dz * dz > 0.25 * 0.25) {
      cancelGardenAnim(state);
      return -1;
    }
  }

  if (state.elapsed >= state.duration) {
    cancelGardenAnim(state);
    return -1;
  }

  return Math.max(0, Math.min(1, state.elapsed / state.duration));
}

/** Offset vertikal (Y) membungkuk/jongkok halus karakter saat beraksi. */
export function computeGardenCrouchOffset(kind: GardenActionKind, t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  const wave = Math.sin(Math.PI * clamped);
  if (wave <= 1e-6) return 0;
  if (kind === 'plant' || kind === 'hoe') return -0.22 * wave;
  if (kind === 'harvest') return -0.15 * wave;
  return -0.07 * wave;
}

/** Posisi sapuan horizontal & sudut miring gembor air saat menyiram. */
export function computeWateringSweep(t: number): { sweepX: number; tiltRad: number } {
  const clamped = Math.max(0, Math.min(1, t));
  const sweepX = Math.sin(clamped * Math.PI * 2.5) * 0.75;
  const tiltEnv = Math.sin(Math.min(1, clamped / 0.15) * (Math.PI / 2)) *
    Math.sin(Math.min(1, (1 - clamped) / 0.18) * (Math.PI / 2));
  return {
    sweepX,
    tiltRad: 0.56 * tiltEnv,
  };
}

/** Skala pop-in tunas bibit yang baru ditanam dari tanah (muncul elastis di t = 0.35..1.0). */
export function computeSproutPopScale(t: number): number {
  if (t <= 0.35) return 0.05;
  const u = Math.min(1, (t - 0.35) / 0.65);
  // Sedikit overshoot lembut lalu mendarat di 1.0
  const overshoot = 1 + Math.sin(u * Math.PI) * 0.14;
  return Math.min(1.14, 0.05 + u * 0.95 * overshoot);
}

export const DOCK_DECK_Y = 0.34;

/** Continuous walkable ramps at both ends; no access from the garden. */
export function getDockWalkableY(x: number, z: number): number {
  if (x < PIER_WEST || x > PIER_EAST || z < PIER_NORTH || z > PIER_SOUTH) return 0;
  if (z < PIER_DECK_NORTH) return DOCK_DECK_Y * (z - PIER_NORTH) / (PIER_DECK_NORTH - PIER_NORTH);
  if (z > PIER_DECK_SOUTH) return DOCK_DECK_Y * (PIER_SOUTH - z) / (PIER_SOUTH - PIER_DECK_SOUTH);
  return DOCK_DECK_Y;
}

export function isPlayerOnFishingPier(x: number, z: number): boolean {
  return onLongDeck(x, z);
}
