import type { GameState, NamedArcId, TenantData } from '../../types.ts';
import { ensureLeftLotGarden } from '../sideZone/gardenRules.ts';

const letters: Record<NamedArcId, string> = {
  dimas: 'Juragan, aku diterima kerja! Foto wisuda di teras kos kupajang di meja baruku.',
  sari: 'Akhirnya bisa rekam suara hujan dari kamar. Tenang sekali, sampai ketiduran sambil baca.',
  ucok: 'Tadi ada paket buat anak kos yang lagi kerja. Sudah kutitipkan dengan aman, ya.',
  rina_tono: 'Kami baru coba bikin bolu lagi. Kali ini nggak rebutan ngaduk adonan, kok!',
  mbah_darmi: 'Kalau sambalnya kurang wangi, daun jeruknya diremas dulu, Nak. Resep Mbah sudah bisa dipakai di menu harian Bu Dewi.',
  bayu: 'Medali lombanya sudah kugantung dekat meja belajar. Tiap lihat, ingat dukungan anak kos.',
  anggita: 'Pesanan pertamaku sudah sampai ke pembeli. Tanganku gemetar waktu buka ulasannya. Bintang lima!',
  fajar: 'Catatan skripsiku sekarang dipinjam adik tingkat. Dulu aku yang sering minta tolong, sekarang giliranku.',
  lintang: 'Ada yang kenal teras kos kita dari videoku! Katanya mirip tempat dia merantau dulu.',
};

export function residentLetter(st: GameState) {
  const roomIndex = st.rooms.findIndex(({ tenant: t }) => t?.storyArcDone && !t.storyArcFailed &&
    t.storyArcId && t.letterDueDay !== undefined && t.letterDueDay <= st.day);
  const t = st.rooms[roomIndex]?.tenant;
  if (!t?.storyArcId || !Object.hasOwn(letters, t.storyArcId)) return;
  delete t.letterDueDay;
  let text = letters[t.storyArcId];
  if (t.storyArcId === 'dimas' && t.dimasGrantedTime !== undefined) {
    text = t.dimasGrantedTime
      ? 'Juragan, aku diterima kerja! Makasih sudah kasih waktu tiga hari waktu kiriman telat. Aku bisa fokus menuntaskan skripsi.'
      : 'Juragan, aku sudah kerja. Dari gaji pertama, akhirnya bisa kutebus jam tangan yang dulu kugadaikan buat bayar kos.';
  }
  return { text, sender: t.name, roomIndex, residents: [t], satisfaction: 2, rating: 0 };
}

export function alumniWedding(st: GameState) {
  const sp = st.story;
  if (!sp || st.day - (sp.lastKosMomentDay ?? -10) < 3) return;
  const guest = sp.alumni?.find(a => a.reason === 'pindah_baik' && a.archetype === 'karyawan' &&
    a.visit?.completed && a.visit.kind === 'reuni' && st.day >= a.visit.day + 14 &&
    a.weddingLetterDay === undefined && !st.rooms.some(r => r.tenant?.name === a.name));
  if (!guest) return;
  guest.weddingLetterDay = st.day;
  return { text: 'Juragan, aku menikah bulan depan! Masih ingat sarapan kita di teras? Nanti mampir, ya. Kursi keluarga sudah kusiapkan.',
    sender: guest.name, roomIndex: -1, residents: [], satisfaction: 0, rating: 0.03 };
}

export function leaveNote(st: GameState, t: TenantData, roomId: number) {
  const sp = st.story;
  if (!sp) return;
  const since = t.movedInDay ?? Math.max(1, st.day - t.daysStayed);
  const decisions = sp.tenantDecisionLog?.filter(d => d.tenantName === t.name && d.roomId === roomId &&
    d.day >= since && d.day <= st.day).map(d => d.kind) ?? [];
  const memory = t.dimasGrantedTime || decisions.includes('kasih_tempo')
    ? 'Waktu uang sewa belum cukup, Juragan mau menunggu. Aku ingat itu.'
    : decisions.includes('selesaikan_keluhan') ? 'Terima kasih sudah mendengarkan waktu aku mengeluh soal kamar.'
    : decisions.includes('turunkan_tarif') ? 'Waktu sewanya turun, rasanya lega sekali. Terima kasih, Juragan.'
    : t.storyArcDone && t.storyArcId === 'dimas' ? 'Kalau lihat foto wisuda, aku pasti ingat teras kos ini.'
    : t.storyArcDone && t.storyArcId === 'fajar' ? 'Nanti kalau buka catatan skripsi, aku pasti ingat kamar ini.'
    : 'Sketsa pintu ini kutinggalkan buat Juragan.';
  const opening = t.daysStayed >= 30
    ? 'Sudah ' + t.daysStayed + ' hari aku di sini. Besok pasti aneh rasanya lewat pintu kamar ' + roomId + ' tanpa masuk.'
    : 'Aku pamit dari kamar ' + roomId + ', Juragan.';
  const text = opening + ' ' + memory + ((t.loyalty ?? 50) >= 70 ? ' Kalau lewat sini, boleh mampir lagi, kan?' : '');
  sp.farewellNotes = [...(sp.farewellNotes ?? []).slice(-11), { day: st.day, sender: t.name, text }];
}

