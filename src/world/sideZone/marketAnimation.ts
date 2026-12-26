export type MarketPosition = { readonly x: number; readonly z: number };

// Rig membatasi satu langkah ke 50 ms. Sisakan waktu berlebih jika frame
// mendadak melambat, dan sebar giliran pose warga jauh di frame berbeda.
export function marketPoseStep(
  position: MarketPosition, player: MarketPosition | undefined,
  phase: number, elapsed: number, dt: number,
): number {
  if (!player || elapsed + dt > 0.05 + 1e-9) return Math.min(elapsed, 0.05);
  const dx = position.x - player.x;
  const dz = position.z - player.z;
  const distanceSq = dx * dx + dz * dz;
  const stride = distanceSq < 100 ? 1 : distanceSq < 324 ? 2 : 3;
  return phase % stride === 0 ? Math.min(elapsed, 0.05) : 0;
}
