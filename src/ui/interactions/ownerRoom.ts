// Interaksi di Rumah Juragan: meja (Buku Catatan Juragan) & saklar lampu rumah
// (mirip saklar lampu kamar kos: sekali tekan langsung nyala/mati).
// Membaca buku catatan selalu lewat animasi duduk di kursi meja dulu, baru
// popup buku terbuka; saat popup ditutup, Juragan bangkit dari kursi.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { sfx } from '../../audio/index.ts';
import { escapeHtml } from '../html.ts';
import { renderIntroJournal } from '../phone/introJournal.ts';
import { OWNER_ROOM_READ_SIT_DELAY_MS } from '../../game/core/ownerRoom.ts';

export interface OwnerRoomDeskHost {
  currentState(): GameState;
  openModal(title: string, html: string): void;
  closeModal(): void;
  openHomeUpgrades(): void;
  /** Dudukkan Juragan di kursi meja dengan animasi duduk (pose duduk rig menyusul). */
  sitOnDeskChair(): void;
  /** True kalau Juragan sudah duduk di kursi meja catatan. */
  isSittingOnDeskChair(): boolean;
  /** Jadwalkan aksi setelah animasi duduk selesai; kembalikan fungsi pembatalnya. */
  schedule(callback: () => void, delayMs: number): () => void;
}

/** Pembatal jadwal buka buku yang masih menunggu animasi duduk (null = tidak ada). */
let pendingDeskReadCancel: (() => void) | null = null;

/** Batalkan jadwal buka buku yang tertunda (mis. saat keluar Rumah Juragan). */
export function cancelOwnerRoomDeskRead(): void {
  if (!pendingDeskReadCancel) return;
  const cancel = pendingDeskReadCancel;
  pendingDeskReadCancel = null;
  cancel();
}

/** Saklar lampu Rumah Juragan. */
export interface OwnerRoomSwitchHost {
  /** Balik status lampu rumah; mengembalikan status baru (true = menyala). */
  toggleOwnerRoomLamp(): boolean;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
}

export function performOwnerRoomSwitchInteraction(host: OwnerRoomSwitchHost): void {
  const on = host.toggleOwnerRoomLamp();
  sfx.playSwitch(on);
  host.toast(on ? '💡 Lampu rumah dinyalakan.' : '🌙 Lampu rumah dimatikan.');
}

function openOwnerNotebook(host: OwnerRoomDeskHost): void {
  const st = host.currentState();
  const total = st.rooms.length;
  const occupied = st.rooms.filter((r) => Boolean(r.tenant)).length;
  const kosName = escapeHtml(st.kosName || 'Kos Berkah');
  const rating = (Math.round((st.rating ?? 0) * 10) / 10).toFixed(1);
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
      <button class="btn-primary" id="owner-notebook-renovate">Renovasi Rumah</button>
      ${renderIntroJournal(st)}
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
        <button class="btn-secondary" id="owner-notebook-close">Tutup Buku</button>
      </div>
    `
  );
  if (typeof document === 'undefined') return;
  document.getElementById('owner-notebook-renovate')?.addEventListener('click', () => {
    sfx.playClick();
    host.openHomeUpgrades();
  }, { once: true });
  document.getElementById('owner-notebook-close')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
  });
}

export function performOwnerRoomDeskInteraction(host: OwnerRoomDeskHost): void {
  sfx.playClick();
  // Tekan lagi saat animasi duduk masih berjalan: langsung buka bukunya.
  if (pendingDeskReadCancel) {
    cancelOwnerRoomDeskRead();
    openOwnerNotebook(host);
    return;
  }
  if (host.isSittingOnDeskChair()) {
    openOwnerNotebook(host);
    return;
  }
  // Animasi duduk di kursi meja dulu; popup buku baru terbuka setelah selesai.
  host.sitOnDeskChair();
  pendingDeskReadCancel = host.schedule(() => {
    pendingDeskReadCancel = null;
    openOwnerNotebook(host);
  }, OWNER_ROOM_READ_SIT_DELAY_MS);
}
