import { roomStyle, styleGuide } from '../../game/economy/roomStyle.ts';
// Modal "Status Kamar Kos": atur tarif sewa kos (−20%…+25%), tarif khusus per
// kamar, dan pasang stok furnitur ke kamar. Dipindah dari `main.ts` supaya modal
// punya modul sendiri; perilaku & urutan tombolnya tidak diubah.

import type { FurnitureType, GameState, RoomState } from '../../types.ts';
import { computeRoomRent, formatRp as formatRupiah, FURNITURE_CATALOG, getWallPaint, roomHasBed } from '../../data/data.ts';
import { roomLampNeedsRepair, repairRoomLamp } from '../../game/core/roomLampState.ts';
import { ALL_FURNITURE_TYPES } from '../../game/core/furniture.ts';
import {
  clampCustomRentDelta,
  computeBulkRoomMaintenanceSummary,
  computeEffectiveRoomRent,
  computeRoomClass,
  getRoomBlock,
  getFurnitureRepairCost,
  ROOM_LAMP_REPAIR_COST,
  performBulkRoomMaintenance,
} from '../../game/economy/roomRent.ts';
import { planBulkStockInstall } from '../../game/economy/roomBatchManager.ts';
import {
  computeRemainingCycleDue,
  getContractPeriodShort,
  getContractShortLabel,
} from '../../game/economy/rentContracts.ts';
import { getRoomChemistrySummary } from '../../game/tenant/neighborChemistry.ts';
import { applyManualCustomRentDelta, applyRoomUpgradeRentAdjustment } from '../../game/economy/rentUpgrade.ts';
import { getAccreditationRentCapBonus } from '../../game/core/accreditation.ts';
import { ECONOMY_CONFIG, getRatingTierInfo } from '../../data/economyConfig.ts';
import { sfx } from '../../audio/index.ts';
import { renderUiState } from '../uiStates.ts';

/** Aksi kamar yang bisa dipakai modal maupun aplikasi Kamar Kos di layar HP. */
export interface RoomsActionHost {
  currentState(): GameState;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  ensureRisk(): NonNullable<GameState['risk']>;
  adjustTenantSatisfaction(t: NonNullable<RoomState['tenant']>, delta: number): void;
  clampRating(delta: number): void;
  syncAndSave(): void;
  playRoomInstallFx?(roomIndex: number): void;
}

/** Bagian `JuraganKosGame` yang dipakai modal status kamar. */
export interface RoomsModalHost extends RoomsActionHost {
  elModalBody: HTMLElement;
  openModal(title: string, html: string): void;
  applyFurnitureLayout?(roomIndex: number, roomId: number, pos: RoomState['furniturePos']): void;
}

/** Filter daftar kamar di aplikasi Kamar Kos (HP Juragan). */
export type RoomStatusFilter = 'all' | 'occupied' | 'empty' | 'due';
export type RoomStatusCounts = Record<RoomStatusFilter, number>;

export interface RoomStatusFilterDef {
  id: RoomStatusFilter;
  label: string;
}

export const ROOM_STATUS_FILTERS: readonly RoomStatusFilterDef[] = [
  { id: 'all', label: 'Semua' },
  { id: 'occupied', label: 'Terisi' },
  { id: 'empty', label: 'Kosong' },
  { id: 'due', label: 'Jatuh Tempo' },
];

/** Pilihan filter terakhir diingat selama sesi, tanpa mengubah data save. */
let sessionRoomFilter: RoomStatusFilter = 'all';

export function getActiveRoomFilter(): RoomStatusFilter {
  return sessionRoomFilter;
}

export function setActiveRoomFilter(filter: RoomStatusFilter): void {
  sessionRoomFilter = filter;
}

export function isRoomStatusFilter(value: unknown): value is RoomStatusFilter {
  return value === 'all' || value === 'occupied' || value === 'empty' || value === 'due';
}

/** Apakah kamar masuk ke filter status yang sedang dipilih. */
export function roomMatchesStatusFilter(room: RoomState, filter: RoomStatusFilter): boolean {
  const tenant = room.tenant;
  if (filter === 'occupied') return Boolean(tenant);
  if (filter === 'empty') return !tenant;
  if (filter === 'due') return Boolean(tenant && (tenant.rentStatus === 'due' || tenant.rentStatus === 'late'));
  return true;
}

/** Jumlah kamar untuk tiap filter (angka kecil di chip). */
export function countRoomsByStatus(rooms: readonly RoomState[]): RoomStatusCounts {
  let occupied = 0;
  let due = 0;
  for (let i = 0; i < rooms.length; i++) {
    const tenant = rooms[i].tenant;
    if (!tenant) continue;
    occupied++;
    if (tenant.rentStatus === 'due' || tenant.rentStatus === 'late') due++;
  }
  return { all: rooms.length, occupied, empty: rooms.length - occupied, due };
}

