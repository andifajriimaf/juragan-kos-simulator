// Detail alam tepi danau: alang-alang & ekor kucing (cattail),
// teratai, kerikil dangkal, riak hujan/ikan, serta perahu kayu yang mengapung lembut.
// Semua elemen ditempatkan mengikuti tata letak garis pantai agar menyatu dengan
// garis pantai asli, memakai geometri hemat draw call (InstancedMesh), & update() nol alokasi.

import * as THREE from 'three';
import { makeWoodTexture } from '../stylized';
import { westShoreX, southShoreZ, shoreDistance, lakePlantBaseY } from './lakeShoreLayout';

export type LakeNatureWeather = 'sunny' | 'rain' | 'snow';

export interface LakeNatureBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly waterY: number;
}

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
  // Rumpun di air dangkal di luar tepi tanggul
  [7.5, -8.3, 0.82],
];

// Kandidat pad teratai; yang jatuh di dalam kaki tanggul disaring otomatis.
const LILY_PAD_SPOTS: readonly (readonly [number, number, number])[] = [
  [7.2, 1.6, 0.2],
  [7.55, 1.9, 0.17],
  [7.9, 1.4, 0.15],
  [7.05, 2.25, 0.14],
  [7.0, -9.6, 0.19],
  [7.35, -9.95, 0.16],
  [6.85, -10.1, 0.14],
  [7.9, -11.0, 0.18],
  [8.2, -11.35, 0.14],
  [9.4, 2.15, 0.17],
  [9.75, 1.9, 0.14],
  [7.6, 2.4, 0.15],
  [8.5, 2.0, 0.13],
  [8.9, -9.7, 0.16],
];

const RAIN_RIPPLE_ANCHORS: readonly (readonly [number, number])[] = [
  [7.0, 0.6],
  [8.4, -4.6],
  [9.8, 1.8],
  [8.0, -6.2],
  [10.5, -2.4],
  [7.2, 2.6],
  [11.4, 0.2],
  [8.9, -7.2],
];

