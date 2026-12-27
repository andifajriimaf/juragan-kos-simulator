import type { InteractableInfo } from '../../types.ts';
import { canUseLakeBench, getLakeBench, LAKE_BENCH_YAW } from '../../game/sideZone/lakeBenchLayout.ts';
import { DOCK_DECK_Y } from '../../game/sideZone/gardenAnimState.ts';
import { sfx } from '../../audio/index.ts';
import type { OutdoorHost } from './outdoor.ts';

export type LakeBenchHost = Pick<OutdoorHost, 'playerXZ' | 'isSitting' | 'standUp' | 'sitDownAt' | 'setPlayerSitting' | 'toast'>;

export function performLakeBenchInteraction(host: LakeBenchHost, target: InteractableInfo): void {
  const bench = getLakeBench(target.id);
  const player = host.playerXZ();
  if (!bench || !canUseLakeBench(bench, player.x, player.z, host.isSitting())) return;
  sfx.playClick();
  if (host.isSitting()) {
    host.standUp();
    host.setPlayerSitting(false);
    return;
  }
  host.sitDownAt(bench.x, DOCK_DECK_Y, bench.z, LAKE_BENCH_YAW);
  host.setPlayerSitting(true);
  host.toast('Santai menikmati danau. Ketuk Berdiri atau gerakkan joystick.');
}