/** Baris chip filter di atas daftar kamar; chip aktif disorot. */
export function renderRoomStatusFilterHtml(counts: RoomStatusCounts, active: RoomStatusFilter): string {
  const chips = ROOM_STATUS_FILTERS.map((f) => {
    const on = f.id === active;
    return `<button type="button" class="room-filter-chip${on ? ' active' : ''}" data-room-filter="${f.id}" aria-pressed="${on ? 'true' : 'false'}">${f.label}<span class="room-filter-count" aria-hidden="true">${counts[f.id]}</span></button>`;
  }).join('');
  return `<div class="room-filter-row" role="group" aria-label="Filter status kamar">${chips}</div>`;
}

/** Tentukan filter modal agar kamar yang dituju dari Peta Kos selalu terlihat. */
export function resolveRoomsModalFocusFilter(
  rooms: readonly RoomState[],
  currentFilter: RoomStatusFilter,
  focusRoomId?: number
): RoomStatusFilter {
  if (typeof focusRoomId !== 'number') return currentFilter;
  const target = rooms.find((r) => r.id === focusRoomId);
  if (!target) return currentFilter;
  return roomMatchesStatusFilter(target, currentFilter) ? currentFilter : 'all';
}

/** ID kartu kamar di modal Status Kamar Kos (target scroll dari Peta Kos). */
export function roomCardDomId(roomId: number): string {
  return `room-card-${roomId}`;
}

/** Isi daftar kamar (header tarif, stok, filter, kartu kamar) untuk modal atau layar HP. */
type RoomSummary = (room: RoomState, rent: number, partial: boolean) => string;

export function buildRoomsListHtml(
  st: GameState,
  risk: NonNullable<GameState['risk']>,
  focusRoomId?: number
): string {
  const { controls, filters, cards } = buildRoomSections(st, risk, focusRoomId);
  return controls + filters + cards;
}

/** Modal dan HP memakai perhitungan serta tombol yang sama, dengan urutan tampilan berbeda. */
export function buildRoomSections(
  st: GameState,
  risk: NonNullable<GameState['risk']>,
  focusRoomId?: number,
  summary?: RoomSummary
) {
  let html = '';
  const markupPct = Math.max(-20, Math.min(25, risk.rentMarkupPct ?? 0));
  const tierInfo = getRatingTierInfo(st.rating);
  const markupLabel = markupPct > 0 ? `+${markupPct}%` : `${markupPct}%`;
  const markupNote =
    markupPct < 0
      ? 'Harga diskon: kamar lebih cepat laku & kepuasan penghuni naik.'
      : markupPct === 0
      ? 'Tarif standar pasar: seimbang antara pemasukan & kepuasan.'
      : st.rating >= 4.5 && markupPct <= 15
      ? 'Kos Favorit (≥4,5★): naik hingga +15% aman tanpa penalti kepuasan!'
      : 'Tarif tinggi: pemasukan naik, tapi calon bisa menolak & kepuasan penghuni turun.';

  html += renderMarkupHeaderHtml(st, markupPct, markupLabel, markupNote);
  const bulkMaint = computeBulkRoomMaintenanceSummary(st);
  if (bulkMaint.totalItems > 0) {
    const detailParts: string[] = [];
    if (bulkMaint.brokenFurnitureCount > 0) detailParts.push(`${bulkMaint.brokenFurnitureCount} barang aus`);
    if (bulkMaint.brokenLampCount > 0) detailParts.push(`${bulkMaint.brokenLampCount} lampu mati`);
    const canAffordBulk = Boolean(st.testMode || st.money >= bulkMaint.totalCost);
    html += `
      <div class="card-row" style="flex-direction:column;align-items:stretch;background:#f0fdf4;border:1.5px solid #86efac;margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong style="color:#166534;">🔧 Aksi Massal Perawatan Kamar</strong>
          <span class="pill-tag ok">${detailParts.join(' · ')}</span>
        </div>
        <div style="font-size:12px;color:#15803d;margin:4px 0 8px;">Rawat &amp; servis semua barang aus/lampu mati di seluruh kamar sekaligus (+6% kepuasan tiap kamar).</div>
        <button type="button" class="btn-success" id="btn-rooms-bulk-maintain" ${canAffordBulk ? '' : 'disabled'}>
          🔧 Servis Semua Sekaligus (${bulkMaint.totalItems} item · −${formatRupiah(bulkMaint.totalCost)})
        </button>
      </div>
    `;
  }
  const { html: invHtml, invEntries } = renderInventoryStockHtml(st);
  html += invHtml;
  const filter = getActiveRoomFilter();
  const usedFilter = resolveRoomsModalFocusFilter(st.rooms, filter, focusRoomId);
  if (usedFilter !== filter) setActiveRoomFilter(usedFilter);
  const focusRoom = typeof focusRoomId === 'number' ? st.rooms.find((r) => r.id === focusRoomId) : undefined;
  const controls = html;
  const filters = renderRoomStatusFilterHtml(countRoomsByStatus(st.rooms), usedFilter);
  html = '';
  let shown = 0;
  st.rooms.forEach((r, rIdx) => {
    if (!roomMatchesStatusFilter(r, usedFilter)) return;
    shown++;
    html += renderRoomCardHtml(st, r, rIdx, tierInfo, markupPct, invEntries, focusRoom?.id === r.id, summary);
  });
  if (shown === 0) {
    html += renderUiState('empty', 'Belum ada kamar untuk filter ini.', {
      hint: 'Coba ganti filter status atau reset pencarian kamar.',
      extraClass: 'room-filter-empty',
    });
  }
  return { controls, filters, cards: html };
}

