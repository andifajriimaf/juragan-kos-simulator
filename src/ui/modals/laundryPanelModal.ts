import { escapeHtml } from '../html.ts';
import { machineStatus } from '../laundryStatus.ts';
import { getLaundryStepGuide } from './laundryMinigames.ts';
import { needsService, repairPrice, serviceMachine, riniStatus, syncLaundrySchedule, recordLaundryDelivery } from '../../game/economy/laundryOperations.ts';
// Modal "Laundry Simulator": panel konter Laundry Kiloan — daftar pelanggan
// (terima pakaian kotor / kasir cucian bersih), 3 mesin cuci bertingkat
// (bawah cuci, atas pengering), status papan Laundry, dan ganti usaha.

import type { DebtAndRiskState, GameState } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { isRiniOnDuty } from '../../game/core/laundryShop.ts';
import {
  LAUNDRY_KILAT_ONTIME_TIP,
  applyTenantLaundryReward,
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

      recordLaundryDelivery(laundry, cust, opts?.ensureRisk?.() ?? st.risk, st.testMode);
      st.money += totalDue;
      st.totalEarned += totalDue;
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
  logBankTx(label: string, amount: number, category: 'usaha' | 'perbaikan'): void;
  isLaundryOpen(): boolean;
  elModalBody: HTMLElement;
  openModal(title: string, html: string): void;
  closeModal(): void;
  /** Perbarui panel Laundry. */
  openLaundryPanelModal(): void;
  /** Tandai panel Laundry terbuka / tertutup. */
  setLaundryPanelOpen(open: boolean): void;
  /** Ganti ke modal pilih usaha (Warung Tenda / Laundry). */
  openSideBusinessModal(): void;
  /** Layani pelanggan Laundry (terima pakaian / kasir) dari panel. */
  handleLaundryCustomerInteract(slotIdx: number, fromPanel: boolean): void;
  /** Pakai mesin cuci / pengering dari panel. */
  handleLaundryMachineInteract(machineIdx: number, fromPanel: boolean): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
}

type LaundryTab = 'customers' | 'machines' | 'manage';
type Shop = NonNullable<GameState['laundry']>;

function renderCustomers(st: GameState, laundry: Shop, isOpen: boolean): string {
  const held = laundry.held;
  return laundry.customers.length === 0
      ? `<div style="font-size:13px; color:#64748b; padding:6px 0;">
             ${isOpen ? 'Menunggu pelanggan laundry datang...' : 'Laundry tutup. Ketuk papan di samping pintu untuk buka.'}
           </div>`
      : laundry.customers
          .map(c => {
            const serviceTier = c.serviceTier ?? 'reguler';
            const pricePerItem = laundryPricePerItem(Boolean(st.upgrades.laundry_mewah), serviceTier);
            const pay = c.clothesCount * pricePerItem;
            const canHandBack = Boolean(held && held.clean && held.customerId === c.id);
            const methodTag = c.paymentMethod === 'qris' ? '📱 QRIS' : '💵 Tunai';
            const tierBadge =
              serviceTier === 'kilat'
                ? `<span class="pill-tag" style="background:#fef3c7;color:#92400e;">⚡ Kilat${typeof c.deadlineSeconds === 'number' ? ` · ${Math.ceil(c.deadlineSeconds)} dtk` : ''}</span>`
                : `<span class="pill-tag">Reguler</span>`;
            const tenantBadge =
              typeof c.tenantRoomId === 'number'
                ? `<span class="pill-tag ok">🏠 Penghuni K.${c.tenantRoomId}</span>`
                : '';
            let btnHtml = '';
            if (c.status === 'waiting_dropoff') {
              btnHtml = `<button class="btn-primary" data-l-cust="${escapeHtml(c.id)}" ${held || !isOpen ? 'disabled' : ''}>Terima (${c.clothesCount} pcs)</button>`;
            } else if (canHandBack) {
              btnHtml = `<button class="btn-success" data-l-cust="${escapeHtml(c.id)}">Kasir ${methodTag}</button>`;
            } else {
              btnHtml = `<button class="btn-secondary" disabled>Menunggu Cucian</button>`;
            }
            return `
                <div class="card-row">
                  <div class="card-info">
                    <h3>${escapeHtml(c.name)} ${tenantBadge} ${tierBadge} <span class="pill-tag">${c.clothesCount} Pakaian</span> <span class="pill-tag ${c.paymentMethod === 'qris' ? 'ok' : ''}">${methodTag}</span></h3>
                    <div class="card-meta">Tarif: ${formatRupiah(pay)} (${c.clothesCount} × ${formatRupiah(pricePerItem)})${serviceTier === 'kilat' ? (c.deadlineSeconds ? ' · Tip tepat waktu +Rp 5.000' : ' · Waktu habis') : ''}${typeof c.tenantRoomId === 'number' ? ' · +Kepuasan penghuni' : ''}</div>
                  </div>
                  <div class="card-actions">${btnHtml}</div>
                </div>
              `;
          })
          .join('');
}

