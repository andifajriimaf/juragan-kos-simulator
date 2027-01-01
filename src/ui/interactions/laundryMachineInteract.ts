import { needsService } from '../../game/economy/laundryOperations.ts';
import { sfx } from '../../audio';
import { hasSuppliesInStock } from '../../data/economyConfig';
import type { GameState, LaundryState } from '../../types';

export interface LaundryMachineInteractHost {
  readonly state: GameState;
  ensureLaundry(): LaundryState;
  ensureRisk(): NonNullable<GameState['risk']>;
  openLaundryMachinePrepModal(machineIdx: number, fromModal: boolean): void;
  openLaundryPanelModal(tab?: 'manage' | 'machines'): void;
  focusLaundryCamera(target: 'counter' | 'machines' | 'rack'): void;
  syncAndSave(): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
}

/** Menangani interaksi Juragan dengan mesin cuci/pengering laundry (isi, prep, pindah kering, ambil bersih). */
export function handleLaundryMachineInteractAction(
  host: LaundryMachineInteractHost,
  machineIdx: number,
  fromModal = false
): void {
  const laundry = host.ensureLaundry();
  const m = laundry.machines[machineIdx];
  if (!m) return;
  const held = laundry.held;
  if (m.status !== 'done') host.focusLaundryCamera('machines');

  if ((m.status === 'idle' || m.status === 'prep_wash') && needsService(m)) {
    host.openLaundryPanelModal('manage');
    return;
  }
  if (m.status === 'idle') {
    if (held && !held.clean) {
      if (held.stainCleaned === false) {
        sfx.playAlert();
        host.toast(
          `Bersihkan dulu noda pakaian ${held.customerName} di Papan Cek Noda (4 botol warna) sebelum masuk mesin cuci!`,
          'warn'
        );
        return;
      }
      const needSoap = held.clothesCount || 1;
      const soapRisk = host.ensureRisk();
      if (!hasSuppliesInStock(soapRisk.laundrySupplies, needSoap, host.state.testMode)) {
        sfx.playAlert();
        host.toast(`Deterjen habis (butuh ${needSoap} pcs)! Beli stok di HP → Usaha Saya.`, 'warn');
        return;
      }
      m.status = 'prep_wash';
      m.customerId = held.customerId;
      m.customerName = held.customerName;
      m.clothesCount = held.clothesCount;
      m.progress = 0;
      m.hasDetergent = false;
      m.hasSoftener = false;
      m.stainBonus = Boolean(held.stainBonus);
      laundry.held = null;
      sfx.playPlace();
      host.syncAndSave();
      host.openLaundryMachinePrepModal(machineIdx, fromModal);
    } else {
      host.toast(
        `Mesin Tingkat #${machineIdx + 1} kosong. Terima pakaian kotor dari pelanggan di konter dulu!`
      );
    }
    return;
  }

  if (m.status === 'prep_wash') {
    host.openLaundryMachinePrepModal(machineIdx, fromModal);
    return;
  }

  if (m.status === 'washing') {
    host.toast(
      `Mesin Bawah #${machineIdx + 1} sedang mencuci ${m.clothesCount} pakaian ${m.customerName} (${Math.round(m.progress * 100)}%)...`
    );
    return;
  }

  if (m.status === 'washed') {
    m.status = 'drying';
    m.progress = 0;
    sfx.playLaundryWash();
    host.toast(
      `Pakaian ${m.customerName} dipindah ke Mesin Pengering Atas #${machineIdx + 1} — proses pengeringan dimulai!`
    );
    host.syncAndSave();
    if (fromModal) host.openLaundryPanelModal('machines');
    return;
  }

  if (m.status === 'drying') {
    host.toast(
      `Mesin Pengering Atas #${machineIdx + 1} sedang mengeringkan pakaian ${m.customerName} (${Math.round(m.progress * 100)}%)...`
    );
    return;
  }

  // m.status === 'done'
  if (held) {
    sfx.playAlert();
    host.toast('Tangan masih penuh! Selesaikan cucian yang sedang kamu bawa dulu.', 'warn');
    return;
  }
  host.focusLaundryCamera(host.state.upgrades.laundry_mewah ? 'rack' : 'machines');
  laundry.held = {
    customerId: m.customerId!,
    customerName: m.customerName,
    clothesCount: m.clothesCount,
    clean: true,
    fragrant: Boolean(m.hasSoftener),
    stainBonus: Boolean(m.stainBonus),
    ironed: false,
  };
  m.status = 'idle';
  m.customerId = null;
  m.customerName = '';
  m.clothesCount = 0;
  m.progress = 0;
  m.hasDetergent = false;
  m.hasSoftener = false;
  m.stainBonus = false;
  sfx.playPlace();
  host.toast(
    `Mengambil ${laundry.held.clothesCount} pakaian kering ${laundry.held.customerName} — bawa ke Meja Setrika Uap sebelah kanan!`
  );
  host.syncAndSave();
  if (fromModal) host.openLaundryPanelModal();
}
