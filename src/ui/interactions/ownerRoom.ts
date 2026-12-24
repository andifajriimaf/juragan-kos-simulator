// Interaksi meja di Rumah Juragan: membuka "Buku Catatan Juragan" — catatan
// hangat berisi ringkasan rumah kita (nama kos, hari, kamar terisi, rating).
// Murni UI: membaca state & membuka modal, tanpa mengubah data permainan.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { sfx } from '../../audio/index.ts';
import { escapeHtml } from '../html.ts';

export interface OwnerRoomDeskHost {
  currentState(): GameState;
  openModal(title: string, html: string): void;
  closeModal(): void;
}

export function performOwnerRoomDeskInteraction(host: OwnerRoomDeskHost): void {
  const st = host.currentState();
  const total = st.rooms.length;
  const occupied = st.rooms.filter((r) => Boolean(r.tenant)).length;
  const kosName = escapeHtml(st.kosName || 'Kos Berkah');
  const rating = (Math.round((st.rating ?? 0) * 10) / 10).toFixed(1);
  sfx.playClick();
  host.openModal(
    '📖 Buku Catatan Juragan',
    `
      <div class="dialog-bubble">
        <strong>${kosName}</strong>
        <p style="margin:6px 0 0;font-size:13.5px;">
          "Rumah ini bukan cuma tempat menyewakan kamar — ini rumah kita.
          Pelan-pelan saja, yang penting penghuninya betah dan kita ikhlas menjaganya."
        </p>
      </div>
      <div class="dialog-bubble" style="margin-top:8px;">
        <div style="display:flex;flex-direction:column;gap:4px;font-size:13.5px;">
          <span>🗓️ Hari ke-${st.day} · ${occupied}/${total} kamar terisi</span>
          <span>⭐ Rating kos: ${rating} / 5.0</span>
          <span>💰 Saldo Juragan: ${formatRp(st.money)}</span>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
        <button class="btn-secondary" id="owner-notebook-close">Tutup Buku</button>
      </div>
    `
  );
  document.getElementById('owner-notebook-close')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
  });
}
