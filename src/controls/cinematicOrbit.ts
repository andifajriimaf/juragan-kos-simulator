// Sorotan kamera sinematik (orbit lembut mengelilingi bangunan selama konstruksi).
// Dipisah dari PlayerControls supaya kontrol pemain tidak memegang logika kamera khusus.

import * as THREE from 'three';
import { isReducedMotionActive } from '../ui/settings/motionPref.ts';

interface OrbitState {
  targetX: number;
  targetY: number;
  targetZ: number;
  radius: number;
  height: number;
  elapsed: number;
  duration: number;
}

export class CinematicOrbit {
  private orbit: OrbitState | null = null;
  private readonly pos = new THREE.Vector3();
  private readonly look = new THREE.Vector3();

  /** Mulai orbit sinematik; durasi minimal 0,5 detik. */
  start(
    targetX: number,
    targetY: number,
    targetZ: number,
    radius: number,
    height: number,
    duration: number
  ): void {
    if (isReducedMotionActive()) {
      this.orbit = null;
      return;
    }
    this.orbit = {
      targetX,
      targetY,
      targetZ,
      radius,
      height,
      elapsed: 0,
      duration: Math.max(0.5, duration),
    };
  }

  stop(): void {
    this.orbit = null;
  }

  isActive(): boolean {
    return this.orbit !== null;
  }

  /**
   * Perbarui posisi kamera sinematik. Mengembalikan `true` bila kamera sedang
   * dipegang orbit (pemanggil tidak perlu menjalankan kamera biasa).
   */
  update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    smoothCamPos: THREE.Vector3,
    smoothLookTarget: THREE.Vector3
  ): boolean {
    const c = this.orbit;
    if (!c) return false;
    c.elapsed += dt;
    const t = Math.min(1, c.elapsed / c.duration);
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const angle = -0.42 + ease * 0.84;
    const zoomFactor = 1.08 - ease * 0.14;
    const r = c.radius * zoomFactor;
    this.pos.set(
      c.targetX + Math.sin(angle) * r,
      c.height + Math.sin(ease * Math.PI) * 0.9,
      c.targetZ + Math.cos(angle) * r
    );
    this.look.set(c.targetX, c.targetY, c.targetZ);
    smoothCamPos.lerp(this.pos, Math.min(1, dt * 4.2));
    smoothLookTarget.lerp(this.look, Math.min(1, dt * 5.2));
    camera.position.copy(smoothCamPos);
    camera.lookAt(smoothLookTarget);
    if (t >= 1) this.orbit = null;
    return true;
  }
}
