import { acceptLaundryOrder } from '../../game/economy/laundryService.ts';
import { needsService, startLaundryWash } from '../../game/economy/laundryOperations.ts';
import { sfx } from '../../audio';
import type { GameState } from '../../types';
import type { LaundryCamView } from '../../controls/camera';
import { isPointInsideLaundryInterior } from '../../world/laundryBounds';
import { riniStatus, assignedLaundryMachine } from '../../game/economy/laundryOperations.ts';
import { getLaundryStepGuide } from '../modals/laundryMinigames';

export interface LaundryUiFlowsHost {
  readonly state: GameState;
  readonly started: boolean;
  readonly activeZone: 'kos' | 'left_lot' | 'market';
  readonly modalOpen: boolean;
  readonly phoneVisible: boolean;
  readonly playerPos: { readonly x: number; readonly z: number };
  readonly laundryCamView: LaundryCamView;
  laundryPanelOpen: boolean;
  lastLaundryServeBarHtml: string;
  ensureLaundry(): NonNullable<GameState['laundry']>;
  ensureRisk(): NonNullable<GameState['risk']>;
  isLaundryOpen(): boolean;
  focusLaundryCamera(view: LaundryCamView): void;
  openLaundryPanelModal(): void;
  openLaundryCashierModal(slotIdx: number, returnToLaundryPanel?: boolean): void;
  openModal(title: string, bodyHtml: string): void;
  closeModal(): void;
  syncAndSave(): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
}

export function renderLaundryServeBar(host: LaundryUiFlowsHost): void {
  const bar = document.getElementById('laundry-serve-bar');
  if (!bar) return;
  const inside =
    host.started &&
    host.activeZone === 'kos' &&
    !host.modalOpen &&
    !host.phoneVisible &&
    host.state.sideBusiness === 'laundry' &&
    Boolean(host.state.upgrades.lahan_baru) &&
    isPointInsideLaundryInterior(host.playerPos.x, host.playerPos.z, Boolean(host.state.upgrades.laundry_mewah));

  if (!inside) {
    if (!bar.classList.contains('hidden')) bar.classList.add('hidden');
    return;
  }

  const laundry = host.ensureLaundry();
  const guide = !laundry.held && laundry.acceptingOrders && assignedLaundryMachine(laundry) !== -1
    ? 'Rini · ' + riniStatus(host.state) : getLaundryStepGuide(laundry);
  if (bar.classList.contains('hidden')) bar.classList.remove('hidden');
  if (guide !== host.lastLaundryServeBarHtml) {
    host.lastLaundryServeBarHtml = guide;
    const label = document.createElement('span');
    label.textContent = guide;
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.dataset.lbarView = 'overview';
    reset.setAttribute('aria-label', 'Reset kamera laundry');
    reset.textContent = '↺ Kamera';
    bar.replaceChildren(label, reset);
  }
}

export function handleLaundryCustomerInteraction(
  host: LaundryUiFlowsHost,
  slotIdx: number,
  fromModal = false
): void {
  const laundry = host.ensureLaundry();
  const cust = laundry.customers[slotIdx];
  if (!cust) return;
  const held = laundry.held;

  if (cust.status === 'waiting_dropoff') {
    if (!host.isLaundryOpen()) {
      host.toast(host.state.laundryStaffHired ? 'Laundry tutup. Cek WA Mbak Rini.' : 'Laundry tutup. Ketuk papan di samping pintu untuk buka.', 'warn');
      return;
    }
    if (held) {
      sfx.playAlert();
      host.toast(
        held.clean
          ? `Tangan penuh! Serahkan dulu cucian bersih ${held.customerName}.`
          : `Tangan penuh! Masukkan dulu cucian kotor ${held.customerName} ke mesin cuci.`,
        'warn'
      );
      return;
    }
    host.focusLaundryCamera('counter');
    laundry.held = {
      customerId: cust.id,
      customerName: cust.name,
      clothesCount: cust.clothesCount,
      clean: false,
      stainCleaned: false,
    };
    acceptLaundryOrder(host.state, cust);
    sfx.playClick();
    host.toast(
      `Menerima ${cust.clothesCount} pakaian kotor dari ${cust.name}! Cek noda dulu di Papan Cek Noda.`
    );
    host.syncAndSave();
    if (fromModal) host.openLaundryPanelModal();
    return;
  }

  if (held && held.clean && held.customerId === cust.id) {
    if (held.ironed === false) {
      sfx.playAlert();
      host.toast(`Setrika dulu pakaian ${cust.name} di Meja Setrika Uap (sebelah kanan) biar licin & rapi!`, 'warn');
      return;
    }
    host.focusLaundryCamera('counter');
    host.openLaundryCashierModal(slotIdx, fromModal);
    return;
  }

  if (held && !held.clean && held.customerId === cust.id) {
    host.toast(`Pakaian ${cust.name} masih kotor di tanganmu — masukkan ke Mesin Cuci Bawah dulu!`, 'warn');
    return;
  }
  const mIdx = laundry.machines.findIndex((m) => m.customerId === cust.id);
  if (mIdx >= 0) {
    const m = laundry.machines[mIdx];
    if (m.status === 'prep_wash') {
      host.toast(`Pakaian ${cust.name} sudah di Mesin Bawah #${mIdx + 1} — masukkan detergen & pewangi lalu Mulai Cuci!`);
    } else if (m.status === 'washing') {
      host.toast(`Pakaian ${cust.name} sedang dicuci di Mesin Bawah #${mIdx + 1} (${Math.round(m.progress * 100)}%)...`);
    } else if (m.status === 'washed') {
      host.toast(`Cucian ${cust.name} selesai dicuci! Pindahkan ke Pengering Atas di Mesin #${mIdx + 1}.`);
    } else if (m.status === 'drying') {
      host.toast(`Pakaian ${cust.name} sedang dikeringkan di Pengering Atas #${mIdx + 1} (${Math.round(m.progress * 100)}%)...`);
    } else if (m.status === 'done') {
      host.toast(`Cucian ${cust.name} sudah kering & wangi di Mesin #${mIdx + 1}! Ambil lalu layani di kasir.`);
    }
    return;
  }
  host.toast(`${cust.name} sedang menunggu cuciannya selesai.`);
}

