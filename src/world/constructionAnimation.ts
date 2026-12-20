import * as THREE from 'three';
import { removeAndDispose } from './disposeObject.ts';

export type ConstructionKind =
  | 'cat_bangunan'
  | 'fasad_mewah'
  | 'tema_kos'
  | 'taman_mewah'
  | 'kolam_mewah'
  | 'rak_sepatu'
  | 'dispenser_bersama'
  | 'fasilitas'
  | 'yard_decor'
  | 'lantai_2'
  | 'lahan_baru'
  | 'lift'
  | 'blok_b_lantai_2'
  | 'laundry'
  | 'laundry_mewah';

export const CONSTRUCTION_DURATION_SEC = 6.0;

export interface ConstructionStartOptions {
  centerZ?: number;
  halfW?: number;
  scafH?: number;
  duration?: number;
  /** Warna sapuan renovasi (mis. warna cat/tema baru) yang bergerak di fasad. */
  scanColor?: number;
}

interface DustPuff {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
}

interface SparkleBurst {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
}

interface ConstructionAnimState {
  kind: ConstructionKind;
  elapsed: number;
  duration: number;
  targetGroup: THREE.Group | null;
  roofGroup: THREE.Group | null;
  anchorY: number;
  fxGroup: THREE.Group;
  scaffoldGroup: THREE.Group;
  dustPuffs: DustPuff[];
  sparkles: SparkleBurst[];
  scanBand: THREE.Mesh | null;
  scanMat: THREE.MeshBasicMaterial | null;
  scanBaseY: number;
  scanH: number;
}

/**
 * 6-second construction animation (bamboo scaffolding + orange tarp + rising dust puffs
 * + smooth rise + golden completion sparkles) when building major expansions.
 * Zero external assets, zero per-frame allocations, cleaned up via removeAndDispose.
 */
export class ConstructionAnimation {
  private anim: ConstructionAnimState | null = null;

