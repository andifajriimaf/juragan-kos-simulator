// Tampilan notifikasi per tingkat: ikon, label, warna aksen, prioritas, & kelas CSS.
// Dipakai kartu Notifikasi HP & komponen state supaya ikon/warna/typography konsisten
// dengan kelas `.notif-*` di style.css.

export type NotificationTone = 'sukses' | 'info' | 'peringatan' | 'mendesak' | 'kritis' | 'pencapaian';

export interface NotificationVisual {
  readonly level: NotificationTone;
  readonly icon: string;
  readonly label: string;
  readonly accentHex: string;
  readonly priority: number;
}

const VISUALS: Readonly<Record<NotificationTone, NotificationVisual>> = {
  sukses: { level: 'sukses', icon: '✅', label: 'Sukses', accentHex: '#22c55e', priority: 1 },
  info: { level: 'info', icon: 'ℹ️', label: 'Info', accentHex: '#38bdf8', priority: 0 },
  peringatan: { level: 'peringatan', icon: '⚠️', label: 'Perhatian', accentHex: '#f59e0b', priority: 2 },
  mendesak: { level: 'mendesak', icon: '❗', label: 'Penting', accentHex: '#fb923c', priority: 3 },
  kritis: { level: 'kritis', icon: '⛔', label: 'Kritis', accentHex: '#ef4444', priority: 4 },
  pencapaian: { level: 'pencapaian', icon: '🏆', label: 'Pencapaian', accentHex: '#facc15', priority: 1 },
};

export const NOTIFICATION_VISUALS: Readonly<Record<NotificationTone, NotificationVisual>> = VISUALS;

/** Tampilan tingkat notifikasi; tingkat tak dikenal jatuh ke `info`. */
export function resolveNotificationVisual(level: string): NotificationVisual {
  switch (level) {
    case 'sukses':
      return VISUALS.sukses;
    case 'peringatan':
      return VISUALS.peringatan;
    case 'mendesak':
      return VISUALS.mendesak;
    case 'kritis':
      return VISUALS.kritis;
    case 'pencapaian':
      return VISUALS.pencapaian;
    default:
      return VISUALS.info;
  }
}

/** Kelas CSS tingkat notifikasi (mis. `notif-kritis`). */
export function notificationToneClass(level: string): string {
  return `notif-${resolveNotificationVisual(level).level}`;
}
