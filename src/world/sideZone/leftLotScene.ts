// Mini-Scene 3D "Lahan Kiri" (transisi pindah layar ala Harvest Moon dari portal ujung kiri trotoar).
// Dibangun sebagai THREE.Scene terpisah yang ringan & lazy-initialized agar saat pemain masuk ke sini,
// seluruh dunia 3D KosKita tidak perlu dirender — HP tetap adem dan nol risiko bug ke sistem Kos/WA.

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import { makeCanvasTexture, tagInteractable } from '../kosUtils';
import {
  makeAsphaltTexture,
  makeCrackedCementTexture,
  makeGrassTexture,
  makeWallTexture,
  makeWarmFloorTexture,
  makeWoodTexture,
} from '../stylized';
import { getPropTexture } from '../propTextures';
import { disposeObject3D } from '../disposeObject';

export interface ZoneWalkBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** Satu helai rumput liar melengkung — dibuat sekali lalu dipakai bersama semua instance. */
function makeWildBladeGeometry(height: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.075, height, 1, 4);
  geo.translate(0, height / 2, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, pos.getY(i) / height));
    pos.setX(i, pos.getX(i) * (1 - t * 0.86));
    pos.setZ(i, t * t * height * 0.42);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.userData.shared = true;
  return geo;
}

export class LeftLotZone {
  public readonly scene = new THREE.Scene();
  public readonly colliders: AABB[] = [];
  public readonly interactables: THREE.Object3D[] = [];
  public readonly walkBounds: ZoneWalkBounds = {
    minX: -12.6,
    maxX: 12.8,
    minZ: -8.6,
    maxZ: 17.1,
  };

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly skyColor = new THREE.Color(0x9bd3f7);
  private readonly fogColor = new THREE.Color(0xbce0f7);
  private readonly sunColor = new THREE.Color(0xfff4dd);
  private readonly hemiSky = new THREE.Color(0x9fd7ff);
  private readonly hemiGround = new THREE.Color(0x557543);
  private readonly fog: THREE.Fog;

  constructor() {
    this.scene.background = this.skyColor;
    this.fog = new THREE.Fog(this.fogColor.getHex(), 32, 78);
    this.scene.fog = this.fog;

    this.hemiLight = new THREE.HemisphereLight(0x9fd7ff, 0x557543, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4dd, 1.45);
    this.sunLight.position.set(14, 24, 16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 20;
    this.sunLight.shadow.camera.bottom = -20;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight);

    // Satu tekstur plester dipakai ulang untuk marka jalan, curb, & batu (hemat memori HP).
    const plasterTex = makeWallTexture();
    this.buildGroundAndRoad(plasterTex);
    this.buildEmptyLotFenceAndSign();
    this.buildReturnPortal();
    this.buildPerimeterTrees();
    this.buildLotNatureDetails(plasterTex);
  }