/** Modal status kamar: tarif sewa kos, tarif khusus kamar, dan pemasangan stok. */
export function openRoomsModal(host: RoomsModalHost, focusRoomId?: number): void {
  const st = host.currentState();
  const risk = host.ensureRisk();
  const markupPct = Math.max(-20, Math.min(25, risk.rentMarkupPct ?? 0));
  const html = buildRoomsListHtml(st, risk, focusRoomId);
  host.openModal(`Status Kamar Kos (${st.rooms.length} Kamar)`, html);

  bindMarkupButtons(host, markupPct);
  bindRoomDeltaButtons(host, st);
  bindInstallButtons(host, st);
  bindRoomMaintenanceButtons(host, st);
  bindRoomLayoutButtons(host);
  bindRoomStatusFilterButtons(host);

  const focusRoom = typeof focusRoomId === 'number' ? st.rooms.find((r) => r.id === focusRoomId) : undefined;
  if (focusRoom && typeof document !== 'undefined') {
    const target = document.getElementById(roomCardDomId(focusRoom.id));
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'center' });
    }
  }
}

function bindRoomStatusFilterButtons(host: RoomsModalHost): void {
  host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-room-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.roomFilter;
      if (!isRoomStatusFilter(next) || next === getActiveRoomFilter()) return;
      sfx.playClick();
      setActiveRoomFilter(next);
      openRoomsModal(host);
    });
  });
}

function renderMarkupHeaderHtml(st: GameState, markupPct: number, markupLabel: string, markupNote: string): string {
  return `
      <div class="card-row" style="flex-direction:column;align-items:stretch;background:#fffbeb;border:1.5px solid #fcd34d;margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <strong style="color:#92400e;">💰 Atur Tarif Sewa Kos</strong>
          <span class="pill-tag" style="background:${markupPct > 0 ? '#fee2e2;color:#b91c1c' : markupPct < 0 ? '#dcfce7;color:#15803d' : '#e2e8f0;color:#334155'};">${markupLabel}</span>
        </div>
        <div style="font-size:12px;color:#78350f;margin:4px 0 8px;">${markupNote}</div>
        <div class="btn-row" style="gap:6px;">
          <button class="btn-success" id="btn-rent-down" ${markupPct <= -20 ? 'disabled' : ''}>−5% Turunkan</button>
          <button class="btn-secondary" id="btn-rent-reset" ${markupPct === 0 ? 'disabled' : ''}>Reset 0%</button>
          <button class="btn-primary" id="btn-rent-up" ${markupPct >= 25 ? 'disabled' : ''}>+5% Naikkan</button>
        </div>
      </div>
    `;;
}

function renderInventoryStockHtml(st: GameState): { html: string; invEntries: FurnitureType[] } {
  let html = '';
  const invEntries = ALL_FURNITURE_TYPES.filter((k) => (st.inventory[k] ?? 0) > 0);

  if (invEntries.length > 0) {
    const invText = invEntries
      .map((k) => {
        const item = FURNITURE_CATALOG.find((c) => c.id === k)!;
        return `${item.name} (${st.inventory[k]})`;
      })
      .join(', ');
    html += `<div class="dialog-bubble"><strong>Stok Furnitur & Dekorasi Siap Pasang:</strong> ${invText}</div>`;
  }
  return { html, invEntries };
}

