import * as THREE from 'three';
import { makeBadgeSprite, makeCanvasTexture, tagInteractable } from './kosUtils';
import { formatLaundryBrandName } from './laundryBounds';
import type { LaundryMachineVisual, SideBusinessHost } from './sideBusinessBuilder';
import { makeWallTexture, makeWoodTexture } from './stylized';
import { getPropTexture } from './propTextures';
import { getDetailTexture } from './detailTextures';
import {
  buildLaundryExteriorEnhancements,
  buildLaundryInteriorDetails,
  buildLaundryPickupRack,
  makeSoapFoamTexture,
} from './laundryRealismEnhancements';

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
  const potMat = host.mat(0xd6d3d1, 0.86, getDetailTexture('matte'));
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
  const brushedMap = getPropTexture('brushedSteel');
  // Badan mesin cuci/pengering: enamel baja dengan tekstur logam sikat + metalness yang tepat
  const bodyMat = new THREE.MeshStandardMaterial({
    color: isLuxLaundry ? 0xdbeafe : 0xd4d4d8,
    roughness: 0.3,
    metalness: 0.38,
    map: brushedMap,
  });
  const trimMat = host.mat(0x52525b, 0.34, brushedMap);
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
  // Metallic brushed casing, chrome rim bezels, recessed digital LED control panels & soap drawers!
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.78, map: brushedMap });
  const darkPanelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.3 });
  const dialGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });
  host.addBox(0.98, 0.16, 0.8, 0, 0.92, 0.01, darkPanelMat, mg, false, false);
  host.addBox(0.98, 0.16, 0.8, 0, 1.84, 0.01, darkPanelMat, mg, false, false);
  for (const py of [0.92, 1.84]) {
    host.addBox(0.26, 0.09, 0.03, -0.3, py, 0.41, chromeMat, mg, false, false);
    host.addBox(0.14, 0.018, 0.02, -0.3, py + 0.015, 0.425, trimMat, mg, false, false);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.03, 12), chromeMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, py, 0.415);
    mg.add(dial);
    host.addBox(0.18, 0.065, 0.02, 0.22, py, 0.412, dialGlowMat, mg, false, false);
  }
  host.addBox(0.94, 0.06, 0.74, 0, 0.04, 0, darkPanelMat, mg, false, false);

  const drumGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.05, 16);
  const rimGeo = new THREE.TorusGeometry(0.295, 0.038, 10, 20);
  const innerRimGeo = new THREE.TorusGeometry(0.255, 0.016, 8, 18);
  const drumSteelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.65 });
  const clothColors = [0xfb7185, 0x38bdf8, 0xfbbf24, 0x34d399, 0xa78bfa, 0xfda4af];

  // Lower washer drum (chrome ring + rubber seal + stainless drum + soft rounded clothes)
  const lowerRim = new THREE.Mesh(rimGeo, chromeMat);
  lowerRim.position.set(0, 0.48, 0.39);
  mg.add(lowerRim);
  const lowerInnerRim = new THREE.Mesh(innerRimGeo, bezelMat);
  lowerInnerRim.position.set(0, 0.48, 0.4);
  mg.add(lowerInnerRim);
  host.addBox(0.045, 0.14, 0.045, 0.28, 0.48, 0.42, chromeMat, mg, false, false);
  const lowerBack = new THREE.Mesh(drumGeo, drumSteelMat);
  lowerBack.rotation.x = Math.PI / 2;
  lowerBack.position.set(0, 0.48, 0.37);
  mg.add(lowerBack);

  const drumSpinGroup = new THREE.Group();
  drumSpinGroup.position.set(0, 0.48, 0.39);
  for (let p = 0; p < 3; p++) {
    const ang = (p * Math.PI * 2) / 3;
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.03), chromeMat);
    paddle.position.set(Math.cos(ang) * 0.2, Math.sin(ang) * 0.2, -0.005);
    paddle.rotation.z = ang;
    drumSpinGroup.add(paddle);
  }
  const clothesPile = new THREE.Group();
  for (let c = 0; c < 4; c++) {
    const cloth = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 10, 8),
      host.mat(clothColors[(c + (interactiveIndex ?? Math.abs(Math.round(lx * 3)))) % clothColors.length], 0.9)
    );
    cloth.scale.set(1.25, 0.72, 0.45);
    cloth.position.set((c - 1.5) * 0.065, -0.09 + (c % 2) * 0.065, 0.008);
    cloth.rotation.z = c * 0.55;
    clothesPile.add(cloth);
  }
  clothesPile.visible = interactiveIndex === null;
  drumSpinGroup.add(clothesPile);
  const waterDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.25, 18),
    new THREE.MeshBasicMaterial({
      map: interactiveIndex !== null ? makeSoapFoamTexture() : null,
      color: interactiveIndex !== null ? 0xffffff : 0x38bdf8,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    })
  );
  waterDisc.position.z = 0.025;
  waterDisc.visible = false;
  drumSpinGroup.add(waterDisc);
  mg.add(drumSpinGroup);

  const lowerGlass = new THREE.Mesh(new THREE.CircleGeometry(0.26, 16), glassMat);
  lowerGlass.position.set(0, 0.48, 0.42);
  mg.add(lowerGlass);

  // Upper dryer drum
  const upperRim = new THREE.Mesh(rimGeo, chromeMat);
  upperRim.position.set(0, 1.38, 0.39);
  mg.add(upperRim);
  const upperInnerRim = new THREE.Mesh(innerRimGeo, bezelMat);
  upperInnerRim.position.set(0, 1.38, 0.4);
  mg.add(upperInnerRim);
  host.addBox(0.045, 0.14, 0.045, 0.28, 1.38, 0.42, chromeMat, mg, false, false);
  const upperBack = new THREE.Mesh(drumGeo, drumSteelMat);
  upperBack.rotation.x = Math.PI / 2;
  upperBack.position.set(0, 1.38, 0.37);
  mg.add(upperBack);

  const dryerSpinGroup = new THREE.Group();
  dryerSpinGroup.position.set(0, 1.38, 0.39);
  const dryerClothesPile = new THREE.Group();
  for (let c = 0; c < 4; c++) {
    const cloth = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 8),
      host.mat(clothColors[(c + 2 + (interactiveIndex ?? Math.abs(Math.round(lx * 2)))) % clothColors.length], 0.9)
    );
    cloth.scale.set(1.2, 0.72, 0.45);
    cloth.position.set((c - 1.5) * 0.06, -0.08 + (c % 2) * 0.06, 0.008);
    cloth.rotation.z = c * 0.48;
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
  const batikMat = host.mat(0xffffff, 0.65, batikTex);
  const wallWarmMat = host.mat(isLuxLaundry ? 0xf8f1e6 : 0xf1e9dc, 0.84, makeWallTexture());
  const woodTex = makeWoodTexture('#c8935a', '#9a6634');
  const woodLightMat = host.mat(0xffffff, 0.52, woodTex);
  const woodFrameMat = host.mat(0x9a6a44, 0.56, woodTex);
  const slateDarkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.35 });
  const aluFrameMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.55 });
  const glassWinMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.08,
    metalness: 0.2,
    transparent: true,
    opacity: 0.28,
  });

  // 1. REALISTIC TERRAZZO TILE FLOOR with tile grout, stone speckles, batik border & drop-off mat
  const floorTex = makeCanvasTexture(512, 384, (ctx, w, h) => {
    ctx.fillStyle = isLuxLaundry ? '#ebe4d8' : '#e4ddd2';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(120, 108, 92, 0.16)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    const speckCols = ['#c7b9a5', '#a89b88', '#f8f5ef', '#9c8b75'];
    for (let i = 0; i < 360; i++) {
      ctx.fillStyle = speckCols[i % speckCols.length];
      ctx.fillRect((i * 73 + 19) % w, (i * 137 + 41) % h, 2 + (i % 2), 2);
    }
    const edgeGrad = ctx.createLinearGradient(0, 0, 0, 26);
    edgeGrad.addColorStop(0, 'rgba(51, 41, 30, 0.18)');
    edgeGrad.addColorStop(1, 'rgba(51, 41, 30, 0)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, w, 26);
    ctx.strokeStyle = '#8b6f4e';
    ctx.lineWidth = 12;
    ctx.strokeRect(108, 72, w - 208, h - 132);
    ctx.strokeStyle = '#f3eadb';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 8]);
    ctx.strokeRect(108, 72, w - 208, h - 132);
    ctx.setLineDash([]);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(18, 195, 110, 128);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 195, 110, 128);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('drop-off', 73, 314);
  });
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.36, metalness: 0.05 });
  host.addBox(9.8, 0.14, 7.4, 0, 0.07, 0, floorMat, g, false, true);

  // Paved exterior entry apron connecting front doors to street sidewalk
  const apronMat = host.mat(0xd6d3d1, 0.78);
  host.addBox(10.0, 0.05, 2.7, 0, 0.025, 5.05, apronMat, g, false, true);
  // Woven "SELAMAT DATANG" doormat inside doorway
  const matTex = makeCanvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SELAMAT DATANG', w / 2, h / 2);
  });
  host.addBox(1.56, 0.024, 0.72, -1.65, 0.152, 3.05, new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.92 }), g, false, true);

  // Wooden skirting (plint kayu) along interior walls
  host.addBox(9.6, 0.13, 0.04, 0, 0.205, -3.54, woodFrameMat, g, false, false);
  host.addBox(0.04, 0.13, 7.2, 4.74, 0.205, 0, woodFrameMat, g, false, false);
  host.addBox(0.04, 0.13, 3.1, -4.74, 0.205, -2.1, woodFrameMat, g, false, false);

  // One lightweight warm interior light for a cozy, natural shop atmosphere (adaptif siang vs malam)
  const interiorLight = new THREE.PointLight(0xfff1dc, 1.35, 13.5, 1.4);
  interiorLight.position.set(0.15, 2.85, 0.1);
  g.add(interiorLight);
  host.laundryRealismRefs.interiorLight = interiorLight;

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
  // Drop-off baskets (tapered woven round baskets with rim & puffy folded clothes mound!)
  const wovenTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#c27849';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(72, 36, 14, 0.35)';
    ctx.lineWidth = 3;
    for (let y = 8; y < h; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let x = 8; x < w; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  });
  for (const [bx, bz, col, clothCol] of [
    [-3.15, 1.25, 0xd49263, 0xf8fafc],
    [-3.15, 2.25, 0x7c9cb8, 0xfef3c7],
    [-4.15, 2.85, 0xc27849, 0xbfdbfe],
  ] as const) {
    const bMat = host.mat(col, 0.82, wovenTex);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.36, 12), bMat);
    body.position.set(bx, 0.32, bz);
    body.receiveShadow = true;
    g.add(body);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 6, 14), host.mat(col, 0.72));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(bx, 0.5, bz);
    g.add(rim);
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), host.mat(clothCol, 0.9));
    mound.scale.set(1.05, 0.52, 0.95);
    mound.position.set(bx, 0.52, bz);
    g.add(mound);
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

  // 2 Interactive Steam-Press Ironing Stations along right wall (rounded padded boards, cabinet doors, sculpted steam irons!)
  const ironBoardTex = makeCanvasTexture(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.18)';
    ctx.lineWidth = 4;
    for (let x = 12; x < w; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  });
  const ironBoardMat = host.mat(0xffffff, 0.78, ironBoardTex);
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.78,
    roughness: 0.18,
    map: getPropTexture('brushedSteel'),
  });
  const addHangingShirt = (parent: THREE.Group, hx: number, hy: number, hz: number, color: number, rotY: number) => {
    const sg = new THREE.Group();
    sg.position.set(hx, hy, hz);
    sg.rotation.y = rotY;
    const clothMat = host.mat(color, 0.86);
    // Wire hanger hook + sloped shoulders
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 6, 10, Math.PI * 1.4), chromeMat);
    hook.position.set(0, 0.28, 0);
    sg.add(hook);
    host.addBox(0.32, 0.02, 0.02, 0, 0.22, 0, chromeMat, sg, false, false);
    // Collar + torso + sleeves
    host.addBox(0.12, 0.05, 0.07, 0, 0.2, 0, host.mat(0xf8fafc, 0.8), sg, false, false);
    host.addBox(0.28, 0.42, 0.07, 0, -0.02, 0, clothMat, sg, false, false);
    for (const side of [-1, 1]) {
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.065), clothMat);
      sleeve.position.set(side * 0.165, 0.09, 0);
      sleeve.rotation.z = side * 0.28;
      sg.add(sleeve);
    }
    parent.add(sg);
  };
  const ironingZone = new THREE.Group();
  for (const iz of [-1.65, -0.2]) {
    // Wooden/white cabinet base with 2 recessed doors & chrome handles
    host.addBox(0.7, 0.82, 1.14, 4.32, 0.55, iz, host.mat(0xf8fafc, 0.38), ironingZone, false, true);
    for (const dz of [-0.27, 0.27]) {
      host.addBox(0.03, 0.66, 0.48, 3.96, 0.55, iz + dz, host.mat(0xe2e8f0, 0.42), ironingZone, false, false);
      host.addBox(0.025, 0.16, 0.025, 3.94, 0.6, iz + dz * 0.35, chromeMat, ironingZone, false, false);
    }
    // Rounded padded linen ironing board + tapered nose
    host.addBox(0.64, 0.09, 0.96, 4.24, 1.0, iz - 0.06, ironBoardMat, ironingZone, false, true);
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.09, 12), ironBoardMat);
    nose.position.set(4.24, 1.0, iz + 0.42);
    ironingZone.add(nose);
    // Chrome steam press arm + sculpted handheld steam iron (soleplate + blue body + handle + LED)
    host.addBox(0.2, 0.1, 0.82, 4.5, 1.14, iz, chromeMat, ironingZone, false, false);
    host.addBox(0.14, 0.025, 0.24, 4.16, 1.06, iz + 0.12, chromeMat, ironingZone, false, false);
    host.addBox(0.12, 0.065, 0.2, 4.16, 1.1, iz + 0.12, host.mat(0x0284c7, 0.32), ironingZone, false, false);
    host.addBox(0.04, 0.045, 0.16, 4.16, 1.155, iz + 0.1, slateDarkMat, ironingZone, false, false);
    host.addBox(0.025, 0.02, 0.025, 4.16, 1.11, iz + 0.02, new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), ironingZone, false, false);
  }
  // Overhead hanging shirts rack (left bay) & hanging laundry bags rack (right bay)
  const overheadBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.8, 10), chromeMat);
  overheadBar.rotation.x = Math.PI / 2;
  overheadBar.position.set(4.46, 2.15, -0.92);
  ironingZone.add(overheadBar);
  const shirtCols = [0x93c5fd, 0xfca5a5, 0x86efac, 0xfde68a, 0xc4b5fd, 0xf8fafc];
  for (let i = 0; i < 6; i++) {
    addHangingShirt(ironingZone, 4.46, 1.84, -2.1 + i * 0.2, shirtCols[i], Math.PI / 2);
  }
  const bagCols = [0x92400e, 0x475569, 0xb45309, 0x334155, 0x78350f];
  for (let i = 0; i < 5; i++) {
    host.addBox(0.14, 0.36, 0.18, 4.46, 1.88, -0.62 + i * 0.23, host.mat(bagCols[i], 0.72), ironingZone, false, false);
  }
  tagInteractable(ironingZone, {
    id: 'laundry_ironing',
    kind: 'laundry_ironing',
    label: 'Meja Setrika Uap (Setrika Pakaian)',
  });
  host.interactables.push(ironingZone);
  g.add(ironingZone);

  // 7. FRONT-RIGHT WAITING LOUNGE (Garment rack, water dispenser, 3 chairs, indoor palm!)
  // Rolling chrome garment rack dividing Setrika Uap & Waiting Lounge
  for (const rx of [3.05, 4.15]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.32, 8), chromeMat);
    post.position.set(rx, 0.8, 1.15);
    g.add(post);
  }
  const rackBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.16, 8), chromeMat);
  rackBar.rotation.z = Math.PI / 2;
  rackBar.position.set(3.6, 1.44, 1.15);
  g.add(rackBar);
  for (let i = 0; i < 5; i++) {
    addHangingShirt(g, 3.2 + i * 0.2, 1.14, 1.15, shirtCols[i], Math.PI / 2);
  }
  // Water dispenser + 3 cozy wooden-arm cushioned waiting chairs with tapered cylindrical legs
  addWaterDispenser(host, g, 4.35, 1.55, -Math.PI / 2);
  const chairCushionMat = host.mat(0xd6c7b2, 0.86, getPropTexture('linen'));
  for (const cz of [2.1, 2.68, 3.22]) {
    const ch = new THREE.Group();
    ch.position.set(4.28, 0.14, cz);
    host.addBox(0.5, 0.11, 0.46, 0, 0.36, 0, chairCushionMat, ch, false, true);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, 0.46), chairCushionMat);
    back.position.set(0.21, 0.61, 0);
    back.rotation.z = -0.14;
    ch.add(back);
    host.addBox(0.5, 0.06, 0.055, 0, 0.5, -0.24, woodFrameMat, ch, false, false);
    host.addBox(0.5, 0.06, 0.055, 0, 0.5, 0.24, woodFrameMat, ch, false, false);
    for (const [lx, lz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]] as const) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.018, 0.36, 8), woodFrameMat);
      leg.position.set(lx, 0.18, lz);
      ch.add(leg);
    }
    g.add(ch);
  }
  addPottedPalm(host, g, 3.25, 3.1, 0.95);
  addPottedPalm(host, g, -3.55, -0.35, 1.05);

  // Cozy woven beige rug under waiting lounge + wooden accent wall slats
  const rugTex = makeCanvasTexture(128, 192, (ctx, w, h) => {
    ctx.fillStyle = '#d6c7b2';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(120, 96, 70, 0.22)';
    ctx.lineWidth = 3;
    for (let y = 10; y < h; y += 14) {
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(w - 8, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#9a7b56';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);
  });
  host.addBox(1.35, 0.016, 2.1, 4.05, 0.148, 2.65, host.mat(0xffffff, 0.94, rugTex), g, false, true);
  for (let i = 0; i < 6; i++) {
    host.addBox(0.04, 2.35, 0.07, 4.74, 1.45, 1.85 + i * 0.28, woodLightMat, g, false, false);
  }
  // Round wall clock on the back wall between Price List and Setrika Uap
  const clockFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 16), woodFrameMat);
  clockFrame.rotation.x = Math.PI / 2;
  clockFrame.position.set(2.35, 2.65, -3.53);
  g.add(clockFrame);
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), host.mat(0xfefce8, 0.4));
  clockFace.position.set(2.35, 2.65, -3.5);
  g.add(clockFace);
  host.addBox(0.02, 0.13, 0.01, 2.35, 2.7, -3.49, slateDarkMat, g, false, false);
  host.addBox(0.1, 0.02, 0.01, 2.4, 2.65, -3.49, slateDarkMat, g, false, false);

  // 8. CENTER ISLAND: REALISTIC RECEPTION CASHIER COUNTER + SPACIOUS CORRIDOR + BACK FOLDING TABLE!
  const counterBaseMat = host.mat(0xf1f5f9, 0.45);
  host.addBox(2.9, 0.92, 0.72, 0.15, 0.64, 0.55, counterBaseMat, g, true, true);
  host.addBox(2.84, 0.1, 0.64, 0.15, 0.19, 0.55, slateDarkMat, g, false, false);
  host.addBox(2.8, 0.025, 0.03, 0.15, 0.24, 0.9, new THREE.MeshBasicMaterial({ color: 0xfde68a }), g, false, false);
  for (const sx of [-1.22, -1.12, 1.42, 1.52]) {
    host.addBox(0.055, 0.84, 0.04, sx, 0.66, 0.91, woodLightMat, g, false, false);
  }
  host.addBox(3.04, 0.08, 0.84, 0.15, 1.14, 0.55, woodLightMat, g, false, true);
  // Star emblem + dynamic "<KosName> Laundry" logo plate on front of counter!
  const logoTex = makeCanvasTexture(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, w - 6, h - 6);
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
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(brandName, 114, 54, w - 126);
    ctx.fillStyle = '#0284c7';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Bersih · Rapi · Wangi', 114, 88, w - 126);
  });
  const logoPlate = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.72), new THREE.MeshBasicMaterial({ map: logoTex }));
  logoPlate.position.set(0.15, 0.66, 0.925);
  g.add(logoPlate);

  // Realistic POS terminals, cash drawer, receipt printer & acrylic QRIS standee on counter!
  const posGroup = new THREE.Group();
  const posScreenTex = makeCanvasTexture(128, 96, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(6, 6, w - 12, 20);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('POS KASIR', 12, 20);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(8, 34, 48, 22);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(64, 34, 54, 22);
    ctx.fillStyle = '#334155';
    ctx.fillRect(8, 64, 110, 22);
  });
  const posScreenMat = new THREE.MeshBasicMaterial({ map: posScreenTex });
  for (const px of [-0.55, 0.72]) {
    host.addBox(0.38, 0.08, 0.3, px, 1.22, 0.45, slateDarkMat, posGroup, false, false);
    host.addBox(0.34, 0.25, 0.04, px, 1.44, 0.43, slateDarkMat, posGroup, false, false);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.21), posScreenMat);
    scr.position.set(px, 1.44, 0.405);
    scr.rotation.y = Math.PI;
    posGroup.add(scr);
    host.addBox(0.08, 0.14, 0.08, px, 1.3, 0.45, slateDarkMat, posGroup, false, false);
    host.addBox(0.14, 0.1, 0.16, px + 0.28, 1.23, 0.52, slateDarkMat, posGroup, false, false);
    host.addBox(0.08, 0.06, 0.01, px + 0.28, 1.3, 0.54, host.mat(0xffffff, 0.6), posGroup, false, false);
  }
  const qrisTex = makeCanvasTexture(128, 160, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, w, 28);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('QRIS', w / 2, 20);
    ctx.fillStyle = '#0f172a';
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        if ((r + c * 2) % 3 !== 0) ctx.fillRect(22 + c * 14, 42 + r * 14, 10, 10);
      }
    }
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('SCAN BAYAR', w / 2, 146);
  });
  host.addBox(0.18, 0.24, 0.03, 0.15, 1.3, 0.78, host.mat(0xf8fafc, 0.25), posGroup, false, false);
  const qrisFace = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.21), new THREE.MeshBasicMaterial({ map: qrisTex }));
  qrisFace.position.set(0.15, 1.3, 0.798);
  posGroup.add(qrisFace);

  tagInteractable(posGroup, {
    id: 'laundry_pos',
    kind: 'side_business',
    label: `Kasir ${brandName} (Kelola & Buka Panel)`,
  });
  host.interactables.push(posGroup);
  g.add(posGroup);

  // Back Folding Table shifted back to lz = -1.35 (leaving a WIDE 1.2m clear corridor behind cashier!)
  // Also hosts the interactive Papan Pengamatan Noda (4 colorful stain-remover bottles + brush)!
  const stainBoardGroup = new THREE.Group();
  host.addBox(2.5, 0.86, 0.58, 0.15, 0.57, -1.35, woodLightMat, stainBoardGroup, true, true);
  host.addBox(2.62, 0.07, 0.66, 0.15, 1.04, -1.35, host.mat(0xf8fafc, 0.35), stainBoardGroup, false, true);
  // 4 colorful stain-remover squeeze bottles (Air, Pembersih Lemak, Enzim, Pena Tinta) on the left-center of the table
  const stainBottleCols = [0x38bdf8, 0xfacc15, 0x4ade80, 0xa855f7];
  stainBottleCols.forEach((col, bi) => {
    const bx = -0.82 + bi * 0.24;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.048, 0.18, 10), host.mat(0xf8fafc, 0.35));
    body.position.set(bx, 1.16, -1.52);
    stainBoardGroup.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.042, 0.07, 10), host.mat(col, 0.3));
    cap.position.set(bx, 1.285, -1.52);
    stainBoardGroup.add(cap);
  });
  // White shirt laid flat on inspection board with red stain spot + wooden brush
  host.addBox(0.54, 0.018, 0.38, -0.45, 1.084, -1.24, host.mat(0xffffff, 0.85), stainBoardGroup, false, false);
  const stainDot = new THREE.Mesh(new THREE.CircleGeometry(0.055, 10), host.mat(0xdc2626, 0.7));
  stainDot.rotation.x = -Math.PI / 2;
  stainDot.position.set(-0.43, 1.095, -1.24);
  stainBoardGroup.add(stainDot);
  host.addBox(0.14, 0.035, 0.06, -0.05, 1.095, -1.2, host.mat(0xd97706, 0.7), stainBoardGroup, false, false);
  tagInteractable(stainBoardGroup, {
    id: 'laundry_stain_board',
    kind: 'laundry_stain_board',
    label: 'Papan Cek Noda (Bersihkan Noda 4 Botol)',
  });
  host.interactables.push(stainBoardGroup);
  g.add(stainBoardGroup);

  const foldStacks: [number, number[]][] = [
    [0.32, [0xfca5a5, 0xfef3c7, 0x93c5fd]],
    [0.92, [0x93c5fd, 0xf8fafc, 0xc4b5fd, 0xfbcfe8]],
  ];
  for (const [fx, cols] of foldStacks) {
    cols.forEach((col, ci) => {
      const layer = new THREE.Mesh(
        new THREE.BoxGeometry(0.38 - ci * 0.015, 0.075, 0.3 - ci * 0.01),
        host.mat(col, 0.9)
      );
      layer.position.set(fx + (ci % 2 === 0 ? 0.01 : -0.01), 1.11 + ci * 0.076, -1.35);
      layer.rotation.y = (ci - 1) * 0.05;
      g.add(layer);
    });
  }
  const hamperMat = host.mat(0xb08968, 0.88, woodTex);
  const hamper = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.52, 14), hamperMat);
  hamper.position.set(-1.38, 0.4, -1.35);
  g.add(hamper);
  const hamperCloth = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), host.mat(0x93c5fd, 0.9));
  hamperCloth.scale.set(1, 0.55, 1);
  hamperCloth.position.set(-1.38, 0.66, -1.35);
  g.add(hamperCloth);

  // Side decorative queue posts flanking the counter (center walkway 100% OPEN so nothing blocks cashier!)
  for (const qx of [-1.62, 1.92]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 10), aluFrameMat);
    post.position.set(qx, 0.53, 1.55);
    g.add(post);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.04, 12), slateDarkMat);
    base.position.set(qx, 0.16, 1.55);
    g.add(base);
  }

  // Suspended warm pendant lamp trio + linear LED bar above cashier island (adaptif siang vs malam)
  const linearLedMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });
  const pendantBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });
  host.laundryRealismRefs.pendantMats.push(linearLedMat, pendantBulbMat);
  host.addBox(2.7, 0.07, 0.14, 0.15, 2.86, 0.55, slateDarkMat, g, false, false);
  host.addBox(2.6, 0.03, 0.1, 0.15, 2.81, 0.55, linearLedMat, g, false, false);
  for (const rx of [-0.95, 1.25]) {
    host.addBox(0.025, 0.55, 0.025, rx, 3.14, 0.55, slateDarkMat, g, false, false);
  }
  for (const dx of [-0.65, 0.15, 0.95]) {
    const dome = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.14, 12), slateDarkMat);
    dome.position.set(dx, 2.65, -1.35);
    g.add(dome);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), pendantBulbMat);
    bulb.position.set(dx, 2.57, -1.35);
    g.add(bulb);
    host.addBox(0.015, 0.72, 0.015, dx, 3.06, -1.35, slateDarkMat, g, false, false);
  }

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

  // Enhancement realisme: kanopi/awning + neon "BUKA" + papan A-frame + outdoor AC + rak pickup dinamis + jerigen 5L + uap
  buildLaundryExteriorEnhancements(host, g, roofGrp, isLuxLaundry, host.laundryRealismRefs);
  buildLaundryPickupRack(host, g, -4.35, -1.65, Math.PI / 2, host.laundryRealismRefs);
  buildLaundryInteriorDetails(host, g, host.laundryRealismRefs);

  // Attach laundry customer group inside the building (customers line up at local z = +1.75 in front of counter!)
  g.add(host.laundryCustomersGroup);
}
