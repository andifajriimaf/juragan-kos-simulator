import { addPropLod, PropLod } from './propLod.ts';
import { batchRigidChildren } from './rigidBatches.ts';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type MatFactory = (color: number, roughness?: number) => THREE.Material;

let cachedKraftTex: THREE.CanvasTexture | null = null;
let cachedShippingLabelTex: THREE.CanvasTexture | null = null;
let cachedPlasticCrinkleTex: THREE.CanvasTexture | null = null;
let cachedUmbrellaNylonTex: THREE.CanvasTexture | null = null;
let cachedWoodGrainTex: THREE.CanvasTexture | null = null;
let cachedBristleTex: THREE.CanvasTexture | null = null;
let cachedRoseHolesTex: THREE.CanvasTexture | null = null;
let cachedCoffeeTopTex: THREE.CanvasTexture | null = null;

function makeSharedCanvasTex(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.userData.shared = true;
  return tex;
}

/** Bersihkan seluruh cache tekstur prop tangan saat teardown dunia. */
export function disposeHandPropTextures(): void {
  cachedKraftTex?.dispose();
  cachedKraftTex = null;
  cachedShippingLabelTex?.dispose();
  cachedShippingLabelTex = null;
  cachedPlasticCrinkleTex?.dispose();
  cachedPlasticCrinkleTex = null;
  cachedUmbrellaNylonTex?.dispose();
  cachedUmbrellaNylonTex = null;
  cachedWoodGrainTex?.dispose();
  cachedWoodGrainTex = null;
  cachedBristleTex?.dispose();
  cachedBristleTex = null;
  cachedRoseHolesTex?.dispose();
  cachedRoseHolesTex = null;
  cachedCoffeeTopTex?.dispose();
  cachedCoffeeTopTex = null;
}

function getKraftCardboardTexture(): THREE.CanvasTexture {
  if (cachedKraftTex) return cachedKraftTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#c88d51';
    ctx.fillRect(0, 0, 256, 256);
    // Subtle corrugated horizontal rib shading
    for (let y = 0; y < 256; y += 6) {
      ctx.fillStyle = 'rgba(92, 52, 18, 0.065)';
      ctx.fillRect(0, y, 256, 2);
    }
    // Natural kraft paper flecks & fibers
    for (let i = 0; i < 900; i++) {
      const x = (i * 73) % 256;
      const y = (i * 131) % 256;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,240,210,0.09)' : 'rgba(80,45,14,0.08)';
      ctx.fillRect(x, y, 3, 1);
    }
    // Subtle darkened worn edges
    ctx.strokeStyle = 'rgba(72, 38, 12, 0.24)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 248);
  }
  cachedKraftTex = makeSharedCanvasTex(c, true);
  return cachedKraftTex;
}

function getShippingLabelTexture(): THREE.CanvasTexture {
  if (cachedShippingLabelTex) return cachedShippingLabelTex;
  const c = document.createElement('canvas');
  c.width = 220;
  c.height = 160;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 220, 160);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, 214, 154);

    // Header badges
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(10, 10, 86, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('FRAGILE', 20, 28);

    ctx.fillStyle = '#15803d';
    ctx.fillRect(104, 10, 106, 26);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('OJOL EXPR', 114, 28);

    // Recipient lines
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('KEPADA: PENGHUNI KOS', 12, 54);
    ctx.fillStyle = '#475569';
    ctx.fillRect(12, 62, 126, 5);
    ctx.fillRect(12, 72, 102, 4);
    ctx.fillRect(12, 81, 88, 4);

    // Mini QR code block on right
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(154, 46, 52, 52);
    ctx.fillStyle = '#f8fafc';
    for (let r = 0; r < 6; r++) {
      for (let col = 0; col < 6; col++) {
        if ((r * 7 + col * 3) % 2 === 0) {
          ctx.fillRect(158 + col * 7, 50 + r * 7, 5, 5);
        }
      }
    }

    // Crisp barcode at bottom
    ctx.fillStyle = '#0f172a';
    let bx = 14;
    const widths = [3, 2, 5, 2, 3, 4, 2, 2, 5, 3, 2, 4, 3, 2, 5, 2, 3, 4, 2, 3, 2, 4, 3, 2, 5, 2, 3];
    for (let i = 0; i < widths.length && bx < 204; i++) {
      if (i % 2 === 0) ctx.fillRect(bx, 108, widths[i], 36);
      bx += widths[i] + 2;
    }
  }
  cachedShippingLabelTex = makeSharedCanvasTex(c, true);
  return cachedShippingLabelTex;
}