function renderMachines(st: GameState, l: Shop): string {
  const done = countDoneLaundryMachines(l);
  const models = l.machines.map((m, i) => {
    const blocked = needsService(m) && (m.status === 'idle' || m.status === 'prep_wash');
    const label = blocked ? 'Buka Kelola' : {
      idle: 'Masukkan', prep_wash: 'Isi sabun', washing: '', washed: 'Keringkan', drying: '', done: 'Ambil',
    }[m.status];
    const busy = !blocked && ((m.status === 'idle' && (!l.held || l.held.clean)) || (m.status === 'done' && l.held));
    return `<div class="card-row"><div class="card-info"><h3>Mesin ${i+1} · kondisi ${Math.round(m.condition ?? 100)}%</h3>
      ${escapeHtml(m.customerName)} ${m.clothesCount ? '· ' + m.clothesCount + ' pakaian' : ''}
      <div class="card-meta">${machineStatus(st, m)}</div></div>
      ${label ? `<button ${blocked ? 'data-tab="manage"' : `data-l-mach="${i}"`} ${busy ? 'disabled' : ''}>${label}</button>` : ''}</div>`;
  });
  return (done ? `<button id="btn-laundry-collect-all">Ambil semua selesai (${done})</button>` : '') + models.join('');
}

function renderManagement(st: GameState, l: Shop): string {
  const profit = computeLaundryNetProfit(st);
  const machines = l.machines.map((m, i) => {
    const cost = repairPrice(m, st.testMode);
    const busy = m.status !== 'idle' && m.status !== 'prep_wash';
    return `<div class="card-row"><div>Mesin ${i + 1} · ${Math.round(m.condition ?? 100)}%
      ${needsService(m) ? '<b>Perlu servis</b>' : ''}</div>
      ${busy ? 'Selesaikan cucian dulu' : (m.condition ?? 100) >= 100 ? 'Prima' :
        `<button data-service="${i}" data-price="${cost}">Servis · ${formatRupiah(cost)}</button>`}</div>`;
  });
  return `<div class="card-row"><div><b>Sif Rini · 08.00–18.00</b>
    <p>${st.laundryStaffHired ? 'Papan tetap bisa dipakai sampai pergantian sif.' : 'Rekrut Mbak Rini untuk jadwal otomatis.'}</p></div>
    <button data-schedule aria-pressed="${!!l.autoSchedule}" ${st.laundryStaffHired ? '' : 'disabled'}>
      ${l.autoSchedule ? 'Otomatis aktif' : 'Aktifkan otomatis'}</button></div>
    <p>Saldo ${formatRupiah(st.money)} · Servis mengembalikan kondisi ke 100%.</p>${machines.join('')}
    <div class="laundry-report"><b>Hari ini · ${l.todayCustomersServed} pelanggan · ${l.todayClothesWashed} pakaian · ${l.todayLate ?? 0} Kilat terlambat</b>
      <p>Omzet ${formatRupiah(l.todayRevenue)} · Biaya ${formatRupiah(profit.totalCost)} · Bersih ${formatRupiah(profit.netProfit)}</p>
      <p>Total omzet ${formatRupiah(l.totalRevenue)} · Rincian di HP → Usaha Saya</p></div>
    <button id="btn-switch-biz">Kelola jenis usaha</button>`;
}

// Pembaruan berkala tidak membuka ulang modal atau memindahkan fokus ke tombol tutup.
const refreshers = new WeakMap<HTMLElement, () => void>();
export function refreshLaundryPanel(body: HTMLElement): void {
  const root = body.querySelector<HTMLElement>('.laundry-desk');
  if (root && !root.querySelector('button:active')) refreshers.get(root)?.();
}

