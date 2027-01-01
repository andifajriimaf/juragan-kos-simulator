import { porchPlanters } from './cozyVeranda.ts';
import { batchBuildingBoxes } from './buildingBoxBatch.ts';
// Fasad Kos Mewah modern: fasia slate gelap, pilar marmer + LED sconce,
// pilar lantai 2 mewah, pagar gerbang marmer, & papan nama kos. Dipisah dari
// KosWorld; host menyediakan grup tujuan & material.

import { batchBuildingParts } from './ownerHouseBatch.ts';
import * as THREE from 'three';

/** Bagian KosWorld yang diisi oleh builder fasad mewah. */
export interface LuxuryFacadeBuilderHost {
  readonly scene: THREE.Scene;
  readonly fasadMewahGroup: THREE.Group;
  readonly floor2LuxPillars: THREE.Group;
  readonly secondFloorGroup: THREE.Group;
  readonly currentKosName: string;
  resSignMesh: THREE.Mesh;
  makeResidenceSignTexture(name: string): THREE.CanvasTexture;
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
  // 2. RENOVASI KOS MEWAH MODERN (sleek resort-style luxury architecture: full marble pillars, warm LED strips, grand entrance!)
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
    const ledTop = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 5), ledStripMat);
    ledTop.position.set(px, 2.22, -0.98);
    host.fasadMewahGroup.add(ledTop);
    const ledBot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 5), ledStripMat);
    ledBot.position.set(px, 1.88, -0.98);
    host.fasadMewahGroup.add(ledBot);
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
    const ledTop2 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 5), ledStripMat);
    ledTop2.position.set(px, f2Y + 2.22, -0.98);
    host.floor2LuxPillars.add(ledTop2);
    const ledBot2 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 5), ledStripMat);
    ledBot2.position.set(px, f2Y + 1.88, -0.98);
    host.floor2LuxPillars.add(ledBot2);
  }
  host.addBox(12.6, 0.07, 0.07, 0, f2Y + 2.96, -1.08, ledStripMat, host.floor2LuxPillars);
  batchBuildingParts(host.floor2LuxPillars);
  batchBuildingBoxes(host.floor2LuxPillars);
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
  batchBuildingParts(host.fasadMewahGroup);
  batchBuildingBoxes(host.fasadMewahGroup);
  host.fasadMewahGroup.add(porchPlanters(false));
  // Luxury gold-trimmed residence board (dynamically updated with kosName!)
  const resSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.84),
    new THREE.MeshBasicMaterial({ map: host.makeResidenceSignTexture(host.currentKosName), transparent: true })
  );
  resSign.position.set(0, 3.52, -0.82);
  host.resSignMesh = resSign;
  host.fasadMewahGroup.add(resSign);
  host.scene.add(host.fasadMewahGroup);
}
