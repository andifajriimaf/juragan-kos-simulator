// Skala ukuran HUD (Kecil / Normal / Besar) — terpisah dari ukuran teks UI.
// Disimpan di localStorage; diterapkan lewat class di body + variabel --ui-hud-scale.

export type HudSizeId = 'kecil' | 'normal' | 'besar';

export const HUD_SIZE_KEY = 'juragan_kos_hud_size_v1';

export interface HudSizePreset {
  id: HudSizeId;
  label: string;
  scale: number;
}

export const HUD_SIZES: Record<HudSizeId, HudSizePreset> = {
  kecil: { id: 'kecil', label: 'Kecil', scale: 0.9 },
  normal: { id: 'normal', label: 'Normal', scale: 1 },
  besar: { id: 'besar', label: 'Besar', scale: 1.12 },
};

export const HUD_SIZE_ORDER: HudSizeId[] = ['kecil', 'normal', 'besar'];

export function isHudSizeId(value: unknown): value is HudSizeId {
  return value === 'kecil' || value === 'normal' || value === 'besar';
}

export function getHudSizeId(storage?: Pick<Storage, 'getItem'>): HudSizeId {
  try {
    const raw = storage?.getItem(HUD_SIZE_KEY);
    if (isHudSizeId(raw)) return raw;
  } catch {
    // storage bisa diblokir → default normal
  }
  return 'normal';
}

export function setHudSize(id: HudSizeId, storage?: Pick<Storage, 'setItem'>): void {
  try {
    storage?.setItem(HUD_SIZE_KEY, id);
  } catch {
    // abaikan
  }
}

export function applyHudSizeToBody(
  id: HudSizeId,
  target?: Pick<DOMTokenList, 'remove' | 'add'>
): void {
  if (!target) return;
  target.remove('hud-size-kecil', 'hud-size-besar');
  if (id === 'kecil') target.add('hud-size-kecil');
  else if (id === 'besar') target.add('hud-size-besar');
}