function getPlasticCrinkleBump(): THREE.CanvasTexture {
  if (cachedPlasticCrinkleTex) return cachedPlasticCrinkleTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    // Soft vertical plastic gathering folds & light crinkles
    for (let x = 0; x < 256; x += 14) {
      const grad = ctx.createLinearGradient(x, 0, x + 14, 0);
      grad.addColorStop(0, '#5a5a5a');
      grad.addColorStop(0.5, '#b2b2b2');
      grad.addColorStop(1, '#5a5a5a');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 14, 256);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      const x = (i * 37) % 256;
      const y = (i * 59) % 256;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 28, y + 36);
      ctx.stroke();
    }
  }
  cachedPlasticCrinkleTex = makeSharedCanvasTex(c, false);
  cachedPlasticCrinkleTex.wrapS = THREE.RepeatWrapping;
  cachedPlasticCrinkleTex.wrapT = THREE.RepeatWrapping;
  return cachedPlasticCrinkleTex;
}

function getUmbrellaNylonBump(): THREE.CanvasTexture {
  if (cachedUmbrellaNylonTex) return cachedUmbrellaNylonTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#888888';
    ctx.fillRect(0, 0, 256, 256);
    // Fine ripstop nylon crosshatch
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 256, 1);
    for (let x = 0; x < 256; x += 4) ctx.fillRect(x, 0, 1, 256);
    // 8 crisp stitched panel seams
    ctx.fillStyle = '#383838';
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(i * 32, 0, 3, 256);
    }
  }
  cachedUmbrellaNylonTex = makeSharedCanvasTex(c, false);
  cachedUmbrellaNylonTex.wrapS = THREE.RepeatWrapping;
  cachedUmbrellaNylonTex.wrapT = THREE.RepeatWrapping;
  return cachedUmbrellaNylonTex;
}

function getWoodGrainTexture(): THREE.CanvasTexture {
  if (cachedWoodGrainTex) return cachedWoodGrainTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#a46936';
    ctx.fillRect(0, 0, 128, 256);
    for (let x = 0; x < 128; x += 3) {
      ctx.fillStyle = x % 6 === 0 ? 'rgba(65,34,12,0.18)' : 'rgba(230,185,130,0.1)';
      ctx.fillRect(x, 0, 2, 256);
    }
    // Subtle bamboo/wood nodes
    ctx.fillStyle = 'rgba(55, 28, 10, 0.25)';
    ctx.fillRect(0, 82, 128, 4);
    ctx.fillRect(0, 174, 128, 4);
  }
  cachedWoodGrainTex = makeSharedCanvasTex(c, true);
  return cachedWoodGrainTex;
}

function getBroomBristleTexture(): THREE.CanvasTexture {
  if (cachedBristleTex) return cachedBristleTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#5c3312';
    ctx.fillRect(0, 0, 128, 128);
    // Fine vertical natural ijuk / straw fiber strands
    for (let x = 0; x < 128; x += 2) {
      const shade = (x * 17) % 3;
      ctx.fillStyle = shade === 0 ? '#3b1f0a' : shade === 1 ? '#8a5220' : '#b87630';
      ctx.fillRect(x, 0, 1.5, 128);
    }
    // Woven rattan stitching across upper third
    ctx.fillStyle = '#d9a05b';
    ctx.fillRect(0, 18, 128, 5);
    ctx.fillRect(0, 32, 128, 4);
  }
  cachedBristleTex = makeSharedCanvasTex(c, true);
  return cachedBristleTex;
}

