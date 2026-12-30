import { PIER_EAST } from '../../game/sideZone/pierLayout.ts';
// Animator aksi memancing 3D Lahan Kiri:
// - Joran lentur 6 segmen (bukan 2 tongkat kaku), putaran reel, tali pancing melengkung (14 segmen),
//   pelampung dua warna + antena, riak berlapis, cipratan air berlintasan parabola, siluet ikan
//   mendekat di bawah air, & ikan melompat dengan ekor berkibas + tetesan air.
// - Seluruh mesh/material/partikel di-preallocate di constructor (ZERO allocation di update()).

import * as THREE from 'three';
import { LakeAnimatedParts } from './lakeEffectBatches';
import { makeCanvasTexture } from '../kosUtils';
import {
  createCaughtFishMesh,
  createFishSilhouetteMesh,
  PECTORAL_DROOP_RAD,
  PECTORAL_FLUTTER_RAD,
  resolveGameFishKind,
  type FishModelRefs,
  type GameFishKind,
} from '../fishModels';
import {
  FISHING_CAST_DURATION_SEC,
  FISHING_CAST_LAND_P,
  FISHING_CAST_RELEASE_P,
  fishingCastRaise,
  fishingCastRodBend,
  fishingCastRodPitch,
  fishingCastSwing,
} from '../../game/sideZone/fishingCastAnim';

export type FishingAnimPhase = 'idle' | 'casting' | 'waiting' | 'bite' | 'reeling' | 'caught';

