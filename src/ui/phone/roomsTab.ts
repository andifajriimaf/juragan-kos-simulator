// Aplikasi Kamar Kos di layar HP Juragan: tampil seperti aplikasi HP lainnya
// (header + daftar kamar yang bisa di-scroll), bukan modal terpisah.
// Isi & aksi memakai modul yang sama dengan modal Kamar Kos.

import type { GameState } from '../../types.ts';
import {
  buildRoomsListHtml,
  getActiveRoomFilter,
  type RoomStatusFilter,
} from '../modals/roomsModal.ts';

function occupiedSummary(st: GameState): { occupied: number; total: number } {
  let occupied = 0;
  for (let i = 0; i < st.rooms.length; i++) {
    if (st.rooms[i].tenant) occupied++;
  }
  return { occupied, total: st.rooms.length };
}

/** HTML layar Kamar Kos di dalam HP Juragan. */
export function renderRoomsTab(st: GameState, focusRoomId?: number | null): string {
  const risk: NonNullable<GameState['risk']> = st.risk ?? { loanBalance: 0 };
  const { occupied, total } = occupiedSummary(st);
  const filterLabel: Record<RoomStatusFilter, string> = {
    all: 'Semua',
    occupied: 'Terisi',
    empty: 'Kosong',
    due: 'Jatuh Tempo',
  };
  const activeFilter = getActiveRoomFilter();
  const bodyHtml = buildRoomsListHtml(st, risk, typeof focusRoomId === 'number' ? focusRoomId : undefined);
  return `
      <div class="phone-app-header rooms-header">
        <div class="phone-header-copy">
          <div>
            <div class="wa-chat-name">Kamar Kos</div>
            <div class="wa-chat-sub">${occupied}/${total} kamar terisi · ${filterLabel[activeFilter]}</div>
          </div>
        </div>
      </div>
      <div class="phone-scroll-body phone-clean-body phone-rooms-body">
        ${bodyHtml}
      </div>
    `;
}