export function renderRoomCardHtml(
  st: GameState,
  r: RoomState,
  rIdx: number,
  tierInfo: ReturnType<typeof getRatingTierInfo>,
  markupPct: number,
  invEntries: FurnitureType[],
  focused = false,
  summary?: RoomSummary
): string {
    const roomBlock = getRoomBlock(r);
    const baseRent = computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme, roomBlock);
    const customDelta = clampCustomRentDelta(r.customRentDelta);
    const rent = computeEffectiveRoomRent(
      baseRent,
      tierInfo.rentMultiplier,
      markupPct,
      customDelta,
      roomBlock,
      getAccreditationRentCapBonus(st)
    );
    const deltaLabel =
      customDelta === 0
        ? 'Standar'
        : customDelta > 0
          ? `+${formatRupiah(customDelta)}`
          : `−${formatRupiah(Math.abs(customDelta))}`;
    const installedList = ALL_FURNITURE_TYPES.filter((f) => r.furniture[f]);
    const furnNames =
      installedList.length > 0
        ? installedList
            .map((f) => FURNITURE_CATALOG.find((c) => c.id === f)?.name.split(' ')[0])
            .join(', ')
        : 'Belum ada furnitur';

    const paint = getWallPaint(r.wallPaint);
    const floorTag = getRoomBlock(r) === 'B' ? 'Blok B VIP (+20%)' : r.floor === 2 ? 'Lt.2' : 'Lt.1';
    const roomClass = computeRoomClass(r);
    const classBadge = `<span class="pill-tag" style="background:${roomClass.badgeBg};color:${roomClass.badgeColor};" title="Segmen target: ${roomClass.segmentLabel}">Kelas ${roomClass.label}</span>`;
    const chem = r.tenant ? getRoomChemistrySummary(st.rooms, r.id) : null;
    const chemHtml =
      chem && chem.label
        ? `<div class="muted" style="font-size:11px;margin-top:2px;color:${chem.hasHarmony && !chem.hasClash ? '#15803d' : '#b45309'};">${chem.label}</div>`
        : '';
    const contractTag =
      r.tenant && r.tenant.contractType && r.tenant.contractType !== 'monthly'
        ? `<span class="pill-tag" style="background:#eff6ff;color:#1d4ed8;">${getContractShortLabel(r.tenant.contractType)}</span>`
        : '';
    const tenant = r.tenant;
    const cycleRent = tenant ? tenant.agreedRent || rent : rent;
    const partialPaid = Math.max(0, tenant?.partialRentPaid ?? 0);
    const remainingDue = computeRemainingCycleDue(cycleRent, partialPaid);
    const periodShort = getContractPeriodShort(tenant?.contractType);
    const rentLabel =
      partialPaid > 0
        ? `${formatRupiah(remainingDue)}/${periodShort} <span style="font-size:10px;color:#b45309;">(sisa dari ${formatRupiah(cycleRent)})</span>`
        : `${formatRupiah(cycleRent)}/${periodShort}`;

    const statusBadge = r.tenant
      ? r.tenant.rentStatus === 'late'
        ? `<span class="pill-tag bad">Nunggak! (${escHtml(r.tenant.name)})</span>`
        : r.tenant.rentStatus === 'due'
        ? `<span class="pill-tag">Siap Bayar (${escHtml(r.tenant.name)})</span>`
        : `<span class="pill-tag ok">Terisi: ${escHtml(r.tenant.name)}</span>`
      : roomHasBed(r)
      ? `<span class="pill-tag ok">Siap Disewa</span>`
      : `<span class="pill-tag bad">Butuh Kasur</span>`;

    const installBtns = ALL_FURNITURE_TYPES.filter((ft) => !r.furniture[ft])
      .map((ft) => {
        const item = FURNITURE_CATALOG.find((c) => c.id === ft)!;
        const stock = st.inventory[ft] ?? 0;
        const shortName = item.name.split(' ')[0];
        if (stock > 0) {
          return `<button class="btn-success" data-install-room="${rIdx}" data-install-type="${ft}">Pasang ${shortName} (${stock})</button>`;
        }
        return `<button type="button" class="btn-secondary" disabled style="opacity:0.6;cursor:not-allowed;font-size:11.5px;padding:6px 9px;" title="Beli langsung di Pasar RT 04 atau pesan Online di HP">${shortName} · Stok 0 · Beli di Pasar RT 04</button>`;
      })
      .join('');

    const brokenFurns = ALL_FURNITURE_TYPES.filter(
      (ft) => r.furniture[ft] && (r.furnitureCondition?.[ft] ?? 100) < ECONOMY_CONFIG.maintenance.brokenThreshold
    );
    const lampCost = ROOM_LAMP_REPAIR_COST;
    const maintBtns = [
      ...brokenFurns.map((ft) => {
        const cat = FURNITURE_CATALOG.find((c) => c.id === ft);
        const cond = Math.round(r.furnitureCondition?.[ft] ?? 20);
        const repairCost = getFurnitureRepairCost(ft);
        return `<button type="button" class="btn-secondary" data-repair-room="${rIdx}" data-repair-furn="${ft}" style="flex:0 1 auto;padding:6px 10px;font-size:12px;">🔧 Servis ${cat?.name ?? ft} (${cond}%) −${formatRupiah(repairCost)}</button>`;
      }),
      ...(roomLampNeedsRepair(r)
        ? [
            `<button type="button" class="btn-secondary" data-fix-lamp-room="${rIdx}" style="flex:0 1 auto;padding:6px 10px;font-size:12px;">💡 Ganti Lampu −${formatRupiah(lampCost)}</button>`,
          ]
        : []),
    ].join('');
    const hasAnyFurniture = ALL_FURNITURE_TYPES.some((ft) => r.furniture[ft]);
    const layoutBtn = hasAnyFurniture
      ? `<button type="button" class="btn-secondary" data-layout-room="${rIdx}" style="flex:0 1 auto;padding:6px 10px;font-size:12px;">Tata Furnitur</button>`
      : '';

    const attrs = `id="${roomCardDomId(r.id)}" data-room-card="${r.id}"`;
    const content = `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <h3>Kamar ${r.id} <span class="pill-tag">${floorTag}</span> ${classBadge} ${contractTag} ${statusBadge}</h3>
            <strong style="color:#15803d;">${rentLabel}</strong>
          </div>
          <details style="font-size:12px;color:#166534"><summary style="padding:8px 0">✦ ${roomStyle(r).label}</summary>
            Konsep yang cocok memberi +5 kepuasan saat pindah masuk.
            ${styleGuide.map(s => `<p><b>${s.title}</b> · ${s.guests}<br>${s.items}</p>`).join('')}
          </details>
          ${chemHtml}
          <p style="font-size:12.5px; color:#57534e; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <span class="paint-dot" style="background:${paint.cssHex}; width:12px; height:12px; display:inline-block;"></span>
            Cat: <b>${paint.name}</b> &bull; Segmen: <b>${roomClass.segmentLabel}</b> &bull; Isi: ${furnNames} ${r.lampBroken ? ' &bull; <b style="color:#dc2626;">Lampu Mati!</b>' : ''}
          </p>
          <div class="room-rent-adj-row">
            <span class="room-rent-adj-lbl">Tarif khusus: <b>${deltaLabel}</b></span>
            <div class="room-rent-adj-btns">
              <button type="button" class="room-adj-btn" data-room-delta="${rIdx}" data-delta="-25000" ${customDelta <= -100_000 ? 'disabled' : ''}>−25rb</button>
              <button type="button" class="room-adj-btn" data-room-delta="${rIdx}" data-delta="0" ${customDelta === 0 ? 'disabled' : ''}>Reset</button>
              <button type="button" class="room-adj-btn" data-room-delta="${rIdx}" data-delta="25000" ${customDelta >= 150_000 ? 'disabled' : ''}>+25rb</button>
            </div>
          </div>
          ${installBtns ? `<div class="btn-row">${installBtns}</div>` : ''}
          ${maintBtns ? `<div class="btn-row">${maintBtns}</div>` : ''}
          ${layoutBtn ? `<div class="btn-row">${layoutBtn}</div>` : ''}
      `;
    const cls = focused ? ' room-card-focus' : '';
    if (summary) {
      return `<details ${attrs} data-phone-section="room-${r.id}" class="slim-room${cls}" ${focused ? 'open' : ''}>
        <summary>${summary(r, partialPaid > 0 ? remainingDue : cycleRent, partialPaid > 0)}</summary>
        <div class="card-row">${content}</div>
      </details>`;
    }
    return `<div class="card-row${cls}" style="flex-direction:column; align-items:stretch;" ${attrs}>${content}</div>`;
}

