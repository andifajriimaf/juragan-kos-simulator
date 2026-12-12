import * as THREE from 'three';
import { makeBadgeSprite, makeCanvasTexture, tagInteractable } from './kosUtils';
import { formatLaundryBrandName } from './laundryBounds';
import type { LaundryMachineVisual, SideBusinessHost } from './sideBusinessBuilder';

/** Helper: warm Indonesian batik pattern painted onto a small canvas texture. */
function makeBatikTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#5c3419';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d4a36a';
    ctx.lineWidth = 3;
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x + 16, y + 3);
        ctx.lineTo(x + 29, y + 16);
        ctx.lineTo(x + 16, y + 29);
        ctx.lineTo(x + 3, y + 16);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = '#f5d09b';
        ctx.beginPath();
        ctx.arc(x + 16, y + 16, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

/** Helper: potted indoor palm matching the cozy corners of the reference interior. */
function addPottedPalm(host: SideBusinessHost, parent: THREE.Object3D, x: number, z: number, scale = 1): void {
  const grp = new THREE.Group();
  grp.position.set(x, 0.14, z);
  const potMat = host.mat(0xd6d3d1, 0.72);
  const soilMat = host.mat(0x451a03, 0.92);
  const leafMat = host.mat(0x2f855a, 0.65);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.14 * scale, 0.34 * scale, 8), potMat);
  pot.position.y = 0.17 * scale;
  grp.add(pot);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.16 * scale, 0.03, 8), soilMat);
  soil.position.y = 0.34 * scale;
  grp.add(soil);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.11 * scale, 0.56 * scale, 0.03), leafMat);
    frond.position.set(Math.cos(a) * 0.16 * scale, 0.58 * scale, Math.sin(a) * 0.16 * scale);
    frond.rotation.z = -Math.cos(a) * 0.52;
    frond.rotation.x = Math.sin(a) * 0.52;
    frond.rotation.y = -a;
    grp.add(frond);
  }
  parent.add(grp);
}

/** Helper: blue-gallon water dispenser. */
function addWaterDispenser(host: SideBusinessHost, parent: THREE.Object3D, x: number, z: number, rotY = 0): void {
  const grp = new THREE.Group();
  grp.position.set(x, 0.14, z);
  grp.rotation.y = rotY;
  host.addBox(0.36, 0.92, 0.34, 0, 0.46, 0, host.mat(0xf1f5f9, 0.42), grp, false, false);
  host.addBox(0.32, 0.24, 0.03, 0, 0.66, 0.17, host.mat(0x334155, 0.5), grp, false, false);
  const galon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.135, 0.135, 0.42, 10),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.18, transparent: true, opacity: 0.78 })
  );
  galon.position.y = 1.13;
  grp.add(galon);
  parent.add(grp);
}

