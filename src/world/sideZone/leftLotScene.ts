// Mini-Scene 3D "Lahan Kiri" (transisi pindah layar ala Harvest Moon dari portal ujung kiri trotoar).
// Dibangun sebagai THREE.Scene terpisah yang ringan & lazy-initialized agar saat pemain masuk ke sini,
// seluruh dunia 3D KosKita tidak perlu dirender — HP tetap adem dan nol risiko bug ke sistem Kos/WA.

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { LeftLotGardenState } from '../../types';
import { makeCanvasTexture, tagInteractable } from '../kosUtils';
import { makeAsphaltTexture, makeGrassTexture, makeWarmFloorTexture } from '../stylized';
import { disposeObject3D } from '../disposeObject';
import { GardenPlotBuilder } from './gardenPlotBuilder';

export interface ZoneWalkBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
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
  private readonly gardenPlots: GardenPlotBuilder;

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
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.buildGroundAndRoad();
    this.buildEmptyLotFenceAndSign();
    this.buildReturnPortal();
    this.buildPerimeterTrees();

    this.gardenPlots = new GardenPlotBuilder();
    this.scene.add(this.gardenPlots.group);
    this.colliders.push(...this.gardenPlots.colliders);
    this.interactables.push(...this.gardenPlots.interactables);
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

  private buildGroundAndRoad(): void {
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

    // Dashed yellow road center line
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.85 });
    for (let lx = -26; lx <= 26; lx += 3.6) {
      this.addBox(1.8, 0.02, 0.16, lx, 0.035, 11.2, lineMat, this.scene, false, false);
    }

    // Matching warm tiled sidewalks on both sides
    const sidewalkTex = makeWarmFloorTexture();
    sidewalkTex.repeat.set(18, 2);
    const sidewalkMat = new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.85 });
    this.addBox(64, 0.12, 2.85, 0, 0.04, 6.25, sidewalkMat, this.scene, false, true);
    this.addBox(64, 0.12, 2.85, 0, 0.04, 16.2, sidewalkMat, this.scene, false, true);

    // Black & white sidewalk curbs
    const curbBlack = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 });
    const curbWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 });
    for (let cx = -28; cx <= 28; cx += 1.4) {
      const m = Math.abs(Math.round(cx / 1.4)) % 2 === 0 ? curbBlack : curbWhite;
      this.addBox(1.4, 0.14, 0.22, cx, 0.05, 7.72, m, this.scene, false, true);
      this.addBox(1.4, 0.14, 0.22, cx, 0.05, 14.72, m, this.scene, false, true);
    }
  }

  private buildEmptyLotFenceAndSign(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x9a6337, roughness: 0.86 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x714423, roughness: 0.88 });
    const gravelMat = new THREE.MeshStandardMaterial({ color: 0xd6cab8, roughness: 0.94 });

    // Gravel driveway apron into the open empty lot
    this.addBox(5.6, 0.04, 3.2, 0, 0.01, 3.2, gravelMat, this.scene, false, true);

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
        this.addBox(0.14, 1.02, 0.14, x1 + dx * t, 0.51, z1 + dz * t, postMat, this.scene, true, true);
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

    // Cozy signboard beside the entrance
    const signTex = makeCanvasTexture(380, 190, (ctx, w, h) => {
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#92400e';
      ctx.font = 'bold 38px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('LAHAN KIRI', w / 2, 74);
      ctx.fillStyle = '#44403c';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('KEBUN KOSKITA · 4 BEDENG', w / 2, 128);
    });
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.75 });
    const signGroup = new THREE.Group();
    signGroup.position.set(4.3, 0, 3.85);
    this.addBox(0.12, 1.45, 0.12, -0.75, 0.72, 0, postMat, signGroup, true, true);
    this.addBox(0.12, 1.45, 0.12, 0.75, 0.72, 0, postMat, signGroup, true, true);
    this.addBox(1.85, 0.92, 0.1, 0, 1.25, 0, signMat, signGroup, true, true);
    this.scene.add(signGroup);
  }

  private buildReturnPortal(): void {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });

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
      ctx.fillStyle = '#0f172a';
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
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.92 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f8f47, roughness: 0.85 });
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 2.1, 7);
    const crownGeo = new THREE.DodecahedronGeometry(1.35, 1);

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
    for (const [tx, tz, sc] of spots) {
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      tree.scale.setScalar(sc);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.05;
      trunk.castShadow = true;
      tree.add(trunk);
      const crown = new THREE.Mesh(crownGeo, leafMat);
      crown.position.y = 2.65;
      crown.castShadow = true;
      tree.add(crown);
      this.scene.add(tree);
    }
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

  /** Sinkronkan visual 4 bedeng kebun dengan state game (nol alokasi). */
  public syncGarden(garden?: LeftLotGardenState): void {
    this.gardenPlots.syncState(garden);
  }

  public dispose(): void {
    this.gardenPlots.dispose();
    disposeObject3D(this.scene);
  }
}
