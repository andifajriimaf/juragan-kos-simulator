// Interaksi papan pengumuman di dinding teras: ketuk papan -> buka HP Juragan
// di aplikasi yang sesuai dengan pengingat terpenting hari itu.

import type { GameState } from '../../types.ts';
import { computeTerraceNotice, type TerraceNoticeApp } from '../../game/core/terraceNotice.ts';
import { sfx } from '../../audio/index.ts';

/** Bagian `JuraganKosGame` yang dipakai interaksi papan pengumuman. */
export interface TerraceNoticeHost {
  currentState(): GameState;
  openPhone(tab: TerraceNoticeApp): void;
}

export function performNoticeBoardInteraction(host: TerraceNoticeHost): void {
  const notice = computeTerraceNotice(host.currentState());
  sfx.playClick();
  host.openPhone(notice.app);
}
