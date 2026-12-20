import { formatRp } from '../../data/data.ts';

export interface PauseMenuInput {
  day: number;
  level: number;
  rating: number;
  money: number;
  /** Mode Tes aktif (hanya mungkin di build dev). */
  testMode?: boolean;
  lastSavedClockText?: string;
  lastSavedAtMs?: number;
  nowMs?: number;
}

export interface PauseMenuText {
  day: string;
  level: string;
  money: string;
  saveNote: string;
  showExitTest: boolean;
}

export function formatAutosaveRelative(lastSavedAtMs?: number, nowMs = Date.now()): string | null {
  if (!lastSavedAtMs || !Number.isFinite(lastSavedAtMs)) return null;
  const diffSec = Math.max(0, Math.floor((nowMs - lastSavedAtMs) / 1000));
  if (diffSec < 60) return 'barusan';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  return null;
}

/** Text shown in the pause overlay. */
export function pauseMenuText(input: PauseMenuInput): PauseMenuText {
  const rel = formatAutosaveRelative(input.lastSavedAtMs, input.nowMs);
  const saveNote = input.testMode
    ? 'Mode Tes aktif — progres tes hanya di memori & tidak menimpa save asli.'
    : rel
      ? `Tersimpan otomatis · ${rel}${input.lastSavedClockText ? ` (${input.lastSavedClockText})` : ''}. Dimuat lagi di tempat yang sama.`
      : input.lastSavedClockText
        ? `Tersimpan otomatis · terakhir pukul ${input.lastSavedClockText}. Dimuat lagi di tempat yang sama.`
        : 'Tersimpan otomatis · Dimuat lagi di tempat yang sama.';
  return {
    day: `Hari ${input.day}`,
    level: `Lv.${input.level} · ★${input.rating.toFixed(1)}`,
    money: formatRp(input.money),
    saveNote,
    showExitTest: Boolean(input.testMode),
  };
}
