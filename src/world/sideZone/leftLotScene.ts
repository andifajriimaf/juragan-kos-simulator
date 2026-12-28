import { sealStaticColliderPrefix } from '../staticColliderIndex.ts';
import { updateParticleBuffer } from '../particleBufferUpdate.ts';
import type { GardenCropId } from '../../types';
import { addLakeBatch, lakeStone, type Placement } from './lakeStaticDetails';
import { buildLakeApproachPath } from './lakeApproachPath';
import { buildMapHorizon, horizonGround } from '../mapHorizon.ts';
// Mini-Scene 3D "Lahan Kiri" (transisi pindah layar ala Harvest Moon dari portal ujung kiri trotoar).
// Dibangun sebagai THREE.Scene terpisah yang ringan & lazy-initialized agar saat pemain masuk ke sini,
// seluruh dunia 3D KosKita tidak perlu dirender — HP tetap adem dan nol risiko bug ke sistem Kos/WA.

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type {
  GameState,
  LeftLotExpansionPlotId,
  LeftLotExpansionState,
  LeftLotGardenState,
  LeftLotShippingBinState,
} from '../../types';
import { getDailyHotItem } from '../../game/sideZone/shippingBinRules';
import { makeCanvasTexture, tagInteractable } from '../kosUtils';
import { makeGrassTexture, makeRoofTexture, makeWallTexture, makeWoodTexture } from '../stylized';
import type { GraphicsPresetId } from '../../game/core/graphicsPreset';
import { applyGraphicsPresetToScene } from './sideZonePerf';
import { disposeObject3D } from '../disposeObject';
import { GardenPlotBuilder } from './gardenPlotBuilder';
import { GardenFieldDecor } from './gardenFieldDecor';
import { gardenFieldSpec, isGardenAreaCleared } from '../../game/sideZone/gardenField';
import { FishingPondBuilder, getDockWalkableY, type FishingAnimPhase } from './fishingPondBuilder';
import { ShippingBinBuilder } from './shippingBinBuilder';
import { EXPANSION_PLOT_PLACEMENTS, LeftLotExpansionBuilder } from './leftLotExpansionBuilder';
import { GardenActionAnimator, type GardenAnimTargetCallbacks } from './gardenActionAnimator';
import type { GardenActionKind } from '../../game/sideZone/gardenAnimState';
import { LightningStorm } from '../lightningStorm';
import { computeLeftLotStreetLampLevels } from './leftLotLighting';
import { batchLakeGate } from './lakeGateBatch';
import { buildKampungGateFrame } from './kampungGate';
import { makeGateSignTexture } from './gateSignBoard';
import { LeftLotTrees } from './leftLotTrees';
import { SeasonalPlantScatter } from '../seasonalPlantScatter';
import { getSeasonForDay } from '../../game/core/seasons';
import { buildLakeLanternBatch, type LakeLanternPlacement } from './lakeCozyDock';
import { LakeLightPool, activePointCount, lakeAmbientNear } from './lakeRenderPerf';

export interface ZoneWalkBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export type LeftLotWeather = 'sunny' | 'rain' | 'snow';

const RAIN_PARTICLE_COUNT = 260;
const SNOW_PARTICLE_COUNT = 180;
const POLLEN_PARTICLE_COUNT = 14;
const LIGHTNING_BOLT_POINTS = 6;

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
  return geo;
}

export class LeftLotZone {
  public readonly scene = new THREE.Scene();
  public readonly colliders: AABB[] = [];
  public readonly interactables: THREE.Object3D[] = [];
  /** Guntur lembut dipicu setelah kilatan petir saat hujan (jarak 0..1 & pan -0.7..0.7). */
  public onLightningThunder: ((distance: number, pan: number) => void) | null = null;
  public readonly walkBounds: ZoneWalkBounds = {
    minX: -12.8,
    maxX: 12.8,
    minZ: -20.35,
    maxZ: 19.2,
  };

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly skyColor = new THREE.Color(0x9bd3f7);
  private readonly fogColor = new THREE.Color(0xbce0f7);
  private readonly baseSkyColor = new THREE.Color(0x9bd3f7);
  private readonly baseFogColor = new THREE.Color(0xbce0f7);
  private readonly lightningFlashColor = new THREE.Color(0xcbdcff);
  private readonly sunColor = new THREE.Color(0xfff4dd);
  private readonly hemiSky = new THREE.Color(0x9fd7ff);
  private readonly hemiGround = new THREE.Color(0x557543);
  private baseSunIntensity = 1.45;
  private baseHemiIntensity = 0.95;
  private lastTimeOfDay = 10;
  private sparkleClock = 0;
  private lastLightningPower = 0;
  private readonly lightningStorm = new LightningStorm();
  private lightningBoltLine!: THREE.Line;
  private lightningBoltMat!: THREE.LineBasicMaterial;
  private lightningBoltPositions!: Float32Array;
  private lightningBoltPosAttr!: THREE.BufferAttribute;
  private readonly fog: THREE.Fog;
  private readonly gardenPlots: GardenPlotBuilder;
  private readonly gardenFieldDecor: GardenFieldDecor;
  private fieldLevel = 0;
  private readonly fishingPond: FishingPondBuilder;
  private readonly shippingBin: ShippingBinBuilder;
  private readonly expansionPlots: LeftLotExpansionBuilder;
  private readonly gardenAnimator: GardenActionAnimator;
  private readonly gardenAnimCallbacks: GardenAnimTargetCallbacks;
  private gravelPathTex: THREE.CanvasTexture | null = null;

  private grassMat!: THREE.MeshStandardMaterial;
  private pavingMat!: THREE.MeshStandardMaterial;
  private lampBulbMat!: THREE.MeshStandardMaterial;
  private lampGlowDiscMat!: THREE.MeshBasicMaterial;
  private lakeLights!: LakeLightPool;
  private roofMat!: THREE.MeshStandardMaterial;
  private roofSnowMat!: THREE.MeshStandardMaterial;
  private readonly roofSnowCaps = new THREE.Group();
  private readonly leftLotTrees: LeftLotTrees;
  private readonly plantScatter: SeasonalPlantScatter;
  private plantScatterSeason: string | null = null;
  private rainPoints!: THREE.Points;
  private snowPoints!: THREE.Points;
  private pollenPoints!: THREE.Points;
  private rainPositions!: Float32Array;
  private snowPositions!: Float32Array;
  private pollenBasePositions!: Float32Array;
  private pollenPositions!: Float32Array;
  private rainPosAttr!: THREE.BufferAttribute;
  private snowPosAttr!: THREE.BufferAttribute;
  private pollenPosAttr!: THREE.BufferAttribute;
  private pollenMat!: THREE.PointsMaterial;
  private activeWeather: LeftLotWeather = 'sunny';
  /** Opsi "Efek cuaca" (OPT-40): false = hujan/salju zona ini tidak digambar. */
  private weatherFxEnabled = true;
  private lastLightingBucket = -1;
  private snowPhase = 0;
  private rainWetness = 0;
  private snowCover = 0;

