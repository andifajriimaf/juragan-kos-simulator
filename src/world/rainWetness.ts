import { NEAR_CURB_Z, southZ } from '../game/core/streetLayout.ts';
import * as THREE from 'three';
import { makePuddleTexture } from './stylized.ts';
import { disposeObject3D } from './disposeObject.ts';

interface PuddleRipple {
  mesh: THREE.Mesh;
  phase: number;
  speed: number;
  maxScale: number;
}

export interface WetSurfaces {
  road: THREE.MeshStandardMaterial | null;
  roadTile: THREE.MeshStandardMaterial | null;
  yard: THREE.MeshStandardMaterial | null;
  yardB: THREE.MeshStandardMaterial | null;
  /** Material atap genteng, teras, & pagar yang ikut basah saat hujan. */
  exterior: ReadonlyArray<THREE.MeshStandardMaterial | null>;
}

/** Nilai dasar (kering) material luar yang sedang dibasahi hujan. */
interface ExtWetBase {
  r: number;
  g: number;
  b: number;
  roughness: number;
  metalness: number;
  appliedR: number;
  appliedG: number;
  appliedB: number;
  appliedRoughness: number;
  appliedMetalness: number;
}

/** Rain puddles, ripple rings, and the wetness look applied to road and yard materials. */
export class RainWetness {
  readonly puddlesGroup = new THREE.Group();
  private ripples: PuddleRipple[] = [];
  private wetness = 0;
  private readonly extBase = new Map<THREE.MeshStandardMaterial, ExtWetBase>();

  build(scene: THREE.Scene): void {
    // High-detail organic mirror-like rain puddles + animated expanding raindrop ripple rings!
    const puddleTex = makePuddleTexture();
    const puddleMat = new THREE.MeshStandardMaterial({
      map: puddleTex,
      color: 0xffffff,
      roughness: 0.03,
      metalness: 0.48,
      envMapIntensity: 2.2,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const puddleSpecs: [number, number, number, number, number][] = [
      [-11.5, NEAR_CURB_Z + 1.15, 3.4, 1.75, 0.12],
      [-4.2, southZ(11.85), 3.8, 1.85, -0.18],
      [3.8, NEAR_CURB_Z + 1.15, 3.5, 1.7, 0.25],
      [10.5, southZ(11.7), 4.0, 1.95, -0.09],
      [18.2, NEAR_CURB_Z + 1.15, 3.4, 1.75, 0.3],
      [-2.1, 3.85, 1.15, 0.8, 0.42],
      [4.4, 3.15, 1.25, 0.85, -0.35],
    ];
    const rippleGeo = new THREE.RingGeometry(0.1, 0.135, 24);
    for (let pi = 0; pi < puddleSpecs.length; pi++) {
      const [px, pz, sx, sz, rot] = puddleSpecs[pi];
      const p = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), puddleMat);
      p.rotation.x = -Math.PI / 2;
      p.rotation.z = rot;
      p.position.set(px, 0.023, pz);
      this.puddlesGroup.add(p);

      // Add 2 animated raindrop ripple rings per puddle (proportionally scaled for smaller yard puddles!)
      const isYardPuddle = pz < 6.0;
      for (let ri = 0; ri < 2; ri++) {
        const rMat = new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const rMesh = new THREE.Mesh(rippleGeo, rMat);
        rMesh.rotation.x = -Math.PI / 2;
        const ox = (ri === 0 ? -0.18 : 0.18) * sx;
        const oz = (ri === 0 ? 0.12 : -0.14) * sz;
        rMesh.position.set(px + ox, 0.026, pz + oz);
        this.puddlesGroup.add(rMesh);
        this.ripples.push({
          mesh: rMesh,
          phase: (pi * 0.37 + ri * 0.53) % 1,
          speed: 0.72 + (pi % 3) * 0.16,
          maxScale: isYardPuddle ? 1.15 + ri * 0.25 : 2.0 + ri * 0.55,
        });
      }
    }
    this.puddlesGroup.visible = false;
    scene.add(this.puddlesGroup);
  }

