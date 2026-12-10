// Kecepatan efek ketik teks dialog. Disimpan di localStorage supaya tidak
// menambah ukuran save. Bebas dependency agar bisa diuji.

export type TextSpeedId = 'instan' | 'cepat' | 'normal' | 'lambat';

export const TEXT_SPEED_KEY = 'juragan_kos_text_speed_v1';

export interface TextSpeedPreset {
  id: TextSpeedId;
  label: string;
  /** Milidetik per karakter; 0 = teks langsung tampil penuh. */
  msPerChar: number;
}

export const TEXT_SPEEDS: Record<TextSpeedId, TextSpeedPreset> = {
  instan: { id: 'instan', label: 'Instan', msPerChar: 0 },
  cepat: { id: 'cepat', label: 'Cepat', msPerChar: 12 },
  normal: { id: 'normal', label: 'Normal', msPerChar: 24 },
  lambat: { id: 'lambat', label: 'Lambat', msPerChar: 40 },
};

export const TEXT_SPEED_ORDER: TextSpeedId[] = ['instan', 'cepat', 'normal', 'lambat'];

export function isTextSpeedId(value: unknown): value is TextSpeedId {
  return value === 'instan' || value === 'cepat' || value === 'normal' || value === 'lambat';
}

export function getTextSpeedId(storage?: Pick<Storage, 'getItem'>): TextSpeedId {
  try {
    const raw = storage?.getItem(TEXT_SPEED_KEY);
    if (isTextSpeedId(raw)) return raw;
  } catch {
    // storage bisa diblokir (mode privat iOS) — pakai default
  }
  return 'cepat';
}

export function getTextSpeed(storage?: Pick<Storage, 'getItem'>): TextSpeedPreset {
  return TEXT_SPEEDS[getTextSpeedId(storage)];
}

export function setTextSpeed(id: TextSpeedId, storage?: Pick<Storage, 'setItem'>): void {
  try {
    storage?.setItem(TEXT_SPEED_KEY, id);
  } catch {
    // abaikan
  }
}

/**
 * Berapa karakter yang sudah terlihat setelah `elapsedMs`.
 * Selalu minimal 1 karakter supaya tidak ada kotak dialog kosong,
 * dan tidak pernah melebihi panjang teks.
 */
export function visibleChars(elapsedMs: number, totalChars: number, msPerChar: number): number {
  if (totalChars <= 0) return 0;
  if (msPerChar <= 0) return totalChars;
  const shown = Math.floor(elapsedMs / msPerChar) + 1;
  return Math.max(0, Math.min(totalChars, shown));
}

/** Total durasi efek ketik (ms) untuk teks sepanjang ini. */
export function typingDurationMs(totalChars: number, msPerChar: number): number {
  if (totalChars <= 0 || msPerChar <= 0) return 0;
  return (totalChars - 1) * msPerChar;
}