  private addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    parent: THREE.Object3D = this.scene,
    castShadow = false,
    receiveShadow = true
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    return mesh;
  }

  private buildGroundAndRoad(plasterTex: THREE.Texture): void {
    const grassTex = makeGrassTexture();
    grassTex.repeat.set(14, 12);
    const grassMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(76, 62), grassMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.02, 4);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Continuation asphalt road (matches KosKita road Z = 7.8..14.6)
    const asphaltTex = makeAsphaltTexture();
    asphaltTex.repeat.set(10, 2);
    const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.92 });
    this.addBox(64, 0.08, 6.8, 0, -0.01, 11.2, roadMat, this.scene, false, true);

    // Dashed yellow road center line (cat jalan sedikit bertekstur)
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.85, map: plasterTex });
    for (let lx = -26; lx <= 26; lx += 3.6) {
      this.addBox(1.8, 0.02, 0.16, lx, 0.035, 11.2, lineMat, this.scene, false, false);
    }

    // Matching warm tiled sidewalks on both sides
    const sidewalkTex = makeWarmFloorTexture();
    sidewalkTex.repeat.set(18, 2);
    const sidewalkMat = new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.85 });
    this.addBox(64, 0.12, 2.85, 0, 0.04, 6.25, sidewalkMat, this.scene, false, true);
    this.addBox(64, 0.12, 2.85, 0, 0.04, 16.2, sidewalkMat, this.scene, false, true);

    // Black & white sidewalk curbs — plester dicat, bukan bidang polos
    const curbBlack = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82, map: plasterTex });
    const curbWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78, map: plasterTex });
    for (let cx = -28; cx <= 28; cx += 1.4) {
      const m = Math.abs(Math.round(cx / 1.4)) % 2 === 0 ? curbBlack : curbWhite;
      this.addBox(1.4, 0.14, 0.22, cx, 0.05, 7.72, m, this.scene, false, true);
      this.addBox(1.4, 0.14, 0.22, cx, 0.05, 14.72, m, this.scene, false, true);
    }
  }

  private buildEmptyLotFenceAndSign(): void {
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      map: makeWoodTexture('#9a6337', '#6f4723'),
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      map: makeWoodTexture('#7a4a26', '#553018'),
    });
    const gravelMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      map: makeCrackedCementTexture(),
    });

    // Gravel driveway apron into the open empty lot
    this.addBox(5.6, 0.04, 3.2, 0, 0.012, 3.2, gravelMat, this.scene, false, true);

    // Lahan kosong yang sudah dibersihkan di dalam pagar — siap diisi bangunan
    const lotSoilMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      map: makeWarmFloorTexture('#cdb894', '#c2ac86', '#a8936d', 5, 3),
    });
    this.addBox(16.2, 0.024, 8.2, -1.4, 0.014, -2.9, lotSoilMat, this.scene, false, true);

    // Wooden fence around empty lot (x = -12.4..9.4, z = -8.8..4.65) with open front entrance x = -2.8..2.8
    const addFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;
      const horiz = Math.abs(dx) >= Math.abs(dz);
      const w = horiz ? len : 0.09;
      const d = horiz ? 0.09 : len;
      this.addBox(w, 0.11, d, cx, 0.72, cz, woodMat, this.scene, true, true);
      this.addBox(w, 0.11, d, cx, 0.36, cz, woodMat, this.scene, true, true);
      const steps = Math.max(1, Math.round(len / 2.6));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = x1 + dx * t;
        const pz = z1 + dz * t;
        this.addBox(0.14, 1.02, 0.14, px, 0.51, pz, postMat, this.scene, true, true);
        // Tutup puncak tiang kayu supaya pagar terlihat rapi, bukan balok terpotong
        this.addBox(0.18, 0.05, 0.18, px, 1.045, pz, woodMat, this.scene, true, true);
      }
      this.colliders.push({
        minX: Math.min(x1, x2) - 0.14,
        maxX: Math.max(x1, x2) + 0.14,
        minZ: Math.min(z1, z2) - 0.14,
        maxZ: Math.max(z1, z2) + 0.14,
        floor: 1,
      });
    };

    // Front fence left & right of open entrance
    addFenceSpan(-12.4, 4.65, -2.8, 4.65);
    addFenceSpan(2.8, 4.65, 9.4, 4.65);
    // Back & side fences
    addFenceSpan(-12.4, -8.8, 9.4, -8.8);
    addFenceSpan(-12.4, -8.8, -12.4, 4.65);
    addFenceSpan(9.4, -8.8, 9.4, 4.65);

    // Cozy signboard beside the entrance: papan kertas hangat berbingkai kayu
    const signTex = makeCanvasTexture(380, 190, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#fff7e6');
      grad.addColorStop(1, '#f2dcb4');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#7c2d12';
      ctx.font = 'bold 40px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('LAHAN KIRI', w / 2, 78);
      ctx.fillStyle = '#57534e';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText('AREA BARU · SIAP DIISI', w / 2, 126);
      // Sentuhan daun kecil di bawah teks
      ctx.strokeStyle = 'rgba(101, 163, 13, 0.65)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(w / 2 - 22, 156);
      ctx.quadraticCurveTo(w / 2, 140, w / 2 + 22, 156);
      ctx.stroke();
    });
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.75 });
    const signGroup = new THREE.Group();
    signGroup.position.set(4.3, 0, 3.85);
    this.addBox(0.12, 1.45, 0.12, -0.75, 0.72, 0, postMat, signGroup, true, true);
    this.addBox(0.12, 1.45, 0.12, 0.75, 0.72, 0, postMat, signGroup, true, true);
    this.addBox(0.18, 0.06, 0.18, -0.75, 1.47, 0, woodMat, signGroup, true, true);
    this.addBox(0.18, 0.06, 0.18, 0.75, 1.47, 0, woodMat, signGroup, true, true);
    this.addBox(1.85, 0.92, 0.1, 0, 1.25, 0, signMat, signGroup, true, true);
    // Bingkai kayu di sekeliling papan
    this.addBox(2.05, 0.09, 0.13, 0, 1.75, 0, woodMat, signGroup, true, true);
    this.addBox(2.05, 0.09, 0.13, 0, 0.75, 0, woodMat, signGroup, true, true);
    this.addBox(0.09, 1.09, 0.13, -0.98, 1.25, 0, woodMat, signGroup, true, true);
    this.addBox(0.09, 1.09, 0.13, 0.98, 1.25, 0, woodMat, signGroup, true, true);
    this.scene.add(signGroup);
  }

  private buildReturnPortal(): void {
    const steelMap = getPropTexture('brushedSteel');
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.72,
      metalness: 0.55,
      map: steelMap,
    });
    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.55,
      metalness: 0.25,
      map: steelMap,
    });
    const whiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.6,
      metalness: 0.2,
      map: steelMap,
    });

    // Right edge return portal back to KosKita (x = +13.5)
    const rx = 13.5;
    const rg = new THREE.Group();
    rg.position.set(rx, 0, 0);
    // Open Kos-side sidewalk posts (no blocking bar so player walks right up to portal)
    this.addBox(0.14, 1.05, 0.14, 0, 0.52, 4.85, postMat, rg, false, false);
    this.addBox(0.14, 1.05, 0.14, 0, 0.52, 7.65, postMat, rg, false, false);
    // Across-street closed barrier
    this.addBox(0.14, 1.05, 0.14, 0, 0.52, 14.85, postMat, rg, false, false);
    this.addBox(0.14, 1.05, 0.14, 0, 0.52, 17.6, postMat, rg, false, false);
    this.addBox(0.1, 0.12, 2.75, 0, 0.82, 16.22, yellowMat, rg, false, false);
    this.addBox(0.1, 0.12, 2.75, 0, 0.48, 16.22, whiteMat, rg, false, false);
    // Overhead yellow-dark portal beam
    this.addBox(0.24, 3.6, 0.24, 0, 1.8, 7.75, postMat, rg, false, false);
    this.addBox(0.24, 3.6, 0.24, 0, 1.8, 14.68, postMat, rg, false, false);
    this.addBox(0.22, 0.24, 7.2, 0, 3.55, 11.22, yellowMat, rg, false, false);

    // Direction signpost "KOSKITA ->" facing the left lot
    const returnSignTex = makeCanvasTexture(320, 120, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(1, '#1e293b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 36px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('KOSKITA  →', w / 2, 74);
    });
    const returnSignMat = new THREE.MeshStandardMaterial({ map: returnSignTex, roughness: 0.65 });
    const signBoard = this.addBox(0.12, 0.68, 1.85, -0.18, 2.55, 6.25, returnSignMat, rg, false, false);
    signBoard.rotation.y = 0;
    // Bingkai logam tipis di sekeliling papan arah
    this.addBox(0.12, 0.07, 2.05, -0.18, 2.92, 6.25, postMat, rg, false, false);
    this.addBox(0.12, 0.07, 2.05, -0.18, 2.18, 6.25, postMat, rg, false, false);
    this.addBox(0.12, 0.81, 0.07, -0.18, 2.55, 5.27, postMat, rg, false, false);
    this.addBox(0.12, 0.81, 0.07, -0.18, 2.55, 7.23, postMat, rg, false, false);
    this.scene.add(rg);

    // Interactive trigger box on the right sidewalk so yellow interact button pops up
    const triggerMat = new THREE.MeshBasicMaterial({ visible: false });
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 3.2), triggerMat);
    trigger.position.set(rx - 1.3, 1.2, 6.25);
    tagInteractable(trigger, { id: 'zone_portal_kos', kind: 'zone_portal_kos', label: 'Pulang ke KosKita →' });
    this.scene.add(trigger);
    this.interactables.push(trigger);

    // Left end road closure barrier (x = -13.5)
    const lx = -13.5;
    const lg = new THREE.Group();
    lg.position.set(lx, 0, 0);
    for (const [z1, z2] of [
      [4.85, 7.65],
      [14.85, 17.6],
    ] as const) {
      const len = z2 - z1;
      const cz = (z1 + z2) / 2;
      this.addBox(0.14, 1.05, 0.14, 0, 0.52, z1, postMat, lg, false, false);
      this.addBox(0.14, 1.05, 0.14, 0, 0.52, z2, postMat, lg, false, false);
      this.addBox(0.1, 0.12, len, 0, 0.82, cz, yellowMat, lg, false, false);
      this.addBox(0.1, 0.12, len, 0, 0.48, cz, whiteMat, lg, false, false);
    }
    this.addBox(0.24, 3.6, 0.24, 0, 1.8, 7.75, postMat, lg, false, false);
    this.addBox(0.24, 3.6, 0.24, 0, 1.8, 14.68, postMat, lg, false, false);
    this.addBox(0.22, 0.24, 7.2, 0, 3.55, 11.22, yellowMat, lg, false, false);
    this.scene.add(lg);
  }

  private buildPerimeterTrees(): void {
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      map: makeWoodTexture('#6b4423', '#452a15'),
    });
    const leafMats = [
      new THREE.MeshStandardMaterial({ color: 0x2c6a34, roughness: 0.88 }), // bawah gelap
      new THREE.MeshStandardMaterial({ color: 0x3f8a3d, roughness: 0.84 }), // hijau sedang
      new THREE.MeshStandardMaterial({ color: 0x59a544, roughness: 0.8 }), // puncak kena matahari
    ];
    const rootGeo = new THREE.CylinderGeometry(0.24, 0.42, 0.55, 10);
    const trunkGeo = new THREE.CylinderGeometry(0.17, 0.27, 2.1, 10);
    const branchGeo = new THREE.CylinderGeometry(0.055, 0.1, 1.05, 7);
    const leafGeo = new THREE.DodecahedronGeometry(1, 1);
    rootGeo.userData.shared = true;
    trunkGeo.userData.shared = true;
    branchGeo.userData.shared = true;
    leafGeo.userData.shared = true;

    const spots: readonly [number, number, number][] = [
      [-15.5, -6.5, 1.05],
      [-15.2, 1.2, 0.95],
      [-8.5, -12.2, 1.15],
      [0.5, -12.5, 1.0],
      [8.2, -12.0, 1.1],
      [-11.5, 19.8, 1.0],
      [-1.5, 20.2, 1.12],
      [9.5, 19.6, 0.96],
    ];
    const branches: readonly [number, number, number, number, number][] = [
      [0.32, 2.05, 0.16, 0.35, -0.58],
      [-0.34, 2.1, 0.2, 0.42, 0.56],
    ];
    const clusters: readonly [number, number, number, number, number, number, number][] = [
      [0, 2.95, 0, 1.15, 0.72, 1.12, 1],
      [-0.78, 2.5, 0.38, 0.86, 0.62, 0.82, 0],
      [0.82, 2.55, 0.32, 0.84, 0.64, 0.8, 0],
      [0.14, 2.52, -0.78, 0.88, 0.62, 0.84, 0],
      [-0.6, 2.62, -0.5, 0.78, 0.58, 0.76, 1],
      [-0.34, 3.2, 0.36, 0.72, 0.54, 0.7, 2],
    ];
    for (const [tx, tz, sc] of spots) {
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      tree.scale.setScalar(sc);
      const root = new THREE.Mesh(rootGeo, trunkMat);
      root.position.y = 0.27;
      root.castShadow = true;
      root.receiveShadow = true;
      tree.add(root);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.25;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tree.add(trunk);
      for (const [bx, by, bz, rx, rz] of branches) {
        const branch = new THREE.Mesh(branchGeo, trunkMat);
        branch.position.set(bx, by, bz);
        branch.rotation.set(rx, 0, rz);
        branch.castShadow = true;
        tree.add(branch);
      }
      for (const [px, py, pz, sx, sy, sz, mi] of clusters) {
        const puff = new THREE.Mesh(leafGeo, leafMats[mi]);
        puff.position.set(px, py, pz);
        puff.scale.set(sx, sy, sz);
        puff.rotation.set(px * 0.7, py * 1.1, pz * 0.6);
        puff.castShadow = true;
        puff.receiveShadow = true;
        tree.add(puff);
      }
      this.scene.add(tree);
    }
  }

  /** Rumput liar berumpun (satu InstancedMesh) & batu alam di tepi lahan. */
  private buildLotNatureDetails(plasterTex: THREE.Texture): void {
    const bladeGeo = makeWildBladeGeometry(1);
    const tuftMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
    const tuftColors = [new THREE.Color(0x3f7d36), new THREE.Color(0x5c9a44), new THREE.Color(0x74a94f)];

    // Acak deterministik agar sebaran rumput sama di setiap sesi.
    let seed = 20261220;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const positions: { x: number; z: number; s: number; rot: number }[] = [];
    const scatter = (
      count: number,
      minX: number,
      maxX: number,
      minZ: number,
      maxZ: number,
      keep: (x: number, z: number) => boolean
    ) => {
      let tries = 0;
      let added = 0;
      while (added < count && tries < count * 8) {
        tries++;
        const x = minX + rand() * (maxX - minX);
        const z = minZ + rand() * (maxZ - minZ);
        if (!keep(x, z)) continue;
        positions.push({ x, z, s: 0.22 + rand() * 0.2, rot: rand() * Math.PI * 2 });
        added++;
      }
    };

    // Tepi dalam pagar (di luar petak tanah yang sudah dibersihkan), hindari jalan masuk & papan nama.
    scatter(120, -12.0, 9.0, -8.4, 4.2, (x, z) => {
      if (Math.abs(x) < 3.3 && z > 1.1) return false;
      if (Math.abs(x - 4.3) < 1.4 && Math.abs(z - 3.85) < 0.8) return false;
      return Math.abs(x + 1.4) > 8.4 || Math.abs(z + 2.9) > 4.4;
    });
    // Padang rumput belakang pagar & seberang trotoar.
    scatter(70, -19, 15, -15.5, -9.6, () => true);
    scatter(55, -19, 15, 17.9, 21.8, () => true);
    scatter(30, -17.5, -13.4, -8.5, 4.4, () => true);
    scatter(30, 10.4, 15.5, -8.5, 4.4, () => true);

    const inst = new THREE.InstancedMesh(bladeGeo, tuftMat, positions.length);
    inst.name = 'left-lot-wild-grass';
    inst.frustumCulled = false;
    const scratch = new THREE.Object3D();
    const scratchColor = new THREE.Color();
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i];
      scratch.position.set(p.x, 0, p.z);
      scratch.rotation.set(0, p.rot, 0);
      scratch.scale.set(p.s * 0.9, p.s, p.s * 0.9);
      scratch.updateMatrix();
      inst.setMatrixAt(i, scratch.matrix);
      scratchColor.copy(tuftColors[i % tuftColors.length]);
      inst.setColorAt(i, scratchColor);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.receiveShadow = true;
    this.scene.add(inst);

    // Batu alam rendah di tepi lahan — satu geometri & satu material bersama.
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    rockGeo.userData.shared = true;
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x8f938d,
      roughness: 0.95,
      map: plasterTex,
    });
    const rockSpots: readonly [number, number, number, number, number][] = [
      [-13.9, -9.5, 0.55, 0.34, 0.46],
      [11.2, -9.3, 0.68, 0.42, 0.56],
      [-14.2, 1.6, 0.42, 0.26, 0.38],
      [11.6, 2.8, 0.5, 0.3, 0.42],
      [13.6, -3.4, 0.46, 0.28, 0.4],
      [-6.6, -10.6, 0.5, 0.3, 0.44],
      [2.4, -11.0, 0.42, 0.26, 0.36],
      [6.8, 19.6, 0.45, 0.27, 0.38],
      [-15.3, 19.6, 0.55, 0.34, 0.45],
      [-9.8, 18.8, 0.38, 0.24, 0.34],
    ];
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
    rocks.name = 'left-lot-rocks';
    rocks.frustumCulled = false;
    for (let i = 0; i < rockSpots.length; i++) {
      const [x, z, sx, sy, sz] = rockSpots[i];
      scratch.position.set(x, sy * 0.82, z);
      scratch.rotation.set(0, i * 1.31, 0);
      scratch.scale.set(sx, sy, sz);
      scratch.updateMatrix();
      rocks.setMatrixAt(i, scratch.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    this.scene.add(rocks);
  }

  /** Sinkronkan warna langit, kabut, & matahari dengan jam dan cuaca KosKita (nol alokasi). */
  public syncLighting(timeOfDay: number, weather: string): void {
    const isRain = weather === 'rain';
    const isNight = timeOfDay < 5.5 || timeOfDay >= 19.2;
    const isDusk = (timeOfDay >= 16.8 && timeOfDay < 19.2) || (timeOfDay >= 5.5 && timeOfDay < 7.2);

    if (isNight) {
      this.skyColor.setHex(0x162138);
      this.fogColor.setHex(0x1b2944);
      this.sunColor.setHex(0x93c5fd);
      this.hemiSky.setHex(0x3b5280);
      this.hemiGround.setHex(0x1e293b);
      this.sunLight.intensity = 0.42;
      this.hemiLight.intensity = 0.55;
    } else if (isDusk) {
      this.skyColor.setHex(isRain ? 0x64748b : 0xf2a777);
      this.fogColor.setHex(isRain ? 0x64748b : 0xf5be96);
      this.sunColor.setHex(0xffb570);
      this.hemiSky.setHex(0xf6c39c);
      this.hemiGround.setHex(0x526143);
      this.sunLight.intensity = isRain ? 0.65 : 1.15;
      this.hemiLight.intensity = 0.85;
    } else {
      this.skyColor.setHex(isRain ? 0x7c8ea3 : 0x9bd3f7);
      this.fogColor.setHex(isRain ? 0x8ea0b5 : 0xbce0f7);
      this.sunColor.setHex(isRain ? 0xdbeafe : 0xfff4dd);
      this.hemiSky.setHex(isRain ? 0x94a3b8 : 0x9fd7ff);
      this.hemiGround.setHex(0x557543);
      this.sunLight.intensity = isRain ? 0.78 : 1.45;
      this.hemiLight.intensity = isRain ? 0.8 : 0.98;
    }

    this.fog.color.copy(this.fogColor);
    this.sunLight.color.copy(this.sunColor);
    this.hemiLight.color.copy(this.hemiSky);
    this.hemiLight.groundColor.copy(this.hemiGround);
  }

  public dispose(): void {
    disposeObject3D(this.scene);
  }
}
