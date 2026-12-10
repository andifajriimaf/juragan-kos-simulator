// Modal "Usaha Sampingan Juragan": buka Warung Tenda Pecel & Sate di trotoar
// seberang, atau Laundry Kiloan di Blok B. Dipindah dari `main.ts` supaya modal
// punya modul sendiri; harga, syarat, dan pesan tidak diubah.

import type { GameState, SideBusinessType } from '../../types.ts';
import { formatRp as formatRupiah, SIDE_BUSINESS_CATALOG } from '../../data/data.ts';
import { sfx } from '../../audio.ts';

/** Bagian `JuraganKosGame` yang dipakai modal usaha sampingan. */
export interface SideBusinessModalHost {
  currentState(): GameState;
  openModal(title: string, html: string): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  clampRating(delta: number): void;
  syncAndSave(): void;
  isWarungOwned(): boolean;
  /** Pasang Warung Tenda sebagai usaha aktif & spawn pelanggan pertama. */
  openWarung(): void;
  /** Pasang Laundry Kiloan sebagai usaha aktif & spawn pelanggan pertama. */
  openLaundry(): void;
}

/** Modal pilih usaha sampingan (Warung Tenda / Laundry Kiloan). */
export function openSideBusinessModal(host: SideBusinessModalHost): void {
  const st = host.currentState();
  const hasBlokB = Boolean(st.upgrades.lahan_baru);
  const warungOwned = host.isWarungOwned();
  const laundryOwned = st.sideBusiness === 'laundry';
  const cards = SIDE_BUSINESS_CATALOG.map((b) => {
    const isWarung = b.id === 'warung';
    const active = isWarung ? warungOwned : laundryOwned;
    const lockedBlokB = !isWarung && !hasBlokB;
    return `
        <div class="shop-item">
          <div>
            <strong>${b.name}</strong>
            <div style="font-size:12px; color:#57534e; margin-top:2px;">${b.description}</div>
          </div>
          <button class="${active || lockedBlokB ? 'btn-secondary' : 'btn-primary'} btn-pick-biz" data-biz="${b.id}" ${active || lockedBlokB ? 'disabled' : ''}>
            ${active ? 'Sedang Buka ✓' : lockedBlokB ? 'Butuh Blok B' : `Buka (${formatRupiah(b.price)})`}
          </button>
        </div>
      `;
  }).join('');
  host.openModal(
    'Usaha Sampingan Juragan',
    `
        <div class="dialog-bubble">
          <b>Warung Tenda Pecel & Sate</b> buka di <b>trotoar seberang kos</b> (bisa langsung dibuka dari awal!) dan bisa jalan <b>barengan</b> sama <b>Laundry Blok B</b>.
        </div>
        <div class="shop-list">${cards}</div>
      `
  );
  document.querySelectorAll('.btn-pick-biz').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = (btn as HTMLElement).dataset.biz as SideBusinessType;
      const spec = SIDE_BUSINESS_CATALOG.find((x) => x.id === id);
      if (!spec) return;
      const live = host.currentState();
      if (live.money < spec.price) {
        sfx.playAlert();
        host.toast(`Uang kurang! Butuh ${formatRupiah(spec.price)}.`, 'danger');
        return;
      }
      live.money -= spec.price;
      host.clampRating(0.3);
      sfx.playCash();
      if (id === 'warung') {
        host.openWarung();
        host.toast(`${spec.name} resmi dibuka di trotoar seberang kos! Layani pembeli jam 10:00–23:00.`);
      } else {
        host.openLaundry();
        host.toast(`${spec.name} resmi dibuka! Layani pelanggan jam 08:00–18:00 (Rp 5.000/pakaian).`);
      }
      host.syncAndSave();
      host.closeModal();
    });
  });
}
