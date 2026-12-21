// Riwayat percakapan dialog NPC (maks 6 bubble) & pelipatan pilihan dialog
// agar tidak menumpuk di HP landscape pendek (UX-98, UX-99). Murni & bisa dites.

export interface DialogueHistoryLine {
  speaker: string;
  text: string;
}

export const DIALOGUE_HISTORY_LIMIT = 6;
/** Jumlah pilihan yang langsung tampil; sisanya dilipat di balik "Pilihan lain". */
export const DIALOGUE_VISIBLE_CHOICES = 3;

export function pushDialogueHistory(
  history: DialogueHistoryLine[],
  speaker: string,
  text: string,
  limit: number = DIALOGUE_HISTORY_LIMIT
): void {
  const last = history[history.length - 1];
  // Baris yang sama persis (dibuka ulang / satu dialog) tidak dobel.
  if (last && last.speaker === speaker && last.text === text) return;
  history.push({ speaker, text });
  while (history.length > limit) history.shift();
}

export function clearDialogueHistory(history: DialogueHistoryLine[]): void {
  history.length = 0;
}

/** Pecah pilihan dialog: 3 utama, sisanya dilipat. */
export function splitDialogueChoices<T>(
  choices: readonly T[],
  visible: number = DIALOGUE_VISIBLE_CHOICES
): { primary: readonly T[]; extra: readonly T[] } {
  if (choices.length <= visible) return { primary: choices, extra: [] };
  return { primary: choices.slice(0, visible), extra: choices.slice(visible) };
}
