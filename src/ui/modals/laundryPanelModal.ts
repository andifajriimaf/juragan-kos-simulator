// Modal "Laundry Simulator": panel konter Laundry Kiloan — daftar pelanggan
// (terima pakaian kotor / kasir cucian bersih), 3 mesin cuci bertingkat
// (bawah cuci, atas pengering), tombol buka/tutup Laundry, dan ganti usaha.
// Dipindah dari `main.ts` supaya modal punya modul sendiri; teks, tarif, &
// urutan tombolnya tidak diubah.

import type { DebtAndRiskState, GameState } from '../../types.ts';
import { formatRp as formatRupiah, LAUNDRY_CLOSE_HOUR, LAUNDRY_OPEN_HOUR } from '../../data/data.ts';
import { isWithinOpenHours } from '../../game/economy/businessHours.ts';
import {
  LAUNDRY_KILAT_ONTIME_TIP,
  applyTenantLaundryReward,
  consumeLaundrySupplies,
  laundryPricePerItem,
} from '../../game/economy/laundryService.ts';
import { computeLaundryNetProfit, getLaundryQueueCapacity } from '../../game/economy/laundryAudit.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { sfx } from '../../audio/index.ts';

export function countDoneLaundryMachines(laundry: NonNullable<GameState['laundry']>): number {
  return laundry.machines.filter((m) => m.status === 'done').length;
}

export interface CollectAllLaundryResult {
  readonly collectedCount: number;
  readonly servedCount: number;
  readonly totalEarned: number;
  readonly totalClothes: number;
}

export interface CollectAllLaundryOptions {
  readonly ensureRisk?: () => DebtAndRiskState;
  readonly logBankTx?: (label: string, amount: number, category: 'usaha') => void;
}

/** Ambil semua mesin Laundry yang selesai sekaligus dan selesaikan serah-terima pelanggan terkait. */
export function collectAllDoneLaundryMachines(
  st: GameState,
  laundry: NonNullable<GameState['laundry']>,
  opts?: CollectAllLaundryOptions
): CollectAllLaundryResult {
  let collectedCount = 0;
  let servedCount = 0;
  let totalEarned = 0;
  let totalClothes = 0;

  for (const m of laundry.machines) {
    if (m.status !== 'done') continue;
    collectedCount += 1;
    const custIdx = laundry.customers.findIndex((c) => c.id === m.customerId);
    if (custIdx >= 0) {
      const cust = laundry.customers[custIdx];
      const serviceTier = cust.serviceTier ?? 'reguler';
      const pricePerItem = laundryPricePerItem(Boolean(st.upgrades.laundry_mewah), serviceTier);
      const kilatTip =
        serviceTier === 'kilat' && (cust.deadlineSeconds ?? 0) > 0 ? LAUNDRY_KILAT_ONTIME_TIP : 0;
      const bonusTip = (m.hasSoftener ? 2_000 : 0) + (m.stainBonus ? 2_000 : 0) + kilatTip;
      const totalDue = cust.clothesCount * pricePerItem + bonusTip;

      if (!st.testMode) {
        const risk = opts?.ensureRisk ? opts.ensureRisk() : st.risk;
        if (risk) {
          risk.laundrySupplies = consumeLaundrySupplies(risk.laundrySupplies ?? 0, cust.clothesCount);
        }
      }
      st.money += totalDue;
      st.totalEarned += totalDue;
      laundry.todayCustomersServed += 1;
      laundry.todayClothesWashed += cust.clothesCount;
      laundry.todayRevenue += totalDue;
      laundry.totalRevenue += totalDue;
      laundry.customers.splice(custIdx, 1);
      applyTenantLaundryReward(st, cust.tenantRoomId);
      const sp = ensureStoryProgress(st);
      sp.laundryServedCount = (sp.laundryServedCount ?? 0) + 1;
      const tierSuffix = serviceTier === 'kilat' ? ' Kilat' : '';
      const methodLabel = cust.paymentMethod === 'qris' ? 'QRIS' : 'Tunai';
      opts?.logBankTx?.(
        `Laundry${tierSuffix} ${methodLabel}: ${cust.name} (${cust.clothesCount} ptg${m.hasSoftener ? ' +Wangi' : ''})`,
        totalDue,
        'usaha'
      );

      servedCount += 1;
      totalEarned += totalDue;
      totalClothes += cust.clothesCount;
    }

    m.status = 'idle';
    m.customerId = null;
    m.customerName = '';
    m.clothesCount = 0;
    m.progress = 0;
    m.hasDetergent = false;
    m.hasSoftener = false;
    m.stainBonus = false;
  }

  return { collectedCount, servedCount, totalEarned, totalClothes };
}

