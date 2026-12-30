import { PropLod } from './propLod.ts';
import * as THREE from 'three';
import { attachContactShadow } from './characters/contactShadow.ts';

export interface OjolScooterVisual {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  bagLid: THREE.Object3D;
}

type MatFactory = (color: number, roughness?: number) => THREE.Material;

let cachedPlateTex: THREE.CanvasTexture | null = null;
let cachedBagTex: THREE.CanvasTexture | null = null;
let cachedTireBumpTex: THREE.CanvasTexture | null = null;
let cachedBodyDecalTex: THREE.CanvasTexture | null = null;
let cachedSeatLeatherTex: THREE.CanvasTexture | null = null;

function makeSharedScooterTex(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.userData.shared = true;
  return tex;
}

/** Bersihkan seluruh cache tekstur skuter ojol saat teardown dunia. */
export function disposeOjolScooterTextures(): void {
  cachedPlateTex?.dispose();
  cachedPlateTex = null;
  cachedBagTex?.dispose();
  cachedBagTex = null;
  cachedTireBumpTex?.dispose();
  cachedTireBumpTex = null;
  cachedBodyDecalTex?.dispose();
  cachedBodyDecalTex = null;
  cachedSeatLeatherTex?.dispose();
  cachedSeatLeatherTex = null;
}

function getLicensePlateTexture(): THREE.CanvasTexture {
  if (cachedPlateTex) return cachedPlateTex;
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 80;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, 160, 80);
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, 150, 70);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('B 4821 OJ', 80, 42);
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('08 · 29', 80, 64);
  }
  cachedPlateTex = makeSharedScooterTex(c, true);
  return cachedPlateTex;
}

function getTireTreadBump(): THREE.CanvasTexture {
  if (cachedTireBumpTex) return cachedTireBumpTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#303030';
    ctx.lineWidth = 4;
    for (let y = 0; y < 128; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(64, y + 10);
      ctx.lineTo(128, y);
      ctx.stroke();
    }
  }
  cachedTireBumpTex = makeSharedScooterTex(c, false);
  cachedTireBumpTex.wrapS = THREE.RepeatWrapping;
  cachedTireBumpTex.wrapT = THREE.RepeatWrapping;
  cachedTireBumpTex.repeat.set(8, 2);
  return cachedTireBumpTex;
}

function getBodyDecalTexture(): THREE.CanvasTexture {
  if (cachedBodyDecalTex) return cachedBodyDecalTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Rich emerald matic metallic paint gradient
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#16a34a');
    g.addColorStop(0.55, '#15803d');
    g.addColorStop(1, '#14532d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
    // Sleek sporty white + lime striping
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(16, 74);
    ctx.lineTo(240, 44);
    ctx.lineTo(240, 56);
    ctx.lineTo(16, 84);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.moveTo(24, 88);
    ctx.lineTo(220, 62);
    ctx.lineTo(220, 68);
    ctx.lineTo(24, 93);
    ctx.closePath();
    ctx.fill();
    // Subtle "125i" matic emblem
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'italic bold 16px system-ui, sans-serif';
    ctx.fillText('MATIC 125', 140, 36);
  }
  cachedBodyDecalTex = makeSharedScooterTex(c, true);
  return cachedBodyDecalTex;
}

function getSeatLeatherTexture(): THREE.CanvasTexture {
  if (cachedSeatLeatherTex) return cachedSeatLeatherTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#141923';
    ctx.fillRect(0, 0, 128, 128);
    // Fine leather grain
    for (let i = 0; i < 650; i++) {
      const x = (i * 53) % 128;
      const y = (i * 97) % 128;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, y, 2, 2);
    }
    // Contrast double stitching lines
    ctx.strokeStyle = '#334155';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(10, 6, 108, 116);
  }
  cachedSeatLeatherTex = makeSharedScooterTex(c, false);
  cachedSeatLeatherTex.colorSpace = THREE.SRGBColorSpace;
  return cachedSeatLeatherTex;
}