function getWateringRoseTexture(): THREE.CanvasTexture {
  if (cachedRoseHolesTex) return cachedRoseHolesTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.stroke();
    // Concentric sprinkler perforations
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(64, 64, 3.5, 0, Math.PI * 2);
    ctx.fill();
    for (const [radius, count] of [[18, 8], [34, 14], [48, 20]]) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(64 + Math.cos(a) * radius, 64 + Math.sin(a) * radius, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  cachedRoseHolesTex = makeSharedCanvasTex(c, true);
  return cachedRoseHolesTex;
}

function getCoffeeSurfaceTexture(): THREE.CanvasTexture {
  if (cachedCoffeeTopTex) return cachedCoffeeTopTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, '#260f04');
    grad.addColorStop(0.55, '#3b1806');
    grad.addColorStop(0.84, '#7c3a12');
    grad.addColorStop(1, '#c27834');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    // Delicate foam crema bubbles around rim
    ctx.fillStyle = 'rgba(235, 185, 120, 0.45)';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = 44 + (i % 3) * 4;
      ctx.beginPath();
      ctx.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 2.5 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  cachedCoffeeTopTex = makeSharedCanvasTex(c, true);
  return cachedCoffeeTopTex;
}

/**
 * Realistic translucent crinkled red polyethylene plastic bag (kresek Warung Bu Dewi)
 * with visible styrofoam food box + rubber band inside, tied knot, and thin flat ribbon handles.
 */
export function createDetailedKresekMesh(mat: MatFactory): THREE.Group {
  const kg = new THREE.Group();
  const detail = new PropLod(5);

  const bagMat = new THREE.MeshStandardMaterial({
    color: 0xe63946,
    roughness: 0.28,
    metalness: 0.04,
    bumpMap: getPlasticCrinkleBump(),
    bumpScale: 0.008,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });
  const knotMat = new THREE.MeshStandardMaterial({
    color: 0xc81e2b,
    roughness: 0.34,
    bumpMap: getPlasticCrinkleBump(),
    bumpScale: 0.006,
  });
  const boxMat = mat(0xf8fafc, 0.78);
  const bandMat = mat(0xf59e0b, 0.5);

  // Softly gathered plastic bag body with weighted bottom & pinched neck
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.11, 0.006),
    new THREE.Vector2(0.148, 0.042),
    new THREE.Vector2(0.144, 0.115),
    new THREE.Vector2(0.116, 0.188),
    new THREE.Vector2(0.068, 0.232),
    new THREE.Vector2(0.026, 0.258),
  ];
  const bagGeometry = detail.geometry(low => {
    const bodyGeo = new THREE.LatheGeometry(pts, low ? 16 : 28);
    const pos = bodyGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.01 && y > 0.025 && y < 0.245) {
        const a = Math.atan2(z, x);
        const wave = 1 + 0.038 * Math.sin(a * 7 + y * 14) * Math.sin((y / 0.25) * Math.PI);
        pos.setX(i, x * wave);
        pos.setZ(i, z * wave * 0.76);
      } else {
        pos.setZ(i, z * 0.76);
      }
    }
    bodyGeo.computeVertexNormals();
    return bodyGeo;
  });
  const body = new THREE.Mesh(bagGeometry, bagMat);
  body.castShadow = true;
  kg.add(body);

  // Visible styrofoam takeaway box + lid seam + rubber band inside
  const styroBase = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.048, 0.125), boxMat);
  styroBase.position.y = 0.056;
  kg.add(styroBase);
  const styroLid = new THREE.Mesh(new THREE.BoxGeometry(0.172, 0.026, 0.13), boxMat);
  styroLid.position.y = 0.092;
  kg.add(styroLid);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.008, 0.014), bandMat);
  band.position.y = 0.095;
  kg.add(band);

  // Pinched tied knot + pleated collar
  const knot = new THREE.Mesh(detail.geometry(low => new THREE.SphereGeometry(0.03, low ? 8 : 12, low ? 5 : 10)), knotMat);
  knot.scale.set(1.1, 0.65, 0.85);
  knot.position.y = 0.256;
  kg.add(knot);

  // Realistic thin flat-ribbon plastic handle loops (flattened TubeGeometry)
  const loopGeometry = detail.geometry(low => {
    const handles = [-1, 1].map(side => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.012, 0.254, -0.016),
        new THREE.Vector3(side * 0.046, 0.298, -0.012),
        new THREE.Vector3(side * 0.024, 0.342, 0.0),
        new THREE.Vector3(side * 0.044, 0.296, 0.012),
        new THREE.Vector3(side * 0.012, 0.254, 0.016),
      ]);
      const handleGeo = new THREE.TubeGeometry(curve, low ? 10 : 18, 0.0075, low ? 4 : 6, false);
      handleGeo.scale(1.0, 1.0, 0.55); // flat ribbon cross-section
      return handleGeo;
    });
    const loops = mergeGeometries(handles);
    for (const geo of handles) geo.dispose();
    if (!loops) throw new Error('Incompatible bag handles');
    return loops;
  });
  // Keep the transparent body separate for depth sorting.
  kg.add(new THREE.Mesh(loopGeometry, bagMat));
  detail.batch(kg);
  return kg;
}

