// Modal "Beri Nama Peliharaan" untuk adopsi Kucing / Anjing Pug: pilih nama
// (saran nama lucu atau ketik sendiri), bayar, lalu pasang peliharaan ke kos.
// Dipindah dari `main.ts` supaya modal punya modul sendiri; perilakunya sama.

import type { GameState } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { sfx } from '../../audio/index.ts';

/** Kategori mutasi m-Banking (sama dengan `logBankTx` di main). */
export type BankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

/** Bagian `JuraganKosGame` yang dipakai modal adopsi peliharaan. */
export interface PetAdoptModalHost {
  currentState(): GameState;
  openModal(title: string, html: string): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  logBankTx(title: string, amount: number, category: BankTxCategory): void;
  clampRating(delta: number): void;
  syncAndSave(): void;
  /** Efek hati di atas kepala pemain saat peliharaan resmi diadopsi. */
  petHeartFeedback(): void;
  refreshPhone(): void;
}

/** Modal beri nama + konfirmasi adopsi peliharaan kos. */
export function openAdoptPetModal(host: PetAdoptModalHost, kind: 'cat' | 'dog', price: number): void {
  const st = host.currentState();
  const isCat = kind === 'cat';
  const suggestions = isCat
    ? ['Mochi', 'Milo', 'Luna', 'Chiko', 'Cimol']
    : ['Bruno', 'Boby', 'Milo', 'Roki', 'Ciko'];
  const label = isCat ? 'Kucing Peliharaan' : 'Anjing Pug';
  const chipsHtml = suggestions
    .map((n) => `<button type="button" class="shop-tab pet-name-chip" data-name="${n}">${n}</button>`)
    .join('');
  host.openModal(
    `Beri Nama ${label}`,
    `
      <div style="display:flex;flex-direction:column;gap:10px;">
        <p style="margin:0;font-size:13px;color:#57534e;">
          Ketik nama panggilan atau pilih saran nama lucu buat <b>${label}</b> barumu sebelum diadopsi (${formatRupiah(price)}):
        </p>
        <input id="input-pet-name" type="text" maxlength="14" value="${suggestions[0]}" placeholder="Ketik nama peliharaan..." style="width:100%;padding:10px 12px;border-radius:10px;border:1.5px solid #d6d3d1;font-size:14px;font-weight:700;box-sizing:border-box;" />
        <div class="shop-tabs" style="margin:0;">${chipsHtml}</div>
        <button id="btn-confirm-adopt-pet" class="btn-primary" style="width:100%;">Adopsi Sekarang (${formatRupiah(price)})</button>
      </div>
      `
  );
  const inputEl = document.getElementById('input-pet-name') as HTMLInputElement | null;
  document.querySelectorAll<HTMLButtonElement>('.pet-name-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (inputEl && chip.dataset.name) inputEl.value = chip.dataset.name;
    });
  });
  document.getElementById('btn-confirm-adopt-pet')?.addEventListener('click', () => {
    const chosen = (inputEl?.value || '').trim().slice(0, 14) || suggestions[0];
    if (st.money < price) {
      sfx.playAlert();
      host.toast('Saldo belum cukup untuk adopsi!', 'warn');
      host.closeModal();
      return;
    }
    st.money -= price;
    if (isCat) {
      st.hasPetCat = true;
      st.petCatName = chosen;
      host.logBankTx(`Adopsi Kucing "${chosen}"`, -price, 'belanja');
    } else {
      st.hasPetDog = true;
      st.petDogName = chosen;
      host.logBankTx(`Adopsi Anjing Pug "${chosen}"`, -price, 'belanja');
    }
    host.clampRating(0.15);
    sfx.playCash();
    host.petHeartFeedback();
    host.toast(`${chosen} resmi jadi peliharaan kos! Cari dia di halaman & elus tiap hari!`);
    host.closeModal();
    host.syncAndSave();
    host.refreshPhone();
  });
}
