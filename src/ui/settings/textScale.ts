// Skala ukuran teks UI (aksesibilitas). Disimpan di localStorage agar tidak
// menambah ukuran save dan langsung berlaku di semua layar.

export type TextScaleId = 'kecil' | 'normal' | 'besar';

export const TEXT_SCALE_KEY = 'juragan_kos_text_scale_v1';

export interface TextScalePreset {
  id: TextScaleId;
  label: string;
  scale: number;
}

export const TEXT_SCALES: Record<TextScaleId, TextScalePreset> = {
  kecil: { id: 'kecil', label: 'Kecil', scale: 0.9 },
  normal: { id: 'normal', label: 'Normal', scale: 1 },
  besar: { id: 'besar', label: 'Besar', scale: 1.15 },
};

export const TEXT_SCALE_ORDER: TextScaleId[] = ['kecil', 'normal', 'besar'];

export function isTextScaleId(value: unknown): value is TextScaleId {
  return value === 'kecil' || value === 'normal' || value === 'besar';
}

export function getTextScaleId(storage?: Pick<Storage, 'getItem'>): TextScaleId {
  try {
    const raw = storage?.getItem(TEXT_SCALE_KEY);
    if (isTextScaleId(raw)) return raw;
  } catch {
    // storage bisa diblokir (mode privat iOS) — pakai default
  }
  return 'normal';
}

export function setTextScale(id: TextScaleId, storage?: Pick<Storage, 'setItem'>): void {
  try {
    storage?.setItem(TEXT_SCALE_KEY, id);
  } catch {
    // abaikan
  }
}

export function applyTextScaleToBody(id: TextScaleId, target?: Pick<DOMTokenList, 'remove' | 'add'>): void {
  if (!target) return;
  target.remove('text-scale-kecil', 'text-scale-besar');
  if (id === 'kecil') target.add('text-scale-kecil');
  else if (id === 'besar') target.add('text-scale-besar');
}
