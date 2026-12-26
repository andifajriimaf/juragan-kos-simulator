// Detail alam tepi danau: buih air, lumpur basah, alang-alang & ekor kucing (cattail),
// teratai, kerikil dangkal, riak hujan/ikan, serta perahu kayu yang mengapung lembut.
// Semua elemen memakai geometri hemat draw call (InstancedMesh) dan update() nol alokasi.

import * as THREE from 'three';
import { makeWoodTexture } from '../stylized';

export type LakeNatureWeather = 'sunny' | 'rain' | 'snow';

export interface LakeNatureBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly waterY: number;
}

const FOAM_TILE_LENGTH = 3.4;
const FOAM_WIDTH = 0.55;
const MUD_TILE_LENGTH = 2.1;
const MUD_WIDTH = 0.64;
const REED_BLADES_PER_CLUSTER = 7;
const CATTAILS_PER_CLUSTER = 2;
const TAU = Math.PI * 2;

const REED_CLUSTERS: readonly (readonly [number, number, number])[] = [
  [5.02, -11.4, 1.0],
  [4.98, -8.6, 1.12],
  [5.56, -7.2, 0.92],
  [5.0, -5.4, 1.05],
  [5.06, 0.55, 1.08],
  [5.35, 1.55, 0.86],
  [5.12, 2.85, 0.95],
  [5.55, 3.45, 0.82],
  [7.15, 3.72, 1.02],
  [9.95, 3.78, 1.1],
  [13.4, 3.82, 1.02],
  [16.0, 3.78, 0.95],
];

const LILY_PAD_SPOTS: readonly (readonly [number, number, number])[] = [
  [6.35, 1.35, 0.2],
  [6.62, 1.62, 0.17],
  [6.12, 1.72, 0.15],
  [6.55, 0.95, 0.14],
  [6.25, -8.4, 0.19],
  [6.58, -8.75, 0.16],
  [6.02, -8.92, 0.14],
  [6.85, -11.3, 0.18],
  [7.15, -11.65, 0.14],
  [9.0, 3.3, 0.17],
  [9.35, 3.12, 0.14],
  [6.2, 2.45, 0.15],
  [7.4, 3.4, 0.13],
  [8.2, -9.5, 0.16],
];

const LOTUS_SPOTS: readonly (readonly [number, number])[] = [
  [6.35, 1.35],
  [6.25, -8.4],
];

const RAIN_RIPPLE_ANCHORS: readonly (readonly [number, number])[] = [
  [7.0, 0.6],
  [8.4, -4.6],
  [9.8, 1.8],
  [6.6, -6.4],
  [10.5, -2.4],
  [7.2, 2.6],
  [11.4, 0.2],
  [8.9, -7.2],
];

