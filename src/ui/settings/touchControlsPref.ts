// Preferensi kontrol sentuh HP: getar haptik (Vibration API, aman di iOS Safari)
// & tata letak tangan kanan/kiri (tukar sisi joystick, tombol lari, dan HP Juragan).

export const HAPTICS_STORAGE_KEY = 'juragan_kos_haptics_v1';
export const HANDEDNESS_STORAGE_KEY = 'juragan_kos_handedness_v1';
export const CAMERA_SENSITIVITY_STORAGE_KEY = 'juragan_kos_cam_sens_v1';
export const JOYSTICK_SIZE_STORAGE_KEY = 'juragan_kos_joy_size_v1';

export type ControlHandedness = 'right' | 'left';
export type JoystickSizePreset = 'compact' | 'normal' | 'large';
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

export function clampCameraSensitivity(val: number): number {
  if (!Number.isFinite(val)) return 1.0;
  return Math.round(Math.max(0.6, Math.min(1.6, val)) * 10) / 10;
}

export function getCameraSensitivity(storage: Storage | undefined = defaultStorage()): number {
  try {
    const raw = storage?.getItem(CAMERA_SENSITIVITY_STORAGE_KEY);
    if (raw === null || raw === undefined || raw === '') return 1.0;
    return clampCameraSensitivity(Number(raw));
  } catch {
    return 1.0;
  }
}

export function setCameraSensitivity(val: number, storage: Storage | undefined = defaultStorage()): number {
  const clamped = clampCameraSensitivity(val);
  try {
    storage?.setItem(CAMERA_SENSITIVITY_STORAGE_KEY, clamped.toFixed(1));
  } catch {
    // ignore storage errors
  }
  return clamped;
}

export function getJoystickSize(storage: Storage | undefined = defaultStorage()): JoystickSizePreset {
  try {
    const raw = storage?.getItem(JOYSTICK_SIZE_STORAGE_KEY);
    if (raw === 'compact' || raw === 'large') return raw;
    return 'normal';
  } catch {
    return 'normal';
  }
}

export function setJoystickSize(size: JoystickSizePreset, storage: Storage | undefined = defaultStorage()): void {
  try {
    storage?.setItem(JOYSTICK_SIZE_STORAGE_KEY, size);
  } catch {
    // ignore storage errors
  }
}

export function applyJoystickSizeToBody(
  size: JoystickSizePreset,
  classList?: Pick<DOMTokenList, 'toggle'>
): void {
  const target = classList ?? (typeof document !== 'undefined' ? document.body?.classList : undefined);
  target?.toggle('joy-size-compact', size === 'compact');
  target?.toggle('joy-size-large', size === 'large');
}