/** Helper: build one stacked 2-tier stainless washer-dryer tower (either interactive or decorative). */
function buildStackedWasherTower(
  host: SideBusinessHost,
  parent: THREE.Object3D,
  lx: number,
  lz: number,
  interactiveIndex: number | null,
  isLuxLaundry: boolean
): void {
  const bodyMat = host.mat(isLuxLaundry ? 0xdbeafe : 0xd4d4d8, 0.34);
  const trimMat = host.mat(0x52525b, 0.38);
  const bezelMat = host.mat(0x3f3f46, 0.28);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.24,
    roughness: 0.18,
    metalness: 0.2,
    transparent: true,
    opacity: 0.65,
  });

  const mg = new THREE.Group();
  mg.position.set(lx, 0.14, lz);

  // Lower washer + upper dryer stacked cabinet
  host.addBox(0.96, 1.88, 0.76, 0, 0.94, 0, bodyMat, mg, false, true);
  // Divider & top control panels
  host.addBox(0.98, 0.14, 0.79, 0, 0.92, 0.01, trimMat, mg, false, false);
  host.addBox(0.98, 0.14, 0.79, 0, 1.84, 0.01, trimMat, mg, false, false);

  const drumGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.05, 14);
  const rimGeo = new THREE.TorusGeometry(0.29, 0.036, 8, 16);
  const clothColors = [0xfb7185, 0x38bdf8, 0xfbbf24, 0x34d399, 0xa78bfa];

  // Lower washer drum
  const lowerRim = new THREE.Mesh(rimGeo, bezelMat);
  lowerRim.position.set(0, 0.48, 0.39);
  mg.add(lowerRim);
  const lowerBack = new THREE.Mesh(drumGeo, host.mat(0x27272a, 0.5));
  lowerBack.rotation.x = Math.PI / 2;
  lowerBack.position.set(0, 0.48, 0.37);
  mg.add(lowerBack);

  const drumSpinGroup = new THREE.Group();
  drumSpinGroup.position.set(0, 0.48, 0.39);
  const clothesPile = new THREE.Group();
  for (let c = 0; c < 3; c++) {
    const cloth = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.11, 0.04),
      host.mat(clothColors[(c + (interactiveIndex ?? Math.abs(Math.round(lx * 3)))) % clothColors.length], 0.85)
    );
    cloth.position.set((c - 1) * 0.09, -0.06 + (c % 2) * 0.06, 0.01);
    cloth.rotation.z = c * 0.4;
    clothesPile.add(cloth);
  }
  clothesPile.visible = interactiveIndex === null;
  drumSpinGroup.add(clothesPile);
  const waterDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.25, 14),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
  );
  waterDisc.position.z = 0.025;
  waterDisc.visible = false;
  drumSpinGroup.add(waterDisc);
  mg.add(drumSpinGroup);

  const lowerGlass = new THREE.Mesh(new THREE.CircleGeometry(0.26, 14), glassMat);
  lowerGlass.position.set(0, 0.48, 0.42);
  mg.add(lowerGlass);

  // Upper dryer drum
  const upperRim = new THREE.Mesh(rimGeo, bezelMat);
  upperRim.position.set(0, 1.38, 0.39);
  mg.add(upperRim);
  const upperBack = new THREE.Mesh(drumGeo, host.mat(0x27272a, 0.5));
  upperBack.rotation.x = Math.PI / 2;
  upperBack.position.set(0, 1.38, 0.37);
  mg.add(upperBack);

  const dryerSpinGroup = new THREE.Group();
  dryerSpinGroup.position.set(0, 1.38, 0.39);
  const dryerClothesPile = new THREE.Group();
  for (let c = 0; c < 3; c++) {
    const cloth = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.1, 0.04),
      host.mat(clothColors[(c + 2 + (interactiveIndex ?? Math.abs(Math.round(lx * 2)))) % clothColors.length], 0.85)
    );
    cloth.position.set((c - 1) * 0.08, -0.05 + (c % 2) * 0.05, 0.01);
    dryerClothesPile.add(cloth);
  }
  dryerClothesPile.visible = interactiveIndex === null;
  dryerSpinGroup.add(dryerClothesPile);
  const dryerGlowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.25, 14),
    new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.45 })
  );
  dryerGlowDisc.position.z = 0.025;
  dryerGlowDisc.visible = false;
  dryerSpinGroup.add(dryerGlowDisc);
  mg.add(dryerSpinGroup);

  const upperGlass = new THREE.Mesh(new THREE.CircleGeometry(0.26, 14), glassMat);
  upperGlass.position.set(0, 1.38, 0.42);
  mg.add(upperGlass);

  if (interactiveIndex !== null) {
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    });
    const dryerLedMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0x94a3b8,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    host.addBox(0.12, 0.05, 0.04, 0.32, 0.92, 0.41, ledMat, mg, false, false);
    host.addBox(0.12, 0.05, 0.04, 0.32, 1.84, 0.41, dryerLedMat, mg, false, false);

    const badge = makeBadgeSprite(`M${interactiveIndex + 1}`, '#0284c7');
    badge.scale.set(0.56, 0.56, 1);
    badge.position.set(0, 2.24, 0.15);
    mg.add(badge);

    tagInteractable(mg, {
      id: `laundry_machine_${interactiveIndex}`,
      kind: 'laundry_machine',
      laundryIndex: interactiveIndex,
      label: `Menara Cuci + Pengering #${interactiveIndex + 1}`,
    });
    host.interactables.push(mg);

    const entry: LaundryMachineVisual = {
      group: mg,
      drumSpinGroup,
      clothesPile,
      waterDisc,
      dryerSpinGroup,
      dryerClothesPile,
      dryerGlowDisc,
      dryerLedMat,
      baseX: lx,
      ledMat,
      badge,
      lastBadgeKey: `M${interactiveIndex + 1}|#0284c7`,
    };
    host.laundryMachines.push(entry);
  }

  parent.add(mg);
}

/**
 * Build the complete dedicated cozy Indonesian Laundry building matching Pilihan 1 (IMG_0805.jpeg)
 * on the adjacent lot right next to Kos Blok B, with dynamic brand signage derived from `kosName`.
 */
