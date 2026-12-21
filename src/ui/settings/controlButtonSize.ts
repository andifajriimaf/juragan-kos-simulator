// Ukuran tombol kontrol sentuh (Kecil / Normal / Besar) — terpisah dari Ukuran
// Joystick & Ukuran HUD. Disimpan di localStorage dan diterapkan lewat class body.

export type ControlButtonSizeId = 'kecil' | 'normal' | 'besar';

export const CONTROL_BUTTON_SIZE_KEY = 'juragan_kos_control_btn_size_v1';

export interface ControlButtonSizePreset {
  id: ControlButtonSizeId;
  label: string;
  scale: number;
}

export const CONTROL_BUTTON_SIZES: Record<ControlButtonSizeId, ControlButtonSizePreset> = {
  kecil: { id: 'kecil', label: 'Kecil', scale: 0.88 },
  normal: { id: 'normal', label: 'Normal', scale: 1 },
  besar: { id: 'besar', label: 'Besar', scale: 1.15 },
};

export const CONTROL_BUTTON_SIZE_ORDER: ControlButtonSizeId[] = ['kecil', 'normal', 'besar'];

export function isControlButtonSizeId(value: unknown): value is ControlButtonSizeId {
  return value === 'kecil' || value === 'normal' || value === 'besar';
}

export function getControlButtonSizeId(
  storage?: Pick<Storage, 'getItem'>
): ControlButtonSizeId {
  try {
    const raw = storage?.getItem(CONTROL_BUTTON_SIZE_KEY);
    if (isControlButtonSizeId(raw)) return raw;
  } catch {
    // storage bisa diblokir → default normal
  }
  return 'normal';
}

export function setControlButtonSize(
  id: ControlButtonSizeId,
  storage?: Pick<Storage, 'setItem'>
): void {
  try {
    storage?.setItem(CONTROL_BUTTON_SIZE_KEY, id);
  } catch {
    // abaikan
  }
}

export function applyControlButtonSizeToBody(
  id: ControlButtonSizeId,
  target?: Pick<DOMTokenList, 'remove' | 'add'>
): void {
  if (!target) return;
  target.remove('ctrl-btn-kecil', 'ctrl-btn-besar');
  if (id === 'kecil') target.add('ctrl-btn-kecil');
  else if (id === 'besar') target.add('ctrl-btn-besar');
}
