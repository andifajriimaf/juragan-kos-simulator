import type { GameState, BankTransaction } from '../../types.ts';

type Notice = { day: number; msg: string; variant: 'ok' | 'warn' | 'danger' };
const history = new WeakMap<GameState, Notice[]>();

export function rememberNotice(st: GameState, msg: string, variant: Notice['variant']) {
  if (!st) return;
  const items = history.get(st) ?? [];
  items.unshift({ day: st.day, msg, variant });
  items.length = Math.min(50, items.length);
  history.set(st, items);
}

export function recentNotices(st: GameState): readonly Notice[] {
  return history.get(st) ?? [];
}

// Kategori usaha lama tidak menyimpan ID gerai. Pisahkan hanya transaksi
// dengan nama usaha yang jelas dan tampilkan sisanya sebagai usaha lain.
export function businessSummary(rows: BankTransaction[]) {
  const groups = new Map<string, { masuk: number; keluar: number }>();
  for (const row of rows) {
    if (row.category !== 'usaha' && !(row.category === 'belanja' && /stok deterjen/i.test(row.title))) continue;
    const name = /laundry|cucian/i.test(row.title) ? 'Laundry'
      : /galon|token|kios/i.test(row.title) ? 'Kios' : 'Usaha lain';
    const group = groups.get(name) ?? { masuk: 0, keluar: 0 };
    if (row.amount > 0) group.masuk += row.amount;
    else group.keluar -= row.amount;
    groups.set(name, group);
  }
  return Array.from(groups, ([name, values]) => ({ name, ...values }));
}