/**
 * Realistic corrugated kraft cardboard Ojol parcel with paper fiber texture,
 * folded top flap seam, glossy translucent BOPP packing tape, and QR/barcode shipping label.
 */
export function createDetailedParcelMesh(
  _mat: MatFactory,
  w = 0.32,
  h = 0.22,
  d = 0.26
): THREE.Group {
  const pg = new THREE.Group();
  const kraftMat = new THREE.MeshStandardMaterial({
    map: getKraftCardboardTexture(),
    roughness: 0.88,
    metalness: 0.02,
  });
  const seamMat = new THREE.MeshStandardMaterial({ color: 0x6b3f16, roughness: 0.92 });
  const tapeMat = new THREE.MeshStandardMaterial({
    color: 0x9a5a22,
    roughness: 0.16,
    flatShading: true,
    metalness: 0.08,
    transparent: true,
    opacity: 0.86,
  });

  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), kraftMat);
  box.castShadow = true;
  pg.add(box);

  // Folded top cardboard flap seam line
  const seam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.002, 0.003, 0.004), seamMat);
  seam.position.y = h / 2 + 0.001;
  const trim = new THREE.Group();
  trim.add(seam);

  // Glossy BOPP packing tape strip across top and wrapping cleanly down sides
  // Continuous strip around three faces. Front-facing winding on both ends
  // avoids double-sided transparency and eliminates the hidden faces of three boxes.
  const tape = new THREE.BufferGeometry();
  const x = w / 2 + 0.003;
  const top = h / 2 + 0.0035;
  const bottom = h * 0.14;
  tape.setAttribute('position', new THREE.Float32BufferAttribute([
    -x, bottom, -0.027, -x, bottom, 0.027, -x, top, -0.027, -x, top, 0.027,
    x, top, -0.027, x, top, 0.027, x, bottom, -0.027, x, bottom, 0.027,
  ], 3));
  tape.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6, 6, 5, 7]);
  tape.computeVertexNormals();
  trim.add(new THREE.Mesh(tape, tapeMat));

  // Printed shipping label with QR code, barcode & FRAGILE badge
  const labelMat = new THREE.MeshStandardMaterial({ map: getShippingLabelTexture(), roughness: 0.42 });
  const topLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.145, 0.105), labelMat);
  topLabel.rotation.x = -Math.PI / 2;
  topLabel.position.set(0.045, h / 2 + 0.004, 0.054);
  pg.add(topLabel);

  const sideLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.105, 0.075), labelMat);
  sideLabel.position.set(0, 0.005, d / 2 + 0.0025);
  pg.add(sideLabel);

  batchRigidChildren(pg);
  // Keep the box and shipping labels visible at both distances.
  addPropLod(pg, trim, new THREE.Group(), 5);
  return pg;
}

