// Mini-Scene 3D "Lahan Kiri" (transisi pindah layar ala Harvest Moon dari portal ujung kiri trotoar).
// Dibangun sebagai THREE.Scene terpisah yang ringan & lazy-initialized agar saat pemain masuk ke sini,
// seluruh dunia 3D KosKita tidak perlu dirender — HP tetap adem dan nol risiko bug ke sistem Kos/WA.

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { LeftLotGardenState, LeftLotShippingBinState } from '../../types';
import { makeCanvasTexture, tagInteractable } from '../kosUtils';
import { makeGrassTexture } from '../stylized';
import { disposeObject3D } from '../disposeObject';
import { GardenPlotBuilder } from './gardenPlotBuilder';
import { FishingPondBuilder } from './fishingPondBuilder';
import { ShippingBinBuilder } from './shippingBinBuilder';

export interface ZoneWalkBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export type LeftLotWeather = 'sunny' | 'rain' | 'snow';

const RAIN_PARTICLE_COUNT = 260;
const SNOW_PARTICLE_COUNT = 180;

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
  private readonly fishingPond: FishingPondBuilder;
  private readonly shippingBin: ShippingBinBuilder;

  private grassMat!: THREE.MeshStandardMaterial;
  private treeLeafMat!: THREE.MeshStandardMaterial;
  private rainPoints!: THREE.Points;
  private snowPoints!: THREE.Points;
  private rainPositions!: Float32Array;
  private snowPositions!: Float32Array;
  private rainPosAttr!: THREE.BufferAttribute;
  private snowPosAttr!: THREE.BufferAttribute;
  private activeWeather: LeftLotWeather = 'sunny';
  private snowPhase = 0;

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

    this.buildGroundAndVillagePath();
    this.buildEmptyLotFenceAndSign();
    this.buildReturnPortal();
    this.buildPerimeterTrees();
    this.buildWeatherParticles();

    this.gardenPlots = new GardenPlotBuilder();
    this.scene.add(this.gardenPlots.group);
    this.colliders.push(...this.gardenPlots.colliders);
    this.interactables.push(...this.gardenPlots.interactables);

    this.fishingPond = new FishingPondBuilder();
    this.scene.add(this.fishingPond.group);
    this.colliders.push(...this.fishingPond.colliders);
    this.interactables.push(...this.fishingPond.interactables);

    this.shippingBin = new ShippingBinBuilder();
    this.scene.add(this.shippingBin.group);
    this.colliders.push(...this.shippingBin.colliders);
    this.interactables.push(...this.shippingBin.interactables);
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

  /**
   * Bangun hamparan rumput & jalan gang kampung santai (paving/cor tipis + bahu tanah + batu tepi).
   * Setiap lapisan horizontal dipisahkan ketinggiannya secara tegas untuk menjamin nol z-fighting.
   */
  private buildGroundAndVillagePath(): void {
    const grassTex = makeGrassTexture();
    grassTex.repeat.set(14, 12);
    this.grassMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(76, 62), this.grassMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.04, 4);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Tekstur jalan paving/cor kampung yang hangat & santai (bukan aspal jalan raya)
    const pavingTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#c9bfae';
      ctx.fillRect(0, 0, w, h);
      const rows = 8;
      const cols = 4;
      const rh = h / rows;
      const cw = w / cols;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const tone = 192 + ((r * 7 + c * 13) % 18);
          ctx.fillStyle = `rgb(${tone}, ${tone - 9}, ${tone - 22})`;
          ctx.fillRect(c * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
        }
      }
      ctx.strokeStyle = 'rgba(120, 108, 92, 0.35)';
      ctx.lineWidth = 2;
      for (let r = 0; r <= rows; r++) {
        ctx.beginPath();
        ctx.moveTo(0, r * rh);
        ctx.lineTo(w, r * rh);
        ctx.stroke();
      }
    });
    pavingTex.wrapS = THREE.RepeatWrapping;
    pavingTex.wrapT = THREE.RepeatWrapping;
    pavingTex.repeat.set(16, 2.2);

    // Jalan gang kampung Z = 5.0..10.6 (permukaan atas Y = +0.03, jelas di atas rumput -0.04)
    const pavingMat = new THREE.MeshStandardMaterial({ map: pavingTex, roughness: 0.9 });
    this.addBox(64, 0.06, 5.6, 0, 0.0, 7.8, pavingMat, this.scene, false, true);

    // Bahu jalan tanah/kerikil tipis di sisi utara (Z = 4.6..5.0) & selatan (Z = 10.6..11.2)
    // Tidak tumpang tindih XZ dengan paving & permukaan atas Y = +0.005 (nol z-fighting)
    const shoulderMat = new THREE.MeshStandardMaterial({ color: 0xb7a78e, roughness: 0.96 });
    this.addBox(64, 0.04, 0.4, 0, -0.015, 4.8, shoulderMat, this.scene, false, true);
    this.addBox(64, 0.04, 0.6, 0, -0.015, 10.9, shoulderMat, this.scene, false, true);

    // Batu tepi alami & patok kayu pendek di pinggir gang selatan (pengganti trotoar jalan raya)
    const edgeStoneMat = new THREE.MeshStandardMaterial({ color: 0x9c9488, roughness: 0.92 });
    const stoneGeo = new THREE.DodecahedronGeometry(0.18, 0);
    for (let sx = -12; sx <= 12; sx += 2.2) {
      const stone = new THREE.Mesh(stoneGeo, edgeStoneMat);
      stone.position.set(sx, 0.07, 11.35 + ((Math.abs(Math.round(sx)) % 2) * 0.14));
      stone.scale.set(1.2, 0.55, 0.95);
      stone.receiveShadow = true;
      this.scene.add(stone);
    }

    // Batu pijakan santai dari gerbang masuk menuju kebun & dermaga pancing (Y = +0.03)
    const stepMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.88 });
    const steppingStones: readonly [number, number][] = [
      [0.2, 1.15],
      [1.3, 0.65],
      [2.6, 0.15],
      [3.75, -0.65],
      [4.25, -1.65],
    ];
    for (const [bx, bz] of steppingStones) {
      this.addBox(0.72, 0.04, 0.52, bx, 0.01, bz, stepMat, this.scene, false, true);
    }
  }

  private buildEmptyLotFenceAndSign(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x9a6337, roughness: 0.86 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x714423, roughness: 0.88 });
    const gravelMat = new THREE.MeshStandardMaterial({ color: 0xd6cab8, roughness: 0.94 });

    // Area masuk kerikil (Z = 1.6..4.6, tepat berhenti sebelum bahu jalan Z = 4.6 -> nol overlap)
    this.addBox(5.6, 0.04, 3.0, 0, -0.005, 3.1, gravelMat, this.scene, false, true);

    // Pagar kayu keliling lahan (x = -12.4..9.4, z = -8.8..4.65) dengan pintu terbuka x = -2.8..2.8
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

    addFenceSpan(-12.4, 4.65, -2.8, 4.65);
    addFenceSpan(2.8, 4.65, 9.4, 4.65);
    addFenceSpan(-12.4, -8.8, 9.4, -8.8);
    addFenceSpan(-12.4, -8.8, -12.4, 4.65);
    addFenceSpan(9.4, -8.8, 9.4, 4.65);

    // Papan nama kayu cozy di samping pintu masuk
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
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText('KEBUN & SUNGAI PANCING', w / 2, 128);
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
    const woodPostMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.85 });
    const woodBeamMat = new THREE.MeshStandardMaterial({ color: 0x9a6337, roughness: 0.82 });

    // Gapura kayu kampung di ujung kanan gang menuju KosKita (x = +13.5)
    const rx = 13.5;
    const rg = new THREE.Group();
    rg.position.set(rx, 0, 0);
    this.addBox(0.22, 3.1, 0.22, 0, 1.55, 4.95, woodPostMat, rg, true, true);
    this.addBox(0.22, 3.1, 0.22, 0, 1.55, 10.65, woodPostMat, rg, true, true);
    this.addBox(0.26, 0.22, 6.2, 0, 3.05, 7.8, woodBeamMat, rg, true, true);

    // Papan penunjuk arah "KOSKITA →" menghadap Lahan Kiri
    const returnSignTex = makeCanvasTexture(320, 120, (ctx, w, h) => {
      ctx.fillStyle = '#451a03';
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
    this.addBox(0.12, 0.68, 1.85, -0.18, 2.35, 6.25, returnSignMat, rg, false, false);
    this.scene.add(rg);

    // Trigger interaktif untuk pulang ke KosKita
    const triggerMat = new THREE.MeshBasicMaterial({ visible: false });
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 3.4), triggerMat);
    trigger.position.set(rx - 1.3, 1.2, 6.25);
    tagInteractable(trigger, { id: 'zone_portal_kos', kind: 'zone_portal_kos', label: 'Pulang ke KosKita →' });
    this.scene.add(trigger);
    this.interactables.push(trigger);

    // Pagar kayu penutup ujung gang kiri (x = -13.5)
    const lx = -13.5;
    const lg = new THREE.Group();
    lg.position.set(lx, 0, 0);
    for (const pz of [5.1, 7.8, 10.5]) {
      this.addBox(0.16, 1.05, 0.16, 0, 0.52, pz, woodPostMat, lg, true, true);
    }
    this.addBox(0.1, 0.12, 5.5, 0, 0.78, 7.8, woodBeamMat, lg, true, true);
    this.addBox(0.1, 0.12, 5.5, 0, 0.42, 7.8, woodBeamMat, lg, true, true);
    this.scene.add(lg);
  }

  private buildPerimeterTrees(): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.92 });
    this.treeLeafMat = new THREE.MeshStandardMaterial({ color: 0x3f8f47, roughness: 0.85 });
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 2.1, 7);
    const crownGeo = new THREE.DodecahedronGeometry(1.35, 1);

    const spots: readonly [number, number, number][] = [
      [-15.5, -6.5, 1.05],
      [-15.2, 1.2, 0.95],
      [-8.5, -12.2, 1.15],
      [0.5, -12.5, 1.0],
      [11.2, -11.5, 1.1],
      [-11.5, 16.5, 1.0],
      [-1.5, 17.2, 1.12],
      [9.5, 16.2, 0.96],
    ];
    for (const [tx, tz, sc] of spots) {
      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      tree.scale.setScalar(sc);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.05;
      trunk.castShadow = true;
      tree.add(trunk);
      const crown = new THREE.Mesh(crownGeo, this.treeLeafMat);
      crown.position.y = 2.65;
      crown.castShadow = true;
      tree.add(crown);
      this.scene.add(tree);
    }
  }

  /** Partikel hujan & salju ringan dengan buffer pre-allocated (nol alokasi di update). */
  private buildWeatherParticles(): void {
    this.rainPositions = new Float32Array(RAIN_PARTICLE_COUNT * 3);
    for (let i = 0; i < RAIN_PARTICLE_COUNT; i++) {
      this.rainPositions[i * 3] = ((i * 37) % 320) / 10 - 16;
      this.rainPositions[i * 3 + 1] = ((i * 53) % 130) / 10 + 0.4;
      this.rainPositions[i * 3 + 2] = ((i * 71) % 290) / 10 - 11;
    }
    const rainGeo = new THREE.BufferGeometry();
    this.rainPosAttr = new THREE.BufferAttribute(this.rainPositions, 3);
    rainGeo.setAttribute('position', this.rainPosAttr);
    const rainMat = new THREE.PointsMaterial({
      color: 0xcbe7ff,
      size: 0.14,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.rainPoints.frustumCulled = false;
    this.scene.add(this.rainPoints);

    this.snowPositions = new Float32Array(SNOW_PARTICLE_COUNT * 3);
    for (let i = 0; i < SNOW_PARTICLE_COUNT; i++) {
      this.snowPositions[i * 3] = ((i * 43) % 320) / 10 - 16;
      this.snowPositions[i * 3 + 1] = ((i * 61) % 130) / 10 + 0.4;
      this.snowPositions[i * 3 + 2] = ((i * 83) % 290) / 10 - 11;
    }
    const snowGeo = new THREE.BufferGeometry();
    this.snowPosAttr = new THREE.BufferAttribute(this.snowPositions, 3);
    snowGeo.setAttribute('position', this.snowPosAttr);
    const snowMat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.22,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.visible = false;
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);
  }

  /** Sinkronkan visual 4 bedeng kebun dengan state game (nol alokasi). */
  public syncGarden(garden?: LeftLotGardenState): void {
    this.gardenPlots.syncState(garden);
  }

  public syncShippingBin(bin?: LeftLotShippingBinState | null): void {
    this.shippingBin.syncState(bin);
  }

  /** Sinkronkan warna langit, kabut, matahari, partikel & nuansa cuaca ('sunny' | 'rain' | 'snow'). */
  public syncLighting(timeOfDay: number, weather: string): void {
    const w: LeftLotWeather = weather === 'rain' ? 'rain' : weather === 'snow' ? 'snow' : 'sunny';
    const isRain = w === 'rain';
    const isSnow = w === 'snow';
    const isNight = timeOfDay < 5.5 || timeOfDay >= 19.2;
    const isDusk = (timeOfDay >= 16.8 && timeOfDay < 19.2) || (timeOfDay >= 5.5 && timeOfDay < 7.2);

    if (w !== this.activeWeather) {
      this.activeWeather = w;
      this.rainPoints.visible = isRain;
      this.snowPoints.visible = isSnow;
      if (isSnow) {
        this.grassMat.color.setHex(0xdcebf7);
        this.treeLeafMat.color.setHex(0xa8c9be);
      } else {
        this.grassMat.color.setHex(0xffffff);
        this.treeLeafMat.color.setHex(0x3f8f47);
      }
    }

    if (isNight) {
      if (isSnow) {
        this.skyColor.setHex(0x1e293b);
        this.fogColor.setHex(0x2b3b54);
        this.sunColor.setHex(0xbfdbfe);
        this.hemiSky.setHex(0x64748b);
        this.hemiGround.setHex(0x334155);
        this.sunLight.intensity = 0.52;
        this.hemiLight.intensity = 0.68;
      } else {
        this.skyColor.setHex(isRain ? 0x111827 : 0x162138);
        this.fogColor.setHex(isRain ? 0x1e293b : 0x1b2944);
        this.sunColor.setHex(isRain ? 0x64748b : 0x93c5fd);
        this.hemiSky.setHex(0x3b5280);
        this.hemiGround.setHex(0x1e293b);
        this.sunLight.intensity = isRain ? 0.32 : 0.42;
        this.hemiLight.intensity = isRain ? 0.48 : 0.55;
      }
    } else if (isDusk) {
      if (isSnow) {
        this.skyColor.setHex(0x93a8c7);
        this.fogColor.setHex(0xb8cbe0);
        this.sunColor.setHex(0xe0e7ff);
        this.hemiSky.setHex(0xcbd5e1);
        this.hemiGround.setHex(0x64748b);
        this.sunLight.intensity = 0.88;
        this.hemiLight.intensity = 0.92;
      } else {
        this.skyColor.setHex(isRain ? 0x64748b : 0xf2a777);
        this.fogColor.setHex(isRain ? 0x64748b : 0xf5be96);
        this.sunColor.setHex(isRain ? 0xcbd5e1 : 0xffb570);
        this.hemiSky.setHex(isRain ? 0x94a3b8 : 0xf6c39c);
        this.hemiGround.setHex(0x526143);
        this.sunLight.intensity = isRain ? 0.65 : 1.15;
        this.hemiLight.intensity = 0.85;
      }
    } else if (isSnow) {
      this.skyColor.setHex(0xc7ddf0);
      this.fogColor.setHex(0xdbeafe);
      this.sunColor.setHex(0xf0f9ff);
      this.hemiSky.setHex(0xe0f2fe);
      this.hemiGround.setHex(0x94a3b8);
      this.sunLight.intensity = 1.18;
      this.hemiLight.intensity = 1.05;
    } else {
      this.skyColor.setHex(isRain ? 0x7c8ea3 : 0x9bd3f7);
      this.fogColor.setHex(isRain ? 0x8ea0b5 : 0xbce0f7);
      this.sunColor.setHex(isRain ? 0xdbeafe : 0xfff4dd);
      this.hemiSky.setHex(isRain ? 0x94a3b8 : 0x9fd7ff);
      this.hemiGround.setHex(isRain ? 0x475569 : 0x557543);
      this.sunLight.intensity = isRain ? 0.78 : 1.45;
      this.hemiLight.intensity = isRain ? 0.8 : 0.98;
    }

    this.fog.color.copy(this.fogColor);
    this.sunLight.color.copy(this.sunColor);
    this.hemiLight.color.copy(this.hemiSky);
    this.hemiLight.groundColor.copy(this.hemiGround);
  }

  /** Update animasi air sungai & partikel hujan/salju (nol alokasi). */
  public update(dt: number): void {
    if (dt <= 0) return;
    const safeDt = dt < 0.2 ? dt : 0.016;
    this.fishingPond.update(safeDt);

    if (this.rainPoints.visible) {
      const pos = this.rainPositions;
      for (let i = 0; i < RAIN_PARTICLE_COUNT; i++) {
        const idx = i * 3;
        pos[idx] -= 1.4 * safeDt;
        pos[idx + 1] -= 13.5 * safeDt;
        if (pos[idx] < -16) pos[idx] += 32;
        if (pos[idx + 1] < 0.2) pos[idx + 1] = 13.4;
      }
      this.rainPosAttr.needsUpdate = true;
    } else if (this.snowPoints.visible) {
      this.snowPhase += safeDt * 1.4;
      const pos = this.snowPositions;
      for (let i = 0; i < SNOW_PARTICLE_COUNT; i++) {
        const idx = i * 3;
        pos[idx] += Math.sin(this.snowPhase + i * 0.7) * 0.42 * safeDt;
        pos[idx + 1] -= 1.9 * safeDt;
        if (pos[idx] < -16) pos[idx] += 32;
        else if (pos[idx] > 16) pos[idx] -= 32;
        if (pos[idx + 1] < 0.2) pos[idx + 1] = 13.4;
      }
      this.snowPosAttr.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.gardenPlots.dispose();
    this.fishingPond.dispose();
    this.shippingBin.dispose();
    disposeObject3D(this.scene);
  }
}