function getOjolThermalBagTexture(): THREE.CanvasTexture {
  if (cachedBagTex) return cachedBagTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Woven waterproof green tarpaulin fabric base
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 256, 1);
    for (let x = 0; x < 256; x += 4) ctx.fillRect(x, 0, 1, 256);

    // Subtle fabric crease shading at edges
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0.22)');
    grad.addColorStop(0.12, 'rgba(0,0,0,0)');
    grad.addColorStop(0.88, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // High-vis silver-yellow reflective safety strip
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 114, 256, 30);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 123, 256, 12);

    // Stitched border + dark nylon piping
    ctx.strokeStyle = '#0f291a';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 244, 244);

    // Clean modern Ojol circular emblem
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(128, 66, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#166534';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#15803d';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('OJOL', 128, 67);

    // Lower mesh pocket look
    ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
    ctx.fillRect(28, 166, 200, 64);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 166, 200, 64);
    ctx.fillStyle = '#dcfce7';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('DELIVERY', 128, 198);
  }
  cachedBagTex = makeSharedScooterTex(c, true);
  return cachedBagTex;
}

function buildScooterWheel(
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  discMat: THREE.Material,
  caliperMat: THREE.Material
): THREE.Group {
  const wg = new THREE.Group();
  const detail = new PropLod(8);

  // Smooth rounded pneumatic tire with subtle tread bump
  const tire = new THREE.Mesh(detail.geometry(low => new THREE.TorusGeometry(0.198, 0.062, low ? 8 : 16, low ? 20 : 28)), tireMat);
  tire.rotation.y = Math.PI / 2;
  tire.scale.set(1, 1, 0.88);
  tire.castShadow = true;
  wg.add(tire);

  // Machined alloy outer rim + inner lip
  const rimOuter = new THREE.Mesh(detail.geometry(low => new THREE.TorusGeometry(0.146, 0.015, low ? 6 : 10, low ? 16 : 24)), rimMat);
  rimOuter.rotation.y = Math.PI / 2;
  wg.add(rimOuter);

  const hub = new THREE.Mesh(detail.geometry(low => new THREE.CylinderGeometry(0.044, 0.044, 0.105, low ? 10 : 14)), rimMat);
  hub.rotation.z = Math.PI / 2;
  wg.add(hub);

  // 5 twin-spoke sporty alloy spokes
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    for (const spread of [-0.14, 0.14]) {
      const sa = a + spread;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.125, 0.014), rimMat);
      spoke.position.set(0, Math.cos(sa) * 0.08, Math.sin(sa) * 0.08);
      spoke.rotation.x = -sa;
      wg.add(spoke);
    }
  }

  // Vented brake rotor + metallic caliper
  const disc = new THREE.Mesh(detail.geometry(low => new THREE.CylinderGeometry(0.098, 0.098, 0.007, low ? 12 : 18)), discMat);
  disc.rotation.z = Math.PI / 2;
  disc.position.x = 0.046;
  wg.add(disc);

  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.042, 0.052), caliperMat);
  caliper.position.set(0.05, 0.068, -0.045);
  wg.add(caliper);

  detail.batch(wg);
  return wg;
}

/**
 * Realistic Indonesian green-black matic Ojol scooter (Honda Beat / Vario proportions) facing +Z.
 * Keeps exact wheel pivots (`wheels`) and hinged thermal delivery box lid (`bagLid`) for `ojolSystem.ts`.
 */