/** Standalone umbrella retains its original scene coordinates. */
export function createDetailedUmbrellaMesh(canopyHex: number, _mat: MatFactory): THREE.Group {
  const { group } = buildUmbrella(canopyHex, true);
  return group;
}

function buildUmbrella(canopyHex: number, useLod = false) {
  const detail = useLod ? new PropLod(7) : null;
  const shape = (build: (compact: boolean) => THREE.BufferGeometry) =>
    detail ? detail.geometry(build) : build(false);
  const g = new THREE.Group();
  const cx = 0.24;
  const cy = 1.56;
  const cz = 0.14;

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.24, metalness: 0.78 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a34a, roughness: 0.26, metalness: 0.85 });
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.78 });
  const woodHandleMat = new THREE.MeshStandardMaterial({
    map: getWoodGrainTexture(),
    color: 0x8b4c1f,
    roughness: 0.42,
    metalness: 0.06,
  });

  // Main shaft
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.90, 12), poleMat);
  pole.position.set(cx, cy, cz);
  g.add(pole);

  // Brass collar ring + smooth wood-grain J-hook handle
  const brassRing = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 12), brassMat);
  brassRing.position.set(cx, cy - 0.38, cz);
  g.add(brassRing);

  const gripShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.016, 0.11, 12), woodHandleMat);
  gripShaft.position.set(cx, cy - 0.445, cz);
  g.add(gripShaft);

  const jHook = new THREE.Mesh(shape(compact => new THREE.TorusGeometry(0.042, 0.0155, compact ? 6 : 10, compact ? 12 : 18, Math.PI)), woodHandleMat);
  jHook.position.set(cx, cy - 0.50, cz - 0.042);
  jHook.rotation.y = Math.PI / 2;
  jHook.rotation.z = Math.PI;
  g.add(jHook);

  const handleTip = new THREE.Mesh(shape(compact => new THREE.SphereGeometry(0.0155, compact ? 6 : 10, compact ? 5 : 8)), woodHandleMat);
  handleTip.position.set(cx, cy - 0.50, cz - 0.084);
  g.add(handleTip);

  // Runner collar inside canopy
  const runner = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.045, 12), poleMat);
  runner.position.set(cx, cy + 0.25, cz);
  g.add(runner);

  // Smooth high-segment 8-panel scalloped nylon dome
  const domeGeometry = shape(compact => {
    const canopyGeo = new THREE.SphereGeometry(0.62, compact ? 32 : 48, compact ? 10 : 16, 0, Math.PI * 2, 0, Math.PI * 0.46);
    const pos = canopyGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.04) {
        const a = Math.atan2(z, x);
        const ribWave = Math.abs(Math.cos(a * 4));
        const edgeFactor = Math.min(1, r / 0.62);
        const scaleR = 1 + (ribWave - 0.5) * 0.048 * edgeFactor;
        const scallopY = (1 - ribWave) * 0.028 * edgeFactor * edgeFactor;
        pos.setX(i, x * scaleR);
        pos.setZ(i, z * scaleR);
        pos.setY(i, y + scallopY);
      }
    }
    canopyGeo.computeVertexNormals();
    return canopyGeo;
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: canopyHex,
    roughness: 0.38,
    metalness: 0.05,
    bumpMap: getUmbrellaNylonBump(),
    bumpScale: 0.008,
    side: THREE.DoubleSide,
  });
  const dome = new THREE.Mesh(domeGeometry, canopyMat);
  // Keep the crown fixed to the shaft while the fabric and ribs unfold together.
  const crown = new THREE.Group();
  const crownHeight = 0.62 * 0.82;
  crown.position.set(cx, cy + crownHeight, cz);
  g.add(crown);
  dome.position.y = -crownHeight;
  dome.scale.set(1, 0.82, 1);
  dome.castShadow = true;
  crown.add(dome);

  // 8 inner metallic support ribs + end beads
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.44, 6), ribMat);
    rib.position.set(Math.cos(a) * 0.21, 0.34 - crownHeight, Math.sin(a) * 0.21);
    rib.rotation.y = -a;
    rib.rotation.z = Math.PI / 2 - 0.42;
    crown.add(rib);

    const tipBead = new THREE.Mesh(shape(compact => new THREE.SphereGeometry(0.01, 6, compact ? 4 : 6)), poleMat);
    tipBead.position.set(Math.cos(a) * 0.625, 0.068 - crownHeight, Math.sin(a) * 0.625);
    crown.add(tipBead);
  }

  // Top ferrule cap & finial spike
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, 0.04, 12), brassMat);
  ferrule.position.set(cx, cy + 0.515, cz);
  g.add(ferrule);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.085, 12), poleMat);
  tip.position.set(cx, cy + 0.575, cz);
  g.add(tip);

  detail?.batch(crown);
  detail?.batch(g);
  g.userData.canopyMat = canopyMat;
  g.visible = false;
  return { group: g, canopyMat, crown, gripShaft };
}

