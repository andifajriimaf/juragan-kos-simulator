// Layar Tagihan & Sewa di HP Juragan (tab "billing").
// Dipindah dari `JuraganPhoneUI.renderBilling` supaya tiap aplikasi HP punya modul
// sendiri (SRP). Isi & perilakunya tidak diubah, hanya pindah file.

import type { GameState } from '../../types.ts';
import { computeRoomRent, formatRp } from '../../data/data.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { escapeHtml } from '../html.ts';

export type BillingBlockFilter = 'A' | 'B' | 'all';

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
  const totalMonthly = occupied.reduce((acc, r) => {
    const rent =
      r.tenant!.agreedRent ||
      computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme, getRoomBlock(r));
    return acc + rent;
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
        ? ` · <b style="color:#b45309;">janji bayar H.${t.politePayDay}</b>`
        : '';
    const nextRentNote = t.moveOutOnCycleEnd
      ? ` · <b style="color:#b45309;">pamit pindah akhir siklus</b>`
      : t.rentNegotiation?.status === 'pending'
        ? ` · <b style="color:#0284c7;">nego tarif di WA</b>`
        : typeof t.pendingRent === 'number' && t.pendingRent > rent
          ? ` · <b style="color:#15803d;">→ ${formatRp(t.pendingRent)} siklus depan</b>`
          : '';
    return `
        <div class="bill-card ${t.rentStatus}">
          <div class="bill-card-top">
            <div class="bill-room-col">
              <div class="bill-room">Kamar ${r.id} · ${escapeHtml(t.name)}</div>
              <div class="bill-meta">${itemCount} barang · <b>${formatRp(rent)}</b>/10 hari${promiseNote}${nextRentNote}</div>
            </div>
            ${statusBadge}
          </div>
          <button class="${btnCls}" data-remind="${roomIdx}"${reminderDisabled ? ' disabled' : ''}>
            ${
              t.rentStatus === 'late'
                ? '🔔 Tagih Tunggakan via WA'
                : t.rentStatus === 'due'
                  ? '💳 Tagih Sewa via WA'
                  : reminderSent
                    ? '✓ Pengingat Terkirim'
                    : reminderTooEarly
                      ? '📅 Pengingat aktif H-2'
                      : '📅 Kirim Pengingat Jadwal'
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

  return `
      <div class="phone-app-header bill-header">
        <div class="phone-header-copy">
          <div class="wa-chat-name">Tagihan &amp; Sewa Kos</div>
          <div class="wa-chat-sub">${occupied.length} kamar terisi</div>
        </div>
      </div>
      <div class="phone-scroll-body">
        <div class="bill-hero-card">
          <div class="bill-hero-lbl">POTENSI SEWA BULANAN</div>
          <div class="bill-hero-val">${formatRp(totalMonthly)}</div>
          <div class="bill-hero-pills">
            <span class="bill-hero-pill paid">✓ ${paidCount} Lunas</span>
            ${dueCount > 0 ? `<span class="bill-hero-pill due">⏳ ${dueCount} Jatuh Tempo</span>` : ''}
            ${lateCount > 0 ? `<span class="bill-hero-pill late">⚠ ${lateCount} Nunggak</span>` : ''}
          </div>
        </div>
        ${blockTabsHtml}
        ${rowsHtml || `<div class="phone-empty">${emptyMsg}</div>`}
      </div>
    `;
}