const CALM_RIPPLE_ANCHORS: readonly (readonly [number, number])[] = [
  [8.2, -2.6],
  [9.8, 0.9],
  [8.4, -6.8],
];

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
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

    this.bladeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      side: THREE.DoubleSide,
    });
    this.cattailHeadMat = new THREE.MeshStandardMaterial({ color: 0x6d4a2a, roughness: 0.9 });
    const bladeGeo = createReedBladeGeometry();
    this.buildReeds(bladeGeo);
    this.buildShoreGrass(bladeGeo);
    this.buildShallowPebbles(bounds);
    this.buildLilyPads();

    this.boat = this.buildBoat(bounds);
    this.boatBaseY = this.boat.position.y;
    this.boatBaseYaw = this.boat.rotation.y;

    this.buildRipples();
    this.syncWeather('sunny');
    this.group.add(this.lilyGroup, this.rainRippleGroup, this.calmRippleGroup);
  }

  private buildReeds(bladeGeo: THREE.BufferGeometry): void {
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
      const baseY = lakePlantBaseY(cx, cz);
      for (let b = 0; b < REED_BLADES_PER_CLUSTER; b++) {
        const ang = (b / REED_BLADES_PER_CLUSTER) * TAU + c * 0.7 + rand() * 0.5;
        const dist = 0.04 + rand() * 0.16;
        const height = (0.72 + rand() * 0.6) * scale;
        scratch.position.set(cx + Math.cos(ang) * dist, baseY, cz + Math.sin(ang) * dist);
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

  /** Rumpun rumput pendek mengikuti garis pantai. */
  private buildShoreGrass(bladeGeo: THREE.BufferGeometry): void {
    const rand = seededRand(7681);
    const tufts: { x: number; z: number }[] = [];
    for (let i = 0; i < 16; i++) {
      const z = i < 12 ? -4.2 - i * 0.68 : -0.5 + (i - 12) * 0.85;
      tufts.push({ x: westShoreX(z) - 0.45 - rand() * 0.3, z });
    }
    for (let i = 0; i < 12; i++) {
      const x = 6.5 + i * 0.7;
      tufts.push({ x, z: southShoreZ(x) + 0.45 + rand() * 0.3 });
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
        scratch.position.set(tuft.x + Math.cos(ang) * 0.06, lakePlantBaseY(tuft.x, tuft.z), tuft.z + Math.sin(ang) * 0.06);
        scratch.rotation.set(0, rand() * TAU, (rand() - 0.5) * 0.3);
        scratch.scale.set(0.85, 0.3 + rand() * 0.26, 0.9);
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

  /** Kerikil kecil tepat di garis air luar tanggul (setengah tercelup, tanpa collider). */
  private buildShallowPebbles(bounds: LakeNatureBounds): void {
    const rand = seededRand(3391);
    const spots: { x: number; z: number; s: number }[] = [];
    for (let i = 0; i < 24; i++) {
      const pz = i < 18 ? -4.2 - i * 0.49 : -0.5 + (i - 18) * 0.55;
      const px = westShoreX(pz) + 0.28 + rand() * 0.25;
      if (px < bounds.maxX && pz > bounds.minZ) spots.push({ x: px, z: pz, s: 0.055 + rand() * 0.09 });
    }
    for (let i = 0; i < 20; i++) {
      const px = 6.6 + i * 0.45;
      spots.push({ x: px, z: southShoreZ(px) - 0.28 - rand() * 0.25, s: 0.055 + rand() * 0.09 });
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
      scratch.position.set(p.x, this.waterY - 0.012 + rand() * 0.022, p.z);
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
    const validPads: (readonly [number, number, number])[] = [];
    for (let i = 0; i < LILY_PAD_SPOTS.length; i++) {
      const spot = LILY_PAD_SPOTS[i];
      if (shoreDistance(spot[0], spot[1]) < 0.45) continue;
      validPads.push(spot);
    }
    if (validPads.length === 0) return;

    const padGeo = new THREE.CylinderGeometry(1, 1, 0.012, 14, 1, false, 0.35, Math.PI * 1.82);
    const padMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62 });
    const padInst = new THREE.InstancedMesh(padGeo, padMat, validPads.length);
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
    for (let i = 0; i < validPads.length; i++) {
      const [x, z, r] = validPads[i];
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

    // Bunga teratai: kelopak pink & putih di atas dua pad terpilih, satu InstancedMesh kelopak.
    const lotusPads =
      validPads.length >= 2 ? [validPads[0], validPads[validPads.length - 1]] : [validPads[0]];
    const petalsPerFlower = 10;
    const petalGeo = new THREE.SphereGeometry(0.052, 6, 6);
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.46 });
    const petalInst = new THREE.InstancedMesh(
      petalGeo,
      petalMat,
      lotusPads.length * petalsPerFlower
    );
    petalInst.name = 'lake_lotus_petals';
    const centerGeo = new THREE.SphereGeometry(0.024, 8, 6);
    const centerMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
    const centerInst = new THREE.InstancedMesh(centerGeo, centerMat, lotusPads.length);
    const pScratch = new THREE.Object3D();
    let petalIdx = 0;
    for (let f = 0; f < lotusPads.length; f++) {
      const [cx, cz] = lotusPads[f];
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

    // Pastikan perahu berada di air terbuka, tidak menabrak tanggul
    let boatX = 7.35;
    while (boatX < 9.6 && shoreDistance(boatX, -5.3) < 0.8) {
      boatX += 0.3;
    }
    boat.position.set(boatX, bounds.waterY + 0.055, -5.3);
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
    this.lilyGroup.visible = !frozen;
    this.rainRippleGroup.visible = false;
    this.calmRippleGroup.visible = false;
    this.bladeMat.color.setHex(frozen ? 0xc9d9d6 : rainy ? 0xbcd4be : 0xffffff);
    this.cattailHeadMat.color.setHex(frozen ? 0x9a9c92 : rainy ? 0x5c3e22 : 0x6d4a2a);
  }

  /** Animasi riak hujan/ikan & perahu mengapung (nol alokasi). */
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
