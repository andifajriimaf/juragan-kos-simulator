import { sfx } from '../../audio';
import type { GameState } from '../../types';
import type { LaundryCamView } from '../../controls/camera';
import { formatLaundryBrandName, isPointInsideLaundryInterior } from '../../world/laundryBounds';

export interface LaundryUiFlowsHost {
  readonly state: GameState;
  readonly started: boolean;
  readonly modalOpen: boolean;
  readonly phoneVisible: boolean;
  readonly playerPos: { readonly x: number; readonly z: number };
  readonly laundryCamView: LaundryCamView;
  laundryPanelOpen: boolean;
  lastLaundryServeBarHtml: string;
  ensureLaundry(): NonNullable<GameState['laundry']>;
  ensureRisk(): NonNullable<GameState['risk']>;
  isLaundryOpen(): boolean;
  focusLaundryCamera(view: 'overview' | 'counter' | 'machines' | 'ironing'): void;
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
  const p = host.playerPos;
  const insideLaundry =
    host.started &&
    !host.modalOpen &&
    !host.phoneVisible &&
    host.state.sideBusiness === 'laundry' &&
    host.state.upgrades.lahan_baru &&
    isPointInsideLaundryInterior(p.x, p.z);

  if (!insideLaundry) {
    if (!bar.classList.contains('hidden')) bar.classList.add('hidden');
    return;
  }
  if (bar.classList.contains('hidden')) bar.classList.remove('hidden');

  const laundry = host.ensureLaundry();
  const held = laundry.held;
  const view = host.laundryCamView;
  const brandName = formatLaundryBrandName(host.state.kosName);
  const heldText = held
    ? held.clean
      ? `✨ Bawa Kering: ${held.customerName}`
      : `🧺 Bawa Kotor: ${held.customerName} (${held.clothesCount} pcs)`
    : `🧺 ${brandName} · Mode Simulator`;

  let slotsHtml = '';
  if (view === 'machines') {
    slotsHtml = laundry.machines
      .map((m, i) => {
        const pct = Math.round(m.progress * 100);
        if (m.status === 'idle') {
          const canLoad = Boolean(held && !held.clean);
          return `<button class="lbar-slot-btn ${canLoad ? 'action' : ''}" data-lbar-mach="${i}" ${canLoad ? '' : 'disabled'}>M${i + 1}: ${canLoad ? '⬇️ Isi Bawah' : 'Kosong'}</button>`;
        }
        if (m.status === 'prep_wash') {
          return `<button class="lbar-slot-btn warn" data-lbar-mach="${i}">M${i + 1}: 🧴 Sabun & Cuci</button>`;
        }
        if (m.status === 'washing') {
          return `<button class="lbar-slot-btn" data-lbar-mach="${i}">M${i + 1}: 🫧 Cuci ${pct}%</button>`;
        }
        if (m.status === 'washed') {
          return `<button class="lbar-slot-btn warn" data-lbar-mach="${i}">M${i + 1}: ⬆️ Keringkan</button>`;
        }
        if (m.status === 'drying') {
          return `<button class="lbar-slot-btn" data-lbar-mach="${i}">M${i + 1}: 🔥 Kering ${pct}%</button>`;
        }
        return `<button class="lbar-slot-btn ready" data-lbar-mach="${i}" ${held ? 'disabled' : ''}>M${i + 1}: ✨ Ambil</button>`;
      })
      .join('');
  } else {
    slotsHtml = [0, 1, 2]
      .map((idx) => {
        const c = laundry.customers[idx];
        if (!c) return `<button class="lbar-slot-btn" disabled>Konter ${idx + 1}: Kosong</button>`;
        const canPay = Boolean(held && held.clean && held.customerId === c.id);
        if (c.status === 'waiting_dropoff') {
          return `<button class="lbar-slot-btn action" data-lbar-cust="${idx}" ${held ? 'disabled' : ''}>👤 ${c.name}<br/>Terima (${c.clothesCount} pcs)</button>`;
        }
        if (canPay) {
          const tag = c.paymentMethod === 'qris' ? '📱 QRIS' : '💵 Tunai';
          return `<button class="lbar-slot-btn ready" data-lbar-cust="${idx}">👤 ${c.name}<br/>Kasir ${tag}</button>`;
        }
        return `<button class="lbar-slot-btn" data-lbar-cust="${idx}">👤 ${c.name}<br/>Menunggu...</button>`;
      })
      .join('');
  }

  const html = `
      <div class="lbar-top">
        <span class="lbar-held">${heldText}</span>
        <div class="lbar-tabs">
          <button class="lbar-tab ${view === 'overview' ? 'active' : ''}" data-lbar-view="overview">🏠 Toko</button>
          <button class="lbar-tab ${view === 'counter' ? 'active' : ''}" data-lbar-view="counter">👥 Konter</button>
          <button class="lbar-tab ${view === 'machines' ? 'active' : ''}" data-lbar-view="machines">🫧 Mesin</button>
          <button class="lbar-tab ${view === 'ironing' ? 'active' : ''}" data-lbar-view="ironing">💨 Setrika</button>
          <button class="lbar-tab ${view === 'free' ? 'active' : ''}" data-lbar-view="free">🎥 Bebas</button>
          <button class="lbar-tab exit" data-lbar-exit="1">Keluar</button>
        </div>
      </div>
      <div class="lbar-slots">${slotsHtml}</div>
    `;
  if (html !== host.lastLaundryServeBarHtml) {
    host.lastLaundryServeBarHtml = html;
    bar.innerHTML = html;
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
      host.toast('Laundry sudah tutup (jam operasional 08:00–18:00).', 'warn');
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
    laundry.held = {
      customerId: cust.id,
      customerName: cust.name,
      clothesCount: cust.clothesCount,
      clean: false,
    };
    cust.status = 'waiting_pickup';
    sfx.playClick();
    host.focusLaundryCamera('machines');
    host.toast(
      `Menerima ${cust.clothesCount} pakaian kotor dari ${cust.name} — masukkan ke Mesin Cuci Bawah yang kosong!`
    );
    host.syncAndSave();
    if (fromModal) host.openLaundryPanelModal();
    return;
  }

  if (held && held.clean && held.customerId === cust.id) {
    const risk = host.ensureRisk();
    if (!host.state.testMode && (risk.laundrySupplies ?? 0) < cust.clothesCount) {
      sfx.playAlert();
      host.toast('Stok deterjen & pewangi Laundry kurang! Restok di HP → Bank.', 'warn');
      return;
    }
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
      m.status = 'washing';
      m.progress = 0;
      sfx.playLaundryWash();
      host.toast(`Mesin Cuci Bawah #${machineIdx + 1} mulai mencuci pakaian ${m.customerName}!`);
      host.syncAndSave();
      host.focusLaundryCamera('counter');
      if (returnToLaundryPanel) host.openLaundryPanelModal();
      else host.closeModal();
    });
  };
  renderPrep();
}
