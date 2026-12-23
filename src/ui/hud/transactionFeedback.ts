// Feedback transaksi & hadiah: ikon kategori yang konsisten, format nominal
// (+ / −), pilihan tone floating text, & kelas CSS. Murni (tanpa DOM) supaya
// mudah dites dan dipakai ulang oleh m-Banking, HUD, maupun notifikasi.

import type { BankTransaction } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import type { ActionJuiceTone } from './actionJuice.ts';

export type TransactionFlow = 'income' | 'expense' | 'reward';

export interface TransactionFeedback {
  readonly flow: TransactionFlow;
  readonly icon: string;
  readonly label: string;
  readonly amountText: string;
  readonly text: string;
  readonly tone: ActionJuiceTone;
  readonly cssClass: string;
}

export interface TransactionIconInfo {
  readonly icon: string;
  readonly label: string;
}

const REWARD_PATTERN = /hadiah|bonus|reward|target|milestone|tunjangan|\bthr\b|prestasi|peti|absen harian|klaim/i;
const GOAL_PATTERN = /target|milestone|prestasi|tantangan|goal|level/i;
const LAUNDRY_PATTERN = /laundry|cuci|deterjen|selen|jemur|setrika/i;
const BANK_PATTERN = /pinjaman|bunga|utang|cicil|kredit|bank|deposito|investasi/i;
const KIOS_PATTERN = /galon|token|kios|warung/i;

/** Ikon & label kategori transaksi (ikon sama untuk baris m-Banking & floating text). */
export function transactionIconFor(
  category: BankTransaction['category'],
  title = ''
): TransactionIconInfo {
  switch (category) {
    case 'sewa':
      return { icon: '🏠', label: 'Sewa' };
    case 'perbaikan':
      return { icon: '🔧', label: 'Perbaikan' };
    case 'usaha':
      return LAUNDRY_PATTERN.test(title)
        ? { icon: '🧺', label: 'Laundry' }
        : { icon: '🏪', label: 'Usaha' };
    case 'belanja':
      return { icon: '🛒', label: 'Belanja' };
    default:
      if (KIOS_PATTERN.test(title)) return { icon: '🏪', label: 'Kios' };
      if (BANK_PATTERN.test(title)) return { icon: '🏦', label: 'Bank' };
      return { icon: '💰', label: 'Lainnya' };
  }
}

/** Format nominal transaksi dengan arah: `+Rp 600.000` / `−Rp 150.000`. */
export function formatTransactionAmount(amount: number): string {
  return `${amount > 0 ? '+' : '−'}${formatRp(Math.abs(amount))}`;
}

/**
 * Terjemahkan pencatatan mutasi menjadi feedback visual: hadiah, pemasukan,
 * atau pengeluaran. `null` untuk nominal nol / tidak terhingga.
 */
export function classifyTransactionFeedback(
  title: string,
  amount: number,
  category: BankTransaction['category']
): TransactionFeedback | null {
  if (!Number.isFinite(amount) || amount === 0) return null;
  const amountText = formatTransactionAmount(amount);
  const flow: TransactionFlow =
    amount > 0 ? (REWARD_PATTERN.test(title) ? 'reward' : 'income') : 'expense';
  const iconInfo = transactionIconFor(category, title);
  const icon =
    flow === 'reward' ? (GOAL_PATTERN.test(title) ? '🏆' : '🎁') : iconInfo.icon;
  const tone: ActionJuiceTone =
    flow === 'reward' ? 'harvest' : flow === 'income' ? 'money' : 'item';
  const label =
    flow === 'reward'
      ? 'Hadiah'
      : flow === 'income'
        ? `${iconInfo.label} masuk`
        : `Bayar ${iconInfo.label.toLowerCase()}`;
  return {
    flow,
    icon,
    label,
    amountText,
    text: `${icon} ${amountText}`,
    tone,
    cssClass: flow === 'expense' ? 'float-pop expense' : 'float-pop cash',
  };
}
