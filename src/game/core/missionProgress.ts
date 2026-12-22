// Progres misi bab cerita (P4-16 & P4-17).
//
// P4-16: XP Juragan = jumlah misi bab aktif yang tercapai (bukan mata uang, tidak
// dipakai untuk belanja). Label HUD `XP 2/5` berarti 2 dari 5 misi bab ini selesai.
// P4-17: begitu sebuah misi pernah tercapai, hasilnya dikunci (latch) di save supaya
// centang & XP tidak turun lagi ketika kondisinya berubah (rating turun, penghuni
// keluar, saldo terpakai, dsb). Ini pure logic, tanpa DOM/Three.js.

import type { GameState } from '../../types.ts';
import type { StoryChapter, StoryMission } from '../../story/story.ts';
import { ensureStoryProgress } from '../../story/story.ts';

/** Batas jumlah ID misi yang disimpan agar save tetap ringkas. */
export const MISSION_LATCH_MAX = 260;

/** Daftar ID misi yang pernah tercapai (disimpan di `state.story.missionDoneLatch`). */
export function getMissionLatch(state: GameState): string[] {
  const sp = ensureStoryProgress(state);
  sp.missionDoneLatch ??= [];
  return sp.missionDoneLatch;
}

/** Apakah misi ini pernah tercapai (dan karenanya tetap dihitung selesai). */
export function isMissionLatched(state: GameState, missionId: string): boolean {
  return getMissionLatch(state).includes(missionId);
}

/** Kunci misi bab yang saat ini tercapai. Mengembalikan jumlah misi baru yang dikunci. */
export function latchChapterMissions(state: GameState, chapter: StoryChapter): number {
  const latch = getMissionLatch(state);
  let added = 0;
  for (const mission of chapter.missions) {
    if (latch.includes(mission.id)) continue;
    if (!mission.isDone(state)) continue;
    latch.push(mission.id);
    added += 1;
  }
  if (added > 0 && latch.length > MISSION_LATCH_MAX) {
    latch.splice(0, latch.length - MISSION_LATCH_MAX);
  }
  return added;
}

/** Misi dianggap selesai bila kondisinya sekarang terpenuhi ATAU pernah tercapai. */
export function isMissionDone(state: GameState, mission: StoryMission): boolean {
  if (isMissionLatched(state, mission.id)) return true;
  return mission.isDone(state);
}

/** Apakah misi ini selesai hanya karena pernah tercapai (kondisi sekarang bisa sudah berubah). */
export function isMissionLatchedOnly(state: GameState, mission: StoryMission): boolean {
  return isMissionLatched(state, mission.id) && !mission.isDone(state);
}

export interface ChapterMissionSummary {
  total: number;
  done: number;
  /** Berapa misi yang selesai karena pernah tercapai (bukan kondisi sekarang). */
  latched: number;
  ready: boolean;
}

/** Ringkas progres misi satu bab sekaligus mengunci misi yang baru tercapai. */
export function summarizeChapterMissions(state: GameState, chapter: StoryChapter): ChapterMissionSummary {
  latchChapterMissions(state, chapter);
  const latch = getMissionLatch(state);
  let done = 0;
  let latched = 0;
  for (const mission of chapter.missions) {
    if (latch.includes(mission.id)) {
      latched += 1;
      done += 1;
      continue;
    }
    if (mission.isDone(state)) done += 1;
  }
  return { total: chapter.missions.length, done, latched, ready: done >= chapter.missions.length };
}

/** Semua misi bab sudah centang (memakai kunci progres agar tidak bisa "batal" lagi). */
export function isChapterReadyToClaim(state: GameState, chapter: StoryChapter): boolean {
  return summarizeChapterMissions(state, chapter).ready;
}

/** Kunci progres untuk misi bab aktif saja (dipanggil dari tick jam & ganti hari). */
export function latchActiveChapterMissions(state: GameState, chapter: StoryChapter | null): number {
  return chapter ? latchChapterMissions(state, chapter) : 0;
}
