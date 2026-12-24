// Mini-Scene 3D "Pasar Kampung RT 04" (transisi dari portal ujung kanan jalan raya KosKita).
// Dirancang menyerupai suasana jalan raya depan KosKita: jalan aspal dua lajur, zebra cross,
// trotoar kiri-kanan, lampu PJU malam hangat, Kios Bibit & Tani, Toko Pancing & Tas, serta ruko seberang.
// Lazy-initialized & terpisah dari scene utama agar hemat RAM/VRAM HP dan nol alokasi di update().

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { LeftLotWeather, ZoneWalkBounds } from './leftLotScene';
import { makeCanvasTexture, tagInteractable } from '../kosUtils';
import {
  makeAsphaltBumpTexture,
  makeAsphaltRoughnessTexture,
  makeAsphaltTexture,
  makeGrassTexture,
  makePuddleTexture,
  makeRoofTexture,
  makeWallTexture,
  makeWarmFloorTexture,
  makeWoodTexture,
} from '../stylized';
import type { VehicleFactoryHost } from '../vehicleFactory';
import { MarketTraffic } from './marketTraffic';
import { buildMarketVillagers, type MarketVillagers } from './marketVillagers';
import { buildGangGate, makeGangGravelMaterial } from './gangGate';
import { makeGateSignTexture } from './gateSignBoard';
import {
  addMarketSignboard,
  makeMarketPromoTexture,
  PROMO_BANNER_HEIGHT,
  PROMO_BANNER_WIDTH,
  type MarketSignMount,
  type MarketSignSpec,
} from './marketSignboard';
import {
  buildGangAlleyBackTrees,
  buildGangAlleyDressing,
  MARKET_ALLEY_DRESSING,
  type GangAlleyDressingHost,
} from '../gangAlleyDressing';
import { addContactShadowDecal } from '../buildingContactShadows';
import { disposeObject3D } from '../disposeObject';
import type { GraphicsPresetId } from '../../game/core/graphicsPreset';
import type { MarketShopId } from '../../types';
import { getMarketShopStatus, MARKET_SHOP_INFO } from '../../game/sideZone/marketHours';
import { getDailyMarketPromo, type MarketPromoCategoryId } from '../../game/sideZone/marketRules';
import { applyMarketTreeSeason, attachMarketTreeSnowCaps, createMarketTreeLeafMats } from './marketTreeFoliage';
import { makeMarketClosedSignTexture } from './marketClosedSign';

const RAIN_PARTICLE_COUNT = 220;
const SNOW_PARTICLE_COUNT = 150;

/** Jalan aspal Pasar RT 04 (x = -28..28, celah antar kanstin z = 8,0..14,5). */
const MARKET_ROAD_LENGTH = 56;
const MARKET_ROAD_DEPTH = 8.6;
/**
 * Ukuran dunia satu ulangan tekstur aspal jalan raya depan KosKita: tile highway_road.glb
 * 14,75 m × 7 m dengan repeat 4×2 → 3,69 m × 3,5 m per ulangan.
 */
const KOS_ROAD_TILE_WIDTH_M = 14.75 / 4;
const KOS_ROAD_TILE_DEPTH_M = 7 / 2;

/**
 * Titik pohon Pasar RT 04: [x, z, skala]. Selain ujung barat/timur jalan, pohon juga
 * ditanam di celah ruko kedua sisi supaya celah antar toko tidak gersang:
 * Toko Pancing ↔ Furnitur (x = 0), Furnitur ↔ Elektronik (x = 10.4),
 * Sanitasi ↔ Cat & Dekor (x = -5.75), & Cat & Dekor ↔ Pet Shop (x = 5.75).
 */
const MARKET_TREE_SPOTS: readonly [number, number, number][] = [
  [-20.8, 2.2, 1.0],
  [0.0, 1.5, 1.05],
  [10.4, 1.5, 1.05],
  [20.8, 2.2, 1.0],
  [-19.5, 19.2, 1.0],
  [-5.75, 20.3, 1.05],
  [5.75, 20.3, 1.05],
  [19.5, 19.2, 1.0],
];

/** Tajuk samping pohon pasar: [offset X, Y, Z, skala] relatif terhadap skala pohon. */
const MARKET_TREE_SIDE_PUFFS: readonly [number, number, number, number][] = [
  [0.58, 2.3, 0.26, 0.68],
  [-0.56, 2.26, -0.24, 0.66],
];

export class MarketZone {
  public readonly scene = new THREE.Scene();
  public readonly colliders: AABB[] = [];
  public readonly interactables: THREE.Object3D[] = [];
  public readonly walkBounds: ZoneWalkBounds = {
    minX: -22.2,
    maxX: 22.0,
    // minZ diturunkan sampai ujung gang di belakang toko supaya gang bisa ditelusuri.
    minZ: -5.0,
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
  private sidewalkSouthMat!: THREE.MeshStandardMaterial;
  private grassMat!: THREE.MeshStandardMaterial;
  private lampBulbMat!: THREE.MeshStandardMaterial;
  private lampGlowDiscMat!: THREE.MeshBasicMaterial;
  private readonly nightPointLights: THREE.PointLight[] = [];
  private readonly roofSnowCaps = new THREE.Group();
  private readonly treeLeafMats: THREE.MeshStandardMaterial[] = [];
  /** Tutup salju tajuk pohon pasar (tampil hanya saat musim salju). */
  private readonly treeSnowCaps: THREE.Mesh[] = [];
  private readonly shopWindowMats: THREE.MeshStandardMaterial[] = [];
  private readonly shopSignMats: THREE.MeshStandardMaterial[] = [];
  private readonly pennantMeshes: THREE.Mesh[] = [];
  private readonly traffic: MarketTraffic;
  private readonly isMobileGpu =
    (typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches)) ||
    (typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
  private vehicleHost: VehicleFactoryHost | null = null;
  private readonly promoBanners: { category: MarketPromoCategoryId; group: THREE.Group }[] = [];
  private readonly marketNotices: { shop: MarketShopId; mesh: THREE.Mesh }[] = [];
  private lastPromoDay = -1;
  private lastMarketOpenMinute = -1;
  private stringBulbMat!: THREE.MeshStandardMaterial;
  private puddleMat!: THREE.MeshStandardMaterial;
  private readonly puddleGroup = new THREE.Group();
  private animPhase = 0;
  private readonly villagers: MarketVillagers;

  private rainPoints!: THREE.Points;
  private rainPosArr!: Float32Array;
  private snowPoints!: THREE.Points;
  private snowPosArr!: Float32Array;
  private activeWeather: LeftLotWeather = 'sunny';
  /** Opsi "Efek cuaca" (OPT-40): false = hujan/salju tidak digambar. */
  private weatherFxEnabled = true;
  private lastSyncedHour = -999;
  private lastSyncedWeather: LeftLotWeather | null = null;
  private lastSyncedDay = -1;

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
    this.buildGangAlley();
    this.buildTreeSnowCaps();
    this.buildRainPuddles();
    this.traffic = new MarketTraffic({
      scene: this.scene,
      colliders: this.colliders,
      vehicleHost: this.getVehicleHost(),
    });
    this.buildWeatherParticles();

    // Warga pasar (pedagang + pembeli) supaya pasar tidak terasa sepi.
    this.villagers = buildMarketVillagers({
      scene: this.scene,
      interactables: this.interactables,
      colliders: this.colliders,
    });
    this.villagers.load();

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

  /**
   * Lantai atas ringan untuk ruko pasar: badan lebih ramping, lis pemisah, tiga jendela,
   * dan talang atap. Dipakai bersama semua kios supaya bentuk toko tidak kotak polos.
   */
  private addShopUpperFloor(
    g: THREE.Group,
    w: number,
    d: number,
    wallMat: THREE.Material,
    trimMat: THREE.Material,
    winMat: THREE.Material,
    baseH = 3.3
  ): void {
    const upperW = w - 0.5;
    const upperD = d - 0.4;
    this.addBox(upperW, 1.95, upperD, 0, baseH + 0.98, 0.05, wallMat, g, false, true);
    this.addBox(w - 0.25, 0.14, d - 0.15, 0, baseH + 0.02, 0.05, trimMat, g, false, true);
    for (let i = -1; i <= 1; i++) {
      const wx = i * upperW * 0.3;
      this.addBox(1.05, 0.9, 0.08, wx, baseH + 1.05, upperD / 2 + 0.05, winMat, g, false, false);
      this.addBox(1.19, 0.09, 0.16, wx, baseH + 0.56, upperD / 2 + 0.06, trimMat, g, false, true);
    }
    this.addBox(upperW + 0.25, 0.2, upperD + 0.25, 0, baseH + 2.06, 0.05, trimMat, g, false, true);
  }

  /**
   * Pasang plang nama ruko berbingkai di fasad toko memakai resep bersama
   * `marketSignboard` (judul muat, ikon vektor, bingkai 3D), lalu simpan
   * materialnya untuk efek menyala lembut saat senja/malam.
   */
  private addShopSign(g: THREE.Group, spec: MarketSignSpec, mount: MarketSignMount): void {
    const mat = addMarketSignboard(
      (w, h, d, x, y, z, m, parent, castShadow, receiveShadow) =>
        this.addBox(w, h, d, x, y, z, m, parent, castShadow, receiveShadow),
      g,
      spec,
      mount
    );
    this.shopSignMats.push(mat);
  }

  /**
   * Papan gantung "TUTUP — BUKA 07.00 – 17.00" di pintu ruko. Papan hanya tampil
   * saat tokonya tutup, menggantikan penjual yang sudah pulang ke rumah.
   */
  private addShopClosedNotice(g: THREE.Group, shop: MarketShopId, x: number, y: number, z: number): void {
    const tex = makeMarketClosedSignTexture(shop);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.58,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0,
    });
    mat.userData.mutable = true;
    this.shopSignMats.push(mat);
    const board = this.addBox(1.18, 0.52, 0.06, x, y, z, mat, g, false, false);
    board.visible = false;
    tagInteractable(board, {
      id: `market_shop_notice_${shop}`,
      kind: 'market_shop_notice',
      label: `${MARKET_SHOP_INFO[shop].name} — Cek Jam Buka`,
      marketShop: shop,
    });
    this.marketNotices.push({ shop, mesh: board });
    this.interactables.push(board);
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

