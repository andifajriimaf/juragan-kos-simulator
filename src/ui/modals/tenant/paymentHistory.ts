// Ringkasan riwayat bayar sewa kamar di modal penghuni: beberapa transaksi
// terakhir dari mutasi m-banking yang menyebut kamar ini (tanggal, nominal,
// tanda lunas). Ringkas supaya muat di layar HP landscape pendek.

import type { GameState } from '../../../types.ts';
import { formatRp } from '../../../data/data.ts';
import { getRoomRentPayments } from '../../../game/core/roomPaymentHistory.ts';
import { getCalendarDate } from '../../phone/calendarTab.ts';

/** Jumlah transaksi terbaru yang ditampilkan di ringkasan riwayat bayar. */
export const ROOM_PAYMENT_HISTORY_LIMIT = 3;

/** Tanggal singkat mutasi, mis. "Tgl 5 Des" (kalender kos 30 hari). */
export function formatPaymentDate(day: number): string {
  const cal = getCalendarDate(day);
  return `Tgl ${cal.date} ${cal.monthName.slice(0, 3)}`;
}

/** HTML ringkas riwayat pembayaran sewa kamar (atau pesan kosong bila belum ada). */
export function renderRoomPaymentHistoryHtml(
  state: Pick<GameState, 'bankHistory'>,
  roomId: number,
  limit = ROOM_PAYMENT_HISTORY_LIMIT
): string {
  const records = getRoomRentPayments(state, roomId, limit);
  if (records.length === 0) {
    return `<div class="rpg-pay-history"><div class="rpg-pay-empty">Belum ada pembayaran sewa untuk kamar ini.</div></div>`;
  }
  const rows = records
    .map(
      (tx) =>
        `<div class="rpg-pay-row"><span class="rpg-pay-date">${formatPaymentDate(tx.day)}</span><span class="rpg-pay-amt">+${formatRp(tx.amount)}</span><span class="rpg-pay-lunas">✓ Lunas</span></div>`
    )
    .join('');
  return `<div class="rpg-pay-history"><div class="rpg-pay-head">🧾 Riwayat Bayar Sewa</div>${rows}</div>`;
}