export function openLaundryPanelModal(host: LaundryPanelModalHost, initial?: LaundryTab): void {
  const st = host.currentState();
  const l = host.ensureLaundry();
  const body = host.elModalBody;
  let tab: LaundryTab = initial ?? (l.held && !l.held.clean && l.held.stainCleaned !== false ? 'machines' : 'customers');
  host.setLaundryPanelOpen(true);
  host.openModal('Laundry', `<section class="laundry-desk">
    <nav aria-label="Laundry"><button data-tab="customers">Pelanggan</button>
      <button data-tab="machines">Mesin</button><button data-tab="manage">Kelola</button></nav>
    <div class="laundry-info"></div><div class="laundry-list"></div></section>`);
  const root = body.querySelector<HTMLElement>('.laundry-desk');
  const info = root?.querySelector<HTMLElement>('.laundry-info');
  const list = root?.querySelector<HTMLElement>('.laundry-list');
  if (!root || !info || !list) return;
  let lastInfo = '';
  let lastList = '';
  function render(): void {
    if (!info || !list) return;
    const clock = Math.floor(st.timeOfDay * 60);
    const time = `${Math.floor(clock / 60)}.${String(clock % 60).padStart(2, '0')}`;
    const status = `<b>${host.isLaundryOpen() ? 'Buka' : 'Tutup'} · ${time}</b> · ${l.customers.length}/${getLaundryQueueCapacity(st)} pelanggan
      · Deterjen ${st.risk?.laundrySupplies ?? 0} · Mbak Rini (${escapeHtml(riniStatus(st))})
      ${st.weather === 'rain' ? ' · Hujan, order lebih ramai' : ''}
      ${l.held ? `<p>${escapeHtml(getLaundryStepGuide(l))}</p>` : ''}`;
    if (lastInfo !== status) info.innerHTML = lastInfo = status;
    const html = tab === 'customers' ? renderCustomers(st, l, host.isLaundryOpen())
      : tab === 'machines' ? renderMachines(st, l) : renderManagement(st, l);
    if (lastList === html) return;
    const top = body.scrollTop;
    list.innerHTML = lastList = html;
    body.scrollTop = top;
  }
  function select(next: LaundryTab): void {
    tab = next;
    for (const button of body.querySelectorAll<HTMLButtonElement>('.laundry-desk nav button')) {
      button.setAttribute('aria-pressed', String(button.dataset.tab === tab));
    }
    body.scrollTop = 0;
    render();
  }
  refreshers.set(root, render);
  select(tab);
  root.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('button') : null;
    if (!button || button.disabled || !root.contains(button)) return;
    const { tab: next, lCust, lMach, service, price } = button.dataset;
    if (next === 'customers' || next === 'machines' || next === 'manage') {
      select(next);
      return;
    }
    if (lCust !== undefined) {
      const idx = l.customers.findIndex(c => c.id === lCust);
      if (idx >= 0) host.handleLaundryCustomerInteract(idx, true);
      return;
    }
    if (lMach !== undefined) {
      host.handleLaundryMachineInteract(Number(lMach), true);
      return;
    }
    if (button.id === 'btn-switch-biz') {
      host.setLaundryPanelOpen(false);
      host.openSideBusinessModal();
      return;
    }
    if (button.hasAttribute('data-schedule') && st.laundryStaffHired) {
      l.autoSchedule = !l.autoSchedule;
      l.lastShift = undefined;
      syncLaundrySchedule(l, isRiniOnDuty(st));
      host.toast(l.autoSchedule ? 'Laundry mengikuti sif Mbak Rini.' : 'Buka dan tutup lewat papan Laundry.');
    } else if (service !== undefined) {
      const cost = Number(price);
      const idx = Number(service);
      if (!serviceMachine(st, idx, cost)) {
        host.toast(st.money < cost ? 'Saldo belum cukup untuk servis.' : 'Periksa lagi kondisi mesin.', 'warn');
        return;
      }
      if (cost) host.logBankTx(`Servis mesin Laundry ${idx + 1}`, -cost, 'perbaikan');
      host.toast(`Mesin ${idx + 1} siap dipakai lagi.`);
    } else if (button.id === 'btn-laundry-collect-all') {
      const res = collectAllDoneLaundryMachines(st, l, {
        ensureRisk: () => host.ensureRisk(),
        logBankTx: (label, amount, category) => host.logBankTx(label, amount, category),
      });
      if (!res.collectedCount) return;
      sfx.playCash();
      host.toast(`Laundry · ${res.servedCount} pelanggan · +${formatRupiah(res.totalEarned)}`);
    } else return;
    host.syncAndSave();
    render();
  });
}
