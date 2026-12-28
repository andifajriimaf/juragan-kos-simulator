import { boundedPoseDelta } from '../../game/core/simulationTiming.ts';
export type MarketPosition = { readonly x: number; readonly z: number };

// Keep the existing cadence for normal frames; use the accrued pose time
// if a frame is late, rather than slowing down the walking animation.
export function marketPoseStep(
  position: MarketPosition, player: MarketPosition | undefined,
  phase: number, elapsed: number, dt: number,
): number {
  if (!player || elapsed + dt > 0.05 + 1e-9) return boundedPoseDelta(elapsed);
  const dx = position.x - player.x;
  const dz = position.z - player.z;
  const distanceSq = dx * dx + dz * dz;
  const stride = distanceSq < 100 ? 1 : distanceSq < 324 ? 2 : 3;
  return phase % stride === 0 ? boundedPoseDelta(elapsed) : 0;
}
