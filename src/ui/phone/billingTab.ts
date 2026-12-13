// Layar Tagihan & Sewa di HP Juragan (tab "billing").
// Dipindah dari `JuraganPhoneUI.renderBilling` supaya tiap aplikasi HP punya modul
// sendiri (SRP). Isi & perilakunya tidak diubah, hanya pindah file.

import type { GameState } from '../../types.ts';
import { computeRoomRent, formatRp } from '../../data/data.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { escapeHtml } from '../html.ts';

/** HTML layar Tagihan: ringkasan potensi sewa + kartu tagihan tiap kamar terisi. */
export function renderBillingTab(st: GameState): string {
  const occupied = st.rooms.filter((r) => r.tenant);
  const totalMonthly = occupied.reduce((acc, r) => {
    const rent =
      r.tenant!.agreedRent ||
      computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme);
    return acc + rent;
  }, 0);
  const lateCount = occupied.filter((r) => r.tenant!.rentStatus === 'late').length;
  const dueCount = occupied.filter((r) => r.tenant!.rentStatus === 'due').length;
  const paidCount = occupied.length - lateCount - dueCount;

  const rowsHtml = occupied
    .map((r) => {
      const t = r.tenant!;
      const roomIdx = st.rooms.indexOf(r);
      const rent =
        t.agreedRent ||
        computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme);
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
      return `
          <div class="bill-card ${t.rentStatus}">
            <div class="bill-card-top">
              <div class="bill-room-col">
                <div class="bill-room">Kamar ${r.id} · ${escapeHtml(t.name)}</div>
                <div class="bill-meta">${itemCount} barang · <b>${formatRp(rent)}</b>/10 hari${promiseNote}</div>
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
    })
    .join('');

  return `
      <div class="phone-app-header bill-header">
        <button id="phone-go-home" class="phone-back-btn">←</button>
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
        ${rowsHtml || '<div class="phone-empty">Belum ada anak kos yang menempati kamar.</div>'}
      </div>
    `;
}
