import { agendaIcon, agendaMenu, agendaSheet } from './agendaUi.ts';
import { phoneIcon } from './slimControls.ts';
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
export function getEligibleBillingReminderIndices(st: GameState, block: BillingBlockFilter = 'all'): number[] {
  // Logika tunggal ada di modul murni `quickActions` (dipakai juga oleh Aksi Cepat D-36).
  const indices = getEligibleRentReminderIndices(st);
  return block === 'all' ? indices : indices.filter(i => getRoomBlock(st.rooms[i]) === block);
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
  type OccupiedRoom = GameState['rooms'][number] & { tenant: NonNullable<GameState['rooms'][number]['tenant']> };
  const occupied = st.rooms.filter((r): r is OccupiedRoom => Boolean(r.tenant));
  const hasBlockB = st.rooms.some((r) => getRoomBlock(r) === 'B');
  const activeBlock: BillingBlockFilter = !hasBlockB ? 'A' : (selectedBlock ?? 'all');

  const blockAOcc = occupied.filter((r) => getRoomBlock(r) === 'A');
  const blockBOcc = occupied.filter((r) => getRoomBlock(r) === 'B');
  const blockAAlert = blockAOcc.some((r) => r.tenant.rentStatus === 'late' || r.tenant.rentStatus === 'due');
  const blockBAlert = blockBOcc.some((r) => r.tenant.rentStatus === 'late' || r.tenant.rentStatus === 'due');

  const visibleOccupied =
    activeBlock === 'all' ? occupied : activeBlock === 'B' ? blockBOcc : blockAOcc;

  // Ringkasan potensi selalu dinormalkan ke ekuivalen 10 hari agar kontrak mingguan/3 bulan
  // bisa dibandingkan adil (mingguan 5 hari, standar 10 hari, 3 bulan 30 hari).
  const rentOf = (r: OccupiedRoom) => r.tenant.agreedRent ||
    computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme, getRoomBlock(r));
  const totalMonthly = visibleOccupied.reduce((sum, r) =>
    sum + normalizeRentTo10Day(rentOf(r), r.tenant.contractType), 0);
  const lateCount = visibleOccupied.filter((r) => r.tenant.rentStatus === 'late').length;
  const dueCount = visibleOccupied.filter((r) => r.tenant.rentStatus === 'due').length;
  const paidCount = visibleOccupied.length - lateCount - dueCount;

  const eligible = getEligibleBillingReminderIndices(st, activeBlock);
  const renderCard = (r: OccupiedRoom): string => {
    const t = r.tenant;
    const roomIdx = st.rooms.indexOf(r);
    const rent = rentOf(r);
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
    const status = t.rentStatus === 'late' ? `Nunggak ${lateDays}/${lateLimit} hr`
      : t.rentStatus === 'due' ? 'Jatuh Tempo' : `Lunas · ${remain} hr`;
    const shortStatus = t.rentStatus === 'late' ? `Telat ${lateDays} hr`
      : t.rentStatus === 'due' ? 'Hari ini' : 'Lunas';
    const reminderSent = t.rentStatus === 'paid' && t.lastScheduleReminderBillDay === billDay;
    const reminderDisabled = !eligible.includes(roomIdx);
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
    const name = escapeHtml(t.name);
    const label = t.rentStatus === 'late' ? '🔔 Tagih Tunggakan'
      : t.rentStatus === 'due' ? '💳 Tagih Sewa'
      : reminderSent ? '✓ Terkirim' : reminderDisabled ? 'Pengingat H-2' : 'Kirim Pengingat';
    return agendaSheet(`Kamar ${r.id} · ${name}`, `
      <span class="agenda-card rent-row ${t.rentStatus}">
        <span class="agenda-tile">${r.id}</span>
        <span class="agenda-copy"><b>${name}</b><small>${shortStatus}</small></span>
        <b class="rent-amount">${formatRp(remainingDue)}</b>${agendaIcon('next')}
      </span>`, `
      <p>Blok ${getRoomBlock(r)} · Lantai ${getRoomFloor(r)} · ${itemCount} barang</p>
      <p>Sewa <b>${formatRp(rent)}/${periodShort}</b>${contractNote}${nextRentNote}</p>
      ${partialPaid ? `<p>Cicilan ${formatRp(partialPaid)}${partialNote}</p>` : ''}
      <p><b>${status}</b>${promiseNote}</p>
      <button class="ops-action" data-remind="${roomIdx}"${reminderDisabled ? ' disabled' : ''}>${label}</button>`);
  };

  const rowsHtml = [...visibleOccupied]
    .sort((a, b) => getRoomBlock(a).localeCompare(getRoomBlock(b)) || getRoomFloor(a) - getRoomFloor(b))
    .map(renderCard).join('');
  const blockOption = (block: BillingBlockFilter, count: number, alert = false) =>
    `<button class="agenda-card" data-bill-block="${block}" aria-pressed="${block === activeBlock}">
      ${block === 'all' ? 'Semua blok' : 'Blok ' + block} (${count})${alert ? ' · Tagih' : ''}
    </button>`;
  const filters = `
    ${hasBlockB ? blockOption('all', occupied.length) + blockOption('A', blockAOcc.length, blockAAlert)
      + blockOption('B', blockBOcc.length, blockBAlert) : ''}
    <p>${paidCount} lunas · ${dueCount} jatuh tempo · ${lateCount} nunggak</p>
    <p>Siklus sewa: mingguan 5 hari · standar 10 hari · 3 bulan 30 hari.</p>
    <p>Potensi dihitung setara 10 hari. Ketuk kamar untuk melihat rincian sewa.</p>`;
  const reminders = eligible.length ? agendaSheet('Pengingat WA',
    `<span class="ops-action">${phoneIcon('wa')} Ingatkan Semua (${eligible.length})</span>`,
    eligible.map(i => `<p>${st.rooms[i].id} · ${escapeHtml(st.rooms[i].tenant?.name ?? '')}</p>`).join('') +
    `<button class="ops-action" id="btn-bill-remind-all" data-block="${activeBlock}">Kirim pengingat (${eligible.length})</button>`) : '';
  const empty = occupied.length === 0;
  return `
    <div class="phone-app-header" data-agenda="billing">
      ${agendaIcon('bill')}
      <div class="agenda-copy">
        <div class="wa-chat-name">Tagihan</div>
        <small class="ops-long">${activeBlock === 'all' ? 'Semua blok' : 'Blok ' + activeBlock} · ${visibleOccupied.length} kamar</small>
        <small class="ops-short">${formatRp(totalMonthly)}/10hr</small>
      </div>
      ${agendaMenu(hasBlockB ? 'Pilih blok' : 'Info sewa', hasBlockB ? 'filter' : 'info', filters)}
    </div>
    <div class="phone-scroll-body agenda-body operations">
      <div class="agenda-saldo rent-total"><small>Potensi sewa 10 hari</small><strong>${formatRp(totalMonthly)}</strong></div>
      ${rowsHtml || renderUiState('empty', empty ? 'Belum ada anak kos yang menempati kamar.' : `Belum ada penghuni di Blok ${activeBlock}.`, {
        hint: empty ? 'Terima calon penghuni dulu lewat wawancara di gerbang.' : 'Pilih blok lain lewat filter.',
        extraClass: 'phone-empty',
      })}
      ${reminders}
    </div>`;
}
