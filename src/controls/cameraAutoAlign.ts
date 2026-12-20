// Auto-align kamera ke sudut target (dipakai saat kamera otomatis membidik arah
// tertentu) + orbit kamera lewat tombol Q/R (isometrik) atau panah kiri/kanan
// (third-person). Dipisah dari PlayerControls; hanya menulis angka di host.

import type { CameraMode } from './camera';

/** Bagian PlayerControls yang dibaca & ditulis langkah auto-align kamera. */
export interface CameraAutoAlignHost {
  readonly keys: ReadonlySet<string>;
  readonly cameraMode: CameraMode;
  autoYawTarget: number | null;
  autoPitchTarget: number | null;
  isoYaw: number;
  isoPitch: number;
  yaw: number;
}

export function updateCameraAutoAlign(host: CameraAutoAlignHost, dt: number): void {
  if (host.autoYawTarget !== null) {
    const curYaw = host.cameraMode === 'isometric' ? host.isoYaw : host.yaw;
    let diff = host.autoYawTarget - curYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const step = diff * Math.min(1, dt * 6.5);
    if (host.cameraMode === 'isometric') host.isoYaw += step;
    else host.yaw += step;
    if (Math.abs(diff) < 0.02) {
      if (host.cameraMode === 'isometric') host.isoYaw = host.autoYawTarget;
      else host.yaw = host.autoYawTarget;
      host.autoYawTarget = null;
    }
  }
  if (host.autoPitchTarget !== null && host.cameraMode === 'isometric') {
    const pDiff = host.autoPitchTarget - host.isoPitch;
    host.isoPitch += pDiff * Math.min(1, dt * 6.5);
    if (Math.abs(pDiff) < 0.015) {
      host.isoPitch = host.autoPitchTarget;
      host.autoPitchTarget = null;
    }
  }

  if (host.cameraMode === 'isometric') {
    if (host.keys.has('KeyQ')) host.isoYaw -= 1.8 * dt;
    if (host.keys.has('KeyR')) host.isoYaw += 1.8 * dt;
  } else {
    if (host.keys.has('ArrowLeft')) host.yaw += 2.0 * dt;
    if (host.keys.has('ArrowRight')) host.yaw -= 2.0 * dt;
  }
}