type Reward = 'bibit' | 'akrab' | 'warga';
type Choice = readonly [label: string, reward: Reward, memory: string];
type Invitation = {
  id: string;
  title: string;
  prompt: string;
  when?: (st: GameState) => boolean;
  choices: readonly [Choice, Choice];
};
const occupied = (st: GameState) => st.rooms.some(r => r.tenant);
const invitations: Invitation[] = [
  { id: 'gerobak', title: 'Gerobak di ujung gang', prompt: 'Tukang bibit punya sisa semaian. Mau ditanam di mana?', choices: [
    ['Bawa ke kebun', 'bibit', 'Dua bibit tomat pulang di dalam bungkus koran.'],
    ['Bagikan ke warga', 'warga', 'Gang kecil kita sekarang punya kebun bersama di kaleng bekas.'],
  ] },
  { id: 'hujan', title: 'Rintik pertama', when: st => st.weather === 'rain' && occupied(st),
    prompt: 'Hujan turun. Ada jemuran di luar dan tetangga kehujanan di gerbang.', choices: [
      ['Angkat jemuran', 'akrab', 'Baju kerja besok selamat. Ada teh hangat untuk Juragan di teras.'],
      ['Pinjamkan payung', 'warga', 'Payungnya kembali bersama sepiring pisang goreng.'],
    ] },
  { id: 'kucing', title: 'Tamu berkumis', when: st => !st.hasPetCat,
    prompt: 'Seekor kucing tidur di kardus bibit. Ada pita kecil di lehernya.', choices: [
      ['Cari pemiliknya', 'warga', 'Anak tetangga berlari memeluk si Oyen. Rupanya sudah dicari sejak pagi.'],
      ['Pindahkan bibitnya', 'bibit', 'Oyen tidur sampai sore. Bibit tomatnya juga selamat.'],
    ] },
  { id: 'bakar', title: 'Bakar-bakar di teras', when: occupied, prompt: 'Bara sudah merah. Jagung terakhir buat siapa?', choices: [
    ['Anak kos yang lembur', 'akrab', 'Sepulang kerja, mereka menemukan jagung hangat dibungkus daun.'],
    ['Bapak di pos ronda', 'warga', 'Pos ronda mendadak ramai oleh cerita masa kecil.'],
  ] },
  { id: 'pasar', title: 'Lampion pasar malam', prompt: 'Panitia butuh bantuan menyiapkan lapak malam ini.', choices: [
    ['Pasang lampion', 'warga', 'Anak-anak bertepuk tangan saat lampion pertama menyala.'],
    ['Tata lapak tanaman', 'bibit', 'Sebagai ucapan terima kasih, penjual menyelipkan bibit tomat.'],
  ] },
  { id: 'danau', title: 'Botol dari danau', prompt: 'Ada peta kecil dan benih dalam botol di dermaga.', choices: [
    ['Semai benih', 'bibit', 'Catatan di balik peta ternyata petunjuk menanam tomat.'],
    ['Telusuri petanya', 'warga', 'Peta itu milik anak-anak RT. Permainan mencari harta mereka bisa lanjut lagi.'],
  ] },
  { id: 'rapi', title: 'Teras teladan', when: occupied, prompt: 'Pak RT berkeliling mencari ide untuk lomba kebersihan.', choices: [
    ['Tunjukkan rak sepatu', 'warga', 'Pak RT memotret susunan rak untuk dicontoh warga.'],
    ['Ajak beres-beres', 'akrab', 'Sambil menyapu, anak kos menemukan sandal yang lama hilang.'],
  ] },
  { id: 'damai', title: 'Dua lagu, satu teras', when: st => st.rooms.filter(r => r.tenant).length >= 2,
    prompt: 'Dua penghuni beda selera musik. Keduanya ingin latihan di teras.', choices: [
      ['Atur jadwal bergantian', 'akrab', 'Mereka sepakat bergantian dan saling bantu menyetem gitar.'],
      ['Ajak duet di acara RT', 'warga', 'Dua lagu jadi satu medley. Pak RT minta mereka tampil lagi.'],
    ] },
];

export const benefits: Record<Reward, string> = { bibit: '2 bibit tomat', akrab: '+3 kepuasan penghuni', warga: '+2 reputasi' };

export function todayInvitation(st: GameState) {
  const offer = st.story?.courtyard;
  if (st.testMode || !offer || offer.answered || offer.day !== st.day) return;
  return invitations.find(item => item.id === offer.kind);
}

export function offerInvitation(st: GameState, random = Math.random) {
  const sp = st.story;
  if (!sp || st.testMode || st.day < 4 || sp.lastKosMomentDay === st.day ||
      (sp.courtyard && st.day < sp.courtyard.nextDay)) return;
  const pool = invitations.filter(item => item.id !== sp.courtyard?.kind && (!item.when || item.when(st)));
  const pick = pool[Math.floor(random() * pool.length)];
  if (!pick) return;
  sp.courtyard = { day: st.day, kind: pick.id, nextDay: st.day + 3 + Math.floor(random() * 3) };
  return pick;
}

type Host = {
  adjustReputation(delta: number): void;
  adjustTenantSatisfaction(t: TenantData, delta: number): void;
};

export function answerInvitation(st: GameState, host: Host, day: number, kind: string, choice: number) {
  const sp = st.story;
  const item = todayInvitation(st);
  if (!sp?.courtyard || !item || day !== st.day || item.id !== kind || (choice !== 0 && choice !== 1)) return;
  const [, reward, text] = item.choices[choice];
  if (reward === 'akrab' && !occupied(st)) return;
  sp.courtyard.answered = true;
  if (reward === 'bibit') {
    const stock = ensureLeftLotGarden(st).seedStock ??= {};
    stock.tomat = (stock.tomat ?? 0) + 2;
  } else if (reward === 'warga') host.adjustReputation(2);
  else for (const room of st.rooms) if (room.tenant) host.adjustTenantSatisfaction(room.tenant, 3);
  sp.kosMoments = [...(sp.kosMoments ?? []).slice(-7), { day, sender: item.title, text }];
  return text;
}
