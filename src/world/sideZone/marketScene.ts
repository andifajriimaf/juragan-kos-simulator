import { warmMarketDetail } from './marketDetail.ts';
import { marketCurbs } from './marketCurbs.ts';
import { beginMarketTrim, trimMarketAssembly } from './marketScenery.ts';
import { MarketInstances } from './marketInstances.ts';
import { yieldWorldFrame } from '../worldBuildStages.ts';
import { prepareSunShadowTarget } from '../sunShadowTarget.ts';
import { SeasonalSurfaceMaterials } from '../seasonalSurfaceMaterials.ts';
import { getSeasonGrassTint } from '../../game/core/seasons.ts';
import { activePointCount } from './lakeRenderPerf.ts';
import { MarketPlantShadows } from './marketCaster.ts';
import { batchRigidChildren } from '../rigidBatches.ts';
import { marketMarkings, patioTiles, curbStone } from './marketPolish.ts';
import { addRipples, plantTreeBeds } from './marketFinish.ts';
import { rainStreak } from './rainStreak.ts';
import { dressMarketGate } from './marketGateDecor.ts';
import { marketPaving, dressMarketWalk } from './marketWalk.ts';
import { streetDecor, patioFence, eastFence, streetXs, sidewalks } from './marketStreetDecor.ts';
import { updateParticleBuffer } from '../particleBufferUpdate.ts';
import { buildMapHorizon, horizonGround } from '../mapHorizon.ts';
import { sealStaticColliderPrefix } from '../staticColliderIndex.ts';
// Mini-Scene 3D "Pasar Kampung RT 04" (transisi dari portal ujung kanan jalan raya KosKita).
// Dirancang menyerupai suasana jalan raya depan KosKita: jalan aspal dua lajur, zebra cross,
// trotoar kiri-kanan, lampu PJU malam hangat, Kios Bibit & Tani, Toko Pancing & Tas, serta ruko seberang.
// Lazy-initialized & terpisah dari scene utama agar hemat RAM/VRAM HP dan nol alokasi di update().

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { LeftLotWeather, ZoneWalkBounds } from './leftLotScene';
import { tagInteractable } from '../kosUtils';
import {
  makeCozyAsphalt,
  makeCozyRoadGeometry,
  makeGrassTexture,
  makePuddleTexture,
  makeRoofTexture,
  makeWallTexture,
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
  buildGangAlleyDressing,
  MARKET_ALLEY_DRESSING,
  type GangAlleyDressingHost,
} from '../gangAlleyDressing';
import { addContactShadowDecal } from '../buildingContactShadows';
import { disposeObject3D } from '../disposeObject';
import { createGltfLoader } from '../gltfLoader';
import {
  commonTreeScaleVariation,
  loadKosTreeTemplates,
  placeKosTree,
  type KosTreeTemplates,
  type PlacedKosTree,
} from '../naturePackTrees';
import type { GraphicsPresetId } from '../../game/core/graphicsPreset';
import type { MarketShopId } from '../../types';
import { MARKET_SHOP_INFO } from '../../game/sideZone/marketHours';
import { getDailyMarketPromo, type MarketPromoCategoryId } from '../../game/sideZone/marketRules';
import { applyMarketTreeSeason } from './marketTreeFoliage';
import { SeasonalPlantScatter } from '../seasonalPlantScatter';
import { getSeasonForDay } from '../../game/core/seasons';
import {
  getMarketGroundY,
  getMarketShopPromoAnchorZ,
  MARKET_GANG_CENTER_X,
  MARKET_GANG_CENTER_Z,
  MARKET_GANG_DEPTH,
  MARKET_GANG_THICKNESS,
  MARKET_GANG_TOP_Y,
  MARKET_GANG_WIDTH,
  MARKET_NORTH_SHOP_CENTER_Z,
  MARKET_NORTH_SIDEWALK_CENTER_Z,
  MARKET_NORTH_SIDEWALK_DEPTH,
  MARKET_PATIO_CENTER_Z,
  MARKET_PATIO_DEPTH,
  MARKET_PATIO_THICKNESS,
  MARKET_PATIO_TOP_Y,
  MARKET_PATIO_WIDTH,
  MARKET_SIDEWALK_THICKNESS,
  MARKET_SIDEWALK_TOP_Y,
  MARKET_SIDEWALK_WIDTH,
  MARKET_SOUTH_SHOP_CENTER_Z,
  MARKET_SOUTH_SHOP_FACADE_Z,
  MARKET_SOUTH_SHOP_FALLBACK_DEPTH_SCALE,
  MARKET_SOUTH_SIDEWALK_CENTER_Z,
  MARKET_SOUTH_SIDEWALK_DEPTH,
} from './marketGround';
import { makeMarketClosedSignTexture } from './marketClosedSign';
import { buildMarketShopfront } from './marketShopfronts';
import { createMarketShopMaterials, type MarketShopMaterials } from './marketShopfrontKit';
import { MarketEntrance, NOTICE_DEPTH } from './marketEntrance';
import { installMarketV4Shops } from './marketV4Assets';

const RAIN_PARTICLE_COUNT = 220;

/** Jalan aspal Pasar RT 04 (x = -36..36, celah antar kanstin z = 8,0..14,5). */
const MARKET_ROAD_LENGTH = 72;
const MARKET_ROAD_DEPTH = 8.6;
/**
 * Titik pohon Pasar RT 04: [x, z, skala]. Selain ujung barat/timur jalan, pohon juga
 * ditanam di celah ruko kedua sisi supaya celah antar toko tidak gersang:
 * Toko Pancing ↔ Furnitur (x = 0), Furnitur ↔ Elektronik (x = 10.4),
 * Sanitasi ↔ Cat & Dekor (x = -5.75), & Cat & Dekor ↔ Pet Shop (x = 5.75).
 * Modelnya sama dengan pohon kos (CommonTree nature-pack); skala model dikecilkan
 * agar kanopi tetap muat di sela ruko tanpa menutupi atap & plang toko.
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

/** Skala dasar model pohon kosan agar pas dengan celah ruko pasar (kanopi ±1,2 m). */
const MARKET_TREE_MODEL_SCALE = 0.55;

