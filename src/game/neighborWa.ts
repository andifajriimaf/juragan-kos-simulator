import type { GameState } from '../types.ts';

/**
 * Ambient neighborhood WhatsApp messages: occasionally a neighbor (Pak RT, warga
 * sekitar, warung tetangga) chats the Juragan like a real neighborhood would.
 * Pure flavor + soft hints; no actions are attached (rent/complaint actions stay
 * in the relevant tenant's private thread). Rare: minimum 3-day gap, from day 2 on.
 */
interface NeighborPersona {
  name: string;
  role: string;
  lines: string[];
}

const NEIGHBOR_PERSONAS: readonly NeighborPersona[] = [
  {
    name: 'Pak RT Hendra',
    role: 'Ketua RT',
    lines: [
      'Selamat pagi Juragan! Mengingatkan saja, minggu ini ada kerja bakti di gang depan hari Sabtu. Boleh dibantu ya anak-anak kosnya.',
      'Juragan, malam ini ada siskamling keliling RT jam 21.00. Kalau kosnya berkenan ikut menjaga gerbang, sehat-sehat lingkungan kita.',
      'Ada laporan kecil: parkir motor anak kos kadang melebar sampai bahu jalan. Tolong diingatkan pelan-pelan ya Juragan, biar tetangga lain nyaman.',
      'Info dari kelurahan: pendataan warga bulan ini. Kos Juragan tetap aman terkendali kan? Kalau ada penghuni baru, kabari RT ya.',
    ],
  },
  {
    name: 'Bu Sari',
    role: 'Warga Tetangga',
    lines: [
      'Pagi Juragan! Tadi saya lihat anak kosnya rajin menyapu halaman. Kosnya makin bersih saja sekarang, senang lihatnya.',
      'Juragan, gang depan kemarin ada genangan besar habis hujan. Hati-hati lewat kalau malam ya, lampunya remang.',
      'Eh Juragan, anak kos yang baru itu sopan ya. Tadi membantu saya menyeberang bawa belanjaan. Titip salam buat dia.',
    ],
  },
  {
    name: 'Mas Raka',
    role: 'Pemuda Komplek',
    lines: [
      'Bang Juragan, tadi ada ojol nyasar ke gang sebelah nyari kosnya. Lain kali papan namanya diperbesar dikit bang, biar gampang.',
      'Juragan, kemarin malam ada yang latihan band di kos sebelah sampai jam 11. Kos Juragan aman kan dari berisik? Anak kosnya pada anteng.',
      'Info bang: warung kopi di pojok gang sekarang buka sampai subuh. Lumayan buat anak kos yang lembur.',
    ],
  },
  {
    name: 'Bu Tini',
    role: 'Warga Sekitar',
    lines: [
      'Juragan, sampah di ujung gang menumpuk lagi nih. Kalau sempat dibersihkan pagi-pagi, gang kita jadi enak dilihat.',
      'Pagi Juragan! Kucingnya yang oren lucu ya, kemarin mampir ke teras saya. Sudah dikasih makan belum pagi ini?',
      'Juragan sekedar info, tukang sayur keliling sekarang datang jam 6 pagi. Anak kos bisa nitip sarapan di dia juga.',
    ],
  },
  {
    name: 'Pak Hendra',
    role: 'Pegawai Bank',
    lines: [
      'Siang Juragan. Sekedar info dari bank: sistem transfer kadang lambat sore hari. Kalau ada sewa yang belum masuk, sabar sebentar ya.',
      'Juragan, tadi ketemu anak kosnya di ATM gang. Katanya betah di kos Juragan. Bagus itu, promosi dari mulut ke mulut paling ampuh.',
    ],
  },
  {
    name: 'Nadia',
    role: 'Mahasiswi Sekitar',
    lines: [
      'Kak Juragan, infonya kos kakak dekat kampus ya? Teman saya lagi cari kos juga, katanya mau survei minggu ini.',
      'Halo Kak, tadi motor anak kosnya parkirnya rapi banget di depan. Salut, gang jadi lega.',
    ],
  },
];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Maybe append today's ambient neighbor WA message. Returns the sender name when a
 * message was added (for the day-summary event line), otherwise null.
 */
export function appendAmbientNeighborWa(st: GameState): string | null {
  if (st.day < 2) return null;
  if (!st.whatsappMessages) st.whatsappMessages = [];
  // Rare by design: at most one neighbor chat every few days, so an incoming WA still
  // feels like something is actually happening instead of daily noise.
  const lastNeighborDay = st.whatsappMessages
    .filter((m) => m.id.startsWith('wa_nbr_'))
    .reduce((max, m) => Math.max(max, m.day), 0);
  if (st.day - lastNeighborDay < 3) return null;
  if (Math.random() > 0.35) return null;
  const persona = pick(NEIGHBOR_PERSONAS);
  const hh = String(Math.floor(st.timeOfDay) % 24).padStart(2, '0');
  const mm = String(Math.floor((st.timeOfDay % 1) * 60)).padStart(2, '0');
  st.whatsappMessages.push({
    id: `wa_nbr_${st.day}_${Math.floor(Math.random() * 100000)}`,
    roomIndex: -1,
    roomId: 0,
    senderName: persona.name,
    senderRole: persona.role,
    avatarUrl: '',
    day: st.day,
    timeLabel: `${hh}:${mm}`,
    text: pick(persona.lines),
    read: false,
  });
  return persona.name;
}