/** Atur tarif sewa kos −20%…+25% (dipakai modal & aplikasi Kamar Kos di HP). */
export function setRoomsMarkupAction(host: RoomsActionHost, nextPct: number): void {
  const st = host.currentState();
  const risk = host.ensureRisk();
  const clamped = Math.max(-20, Math.min(25, nextPct));
  const diff = clamped - (risk.rentMarkupPct ?? 0);
  risk.rentMarkupPct = clamped;
  if (diff > 0 && !(st.rating >= 4.5 && clamped <= 15)) {
    st.rooms.forEach((rm) => {
      if (rm.tenant) host.adjustTenantSatisfaction(rm.tenant, -4);
    });
  } else if (diff < 0) {
    st.rooms.forEach((rm) => {
      if (rm.tenant) host.adjustTenantSatisfaction(rm.tenant, 3);
    });
  }
  sfx.playClick();
  host.toast(`Tarif sewa kos diatur ke ${clamped > 0 ? `+${clamped}%` : `${clamped}%`}.`);
  host.syncAndSave();
}

function bindMarkupButtons(host: RoomsModalHost, markupPct: number): void {
  const apply = (nextPct: number) => {
    setRoomsMarkupAction(host, nextPct);
    openRoomsModal(host);
  };
  document.getElementById('btn-rent-down')?.addEventListener('click', () => apply(markupPct - 5));
  document.getElementById('btn-rent-reset')?.addEventListener('click', () => apply(0));
  document.getElementById('btn-rent-up')?.addEventListener('click', () => apply(markupPct + 5));
}

