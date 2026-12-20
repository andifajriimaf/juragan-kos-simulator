// Lantai 2 Blok A: slab & balkon, railing, dinding lantai 2, pilar teras,
// tangga luar, dan kamar 201–203. Dipisah dari KosWorld; host menyediakan grup,
// material factory, & builder kamar.

import * as THREE from 'three';

/** Bagian KosWorld yang diisi oleh builder lantai 2 Blok A. */
export interface Floor2BuilderHost {
  readonly scene: THREE.Scene;
  readonly secondFloorGroup: THREE.Group;
  readonly floor2BasePillars: THREE.Group;
  readonly starterVerandaMat: THREE.MeshStandardMaterial | null;
  floor2RightRailMesh: THREE.Mesh | null;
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
  buildRoomFrontAndInterior(
    cx: number,
    idx: number,
    roomNum: number,
    wallCream: THREE.Material,
    woodMat: THREE.Material,
    darkWoodMat: THREE.Material,
    parent?: THREE.Object3D,
    baseY?: number,
    addColliders?: boolean,
    floor?: 1 | 2,
    block?: 'A' | 'B'
  ): void;
}

export function buildFloor2BlockAGroup(
  host: Floor2BuilderHost,
  wallCream: THREE.Material,
  woodMat: THREE.Material,
  darkWoodMat: THREE.Material,
  steelMat: THREE.Material,
  floor2Y: number
): void {
  // 3. LANTAI 2 (2nd Story: Balcony, Walkable Staircase, & Rooms 201–203)
  host.secondFloorGroup.visible = false;
  // 2nd-floor slab + balcony deck (shares starterVerandaMat so Kos Theme colors apply seamlessly)
  const floor2DeckMat = host.starterVerandaMat ?? host.mat(0xe7e5e4, 0.78);
  host.addBox(12.6, 0.22, 6.45, 0, floor2Y, -4.35, floor2DeckMat, host.secondFloorGroup);
  // Landing bridge flush with 2nd-floor slab (x = -7.68 .. -6.30, zero gap & zero overlap!) + safety guard rails
  host.addBox(1.38, 0.22, 2.48, -6.99, floor2Y, -2.35, floor2DeckMat, host.secondFloorGroup);
  // Back safety railing on landing (flush with Room 201 front wall line)
  host.addBox(1.75, 0.95, 0.08, -6.8, floor2Y + 0.52, -3.54, steelMat, host.secondFloorGroup);
  // Left safety railing on landing
  host.addBox(0.08, 0.95, 2.44, -7.62, floor2Y + 0.52, -2.34, steelMat, host.secondFloorGroup);
  // Right safety railing on 2nd-floor balcony (hidden automatically once Blok B Lantai 2 skybridge connects!)
  host.floor2RightRailMesh = host.addBox(0.08, 0.95, 2.35, 6.22, floor2Y + 0.52, -2.35, steelMat, host.secondFloorGroup);
  // Outer side, rear, & divider walls for 2nd floor — full-depth cream exterior matching front facade uniformly!
  host.addBox(0.22, 3.2, 7.25, -6.0, floor2Y + 1.65, -7.08, wallCream, host.secondFloorGroup);
  host.addBox(0.22, 3.2, 7.25, 6.0, floor2Y + 1.65, -7.08, wallCream, host.secondFloorGroup);
  host.addBox(12.22, 3.2, 0.18, 0, floor2Y + 1.65, -10.68, wallCream, host.secondFloorGroup);
  host.addBox(0.18, 3.18, 4.0, -2.0, floor2Y + 1.65, -5.5, wallCream, host.secondFloorGroup);
  host.addBox(0.18, 3.18, 4.0, 2.0, floor2Y + 1.65, -5.5, wallCream, host.secondFloorGroup);
  // 2nd-floor veranda pillars, wooden knee-braces & sleek railing (open at left stair entrance; stone plinths are built per room in roomInteriorBuilder)
  host.addBox(12.24, 0.16, 0.2, 0, floor2Y + 3.06, -1.25, darkWoodMat, host.secondFloorGroup);
  for (const px of [-6.0, -2.0, 2.0, 6.0]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.1, 14), woodMat);
    p.position.set(px, floor2Y + 1.6, -1.25);
    host.floor2BasePillars.add(p);
    host.addBox(0.32, 0.09, 0.32, px, floor2Y + 2.98, -1.25, darkWoodMat, host.floor2BasePillars, false, false);
    for (const dir of [-1, 1] as const) {
      if ((px === -6.0 && dir === -1) || (px === 6.0 && dir === 1)) continue;
      const brace = host.addBox(0.36, 0.07, 0.075, px + dir * 0.2, floor2Y + 2.83, -1.25, darkWoodMat, host.floor2BasePillars, false, false);
      brace.rotation.z = dir * 0.72;
    }
  }
  host.secondFloorGroup.add(host.floor2BasePillars);
  host.addBox(12.2, 0.08, 0.08, 0, floor2Y + 0.98, -1.22, darkWoodMat, host.secondFloorGroup);
  host.addBox(12.2, 0.05, 0.05, 0, floor2Y + 0.52, -1.22, steelMat, host.secondFloorGroup);
  const balusterXs: number[] = [];
  for (let bx = -5.8; bx <= 5.8; bx += 0.65) balusterXs.push(bx);
  const balusterInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.92, 0.05), steelMat, balusterXs.length);
  balusterInst.name = 'floor2-balusters-instanced';
  balusterInst.userData.noOcclusion = true;
  const balDummy = new THREE.Object3D();
  for (let i = 0; i < balusterXs.length; i++) {
    balDummy.position.set(balusterXs[i], floor2Y + 0.5, -1.22);
    balDummy.updateMatrix();
    balusterInst.setMatrixAt(i, balDummy.matrix);
  }
  balusterInst.instanceMatrix.needsUpdate = true;
  host.secondFloorGroup.add(balusterInst);
  // Realistic exterior staircase on the left side with side stringers, handrails & balusters on BOTH sides!
  const railMat = host.mat(0x1f2937, 0.45);
  const stairRunZ = 1.5 - 10 * 0.28; // -1.3
  const stairRiseY = 0.22 + 10 * 0.295; // 3.17
  const stairLen = Math.hypot(1.5 - stairRunZ + 0.35, stairRiseY);
  const stairSlope = Math.atan2(stairRiseY, 1.5 - stairRunZ);
  for (let s = 0; s < 11; s++) {
    const sy = 0.22 + s * 0.295;
    const sz = 1.5 - s * 0.28;
    // Solid wooden step + dark riser flush with side wall (zero gap!)
    host.addBox(1.56, 0.14, 0.36, -6.82, sy, sz, woodMat, host.secondFloorGroup);
    host.addBox(1.52, 0.26, 0.06, -6.82, sy - 0.14, sz - 0.14, darkWoodMat, host.secondFloorGroup);
    // Vertical handrail posts (balusters) on BOTH left (-7.58) and right (-6.04) sides every 2 steps
    if (s % 2 === 0 || s === 10) {
      host.addBox(0.06, 0.98, 0.06, -7.58, sy + 0.52, sz, railMat, host.secondFloorGroup);
      host.addBox(0.06, 0.98, 0.06, -6.04, sy + 0.52, sz, railMat, host.secondFloorGroup);
    }
  }
  // Sloped top handrails & side stringer beams on BOTH left and right sides!
  [-7.58, -6.04].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, stairLen), darkWoodMat);
    rail.position.set(rx, stairRiseY / 2 + 0.98, (1.5 + stairRunZ) / 2);
    rail.rotation.x = stairSlope;
    host.secondFloorGroup.add(rail);

    const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, stairLen), railMat);
    midRail.position.set(rx, stairRiseY / 2 + 0.54, (1.5 + stairRunZ) / 2);
    midRail.rotation.x = stairSlope;
    host.secondFloorGroup.add(midRail);

    const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, stairLen), darkWoodMat);
    stringer.position.set(rx, stairRiseY / 2 + 0.04, (1.5 + stairRunZ) / 2);
    stringer.rotation.x = stairSlope;
    host.secondFloorGroup.add(stringer);
  });
  // Build upstairs rooms 201, 202, 203 (indices 3, 4, 5) with floor-2 colliders!
  [-4.0, 0.0, 4.0].forEach((cx, i) => {
    host.buildRoomFrontAndInterior(cx, 3 + i, 201 + i, wallCream, woodMat, darkWoodMat, host.secondFloorGroup, floor2Y, true, 2, 'A');
  });
  host.scene.add(host.secondFloorGroup);
}