  constructor() {
    this.scene.background = this.skyColor;
    this.scene.userData.lakeOcclusionRevision = 0;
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

    // Satu tekstur plester & genteng dipakai ulang agar hemat memori HP.
    const plasterTex = makeWallTexture();
    const roofTex = makeRoofTexture(2, 1);
    this.roofMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.04,
      map: roofTex,
    });
    this.roofSnowCaps.name = 'left-lot-roof-snow-caps';
    this.roofSnowCaps.visible = false;
    this.scene.add(this.roofSnowCaps);

    // Material bohlam PJU dibuat lebih dulu agar lentera gantung gapura ikut menyala
    // bersama lampu jalan saat senja/malam/hujan (dikendalikan di syncLighting).
    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xffc857,
      emissiveIntensity: 0.12,
      roughness: 0.2,
    });
    this.lampGlowDiscMat = new THREE.MeshBasicMaterial({
      color: 0xffe4a0,
      transparent: true,
      opacity: 0,
      visible: false,
      depthWrite: false,
    });

    this.buildGroundAndVillagePath(plasterTex);
    this.buildEmptyLotFenceAndSign();
    this.buildReturnPortal();
    this.buildRoofSnowCaps();
    this.leftLotTrees = new LeftLotTrees(() => { this.scene.userData.lakeOcclusionRevision++; });
    this.scene.add(this.leftLotTrees.group);
    this.colliders.push(...this.leftLotTrees.colliders);
    this.plantScatter = new SeasonalPlantScatter(this.scene, 'danau');
    this.buildLotNatureDetails(plasterTex);
    this.buildGardenLanterns();
    this.buildWeatherParticles();
    this.buildLightningBolt();

    this.gardenPlots = new GardenPlotBuilder();
    this.scene.add(this.gardenPlots.group);
    this.gardenFieldDecor = new GardenFieldDecor();
    this.scene.add(this.gardenFieldDecor.group);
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

    this.expansionPlots = new LeftLotExpansionBuilder();
    this.scene.add(this.expansionPlots.group);
    // Expansion plots resize their bounds; field decor also adds/removes
    // colliders. Only the immutable prefix may enter the broadphase.
    sealStaticColliderPrefix(this.colliders);
    this.colliders.push(...this.expansionPlots.colliders);
    this.interactables.push(...this.expansionPlots.interactables);

    this.gardenAnimator = new GardenActionAnimator();
    this.scene.add(this.gardenAnimator.group);
    this.gardenAnimCallbacks = {
      onWaterWetness: (plotIndex, w) => this.gardenPlots.setWateringWetness(plotIndex, w),
      onSproutPopScale: (plotIndex, s) => this.gardenPlots.setSproutPopScale(plotIndex, s),
      onFinish: (plotIndex, kind) => {
        this.gardenPlots.resetPlotAnimOverrides(plotIndex);
        if (kind === 'water') {
          this.gardenPlots.setWateringWetness(plotIndex, 1);
        }
      },
    };
    this.syncGarden();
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
  private buildGroundAndVillagePath(plasterTex: THREE.Texture): void {
    const grassTex = makeGrassTexture(14, 12);
    this.grassMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 });
    const ground = new THREE.Mesh(horizonGround(76, 62), this.grassMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.04, 4);
    ground.receiveShadow = true;
    this.scene.add(ground);
    buildMapHorizon(this.scene, 'garden');

    // Badan jalan utama: tekstur jalan batu kerikil perkebunan yang padat & jelas butirannya (seamless)
    const gravelTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#9c8364';
      ctx.fillRect(0, 0, w, h);
      // Variasi tanah padat hangat di sela-sela kerikil
      for (let i = 0; i < 64; i++) {
        const px = (i * 83 + 19) % w;
        const py = (i * 131 + 37) % h;
        const rw = 42 + (i % 5) * 14;
        const rh = 20 + (i % 4) * 9;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(116, 92, 64, 0.28)' : 'rgba(182, 160, 130, 0.24)';
        ctx.fillRect(px, py, rw, rh);
        if (px + rw > w) ctx.fillRect(px - w, py, rw, rh);
      }
      // Lapisan batu kerikil perkebunan rapat (seamless wrap di tepi kanvas)
      const tones = ['#7d7469', '#948b7e', '#aba294', '#c2b9aa', '#6e655b', '#b5a38c'];
      const drawPebble = (x: number, y: number, rx: number, ry: number, rot: number, fill: string) => {
        ctx.fillStyle = 'rgba(48, 38, 28, 0.34)';
        ctx.beginPath();
        ctx.ellipse(x + 1.5, y + 1.8, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
        ctx.fill();
      };
      for (let i = 0; i < 720; i++) {
        const x = (i * 47 + (i % 11) * 29) % w;
        const y = (i * 73 + (i % 7) * 41) % h;
        const rx = 5.2 + (i % 5) * 2.1;
        const ry = 3.6 + ((i * 3) % 4) * 1.5;
        const rot = ((i * 19) % 31) * 0.1;
        const fill = tones[i % tones.length];
        drawPebble(x, y, rx, ry, rot, fill);
        if (x + rx > w) drawPebble(x - w, y, rx, ry, rot, fill);
        if (x - rx < 0) drawPebble(x + w, y, rx, ry, rot, fill);
        if (y + ry > h) drawPebble(x, y - h, rx, ry, rot, fill);
        if (y - ry < 0) drawPebble(x, y + h, rx, ry, rot, fill);
      }
    });
    gravelTex.wrapS = THREE.RepeatWrapping;
    gravelTex.wrapT = THREE.RepeatWrapping;
    gravelTex.repeat.set(11, 1.8);
    this.gravelPathTex = gravelTex;

    // Badan jalan batu kerikil perkebunan Z = 5.0..10.6 (permukaan atas Y = +0.03, jelas di atas rumput -0.04)
    this.pavingMat = new THREE.MeshStandardMaterial({ map: gravelTex, roughness: 0.94 });
    this.addBox(64, 0.06, 5.6, 0, 0.0, 7.8, this.pavingMat, this.scene, false, true);

    // Bahu jalan tanah perkebunan rapi tanpa batu-batu menumpuk di pinggir jalan (nol z-fighting)
    const shoulderMat = new THREE.MeshStandardMaterial({ color: 0x9c7f5b, roughness: 0.97, map: plasterTex });
    this.addBox(64, 0.04, 0.4, 0, -0.015, 4.8, shoulderMat, this.scene, false, true);
    this.addBox(64, 0.04, 0.6, 0, -0.015, 10.9, shoulderMat, this.scene, false, true);

    // Border batu tepi jalan masuk (rapi, senada gang kampung)
    const borderMat = new THREE.MeshStandardMaterial({ color: 0xb8aa96, roughness: 0.92, map: plasterTex });
    const border: Placement[] = [];
    for (const side of [-1, 1]) {
      const edgeX = side * 2.95;
      for (let z = 1.8; z <= 10.3; z += 0.62) {
        const wobble = ((Math.abs(z * 13 + side * 7) % 5) - 2) * 0.025;
        const w = 0.24 + (Math.abs((z * 9) | 0) % 3) * 0.03;
        border.push([edgeX + wobble, 0.035, z, w, 0.11, 0.32, z * side]);
      }
    }
    addLakeBatch(this.scene, lakeStone(), borderMat, border, false);
    // Jalur batu kali cozy menuju ramp, masih satu batch tanpa collider baru.
    this.scene.add(buildLakeApproachPath());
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
    // Area masuk kerikil menyatu mulus dengan badan jalan kerikil utama (Z = 1.6..5.0, nol strip aspal abu-abu)
    this.addBox(5.6, 0.04, 3.4, 0, 0.0, 3.3, this.pavingMat, this.scene, false, true);

    // Pagar kayu keliling lahan (x = -12.4..9.4, z = -8.8..4.65) dengan pintu terbuka x = -2.8..2.8
    const rails: Placement[] = [];
    const posts: Placement[] = [];
    const caps: Placement[] = [];
    const addFenceSpan = (x1: number, z1: number, x2: number, z2: number) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;
      const horiz = Math.abs(dx) >= Math.abs(dz);
      const w = horiz ? len : 0.09;
      const d = horiz ? 0.09 : len;
      rails.push([cx, 0.72, cz, w, 0.11, d], [cx, 0.36, cz, w, 0.11, d]);
      const steps = Math.max(1, Math.round(len / 2.6));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = x1 + dx * t;
        const pz = z1 + dz * t;
        if (posts.some(([x, , z]) => Math.hypot(x - px, z - pz) < 0.001)) continue;
        posts.push([px, 0.51, pz]);
        caps.push([px, 1.055, pz]);
      }
      this.colliders.push({
        minX: Math.min(x1, x2) - 0.14,
        maxX: Math.max(x1, x2) + 0.14,
        minZ: Math.min(z1, z2) - 0.14,
        maxZ: Math.max(z1, z2) + 0.14,
        floor: 1,
      });
    };

    // Pagar kayu memagari sisi barat, selatan (kiri & tepi gerbang), dan utara area kebun,
    // lalu terbuka alami menghadap Danau Pancing penuh di sisi timur-utara.
    addFenceSpan(-12.4, 4.65, -2.8, 4.65);
    addFenceSpan(2.8, 4.65, 5.1, 4.65);
    addFenceSpan(-12.4, -8.8, -12.4, 4.65);

    addLakeBatch(this.scene, new THREE.BoxGeometry(), woodMat, rails);
    addLakeBatch(this.scene, new THREE.CylinderGeometry(0.085, 0.1, 1.02, 8), postMat, posts);
    addLakeBatch(this.scene, new THREE.CylinderGeometry(0.07, 0.125, 0.09, 8), woodMat, caps);

    // Papan nama kayu cozy di samping pintu masuk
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
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('KEBUN & DANAU', w / 2, 74);
      ctx.fillStyle = '#44403c';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText('TANAM SAYUR & MANCING', w / 2, 128);
      // Sentuhan daun kecil di bawah teks
      ctx.strokeStyle = 'rgba(101, 163, 13, 0.65)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(w / 2 - 22, 158);
      ctx.quadraticCurveTo(w / 2, 142, w / 2 + 22, 158);
      ctx.stroke();
    });
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.75 });
    const signGroup = new THREE.Group();
    signGroup.position.set(3.85, 0, 3.85);
    addLakeBatch(signGroup, new THREE.BoxGeometry(0.12, 1.45, 0.12), postMat,
      [[-0.75, 0.72, 0], [0.75, 0.72, 0]]);
    addLakeBatch(signGroup, new THREE.BoxGeometry(0.18, 0.06, 0.18), woodMat,
      [[-0.75, 1.47, 0], [0.75, 1.47, 0]]);
    this.addBox(1.85, 0.92, 0.1, 0, 1.25, 0, signMat, signGroup, true, true);
    // Bingkai kayu di sekeliling papan
    this.addBox(2.05, 0.09, 0.13, 0, 1.75, 0, woodMat, signGroup, true, true);
    this.addBox(2.05, 0.09, 0.13, 0, 0.75, 0, woodMat, signGroup, true, true);
    this.addBox(0.09, 1.09, 0.13, -0.98, 1.25, 0, woodMat, signGroup, true, true);
    this.addBox(0.09, 1.09, 0.13, 0.98, 1.25, 0, woodMat, signGroup, true, true);
    // Atap genteng kecil peneduh papan nama (ikut basah saat hujan & bersalju saat salju)
    const signRoofFront = this.addBox(2.26, 0.08, 0.42, 0, 1.9, 0.17, this.roofMat, signGroup, true, true);
    signRoofFront.rotation.x = 0.28;
    const signRoofBack = this.addBox(2.26, 0.08, 0.42, 0, 1.9, -0.17, this.roofMat, signGroup, true, true);
    signRoofBack.rotation.x = -0.28;
    this.scene.add(signGroup);
  }

  private buildReturnPortal(): void {
    const woodPostMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      map: makeWoodTexture('#6b4423', '#452a15'),
    });
    const woodBeamMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      map: makeWoodTexture('#8a5a34', '#5e3c1e'),
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      map: makeWoodTexture('#4c2d17', '#2f1a0b'),
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      map: makeWallTexture(),
    });
    const gateMaterials = {
      post: woodPostMat,
      beam: woodBeamMat,
      roof: this.roofMat,
      darkWood: darkWoodMat,
      stone: stoneMat,
      bulb: this.lampBulbMat,
    };

    // Gapura kayu kampung di ujung kanan gang menuju KosKita (x = +13.5)
    const rx = 13.5;
    const kosGate = buildKampungGateFrame({
      scene: this.scene,
      x: rx,
      z: 7.8,
      rotY: Math.PI / 2,
      span: 5.7,
      beamLength: 6.2,
      roofLength: 6.55,
      materials: gateMaterials,
      sign: { offsetX: 0, z: -0.18, y: 3.15, width: 4.4, height: 0.72 },
    });
    batchLakeGate(kosGate);

    // Papan penunjuk arah "KOSKITA →" panjang & rata tengah gapura, menghadap Lahan Kiri
    const returnSignTex = makeGateSignTexture(4.4, 0.72, { title: 'KOSKITA  →' });
    const returnSignMat = new THREE.MeshStandardMaterial({ map: returnSignTex, roughness: 0.68 });
    const rg = new THREE.Group();
    rg.position.set(rx, 0, 0);
    this.addBox(0.12, 0.72, 4.4, -0.18, 3.15, 7.8, returnSignMat, rg, false, false);
    this.scene.add(rg);

    // Trigger interaktif untuk pulang ke KosKita: pita tipis di ambang gapura (bukan menyapu jalan).
    const triggerMat = new THREE.MeshBasicMaterial({ visible: false });
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.4, 5.4), triggerMat);
    trigger.position.set(rx - 1.05, 1.2, 7.8);
    tagInteractable(trigger, { id: 'zone_portal_kos', kind: 'zone_portal_kos', label: 'Pulang ke KosKita →' });
    this.scene.add(trigger);
    this.interactables.push(trigger);

    // Gapura kayu kampung di ujung kiri gang menuju Pasar Kampung RT 04 (x = -13.5).
    // Dicerminkan 180° dari gapura "KOSKITA →" supaya bentuk, tiang, atap genteng, & papan arahnya identik.
    const lx = -13.5;
    const marketGate = buildKampungGateFrame({
      scene: this.scene,
      x: lx,
      z: 7.8,
      rotY: -Math.PI / 2,
      span: 5.7,
      beamLength: 6.2,
      roofLength: 6.55,
      materials: gateMaterials,
      sign: { offsetX: 0, z: -0.18, y: 3.15, width: 4.4, height: 0.72 },
    });
    batchLakeGate(marketGate);

    // Papan penunjuk arah "← PASAR" panjang & rata tengah gapura, menghadap Lahan Kiri
    // (gaya sama persis dengan papan "KOSKITA →")
    const pasarSignTex = makeGateSignTexture(4.4, 0.72, { title: '←  PASAR' });
    const pasarSignMat = new THREE.MeshStandardMaterial({ map: pasarSignTex, roughness: 0.68 });
    const lg = new THREE.Group();
    lg.position.set(lx, 0, 0);
    this.addBox(0.12, 0.72, 4.4, 0.18, 3.15, 7.8, pasarSignMat, lg, false, false);
    this.scene.add(lg);

    // Trigger interaktif menuju Pasar Kampung RT 04 lewat gang kecilnya: pita tipis di ambang gapura barat.
    const pasarTrigger = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.3, 5.4), triggerMat);
    pasarTrigger.position.set(lx + 1.05, 1.15, 7.8);
    tagInteractable(pasarTrigger, {
      id: 'zone_portal_market_west',
      kind: 'zone_portal_market_west',
      label: '← Pasar Kampung RT 04 (lewat Gang Kecil)',
    });
    this.scene.add(pasarTrigger);
    this.interactables.push(pasarTrigger);
  }

  /** Tutup salju lembut di genteng gapura & atap papan nama (nol z-fighting, fade halus). */
  private buildRoofSnowCaps(): void {
    this.roofSnowMat = new THREE.MeshStandardMaterial({
      color: 0xeef6ff,
      roughness: 0.92,
      transparent: true,
      opacity: 0,
    });
    const snowMat = this.roofSnowMat;
    // Salju di kedua lereng genteng gapura (x = 13.5, z = 7.8, terpisah +0.075 m dari genteng)
    const gateWestSnow = this.addBox(0.84, 0.06, 6.48, 13.5 - 0.38, 4.415, 7.8, snowMat, this.roofSnowCaps, false, true);
    gateWestSnow.rotation.z = 0.3;
    const gateEastSnow = this.addBox(0.84, 0.06, 6.48, 13.5 + 0.38, 4.415, 7.8, snowMat, this.roofSnowCaps, false, true);
    gateEastSnow.rotation.z = -0.3;
    const gateRidgeSnow = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 6.4, 4, 8), snowMat);
    gateRidgeSnow.rotation.x = Math.PI / 2;
    gateRidgeSnow.position.set(13.5, 4.59, 7.8);
    gateRidgeSnow.receiveShadow = true;
    this.roofSnowCaps.add(gateRidgeSnow);

    // Salju di kedua lereng genteng gapura Pasar (x = -13.5, z = 7.8, cermin gapura KOSKITA)
    const pasarSnowA = this.addBox(0.84, 0.06, 6.48, -13.5 - 0.38, 4.415, 7.8, snowMat, this.roofSnowCaps, false, true);
    pasarSnowA.rotation.z = 0.3;
    const pasarSnowB = this.addBox(0.84, 0.06, 6.48, -13.5 + 0.38, 4.415, 7.8, snowMat, this.roofSnowCaps, false, true);
    pasarSnowB.rotation.z = -0.3;
    const pasarRidgeSnow = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 6.4, 4, 8), snowMat);
    pasarRidgeSnow.rotation.x = Math.PI / 2;
    pasarRidgeSnow.position.set(-13.5, 4.59, 7.8);
    pasarRidgeSnow.receiveShadow = true;
    this.roofSnowCaps.add(pasarRidgeSnow);

    // Salju di atap genteng papan nama "LAHAN KIRI" (x = 3.85, z = 3.85)
    const signFrontSnow = this.addBox(2.24, 0.055, 0.4, 3.85, 1.97, 3.85 + 0.19, snowMat, this.roofSnowCaps, false, true);
    signFrontSnow.rotation.x = 0.28;
    const signBackSnow = this.addBox(2.24, 0.055, 0.4, 3.85, 1.97, 3.85 - 0.19, snowMat, this.roofSnowCaps, false, true);
    signBackSnow.rotation.x = -0.28;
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

    // Tepi dalam pagar: hindari bedeng kebun, danau/dermaga pancing, jalan masuk kerikil, batu pijakan, & papan nama.
    const inGardenBed = (x: number, z: number) =>
      (Math.abs(x + 5.2) < 1.95 || Math.abs(x - 1.6) < 1.95) &&
      (Math.abs(z + 0.4) < 1.3 || Math.abs(z + 4.8) < 1.3);
    const inFishingLake = (x: number, z: number) => x > 4.45 && z < 4.45;
    const onSteppingStones = (x: number, z: number) =>
      x > -0.2 && x < 4.75 && z > -2.35 && z < 1.4;
    scatter(110, -12.0, 4.6, -8.4, 4.2, (x, z) => {
      if (Math.abs(x) < 3.3 && z > 1.1) return false;
      if (Math.abs(x - 3.85) < 1.4 && Math.abs(z - 3.85) < 0.8) return false;
      // Area kotak panen (shipping bin) di kiri pintu masuk
      if (x > -4.4 && x < -1.9 && z > 2.5 && z < 4.0) return false;
      if (inGardenBed(x, z) || inFishingLake(x, z) || onSteppingStones(x, z)) return false;
      return true;
    });
    // Padang rumput belakang pagar sisi kebun (kecuali danau luas di sisi timur) & seberang jalan gang.
    scatter(60, -19, 4.5, -15.5, -9.6, () => true);
    // Kelilingi lahan ekspansi yang bisa memanjang ke belakang (sampai Z = 18.7 saat Lv.3) agar rumput tidak menembus tanah.
    scatter(55, -19, 15, 17.9, 21.8, (x, z) => !(x > -11.5 && x < 11.5 && z < 19.0));
    scatter(30, -17.5, -13.4, -8.5, 4.4, () => true);

    const inst = new THREE.InstancedMesh(bladeGeo, tuftMat, positions.length);
    inst.name = 'left-lot-wild-grass';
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
    inst.computeBoundingSphere();
    this.scene.add(inst);

    // Batu alam rendah di tepi lahan — satu geometri & satu material bersama.
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x8f938d,
      roughness: 0.95,
      map: plasterTex,
    });
    const rockSpots: readonly [number, number, number, number, number][] = [
      [-13.9, -9.5, 0.55, 0.34, 0.46],
      [-14.2, 1.6, 0.42, 0.26, 0.38],
      [-6.6, -10.6, 0.5, 0.3, 0.44],
      [2.4, -11.0, 0.42, 0.26, 0.36],
      [6.8, 19.6, 0.45, 0.27, 0.38],
      [-15.3, 19.6, 0.55, 0.34, 0.45],
      [-10.2, 19.45, 0.38, 0.24, 0.34],
    ];
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
    rocks.name = 'left-lot-rocks';
    for (let i = 0; i < rockSpots.length; i++) {
      const [x, z, sx, sy, sz] = rockSpots[i];
      scratch.position.set(x, sy * 0.82, z);
      scratch.rotation.set(0, i * 1.31, 0);
      scratch.scale.set(sx, sy, sz);
      scratch.updateMatrix();
      rocks.setMatrixAt(i, scratch.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    this.scene.add(rocks);
  }

  /** Partikel hujan & salju ringan dengan buffer pre-allocated (nol alokasi di update). */
  /** Lampu jalan tinggi (PJU kampung) + piringan pendar tanah + 3 PointLight persisten (nol shadow, nol shader recompile). */
  private buildGardenLanterns(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.58, metalness: 0.35 });
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

    // 6 tiang lampu jalan tinggi (4.4 m) di sepanjang jalan kerikil, depan kebun/Kotak Kirim, & tepi dermaga
    // [x, z, armDirX, armDirZ]
    const streetLampSpots: readonly [number, number, number, number][] = [
      [10.2, 4.75, 0, 1],
      [3.2, 4.75, 0, 1],
      [-4.6, 4.75, 0, 1],
      [-11.2, 4.75, 0, 1],
      [-1.8, 0.9, 0, -1],
      [4.88, -0.86, 1, 0],
    ];
    const glowGeo = new THREE.CircleGeometry(2.6, 16);
    const cozyLamps: LakeLanternPlacement[] = [];
    const glows: Placement[] = [];
    for (const [lx, lz, dx, dz] of streetLampSpots) {
      if ((lx === 4.88 && lz === -0.86) || lx === -1.8 || lx === -11.2 || lx === -4.6) {
        cozyLamps.push([lx, 0, lz]);
        glows.push([lx, 0.048, lz]);
        continue;
      }
      // Pondasi & tiang PJU tinggi 4.4 m
      this.addBox(0.32, 0.34, 0.32, lx, 0.17, lz, baseMat, this.scene, false, false);
      this.addBox(0.11, 4.35, 0.11, lx, 2.2, lz, poleMat, this.scene, false, false);
      // Lengan lengkung horizontal ke arah jalan / kebun / danau
      const hx = lx + dx * 0.65;
      const hz = lz + dz * 0.65;
      this.addBox(
        dx !== 0 ? 0.85 : 0.08,
        0.08,
        dz !== 0 ? 0.85 : 0.08,
        lx + dx * 0.38,
        4.32,
        lz + dz * 0.38,
        poleMat,
        this.scene,
        false,
        false
      );
      // Kap & lampu jalan terang
      this.addBox(0.48, 0.1, 0.32, hx, 4.34, hz, capMat, this.scene, false, false);
      this.addBox(0.4, 0.12, 0.24, hx, 4.24, hz, this.lampBulbMat, this.scene, false, false);
      // Pendar cahaya hangat lembut di atas permukaan tanah (Y = 0.048 > jalan 0.03 -> nol z-fighting)
      glows.push([hx, 0.048, hz]);
    }
    this.scene.add(buildLakeLanternBatch(this.lampBulbMat, cozyLamps));
    glowGeo.rotateX(-Math.PI / 2);
    const glowBatch = addLakeBatch(this.scene, glowGeo, this.lampGlowDiscMat, glows, false);
    glowBatch.receiveShadow = false;

    // Lampu taman pendek di sisi jalan masuk kebun & bahu utara jalan kerikil (di luar badan jalan z = 5.0..10.6)
    const gardenPostMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.86, map: makeWoodTexture('#7a4a26', '#553018') });
    const gardenLampCapMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
    // Group each row separately so the other row can still be culled.
    for (const z of [2.6, 10.9]) {
      addLakeBatch(this.scene, new THREE.BoxGeometry(0.1, 1.1, 0.1), gardenPostMat,
        [[-3.35, 0.55, z], [3.35, 0.55, z]]);
      const bulbs = addLakeBatch(this.scene, new THREE.BoxGeometry(0.2, 0.16, 0.2), this.lampBulbMat,
        [[-3.35, 1.16, z], [3.35, 1.16, z]], false);
      const caps = addLakeBatch(this.scene, new THREE.BoxGeometry(0.28, 0.06, 0.28), gardenLampCapMat,
        [[-3.35, 1.28, z], [3.35, 1.28, z]], false);
      bulbs.receiveShadow = caps.receiveShadow = false;
    }

    // 3 PointLight persisten jangkauan luas (selalu ada sejak awal, hanya .intensity diubah di syncLighting)
    const lightCoords: readonly [number, number, number, number][] = [
      [7.2, 4.5, 6.2, 36],
      [-4.2, 4.5, 2.2, 38],
      [4.5, 4.3, -2.0, 34],
      [0, 2.2, 3.2, 14],
      [0, 2.2, 9.0, 14],
    ];
    this.lakeLights = new LakeLightPool(this.scene, lightCoords);
  }

  private buildWeatherParticles(): void {
    this.rainPositions = new Float32Array(RAIN_PARTICLE_COUNT * 3);
    for (let i = 0; i < RAIN_PARTICLE_COUNT; i++) {
      this.rainPositions[i * 3] = ((i * 37) % 320) / 10 - 16;
      this.rainPositions[i * 3 + 1] = ((i * 53) % 130) / 10 + 0.4;
      this.rainPositions[i * 3 + 2] = ((i * 71) % 290) / 10 - 11;
    }
    const rainGeo = new THREE.BufferGeometry();
    this.rainPosAttr = new THREE.BufferAttribute(this.rainPositions, 3).setUsage(THREE.DynamicDrawUsage);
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
    this.snowPosAttr = new THREE.BufferAttribute(this.snowPositions, 3).setUsage(THREE.DynamicDrawUsage);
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

    // 14 partikel serbuk sari keemasan (sun motes, 1 draw call, zero-alloc) di atas 4 bedeng subur & lahan ekspansi
    this.pollenBasePositions = new Float32Array(POLLEN_PARTICLE_COUNT * 3);
    this.pollenPositions = new Float32Array(POLLEN_PARTICLE_COUNT * 3);
    const pollenAnchors: readonly [number, number, number][] = [
      // 8 titik di atas 4 bedeng subur ([-5.2/-0.4], [1.6/-0.4], [-5.2/-4.8], [1.6/-4.8])
      [-5.9, 0.85, -0.7],
      [-4.4, 1.35, 0.1],
      [0.8, 0.95, -0.9],
      [2.3, 1.5, 0.2],
      [-5.8, 1.1, -5.2],
      [-4.5, 1.65, -4.3],
      [0.9, 1.0, -5.3],
      [2.4, 1.55, -4.2],
      // 6 titik di sekitar lahan ekspansi lebar ([0, 13.0])
      [-6.8, 1.2, 12.1],
      [-5.1, 1.85, 13.4],
      [-3.5, 1.05, 14.2],
      [3.6, 1.15, 12.3],
      [5.3, 1.7, 13.6],
      [6.7, 0.95, 14.1],
    ];
    for (let i = 0; i < POLLEN_PARTICLE_COUNT; i++) {
      const [px, py, pz] = pollenAnchors[i];
      const idx = i * 3;
      this.pollenBasePositions[idx] = px;
      this.pollenBasePositions[idx + 1] = py;
      this.pollenBasePositions[idx + 2] = pz;
      this.pollenPositions[idx] = px;
      this.pollenPositions[idx + 1] = py;
      this.pollenPositions[idx + 2] = pz;
    }
    const pollenGeo = new THREE.BufferGeometry();
    this.pollenPosAttr = new THREE.BufferAttribute(this.pollenPositions, 3).setUsage(THREE.DynamicDrawUsage);
    pollenGeo.setAttribute('position', this.pollenPosAttr);
    this.pollenMat = new THREE.PointsMaterial({
      color: 0xfde68a,
      size: 0.16,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.pollenPoints = new THREE.Points(pollenGeo, this.pollenMat);
    this.pollenPoints.name = 'left-lot-pollen-motes';
    this.pollenPoints.visible = false;
    this.pollenPoints.frustumCulled = false;
    this.scene.add(this.pollenPoints);
  }

  /** Tampilkan serbuk sari keemasan hanya saat pagi/sore cerah (otomatis hilang saat hujan, salju, siang terik, atau malam). */
  private syncPollenVisibility(): void {
    const h = this.lastTimeOfDay;
    const isMorningOrAfternoon = (h >= 6.0 && h < 10.5) || (h >= 15.0 && h < 18.6);
    const active = this.activeWeather === 'sunny' && isMorningOrAfternoon;
    this.pollenPoints.visible = active;
    if (active) {
      let fade = 1;
      if (h < 7.0) fade = Math.max(0.25, h - 6.0);
      else if (h > 9.5 && h < 10.5) fade = Math.max(0.25, 10.5 - h);
      else if (h >= 15.0 && h < 16.0) fade = Math.max(0.25, h - 15.0);
      else if (h > 17.6) fade = Math.max(0.25, 18.6 - h);
      this.pollenMat.opacity = 0.76 * fade;
    }
  }

  public isPollenVisible(): boolean {
    return this.pollenPoints.visible;
  }

  /** Terapkan 3 Preset Grafis (Hemat / Standar / Tinggi) ke Lahan Usaha (shadow, partikel, fog, envMap). */
  public setGraphicsPreset(preset: GraphicsPresetId, envMap?: THREE.Texture | null, isMobile = false): void {
    applyGraphicsPresetToScene(this.scene, preset, envMap, isMobile);
    this.lakeLights.setPreset(preset);
    this.fishingPond.setGraphicsPreset(preset);
    this.leftLotTrees.setGraphicsPreset(preset);
    this.plantScatter.setLowShadow(preset === 'hemat' || (isMobile && preset === 'standar'));
  }

  /** Opsi "Efek cuaca" OFF: sembunyikan hujan & salju zona ini (mekanik tetap jalan). */
  public setWeatherFxEnabled(enabled: boolean): void {
    this.weatherFxEnabled = enabled;
    if (!enabled) {
      this.rainPoints.visible = false;
      this.snowPoints.visible = false;
      // Bersihkan kilatan petir yang sedang menyala di langit/kabut zona ini.
      this.lightningStorm.reset();
      this.applyLightningFlash(0);
    } else {
      this.activeWeather = 'sunny';
    }
  }

  /** Sinkronkan visual 4 bedeng kebun dengan state game (nol alokasi). */
  public syncGarden(garden?: LeftLotGardenState): void {
    this.gardenPlots.syncState(garden);
    const level = gardenFieldSpec(garden?.fieldLevel).level;
    if (level !== this.fieldLevel) {
      this.fieldLevel = level;
      this.gardenFieldDecor.sync(level, this.scene, this.colliders);
      this.leftLotTrees.setGardenFieldLevel(level);
      this.scene.userData.lakeOcclusionRevision++;
      this.plantScatter.setVisibleFilter((x, z) => !isGardenAreaCleared(x, z, level));
    }
  }

  public syncShippingBin(bin?: LeftLotShippingBinState | null): void {
    this.shippingBin.syncState(bin);
  }

  public syncHotItem(day: number, state?: GameState | null): void {
    const hot = getDailyHotItem(day, state);
    this.shippingBin.syncHotItem(hot.emoji, hot.label);
  }

  public syncExpansion(expansion?: LeftLotExpansionState | null): void {
    this.expansionPlots.syncState(expansion);
  }

  /** Atur animasi mancing 3D di dermaga/lubang es Lahan Kiri (nol alokasi). */
  public setFishingAnimState(
    phase: FishingAnimPhase,
    rarityColorHex?: number,
    reelTension?: number,
    catchId?: string
  ): void {
    this.fishingPond.setFishingAnimState(phase, rarityColorHex, reelTension, catchId);
  }
  /** Sinkronkan warna langit, kabut, matahari, partikel, musim pohon, & nuansa cuaca ('sunny' | 'rain' | 'snow'). */
  public syncLighting(timeOfDay: number, weather: string, day = 1): void {
    const safeHour = Number.isFinite(timeOfDay) ? timeOfDay : 10;
    this.lastTimeOfDay = safeHour;
    const safeDay = Number.isFinite(day) && day >= 1 ? Math.floor(day) : 1;
    const w: LeftLotWeather = weather === 'rain' ? 'rain' : weather === 'snow' ? 'snow' : 'sunny';
    // Pohon biasa & cemara kebun/danau mengikuti musim, sama seperti pohon kos & pasar.
    this.leftLotTrees.applySeason(safeDay, w, this.weatherFxEnabled);
    const seasonId = getSeasonForDay(safeDay).id;
    if (seasonId !== this.plantScatterSeason) {
      this.plantScatterSeason = seasonId;
      void this.plantScatter.setSeason(seasonId).then(() => { this.scene.userData.lakeOcclusionRevision++; });
    }
    const isRain = w === 'rain';
    const isSnow = w === 'snow';
    const isNight = safeHour < 5.5 || safeHour >= 19.2;
    const isDusk = (safeHour >= 16.8 && safeHour < 19.2) || (safeHour >= 5.5 && safeHour < 7.2);
    const weatherCode = isRain ? 1 : isSnow ? 2 : 0;
    const phaseCode = isNight ? 2 : isDusk ? 1 : 0;
    const bucket = phaseCode * 3 + weatherCode;
    if (bucket === this.lastLightingBucket) {
      this.syncPollenVisibility();
      return;
    }
    this.lastLightingBucket = bucket;

    if (w !== this.activeWeather) {
      this.activeWeather = w;
      this.rainPoints.visible = isRain && this.weatherFxEnabled;
      this.snowPoints.visible = isSnow && this.weatherFxEnabled;
      this.fishingPond.syncWeather(w);
      this.expansionPlots.syncWeather(w);
      if (isSnow) {
        this.grassMat.color.setHex(0xdcebf7);
        this.pavingMat.color.setHex(0xdce8f4);
      } else {
        this.grassMat.color.setHex(0xffffff);
      }
    }

    if (isNight) {
      if (isSnow) {
        this.skyColor.setHex(0x26354d);
        this.fogColor.setHex(0x364b6b);
        this.sunColor.setHex(0xdbeafe);
        this.hemiSky.setHex(0xa8c5e8);
        this.hemiGround.setHex(0x64748b);
        this.sunLight.intensity = 0.92;
        this.hemiLight.intensity = 1.24;
      } else {
        this.skyColor.setHex(isRain ? 0x1b263b : 0x203152);
        this.fogColor.setHex(isRain ? 0x28364d : 0x273b5e);
        this.sunColor.setHex(isRain ? 0xcbd5e1 : 0xdbeafe);
        this.hemiSky.setHex(0x88a9d6);
        this.hemiGround.setHex(0x52627a);
        this.sunLight.intensity = isRain ? 0.82 : 0.9;
        this.hemiLight.intensity = isRain ? 1.12 : 1.18;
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

    // Lampu jalan PJU menyala terang otomatis saat sore/malam & saat hujan (termasuk hujan siang hari)
    const lampLevels = computeLeftLotStreetLampLevels(isNight, isDusk, isRain);
    this.lampBulbMat.emissiveIntensity = lampLevels.bulbEmissive;
    this.lampGlowDiscMat.opacity = lampLevels.glowOpacity;
    this.lampGlowDiscMat.visible = lampLevels.glowOpacity > 0;
    this.lakeLights.setIntensity(lampLevels.pointIntensity);

    // Simpan basis warna & intensitas agar kilat petir selalu kembali mulus tanpa drift
    this.baseSkyColor.copy(this.skyColor);
    this.baseFogColor.copy(this.fogColor);
    this.baseSunIntensity = this.sunLight.intensity;
    this.baseHemiIntensity = this.hemiLight.intensity;

    this.fog.color.copy(this.fogColor);
    this.sunLight.color.copy(this.sunColor);
    this.hemiLight.color.copy(this.hemiSky);
    this.hemiLight.groundColor.copy(this.hemiGround);
    if (this.lastLightningPower > 0.001) {
      this.applyLightningFlash(this.lastLightningPower);
    }
    this.syncPollenVisibility();
  }

  /** Garis kilat petir pre-allocated di cakrawala langit hujan (nol alokasi per frame). */
  private buildLightningBolt(): void {
    this.lightningBoltPositions = new Float32Array(LIGHTNING_BOLT_POINTS * 3);
    this.lightningBoltPosAttr = new THREE.BufferAttribute(this.lightningBoltPositions, 3).setUsage(THREE.DynamicDrawUsage);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', this.lightningBoltPosAttr);
    this.lightningBoltMat = new THREE.LineBasicMaterial({
      color: 0xe8f3ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.lightningBoltLine = new THREE.Line(geo, this.lightningBoltMat);
    this.lightningBoltLine.name = 'left-lot-lightning-bolt';
    this.lightningBoltLine.visible = false;
    this.lightningBoltLine.frustumCulled = false;
    this.scene.add(this.lightningBoltLine);
  }

  /** Perbarui titik garis petir di cakrawala utara agar terlihat di kamera isometrik & 3rd-person (nol alokasi). */
  private positionLightningBolt(dirX: number, dirZ: number): void {
    const horizLen = Math.hypot(dirX, dirZ);
    const nx = horizLen > 1e-4 ? dirX / horizLen : 0;
    const nz = horizLen > 1e-4 ? dirZ / horizLen : -1;
    // Tempatkan di latar belakang kebun/danau (Z = -10..-15, Y = 1.2..11.5) agar masuk frustum isometrik default
    const bx = nx * 11.5;
    const bz = -10.5 - Math.abs(nz) * 4.5;
    // Vektor tegak lurus untuk zig-zag
    const px = -nz;
    const pz = nx;
    const pos = this.lightningBoltPositions;
    const topY = 11.5;
    const botY = 1.2;
    for (let i = 0; i < LIGHTNING_BOLT_POINTS; i++) {
      const t = i / (LIGHTNING_BOLT_POINTS - 1);
      const y = topY - t * (topY - botY);
      const zig = i === 0 || i === LIGHTNING_BOLT_POINTS - 1 ? 0 : (i % 2 === 0 ? 1.05 : -0.95) * (1 - t * 0.3);
      const idx = i * 3;
      pos[idx] = bx + px * zig;
      pos[idx + 1] = y;
      pos[idx + 2] = bz + pz * zig;
    }
    this.lightningBoltPosAttr.needsUpdate = true;
  }

  /** Terapkan flash kilat petir ke langit, kabut, lampu, & garis petir tanpa alokasi. */
  private applyLightningFlash(rawPower: number): void {
    const power = Number.isFinite(rawPower) ? Math.max(0, Math.min(1, rawPower)) : 0;
    this.lastLightningPower = power;
    if (power > 0.001) {
      this.skyColor.copy(this.baseSkyColor).lerp(this.lightningFlashColor, power * 0.65);
      this.fog.color.copy(this.baseFogColor).lerp(this.lightningFlashColor, power * 0.55);
      this.hemiLight.intensity = this.baseHemiIntensity + power * 1.45;
      this.sunLight.intensity = this.baseSunIntensity + power * 1.15;
      this.lightningBoltLine.visible = power > 0.06;
      this.lightningBoltMat.opacity = Math.min(1, power * 1.15);
    } else {
      this.skyColor.copy(this.baseSkyColor);
      this.fog.color.copy(this.baseFogColor);
      this.hemiLight.intensity = this.baseHemiIntensity;
      this.sunLight.intensity = this.baseSunIntensity;
      this.lightningBoltLine.visible = false;
      this.lightningBoltMat.opacity = 0;
    }
  }

  /** Putar animasi 3D tanam / siram / panen di salah satu bedeng Kebun KosKita. Mengembalikan yaw menghadap bedeng. */
  public playGardenActionAnim(
    kind: GardenActionKind,
    plotIndex: number,
    colorHex = 0x4ade80,
    playerRoot?: THREE.Object3D | null,
    crop?: GardenCropId
  ): number | null {
    const center = this.gardenPlots.getPlotWorldCenter(plotIndex);
    if (!center) return null;
    if (kind === 'water') {
      // Mulai dari warna tanah kering agar perubahan membasah terlihat mulus
      this.gardenPlots.setWateringWetness(plotIndex, 0.15);
    } else if (kind === 'plant') {
      this.gardenPlots.setSproutPopScale(plotIndex, 0.05);
    }
    this.gardenAnimator.trigger(kind, center[0], center[1], plotIndex, colorHex, playerRoot, crop);
    if (!playerRoot) return null;
    const dx = center[0] - playerRoot.position.x;
    const dz = center[1] - playerRoot.position.z;
    return dx * dx + dz * dz > 0.001 ? Math.atan2(dx, dz) : null;
  }

  /** Putar animasi 3D panen di lahan ekspansi lebar. Mengembalikan yaw menghadap lahan. */
  public playExpansionActionAnim(
    kind: GardenActionKind,
    plotId: LeftLotExpansionPlotId,
    colorHex = 0x4ade80,
    playerRoot?: THREE.Object3D | null
  ): number | null {
    // Lahan ekspansi kini 1 petak lebar — petak lama (save lama) ikut memakai titik tengah lahan ini.
    const p =
      EXPANSION_PLOT_PLACEMENTS.find((it) => it.id === plotId) ?? EXPANSION_PLOT_PLACEMENTS[0];
    if (!p) return null;
    this.gardenAnimator.trigger(kind, p.x, p.z, -1, colorHex, playerRoot);
    if (!playerRoot) return null;
    const dx = p.x - playerRoot.position.x;
    const dz = p.z - playerRoot.position.z;
    return dx * dx + dz * dz > 0.001 ? Math.atan2(dx, dz) : null;
  }

  /** Batalkan animasi kebun yang sedang berjalan (aman saat pindah zona). */
  public cancelGardenActionAnim(playerRoot?: THREE.Object3D | null): void {
    this.gardenAnimator.state.active = false;
    this.gardenAnimator.update(0.016, playerRoot, this.gardenAnimCallbacks);
  }

  /** Ketinggian Y lantai/dermaga yang bisa dinaiki di Lahan Kiri (nol alokasi). */
  public getGroundY(x: number, z: number): number {
    return getDockWalkableY(x, z);
  }

  /** Update animasi air/es danau, basah genteng/jalan saat hujan, tutup salju genteng, kilat petir, & partikel (nol alokasi). */
  public update(dt: number, playerRoot?: THREE.Object3D | null): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const safeDt = dt < 0.2 ? dt : 0.016;
    this.sparkleClock += safeDt;
    if (playerRoot) {
      this.fishingPond.setAnglerPose(
        playerRoot.position.x,
        playerRoot.position.y,
        playerRoot.position.z,
        playerRoot.rotation.y
      );
    }
    if (playerRoot) {
      this.lakeLights.update(playerRoot.position.x, playerRoot.position.z);
      this.leftLotTrees.update(playerRoot.position.x, playerRoot.position.z);
    }
    this.fishingPond.update(safeDt, this.lastTimeOfDay, !playerRoot || lakeAmbientNear(playerRoot.position.x, playerRoot.position.z));
    this.gardenPlots.updateSparkles(this.sparkleClock);
    const baseY = playerRoot ? getDockWalkableY(playerRoot.position.x, playerRoot.position.z) : 0;
    this.gardenAnimator.update(safeDt, playerRoot, this.gardenAnimCallbacks, baseY);

    // Kilat & petir berkala saat hujan (memakai LightningStorm konsisten dengan KosWorld, nol alokasi)
    const isRain = this.activeWeather === 'rain';
    if (this.weatherFxEnabled) {
      this.lightningStorm.update(safeDt, isRain, this.lastTimeOfDay);
      if (this.lightningStorm.struckThisFrame) {
        this.positionLightningBolt(this.lightningStorm.flashDirX, this.lightningStorm.flashDirZ);
        this.onLightningThunder?.(this.lightningStorm.strikeDistance, this.lightningStorm.strikePan);
      }
      if (this.lightningStorm.flashPower > 0.001 || this.lastLightningPower > 0.001) {
        this.applyLightningFlash(this.lightningStorm.flashPower);
      }
    } else if (this.lightningStorm.flashing || this.lastLightningPower > 0.001) {
      // Opsi efek cuaca OFF: bersihkan sisa kilatan yang masih menyala.
      this.lightningStorm.reset();
      this.applyLightningFlash(0);
    }

    // Animasi kilau basah genteng & jalan paving saat hujan (mengering pelan saat reda, nol alokasi)
    const targetWet = isRain ? 1 : 0;
    if (isRain || this.rainWetness > 0.001) {
      this.rainWetness += (targetWet - this.rainWetness) * Math.min(1, safeDt * (isRain ? 0.9 : 0.45));
      if (!isRain && this.rainWetness < 0.002) this.rainWetness = 0;
      const w = this.rainWetness;
      this.roofMat.roughness = 0.86 - w * 0.54;
      this.roofMat.metalness = 0.04 + w * 0.16;
      this.roofMat.color.setRGB(1 - w * 0.24, 1 - w * 0.22, 1 - w * 0.18);
      this.pavingMat.roughness = 0.9 - w * 0.65;
      this.pavingMat.metalness = w * 0.2;
      this.pavingMat.color.setRGB(1 - w * 0.26, 1 - w * 0.24, 1 - w * 0.2);
    }

    // Animasi tutup salju di genteng gapura & papan nama (menebal halus saat salju, mencair saat cerah/hujan)
    const isSnow = this.activeWeather === 'snow';
    const targetSnow = isSnow ? 1 : 0;
    if (isSnow || this.snowCover > 0.001) {
      this.snowCover += (targetSnow - this.snowCover) * Math.min(1, safeDt * (isSnow ? 1.1 : 1.6));
      if (!isSnow && this.snowCover < 0.01) this.snowCover = 0;
      this.roofSnowCaps.visible = this.snowCover > 0.02;
      this.roofSnowMat.opacity = this.snowCover;
    }

    if (this.rainPoints.visible) {
      const pos = this.rainPositions;
      const count = activePointCount(this.rainPoints);
      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        pos[idx] -= 1.4 * safeDt;
        pos[idx + 1] -= 13.5 * safeDt;
        if (pos[idx] < -16) pos[idx] += 32;
        if (pos[idx + 1] < 0.2) pos[idx + 1] = 13.4;
      }
      updateParticleBuffer(this.rainPosAttr, count);
    } else if (this.snowPoints.visible) {
      this.snowPhase += safeDt * 1.4;
      const pos = this.snowPositions;
      const count = activePointCount(this.snowPoints);
      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        pos[idx] += Math.sin(this.snowPhase + i * 0.7) * 0.42 * safeDt;
        pos[idx + 1] -= 1.9 * safeDt;
        if (pos[idx] < -16) pos[idx] += 32;
        else if (pos[idx] > 16) pos[idx] -= 32;
        if (pos[idx + 1] < 0.2) pos[idx + 1] = 13.4;
      }
      updateParticleBuffer(this.snowPosAttr, count);
    }

    this.syncPollenVisibility();
    if (this.pollenPoints.visible) {
      const t = this.sparkleClock;
      const base = this.pollenBasePositions;
      const pos = this.pollenPositions;
      const count = activePointCount(this.pollenPoints);
      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        const phase = t * (0.65 + (i % 4) * 0.14) + i * 1.37;
        pos[idx] = base[idx] + Math.sin(phase) * 0.55;
        pos[idx + 1] = base[idx + 1] + Math.sin(phase * 1.35 + 0.8) * 0.28;
        pos[idx + 2] = base[idx + 2] + Math.cos(phase * 0.85) * 0.48;
      }
      updateParticleBuffer(this.pollenPosAttr, count);
    }
  }

  public dispose(): void {
    this.leftLotTrees.dispose();
    this.gardenPlots.dispose();
    this.gardenFieldDecor.dispose();
    this.fishingPond.dispose();
    this.shippingBin.dispose();
    this.expansionPlots.dispose();
    this.gardenAnimator.dispose();
    this.gravelPathTex?.dispose();
    // Geometri pohon, rumput dan lampu hanya dibagi dalam zona ini.
    // disposeObject3D mendeduplikasi per scene saat zona dibuang.
    this.plantScatter.dispose();
    disposeObject3D(this.scene);
    this.colliders.length = 0;
    this.interactables.length = 0;
  }
}