/** Pohon di balik gapura gang pasar: [offset X dari tengah gang, Z, skala]. */
const MARKET_GANG_BACK_TREE_SPOTS: readonly [number, number, number][] = [
  [-2.1, -8.35, 0.92],
  [0.05, -8.95, 1.05],
  [2.15, -8.25, 0.9],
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
  private readonly skyColor = new THREE.Color(0xa4d9ef);
  private readonly fogColor = new THREE.Color(0xc5e3ee);
  private readonly sunColor = new THREE.Color(0xfff4dd);
  private readonly hemiSky = new THREE.Color(0x9fd7ff);
  private readonly hemiGround = new THREE.Color(0x5b6470);

  private asphaltMat!: THREE.MeshStandardMaterial;
  private sidewalkMat!: THREE.MeshStandardMaterial;
  private sidewalkSouthMat!: THREE.MeshStandardMaterial;
  private grassMat!: THREE.MeshStandardMaterial;
  private gatePostMat!: THREE.MeshStandardMaterial;
  private lampBulbMat!: THREE.MeshStandardMaterial;
  private lampGlowDiscMat!: THREE.MeshBasicMaterial;
  private readonly nightPointLights: THREE.PointLight[] = [];
  private readonly exteriorWetness = new SeasonalSurfaceMaterials();
  private readonly roofSnowCaps = new THREE.Group();
  private readonly treeLeafMats: THREE.MeshStandardMaterial[] = [];
  private plantScatter!: SeasonalPlantScatter;
  private plantScatterSeason: string | null = null;
  /** Tutup salju tajuk pohon pasar (tampil hanya saat musim hujan). */
  private readonly instances = new MarketInstances(this.scene);
  private readonly curbs: ReturnType<typeof marketCurbs>[] = [];
  private readonly plantShadows = new MarketPlantShadows();
  private readonly marketTrees: THREE.Group[] = [];
  private readonly treeSnowCaps: THREE.Mesh[] = [];
  private disposed = false;
  private readonly shopWindowMats: THREE.MeshStandardMaterial[] = [];
  private readonly shopSignMats: THREE.MeshStandardMaterial[] = [];
  private shopMats?: MarketShopMaterials;
  private readonly fallbackShops: (() => void)[] = [];
  private street!: ReturnType<typeof streetDecor>;
  private traffic!: MarketTraffic;
  private readonly isMobileGpu =
    (typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches)) ||
    (typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
  private vehicleHost: VehicleFactoryHost | null = null;
  private readonly promoBanners: { category: MarketPromoCategoryId; group: THREE.Group }[] = [];
  private readonly entrances: MarketEntrance[] = [];
  private readonly noticeMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private lastPromoDay = -1;
  private lastMarketOpenMinute = -1;
  private stringBulbMat!: THREE.MeshStandardMaterial;
  private ripples!: ReturnType<typeof addRipples>;
  private puddleMat!: THREE.MeshStandardMaterial;
  private readonly puddleGroup = new THREE.Group();
  private animPhase = 0;
  private villagers!: MarketVillagers;

  private rainPoints!: THREE.Points;
  private rainPosArr!: Float32Array;
  private activeWeather: LeftLotWeather = 'sunny';
  /** Opsi "Efek cuaca" (OPT-40): false = hujan/salju tidak digambar. */
  private weatherFxEnabled = true;
  private lastSyncedHour = -999;
  private lastSyncedWeather: LeftLotWeather | null = null;
  private lastSyncedDay = -1;

  constructor(day = 1, staged = false) {
    this.scene.background = this.skyColor.clone();
    this.fog = new THREE.Fog(0xc5e3ee, 34, 96);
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
    if (!staged) {
      this.buildStores();
      this.finishMarket(day);
    }
  }

  static async build(day: number, cancelled: () => boolean) {
    void warmMarketDetail();
    const zone = new MarketZone(day, true);
    let complete = false;
    try {
      await yieldWorldFrame();
      if (cancelled()) return;
      zone.buildStores();
      await yieldWorldFrame();
      if (cancelled()) return;
      zone.finishMarket(day);
      complete = true;
      return zone;
    } finally {
      if (!complete) zone.dispose();
    }
  }

  private buildStores() {
    this.buildSeedShop();
    this.buildFishingShop();
    this.buildNorthCategoryRukos();
    this.buildAcrossStreetRukos();
    this.buildPromoBanners();
    void installMarketV4Shops({
      scene: this.scene, shops: this.entrances, roofSnowCaps: this.roofSnowCaps,
      disposed: () => this.disposed,
      onSwap: (glow, removed, exterior) => {
        this.exteriorWetness.remove(removed);
        for (const mat of exterior) this.exteriorWetness.add(mat);
        this.exteriorWetness.sync(this.activeWeather === 'rain');
        // Do not keep disposed legacy window/sign materials in the weather update lists.
        for (const mats of [this.shopWindowMats, this.shopSignMats]) {
          for (let i = mats.length - 1; i >= 0; i--) if (removed.has(mats[i])) mats.splice(i, 1);
        }
        this.shopWindowMats.push(...glow);
        // Move existing promo banners to the lower V4 storefronts, preserving daily logic.
        for (const banner of this.promoBanners) {
          const south = banner.category === 'sanitation' || banner.category === 'decor_material' || banner.category === 'pet';
          banner.group.position.set(south ? -0.25 : 0, south ? -1.15 : -0.55, south ? 1.03 : -0.53);
        }
        this.scene.userData.marketShopsReady = true;
        this.lastSyncedWeather = null;
      },
    }).then(installed => {
      if (!installed && !this.disposed) {
        for (const build of this.fallbackShops) build();
        for (const entrance of this.entrances) entrance.mountFallback();
        this.lastSyncedWeather = null;
      }
      this.fallbackShops.length = 0;
    });
  }

  private finishMarket(day: number) {
    this.buildStreetLamps();
    this.buildFestiveStringLightsAndPennants();
    this.buildRoadsideTrees();
    plantTreeBeds(this.scene, MARKET_TREE_SPOTS);
    this.plantScatter = new SeasonalPlantScatter(this.scene, 'pasar');
    this.buildPortalsAndBarriers();
    this.buildGangAlley();
    this.buildRainPuddles();
    // Seal static bounds before vehicles, villagers or garden upgrades append dynamic boxes.
    sealStaticColliderPrefix(this.colliders);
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
      entrances: this.entrances,
    });
    this.villagers.load();
    this.scene.onBeforeRender = (renderer, _scene, camera) => {
      beginMarketTrim(this.scene);
      for (const curb of this.curbs) curb.prepare(camera);
      this.villagers.prepareRain(camera);
      if (this.puddleGroup.visible && this.ripples.mesh.visible) this.ripples.prepare(camera);
      this.instances.prepare(this.marketTrees, this.plantScatter.renderGroup);
      const shadow = renderer.shadowMap;
      if (!this.sunLight.castShadow) {
        // Hemat can be selected while this scene is already resident.
        const sun = this.sunLight.shadow;
        if (sun.map) {
          sun.map.dispose();
          sun.map = null;
        }
      }
      if (!this.sunLight.castShadow || !shadow.enabled) return this.instances.sync(camera, false);
      // A camera turn can expose a previously skipped shadow even while idle.
      const plants = this.plantShadows.prepare(camera, this.marketTrees,
        this.plantScatter.renderGroup, shadow.autoUpdate || shadow.needsUpdate);
      if (this.villagers.prepareShadows(camera, plants)) {
        if (!plants) this.plantShadows.prepare(camera, this.marketTrees, this.plantScatter.renderGroup, true);
        prepareSunShadowTarget(this.sunLight.shadow, shadow.type, renderer.capabilities.reversedDepthBuffer);
        shadow.needsUpdate = true;
      }
      this.instances.sync(camera, shadow.autoUpdate || shadow.needsUpdate);
    };
    this.scene.onAfterRender = () => {
      for (const curb of this.curbs) curb.restore();
      this.instances.restore();
      this.plantShadows.restore();
      this.villagers.restoreShadows();
    };

    this.roofSnowCaps.visible = false;
    this.scene.add(this.roofSnowCaps);

    this.syncLighting(9.0, 'sunny', day);
  }

  /** Start deferred NPC loads under the map loading screen, before readiness is checked. */
  public prepareForEntry(): void {
    this.lastMarketOpenMinute = -1;
    this.villagers.resetForEntry();
    this.villagers.load(true);
  }

  /** Warm both day/night light counts under the map loader. Current lighting
   * is restored synchronously, including if the driver rejects compilation. */
  public compileLightingVariants(renderer: THREE.WebGLRenderer, camera: THREE.Camera): Promise<unknown> {
    this.instances.prepare(this.marketTrees, this.plantScatter.renderGroup);
    this.villagers.warmRainMaterial();
    const visible = this.nightPointLights.map(light => light.visible);
    let alternate: Promise<unknown>;
    try {
      for (const light of this.nightPointLights) light.visible = !visible[0];
      alternate = renderer.compileAsync(this.scene, camera);
    } finally {
      for (let i = 0; i < this.nightPointLights.length; i++) this.nightPointLights[i].visible = visible[i];
    }
    // Optional LOD data must never hold the portal open on a bad connection.
    let timeout: ReturnType<typeof setTimeout>;
    const indices = Promise.race([
      this.villagers.warmIndices(),
      new Promise(resolve => { timeout = setTimeout(resolve, 350); }),
    ]).finally(() => clearTimeout(timeout));
    return Promise.all([alternate, renderer.compileAsync(this.scene, camera), indices]);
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

  /** Bangun fasad & etalase khas ruko: pintu, etalase kaca berisi dagangan, kanopi, & pajangan. */
  private addShopfront(
    g: THREE.Group,
    shop: MarketShopId,
    width: number,
    facing: 1 | -1,
    frontZ: number,
    groundY: number
  ): void {
    buildMarketShopfront({
      g,
      shop,
      width,
      facing,
      frontZ,
      groundY,
      addBox: (w, h, d, x, y, z, mat, parent, castShadow, receiveShadow) =>
        this.addBox(w, h, d, x, y, z, mat, parent, castShadow, receiveShadow),
      mats: this.shopMats ??= createMarketShopMaterials(mat => this.shopWindowMats.push(mat)),
      registerGlow: (mat) => this.shopWindowMats.push(mat),
    });
  }

  /**
   * Papan "TUTUP" di dinding V4 atau pintu ruko cadangan. Papan hanya tampil
   * saat tokonya tutup, menggantikan penjual yang sudah pulang ke rumah.
   */
  private addShopClosedNotice(g: THREE.Group, shop: MarketShopId, x: number): void {
    const { openHour, closeHour } = MARKET_SHOP_INFO[shop];
    const key = openHour + '-' + closeHour;
    let mat = this.noticeMaterials.get(key);
    if (!mat) {
      const tex = makeMarketClosedSignTexture(shop);
      mat = new THREE.MeshStandardMaterial({
        map: tex, roughness: 0.58, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0,
      });
      mat.userData.mutable = true;
      this.noticeMaterials.set(key, mat);
      this.shopSignMats.push(mat);
    }
    const board = this.addBox(1.18, 0.52, NOTICE_DEPTH, x, 1.5, 0, mat, g, false, false);
    board.visible = false;
    tagInteractable(board, {
      id: `market_shop_notice_${shop}`,
      kind: 'market_shop_notice',
      label: `${MARKET_SHOP_INFO[shop].name} — Cek Jam Buka`,
      marketShop: shop,
    });
    this.entrances.push(new MarketEntrance(shop, g, board));
    this.interactables.push(board);
  }

  private buildRoadAndGround(): void {
    const grassTex = makeGrassTexture(19, 15);
    this.grassMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      color: 0xacc977,
      roughness: 0.94,
    });
    this.grassMat.userData.mutable = true;

    const ground = new THREE.Mesh(horizonGround(76, 60), this.grassMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.01, 10);
    ground.receiveShadow = true;
    this.scene.add(ground);
    buildMapHorizon(this.scene, 'market');

    // Share the kos road swatch, but keep a separate material for local weather.
    this.asphaltMat = new THREE.MeshStandardMaterial({
      map: makeCozyAsphalt(),
      roughness: 0.92,
      metalness: 0.03,
    });
    this.asphaltMat.userData.mutable = true;
    const roadGeo = makeCozyRoadGeometry(MARKET_ROAD_LENGTH, MARKET_ROAD_DEPTH);
    const road = new THREE.Mesh(roadGeo, this.asphaltMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.014, 11.25);
    road.receiveShadow = true;
    this.scene.add(road);

    marketMarkings(this.scene);

    const paving = marketPaving();
    this.sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      map: paving,
    });
    this.sidewalkMat.userData.mutable = true;
    this.sidewalkSouthMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      map: paving,
    });
    this.sidewalkSouthMat.userData.mutable = true;
    const sidewalkCenterY = MARKET_SIDEWALK_TOP_Y - MARKET_SIDEWALK_THICKNESS / 2;
    this.addBox(
      MARKET_SIDEWALK_WIDTH,
      MARKET_SIDEWALK_THICKNESS,
      MARKET_NORTH_SIDEWALK_DEPTH,
      0,
      sidewalkCenterY,
      MARKET_NORTH_SIDEWALK_CENTER_Z,
      this.sidewalkMat,
      this.scene,
      false,
      true
    );
    this.addBox(
      MARKET_SIDEWALK_WIDTH,
      MARKET_SIDEWALK_THICKNESS,
      MARKET_SOUTH_SIDEWALK_DEPTH,
      0,
      sidewalkCenterY,
      MARKET_SOUTH_SIDEWALK_CENTER_Z,
      this.sidewalkSouthMat,
      this.scene,
      false,
      true
    );

    // Kanstin hitam-putih di kedua tepi jalan (sama seperti jalan depan KosKita)
    this.buildKanstinCurbs();

    // Area lapak ubin hangat di bawah deretan 4 kios utara
    const patioMat = new THREE.MeshStandardMaterial({ map: patioTiles(), roughness: 0.9 });
    this.addBox(
      MARKET_PATIO_WIDTH,
      MARKET_PATIO_THICKNESS,
      MARKET_PATIO_DEPTH,
      0,
      MARKET_PATIO_TOP_Y - MARKET_PATIO_THICKNESS / 2,
      MARKET_PATIO_CENTER_Z,
      patioMat,
      this.scene,
      false,
      true
    );
  }

  /**
   * Kanstin hitam-putih di tepi trotoar utara (z = 8,0) & selatan (z = 14,5).
   * Ukuran kotak (0,95 × 0,18 × 0,24 m), tinggi, jarak 0,96 m sama dengan kanstin
   * jalan raya depan KosKita — diinstansiasi jadi 2 draw call.
   */
  private buildKanstinCurbs(): void {
    const curbBlack = new THREE.MeshStandardMaterial({ color: 0x39484a, roughness: 0.8 });
    const curbWhite = new THREE.MeshStandardMaterial({ color: 0xf7e5bf, roughness: 0.8 });
    const curbGeo = curbStone();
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
    this.curbs.push(marketCurbs(curbBlackInst), marketCurbs(curbWhiteInst));
  }

  private buildSeedShop(): void {
    const g = new THREE.Group();
    const cx = -15.6;
    const cz = MARKET_NORTH_SHOP_CENTER_Z;
    g.position.set(cx, 0, cz);

    addContactShadowDecal(g, { centerX: 0, centerZ: 0, halfWidth: 3.7, halfDepth: 2.1 });
    this.addShopClosedNotice(g, 'seed', -1.65);
    this.fallbackShops.push(() => {
      const wallTex = makeWallTexture();
      const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xf7ebd6, roughness: 0.82 });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72 });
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

      // Badan kios + lantai atas ringan (biar ruko tidak kotak polos)
      this.addBox(7.2, 3.3, 4.0, 0, 1.65, 0, wallMat, g, true, true);
      this.addShopUpperFloor(g, 7.2, 4.0, wallMat, trimMat, windowMat);
      // List hijau bawah & lisplang atas (lisplang dibuat rata dinding supaya tidak menutupi plang)
      this.addBox(7.32, 0.45, 4.12, 0, 0.22, 0, trimMat, g, false, true);
      this.addBox(7.5, 0.24, 4.1, 0, 3.36, 0.0, trimMat, g, false, true);
      // Atap miring + salju opsional
      this.exteriorWetness.add(roofMat);
      const roof = this.addBox(7.9, 0.28, 4.9, 0, 5.5, 0.1, roofMat, g, true, true);
      roof.rotation.x = 0.12;


      // Fasad & etalase khas Kios Bibit & Tani: rak bibit, karung pupuk, pot, kanopi hijau.
      this.addShopfront(g, 'seed', 7.2, 1, 2.0, MARKET_PATIO_TOP_Y);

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
    });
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
    const cz = MARKET_NORTH_SHOP_CENTER_Z;
    g.position.set(cx, 0, cz);

    addContactShadowDecal(g, { centerX: 0, centerZ: 0, halfWidth: 3.7, halfDepth: 2.1 });
    this.addShopClosedNotice(g, 'fishing', 1.65);
    this.fallbackShops.push(() => {
      const wallTex = makeWallTexture();
      const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xe0f2fe, roughness: 0.8 });
      const blueTrimMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.68 });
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

      // Badan toko pancing
      this.addBox(7.2, 3.3, 4.0, 0, 1.65, 0, wallMat, g, true, true);
      this.addShopUpperFloor(g, 7.2, 4.0, wallMat, blueTrimMat, windowMat);
      this.addBox(7.32, 0.45, 4.12, 0, 0.22, 0, blueTrimMat, g, false, true);
      this.addBox(7.5, 0.24, 4.1, 0, 3.36, 0.0, blueTrimMat, g, false, true);
      this.exteriorWetness.add(roofMat);
      const roof = this.addBox(7.9, 0.28, 4.9, 0, 5.5, 0.1, roofMat, g, true, true);
      roof.rotation.x = 0.12;


      // Fasad & etalase khas Toko Pancing: joran, akuarium, pelampung, & kanopi biru-putih.
      this.addShopfront(g, 'fishing', 7.2, 1, 2.0, MARKET_PATIO_TOP_Y);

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
    });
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
        shop: 'furniture',
      },
      {
        cx: 15.6,
        wall: 0xe2e8f0,
        trim: 0x0f766e,
        roof: 0x1e293b,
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
        shop: 'electronics',
      },
    ] as const;

    let wallTex: THREE.Texture | undefined;

    for (const spec of specs) {
      const g = new THREE.Group();
      const cz = MARKET_NORTH_SHOP_CENTER_Z;
      g.position.set(spec.cx, 0, cz);

      addContactShadowDecal(g, { centerX: 0, centerZ: 0, halfWidth: 3.7, halfDepth: 2.1 });
      this.addShopClosedNotice(g, spec.shop, -2.0);
      this.fallbackShops.push(() => {
        const wallMat = new THREE.MeshStandardMaterial({ map: wallTex ??= makeWallTexture(), color: spec.wall, roughness: 0.82 });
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

        this.addBox(7.2, 3.3, 4.0, 0, 1.65, 0, wallMat, g, true, true);
        this.addShopUpperFloor(g, 7.2, 4.0, wallMat, trimMat, windowMat);
        this.addBox(7.32, 0.45, 4.12, 0, 0.22, 0, trimMat, g, false, true);
        this.addBox(7.5, 0.24, 4.1, 0, 3.36, 0.0, trimMat, g, false, true);
        this.exteriorWetness.add(roofMat);
        const roof = this.addBox(7.9, 0.28, 4.9, 0, 5.5, 0.1, roofMat, g, true, true);
        roof.rotation.x = 0.12;


        // Fasad & etalase khas tiap ruko (mebel kayu atau elektronik modern) + papan "TUTUP".
        this.addShopfront(g, spec.shop, 7.2, 1, 2.0, MARKET_PATIO_TOP_Y);

        // Plang nama ruko
        this.addShopSign(g, spec.sign, { y: 3.32, wallZ: 2.0, facing: 1 });
      });
      this.scene.add(g);
      this.colliders.push({
        minX: spec.cx - 3.85,
        maxX: spec.cx + 3.85,
        minZ: cz - 2.2,
        maxZ: cz + 2.95,
        floor: 1,
      });
    }
  }

  private buildAcrossStreetRukos(): void {
    // 3 ruko kategori interaktif di seberang jalan, sejajar tepi trotoar: Sanitasi, Cat/Dekor/Material, & Pet Shop RT 04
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
        shop: 'pet',
      },
    ] as const;
    let rukoWallTex: THREE.Texture | undefined;

    for (const spec of rukoSpecs) {
      const g = new THREE.Group();
      const cz = MARKET_SOUTH_SHOP_CENTER_Z;
      g.position.set(spec.x, 0, cz);
      g.scale.z = MARKET_SOUTH_SHOP_FALLBACK_DEPTH_SCALE;
      addContactShadowDecal(g, { centerX: 0, centerZ: 0, halfWidth: 4.2, halfDepth: 2.7 });
      this.addShopClosedNotice(g, spec.shop, 0);
      this.fallbackShops.push(() => {
        const wallMat = new THREE.MeshStandardMaterial({
          map: rukoWallTex ??= makeWallTexture(),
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

        this.addBox(8.2, 4.4, 5.2, 0, 2.2, 0, wallMat, g, false, true);
        this.addShopUpperFloor(g, 8.2, 5.2, wallMat, awningMat, rukoWinMat, 4.4);
        this.exteriorWetness.add(roofMat);
        this.addBox(8.8, 0.36, 5.8, 0, 6.58, 0, roofMat, g, false, true);


        // Fasad & etalase khas ruko seberang (sanitasi, cat/material, atau pet shop) + papan "TUTUP".
        this.addShopfront(g, spec.shop, 8.2, -1, -2.6, 0.13);

        this.addShopSign(g, spec.sign, { y: 3.48, wallZ: -2.6, facing: -1 });
      });
      this.scene.add(g);
      this.colliders.push({
        minX: spec.x - 4.2,
        maxX: spec.x + 4.2,
        minZ: MARKET_SOUTH_SHOP_FACADE_Z,
        maxZ: MARKET_SOUTH_SHOP_CENTER_Z + 2.6,
        floor: 1,
      });
    }
  }

  private buildStreetLamps(): void {
    // 6 tiang PJU tinggi di kedua sisi jalan raya + 3 PointLight persisten tanpa shadow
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
    for (const lx of streetXs) for (const lz of sidewalks) {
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
    // Collider batang disiapkan langsung supaya pohon tetap solid sejak frame pertama
    // meski model .gltf baru muncul setelah selesai dimuat.
    for (let i = 0; i < MARKET_TREE_SPOTS.length; i++) {
      const [tx, tz, scale] = MARKET_TREE_SPOTS[i];
      this.colliders.push({
        minX: tx - 0.35 * scale,
        maxX: tx + 0.35 * scale,
        minZ: tz - 0.35 * scale,
        maxZ: tz + 0.35 * scale,
        floor: 1,
      });
    }
    const loader = createGltfLoader();
    void loadKosTreeTemplates(loader, false)
      .then((templates) => {
        if (this.disposed) return;
        this.plantMarketTrees(templates);
      })
      .catch(() => {
        // GLB opsional: bila gagal dimuat, pasar tetap ramai tanpa pohon.
      });
  }

  /** Tanam pohon nature-pack yang sama dengan pohon kos di sela ruko & balik gapura gang. */
  private plantMarketTrees(templates: KosTreeTemplates): void {
    const commonCount = templates.common.length;
    if (commonCount > 0) {
      for (let i = 0; i < MARKET_TREE_SPOTS.length; i++) {
        const [tx, tz, scale] = MARKET_TREE_SPOTS[i];
        const placed = placeKosTree(templates.common[i % commonCount], {
          x: tx,
          z: tz,
          scale: scale * MARKET_TREE_MODEL_SCALE * commonTreeScaleVariation(i),
          rotationY: (tx * 3.1 + tz * 5.7) % 6.28,
          contactShadow: true,
        });
        this.scene.add(placed.group);
        this.collectMarketTreeMats(placed);
      }
      const cx = MARKET_GANG_CENTER_X;
      const baseIndex = MARKET_TREE_SPOTS.length;
      for (let i = 0; i < MARKET_GANG_BACK_TREE_SPOTS.length; i++) {
        const [offsetX, z, scale] = MARKET_GANG_BACK_TREE_SPOTS[i];
        const x = cx + offsetX;
        const treeIndex = baseIndex + i;
        const placed = placeKosTree(templates.common[treeIndex % commonCount], {
          x,
          z,
          scale: scale * MARKET_TREE_MODEL_SCALE * commonTreeScaleVariation(treeIndex),
          rotationY: (x * 7 + z * 13) % 6.28,
          contactShadow: true,
        });
        this.scene.add(placed.group);
        this.collectMarketTreeMats(placed);
      }
    }
    this.applyCurrentTreeSeason();
  }

  private collectMarketTreeMats(placed: PlacedKosTree): void {
    this.marketTrees.push(placed.group);
    this.plantShadows.invalidate();
    for (let i = 0; i < placed.leafMats.length; i++) this.treeLeafMats.push(placed.leafMats[i]);
    for (let i = 0; i < placed.snowCaps.length; i++) this.treeSnowCaps.push(placed.snowCaps[i]);
  }

  /** Samakan dedaunan pohon pasar dengan pohon kos untuk hari & cuaca yang sedang aktif. */
  private applyCurrentTreeSeason(): void {
    const day = this.lastSyncedDay >= 1 ? this.lastSyncedDay : 1;
    const oldSnow = this.treeSnowCaps[0]?.visible;
    applyMarketTreeSeason(
      this.treeLeafMats,
      this.treeSnowCaps,
      day,
      this.activeWeather,
      this.weatherFxEnabled
    );
    if (oldSnow !== this.treeSnowCaps[0]?.visible) this.plantShadows.invalidate();
  }

  private buildPortalsAndBarriers(): void {
    // Gapura kayu & portal pulang di ujung kiri (X = -21.6) → kembali ke KosKita.
    // Bentuk, material, atap genteng, papan, & bingkai sama dengan gapura Kebun & Danau.
    // Bentangnya penuh dari tepi trotoar utara sampai tepi trotoar selatan (empat tiang),
    // jadi pemain bisa masuk/keluar lewat sisi kanan maupun kiri gapura.
    const westGate = new THREE.Group();
    westGate.position.set(-21.6, 0, 0);
    const gatePostMat = this.gatePostMat = new THREE.MeshStandardMaterial({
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
    // Tinggi gapura barat disamakan dengan gapura kampung bersama (tiang 4,15 m).
    const westPostHeight = 4.15;
    const westBeamY = 4.08;
    const westBeamHeight = 0.26;
    const westRoofY = westBeamY + 0.26;
    for (const postZ of westPostZs) {
      this.addBox(0.22, westPostHeight, 0.22, 0, westPostHeight / 2, postZ, gatePostMat, westGate, true, true);
    }
    const westCenterZ = (westPostZs[0] + westPostZs[westPostZs.length - 1]) / 2;
    const westSpan = westPostZs[westPostZs.length - 1] - westPostZs[0];
    this.addBox(0.22, westBeamHeight, westSpan + 0.4, 0, westBeamY, westCenterZ, gateBeamMat, westGate, false, true);
    const gateRoofA = this.addBox(0.86, 0.09, westSpan + 0.5, 0.36, westRoofY, westCenterZ, gateRoofMat, westGate, false, true);
    gateRoofA.rotation.z = -0.3;
    const gateRoofB = this.addBox(0.86, 0.09, westSpan + 0.5, -0.36, westRoofY, westCenterZ, gateRoofMat, westGate, false, true);
    gateRoofB.rotation.z = 0.3;
    this.addBox(0.18, 0.12, westSpan + 0.6, 0, westRoofY + 0.15, westCenterZ, gateRoofMat, westGate, false, true);

    // Papan penunjuk arah panjang di tengah mulut jalan gapura barat + bingkai kayu
    // (resep papan gapura kampung yang sama dengan gapura lain).
    const westSignW = 6.4;
    const westSignH = 0.72;
    const westSignY = 3.15;
    const westSignZ = (westPostZs[1] + westPostZs[2]) / 2;
    const backSignTex = makeGateSignTexture(westSignW, westSignH, {
      title: '← PULANG KE KOS',
      subtitle: 'Jalan Raya Kos RT 04',
    });
    const backSignMat = new THREE.MeshStandardMaterial({ map: backSignTex, emissiveMap: backSignTex, emissive: 0xffe6c2, emissiveIntensity: 0.52, roughness: 0.68 });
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
    // Dua gantungan kayu dari bingkai atas ke balok utama (sama dengan gapura kampung bersama).
    const westHangerBottom = westSignY + westFrameH / 2 - 0.02;
    const westHangerTop = westBeamY - westBeamHeight / 2 + 0.03;
    const westHangerH = Math.max(0.06, westHangerTop - westHangerBottom);
    for (const hz of [westSignZ - westSignW * 0.27, westSignZ + westSignW * 0.27]) {
      this.addBox(
        0.14,
        westHangerH,
        0.09,
        0.16,
        (westHangerBottom + westHangerTop) / 2,
        hz,
        gateBeamMat,
        westGate,
        false,
        false
      );
    }
    dressMarketGate(westGate, westPostZs, this.lampBulbMat);
    batchRigidChildren(westGate);
    trimMarketAssembly(westGate);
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
      label: '← Pulang ke Kos',
    });
    this.scene.add(backTrigger);
    this.interactables.push(backTrigger);

    // Palang batas visual di ujung kanan Pasar (X = +22.4)
    eastFence(this.scene);
    patioFence(this.scene, this.colliders, this.walkBounds);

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
   * nyala/mati lampu PJU, gapura kayu beratap genteng, pagar bambu, & pohon nature-pack
   * di balik gapura (ditanam bersama pohon pasar lain di plantMarketTrees).
   * Gang menembus ke belakang toko supaya terasa seperti gang sungguhan, lalu tembus ke
   * Kebun & Danau bagian atas.
   */
  private buildGangAlley(): void {
    const g = new THREE.Group();
    const cx = MARKET_GANG_CENTER_X;
    // Jalan kerikil & tiang lentera ikut posisi gang (di antara Kios Bibit & Toko Pancing).
    g.position.set(cx, 0, 0);

    // Jalan kerikil gang (tekstur, lebar, & tinggi permukaan sama dengan gang samping kos).
    // Diteruskan sampai belakang gapura supaya ujung gang tidak berhenti di hamparan rumput.
    const gravelMat = makeGangGravelMaterial();
    gravelMat.color.setHex(0xffe4c4);
    gravelMat.map?.repeat.set(1, 3.8);
    this.addBox(
      MARKET_GANG_WIDTH,
      MARKET_GANG_THICKNESS,
      MARKET_GANG_DEPTH,
      0,
      MARKET_GANG_TOP_Y - MARKET_GANG_THICKNESS / 2,
      MARKET_GANG_CENTER_Z,
      gravelMat,
      g,
      false,
      true
    );

    // Tepian batu, semak, pagar bambu, & semak belakang: builder yang sama dengan gang samping kos.
    const alley = new THREE.Group();
    const decorHost: GangAlleyDressingHost = {
      scene: alley,
      mat: (color, roughness = 0.78, map) => new THREE.MeshStandardMaterial({ color, roughness, map: map ?? null }),
    };
    buildGangAlleyDressing(decorHost, MARKET_ALLEY_DRESSING);
    for (const child of alley.children) {
      if (child instanceof THREE.Group) batchRigidChildren(child);
    }
    batchRigidChildren(alley);
    trimMarketAssembly(alley);
    this.scene.add(alley);

    // Dua tiang lentera kampung di sisi kiri gang (posisi & bahan sama dengan gang samping kos).
    const lampPostMat = this.gatePostMat;
    dressMarketWalk(g, MARKET_ALLEY_DRESSING);
    for (const lz of [2.6, -2.6]) {
      this.addBox(0.11, 2.25, 0.11, -1.32, 1.12, lz, lampPostMat, g, false, false);
      this.addBox(0.24, 0.28, 0.24, -1.32, 2.35, lz, this.lampBulbMat, g, false, false);
      // Tiang lentera solid supaya tidak bisa ditembus saat menyusuri gang.
      this.colliders.push({
        minX: cx - 1.44,
        maxX: cx - 1.2,
        minZ: lz - 0.12,
        maxZ: lz + 0.12,
        floor: 1,
      });
    }
    batchRigidChildren(g);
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
    const gardenGate = buildGangGate(this.scene, {
      x: cx,
      z: -5.5,
      title: '↑ KEBUN & DANAU',
      subtitle: 'Tanam Sayur & Mancing',
      lamps: false,
      signGlow: 0.52,
    });
    dressMarketGate(gardenGate, [-1.32, 1.32]);
    batchRigidChildren(gardenGate);
    trimMarketAssembly(gardenGate);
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
    this.stringBulbMat = new THREE.MeshStandardMaterial({
      color: 0xffb458,
      emissive: 0xff8a31,
      emissiveIntensity: 0.15,
      roughness: 0.25,
    });
    this.stringBulbMat.userData.mutable = true;

    this.street = streetDecor(this.scene, this.lampBulbMat, this.lampGlowDiscMat, this.stringBulbMat);
  }

  private buildRainPuddles(): void {
    const puddleTex = makePuddleTexture();
    this.puddleMat = new THREE.MeshStandardMaterial({
      map: puddleTex,
      color: 0xb1d8e5, emissive: 0x486b82, emissiveIntensity: 0.48,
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
    this.ripples = addRipples(this.puddleGroup);
    // Non-overlapping puddles use one plane and one material; keep the ripple centres.
    const puddles = new THREE.InstancedMesh(geo, this.puddleMat, spots.length);
    for (let i = 0; i < spots.length; i++) {
      const plane = this.puddleGroup.children[0];
      plane.updateMatrix();
      puddles.setMatrixAt(i, plane.matrix);
      plane.removeFromParent();
    }
    this.puddleGroup.add(puddles);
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
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPosArr, 3).setUsage(THREE.DynamicDrawUsage));
    const rainMat = new THREE.PointsMaterial({
      map: rainStreak(),
      color: 0xcbe8ff,
      size: 0.32,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

  }

  /** Penjual datang saat tokonya buka, pulang saat tutup; papan "TUTUP" tampil saat tutup. */
  private syncMarketOpenHours(timeOfDay: number): void {
    if (!Number.isFinite(timeOfDay)) return;
    const normalized = ((timeOfDay % 24) + 24) % 24;
    const minute = Math.floor(normalized * 60);
    if (minute === this.lastMarketOpenMinute) return;
    this.lastMarketOpenMinute = minute;
    this.villagers.syncOpenHours(normalized);
  }

  public syncLighting(timeOfDay: number, weather: LeftLotWeather = 'sunny', day = 1): void {
    this.syncMarketOpenHours(timeOfDay);
    this.traffic.syncSchedule(timeOfDay, weather === 'rain');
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
    const isCloudy = weather === 'cloudy';
    const isNight = timeOfDay < 5.5 || timeOfDay >= 19.0;
    const isDusk = !isNight && (timeOfDay < 7.0 || timeOfDay >= 16.5);

    if (isNight) {
      this.skyColor.setHex(isCloudy ? 0x263858 : isRain ? 0x1d2b45 : 0x1f3054);
      this.fogColor.setHex(isCloudy ? 0x33486c : isRain ? 0x253552 : 0x293d64);
      this.sunColor.setHex(0xbcd6ff);
      this.hemiSky.setHex(0x88b2ea);
      this.hemiGround.setHex(0x4a5568);
      this.sunLight.intensity = isRain ? 0.72 : 0.85;
      this.hemiLight.intensity = isRain ? 1.05 : 1.18;
    } else if (isDusk) {
      this.skyColor.setHex(isRain ? 0x76869c : isCloudy ? 0xa5b1b7 : 0xf4a97a);
      this.fogColor.setHex(isRain ? 0x8998ad : isCloudy ? 0xc8d8ea : 0xf6c29f);
      this.sunColor.setHex(isRain ? 0xdde6f2 : 0xffcb94);
      this.hemiSky.setHex(isRain ? 0xa3b3c6 : 0xffd1a8);
      this.hemiGround.setHex(0x5b6470);
      this.sunLight.intensity = isRain ? 0.82 : 1.08;
      this.hemiLight.intensity = 0.92;
    } else {
      this.skyColor.setHex(isRain ? 0x8ea4bc : isCloudy ? 0xa8b8bd : 0xa4d9ef);
      this.fogColor.setHex(isRain ? 0xa1b5ca : isCloudy ? 0xb9c8cc : 0xc5e3ee);
      this.sunColor.setHex(isRain ? 0xe5eef8 : 0xfff4dd);
      this.hemiSky.setHex(isRain ? 0xb8cade : 0xa3daff);
      this.hemiGround.setHex(isRain ? 0x5f6b76 : 0x967e68);
      this.sunLight.intensity = isRain ? 0.92 : isCloudy ? 1.15 : 1.42;
      this.hemiLight.intensity = isRain ? 0.98 : 1.05;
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
      // No direct light at zero intensity. Keep the same lights for rain and dusk.
      this.nightPointLights[i].visible = lampIntensity > 0;
    }
    this.lampBulbMat.emissiveIntensity = isNight ? 2.35 : isDusk ? 1.45 : isRain ? 1.3 : 0.08;
    // Glow genangan cahaya hanya saat lampu benar-benar menyala (senja/malam), bukan siang hujan.
    this.lampGlowDiscMat.visible = isNight || isDusk;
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
    // Disamakan persis dengan jalan raya depan kos (RainWetness saat basah penuh: aspal
    // digelapkan & dibuat kilap; saat kering/salju kembali putih & doff).
    this.asphaltMat.roughness = isRain ? 0.2 : 0.92;
    this.asphaltMat.metalness = isRain ? 0.27 : 0.03;
    if (isRain) {
      this.asphaltMat.color.setRGB(0.7, 0.73, 0.79);
    } else {
      this.asphaltMat.color.setRGB(1, 1, 1);
    }
    this.exteriorWetness.sync(isRain);
    this.sidewalkMat.roughness = isRain ? 0.32 : 0.86;
    this.sidewalkMat.color.setHex(isRain ? 0xd9dee6 : 0xffffff);
    this.sidewalkSouthMat.roughness = isRain ? 0.32 : 0.86;
    this.sidewalkSouthMat.color.setHex(isRain ? 0xd9dee6 : 0xffffff);
    this.grassMat.color.setHex(getSeasonGrassTint(safeDay, weather));
    this.puddleGroup.visible = isRain && this.weatherFxEnabled;
    this.puddleMat.opacity = isRain ? 0.55 : 0;

    this.roofSnowCaps.visible = false;
    // Dedaunan & tutup salju pohon pasar mengikuti musim yang sama dengan pohon kos.
    this.applyCurrentTreeSeason();
    const seasonId = getSeasonForDay(safeDay).id;
    if (seasonId !== this.plantScatterSeason) {
      this.plantScatterSeason = seasonId;
      void this.plantScatter.setSeason(seasonId);
    }
    this.rainPoints.visible = isRain && this.weatherFxEnabled;
    this.ripples.mesh.visible = this.rainPoints.visible;
    this.villagers.setRaining(isRain);
  }

  /** Opsi "Efek cuaca" OFF: sembunyikan hujan & salju pasar (mekanik tetap jalan). */
  public setWeatherFxEnabled(enabled: boolean): void {
    this.weatherFxEnabled = enabled;
    if (!enabled) {
      this.rainPoints.visible = false;
      this.puddleGroup.visible = false;
      this.ripples.mesh.visible = false;
      this.roofSnowCaps.visible = false;
      this.plantShadows.invalidate();
      for (let i = 0; i < this.treeSnowCaps.length; i++) {
        this.treeSnowCaps[i].visible = false;
      }
    } else {
      this.activeWeather = 'sunny';
    }
    // Paksa syncLighting berikutnya menerapkan ulang tampilan cuaca/musim (partikel, atap, & pohon).
    this.lastSyncedWeather = null;
  }

  /** Ketinggian permukaan yang dipijak Juragan di Pasar RT 04: trotoar, patio, & gang (nol alokasi). */
  public getGroundY(x: number, z: number): number {
    return getMarketGroundY(x, z);
  }

  public update(dt: number, playerPos?: { readonly x: number; readonly z: number }, camera?: THREE.Camera): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const safeDt = dt < 0.2 ? dt : 0.016;
    this.animPhase += safeDt;

    // Warga & pedagang pasar: animasi jalan/idle + mondar-mandir di trotoar.
    this.villagers.update(safeDt, playerPos, camera);

    // Umbul-umbul berkibar pelan tertiup angin (nol alokasi)
    this.street.update(this.animPhase);

    // Kendaraan pasar mengikuti aturan jalan raya KosKita: rem mendadak + balon omelan,
    // berhenti ramah di zebra cross, antre, klakson saat Juragan nyebrang, & collider solid.
    this.traffic.update(safeDt, playerPos, camera);

    if (this.activeWeather === 'rain' && this.rainPoints.visible) {
      this.ripples.update(this.animPhase);
      const fall = safeDt * 15.5;
      const windX = safeDt * 1.45;
      const activeRain = activePointCount(this.rainPoints);
      for (let i = 0; i < activeRain; i++) {
        const idx = i * 3;
        let x = this.rainPosArr[idx] - windX;
        if (x < -22) x += 44;
        let y = this.rainPosArr[idx + 1] - fall;
        if (y < 0.1) y = 14.5;
        this.rainPosArr[idx] = x;
        this.rainPosArr[idx + 1] = y;
      }
      updateParticleBuffer(this.rainPoints.geometry.attributes.position as THREE.BufferAttribute, this.rainPoints.geometry.drawRange.count);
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
    const bracketMat = new THREE.MeshStandardMaterial({ color: 0x935837, roughness: 0.55, metalness: 0.08 });
    const bannerGeo = new THREE.BoxGeometry(0.06, PROMO_BANNER_HEIGHT, PROMO_BANNER_WIDTH);
    const armGeo = new THREE.BoxGeometry(0.07, 0.07, PROMO_BANNER_WIDTH - 0.12);
    const hangerGeo = new THREE.BoxGeometry(0.035, 0.16, 0.035);
    const armLen = PROMO_BANNER_WIDTH - 0.12;
    const armOffset = 0.04 + PROMO_BANNER_WIDTH / 2;
    const hangerOffsetZ = PROMO_BANNER_WIDTH / 2 - 0.3;

    // Anchor mengikuti dinding lantai atas tiap ruko V4 setelah disejajarkan dengan trotoar.
    const placements: readonly {
      category: MarketPromoCategoryId;
      x: number;
      y: number;
      anchorZ: number;
      dirZ: 1 | -1;
    }[] = [
      { category: 'seed', x: -12.65, y: 4.3, anchorZ: getMarketShopPromoAnchorZ('seed'), dirZ: 1 },
      { category: 'fishing', x: -2.25, y: 4.3, anchorZ: getMarketShopPromoAnchorZ('fishing'), dirZ: 1 },
      { category: 'furniture', x: 8.15, y: 4.3, anchorZ: getMarketShopPromoAnchorZ('furniture'), dirZ: 1 },
      { category: 'electronics', x: 18.55, y: 4.3, anchorZ: getMarketShopPromoAnchorZ('electronics'), dirZ: 1 },
      { category: 'sanitation', x: -8.15, y: 4.9, anchorZ: getMarketShopPromoAnchorZ('sanitation'), dirZ: -1 },
      { category: 'decor_material', x: 3.35, y: 4.9, anchorZ: getMarketShopPromoAnchorZ('decor_material'), dirZ: -1 },
      { category: 'pet', x: 14.85, y: 4.9, anchorZ: getMarketShopPromoAnchorZ('pet'), dirZ: -1 },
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
      batchRigidChildren(group);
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
    this.disposed = true;
    if (this.villagers) this.villagers.dispose();
    this.instances.dispose();
    disposeObject3D(this.scene);
    this.plantScatter?.dispose();
    this.colliders.length = 0;
    this.interactables.length = 0;
    this.nightPointLights.length = 0;
    this.treeLeafMats.length = 0;
    this.treeSnowCaps.length = 0;
    this.exteriorWetness.clear();
    this.fallbackShops.length = 0;
    this.shopWindowMats.length = 0;
    this.shopSignMats.length = 0;
    this.street?.dispose();
    this.traffic?.dispose();
    this.promoBanners.length = 0;
    this.noticeMaterials.clear();
    this.entrances.length = 0;
  }
}
