// Mini-Scene 3D "Pasar Kampung RT 04" (transisi dari portal ujung kanan jalan raya KosKita).
// Dirancang menyerupai suasana jalan raya depan KosKita: jalan aspal dua lajur, zebra cross,
// trotoar kiri-kanan, lampu PJU malam hangat, Kios Bibit & Tani, Toko Pancing & Tas, serta ruko seberang.
// Lazy-initialized & terpisah dari scene utama agar hemat RAM/VRAM HP dan nol alokasi di update().

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { LeftLotWeather, ZoneWalkBounds } from './leftLotScene';
import { makeCanvasTexture, tagInteractable } from '../kosUtils';
import { makeGrassTexture, makePuddleTexture, makeRoofTexture, makeWallTexture, makeWoodTexture } from '../stylized';
import { addContactShadowDecal } from '../buildingContactShadows';
import { disposeObject3D } from '../disposeObject';
import type { GraphicsPresetId } from '../../game/core/graphicsPreset';
import { getDailyMarketPromo, type MarketPromoCategoryId } from '../../game/sideZone/marketRules';

const RAIN_PARTICLE_COUNT = 220;
const SNOW_PARTICLE_COUNT = 150;

const LEAF_NORMAL_COLORS = [0x2e6f38, 0x418d40, 0x5ca647] as const;
const LEAF_SNOW_COLORS = [0x82a097, 0x9cb9b0, 0xb8d3ca] as const;

export class MarketZone {
  public readonly scene = new THREE.Scene();
  public readonly colliders: AABB[] = [];
  public readonly interactables: THREE.Object3D[] = [];
  public readonly walkBounds: ZoneWalkBounds = {
    minX: -22.2,
    maxX: 22.0,
    minZ: 3.85,
    maxZ: 17.5,
  };

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly fog: THREE.Fog;
  private readonly skyColor = new THREE.Color(0x9bd3f7);
  private readonly fogColor = new THREE.Color(0xbce0f7);
  private readonly sunColor = new THREE.Color(0xfff4dd);
  private readonly hemiSky = new THREE.Color(0x9fd7ff);
  private readonly hemiGround = new THREE.Color(0x5b6470);

  private asphaltMat!: THREE.MeshStandardMaterial;
  private sidewalkMat!: THREE.MeshStandardMaterial;
  private grassMat!: THREE.MeshStandardMaterial;
  private lampBulbMat!: THREE.MeshStandardMaterial;
  private lampGlowDiscMat!: THREE.MeshBasicMaterial;
  private readonly nightPointLights: THREE.PointLight[] = [];
  private readonly roofSnowCaps = new THREE.Group();
  private readonly treeLeafMats: THREE.MeshStandardMaterial[] = [];
  private readonly shopWindowMats: THREE.MeshStandardMaterial[] = [];
  private readonly pennantMeshes: THREE.Mesh[] = [];
  private readonly trafficVehicles: { group: THREE.Group; dir: 1 | -1; speed: number }[] = [];
  private readonly promoBanners: { category: MarketPromoCategoryId; mesh: THREE.Mesh }[] = [];
  private lastPromoDay = -1;
  private stringBulbMat!: THREE.MeshStandardMaterial;
  private puddleMat!: THREE.MeshStandardMaterial;
  private readonly puddleGroup = new THREE.Group();
  private animPhase = 0;

  private rainPoints!: THREE.Points;
  private rainPosArr!: Float32Array;
  private snowPoints!: THREE.Points;
  private snowPosArr!: Float32Array;
  private activeWeather: LeftLotWeather = 'sunny';
  private lastSyncedHour = -999;
  private lastSyncedWeather: LeftLotWeather | null = null;