/** Pivot at the actual wooden grip so tilting the pole never pulls it out of the hand. */
export function createPalmUmbrellaMesh(canopyHex: number, batch: boolean | 'street' | 'kos' = false) {
  const holder = new THREE.Group();
  const { group, canopyMat, crown, gripShaft } = buildUmbrella(canopyHex, typeof batch === 'string');
  group.visible = true;
  group.position.copy(gripShaft.position).negate();
  if (batch) {
    holder.name = batch === true ? 'marketUmbrella' : batch + 'Umbrella';
    if (batch === true) {
      const dome = crown.children.find(part => part instanceof THREE.Mesh && part.material === canopyMat);
      if (dome) dome.name = 'marketUmbrellaDome';
      batchRigidChildren(crown);
      batchRigidChildren(group);
    }
  }
  holder.add(group);
  return bindPalmUmbrella(holder, crown, canopyMat);
}

export function bindPalmUmbrella(holder: THREE.Group, crown: THREE.Group, canopyMat: THREE.MeshStandardMaterial) {
  const setLift = (lift: number) => {
    // Raise the folded umbrella beside the head before tilting it inwards.
    const open = THREE.MathUtils.smoothstep(lift, 0.72, 0.98);
    const radius = 0.08 + 0.92 * open;
    crown.scale.set(radius, 1.55 - 0.55 * open, radius);
    holder.rotation.set(-0.185 * open, 0, 0.15 - 0.215 * open);
  };
  return { group: holder, canopyMat, setLift };
}

/**
 * Authentic Indonesian sapu ijuk/straw broom with wood-grain bamboo handle,
 * hanging loop cap, sculpted hood, metallic collar, and fine textured fanned bristles.
 */