/** Bagian `JuraganKosGame` yang dipakai panel Laundry. */
export interface LaundryPanelModalHost {
  currentState(): GameState;
  ensureLaundry(): NonNullable<GameState['laundry']>;
  ensureRisk(): DebtAndRiskState;
  logBankTx(label: string, amount: number, category: 'usaha'): void;
  isLaundryOpen(): boolean;
  elModalBody: HTMLElement;
  openModal(title: string, html: string): void;
  closeModal(): void;
  /** Buka ulang panel Laundry (mis. setelah Laundry dibuka kembali). */
  openLaundryPanelModal(): void;
  /** Tandai panel Laundry terbuka / tertutup. */
  setLaundryPanelOpen(open: boolean): void;
  /** Ganti ke modal pilih usaha (Warung Tenda / Laundry). */
  openSideBusinessModal(): void;
  /** Layani pelanggan Laundry (terima pakaian / kasir) dari panel. */
  handleLaundryCustomerInteract(slotIdx: number, fromPanel: boolean): void;
  /** Pakai mesin cuci / pengering dari panel. */
  handleLaundryMachineInteract(machineIdx: number, fromPanel: boolean): void;
  /** Tutup Laundry & keluarkan pemain dari area Laundry. */
  closeLaundryAndExit(): void;
  /** Jeda spawn pelanggan berikutnya, dalam detik. */
  setLaundrySpawnTimer(seconds: number): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
}

