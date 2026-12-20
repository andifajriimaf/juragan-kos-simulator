// Fasad Kos Mewah modern: fasia slate gelap, pilar marmer + LED sconce, planter box,
// pilar lantai 2 mewah, pagar gerbang marmer, & papan nama kos. Dipisah dari
// KosWorld; host menyediakan grup tujuan, collider, & material.

import * as THREE from 'three';
import type { AABB } from './KosWorld';

/** Bagian KosWorld yang diisi oleh builder fasad mewah. */
export interface LuxuryFacadeBuilderHost {
  readonly scene: THREE.Scene;
  readonly colliders: AABB[];
  readonly fasadMewahGroup: THREE.Group;
  readonly floor2LuxPillars: THREE.Group;
  readonly secondFloorGroup: THREE.Group;
  readonly currentKosName: string;
  resSignMesh: THREE.Mesh;
  makeResidenceSignTexture(name: string): THREE.CanvasTexture;
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.MeshStandardMaterial;
  addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
    parent?: THREE.Object3D,
    castShadow?: boolean,
    receiveShadow?: boolean
  ): THREE.Mesh;
}

export function buildLuxuryFacadeGroup(
  host: LuxuryFacadeBuilderHost,
  steelMat: THREE.Material,
  marbleMat: THREE.Material,
  goldMat: THREE.Material,
  teakMat: THREE.Material,
  ledStripMat: THREE.Material
): void {
  // 2. RENOVASI KOS MEWAH MODERN (sleek resort-style luxury architecture: full marble pillars, warm LED strips, designer planters, grand entrance!)
  host.fasadMewahGroup.visible = false;
  // Modern dark-slate architectural fascia + warm teak wood louvers + continuous warm LED strip!
  host.addBox(12.8, 0.56, 0.22, 0, 3.05, -1.18, steelMat, host.fasadMewahGroup);
  host.addBox(12.6, 0.07, 0.07, 0, 2.77, -1.08, ledStripMat, host.fasadMewahGroup);
  host.addBox(12.8, 0.06, 0.24, 0, 3.34, -1.16, goldMat, host.fasadMewahGroup);
  for (let sx = -5.8; sx <= 5.8; sx += 0.34) {
    host.addBox(0.11, 0.44, 0.09, sx, 3.05, -1.06, teakMat, host.fasadMewahGroup);
  }
  // Full-height white marble pillars with gold capitals, base plinths & dual warm LED sconces!
  for (const px of [-6.0, -2.0, 2.0, 6.0]) {
    host.addBox(0.42, 2.9, 0.42, px, 1.52, -1.25, marbleMat, host.fasadMewahGroup);
    host.addBox(0.48, 0.14, 0.48, px, 0.16, -1.25, steelMat, host.fasadMewahGroup);
    host.addBox(0.46, 0.07, 0.46, px, 0.88, -1.25, goldMat, host.fasadMewahGroup);
    host.addBox(0.46, 0.07, 0.46, px, 2.75, -1.25, goldMat, host.fasadMewahGroup);
    // Warm architectural up/down LED wall sconce
    host.addBox(0.13, 0.32, 0.14, px, 2.05, -1.01, steelMat, host.fasadMewahGroup);
    const ledTop = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
    ledTop.position.set(px, 2.22, -0.98);
    host.fasadMewahGroup.add(ledTop);
    const ledBot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
    ledBot.position.set(px, 1.88, -0.98);
    host.fasadMewahGroup.add(ledBot);
  }
  // Designer marble planter box on Blok A left veranda only (right side kept completely clear behind central pond!)
  for (const px of [-4.0]) {
    host.addBox(1.15, 0.44, 0.46, px, 0.28, -0.78, marbleMat, host.fasadMewahGroup);
    host.addBox(1.18, 0.05, 0.48, px, 0.48, -0.78, goldMat, host.fasadMewahGroup);
    host.colliders.push({
      minX: px - 0.62,
      maxX: px + 0.62,
      minZ: -1.06,
      maxZ: -0.5,
      floor: 1,
      requireFasadMewah: true,
    });
    for (const ox of [-0.32, 0, 0.32]) {
      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 12, 10),
        host.mat(0x15803d, 0.7)
      );
      bush.position.set(px + ox, 0.64, -0.78);
      bush.scale.set(1, 1.25, 0.9);
      host.fasadMewahGroup.add(bush);
    }
  }
  // Matching luxury white-marble pillars + gold trim + warm LED sconces for Lantai 2 (auto-shown when both Lantai 2 & Kos Mewah are active!)
  host.floor2LuxPillars.visible = false;
  const f2Y = 3.18;
  for (const px of [-6.0, -2.0, 2.0, 6.0]) {
    host.addBox(0.42, 2.95, 0.42, px, f2Y + 1.54, -1.25, marbleMat, host.floor2LuxPillars);
    host.addBox(0.48, 0.14, 0.48, px, f2Y + 0.18, -1.25, steelMat, host.floor2LuxPillars);
    host.addBox(0.46, 0.07, 0.46, px, f2Y + 0.92, -1.25, goldMat, host.floor2LuxPillars);
    host.addBox(0.46, 0.07, 0.46, px, f2Y + 2.78, -1.25, goldMat, host.floor2LuxPillars);
    host.addBox(0.13, 0.32, 0.14, px, f2Y + 2.05, -1.01, steelMat, host.floor2LuxPillars);
    const ledTop2 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
    ledTop2.position.set(px, f2Y + 2.22, -0.98);
    host.floor2LuxPillars.add(ledTop2);
    const ledBot2 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
    ledBot2.position.set(px, f2Y + 1.88, -0.98);
    host.floor2LuxPillars.add(ledBot2);
  }
  host.addBox(12.6, 0.07, 0.07, 0, f2Y + 2.96, -1.08, ledStripMat, host.floor2LuxPillars);
  host.secondFloorGroup.add(host.floor2LuxPillars);
  // Modern luxury dark-marble fence cap + grand illuminated gate pillars with gold bands
  host.addBox(6.4, 0.14, 0.42, -4.8, 1.22, 5.9, steelMat, host.fasadMewahGroup);
  host.addBox(6.4, 0.05, 0.44, -4.8, 1.3, 5.9, goldMat, host.fasadMewahGroup);
  host.addBox(6.4, 0.14, 0.42, 4.8, 1.22, 5.9, steelMat, host.fasadMewahGroup);
  host.addBox(6.4, 0.05, 0.44, 4.8, 1.3, 5.9, goldMat, host.fasadMewahGroup);
  for (const gx of [-1.65, 1.65]) {
    host.addBox(0.58, 2.38, 0.58, gx, 1.19, 5.9, marbleMat, host.fasadMewahGroup);
    host.addBox(0.62, 0.08, 0.62, gx, 2.38, 5.9, goldMat, host.fasadMewahGroup);
    const gateLamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.32), ledStripMat);
    gateLamp.position.set(gx, 2.55, 5.9);
    host.fasadMewahGroup.add(gateLamp);
  }
  // Luxury gold-trimmed residence board (dynamically updated with kosName!)
  const resSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 0.98),
    new THREE.MeshBasicMaterial({ map: host.makeResidenceSignTexture(host.currentKosName), transparent: true })
  );
  resSign.position.set(0, 3.38, -1.0);
  host.resSignMesh = resSign;
  host.fasadMewahGroup.add(resSign);
  host.scene.add(host.fasadMewahGroup);
}