/** Ubah tarif khusus satu kamar (step rupiah; 0 = reset ke standar). */
export function applyRoomRentDeltaAction(host: RoomsActionHost, rIdx: number, step: number): void {
  const st = host.currentState();
  const room = st.rooms[rIdx];
  if (!room) return;
  const prevDelta = room.customRentDelta ?? 0;
  const nextDelta = step === 0 ? 0 : Math.max(-100_000, Math.min(150_000, prevDelta + step));
  const adj = applyManualCustomRentDelta(st, rIdx, nextDelta);
  if (!adj.changed) return;
  sfx.playClick();
  host.toast(
    adj.nextDelta === 0
      ? `Tarif khusus Kamar ${room.id} dikembalikan ke standar.`
      : adj.nextDelta < prevDelta
        ? `Tarif Kamar ${room.id} diturunkan ke ${adj.nextDelta > 0 ? `+${formatRupiah(adj.nextDelta)}` : `−${formatRupiah(Math.abs(adj.nextDelta))}`}${room.tenant ? ` (kepuasan +${adj.satisfactionDelta}%)` : ''}.`
        : `Tarif Kamar ${room.id} diatur +${formatRupiah(adj.nextDelta)}${room.tenant ? ' (berlaku tagihan depan)' : ''}.`
  );
  host.syncAndSave();
}

function bindRoomDeltaButtons(host: RoomsModalHost, st: GameState): void {
  host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-room-delta]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rIdx = Number(btn.dataset.roomDelta);
      const step = Number(btn.dataset.delta);
      if (!st.rooms[rIdx]) return;
      applyRoomRentDeltaAction(host, rIdx, step);
      openRoomsModal(host);
    });
  });
}

/** Pasang satu stok furnitur ke kamar. */
export function installFurnitureStockAction(host: RoomsActionHost, rIdx: number, ft: FurnitureType): void {
  const st = host.currentState();
  const room = st.rooms[rIdx];
  if (room && (st.inventory[ft] ?? 0) > 0 && !room.furniture[ft]) {
    const before = roomStyle(room);
    st.inventory[ft] -= 1;
    room.furniture[ft] = true;
    const item = FURNITURE_CATALOG.find((c) => c.id === ft)!;
    host.clampRating(item.ratingBonus);
    sfx.playPlace();
    host.playRoomInstallFx?.(rIdx);
    const rentRes = applyRoomUpgradeRentAdjustment(st, rIdx, item.name, { furnitureId: ft });
    const after = roomStyle(room);
    const reaction = room.tenant?.preferredFurniture?.includes(ft) ? room.tenant.name + ' “Pas banget!” ' : '';
    const change = after.complete && (!before.complete || after.title !== before.title) ? after.title + ' ✓ · ' : '';
    host.toast(reaction + change + (rentRes.toastText ?? `${item.name} terpasang di Kamar ${room.id}!`));
    host.syncAndSave();
  }
}

function bindInstallButtons(host: RoomsModalHost, st: GameState): void {
  host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-install-room]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rIdx = Number(btn.dataset.installRoom);
      const ft = btn.dataset.installType as FurnitureType;
      if (!st.rooms[rIdx]) return;
      installFurnitureStockAction(host, rIdx, ft);
      openRoomsModal(host);
    });
  });
}

/** Servis furnitur kamar yang rusak (kembali 100%). */
export function repairRoomFurnitureAction(host: RoomsActionHost, rIdx: number, ft: FurnitureType): void {
  const st = host.currentState();
  const room = st.rooms[rIdx];
  if (!room || !room.furniture[ft] || (room.furnitureCondition?.[ft] ?? 100) >= ECONOMY_CONFIG.maintenance.brokenThreshold) return;
  const cat = FURNITURE_CATALOG.find((c) => c.id === ft);
  const repairCost = getFurnitureRepairCost(ft);
  if (!st.testMode && st.money < repairCost) {
    sfx.playAlert();
    host.toast(`Saldo belum cukup untuk servis (butuh ${formatRupiah(repairCost)}).`, 'warn');
    return;
  }
  if (!st.testMode) st.money -= repairCost;
  room.furnitureCondition = { ...(room.furnitureCondition ?? {}), [ft]: 100 };
  if (room.cheapRepairRiskUntilDay) delete room.cheapRepairRiskUntilDay[ft];
  if (room.tenant) host.adjustTenantSatisfaction(room.tenant, 6);
  sfx.playPlace();
  host.playRoomInstallFx?.(rIdx);
  host.toast(`${cat?.name ?? ft} di Kamar ${room.id} berhasil diservis (100%)!`);
  host.syncAndSave();
}

