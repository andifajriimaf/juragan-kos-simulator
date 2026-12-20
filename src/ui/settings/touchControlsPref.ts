// Preferensi kontrol sentuh HP: getar haptik (Vibration API, aman di iOS Safari)
// & tata letak tangan kanan/kiri (tukar sisi joystick, tombol lari, dan HP Juragan).

export const HAPTICS_STORAGE_KEY = 'juragan_kos_haptics_v1';
export const HANDEDNESS_STORAGE_KEY = 'juragan_kos_handedness_v1';

export type ControlHandedness = 'right' | 'left';
export type HapticKind = 'tap' | 'light' | 'success' | 'warn';

const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 8,
  light: 12,
  success: [14, 36, 18],
  warn: [20, 30, 20],
};

function defaultStorage(): Storage | undefined {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    return undefined;
  }
}

export function getHapticsEnabled(storage: Storage | undefined = defaultStorage()): boolean {
  try {
    const raw = storage?.getItem(HAPTICS_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean, storage: Storage | undefined = defaultStorage()): void {
  try {
    storage?.setItem(HAPTICS_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

/** Getaran halus saat interaksi mobile (otomatis no-op di iOS Safari / desktop tanpa navigator.vibrate). */
export function triggerHaptic(kind: HapticKind = 'tap', storage: Storage | undefined = defaultStorage()): void {
  if (!getHapticsEnabled(storage)) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(HAPTIC_PATTERNS[kind]);
    }
  } catch {
    // ignore unsupported or blocked vibration
  }
}

export function getControlHandedness(storage: Storage | undefined = defaultStorage()): ControlHandedness {
  try {
    const raw = storage?.getItem(HANDEDNESS_STORAGE_KEY);
    return raw === 'left' ? 'left' : 'right';
  } catch {
    return 'right';
  }
}

export function setControlHandedness(mode: ControlHandedness, storage: Storage | undefined = defaultStorage()): void {
  try {
    storage?.setItem(HANDEDNESS_STORAGE_KEY, mode === 'left' ? 'left' : 'right');
  } catch {
    // ignore storage errors
  }
}

export function applyControlHandednessToBody(
  mode: ControlHandedness,
  classList?: Pick<DOMTokenList, 'toggle'>
): void {
  const target = classList ?? (typeof document !== 'undefined' ? document.body?.classList : undefined);
  target?.toggle('controls-left-handed', mode === 'left');
}
