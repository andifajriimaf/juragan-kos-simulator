// Tampilan HUD: Lengkap / Ringkas / Sembunyi (UX-27). Disimpan di localStorage
// agar tidak menambah ukuran save dan langsung berlaku di semua layar.

export type HudModeId = 'lengkap' | 'ringkas' | 'sembunyi';

export const HUD_MODE_KEY = 'juragan_kos_hud_mode_v1';

export interface HudModePreset {
  id: HudModeId;
  label: string;
  desc: string;
}

export const HUD_MODES: Record<HudModeId, HudModePreset> = {
  lengkap: {
    id: 'lengkap',
    label: 'Lengkap',
    desc: 'Semua panel HUD tampil normal.',
  },
  ringkas: {
    id: 'ringkas',
    label: 'Ringkas',
    desc: 'Hanya jam, saldo, rating/energi, dan tombol penting yang tampil.',
  },
  sembunyi: {
    id: 'sembunyi',
    label: 'Sembunyi',
    desc: 'Semua HUD disembunyikan — tombol kecil untuk menampilkannya lagi tetap tersedia.',
  },
};

export const HUD_MODE_ORDER: HudModeId[] = ['lengkap', 'ringkas', 'sembunyi'];

export function isHudModeId(value: unknown): value is HudModeId {
  return value === 'lengkap' || value === 'ringkas' || value === 'sembunyi';
}

export function getHudModeId(storage?: Pick<Storage, 'getItem'>): HudModeId {
  try {
    const raw = storage?.getItem(HUD_MODE_KEY);
    if (isHudModeId(raw)) return raw;
  } catch {
    // storage bisa diblokir (mode privat iOS) — pakai default
  }
  return 'lengkap';
}

export function setHudMode(id: HudModeId, storage?: Pick<Storage, 'setItem'>): void {
  try {
    storage?.setItem(HUD_MODE_KEY, id);
  } catch {
    // abaikan
  }
}

export function applyHudModeToBody(
  id: HudModeId,
  target?: Pick<DOMTokenList, 'remove' | 'add'>
): void {
  if (!target) return;
  target.remove('hud-mode-ringkas', 'hud-mode-sembunyi');
  if (id === 'ringkas') target.add('hud-mode-ringkas');
  else if (id === 'sembunyi') target.add('hud-mode-sembunyi');
}
