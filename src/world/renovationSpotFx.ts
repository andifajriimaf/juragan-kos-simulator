// Efek sorot penempatan barang renovasi (lonceng angin, tanaman, hiasan):
// cincin cahaya mengembang + berkas lembut + kilau di titik barang ditaruh/diubah.
// Satu efek aktif; geometri dibuat sekali per pemanggilan lalu dibersihkan; update
// tanpa alokasi per frame.

import * as THREE from 'three';
import { removeAndDispose } from './disposeObject.ts';

interface SpotSparkle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vz: number;
  vy: number;
  baseY: number;
}

interface SpotState {
  elapsed: number;
  duration: number;
  group: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  ring2: THREE.Mesh;
  ring2Mat: THREE.MeshBasicMaterial;
  beam: THREE.Mesh;
  beamMat: THREE.MeshBasicMaterial;
  sparkles: SpotSparkle[];
}

export class RenovationSpotFx {
  private active: SpotState | null = null;

  start(
    scene: THREE.Scene,
    x: number,
    y: number,
    z: number,
    colorHex = 0xfacc15,
    radius = 1.0
  ): void {
    this.cancel(scene);
    const group = new THREE.Group();
    group.name = 'renovation-spot-fx';
    group.position.set(x, y, z);

    const ringGeo = new THREE.RingGeometry(0.42, 0.56, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.04;
    group.add(ring);
    const ring2Mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring2 = new THREE.Mesh(ringGeo, ring2Mat);
    ring2.position.y = 0.05;
    group.add(ring2);

    const beamMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 2.3, 14, 1, true), beamMat);
    beam.position.y = 1.15;
    group.add(beam);

    const sparkGeo = new THREE.OctahedronGeometry(0.1, 0);
    const sparkles: SpotSparkle[] = [];
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? colorHex : 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      const ang = i * 0.63;
      const baseY = 0.2 + (i % 4) * 0.28;
      mesh.position.set(Math.cos(ang) * 0.36, baseY, Math.sin(ang) * 0.36);
      group.add(mesh);
      sparkles.push({
        mesh,
        mat,
        vx: Math.cos(ang) * (0.55 + radius * 0.25),
        vz: Math.sin(ang) * (0.55 + radius * 0.25),
        vy: 0.85 + (i % 3) * 0.3,
        baseY,
      });
    }

    scene.add(group);
    this.active = {
      elapsed: 0,
      duration: 1.7,
      group,
      ring,
      ringMat,
      ring2,
      ring2Mat,
      beam,
      beamMat,
      sparkles,
    };
  }

  update(dt: number, scene: THREE.Scene): void {
    const a = this.active;
    if (!a) return;
    a.elapsed += dt;
    const t = Math.min(1, a.elapsed / a.duration);
    const fade = t < 0.16 ? t / 0.16 : Math.max(0, 1 - (t - 0.16) / 0.84);

    a.ring.scale.setScalar(0.65 + t * 2.1);
    a.ringMat.opacity = Math.max(0, fade * 0.85);
    a.ring2.scale.setScalar(0.4 + t * 1.5);
    a.ring2Mat.opacity = Math.max(0, fade * 0.5);
    a.beam.scale.set(0.8 + t * 0.35, 1, 0.8 + t * 0.35);
    a.beamMat.opacity = Math.max(0, (1 - t) * 0.34);

    for (let i = 0; i < a.sparkles.length; i++) {
      const s = a.sparkles[i];
      s.mesh.visible = t < 0.96;
      s.mesh.position.set(
        s.mesh.position.x + s.vx * dt,
        s.baseY + t * s.vy * 1.4,
        s.mesh.position.z + s.vz * dt
      );
      s.mesh.rotation.y = a.elapsed * 5 + i;
      s.mesh.rotation.x = a.elapsed * 3.5 + i * 0.6;
      s.mesh.scale.setScalar(0.55 + Math.sin(t * Math.PI) * 0.85);
      s.mat.opacity = Math.sin(t * Math.PI) * 0.95;
    }

    if (t >= 1) {
      removeAndDispose(scene, a.group);
      this.active = null;
    }
  }

  cancel(scene: THREE.Scene): void {
    if (!this.active) return;
    const prev = this.active;
    removeAndDispose(scene, prev.group);
    this.active = null;
  }

  dispose(scene: THREE.Scene): void {
    this.cancel(scene);
  }
}