export function createDetailedBroomMesh(mat: MatFactory): THREE.Group {
  const broom = new THREE.Group();
  const detail = new PropLod(5);
  const woodMat = new THREE.MeshStandardMaterial({
    map: getWoodGrainTexture(),
    roughness: 0.62,
    metalness: 0.04,
  });
  const capMat = mat(0xc81e2b, 0.42);
  const hoodMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.46, metalness: 0.18 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.28, metalness: 0.8 });
  const bristleMat = new THREE.MeshStandardMaterial({
    map: getBroomBristleTexture(),
    roughness: 0.9,
    metalness: 0.02,
  });

  // Wood-grain bamboo handle
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 1.08, 12), woodMat);
  stick.position.set(0, -0.14, 0);
  broom.add(stick);

  // Rubber grip cap + hanging eyelet at top
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.0155, 0.085, 12), capMat);
  cap.position.set(0, 0.41, 0);
  broom.add(cap);
  const eyelet = new THREE.Mesh(detail.geometry(low => new THREE.TorusGeometry(0.016, 0.004, low ? 4 : 6, low ? 8 : 12)), capMat);
  eyelet.position.set(0, 0.462, 0);
  broom.add(eyelet);

  // Sculpted tapered broom hood + metallic rivet collar
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.118, 0.115, 14), hoodMat);
  hood.scale.set(1.28, 1, 0.38);
  hood.position.set(0, -0.68, 0);
  broom.add(hood);

  const band = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.022, 0.062), bandMat);
  band.position.set(0, -0.736, 0);
  broom.add(band);

  // Tapered fanned fine-textured bristle wedge (extruded smooth fan + subtle side tufts)
  const fanShape = new THREE.Shape();
  fanShape.moveTo(-0.12, 0.0);
  fanShape.lineTo(0.12, 0.0);
  fanShape.lineTo(0.155, -0.22);
  fanShape.quadraticCurveTo(0, -0.24, -0.155, -0.22);
  fanShape.closePath();
  const fanGeo = detail.geometry(low => new THREE.ExtrudeGeometry(fanShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: low ? 1 : 2,
    curveSegments: low ? 5 : 12,
  }));
  const fan = new THREE.Mesh(fanGeo, bristleMat);
  fan.position.set(0, -0.74, -0.018);
  fan.castShadow = true;
  broom.add(fan);

  detail.batch(broom);
  return broom;
}

/**
 * Realistic garden watering can (gembor siram) with smooth molded body, splash guard rim,
 * curved ergonomic handle, tapered spout, and perforated brass-yellow sprinkler rose head.
 */
export function createDetailedWateringCanMesh(mat: MatFactory): THREE.Group {
  const watering = new THREE.Group();
  const detail = new PropLod(5);
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.32, metalness: 0.12 });
  const darkGreenMat = mat(0x14532d, 0.45);
  const roseBodyMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.34, metalness: 0.35 });
  const roseFaceMat = new THREE.MeshStandardMaterial({
    map: getWateringRoseTexture(),
    roughness: 0.36,
    metalness: 0.35,
  });

  // Smooth tapered molded body
  const bodyPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.115),
    new THREE.Vector2(0.122, -0.115),
    new THREE.Vector2(0.126, -0.08),
    new THREE.Vector2(0.112, 0.095),
    new THREE.Vector2(0.104, 0.115),
  ];
  const body = new THREE.Mesh(detail.geometry(low => new THREE.LatheGeometry(bodyPts, low ? 16 : 24)), greenMat);
  body.castShadow = true;
  watering.add(body);

  // Top rolled rim + half splash shield
  const rim = new THREE.Mesh(detail.geometry(low => new THREE.TorusGeometry(0.104, 0.011, low ? 5 : 10, low ? 16 : 24)), darkGreenMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.115;
  watering.add(rim);

  const splashGuard = new THREE.Mesh(
    new THREE.CircleGeometry(0.102, 18, -Math.PI * 0.5, Math.PI),
    darkGreenMat
  );
  splashGuard.rotation.x = -Math.PI / 2;
  splashGuard.position.y = 0.113;
  watering.add(splashGuard);

  // Smooth curved top-to-back handle
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.065, -0.118),
    new THREE.Vector3(0, 0.04, -0.19),
    new THREE.Vector3(0, 0.185, -0.115),
    new THREE.Vector3(0, 0.20, 0.015),
    new THREE.Vector3(0, 0.115, 0.088),
  ]);
  const handle = new THREE.Mesh(detail.geometry(low => new THREE.TubeGeometry(handleCurve, low ? 12 : 22, 0.0125, low ? 6 : 10, false)), darkGreenMat);
  watering.add(handle);

  // Tapered spout with neck collar
  const spout = new THREE.Mesh(detail.geometry(low => new THREE.CylinderGeometry(0.016, 0.038, 0.28, low ? 8 : 14)), greenMat);
  spout.position.set(0, 0.045, 0.17);
  spout.rotation.x = 1.02;
  watering.add(spout);

  // Flared watering rose head with realistic perforated face
  const roseCone = new THREE.Mesh(detail.geometry(low => new THREE.CylinderGeometry(0.052, 0.018, 0.048, low ? 12 : 18)), roseBodyMat);
  roseCone.position.set(0, 0.122, 0.295);
  roseCone.rotation.x = 1.02;
  watering.add(roseCone);

  const roseFace = new THREE.Mesh(detail.geometry(low => new THREE.CircleGeometry(0.051, low ? 12 : 18)), roseFaceMat);
  roseFace.position.set(0, 0.136, 0.318);
  roseFace.rotation.x = 1.02 - Math.PI / 2;
  watering.add(roseFace);

  detail.batch(watering);
  return watering;
}

