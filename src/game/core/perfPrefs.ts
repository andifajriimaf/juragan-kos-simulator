// Preferensi performa pemain: batas FPS (otomatis / 30 / 45 / 60) & mode hemat baterai.
// Pure + aman tanpa localStorage agar bisa diuji.

import { GRAPHICS_PRESETS, type GraphicsPresetId } from './graphicsPreset.ts';

export const FPS_CAP_KEY = 'juragan_kos_fps_cap_v1';
export const BATTERY_SAVER_KEY = 'juragan_kos_battery_saver_v1';

/** `auto` mengikuti preset grafis; angka berarti dikunci ke nilai itu. */
export type FpsCap = 'auto' | 30 | 45 | 60;

export const FPS_CAP_ORDER: readonly FpsCap[] = ['auto', 30, 45, 60];

export function parseFpsCap(raw: string | null | undefined): FpsCap {
  if (raw === '30') return 30;
  if (raw === '45') return 45;
  if (raw === '60') return 60;
  return 'auto';
}

export function fpsCapLabel(cap: FpsCap): string {
  return cap === 'auto' ? 'Otomatis' : `${cap} FPS`;
}

export function nextFpsCap(current: FpsCap): FpsCap {
  const idx = FPS_CAP_ORDER.indexOf(current);
  return FPS_CAP_ORDER[(idx + 1) % FPS_CAP_ORDER.length];
}

/**
 * Batas FPS yang benar-benar dipakai loop. Mode hemat baterai selalu memaksa 30
 * agar suhu & konsumsi daya turun, walau pemain memilih 60.
 */
export function resolveFpsTarget(cap: FpsCap, preset: GraphicsPresetId, batterySaver: boolean): 30 | 45 | 60 {
  if (batterySaver) return 30;
  if (cap === 'auto') return GRAPHICS_PRESETS[preset].targetFps;
  return cap;
}

/** Jarak frame minimum (ms) dari batas FPS. */
export function minFrameMsForFps(fps: 30 | 45 | 60): number {
  return Math.round(1000 / fps);
}

function readFlag(storage: Storage | null, key: string): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function getFpsCap(storage: Storage | null): FpsCap {
  if (!storage) return 'auto';
  try {
    return parseFpsCap(storage.getItem(FPS_CAP_KEY));
  } catch {
    return 'auto';
  }
}

export function setFpsCap(storage: Storage | null, cap: FpsCap): void {
  if (!storage) return;
  try {
    storage.setItem(FPS_CAP_KEY, String(cap));
  } catch {
    /* storage diblokir: preferensi tidak tersimpan, game tetap jalan */
  }
}

export function getBatterySaver(storage: Storage | null): boolean {
  return readFlag(storage, BATTERY_SAVER_KEY);
}

export function setBatterySaver(storage: Storage | null, on: boolean): void {
  if (!storage) return;
  try {
    storage.setItem(BATTERY_SAVER_KEY, on ? '1' : '0');
  } catch {
    /* abaikan */
  }
}