/** Ganti lampu kamar yang mati. */
export function fixRoomLampAction(host: RoomsActionHost, rIdx: number): void {
  const st = host.currentState();
  const room = st.rooms[rIdx];
  if (!room || !roomLampNeedsRepair(room)) return;
  const lampCost = ROOM_LAMP_REPAIR_COST;
  if (!st.testMode && st.money < lampCost) {
    sfx.playAlert();
    host.toast(`Saldo belum cukup ganti lampu (butuh ${formatRupiah(lampCost)}).`, 'warn');
    return;
  }
  if (!st.testMode) st.money -= lampCost;
  repairRoomLamp(st, room);
  if (room.tenant) host.adjustTenantSatisfaction(room.tenant, 6);
  sfx.playPlace();
  host.playRoomInstallFx?.(rIdx);
  host.toast(`Lampu Kamar ${room.id} sudah diganti & menyala normal!`);
  host.syncAndSave();
}

/** Aksi massal: servis seluruh barang aus & lampu mati di semua kamar sekaligus. */
export function bulkMaintainRoomsAction(host: RoomsActionHost): void {
  const st = host.currentState();
  const res = performBulkRoomMaintenance(st);
  if (!res.ok) {
    sfx.playAlert();
    host.toast(res.reason ?? 'Gagal melakukan servis massal.', 'warn');
    return;
  }
  sfx.playPlace();
  host.toast(
    `🔧 Servis massal beres! ${res.repairedFurniture} barang & ${res.fixedLamps} lampu di ${res.affectedRooms} kamar kembali 100% (−${formatRupiah(res.totalCost)}).`
  );
  host.syncAndSave();
}

/** D-35: pasang semua stok furnitur ke kamar yang belum memilikinya sekaligus (hemat klik). */
export function bulkInstallRoomStockAction(host: RoomsActionHost): void {
  const st = host.currentState();
  const plan = planBulkStockInstall(st);
  if (plan.totalItems === 0) {
    sfx.playAlert();
    host.toast('Tidak ada stok furnitur yang bisa dipasang sekarang.', 'warn');
    return;
  }
  let installed = 0;
  for (const step of plan.steps) {
    const room = st.rooms[step.roomIndex];
    if (!room || room.furniture[step.furnitureId] || (st.inventory[step.furnitureId] ?? 0) <= 0) continue;
    st.inventory[step.furnitureId] -= 1;
    room.furniture[step.furnitureId] = true;
    installed += 1;
    const item = FURNITURE_CATALOG.find((c) => c.id === step.furnitureId);
    if (item) host.clampRating(item.ratingBonus);
    applyRoomUpgradeRentAdjustment(st, step.roomIndex, step.name, { furnitureId: step.furnitureId });
  }
  if (installed === 0) {
    sfx.playAlert();
    host.toast('Stok furnitur habis sebelum sempat dipasang.', 'warn');
    return;
  }
  sfx.playPlace();
  for (let i = 0; i < Math.min(6, plan.steps.length); i++) {
    host.playRoomInstallFx?.(plan.steps[i].roomIndex);
  }
  host.toast(`🛠️ ${installed} stok furnitur terpasang ke ${plan.roomsTouched} kamar sekaligus!`);
  host.syncAndSave();
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function bindRoomLayoutButtons(host: RoomsModalHost): void {
  host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-layout-room]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rIdx = Number(btn.dataset.layoutRoom);
      if (!Number.isFinite(rIdx)) return;
      openFurnitureLayoutModal(host, rIdx);
    });
  });
}

function layoutFurnitureList(room: RoomState): FurnitureType[] {
  return ALL_FURNITURE_TYPES.filter((ft) => room.furniture[ft]
    && !(ft === 'kasur' && room.furniture.kasur_mewah)
    && !(ft === 'meja' && room.furniture.meja_bagus));
}

export function openFurnitureLayoutModal(host: RoomsModalHost, roomIndex: number): void {
  const st = host.currentState();
  const room = st.rooms[roomIndex];
  if (!room) return;
  const installed = layoutFurnitureList(room);
  if (installed.length === 0) {
    host.toast('Belum ada furnitur di kamar ini.', 'warn');
    return;
  }
  renderLayoutEditor(host, roomIndex, installed[0]);
}

