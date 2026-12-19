// Preset jarak kamera gameplay: dekat, sedang, lebar. Nilainya angka isoZoom
// murni supaya PlayerControls bisa meluncur halus ke jarak target tanpa
// membuat objek baru tiap frame.

import type { CameraDistancePreset } from '../types.ts';

export interface CameraPresetDef {
  id: CameraDistancePreset;
  label: string;
  /** Nilai isoZoom yang dituju (0.55 dekat .. 1.55 lebar). */
  zoom: number;
}

/** Urutan tombol preset di HUD: dekat → sedang → lebar. */
export const CAMERA_PRESETS: readonly CameraPresetDef[] = [
  { id: 'dekat', label: 'Dekat', zoom: 0.58 },
  { id: 'sedang', label: 'Sedang', zoom: 1.0 },
  { id: 'lebar', label: 'Lebar', zoom: 1.55 },
];

export const DEFAULT_CAMERA_PRESET: CameraDistancePreset = 'sedang';

export function isCameraDistancePreset(value: unknown): value is CameraDistancePreset {
  return value === 'dekat' || value === 'sedang' || value === 'lebar';
}

/** Nilai isoZoom untuk preset; preset tak dikenal jatuh ke jarak sedang (1.0). */
export function cameraPresetZoom(preset: CameraDistancePreset): number {
  for (let i = 0; i < CAMERA_PRESETS.length; i++) {
    if (CAMERA_PRESETS[i].id === preset) return CAMERA_PRESETS[i].zoom;
  }
  return 1.0;
}

/** Preset terdekat dari nilai zoom bebas (dipakai kalau save belum punya pilihan). */
export function nearestCameraPreset(zoom: number): CameraDistancePreset {
  let best = CAMERA_PRESETS[0];
  let bestDiff = Math.abs(zoom - best.zoom);
  for (let i = 1; i < CAMERA_PRESETS.length; i++) {
    const diff = Math.abs(zoom - CAMERA_PRESETS[i].zoom);
    if (diff < bestDiff) {
      best = CAMERA_PRESETS[i];
      bestDiff = diff;
    }
  }
  return best.id;
}
