// Progres level & XP untuk HUD (UX-23, P4-16, P4-17).
//
// XP dihitung dari jumlah misi bab aktif yang tercapai (mis. 2/5 misi selesai) karena
// level Juragan = bab cerita yang sedang berjalan. P4-16 menjelaskan aturan ini di UI;
// P4-17 memakai kunci progres (`missionProgress`) supaya XP tidak pernah turun ketika
// kondisi misi berubah (rating turun, penghuni keluar, saldo terpakai).

import type { GameState } from '../../types.ts';
import { getActiveChapter, getCurrentPlayerLevel, MAX_STORY_LEVEL } from '../../story/story.ts';
import { summarizeChapterMissions } from './missionProgress.ts';

/** P4-16: penjelasan singkat aturan XP (untuk HUD/tooltip). */
export const XP_RULE_SHORT = 'XP = jumlah misi bab ini yang tercapai (bukan uang)';

/** P4-16: penjelasan lengkap aturan XP untuk modal Level & Misi. */
export const XP_RULE_LONG =
  'XP bukan mata uang dan tidak bisa dibelanjakan: setiap misi bab yang tercapai menambah 1 XP. ' +
  'Level naik saat semua misi bab centang (✓) lalu bonusnya kamu klaim. Misi yang pernah tercapai ' +
  'tetap terhitung walau kondisinya berubah (mis. rating turun atau penghuni keluar).';

export interface LevelXpProgress {
  level: number;
  xp: number;
  xpMax: number;
  percent: number;
  /** Teks ringkas untuk HUD, mis. "XP 2/5" atau "MAX". */
  label: string;
  maxLevel: boolean;
  /** P4-16: kalimat penjelas cara XP dihitung (aria/tooltip). */
  explain: string;
  /** Berapa misi bab ini yang selesai karena pernah tercapai (P4-17). */
  latched: number;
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
      explain: `Level maksimal ${MAX_STORY_LEVEL}. Lanjutkan dengan target akhir di HP → Tugas.`,
      latched: 0,
    };
  }
  const summary = summarizeChapterMissions(state, active);
  const total = summary.total;
  const done = summary.done;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  const latchedNote =
    summary.latched > 0 ? ` · ${summary.latched} misi tetap dihitung karena pernah tercapai` : '';
  return {
    level,
    xp: done,
    xpMax: total,
    percent,
    label: `XP ${done}/${total}`,
    maxLevel: false,
    explain: `Level ${level}: ${done} dari ${total} misi bab ini tercapai${latchedNote}. ${XP_RULE_SHORT}.`,
    latched: summary.latched,
  };
}
