// Preferensi jenis notifikasi yang ingin diterima pemain (UX-95).
// Disimpan di localStorage; notifikasi kritis (gagal simpan) selalu dipaksa tampil.

export type NotificationCategory =
  | 'pemasukan'
  | 'tagihan'
  | 'furnitur'
  | 'penghuni'
  | 'bisnis'
  | 'pencapaian';

export const NOTIFICATION_PREF_KEY = 'juragan_kos_notif_pref_v1';

export interface NotificationCategorySpec {
  id: NotificationCategory;
  label: string;
  desc: string;
}

export const NOTIFICATION_CATEGORIES: readonly NotificationCategorySpec[] = [
  { id: 'pemasukan', label: 'Pemasukan', desc: 'Sewa masuk, tip, hasil usaha.' },
  { id: 'tagihan', label: 'Tagihan & Saldo', desc: 'Jatuh tempo, saldo diprediksi kurang.' },
  { id: 'furnitur', label: 'Furnitur & Kamar', desc: 'Furnitur hampir rusak & perbaikan.' },
  { id: 'penghuni', label: 'Penghuni', desc: 'Keluhan & penghuni akan keluar.' },
  { id: 'bisnis', label: 'Bisnis (Laundry)', desc: 'Pelanggan & mesin laundry.' },
  { id: 'pencapaian', label: 'Pencapaian', desc: 'Naik level, misi, hadiah.' },
];

function defaultStorage(): Storage | undefined {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    return undefined;
  }
}

/** Daftar kategori yang dimatikan pemain (default: semua aktif). */
export function getDisabledNotificationCategories(storage: Storage | undefined = defaultStorage()): NotificationCategory[] {
  try {
    const raw = storage?.getItem(NOTIFICATION_PREF_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const known = new Set<string>(NOTIFICATION_CATEGORIES.map((c) => c.id));
    return parsed.filter((id): id is NotificationCategory => typeof id === 'string' && known.has(id));
  } catch {
    return [];
  }
}

export function isNotificationEnabled(
  category: NotificationCategory,
  storage: Storage | undefined = defaultStorage()
): boolean {
  return !getDisabledNotificationCategories(storage).includes(category);
}

export function setNotificationEnabled(
  category: NotificationCategory,
  enabled: boolean,
  storage: Storage | undefined = defaultStorage()
): void {
  try {
    const list = getDisabledNotificationCategories(storage).filter((id) => id !== category);
    if (!enabled) list.push(category);
    storage?.setItem(NOTIFICATION_PREF_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}
