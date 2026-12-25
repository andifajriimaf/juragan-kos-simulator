// Layar Tagihan & Sewa di HP Juragan (tab "billing").
// Dipindah dari `JuraganPhoneUI.renderBilling` supaya tiap aplikasi HP punya modul
// sendiri (SRP). Isi & perilakunya tidak diubah, hanya pindah file.

import type { GameState } from '../../types.ts';
import { computeRoomRent, formatRp } from '../../data/data.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import {
  computeRemainingCycleDue,
  getContractPeriodLabel,
  getContractPeriodShort,
  normalizeRentTo10Day,
} from '../../game/economy/rentContracts.ts';
import { getEligibleRentReminderIndices } from '../../game/core/quickActions.ts';
import { escapeHtml } from '../html.ts';
import { renderUiState } from '../uiStates.ts';

export type BillingBlockFilter = 'A' | 'B' | 'all';

/** Indeks kamar yang eligible menerima pengingat/tagihan sewa saat ini. */
export function getEligibleBillingReminderIndices(st: GameState): number[] {
  // Logika tunggal ada di modul murni `quickActions` (dipakai juga oleh Aksi Cepat D-36).
  return getEligibleRentReminderIndices(st);
}

function getRoomBlock(room: GameState['rooms'][number]): 'A' | 'B' {
  return room.block === 'B' || room.id >= 300 ? 'B' : 'A';
}

function getRoomFloor(room: GameState['rooms'][number]): number {
  if (typeof room.floor === 'number') return room.floor;
  return (room.id >= 200 && room.id < 300) || room.id >= 400 ? 2 : 1;
}