export function buildOjolScooterMesh(mat: MatFactory, passenger = false): OjolScooterVisual {
  const g = new THREE.Group();
  const detail = new PropLod(8);
  attachContactShadow(g, 0.56, 1.0, 0.02);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    roughness: 0.88,
    metalness: 0.04,
    bumpMap: getTireTreadBump(),
    bumpScale: 0.012,
  });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.24, metalness: 0.82 });
  const discMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.88 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.55 });
  const glossyGreenMat = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    roughness: 0.22,
    metalness: 0.28,
  });
  const decalGreenMat = new THREE.MeshStandardMaterial({
    map: getBodyDecalTexture(),
    roughness: 0.24,
    metalness: 0.24,
  });
  const darkGreenMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.58, metalness: 0.05 });
  const treadMat = mat(0x0f172a, 0.95);
  const matteBlackMat = mat(0x18202c, 0.82);
  const seatMat = new THREE.MeshStandardMaterial({
    map: getSeatLeatherTexture(),
    roughness: 0.78,
    metalness: 0.05,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.16, metalness: 0.92 });
  const redSpringMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.4 });
  const headLightLensMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef08a,
    emissiveIntensity: 1.05,
    roughness: 0.1,
    metalness: 0.1,
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0xbae6fd,
    emissiveIntensity: 0.9,
    roughness: 0.12,
  });
  const blinkerMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.95,
    roughness: 0.18,
  });

  // 1. Front & Rear Spoked Alloy Wheels
  const wheelFront = buildScooterWheel(tireMat, rimMat, discMat, caliperMat);
  wheelFront.name = 'Wheel_Front';
  wheelFront.position.set(0, 0.26, 0.61);
  g.add(wheelFront);

  // Independent pivots, shared wheel buffers for this scooter.
  const wheelRear = wheelFront.clone();
  wheelRear.name = 'Wheel_Rear';
  wheelRear.position.set(0, 0.26, -0.57);
  g.add(wheelRear);
  const wheels: THREE.Object3D[] = [wheelFront, wheelRear];

  // 2. Telescopic Front Fork + Aerodynamic Front Mudguard
  for (const sx of [-0.082, 0.082]) {
    const forkLower = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.34, 10), matteBlackMat);
    forkLower.position.set(sx, 0.40, 0.56);
    forkLower.rotation.x = -0.28;
    g.add(forkLower);
    const forkStanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 10), chromeMat);
    forkStanchion.position.set(sx, 0.64, 0.49);
    forkStanchion.rotation.x = -0.28;
    g.add(forkStanchion);
  }
  const frontFender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.282, 0.275, 0.145, 18, 1, true, -Math.PI * 0.44, Math.PI * 0.86),
    glossyGreenMat
  );
  frontFender.rotation.z = Math.PI / 2;
  frontFender.position.set(0, 0.27, 0.61);
  frontFender.castShadow = true;
  g.add(frontFender);

  // 3. Stepped Footboard Deck + Textured Rubber Mat + Green Side Skirts
  const deckShape = new THREE.Shape();
  deckShape.moveTo(-0.20, -0.34);
  deckShape.lineTo(0.20, -0.34);
  deckShape.quadraticCurveTo(0.23, 0.02, 0.17, 0.42);
  deckShape.lineTo(-0.17, 0.42);
  deckShape.quadraticCurveTo(-0.23, 0.02, -0.20, -0.34);
  const deckGeo = detail.geometry(low => new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.018,
    bevelSegments: low ? 2 : 3,
    curveSegments: low ? 6 : 12,
  }).rotateX(Math.PI / 2));
  const deck = new THREE.Mesh(deckGeo, matteBlackMat);
  deck.position.set(0, 0.285, 0.04);
  deck.castShadow = true;
  g.add(deck);

  // Ribbed rubber foot tread strips
  for (const sx of [-0.11, 0, 0.11]) {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.44), treadMat);
    tread.position.set(sx, 0.308, 0.06);
    g.add(tread);
  }
  for (const sx of [-0.20, 0.20]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.08, 0.62), glossyGreenMat);
    skirt.position.set(sx, 0.225, 0.05);
    g.add(skirt);
  }

  // 4. Sculpted Aerodynamic V-Nose Front Fairing (tapered, curved, realistic matic profile)
  const noseShape = new THREE.Shape();
  noseShape.moveTo(-0.15, 0.0);
  noseShape.quadraticCurveTo(-0.21, 0.24, -0.18, 0.52);
  noseShape.quadraticCurveTo(-0.12, 0.68, 0.0, 0.70);
  noseShape.quadraticCurveTo(0.12, 0.68, 0.18, 0.52);
  noseShape.quadraticCurveTo(0.21, 0.24, 0.15, 0.0);
  noseShape.closePath();
  const noseGeo = detail.geometry(low => new THREE.ExtrudeGeometry(noseShape, {
    depth: 0.10,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.03,
    bevelSegments: low ? 2 : 4,
    curveSegments: low ? 6 : 12,
  }));
  const nose = new THREE.Mesh(noseGeo, glossyGreenMat);
  nose.position.set(0, 0.33, 0.41);
  nose.rotation.x = -0.24;
  nose.castShadow = true;
  g.add(nose);

  // Glossy black center V-garnish + matte inner leg shield + grocery hook
  const centerGarnish = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.36, 0.04), matteBlackMat);
  centerGarnish.position.set(0, 0.80, 0.48);
  centerGarnish.rotation.x = -0.24;
  g.add(centerGarnish);

  const innerShield = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.54, 0.045), matteBlackMat);
  innerShield.position.set(0, 0.61, 0.35);
  innerShield.rotation.x = -0.24;
  g.add(innerShield);

  // Dual-beam LED Headlight + V-DRL strip + Angled Amber Turn Signals
  const headHousing = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.115, 0.05), matteBlackMat);
  headHousing.position.set(0, 0.70, 0.51);
  headHousing.rotation.x = -0.24;
  g.add(headHousing);

  for (const sx of [-0.06, 0.06]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.035), headLightLensMat);
    lens.position.set(sx, 0.70, 0.528);
    lens.rotation.x = -0.24;
    lens.rotation.y = sx > 0 ? 0.16 : -0.16;
    g.add(lens);
  }
  const drl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.016, 0.025), drlMat);
  drl.position.set(0, 0.752, 0.52);
  drl.rotation.x = -0.24;
  g.add(drl);

  for (const sx of [-0.145, 0.145]) {
    const blinker = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.038, 0.035), blinkerMat);
    blinker.position.set(sx, 0.82, 0.485);
    blinker.rotation.x = -0.24;
    blinker.rotation.y = sx > 0 ? 0.32 : -0.32;
    g.add(blinker);
  }

  // 5. Sleek Handlebar Head Cowl, Tinted Wind Visor, Digital Speedometer, Levers & Mirrors
  const cowlGeo = detail.geometry(low => new THREE.SphereGeometry(0.15, low ? 12 : 16, low ? 8 : 12));
  const cowl = new THREE.Mesh(cowlGeo, glossyGreenMat);
  cowl.scale.set(1.15, 0.46, 0.68);
  cowl.position.set(0, 1.04, 0.36);
  cowl.castShadow = true;
  g.add(cowl);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.20, 0.085, 0.018),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.3, transparent: true, opacity: 0.86 })
  );
  visor.position.set(0, 1.11, 0.41);
  visor.rotation.x = -0.52;
  g.add(visor);

  const speedo = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.06, 0.012),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x38bdf8, emissiveIntensity: 0.55, roughness: 0.15 })
  );
  speedo.position.set(0, 1.07, 0.30);
  speedo.rotation.x = -0.68;
  g.add(speedo);

  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.66, 12), chromeMat);
  handleBar.rotation.z = Math.PI / 2;
  handleBar.position.set(0, 1.03, 0.34);
  g.add(handleBar);

  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.125, 12), matteBlackMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx * 0.295, 1.03, 0.34);
    g.add(grip);

    const barEnd = new THREE.Mesh(detail.geometry(low => new THREE.SphereGeometry(0.022, low ? 6 : 8, low ? 4 : 8)), chromeMat);
    barEnd.position.set(sx * 0.36, 1.03, 0.34);
    g.add(barEnd);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.011, 0.016), chromeMat);
    lever.position.set(sx * 0.265, 1.015, 0.39);
    lever.rotation.y = sx * -0.22;
    g.add(lever);

    // Curved mirror stalk + sleek polygon mirror housing
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.14, 1.07, 0.35),
      new THREE.Vector3(sx * 0.19, 1.17, 0.35),
      new THREE.Vector3(sx * 0.24, 1.23, 0.35),
    ]);
    const stalk = new THREE.Mesh(detail.geometry(low => new THREE.TubeGeometry(stalkCurve, low ? 5 : 8, 0.0055, low ? 4 : 6, false)), matteBlackMat);
    g.add(stalk);

    const mirrorShell = new THREE.Mesh(detail.geometry(low => new THREE.SphereGeometry(0.056, low ? 8 : 12, low ? 6 : 10)), matteBlackMat);
    mirrorShell.scale.set(1.3, 0.72, 0.36);
    mirrorShell.position.set(sx * 0.26, 1.235, 0.35);
    g.add(mirrorShell);

    const mirrorGlass = new THREE.Mesh(new THREE.CircleGeometry(0.044, 12), chromeMat);
    mirrorGlass.scale.set(1.25, 0.7, 1);
    mirrorGlass.position.set(sx * 0.26, 1.235, 0.328);
    mirrorGlass.rotation.y = Math.PI;
    g.add(mirrorGlass);
  }

  // 6. Sleek Tapered Rear Fairing with Metallic Decal Side Panels
  const rearShape = new THREE.Shape();
  rearShape.moveTo(-0.32, 0.0);
  rearShape.lineTo(0.32, 0.0);
  rearShape.quadraticCurveTo(0.42, 0.14, 0.34, 0.32);
  rearShape.lineTo(-0.34, 0.28);
  rearShape.quadraticCurveTo(-0.42, 0.14, -0.32, 0.0);
  const rearGeo = detail.geometry(low => new THREE.ExtrudeGeometry(rearShape, {
    depth: 0.30,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.028,
    bevelSegments: low ? 2 : 4,
    curveSegments: low ? 6 : 12,
  }).rotateY(Math.PI / 2));
  const rearBody = new THREE.Mesh(rearGeo, glossyGreenMat);
  rearBody.position.set(-0.15, 0.37, -0.27);
  rearBody.castShadow = true;
  g.add(rearBody);

  // Side decal trim plaques (sleek white-lime matic graphics)
  for (const sx of [-0.197, 0.197]) {
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.20), decalGreenMat);
    plaque.position.set(sx, 0.53, -0.28);
    plaque.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(plaque);
  }

  // Rear red coil shock absorber visible above rear wheel
  const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.24, 10), redSpringMat);
  shock.position.set(-0.13, 0.38, -0.49);
  shock.rotation.x = 0.22;
  g.add(shock);

  // 7. Contoured Stitched Leather Rider Saddle (top y ≈ 0.78-0.79 for ojolSystem rider!)
  const seatFront = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.165, 0.36, 14), seatMat);
  seatFront.rotation.x = Math.PI / 2;
  seatFront.scale.set(1.0, 1.0, 0.44);
  seatFront.position.set(0, 0.74, -0.08);
  seatFront.castShadow = true;
  g.add(seatFront);

  const seatRear = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.175, 0.36, 14), seatMat);
  seatRear.rotation.x = Math.PI / 2;
  seatRear.scale.set(1.0, 1.0, 0.46);
  seatRear.position.set(0, 0.76, -0.36);
  seatRear.castShadow = true;
  g.add(seatRear);

  // 8. Rear LED Tail Light, Mudguard & Crisp License Plate
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.075, 0.036), tailLightMat);
  tailLight.position.set(0, 0.60, -0.66);
  g.add(tailLight);

  const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.22, 0.032), matteBlackMat);
  rearFender.position.set(0, 0.42, -0.71);
  rearFender.rotation.x = 0.26;
  g.add(rearFender);

  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.155, 0.078),
    new THREE.MeshBasicMaterial({ map: getLicensePlateTexture(), side: THREE.DoubleSide })
  );
  plate.position.set(0, 0.43, -0.732);
  plate.rotation.y = Math.PI;
  plate.rotation.x = -0.26;
  g.add(plate);

  // 9. Angled Exhaust Muffler with Chrome Heat Shield + Kickstand
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.034, 0.44, 12), matteBlackMat);
  muffler.rotation.x = Math.PI / 2 + 0.16;
  muffler.position.set(0.165, 0.30, -0.47);
  g.add(muffler);

  const mufflerTip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.06, 10), chromeMat);
  mufflerTip.rotation.x = Math.PI / 2 + 0.16;
  mufflerTip.position.set(0.165, 0.335, -0.70);
  g.add(mufflerTip);

  const heatShield = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.042, 0.28, 12, 1, true, 0, Math.PI), chromeMat);
  heatShield.rotation.x = Math.PI / 2 + 0.16;
  heatShield.rotation.z = -Math.PI / 2;
  heatShield.position.set(0.172, 0.304, -0.46);
  g.add(heatShield);

  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.30, 8), matteBlackMat);
  stand.position.set(-0.21, 0.15, -0.06);
  stand.rotation.z = 0.34;
  if (!passenger) g.add(stand);

  // 10. Tubular Rear Rack + Woven Tarpaulin Insulated Ojol Delivery Bag + Hinged Lid
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.026, 0.40), matteBlackMat);
  rack.position.set(0, 0.74, -0.66);
  g.add(rack);

  if (passenger) {
    // Extra passenger seat instead of the courier's cargo box.
    seatRear.scale.y = 1.44;
    seatRear.position.z = -0.44;
    detail.batch(g);
    return { group: g, wheels, bagLid: new THREE.Group() };
  }

  const bagTexMat = new THREE.MeshStandardMaterial({ map: getOjolThermalBagTexture(), roughness: 0.62 });
  // The four printed faces share a draw. Keep the lid and bottom colours intact.
  const bagGeo = new THREE.BoxGeometry(0.44, 0.38, 0.41);
  const indices = bagGeo.getIndex();
  if (indices) {
    const faces = indices.array;
    bagGeo.setIndex([...faces.slice(0, 12), ...faces.slice(24), ...faces.slice(12, 24)]);
    bagGeo.clearGroups();
    bagGeo.addGroup(0, 24, 0);
    bagGeo.addGroup(24, 6, 1);
    bagGeo.addGroup(30, 6, 2);
  }
  const bagBox = new THREE.Mesh(bagGeo, [bagTexMat, darkGreenMat, matteBlackMat]);
  bagBox.position.set(0, 0.94, -0.66);
  bagBox.castShadow = true;
  g.add(bagBox);

  // Nylon corner piping & side strap buckles
  for (const sx of [-0.22, 0.22]) {
    for (const sz of [-0.865, -0.455]) {
      const piping = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.385, 8), matteBlackMat);
      piping.position.set(sx, 0.94, sz);
      g.add(piping);
    }
  }

  // Hinged top lid (`bagLid` pivot kept exact for `ojolSystem.ts`)
  const lidPivot = new THREE.Group();
  lidPivot.name = 'BagLid';
  lidPivot.position.set(0, 1.13, -0.865);
  const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.43), darkGreenMat);
  lidMesh.position.set(0, 0.03, 0.205);
  lidMesh.castShadow = true;
  lidPivot.add(lidMesh);

  const lidZipper = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.016, 0.44), matteBlackMat);
  lidZipper.position.set(0, 0.004, 0.205);
  lidPivot.add(lidZipper);

  const lidHandle = new THREE.Mesh(detail.geometry(low => new THREE.TorusGeometry(0.055, 0.009, low ? 5 : 6, low ? 8 : 12, Math.PI)), matteBlackMat);
  lidHandle.position.set(0, 0.058, 0.205);
  lidPivot.add(lidHandle);

  detail.batch(lidPivot);
  g.add(lidPivot);
  detail.batch(g);

  return { group: g, wheels, bagLid: lidPivot };
}
