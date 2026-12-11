import * as THREE from 'three';
import { removeAndDispose } from './disposeObject.ts';

export type ConstructionKind = 'lantai_2' | 'lahan_baru' | 'blok_b_lantai_2';

interface DustPuff {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
}

interface ConstructionAnimState {
  kind: ConstructionKind;
  elapsed: number;
  duration: number;
  targetGroup: THREE.Group;
  roofGroup: THREE.Group | null;
  anchorY: number;
  fxGroup: THREE.Group;
  scaffoldGroup: THREE.Group;
  dustPuffs: DustPuff[];
}

/**
 * 4-second construction animation (bamboo scaffolding + orange tarp + rising dust puffs + smooth rise)
 * when building Lantai 2, Blok B, or Blok B Lantai 2. Zero external assets, cleaned up via removeAndDispose.
 */
export class ConstructionAnimation {
  private anim: ConstructionAnimState | null = null;

  start(
    scene: THREE.Scene,
    kind: ConstructionKind,
    targetGroup: THREE.Group,
    roofGroup: THREE.Group | null,
    anchorY: number,
    centerX: number
  ): void {
    this.cancel(scene);

    const centerZ = -4.35;
    const halfW = 6.55;
    const frontZ = centerZ + 3.45;
    const backZ = centerZ - 3.35;
    const scafBaseY = anchorY;
    const scafH = 3.35;

    const fxGroup = new THREE.Group();
    const scaffoldGroup = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xb47b44, roughness: 0.85 });
    const plankMat = new THREE.MeshStandardMaterial({ color: 0xd6a56e, roughness: 0.82 });
    const tarpMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.78,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    });
    const poleGeo = new THREE.CylinderGeometry(0.055, 0.06, scafH, 6);
    const poleCoords: [number, number][] = [
      [centerX - halfW, frontZ],
      [centerX - halfW * 0.35, frontZ],
      [centerX + halfW * 0.35, frontZ],
      [centerX + halfW, frontZ],
      [centerX - halfW, backZ],
      [centerX + halfW, backZ],
    ];
    for (const [px, pz] of poleCoords) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(px, scafBaseY + scafH * 0.5, pz);
      scaffoldGroup.add(pole);
    }
    const beamGeo = new THREE.BoxGeometry(halfW * 2 + 0.3, 0.09, 0.14);
    for (const by of [scafBaseY + 1.15, scafBaseY + 2.35, scafBaseY + scafH - 0.12]) {
      const beam = new THREE.Mesh(beamGeo, plankMat);
      beam.position.set(centerX, by, frontZ);
      scaffoldGroup.add(beam);
    }
    // Orange construction tarp banner across the front scaffolding
    const tarp = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 1.75, 1.15), tarpMat);
    tarp.position.set(centerX, scafBaseY + 1.75, frontZ + 0.09);
    scaffoldGroup.add(tarp);
    fxGroup.add(scaffoldGroup);

    const dustGeo = new THREE.SphereGeometry(0.42, 7, 6);
    const dustPuffs: DustPuff[] = [];
    for (let i = 0; i < 14; i++) {
      const dMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xfef3c7 : 0xe7e5e4,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(dustGeo, dMat);
      const frac = i / 13;
      const baseX = centerX - halfW + frac * (halfW * 2);
      const baseZ = frontZ - 0.35 + (i % 3) * 0.35;
      const baseY = scafBaseY + 0.25 + (i % 4) * 0.55;
      mesh.position.set(baseX, baseY, baseZ);
      fxGroup.add(mesh);
      dustPuffs.push({ mesh, baseX, baseY, baseZ, phase: (i * 0.23) % 1, speed: 0.55 + (i % 4) * 0.14 });
    }

    scene.add(fxGroup);
    targetGroup.visible = true;
    targetGroup.scale.set(1, 0.05, 1);
    targetGroup.position.y = anchorY * (1 - 0.05);
    if (roofGroup) roofGroup.position.y = 0.05 * 3.18;

    this.anim = {
      kind,
      elapsed: 0,
      duration: 4.0,
      targetGroup,
      roofGroup,
      anchorY,
      fxGroup,
      scaffoldGroup,
      dustPuffs,
    };
  }

  /** Alias of `cancel` for teardown symmetry with the other world subsystems. */
  dispose(scene: THREE.Scene): void {
    this.cancel(scene);
  }

  /** Stop the current animation and restore the target to its finished state. */
  cancel(scene: THREE.Scene): void {
    if (!this.anim) return;
    const prev = this.anim;
    prev.targetGroup.scale.set(1, 1, 1);
    prev.targetGroup.position.y = 0;
    if (prev.roofGroup) prev.roofGroup.position.y = 3.18;
    removeAndDispose(scene, prev.fxGroup);
    this.anim = null;
  }

  /** Advance the animation; returns true when it just finished. */
  update(dt: number, scene: THREE.Scene): boolean {
    const anim = this.anim;
    if (!anim) return false;
    anim.elapsed += dt;
    const t = Math.min(1, anim.elapsed / anim.duration);

    // Smooth ease-out rise from 12%..86% of the 4s animation
    const riseRaw = Math.max(0, Math.min(1, (t - 0.1) / 0.76));
    const ease = 1 - Math.pow(1 - riseRaw, 3);
    const scaleY = 0.05 + ease * 0.95;
    anim.targetGroup.visible = true;
    anim.targetGroup.scale.set(1, scaleY, 1);
    anim.targetGroup.position.y = anim.anchorY * (1 - scaleY);
    if (anim.roofGroup) {
      anim.roofGroup.position.y = scaleY * 3.18;
    }

    // Subtle construction vibration on scaffolding; sink away smoothly in the final 15%
    if (t < 0.85) {
      anim.scaffoldGroup.position.y = Math.sin(anim.elapsed * 26) * 0.025;
      anim.scaffoldGroup.scale.setScalar(1);
    } else {
      const out = (t - 0.85) / 0.15;
      anim.scaffoldGroup.position.y = -out * 0.65;
      anim.scaffoldGroup.scale.set(1, Math.max(0.05, 1 - out), 1);
    }

    // Billowing dust puffs
    const fadeOut = t > 0.82 ? Math.max(0, 1 - (t - 0.82) / 0.18) : 1;
    for (const p of anim.dustPuffs) {
      p.phase = (p.phase + dt * p.speed) % 1;
      const sc = 0.55 + p.phase * 1.45;
      p.mesh.scale.setScalar(sc);
      p.mesh.position.set(
        p.baseX + Math.sin(anim.elapsed * 2.5 + p.baseX) * 0.28,
        p.baseY + p.phase * 2.1,
        p.baseZ + p.phase * 0.45
      );
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(p.phase * Math.PI) * 0.62 * fadeOut;
    }

    if (t >= 1) {
      anim.targetGroup.scale.set(1, 1, 1);
      anim.targetGroup.position.y = 0;
      if (anim.roofGroup) anim.roofGroup.position.y = 3.18;
      removeAndDispose(scene, anim.fxGroup);
      this.anim = null;
      return true;
    }
    return false;
  }
}
