// Riwayat pembayaran sewa kamar dari mutasi m-banking: beberapa transaksi
// terakhir yang menyebut kamar ini (Kamar 101 / K.101), lengkap dengan tanggal
// (hari), nominal, dan tanda lunas. Murni tanpa DOM/Three.js supaya bisa dites.

import type { GameState } from '../../types.ts';

export interface RoomPaymentRecord {
  id: string;
  day: number;
  amount: number;
  title: string;
}

/** Apakah judul mutasi menyebut kamar ini (mis. "Kamar 101" atau "(K.101)"). */
export function bankTitleMentionsRoom(title: string, roomId: number): boolean {
  if (!title) return false;
  return new RegExp(`(?:Kamar\\s+|K\\.)${roomId}(?!\\d)`).test(title);
}

/**
 * Pembayaran sewa terbaru untuk satu kamar (terbaru dulu):
 * hanya transaksi masuk kategori "sewa" yang menyebut kamar ini.
 */
export function getRoomRentPayments(
  state: Pick<GameState, 'bankHistory'>,
  roomId: number,
  limit = 3
): RoomPaymentRecord[] {
  const out: RoomPaymentRecord[] = [];
  const list = state.bankHistory || [];
  const max = Math.max(0, Math.floor(limit));
  for (let i = list.length - 1; i >= 0 && out.length < max; i--) {
    const tx = list[i];
    if (tx.category !== 'sewa' || tx.amount <= 0) continue;
    if (!bankTitleMentionsRoom(tx.title, roomId)) continue;
    out.push({ id: tx.id, day: tx.day, amount: tx.amount, title: tx.title });
  }
  return out;
}