  start(
    scene: THREE.Scene,
    kind: ConstructionKind,
    targetGroup: THREE.Group | null,
    roofGroup: THREE.Group | null,
    anchorY: number,
    centerX: number,
    opts?: ConstructionStartOptions,
  ): void {
    this.cancel(scene);

    const centerZ = opts?.centerZ ?? -4.35;
    const halfW = opts?.halfW ?? 6.55;
    const scafBaseY = anchorY;
    const scafH = opts?.scafH ?? 3.35;
    const duration = opts?.duration ?? CONSTRUCTION_DURATION_SEC;
    const halfD = Math.min(3.45, Math.max(1.85, halfW * 0.55));
    const frontZ = centerZ + halfD;
    const backZ = centerZ - halfD;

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
    for (const frac of [0.34, 0.7, 0.96]) {
      const beam = new THREE.Mesh(beamGeo, plankMat);
      beam.position.set(centerX, scafBaseY + scafH * frac, frontZ);
      scaffoldGroup.add(beam);
    }
    // Orange construction tarp banner across the front scaffolding
    const tarp = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 1.75, Math.min(1.25, scafH * 0.36)), tarpMat);
    tarp.position.set(centerX, scafBaseY + scafH * 0.52, frontZ + 0.09);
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

    // Golden celebration sparkles that burst cleanly in the final reveal phase
    const sparkGeo = new THREE.OctahedronGeometry(0.22, 0);
    const sparkColors = [0xfacc15, 0xf59e0b, 0xfef08a, 0x38bdf8];
    const sparkles: SparkleBurst[] = [];
    for (let i = 0; i < 12; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: sparkColors[i % sparkColors.length],
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(sparkGeo, sMat);
      const frac = i / 11;
      const baseX = centerX - halfW * 0.85 + frac * (halfW * 1.7);
      const baseY = scafBaseY + scafH * (0.45 + (i % 3) * 0.22);
      const baseZ = frontZ + 0.35;
      mesh.position.set(baseX, baseY, baseZ);
      mesh.visible = false;
      fxGroup.add(mesh);
      sparkles.push({
        mesh,
        baseX,
        baseY,
        baseZ,
        vx: (frac - 0.5) * 2.2,
        vy: 1.6 + (i % 3) * 0.65,
        vz: 0.65 + (i % 2) * 0.4,
        spin: 4.0 + (i % 4) * 1.4,
      });
    }

    // Sapuan warna renovasi (cat/tema): pita terang bergerak dari atas ke bawah fasad.
    let scanBand: THREE.Mesh | null = null;
    let scanMat: THREE.MeshBasicMaterial | null = null;
    if (opts?.scanColor !== undefined) {
      scanMat = new THREE.MeshBasicMaterial({
        color: opts.scanColor,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      scanBand = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.1, 0.22, 0.05), scanMat);
      scanBand.position.set(centerX, scafBaseY + scafH * 0.94, frontZ + 0.14);
      fxGroup.add(scanBand);
    }

    scene.add(fxGroup);
    if (targetGroup) {
      targetGroup.visible = true;
      targetGroup.scale.set(1, 0.05, 1);
      targetGroup.position.y = anchorY * (1 - 0.05);
    }
    if (roofGroup) roofGroup.position.y = 0.05 * 3.18;

    this.anim = {
      kind,
      elapsed: 0,
      duration,
      targetGroup,
      roofGroup,
      anchorY,
      fxGroup,
      scaffoldGroup,
      dustPuffs,
      sparkles,
      scanBand,
      scanMat,
      scanBaseY: scafBaseY,
      scanH: scafH,
    };
  }

  /** Whether a construction animation is currently playing. */
  isActive(): boolean {
    return this.anim !== null;
  }

  /** Alias of `cancel` for teardown symmetry with the other world subsystems. */
  dispose(scene: THREE.Scene): void {
    this.cancel(scene);
  }

  /** Stop the current animation and restore the target to its finished state. */
  cancel(scene: THREE.Scene): void {
    if (!this.anim) return;
    const prev = this.anim;
    if (prev.targetGroup) {
      prev.targetGroup.scale.set(1, 1, 1);
      prev.targetGroup.position.y = 0;
    }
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

    // Smooth ease-out rise from 8%..78% of the animation, then reveal & celebrate 78%..100%
    const riseRaw = Math.max(0, Math.min(1, (t - 0.08) / 0.7));
    const ease = 1 - Math.pow(1 - riseRaw, 3);
    const scaleY = 0.05 + ease * 0.95;
    if (anim.targetGroup) {
      anim.targetGroup.visible = true;
      anim.targetGroup.scale.set(1, scaleY, 1);
      anim.targetGroup.position.y = anim.anchorY * (1 - scaleY);
    }
    if (anim.roofGroup) {
      anim.roofGroup.position.y = scaleY * 3.18;
    }
    if (anim.scanBand && anim.scanMat) {
      const wave = (t * 2.4) % 1;
      anim.scanBand.visible = t < 0.84;
      anim.scanBand.position.y = anim.scanBaseY + anim.scanH * (0.94 - wave * 0.86);
      anim.scanMat.opacity = Math.sin(wave * Math.PI) * 0.85 * (t < 0.84 ? 1 : 0);
    }

    // Subtle construction vibration on scaffolding; sink away smoothly in 76%..90%
    if (t < 0.76) {
      anim.scaffoldGroup.position.y = Math.sin(anim.elapsed * 26) * 0.025;
      anim.scaffoldGroup.scale.setScalar(1);
    } else {
      const out = Math.min(1, (t - 0.76) / 0.14);
      anim.scaffoldGroup.position.y = -out * 0.75;
      anim.scaffoldGroup.scale.set(1, Math.max(0.02, 1 - out), 1);
      if (out >= 1) anim.scaffoldGroup.visible = false;
    }

    // Billowing dust puffs
    const fadeOut = t > 0.76 ? Math.max(0, 1 - (t - 0.76) / 0.18) : 1;
    for (const p of anim.dustPuffs) {
      p.phase = (p.phase + dt * p.speed) % 1;
      const sc = 0.55 + p.phase * 1.45;
      p.mesh.scale.setScalar(sc);
      p.mesh.position.set(
        p.baseX + Math.sin(anim.elapsed * 2.5 + p.baseX) * 0.28,
        p.baseY + p.phase * 2.1,
        p.baseZ + p.phase * 0.45,
      );
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(p.phase * Math.PI) * 0.62 * fadeOut;
    }

    // Golden celebration sparkles in final reveal (76%..100%)
    if (t >= 0.76) {
      const st = Math.min(1, (t - 0.76) / 0.24);
      const sparkAlpha = Math.sin(st * Math.PI);
      for (const s of anim.sparkles) {
        s.mesh.visible = true;
        s.mesh.position.set(
          s.baseX + s.vx * st,
          s.baseY + s.vy * st - 0.9 * st * st,
          s.baseZ + s.vz * st,
        );
        s.mesh.rotation.y = anim.elapsed * s.spin;
        s.mesh.rotation.x = anim.elapsed * s.spin * 0.7;
        s.mesh.scale.setScalar(0.6 + sparkAlpha * 0.9);
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = sparkAlpha * 0.95;
      }
    }

    if (t >= 1) {
      if (anim.targetGroup) {
        anim.targetGroup.scale.set(1, 1, 1);
        anim.targetGroup.position.y = 0;
      }
      if (anim.roofGroup) anim.roofGroup.position.y = 3.18;
      removeAndDispose(scene, anim.fxGroup);
      this.anim = null;
      return true;
    }
    return false;
  }
}
