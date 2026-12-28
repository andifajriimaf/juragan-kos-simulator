// The player and autonomous visitors can swing the panel in opposite directions.
export function roomDoorOpenForView(angle: number): boolean {
  return Math.abs(angle) > 0.05;
}

// Fine details behind closed doors. Keep them when viewing through a window,
// approaching the door, opening it, or using any of the wall cutaways.
export function showRoomDetails(
  culled: boolean, frontVisible: boolean, cameraX: number, cameraZ: number,
  playerX: number, playerZ: number, centerX: number,
): boolean {
  return !culled || !frontVisible ||
    (cameraZ < 0 && Math.abs(cameraX - centerX) < 4) ||
    (playerZ < 0 && Math.abs(playerX - centerX) < 4);
}