/** HTML layar Tagihan: ringkasan potensi sewa + filter per blok + grup lantai agar tidak perlu scroll jauh. */
export function renderBillingTab(st: GameState, selectedBlock?: BillingBlockFilter): string {
  const occupied = st.rooms.filter((r) => r.tenant);
  // Ringkasan potensi selalu dinormalkan ke ekuivalen 10 hari agar kontrak mingguan/3 bulan
  // bisa dibandingkan adil (mingguan 5 hari, standar 10 hari, 3 bulan 30 hari).
  const totalMonthly = occupied.reduce((acc, r) => {
    const rent =
      r.tenant!.agreedRent ||
      computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme, getRoomBlock(r));
    return acc + normalizeRentTo10Day(rent, r.tenant!.contractType);
  }, 0);
  const lateCount = occupied.filter((r) => r.tenant!.rentStatus === 'late').length;
  const dueCount = occupied.filter((r) => r.tenant!.rentStatus === 'due').length;
  const paidCount = occupied.length - lateCount - dueCount;

  const hasBlockB = st.rooms.some((r) => getRoomBlock(r) === 'B');
  const activeBlock: BillingBlockFilter = !hasBlockB ? 'A' : (selectedBlock ?? 'A');

  const blockAOcc = occupied.filter((r) => getRoomBlock(r) === 'A');
  const blockBOcc = occupied.filter((r) => getRoomBlock(r) === 'B');
  const blockAAlert = blockAOcc.some((r) => r.tenant!.rentStatus === 'late' || r.tenant!.rentStatus === 'due');
  const blockBAlert = blockBOcc.some((r) => r.tenant!.rentStatus === 'late' || r.tenant!.rentStatus === 'due');

  const visibleOccupied =
    activeBlock === 'all' ? occupied : activeBlock === 'B' ? blockBOcc : blockAOcc;

  const renderCard = (r: GameState['rooms'][number]): string => {
    const t = r.tenant!;
    const roomIdx = st.rooms.indexOf(r);
    const rent =
      t.agreedRent ||
      computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme, getRoomBlock(r));
    const partialPaid = Math.max(0, t.partialRentPaid ?? 0);
    const remainingDue = computeRemainingCycleDue(rent, partialPaid);
    const periodShort = getContractPeriodShort(t.contractType);
    const contractNote =
      t.contractType && t.contractType !== 'monthly'
        ? ` · ${getContractPeriodLabel(t.contractType)}`
        : '';
    const partialNote =
      partialPaid > 0 ? ` · sisa ${formatRp(remainingDue)} dari ${formatRp(rent)}` : '';
    const itemCount = Object.values(r.furniture).filter(Boolean).length;
    const billDay = t.nextBillDay ?? st.day;
    const remain = Math.max(0, billDay - st.day);
    const lateLimit = ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays;
    const lateDays = Math.min(Math.max(1, t.missedPayments ?? 1), lateLimit);
    const statusBadge =
      t.rentStatus === 'late'
        ? `<span class="bill-badge late">Nunggak ${lateDays}/${lateLimit} hr</span>`
        : t.rentStatus === 'due'
          ? `<span class="bill-badge due">Jatuh Tempo</span>`
          : `<span class="bill-badge paid">Lunas · ${remain} hr</span>`;
    const reminderSent = t.rentStatus === 'paid' && t.lastScheduleReminderBillDay === billDay;
    const reminderTooEarly = t.rentStatus === 'paid' && remain > 2;
    const reminderDisabled = reminderSent || reminderTooEarly;
    const btnCls =
      t.rentStatus === 'late'
        ? 'bill-remind-btn urgent'
        : t.rentStatus === 'due'
          ? 'bill-remind-btn warn'
          : reminderDisabled
            ? 'bill-remind-btn sent'
            : 'bill-remind-btn';
    const promiseNote =
      t.rentStatus === 'late' && typeof t.politePayDay === 'number'
        ? ` · janji H.${t.politePayDay}`
        : '';
    const nextRentNote = t.moveOutOnCycleEnd
      ? ` · pamit siklus`
      : t.rentNegotiation?.status === 'pending'
        ? ` · nego WA`
        : typeof t.pendingRent === 'number' && t.pendingRent > rent
          ? ` · naik ${formatRp(t.pendingRent)}`
          : '';
    return `
        <div class="bill-card ${t.rentStatus}">
          <div class="bill-card-top">
            <div class="bill-room-col">
              <div class="bill-room">Kamar ${r.id} · ${escapeHtml(t.name)}</div>
              <div class="bill-meta">${formatRp(rent)}/${periodShort} · ${itemCount} barang${contractNote}${partialNote}${promiseNote}${nextRentNote}</div>
            </div>
            ${statusBadge}
          </div>
          <button class="${btnCls}" data-remind="${roomIdx}"${reminderDisabled ? ' disabled' : ''}>
            ${
              t.rentStatus === 'late'
                ? '🔔 Tagih Tunggakan'
                : t.rentStatus === 'due'
                  ? '💳 Tagih Sewa'
                  : reminderSent
                    ? '✓ Terkirim'
                    : reminderTooEarly
                      ? '📅 Pengingat H-2'
                      : '📅 Kirim Pengingat'
            }
          </button>
        </div>
      `;
  };

  // Kelompokkan kartu berdasarkan Blok & Lantai supaya rapi dan mudah dipindai
  const groupedSections: string[] = [];
  const groupKeys: { block: 'A' | 'B'; floor: number; rooms: GameState['rooms'] }[] = [];
  for (const r of visibleOccupied) {
    const blk = getRoomBlock(r);
    const fl = getRoomFloor(r);
    let grp = groupKeys.find((g) => g.block === blk && g.floor === fl);
    if (!grp) {
      grp = { block: blk, floor: fl, rooms: [] };
      groupKeys.push(grp);
    }
    grp.rooms.push(r);
  }
  groupKeys.sort((a, b) => (a.block === b.block ? a.floor - b.floor : a.block.localeCompare(b.block)));
  for (const grp of groupKeys) {
    groupedSections.push(`
      <div class="bill-group-head">
        <span>Blok ${grp.block} · Lantai ${grp.floor}</span>
        <span class="bill-group-count">${grp.rooms.length} kamar</span>
      </div>
      ${grp.rooms.map(renderCard).join('')}
    `);
  }
  const rowsHtml = groupedSections.join('');

  const blockTabsHtml = hasBlockB
    ? `
      <div class="bill-block-tabs" role="tablist" aria-label="Filter Blok Tagihan">
        <button type="button" class="bill-block-tab ${activeBlock === 'A' ? 'active' : ''}" data-bill-block="A">
          Blok A <span>(${blockAOcc.length})</span>${blockAAlert ? '<i class="bill-tab-dot"></i>' : ''}
        </button>
        <button type="button" class="bill-block-tab ${activeBlock === 'B' ? 'active' : ''}" data-bill-block="B">
          Blok B <span>(${blockBOcc.length})</span>${blockBAlert ? '<i class="bill-tab-dot"></i>' : ''}
        </button>
        <button type="button" class="bill-block-tab ${activeBlock === 'all' ? 'active' : ''}" data-bill-block="all">
          Semua <span>(${occupied.length})</span>
        </button>
      </div>
    `
    : '';

  const emptyMsg =
    occupied.length === 0
      ? 'Belum ada anak kos yang menempati kamar.'
      : `Belum ada penghuni di Blok ${activeBlock}.`;

  const eligibleIndices = getEligibleBillingReminderIndices(st);
  const remindAllHtml =
    eligibleIndices.length > 0
      ? `<div class="bill-remind-all-row">
          <button type="button" id="btn-bill-remind-all" class="bill-remind-all-btn" title="Kirim pengingat sewa ke semua kamar yang memenuhi syarat">📨 Ingatkan Semua (${eligibleIndices.length})</button>
        </div>`
      : '';

  return `
      <div class="phone-app-header bill-header">
        <div class="phone-header-copy">
          <div class="wa-chat-name">Tagihan</div>
          <div class="wa-chat-sub">${occupied.length} kamar terisi</div>
        </div>
      </div>
      <div class="phone-scroll-body bill-body">
        <div class="bill-summary-card">
          <div class="bill-summary-top">
            <span class="bill-summary-lbl">Potensi sewa 10 hari</span>
            <b class="bill-summary-val">${formatRp(totalMonthly)}</b>
          </div>
          <div class="bill-hero-pills">
            <span class="bill-hero-pill paid">✓ ${paidCount} Lunas</span>
            ${dueCount > 0 ? `<span class="bill-hero-pill due">⏳ ${dueCount} Jatuh Tempo</span>` : ''}
            ${lateCount > 0 ? `<span class="bill-hero-pill late">⚠ ${lateCount} Nunggak</span>` : ''}
          </div>
          <div class="bill-schedule-note" style="margin-top:6px;font-size:10.5px;line-height:1.35;color:#64748b;">
            Siklus sewa: mingguan 5 hari · standar 10 hari · 3 bulan 30 hari. Potensi di atas = ekuivalen 10 hari.
          </div>
        </div>
        ${remindAllHtml}
        ${blockTabsHtml}
        ${rowsHtml || renderUiState('empty', emptyMsg, {
          hint: occupied.length === 0
            ? 'Terima calon penghuni dulu lewat wawancara di gerbang.'
            : `Tidak ada penghuni di Blok ${activeBlock} untuk ditagih sekarang.`,
          extraClass: 'phone-empty',
        })}
      </div>
    `;
}