export function buildDedicatedLaundryBuilding(
  host: SideBusinessHost,
  g: THREE.Group,
  kosName: string,
  isLuxLaundry: boolean
): void {
  const brandName = formatLaundryBrandName(kosName);
  const batikTex = makeBatikTexture();
  const batikMat = host.mat(0xffffff, 0.68, batikTex);
  const wallWarmMat = host.mat(isLuxLaundry ? 0xf5f0e6 : 0xebe6dc, 0.82);
  const woodLightMat = host.mat(0xd9a870, 0.58);
  const woodFrameMat = host.mat(0x8c5a32, 0.62);
  const slateDarkMat = host.mat(0x334155, 0.45);
  const aluFrameMat = host.mat(0xe2e8f0, 0.35);
  const glassWinMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.12,
    metalness: 0.15,
    transparent: true,
    opacity: 0.32,
  });

  // 1. FLOOR SLAB (9.8m x 7.4m) with framed batik/mosaic border + drop-off mat + entry apron to sidewalk!
  const floorTex = makeCanvasTexture(512, 384, (ctx, w, h) => {
    ctx.fillStyle = isLuxLaundry ? '#e7e2d9' : '#dcdad5';
    ctx.fillRect(0, 0, w, h);
    // Subtle concrete/terrazzo sheen
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(28, 28, w - 56, h - 56);
    // Decorative batik/mosaic border framing the central service zone (like IMG_0805!)
    ctx.strokeStyle = '#9c8b75';
    ctx.lineWidth = 14;
    ctx.strokeRect(110, 74, w - 210, h - 134);
    ctx.strokeStyle = '#e5dccb';
    ctx.lineWidth = 6;
    ctx.setLineDash([8, 8]);
    ctx.strokeRect(110, 74, w - 210, h - 134);
    ctx.setLineDash([]);
    // Drop-off mat area on front-left
    ctx.fillStyle = '#b9c0c7';
    ctx.fillRect(18, 195, 110, 128);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 195, 110, 128);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('drop-off', 73, 314);
    // Floor queue arrows in front of center counter
    ctx.fillStyle = '#64748b';
    for (const ax of [205, 255, 305]) {
      ctx.fillRect(ax - 16, 265, 32, 8);
      ctx.fillRect(ax - 12, 282, 24, 6);
    }
  });
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.42 });
  host.addBox(9.8, 0.14, 7.4, 0, 0.07, 0, floorMat, g, false, true);

  // Paved exterior entry apron connecting front doors (z = +3.7) cleanly to the street sidewalk (z = +6.35)
  const apronMat = host.mat(0xcbd5e1, 0.78);
  host.addBox(10.0, 0.05, 2.7, 0, 0.025, 5.05, apronMat, g, false, true);
  // Welcome mat right inside doorway
  host.addBox(1.5, 0.02, 0.7, -1.65, 0.15, 3.05, host.mat(0x475569, 0.9), g, false, true);

  // 2. SOLID BACK WALL (lz = -3.65), RIGHT WALL (lx = +4.85), & LEFT GLASS WALL (lx = -4.85)
  const backWall = host.addBox(9.8, 3.35, 0.18, 0, 1.74, -3.65, wallWarmMat, g, true, true);
  host.laundryBackWall = backWall;

  const rightWall = host.addBox(0.18, 3.35, 7.4, 4.85, 1.74, 0, wallWarmMat, g, true, true);
  host.laundryRightWall = rightWall;

  // Left storefront glass wall (tall windows like IMG_0805!)
  const leftWallSolid = new THREE.Group();
  host.addBox(0.18, 0.35, 7.4, -4.85, 0.24, 0, wallWarmMat, leftWallSolid, false, true);
  host.addBox(0.18, 0.55, 7.4, -4.85, 3.12, 0, wallWarmMat, leftWallSolid, false, false);
  host.addBox(0.18, 2.4, 3.2, -4.85, 1.62, -2.1, wallWarmMat, leftWallSolid, false, true);
  // Tall glass window bay on front-left
  host.addBox(0.06, 2.42, 3.8, -4.85, 1.62, 1.65, glassWinMat, leftWallSolid, false, false);
  for (const mz of [-0.25, 1.0, 2.25, 3.55]) {
    host.addBox(0.14, 2.48, 0.1, -4.85, 1.62, mz, aluFrameMat, leftWallSolid, false, false);
  }
  g.add(leftWallSolid);

  // 3. FRONT GLASS STOREFRONT + DOUBLE GLASS ENTRANCE DOOR + BATIK TRANSOM (lz = +3.65, cutaway-ready!)
  const frontWallGrp = new THREE.Group();
  // Left corner pillar & glass bay (lx: -4.85 .. -2.55)
  host.addBox(2.3, 0.35, 0.18, -3.7, 0.24, 3.65, wallWarmMat, frontWallGrp, false, true);
  host.addBox(2.3, 0.58, 0.18, -3.7, 3.12, 3.65, wallWarmMat, frontWallGrp, false, false);
  host.addBox(2.2, 2.4, 0.06, -3.7, 1.62, 3.65, glassWinMat, frontWallGrp, false, false);
  for (const mx of [-4.8, -3.7, -2.58]) {
    host.addBox(0.1, 2.5, 0.14, mx, 1.62, 3.65, aluFrameMat, frontWallGrp, false, false);
  }
  // Batik wood-framed transom right above the double glass entrance door (lx: -2.55 .. -0.75)
  host.addBox(1.88, 0.62, 0.16, -1.65, 2.86, 3.65, woodFrameMat, frontWallGrp, false, false);
  host.addBox(1.74, 0.5, 0.18, -1.65, 2.86, 3.65, batikMat, frontWallGrp, false, false);
  // Right storefront glass window bay (lx: -0.75 .. +4.85)
  host.addBox(5.6, 0.35, 0.18, 2.05, 0.24, 3.65, wallWarmMat, frontWallGrp, false, true);
  host.addBox(5.6, 0.58, 0.18, 2.05, 3.12, 3.65, wallWarmMat, frontWallGrp, false, false);
  host.addBox(5.45, 2.4, 0.06, 2.05, 1.62, 3.65, glassWinMat, frontWallGrp, false, false);
  for (const mx of [-0.72, 0.68, 2.08, 3.48, 4.8]) {
    host.addBox(0.1, 2.5, 0.14, mx, 1.62, 3.65, aluFrameMat, frontWallGrp, false, false);
  }
  g.add(frontWallGrp);
  host.laundryLeftWallGroup = frontWallGrp;

  // Animated Double Glass Entrance Door (pivots at lx = -2.52, lz = +3.65)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-2.52, 0.14, 3.65);
  host.addBox(1.74, 2.34, 0.06, 0.87, 1.17, 0, glassWinMat, doorPivot, false, false);
  host.addBox(1.76, 0.08, 0.09, 0.87, 2.32, 0, aluFrameMat, doorPivot, false, false);
  host.addBox(1.76, 0.08, 0.09, 0.87, 0.05, 0, aluFrameMat, doorPivot, false, false);
  host.addBox(0.08, 2.34, 0.09, 0.04, 1.17, 0, aluFrameMat, doorPivot, false, false);
  host.addBox(0.08, 2.34, 0.09, 0.87, 1.17, 0, aluFrameMat, doorPivot, false, false);
  host.addBox(0.08, 2.34, 0.09, 1.7, 1.17, 0, aluFrameMat, doorPivot, false, false);
  // Chrome handles
  host.addBox(0.04, 0.42, 0.12, 0.78, 1.08, 0, slateDarkMat, doorPivot, false, false);
  host.addBox(0.04, 0.42, 0.12, 0.96, 1.08, 0, slateDarkMat, doorPivot, false, false);
  const doorBadge = makeBadgeSprite('MASUK', '#0284c7');
  doorBadge.scale.set(0.62, 0.42, 1);
  doorBadge.position.set(0.87, 2.55, 0.18);
  doorPivot.add(doorBadge);
  tagInteractable(doorPivot, {
    id: 'laundry_door',
    kind: 'laundry_door',
    label: `Pintu ${brandName} (Buka / Tutup)`,
  });
  host.interactables.push(doorPivot);
  g.add(doorPivot);
  host.laundryDoorPivot = doorPivot;

  // 4. DROP-OFF & 2 DIGITAL SCALES ZONE (Front-Left: lx -4.3 .. -2.7, lz +1.1 .. +2.9)
  for (const sz of [1.25, 2.1]) {
    const scaleGrp = new THREE.Group();
    scaleGrp.position.set(-4.05, 0.14, sz);
    // Metallic platform base
    host.addBox(0.56, 0.08, 0.56, 0, 0.04, 0, host.mat(0xe2e8f0, 0.32), scaleGrp, false, true);
    host.addBox(0.48, 0.02, 0.48, 0, 0.09, 0, host.mat(0x94a3b8, 0.3), scaleGrp, false, false);
    // Vertical display pole + LCD head
    host.addBox(0.05, 0.85, 0.05, -0.22, 0.48, 0, host.mat(0x64748b, 0.35), scaleGrp, false, false);
    host.addBox(0.18, 0.18, 0.28, -0.18, 0.94, 0, host.mat(0x334155, 0.4), scaleGrp, false, false);
    host.addBox(0.02, 0.12, 0.22, -0.08, 0.94, 0, host.mat(0xbae6fd, 0.2), scaleGrp, false, false);
    g.add(scaleGrp);
  }
  // Drop-off baskets (terracotta orange & steel blue)
  for (const [bx, bz, col] of [
    [-3.15, 1.25, 0xc27849],
    [-3.15, 2.25, 0x6488a8],
    [-4.15, 2.85, 0xc27849],
  ] as const) {
    host.addBox(0.46, 0.38, 0.4, bx, 0.33, bz, host.mat(col, 0.72), g, false, true);
    host.addBox(0.36, 0.08, 0.3, bx, 0.54, bz, host.mat(0xf8fafc, 0.85), g, false, false);
  }

  // 5. BACK WALL — AC, DETERGENT SHELVES, WATER DISPENSER, STACKED WASHERS, & SIGNAGE!
  // Split AC unit on upper-left wall
  host.addBox(0.95, 0.28, 0.22, -3.75, 2.85, -3.46, host.mat(0xf8fafc, 0.35), g, false, false);
  host.addBox(0.86, 0.04, 0.03, -3.75, 2.75, -3.34, slateDarkMat, g, false, false);
  // 2 wooden shelves with detergent bottles & folded towels under AC
  for (const sy of [2.42, 2.12]) {
    host.addBox(1.55, 0.05, 0.24, -3.55, sy, -3.44, woodLightMat, g, false, false);
  }
  const bottleColors = [0x38bdf8, 0xa855f7, 0xfbbf24, 0x22c55e, 0xf43f5e];
  for (let i = 0; i < 5; i++) {
    host.addBox(0.11, 0.22, 0.1, -4.1 + i * 0.24, 2.56, -3.44, host.mat(bottleColors[i], 0.45), g, false, false);
    host.addBox(0.18, 0.14, 0.16, -4.05 + i * 0.26, 2.22, -3.44, host.mat(i % 2 === 0 ? 0xfef3c7 : 0xdbeafe, 0.8), g, false, false);
  }

  // Left decorative bank of 2 stacked washer-dryer towers (lx: -4.2, -3.15)
  buildStackedWasherTower(host, g, -4.2, -3.18, null, isLuxLaundry);
  buildStackedWasherTower(host, g, -3.15, -3.18, null, isLuxLaundry);

  // Supply shelf + blue-gallon water dispenser between left & main banks
  host.addBox(0.65, 1.45, 0.32, -2.2, 0.86, -3.4, woodLightMat, g, false, false);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      host.addBox(
        0.13,
        0.22,
        0.12,
        -2.38 + col * 0.18,
        0.52 + row * 0.38,
        -3.36,
        host.mat(bottleColors[(row + col) % bottleColors.length], 0.45),
        g,
        false,
        false
      );
    }
  }
  addWaterDispenser(host, g, -1.55, -3.32, 0);

  // Main bank: 3 INTERACTIVE stacked Washer-Dryer towers (lx: -0.65, +0.45, +1.55) + 2 decorative towers (+2.65, +3.75)
  buildStackedWasherTower(host, g, -0.65, -3.18, 0, isLuxLaundry);
  buildStackedWasherTower(host, g, 0.45, -3.18, 1, isLuxLaundry);
  buildStackedWasherTower(host, g, 1.55, -3.18, 2, isLuxLaundry);
  buildStackedWasherTower(host, g, 2.65, -3.18, null, isLuxLaundry);
  buildStackedWasherTower(host, g, 3.75, -3.18, null, isLuxLaundry);

  // Back-wall "Layanan Laundry Kilat" signboard flanked by Batik panels
  const kilatTex = makeCanvasTexture(512, 140, (ctx, w, h) => {
    ctx.fillStyle = '#3f3b37';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c89b66';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Layanan Laundry Kilat', w / 2, 66);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 22px sans-serif';
    ctx.fillText(`${brandName} · Bersih & Wangi`, w / 2, 108);
  });
  host.addBox(2.85, 0.78, 0.08, -0.25, 2.74, -3.53, woodFrameMat, g, false, false);
  const kilatFace = new THREE.Mesh(new THREE.PlaneGeometry(2.72, 0.68), new THREE.MeshBasicMaterial({ map: kilatTex }));
  kilatFace.position.set(-0.25, 2.74, -3.48);
  g.add(kilatFace);
  // Batik wing panels flanking "Layanan Laundry Kilat"
  host.addBox(0.95, 0.78, 0.08, -2.18, 2.74, -3.53, woodFrameMat, g, false, false);
  host.addBox(0.86, 0.68, 0.09, -2.18, 2.74, -3.52, batikMat, g, false, false);

  // Digital "PRICE LIST" TV Screen on back wall (right of Layanan Laundry Kilat)
  const priceTex = makeCanvasTexture(320, 200, (ctx, w, h) => {
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, w, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRICE LIST', w / 2, 28);
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 17px sans-serif';
    ctx.textAlign = 'left';
    const rows = [
      ['Cuci Lipat', isLuxLaundry ? 'Rp 7.000/pcs' : 'Rp 5.000/pcs'],
      ['Cuci + Setrika Uap', isLuxLaundry ? 'Rp 9.000/pcs' : 'Rp 7.000/pcs'],
      ['Laundry Kilat', 'Rp 10.000/pcs'],
      ['Bed Cover / Jaket', 'Rp 18.000/pcs'],
    ];
    rows.forEach(([k, v], i) => {
      const y = 72 + i * 31;
      ctx.fillText(k, 16, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#0369a1';
      ctx.fillText(v, w - 16, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
    });
  });
  host.addBox(1.55, 0.88, 0.08, 2.15, 2.72, -3.53, slateDarkMat, g, false, false);
  const priceFace = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.78), new THREE.MeshBasicMaterial({ map: priceTex }));
  priceFace.position.set(2.15, 2.72, -3.48);
  g.add(priceFace);

  // 6. RIGHT WALL — "SETRIKA UAP" ZONE + 2 STEAM PRESS TABLES + HANGING SHIRTS & BAGS!
  const setrikaTex = makeCanvasTexture(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#3f3b37';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c89b66';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Setrika Uap', w / 2, h / 2 + 2);
  });
  host.addBox(0.08, 0.76, 2.2, 4.74, 2.72, -0.95, woodFrameMat, g, false, false);
  const setrikaFace = new THREE.Mesh(new THREE.PlaneGeometry(2.08, 0.66), new THREE.MeshBasicMaterial({ map: setrikaTex }));
  setrikaFace.rotation.y = -Math.PI / 2;
  setrikaFace.position.set(4.69, 2.72, -0.95);
  g.add(setrikaFace);
  // Batik flank panels beside "Setrika Uap"
  for (const bz of [-2.42, 0.52]) {
    host.addBox(0.08, 0.76, 0.68, 4.74, 2.72, bz, woodFrameMat, g, false, false);
    host.addBox(0.09, 0.66, 0.58, 4.73, 2.72, bz, batikMat, g, false, false);
  }

  // 2 Interactive Steam-Press Ironing Stations along right wall
  const ironingZone = new THREE.Group();
  for (const iz of [-1.65, -0.2]) {
    // White cabinet base + sky-blue padded ironing table + overhead steam press arm
    host.addBox(0.72, 0.82, 1.18, 4.32, 0.55, iz, host.mat(0xf1f5f9, 0.4), ironingZone, false, true);
    host.addBox(0.68, 0.1, 1.24, 4.26, 1.0, iz, host.mat(0x3b82f6, 0.55), ironingZone, false, true);
    host.addBox(0.24, 0.14, 0.92, 4.46, 1.16, iz, host.mat(0xe2e8f0, 0.32), ironingZone, false, false);
    host.addBox(0.18, 0.08, 0.24, 4.18, 1.09, iz + 0.15, slateDarkMat, ironingZone, false, false);
  }
  // Overhead hanging shirts rack (left bay) & hanging laundry bags rack (right bay)
  host.addBox(0.05, 0.05, 2.75, 4.46, 2.15, -0.92, slateDarkMat, ironingZone, false, false);
  const shirtCols = [0x93c5fd, 0xfca5a5, 0x86efac, 0xfde68a, 0xc4b5fd, 0xf8fafc];
  for (let i = 0; i < 6; i++) {
    host.addBox(0.08, 0.54, 0.16, 4.46, 1.84, -2.1 + i * 0.2, host.mat(shirtCols[i], 0.8), ironingZone, false, false);
  }
  const bagCols = [0x92400e, 0x475569, 0xb45309, 0x334155, 0x78350f];
  for (let i = 0; i < 5; i++) {
    host.addBox(0.14, 0.36, 0.18, 4.46, 1.9, -0.62 + i * 0.23, host.mat(bagCols[i], 0.72), ironingZone, false, false);
  }
  const ironBadge = makeBadgeSprite('SETRIKA', '#2563eb');
  ironBadge.scale.set(0.66, 0.44, 1);
  ironBadge.position.set(4.1, 2.38, -0.92);
  ironingZone.add(ironBadge);
  tagInteractable(ironingZone, {
    id: 'laundry_ironing',
    kind: 'side_business',
    label: 'Meja Setrika Uap (Buka Panel Laundry)',
  });
  host.interactables.push(ironingZone);
  g.add(ironingZone);

  // 7. FRONT-RIGHT WAITING LOUNGE (Garment rack, water dispenser, 3 chairs, indoor palm!)
  // Rolling garment rack dividing Setrika Uap & Waiting Lounge
  host.addBox(0.05, 1.32, 0.05, 3.05, 0.8, 1.15, slateDarkMat, g, false, false);
  host.addBox(0.05, 1.32, 0.05, 4.15, 0.8, 1.15, slateDarkMat, g, false, false);
  host.addBox(1.16, 0.05, 0.05, 3.6, 1.44, 1.15, slateDarkMat, g, false, false);
  for (let i = 0; i < 5; i++) {
    host.addBox(0.16, 0.52, 0.1, 3.2 + i * 0.2, 1.14, 1.15, host.mat(shirtCols[i], 0.82), g, false, false);
  }
  // Water dispenser + 3 cozy wooden-arm cushioned waiting chairs
  addWaterDispenser(host, g, 4.35, 1.55, -Math.PI / 2);
  const chairCushionMat = host.mat(0xd6c7b2, 0.82);
  for (const cz of [2.1, 2.68, 3.22]) {
    const ch = new THREE.Group();
    ch.position.set(4.28, 0.14, cz);
    host.addBox(0.5, 0.12, 0.48, 0, 0.36, 0, chairCushionMat, ch, false, true);
    host.addBox(0.1, 0.44, 0.48, 0.2, 0.62, 0, chairCushionMat, ch, false, false);
    host.addBox(0.52, 0.07, 0.06, 0, 0.5, -0.24, woodFrameMat, ch, false, false);
    host.addBox(0.52, 0.07, 0.06, 0, 0.5, 0.24, woodFrameMat, ch, false, false);
    host.addBox(0.06, 0.36, 0.06, -0.2, 0.18, -0.2, woodFrameMat, ch, false, false);
    host.addBox(0.06, 0.36, 0.06, 0.2, 0.18, -0.2, woodFrameMat, ch, false, false);
    host.addBox(0.06, 0.36, 0.06, -0.2, 0.18, 0.2, woodFrameMat, ch, false, false);
    host.addBox(0.06, 0.36, 0.06, 0.2, 0.18, 0.2, woodFrameMat, ch, false, false);
    g.add(ch);
  }
  addPottedPalm(host, g, 3.25, 3.1, 0.95);
  addPottedPalm(host, g, -3.55, -0.35, 1.05);

  // 8. CENTER ISLAND: RECEPTION CASHIER COUNTER + BACK FOLDING TABLE + QUEUE STANCHIONS!
  // Front Cashier Counter (lz = +0.55)
  const counterBaseMat = host.mat(0xe5e7eb, 0.55);
  host.addBox(3.1, 0.96, 0.74, 0.15, 0.62, 0.55, counterBaseMat, g, true, true);
  host.addBox(3.22, 0.08, 0.84, 0.15, 1.14, 0.55, woodLightMat, g, false, true);
  // Star emblem + dynamic "<KosName> Laundry" logo plate on front of counter!
  const logoTex = makeCanvasTexture(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, w, h);
    // Colorful star badge on left
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(64, 64, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.arc(72, 68, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 64, 64);
    // Dynamic laundry brand name
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(brandName, 114, 54, w - 126);
    ctx.fillStyle = '#0284c7';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Bersih · Rapi · Wangi', 114, 88, w - 126);
  });
  const logoPlate = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 0.72), new THREE.MeshBasicMaterial({ map: logoTex }));
  logoPlate.position.set(0.15, 0.64, 0.93);
  g.add(logoPlate);

  // Dual POS monitors + card readers on the front counter (interactive kasir!)
  const posGroup = new THREE.Group();
  for (const px of [-0.55, 0.75]) {
    host.addBox(0.32, 0.24, 0.05, px, 1.38, 0.45, slateDarkMat, posGroup, false, false);
    host.addBox(0.28, 0.18, 0.02, px, 1.38, 0.42, host.mat(0x38bdf8, 0.25), posGroup, false, false);
    host.addBox(0.08, 0.14, 0.08, px, 1.24, 0.46, slateDarkMat, posGroup, false, false);
    host.addBox(0.14, 0.05, 0.18, px + 0.26, 1.2, 0.62, slateDarkMat, posGroup, false, false);
  }
  // Small detergent display rack attached to left edge of counter
  host.addBox(0.34, 0.98, 0.56, -1.58, 0.63, 0.55, woodLightMat, posGroup, false, false);
  for (let i = 0; i < 3; i++) {
    host.addBox(0.16, 0.18, 0.14, -1.58, 0.44 + i * 0.28, 0.55, host.mat(bottleColors[i], 0.45), posGroup, false, false);
  }
  const posBadge = makeBadgeSprite('KASIR', '#0f766e');
  posBadge.scale.set(0.62, 0.42, 1);
  posBadge.position.set(0.15, 1.82, 0.55);
  posGroup.add(posBadge);
  tagInteractable(posGroup, {
    id: 'laundry_pos',
    kind: 'side_business',
    label: `Kasir ${brandName} (Kelola & Buka Panel)`,
  });
  host.interactables.push(posGroup);
  g.add(posGroup);

  // Back Folding Table (lz = -0.62) with wood cabinets & neat pastel folded clothes stacks!
  host.addBox(3.0, 0.88, 0.66, 0.15, 0.58, -0.62, woodLightMat, g, true, true);
  host.addBox(3.12, 0.07, 0.74, 0.15, 1.06, -0.62, host.mat(0xf1f5f9, 0.42), g, false, true);
  // Folded colorful laundry stacks
  const foldStacks: [number, number[]][] = [
    [-0.55, [0x86efac, 0xf8fafc, 0x86efac]],
    [0.15, [0xfca5a5, 0xfef3c7, 0x93c5fd]],
    [0.85, [0x93c5fd, 0xf8fafc, 0xc4b5fd]],
  ];
  for (const [fx, cols] of foldStacks) {
    cols.forEach((col, ci) => {
      host.addBox(0.42, 0.09, 0.34, fx, 1.14 + ci * 0.095, -0.62, host.mat(col, 0.85), g, false, false);
    });
  }

  // Queue stanchions (tiang antrean) in front of the counter (lz = +2.2)
  for (const qx of [-1.25, 0.15, 1.55]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 8), host.mat(0x94a3b8, 0.3));
    post.position.set(qx, 0.53, 2.35);
    g.add(post);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.04, 10), slateDarkMat);
    base.position.set(qx, 0.16, 2.35);
    g.add(base);
  }
  host.addBox(1.38, 0.045, 0.02, -0.55, 0.84, 2.35, host.mat(0x1e3a8a, 0.6), g, false, false);
  host.addBox(1.38, 0.045, 0.02, 0.85, 0.84, 2.35, host.mat(0x1e3a8a, 0.6), g, false, false);

  // Suspended linear pendant LED lamp hanging above the counter island
  host.addBox(2.9, 0.08, 0.16, 0.15, 2.86, 0.25, slateDarkMat, g, false, false);
  host.addBox(2.8, 0.03, 0.12, 0.15, 2.81, 0.25, new THREE.MeshBasicMaterial({ color: 0xfef9c3 }), g, false, false);
  host.addBox(0.03, 0.55, 0.03, -0.95, 3.14, 0.25, slateDarkMat, g, false, false);
  host.addBox(0.03, 0.55, 0.03, 1.25, 3.14, 0.25, slateDarkMat, g, false, false);

  // 9. ROOF + MODERN EXTERIOR FACADE SIGN (hides cleanly when Juragan walks inside!)
  const roofGrp = new THREE.Group();
  host.addBox(10.3, 0.22, 8.1, 0, 3.52, 0.05, slateDarkMat, roofGrp, true, true);
  host.addBox(10.4, 0.12, 0.22, 0, 3.44, 4.02, woodFrameMat, roofGrp, false, false);
  // Exterior fascia signboard displaying dynamic "<KosName> Laundry"
  const extTex = makeCanvasTexture(512, 112, (ctx, w, h) => {
    ctx.fillStyle = isLuxLaundry ? '#0f172a' : '#0369a1';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 7;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(brandName.toUpperCase(), w / 2, h / 2 - 10, w - 36);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('LAUNDRY KILAT · SETRIKA UAP · BUKA 08.00–18.00', w / 2, h / 2 + 28, w - 36);
  });
  host.addBox(4.8, 0.92, 0.14, 0, 3.92, 4.04, slateDarkMat, roofGrp, false, false);
  const extFace = new THREE.Mesh(new THREE.PlaneGeometry(4.65, 0.82), new THREE.MeshBasicMaterial({ map: extTex }));
  extFace.position.set(0, 3.92, 4.12);
  roofGrp.add(extFace);
  g.add(roofGrp);
  host.laundryRoofGroup = roofGrp;

  // Attach laundry customer group inside the building (customers line up at local z = +1.75 in front of counter!)
  g.add(host.laundryCustomersGroup);
}