export function openLaundryMachinePrepDialog(
  host: LaundryUiFlowsHost,
  machineIdx: number,
  returnToLaundryPanel = false
): void {
  const laundry = host.ensureLaundry();
  const m = laundry.machines[machineIdx];
  if (!m || m.status !== 'prep_wash') return;

  const renderPrep = () => {
    const detOk = Boolean(m.hasDetergent);
    const softOk = Boolean(m.hasSoftener);
    const html = `
        <div class="dialog-bubble" style="background:linear-gradient(135deg,#e0f2fe,#f0f9ff); border-color:#0284c7; margin-bottom:10px;">
          <strong>🫧 Mesin Tingkat #${machineIdx + 1} — Mesin Cuci (Bawah)</strong>
          <div style="font-size:13px; color:#0c4a6e; margin-top:4px;">
            Pakaian milik <b>${m.customerName}</b> (${m.clothesCount} pcs) sudah masuk drum bawah.<br/>
            Masukkan <b>Detergen</b> (wajib) &amp; <b>Pewangi</b> (+tip Rp 2.000) sebelum mulai mencuci!
          </div>
        </div>
        <div class="card-row">
          <div class="card-info">
            <h3>🧴 Detergen Bubuk/Cair <span class="pill-tag ${detOk ? 'ok' : ''}">${detOk ? 'Sudah Masuk ✓' : 'Wajib'}</span></h3>
            <div class="card-meta">Membersihkan noda pakaian di laci kiri mesin bawah.</div>
          </div>
          <div class="card-actions">
            <button class="${detOk ? 'btn-secondary' : 'btn-primary'}" id="btn-add-detergent" ${detOk ? 'disabled' : ''}>
              ${detOk ? 'Terisi ✓' : 'Tuang Detergen'}
            </button>
          </div>
        </div>
        <div class="card-row">
          <div class="card-info">
            <h3>🌸 Pewangi Pakaian <span class="pill-tag ${softOk ? 'ok' : ''}">${softOk ? 'Wangi +Rp 2.000 ✓' : 'Opsional +Tip'}</span></h3>
            <div class="card-meta">Bikin cucian wangi segar &amp; pelanggan kasih tip +Rp 2.000!</div>
          </div>
          <div class="card-actions">
            <button class="${softOk ? 'btn-secondary' : 'btn-primary'}" id="btn-add-softener" ${softOk ? 'disabled' : ''}>
              ${softOk ? 'Terisi ✓' : 'Tuang Pewangi'}
            </button>
          </div>
        </div>
        <div class="btn-row" style="margin-top:12px; display:flex; gap:8px;">
          <button class="btn-success" id="btn-start-wash" style="flex:1;" ${detOk ? '' : 'disabled'}>
            ▶ Mulai Cuci di Mesin Bawah
          </button>
        </div>
      `;
    host.laundryPanelOpen = false;
    host.openModal(`Mesin Cuci Bawah #${machineIdx + 1}`, html);

    document.getElementById('btn-add-detergent')?.addEventListener('click', () => {
      m.hasDetergent = true;
      sfx.playPlace();
      host.syncAndSave();
      renderPrep();
    });
    document.getElementById('btn-add-softener')?.addEventListener('click', () => {
      m.hasSoftener = true;
      sfx.playPlace();
      host.syncAndSave();
      renderPrep();
    });
    document.getElementById('btn-start-wash')?.addEventListener('click', () => {
      if (!m.hasDetergent) {
        sfx.playAlert();
        return;
      }
      if (!startLaundryWash(laundry, m, host.ensureRisk(), host.state.testMode)) {
        host.toast(needsService(m) ? 'Servis mesin di panel Laundry → Kelola.' : 'Isi ulang deterjen di HP → Usaha Saya.', 'warn');
        return;
      }
      sfx.playLaundryWash();
      host.toast(`Mesin Cuci Bawah #${machineIdx + 1} mulai mencuci pakaian ${m.customerName}!`);
      host.syncAndSave();
      if (returnToLaundryPanel) host.openLaundryPanelModal();
      else host.closeModal();
    });
  };
  renderPrep();
}
