// Preserve elapsed gameplay time during ordinary dropped frames. A long stall
// (resume, OS scheduling) must never teleport the player or run unbounded work.
export const MAX_SIMULATION_DELTA = 0.15;
export const MAX_MOVEMENT_STEP = 0.05;
export const MAX_POSE_DELTA = 0.2;

export function boundedSimulationDelta(seconds: number): number {
  return Number.isFinite(seconds) ? Math.max(0, Math.min(seconds, MAX_SIMULATION_DELTA)) : 0;
}

export function movementStepCount(seconds: number): number {
  return Math.max(1, Math.ceil(boundedSimulationDelta(seconds) / MAX_MOVEMENT_STEP));
}

export function boundedPoseDelta(seconds: number): number {
  return Number.isFinite(seconds) ? Math.max(0, Math.min(seconds, MAX_POSE_DELTA)) : 0;
}
