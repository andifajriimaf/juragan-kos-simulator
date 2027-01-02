import type { GameState } from '../types.ts';
import { ensureStoryProgress } from './story.ts';

export type Path = 'duel' | 'team';
export interface SomadRecord {
  wins: number;
  projects: number;
  nextDay: number;
  result?: string;
  active?: {
    path: Path;
    start: number;
    theme: number;
    baseline: number;
    points: number;
    checked: number;
    advanced?: boolean;
  };
}

const themes = [
  { title: 'Teras Melati', line: 'Saya rapikan teras buat menyambut calon penghuni. Bagaimana halamanmu?', goal: 'Bersihkan semua sampah halaman dan teras' },
  { title: 'Malam nyaman', line: 'Lampu dan WiFi saya cek sebelum malam. Kita adu kesiapan kamar, yuk!', goal: 'Pastikan WiFi dan semua lampu kamar berfungsi' },
  { title: 'Penghuni betah', line: 'Saya mulai dengarkan keluhan anak kos. Coba lihat siapa yang lebih perhatian.', goal: 'Jaga rata-rata kepuasan penghuni minimal 75%' },
];

const stories = [
  'Dulu saya takut kos keluarga saya kosong. Makanya saya sering pamer.',
  'Ayahmu pernah meminjamkan perkakas waktu atap Melati bocor. Saya belum lupa.',
  'Dulu saya sibuk menghitung kamar yang terisi. Sekarang saya tahu rasanya punya tetangga yang bisa diandalkan.',
];

export function somadRecord(st: GameState): SomadRecord {
  const saved = st.story?.somad;
  const fresh = { wins: 0, projects: 0, nextDay: 4 };
  if (!saved || ![saved.wins, saved.projects, saved.nextDay].every(n => Number.isSafeInteger(n) && n >= 0)) return fresh;
  const a = saved.active;
  if (a && (!['duel', 'team'].includes(a.path) || ![0, 1, 2].includes(a.theme) ||
    ![a.start, a.baseline, a.points, a.checked].every(n => Number.isSafeInteger(n) && n >= 0) ||
    a.start < 4 || a.start > st.day || a.checked < a.start - 1 || a.checked > st.day || a.points > 3)) {
    return { ...saved, active: undefined };
  }
  return saved;
}

function contributions(st: GameState) {
  return (st.story?.passersbyGreetedCount ?? 0) + (st.leftLotGarden?.totalHarvested ?? 0) + (st.leftLotFishing?.totalCaught ?? 0);
}

function ready(st: GameState, theme: number) {
  const occupied = st.rooms.filter(r => r.tenant);
  if (!occupied.length) return false;
  if (theme === 0) return st.trashSpots.every(t => t.roomIndex !== null || !t.active);
  if (theme === 1) return !st.wifiBroken && st.rooms.every(r => !r.lampBroken);
  return occupied.reduce((sum, r) => sum + (r.tenant?.satisfaction ?? 0), 0) >= occupied.length * 75;
}

export function somadView(st: GameState) {
  if (st.testMode || st.story?.kosMelatiBought || st.day < 4) return;
  const record = somadRecord(st);
  const a = record.active;
  const advanced = a ? a.advanced === true : record.wins >= 2;
  const theme = a?.theme ?? Math.floor((st.day - 4) / 5) % themes.length;
  const friendly = !!st.story?.kosMelatiDefeated || record.projects >= 3;
  const topic = themes[theme];
  const line = friendly
    ? ['Terasmu dan teras Melati sama-sama perlu disapu. Kita mulai dari depan, yuk.',
       'Saya cek lampu dan WiFi Melati. Kamu cek di sana, ya. Biar semua bisa istirahat.',
       'Saya ingin belajar darimu. Apa yang bikin anak kos betah?'][theme]
    : record.wins + record.projects > 0
      ? ['Saya penasaran caramu merawat halaman. Teras siapa yang lebih rapi hari ini?',
         'Kamu teliti juga. Bagaimana kalau kali ini kita cek lampu dan WiFi?',
         'Boleh juga caramu mengurus kos. Kita lihat siapa yang paling paham penghuninya.'][theme]
      : topic.line;
  return { record, theme, offer: { ...topic, line }, friendly,
    advanced, ready: ready(st, theme) && (!advanced || st.rooms.every(r => !r.tenant?.complaint || r.tenant.complaint.resolved)), progress: a ? Math.max(0, contributions(st) - a.baseline) : 0,
    canStart: !a && st.day >= record.nextDay };
}

export function startSomad(st: GameState, path: Path): boolean {
  const v = somadView(st);
  if (!v?.canStart || (path !== 'team' && path !== 'duel')) return false;
  ensureStoryProgress(st).somad = { ...v.record, active: {
    advanced: path === 'duel' && v.advanced,
    path, theme: v.theme, start: st.day, baseline: contributions(st), points: 0, checked: st.day - 1,
  }};
  return true;
}

// Score the outgoing day before overnight repairs, litter and new complaints.
export function closeSomadDay(st: GameState) {
  const v = somadView(st);
  const a = v?.record.active;
  if (!v || !a || a.checked >= st.day) return;
  const rec = v.record;
  a.checked = st.day;
  if (a.path === 'duel' && v.ready) a.points++;
  const won = a.path === 'duel' ? a.points >= 2 : v.progress >= 4;
  if (!won && st.day < a.start + 2) return;
  rec.active = undefined;
  rec.nextDay = st.day + 3;
  let message: string;
  if (!won) {
    message = a.path === 'duel' ? 'Kali ini Melati unggul. Lain kali kita tanding lagi, ya!' : 'Kegiatan RT belum selesai. Kita coba lagi kapan-kapan, ya.';
  } else if (a.path === 'duel') {
    rec.wins++;
    message = (v.friendly || rec.wins >= 2 ? 'Kamu menang di ' + v.offer.title + '. Besok ajari saya caranya, ya! ' : 'Saya akui, kamu menang di ' + v.offer.title + '! Anak kosmu boleh bangga. ') + (v.advanced ? '+0,08★' : '+0,05★');
  } else {
    rec.projects++;
    message = (stories[rec.projects - 1] ?? 'Kerja bakti lancar lagi. Terima kasih sudah bantu warga!') + ' +3 kepuasan penghuni · +0,02★';
  }
  rec.result = message;
  return { message, rating: !won ? 0 : a.path === 'duel' ? (v.advanced ? 0.08 : 0.05) : 0.02, happiness: won && a.path === 'team' ? 3 : 0 };
}