  constructor() {
    this.scene.background = this.skyColor.clone();
    this.fog = new THREE.Fog(0xbce0f7, 34, 96);
    this.scene.fog = this.fog;

    this.hemiLight = new THREE.HemisphereLight(0x9fd7ff, 0x5b6470, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4dd, 1.35);
    this.sunLight.position.set(16, 28, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 75;
    this.sunLight.shadow.camera.left = -24;
    this.sunLight.shadow.camera.right = 24;
    this.sunLight.shadow.camera.top = 24;
    this.sunLight.shadow.camera.bottom = -20;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.buildRoadAndGround();
    this.buildSeedShop();
    this.buildFishingShop();
    this.buildNorthCategoryRukos();
    this.buildAcrossStreetRukos();
    this.buildPromoBanners();
    this.buildStreetLamps();
    this.buildFestiveStringLightsAndPennants();
    this.buildRoadsideTrees();
    this.buildPortalsAndBarriers();
    this.buildRainPuddles();
    this.buildPassingVehicles();
    this.buildWeatherParticles();

    this.roofSnowCaps.visible = false;
    this.scene.add(this.roofSnowCaps);

    this.syncLighting(9.0, 'sunny');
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

  private buildRoadAndGround(): void {
    const grassTex = makeGrassTexture(14, 12);
    this.grassMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      color: 0x86c465,
      roughness: 0.94,
    });
    this.grassMat.userData.mutable = true;

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(76, 60), this.grassMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.01, 10);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Jalan raya aspal dua lajur (selaras dengan jalan depan KosKita: Z = 8.0 .. 14.5)
    const asphaltTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 0, w, h);
      let seed = 4129;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 900; i++) {
        const g = 38 + Math.floor(rand() * 34);
        ctx.fillStyle = `rgb(${g},${g + 5},${g + 12})`;
        ctx.fillRect(rand() * w, rand() * h, 2.2, 2.2);
      }
    });
    asphaltTex.wrapS = THREE.RepeatWrapping;
    asphaltTex.wrapT = THREE.RepeatWrapping;
    asphaltTex.repeat.set(12, 2);
    this.asphaltMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      color: 0x475569,
      roughness: 0.88,
      metalness: 0.04,
    });
    this.asphaltMat.userData.mutable = true;
    this.addBox(56, 0.04, 6.5, 0, 0.0, 11.25, this.asphaltMat, this.scene, false, true);

    // Marka garis putus-putus tengah jalan (polygonOffset agar nol z-fighting di HP)
    const markMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const dashGeo = new THREE.BoxGeometry(2.1, 0.02, 0.14);
    const dashCount = 12;
    const dashInst = new THREE.InstancedMesh(dashGeo, markMat, dashCount);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let x = -22; x <= 22 && idx < dashCount; x += 4.0) {
      if (x > -2.5 && x < 3.0) continue; // ruang bersih untuk zebra cross
      dummy.position.set(x, 0.028, 11.25);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      dashInst.setMatrixAt(idx++, dummy.matrix);
    }
    dashInst.count = idx;
    dashInst.receiveShadow = true;
    this.scene.add(dashInst);

    // Zebra Cross di tengah jalan raya Pasar (X = -0.2 .. +2.2)
    const zebraGeo = new THREE.BoxGeometry(2.2, 0.022, 0.52);
    const zebraInst = new THREE.InstancedMesh(zebraGeo, markMat, 6);
    for (let i = 0; i < 6; i++) {
      dummy.position.set(0.4, 0.03, 8.65 + i * 1.04);
      dummy.updateMatrix();
      zebraInst.setMatrixAt(i, dummy.matrix);
    }
    zebraInst.receiveShadow = true;
    this.scene.add(zebraInst);

    // Trotoar utara (depan Kios Bibit & Toko Pancing) dan trotoar selatan (depan ruko seberang)
    this.sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.86 });
    this.sidewalkMat.userData.mutable = true;
    this.addBox(56, 0.08, 4.1, 0, 0.02, 5.95, this.sidewalkMat, this.scene, false, true);
    this.addBox(56, 0.08, 3.6, 0, 0.02, 16.3, this.sidewalkMat, this.scene, false, true);

    // Kanstin hitam-putih tepi trotoar (InstancedMesh)
    const curbBlackMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
    const curbWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.74 });
    const curbGeo = new THREE.BoxGeometry(1.18, 0.11, 0.18);
    const segmentsPerSide = 36;
    const blackInst = new THREE.InstancedMesh(curbGeo, curbBlackMat, segmentsPerSide);
    const whiteInst = new THREE.InstancedMesh(curbGeo, curbWhiteMat, segmentsPerSide);
    let bIdx = 0;
    let wIdx = 0;
    for (const cz of [8.0, 14.5]) {
      for (let i = 0; i < 36; i++) {
        const cx = -21.0 + i * 1.2;
        dummy.position.set(cx, 0.055, cz);
        dummy.updateMatrix();
        if (i % 2 === 0 && bIdx < segmentsPerSide) {
          blackInst.setMatrixAt(bIdx++, dummy.matrix);
        } else if (i % 2 === 1 && wIdx < segmentsPerSide) {
          whiteInst.setMatrixAt(wIdx++, dummy.matrix);
        }
      }
    }
    blackInst.count = bIdx;
    whiteInst.count = wIdx;
    this.scene.add(blackInst, whiteInst);

    // Area lapak semen hangat di bawah deretan 4 kios utara
    const patioMat = new THREE.MeshStandardMaterial({ color: 0xc8beb0, roughness: 0.9 });
    this.addBox(44, 0.06, 6.2, 0, 0.01, 0.9, patioMat, this.scene, false, true);
  }

  private buildSeedShop(): void {
    const g = new THREE.Group();
    const cx = -15.6;
    const cz = 0.8;
    g.position.set(cx, 0, cz);

    const wallTex = makeWallTexture();
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xf7ebd6, roughness: 0.82 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72 });
    const woodTex = makeWoodTexture('#9a6840');
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.8 });
    const roofTex = makeRoofTexture(3, 2);
    const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, color: 0xb45309, roughness: 0.78 });
    const windowMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.25,
      roughness: 0.35,
    });
    windowMat.userData.mutable = true;
    this.shopWindowMats.push(windowMat);
    addContactShadowDecal(g, { centerX: 0, centerZ: 0, halfWidth: 3.7, halfDepth: 2.1 });

    // Badan kios
    this.addBox(7.2, 3.3, 4.0, 0, 1.65, 0, wallMat, g, true, true);
    // List hijau bawah & lisplang atas
    this.addBox(7.32, 0.45, 4.12, 0, 0.22, 0, trimMat, g, false, true);
    this.addBox(7.5, 0.24, 4.4, 0, 3.36, 0.1, trimMat, g, false, true);
    // Atap miring + salju opsional
    const roof = this.addBox(7.9, 0.28, 4.9, 0, 3.72, 0.1, roofMat, g, true, true);
    roof.rotation.x = 0.12;
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });
    const snowCap = new THREE.Mesh(new THREE.BoxGeometry(7.96, 0.1, 4.96), snowCapMat);
    snowCap.position.set(cx, 3.92, cz + 0.1);
    snowCap.rotation.x = 0.12;
    this.roofSnowCaps.add(snowCap);

    // Kanopi garis hijau-krem depan kios
    const canopyGreen = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 });
    const canopyCream = new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.68 });
    for (let i = 0; i < 7; i++) {
      const strip = this.addBox(
        0.96,
        0.08,
        1.45,
        -2.9 + i * 0.96,
        2.58,
        2.62,
        i % 2 === 0 ? canopyGreen : canopyCream,
        g,
        false,
        true
      );
      strip.rotation.x = 0.22;
    }

    // Pintu kayu & jendela etalase
    this.addBox(1.25, 2.25, 0.12, -1.65, 1.15, 2.02, woodMat, g, false, true);
    this.addBox(2.4, 1.35, 0.12, 1.15, 1.55, 2.02, windowMat, g, false, false);
    this.addBox(2.55, 0.14, 0.35, 1.15, 0.85, 2.15, woodMat, g, false, true);

    // Rak pajangan bibit & pot tanaman depan kios
    this.addBox(2.4, 0.72, 0.65, 1.2, 0.36, 2.55, woodMat, g, false, true);
    const packetColors = [0x22c55e, 0xef4444, 0xf97316, 0x84cc16] as const;
    for (let i = 0; i < 4; i++) {
      const pMat = new THREE.MeshStandardMaterial({ color: packetColors[i], roughness: 0.55 });
      this.addBox(0.42, 0.32, 0.24, 0.38 + i * 0.55, 0.88, 2.55, pMat, g, false, true);
    }

    const potMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.82 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.72 });
    for (const px of [-2.95, -0.35, 2.95]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.38, 8), potMat);
      pot.position.set(px, 0.19, 2.55);
      g.add(pot);
      const plant = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), leafMat);
      plant.position.set(px, 0.55, 2.55);
      g.add(plant);
    }

    // Plang Kios Bibit & Tani
    const signTex = makeCanvasTexture(512, 128, (ctx, w, h) => {
      ctx.fillStyle = '#14532d';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#fef9c3';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🌱 KIOS BIBIT & TANI RT 04', w / 2, 58);
      ctx.fillStyle = '#bbf7d0';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('Bibit Sayur · Pupuk Subur', w / 2, 100);
    });
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 });
    this.addBox(5.2, 0.96, 0.16, 0, 3.1, 2.15, signMat, g, false, false);

    this.scene.add(g);
    this.colliders.push({
      minX: cx - 3.7,
      maxX: cx + 3.7,
      minZ: cz - 2.1,
      maxZ: cz + 2.95,
      floor: 1,
    });

    const trigger = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 2.6, 2.4),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    trigger.position.set(cx, 1.3, cz + 3.6);
    tagInteractable(trigger, {
      id: 'market_seed_shop',
      kind: 'market_seed_shop',
      label: '🌱 Kios Bibit & Tani RT 04 (Beli Bibit & Pupuk)',
    });
    this.scene.add(trigger);
    this.interactables.push(trigger);
  }

  private buildFishingShop(): void {
    const g = new THREE.Group();
    const cx = -5.2;
    const cz = 0.8;
    g.position.set(cx, 0, cz);

    const wallTex = makeWallTexture();
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xe0f2fe, roughness: 0.8 });
    const blueTrimMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.68 });
    const woodTex = makeWoodTexture('#7c4a26');
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78 });
    const roofTex = makeRoofTexture(3, 2);
    const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, color: 0x1e3a5f, roughness: 0.78 });
    const windowMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.22,
      roughness: 0.35,
    });
    windowMat.userData.mutable = true;
    this.shopWindowMats.push(windowMat);
    addContactShadowDecal(g, { centerX: 0, centerZ: 0, halfWidth: 3.7, halfDepth: 2.1 });

    // Badan toko pancing
    this.addBox(7.2, 3.3, 4.0, 0, 1.65, 0, wallMat, g, true, true);
    this.addBox(7.32, 0.45, 4.12, 0, 0.22, 0, blueTrimMat, g, false, true);
    this.addBox(7.5, 0.24, 4.4, 0, 3.36, 0.1, blueTrimMat, g, false, true);
    const roof = this.addBox(7.9, 0.28, 4.9, 0, 3.72, 0.1, roofMat, g, true, true);
    roof.rotation.x = 0.12;
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });
    const snowCap = new THREE.Mesh(new THREE.BoxGeometry(7.96, 0.1, 4.96), snowCapMat);
    snowCap.position.set(cx, 3.92, cz + 0.1);
    snowCap.rotation.x = 0.12;
    this.roofSnowCaps.add(snowCap);

    // Kanopi garis biru-putih
    const canopyBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.65 });
    const canopyWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.68 });
    for (let i = 0; i < 7; i++) {
      const strip = this.addBox(
        0.96,
        0.08,
        1.45,
        -2.9 + i * 0.96,
        2.58,
        2.62,
        i % 2 === 0 ? canopyBlue : canopyWhite,
        g,
        false,
        true
      );
      strip.rotation.x = 0.22;
    }

    // Pintu kayu & jendela toko
    this.addBox(1.25, 2.25, 0.12, 1.65, 1.15, 2.02, woodMat, g, false, true);
    this.addBox(2.4, 1.35, 0.12, -1.15, 1.55, 2.02, windowMat, g, false, false);

    // Pajangan 4 joran pancing di rak kayu depan toko
    this.addBox(1.9, 0.55, 0.45, -1.4, 0.28, 2.52, woodMat, g, false, true);
    const rodMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });
    const rodTipMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.45 });
    for (let i = 0; i < 4; i++) {
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.03, 2.05, 6),
        i === 3 ? rodTipMat : rodMat
      );
      rod.position.set(-2.05 + i * 0.42, 1.25, 2.48);
      rod.rotation.z = -0.14;
      g.add(rod);
    }

    // Ember umpan & peti kayu depan kanan
    const bucketMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.58 });
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.44, 10), bucketMat);
    bucket.position.set(0.35, 0.22, 2.58);
    g.add(bucket);
    this.addBox(0.75, 0.52, 0.55, 2.85, 0.26, 2.52, woodMat, g, false, true);

    // Plang Toko Pancing & Tas
    const signTex = makeCanvasTexture(512, 128, (ctx, w, h) => {
      ctx.fillStyle = '#0c4a6e';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🎣 TOKO PANCING & TAS RT 04', w / 2, 58);
      ctx.fillStyle = '#bae6fd';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('Joran Pemula · Joran Pro · Upgrade Tas', w / 2, 100);
    });
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 });
    this.addBox(5.4, 0.96, 0.16, 0, 3.1, 2.15, signMat, g, false, false);

    this.scene.add(g);
    this.colliders.push({
      minX: cx - 3.7,
      maxX: cx + 3.7,
      minZ: cz - 2.1,
      maxZ: cz + 2.95,
      floor: 1,
    });

    const trigger = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 2.6, 2.4),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    trigger.position.set(cx, 1.3, cz + 3.6);
    tagInteractable(trigger, {
      id: 'market_fishing_shop',
      kind: 'market_fishing_shop',
      label: '🎣 Toko Pancing & Tas RT 04 (Joran & Upgrade Tas)',
    });
    this.scene.add(trigger);
    this.interactables.push(trigger);
  }

  /** 2 ruko kategori di sisi utara (sebelah Toko Pancing): Toko Furnitur & Mebel + Toko Elektronik RT 04. */
  private buildNorthCategoryRukos(): void {
    const specs = [
      {
        cx: 5.2,
        wall: 0xfef3c7,
        trim: 0x9a3412,
        roof: 0x7c2d12,
        awningA: 0xc2410c,
        awningB: 0xfef3c7,
        winGlow: 0xf59e0b,
        signBg: '#431407',
        signBorder: '#fb923c',
        signTitle: '🛋️ TOKO FURNITUR & MEBEL',
        signSub: 'Kasur · Meja · Lemari (Harga Pasar)',
        id: 'market_furniture_shop',
        kind: 'market_furniture_shop' as const,
        label: '🛋️ Belanja di Toko Furnitur & Mebel',
      },
      {
        cx: 15.6,
        wall: 0xe2e8f0,
        trim: 0x0f766e,
        roof: 0x1e293b,
        awningA: 0x0891b2,
        awningB: 0xf0f9ff,
        winGlow: 0x38bdf8,
        signBg: '#0f172a',
        signBorder: '#22d3ee',
        signTitle: '❄️ TOKO ELEKTRONIK RT 04',
        signSub: 'Kipas · AC · WiFi · CCTV · Lift',
        id: 'market_electronics_shop',
        kind: 'market_electronics_shop' as const,
        label: '❄️ Belanja di Toko Elektronik RT 04',
      },
    ] as const;

    const wallTex = makeWallTexture();
    const woodMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture('#8a5a36'), roughness: 0.78 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });

    for (const spec of specs) {
      const g = new THREE.Group();
      const cz = 0.8;
      g.position.set(spec.cx, 0, cz);

      const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, color: spec.wall, roughness: 0.82 });
      const trimMat = new THREE.MeshStandardMaterial({ color: spec.trim, roughness: 0.68 });
      const roofMat = new THREE.MeshStandardMaterial({ map: makeRoofTexture(3, 2), color: spec.roof, roughness: 0.78 });
      const windowMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: spec.winGlow,
        emissiveIntensity: 0.24,
        roughness: 0.32,
      });
      windowMat.userData.mutable = true;
      this.shopWindowMats.push(windowMat);
      addContactShadowDecal(g, { centerX: 0, centerZ: 0, halfWidth: 3.7, halfDepth: 2.1 });

      this.addBox(7.2, 3.3, 4.0, 0, 1.65, 0, wallMat, g, true, true);
      this.addBox(7.32, 0.45, 4.12, 0, 0.22, 0, trimMat, g, false, true);
      this.addBox(7.5, 0.24, 4.4, 0, 3.36, 0.1, trimMat, g, false, true);
      const roof = this.addBox(7.9, 0.28, 4.9, 0, 3.72, 0.1, roofMat, g, true, true);
      roof.rotation.x = 0.12;

      const cap = new THREE.Mesh(new THREE.BoxGeometry(7.95, 0.1, 4.96), snowCapMat);
      cap.position.set(spec.cx, 3.92, cz + 0.1);
      cap.rotation.x = 0.12;
      this.roofSnowCaps.add(cap);

      // Pintu & etalase kaca
      this.addBox(1.25, 2.2, 0.12, -2.0, 1.1, 2.02, woodMat, g, false, true);
      this.addBox(3.5, 1.38, 0.1, 1.1, 1.65, 2.02, windowMat, g, false, false);
      this.addBox(3.66, 0.12, 0.28, 1.1, 0.94, 2.08, woodMat, g, false, true);

      // Kanopi belang ringan
      const awA = new THREE.MeshStandardMaterial({ color: spec.awningA, roughness: 0.65 });
      const awB = new THREE.MeshStandardMaterial({ color: spec.awningB, roughness: 0.72 });
      for (let i = 0; i < 6; i++) {
        const stripe = this.addBox(1.16, 0.1, 1.45, -2.9 + i * 1.16, 2.66, 2.62, i % 2 === 0 ? awA : awB, g, false, true);
        stripe.rotation.x = 0.24;
      }

      // Plang nama ruko
      const signTex = makeCanvasTexture(512, 128, (ctx, w, h) => {
        ctx.fillStyle = spec.signBg;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = spec.signBorder;
        ctx.lineWidth = 8;
        ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 32px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(spec.signTitle, w / 2, 56);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 21px sans-serif';
        ctx.fillText(spec.signSub, w / 2, 98);
      });
      const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.48 });
      this.addBox(5.6, 0.95, 0.16, 0, 3.22, 2.28, signMat, g, false, false);

      this.scene.add(g);
      this.colliders.push({
        minX: spec.cx - 3.85,
        maxX: spec.cx + 3.85,
        minZ: cz - 2.2,
        maxZ: cz + 2.65,
        floor: 1,
      });

      const trigger = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 2.6, 2.2),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      trigger.position.set(spec.cx, 1.3, cz + 3.1);
      tagInteractable(trigger, {
        id: spec.id,
        kind: spec.kind,
        label: spec.label,
      });
      this.scene.add(trigger);
      this.interactables.push(trigger);
    }
  }

  private buildAcrossStreetRukos(): void {
    // 3 ruko kategori interaktif di seberang jalan (Z = 21.4): Sanitasi, Cat/Dekor/Material, & Pet Shop RT 04
    const rukoSpecs = [
      {
        x: -11.5,
        wall: 0xe0f2fe,
        awning: 0x0d9488,
        roof: 0x115e59,
        title: '🚿 TOKO SANITASI',
        sub: 'Kloset · Shower · Wastafel',
        id: 'market_sanitation_shop',
        kind: 'market_sanitation_shop' as const,
        label: '🚿 Belanja di Toko Sanitasi & K. Mandi',
      },
      {
        x: 0.0,
        wall: 0xffedd5,
        awning: 0xd97706,
        roof: 0x9a3412,
        title: '🎨 TOKO CAT & MATERIAL',
        sub: 'Dekor · Tanaman · Renovasi · Tema',
        id: 'market_decor_material_shop',
        kind: 'market_decor_material_shop' as const,
        label: '🎨 Belanja di Toko Cat, Dekor & Material',
      },
      {
        x: 11.5,
        wall: 0xffe4e6,
        awning: 0xe11d48,
        roof: 0x881337,
        title: '🐾 PET SHOP RT 04',
        sub: 'Adopsi Kucing · Anjing · Burung',
        id: 'market_pet_shop',
        kind: 'market_pet_shop' as const,
        label: '🐾 Kunjungi Pet Shop RT 04',
      },
    ] as const;

    const shutterMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });
    const rukoWallTex = makeWallTexture();

    for (const spec of rukoSpecs) {
      const g = new THREE.Group();
      g.position.set(spec.x, 0, 21.4);
      const wallMat = new THREE.MeshStandardMaterial({
        map: rukoWallTex,
        color: spec.wall,
        roughness: 0.84,
      });
      const roofMat = new THREE.MeshStandardMaterial({
        map: makeRoofTexture(3, 2),
        color: spec.roof,
        roughness: 0.8,
      });
      const awningMat = new THREE.MeshStandardMaterial({ color: spec.awning, roughness: 0.68 });
      const rukoWinMat = new THREE.MeshStandardMaterial({
        color: 0xfef9c3,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.22,
        roughness: 0.34,
      });
      rukoWinMat.userData.mutable = true;
      this.shopWindowMats.push(rukoWinMat);
      addContactShadowDecal(g, { centerX: 0, centerZ: 0, halfWidth: 4.2, halfDepth: 2.7 });

      this.addBox(8.2, 4.4, 5.2, 0, 2.2, 0, wallMat, g, false, true);
      this.addBox(4.4, 2.5, 0.14, 0, 1.25, -2.62, shutterMat, g, false, true);
      // Etalase jendela hangat kiri-kanan pintu ruko seberang
      this.addBox(1.3, 1.2, 0.1, -2.95, 1.6, -2.62, rukoWinMat, g, false, false);
      this.addBox(1.3, 1.2, 0.1, 2.95, 1.6, -2.62, rukoWinMat, g, false, false);
      const awning = this.addBox(7.4, 0.14, 1.25, 0, 2.75, -3.1, awningMat, g, false, true);
      awning.rotation.x = -0.2;
      this.addBox(8.8, 0.36, 5.8, 0, 4.55, 0, roofMat, g, false, true);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(8.86, 0.1, 5.86), snowCapMat);
      cap.position.set(spec.x, 4.78, 21.4);
      this.roofSnowCaps.add(cap);

      const signTex = makeCanvasTexture(448, 112, (ctx, w, h) => {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 6;
        ctx.strokeRect(5, 5, w - 10, h - 10);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 30px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(spec.title, w / 2, 48);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(spec.sub, w / 2, 86);
      });
      const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.52 });
      this.addBox(5.6, 0.9, 0.16, 0, 3.48, -2.68, signMat, g, false, false);

      this.scene.add(g);
      this.colliders.push({
        minX: spec.x - 4.2,
        maxX: spec.x + 4.2,
        minZ: 18.2,
        maxZ: 24.2,
        floor: 1,
      });

      const trigger = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 2.6, 2.2),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      trigger.position.set(spec.x, 1.3, 17.4);
      tagInteractable(trigger, {
        id: spec.id,
        kind: spec.kind,
        label: spec.label,
      });
      this.scene.add(trigger);
      this.interactables.push(trigger);
    }
  }

  private buildStreetLamps(): void {
    // 6 tiang PJU tinggi di kedua sisi jalan raya + 3 PointLight persisten tanpa shadow (0 shader recompile)
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.3 });
    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff7d6,
      emissive: 0xffd27a,
      emissiveIntensity: 0.08,
      roughness: 0.2,
    });
    this.lampBulbMat.userData.mutable = true;

    this.lampGlowDiscMat = new THREE.MeshBasicMaterial({
      color: 0xffe4a3,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.lampGlowDiscMat.userData.mutable = true;
    const glowDiscGeo = new THREE.CircleGeometry(3.4, 20);

    const lampPlacements: readonly [number, number, number][] = [
      [-12.5, 7.65, 1],
      [-0.4, 7.65, 1],
      [12.0, 7.65, 1],
      [-12.5, 14.85, -1],
      [-0.4, 14.85, -1],
      [12.0, 14.85, -1],
    ];

    for (const [lx, lz, armDirZ] of lampPlacements) {
      const lg = new THREE.Group();
      lg.position.set(lx, 0, lz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.115, 4.4, 8), poleMat);
      pole.position.y = 2.2;
      lg.add(pole);
      this.addBox(0.32, 0.26, 0.32, 0, 0.13, 0, poleMat, lg, false, true);
      this.addBox(0.09, 0.09, 1.05, 0, 4.35, armDirZ * 0.45, poleMat, lg, false, false);
      this.addBox(0.28, 0.11, 0.46, 0, 4.28, armDirZ * 0.9, poleMat, lg, false, false);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.38), this.lampBulbMat);
      bulb.position.set(0, 4.2, armDirZ * 0.9);
      lg.add(bulb);

      const disc = new THREE.Mesh(glowDiscGeo, this.lampGlowDiscMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(0, 0.08, armDirZ * 0.9);
      lg.add(disc);

      this.scene.add(lg);
      this.colliders.push({
        minX: lx - 0.22,
        maxX: lx + 0.22,
        minZ: lz - 0.22,
        maxZ: lz + 0.22,
        floor: 1,
      });
    }

    const lightCoords: readonly [number, number, number, number][] = [
      [-14.0, 4.5, 9.2, 38],
      [0.0, 4.5, 10.5, 38],
      [14.0, 4.5, 9.2, 38],
    ];
    for (const [x, y, z, dist] of lightCoords) {
      const pl = new THREE.PointLight(0xffd28a, 0, dist, 1.25);
      pl.position.set(x, y, z);
      pl.castShadow = false;
      this.scene.add(pl);
      this.nightPointLights.push(pl);
    }
  }

  private buildRoadsideTrees(): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
    for (let i = 0; i < LEAF_NORMAL_COLORS.length; i++) {
      const m = new THREE.MeshStandardMaterial({ color: LEAF_NORMAL_COLORS[i], roughness: 0.85 });
      m.userData.mutable = true;
      this.treeLeafMats.push(m);
    }
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 2.2, 7);
    const canopyGeo = new THREE.IcosahedronGeometry(1.15, 1);

    const treeCoords: readonly [number, number][] = [
      [-20.8, 2.2],
      [0.0, 1.4],
      [20.8, 2.2],
      [-19.5, 19.2],
      [19.5, 19.2],
    ];
    for (let i = 0; i < treeCoords.length; i++) {
      const [tx, tz] = treeCoords[i];
      const tg = new THREE.Group();
      tg.position.set(tx, 0, tz);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.1;
      tg.add(trunk);
      const canopy = new THREE.Mesh(canopyGeo, this.treeLeafMats[i % this.treeLeafMats.length]);
      canopy.position.y = 2.65;
      canopy.scale.set(1.08, 0.92, 1.08);
      tg.add(canopy);
      this.scene.add(tg);
      this.colliders.push({
        minX: tx - 0.35,
        maxX: tx + 0.35,
        minZ: tz - 0.35,
        maxZ: tz + 0.35,
        floor: 1,
      });
    }
  }

  private buildPortalsAndBarriers(): void {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.52 });

    // Gapura portal pulang di ujung kiri (X = -21.6) → kembali ke KosKita
    const westGate = new THREE.Group();
    westGate.position.set(-21.6, 0, 0);
    this.addBox(0.24, 3.6, 0.24, 0, 1.8, 4.4, postMat, westGate, false, false);
    this.addBox(0.24, 3.6, 0.24, 0, 1.8, 7.8, postMat, westGate, false, false);
    this.addBox(0.24, 3.6, 0.24, 0, 1.8, 14.7, postMat, westGate, false, false);
    this.addBox(0.22, 0.26, 10.6, 0, 3.55, 9.55, stripeMat, westGate, false, false);

    const backSignTex = makeCanvasTexture(384, 128, (ctx, w, h) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('← PULANG KE KOSKITA', w / 2, 58);
      ctx.fillStyle = '#bae6fd';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('Jalan Raya Kos RT 04', w / 2, 98);
    });
    const backSignMat = new THREE.MeshStandardMaterial({ map: backSignTex, roughness: 0.52 });
    this.addBox(0.14, 0.78, 2.35, 0.16, 2.75, 6.1, backSignMat, westGate, false, false);
    this.scene.add(westGate);

    const backTrigger = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 2.4, 3.8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    backTrigger.position.set(-20.5, 1.2, 6.1);
    tagInteractable(backTrigger, {
      id: 'zone_portal_kos_from_market',
      kind: 'zone_portal_kos',
      label: '← Pulang ke KosKita',
    });
    this.scene.add(backTrigger);
    this.interactables.push(backTrigger);

    // Palang batas visual di ujung kanan Pasar (X = +22.4)
    const eastGate = new THREE.Group();
    eastGate.position.set(22.4, 0, 0);
    const warnMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.58 });
    this.addBox(0.2, 1.05, 0.2, 0, 0.52, 4.6, postMat, eastGate, false, false);
    this.addBox(0.2, 1.05, 0.2, 0, 0.52, 7.8, postMat, eastGate, false, false);
    this.addBox(0.12, 0.14, 3.2, 0, 0.82, 6.2, warnMat, eastGate, false, false);
    this.addBox(0.2, 1.05, 0.2, 0, 0.52, 14.7, postMat, eastGate, false, false);
    this.addBox(0.2, 1.05, 0.2, 0, 0.52, 17.6, postMat, eastGate, false, false);
    this.addBox(0.12, 0.14, 2.9, 0, 0.82, 16.15, warnMat, eastGate, false, false);
    this.scene.add(eastGate);
  }

  /** Untaian lampu bohlam kampung + umbul-umbul warna-warni melintang di atas jalan Pasar RT 04. */
  private buildFestiveStringLightsAndPennants(): void {
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    this.stringBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff7d6,
      emissive: 0xffc857,
      emissiveIntensity: 0.15,
      roughness: 0.25,
    });
    this.stringBulbMat.userData.mutable = true;

    const bulbGeo = new THREE.SphereGeometry(0.08, 6, 5);
    const pennantGeo = new THREE.ConeGeometry(0.16, 0.34, 3);
    const pennantColors = [0xef4444, 0xf59e0b, 0x22c55e, 0x3b82f6, 0xec4899];
    const pennantMats = pennantColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 }));

    const spanXs = [-12.5, -0.4, 12.0];
    for (let s = 0; s < spanXs.length; s++) {
      const sx = spanXs[s];
      // Kabel tipis melintang dari PJU utara (Z=7.65) ke PJU selatan (Z=14.85)
      this.addBox(0.03, 0.03, 7.2, sx, 4.28, 11.25, cableMat, this.scene, false, false);
      for (let i = 0; i < 7; i++) {
        const t = (i + 1) / 8;
        const z = 7.65 + t * 7.2;
        const sag = Math.sin(t * Math.PI) * 0.42;
        const y = 4.26 - sag;
        const bulb = new THREE.Mesh(bulbGeo, this.stringBulbMat);
        bulb.position.set(sx, y - 0.07, z);
        this.scene.add(bulb);

        const flag = new THREE.Mesh(pennantGeo, pennantMats[(i + s) % pennantMats.length]);
        flag.position.set(sx, y - 0.24, z + 0.18);
        flag.rotation.z = Math.PI;
        this.scene.add(flag);
        this.pennantMeshes.push(flag);
      }
    }
  }

  /** 4 decal genangan air di jalan & trotoar Pasar yang muncul saat hujan. */
  private buildRainPuddles(): void {
    const puddleTex = makePuddleTexture();
    this.puddleMat = new THREE.MeshStandardMaterial({
      map: puddleTex,
      color: 0x93c5fd,
      roughness: 0.08,
      metalness: 0.35,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.puddleMat.userData.mutable = true;
    const geo = new THREE.PlaneGeometry(2.6, 1.5);
    const spots: readonly [number, number, number][] = [
      [-10.5, 9.6, 0.18],
      [3.8, 12.8, -0.14],
      [-2.8, 6.2, 0.08],
      [12.2, 9.4, -0.22],
    ];
    for (const [px, pz, rot] of spots) {
      const m = new THREE.Mesh(geo, this.puddleMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = rot;
      m.position.set(px, 0.036, pz);
      this.puddleGroup.add(m);
    }
    this.puddleGroup.visible = false;
    this.scene.add(this.puddleGroup);
  }

  /** 2 kendaraan siluet ringan melintas periodik di jalan raya Pasar (nol alokasi di update, 0 .glb). */
  private buildPassingVehicles(): void {
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.25, metalness: 0.15 });
    const specs: readonly { x: number; z: number; dir: 1 | -1; speed: number; color: number }[] = [
      { x: -18, z: 12.85, dir: 1, speed: 5.2, color: 0x0ea5e9 },
      { x: 20, z: 9.65, dir: -1, speed: 4.4, color: 0xf59e0b },
    ];
    for (const sp of specs) {
      const vg = new THREE.Group();
      vg.position.set(sp.x, 0, sp.z);
      const bodyMat = new THREE.MeshStandardMaterial({ color: sp.color, roughness: 0.55, metalness: 0.12 });
      this.addBox(3.4, 0.72, 1.52, 0, 0.62, 0, bodyMat, vg, false, true);
      this.addBox(1.8, 0.58, 1.38, -0.15 * sp.dir, 1.24, 0, bodyMat, vg, false, true);
      this.addBox(1.86, 0.42, 1.4, -0.15 * sp.dir, 1.24, 0, glassMat, vg, false, false);
      for (const wx of [-1.05, 1.05]) {
        for (const wz of [-0.74, 0.74]) {
          this.addBox(0.54, 0.54, 0.18, wx, 0.27, wz, wheelMat, vg, false, false);
        }
      }
      this.scene.add(vg);
      this.trafficVehicles.push({ group: vg, dir: sp.dir, speed: sp.speed });
    }
  }

  /** Sinkronisasi environment map IBL dari renderer utama bila diaktifkan. */
  public setEnvironment(env: THREE.Texture | null, intensity = 0.65): void {
    this.scene.environment = env;
    if ('environmentIntensity' in this.scene) {
      (this.scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = env ? intensity : 0;
    }
  }

  /** Sesuaikan kualitas shadow map Pasar mengikuti preset grafis ('hemat' | 'standar' | 'tinggi'). */
  public applyGraphicsPreset(preset: GraphicsPresetId): void {
    const cast = preset !== 'hemat';
    this.sunLight.castShadow = cast;
    const size = preset === 'tinggi' ? 1024 : 512;
    if (this.sunLight.shadow.mapSize.x !== size) {
      this.sunLight.shadow.mapSize.set(size, size);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  private buildWeatherParticles(): void {
    this.rainPosArr = new Float32Array(RAIN_PARTICLE_COUNT * 3);
    for (let i = 0; i < RAIN_PARTICLE_COUNT; i++) {
      this.rainPosArr[i * 3] = (Math.random() - 0.5) * 44;
      this.rainPosArr[i * 3 + 1] = Math.random() * 14 + 0.5;
      this.rainPosArr[i * 3 + 2] = Math.random() * 24 - 2;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPosArr, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xcbe8ff,
      size: 0.14,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    this.snowPosArr = new Float32Array(SNOW_PARTICLE_COUNT * 3);
    for (let i = 0; i < SNOW_PARTICLE_COUNT; i++) {
      this.snowPosArr[i * 3] = (Math.random() - 0.5) * 44;
      this.snowPosArr[i * 3 + 1] = Math.random() * 14 + 0.5;
      this.snowPosArr[i * 3 + 2] = Math.random() * 24 - 2;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPosArr, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.22,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.visible = false;
    this.scene.add(this.snowPoints);
  }

  public syncLighting(timeOfDay: number, weather: LeftLotWeather = 'sunny'): void {
    const quantized = Math.round(timeOfDay * 6) / 6;
    if (quantized === this.lastSyncedHour && weather === this.lastSyncedWeather) return;
    this.lastSyncedHour = quantized;
    this.lastSyncedWeather = weather;
    this.activeWeather = weather;

    const isRain = weather === 'rain';
    const isSnow = weather === 'snow';
    const isNight = timeOfDay < 5.5 || timeOfDay >= 19.0;
    const isDusk = !isNight && (timeOfDay < 7.0 || timeOfDay >= 16.5);

    if (isNight) {
      this.skyColor.setHex(isSnow ? 0x263858 : isRain ? 0x1d2b45 : 0x1f3054);
      this.fogColor.setHex(isSnow ? 0x33486c : isRain ? 0x253552 : 0x293d64);
      this.sunColor.setHex(0xbcd6ff);
      this.hemiSky.setHex(0x88b2ea);
      this.hemiGround.setHex(0x4a5568);
      this.sunLight.intensity = isRain ? 0.72 : 0.85;
      this.hemiLight.intensity = isRain ? 1.05 : 1.18;
    } else if (isDusk) {
      this.skyColor.setHex(isRain ? 0x76869c : isSnow ? 0xb4c6dc : 0xf4a97a);
      this.fogColor.setHex(isRain ? 0x8998ad : isSnow ? 0xc8d8ea : 0xf6c29f);
      this.sunColor.setHex(isRain ? 0xdde6f2 : 0xffcb94);
      this.hemiSky.setHex(isRain ? 0xa3b3c6 : 0xffd1a8);
      this.hemiGround.setHex(0x5b6470);
      this.sunLight.intensity = isRain ? 0.82 : 1.08;
      this.hemiLight.intensity = 0.92;
    } else {
      this.skyColor.setHex(isRain ? 0x8ea4bc : isSnow ? 0xc8ddf2 : 0x9bd3f7);
      this.fogColor.setHex(isRain ? 0xa1b5ca : isSnow ? 0xdbe9f6 : 0xbce0f7);
      this.sunColor.setHex(isRain ? 0xe5eef8 : 0xfff4dd);
      this.hemiSky.setHex(isRain ? 0xb8cade : 0xa3daff);
      this.hemiGround.setHex(0x5f6b76);
      this.sunLight.intensity = isRain ? 0.92 : isSnow ? 1.15 : 1.42;
      this.hemiLight.intensity = isRain ? 0.98 : 0.95;
    }

    (this.scene.background as THREE.Color).copy(this.skyColor);
    this.fog.color.copy(this.fogColor);
    this.sunLight.color.copy(this.sunColor);
    this.hemiLight.color.copy(this.hemiSky);
    this.hemiLight.groundColor.copy(this.hemiGround);

    // Lampu PJU, etalase ruko, & untaian bohlam menyala hangat saat senja, malam, & hujan
    const lampIntensity = isNight ? 5.2 : isDusk ? (isRain ? 3.5 : 2.0) : isRain ? 2.8 : 0;
    for (let i = 0; i < this.nightPointLights.length; i++) {
      this.nightPointLights[i].intensity = lampIntensity;
    }
    this.lampBulbMat.emissiveIntensity = isNight ? 2.35 : isDusk ? 1.45 : isRain ? 1.3 : 0.08;
    this.lampGlowDiscMat.opacity = isNight ? 0.24 : isDusk ? 0.14 : isRain ? 0.12 : 0;
    this.stringBulbMat.emissiveIntensity = isNight ? 2.1 : isDusk || isRain ? 1.35 : 0.15;
    const winEmissive = isNight ? 1.25 : isDusk || isRain ? 0.78 : 0.22;
    for (let i = 0; i < this.shopWindowMats.length; i++) {
      this.shopWindowMats[i].emissiveIntensity = winEmissive;
    }

    // Respons material & genangan air terhadap cuaca hujan & salju
    this.asphaltMat.roughness = isRain ? 0.32 : isSnow ? 0.78 : 0.88;
    this.asphaltMat.color.setHex(isSnow ? 0x8b9eb2 : isRain ? 0x334155 : 0x475569);
    this.sidewalkMat.roughness = isRain ? 0.42 : 0.86;
    this.sidewalkMat.color.setHex(isSnow ? 0xe2e8f0 : isRain ? 0xb8b5ae : 0xd6d3cd);
    this.grassMat.color.setHex(isSnow ? 0xdde8f0 : isRain ? 0x6ea854 : 0x86c465);
    this.puddleGroup.visible = isRain;
    this.puddleMat.opacity = isRain ? 0.55 : 0;

    this.roofSnowCaps.visible = isSnow;
    for (let i = 0; i < this.treeLeafMats.length; i++) {
      this.treeLeafMats[i].color.setHex(isSnow ? LEAF_SNOW_COLORS[i] : LEAF_NORMAL_COLORS[i]);
    }
    this.rainPoints.visible = isRain;
    this.snowPoints.visible = isSnow;
  }

  public update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const safeDt = dt < 0.2 ? dt : 0.016;
    this.animPhase += safeDt;

    // Umbul-umbul berkibar pelan tertiup angin (nol alokasi)
    for (let i = 0; i < this.pennantMeshes.length; i++) {
      this.pennantMeshes[i].rotation.x = Math.sin(this.animPhase * 2.4 + i * 0.7) * 0.18;
    }

    // Kendaraan siluet melintas periodik di jalan raya Pasar
    for (let i = 0; i < this.trafficVehicles.length; i++) {
      const v = this.trafficVehicles[i];
      v.group.position.x += v.dir * v.speed * safeDt;
      if (v.dir === 1 && v.group.position.x > 32) v.group.position.x = -32;
      else if (v.dir === -1 && v.group.position.x < -32) v.group.position.x = 32;
    }

    if (this.activeWeather === 'rain' && this.rainPoints.visible) {
      const fall = safeDt * 15.5;
      const windX = safeDt * 1.45;
      for (let i = 0; i < RAIN_PARTICLE_COUNT; i++) {
        const idx = i * 3;
        let x = this.rainPosArr[idx] - windX;
        if (x < -22) x += 44;
        let y = this.rainPosArr[idx + 1] - fall;
        if (y < 0.1) y = 14.5;
        this.rainPosArr[idx] = x;
        this.rainPosArr[idx + 1] = y;
      }
      (this.rainPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    } else if (this.activeWeather === 'snow' && this.snowPoints.visible) {
      const fall = safeDt * 2.1;
      for (let i = 0; i < SNOW_PARTICLE_COUNT; i++) {
        const idx = i * 3;
        let x = this.snowPosArr[idx] + Math.sin(this.animPhase * 1.4 + i * 0.7) * 0.42 * safeDt;
        if (x < -22) x += 44;
        else if (x > 22) x -= 44;
        let y = this.snowPosArr[idx + 1] - fall;
        if (y < 0.1) y = 14.5;
        this.snowPosArr[idx] = x;
        this.snowPosArr[idx + 1] = y;
      }
      (this.snowPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  /** Pre-allocated banner penanda "🏷️ DISKON 15%" untuk 7 ruko Pasar RT 04 (1 tekstur bersama, nol alokasi di sync/update). */
  private buildPromoBanners(): void {
    const tex = makeCanvasTexture(280, 96, (ctx, w, h) => {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🏷️ PROMO HARI INI', w / 2, 38);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText('DISKON 15%!', w / 2, 80);
    });
    const geo = new THREE.BoxGeometry(2.6, 0.78, 0.08);
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    const placements: readonly { category: MarketPromoCategoryId; x: number; y: number; z: number; rotY: number }[] = [
      { category: 'seed', x: -15.6, y: 4.35, z: -2.6, rotY: 0 },
      { category: 'fishing', x: -5.2, y: 4.35, z: -2.6, rotY: 0 },
      { category: 'furniture', x: 5.2, y: 4.35, z: -2.6, rotY: 0 },
      { category: 'electronics', x: 15.6, y: 4.35, z: -2.6, rotY: 0 },
      { category: 'sanitation', x: -11.5, y: 4.35, z: 16.5, rotY: Math.PI },
      { category: 'decor_material', x: 0.0, y: 4.35, z: 16.5, rotY: Math.PI },
      { category: 'pet', x: 11.5, y: 4.35, z: 16.5, rotY: Math.PI },
    ];
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(p.x, p.y, p.z);
      mesh.rotation.y = p.rotY;
      mesh.visible = false;
      this.scene.add(mesh);
      this.promoBanners.push({ category: p.category, mesh });
    }
  }

  /** Tampilkan banner DISKON 15% hanya pada ruko Pasar yang sedang promo hari ini (nol alokasi). */
  public syncDailyPromo(day: number): void {
    const safeDay = Number.isFinite(day) && day >= 1 ? Math.floor(day) : 1;
    if (safeDay === this.lastPromoDay) return;
    this.lastPromoDay = safeDay;
    const promoCategory = getDailyMarketPromo(safeDay).category;
    for (let i = 0; i < this.promoBanners.length; i++) {
      const b = this.promoBanners[i];
      b.mesh.visible = b.category === promoCategory;
    }
  }

  public dispose(): void {
    disposeObject3D(this.scene);
    this.colliders.length = 0;
    this.interactables.length = 0;
    this.nightPointLights.length = 0;
    this.treeLeafMats.length = 0;
    this.shopWindowMats.length = 0;
    this.pennantMeshes.length = 0;
    this.trafficVehicles.length = 0;
    this.promoBanners.length = 0;
  }
}
