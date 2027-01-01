import { identities, isIdentity } from '../../game/core/kosIdentity.ts';
import { identityCard } from './kosIdentityCard.ts';
// Aplikasi Kamar Kos di layar HP Juragan: tampil seperti aplikasi HP lainnya
// (header + daftar kamar yang bisa di-scroll), bukan modal terpisah.
// Isi & aksi memakai modul yang sama dengan modal Kamar Kos.

import { maintenance } from './hubViews.ts';
import { renderTenantLifeCard } from './tenantLifeCard.ts';
import { renderRoomBatchCard } from './roomBatchCard.ts';
import type { GameState, RoomState } from '../../types.ts';
import { formatRp, roomHasBed } from '../../data/data.ts';
import { roomLampNeedsRepair } from '../../game/core/roomLampState.ts';
import { escapeHtml } from '../html.ts';
import { phoneIcon, slimMenu, slimSearch } from './slimControls.ts';
import {
  buildRoomSections,
  getActiveRoomFilter,
  type RoomStatusFilter,
} from '../modals/roomsModal.ts';

function occupiedSummary(st: GameState): { occupied: number; total: number } {
  let occupied = 0;
  for (let i = 0; i < st.rooms.length; i++) {
    if (st.rooms[i].tenant) occupied++;
  }
  return { occupied, total: st.rooms.length };
}

function roomSummary(room: RoomState, rent: number, partial: boolean): string {
  const tenant = room.tenant;
  const issue = roomLampNeedsRepair(room) ? 'Lampu mati'
    : tenant?.rentStatus === 'late' ? 'Nunggak'
    : tenant?.rentStatus === 'due' ? 'Jatuh tempo'
    : !tenant && !roomHasBed(room) ? 'Butuh kasur' : '';
  const status = issue || (tenant ? (tenant.rentStatus === 'paid' ? 'Lunas' : 'Terisi') : 'Siap sewa');
  return `<span class="room-door" aria-hidden="true"></span>
    <span class="slim-copy"><b>${room.id} · ${escapeHtml(tenant?.name || 'Kosong')}</b>
      <small>${partial ? 'Sisa ' : ''}${formatRp(rent)}</small></span>
    <span class="slim-status${issue ? ' warning' : ''}">${status}</span>`;
}

export function renderRoomsTab(st: GameState, focusRoomId?: number | null): string {
  const risk: NonNullable<GameState['risk']> = st.risk ?? { loanBalance: 0 };
  const { occupied, total } = occupiedSummary(st);
  const badge = isIdentity(st.kosIdentity) ? identities[st.kosIdentity].icon : '';
  const filterLabel: Record<RoomStatusFilter, string> = {
    all: 'Semua',
    occupied: 'Terisi',
    empty: 'Kosong',
    due: 'Jatuh Tempo',
  };
  const { controls, filters, cards } = buildRoomSections(st, risk, focusRoomId ?? undefined, roomSummary);
  const activeFilter = getActiveRoomFilter();
  const promoOn = Boolean(st.promoDiscountActive);
  const manage = `
    ${identityCard(st)}
    <div class="bank-promo-card ${promoOn ? 'active' : ''}">
      <div style="min-width:0;">
        <div class="bank-promo-title">Promo diskon 15%</div>
        <div class="bank-promo-sub">Tarik calon penghuni 2× lebih cepat</div>
      </div>
      <button id="phone-toggle-promo" class="phone-shop-btn ${promoOn ? 'done' : 'buy'} bank-promo-btn">
        ${promoOn ? 'Aktif ✓' : 'Aktifkan'}
      </button>
    </div>
    ${maintenance(st)}
    ${renderRoomBatchCard(st)}
    ${controls}
    ${renderTenantLifeCard(st)}
  `;
  const conditions = `${filters}<select data-hp-filter="status" aria-label="Rincian status">
    <option value="">Semua kondisi</option><option value="late">Menunggak</option>
    <option value="due">Jatuh tempo saja</option><option value="broken">Rusak</option>
  </select>`;
  return `
      <div class="phone-app-header rooms-header">
        ${phoneIcon('rooms')}
        <div class="phone-header-copy">
          <div class="wa-chat-name">Kamar Kos${badge ? ' ' + badge : ''}</div>
          <div class="wa-chat-sub">${activeFilter === 'all' ? `${occupied} dari ${total} terisi` : filterLabel[activeFilter]}</div>
        </div>
        ${slimMenu('Kelola kamar', phoneIcon('gear'), manage)}
      </div>
      ${slimSearch('room', conditions, activeFilter !== 'all')}
      <div class="phone-scroll-body phone-clean-body phone-rooms-body">
        <small data-hp-empty hidden>Tidak ada hasil dalam filter kamar ini.</small>
        ${cards}
      </div>
    `;
}