  /** Smoothly wet road and yard materials while raining, and dry them afterwards. */
  update(dt: number, raining: boolean, surfaces: WetSurfaces): void {
    const targetWet = raining ? 1 : 0;
    const prevWet = this.wetness;
    if (!raining && prevWet <= 0.001) return;
    this.wetness += (targetWet - this.wetness) * Math.min(1, dt * (raining ? 0.9 : 0.45));
    if (!raining && this.wetness < 0.002) this.wetness = 0;
    const w = this.wetness;
    this.puddlesGroup.visible = w > 0.08;
    for (const child of this.puddlesGroup.children) {
      const m = (child as THREE.Mesh).material;
      if (m instanceof THREE.MeshStandardMaterial) {
        m.opacity = 0.88 * w;
      }
    }
    // Animate expanding concentric raindrop ripples across every puddle while raining!
    for (const rp of this.ripples) {
      if (raining && w > 0.15) {
        rp.phase = (rp.phase + dt * rp.speed) % 1;
        const sc = 0.35 + rp.phase * rp.maxScale;
        rp.mesh.scale.set(sc, sc, 1);
        (rp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - rp.phase) * 0.52 * w;
      } else {
        (rp.mesh.material as THREE.MeshBasicMaterial).opacity = 0;
      }
    }
    if (surfaces.road) {
      if (typeof surfaces.road.roughness === 'number') surfaces.road.roughness = 0.92 - w * 0.72;
      if (typeof surfaces.road.metalness === 'number') surfaces.road.metalness = 0.03 + w * 0.24;
      surfaces.road.color.setRGB(1 - w * 0.3, 1 - w * 0.27, 1 - w * 0.21);
    }
    if (surfaces.roadTile) {
      if (typeof surfaces.roadTile.roughness === 'number') surfaces.roadTile.roughness = 0.92 - w * 0.72;
      if (typeof surfaces.roadTile.metalness === 'number') surfaces.roadTile.metalness = 0.03 + w * 0.24;
      surfaces.roadTile.color.setRGB(1 - w * 0.3, 1 - w * 0.27, 1 - w * 0.21);
    }
    for (let i = 0; i < 2; i++) {
      const ym = i === 0 ? surfaces.yard : surfaces.yardB;
      if (ym) {
        if (typeof ym.roughness === 'number') ym.roughness = 0.72 - w * 0.46;
        if (typeof ym.metalness === 'number') ym.metalness = 0.04 + w * 0.16;
        ym.color.setRGB(1 - w * 0.15, 1 - w * 0.13, 1 - w * 0.1);
      }
    }
    // Atap genteng, teras & pagar: gelap + kilap tipis, naik-turun pelan mengikuti nilai basah yang sama
    for (const em of surfaces.exterior) {
      if (!em) continue;
      // Android graphicsLite memakai MeshLambertMaterial (roughness/metalness = undefined);
      // guard agar operasi aritmetika tidak pernah menyetel NaN ke material.
      const hasRoughness = typeof em.roughness === 'number' && Number.isFinite(em.roughness);
      const hasMetalness = typeof em.metalness === 'number' && Number.isFinite(em.metalness);
      if (w > 0.001) {
        let base = this.extBase.get(em);
        if (!base) {
          base = {
            r: em.color.r,
            g: em.color.g,
            b: em.color.b,
            roughness: hasRoughness ? em.roughness : 0.78,
            metalness: hasMetalness ? em.metalness : 0.04,
            appliedR: em.color.r,
            appliedG: em.color.g,
            appliedB: em.color.b,
            appliedRoughness: hasRoughness ? em.roughness : 0.78,
            appliedMetalness: hasMetalness ? em.metalness : 0.04,
          };
          this.extBase.set(em, base);
        } else {
          // Warna/roughness material diganti tema atau cat saat hujan → ambil ulang nilai dasarnya
          if (
            Math.abs(em.color.r - base.appliedR) > 0.004 ||
            Math.abs(em.color.g - base.appliedG) > 0.004 ||
            Math.abs(em.color.b - base.appliedB) > 0.004
          ) {
            base.r = em.color.r;
            base.g = em.color.g;
            base.b = em.color.b;
          }
          if (hasRoughness && Math.abs(em.roughness - base.appliedRoughness) > 0.01) base.roughness = em.roughness;
          if (hasMetalness && Math.abs(em.metalness - base.appliedMetalness) > 0.01) base.metalness = em.metalness;
        }
        em.color.setRGB(base.r * (1 - w * 0.3), base.g * (1 - w * 0.27), base.b * (1 - w * 0.21));
        if (hasRoughness) {
          em.roughness = base.roughness * (1 - w * 0.55);
          base.appliedRoughness = em.roughness;
        }
        if (hasMetalness) {
          em.metalness = base.metalness + w * 0.14;
          base.appliedMetalness = em.metalness;
        }
        base.appliedR = em.color.r;
        base.appliedG = em.color.g;
        base.appliedB = em.color.b;
      } else {
        const base = this.extBase.get(em);
        if (base) {
          em.color.setRGB(base.r, base.g, base.b);
          if (hasRoughness) em.roughness = base.roughness;
          if (hasMetalness) em.metalness = base.metalness;
          this.extBase.delete(em);
        }
      }
    }
  }

  /** Removes the puddle group and frees its geometries/materials/texture. Shared road/yard surface materials belong to the caller and are left untouched. */
  dispose(): void {
    this.puddlesGroup.parent?.remove(this.puddlesGroup);
    disposeObject3D(this.puddlesGroup);
    this.ripples = [];
    for (const [em, base] of this.extBase) {
      em.color.setRGB(base.r, base.g, base.b);
      if (typeof em.roughness === 'number' && Number.isFinite(em.roughness)) em.roughness = base.roughness;
      if (typeof em.metalness === 'number' && Number.isFinite(em.metalness)) em.metalness = base.metalness;
    }
    this.extBase.clear();
  }
}
