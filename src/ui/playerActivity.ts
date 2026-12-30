import { isTimedActivityActive } from './hud/activityProgress.ts';
import { isLeftLotFishingOverlayOpen } from './modals/leftLotFishingModal.ts';

/** Gunakan status aksi yang sedang berjalan, tanpa timer kedua untuk membuka kontrol. */
export function isPlayerActivityActive(
  world: { isPlayerMovementLocked(): boolean },
  activeLot: { readonly gardenActionActive: boolean } | null,
): boolean {
  return world.isPlayerMovementLocked() || isTimedActivityActive() ||
    (activeLot !== null && (activeLot.gardenActionActive || isLeftLotFishingOverlayOpen()));
}
