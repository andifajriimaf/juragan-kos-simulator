import * as THREE from 'three';
import type { FeedbackBurstKind } from './KosWorld.ts';

interface FeedbackParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
  spin: number;
}

/** Pooled 3D particles for action feedback (coins, sparkles, hearts, dust, alerts). */
export class FeedbackSystem {
  private particles: FeedbackParticle[] = [];
  private readonly cashGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.022, 8);
  private readonly dustGeo = new THREE.SphereGeometry(0.065, 6, 5);
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.06, 0);
  private readonly matPool: THREE.MeshBasicMaterial[] = Array.from(
    { length: 12 },
    () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 })
  );

  spawn(scene: THREE.Scene, pos: THREE.Vector3, kind: FeedbackBurstKind, isMobileGpu: boolean): void {
    const palette: Record<FeedbackBurstKind, number[]> = {
      cash: [0xfacc15, 0x22c55e, 0xfef08a],
      sparkle: [0x38bdf8, 0xfde047, 0xffffff],
      heart: [0xf43f5e, 0xfb7185, 0xfda4af],
      dust: [0xe7e5e4, 0xd6d3d1, 0xfef3c7],
      alert: [0xef4444, 0xf97316, 0xfef08a],
    };
    const colors = palette[kind];
    const count = isMobileGpu ? 6 : kind === 'dust' ? 10 : 12;
    const geo = kind === 'cash' ? this.cashGeo : kind === 'dust' ? this.dustGeo : this.sparkGeo;
    for (let i = 0; i < count; i++) {
      const mat =
        this.matPool.pop() ??
        new THREE.MeshBasicMaterial({
          color: colors[i % colors.length],
          transparent: true,
          opacity: 0.95,
        });
      mat.color.setHex(colors[i % colors.length]);
      mat.opacity = 0.95;
      const mesh = new THREE.Mesh(geo, mat);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 0.65 + Math.random() * 0.85;
      mesh.position.set(
        pos.x + Math.cos(ang) * 0.16,
        pos.y + 1.15 + Math.random() * 0.35,
        pos.z + Math.sin(ang) * 0.16
      );
      scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 1.35 + Math.random() * 0.85, Math.sin(ang) * spd),
        age: 0,
        life: 0.72 + Math.random() * 0.25,
        spin: (Math.random() - 0.5) * 9,
      });
    }
  }

  update(dt: number, scene: THREE.Scene): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        scene.remove(p.mesh);
        const pMat = p.mesh.material as THREE.MeshBasicMaterial;
        if (this.matPool.length < 16) {
          this.matPool.push(pMat);
        } else {
          pMat.dispose();
        }
        this.particles.splice(i, 1);
        continue;
      }
      const k = p.age / p.life;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y -= 2.2 * dt;
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * 1.2 * dt;
      const sc = Math.max(0.01, 1 - k * 0.85);
      p.mesh.scale.setScalar(sc);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - k;
    }
  }
}
