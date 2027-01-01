import type { BgmPhase } from './bgmScore.ts';
import type { AmbienceZone } from './ambience.ts';
import { getSeasonForDay, type SeasonId } from '../game/core/seasons.ts';
import { SEASONAL_FESTIVAL_DAY } from '../story/events.ts';

// Motif "Pulang ke RT 04". Dua ketukan kosong memberi ruang untuk jawaban.
const signature = [0, 4, 9, 7, null, 2, 0, null] as const;
const tonic = { morning: 67, day: 72, market: 72, sunset: 65, left_lot: 67, night: 62, rain: 69, snow: 65 };
const hz = (n: number) => n === 0 ? 0 : 440 * 2 ** ((n - 69) / 12);
export function signatureNote(phase: BgmPhase, step: number) {
  const interval = signature[step];
  if (interval == null) return 0;
  return hz(tonic[phase] + (phase === 'rain' && interval === 4 ? 3 : interval));
}

export const rewardNotes = {
  rent: [72, 76, 81, 79].map(hz),
  harvest: [64, 69, 67].map(hz),
  fish: [67, 71, 76, 74, 79].map(hz),
  trophy: [67, 71, 76, 74, 69, 79].map(hz),
  level: [72, 76, 81, 79, 74, 84].map(hz),
};

// Lagu kedua tiap zona, delapan birama. Susun semua frekuensi sekali saat modul dimuat.
const harmony = [
  [48,55,64,69], [50,57,65,72], [52,59,64,67], [53,60,69,72],
  [55,62,67,71], [45,52,60,67], [50,57,62,69], [48,55,64,71],
].map(chord => chord.map(hz));
function song(bars: number[], notes: number[]) {
  return { chords: bars.map(i => harmony[i]), notes: notes.map(hz) };
}
export const villageSongs = {
  kos: song([3,2,1,0,5,3,4,0], [
    69,72,76,0, 71,67,64,0, 65,69,72,74, 72,0,67,0,
    69,72,76,79, 77,0,72,69, 71,74,67,0, 64,0,60,0,
  ]),
  market: song([5,3,0,4,1,2,3,4], [
    69,76,0,72, 77,76,72,69, 67,72,76,0, 74,71,0,67,
    69,74,77,76, 79,0,76,71, 72,69,65,69, 67,74,71,0,
  ]),
  left_lot: song([2,7,4,6,2,7,6,4], [
    64,0,71,74, 72,0,67,0, 71,74,79,0, 76,74,69,0,
    67,0,64,71, 72,76,0,67, 69,0,74,0, 71,67,0,0,
  ]),
  festival: song([0,0,3,4,5,1,4,0], [
    72,76,81,79, 0,74,72,0, 77,72,69,72, 74,79,0,74,
    76,72,69,76, 77,74,69,0, 71,74,79,81, 79,76,72,0,
  ]),
};

export class VillageArrangement {
  season: SeasonId = 'spring';
  chapters = 0;
  festival = false;
  private day = 0;
  private motion = 0;
  active = false;

  update(dt: number, day: number, chapters: number, moving: boolean) {
    if (day !== this.day) {
      this.day = day;
      const season = getSeasonForDay(day);
      this.season = season.id;
      this.festival = season.dayInSeason === SEASONAL_FESTIVAL_DAY;
    }
    this.chapters = chapters;
    // Tahan suasana saat pemain hanya menyentuh joystick sebentar.
    this.motion = Math.max(0, Math.min(1, this.motion + Math.min(dt, 0.25) * (moving ? 0.8 : -0.18)));
    if (this.motion >= 0.9) this.active = true;
    if (this.motion <= 0.1) this.active = false;
  }

  songAt(step: number, zone: AmbienceZone, festival = this.festival) {
    if (festival && step < 32) return villageSongs.festival;
    if (step >= 96 && step < 128) return villageSongs[zone];
    return null;
  }
}
