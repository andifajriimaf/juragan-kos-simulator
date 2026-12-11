import type { GameState } from '../types.ts';

/**
 * Event-driven neighborhood WhatsApp messages: when something notable happens at the
 * kos (a new tenant moves in, someone leaves), a neighbor or Pak RT reacts by WA —
 * so an incoming neighbor chat always means there is an actual event behind it,
 * never random daily noise. Pure flavor; no actions are attached.
 */
export type NeighborReactionKind = 'moved_in' | 'moved_out';

interface NeighborPersona {
  name: string;
  role: string;
}

const RT: NeighborPersona = { name: 'Pak RT Hendra', role: 'Ketua RT' };
const WARGA_POOL: readonly NeighborPersona[] = [
  { name: 'Bu Sari', role: 'Warga Tetangga' },
  { name: 'Mas Raka', role: 'Pemuda Komplek' },
  { name: 'Bu Tini', role: 'Warga Sekitar' },
  { name: 'Nadia', role: 'Mahasiswi Sekitar' },
];

const MOVED_IN_LINES = [
  'Juragan, ada penghuni baru ya di kosnya? Tolong didata seperti biasa ya, siapa namanya dan kamar berapa — biar saya catat di buku RT.',
  'Selamat datang untuk penghuni barunya Juragan! Saya RT sini. Kalau ada keperluan lingkungan, sampaikan saja lewat Juragan ya.',
  'Juragan, saya lihat ada anak kos baru masuk sore ini. Ramah sekali orangnya. Titip kondusif lingkungannya ya.',
];

const MOVED_OUT_LINES = [
  'Juragan, kamar yang itu sekarang kosong ya? Tadi saya lihat penghuninya angkat koper keluar. Semoga cepat terisi lagi yang baik-baik.',
  'Eh Juragan, anak kos yang di sebelah saya itu pindah ya? Sayang juga, padahal orangnya baik. Ada yang mau masuk ganti, Juragan?',
  'Juragan, saya lihat tadi ada yang keluar kos bawa tas besar. Mudah-mudahan bukan karena ada masalah di kosnya ya.',
];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Append a neighbor/RT reaction WA for a kos event (new tenant moved in, or a tenant
 * left the kos). Returns the sender name when a message was added, otherwise null.
 * At most one reaction per kind per day.
 */
export function appendNeighborReactionWa(st: GameState, kind: NeighborReactionKind): string | null {
  if (!st.whatsappMessages) st.whatsappMessages = [];
  const dedupePrefix = kind === 'moved_in' ? 'wa_nbr_in_' : 'wa_nbr_out_';
  if (st.whatsappMessages.some((m) => m.day === st.day && m.id.startsWith(dedupePrefix))) return null;
  const persona = kind === 'moved_in' ? RT : pick(WARGA_POOL);
  const lines = kind === 'moved_in' ? MOVED_IN_LINES : MOVED_OUT_LINES;
  const hh = String(Math.floor(st.timeOfDay) % 24).padStart(2, '0');
  const mm = String(Math.floor((st.timeOfDay % 1) * 60)).padStart(2, '0');
  st.whatsappMessages.push({
    id: `${dedupePrefix}${st.day}_${Math.floor(Math.random() * 100000)}`,
    roomIndex: -1,
    roomId: 0,
    senderName: persona.name,
    senderRole: persona.role,
    avatarUrl: '',
    day: st.day,
    timeLabel: `${hh}:${mm}`,
    text: pick(lines),
    read: false,
  });
  return persona.name;
}
