import type { GameState } from '../types.ts';
import type { SeasonId } from '../game/core/seasons.ts';
import { getSeasonalFestivalForDay } from './events.ts';

export const activities = {
  spring: { title: 'Kebun Bunga RT', stamp: '🌻', hint: 'Ketuk pot untuk mengganti bunga. Samakan baris bawah dengan contoh.' },
  summer: { title: 'Pasangan 17-an', stamp: '🏅', hint: 'Buka dua kartu bergambar sama. Jika berbeda, ketuk lagi untuk mencoba pasangan baru.' },
  autumn: { title: 'Timbangan Bu Dewi', stamp: '🌽', hint: 'Pilih hasil panen sesuai berat pesanan. Ketuk lagi untuk mengembalikan.' },
  winter: { title: 'Warung Wedang', stamp: '🍵', hint: 'Ketuk bahan dari kiri ke kanan sesuai pesanan. Buat tiga gelas untuk warga.' },
} as const;

const flowers = ['🌻','🌷','🌼','🌺'];
const fair = ['🎈','🏆','🚲','🥁'];
const harvest = ['🌽','🍅','🥕','🥬','🍠','🥔','🌶️','🍆'];
const ingredients = ['🫚 Jahe','🍯 Madu','🍋 Jeruk','🌿 Serai'];
function shuffle(values: number[]) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

export function festivalBoard(season: SeasonId) {
  const order = shuffle([0,1,2,3]);
  const pots = order.map(n => (n + 1 + Math.floor(Math.random() * 3)) % 4);
  const deck = shuffle([0,1,2,3,0,1,2,3]);
  const weights = shuffle([1,2,3,4,5,6,7,8]);
  const target = 12 + Math.floor(Math.random() * 6);
  const recipes = [[0,1,3],[2,0,1],[3,2,0]].map(row => row.map(i => order[i]));
  const chosen = new Set<number>();
  let open: number[] = [];
  let cups = 0;
  let step = 0;
  let note = '';
  const weight = () => weights.reduce((sum, n, i) => sum + (chosen.has(i) ? n : 0), 0);
  function view() {
    const tile = (label: string, selected = false, locked = false) => ({ label, selected, locked });
    switch (season) {
      case 'spring': return {
        goal: order.map(i => flowers[i]).join('　'), done: pots.every((n,i) => n === order[i]),
        tiles: pots.map((n,i) => tile(flowers[n], n === order[i])),
      };
      case 'summer': return {
        goal: chosen.size / 2 + ' dari 4 pasangan', done: chosen.size === 8,
        tiles: deck.map((n,i) => tile(chosen.has(i) || open.includes(i) ? fair[n] : '?', chosen.has(i), chosen.has(i))),
      };
      case 'autumn': return {
        goal: weight() + ' / ' + target + ' kg' + (weight() > target ? ' · Kurangi muatan' : ''), done: weight() === target,
        tiles: weights.map((n,i) => tile(harvest[i] + ' ' + n + ' kg', chosen.has(i))),
      };
      case 'winter': return {
        goal: cups === 3 ? 'Tiga gelas siap!' : 'Gelas ' + (cups + 1) + '/3 · ' +
          recipes[cups].map((n,i) => (i < step ? '✓ ' : '') + ingredients[n]).join(' → ') + note,
        done: cups === 3, tiles: ingredients.map(label => tile(label)),
      };
    }
  }
  function tap(index: number) {
    const current = view();
    if (current.done || !Number.isInteger(index) || !current.tiles[index] || current.tiles[index].locked) return;
    if (season === 'spring') pots[index] = (pots[index] + 1) % 4;
    if (season === 'summer') {
      if (open.length === 2) open = [];
      if (open.includes(index)) return;
      open.push(index);
      if (open.length === 2 && deck[open[0]] === deck[index]) {
        open.forEach(i => chosen.add(i));
        open = [];
      }
    }
    if (season === 'autumn') {
      if (chosen.has(index)) chosen.delete(index);
      else chosen.add(index);
    }
    if (season === 'winter') {
      note = '';
      if (recipes[cups][step] !== index) { note = ' · Coba bahan berikutnya'; return; }
      if (++step === 3) { cups++; step = 0; }
    }
  }
  return { view, tap };
}

export function awardStamp(st: GameState, key: string) {
  const today = getSeasonalFestivalForDay(st.day);
  const sp = st.story;
  if (!today || today.seasonCycleKey !== key || !sp?.seenSeasonalFestivals?.includes(key)) return false;
  const season = today.festival.season;
  if (sp.festivalStamps?.[season] === key) return false;
  sp.festivalStamps = { ...sp.festivalStamps, [season]: key };
  return true;
}
