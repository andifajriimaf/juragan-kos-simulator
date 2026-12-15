// Modal "Usaha Sampingan Juragan": buka Warung Tenda Pecel & Sate di trotoar
// seberang, atau Laundry Kiloan di Blok B. Dipindah dari `main.ts` supaya modal
// punya modul sendiri; harga, syarat, dan pesan tidak diubah.

import type { GameState, SideBusinessType } from '../../types.ts';
import { formatRp as formatRupiah, SIDE_BUSINESS_CATALOG } from '../../data/data.ts';
import { blockBFloor1Filled, hasKosGuard } from '../../game/progressionRules.ts';
import { sfx } from '../../audio/index.ts';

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
  /** Arahkan pemain ke HP → Toko Online → tab Staf untuk merekrut penjaga kos. */
  openPhoneShopStaff(): void;
  /** Putar animasi pembangunan + kamera sinematik saat Laundry dibuka. */
  triggerExpansionConstruction?: (kind: 'laundry', label: string) => void;
}

/** Modal pilih usaha sampingan (Warung Tenda / Laundry Kiloan). */
export function openSideBusinessModal(host: SideBusinessModalHost): void {
  const st = host.currentState();
  const hasBlokB = Boolean(st.upgrades.lahan_baru);
  const warungOwned = host.isWarungOwned();
  const laundryOwned = st.sideBusiness === 'laundry';
  // Modal ini khusus Laundry Kiloan — Warung Makan dibuka dari plang lapaknya sendiri di trotoar seberang.
  const cards = SIDE_BUSINESS_CATALOG.filter((b) => b.id === 'laundry').map((b) => {
    const isWarung = b.id === 'warung';
    const active = isWarung ? warungOwned : laundryOwned;
    const lockedBlokB = !isWarung && !hasBlokB;
    const lockedBlokBFull = !isWarung && !lockedBlokB && !blockBFloor1Filled(st);
    // Aturan 4: laundry butuh Blok B + kamar Lt.1 Blok B (301–303) penuh + penjaga kos (Kang Ujang).
    const lockedNoGuard = !isWarung && !lockedBlokB && !lockedBlokBFull && !hasKosGuard(st);
    const locked = lockedBlokB || lockedBlokBFull || lockedNoGuard;
    return `
        <div class="shop-item">
          <div>
            <strong>${b.name}</strong>
            <div style="font-size:12px; color:#57534e; margin-top:2px;">${b.description}</div>
          </div>
          ${lockedNoGuard && !active
            ? `<button class="btn-primary" id="btn-laundry-recruit-guard">Rekrut Penjaga Kos Dulu</button>`
            : `<button class="${active || locked ? 'btn-secondary' : 'btn-primary'} btn-pick-biz" data-biz="${b.id}" ${active || locked ? 'disabled' : ''}>
            ${active ? 'Sedang Buka ✓' : lockedBlokB ? 'Butuh Blok B' : lockedBlokBFull ? 'Penuhi K.301–303 Dulu' : `Buka (${formatRupiah(b.price)})`}
          </button>`}
        </div>
      `;
  }).join('');
  host.openModal(
    'Usaha Sampingan Juragan',
    `
        <div class="dialog-bubble">
          <b>Laundry Kiloan</b> buka di <b>Blok B</b> — butuh Lahan Blok B, <b>kamar lantai bawah Blok B (301–303) penuh</b>, dan <b>penjaga kos (Kang Ujang)</b> yang sudah direkrut. Warung Tenda Pecel &amp; Sate dibuka terpisah dari plang lapaknya di trotoar seberang.
        </div>
        <div class="shop-list">${cards}</div>
      `
  );
  document.getElementById('btn-laundry-recruit-guard')?.addEventListener('click', () => {
    sfx.playClick();
    host.openPhoneShopStaff();
  });
  document.querySelectorAll('.btn-pick-biz').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = (btn as HTMLElement).dataset.biz as SideBusinessType;
      const spec = SIDE_BUSINESS_CATALOG.find((x) => x.id === id);
      if (!spec) return;
      const live = host.currentState();
      if (id === 'laundry' && !blockBFloor1Filled(live)) {
        sfx.playAlert();
        host.toast('Penuhi dulu semua kamar lantai bawah Blok B (301–303) sebelum buka Laundry Kiloan!', 'danger');
        return;
      }
      if (id === 'laundry' && !hasKosGuard(live)) {
        sfx.playAlert();
        host.toast('Laundry Kiloan butuh penjaga kos! Rekrut Kang Ujang dulu di HP → Toko Online → Staf.', 'danger');
        return;
      }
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
      if (id === 'laundry') {
        host.triggerExpansionConstruction?.('laundry', spec.name);
      }
    });
  });
}


/** Modal "Buka Warung Tenda": lapak pecel ayam/lele & sate di lahan rumput seberang. */
export function openWarungTendaPurchaseModal(host: SideBusinessModalHost): void {
  const spec = SIDE_BUSINESS_CATALOG.find((x) => x.id === 'warung');
  const price = spec?.price ?? 850_000;
  host.openModal(
    '🍢 Buka Warung Tenda Pecel Ayam, Lele & Sate',
    `
        <div class="dialog-bubble">
          Lapak strategis di <b>lahan rumput tengah antara rumah warga seberang kosan</b>! Modal ramah pemula dan bisa jalan <b>barengan sama Laundry Blok B</b>.
        </div>
        <div style="font-size:12.5px; color:#334155; background:#fff7ed; border:1px solid #fed7aa; border-radius:10px; padding:10px; margin-bottom:12px;">
          • <b>Menu:</b> Pecel Ayam, Pecel Lele, Sate Usus, Sate Kulit Ayam + Es Teh Manis, Kopi & Susu<br/>
          • <b>Masak Real + Kasir:</b> Goreng di wajan / bakar sate kipas arang (angkat pas matang emas!), seduh minuman, lalu kasih kembalian Tunai / QRIS<br/>
          • <b>Jam Buka:</b> 10:00 – 23:00 WIB · <b>Modal:</b> ${formatRupiah(price)}
        </div>
        <button id="btn-buy-warung-tenda" class="btn-primary" style="width:100%;">
          🍢 Buka Warung Tenda (${formatRupiah(price)})
        </button>
      `
  );
  document.getElementById('btn-buy-warung-tenda')?.addEventListener('click', () => {
    const live = host.currentState();
    if (live.money < price) {
      sfx.playAlert();
      host.toast(`Uang kurang! Butuh ${formatRupiah(price)}.`, 'danger');
      return;
    }
    live.money -= price;
    host.clampRating(0.25);
    sfx.playCash();
    host.openWarung();
    host.toast(
      'Warung Tenda Pecel Ayam, Lele & Sate resmi buka di lahan rumput seberang kos! Layani pembeli jam 10:00–23:00.'
    );
    host.syncAndSave();
    host.closeModal();
  });
}