function renderLayoutEditor(host: RoomsModalHost, roomIndex: number, selected: FurnitureType): void {
  const st = host.currentState();
  const room = st.rooms[roomIndex];
  if (!room) return;
  const installed = layoutFurnitureList(room);
  const sel = installed.includes(selected) ? selected : installed[0];
  if (!sel) { openRoomsModal(host, room.id); return; }
  const pos = room.furniturePos?.[sel] ?? { dx: 0, dz: 0, ry: 0 };
  const options = installed.map((ft) => {
    const name = FURNITURE_CATALOG.find((c) => c.id === ft)?.name ?? ft;
    return `<option value="${ft}" ${ft === sel ? 'selected' : ''}>${escHtml(name)}</option>`;
  }).join('');
  const name = FURNITURE_CATALOG.find((c) => c.id === sel)?.name ?? sel;
  host.openModal(`Tata Furnitur - Kamar ${room.id}`, `
    <div class="dialog-bubble"><strong>Mode Tata Furnitur</strong><br/>Geser / putar furnitur. Posisi tersimpan otomatis.</div>
    <div style="margin:10px 0;">
      <label style="font-size:12px;color:#57534e;">Pilih furnitur</label>
      <select id="layout-furn-select" style="width:100%;margin-top:4px;">${options}</select>
    </div>
    <div class="dialog-bubble" style="font-size:12px;">
      <b>${escHtml(name)}</b><br/>
      Geser X: <b>${pos.dx.toFixed(2)}</b> &nbsp; Geser Z: <b>${pos.dz.toFixed(2)}</b> &nbsp; Putar: <b>${Math.round((pos.ry * 180) / Math.PI)} deg</b>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,52px);gap:6px;justify-content:center;margin:12px 0;">
      <div></div><button type="button" class="btn-secondary" data-layout-move="up">Up</button><div></div>
      <button type="button" class="btn-secondary" data-layout-move="left">Left</button>
      <button type="button" class="btn-secondary" data-layout-move="down">Down</button>
      <button type="button" class="btn-secondary" data-layout-move="right">Right</button>
    </div>
    <div class="btn-row" style="justify-content:center;">
      <button type="button" class="btn-secondary" data-layout-rot="-1">Putar Kiri</button>
      <button type="button" class="btn-secondary" data-layout-rot="1">Putar Kanan</button>
      <button type="button" class="btn-secondary" data-layout-reset="1">Reset</button>
    </div>
    <div class="btn-row" style="justify-content:center;margin-top:10px;">
      <button type="button" class="btn-success" id="btn-layout-back">Selesai</button>
    </div>
  `);

  const apply = (mut: (p: { dx: number; dz: number; ry: number }) => { dx: number; dz: number; ry: number }) => {
    const cur = room.furniturePos?.[sel] ?? { dx: 0, dz: 0, ry: 0 };
    const next = mut({ ...cur });
    next.dx = Math.max(-2.5, Math.min(2.5, Math.round(next.dx * 100) / 100));
    next.dz = Math.max(-3.5, Math.min(3.5, Math.round(next.dz * 100) / 100));
    next.ry = Math.max(-Math.PI, Math.min(Math.PI, Math.round(next.ry * 1000) / 1000));
    if (!room.furniturePos) room.furniturePos = {};
    room.furniturePos[sel] = next;
    host.applyFurnitureLayout?.(roomIndex, room.id, room.furniturePos);
    host.syncAndSave();
    renderLayoutEditor(host, roomIndex, sel);
  };

  host.elModalBody.querySelector<HTMLSelectElement>('#layout-furn-select')?.addEventListener('change', (e) => {
    const v = (e.target as HTMLSelectElement).value as FurnitureType;
    renderLayoutEditor(host, roomIndex, v);
  });
  host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-layout-move]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dir = btn.dataset.layoutMove;
      const step = 0.1;
      apply((p) => {
        if (dir === 'left') p.dx -= step;
        if (dir === 'right') p.dx += step;
        if (dir === 'up') p.dz -= step;
        if (dir === 'down') p.dz += step;
        return p;
      });
    });
  });
  host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-layout-rot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dir = Number(btn.dataset.layoutRot);
      const step = Math.PI / 12;
      apply((p) => { p.ry += dir * step; return p; });
    });
  });
  host.elModalBody.querySelector<HTMLButtonElement>('[data-layout-reset]')?.addEventListener('click', () => {
    if (!room.furniturePos) room.furniturePos = {};
    delete room.furniturePos[sel];
    if (Object.keys(room.furniturePos).length === 0) delete room.furniturePos;
    host.applyFurnitureLayout?.(roomIndex, room.id, room.furniturePos);
    host.syncAndSave();
    renderLayoutEditor(host, roomIndex, sel);
  });
  host.elModalBody.querySelector<HTMLButtonElement>('#btn-layout-back')?.addEventListener('click', () => {
    openRoomsModal(host, room.id);
  });
}

function bindRoomMaintenanceButtons(host: RoomsModalHost, st: GameState): void {
  document.getElementById('btn-rooms-bulk-maintain')?.addEventListener('click', () => {
    bulkMaintainRoomsAction(host);
    openRoomsModal(host);
  });
  host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-repair-room]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rIdx = Number(btn.dataset.repairRoom);
      const ft = btn.dataset.repairFurn as FurnitureType;
      if (!st.rooms[rIdx]) return;
      repairRoomFurnitureAction(host, rIdx, ft);
      openRoomsModal(host);
    });
  });
  host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-fix-lamp-room]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rIdx = Number(btn.dataset.fixLampRoom);
      if (!st.rooms[rIdx]) return;
      fixRoomLampAction(host, rIdx);
      openRoomsModal(host);
    });
  });
}

