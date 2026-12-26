// Animasi duduk halus ke dudukan (kursi meja, dll.): badan meluncur & berputar
// ke posisi kursi selagi pose duduk rig menyusul. Modul murni angka supaya
// bisa dites dan bebas alokasi objek di render loop.

/** Titik posisi duduk (dunia). */
export interface SeatPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Dudukan tujuan: posisi + arah hadap badan. */
export interface SeatTarget extends SeatPoint {
  readonly yaw: number;
}

/** Pose pemain hasil langkah animasi duduk (scratch, ditulis ulang tiap frame). */
export interface SeatPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface SeatTransitionState {
  active: boolean;
  elapsed: number;
  duration: number;
  fromX: number;
  fromY: number;
  fromZ: number;
  fromYaw: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
}

export function createSeatTransitionState(): SeatTransitionState {
  return {
    active: false,
    elapsed: 0,
    duration: 0,
    fromX: 0,
    fromY: 0,
    fromZ: 0,
    fromYaw: 0,
    targetX: 0,
    targetY: 0,
    targetZ: 0,
    targetYaw: 0,
  };
}

/** Mulai meluncur duduk dari pose sekarang (`from`, `fromYaw`) ke dudukan `target`. */
export function startSeatTransition(
  state: SeatTransitionState,
  from: SeatPoint,
  fromYaw: number,
  target: SeatTarget,
  durationSec: number
): void {
  state.active = true;
  state.elapsed = 0;
  state.duration = Math.max(0.05, durationSec);
  state.fromX = from.x;
  state.fromY = from.y;
  state.fromZ = from.z;
  state.fromYaw = fromYaw;
  state.targetX = target.x;
  state.targetY = target.y;
  state.targetZ = target.z;
  state.targetYaw = target.yaw;
}

/** Hentikan animasi duduk (mis. pemain berdiri sebelum selesai). */
export function stopSeatTransition(state: SeatTransitionState): void {
  state.active = false;
}

/**
 * Majukan animasi duduk satu frame lalu tulis pose terkini ke `out`.
 * Mengembalikan true selama animasi masih berjalan.
 */
export function stepSeatTransition(state: SeatTransitionState, dt: number, out: SeatPose): boolean {
  if (!state.active) return false;
  state.elapsed += dt;
  const raw = state.duration > 0 ? state.elapsed / state.duration : 1;
  const t = raw <= 0 ? 0 : raw >= 1 ? 1 : raw;
  // Smoothstep: mulai pelan, meluncur cepat, lalu mendarat lembut di kursi.
  const eased = t * t * (3 - 2 * t);
  if (t >= 1) {
    out.x = state.targetX;
    out.y = state.targetY;
    out.z = state.targetZ;
    out.yaw = state.targetYaw;
    state.active = false;
    return false;
  }
  let yawDelta = state.targetYaw - state.fromYaw;
  while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
  while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
  out.x = state.fromX + (state.targetX - state.fromX) * eased;
  out.y = state.fromY + (state.targetY - state.fromY) * eased;
  out.z = state.fromZ + (state.targetZ - state.fromZ) * eased;
  out.yaw = state.fromYaw + yawDelta * eased;
  return true;
}
