import { formatRp } from '../../data/data.ts';

export interface PauseMenuInput {
  day: number;
  level: number;
  rating: number;
  money: number;
  /** Mode Tes aktif (hanya mungkin di build dev). */
  testMode?: boolean;
  lastSavedClockText?: string;
}

export interface PauseMenuText {
  day: string;
  level: string;
  money: string;
  saveNote: string;
  showExitTest: boolean;
}

/** Text shown in the pause overlay. */
export function pauseMenuText(input: PauseMenuInput): PauseMenuText {
  return {
    day: `Hari ${input.day}`,
    level: `Lv.${input.level} · ★${input.rating.toFixed(1)}`,
    money: formatRp(input.money),
    saveNote: input.testMode
      ? 'Mode Tes aktif — progres tes hanya di memori & tidak menimpa save asli.'
      : input.lastSavedClockText
        ? `Tersimpan otomatis · terakhir pukul ${input.lastSavedClockText}. Dimuat lagi di tempat yang sama.`
        : 'Tersimpan otomatis · Dimuat lagi di tempat yang sama.',
    showExitTest: Boolean(input.testMode),
  };
}
