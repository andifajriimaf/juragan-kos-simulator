// Progres level & XP untuk HUD (UX-23). XP dihitung dari progres misi bab aktif
// (mis. 2/5 misi selesai) karena level Juragan = bab cerita yang sedang berjalan.

import type { GameState } from '../../types.ts';
import { getActiveChapter, getCurrentPlayerLevel, MAX_STORY_LEVEL } from '../../story/story.ts';

export interface LevelXpProgress {
  level: number;
  xp: number;
  xpMax: number;
  percent: number;
  /** Teks ringkas untuk HUD, mis. "XP 2/5" atau "MAX". */
  label: string;
  maxLevel: boolean;
}

/** Hitung progres level & XP Juragan dari misi bab aktif (murni, tanpa DOM). */
export function computeLevelXpProgress(state: GameState): LevelXpProgress {
  const active = getActiveChapter(state);
  const level = getCurrentPlayerLevel(state);
  if (!active) {
    return {
      level: MAX_STORY_LEVEL,
      xp: 0,
      xpMax: 0,
      percent: 100,
      label: 'MAX',
      maxLevel: true,
    };
  }
  const total = active.missions.length;
  let done = 0;
  for (let i = 0; i < total; i++) {
    if (active.missions[i].isDone(state)) done += 1;
  }
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  return {
    level,
    xp: done,
    xpMax: total,
    percent,
    label: `XP ${done}/${total}`,
    maxLevel: false,
  };
}