const CALM_RIPPLE_ANCHORS: readonly (readonly [number, number])[] = [
  [8.2, -2.6],
  [9.8, 0.9],
  [7.3, -6.2],
];

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Buih lembut yang menempel di garis pantai (v=0 di tepi, memudar ke tengah danau). */
function createFoamTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createLinearGradient(0, h * 0.3, 0, h);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(0.55, 'rgba(224, 244, 252, 0.3)');
    grad.addColorStop(1, 'rgba(240, 250, 255, 0.82)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(240, 250, 255, 0.55)';
    ctx.lineWidth = 2;
    for (let line = 0; line < 3; line++) {
      ctx.beginPath();
      const baseY = h - 5 - line * 7;
      for (let x = 0; x <= w; x += 4) {
        const y = baseY + Math.sin((x / w) * Math.PI * 6 + line * 1.7) * 3;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    const rand = seededRand(4021);
    for (let i = 0; i < 120; i++) {
      const x = rand() * w;
      const y = h - rand() * rand() * h * 0.65;
      const r = 1 + rand() * 2.3;
      ctx.fillStyle = rand() < 0.7 ? 'rgba(255, 255, 255, 0.5)' : 'rgba(198, 231, 246, 0.38)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      if (x < r * 2) {
        ctx.beginPath();
        ctx.arc(x + w, y, r, 0, TAU);
        ctx.fill();
      } else if (x > w - r * 2) {
        ctx.beginPath();
        ctx.arc(x - w, y, r, 0, TAU);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Tanah lumpur basah berkerikil tipis di bibir pantai (tileable sepanjang tepi). */
function createWetMudTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#544637';
    ctx.fillRect(0, 0, w, h);
    const rand = seededRand(5519);
    for (let i = 0; i < 70; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = 4 + rand() * 10;
      const ry = 2 + rand() * 5;
      const rot = rand() * Math.PI;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(42, 33, 24, 0.35)' : 'rgba(112, 94, 70, 0.28)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
      ctx.fill();
      if (x < rx) {
        ctx.beginPath();
        ctx.ellipse(x + w, y, rx, ry, rot, 0, TAU);
        ctx.fill();
      } else if (x > w - rx) {
        ctx.beginPath();
        ctx.ellipse(x - w, y, rx, ry, rot, 0, TAU);
        ctx.fill();
      }
    }
    for (let i = 0; i < 26; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = 1.4 + rand() * 2.4;
      const ry = rx * (0.6 + rand() * 0.3);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(126, 130, 120, 0.75)' : 'rgba(90, 96, 92, 0.75)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, TAU);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Pita permukaan mengikuti garis pantai (v=0 di tepi, v=1 ke arah lebar pita). */
function buildShoreRibbon(
  startX: number,
  startZ: number,
  dirX: number,
  dirZ: number,
  length: number,
  normalX: number,
  normalZ: number,
  widthAt: (t: number) => number,
  y: number,
  tileLength: number,
  segments: number,
  shoreWobble: number
): THREE.BufferGeometry {
  const cols = segments + 1;
  const positions = new Float32Array(cols * 2 * 3);
  const uvs = new Float32Array(cols * 2 * 2);
  const indices = new Uint16Array(segments * 6);
  for (let i = 0; i < cols; i++) {
    const t = i / segments;
    const along = t * length;
    const wobble =
      Math.sin(along * 0.9) * shoreWobble + Math.sin(along * 2.3 + 1.1) * shoreWobble * 0.5;
    const o = i * 6;
    const sx = startX + dirX * along - normalX * wobble;
    const sz = startZ + dirZ * along - normalZ * wobble;
    positions[o] = sx;
    positions[o + 1] = y;
    positions[o + 2] = sz;
    const width = widthAt(t);
    const drift = Math.sin(along * 1.6 + 0.7) * 0.08;
    positions[o + 3] = sx + normalX * width + dirX * drift;
    positions[o + 4] = y;
    positions[o + 5] = sz + normalZ * width + dirZ * drift;
    const q = i * 4;
    uvs[q] = along / tileLength;
    uvs[q + 1] = 0;
    uvs[q + 2] = along / tileLength;
    uvs[q + 3] = 1;
    if (i < segments) {
      const k = i * 6;
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices[k] = a;
      indices[k + 1] = c;
      indices[k + 2] = b;
      indices[k + 3] = b;
      indices[k + 4] = c;
      indices[k + 5] = d;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  const normals = geo.getAttribute('normal');
  const index = geo.getIndex();
  if (normals instanceof THREE.BufferAttribute && index && normals.getY(0) < 0) {
    const arr = index.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    index.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return geo;
}

/** Helai daun alang-alang melengkung & meruncing ke ujung. */
function createReedBladeGeometry(): THREE.BufferGeometry {
  const height = 1;
  const geo = new THREE.PlaneGeometry(0.1, height, 1, 4);
  geo.translate(0, height / 2, 0);
  const pos = geo.getAttribute('position');
  if (pos instanceof THREE.BufferAttribute) {
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, Math.min(1, pos.getY(i) / height));
      pos.setX(i, pos.getX(i) * (1 - t * 0.9));
      pos.setZ(i, t * t * 0.28);
    }
    pos.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

export class LakeNatureDecor {
  public readonly group = new THREE.Group();

  private readonly waterY: number;
  private readonly foamTex: THREE.CanvasTexture;
  private readonly foamMat: THREE.MeshBasicMaterial;
  private readonly foamGroup = new THREE.Group();
  private readonly mudGroup = new THREE.Group();
  private readonly lilyGroup = new THREE.Group();
  private readonly rainRippleGroup = new THREE.Group();
  private readonly calmRippleGroup = new THREE.Group();
  private readonly rainRipples: THREE.Mesh[] = [];
  private readonly rainRippleMats: THREE.MeshBasicMaterial[] = [];
  private readonly calmRipples: THREE.Mesh[] = [];
  private readonly calmRippleMats: THREE.MeshBasicMaterial[] = [];
  private readonly bladeMat: THREE.MeshStandardMaterial;
  private readonly cattailHeadMat: THREE.MeshStandardMaterial;
  private readonly boat: THREE.Group;
  private readonly boatBaseY: number;
  private readonly boatBaseYaw: number;
  private time = 0;

  constructor(bounds: LakeNatureBounds) {
    this.group.name = 'left_lot_lake_nature';
    this.waterY = bounds.waterY;

    this.foamTex = createFoamTexture();
    this.foamMat = new THREE.MeshBasicMaterial({
      map: this.foamTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.buildFoamStrips(bounds);
    this.buildWetMudShore(bounds);

    this.bladeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      side: THREE.DoubleSide,
    });
    this.cattailHeadMat = new THREE.MeshStandardMaterial({ color: 0x6d4a2a, roughness: 0.9 });
    const bladeGeo = createReedBladeGeometry();
    this.buildReeds(bladeGeo, bounds);
    this.buildShoreGrass(bladeGeo, bounds);
    this.buildShallowPebbles(bounds);
    this.buildLilyPads();

    this.boat = this.buildBoat(bounds);
    this.boatBaseY = this.boat.position.y;
    this.boatBaseYaw = this.boat.rotation.y;

    this.buildRipples();
    this.syncWeather('sunny');
    this.group.add(
      this.foamGroup,
      this.mudGroup,
      this.lilyGroup,
      this.rainRippleGroup,
      this.calmRippleGroup
    );
  }

  private buildFoamStrips(bounds: LakeNatureBounds): void {
    const addStrip = (geo: THREE.BufferGeometry): void => {
      const mesh = new THREE.Mesh(geo, this.foamMat);
      mesh.renderOrder = 2;
      this.foamGroup.add(mesh);
    };
    // Tepi barat (menghadap kebun): memanjang utara-selatan, buih masuk ke arah +X.
    const westStartX = bounds.minX + 0.055;
    const westStartZ = bounds.minZ + 0.05;
    const westLength = bounds.maxZ - bounds.minZ - 0.11;
    addStrip(
      buildShoreRibbon(
        westStartX,
        westStartZ,
        0,
        1,
        westLength,
        1,
        0,
        (t) => FOAM_WIDTH * (0.72 + 0.28 * Math.abs(Math.sin(t * 9.5 + 0.4))),
        this.waterY + 0.004,
        FOAM_TILE_LENGTH,
        44,
        0.05
      )
    );
    // Tepi selatan (menghadap jalan kampung): memanjang barat-timur, buih masuk ke arah -Z.
    const southStartX = bounds.minX + 0.5;
    const southStartZ = bounds.maxZ - 0.06;
    const southLength = bounds.maxX - southStartX;
    addStrip(
      buildShoreRibbon(
        southStartX,
        southStartZ,
        1,
        0,
        southLength,
        0,
        -1,
        (t) => FOAM_WIDTH * (0.72 + 0.28 * Math.abs(Math.sin(t * 8.2 + 1.1))),
        this.waterY + 0.004,
        FOAM_TILE_LENGTH,
        48,
        0.055
      )
    );
  }

  private buildWetMudShore(bounds: LakeNatureBounds): void {
    const mudTex = createWetMudTexture();
    const mudMat = new THREE.MeshStandardMaterial({ map: mudTex, roughness: 0.94 });
    const addStrip = (geo: THREE.BufferGeometry): void => {
      const mesh = new THREE.Mesh(geo, mudMat);
      mesh.receiveShadow = true;
      this.mudGroup.add(mesh);
    };
    addStrip(
      buildShoreRibbon(
        bounds.minX - 0.54,
        bounds.minZ,
        0,
        1,
        bounds.maxZ - bounds.minZ,
        1,
        0,
        (t) => MUD_WIDTH * (0.8 + 0.2 * Math.abs(Math.sin(t * 6.4))),
        -0.028,
        MUD_TILE_LENGTH,
        42,
        0.12
      )
    );
    addStrip(
      buildShoreRibbon(
        bounds.minX,
        bounds.maxZ + 0.54,
        1,
        0,
        bounds.maxX - bounds.minX,
        0,
        -1,
        (t) => MUD_WIDTH * (0.8 + 0.2 * Math.abs(Math.sin(t * 5.8 + 0.6))),
        -0.028,
        MUD_TILE_LENGTH,
        46,
        0.12
      )
    );
  }

  private buildReeds(bladeGeo: THREE.BufferGeometry, bounds: LakeNatureBounds): void {
    const rand = seededRand(9021);
    const bladePalette = [
      new THREE.Color(0x3f8f47),
      new THREE.Color(0x4b9b4f),
      new THREE.Color(0x2f7a3c),
      new THREE.Color(0x6fa64c),
      new THREE.Color(0x84a94e),
    ];
    const bladeCount = REED_CLUSTERS.length * REED_BLADES_PER_CLUSTER;
    const bladeInst = new THREE.InstancedMesh(bladeGeo, this.bladeMat, bladeCount);
    bladeInst.name = 'lake_reed_blades';
    const stemGeo = new THREE.CylinderGeometry(0.012, 0.017, 1, 5);
    stemGeo.translate(0, 0.5, 0);
    const stemInst = new THREE.InstancedMesh(
      stemGeo,
      this.bladeMat,
      REED_CLUSTERS.length * CATTAILS_PER_CLUSTER
    );
    stemInst.name = 'lake_cattail_stems';
    const headGeo = new THREE.CapsuleGeometry(0.036, 0.15, 4, 6);
    const headInst = new THREE.InstancedMesh(
      headGeo,
      this.cattailHeadMat,
      REED_CLUSTERS.length * CATTAILS_PER_CLUSTER
    );
    headInst.name = 'lake_cattail_heads';
    const scratch = new THREE.Object3D();
    let bladeIdx = 0;
    let stemIdx = 0;
    for (let c = 0; c < REED_CLUSTERS.length; c++) {
      const [cx, cz, scale] = REED_CLUSTERS[c];
      const inWater = cx > bounds.minX + 0.15 && cz < bounds.maxZ - 0.08;
      const baseY = inWater ? 0.01 : 0.07;
      for (let b = 0; b < REED_BLADES_PER_CLUSTER; b++) {
        const ang = (b / REED_BLADES_PER_CLUSTER) * TAU + c * 0.7 + rand() * 0.5;
        const dist = 0.04 + rand() * 0.16;
        const height = (0.72 + rand() * 0.6) * scale;
        scratch.position.set(
          cx + Math.cos(ang) * dist,
          baseY,
          cz + Math.sin(ang) * dist
        );
        scratch.rotation.set(0, ang, (rand() - 0.5) * 0.24);
        scratch.scale.set(0.8 + rand() * 0.45, height, 0.9 + rand() * 0.35);
        scratch.updateMatrix();
        bladeInst.setMatrixAt(bladeIdx, scratch.matrix);
        bladeInst.setColorAt(bladeIdx, bladePalette[(c + b) % bladePalette.length]);
        bladeIdx++;
      }
      for (let s = 0; s < CATTAILS_PER_CLUSTER; s++) {
        const ang = s * Math.PI + c * 1.3 + rand() * 0.8;
        const dist = 0.08 + rand() * 0.14;
        const height = (1.05 + rand() * 0.45) * scale;
        const sx = cx + Math.cos(ang) * dist;
        const sz = cz + Math.sin(ang) * dist;
        scratch.position.set(sx, baseY, sz);
        scratch.rotation.set(0, ang, 0);
        scratch.scale.set(1, height, 1);
        scratch.updateMatrix();
        stemInst.setMatrixAt(stemIdx, scratch.matrix);
        stemInst.setColorAt(stemIdx, bladePalette[(c + s) % 3]);
        scratch.position.set(sx, baseY + height - 0.03, sz);
        scratch.rotation.set(0, ang, 0);
        scratch.scale.set(0.95 + rand() * 0.2, 0.95 + rand() * 0.2, 0.95 + rand() * 0.2);
        scratch.updateMatrix();
        headInst.setMatrixAt(stemIdx, scratch.matrix);
        stemIdx++;
      }
    }
    bladeInst.instanceMatrix.needsUpdate = true;
    if (bladeInst.instanceColor) bladeInst.instanceColor.needsUpdate = true;
    stemInst.instanceMatrix.needsUpdate = true;
    if (stemInst.instanceColor) stemInst.instanceColor.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    this.group.add(bladeInst, stemInst, headInst);
  }

  private buildShoreGrass(bladeGeo: THREE.BufferGeometry, bounds: LakeNatureBounds): void {
    const rand = seededRand(7681);
    const tufts: { x: number; z: number; s: number }[] = [];
    for (let z = -14.4; z < bounds.maxZ - 0.4; z += 0.85) {
      if (z > -3.55 && z < -0.9) continue; // mulut ramp dermaga tetap lapang
      tufts.push({ x: 4.62 + rand() * 0.28, z: z + (rand() - 0.5) * 0.35, s: 0.3 + rand() * 0.22 });
    }
    for (let x = 5.7; x < 12.8; x += 0.8) {
      if (Math.abs(x - 7.55) < 0.55) continue; // batang pohon tepi danau
      tufts.push({ x: x + (rand() - 0.5) * 0.3, z: 4.05 + rand() * 0.28, s: 0.28 + rand() * 0.2 });
    }
    const bladesPerTuft = 4;
    const grassPalette = [
      new THREE.Color(0x5c9a44),
      new THREE.Color(0x74a94f),
      new THREE.Color(0x4a8239),
    ];
    const inst = new THREE.InstancedMesh(bladeGeo, this.bladeMat, tufts.length * bladesPerTuft);
    inst.name = 'lake_shore_grass';
    const scratch = new THREE.Object3D();
    let idx = 0;
    for (let i = 0; i < tufts.length; i++) {
      const tuft = tufts[i];
      for (let b = 0; b < bladesPerTuft; b++) {
        const ang = b * 1.6 + i * 0.5;
        scratch.position.set(
          tuft.x + Math.cos(ang) * 0.06,
          0.0,
          tuft.z + Math.sin(ang) * 0.06
        );
        scratch.rotation.set(0, rand() * TAU, (rand() - 0.5) * 0.3);
        scratch.scale.set(0.85, tuft.s * (0.75 + rand() * 0.5), 0.9);
        scratch.updateMatrix();
        inst.setMatrixAt(idx, scratch.matrix);
        inst.setColorAt(idx, grassPalette[(i + b) % grassPalette.length]);
        idx++;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.group.add(inst);
  }

  private buildShallowPebbles(bounds: LakeNatureBounds): void {
    const rand = seededRand(3391);
    const spots: { x: number; z: number; s: number }[] = [];
    for (let z = -14.2; z < bounds.maxZ - 0.2; z += 0.62) {
      spots.push({
        x: bounds.minX - 0.06 + rand() * 0.38,
        z: z + (rand() - 0.5) * 0.35,
        s: 0.055 + rand() * 0.09,
      });
    }
    for (let x = bounds.minX + 0.4; x < bounds.minX + 9.5; x += 0.58) {
      spots.push({
        x: x + (rand() - 0.5) * 0.3,
        z: bounds.maxZ - 0.34 + rand() * 0.34,
        s: 0.055 + rand() * 0.09,
      });
    }
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
    const inst = new THREE.InstancedMesh(geo, mat, spots.length);
    inst.name = 'lake_shore_pebbles';
    const palette = [
      new THREE.Color(0x5d625f),
      new THREE.Color(0x6f6a60),
      new THREE.Color(0x4f5a55),
      new THREE.Color(0x7b7468),
    ];
    const scratch = new THREE.Object3D();
    for (let i = 0; i < spots.length; i++) {
      const p = spots[i];
      scratch.position.set(p.x, 0.062 + p.s * 0.3, p.z);
      scratch.rotation.set(rand() * 0.5, rand() * TAU, rand() * 0.5);
      scratch.scale.set(p.s * 1.25, p.s * 0.62, p.s);
      scratch.updateMatrix();
      inst.setMatrixAt(i, scratch.matrix);
      inst.setColorAt(i, palette[i % palette.length]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.receiveShadow = true;
    this.group.add(inst);
  }

  private buildLilyPads(): void {
    const padGeo = new THREE.CylinderGeometry(1, 1, 0.012, 14, 1, false, 0.35, Math.PI * 1.82);
    const padMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62 });
    const padInst = new THREE.InstancedMesh(padGeo, padMat, LILY_PAD_SPOTS.length);
    padInst.name = 'lake_lily_pads';
    padInst.receiveShadow = true;
    const padPalette = [
      new THREE.Color(0x2f8a4a),
      new THREE.Color(0x3c9a52),
      new THREE.Color(0x4f8f3a),
      new THREE.Color(0x2a7a44),
    ];
    const scratch = new THREE.Object3D();
    const y = this.waterY + 0.012;
    for (let i = 0; i < LILY_PAD_SPOTS.length; i++) {
      const [x, z, r] = LILY_PAD_SPOTS[i];
      scratch.position.set(x, y, z);
      scratch.rotation.set(0, i * 1.37 + 0.4, 0);
      scratch.scale.set(r, 1, r * (0.88 + (i % 3) * 0.05));
      scratch.updateMatrix();
      padInst.setMatrixAt(i, scratch.matrix);
      padInst.setColorAt(i, padPalette[i % padPalette.length]);
    }
    padInst.instanceMatrix.needsUpdate = true;
    if (padInst.instanceColor) padInst.instanceColor.needsUpdate = true;
    this.lilyGroup.add(padInst);

    // Bunga teratai: kelopak pink & putih di atas dua pad, semuanya satu InstancedMesh.
    const petalsPerFlower = 10;
    const petalGeo = new THREE.SphereGeometry(0.052, 6, 6);
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.46 });
    const petalInst = new THREE.InstancedMesh(
      petalGeo,
      petalMat,
      LOTUS_SPOTS.length * petalsPerFlower
    );
    petalInst.name = 'lake_lotus_petals';
    const centerGeo = new THREE.SphereGeometry(0.024, 8, 6);
    const centerMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
    const centerInst = new THREE.InstancedMesh(centerGeo, centerMat, LOTUS_SPOTS.length);
    const pScratch = new THREE.Object3D();
    let petalIdx = 0;
    for (let f = 0; f < LOTUS_SPOTS.length; f++) {
      const [cx, cz] = LOTUS_SPOTS[f];
      const outer = new THREE.Color(f === 0 ? 0xf472b6 : 0xfdf2f8);
      const inner = new THREE.Color(f === 0 ? 0xfbcfe8 : 0xffffff);
      for (let p = 0; p < 6; p++) {
        const ang = (p / 6) * TAU + f * 0.4;
        pScratch.position.set(
          cx + Math.cos(ang) * 0.055,
          this.waterY + 0.036,
          cz + Math.sin(ang) * 0.055
        );
        pScratch.rotation.set(0.78, -ang + Math.PI / 2, 0);
        pScratch.scale.set(0.72, 1.5, 0.34);
        pScratch.updateMatrix();
        petalInst.setMatrixAt(petalIdx, pScratch.matrix);
        petalInst.setColorAt(petalIdx, outer);
        petalIdx++;
      }
      for (let p = 0; p < 4; p++) {
        const ang = (p / 4) * TAU + 0.3 + f * 0.4;
        pScratch.position.set(
          cx + Math.cos(ang) * 0.028,
          this.waterY + 0.052,
          cz + Math.sin(ang) * 0.028
        );
        pScratch.rotation.set(0.4, -ang + Math.PI / 2, 0);
        pScratch.scale.set(0.68, 1.45, 0.34);
        pScratch.updateMatrix();
        petalInst.setMatrixAt(petalIdx, pScratch.matrix);
        petalInst.setColorAt(petalIdx, inner);
        petalIdx++;
      }
      pScratch.position.set(cx, this.waterY + 0.058, cz);
      pScratch.rotation.set(0, 0, 0);
      pScratch.scale.set(1, 1, 1);
      pScratch.updateMatrix();
      centerInst.setMatrixAt(f, pScratch.matrix);
    }
    petalInst.instanceMatrix.needsUpdate = true;
    if (petalInst.instanceColor) petalInst.instanceColor.needsUpdate = true;
    centerInst.instanceMatrix.needsUpdate = true;
    this.lilyGroup.add(petalInst, centerInst);
  }

  private buildBoat(bounds: LakeNatureBounds): THREE.Group {
    const boat = new THREE.Group();
    boat.name = 'lake_moored_boat';
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.84,
      map: makeWoodTexture('#8a5a30', '#5e3b1c'),
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x4b2f18, roughness: 0.9 });
    const innerMat = new THREE.MeshStandardMaterial({ color: 0x241b13, roughness: 0.95 });

    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.3, 6, 12), hullMat);
    hull.rotation.z = Math.PI / 2;
    hull.scale.set(0.36, 1, 0.7);
    hull.castShadow = true;
    hull.receiveShadow = true;
    boat.add(hull);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.028, 5, 20), trimMat);
    rim.rotation.x = -Math.PI / 2;
    rim.scale.set(2.9, 0.72, 1);
    rim.position.y = 0.136;
    boat.add(rim);

    const well = new THREE.Mesh(new THREE.CircleGeometry(0.27, 16), innerMat);
    well.rotation.x = -Math.PI / 2;
    well.scale.set(2.75, 0.62, 1);
    well.position.y = 0.146;
    boat.add(well);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.32), trimMat);
    bench.position.set(0.2, 0.155, 0);
    boat.add(bench);

    const paddle = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.025, 0.05), trimMat);
    paddle.position.set(-0.02, 0.168, 0.16);
    paddle.rotation.y = 0.2;
    paddle.rotation.z = 0.03;
    boat.add(paddle);

    boat.position.set(6.45, bounds.waterY + 0.055, -6.0);
    boat.rotation.y = Math.PI / 2 + 0.08;
    this.group.add(boat);
    return boat;
  }

  private buildRipples(): void {
    const ringGeo = new THREE.RingGeometry(0.16, 0.22, 14);
    const addRing = (
      group: THREE.Group,
      meshes: THREE.Mesh[],
      mats: THREE.MeshBasicMaterial[],
      renderOrder: number
    ): void => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe4f5ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, this.waterY + 0.007, 0);
      ring.renderOrder = renderOrder;
      group.add(ring);
      meshes.push(ring);
      mats.push(mat);
    };
    this.rainRippleGroup.name = 'lake_rain_ripples';
    this.calmRippleGroup.name = 'lake_calm_ripples';
    for (let i = 0; i < 4; i++) {
      addRing(this.rainRippleGroup, this.rainRipples, this.rainRippleMats, 3);
    }
    for (let i = 0; i < 2; i++) {
      addRing(this.calmRippleGroup, this.calmRipples, this.calmRippleMats, 2);
    }
    this.rainRippleGroup.visible = false;
    this.calmRippleGroup.visible = false;
  }

  /** Sesuaikan warna & visibilitas dedaunan/buih dengan cuaca (dipanggil saat cuaca berubah). */
  public syncWeather(weather: LakeNatureWeather): void {
    const frozen = weather === 'snow';
    const rainy = weather === 'rain';
    this.foamGroup.visible = !frozen;
    this.mudGroup.visible = !frozen;
    this.lilyGroup.visible = !frozen;
    this.rainRippleGroup.visible = false;
    this.calmRippleGroup.visible = false;
    this.bladeMat.color.setHex(frozen ? 0xc9d9d6 : rainy ? 0xbcd4be : 0xffffff);
    this.cattailHeadMat.color.setHex(frozen ? 0x9a9c92 : rainy ? 0x5c3e22 : 0x6d4a2a);
  }

  /** Animasi buih, riak hujan/ikan, & perahu mengapung (nol alokasi). */
  public update(
    dt: number,
    clearWater: boolean,
    isRaining: boolean,
    isFrozen: boolean,
    daylight: number
  ): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    this.time += dt < 0.2 ? dt : 0.016;
    const day = Number.isFinite(daylight) ? Math.max(0.12, Math.min(1, daylight)) : 1;

    if (!isFrozen) {
      this.foamTex.offset.x = (this.time * 0.028) % 1;
      this.foamMat.color.setRGB(day, day, day);
      this.foamMat.opacity = (0.5 + 0.12 * Math.sin(this.time * 1.5)) * (0.5 + 0.5 * day);
    }

    this.updateRainRipples(isRaining && !isFrozen, day);
    this.updateCalmRipples(clearWater, day);

    if (isFrozen) {
      this.boat.position.y = this.boatBaseY;
      this.boat.rotation.x = 0;
      this.boat.rotation.y = this.boatBaseYaw;
    } else {
      this.boat.position.y = this.boatBaseY + Math.sin(this.time * 1.05) * 0.012;
      this.boat.rotation.x = Math.sin(this.time * 0.82) * 0.02;
      this.boat.rotation.y = this.boatBaseYaw + Math.sin(this.time * 0.37) * 0.015;
    }
  }

  private updateRainRipples(active: boolean, day: number): void {
    if (!active) {
      this.rainRippleGroup.visible = false;
      return;
    }
    this.rainRippleGroup.visible = true;
    for (let i = 0; i < this.rainRipples.length; i++) {
      const cycle = this.time * 0.6 + i * 0.31;
      const phase = cycle - Math.floor(cycle);
      const anchor = RAIN_RIPPLE_ANCHORS[(i + Math.floor(cycle)) % RAIN_RIPPLE_ANCHORS.length];
      const ring = this.rainRipples[i];
      const mat = this.rainRippleMats[i];
      const s = 0.35 + phase * 1.4;
      ring.position.set(anchor[0], this.waterY + 0.007, anchor[1]);
      ring.scale.set(s, s, 1);
      mat.opacity = Math.sin(phase * Math.PI) * 0.48 * day;
    }
  }

  private updateCalmRipples(active: boolean, day: number): void {
    if (!active) {
      this.calmRippleGroup.visible = false;
      return;
    }
    this.calmRippleGroup.visible = true;
    for (let i = 0; i < this.calmRipples.length; i++) {
      const cycle = this.time * 0.14 + i * 0.5;
      const phase = cycle - Math.floor(cycle);
      const anchor = CALM_RIPPLE_ANCHORS[(i + Math.floor(cycle)) % CALM_RIPPLE_ANCHORS.length];
      const ring = this.calmRipples[i];
      const mat = this.calmRippleMats[i];
      const s = 0.45 + phase * 1.25;
      ring.position.set(anchor[0], this.waterY + 0.007, anchor[1]);
      ring.scale.set(s, s, 1);
      mat.opacity = Math.sin(phase * Math.PI) * 0.3 * day;
    }
  }
}
