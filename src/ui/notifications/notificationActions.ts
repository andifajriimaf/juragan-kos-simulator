// D-32: Notifikasi penting bisa langsung menuju tindakan terkait.
// Murni: klasifikasi dari tingkat + teks notifikasi (tanpa DOM). Dipakai pusat
// notifikasi (menandai entri) & halaman 🔔 Notifikasi di HP untuk tombol aksi.

export type NotificationActionApp =
  | 'billing'
  | 'wa'
  | 'rooms'
  | 'bank'
  | 'shop'
  | 'renovasi'
  | 'usaha'
  | 'tugas'
  | 'peta'
  | 'laporan'
  | 'cuaca'
  | 'calendar'
  | 'home';

export interface NotificationAction {
  /** Aplikasi HP yang menjadi tujuan tindakan. */
  app: NotificationActionApp;
  /** Label tombol aksi (mis. "Buka Tagihan"). */
  label: string;
  /** Diisi untuk tindakan kamar: UI memakai tombol fokus kamar (data-map-room). */
  roomId?: number;
}

interface ActionRule {
  pattern: RegExp;
  app: NotificationActionApp;
  label: string;
}

/** Aturan berurutan: yang pertama cocok menentukan tujuan tindakan. */
const ACTION_RULES: readonly ActionRule[] = [
  { pattern: /keluhan|whatsapp|\bwa\b|chat|balas/i, app: 'wa', label: 'Buka WhatsApp' },
  { pattern: /paket|kurir|ongkir|pesanan/i, app: 'shop', label: 'Buka Toko Online' },
  { pattern: /wifi|router/i, app: 'peta', label: 'Buka Peta Kos' },
  { pattern: /cuaca|hujan|badai/i, app: 'cuaca', label: 'Buka Cuaca' },
  {
    pattern: /m-banking|mutasi|saldo|pinjaman|utang|cicil|bunga|investasi|kredit|\bkur\b|\bbank\b|masuk \+/i,
    app: 'bank',
    label: 'Buka m-Banking',
  },
  {
    pattern: /laundry|deterjen|cucian|mesin cuci|kios|galon|token|warung|usaha/i,
    app: 'usaha',
    label: 'Buka Usaha Saya',
  },
  {
    pattern: /tagihan|tagih|jatuh tempo|nunggak|menunggak|tunggak|\bsewa\b|tempo|bayar/i,
    app: 'billing',
    label: 'Buka Tagihan',
  },
  {
    pattern: /kamar|lampu|servis|rusak|kondisi|perawatan/i,
    app: 'rooms',
    label: 'Buka Kamar Kos',
  },
  {
    pattern: /furnitur|kasur|springbed|\bac\b|\bcat\b|toko/i,
    app: 'shop',
    label: 'Buka Toko Online',
  },
  {
    pattern: /lantai 2|blok b|lift|ekspansi|renovasi|upgrade|fasilitas|kolam|taman/i,
    app: 'renovasi',
    label: 'Buka Renovasi',
  },
  {
    pattern: /tugas|misi|prestasi|album|komunitas|tantangan|\bbab\b|\blevel\b|\bxp\b|klaim/i,
    app: 'tugas',
    label: 'Buka Tugas & Album',
  },
  {
    pattern: /sapu|siram|halaman|tanaman|kebun|sampah|rumput/i,
    app: 'tugas',
    label: 'Buka Tugas Harian',
  },
  {
    pattern: /kalender|tanggal|festival|musim|ulang tahun/i,
    app: 'calendar',
    label: 'Buka Kalender',
  },
  {
    pattern: /laporan|ringkasan|rekap|mingguan/i,
    app: 'laporan',
    label: 'Buka Laporan',
  },
];

/** Ambil nomor kamar (mis. "Kamar 102" / "K.102") dari teks notifikasi, bila ada. */
export function extractRoomIdFromMessage(message: string): number | undefined {
  const m = message.match(/(?:\bkamar|\bkmr|\bk\.)\s*(\d{3})\b/i);
  if (!m) return undefined;
  const id = Number(m[1]);
  return Number.isFinite(id) ? id : undefined;
}

/**
 * Tentukan tindakan terkait untuk sebuah notifikasi.
 * Tingkat `info` (bukan penting) tidak diberi tombol aksi; teks tanpa kata kunci
 * yang dikenali juga tidak dipaksakan.
 */
export function classifyNotificationAction(level: string, message: string): NotificationAction | null {
  if (!message) return null;
  if (level === 'info') return null;
  for (const rule of ACTION_RULES) {
    if (!rule.pattern.test(message)) continue;
    const roomId = (['rooms', 'billing', 'wa'].includes(rule.app) ? extractRoomIdFromMessage(message) : undefined);
    return roomId !== undefined
      ? { app: rule.app, label: rule.label, roomId }
      : { app: rule.app, label: rule.label };
  }
  return null;
}