/** Panel Laundry Kiloan: pelanggan di konter & 3 mesin cuci bertingkat. */
export function openLaundryPanelModal(host: LaundryPanelModalHost): void {
  const st = host.currentState();
  const laundry = host.ensureLaundry();
  const queueCapacity = getLaundryQueueCapacity(st);
  const netProfitReport = computeLaundryNetProfit(st);
  const isOpen = host.isLaundryOpen();
  const held = laundry.held;
  const h = Math.floor(st.timeOfDay);
  const mins = Math.floor((st.timeOfDay - h) * 60);
  const jamStr = `${String(h).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  const openLabel = `${String(LAUNDRY_OPEN_HOUR).padStart(2, '0')}:00`;
  const closeLabel = `${String(LAUNDRY_CLOSE_HOUR).padStart(2, '0')}:00`;
  // Toko Laundry ikut jam kerja stafnya (Mbak Rini): buka 08.00, tutup 18.00.
  const withinStaffHours = isWithinOpenHours(st.timeOfDay, LAUNDRY_OPEN_HOUR, LAUNDRY_CLOSE_HOUR);
  const beforeOpen = st.timeOfDay < LAUNDRY_OPEN_HOUR;

  const heldBanner = held
    ? `<div class="dialog-bubble" style="background:${held.clean ? '#ecfdf5' : '#fff7ed'}; border-color:${held.clean ? '#10b981' : '#f97316'}; margin-bottom:10px;">
           <strong>${held.clean ? '✨ Sedang Membawa Cucian Bersih' : '🧺 Sedang Membawa Pakaian Kotor'}:</strong>
           ${held.clothesCount} pakaian milik <b>${held.customerName}</b> —
           ${held.clean ? 'serahkan ke pelanggan untuk terima bayaran!' : 'masukkan ke mesin cuci yang kosong!'}
         </div>`
    : `<div class="dialog-bubble" style="background:#f8fafc; border-color:#cbd5e1; margin-bottom:10px;">
           <strong>Tangan Kosong</strong> — klik pelanggan untuk terima pakaian kotor, atau ambil cucian selesai dari mesin.
         </div>`;

  const customerRows =
    laundry.customers.length === 0
      ? `<div style="font-size:13px; color:#64748b; padding:6px 0;">
             ${isOpen ? 'Menunggu pelanggan laundry datang...' : `Laundry sedang tutup (jam kerja staf ${openLabel}–${closeLabel}).`}
           </div>`
      : laundry.customers
          .map((c, idx) => {
            const serviceTier = c.serviceTier ?? 'reguler';
            const pricePerItem = laundryPricePerItem(Boolean(st.upgrades.laundry_mewah), serviceTier);
            const pay = c.clothesCount * pricePerItem;
            const canHandBack = Boolean(held && held.clean && held.customerId === c.id);
            const methodTag = c.paymentMethod === 'qris' ? '📱 QRIS' : '💵 Tunai';
            const tierBadge =
              serviceTier === 'kilat'
                ? `<span class="pill-tag" style="background:#fef3c7;color:#92400e;">⚡ Kilat${typeof c.deadlineSeconds === 'number' ? ` · ${Math.ceil(c.deadlineSeconds)}d` : ''}</span>`
                : `<span class="pill-tag">🧺 Reguler</span>`;
            const tenantBadge =
              typeof c.tenantRoomId === 'number'
                ? `<span class="pill-tag ok">🏠 Penghuni K.${c.tenantRoomId}</span>`
                : '';
            let btnHtml = '';
            if (c.status === 'waiting_dropoff') {
              btnHtml = `<button class="btn-primary" data-l-cust="${idx}" ${held || !isOpen ? 'disabled' : ''}>Terima (${c.clothesCount} pcs)</button>`;
            } else if (canHandBack) {
              btnHtml = `<button class="btn-success" data-l-cust="${idx}">Kasir ${methodTag}</button>`;
            } else {
              btnHtml = `<button class="btn-secondary" disabled>Menunggu Cucian</button>`;
            }
            return `
                <div class="card-row">
                  <div class="card-info">
                    <h3>${c.name} ${tenantBadge} ${tierBadge} <span class="pill-tag">${c.clothesCount} Pakaian</span> <span class="pill-tag ${c.paymentMethod === 'qris' ? 'ok' : ''}">${methodTag}</span></h3>
                    <div class="card-meta">Tarif: ${formatRupiah(pay)} (${c.clothesCount} × ${formatRupiah(pricePerItem)})${serviceTier === 'kilat' ? ' · Tip tepat waktu +Rp 5.000' : ''}${typeof c.tenantRoomId === 'number' ? ' · +Kepuasan penghuni' : ''}</div>
                  </div>
                  <div class="card-actions">${btnHtml}</div>
                </div>
              `;
          })
          .join('');

  const machineRows = laundry.machines
    .map((m, i) => {
      const pct = Math.round(m.progress * 100);
      let statusText = 'Bawah (Cuci) & Atas (Pengering) kosong';
      let btnHtml = `<button class="btn-primary" data-l-mach="${i}" ${held && !held.clean ? '' : 'disabled'}>Masukkan ke Bawah</button>`;
      if (m.status === 'prep_wash') {
        statusText = `Mesin Bawah: ${m.customerName} — butuh Detergen & Pewangi`;
        btnHtml = `<button class="btn-primary" data-l-mach="${i}">🧴 Isi Sabun &amp; Cuci</button>`;
      } else if (m.status === 'washing') {
        statusText = `🫧 Mesin Bawah mencuci ${m.clothesCount} pcs ${m.customerName} (${pct}%)`;
        btnHtml = `<button class="btn-secondary" disabled>Mencuci ${pct}%</button>`;
      } else if (m.status === 'washed') {
        statusText = `✅ Selesai cuci! Pindahkan ${m.customerName} ke Pengering Atas`;
        btnHtml = `<button class="btn-primary" data-l-mach="${i}">⬆️ Keringkan (Atas)</button>`;
      } else if (m.status === 'drying') {
        statusText = `🔥 Pengering Atas mengeringkan ${m.clothesCount} pcs ${m.customerName} (${pct}%)`;
        btnHtml = `<button class="btn-secondary" disabled>Mengeringkan ${pct}%</button>`;
      } else if (m.status === 'done') {
        statusText = `✨ Kering & siap! ${m.clothesCount} pcs ${m.customerName}${m.hasSoftener ? ' (Wangi 🌸)' : ''}`;
        btnHtml = `<button class="btn-success" data-l-mach="${i}" ${held ? 'disabled' : ''}>Ambil dari Atas</button>`;
      }
      return `
          <div class="card-row">
            <div class="card-info">
              <h3>Mesin Tingkat #${i + 1} (Bawah: Cuci · Atas: Kering)</h3>
              <div class="card-meta">${statusText}</div>
            </div>
            <div class="card-actions">${btnHtml}</div>
          </div>
        `;
    })
    .join('');

  const doneMachineCount = countDoneLaundryMachines(laundry);
  const collectAllBtnHtml =
    doneMachineCount > 0
      ? `<button type="button" id="btn-laundry-collect-all" class="btn-success laundry-collect-all-btn">🧺 Ambil Semua Selesai (${doneMachineCount})</button>`
      : '';

  const html = `
      <div class="dialog-bubble" style="background:linear-gradient(135deg,#e0f2fe,#bae6fd); border-color:#0284c7; margin-bottom:10px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <strong>🧺 Laundry Simulator (${isOpen ? 'BUKA' : 'TUTUP'} · Jam ${jamStr})</strong>
          <span class="pill-tag ${isOpen ? 'ok' : ''}">${openLabel} – ${closeLabel}</span>
        </div>
        <div style="font-size:12.5px; color:#0c4a6e; margin-top:4px;">
          Omset Hari Ini: <b>${formatRupiah(laundry.todayRevenue)}</b> (${laundry.todayCustomersServed} pelanggan · ${laundry.todayClothesWashed} pakaian) &bull; Total: <b>${formatRupiah(laundry.totalRevenue)}</b>
        </div>
        ${st.weather === 'rain' ? `<div style="font-size:12px; color:#0369a1; font-weight:700; margin-top:4px;">🌧️ Cuaca Hujan: order Laundry &amp; paket Kilat sedang ramai!</div>` : ''}
        <div style="font-size:12px; color:#0c4a6e; margin-top:4px;">
          🧺 Antrean <b>${laundry.customers.length}/${queueCapacity}</b> pelanggan &bull; Laba bersih hari ini <b>${formatRupiah(netProfitReport.netProfit)}</b> (setelah bahan, listrik, air${netProfitReport.wageCost > 0 ? ', & gaji' : ''})
        </div>
      </div>
      ${heldBanner}
      <div class="shop-section-title">👥 Pelanggan Laundry di Konter (${laundry.customers.length}/${queueCapacity} · Reguler &amp; ⚡ Kilat +45%)</div>
      ${customerRows}
      <div class="shop-section-title laundry-machines-header">
        <span>🫧 Mesin Cuci (3 Unit)</span>
        ${collectAllBtnHtml}
      </div>
      ${machineRows}
      <div class="btn-row" style="margin-top:12px; display:flex; gap:8px; flex-wrap:wrap;">
        ${
          withinStaffHours
            ? laundry.manuallyClosed
              ? `<button class="btn-success" id="btn-toggle-laundry-open">Buka Laundry Kembali (Sampai ${closeLabel})</button>`
              : `<button class="btn-danger" id="btn-toggle-laundry-open">Tutup Laundry &amp; Keluar Area</button>`
            : beforeOpen
              ? `<button class="btn-secondary" disabled>Belum Buka (Jam ${openLabel} — Jam Kerja Staf)</button>`
              : `<button class="btn-secondary" disabled>Sudah Tutup (Lewat ${closeLabel} — Staf Pulang)</button>`
        }
        <button class="btn-secondary" id="btn-switch-biz">Ganti Jenis Usaha (Warung / Laundry)</button>
      </div>
    `;

  host.setLaundryPanelOpen(true);
  host.openModal('Laundry Simulator — Kasir & Mesin Cuci', html);

  host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-l-cust]').forEach((btn) => {
    btn.addEventListener('click', () => {
      host.handleLaundryCustomerInteract(Number(btn.dataset.lCust), true);
    });
  });
  host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-l-mach]').forEach((btn) => {
    btn.addEventListener('click', () => {
      host.handleLaundryMachineInteract(Number(btn.dataset.lMach), true);
    });
  });
  document.getElementById('btn-laundry-collect-all')?.addEventListener('click', () => {
    const res = collectAllDoneLaundryMachines(st, laundry, {
      ensureRisk: () => host.ensureRisk(),
      logBankTx: (label, amount, category) => host.logBankTx(label, amount, category),
    });
    if (res.collectedCount === 0) {
      sfx.playAlert();
      host.toast('Belum ada mesin Laundry yang selesai.', 'warn');
      return;
    }
    if (res.totalEarned > 0) {
      sfx.playCash();
      host.toast(
        `🧺 ${res.collectedCount} mesin selesai diambil & diserahkan (${res.servedCount} pelanggan, ${res.totalClothes} pcs) · +${formatRupiah(res.totalEarned)}!`
      );
    } else {
      sfx.playPlace();
      host.toast(`🧺 ${res.collectedCount} mesin Laundry dikosongkan dan siap dipakai lagi!`);
    }
    host.syncAndSave();
    host.openLaundryPanelModal();
  });
  document.getElementById('btn-toggle-laundry-open')?.addEventListener('click', () => {
    const now = host.currentState().timeOfDay;
    if (!isWithinOpenHours(now, LAUNDRY_OPEN_HOUR, LAUNDRY_CLOSE_HOUR)) {
      host.toast(
        now < LAUNDRY_OPEN_HOUR
          ? `Laundry ikut jam kerja staf: baru buka jam ${openLabel}!`
          : `Sudah lewat jam ${closeLabel} — Laundry tutup & staf sudah pulang, besok buka lagi jam ${openLabel}!`,
        'warn'
      );
      return;
    }
    if (!laundry.manuallyClosed) {
      // Close Laundry & exit cleanly outside the Laundry door!
      host.closeLaundryAndExit();
    } else {
      // Re-open Laundry before 18:00!
      laundry.manuallyClosed = false;
      host.setLaundrySpawnTimer(2.5);
      sfx.playPlace();
      host.toast('Laundry dibuka kembali! Pelanggan segera berdatangan.');
      host.syncAndSave();
      host.openLaundryPanelModal();
    }
  });
  document.getElementById('btn-switch-biz')?.addEventListener('click', () => {
    host.setLaundryPanelOpen(false);
    host.openSideBusinessModal();
  });
}