const ROD_SEGMENT_LENGTHS = [0.46, 0.42, 0.37, 0.32, 0.27, 0.2] as const;
const ROD_SEGMENT_BEND_WEIGHTS = [0.1, 0.13, 0.15, 0.17, 0.2, 0.25] as const;
const LINE_SEGMENT_COUNT = 14;
const RIPPLE_RING_COUNT = 3;
const SPLASH_DROP_COUNT = 12;
const CAUGHT_DRIP_COUNT = 6;
const SPARKLE_COUNT = 6;
const CAST_ARC_HEIGHT = 0.85;
const CAST_RAISE_HAND_LIFT = 0.62;
const CAST_RAISE_HAND_BACK = 0.18;
const CAST_SWING_HAND_THRUST = 0.2;
const CAUGHT_DURATION = 1.05;
const CAUGHT_SURFACE_ARC = 0.64;
const REEL_SURFACE_TENSION = 0.5;
const CATCH_GLINT_SECONDS = 1.65;
const WATER_SURFACE_Y = 0.096;
const ICE_SURFACE_Y = 0.104;
const FLOAT_HEIGHT = 0.04;
const LINE_SAG_LIMIT_FACTOR = 0.32;
const DEFAULT_ANGLER_X = 5.8;
const DEFAULT_ANGLER_Y = 0.34;
const DEFAULT_ANGLER_Z = -2.2;
const DEFAULT_ANGLER_YAW = 1.398;
const HAND_FORWARD_OFFSET = 0.42;
const HAND_RIGHT_OFFSET = 0.08;
const HAND_HEIGHT = 1.02;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smooth01(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(v: number): number {
  const t = clamp01(v);
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class FishingActionAnimator {
  public readonly group = new THREE.Group();

  private readonly rodRoot = new THREE.Group();
  private readonly rodSegments: THREE.Group[] = [];
  private readonly rodTipAnchor = new THREE.Object3D();
  private readonly reelCrank = new THREE.Group();

  private readonly fishingLine: THREE.Line;
  private readonly linePositions: Float32Array;
  private readonly linePosAttr: THREE.BufferAttribute;

  private readonly bobber = new THREE.Group();
  private readonly rippleRings: THREE.Mesh[] = [];
  private readonly rippleMats: THREE.MeshBasicMaterial[] = [];

  private readonly biteSignTex: THREE.CanvasTexture;
  private readonly biteSignSprite: THREE.Sprite;

  private readonly splashDrops: THREE.Mesh[] = [];
  private readonly splashBatch: LakeAnimatedParts;
  private readonly strikeFish = new THREE.Group();
  private readonly strikeFishTail: THREE.Object3D;

  private readonly caughtFish = new THREE.Group();
  private readonly caughtFishModels = new Map<GameFishKind, FishModelRefs>();
  private activeCaughtModel: FishModelRefs;

  private readonly sparkleGroup = new THREE.Group();
  private readonly sparkleMat: THREE.MeshBasicMaterial;
  private readonly sparkles: THREE.Mesh[] = [];
  private readonly sparkleBatch: LakeAnimatedParts;

  private readonly scratchTip = new THREE.Vector3();

  private animPhase: FishingAnimPhase = 'idle';
  private animTimer = 0;
  private clock = 0;
  private reelTension = 0.2;
  private reelSmooth = 0.2;
  private crankAngle = 0;
  private rippleClock = 0;
  private splashAge = 0;
  private splashTimer = 0;
  private landingSplashed = false;
  private releaseX = DEFAULT_ANGLER_X;
  private releaseY = 1.6;
  private releaseZ = DEFAULT_ANGLER_Z;
  private lastWaterX = 8.55;
  private lastWaterZ = -1.72;
  private hasWaterPoint = false;
  private lastWaterY = WATER_SURFACE_Y;
  private surfaceYaw = Math.PI;
  private surfaceTilt = 0;
  private hasSpecies = false;
  private anglerX = DEFAULT_ANGLER_X;
  private anglerY = DEFAULT_ANGLER_Y;
  private anglerZ = DEFAULT_ANGLER_Z;
  private anglerYaw = DEFAULT_ANGLER_YAW;

  constructor() {
    this.group.name = 'left_lot_fishing_action';
    this.group.visible = false;

    // 1. Joran pancing lentur multi-segmen + gagang, reel, & tuas putar.
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });
    const rodMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.48 });
    const reelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.55, roughness: 0.28 });

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.038, 0.36, 7), handleMat);
    handle.position.y = -0.02;
    this.rodRoot.add(handle);

    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.065, 8), reelMat);
    reel.rotation.x = Math.PI / 2;
    reel.position.set(0.055, 0.04, 0.045);
    this.rodRoot.add(reel);

    const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, 0.014), reelMat);
    crankArm.position.x = 0.035;
    const crankKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 6), handleMat);
    crankKnob.rotation.x = Math.PI / 2;
    crankKnob.position.set(0.07, 0, 0.02);
    this.reelCrank.add(crankArm, crankKnob);
    this.reelCrank.position.set(0.055, 0.04, 0.085);
    this.rodRoot.add(this.reelCrank);

    const blankBase = new THREE.Group();
    blankBase.position.y = 0.16;
    this.rodRoot.add(blankBase);
    let parent: THREE.Group = blankBase;
    for (let i = 0; i < ROD_SEGMENT_LENGTHS.length; i++) {
      const segLen = ROD_SEGMENT_LENGTHS[i];
      const pivot = new THREE.Group();
      if (i > 0) pivot.position.y = ROD_SEGMENT_LENGTHS[i - 1];
      const rBottom = 0.021 * (1 - i * 0.13);
      const rTop = 0.021 * (1 - (i + 1) * 0.13);
      const segMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.max(0.0045, rTop), Math.max(0.006, rBottom), segLen, 6),
        rodMat
      );
      segMesh.position.y = segLen / 2;
      if (i === 0) segMesh.castShadow = true;
      pivot.add(segMesh);
      parent.add(pivot);
      this.rodSegments.push(pivot);
      parent = pivot;
    }
    const lastSegIndex = ROD_SEGMENT_LENGTHS.length - 1;
    this.rodTipAnchor.position.y = ROD_SEGMENT_LENGTHS[lastSegIndex];
    this.rodSegments[lastSegIndex].add(this.rodTipAnchor);
    this.group.add(this.rodRoot);

    // 2. Tali pancing melengkung (buffer pre-allocated, dimutasi in-place di update()).
    this.linePositions = new Float32Array((LINE_SEGMENT_COUNT + 1) * 3);
    this.linePosAttr = new THREE.BufferAttribute(this.linePositions, 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', this.linePosAttr);
    this.fishingLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.86 })
    );
    this.fishingLine.frustumCulled = false;
    this.group.add(this.fishingLine);

    // 3. Pelampung dua warna + antena ramping.
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.42 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6 });
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const topHalf = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2),
      redMat
    );
    const bottomHalf = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      whiteMat
    );
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.11, 4), darkMat);
    antenna.position.y = 0.105;
    const antennaTip = new THREE.Mesh(new THREE.SphereGeometry(0.015, 5, 4), tipMat);
    antennaTip.position.y = 0.165;
    this.bobber.add(topHalf, bottomHalf, antenna, antennaTip);
    this.group.add(this.bobber);

    // 4. Cincin riak berlapis dengan opacity memudar masing-masing.
    const ringGeo = new THREE.RingGeometry(0.78, 1, 20);
    for (let i = 0; i < RIPPLE_RING_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        forceSinglePass: true, // Flat ripple rings.
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      this.group.add(ring);
      this.rippleRings.push(ring);
      this.rippleMats.push(mat);
    }

    // 5. Tanda seru "!" di atas pelampung saat ikan menyambar.
    this.biteSignTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 50, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#991b1b';
      ctx.font = 'bold 74px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', w / 2, h / 2 + 4);
    });
    this.biteSignSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.biteSignTex, transparent: true, depthTest: false })
    );
    this.biteSignSprite.scale.set(0.5, 0.5, 1);
    this.biteSignSprite.visible = false;
    this.group.add(this.biteSignSprite);

    // 6. Butir cipratan air (parabola keluar dari permukaan air).
    const dropGeo = new THREE.SphereGeometry(0.034, 6, 5);
    const dropMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.splashBatch = new LakeAnimatedParts(dropGeo,dropMat,SPLASH_DROP_COUNT);
    this.group.add(this.splashBatch.mesh);
    for (let i = 0; i < SPLASH_DROP_COUNT; i++) {
      const drop = new THREE.Mesh(dropGeo, dropMat);
      drop.visible = false;
      this.splashDrops.push(drop);
    }

    // 7. Siluet ikan gelap yang mengitari pelampung sebelum menyambar.
    const shadowFishMat = new THREE.MeshBasicMaterial({
      color: 0x0b2232,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const strikeSilhouette = createFishSilhouetteMesh(shadowFishMat, -1);
    this.strikeFishTail = strikeSilhouette.tailPivot;
    this.strikeFish.add(strikeSilhouette.group);
    this.strikeFish.scale.setScalar(1.15);
    this.strikeFish.visible = false;
    this.group.add(this.strikeFish);

    // 8. Ikan 3D realistis yang melompat keluar air — satu model per spesies,
    //    hanya yang aktif yang ditampilkan (badan, sirip, mata, & kumis lele).
    const genericModel = createCaughtFishMesh('generic');
    this.caughtFish.add(genericModel.group);
    this.caughtFishModels.set('generic', genericModel);
    this.activeCaughtModel = genericModel;
    for (const kind of ['lele', 'nila', 'patin', 'gurame'] as const) {
      const model = createCaughtFishMesh(kind);
      model.group.visible = false;
      this.caughtFish.add(model.group);
      this.caughtFishModels.set(kind, model);
    }
    this.caughtFish.visible = false;
    this.group.add(this.caughtFish);

    // 9. Kilau rarity mengorbit ikan yang melompat.
    this.sparkleMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const sparkleGeo = new THREE.OctahedronGeometry(0.055, 0);
    this.sparkleGroup.visible = false;
    this.sparkleBatch = new LakeAnimatedParts(sparkleGeo,this.sparkleMat,SPARKLE_COUNT);
    this.sparkleGroup.add(this.sparkleBatch.mesh);
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const sp = new THREE.Mesh(sparkleGeo, this.sparkleMat);
      this.sparkles.push(sp);
    }
    this.group.add(this.sparkleGroup);
  }

  /** Posisi & arah karakter pemancing agar joran terpegang di depan badannya (nol alokasi). */
  public setAnglerPose(x: number, y: number, z: number, yaw: number): void {
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      this.anglerX = x;
      this.anglerY = y;
      this.anglerZ = z;
    }
    if (Number.isFinite(yaw)) {
      this.anglerYaw = yaw;
    }
  }

  /** Tampilkan model ikan sesuai spesies tangkapan (nol alokasi saat berganti). */
  private selectCaughtFishKind(kind: GameFishKind): void {
    this.hasSpecies = kind !== 'generic';
    const next = this.caughtFishModels.get(kind);
    if (!next || next === this.activeCaughtModel) return;
    this.activeCaughtModel.group.visible = false;
    next.group.visible = true;
    this.activeCaughtModel = next;
  }

  /** Atur fase animasi memancing (nol alokasi). */
  public setState(
    phase: FishingAnimPhase,
    rarityColorHex?: number,
    reelTension?: number,
    catchId?: string
  ): void {
    let phaseChanged = false;
    if (this.animPhase !== phase) {
      this.animPhase = phase;
      this.animTimer = 0;
      phaseChanged = true;
      if (phase === 'casting') {
        this.landingSplashed = false;
        this.splashTimer = 0;
        this.hasWaterPoint = false;
      } else if (phase === 'bite') {
        this.splashTimer = 0.3;
      } else if (phase === 'reeling') {
        this.splashTimer = 0.25;
      } else if (phase === 'caught') {
        this.splashAge = 0;
      }
    }
    if (typeof rarityColorHex === 'number') {
      this.sparkleMat.color.setHex(rarityColorHex);
    }
    if (catchId !== undefined || phase === 'caught') {
      this.selectCaughtFishKind(resolveGameFishKind(catchId));
    }
    if (typeof reelTension === 'number' && Number.isFinite(reelTension)) {
      this.reelTension = clamp01(reelTension);
      if (phaseChanged && phase === 'reeling') {
        this.reelSmooth = this.reelTension;
      }
    }
    const isActive = phase !== 'idle';
    this.group.visible = isActive;
    if (!isActive) {
      this.biteSignSprite.visible = false;
      this.caughtFish.visible = false;
      this.sparkleGroup.visible = false;
      this.strikeFish.visible = false;
      this.splashTimer = 0;
      for (let i = 0; i < this.splashDrops.length; i++) this.splashDrops[i].visible = false;
      this.hasWaterPoint = false;
      this.surfaceYaw = Math.PI;
      this.surfaceTilt = 0;
      this.splashBatch.hide();
      this.sparkleBatch.hide();
      for (let i = 0; i < this.rippleRings.length; i++) {
        this.rippleRings[i].visible = false;
        this.rippleMats[i].opacity = 0;
      }
    } else {
      this.biteSignSprite.visible = phase === 'bite';
      if (phase !== 'reeling') this.caughtFish.visible = phase === 'caught';
      this.sparkleGroup.visible = phase === 'caught';
    }
  }

  /** Kait jadi poros. Saat badan dan ekor mengayun, mulut tetap tepat di ujung tali. */
  private poseHookedFish(x: number, y: number, z: number, yaw: number, tilt: number, effort: number): void {
    const model = this.activeCaughtModel;
    const reach = model.mouthX * Math.cos(tilt);
    this.caughtFish.position.set(
      x - Math.cos(yaw) * reach,
      y - Math.sin(tilt) * model.mouthX,
      z + Math.sin(yaw) * reach
    );
    this.caughtFish.rotation.set(0, yaw, tilt);
    const beat = this.clock * 21;
    model.tailPivot.rotation.y = Math.sin(beat - 0.9) * (0.08 + effort * 0.58);
    model.tailPivot.rotation.z = Math.cos(beat) * effort * 0.24;
    for (let i = 0; i < model.pectorals.length; i++) {
      model.pectorals[i].rotation.z = PECTORAL_DROOP_RAD +
        Math.sin(beat * 0.72 + i * 1.7) * PECTORAL_FLUTTER_RAD * (0.55 + effort * 1.6);
    }
  }

  /** Animasi 3D memancing per-frame (nol alokasi). */
  public update(dt: number, targetX: number, targetZ: number, isFrozen: boolean): void {
    const safeDt = dt > 0 && dt < 0.2 ? dt : 0.016;
    if (this.animPhase === 'idle') return;
    const phase = this.animPhase;
    this.clock += safeDt;
    this.animTimer += safeDt;
    this.splashAge += safeDt;
    this.reelSmooth += (this.reelTension - this.reelSmooth) * Math.min(1, safeDt * 6);
    if (this.splashTimer > 0) this.splashTimer = Math.max(0, this.splashTimer - safeDt);

    const t = this.animTimer;
    const surfaceY = isFrozen ? ICE_SURFACE_Y : WATER_SURFACE_Y;
    const floatY = surfaceY + FLOAT_HEIGHT;

    // Posisi telapak tangan kira-kira di depan dada pemancing.
    const yaw = this.anglerYaw;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    let handX = this.anglerX + fwdX * HAND_FORWARD_OFFSET + rightX * HAND_RIGHT_OFFSET;
    let handZ = this.anglerZ + fwdZ * HAND_FORWARD_OFFSET + rightZ * HAND_RIGHT_OFFSET;
    let handY = this.anglerY + HAND_HEIGHT;

    // 1. Pose joran per fase (pitch badan joran & kelengkungan ujung).
    let rodPitch = -0.92;
    let rodBend = 0.1;
    let rippleRate = 0.55;
    let rippleStrength = 0.3;
    let lineSagWanted = 0.35;
    let lateralDrift = 0;
    let caughtP = 0;

    if (phase === 'casting') {
      const p = clamp01(t / FISHING_CAST_DURATION_SEC);
      rodPitch = fishingCastRodPitch(p);
      rodBend = fishingCastRodBend(p);
      rippleRate = 0.5;
      rippleStrength = 0;
      // Tangan ikut terangkat tinggi saat ancang-ancang lalu mendorong ke depan saat joran dipecut.
      const raise = fishingCastRaise(p);
      const swing = fishingCastSwing(p);
      handY += raise * CAST_RAISE_HAND_LIFT;
      const handShift = swing * CAST_SWING_HAND_THRUST - raise * CAST_RAISE_HAND_BACK;
      handX += fwdX * handShift;
      handZ += fwdZ * handShift;
    } else if (phase === 'waiting') {
      rodPitch = -0.95 + Math.sin(this.clock * 0.72) * 0.032;
      rodBend = 0.1 + Math.sin(this.clock * 1.1) * 0.015;
      rippleRate = 0.55;
      rippleStrength = 0.3;
    } else if (phase === 'bite') {
      const tug = 0.5 + 0.5 * Math.sin(t * 7.5);
      rodPitch = -1.02 - 0.09 * tug + Math.sin(t * 31) * 0.016;
      rodBend = 0.34 + 0.2 * tug + Math.sin(t * 26) * 0.025;
      rippleRate = 1.45;
      rippleStrength = 1;
    } else if (phase === 'reeling') {
      const tension = this.reelSmooth;
      rodPitch = -0.76 - tension * 0.3 + Math.sin(t * 32) * (0.008 + tension * 0.014);
      rodBend = 0.38 + tension * 0.52 + Math.sin(t * 28) * 0.022;
      rippleRate = 1.55 + tension * 0.4;
      rippleStrength = 0.95;
      this.crankAngle += safeDt * (2.5 + tension * 23);
    } else {
      caughtP = clamp01(t / CAUGHT_DURATION);
      const lift = smooth01(caughtP);
      rodPitch = -0.82 + lift * 0.46;
      rodBend = 0.3 * (1 - lift) + 0.06 + Math.sin(t * 11) * 0.02;
      rippleRate = 0.8;
      rippleStrength = 0;
    }
    this.reelCrank.rotation.z = this.crankAngle;

    // Arahkan joran ke titik lemparan (lokal +X menghadap danau).
    const aimYaw = Math.atan2(-(targetZ - handZ), targetX - handX);
    this.rodRoot.position.set(handX, handY, handZ);
    this.rodRoot.rotation.set(0, aimYaw, rodPitch);
    for (let i = 0; i < this.rodSegments.length; i++) {
      this.rodSegments[i].rotation.z = -rodBend * ROD_SEGMENT_BEND_WEIGHTS[i];
    }
    this.rodRoot.updateMatrixWorld(true);
    this.rodTipAnchor.getWorldPosition(this.scratchTip);
    this.group.worldToLocal(this.scratchTip);

    // 2. Posisi pelampung, tali, riak, cipratan, & ikan per fase.
    let bobberX = targetX;
    let bobberY = floatY;
    let bobberZ = targetZ;
    let bobberVisible = phase !== 'caught';
    let bobberSpinX = 0;
    let lineEndX = targetX;
    let lineEndY = floatY;
    let lineEndZ = targetZ;
    let showStrikeFish = false;
    let strikeFishX = targetX;
    let strikeFishZ = targetZ;
    let strikeFishYaw = 0;
    let strikeFishTailWiggle = 0.25;
    let dripMode = false;
    let rippleCenterX = targetX;
    let rippleCenterZ = targetZ;

    if (phase === 'casting') {
      const p = clamp01(t / FISHING_CAST_DURATION_SEC);
      const tipX = this.scratchTip.x;
      const tipY = this.scratchTip.y;
      const tipZ = this.scratchTip.z;
      if (p < FISHING_CAST_RELEASE_P) {
        bobberX = tipX + Math.sin(this.clock * 8.5) * 0.025;
        bobberY = tipY - 0.36 + Math.sin(this.clock * 7.2) * 0.012;
        bobberZ = tipZ;
        this.releaseX = bobberX;
        this.releaseY = bobberY;
        this.releaseZ = bobberZ;
        bobberSpinX = Math.sin(this.clock * 7.2) * 0.1;
        lineSagWanted = 0.03;
        rippleStrength = 0;
      } else {
        const flightP = clamp01((p - FISHING_CAST_RELEASE_P) / (FISHING_CAST_LAND_P - FISHING_CAST_RELEASE_P));
        bobberX = lerp(this.releaseX, targetX, flightP);
        bobberZ = lerp(this.releaseZ, targetZ, flightP);
        bobberY = lerp(this.releaseY, floatY, flightP) + Math.sin(flightP * Math.PI) * CAST_ARC_HEIGHT;
        bobberSpinX = flightP * 8.5;
        lineSagWanted = 0.18;
        if (flightP >= 0.97 && !this.landingSplashed) {
          this.landingSplashed = true;
          this.splashTimer = 0.42;
          this.splashAge = 0;
        }
        rippleStrength = this.splashTimer > 0 ? 0.95 : 0;
        rippleRate = 1.2;
      }
      rippleCenterX = targetX;
      rippleCenterZ = targetZ;
      lineEndX = bobberX;
      lineEndY = bobberY;
      lineEndZ = bobberZ;
    } else if (phase === 'waiting') {
      const nibbleCycle = (t * 0.68 + 0.14) % 1;
      const nibble = nibbleCycle > 0.84 ? Math.sin(((nibbleCycle - 0.84) / 0.16) * Math.PI) : 0;
      bobberX = targetX + Math.sin(this.clock * 0.55) * 0.025 + nibble * 0.02;
      bobberZ = targetZ + Math.cos(this.clock * 0.43) * 0.02;
      bobberY = floatY + Math.sin(this.clock * 1.25) * 0.018 - nibble * 0.05;
      lineEndX = bobberX;
      lineEndY = bobberY;
      lineEndZ = bobberZ;
      lineSagWanted = 0.72 + Math.sin(this.clock * 0.7) * 0.05;
      lateralDrift = Math.sin(this.clock * 0.9) * 0.055;
      rippleCenterX = bobberX;
      rippleCenterZ = bobberZ;
      rippleStrength = 0.3 + nibble * 0.45;
      rippleRate = 0.55;
      showStrikeFish = !isFrozen;
      const swimAng = this.clock * 0.95;
      const swimRad = 0.52 + Math.sin(this.clock * 0.7) * 0.12;
      strikeFishX = bobberX + Math.cos(swimAng) * swimRad;
      strikeFishZ = bobberZ + Math.sin(swimAng) * swimRad;
      strikeFishYaw = Math.atan2(-Math.cos(swimAng), -Math.sin(swimAng));
      strikeFishTailWiggle = Math.sin(this.clock * 4.2) * 0.28;
      this.lastWaterX = bobberX;
      this.lastWaterY = bobberY;
      this.lastWaterZ = bobberZ;
      this.hasWaterPoint = true;
    } else if (phase === 'bite') {
      bobberX = targetX + Math.sin(t * 2.1) * 0.15 + Math.sin(t * 13.5) * 0.018;
      bobberZ = targetZ + Math.cos(t * 2.6) * 0.12 + Math.cos(t * 12.5) * 0.016;
      bobberY = surfaceY + 0.012 + Math.sin(t * 23) * 0.026;
      lineEndX = bobberX;
      lineEndY = bobberY;
      lineEndZ = bobberZ;
      lineSagWanted = 0.16;
      rippleCenterX = bobberX;
      rippleCenterZ = bobberZ;
      rippleStrength = 1;
      rippleRate = 1.5;
      this.splashTimer = 0.3;
      showStrikeFish = !isFrozen;
      strikeFishX = bobberX + Math.cos(t * 9.2) * 0.07;
      strikeFishZ = bobberZ + Math.sin(t * 9.2) * 0.07;
      strikeFishYaw = Math.sin(t * 9.2) * 1.2;
      strikeFishTailWiggle = Math.sin(t * 19) * 0.52;
      this.lastWaterX = bobberX;
      this.lastWaterY = bobberY;
      this.lastWaterZ = bobberZ;
      this.hasWaterPoint = true;
    } else if (phase === 'reeling') {
      const tension = this.reelSmooth;
      const dxToHand = handX - targetX;
      const dzToHand = handZ - targetZ;
      const fullDist = Math.hypot(dxToHand, dzToHand);
      const safeDist = fullDist > 0.05 ? fullDist : 0.05;
      const dirX = dxToHand / safeDist;
      const dirZ = dzToHand / safeDist;
      let along = isFrozen ? 0 : fullDist * (0.06 + 0.66 * tension);
      if (!isFrozen && dirX < -0.001) {
        const maxAlongEdge = (targetX - PIER_EAST - .24) / -dirX;
        if (maxAlongEdge > 0 && along > maxAlongEdge) along = maxAlongEdge;
      }
      if (!isFrozen) {
        along = Math.max(0.15, along + Math.sin(t * 4.8) * 0.07 * (1 - tension * 0.45));
      }
      const perpX = -dirZ;
      const perpZ = dirX;
      const zAmp = 0.28 * (1 - tension * 0.5) * (isFrozen ? 0.35 : 1);
      const zig = Math.sin(t * 10.5) * zAmp + Math.sin(t * 17.3) * 0.04;
      bobberX = targetX + dirX * along + perpX * zig;
      bobberZ = targetZ + dirZ * along + perpZ * zig;
      bobberY = floatY - 0.01 + Math.sin(t * 16.5) * 0.018 - Math.sin(t * 7.3) * 0.01;
      lineEndX = bobberX;
      lineEndY = bobberY;
      lineEndZ = bobberZ;
      lineSagWanted = 0.12 + (1 - tension) * 0.08;
      rippleCenterX = bobberX;
      rippleCenterZ = bobberZ;
      rippleStrength = 0.95;
      rippleRate = 1.65 + tension * 0.35;
      this.splashTimer = 0.28;
      // Kepala mengarah ke pemancing. Ganti siluet dengan model asli saat mendekati permukaan.
      this.surfaceYaw = Math.atan2(-dirZ, dirX) + Math.sin(this.clock * 10.5) * 0.44;
      this.surfaceTilt = 0.12 + Math.sin(this.clock * 13) * 0.14;
      this.caughtFish.visible = this.hasSpecies && !isFrozen && tension >= REEL_SURFACE_TENSION;
      showStrikeFish = !isFrozen && !this.caughtFish.visible;
      strikeFishYaw = this.surfaceYaw;
      strikeFishX = bobberX - Math.cos(strikeFishYaw) * 0.2;
      strikeFishZ = bobberZ + Math.sin(strikeFishYaw) * 0.2;
      strikeFishTailWiggle = Math.sin(this.clock * 21 - 0.9) * 0.55;
      if (this.caughtFish.visible) {
        const rise = smooth01((tension - REEL_SURFACE_TENSION) / 0.35);
        bobberY = Math.max(surfaceY + 0.012, bobberY + 0.07 * rise);
        lineEndY = bobberY;
        this.poseHookedFish(bobberX, bobberY, bobberZ, this.surfaceYaw, this.surfaceTilt, 1);
      }
      this.lastWaterX = bobberX;
      this.lastWaterY = bobberY;
      this.lastWaterZ = bobberZ;
      this.hasWaterPoint = true;
    } else if (phase === 'caught') {
      const p = caughtP;
      const eased = easeOutCubic(p);
      const startX = this.hasWaterPoint ? this.lastWaterX : targetX;
      const startZ = this.hasWaterPoint ? this.lastWaterZ : targetZ;
      const startY = this.hasWaterPoint ? this.lastWaterY : surfaceY + 0.02;
      const hang = smooth01((p - 0.42) / 0.58);
      const sway = Math.sin(t * 5.4) * (0.04 + 0.12 * (1 - hang));
      lineEndX = lerp(startX, handX + fwdX * 0.76 + rightX * sway, eased);
      lineEndZ = lerp(startZ, handZ + fwdZ * 0.76 + rightZ * sway, eased);
      lineEndY = lerp(startY, handY + 0.74, p) + Math.sin(p * Math.PI) * CAUGHT_SURFACE_ARC;

      // Kibasan kuat saat melompat, lalu sesekali saat menggantung. Fase ekor tidak direset.
      const pulse = Math.max(0, Math.sin(t * 3.6));
      const effort = lerp(1, 0.08 + 0.43 * pulse * pulse, hang);
      const turn = smooth01(p / 0.28);
      const fishYaw = this.surfaceYaw + turn * (Math.sin(t * 3) * 0.46 + Math.sin(this.clock * 21) * effort * 0.19);
      const tilt = lerp(this.surfaceTilt, 0.78 + hang * 0.51 + Math.sin(t * 8) * effort * 0.23, turn);
      this.poseHookedFish(lineEndX, lineEndY, lineEndZ, fishYaw, tilt, effort);
      lineSagWanted = 0.05;
      bobberVisible = false;
      rippleStrength = 0;
      rippleCenterX = startX;
      rippleCenterZ = startZ;
      dripMode = true;
      const glint = smooth01(t / 0.35) * (1 - smooth01((t - 1) / (CATCH_GLINT_SECONDS - 1)));
      this.sparkleGroup.visible = glint > 0;
      if (this.sparkleGroup.visible) {
        this.sparkleGroup.position.copy(this.caughtFish.position);
        for (let i = 0; i < this.sparkles.length; i++) {
          const ang = t * 2.4 + (i * Math.PI * 2) / this.sparkles.length;
          const rad = 0.46 + Math.sin(t * 7 + i) * 0.08;
          this.sparkles[i].position.set(Math.cos(ang) * rad, Math.sin(ang * 2) * 0.34, Math.sin(ang) * rad);
          this.sparkles[i].scale.setScalar(glint * (0.64 + 0.36 * Math.sin(t * 10 + i)));
        }
        this.sparkleBatch.sync(this.sparkles);
      }
    }

    if (this.splashTimer > 0) {
      rippleStrength = Math.max(rippleStrength, 0.85);
      rippleRate = Math.max(rippleRate, 1.25);
    }

    this.bobber.visible = bobberVisible;
    if (bobberVisible) {
      this.bobber.position.set(bobberX, bobberY, bobberZ);
      this.bobber.rotation.x = bobberSpinX;
    }

    // 3. Tali pancing melengkung (14 segmen) dari ujung joran ke pelampung/ikan.
    const tipX = this.scratchTip.x;
    const tipY = this.scratchTip.y;
    const tipZ = this.scratchTip.z;
    const horizontalSpan = Math.hypot(lineEndX - tipX, lineEndZ - tipZ);
    const sag = Math.min(lineSagWanted, horizontalSpan * LINE_SAG_LIMIT_FACTOR);
    const positions = this.linePositions;
    for (let i = 0; i <= LINE_SEGMENT_COUNT; i++) {
      const u = i / LINE_SEGMENT_COUNT;
      const idx = i * 3;
      const arc = Math.sin(u * Math.PI);
      let py = lerp(tipY, lineEndY, u) - sag * arc;
      if (py < surfaceY + 0.012) py = surfaceY + 0.012;
      positions[idx] = lerp(tipX, lineEndX, u);
      positions[idx + 1] = py;
      positions[idx + 2] = lerp(tipZ, lineEndZ, u) + arc * lateralDrift;
    }
    this.linePosAttr.needsUpdate = true;

    // 4. Riak air berlapis.
    this.rippleClock = (this.rippleClock + safeDt * rippleRate) % 1;
    const ringsVisible = rippleStrength > 0.02;
    for (let i = 0; i < RIPPLE_RING_COUNT; i++) {
      const ring = this.rippleRings[i];
      const mat = this.rippleMats[i];
      if (!ringsVisible) {
        ring.visible = false;
        mat.opacity = 0;
        continue;
      }
      const frac = (this.rippleClock + i / RIPPLE_RING_COUNT) % 1;
      const radius = 0.14 + frac * (0.55 + rippleStrength * 0.75);
      ring.visible = true;
      ring.position.set(rippleCenterX, surfaceY + 0.012, rippleCenterZ);
      ring.scale.set(radius, radius, 1);
      const fade = 1 - frac;
      mat.opacity = rippleStrength * fade * fade * 0.62;
    }

    // 5. Cipratan air (parabola) atau tetesan dari ikan yang terangkat.
    if (dripMode) {
      const fishX = this.caughtFish.position.x;
      const fishY = this.caughtFish.position.y;
      const fishZ = this.caughtFish.position.z;
      for (let i = 0; i < this.splashDrops.length; i++) {
        const drop = this.splashDrops[i];
        if (i >= CAUGHT_DRIP_COUNT) {
          drop.visible = false;
          continue;
        }
        const c = (this.clock * 1.5 + i * 0.19) % 1;
        drop.visible = caughtP < 0.96 && fishY - 0.08 - c * c * 0.85 > surfaceY;
        const ang = i * 2.1;
        drop.position.set(
          fishX + Math.cos(ang) * 0.07,
          fishY - 0.08 - c * c * 0.85,
          fishZ + Math.sin(ang) * 0.07
        );
        const sc = 0.5 + (1 - c) * 0.45;
        drop.scale.setScalar(sc);
      }
    } else if (this.splashTimer > 0) {
      const centerX = bobberX;
      const centerZ = bobberZ;
      for (let i = 0; i < this.splashDrops.length; i++) {
        const drop = this.splashDrops[i];
        drop.visible = true;
        const c = (this.splashAge * 2.5 + i * 0.137) % 1;
        const ang = i * 2.39996 + 0.4;
        const spread = (0.16 + (i % 4) * 0.075) * c;
        const h = Math.sin(c * Math.PI) * (0.17 + (i % 3) * 0.055);
        drop.position.set(
          centerX + Math.cos(ang) * spread,
          surfaceY + 0.02 + h,
          centerZ + Math.sin(ang) * spread
        );
        const sc = 0.45 + (1 - c) * 0.65;
        drop.scale.setScalar(sc);
      }
    } else {
      for (let i = 0; i < this.splashDrops.length; i++) this.splashDrops[i].visible = false;
    }

    this.splashBatch.sync(this.splashDrops);

    // 6. Tanda seru & siluet ikan bawah air.
    if (phase === 'bite') {
      this.biteSignSprite.visible = true;
      this.biteSignSprite.position.set(bobberX, surfaceY + 0.65 + Math.sin(t * 18) * 0.06, bobberZ);
      const ss = 0.48 + Math.sin(t * 16) * 0.07;
      this.biteSignSprite.scale.set(ss, ss, 1);
    } else {
      this.biteSignSprite.visible = false;
    }
    this.strikeFish.visible = showStrikeFish;
    if (showStrikeFish) {
      this.strikeFish.position.set(strikeFishX, surfaceY - 0.052, strikeFishZ);
      this.strikeFish.rotation.y = strikeFishYaw;
      this.strikeFishTail.rotation.y = strikeFishTailWiggle;
    }
  }
}