/**
 * Realistic hollow glazed ceramic coffee mug (LatheGeometry inner & outer walls)
 * with curved ergonomic C-handle and glossy rich espresso/kopi tubruk surface with crema.
 */
export function createDetailedCoffeeMugMesh(_mat: MatFactory): THREE.Group {
  const coffee = new THREE.Group();
  const detail = new PropLod(5);
  const ceramicMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.16,
    metalness: 0.06,
  });
  const glazeStripeMat = new THREE.MeshStandardMaterial({
    color: 0xc26118,
    roughness: 0.22,
    metalness: 0.08,
  });
  const brewMat = new THREE.MeshStandardMaterial({
    map: getCoffeeSurfaceTexture(),
    roughness: 0.12,
    metalness: 0.1,
  });

  // True hollow ceramic mug profile via LatheGeometry (outer wall -> rounded lip -> inner recessed cavity)
  const mugPts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.064),
    new THREE.Vector2(0.044, -0.064),
    new THREE.Vector2(0.048, -0.054),
    new THREE.Vector2(0.055, 0.056),
    new THREE.Vector2(0.052, 0.064),
    new THREE.Vector2(0.047, 0.062),
    new THREE.Vector2(0.045, 0.038),
    new THREE.Vector2(0.0, 0.038),
  ];
  const mug = new THREE.Mesh(detail.geometry(low => new THREE.LatheGeometry(mugPts, low ? 16 : 28)), ceramicMat);
  mug.castShadow = true;
  coffee.add(mug);

  // Subtle warm terracotta glaze band around belly
  const stripe = new THREE.Mesh(detail.geometry(low => new THREE.CylinderGeometry(0.054, 0.0525, 0.022, low ? 16 : 28, 1, true)), glazeStripeMat);
  stripe.position.y = 0.015;
  coffee.add(stripe);

  // Ergonomic curved ceramic C-handle
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.048, 0.036, 0),
    new THREE.Vector3(0.084, 0.030, 0),
    new THREE.Vector3(0.086, -0.008, 0),
    new THREE.Vector3(0.072, -0.038, 0),
    new THREE.Vector3(0.046, -0.036, 0),
  ]);
  const handle = new THREE.Mesh(detail.geometry(low => new THREE.TubeGeometry(handleCurve, low ? 10 : 18, 0.0078, low ? 5 : 10, false)), ceramicMat);
  handle.castShadow = true;
  coffee.add(handle);

  // Glossy coffee surface recessed naturally inside the ceramic rim
  const brew = new THREE.Mesh(detail.geometry(low => new THREE.CircleGeometry(0.0465, low ? 16 : 24)), brewMat);
  brew.rotation.x = -Math.PI / 2;
  brew.position.y = 0.046;
  coffee.add(brew);

  detail.batch(coffee);
  return coffee;
}