    // Jalan aspal Pasar RT 04 — resep material & skala teksturnya disamakan dengan tile aspal
    // jalan raya depan KosKita (highway_road.glb): repeat 4×2 tiap 14,75 m × 7 m, tanpa garis
    // tepi/jalur ban bawaan (withEdgeLines = false), bump 0,24.
    // Tanpa polygonOffset negatif pada aspal agar marka & zebra cross tidak tertutup saat kamera menunduk.
    const roadRepX = MARKET_ROAD_LENGTH / KOS_ROAD_TILE_WIDTH_M;
    const roadRepY = MARKET_ROAD_DEPTH / KOS_ROAD_TILE_DEPTH_M;
    this.asphaltMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeAsphaltTexture(roadRepX, roadRepY, false),
      bumpMap: makeAsphaltBumpTexture(roadRepX, roadRepY),
      bumpScale: 0.24,
      roughnessMap: makeAsphaltRoughnessTexture(roadRepX, roadRepY),
      roughness: 0.92,
      metalness: 0.03,
    });
    this.asphaltMat.userData.mutable = true;
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(MARKET_ROAD_LENGTH, MARKET_ROAD_DEPTH),
      this.asphaltMat
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.014, 11.25);
    road.receiveShadow = true;
    this.scene.add(road);

    // Marka jalan: garis putus-putus tengah + zebra cross (bahan & ketinggian sama dengan depan kos).
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.85 });
    stripeMat.polygonOffset = true;
    stripeMat.polygonOffsetFactor = -2;
    stripeMat.polygonOffsetUnits = -2;
    const centerStripeGeo = new THREE.PlaneGeometry(2.2, 0.2);
    for (let x = -24.75; x <= 24.75; x += 4.5) {
      if (Math.abs(x) < 3.5) continue; // kosongkan area zebra cross
      const stripe = new THREE.Mesh(centerStripeGeo, stripeMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(x, 0.032, 11.25);
      stripe.receiveShadow = true;
      this.scene.add(stripe);
    }
    const zebraBarGeo = new THREE.PlaneGeometry(2.8, 0.46);
    for (let i = 0; i < 6; i++) {
      const zbar = new THREE.Mesh(zebraBarGeo, stripeMat);
      zbar.rotation.x = -Math.PI / 2;
      zbar.position.set(0, 0.034, 8.75 + i * 1.0);
      zbar.receiveShadow = true;
      this.scene.add(zbar);
    }

    // Trotoar utara (depan Kios Bibit & Toko Pancing) dan trotoar selatan (depan ruko seberang)
    // memakai ubin beton hangat yang sama dengan trotoar depan & seberang KosKita
    this.sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      map: makeWarmFloorTexture('#e3c7ae', '#d9bb9f', '#bfa287', 44, 1),
    });
    this.sidewalkMat.userData.mutable = true;
    this.sidewalkSouthMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      map: makeWarmFloorTexture('#e3c7ae', '#d9bb9f', '#bfa287', 44, 2),
    });
    this.sidewalkSouthMat.userData.mutable = true;
    this.addBox(56, 0.12, 4.1, 0, 0.06, 5.95, this.sidewalkMat, this.scene, false, true);
    this.addBox(56, 0.12, 3.6, 0, 0.06, 16.3, this.sidewalkSouthMat, this.scene, false, true);

    // Kanstin hitam-putih di kedua tepi jalan (sama seperti jalan depan KosKita)
    this.buildKanstinCurbs();

    // Area lapak semen hangat di bawah deretan 4 kios utara
    const patioMat = new THREE.MeshStandardMaterial({ color: 0xc8beb0, roughness: 0.9 });
    this.addBox(44, 0.06, 6.2, 0, 0.01, 0.9, patioMat, this.scene, false, true);
  }

  /**
   * Kanstin hitam-putih di tepi trotoar utara (z = 8,0) & selatan (z = 14,5).
   * Ukuran kotak (0,95 × 0,18 × 0,24 m), tinggi, jarak 0,96 m, & warna sama dengan kanstin
   * jalan raya depan KosKita — diinstansiasi jadi 2 draw call.
   */
  private buildKanstinCurbs(): void {
    const curbBlack = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.8 });
    const curbWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });
    const curbGeo = new THREE.BoxGeometry(0.95, 0.18, 0.24);
    const curbZs = [8.0, 14.5] as const;
    let blackCount = 0;
    let whiteCount = 0;
    for (let i = -28; i <= 28; i++) {
      if (i % 2 === 0) blackCount += curbZs.length;
      else whiteCount += curbZs.length;
    }
    const curbBlackInst = new THREE.InstancedMesh(curbGeo, curbBlack, blackCount);
    curbBlackInst.name = 'market-curb-black-instanced';
    curbBlackInst.castShadow = true;
    curbBlackInst.receiveShadow = true;
    curbBlackInst.userData.noOcclusion = true;
    const curbWhiteInst = new THREE.InstancedMesh(curbGeo, curbWhite, whiteCount);
    curbWhiteInst.name = 'market-curb-white-instanced';
    curbWhiteInst.castShadow = true;
    curbWhiteInst.receiveShadow = true;
    curbWhiteInst.userData.noOcclusion = true;
    const dummy = new THREE.Object3D();
    let bIdx = 0;
    let wIdx = 0;
    for (let i = -28; i <= 28; i++) {
      const isBlack = i % 2 === 0;
      const target = isBlack ? curbBlackInst : curbWhiteInst;
      for (const cz of curbZs) {
        dummy.position.set(i * 0.96, 0.09, cz);
        dummy.updateMatrix();
        target.setMatrixAt(isBlack ? bIdx++ : wIdx++, dummy.matrix);
      }
    }
    curbBlackInst.instanceMatrix.needsUpdate = true;
    curbWhiteInst.instanceMatrix.needsUpdate = true;
    this.scene.add(curbBlackInst, curbWhiteInst);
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

    // Badan kios + lantai atas ringan (biar ruko tidak kotak polos)
    this.addBox(7.2, 3.3, 4.0, 0, 1.65, 0, wallMat, g, true, true);
    this.addShopUpperFloor(g, 7.2, 4.0, wallMat, trimMat, windowMat);
    // List hijau bawah & lisplang atas (lisplang dibuat rata dinding supaya tidak menutupi plang)
    this.addBox(7.32, 0.45, 4.12, 0, 0.22, 0, trimMat, g, false, true);
    this.addBox(7.5, 0.24, 4.1, 0, 3.36, 0.0, trimMat, g, false, true);
    // Atap miring + salju opsional
    const roof = this.addBox(7.9, 0.28, 4.9, 0, 5.5, 0.1, roofMat, g, true, true);
    roof.rotation.x = 0.12;
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });
    const snowCap = new THREE.Mesh(new THREE.BoxGeometry(7.96, 0.1, 4.96), snowCapMat);
    snowCap.position.set(cx, 5.7, cz + 0.1);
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
    this.addShopClosedNotice(g, 'seed', -1.65, 1.48, 2.13);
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
    this.buildSeedShopDisplay(g);

    // Plang Kios Bibit & Tani
    this.addShopSign(
      g,
      {
        title: 'KIOS BIBIT & TANI RT 04',
        subtitle: 'Bibit Sayur · Pupuk Subur',
        icon: 'seed',
        bgTop: '#166534',
        bgBottom: '#0b3d22',
        accent: '#fde047',
        ink: '#f8fafc',
        frameColor: 0x14532d,
      },
      { y: 3.32, wallZ: 2.0, facing: 1 }
    );

    this.scene.add(g);
    this.colliders.push({
      minX: cx - 3.7,
      maxX: cx + 3.7,
      minZ: cz - 2.1,
      maxZ: cz + 2.95,
      floor: 1,
    });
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
    this.addShopUpperFloor(g, 7.2, 4.0, wallMat, blueTrimMat, windowMat);
    this.addBox(7.32, 0.45, 4.12, 0, 0.22, 0, blueTrimMat, g, false, true);
    this.addBox(7.5, 0.24, 4.1, 0, 3.36, 0.0, blueTrimMat, g, false, true);
    const roof = this.addBox(7.9, 0.28, 4.9, 0, 5.5, 0.1, roofMat, g, true, true);
    roof.rotation.x = 0.12;
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });
    const snowCap = new THREE.Mesh(new THREE.BoxGeometry(7.96, 0.1, 4.96), snowCapMat);
    snowCap.position.set(cx, 5.7, cz + 0.1);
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
    this.addShopClosedNotice(g, 'fishing', 1.65, 1.48, 2.13);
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
    this.buildFishingShopDisplay(g);

    // Plang Toko Pancing & Tas
    this.addShopSign(
      g,
      {
        title: 'TOKO PANCING & TAS RT 04',
        subtitle: 'Joran Pemula · Joran Pro · Upgrade Tas',
        icon: 'fishing',
        bgTop: '#075985',
        bgBottom: '#0c2f4a',
        accent: '#7dd3fc',
        ink: '#f8fafc',
        frameColor: 0x0369a1,
      },
      { y: 3.32, wallZ: 2.0, facing: 1 }
    );

    this.scene.add(g);
    this.colliders.push({
      minX: cx - 3.7,
      maxX: cx + 3.7,
      minZ: cz - 2.1,
      maxZ: cz + 2.95,
      floor: 1,
    });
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
        sign: {
          title: 'TOKO FURNITUR & MEBEL',
          subtitle: 'Kasur · Meja · Lemari (Harga Pasar)',
          icon: 'furniture',
          bgTop: '#7c2d12',
          bgBottom: '#3b1206',
          accent: '#fdba74',
          ink: '#fff7ed',
          frameColor: 0x9a3412,
        } satisfies MarketSignSpec,
        id: 'market_furniture_shop',
        shop: 'furniture',
      },
      {
        cx: 15.6,
        wall: 0xe2e8f0,
        trim: 0x0f766e,
        roof: 0x1e293b,
        awningA: 0x0891b2,
        awningB: 0xf0f9ff,
        winGlow: 0x38bdf8,
        sign: {
          title: 'TOKO ELEKTRONIK RT 04',
          subtitle: 'Kipas · AC · WiFi · CCTV · Lift',
          icon: 'electronics',
          bgTop: '#1e293b',
          bgBottom: '#0b1220',
          accent: '#22d3ee',
          ink: '#f8fafc',
          frameColor: 0x0f766e,
        } satisfies MarketSignSpec,
        id: 'market_electronics_shop',
        shop: 'electronics',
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
      this.addShopUpperFloor(g, 7.2, 4.0, wallMat, trimMat, windowMat);
      this.addBox(7.32, 0.45, 4.12, 0, 0.22, 0, trimMat, g, false, true);
      this.addBox(7.5, 0.24, 4.1, 0, 3.36, 0.0, trimMat, g, false, true);
      const roof = this.addBox(7.9, 0.28, 4.9, 0, 5.5, 0.1, roofMat, g, true, true);
      roof.rotation.x = 0.12;

      const cap = new THREE.Mesh(new THREE.BoxGeometry(7.95, 0.1, 4.96), snowCapMat);
      cap.position.set(spec.cx, 5.7, cz + 0.1);
      cap.rotation.x = 0.12;
      this.roofSnowCaps.add(cap);

      // Pintu & etalase kaca
      this.addBox(1.25, 2.2, 0.12, -2.0, 1.1, 2.02, woodMat, g, false, true);
      this.addShopClosedNotice(g, spec.shop, -2.0, 1.45, 2.13);
      this.addBox(3.5, 1.38, 0.1, 1.1, 1.65, 2.02, windowMat, g, false, false);
      this.addBox(3.66, 0.12, 0.28, 1.1, 0.94, 2.08, woodMat, g, false, true);

      // Kanopi belang ringan
      const awA = new THREE.MeshStandardMaterial({ color: spec.awningA, roughness: 0.65 });
      const awB = new THREE.MeshStandardMaterial({ color: spec.awningB, roughness: 0.72 });
      for (let i = 0; i < 6; i++) {
        const stripe = this.addBox(1.16, 0.1, 1.45, -2.9 + i * 1.16, 2.58, 2.62, i % 2 === 0 ? awA : awB, g, false, true);
        stripe.rotation.x = 0.22;
      }

      // Plang nama ruko
      this.addShopSign(g, spec.sign, { y: 3.32, wallZ: 2.0, facing: 1 });
      if (spec.id === 'market_furniture_shop') this.buildFurnitureDisplay(g);
      else if (spec.id === 'market_electronics_shop') this.buildElectronicsDisplay(g);

      this.scene.add(g);
      this.colliders.push({
        minX: spec.cx - 3.85,
        maxX: spec.cx + 3.85,
        minZ: cz - 2.2,
        maxZ: cz + 2.65,
        floor: 1,
      });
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
        sign: {
          title: 'TOKO SANITASI RT 04',
          subtitle: 'Kloset · Shower · Wastafel · K. Mandi',
          icon: 'sanitation',
          bgTop: '#0f766e',
          bgBottom: '#134e4a',
          accent: '#5eead4',
          ink: '#f0fdfa',
          frameColor: 0x0d9488,
        } satisfies MarketSignSpec,
        id: 'market_sanitation_shop',
        shop: 'sanitation',
      },
      {
        x: 0.0,
        wall: 0xffedd5,
        awning: 0xd97706,
        roof: 0x9a3412,
        sign: {
          title: 'TOKO CAT, DEKOR & MATERIAL',
          subtitle: 'Dekor · Tanaman · Renovasi · Tema',
          icon: 'decor',
          bgTop: '#b45309',
          bgBottom: '#78350f',
          accent: '#fde68a',
          ink: '#fffbeb',
          frameColor: 0xb45309,
        } satisfies MarketSignSpec,
        id: 'market_decor_material_shop',
        shop: 'decor_material',
      },
      {
        x: 11.5,
        wall: 0xffe4e6,
        awning: 0xe11d48,
        roof: 0x881337,
        sign: {
          title: 'PET SHOP RT 04',
          subtitle: 'Adopsi Kucing · Anjing · Burung',
          icon: 'pet',
          bgTop: '#9f1239',
          bgBottom: '#4c0519',
          accent: '#fda4af',
          ink: '#fff1f2',
          frameColor: 0xbe123c,
        } satisfies MarketSignSpec,
        id: 'market_pet_shop',
        shop: 'pet',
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
      this.addShopUpperFloor(g, 8.2, 5.2, wallMat, awningMat, rukoWinMat, 4.4);
      this.addBox(4.4, 2.5, 0.14, 0, 1.25, -2.62, shutterMat, g, false, true);
      this.addShopClosedNotice(g, spec.shop, 0, 1.48, -2.72);
      // Etalase jendela hangat kiri-kanan pintu ruko seberang
      this.addBox(1.3, 1.2, 0.1, -2.95, 1.6, -2.62, rukoWinMat, g, false, false);
      this.addBox(1.3, 1.2, 0.1, 2.95, 1.6, -2.62, rukoWinMat, g, false, false);
      const awning = this.addBox(7.4, 0.14, 1.25, 0, 2.75, -3.1, awningMat, g, false, true);
      awning.rotation.x = -0.2;
      this.addBox(8.8, 0.36, 5.8, 0, 6.58, 0, roofMat, g, false, true);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(8.86, 0.1, 5.86), snowCapMat);
      cap.position.set(spec.x, 6.8, 21.4);
      this.roofSnowCaps.add(cap);

      this.addShopSign(g, spec.sign, { y: 3.48, wallZ: -2.6, facing: -1 });
      if (spec.id === 'market_sanitation_shop') this.buildSanitationDisplay(g);
      else if (spec.id === 'market_decor_material_shop') this.buildDecorMaterialDisplay(g);
      else if (spec.id === 'market_pet_shop') this.buildPetShopDisplay(g);

      this.scene.add(g);
      this.colliders.push({
        minX: spec.x - 4.2,
        maxX: spec.x + 4.2,
        minZ: 18.2,
        maxZ: 24.2,
        floor: 1,
      });
    }
  }

  /** Display khas Kios Bibit & Tani: karung pupuk & nampan polybag bibit. */
  private buildSeedShopDisplay(g: THREE.Group): void {
    const sackMat = new THREE.MeshStandardMaterial({ color: 0xf5f0e1, roughness: 0.9 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72 });
    const sackGeo = new THREE.BoxGeometry(0.48, 0.48, 0.36);
    const sacks: readonly [number, number, number][] = [
      [1.52, 0.24, 2.86],
      [2.0, 0.24, 2.86],
      [1.76, 0.72, 2.86],
    ];
    for (const [sx, sy, sz] of sacks) {
      const sack = new THREE.Mesh(sackGeo, sackMat);
      sack.position.set(sx, sy, sz);
      g.add(sack);
      this.addBox(0.34, 0.14, 0.03, sx, sy + 0.05, sz + 0.185, bandMat, g, false, false);
    }
    // Nampan polybag bibit sayur dekat pot tanaman
    const trayMat = new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.84 });
    this.addBox(0.92, 0.1, 0.34, -2.85, 0.05, 2.85, trayMat, g, false, true);
    const polyMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.86 });
    const sproutMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.72 });
    const polyGeo = new THREE.CylinderGeometry(0.085, 0.07, 0.16, 7);
    const sproutGeo = new THREE.IcosahedronGeometry(0.09, 0);
    for (let i = 0; i < 4; i++) {
      const px = -3.17 + i * 0.21;
      const bag = new THREE.Mesh(polyGeo, polyMat);
      bag.position.set(px, 0.18, 2.85);
      g.add(bag);
      const sprout = new THREE.Mesh(sproutGeo, sproutMat);
      sprout.position.set(px, 0.32, 2.85);
      g.add(sprout);
    }
  }

  /** Display khas Toko Pancing & Tas: pelampung, rompi pelampung, & akuarium ikan. */
  private buildFishingShopDisplay(g: THREE.Group): void {
    // Pelampung merah-putih tergantung di bawah kanopi
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
    this.addBox(4.8, 0.025, 0.025, -0.25, 2.58, 2.12, ropeMat, g, false, false);
    const buoyMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
    const buoyBandMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const buoyGeo = new THREE.SphereGeometry(0.115, 8, 6);
    const buoyBandGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.05, 8);
    const buoyStringGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.12, 5);
    for (const bx of [-2.25, -1.65, -1.05, 1.62]) {
      const line = new THREE.Mesh(buoyStringGeo, ropeMat);
      line.position.set(bx, 2.5, 2.12);
      g.add(line);
      const buoy = new THREE.Mesh(buoyGeo, buoyMat);
      buoy.position.set(bx, 2.38, 2.12);
      g.add(buoy);
      const band = new THREE.Mesh(buoyBandGeo, buoyBandMat);
      band.position.set(bx, 2.38, 2.12);
      g.add(band);
    }
    // Rompi pelampung oranye di dinding kanan pintu
    const vestMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.72 });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
    this.addBox(0.44, 0.56, 0.14, 2.95, 1.55, 2.1, vestMat, g, false, true);
    this.addBox(0.14, 0.12, 0.14, 2.82, 1.86, 2.1, vestMat, g, false, true);
    this.addBox(0.14, 0.12, 0.14, 3.08, 1.86, 2.1, vestMat, g, false, true);
    this.addBox(0.46, 0.055, 0.15, 2.95, 1.42, 2.1, strapMat, g, false, false);
    this.addBox(0.46, 0.055, 0.15, 2.95, 1.68, 2.1, strapMat, g, false, false);
    // Akuarium display ikan di meja kayu depan kiri
    const woodMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture('#7c4a26'), roughness: 0.78 });
    this.addBox(0.9, 0.55, 0.5, -2.9, 0.275, 2.62, woodMat, g, false, true);
    const tankMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.1,
      metalness: 0.05,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    this.addBox(0.8, 0.42, 0.4, -2.9, 0.78, 2.62, tankMat, g, false, false);
    const fishGeo = new THREE.SphereGeometry(0.085, 6, 4);
    const fishOrange = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
    const fishSilver = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45 });
    const fishA = new THREE.Mesh(fishGeo, fishOrange);
    fishA.position.set(-3.06, 0.78, 2.62);
    fishA.scale.set(1.8, 0.9, 0.6);
    g.add(fishA);
    const fishB = new THREE.Mesh(fishGeo, fishSilver);
    fishB.position.set(-2.74, 0.72, 2.62);
    fishB.scale.set(1.7, 0.85, 0.6);
    g.add(fishB);
  }

  /** Display khas Toko Furnitur & Mebel: kasur, lemari, meja, & kursi. */
  private buildFurnitureDisplay(g: THREE.Group): void {
    const woodMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture('#8a5a36'), roughness: 0.78 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.8 });
    const mattressMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.82 });
    const pillowMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 });
    const throwMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.8 });
    // Kasur display di depan etalase
    this.addBox(1.85, 0.26, 0.62, 1.45, 0.19, 2.46, darkWoodMat, g, false, true);
    this.addBox(1.75, 0.2, 0.56, 1.45, 0.42, 2.46, mattressMat, g, false, true);
    this.addBox(0.42, 0.12, 0.36, 0.78, 0.58, 2.46, pillowMat, g, false, true);
    this.addBox(0.85, 0.035, 0.57, 1.86, 0.54, 2.46, throwMat, g, false, true);
    // Lemari pakaian di sisi kanan
    this.addBox(0.88, 1.5, 0.5, 3.05, 0.75, 2.42, woodMat, g, false, true);
    this.addBox(0.4, 1.34, 0.05, 2.83, 0.77, 2.68, woodMat, g, false, true);
    this.addBox(0.4, 1.34, 0.05, 3.27, 0.77, 2.68, woodMat, g, false, true);
    this.addBox(0.03, 0.2, 0.04, 2.99, 0.78, 2.72, darkWoodMat, g, false, false);
    this.addBox(0.03, 0.2, 0.04, 3.11, 0.78, 2.72, darkWoodMat, g, false, false);
    // Meja di sisi kiri pintu
    this.addBox(0.82, 0.07, 0.46, -3.05, 0.72, 2.42, woodMat, g, false, true);
    for (const lx of [-3.39, -2.71]) {
      for (const lz of [2.23, 2.61]) {
        this.addBox(0.06, 0.7, 0.06, lx, 0.35, lz, woodMat, g, false, true);
      }
    }
    // Kursi di antara pintu & etalase
    this.addBox(0.46, 0.08, 0.42, -1.0, 0.46, 2.46, woodMat, g, false, true);
    this.addBox(0.46, 0.52, 0.07, -1.0, 0.78, 2.27, woodMat, g, false, true);
    for (const cx of [-1.18, -0.82]) {
      for (const cz of [2.28, 2.64]) {
        this.addBox(0.05, 0.44, 0.05, cx, 0.22, cz, darkWoodMat, g, false, true);
      }
    }
  }

  /** Display khas Toko Elektronik: AC outdoor, TV, & kipas angin. */
  private buildElectronicsDisplay(g: THREE.Group): void {
    const casingMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.15 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    // AC outdoor unit di kiri pintu
    this.addBox(0.92, 0.64, 0.36, -3.0, 0.42, 2.38, casingMat, g, false, true);
    this.addBox(0.1, 0.1, 0.4, -3.3, 0.05, 2.38, darkMat, g, false, false);
    this.addBox(0.1, 0.1, 0.4, -2.7, 0.05, 2.38, darkMat, g, false, false);
    const grille = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 14), darkMat);
    grille.rotation.x = Math.PI / 2;
    grille.position.set(-3.0, 0.42, 2.57);
    g.add(grille);
    this.addBox(0.5, 0.05, 0.02, -3.0, 0.66, 2.57, screenMat, g, false, false);
    // TV + meja display di depan etalase
    this.addBox(1.5, 0.4, 0.44, 1.35, 0.2, 2.42, darkMat, g, false, true);
    this.addBox(1.3, 0.76, 0.08, 1.35, 0.86, 2.42, darkMat, g, false, true);
    this.addBox(1.18, 0.64, 0.02, 1.35, 0.87, 2.47, screenMat, g, false, false);
    // Kipas angin berdiri di sisi kanan
    const fanBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.05, 12), darkMat);
    fanBase.position.set(3.1, 0.03, 2.42);
    g.add(fanBase);
    const fanPole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.95, 8), casingMat);
    fanPole.position.set(3.1, 0.5, 2.42);
    g.add(fanPole);
    const fanBlades = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 12), darkMat);
    fanBlades.rotation.x = Math.PI / 2;
    fanBlades.position.set(3.1, 1.12, 2.42);
    g.add(fanBlades);
    const fanCage = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 6, 16), casingMat);
    fanCage.position.set(3.1, 1.12, 2.47);
    g.add(fanCage);
    const fanHub = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), casingMat);
    fanHub.position.set(3.1, 1.12, 2.46);
    g.add(fanHub);
  }

  /** Display khas Toko Sanitasi: kloset, wastafel + cermin, & shower. */
  private buildSanitationDisplay(g: THREE.Group): void {
    const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.65 });
    const mirrorFrameMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55, metalness: 0.35 });
    const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xbfe3ff, roughness: 0.08, metalness: 0.6 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      roughness: 0.1,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    // Kloset duduk di depan jendela kiri
    this.addBox(0.5, 0.52, 0.18, -2.95, 0.67, -3.05, porcelainMat, g, false, true);
    this.addBox(0.54, 0.06, 0.22, -2.95, 0.96, -3.05, porcelainMat, g, false, true);
    const flush = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10), chromeMat);
    flush.position.set(-2.95, 1.0, -3.05);
    g.add(flush);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.42, 12), porcelainMat);
    bowl.position.set(-2.95, 0.21, -3.15);
    g.add(bowl);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 12), porcelainMat);
    seat.position.set(-2.95, 0.45, -3.15);
    g.add(seat);
    // Wastafel + cermin di tengah
    this.addBox(0.22, 0.66, 0.22, 0, 0.33, -3.05, porcelainMat, g, false, true);
    this.addBox(0.72, 0.16, 0.48, 0, 0.72, -3.05, porcelainMat, g, false, true);
    const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 8), chromeMat);
    faucet.position.set(0, 0.9, -2.88);
    g.add(faucet);
    this.addBox(0.04, 0.04, 0.14, 0, 0.97, -2.95, chromeMat, g, false, false);
    this.addBox(0.66, 0.82, 0.05, 0, 1.78, -2.72, mirrorFrameMat, g, false, false);
    this.addBox(0.56, 0.72, 0.02, 0, 1.78, -2.75, mirrorMat, g, false, false);
    // Shower + sekat kaca di kanan
    this.addBox(0.86, 0.08, 0.72, 3.0, 0.04, -3.05, porcelainMat, g, false, true);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 8), chromeMat);
    pipe.position.set(3.28, 0.95, -3.18);
    g.add(pipe);
    this.addBox(0.22, 0.04, 0.04, 3.18, 1.9, -3.18, chromeMat, g, false, false);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.06, 0.07, 10), chromeMat);
    head.position.set(3.06, 1.86, -3.18);
    g.add(head);
    this.addBox(0.04, 1.7, 0.62, 2.55, 0.93, -3.0, glassMat, g, false, false);
  }

  /** Display khas Toko Cat & Material: kaleng cat & papan contoh warna (swatch). */
  private buildDecorMaterialDisplay(g: THREE.Group): void {
    const canColors = [0xef4444, 0x3b82f6, 0xf59e0b] as const;
    const lidMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5, metalness: 0.4 });
    const canGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.3, 12);
    const lidGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.025, 12);
    for (let i = 0; i < 3; i++) {
      const canMat = new THREE.MeshStandardMaterial({ color: canColors[i], roughness: 0.45 });
      const can = new THREE.Mesh(canGeo, canMat);
      can.position.set(-3.12 + i * 0.37, 0.15, -3.0);
      g.add(can);
      const lid = new THREE.Mesh(lidGeo, lidMat);
      lid.position.set(-3.12 + i * 0.37, 0.31, -3.0);
      g.add(lid);
    }
    // Satu kaleng ditumpuk di atas
    const topCan = new THREE.Mesh(canGeo, new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.45 }));
    topCan.position.set(-2.93, 0.45, -3.0);
    g.add(topCan);
    const topLid = new THREE.Mesh(lidGeo, lidMat);
    topLid.position.set(-2.93, 0.61, -3.0);
    g.add(topLid);
    // Papan contoh warna (swatch) + kaki kayu
    const frameMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture('#7c4a26'), roughness: 0.8 });
    this.addBox(1.16, 1.56, 0.06, 2.8, 0.82, -2.86, frameMat, g, false, true);
    this.addBox(1.2, 0.08, 0.26, 2.8, 0.04, -2.9, frameMat, g, false, true);
    const swatchColors = [
      0xef4444, 0xf59e0b, 0xfde047, 0x22c55e, 0x14b8a6, 0x3b82f6, 0x8b5cf6, 0xec4899, 0xf8fafc, 0x94a3b8, 0x78350f,
      0x0f172a,
    ] as const;
    for (let i = 0; i < swatchColors.length; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const chipMat = new THREE.MeshStandardMaterial({ color: swatchColors[i], roughness: 0.55 });
      this.addBox(0.25, 0.25, 0.02, 2.47 + col * 0.33, 0.3 + row * 0.33, -2.9, chipMat, g, false, false);
    }
  }

  /** Display khas Pet Shop: kandang, papan paw, mangkuk makan, & karung pakan. */
  private buildPetShopDisplay(g: THREE.Group): void {
    const cageMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.35 });
    const trayMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75 });
    const cushionMat = new THREE.MeshStandardMaterial({ color: 0xfca5a5, roughness: 0.88 });
    this.addBox(0.92, 0.09, 0.66, -2.95, 0.045, -3.05, trayMat, g, false, true);
    this.addBox(0.92, 0.06, 0.66, -2.95, 0.82, -3.05, trayMat, g, false, true);
    this.addBox(0.5, 0.06, 0.36, -2.95, 0.12, -3.05, cushionMat, g, false, true);
    for (const cx of [-3.38, -2.52]) {
      this.addBox(0.05, 0.78, 0.05, cx, 0.42, -3.36, cageMat, g, false, false);
      this.addBox(0.05, 0.78, 0.05, cx, 0.42, -2.74, cageMat, g, false, false);
      for (const cz of [-3.2, -2.9]) {
        this.addBox(0.022, 0.72, 0.022, cx, 0.42, cz, cageMat, g, false, false);
      }
    }
    for (let i = 0; i < 5; i++) {
      this.addBox(0.022, 0.72, 0.022, -3.28 + i * 0.165, 0.42, -3.36, cageMat, g, false, false);
    }
    // Papan paw print
    const pawTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.66, w * 0.23, h * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();
      for (const [tx, ty] of [
        [0.26, 0.42],
        [0.42, 0.25],
        [0.6, 0.25],
        [0.76, 0.42],
      ] as const) {
        ctx.beginPath();
        ctx.ellipse(w * tx, h * ty, w * 0.1, h * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const pawMat = new THREE.MeshStandardMaterial({ map: pawTex, roughness: 0.62 });
    const boardMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture('#7c4a26'), roughness: 0.8 });
    this.addBox(0.92, 1.0, 0.06, 2.95, 0.78, -2.88, boardMat, g, false, true);
    this.addBox(0.78, 0.86, 0.02, 2.95, 0.78, -2.915, pawMat, g, false, false);
    this.addBox(1.0, 0.08, 0.28, 2.95, 0.04, -2.92, boardMat, g, false, true);
    // Mangkuk makan & karung pakan
    const bowlMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5 });
    const foodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.13, 12), bowlMat);
    bowl.position.set(1.9, 0.065, -2.92);
    g.add(bowl);
    const food = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.025, 12), foodMat);
    food.position.set(1.9, 0.13, -2.92);
    g.add(food);
    const bagGreen = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.7 });
    const bagOrange = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.7 });
    const bagLabel = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    this.addBox(0.46, 0.58, 0.26, 0.42, 0.29, -2.82, bagGreen, g, false, true);
    this.addBox(0.46, 0.58, 0.26, 0.95, 0.29, -2.82, bagOrange, g, false, true);
    this.addBox(0.3, 0.14, 0.02, 0.42, 0.38, -2.96, bagLabel, g, false, false);
    this.addBox(0.3, 0.14, 0.02, 0.95, 0.38, -2.96, bagLabel, g, false, false);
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
    this.treeLeafMats.push(...createMarketTreeLeafMats());
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 2.2, 7);
    const canopyGeo = new THREE.IcosahedronGeometry(1.15, 1);

    for (let i = 0; i < MARKET_TREE_SPOTS.length; i++) {
      const [tx, tz, scale] = MARKET_TREE_SPOTS[i];
      const tg = new THREE.Group();
      tg.position.set(tx, 0, tz);
      tg.rotation.y = (tx * 3.1 + tz * 5.7) % 6.28;

      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.1 * scale;
      trunk.scale.setScalar(scale);
      trunk.castShadow = true;
      tg.add(trunk);

      // Tajuk utama + dua tajuk samping: pohon di sela ruko tampak rimbun, bukan lolipop.
      const mainLeaf = this.treeLeafMats[i % this.treeLeafMats.length];
      const sideLeaf = this.treeLeafMats[(i + 1) % this.treeLeafMats.length];
      const canopy = new THREE.Mesh(canopyGeo, mainLeaf);
      canopy.position.y = 2.65 * scale;
      canopy.scale.set(1.08 * scale, 0.92 * scale, 1.08 * scale);
      canopy.castShadow = true;
      tg.add(canopy);
      for (const [ox, oy, oz, s] of MARKET_TREE_SIDE_PUFFS) {
        const puff = new THREE.Mesh(canopyGeo, sideLeaf);
        puff.position.set(ox * scale, oy * scale, oz * scale);
        puff.scale.set(s * scale, s * 0.88 * scale, s * scale);
        puff.castShadow = true;
        tg.add(puff);
      }

      this.scene.add(tg);
      this.colliders.push({
        minX: tx - 0.35 * scale,
        maxX: tx + 0.35 * scale,
        minZ: tz - 0.35 * scale,
        maxZ: tz + 0.35 * scale,
        floor: 1,
      });
    }
  }

  /** Tutup salju di semua tajuk pohon pasar: tampil hanya saat musim salju (sama dengan pohon kos). */
  private buildTreeSnowCaps(): void {
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fd, roughness: 0.94 });
    attachMarketTreeSnowCaps(this.scene, this.treeLeafMats, snowMat, this.treeSnowCaps);
  }

  private buildPortalsAndBarriers(): void {
    // Gapura kayu & portal pulang di ujung kiri (X = -21.6) → kembali ke KosKita.
    // Bentuk, material, atap genteng, papan, & bingkai sama dengan gapura Kebun & Danau.
    // Bentangnya penuh dari tepi trotoar utara sampai tepi trotoar selatan (empat tiang),
    // jadi pemain bisa masuk/keluar lewat sisi kanan maupun kiri gapura.
    const westGate = new THREE.Group();
    westGate.position.set(-21.6, 0, 0);
    const gatePostMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      map: makeWoodTexture('#6b4423', '#452a15'),
    });
    const gateBeamMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      map: makeWoodTexture('#9a6337', '#6f4723'),
    });
    const gateRoofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.84,
      map: makeRoofTexture(3, 2),
    });
    const westPostZs = [4.4, 7.8, 14.7, 17.9] as const;
    for (const postZ of westPostZs) {
      this.addBox(0.22, 3.1, 0.22, 0, 1.55, postZ, gatePostMat, westGate, true, true);
    }
    const westCenterZ = (westPostZs[0] + westPostZs[westPostZs.length - 1]) / 2;
    const westSpan = westPostZs[westPostZs.length - 1] - westPostZs[0];
    this.addBox(0.22, 0.26, westSpan + 0.4, 0, 3.05, westCenterZ, gateBeamMat, westGate, false, true);
    const gateRoofA = this.addBox(0.86, 0.09, westSpan + 0.5, 0.36, 3.3, westCenterZ, gateRoofMat, westGate, false, true);
    gateRoofA.rotation.z = -0.3;
    const gateRoofB = this.addBox(0.86, 0.09, westSpan + 0.5, -0.36, 3.3, westCenterZ, gateRoofMat, westGate, false, true);
    gateRoofB.rotation.z = 0.3;
    this.addBox(0.18, 0.12, westSpan + 0.6, 0, 3.45, westCenterZ, gateRoofMat, westGate, false, true);

    // Papan penunjuk arah panjang di tengah mulut jalan gapura barat + bingkai kayu
    // (resep papan gapura kampung yang sama dengan gapura lain).
    const westSignW = 6.4;
    const westSignH = 0.72;
    const westSignY = 2.35;
    const westSignZ = (westPostZs[1] + westPostZs[2]) / 2;
    const backSignTex = makeGateSignTexture(westSignW, westSignH, {
      title: '← PULANG KE KOSKITA',
      subtitle: 'Jalan Raya Kos RT 04',
    });
    const backSignMat = new THREE.MeshStandardMaterial({ map: backSignTex, roughness: 0.68 });
    this.addBox(0.12, westSignH, westSignW, 0.16, westSignY, westSignZ, backSignMat, westGate, false, false);
    const westFrameW = westSignW + 0.17;
    const westFrameH = westSignH + 0.17;
    const westFrameBar = 0.085;
    const westFrameTopY = westSignY + westFrameH / 2 - westFrameBar / 2;
    const westFrameBottomY = westSignY - westFrameH / 2 + westFrameBar / 2;
    const westFrameLeftZ = westSignZ - westFrameW / 2 + westFrameBar / 2;
    const westFrameRightZ = westSignZ + westFrameW / 2 - westFrameBar / 2;
    const westFrameSideH = westFrameH - westFrameBar * 2;
    this.addBox(0.14, westFrameBar, westFrameW, 0.16, westFrameTopY, westSignZ, gateBeamMat, westGate, false, false);
    this.addBox(0.14, westFrameBar, westFrameW, 0.16, westFrameBottomY, westSignZ, gateBeamMat, westGate, false, false);
    this.addBox(0.14, westFrameSideH, westFrameBar, 0.16, westSignY, westFrameLeftZ, gateBeamMat, westGate, false, false);
    this.addBox(0.14, westFrameSideH, westFrameBar, 0.16, westSignY, westFrameRightZ, gateBeamMat, westGate, false, false);
    this.scene.add(westGate);

    // Empat tiang gapura barat solid supaya pemain tidak bisa menembusnya.
    for (const postZ of westPostZs) {
      this.colliders.push({ minX: -21.74, maxX: -21.46, minZ: postZ - 0.14, maxZ: postZ + 0.14, floor: 1 });
    }

    // Pita tipis tepat di ambang gapura barat selebar penuh mulut gapura (trotoar utara,
    // jalan, & trotoar selatan) supaya bisa pulang lewat sisi kanan maupun kiri.
    const backTrigger = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 2.4, 13.2),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    backTrigger.position.set(-21.75, 1.2, 11.0);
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
    const eastPostMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });
    const warnMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.58 });
    this.addBox(0.2, 1.05, 0.2, 0, 0.52, 4.6, eastPostMat, eastGate, false, false);
    this.addBox(0.2, 1.05, 0.2, 0, 0.52, 7.8, eastPostMat, eastGate, false, false);
    this.addBox(0.12, 0.14, 3.2, 0, 0.82, 6.2, warnMat, eastGate, false, false);
    this.addBox(0.2, 1.05, 0.2, 0, 0.52, 14.7, eastPostMat, eastGate, false, false);
    this.addBox(0.2, 1.05, 0.2, 0, 0.52, 17.6, eastPostMat, eastGate, false, false);
    this.addBox(0.12, 0.14, 2.9, 0, 0.82, 16.15, warnMat, eastGate, false, false);
    this.scene.add(eastGate);

    // Tiang & palang batas ujung timur juga solid (termasuk bila batas jalan diperlebar).
    for (const postZ of [4.6, 7.8, 14.7, 17.6]) {
      this.colliders.push({ minX: 22.26, maxX: 22.54, minZ: postZ - 0.14, maxZ: postZ + 0.14, floor: 1 });
    }
    this.colliders.push({ minX: 22.26, maxX: 22.54, minZ: 4.6, maxZ: 7.8, floor: 1 });
    this.colliders.push({ minX: 22.26, maxX: 22.54, minZ: 14.7, maxZ: 17.6, floor: 1 });
  }

  /**
   * Gang di antara Kios Bibit & Toko Pancing: dibuat sama dengan gang samping kos —
   * jalan kerikil 2,9 m sampai belakang, tepian batu, semak, dua tiang lentera yang ikut
   * nyala/mati lampu PJU, gapura kayu beratap genteng, pagar bambu, & pohon di balik gapura.
   * Gang menembus ke belakang toko supaya terasa seperti gang sungguhan, lalu tembus ke
   * Kebun & Danau bagian atas.
   */
  private buildGangAlley(): void {
    const g = new THREE.Group();
    const cx = -10.4;
    // Jalan kerikil & tiang lentera ikut posisi gang (di antara Kios Bibit & Toko Pancing).
    g.position.set(cx, 0, 0);

    // Jalan kerikil gang (tekstur, lebar, & tinggi permukaan sama dengan gang samping kos).
    // Diteruskan sampai belakang gapura supaya ujung gang tidak berhenti di hamparan rumput.
    const gravelMat = makeGangGravelMaterial();
    this.addBox(2.9, 0.03, 10.9, 0, 0.03, -1.35, gravelMat, g, false, true);

    // Tepian batu, semak, pagar bambu, & semak belakang: builder yang sama dengan gang samping kos.
    const decorHost: GangAlleyDressingHost = {
      scene: this.scene,
      mat: (color, roughness = 0.78, map) => new THREE.MeshStandardMaterial({ color, roughness, map: map ?? null }),
    };
    buildGangAlleyDressing(decorHost, MARKET_ALLEY_DRESSING);
    buildGangAlleyBackTrees(this.scene, cx, this.treeLeafMats);

    // Dua tiang lentera kampung di sisi kiri gang (posisi & bahan sama dengan gang samping kos).
    const lampPostMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      map: makeWoodTexture('#6b4423', '#452a15'),
    });
    const lampCapMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    for (const lz of [2.6, -2.6]) {
      this.addBox(0.11, 2.25, 0.11, -1.32, 1.12, lz, lampPostMat, g, false, false);
      this.addBox(0.24, 0.28, 0.24, -1.32, 2.35, lz, this.lampBulbMat, g, false, false);
      this.addBox(0.34, 0.08, 0.34, -1.32, 2.52, lz, lampCapMat, g, false, false);
      // Tiang lentera solid supaya tidak bisa ditembus saat menyusuri gang.
      this.colliders.push({
        minX: cx - 1.44,
        maxX: cx - 1.2,
        minZ: lz - 0.12,
        maxZ: lz + 0.12,
        floor: 1,
      });
    }
    this.scene.add(g);

    // Titik cahaya hangat gang: menyala bersama lampu PJU saat senja, malam, & hujan.
    const alleyLight = new THREE.PointLight(0xffd28a, 0, 14, 1.8);
    alleyLight.position.set(cx, 2.8, 0.6);
    this.scene.add(alleyLight);
    this.nightPointLights.push(alleyLight);

    // Dinding gang di belakang deretan toko supaya pemain tetap di dalam jalur.
    this.colliders.push({ minX: cx - 3.4, maxX: cx - 1.45, minZ: -5.3, maxZ: -1.2, floor: 1 });
    this.colliders.push({ minX: cx + 1.45, maxX: cx + 3.4, minZ: -5.3, maxZ: -1.2, floor: 1 });

    // Gapura kayu di ujung gang: sama persis dengan gapura gang samping kos.
    buildGangGate(this.scene, {
      x: cx,
      z: -5.5,
      title: '↑ KEBUN & DANAU',
      subtitle: 'Tanam Sayur & Mancing',
      lamps: false,
    });
    // Dua tiang gapura gang solid.
    this.colliders.push({ minX: cx - 1.46, maxX: cx - 1.18, minZ: -5.64, maxZ: -5.36, floor: 1 });
    this.colliders.push({ minX: cx + 1.18, maxX: cx + 1.46, minZ: -5.64, maxZ: -5.36, floor: 1 });

    const trigger = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 2.3, 1.6),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    trigger.position.set(cx, 1.15, -5.1);
    tagInteractable(trigger, {
      id: 'zone_portal_left_top',
      kind: 'zone_portal_left_top',
      label: '↑ Gang Pasar → Kebun & Danau',
    });
    this.scene.add(trigger);
    this.interactables.push(trigger);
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
      // Genangan di trotoar (permukaan atas 0.12) sedikit lebih tinggi dari genangan di aspal
      m.position.set(px, pz < 8.0 ? 0.125 : 0.036, pz);
      this.puddleGroup.add(m);
    }
    this.puddleGroup.visible = false;
    this.scene.add(this.puddleGroup);
  }

  private getVehicleHost(): VehicleFactoryHost {
    if (!this.vehicleHost) {
      this.vehicleHost = {
        isMobileGpu: this.isMobileGpu,
        mat: (color, roughness, map) => new THREE.MeshStandardMaterial({ color, roughness, map: map ?? null }),
        addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
          this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
      };
    }
    return this.vehicleHost;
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

  /** Penjual datang saat tokonya buka, pulang saat tutup; papan "TUTUP" tampil saat tutup. */
  private syncMarketOpenHours(timeOfDay: number): void {
    if (!Number.isFinite(timeOfDay)) return;
    const normalized = ((timeOfDay % 24) + 24) % 24;
    const minute = Math.floor(normalized * 60);
    if (minute === this.lastMarketOpenMinute) return;
    this.lastMarketOpenMinute = minute;
    this.villagers.syncOpenHours(normalized);
    for (let i = 0; i < this.marketNotices.length; i++) {
      const notice = this.marketNotices[i];
      notice.mesh.visible = getMarketShopStatus(notice.shop, normalized) !== 'open';
    }
  }

  public syncLighting(timeOfDay: number, weather: LeftLotWeather = 'sunny', day = 1): void {
    this.syncMarketOpenHours(timeOfDay);
    const quantized = Math.round(timeOfDay * 6) / 6;
    const safeDay = Number.isFinite(day) && day >= 1 ? Math.floor(day) : 1;
    if (quantized === this.lastSyncedHour && weather === this.lastSyncedWeather && safeDay === this.lastSyncedDay) {
      return;
    }
    this.lastSyncedHour = quantized;
    this.lastSyncedWeather = weather;
    this.lastSyncedDay = safeDay;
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
    // Glow genangan cahaya hanya saat lampu benar-benar menyala (senja/malam), bukan siang hujan.
    this.lampGlowDiscMat.opacity = isNight ? 0.24 : isDusk ? 0.14 : 0;
    this.stringBulbMat.emissiveIntensity = isNight ? 2.1 : isDusk || isRain ? 1.35 : 0.15;
    const winEmissive = isNight ? 1.25 : isDusk || isRain ? 0.78 : 0.22;
    for (let i = 0; i < this.shopWindowMats.length; i++) {
      this.shopWindowMats[i].emissiveIntensity = winEmissive;
    }
    // Plang ruko ikut menyala lembut saat senja/malam supaya namanya tetap terbaca.
    const signGlow = isNight ? 0.5 : isDusk || isRain ? 0.24 : 0;
    for (let i = 0; i < this.shopSignMats.length; i++) {
      this.shopSignMats[i].emissiveIntensity = signGlow;
    }

    // Respons material & genangan air terhadap cuaca (aspal jalan pasar + trotoar)
    // Nilai basah/kering mengikuti jalan raya depan kos (aspal digelapkan & dibuat kilap saat hujan).
    this.asphaltMat.roughness = isRain ? 0.2 : isSnow ? 0.86 : 0.92;
    this.asphaltMat.metalness = isRain ? 0.27 : 0.03;
    this.asphaltMat.color.setHex(isSnow ? 0xd9e2ec : isRain ? 0xb2bac9 : 0xffffff);
    this.sidewalkMat.roughness = isRain ? 0.32 : 0.86;
    this.sidewalkMat.color.setHex(isSnow ? 0xeef3f9 : isRain ? 0xd9dee6 : 0xffffff);
    this.sidewalkSouthMat.roughness = isRain ? 0.32 : 0.86;
    this.sidewalkSouthMat.color.setHex(isSnow ? 0xeef3f9 : isRain ? 0xd9dee6 : 0xffffff);
    this.grassMat.color.setHex(isSnow ? 0xdde8f0 : isRain ? 0x6ea854 : 0x86c465);
    this.puddleGroup.visible = isRain;
    this.puddleMat.opacity = isRain ? 0.55 : 0;

    this.roofSnowCaps.visible = isSnow && this.weatherFxEnabled;
    // Dedaunan & tutup salju pohon pasar mengikuti musim yang sama dengan pohon kos.
    applyMarketTreeSeason(this.treeLeafMats, this.treeSnowCaps, safeDay, weather, this.weatherFxEnabled);
    this.rainPoints.visible = isRain && this.weatherFxEnabled;
    this.snowPoints.visible = isSnow && this.weatherFxEnabled;
    this.villagers.setRaining(isRain);
  }

  /** Opsi "Efek cuaca" OFF: sembunyikan hujan & salju pasar (mekanik tetap jalan). */
  public setWeatherFxEnabled(enabled: boolean): void {
    this.weatherFxEnabled = enabled;
    if (!enabled) {
      this.rainPoints.visible = false;
      this.snowPoints.visible = false;
      this.puddleGroup.visible = false;
      this.roofSnowCaps.visible = false;
      for (let i = 0; i < this.treeSnowCaps.length; i++) {
        this.treeSnowCaps[i].visible = false;
      }
    } else {
      this.activeWeather = 'sunny';
    }
    // Paksa syncLighting berikutnya menerapkan ulang tampilan cuaca/musim (partikel, atap, & pohon).
    this.lastSyncedWeather = null;
  }

  public update(dt: number, playerPos?: { readonly x: number; readonly z: number }): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const safeDt = dt < 0.2 ? dt : 0.016;
    this.animPhase += safeDt;

    // Warga & pedagang pasar: animasi jalan/idle + mondar-mandir di trotoar.
    this.villagers.update(safeDt);

    // Umbul-umbul berkibar pelan tertiup angin (nol alokasi)
    for (let i = 0; i < this.pennantMeshes.length; i++) {
      this.pennantMeshes[i].rotation.x = Math.sin(this.animPhase * 2.4 + i * 0.7) * 0.18;
    }

    // Kendaraan pasar mengikuti aturan jalan raya KosKita: rem mendadak + balon omelan,
    // berhenti ramah di zebra cross, antre, klakson saat Juragan nyebrang, & collider solid.
    this.traffic.update(safeDt, playerPos);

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

  /** Jenis kendaraan pasar terdekat saat Juragan menyeberang (untuk klakson & toast zona). */
  public getNearestRoadVehicleKind(x: number, z: number): 'motor' | 'car' | null {
    return this.traffic.getNearestRoadVehicleKind(x, z);
  }

  /** Suara mesin kendaraan pasar yang melintas dekat Juragan (sinkron dengan ambience). */
  public getPassingVehicleSound(px: number, pz: number): { kind: 'motor' | 'car'; proximity: number } | null {
    return this.traffic.getPassingVehicleSound(px, pz);
  }

  /** True bila ada kendaraan pasar yang terlalu dekat untuk menyeberang di (x, z). */
  public isVehicleNearRoadCrossing(x: number, z: number): boolean {
    return this.traffic.isVehicleNearRoadCrossing(x, z);
  }

  /**
   * 7 banner promo gantung (1 tekstur & material bersama) yang menempel di dinding
   * lantai atas ruko masing-masing, menghadap ke jalan (dua sisi), jadi tidak ada
   * lagi yang tersembunyi di belakang toko atau melayang di trotoar.
   */
  private buildPromoBanners(): void {
    const tex = makeMarketPromoTexture();
    const bannerMat = new THREE.MeshBasicMaterial({ map: tex });
    const bracketMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.35 });
    const bannerGeo = new THREE.BoxGeometry(0.06, PROMO_BANNER_HEIGHT, PROMO_BANNER_WIDTH);
    const armGeo = new THREE.BoxGeometry(0.07, 0.07, PROMO_BANNER_WIDTH - 0.12);
    const hangerGeo = new THREE.BoxGeometry(0.035, 0.16, 0.035);
    const armLen = PROMO_BANNER_WIDTH - 0.12;
    const armOffset = 0.04 + PROMO_BANNER_WIDTH / 2;
    const hangerOffsetZ = PROMO_BANNER_WIDTH / 2 - 0.3;

    // Utara: fasad lantai atas di z = 2.65 (0.8 + 1.85, menghadap +Z). Selatan: z = 19.05 (menghadap -Z).
    const placements: readonly {
      category: MarketPromoCategoryId;
      x: number;
      y: number;
      anchorZ: number;
      dirZ: 1 | -1;
    }[] = [
      { category: 'seed', x: -12.65, y: 4.3, anchorZ: 2.65, dirZ: 1 },
      { category: 'fishing', x: -2.25, y: 4.3, anchorZ: 2.65, dirZ: 1 },
      { category: 'furniture', x: 8.15, y: 4.3, anchorZ: 2.65, dirZ: 1 },
      { category: 'electronics', x: 18.55, y: 4.3, anchorZ: 2.65, dirZ: 1 },
      { category: 'sanitation', x: -8.15, y: 4.9, anchorZ: 19.05, dirZ: -1 },
      { category: 'decor_material', x: 3.35, y: 4.9, anchorZ: 19.05, dirZ: -1 },
      { category: 'pet', x: 14.85, y: 4.9, anchorZ: 19.05, dirZ: -1 },
    ];
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const group = new THREE.Group();
      const zCenter = p.anchorZ + p.dirZ * armOffset;
      const armY = p.y + PROMO_BANNER_HEIGHT / 2 + 0.08;
      const arm = new THREE.Mesh(armGeo, bracketMat);
      arm.position.set(p.x, armY, p.anchorZ + p.dirZ * (armLen / 2));
      group.add(arm);
      for (const dz of [-hangerOffsetZ, hangerOffsetZ]) {
        const hanger = new THREE.Mesh(hangerGeo, bracketMat);
        hanger.position.set(p.x, armY - 0.06, zCenter + dz);
        group.add(hanger);
      }
      const banner = new THREE.Mesh(bannerGeo, bannerMat);
      banner.position.set(p.x, p.y, zCenter);
      group.add(banner);
      group.visible = false;
      this.scene.add(group);
      this.promoBanners.push({ category: p.category, group });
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
      b.group.visible = b.category === promoCategory;
    }
  }

  public dispose(): void {
    this.villagers.dispose();
    disposeObject3D(this.scene);
    this.colliders.length = 0;
    this.interactables.length = 0;
    this.nightPointLights.length = 0;
    this.treeLeafMats.length = 0;
    this.treeSnowCaps.length = 0;
    this.shopWindowMats.length = 0;
    this.shopSignMats.length = 0;
    this.pennantMeshes.length = 0;
    this.traffic.dispose();
    this.promoBanners.length = 0;
    this.marketNotices.length = 0;
  }
}
