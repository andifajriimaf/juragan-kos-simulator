import * as THREE from 'three';
import type { FeedbackBurstKind } from './KosWorld.ts';
import { isReducedMotionActive } from '../ui/settings/motionPref.ts';

interface FeedbackParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  age: number;
  life: number;
  spin: number;
}

const FEEDBACK_PALETTE: Readonly<Record<FeedbackBurstKind, readonly number[]>> = {
  cash: [0xfacc15, 0x22c55e, 0xfef08a],
  sparkle: [0x38bdf8, 0xfde047, 0xffffff],
  heart: [0xf43f5e, 0xfb7185, 0xfda4af],
  dust: [0xe7e5e4, 0xd6d3d1, 0xfef3c7],
  alert: [0xef4444, 0xf97316, 0xfef08a],
};

const MAX_POOL_SIZE = 36;

/**
 * Pooled 3D particle system for action feedback (coins, sparkles, hearts, dust, alerts).
 * Reuses Mesh, MeshBasicMaterial, and Vector3 instances to eliminate GC spikes on mobile.
 */
export class FeedbackSystem {
  private readonly active: FeedbackParticle[] = [];
  private readonly pool: FeedbackParticle[] = [];
  private readonly cashGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.022, 8);
  private readonly dustGeo = new THREE.SphereGeometry(0.065, 6, 5);
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.06, 0);

  constructor() {
    for (let i = 0; i < 12; i++) {
      this.pool.push(this.createParticle(this.sparkGeo));
    }
  }

  private createParticle(geo: THREE.BufferGeometry): FeedbackParticle {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
    });
    const mesh = new THREE.Mesh(geo, mat);
    return {
      mesh,
      mat,
      vel: new THREE.Vector3(),
      age: 0,
      life: 0.72,
      spin: 0,
    };
  }

  spawn(
    scene: THREE.Scene,
    pos: THREE.Vector3,
    kind: FeedbackBurstKind,
    isMobileGpu: boolean,
    /** Skala jumlah partikel dari preset grafis (0..1); default 1 (penuh). */
    qualityScale: number = 1
  ): void {
    if (isReducedMotionActive()) return;
    const colors = FEEDBACK_PALETTE[kind];
    const baseCount = isMobileGpu ? 6 : kind === 'dust' ? 10 : 12;
    const safeScale = Number.isFinite(qualityScale) ? Math.max(0.2, Math.min(1, qualityScale)) : 1;
    const count = Math.max(2, Math.round(baseCount * safeScale));
    const geo = kind === 'cash' ? this.cashGeo : kind === 'dust' ? this.dustGeo : this.sparkGeo;

    for (let i = 0; i < count; i++) {
      const p = this.pool.pop() ?? this.createParticle(geo);
      p.mesh.geometry = geo;
      p.mat.color.setHex(colors[i % colors.length]);
      p.mat.opacity = 0.95;

      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 0.65 + Math.random() * 0.85;
      p.mesh.position.set(
        pos.x + Math.cos(ang) * 0.16,
        pos.y + 1.15 + Math.random() * 0.35,
        pos.z + Math.sin(ang) * 0.16
      );
      p.mesh.rotation.set(0, 0, 0);
      p.mesh.scale.setScalar(1);
      p.vel.set(Math.cos(ang) * spd, 1.35 + Math.random() * 0.85, Math.sin(ang) * spd);
      p.age = 0;
      p.life = 0.72 + Math.random() * 0.25;
      p.spin = (Math.random() - 0.5) * 9;

      scene.add(p.mesh);
      this.active.push(p);
    }
  }

  update(dt: number, scene: THREE.Scene): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.age += dt;
      if (p.age >= p.life) {
        scene.remove(p.mesh);
        const last = this.active.pop()!;
        if (i < this.active.length) {
          this.active[i] = last;
        }
        if (this.pool.length < MAX_POOL_SIZE) {
          this.pool.push(p);
        } else {
          p.mat.dispose();
        }
        continue;
      }
      const k = p.age / p.life;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y -= 2.2 * dt;
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * 1.2 * dt;
      const sc = Math.max(0.01, 1 - k * 0.85);
      p.mesh.scale.setScalar(sc);
      p.mat.opacity = 1 - k;
    }
  }

  /** Returns current pool/active counts (useful for lifecycle diagnostics & tests). */
  getStats(): { active: number; pooled: number } {
    return { active: this.active.length, pooled: this.pool.length };
  }

  /** Releases all GPU geometries and materials owned by FeedbackSystem. */
  dispose(scene?: THREE.Scene): void {
    for (const p of this.active) {
      if (scene) scene.remove(p.mesh);
      p.mat.dispose();
    }
    this.active.length = 0;
    for (const p of this.pool) {
      p.mat.dispose();
    }
    this.pool.length = 0;
    this.cashGeo.dispose();
    this.dustGeo.dispose();
    this.sparkGeo.dispose();
  }
}
