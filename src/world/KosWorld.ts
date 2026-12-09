import * as THREE from 'three';
import { createGltfLoader } from './gltfLoader';
import { isFemaleTenantName, pickDynamicTenantGlb, pickUniqueTenantGlbForRoom } from './tenantModels';
import { disposeSprite, makeBadgeSprite, makeCanvasTexture, segmentIntersectsBox2D, tagInteractable } from './kosUtils';
import { computeLighting } from './lighting';
import { isOccluderCandidate, occlusionRayOffsets, rayTarget, sideAxis } from './occlusion';
import { removeAndDispose } from './disposeObject';
import { chooseObstacleTurnSign, computeSideDetour, findFreeBenchSeat, getYardBenchSeats, isBenchSeatTaken } from './tenantRoam';
import { STREET_WALKER_POOL } from './streetWalkers';
export { isFemaleTenantName, pickDynamicTenantGlb, pickUniqueTenantGlbForRoom };
import {
  FurnitureType,
  GameState,
  InteractableInfo,
  PlayerAppearance,
  WallPaintId,
} from '../types';
import { EXTERIOR_PAINT_CATALOG, getWallPaint, KOS_THEME_CATALOG, roomHasBed } from '../data';
import { recordRuntimeError } from '../game/errorLog';

function logAssetError(context: string, err: unknown): void {
  console.error(context, err);
  try {
    recordRuntimeError(
      {
        source: 'error',
        message: context,
        detail: err instanceof Error ? err.message : String(err ?? ''),
      },
      typeof localStorage !== 'undefined' ? localStorage : undefined
    );
  } catch {
    /* abaikan jika storage tidak tersedia */
  }
  // Beri tahu pemain supaya "penghuni tidak muncul" tidak jadi misteri; main.ts menampilkan toast.
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kos-asset-error', { detail: context }));
    }
  } catch {
    /* abaikan jika CustomEvent tidak tersedia */
  }
}

import {
  makeAsphaltBumpTexture,
  makeAsphaltTexture,
  makeBumpTexture,
  makeGrassTexture,
  makePuddleTexture,
  makeRoofTexture,
  makeWarmFloorTexture,
  makeWallTexture,
  makeWoodTexture,
} from './stylized';
import {
  AnimatedFbxCharacter,
  attachContactShadow,
  CharacterGesture,
  quaterniusChars,
  quaterniusOptsFromPlayer,
} from './QuaterniusCharacterLoader';

export const FLOOR2_Y = 3.28;

export type FeedbackBurstKind = 'cash' | 'sparkle' | 'heart' | 'dust' | 'alert';

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorRoomIndex?: number;
  bathDoorRoomIndex?: number;
  furnitureRoomIndex?: number;
  furnitureTypes?: FurnitureType[];
  floor?: 1 | 2;
  requireNoBlockB?: boolean;
  requireBlockB?: boolean;
  requireTaman?: boolean;
  requireFasadMewah?: boolean;
  requireGazebo?: boolean;
  requireKolamMewah?: boolean;
  requireNoKolamMewah?: boolean;
  requireLaundry?: boolean;
  isLaundryDoor?: boolean;
}

interface DoorVisual {
  pivot: THREE.Group;
  targetAngle: number;
  currentAngle: number;
}

interface RoomVisuals {
  roomId: number;
  floor: 1 | 2;
  block: 'A' | 'B';
  centerX: number;
  baseY: number;
  wallMat: THREE.MeshStandardMaterial;
  currentPaint: WallPaintId;
  frontWallGroup: THREE.Group;
  backWallMesh: THREE.Mesh;
  leftWallMesh: THREE.Mesh;
  rightWallMesh: THREE.Mesh;
  door: DoorVisual;
  bathDoor: DoorVisual;
  ceilingLight: THREE.PointLight;
  bulbMesh: THREE.Mesh;
  bulbMat: THREE.MeshStandardMaterial;
  bathLight: THREE.PointLight;
  bathBulbMat: THREE.MeshStandardMaterial;
  darknessBox: THREE.Mesh;
  leakPuddle: THREE.Mesh;
  brokenAlertSprite: THREE.Sprite;
  lastDarkState?: 'normal' | 'off' | 'broken';
  interiorCulled?: boolean;
  furnitureMeshes: Record<FurnitureType, THREE.Group>;
  slotMeshes: Record<FurnitureType, THREE.Mesh>;
  fanBlades: THREE.Group;
  tenantRig: AnimatedFbxCharacter | null;
  tenantBadge: THREE.Sprite | null;
  tenantRoam?: {
    mode: 'hangout' | 'walking_to_room' | 'in_room_brief' | 'walking_out_gate' | 'away_outside' | 'returning_yard';
    waypoints: { x: number; y: number; z: number }[];
    wpIdx: number;
    timer: number;
    faceYaw: number;
    doorAutoClose: boolean;
    benchSeat?: [number, number, number];
    sitAtHangout?: boolean;
    returningForActivity?: 'sleeping' | 'in_room' | 'out';
  };
}

export class KosWorld {
  public scene: THREE.Scene;
  public colliders: AABB[] = [];
  public interactables: THREE.Object3D[] = [];
  public playerRoot = new THREE.Group();
  public groundPlane!: THREE.Mesh;

  private playerRig: AnimatedFbxCharacter | null = null;
  private playerReqId = 0;
  private roofGroup!: THREE.Group;
  private starterKumuhGroup = new THREE.Group();
  private starterRoofPatchGroup = new THREE.Group();
  private starterWallMat: THREE.MeshStandardMaterial | null = null;
  private exteriorFenceMat: THREE.MeshStandardMaterial | null = null;
  private starterVerandaMat: THREE.MeshStandardMaterial | null = null;
  private starterRoofMat: THREE.MeshStandardMaterial | null = null;
  private starterRibMat: THREE.MeshStandardMaterial | null = null;
  private ceilingMesh!: THREE.Mesh;
  private tamanMewahGroup = new THREE.Group();
  private kolamMewahGroup = new THREE.Group();
  private oldGardenBench: THREE.Group | null = null;
  private kolamMewahKoi: { mesh: THREE.Group; radius: number; speed: number; phase: number }[] = [];
  private kolamMewahRipples: THREE.Mesh[] = [];
  private kolamMewahDrops: { mesh: THREE.Mesh; angle: number; phase: number; tier: number }[] = [];
  private fountainDrops: THREE.Mesh[] = [];
  private fountainRipples: THREE.Mesh[] = [];
  private fasadMewahGroup = new THREE.Group();
  private rakSepatuGroup = new THREE.Group();
  private dispenserGroup = new THREE.Group();
  private jemuranGroup = new THREE.Group();
  private yardChoreGroup = new THREE.Group();
  private floor2LuxPillars = new THREE.Group();
  private secondFloorGroup = new THREE.Group();
  private floor2RightRailMesh: THREE.Mesh | null = null;
  private adjacentLotSign = new THREE.Group();
  private blockBGroup = new THREE.Group();
  private blockBSecondFloorGroup = new THREE.Group();
  private blockBFloor2LuxPillars = new THREE.Group();
  private blockBLuxGroup = new THREE.Group();
  private blockBRoof = new THREE.Group();
  private elevatorGroup = new THREE.Group();
  private elevatorCabinGroup: THREE.Group | null = null;
  private elevatorTargetY = 0;
  private elevatorDoorHoldTimer = 0;
  private elevatorDoors: { floor: 1 | 2; baseY: number; doorL: THREE.Mesh; doorR: THREE.Mesh; open: number }[] = [];
  private constructionAnim: {
    kind: 'lantai_2' | 'lahan_baru' | 'blok_b_lantai_2';
    elapsed: number;
    duration: number;
    targetGroup: THREE.Group;
    roofGroup: THREE.Group | null;
    anchorY: number;
    fxGroup: THREE.Group;
    scaffoldGroup: THREE.Group;
    dustPuffs: { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number; speed: number }[];
  } | null = null;
  private sideBusinessGroup = new THREE.Group();
  private currentSideBusiness: string = '';
  private laundryRoofGroup: THREE.Group | null = null;
  private laundryBackWall: THREE.Object3D | null = null;
  private laundryRightWall: THREE.Object3D | null = null;
  private laundryLeftWallGroup: THREE.Group | null = null;
  private laundryDoorPivot: THREE.Group | null = null;
  private laundryDoorAngle = 0;
  private occRaycaster = new THREE.Raycaster();
  private occDir = new THREE.Vector3();
  private occTarget = new THREE.Vector3();
  private occWorldPos = new THREE.Vector3();
  private tmpTenantWorld = new THREE.Vector3();
  private tmpSkyHorizon = new THREE.Color();
  private tmpSkyZenith = new THREE.Color();
  private lastLitHour = -999;
  private lastLitRain: boolean | null = null;
  private mobileCullFrame = 0;
  private pakRtReqId = 0;
  private nightGuestReqId = 0;
  private ojolReqId = 0;
  private occludingMeshes = new Set<THREE.Mesh>();
  private occlusionCandidates: THREE.Mesh[] = [];
  private occlusionCacheDirty = true;
  private lastOcclusionLayoutKey = '';
  private lastOccCamPos = new THREE.Vector3(999, 999, 999);
  private lastOccPlayerPos = new THREE.Vector3(999, 999, 999);
  private occFrameCount = 0;
  private questTargetTimer = 0;
  private cachedQuestTarget: { x: number; y: number; z: number } | null = null;
  private animFrameParity = 0;
  private laundryMachines: {
    group: THREE.Group;
    drumSpinGroup: THREE.Group;
    clothesPile: THREE.Group;
    waterDisc: THREE.Mesh;
    dryerSpinGroup: THREE.Group;
    dryerClothesPile: THREE.Group;
    dryerGlowDisc: THREE.Mesh;
    dryerLedMat: THREE.MeshStandardMaterial;
    baseX: number;
    ledMat: THREE.MeshStandardMaterial;
    badge: THREE.Sprite;
    lastBadgeKey: string;
  }[] = [];
  private laundryCustomersGroup = new THREE.Group();
  private laundryCustomerVisuals = new Map<
    string,
    {
      root: THREE.Group;
      rig: AnimatedFbxCharacter | null;
      basket: THREE.Group;
      badge: THREE.Sprite;
      lastBadgeKey: string;
      targetX: number;
      targetZ: number;
      clothesCount: number;
    }
  >();
  private departingLaundryCustomers: {
    root: THREE.Group;
    rig: AnimatedFbxCharacter | null;
    exitX: number;
    exitZ: number;
  }[] = [];
  private warungCustomersGroup = new THREE.Group();
  private warungTendaGroup = new THREE.Group();
  private warungTendaBuilt: 'none' | 'sign' | 'open' = 'none';
  private buDewiRig: AnimatedFbxCharacter | null = null;
  private motorCanopyGroup: THREE.Group | null = null;
  private gazeboTamanGroup: THREE.Group | null = null;
  private dramaBadgeSprite: THREE.Sprite | null = null;
  private dramaBadgeBaseY = 2.6;
  private pakRtRig: AnimatedFbxCharacter | null = null;
  private pakRtBadge: THREE.Sprite | null = null;
  private pakRtPhase: 'idle' | 'approach' | 'talking' | 'leaving_sidestep' | 'leaving_gate' | 'leaving_sidewalk' | 'done' = 'done';
  private pakRtOnArrived: (() => void) | null = null;
  private pakRtOnLeft: (() => void) | null = null;
  private pakRtLeftNotified = false;
  private petCatGroup: THREE.Group | null = null;
  private petCatTail: THREE.Object3D | null = null;
  private petCatLegs: THREE.Object3D[] = [];
  private petDogGroup: THREE.Group | null = null;
  private acModelGroups: THREE.Group[] = [];
  private basinModelGroups: THREE.Group[] = [];
  private chairModelGroups: THREE.Group[] = [];
  private bedModelGroups: { group: THREE.Group; isLuxury: boolean }[] = [];
  private bonsaiMounts: THREE.Group[] = [];
  private mapleMounts: THREE.Group[] = [];
  private customPlantsGroup = new THREE.Group();
  private customPlantMeshes = new Map<string, THREE.Group>();
  private questMarker = new THREE.Group();
  private gateBannerMesh: THREE.Object3D | null = null;
  private gateBannerPlaceholder: THREE.Mesh | null = null;
  private kumuhDecalGroup = new THREE.Group();
  private bonsaiTemplate: THREE.Group | null = null;
  private mapleTemplate: THREE.Group | null = null;
  private lightSwitchMounts: THREE.Group[] = [];
  private fanModelGroups: THREE.Group[] = [];
  private snowGroup = new THREE.Group();
  private snowCoverGroup = new THREE.Group();
  private snowGeo: THREE.BufferGeometry | null = null;
  private snowSpeeds: Float32Array | null = null;
  private isSnowing = false;
  private actorPositions: { obj: THREE.Object3D; x: number; y: number; z: number }[] = [];
  private treeModelMounts: { group: THREE.Group; scale: number }[] = [];
  private staffRig: AnimatedFbxCharacter | null = null;
  private staffPatrolIdx = 0;
  private staffWaitTimer = 0;
  private staffDirX = 0;
  private staffDirZ = 1;
  private staffSpawning = false;
  private rivalSomadRig: AnimatedFbxCharacter | null = null;
  private rivalSomadSpawning = false;
  private laundryStaffRig: AnimatedFbxCharacter | null = null;
  private laundryStaffSpawning = false;
  private laundryStaffBasketDirty: THREE.Group | null = null;
  private laundryStaffBasketClean: THREE.Group | null = null;
  private laundryStaffTargetX = 18.65;
  private laundryStaffTargetZ = 2.55;
  private laundryStaffFaceYaw = -Math.PI / 2;
  private laundryStaffCarry: 'none' | 'dirty' | 'clean' = 'none';
  private warungCustomerVisuals = new Map<
    string,
    {
      root: THREE.Group;
      rig: AnimatedFbxCharacter | null;
      badge: THREE.Sprite;
      targetX: number;
      targetZ: number;
    }
  >();
  private departingWarungCustomers: {
    root: THREE.Group;
    rig: AnimatedFbxCharacter | null;
    exitX: number;
    exitZ: number;
  }[] = [];
  private playerLaundryBasket: THREE.Group | null = null;
  private playerBasketDirtyGroup: THREE.Group | null = null;
  private playerBasketCleanGroup: THREE.Group | null = null;
  private trafficVehicles: {
    kind: 'car' | 'mpv' | 'bike';
    group: THREE.Group;
    wheels: THREE.Object3D[];
    baseSpeed: number;
    currentSpeed: number;
    dir: 1 | -1;
    laneZ: number;
    halfLen: number;
    halfWidth: number;
    omelanSprite: THREE.Sprite | null;
    omelanTimer: number;
    lastOmelanIdx: number;
  }[] = [];
  private streetWalkers: {
    id: string;
    rig: AnimatedFbxCharacter;
    umbrellaColor: number;
    speed: number;
    dir: 1 | -1;
    laneZ: number;
    zOffset: number;
    spawnT: number;
    kresekMesh: THREE.Group;
    pecelPhase: 'walk' | 'to_warung' | 'waiting' | 'from_warung';
    pecelTimer: number;
    pecelCooldown: number;
    poolIdx: number;
    swapping?: boolean;
  }[] = [];
  private streetWalkerCursor = 4;
  private readonly streetWalkerPool = STREET_WALKER_POOL;
  private tenantGlbByRoom: ({ url: string; height: number } | null)[] = [];
  private playerCarriedPlantGroup: THREE.Group | null = null;
  private playerCarriedPlantKind: 'bonsai' | 'maple' | null = null;
  private talkingStreetNpcId: string | null = null;
  private talkingTenantRoomIndex: number | null = null;
  private rainGroup = new THREE.Group();
  private rainPuddlesGroup = new THREE.Group();
  private puddleRipples: { mesh: THREE.Mesh; phase: number; speed: number; maxScale: number }[] = [];
  private roadMat: THREE.MeshStandardMaterial | null = null;
  private roadTileMat: THREE.MeshStandardMaterial | null = null;
  private yardFloorMat: THREE.MeshStandardMaterial | null = null;
  private yardBMat: THREE.MeshStandardMaterial | null = null;
  private wetness = 0;
  private rainGeo: THREE.BufferGeometry | null = null;
  private rainVelocities: Float32Array | null = null;
  private isRaining = false;
  private skyColorRain = new THREE.Color(0x64748b);
  private cozyWindowMats: THREE.MeshPhysicalMaterial[] = [];
  private porchBulbMats: THREE.MeshStandardMaterial[] = [];
  private rightFenceMesh!: THREE.Mesh;
  private gateSignMesh!: THREE.Mesh;
  private resSignMesh!: THREE.Mesh;
  private currentKosName = 'Kos Berkah';
  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private ambientLight: THREE.AmbientLight;
  private porchLights: THREE.PointLight[] = [];
  private nightLampHaloMat: THREE.SpriteMaterial | null = null;
  private nightLampHalos: THREE.Sprite[] = [];
  private interactRing: THREE.Mesh | null = null;
  private interactRingMat: THREE.MeshBasicMaterial | null = null;

  private addNightLampHalo(x: number, y: number, z: number, scale = 1.65) {
    if (!this.nightLampHaloMat) {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
        g.addColorStop(0, 'rgba(255, 241, 200, 0.92)');
        g.addColorStop(0.35, 'rgba(255, 198, 108, 0.45)');
        g.addColorStop(1, 'rgba(255, 170, 64, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      this.nightLampHaloMat = new THREE.SpriteMaterial({
        map: tex,
        color: 0xffd79a,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0,
      });
    }
    const sp = new THREE.Sprite(this.nightLampHaloMat);
    sp.position.set(x, y, z);
    sp.scale.set(scale, scale, 1);
    sp.visible = false;
    this.scene.add(sp);
    this.nightLampHalos.push(sp);
  }
  private mobileRoomLight: THREE.PointLight | null = null;
  private mobileBathLight: THREE.PointLight | null = null;
  private streetLight: THREE.PointLight;
  private shadowDirty = true;
  private lastShadowSunX = -999;
  private lastShadowSunY = -999;
  private animFrameCounter = 0;
  private dynamicColliderPool: AABB[] = [];
  private lastWalkerRotateAt = 0;
  private cloudInstanced: THREE.InstancedMesh | null = null;
  private cloudData: { x: number; y: number; z: number; scale: number; puffs: [number, number, number, number][] }[] = [];
  private cloudTmpObj = new THREE.Object3D();
  private rainMaxVerts = 0;
  private rooms: RoomVisuals[] = [];

  private wifiLedMat!: THREE.MeshStandardMaterial;
  private wifiAlertSprite!: THREE.Sprite;
  private trashMeshes = new Map<string, THREE.Group>();

  private prospectiveRig: AnimatedFbxCharacter | null = null;
  private prospectiveId: string | null = null;
  private prospectiveBadge: THREE.Sprite | null = null;
  private prospectivePhase: 'arriving_sidewalk' | 'arriving_gate' | 'waiting' = 'waiting';
  private prospectiveEntryDir: -1 | 1 = 1;
  private departingProspective: { rig: AnimatedFbxCharacter; stage: number; exitX: number } | null = null;
  private movingInTenant: {
    rig: AnimatedFbxCharacter;
    roomIndex: number;
    waypoints: { x: number; y: number; z: number }[];
    wpIdx: number;
  } | null = null;
  private nightGuestRig: AnimatedFbxCharacter | null = null;
  private nightGuestSpawning = false;
  private departingNightGuest: { rig: AnimatedFbxCharacter; stage: 0 | 1 } | null = null;
  private ojolRig: AnimatedFbxCharacter | null = null;
  private ojolSpawning = false;
  private ojolPkgBox: THREE.Mesh | null = null;
  private playerCarryPkgGroup: THREE.Group | null = null;
  private doorDroppedPkgGroup: THREE.Group | null = null;
  private playerCarryKresekGroup: THREE.Group | null = null;
  private doorDroppedKresekGroup: THREE.Group | null = null;
  private playerHandPropGroup: THREE.Group | null = null;
  private playerHandPropMeshes: Record<'broom' | 'watering' | 'coffee', THREE.Group> | null = null;
  private playerHandPropKind: 'broom' | 'watering' | 'coffee' | null = null;
  private playerHandPropTimer = 0;
  private ojolBadge: THREE.Sprite | null = null;
  private ojolScooter: { group: THREE.Group; wheels: THREE.Object3D[]; bagLid: THREE.Object3D } | null = null;
  private ojolPhase: 'riding_in' | 'dismount_bag' | 'walk_gate' | 'walk_spot' | 'waiting' = 'waiting';
  private ojolPhaseTimer = 0;
  private ojolEntryDir: -1 | 1 = -1;
  private departingOjol: {
    rig: AnimatedFbxCharacter;
    scooter: { group: THREE.Group; wheels: THREE.Object3D[]; bagLid: THREE.Object3D } | null;
    stage: number;
    exitX: number;
  } | null = null;
  public onOjolParked: (() => void) | null = null;
  public onRivalArrived: ((stage: number) => void) | null = null;
  public onTrafficHonk: ((kind: 'car' | 'motor') => void) | null = null;
  private ojolHonkCooldown = 0;
  private tenantIds: (string | null)[] = Array(9).fill(null);

  // Warm Warung Life golden-hour / cozy sky palette
  private skyColorDay = new THREE.Color(0x9bd6f2);
  private skyColorMorning = new THREE.Color(0xffdcb5);
  private skyColorEvening = new THREE.Color(0xf59d67);
  private skyColorNight = new THREE.Color(0x18233d);
  private currentSky = new THREE.Color(0x9bd6f2);
  private skyDomeMat!: THREE.ShaderMaterial;

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = this.currentSky;
    this.scene.fog = new THREE.Fog(0x9bd6f2, 28, 78);

    // Atmospheric gradient sky dome + glowing sun disk (Roadhouse / Warung Life realistic sky!)
    this.skyDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x3b8fd8) },
        horizonColor: { value: new THREE.Color(0xffe9cf) },
        sunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
        sunStrength: { value: 1.0 },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform float sunStrength;
        varying vec3 vPos;
        void main() {
          vec3 dir = normalize(vPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.52));
          float sd = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.94, 0.80) * pow(sd, 120.0) * 1.4 * sunStrength;
          col += vec3(1.0, 0.88, 0.68) * pow(sd, 12.0) * 0.25 * sunStrength;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(165, 24, 16), this.skyDomeMat);
    skyDome.renderOrder = -1;
    this.scene.add(skyDome);

    // Bright, pleasant stylized daylight & clear moonlit night (never pitch black on mobile/Android!)
    this.ambientLight = new THREE.AmbientLight(0xeef4ff, 0.42);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xdbeeff, 0x9c8b78, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe8cc, 2.05);
    this.sunLight.position.set(16, 24, 18);
    const isMobileGpu =
      (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) ||
      (typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
    this.isMobileGpu = isMobileGpu;
    this.sunLight.castShadow = !isMobileGpu;
    this.sunLight.shadow.mapSize.set(isMobileGpu ? 512 : 1024, isMobileGpu ? 512 : 1024);
    // Pool 2 dynamic room PointLights across ALL devices (PC + Mobile) instead of 32 static per-room PointLights!
    // Cuts active PointLights in WebGL fragment shaders from ~36 down to 5 — massive late-game FPS boost when kos is huge!
    this.mobileRoomLight = new THREE.PointLight(0xffe9bd, 0.0, 7.5);
    this.mobileBathLight = new THREE.PointLight(0xfffbeb, 0.0, 5.2);
    this.scene.add(this.mobileRoomLight, this.mobileBathLight);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 75;
    const d = 27;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.radius = 3.5;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0xaac8e8, 0.14);
    this.fillLight.position.set(-16, 14, -12);
    this.scene.add(this.fillLight);

    this.streetLight = new THREE.PointLight(0xffcf77, 0, 24, 1);
    this.streetLight.position.set(-6.5, 4.3, 7.2);
    this.scene.add(this.streetLight);
    this.addNightLampHalo(-6.5, 4.3, 7.2, 2.35);

    // Player root group; populated via setPlayerAppearance()
    this.playerRoot.position.set(0, 0, 2.8);
    this.playerRoot.rotation.y = Math.PI;
    this.scene.add(this.playerRoot);
    this.ensurePlayerHandProps();

    this.buildEnvironment();
    this.buildKosBuilding();
    this.buildYardAndProps();
    this.loadRealisticProps();
    this.buildClouds();
    this.buildStreetLife();
    this.buildRainSystem();
    this.buildInteractRing();
  }

  private buildInteractRing() {
    // Lightweight golden ground ring highlighting the currently targeted interactable
    const ringGeo = new THREE.RingGeometry(0.42, 0.56, 28);
    ringGeo.rotateX(-Math.PI / 2);
    this.interactRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.interactRing = new THREE.Mesh(ringGeo, this.interactRingMat);
    this.interactRing.visible = false;
    this.interactRing.renderOrder = 2;
    this.scene.add(this.interactRing);
  }

  public setInteractHighlight(worldPos: THREE.Vector3 | null) {
    if (!this.interactRing) return;
    if (!worldPos) {
      this.interactRing.visible = false;
      return;
    }
    // Snap cleanly above the actual floor slab at (x, z, y) so the ring is never buried
    // underneath raised veranda tiles, room slabs, Blok B marble porch, or sidewalks.
    let floorY = 0.045;
    if (worldPos.y > 2.6) {
      floorY = 3.26;
    } else if (worldPos.z < -1.0 && worldPos.x > 9.8 && worldPos.x < 23.0) {
      floorY = 0.24;
    } else if (worldPos.z < -1.0 && worldPos.x >= -6.7 && worldPos.x <= 6.7) {
      floorY = worldPos.z < -3.5 ? 0.185 : 0.165;
    } else if ((worldPos.z >= 6.0 && worldPos.z <= 8.3) || (worldPos.z >= 15.1 && worldPos.z <= 17.9)) {
      floorY = 0.145;
    }
    this.interactRing.position.set(worldPos.x, floorY, worldPos.z);
    this.interactRing.visible = true;
  }

  public setPlayerAppearance(appearance: PlayerAppearance): Promise<void> {
    const reqId = ++this.playerReqId;
    if (this.playerRig) {
      this.playerRoot.remove(this.playerRig.group);
      this.playerRig = null;
    }
    return quaterniusChars
      .createAsync(quaterniusOptsFromPlayer(appearance))
      .then((char) => {
        if (reqId !== this.playerReqId) return;
        if (this.playerRig) {
          this.playerRoot.remove(this.playerRig.group);
        }
        this.playerRig = char;
        this.playerRoot.add(char.group);
      })
      .catch((err) => logAssetError('Gagal memuat karakter pemain:', err));
  }

  public setPlayerWalking(walking: boolean) {
    this.playerRig?.setWalking(walking);
  }

  public setTalkingStreetNpc(npcId: string | null) {
    this.talkingStreetNpcId = npcId;
  }

  public getTenantGlbForRoom(roomIdx: number): { url: string; height: number } | null {
    return this.tenantGlbByRoom[roomIdx] ?? null;
  }

  public setTalkingTenantRoom(roomIndex: number | null) {
    this.talkingTenantRoomIndex = roomIndex;
  }

  public setPlayerSitting(sitting: boolean) {
    this.playerRig?.setSitting(sitting);
  }

  private playerSprinting = false;

  public setPlayerSprinting(sprinting: boolean) {
    this.playerSprinting = sprinting;
  }

  /** Toggle lightweight graphics preset (reduces street walkers & traffic vehicles without lowering 1.0x resolution) */
  public setGraphicsLite(lite: boolean) {
    this.streetWalkers.forEach((w, idx) => {
      w.rig.group.visible = !lite || idx < 2;
    });
    this.trafficVehicles.forEach((v, idx) => {
      v.group.visible = !lite || idx < 2;
    });
  }

  public setLaundryStaffTask(
    targetX: number,
    targetZ: number,
    faceYaw: number,
    carry: 'none' | 'dirty' | 'clean',
    gesture?: 'wave' | 'nod' | null
  ) {
    this.laundryStaffTargetX = targetX;
    this.laundryStaffTargetZ = targetZ;
    this.laundryStaffFaceYaw = faceYaw;
    this.laundryStaffCarry = carry;
    if (gesture && this.laundryStaffRig) {
      this.laundryStaffRig.playGesture?.(gesture, 0.85);
    }
  }

  public isLaundryStaffAtTarget(): boolean {
    if (!this.laundryStaffRig) return true;
    const pos = this.laundryStaffRig.group.position;
    return Math.hypot(this.laundryStaffTargetX - pos.x, this.laundryStaffTargetZ - pos.z) <= 0.14;
  }

  public despawnNightGuestImmediate() {
    this.nightGuestReqId++;
    this.nightGuestSpawning = false;
    if (this.nightGuestRig) {
      this.removeInteractable(this.nightGuestRig.group);
      this.scene.remove(this.nightGuestRig.group);
      this.nightGuestRig = null;
    }
    if (this.departingNightGuest) {
      this.scene.remove(this.departingNightGuest.rig.group);
      this.departingNightGuest = null;
    }
  }

  /** Ojol baru boleh diambil paketnya setelah parkir, turun, buka bagasi, & berdiri di spot tunggu */
  /**
   * Play a 4-second construction animation (bamboo scaffolding + orange tarp + rising dust puffs + smooth rise)
   * when building Lantai 2, Blok B, or Blok B Lantai 2. Zero external assets, cleaned up via removeAndDispose.
   */
  public playConstructionAnimation(kind: 'lantai_2' | 'lahan_baru' | 'blok_b_lantai_2') {
    if (this.constructionAnim) {
      const prev = this.constructionAnim;
      prev.targetGroup.scale.set(1, 1, 1);
      prev.targetGroup.position.y = 0;
      if (prev.roofGroup) prev.roofGroup.position.y = 3.18;
      removeAndDispose(this.scene, prev.fxGroup);
      this.constructionAnim = null;
    }

    const isFloor2A = kind === 'lantai_2';
    const isBlockB2 = kind === 'blok_b_lantai_2';
    const targetGroup = isFloor2A
      ? this.secondFloorGroup
      : isBlockB2
        ? this.blockBSecondFloorGroup
        : this.blockBGroup;
    const roofGroup = isFloor2A ? this.roofGroup : isBlockB2 ? this.blockBRoof : null;
    const anchorY = isFloor2A || isBlockB2 ? 3.18 : 0;
    const centerX = isFloor2A ? 0 : 14.5;
    const centerZ = -4.35;
    const halfW = 6.55;
    const frontZ = centerZ + 3.45;
    const backZ = centerZ - 3.35;
    const scafBaseY = anchorY;
    const scafH = 3.35;

    const fxGroup = new THREE.Group();
    const scaffoldGroup = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xb47b44, roughness: 0.85 });
    const plankMat = new THREE.MeshStandardMaterial({ color: 0xd6a56e, roughness: 0.82 });
    const tarpMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.78,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    });
    const poleGeo = new THREE.CylinderGeometry(0.055, 0.06, scafH, 6);
    const poleCoords: [number, number][] = [
      [centerX - halfW, frontZ],
      [centerX - halfW * 0.35, frontZ],
      [centerX + halfW * 0.35, frontZ],
      [centerX + halfW, frontZ],
      [centerX - halfW, backZ],
      [centerX + halfW, backZ],
    ];
    for (const [px, pz] of poleCoords) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(px, scafBaseY + scafH * 0.5, pz);
      scaffoldGroup.add(pole);
    }
    const beamGeo = new THREE.BoxGeometry(halfW * 2 + 0.3, 0.09, 0.14);
    for (const by of [scafBaseY + 1.15, scafBaseY + 2.35, scafBaseY + scafH - 0.12]) {
      const beam = new THREE.Mesh(beamGeo, plankMat);
      beam.position.set(centerX, by, frontZ);
      scaffoldGroup.add(beam);
    }
    // Orange construction tarp banner across the front scaffolding
    const tarp = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 1.75, 1.15), tarpMat);
    tarp.position.set(centerX, scafBaseY + 1.75, frontZ + 0.09);
    scaffoldGroup.add(tarp);
    fxGroup.add(scaffoldGroup);

    const dustGeo = new THREE.SphereGeometry(0.42, 7, 6);
    const dustPuffs: { mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number; speed: number }[] = [];
    for (let i = 0; i < 14; i++) {
      const dMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xfef3c7 : 0xe7e5e4,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(dustGeo, dMat);
      const frac = i / 13;
      const baseX = centerX - halfW + frac * (halfW * 2);
      const baseZ = frontZ - 0.35 + (i % 3) * 0.35;
      const baseY = scafBaseY + 0.25 + (i % 4) * 0.55;
      mesh.position.set(baseX, baseY, baseZ);
      fxGroup.add(mesh);
      dustPuffs.push({ mesh, baseX, baseY, baseZ, phase: (i * 0.23) % 1, speed: 0.55 + (i % 4) * 0.14 });
    }

    this.scene.add(fxGroup);
    targetGroup.visible = true;
    targetGroup.scale.set(1, 0.05, 1);
    targetGroup.position.y = anchorY * (1 - 0.05);
    if (roofGroup) roofGroup.position.y = 0.05 * 3.18;

    this.constructionAnim = {
      kind,
      elapsed: 0,
      duration: 4.0,
      targetGroup,
      roofGroup,
      anchorY,
      fxGroup,
      scaffoldGroup,
      dustPuffs,
    };
  }

  private updateConstructionAnimation(dt: number) {
    const anim = this.constructionAnim;
    if (!anim) return;
    anim.elapsed += dt;
    const t = Math.min(1, anim.elapsed / anim.duration);

    // Smooth ease-out rise from 12%..86% of the 4s animation
    const riseRaw = Math.max(0, Math.min(1, (t - 0.1) / 0.76));
    const ease = 1 - Math.pow(1 - riseRaw, 3);
    const scaleY = 0.05 + ease * 0.95;
    anim.targetGroup.visible = true;
    anim.targetGroup.scale.set(1, scaleY, 1);
    anim.targetGroup.position.y = anim.anchorY * (1 - scaleY);
    if (anim.roofGroup) {
      anim.roofGroup.position.y = scaleY * 3.18;
    }

    // Subtle construction vibration on scaffolding; sink away smoothly in the final 15%
    if (t < 0.85) {
      anim.scaffoldGroup.position.y = Math.sin(anim.elapsed * 26) * 0.025;
      anim.scaffoldGroup.scale.setScalar(1);
    } else {
      const out = (t - 0.85) / 0.15;
      anim.scaffoldGroup.position.y = -out * 0.65;
      anim.scaffoldGroup.scale.set(1, Math.max(0.05, 1 - out), 1);
    }

    // Billowing dust puffs
    const fadeOut = t > 0.82 ? Math.max(0, 1 - (t - 0.82) / 0.18) : 1;
    for (const p of anim.dustPuffs) {
      p.phase = (p.phase + dt * p.speed) % 1;
      const sc = 0.55 + p.phase * 1.45;
      p.mesh.scale.setScalar(sc);
      p.mesh.position.set(
        p.baseX + Math.sin(anim.elapsed * 2.5 + p.baseX) * 0.28,
        p.baseY + p.phase * 2.1,
        p.baseZ + p.phase * 0.45
      );
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(p.phase * Math.PI) * 0.62 * fadeOut;
    }

    if (t >= 1) {
      anim.targetGroup.scale.set(1, 1, 1);
      anim.targetGroup.position.y = 0;
      if (anim.roofGroup) anim.roofGroup.position.y = 3.18;
      removeAndDispose(this.scene, anim.fxGroup);
      this.constructionAnim = null;
      this.shadowDirty = true;
    }
  }

  public isOjolReadyForPickup(): boolean {
    return this.ojolPhase === 'waiting' && Boolean(this.ojolRig) && Boolean(this.ojolPkgBox?.visible);
  }

  public isStaffNearNightGuest(): boolean {
    if (!this.staffRig || !this.staffRig.group.visible || !this.nightGuestRig) return false;
    const sp = this.staffRig.group.position;
    const np = this.nightGuestRig.group.position;
    return Math.hypot(np.x - sp.x, np.z - sp.z) <= 1.55;
  }

  public playPlayerGesture(gesture: CharacterGesture, duration = 1.15) {
    this.playerRig?.playGesture?.(gesture, duration);
  }

  public resetTransientActors() {
    this.pakRtReqId++;
    this.nightGuestReqId++;
    this.ojolReqId++;
    this.prospectiveId = null;
    this.nightGuestSpawning = false;
    this.ojolSpawning = false;
    if (this.movingInTenant) {
      removeAndDispose(this.scene, this.movingInTenant.rig.group);
      this.movingInTenant = null;
    }
    if (this.departingProspective) {
      removeAndDispose(this.scene, this.departingProspective.rig.group);
      this.departingProspective = null;
    }
    if (this.prospectiveRig) {
      this.removeInteractable(this.prospectiveRig.group);
      removeAndDispose(this.scene, this.prospectiveRig.group);
      this.prospectiveRig = null;
      this.prospectiveBadge = null;
    }
    if (this.departingOjol) {
      removeAndDispose(this.scene, this.departingOjol.rig.group);
      if (this.departingOjol.scooter) removeAndDispose(this.scene, this.departingOjol.scooter.group);
      this.departingOjol = null;
    }
    if (this.ojolRig) {
      this.removeInteractable(this.ojolRig.group);
      removeAndDispose(this.scene, this.ojolRig.group);
      this.ojolRig = null;
      this.ojolBadge = null;
      this.ojolPkgBox = null;
    }
    if (this.ojolScooter) {
      removeAndDispose(this.scene, this.ojolScooter.group);
      this.ojolScooter = null;
    }
    if (this.departingNightGuest) {
      removeAndDispose(this.scene, this.departingNightGuest.rig.group);
      this.departingNightGuest = null;
    }
    if (this.nightGuestRig) {
      this.removeInteractable(this.nightGuestRig.group);
      removeAndDispose(this.scene, this.nightGuestRig.group);
      this.nightGuestRig = null;
    }
    if (this.pakRtRig) {
      removeAndDispose(this.scene, this.pakRtRig.group);
      this.pakRtRig = null;
      this.pakRtBadge = null;
      this.pakRtPhase = 'idle';
    }
    if (this.rivalSomadRig) {
      this.removeInteractable(this.rivalSomadRig.group);
      removeAndDispose(this.scene, this.rivalSomadRig.group);
      this.rivalSomadRig = null;
      this.rivalSomadSpawning = false;
    }
  }

  private ensurePlayerHandProps() {
    if (this.playerHandPropGroup) return;
    const root = new THREE.Group();
    root.position.set(0.26, 0.86, 0.28);

    // Clean recognizable wooden-handle flat-bristle broom (angled cleanly forward & down to the ground)
    const broom = new THREE.Group();
    broom.rotation.x = 0.55;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.12, 6), this.mat(0x92400e, 0.85));
    stick.position.set(0, -0.18, 0);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.055), this.mat(0x1e293b, 0.7));
    collar.position.set(0, -0.72, 0);
    const bristles = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.05), this.mat(0xb45309, 0.95));
    bristles.position.set(0, -0.82, 0);
    broom.add(stick, collar, bristles);

    const watering = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.22, 8), this.mat(0x16a34a, 0.45));
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.26, 6), this.mat(0x15803d, 0.45));
    spout.position.set(0, 0.04, 0.16);
    spout.rotation.x = 1.05;
    watering.add(body, spout);

    const coffee = new THREE.Group();
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.12, 8), this.mat(0xf8fafc, 0.3));
    const brew = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.015, 8), this.mat(0x451a03, 0.2));
    brew.position.y = 0.055;
    coffee.add(mug, brew);

    root.add(broom, watering, coffee);
    root.visible = false;
    this.playerRoot.add(root);
    this.playerHandPropGroup = root;
    this.playerHandPropMeshes = { broom, watering, coffee };
  }

  public setPlayerHandProp(kind: 'broom' | 'watering' | 'coffee' | null, duration = 1.6) {
    this.ensurePlayerHandProps();
    this.playerHandPropKind = kind;
    this.playerHandPropTimer = kind ? duration : 0;
    if (this.playerHandPropGroup && this.playerHandPropMeshes) {
      this.playerHandPropGroup.visible = Boolean(kind);
      this.playerHandPropMeshes.broom.visible = kind === 'broom';
      this.playerHandPropMeshes.watering.visible = kind === 'watering';
      this.playerHandPropMeshes.coffee.visible = kind === 'coffee';
    }
  }

  public setPlayerCarriedPlant(kind: 'bonsai' | 'maple' | null) {
    this.playerCarriedPlantKind = kind;
    if (!kind) {
      if (this.playerCarriedPlantGroup) this.playerCarriedPlantGroup.visible = false;
      return;
    }
    if (!this.playerCarriedPlantGroup) {
      this.playerCarriedPlantGroup = new THREE.Group();
      this.playerCarriedPlantGroup.position.set(0, 0.88, 0.46);
      this.playerRoot.add(this.playerCarriedPlantGroup);
    }
    const g = this.playerCarriedPlantGroup;
    g.clear();
    const tpl = kind === 'maple' ? this.mapleTemplate : this.bonsaiTemplate;
    if (tpl) {
      const clone = tpl.clone(true);
      clone.scale.setScalar(kind === 'maple' ? 0.36 : 0.45);
      clone.position.set(0, -0.05, 0);
      g.add(clone);
    } else {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.1, 0.18, 10),
        this.mat(0xb45309, 0.78)
      );
      pot.position.y = 0.09;
      const soil = new THREE.Mesh(
        new THREE.CylinderGeometry(0.125, 0.125, 0.02, 10),
        this.mat(0x451a03, 0.95)
      );
      soil.position.y = 0.18;
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.035, 0.24, 6),
        this.mat(0x78350f, 0.85)
      );
      trunk.position.y = 0.28;
      const foliage = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.19, 1),
        this.mat(kind === 'maple' ? 0xdc2626 : 0x15803d, 0.7)
      );
      foliage.position.y = 0.46;
      g.add(pot, soil, trunk, foliage);
    }
    g.visible = true;
  }

  public playTenantGesture(roomIndex: number, gesture: CharacterGesture, duration = 1.15) {
    this.rooms[roomIndex]?.tenantRig?.playGesture?.(gesture, duration);
  }

  public playProspectGesture(gesture: CharacterGesture, duration = 1.2) {
    this.prospectiveRig?.playGesture?.(gesture, duration);
  }

  public faceProspectiveTowardPlayer(playerPos: THREE.Vector3) {
    if (!this.prospectiveRig) return;
    const p = this.prospectiveRig.group.position;
    this.prospectiveRig.group.rotation.y = Math.atan2(playerPos.x - p.x, playerPos.z - p.z);
  }

  public startPakRtIntro(onArrived: () => void) {
    if (this.pakRtRig) {
      this.scene.remove(this.pakRtRig.group);
      this.pakRtRig = null;
      this.pakRtBadge = null;
    }
    this.pakRtPhase = 'approach';
    this.pakRtOnArrived = onArrived;
    this.pakRtOnLeft = null;
    this.pakRtLeftNotified = false;
    const reqId = ++this.pakRtReqId;
    quaterniusChars
      .createAsync({
      gender: 'male',
      outfitStyle: 'batik',
      accessory: 'peci',
      skinColor: 0xd9a074,
      hairColor: 0x334155,
      shirtColor: 0x7c2d12,
      pantsColor: 0x1e293b,
      bodyBuild: 62,
      heightRatio: 52,
      isPakRw: true,
    })
      .then((rig) => {
        if (reqId !== this.pakRtReqId) return;
        rig.group.position.set(0.2, 0.02, -0.45);
        rig.group.rotation.y = 0;
        rig.setWalking(true);

        const badge = makeBadgeSprite('PAK RW', '#d97706');
        badge.position.set(0, 2.38, 0);
        rig.group.add(badge);

        this.scene.add(rig.group);
        this.pakRtRig = rig;
        this.pakRtBadge = badge;
      })
      .catch(() => {
        onArrived();
      });
  }

  public playPakRtGesture(gesture: CharacterGesture, duration = 1.1) {
    this.pakRtRig?.playGesture?.(gesture, duration);
  }

  public getPetCatPos(): THREE.Vector3 | null {
    return this.petCatGroup ? this.petCatGroup.position.clone() : null;
  }

  public getPetDogPos(): THREE.Vector3 | null {
    return this.petDogGroup ? this.petDogGroup.position.clone() : null;
  }

  public playStaffGesture(gesture: CharacterGesture, duration = 1.1) {
    this.staffRig?.playGesture?.(gesture, duration);
  }

  private buildPetCat3D(petName = 'Kucing'): THREE.Group {
    const g = new THREE.Group();
    this.petCatLegs = [];
    this.petCatTail = null;

    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.55, 0.78),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitBox.position.set(0, 0.28, 0);
    g.add(hitBox);

    const tex = new THREE.TextureLoader().load('./models/pets/cat_albedo.jpg');
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    const furMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.82,
      metalness: 0.02,
    });

    createGltfLoader().load('./models/pets/cat_oyen.glb', (gltf) => {
      const cat = gltf.scene;
      cat.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.material = furMat;
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      g.add(cat);
    });

    const badge = makeBadgeSprite(petName.slice(0, 8).toUpperCase(), '#f97316');
    badge.position.set(0, 0.82, 0);
    badge.scale.set(0.95, 0.42, 1);
    g.add(badge);

    return g;
  }

  private buildPetDog3D(petName = 'Pug'): THREE.Group {
    const g = new THREE.Group();

    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.65, 0.85),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitBox.position.set(0, 0.32, 0);
    g.add(hitBox);

    const tex = new THREE.TextureLoader().load('./models/pets/pug_albedo.jpg');
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    const furMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.82,
      metalness: 0.02,
    });

    createGltfLoader().load('./models/pets/pug_dog.glb', (gltf) => {
      const pug = gltf.scene;
      pug.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.material = furMat;
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      g.add(pug);
    });

    const badge = makeBadgeSprite(petName.slice(0, 8).toUpperCase(), '#d97706');
    badge.position.set(0, 0.92, 0);
    badge.scale.set(0.92, 0.42, 1);
    g.add(badge);

    return g;
  }

  public sendPakRtAway(onLeft: () => void) {
    if (!this.pakRtRig) {
      onLeft();
      return;
    }
    this.pakRtPhase = 'leaving_sidestep';
    this.pakRtOnLeft = onLeft;
    this.pakRtLeftNotified = false;
    this.pakRtRig.setWalking(true);
  }

  public walkProspectiveIntoRoom(roomIndex: number) {
    if (!this.prospectiveRig) return;
    const rv = this.rooms[roomIndex];
    if (!rv) return;
    this.removeInteractable(this.prospectiveRig.group);
    if (this.prospectiveBadge) this.prospectiveBadge.visible = false;
    const rig = this.prospectiveRig;
    this.prospectiveRig = null;
    this.prospectiveBadge = null;
    this.prospectiveId = null;

    if (this.movingInTenant) {
      this.scene.remove(this.movingInTenant.rig.group);
    }

    const waypoints: { x: number; y: number; z: number }[] = [];
    if (rv.floor === 2) {
      // Walk to exterior stairs on the left side, climb up, then walk along Floor 2 balcony (& skybridge if Blok B) to room door!
      waypoints.push({ x: -6.82, y: 0.02, z: 2.05 });
      waypoints.push({ x: -6.82, y: 0.24, z: 1.5 });
      waypoints.push({ x: -6.82, y: 3.24, z: -1.3 });
      waypoints.push({ x: -6.82, y: FLOOR2_Y, z: -2.22 });
      if (rv.block === 'B') {
        waypoints.push({ x: 7.25, y: FLOOR2_Y, z: -2.22 });
      }
      waypoints.push({ x: rv.centerX, y: FLOOR2_Y, z: -2.22 });
      waypoints.push({ x: rv.centerX, y: FLOOR2_Y, z: -5.2 });
    } else if (rv.block === 'B') {
      this.pushKolamSafeWaypoints(waypoints, rig.group.position.x, rig.group.position.z, 11.8, -0.35);
      waypoints.push({ x: 11.8, y: 0.04, z: -0.35 });
      waypoints.push({ x: rv.centerX, y: 0.12, z: -1.9 });
      waypoints.push({ x: rv.centerX, y: 0.14, z: -5.2 });
    } else {
      waypoints.push({ x: rv.centerX, y: 0.12, z: -1.9 });
      waypoints.push({ x: rv.centerX, y: 0.14, z: -5.2 });
    }
    rig.setWalking(true);
    this.movingInTenant = { rig, roomIndex, waypoints, wpIdx: 0 };
  }

  public playNightGuestGesture(gesture: CharacterGesture, duration = 1.2) {
    this.nightGuestRig?.playGesture?.(gesture, duration);
  }

  private feedbackParticles: {
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    age: number;
    life: number;
    spin: number;
  }[] = [];

  private feedbackCashGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.022, 8);
  private feedbackDustGeo = new THREE.SphereGeometry(0.065, 6, 5);
  private feedbackSparkGeo = new THREE.OctahedronGeometry(0.06, 0);
  private feedbackMatPool: THREE.MeshBasicMaterial[] = Array.from(
    { length: 12 },
    () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 })
  );

  public spawnFeedbackBurst(pos: THREE.Vector3, kind: FeedbackBurstKind) {
    const palette: Record<FeedbackBurstKind, number[]> = {
      cash: [0xfacc15, 0x22c55e, 0xfef08a],
      sparkle: [0x38bdf8, 0xfde047, 0xffffff],
      heart: [0xf43f5e, 0xfb7185, 0xfda4af],
      dust: [0xe7e5e4, 0xd6d3d1, 0xfef3c7],
      alert: [0xef4444, 0xf97316, 0xfef08a],
    };
    const colors = palette[kind];
    const count = this.isMobileGpu ? 6 : kind === 'dust' ? 10 : 12;
    const geo =
      kind === 'cash'
        ? this.feedbackCashGeo
        : kind === 'dust'
          ? this.feedbackDustGeo
          : this.feedbackSparkGeo;
    for (let i = 0; i < count; i++) {
      const mat =
        this.feedbackMatPool.pop() ??
        new THREE.MeshBasicMaterial({
          color: colors[i % colors.length],
          transparent: true,
          opacity: 0.95,
        });
      mat.color.setHex(colors[i % colors.length]);
      mat.opacity = 0.95;
      const mesh = new THREE.Mesh(geo, mat);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 0.65 + Math.random() * 0.85;
      mesh.position.set(
        pos.x + Math.cos(ang) * 0.16,
        pos.y + 1.15 + Math.random() * 0.35,
        pos.z + Math.sin(ang) * 0.16
      );
      this.scene.add(mesh);
      this.feedbackParticles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 1.35 + Math.random() * 0.85, Math.sin(ang) * spd),
        age: 0,
        life: 0.72 + Math.random() * 0.25,
        spin: (Math.random() - 0.5) * 9,
      });
    }
  }

  public spawnPlayerFeedback(kind: FeedbackBurstKind) {
    this.spawnFeedbackBurst(this.playerRoot.position, kind);
  }

  public spawnRoomFeedback(roomIndex: number, kind: FeedbackBurstKind) {
    const rv = this.rooms[roomIndex];
    if (!rv) {
      this.spawnPlayerFeedback(kind);
      return;
    }
    if (rv.tenantRig) {
      this.spawnFeedbackBurst(rv.tenantRig.group.position, kind);
    } else {
      this.spawnFeedbackBurst(new THREE.Vector3(rv.centerX, rv.baseY, -5.2), kind);
    }
  }

  private sharedBumpMap: THREE.CanvasTexture | null = null;
  private isMobileGpu =
    (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) ||
    (typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
  private isAndroidGpu =
    typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

  private mat(
    color: number,
    roughness = 0.78,
    map?: THREE.Texture
  ): THREE.MeshStandardMaterial {
    if (this.isAndroidGpu) {
      // Fast Lambert shader on Android GPUs (3x-4x faster fragment throughput on Adreno 610/Mali, same crisp colors & textures!)
      return new THREE.MeshLambertMaterial({
        color,
        map,
      }) as unknown as THREE.MeshStandardMaterial;
    }
    const useBump = Boolean(map) && !this.isMobileGpu;
    if (useBump && !this.sharedBumpMap) {
      this.sharedBumpMap = makeBumpTexture(4, 4, 24);
      this.sharedBumpMap.userData.shared = true;
    }
    const params: THREE.MeshStandardMaterialParameters = {
      color,
      roughness,
      metalness: 0.04,
      flatShading: false,
    };
    if (map) params.map = map;
    if (useBump && this.sharedBumpMap) {
      params.bumpMap = this.sharedBumpMap;
      params.bumpScale = 0.025;
    }
    return new THREE.MeshStandardMaterial(params);
  }

  /** Disables shadow casting on small static decor meshes for mobile/tablet GPUs (characters keep their shadows). */
  public pruneMobileShadowCasters() {
    if (!this.isMobileGpu) return;
    const sphere = new THREE.Sphere();
    const ws = new THREE.Vector3();
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.castShadow || o.userData.shadowPruned) return;
      o.userData.shadowPruned = true;
      if (o instanceof THREE.SkinnedMesh) return;
      const g = o.geometry as THREE.BufferGeometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      if (!g.boundingSphere) return;
      sphere.copy(g.boundingSphere);
      o.getWorldScale(ws);
      const radius = sphere.radius * Math.max(Math.abs(ws.x), Math.abs(ws.y), Math.abs(ws.z));
      if (radius < 0.75) o.castShadow = false;
    });
  }

  private addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
    parent: THREE.Object3D = this.scene,
    castShadow = true,
    receiveShadow = true
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    // On mobile/tablet GPUs, skip shadow casting for small decor/trim boxes (<1.5m) to slash shadow draw calls
    mesh.castShadow = castShadow && (!this.isMobileGpu || Math.max(w, h, d) >= 1.5);
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    return mesh;
  }

  private buildEnvironment() {
    // Rich tropical grass surround (wide 260×260 so the map horizon dissolves seamlessly into atmospheric fog!)
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(260, 260),
      this.mat(0xffffff, 0.92, makeGrassTexture())
    );
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    this.scene.add(grass);
    this.groundPlane = grass;

    // Distant silhouette trees & neighbor rooftops behind & beside the kos so the horizon feels lush & expansive!
    const distTrunkMat = this.mat(0x5c3a21, 0.92);
    const distLeafMats = [this.mat(0x2d6a4f, 0.88), this.mat(0x1b4332, 0.9), this.mat(0x40916c, 0.86)];
    const distWallMat = this.mat(0xd6cfc2, 0.9);
    const distRoofMat = this.mat(0x8c3b20, 0.86);
    const distantTrees: [number, number, number][] = [
      [-36, -24, 1.05], [-26, -28, 1.15], [-16, -30, 1.05], [-6, -31, 1.15], [5, -31, 1.1],
      [16, -30, 1.15], [26, -28, 1.05], [36, -25, 1.1], [44, -22, 1.05],
      [-40, -10, 1.1], [-38, 2, 1.0], [44, -8, 1.1], [46, 4, 1.0],
    ];
    const distCrownGeo = new THREE.DodecahedronGeometry(1, 1);
    distantTrees.forEach(([tx, tz, sc], ti) => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * sc, 0.24 * sc, 2.4 * sc, 7), distTrunkMat);
      trunk.position.set(tx, 1.2 * sc, tz);
      this.scene.add(trunk);
      const leafMat = distLeafMats[ti % distLeafMats.length];
      for (const [ox, oy, oz, rx, ry, rz] of [
        [0, 2.75, 0, 1.35, 1.0, 1.3],
        [-0.75, 2.45, 0.35, 0.92, 0.78, 0.9],
        [0.72, 2.52, -0.3, 0.95, 0.8, 0.92],
        [0.12, 3.35, 0.1, 0.85, 0.72, 0.85],
      ]) {
        const crown = new THREE.Mesh(distCrownGeo, leafMat);
        crown.position.set(tx + ox * sc, oy * sc, tz + oz * sc);
        crown.scale.set(rx * sc, ry * sc, rz * sc);
        this.scene.add(crown);
      }
    });
    const distantHouses: [number, number, number, number][] = [
      [-28, -22, 6.2, 4.4], [-14, -24, 7.0, 4.8], [6, -25, 6.8, 4.6], [26, -23, 6.4, 4.5],
      [-34, -14, 5.8, 4.2], [43.5, -14, 6.2, 4.4],
    ];
    for (const [hx, hz, hw, hd] of distantHouses) {
      this.addBox(hw, 3.2, hd, hx, 1.6, hz, distWallMat, this.scene, false, false);
      const hr = new THREE.Mesh(new THREE.ConeGeometry(Math.max(hw, hd) * 0.72, 2.2, 4), distRoofMat);
      hr.rotation.y = Math.PI / 4;
      hr.position.set(hx, 4.2, hz);
      this.scene.add(hr);
    }

    // Natural warm stone/paving courtyard (grounded outdoor tone — no bleached pastel glare!)
    this.yardFloorMat = this.mat(0xffffff, 0.72, makeWarmFloorTexture('#cbb8a2', '#bfa991', '#9a8672', 7, 3));
    const yardFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(15.6, 7.2),
      this.yardFloorMat
    );
    yardFloor.rotation.x = -Math.PI / 2;
    yardFloor.position.set(0, 0.012, 2.3);
    yardFloor.receiveShadow = true;
    this.scene.add(yardFloor);

    // Realistic 1024px HD Indonesian pebbled asphalt road with dedicated 512px crushed-stone bump map
    this.roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeAsphaltTexture(20, 2, true),
      bumpMap: makeAsphaltBumpTexture(20, 2),
      bumpScale: 0.22,
      roughness: 0.92,
      metalness: 0.03,
    });
    // Crisp square-aspect gravel asphalt material specifically scaled for 14.75m x 7m highway_road.glb tiles
    this.roadTileMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeAsphaltTexture(4, 2, false),
      bumpMap: makeAsphaltBumpTexture(4, 2),
      bumpScale: 0.24,
      roughness: 0.92,
      metalness: 0.03,
    });
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 8.6),
      this.roadMat
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.004, 11.2);
    road.receiveShadow = true;
    this.scene.add(road);

    // High-detail organic mirror-like rain puddles + animated expanding raindrop ripple rings!
    const puddleTex = makePuddleTexture();
    const puddleMat = new THREE.MeshStandardMaterial({
      map: puddleTex,
      color: 0xffffff,
      roughness: 0.03,
      metalness: 0.48,
      envMapIntensity: 2.2,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const puddleSpecs: [number, number, number, number, number][] = [
      [-11.5, 8.25, 3.4, 1.75, 0.12],
      [-4.2, 11.85, 3.8, 1.85, -0.18],
      [3.8, 8.2, 3.5, 1.7, 0.25],
      [10.5, 11.7, 4.0, 1.95, -0.09],
      [18.2, 8.35, 3.4, 1.75, 0.3],
      [-2.1, 3.85, 1.15, 0.8, 0.42],
      [4.4, 3.15, 1.25, 0.85, -0.35],
    ];
    const rippleGeo = new THREE.RingGeometry(0.1, 0.135, 24);
    for (let pi = 0; pi < puddleSpecs.length; pi++) {
      const [px, pz, sx, sz, rot] = puddleSpecs[pi];
      const p = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), puddleMat);
      p.rotation.x = -Math.PI / 2;
      p.rotation.z = rot;
      p.position.set(px, 0.023, pz);
      this.rainPuddlesGroup.add(p);

      // Add 2 animated raindrop ripple rings per puddle (proportionally scaled for smaller yard puddles!)
      const isYardPuddle = pz < 6.0;
      for (let ri = 0; ri < 2; ri++) {
        const rMat = new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const rMesh = new THREE.Mesh(rippleGeo, rMat);
        rMesh.rotation.x = -Math.PI / 2;
        const ox = (ri === 0 ? -0.18 : 0.18) * sx;
        const oz = (ri === 0 ? 0.12 : -0.14) * sz;
        rMesh.position.set(px + ox, 0.026, pz + oz);
        this.rainPuddlesGroup.add(rMesh);
        this.puddleRipples.push({
          mesh: rMesh,
          phase: (pi * 0.37 + ri * 0.53) % 1,
          speed: 0.72 + (pi % 3) * 0.16,
          maxScale: isYardPuddle ? 1.15 + ri * 0.25 : 2.0 + ri * 0.55,
        });
      }
    }
    this.rainPuddlesGroup.visible = false;
    this.scene.add(this.rainPuddlesGroup);

    // Road center line + Zebra Cross right in front of the kos gate!
    const stripeMat = this.mat(0xf5efe6, 0.85);
    for (let x = -60; x <= 60; x += 4.5) {
      if (Math.abs(x) < 3.5) continue;
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.2), stripeMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(x, 0.025, 11.2);
      this.scene.add(stripe);
    }
    // Zebra cross bars
    for (let z = 8.2; z <= 14.3; z += 1.0) {
      const zbar = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.46), stripeMat);
      zbar.rotation.x = -Math.PI / 2;
      zbar.position.set(0, 0.026, z);
      this.scene.add(zbar);
    }

    // Wide warm sidewalk on Kos side (z = 6.08..7.72) AND extra-wide 3.5m sidewalk across the street (z = 14.72..18.22) — road stays a full 7m!
    this.addBox(160, 0.12, 1.65, 0, 0.06, 6.9, this.mat(0xdfbfa5, 0.86), this.scene, false, true);
    this.addBox(160, 0.12, 3.5, 0, 0.06, 16.47, this.mat(0xdfbfa5, 0.86), this.scene, false, true);

    // Iconic Indonesian Black-and-White painted curbs on BOTH sides of the road (Kanstin Hitam-Putih!)
    const curbBlack = this.mat(0x27272a, 0.8);
    const curbWhite = this.mat(0xf8fafc, 0.8);
    for (let i = -46; i <= 46; i++) {
      this.addBox(
        0.95,
        0.18,
        0.24,
        i * 0.96,
        0.09,
        7.72,
        i % 2 === 0 ? curbBlack : curbWhite,
        this.scene,
        true,
        true
      );
      this.addBox(
        0.95,
        0.18,
        0.24,
        i * 0.96,
        0.09,
        14.72,
        i % 2 === 0 ? curbBlack : curbWhite,
        this.scene,
        true,
        true
      );
    }

    // Visual boundary barriers at the left & right ends of the playable street (player stops here, NPCs & traffic pass freely!)
    const barrierPostMat = this.mat(0x334155, 0.72);
    const barrierStripeMat = this.mat(0xf59e0b, 0.55);
    const barrierWhiteMat = this.mat(0xf8fafc, 0.6);
    for (const bx of [-33.5, 35.5]) {
      const bg = new THREE.Group();
      bg.position.set(bx, 0, 0);
      // Kos-side sidewalk barrier (z = 6.08..7.72) & across-street sidewalk barrier (z = 14.72..18.22)
      for (const [z1, z2] of [
        [6.15, 7.65],
        [14.85, 18.1],
      ] as const) {
        const len = z2 - z1;
        const cz = (z1 + z2) / 2;
        this.addBox(0.14, 1.05, 0.14, 0, 0.52, z1, barrierPostMat, bg, false, false);
        this.addBox(0.14, 1.05, 0.14, 0, 0.52, z2, barrierPostMat, bg, false, false);
        this.addBox(0.1, 0.12, len, 0, 0.82, cz, barrierStripeMat, bg, false, false);
        this.addBox(0.1, 0.12, len, 0, 0.48, cz, barrierWhiteMat, bg, false, false);
      }
      // Overhead neighborhood portal gate pillars & top beam across the road (visual landmark — traffic & NPCs pass underneath!)
      this.addBox(0.24, 3.6, 0.24, 0, 1.8, 7.75, barrierPostMat, bg, false, false);
      this.addBox(0.24, 3.6, 0.24, 0, 1.8, 14.68, barrierPostMat, bg, false, false);
      this.addBox(0.22, 0.24, 7.2, 0, 3.55, 11.22, barrierStripeMat, bg, false, false);
      this.scene.add(bg);
    }

    // Neighboring realistic Indonesian houses across the street (z=22.9); left & right same-side plots stay open "TANAH DIJUAL" expansion lots!
    const roofTex = makeRoofTexture();
    const houseConfigs = [
      { x: -13, z: 22.9, w: 7.0, h: 3.5, d: 5.2, wall: 0xfde8d8, roof: 0xc4562a, faceRoad: true },
      { x: -1.5, z: 22.9, w: 6.6, h: 3.4, d: 5.0, wall: 0xe6f4ea, roof: 0x9a3412, faceRoad: true },
      { x: 11, z: 22.9, w: 6.8, h: 3.4, d: 5.2, wall: 0xe3e8fa, roof: 0xb54420, faceRoad: true },
    ];

    // Two future-expansion empty lots flanking Kos (Left & Right) with perimeter wood fence & "TANAH DIJUAL" signboards
    const futureSaleSignTex = makeCanvasTexture(360, 200, (ctx, w, h) => {
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#dc2626';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TANAH DIJUAL', w / 2, 74);
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('LAHAN EKSPANSI', w / 2, 122);
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('Segera Hadir', w / 2, 160);
    });
    const futureLotPostMat = this.mat(0x78350f, 0.82);
    const futureLotRailMat = this.mat(0xa16207, 0.8);
    const futureLotSignMat = new THREE.MeshStandardMaterial({ map: futureSaleSignTex, roughness: 0.55 });
    const futureLotBackMat = this.mat(0x64748b, 0.78);
    let futureLotIdx = 0;
    for (const lot of [
      { cx: -26.4, cz: -1.14, w: 10.6, d: 14.32, signX: -26.4, signZ: 5.15, rotY: 0.12, faceNegZ: false },
      { cx: -14.8, cz: -1.14, w: 10.6, d: 14.32, signX: -14.8, signZ: 5.15, rotY: 0.12, faceNegZ: false },
      { cx: 28.4, cz: -1.14, w: 10.6, d: 14.32, signX: 28.4, signZ: 5.15, rotY: -0.12, faceNegZ: false },
      // Across-the-street far-left & far-right expansion lots (flush to across-street sidewalk z=18.28, facing road -Z)
      { cx: -25.4, cz: 24.28, w: 12.6, d: 12.0, signX: -25.4, signZ: 19.15, rotY: Math.PI - 0.12, faceNegZ: true },
      { cx: 26.2, cz: 24.28, w: 13.6, d: 12.0, signX: 26.2, signZ: 19.15, rotY: Math.PI + 0.12, faceNegZ: true },
    ]) {
      futureLotIdx += 1;
      const lotGroup = new THREE.Group();
      const minX = lot.cx - lot.w / 2;
      const maxX = lot.cx + lot.w / 2;
      const minZ = lot.cz - lot.d / 2;
      const maxZ = lot.cz + lot.d / 2;
      const frontZ = lot.faceNegZ ? minZ : maxZ;
      const backZ = lot.faceNegZ ? maxZ : minZ;
      // Perimeter wooden posts + horizontal rails (double rails on road-facing front)
      this.addBox(lot.w, 0.08, 0.08, lot.cx, 0.78, frontZ, futureLotRailMat, lotGroup, false, false);
      this.addBox(lot.w, 0.08, 0.08, lot.cx, 0.42, frontZ, futureLotRailMat, lotGroup, false, false);
      this.addBox(lot.w, 0.08, 0.08, lot.cx, 0.78, backZ, futureLotRailMat, lotGroup, false, false);
      this.addBox(0.08, 0.08, lot.d, minX, 0.78, lot.cz, futureLotRailMat, lotGroup, false, false);
      this.addBox(0.08, 0.08, lot.d, maxX, 0.78, lot.cz, futureLotRailMat, lotGroup, false, false);
      for (let px = minX; px <= maxX + 0.01; px += lot.w / 4) {
        this.addBox(0.14, 1.05, 0.14, px, 0.52, maxZ, futureLotPostMat, lotGroup, false, false);
        this.addBox(0.14, 1.05, 0.14, px, 0.52, minZ, futureLotPostMat, lotGroup, false, false);
      }
      for (let pz = minZ + 3.35; pz < maxZ - 0.5; pz += 3.35) {
        this.addBox(0.14, 1.05, 0.14, minX, 0.52, pz, futureLotPostMat, lotGroup, false, false);
        this.addBox(0.14, 1.05, 0.14, maxX, 0.52, pz, futureLotPostMat, lotGroup, false, false);
      }
      // Prominent elevated "TANAH DIJUAL" signboard with posts mounted behind the board (z = -0.10) so zero wood pokes through the text!
      const signPivot = new THREE.Group();
      signPivot.position.set(lot.signX, 0, lot.signZ);
      signPivot.rotation.y = lot.rotY;
      this.addBox(0.12, 2.75, 0.12, -0.88, 1.38, -0.1, futureLotPostMat, signPivot, true, false);
      this.addBox(0.12, 2.75, 0.12, 0.88, 1.38, -0.1, futureLotPostMat, signPivot, true, false);
      this.addBox(2.35, 1.3, 0.09, 0, 2.28, 0, futureLotBackMat, signPivot, true, false);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 1.22), futureLotSignMat);
      face.position.set(0, 2.28, 0.055);
      signPivot.add(face);
      tagInteractable(signPivot, {
        id: `future_lot_sale_${futureLotIdx}`,
        kind: 'future_lot_sale',
        label: 'Papan Tanah Dijual — Lahan Ekspansi',
      });
      this.interactables.push(signPivot);
      lotGroup.add(signPivot);
      this.scene.add(lotGroup);
    }
    const hWoodMat = this.mat(0x7c2d12, 0.72);
    const hFrameMat = this.mat(0xf8fafc, 0.65);
    const hGlassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.14, metalness: 0.35 });
    const hPlinthMat = this.mat(0x64748b, 0.85);
    const hTileMat = this.mat(0xe2e8f0, 0.78);
    const hCanopyMat = this.mat(0x334155, 0.6);
    const hLampMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.75 });
    const hFenceMat = this.mat(0xf1f5f9, 0.8);

    for (const h of houseConfigs) {
      const g = new THREE.Group();
      g.position.set(h.x, 0, h.z);
      // Across-the-street houses rotate 180° so their front porch, door, & windows face the road (-Z)!
      if (h.faceRoad) g.rotation.y = Math.PI;

      const frontZ = h.d / 2;
      // Stone foundation plinth + main house body + white fascia trim
      this.addBox(h.w + 0.2, 0.3, h.d + 0.2, 0, 0.15, 0, hPlinthMat, g);
      this.addBox(h.w, h.h, h.d, 0, h.h / 2 + 0.12, 0, this.mat(h.wall, 0.84), g);
      this.addBox(h.w + 0.45, 0.16, h.d + 0.45, 0, h.h + 0.16, 0, hFrameMat, g);

      // Pitched tiled roof with overhanging eaves
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(h.w, h.d) * 0.8, 2.25, 4),
        this.mat(h.roof, 0.76, roofTex)
      );
      roof.position.y = h.h + 1.25;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      g.add(roof);

      // Raised tiled front porch (teras) + step + 2 veranda pillars + sloped canopy roof
      this.addBox(h.w * 0.88, 0.24, 1.35, 0, 0.12, frontZ + 0.65, hTileMat, g);
      this.addBox(1.6, 0.12, 0.42, 0, 0.06, frontZ + 1.45, hPlinthMat, g);
      for (const px of [-h.w * 0.38, h.w * 0.38]) {
        this.addBox(0.24, 2.55, 0.24, px, 1.48, frontZ + 1.15, hFrameMat, g);
        this.addBox(0.3, 0.32, 0.3, px, 0.36, frontZ + 1.15, hPlinthMat, g);
      }
      const canopy = this.addBox(h.w * 0.92, 0.12, 1.55, 0, 2.82, frontZ + 0.72, hCanopyMat, g);
      canopy.rotation.x = 0.14;

      // Wooden front door with white frame, brass handle, & warm porch lamp above
      this.addBox(1.12, 2.22, 0.09, -0.35, 1.32, frontZ + 0.03, hFrameMat, g);
      this.addBox(0.96, 2.1, 0.11, -0.35, 1.28, frontZ + 0.05, hWoodMat, g);
      this.addBox(0.06, 0.16, 0.05, 0.02, 1.24, frontZ + 0.12, this.mat(0xfbbf24, 0.35), g);
      const porchLamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), hLampMat);
      porchLamp.position.set(-0.35, 2.56, frontZ + 0.16);
      g.add(porchLamp);

      // 2 Front framed glass windows (left & right of door) with sills & cross-bars
      for (const wx of [-h.w * 0.32, h.w * 0.22]) {
        this.addBox(1.26, 1.28, 0.09, wx, 1.65, frontZ + 0.03, hFrameMat, g);
        this.addBox(1.1, 1.12, 0.06, wx, 1.65, frontZ + 0.06, hGlassMat, g);
        this.addBox(0.06, 1.14, 0.08, wx, 1.65, frontZ + 0.07, hFrameMat, g);
        this.addBox(1.14, 0.06, 0.08, wx, 1.65, frontZ + 0.07, hFrameMat, g);
        this.addBox(1.38, 0.08, 0.18, wx, 1.0, frontZ + 0.08, hPlinthMat, g);
      }

      // Side window + wall-mounted AC outdoor unit
      this.addBox(0.09, 1.05, 1.1, h.w / 2 + 0.03, 1.75, 0, hFrameMat, g);
      this.addBox(0.06, 0.9, 0.96, h.w / 2 + 0.06, 1.75, 0, hGlassMat, g);
      this.addBox(0.28, 0.44, 0.62, -h.w / 2 - 0.14, 2.25, 0.8, hFrameMat, g);

      // Low front yard fence + potted shrubs flanking the porch
      const fenceZ = frontZ + 2.05;
      this.addBox(h.w * 0.34, 0.82, 0.18, -h.w * 0.33, 0.41, fenceZ, hFenceMat, g);
      this.addBox(h.w * 0.34, 0.82, 0.18, h.w * 0.33, 0.41, fenceZ, hFenceMat, g);
      this.addBox(0.28, 1.08, 0.28, -0.95, 0.54, fenceZ, hPlinthMat, g);
      this.addBox(0.28, 1.08, 0.28, 0.95, 0.54, fenceZ, hPlinthMat, g);
      for (const potX of [-1.45, 1.45]) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.32, 10), this.mat(0xb45309, 0.78));
        pot.position.set(potX, 0.38, frontZ + 1.05);
        g.add(pot);
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), this.mat(0x22c55e, 0.75));
        bush.position.set(potX, 0.68, frontZ + 1.05);
        g.add(bush);
      }

      this.scene.add(g);

      // Solid collider covering neighbor house, porch, & front yard fence (fenceZ = frontZ + 2.05)
      this.colliders.push({
        minX: h.x - h.w / 2 - 0.18,
        maxX: h.x + h.w / 2 + 0.18,
        minZ: h.faceRoad ? h.z - h.d / 2 - 2.22 : h.z - h.d / 2 - 0.18,
        maxZ: h.faceRoad ? h.z + h.d / 2 + 0.18 : h.z + h.d / 2 + 2.22,
        floor: 1,
      });
    }

    // Lush tropical trees around perimeter (kept completely clear of Blok A, Blok B, & both empty expansion lots!)
    const treeCoords = [
      [-22.2, 2.6], [-22.5, -7.8], [-15.0, -14.8],
      [35.6, 2.6], [35.8, -7.8], [28.4, -14.8],
      [-5.5, -16.2], [2.0, -16.5], [14.5, -17.2],
      [-7.0, 19.3], [17.2, 20.5],
    ];
    for (const [tx, tz] of treeCoords) {
      this.addFluffyTree(tx, tz, 0.95 + Math.random() * 0.35);
    }

    // Street lamp post
    const poleMat = this.mat(0x334155, 0.55);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.6, 14), poleMat);
    pole.position.set(-7.2, 2.3, 6.22);
    pole.castShadow = true;
    this.scene.add(pole);
    this.addBox(0.9, 0.1, 0.1, -6.8, 4.55, 7.0, poleMat);
    const lampGlobe = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 16, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfde047,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      })
    );
    lampGlobe.position.set(-6.5, 4.42, 7.2);
    this.scene.add(lampGlobe);
  }

  private addFluffyTree(x: number, z: number, scale = 1) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ((x * 7 + z * 13) % 6.28);
    this.treeModelMounts.push({ group: g, scale });
    this.colliders.push({
      minX: x - 0.38 * scale,
      maxX: x + 0.38 * scale,
      minZ: z - 0.38 * scale,
      maxZ: z + 0.38 * scale,
      floor: 1,
    });

    const barkMat = this.mat(0xffffff, 0.92, makeWoodTexture('#5e3d24', '#3b2414'));
    // Flared lower trunk + textured main trunk
    const rootBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24 * scale, 0.4 * scale, 0.55 * scale, 10),
      barkMat
    );
    rootBase.position.y = 0.27 * scale;
    rootBase.castShadow = true;
    rootBase.receiveShadow = true;
    g.add(rootBase);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16 * scale, 0.25 * scale, 2.05 * scale, 12),
      barkMat
    );
    trunk.position.y = 1.25 * scale;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    // 4 visible woody branches spreading into the canopy
    const branches: [number, number, number, number, number][] = [
      [0.32, 2.05, 0.16, 0.35, -0.58],
      [-0.34, 2.1, 0.2, 0.42, 0.56],
      [0.08, 2.15, -0.34, -0.58, -0.18],
      [-0.18, 2.25, -0.2, -0.38, 0.45],
    ];
    for (const [bx, by, bz, rx, rz] of branches) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * scale, 0.1 * scale, 1.05 * scale, 8), barkMat);
      br.position.set(bx * scale, by * scale, bz * scale);
      br.rotation.set(rx, 0, rz);
      br.castShadow = true;
      g.add(br);
    }

    // Layered tropical foliage canopy (irregular sculpted clusters, shaded bottom -> sunlit crown)
    const leafMats = [
      this.mat(0x245c2c, 0.88), // deep underside shade
      this.mat(0x2f7537, 0.84), // rich tropical green
      this.mat(0x418d3e, 0.82), // mid sunlit green
      this.mat(0x57a446, 0.8),  // warm sunlit crown highlights
    ];
    const clusters: [number, number, number, number, number, number, number][] = [
      [0, 2.9, 0, 1.15, 0.72, 1.12, 1],
      [-0.78, 2.48, 0.38, 0.86, 0.62, 0.82, 0],
      [0.82, 2.52, 0.32, 0.84, 0.64, 0.8, 0],
      [0.14, 2.5, -0.78, 0.88, 0.62, 0.84, 0],
      [-0.65, 2.58, -0.52, 0.78, 0.58, 0.76, 1],
      [0.68, 2.68, -0.45, 0.76, 0.58, 0.74, 1],
      [-0.42, 3.12, 0.44, 0.72, 0.54, 0.7, 2],
      [0.48, 3.16, 0.34, 0.7, 0.52, 0.68, 2],
      [0.05, 3.22, -0.46, 0.74, 0.54, 0.72, 2],
      [-0.18, 3.52, 0.14, 0.64, 0.48, 0.62, 3],
      [0.24, 3.48, -0.1, 0.58, 0.44, 0.56, 3],
    ];
    const leafGeo = new THREE.DodecahedronGeometry(1, 1);
    for (const [px, py, pz, sx, sy, sz, mi] of clusters) {
      const puff = new THREE.Mesh(leafGeo, leafMats[mi]);
      puff.position.set(px * scale, py * scale, pz * scale);
      puff.scale.set(sx * scale, sy * scale, sz * scale);
      puff.rotation.set(px * 0.7, py * 1.1, pz * 0.6);
      puff.castShadow = true;
      puff.receiveShadow = true;
      g.add(puff);
    }
    this.scene.add(g);
  }

  private buildStarterKumuhDetails() {
    // Authentic rundown Indonesian kos details (moss/damp wall stains, peeling plaster, rusty buckets,
    // old wooden crates, wild weeds, & weathered zinc patch) — ALL disappear when 'fasad_mewah' is bought!
    const mossMat = this.mat(0x4b5537, 0.96);
    const dampMat = this.mat(0x6b6356, 0.94);
    const plasterMat = this.mat(0x8c857b, 0.92);
    const rustMat = this.mat(0x7c3f23, 0.88);
    const oldWoodMat = this.mat(0x6e4f35, 0.9);
    const weedMat = this.mat(0x4d7c2b, 0.9);
    const zincMat = this.mat(0x78716c, 0.72);

    // 1. Damp/moss water-damage stains & peeling plaster patches strictly on SOLID wall sections (under windows & columns — NEVER across open doorways!)
    const wallPatches: [number, number, number, number, number][] = [
      [-5.68, 0.52, 0.45, 0.68, 0],
      [-3.18, 0.46, 0.85, 0.56, 1],
      [-2.02, 0.55, 0.48, 0.72, 0],
      [0.82, 0.48, 0.85, 0.58, 0],
      [2.02, 0.52, 0.48, 0.68, 1],
      [4.82, 0.5, 0.85, 0.6, 0],
      [5.68, 0.58, 0.42, 0.74, 1],
      [-3.2, 2.38, 0.72, 0.38, 2],
      [0.85, 2.42, 0.78, 0.38, 2],
      [4.85, 2.35, 0.68, 0.4, 2],
    ];
    for (const [px, py, pw, ph, kind] of wallPatches) {
      const m = kind === 0 ? mossMat : kind === 1 ? dampMat : plasterMat;
      this.addBox(pw, ph, 0.04, px, py, -3.4, m, this.starterKumuhGroup, false, false);
    }

    // 2. Cracked/stained patches on front concrete veranda floor
    for (const [vx, vz, vw, vd] of [
      [-4.6, -2.0, 1.35, 0.85],
      [-1.1, -2.45, 1.1, 0.7],
      [2.6, -1.9, 1.4, 0.9],
      [5.1, -2.6, 0.95, 0.75],
    ]) {
      this.addBox(vw, 0.02, vd, vx, 0.155, vz, dampMat, this.starterKumuhGroup, false, false);
    }

    // 3. Textured corrugated weathered zinc roof patch (tambalan seng bergelombang) on the starter roof
    const corrugatedTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#8b5e3c';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 10) {
        ctx.fillStyle = x % 20 === 0 ? 'rgba(180,140,105,0.45)' : 'rgba(65,40,25,0.42)';
        ctx.fillRect(x, 0, 5, h);
      }
      ctx.fillStyle = 'rgba(124,45,18,0.35)';
      ctx.fillRect(14, 18, 46, 38);
      ctx.fillRect(68, 66, 42, 34);
    });
    const texturedZincMat = new THREE.MeshStandardMaterial({ map: corrugatedTex, roughness: 0.85, metalness: 0.18 });
    const zincPatch = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.035, 1.45), texturedZincMat);
    zincPatch.position.set(2.4, 4.13, -2.55);
    zincPatch.rotation.x = 0.34;
    this.starterRoofPatchGroup.add(zincPatch);
    const rustPatch = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.035, 0.88), texturedZincMat);
    rustPatch.position.set(-3.1, 4.17, -2.45);
    rustPatch.rotation.x = 0.34;
    this.starterRoofPatchGroup.add(rustPatch);
    this.roofGroup.add(this.starterRoofPatchGroup);

    // 4. Cluttered old crates, dented rusty bucket, & leaning wooden plank in porch corner (far left & right)
    this.addBox(0.62, 0.44, 0.46, -5.65, 0.36, -1.75, oldWoodMat, this.starterKumuhGroup);
    const crateTop = this.addBox(0.48, 0.34, 0.38, -5.58, 0.74, -1.78, oldWoodMat, this.starterKumuhGroup);
    crateTop.rotation.y = 0.24;
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.34, 10), rustMat);
    bucket.position.set(5.55, 0.31, -1.65);
    this.starterKumuhGroup.add(bucket);
    const plank = this.addBox(0.16, 1.45, 0.06, 5.82, 0.82, -2.35, oldWoodMat, this.starterKumuhGroup);
    plank.rotation.z = 0.22;

    // 5. Wild weed clumps & mossy patches along the front fence & yard edges
    const weedSpots: [number, number][] = [
      [-6.2, 5.1], [-4.8, 5.25], [-2.4, 5.3], [2.8, 5.2], [5.1, 5.15], [6.4, 4.8],
      [-6.5, 1.8], [-6.4, -0.4], [6.5, 1.4], [6.4, -0.6],
    ];
    for (const [wx, wz] of weedSpots) {
      for (let i = 0; i < 3; i++) {
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.36 + (i % 2) * 0.14, 5), weedMat);
        blade.position.set(wx + (i - 1) * 0.14, 0.18, wz + ((i * 7) % 3 - 1) * 0.1);
        blade.rotation.z = (i - 1) * 0.25;
        this.starterKumuhGroup.add(blade);
      }
    }

    this.scene.add(this.starterKumuhGroup);
  }

  private buildKosBuilding() {
    this.acModelGroups = [];
    this.basinModelGroups = [];
    this.chairModelGroups = [];
    const wallCream = this.mat(0xffffff, 0.84, makeWallTexture());
    this.starterWallMat = wallCream;
    const woodMat = this.mat(0xffffff, 0.74, makeWoodTexture('#8f5428', '#6b3b18'));
    const darkWoodMat = this.mat(0xffffff, 0.76, makeWoodTexture('#5e3418', '#42220d'));
    const innerFloorMat = this.mat(
      0xffffff,
      0.74,
      makeWarmFloorTexture('#f6e2cb', '#efd7bc', '#d9bc9c', 9, 3)
    );
    const verandaTileMat = this.mat(
      0xffffff,
      0.74,
      makeWarmFloorTexture('#f3d4b8', '#ecc8a7', '#d4ad8c', 9, 2)
    );
    this.starterVerandaMat = verandaTileMat;
    const roofTileMat = this.mat(0xffffff, 0.72, makeRoofTexture());
    this.starterRoofMat = roofTileMat;

    // Base floor slab + warm veranda
    this.addBox(12.6, 0.16, 4.2, 0, 0.08, -5.5, innerFloorMat, this.scene, false, true);
    this.addBox(13.0, 0.14, 2.4, 0, 0.07, -2.3, verandaTileMat, this.scene, false, true);

    // Back wall is now built per-room with an open doorway into the rear en-suite bathroom (z = -7.45 .. -9.65)!

    // Side & divider walls
    // Outer left/right exterior walls extended full-depth to cover rear bathrooms uniformly in front facade cream paint!
    this.addBox(0.22, 3.2, 7.25, -6.0, 1.68, -7.08, wallCream);
    this.addBox(0.22, 3.2, 7.25, 6.0, 1.68, -7.08, wallCream);
    this.addBox(12.22, 3.2, 0.18, 0, 1.68, -10.68, wallCream);
    for (const wx of [-6.0, -2.0, 2.0, 6.0]) {
      if (wx === -2.0 || wx === 2.0) {
        this.addBox(0.22, 3.2, 4.1, wx, 1.68, -5.5, wallCream);
      }
      this.colliders.push({ minX: wx - 0.22, maxX: wx + 0.22, minZ: -7.6, maxZ: -3.4 });
    }

    // Ceiling (hides automatically when player enters a room in isometric view!)
    this.ceilingMesh = this.addBox(
      12.6,
      0.16,
      4.2,
      0,
      FLOOR2_Y,
      -5.5,
      this.mat(0xfdf5e8),
      this.scene,
      false,
      false
    );

    // Rich 3D Scalloped Terracotta Roof (Warung Life signature genteng!)
    this.roofGroup = new THREE.Group();
    const roofBack = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.18, 6.9), roofTileMat);
    roofBack.position.set(0, 3.98, -7.65);
    roofBack.rotation.x = -0.22;
    roofBack.castShadow = true;
    this.roofGroup.add(roofBack);

    const roofFront = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.2, 4.65), roofTileMat);
    roofFront.position.set(0, 3.92, -2.55);
    roofFront.rotation.x = 0.34;
    roofFront.castShadow = true;
    this.roofGroup.add(roofFront);

    // Sculpted 3D clay rib columns on front roof slope for tactile depth!
    const ribMat = this.mat(0xd45a2c, 0.72);
    this.starterRibMat = ribMat;
    for (let rx = -6.6; rx <= 6.6; rx += 0.55) {
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 4.65, 8), ribMat);
      rib.position.set(rx, 4.0, -2.55);
      rib.rotation.x = Math.PI / 2 + 0.34;
      rib.castShadow = true;
      this.roofGroup.add(rib);
    }

    // Top ridge cap
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 14.0, 14), this.mat(0x9e3514));
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set(0, 4.72, -4.45);
    this.roofGroup.add(ridge);

    // Solid triangular gable end walls (dinding gunungan segitiga) on left & right so the roof sits flush on the walls (NEVER floating!)
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-10.68, 3.16);
    gableShape.lineTo(-4.45, 4.68);
    gableShape.lineTo(-1.22, 3.16);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.24, bevelEnabled: false });
    gableGeo.rotateY(-Math.PI / 2);
    for (const gx of [-5.88, 6.12]) {
      const gableMesh = new THREE.Mesh(gableGeo, wallCream);
      gableMesh.position.set(gx, 0, 0);
      gableMesh.castShadow = true;
      gableMesh.receiveShadow = true;
      this.roofGroup.add(gableMesh);
    }
    // Front & rear top fascia beams bridging ceiling to roof eaves seamlessly
    this.addBox(12.24, 0.22, 0.2, 0, 3.22, -1.25, wallCream, this.roofGroup);
    this.addBox(12.24, 0.22, 0.2, 0, 3.22, -10.65, wallCream, this.roofGroup);

    // Realistic Indonesian roof eaves: dark wood fascia board (lisplang) + metal rainwater gutter (talang) + corner downspouts!
    const lisplangMat = this.mat(0x451a03, 0.78);
    const gutterMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.45 });
    this.addBox(13.9, 0.2, 0.08, 0, 3.16, -0.34, lisplangMat, this.roofGroup);
    this.addBox(13.9, 0.05, 0.14, 0, 3.07, -0.34, lisplangMat, this.roofGroup);
    const gutterPipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 13.95, 10, 1, false, 0, Math.PI),
      gutterMat
    );
    gutterPipe.rotation.z = Math.PI / 2;
    gutterPipe.rotation.x = Math.PI;
    gutterPipe.position.set(0, 3.11, -0.26);
    this.roofGroup.add(gutterPipe);
    // Corner vertical PVC rainwater downspouts (pipa talang kiri & kanan)
    for (const dx of [-6.08, 6.08]) {
      const downspout = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 3.1, 10), gutterMat);
      downspout.position.set(dx, 1.55, -1.16);
      downspout.castShadow = true;
      this.roofGroup.add(downspout);
      const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.92, 8), gutterMat);
      elbow.rotation.x = Math.PI / 2;
      elbow.position.set(dx, 3.06, -0.72);
      this.roofGroup.add(elbow);
    }

    this.scene.add(this.roofGroup);
    this.buildStarterKumuhDetails();

    // Realistic Indonesian veranda pillars: stone plinth base (umpak) + wooden column + capital + overhead beam!
    const umpakMat = this.mat(0x6b7280, 0.88);
    const umpakTrimMat = this.mat(0x4b5563, 0.82);
    this.addBox(12.24, 0.18, 0.22, 0, 3.1, -1.25, darkWoodMat);
    for (const px of [-6.0, -2.0, 2.0, 6.0]) {
      // Stepped natural stone base (umpak)
      this.addBox(0.38, 0.34, 0.38, px, 0.27, -1.25, umpakMat);
      this.addBox(0.42, 0.06, 0.42, px, 0.45, -1.25, umpakTrimMat);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.14, 2.66, 16), woodMat);
      pillar.position.set(px, 1.78, -1.25);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.scene.add(pillar);
      // Top wooden capital collar
      this.addBox(0.34, 0.1, 0.34, px, 3.02, -1.25, darkWoodMat);
      this.colliders.push({ minX: px - 0.22, maxX: px + 0.22, minZ: -1.45, maxZ: -1.05 });
    }

    // Realistic hanging veranda lantern lamps (metal shade + warm bulb!)
    const lampMetalMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.38, metalness: 0.65 });
    for (const lx of [-4.0, 0.0, 4.0]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.32, 8), lampMetalMat);
      rod.position.set(lx, 3.12, -1.6);
      this.scene.add(rod);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 14, 1, true), lampMetalMat);
      shade.material.side = THREE.DoubleSide;
      shade.position.set(lx, 2.94, -1.6);
      shade.castShadow = true;
      this.scene.add(shade);
      const lanternMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xffb347,
        emissiveIntensity: 0.65,
        roughness: 0.2,
      });
      this.porchBulbMats.push(lanternMat);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10), lanternMat);
      lantern.position.set(lx, 2.86, -1.6);
      this.scene.add(lantern);
      this.addNightLampHalo(lx, 2.84, -1.6, 1.55);

      if (!this.isMobileGpu || lx === 0) {
        const pLight = new THREE.PointLight(0xffb85c, 0.0, this.isMobileGpu ? 20 : 18, 1);
        pLight.position.set(lx, 2.75, -1.6);
        this.scene.add(pLight);
        this.porchLights.push(pLight);
      }
    }

    // 3 rooms
    [-4.0, 0.0, 4.0].forEach((cx, idx) => {
      this.buildRoomFrontAndInterior(cx, idx, 101 + idx, wallCream, woodMat, darkWoodMat);
    });

    // WiFi Router on veranda wall
    const wifiGroup = new THREE.Group();
    wifiGroup.position.set(-2.0, 2.05, -3.32);
    this.addBox(0.42, 0.14, 0.22, 0, 0, 0, this.mat(0x1e293b, 0.45), wifiGroup);
    const ant1 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 8), this.mat(0x0f172a));
    ant1.position.set(-0.14, 0.16, -0.04);
    wifiGroup.add(ant1);
    const ant2 = ant1.clone();
    ant2.position.x = 0.14;
    wifiGroup.add(ant2);

    this.wifiLedMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 0.9,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), this.wifiLedMat);
    led.position.set(0, 0, 0.11);
    wifiGroup.add(led);

    this.wifiAlertSprite = makeBadgeSprite('WiFi!', '#dc2626');
    this.wifiAlertSprite.position.set(0, 0.65, 0.15);
    this.wifiAlertSprite.visible = false;
    wifiGroup.add(this.wifiAlertSprite);

    tagInteractable(wifiGroup, {
      id: 'wifi_router',
      kind: 'wifi',
      label: 'Cek / Restart Router WiFi',
    });
    this.scene.add(wifiGroup);
    this.interactables.push(wifiGroup);

    // Build luxury & expansion groups (hidden until purchased so kos starts humble!)
    this.buildLuxuryAndExpansionUpgrades(wallCream, woodMat, darkWoodMat, roofTileMat);
  }

  private buildLuxuryAndExpansionUpgrades(
    wallCream: THREE.Material,
    woodMat: THREE.Material,
    darkWoodMat: THREE.Material,
    roofTileMat: THREE.Material
  ) {
    // 0. UPGRADE MURAH AWAL (Rak Sepatu, Dispenser Galon, Jemuran) + Sapu & Penyiram Harian
    this.rakSepatuGroup.visible = false;
    {
      const rx = -5.55;
      const rz = -3.72;
      this.addBox(0.92, 0.04, 0.32, rx, 0.14, rz, woodMat, this.rakSepatuGroup);
      this.addBox(0.92, 0.04, 0.32, rx, 0.42, rz, woodMat, this.rakSepatuGroup);
      this.addBox(0.92, 0.04, 0.32, rx, 0.70, rz, woodMat, this.rakSepatuGroup);
      this.addBox(0.05, 0.74, 0.32, rx - 0.44, 0.37, rz, darkWoodMat, this.rakSepatuGroup);
      this.addBox(0.05, 0.74, 0.32, rx + 0.44, 0.37, rz, darkWoodMat, this.rakSepatuGroup);
      // Sepasang sandal rapi di rak + keset teras
      this.addBox(0.11, 0.04, 0.22, rx - 0.24, 0.18, rz, this.mat(0x2563eb, 0.75), this.rakSepatuGroup);
      this.addBox(0.11, 0.04, 0.22, rx - 0.11, 0.18, rz, this.mat(0x2563eb, 0.75), this.rakSepatuGroup);
      this.addBox(0.11, 0.04, 0.22, rx + 0.12, 0.46, rz, this.mat(0xdc2626, 0.75), this.rakSepatuGroup);
      this.addBox(0.11, 0.04, 0.22, rx + 0.25, 0.46, rz, this.mat(0xdc2626, 0.75), this.rakSepatuGroup);
      const kesetMat = this.mat(0x92400e, 0.92);
      for (const kx of [-4.0, 0, 4.0]) {
        this.addBox(0.75, 0.02, 0.45, kx, 0.16, -2.55, kesetMat, this.rakSepatuGroup);
      }
      this.scene.add(this.rakSepatuGroup);
    }

    this.dispenserGroup.visible = false;
    {
      // Place dispenser group origin right on the dispenser on the front veranda/teras (so yellow ring & interaction sit on the dispenser, not at world 0,0,0!)
      this.dispenserGroup.position.set(5.45, 0, -3.08);
      const bodyMat = this.mat(0xf8fafc, 0.32);
      const galonMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 });
      this.addBox(0.36, 0.86, 0.36, 0, 0.56, 0, bodyMat, this.dispenserGroup);
      this.addBox(0.28, 0.16, 0.04, 0, 0.76, 0.17, this.mat(0x1e293b, 0.5), this.dispenserGroup);
      const galon = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.44, 10), galonMat);
      galon.position.set(0, 1.21, 0);
      this.dispenserGroup.add(galon);
      tagInteractable(this.dispenserGroup, {
        id: 'dispenser_galon',
        kind: 'dispenser_galon',
        label: 'Isi Ulang Galon Bersama',
      });
      this.scene.add(this.dispenserGroup);
      this.interactables.push(this.dispenserGroup);
    }

    this.jemuranGroup.visible = false;
    {
      const jx = -6.75;
      const jz = 1.65;
      const metalMat = this.mat(0xcbd5e1, 0.28);
      this.addBox(0.04, 1.15, 0.04, jx - 0.65, 0.58, jz, metalMat, this.jemuranGroup);
      this.addBox(0.04, 1.15, 0.04, jx + 0.65, 0.58, jz, metalMat, this.jemuranGroup);
      this.addBox(1.36, 0.035, 0.035, jx, 1.12, jz, metalMat, this.jemuranGroup);
      this.addBox(1.36, 0.035, 0.035, jx, 0.82, jz, metalMat, this.jemuranGroup);
      // 3 baju warna-warni dijemur
      this.addBox(0.32, 0.42, 0.04, jx - 0.38, 0.90, jz, this.mat(0x3b82f6, 0.85), this.jemuranGroup);
      this.addBox(0.32, 0.38, 0.04, jx, 0.92, jz, this.mat(0xf59e0b, 0.85), this.jemuranGroup);
      this.addBox(0.32, 0.40, 0.04, jx + 0.38, 0.91, jz, this.mat(0x10b981, 0.85), this.jemuranGroup);
      this.scene.add(this.jemuranGroup);
    }

    // Titik Sapu & Siram Halaman (di teras depan antara Kamar 102–103 agar langsung terlihat & tidak ketutupan tangga!)
    {
      const cx = 2.05;
      const cz = -3.12;
      this.yardChoreGroup.position.set(cx, 0.16, cz);
      // Sapu lidi bersandar + gembor siram hijau (posisi lokal di dalam yardChoreGroup agar deteksi jarak akurat!)
      const broomStick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.18, 6), woodMat);
      broomStick.position.set(-0.04, 0.62, -0.05);
      broomStick.rotation.x = -0.14;
      broomStick.rotation.z = -0.12;
      this.yardChoreGroup.add(broomStick);
      const broomHead = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.30, 7), this.mat(0xa16207, 0.9));
      broomHead.position.set(0.03, 0.15, 0.02);
      this.yardChoreGroup.add(broomHead);
      const canMat = this.mat(0x16a34a, 0.5);
      const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.24, 8), canMat);
      canBody.position.set(0.32, 0.12, 0.06);
      this.yardChoreGroup.add(canBody);
      const canSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.24, 6), this.mat(0x15803d, 0.5));
      canSpout.position.set(0.45, 0.19, 0.12);
      canSpout.rotation.z = -0.95;
      this.yardChoreGroup.add(canSpout);
      tagInteractable(this.yardChoreGroup, {
        id: 'yard_chore',
        kind: 'yard_chore',
        label: 'Sapu Halaman / Siram Tanaman',
      });
      this.scene.add(this.yardChoreGroup);
      this.interactables.push(this.yardChoreGroup);
    }

    // 1. TAMAN MEWAH & KOLAM AIR MANCUR REALISTIS
    this.tamanMewahGroup.visible = false;
    const fx0 = -4.3;
    const fz0 = 1.35;
    const graniteMat = this.mat(0x64748b, 0.72);
    const copingMat = this.mat(0xcbd5e1, 0.52);
    const basinFloorMat = this.mat(0x1e3a4c, 0.82);

    // Recessed dark stone basin + sculpted stone rim coping blocks
    const pondOuter = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.72, 0.28, 32), graniteMat);
    pondOuter.position.set(fx0, 0.14, fz0);
    pondOuter.castShadow = true;
    pondOuter.receiveShadow = true;
    this.tamanMewahGroup.add(pondOuter);

    const pondRimRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.12, 12, 32), copingMat);
    pondRimRing.rotation.x = Math.PI / 2;
    pondRimRing.position.set(fx0, 0.28, fz0);
    pondRimRing.castShadow = true;
    pondRimRing.receiveShadow = true;
    this.tamanMewahGroup.add(pondRimRing);

    const pondBasin = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.36, 0.08, 28), basinFloorMat);
    pondBasin.position.set(fx0, 0.18, fz0);
    this.tamanMewahGroup.add(pondBasin);

    // Reflective bright aqua-blue physical pond water (mirrors HDRI sky!)
    const pondWater = new THREE.Mesh(
      new THREE.CylinderGeometry(1.42, 1.42, 0.06, 32),
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0369a1,
        emissiveIntensity: 0.32,
        roughness: 0.04,
        metalness: 0.25,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.88,
        envMapIntensity: 2.1,
      })
    );
    pondWater.position.set(fx0, 0.255, fz0);
    this.tamanMewahGroup.add(pondWater);

    // Sparkling white foam splash ring + 4 animated expanding water ripple rings across the lower pond basin!
    const splashFoam = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.86, 32),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.55, depthWrite: false })
    );
    splashFoam.rotation.x = -Math.PI / 2;
    splashFoam.position.set(fx0, 0.288, fz0);
    this.tamanMewahGroup.add(splashFoam);

    for (let ri = 0; ri < 4; ri++) {
      const ripple = new THREE.Mesh(
        new THREE.RingGeometry(0.92, 1.0, 32),
        new THREE.MeshBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0.5, depthWrite: false })
      );
      ripple.rotation.x = -Math.PI / 2;
      ripple.position.set(fx0, 0.29 + ri * 0.001, fz0);
      this.tamanMewahGroup.add(ripple);
      this.fountainRipples.push(ripple);
    }

    // Solid anti-penetration collider for the koi pond & water fountain!
    this.colliders.push({
      minX: -5.92,
      maxX: -2.68,
      minZ: -0.25,
      maxZ: 2.98,
      floor: 1,
      requireTaman: true,
    });

    // 1b. KOLAM KOI MEWAH TENGAH (unlocked after Zona Kedua / Blok B! Replaces the small left pond!)
    this.kolamMewahGroup.visible = false;
    const cxK = 7.45;
    const czK = 1.65;
    const luxMarbleMat = this.mat(0xf8fafc, 0.28);
    const luxGoldMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.24, metalness: 0.85 });
    const luxDarkStoneMat = this.mat(0x334155, 0.65);

    // Octagonal marble plinth & coping rim (compact ~25% smaller so courtyard corridors stay spacious)
    const kBase = new THREE.Mesh(new THREE.CylinderGeometry(1.74, 1.85, 0.22, 8), luxDarkStoneMat);
    kBase.position.set(cxK, 0.11, czK);
    kBase.receiveShadow = true;
    this.kolamMewahGroup.add(kBase);

    const kRim = new THREE.Mesh(new THREE.TorusGeometry(1.57, 0.14, 10, 8), luxMarbleMat);
    kRim.rotation.x = Math.PI / 2;
    kRim.rotation.z = Math.PI / 8;
    kRim.position.set(cxK, 0.3, czK);
    kRim.castShadow = true;
    kRim.receiveShadow = true;
    this.kolamMewahGroup.add(kRim);

    const kBasin = new THREE.Mesh(new THREE.CylinderGeometry(1.46, 1.44, 0.08, 16), basinFloorMat);
    kBasin.position.set(cxK, 0.2, czK);
    this.kolamMewahGroup.add(kBasin);

    // Crystal glowing aqua water surface
    const kWater = new THREE.Mesh(
      new THREE.CylinderGeometry(1.48, 1.48, 0.06, 20),
      new THREE.MeshPhysicalMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.4,
        roughness: 0.05,
        metalness: 0.2,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.86,
      })
    );
    kWater.position.set(cxK, 0.285, czK);
    this.kolamMewahGroup.add(kWater);

    // 3-tier luxury marble & gold centerpiece fountain tower
    const tPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 0.55, 12), luxMarbleMat);
    tPedestal.position.set(cxK, 0.52, czK);
    tPedestal.castShadow = true;
    this.kolamMewahGroup.add(tPedestal);

    const tBowl1 = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.36, 0.2, 16), luxMarbleMat);
    tBowl1.position.set(cxK, 0.86, czK);
    tBowl1.castShadow = true;
    this.kolamMewahGroup.add(tBowl1);

    const tStem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.55, 10), luxMarbleMat);
    tStem.position.set(cxK, 1.18, czK);
    this.kolamMewahGroup.add(tStem);

    const tBowl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.2, 0.16, 14), luxMarbleMat);
    tBowl2.position.set(cxK, 1.48, czK);
    this.kolamMewahGroup.add(tBowl2);

    const tSpire = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 10), luxGoldMat);
    tSpire.position.set(cxK, 1.75, czK);
    this.kolamMewahGroup.add(tSpire);

    // Shimmering water pools inside fountain bowls + translucent falling water veils + animated droplets!
    const luxSprayMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const bowl2Pool = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.03, 14), luxSprayMat);
    bowl2Pool.position.set(cxK, 1.55, czK);
    this.kolamMewahGroup.add(bowl2Pool);
    const bowl1Pool = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.03, 16), luxSprayMat);
    bowl1Pool.position.set(cxK, 0.95, czK);
    this.kolamMewahGroup.add(bowl1Pool);
    // Translucent cascading water curtains falling over both tiers
    const veilTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.47, 0.56, 0.6, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
    );
    veilTop.position.set(cxK, 1.25, czK);
    this.kolamMewahGroup.add(veilTop);
    const veilMid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.98, 0.64, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false })
    );
    veilMid.position.set(cxK, 0.64, czK);
    this.kolamMewahGroup.add(veilMid);
    // 24 animated falling water jet droplets arcing from top spire + cascading from both bowls!
    const luxDropGeo = new THREE.SphereGeometry(0.036, 6, 6);
    for (let di = 0; di < 24; di++) {
      const dm = new THREE.Mesh(luxDropGeo, luxSprayMat);
      dm.position.set(cxK, 1.9, czK);
      this.kolamMewahGroup.add(dm);
      this.kolamMewahDrops.push({
        mesh: dm,
        angle: (di / 24) * Math.PI * 2 + (di % 3) * 0.35,
        phase: (di * 0.137) % 1,
        tier: di % 3, // 0 = top spire jet -> bowl2, 1 = bowl2 -> bowl1, 2 = bowl1 -> pond
      });
    }

    // Expanding water ripples
    for (let ri = 0; ri < 3; ri++) {
      const rp = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 0.62, 24),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.5, depthWrite: false })
      );
      rp.rotation.x = -Math.PI / 2;
      rp.position.set(cxK, 0.32 + ri * 0.002, czK);
      this.kolamMewahGroup.add(rp);
      this.kolamMewahRipples.push(rp);
    }

    // 5 animated colorful Koi fish swimming smoothly in circles!
    const luxKoiColors = [0xf97316, 0xfef08a, 0xef4444, 0xffffff, 0xfb923c];
    luxKoiColors.forEach((col, ki) => {
      const kg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.16, 4, 8), this.mat(col, 0.35));
      body.rotation.x = Math.PI / 2;
      kg.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.1, 4), this.mat(col, 0.4));
      tail.rotation.x = Math.PI / 2;
      tail.position.z = -0.14;
      kg.add(tail);
      kg.position.set(cxK, 0.25, czK);
      this.kolamMewahGroup.add(kg);
      this.kolamMewahKoi.push({
        mesh: kg,
        radius: 0.68 + (ki % 3) * 0.24,
        speed: (ki % 2 === 0 ? 1 : -1) * (0.45 + ki * 0.08),
        phase: (ki * Math.PI * 2) / luxKoiColors.length,
      });
    });

    // Floating lotus pads + 4 warm corner garden bollards
    const luxPadMat = this.mat(0x16a34a, 0.72);
    const luxLotusMat = this.mat(0xf472b6, 0.5);
    [
      [cxK - 0.92, czK + 0.68],
      [cxK + 0.95, czK - 0.64],
      [cxK - 0.85, czK - 0.78],
      [cxK + 0.82, czK + 0.78],
    ].forEach(([lx, lz], idx) => {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 10), luxPadMat);
      pad.position.set(lx, 0.32, lz);
      this.kolamMewahGroup.add(pad);
      if (idx % 2 === 0) {
        const flower = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.11, 6), luxLotusMat);
        flower.position.set(lx, 0.37, lz);
        this.kolamMewahGroup.add(flower);
      }
    });
    const bollardLampMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.9 });
    for (let bi = 0; bi < 4; bi++) {
      const a = (bi * Math.PI) / 2 + Math.PI / 4;
      const bx = cxK + Math.cos(a) * 1.84;
      const bz = czK + Math.sin(a) * 1.84;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.56, 8), luxDarkStoneMat);
      post.position.set(bx, 0.28, bz);
      this.kolamMewahGroup.add(post);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), bollardLampMat);
      glow.position.set(bx, 0.6, bz);
      this.kolamMewahGroup.add(glow);
    }

    // Two matching teak & wrought-iron park benches flanking left & right sides facing the central pond!
    const pondBenchWood = this.mat(0xffffff, 0.62, makeWoodTexture('#9a5b2c', '#6e3d19'));
    const pondBenchIron = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.34, metalness: 0.8 });
    for (const side of [-1, 1]) {
      const pb = new THREE.Group();
      const pbx = cxK + side * 2.95;
      pb.position.set(pbx, 0, czK);
      pb.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      for (const sz of [-0.18, -0.06, 0.06, 0.18]) {
        this.addBox(1.62, 0.045, 0.095, 0, 0.45, sz, pondBenchWood, pb);
      }
      for (let bi = 0; bi < 3; bi++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.095, 0.04), pondBenchWood);
        slat.position.set(0, 0.62 + bi * 0.125, -0.24 - bi * 0.025);
        slat.rotation.x = -0.18;
        slat.castShadow = true;
        pb.add(slat);
      }
      for (const lx of [-0.66, 0.66]) {
        this.addBox(0.055, 0.44, 0.055, lx, 0.22, 0.2, pondBenchIron, pb);
        this.addBox(0.055, 0.44, 0.055, lx, 0.22, -0.2, pondBenchIron, pb);
        this.addBox(0.05, 0.045, 0.48, lx, 0.42, 0, pondBenchIron, pb, false, false);
        const backBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.54, 0.045), pondBenchIron);
        backBar.position.set(lx, 0.7, -0.25);
        backBar.rotation.x = -0.18;
        pb.add(backBar);
        this.addBox(0.06, 0.04, 0.44, lx, 0.63, -0.02, pondBenchIron, pb);
      }
      tagInteractable(pb, {
        id: side === -1 ? 'garden_bench_pond_l' : 'garden_bench_pond_r',
        kind: 'garden_bench',
        label: 'Duduk Santai di Tepi Kolam',
      });
      this.kolamMewahGroup.add(pb);
      this.interactables.push(pb);
      this.colliders.push({
        minX: pbx - 0.22,
        maxX: pbx + 0.22,
        minZ: czK - 0.82,
        maxZ: czK + 0.82,
        floor: 1,
        requireKolamMewah: true,
      });
    }

    this.scene.add(this.kolamMewahGroup);
    // Solid anti-penetration collider for the compact central luxury koi pond (covers full 1.85m octagonal base)
    this.colliders.push({
      minX: cxK - 1.92,
      maxX: cxK + 1.92,
      minZ: czK - 1.92,
      maxZ: czK + 1.92,
      floor: 1,
      requireKolamMewah: true,
    });

    // Sculpted LatheGeometry classical stone/marble tiered water fountain
    const fStoneMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.38,
      metalness: 0.08,
      envMapIntensity: 0.85,
    });
    const fBrassMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.24,
      metalness: 0.82,
      envMapIntensity: 1.5,
    });
    const fWaterMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.76,
      roughness: 0.06,
      clearcoat: 1.0,
      envMapIntensity: 1.8,
    });

    const fountainPts: THREE.Vector2[] = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.46, 0.0),
      new THREE.Vector2(0.42, 0.08),
      new THREE.Vector2(0.24, 0.18),
      new THREE.Vector2(0.18, 0.42),
      new THREE.Vector2(0.28, 0.48),
      new THREE.Vector2(0.64, 0.56),
      new THREE.Vector2(0.68, 0.65),
      new THREE.Vector2(0.6, 0.66),
      new THREE.Vector2(0.5, 0.56),
      new THREE.Vector2(0.15, 0.55),
      new THREE.Vector2(0.12, 0.94),
      new THREE.Vector2(0.38, 1.04),
      new THREE.Vector2(0.41, 1.12),
      new THREE.Vector2(0.35, 1.13),
      new THREE.Vector2(0.26, 1.04),
      new THREE.Vector2(0.08, 1.04),
      new THREE.Vector2(0.04, 1.16),
      new THREE.Vector2(0.01, 1.18),
    ];
    const fountainMesh = new THREE.Mesh(new THREE.LatheGeometry(fountainPts, 28), fStoneMat);
    fountainMesh.position.set(fx0, 0.2, fz0);
    fountainMesh.castShadow = true;
    fountainMesh.receiveShadow = true;
    this.tamanMewahGroup.add(fountainMesh);

    // Translucent water pools inside bowls + cascading water veil sheets
    const bowlWater1 = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.52, 0.03, 24), fWaterMat);
    bowlWater1.position.set(fx0, 0.83, fz0);
    this.tamanMewahGroup.add(bowlWater1);
    const bowlWater2 = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.03, 20), fWaterMat);
    bowlWater2.position.set(fx0, 1.3, fz0);
    this.tamanMewahGroup.add(bowlWater2);

    const veilMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0.56,
      roughness: 0.06,
      side: THREE.DoubleSide,
    });
    const upperVeil = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 0.46, 22, 1, true), veilMat);
    upperVeil.position.set(fx0, 1.07, fz0);
    this.tamanMewahGroup.add(upperVeil);
    const lowerVeil = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.8, 0.58, 26, 1, true), veilMat);
    lowerVeil.position.set(fx0, 0.57, fz0);
    this.tamanMewahGroup.add(lowerVeil);

    // Brass nozzle finial + sparkling central jet + 24 animated arcing & splashing droplets (top + lower pond ring!)
    const fNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.065, 0.16, 14), fBrassMat);
    fNozzle.position.set(fx0, 1.38, fz0);
    this.tamanMewahGroup.add(fNozzle);
    const fJet = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.048, 0.44, 10), fWaterMat);
    fJet.position.set(fx0, 1.62, fz0);
    this.tamanMewahGroup.add(fJet);
    for (let di = 0; di < 24; di++) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(di < 12 ? 0.05 : 0.044, 8, 8), fWaterMat);
      drop.position.set(fx0, 1.6, fz0);
      this.tamanMewahGroup.add(drop);
      this.fountainDrops.push(drop);
    }

    // Lotus pads with pink flowers + colorful koi fish under water surface
    const padMat = this.mat(0x15803d, 0.62);
    const lotusMat = this.mat(0xf472b6, 0.48);
    for (const [lx, lz, r, hasFlower] of [
      [-4.98, 1.05, 0.22, 1],
      [-3.52, 1.68, 0.19, 1],
      [-3.72, 0.82, 0.17, 0],
      [-4.82, 1.98, 0.18, 0],
    ]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.018, 16, 1, false, 0.25, Math.PI * 1.85), padMat);
      pad.position.set(lx, 0.285, lz);
      this.tamanMewahGroup.add(pad);
      if (hasFlower) {
        for (let p = 0; p < 5; p++) {
          const pet = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.09, 5), lotusMat);
          const ang = (p / 5) * Math.PI * 2;
          pet.position.set(lx + Math.cos(ang) * 0.04, 0.32, lz + Math.sin(ang) * 0.04);
          pet.rotation.z = Math.cos(ang) * 0.55;
          pet.rotation.x = Math.sin(ang) * 0.55;
          this.tamanMewahGroup.add(pet);
        }
      }
    }
    const koiColors = [0xf97316, 0xfef2f2, 0xef4444];
    for (let ki = 0; ki < 3; ki++) {
      const ka = ki * 2.1 + 0.5;
      const koi = new THREE.Group();
      koi.position.set(fx0 + Math.cos(ka) * 1.02, 0.24, fz0 + Math.sin(ka) * 1.02);
      koi.rotation.y = -ka;
      const kMat = this.mat(koiColors[ki], 0.35);
      const kBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.12, 4, 8), kMat);
      kBody.rotation.x = Math.PI / 2;
      koi.add(kBody);
      const kTail = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.07, 4), kMat);
      kTail.rotation.x = -Math.PI / 2;
      kTail.position.z = -0.1;
      koi.add(kTail);
      this.tamanMewahGroup.add(koi);
    }

    // Architectural wrought-iron garden lantern bollards along yard path
    const lampIronMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.78 });
    const lampGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xfef9c3,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.05,
      roughness: 0.18,
      transparent: true,
      opacity: 0.92,
    });
    for (const [gx, gz] of [[-2.3, 0.5], [-2.3, 2.5], [2.3, 0.5], [2.3, 2.5]]) {
      const lamp = new THREE.Group();
      lamp.position.set(gx, 0, gz);
      // Cast-iron square base plinth + tapered post
      this.addBox(0.2, 0.06, 0.2, 0, 0.03, 0, lampIronMat, lamp);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.062, 0.62, 10), lampIronMat);
      post.position.y = 0.35;
      post.castShadow = true;
      lamp.add(post);
      // Lantern base tray + frosted warm glass cylinder + 4 corner cage bars + pitched cap + finial
      this.addBox(0.18, 0.03, 0.18, 0, 0.66, 0, lampIronMat, lamp, false, false);
      const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.2, 12), lampGlassMat);
      diffuser.position.y = 0.77;
      lamp.add(diffuser);
      for (const cx of [-0.075, 0.075]) {
        for (const cz of [-0.075, 0.075]) {
          this.addBox(0.014, 0.22, 0.014, cx, 0.77, cz, lampIronMat, lamp, false, false);
        }
      }
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.1, 4), lampIronMat);
      cap.rotation.y = Math.PI / 4;
      cap.position.y = 0.92;
      cap.castShadow = true;
      lamp.add(cap);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), fBrassMat);
      finial.position.y = 0.98;
      lamp.add(finial);
      this.tamanMewahGroup.add(lamp);
    }
    // Flowering garden planters
    for (const [fx, fz, col] of [[-5.5, 3.2, 0xf43f5e], [-3.2, 3.2, 0xf59e0b], [4.5, 3.2, 0xec4899]]) {
      this.addBox(0.95, 0.32, 0.52, fx, 0.16, fz, this.mat(0x78350f, 0.8), this.tamanMewahGroup);
      for (let i = -1; i <= 1; i++) {
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), this.mat(0x16a34a, 0.8));
        bush.position.set(fx + i * 0.26, 0.42, fz);
        this.tamanMewahGroup.add(bush);
        const flower = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), this.mat(col, 0.6));
        flower.position.set(fx + i * 0.26, 0.62, fz);
        this.tamanMewahGroup.add(flower);
      }
    }
    this.scene.add(this.tamanMewahGroup);

    // 2. RENOVASI KOS MEWAH MODERN (sleek resort-style luxury architecture: full marble pillars, warm LED strips, designer planters, grand entrance!)
    this.fasadMewahGroup.visible = false;
    const steelMat = this.mat(0x1e293b, 0.32);
    const marbleMat = this.mat(0xf8fafc, 0.22);
    const goldMat = this.mat(0xf59e0b, 0.25);
    const teakMat = this.mat(0x9a3412, 0.5);
    const ledStripMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });
    // Modern dark-slate architectural fascia + warm teak wood louvers + continuous warm LED strip!
    this.addBox(12.8, 0.56, 0.22, 0, 3.05, -1.18, steelMat, this.fasadMewahGroup);
    this.addBox(12.6, 0.07, 0.07, 0, 2.77, -1.08, ledStripMat, this.fasadMewahGroup);
    this.addBox(12.8, 0.06, 0.24, 0, 3.34, -1.16, goldMat, this.fasadMewahGroup);
    for (let sx = -5.8; sx <= 5.8; sx += 0.34) {
      this.addBox(0.11, 0.44, 0.09, sx, 3.05, -1.06, teakMat, this.fasadMewahGroup);
    }
    // Full-height white marble pillars with gold capitals, base plinths & dual warm LED sconces!
    for (const px of [-6.0, -2.0, 2.0, 6.0]) {
      this.addBox(0.42, 2.9, 0.42, px, 1.52, -1.25, marbleMat, this.fasadMewahGroup);
      this.addBox(0.48, 0.14, 0.48, px, 0.16, -1.25, steelMat, this.fasadMewahGroup);
      this.addBox(0.46, 0.07, 0.46, px, 0.88, -1.25, goldMat, this.fasadMewahGroup);
      this.addBox(0.46, 0.07, 0.46, px, 2.75, -1.25, goldMat, this.fasadMewahGroup);
      // Warm architectural up/down LED wall sconce
      this.addBox(0.13, 0.32, 0.14, px, 2.05, -1.01, steelMat, this.fasadMewahGroup);
      const ledTop = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
      ledTop.position.set(px, 2.22, -0.98);
      this.fasadMewahGroup.add(ledTop);
      const ledBot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
      ledBot.position.set(px, 1.88, -0.98);
      this.fasadMewahGroup.add(ledBot);
    }
    // Designer marble planter box on Blok A left veranda only (right side kept completely clear behind central pond!)
    for (const px of [-4.0]) {
      this.addBox(1.15, 0.44, 0.46, px, 0.28, -0.78, marbleMat, this.fasadMewahGroup);
      this.addBox(1.18, 0.05, 0.48, px, 0.48, -0.78, goldMat, this.fasadMewahGroup);
      this.colliders.push({
        minX: px - 0.62,
        maxX: px + 0.62,
        minZ: -1.06,
        maxZ: -0.5,
        floor: 1,
        requireFasadMewah: true,
      });
      for (const ox of [-0.32, 0, 0.32]) {
        const bush = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 12, 10),
          this.mat(0x15803d, 0.7)
        );
        bush.position.set(px + ox, 0.64, -0.78);
        bush.scale.set(1, 1.25, 0.9);
        this.fasadMewahGroup.add(bush);
      }
    }
    // Matching luxury white-marble pillars + gold trim + warm LED sconces for Lantai 2 (auto-shown when both Lantai 2 & Kos Mewah are active!)
    this.floor2LuxPillars.visible = false;
    const f2Y = 3.18;
    for (const px of [-6.0, -2.0, 2.0, 6.0]) {
      this.addBox(0.42, 2.95, 0.42, px, f2Y + 1.54, -1.25, marbleMat, this.floor2LuxPillars);
      this.addBox(0.48, 0.14, 0.48, px, f2Y + 0.18, -1.25, steelMat, this.floor2LuxPillars);
      this.addBox(0.46, 0.07, 0.46, px, f2Y + 0.92, -1.25, goldMat, this.floor2LuxPillars);
      this.addBox(0.46, 0.07, 0.46, px, f2Y + 2.78, -1.25, goldMat, this.floor2LuxPillars);
      this.addBox(0.13, 0.32, 0.14, px, f2Y + 2.05, -1.01, steelMat, this.floor2LuxPillars);
      const ledTop2 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
      ledTop2.position.set(px, f2Y + 2.22, -0.98);
      this.floor2LuxPillars.add(ledTop2);
      const ledBot2 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
      ledBot2.position.set(px, f2Y + 1.88, -0.98);
      this.floor2LuxPillars.add(ledBot2);
    }
    this.addBox(12.6, 0.07, 0.07, 0, f2Y + 2.96, -1.08, ledStripMat, this.floor2LuxPillars);
    this.secondFloorGroup.add(this.floor2LuxPillars);
    // Modern luxury dark-marble fence cap + grand illuminated gate pillars with gold bands
    this.addBox(6.4, 0.14, 0.42, -4.8, 1.22, 5.9, steelMat, this.fasadMewahGroup);
    this.addBox(6.4, 0.05, 0.44, -4.8, 1.3, 5.9, goldMat, this.fasadMewahGroup);
    this.addBox(6.4, 0.14, 0.42, 4.8, 1.22, 5.9, steelMat, this.fasadMewahGroup);
    this.addBox(6.4, 0.05, 0.44, 4.8, 1.3, 5.9, goldMat, this.fasadMewahGroup);
    for (const gx of [-1.75, 1.75]) {
      this.addBox(0.56, 2.35, 0.56, gx, 1.18, 5.9, marbleMat, this.fasadMewahGroup);
      this.addBox(0.6, 0.08, 0.6, gx, 2.35, 5.9, goldMat, this.fasadMewahGroup);
      const gateLamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.32), ledStripMat);
      gateLamp.position.set(gx, 2.52, 5.9);
      this.fasadMewahGroup.add(gateLamp);
    }
    // Luxury gold-trimmed residence board (dynamically updated with kosName!)
    const resSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 0.98),
      new THREE.MeshBasicMaterial({ map: this.makeResidenceSignTexture(this.currentKosName), transparent: true })
    );
    resSign.position.set(0, 3.38, -1.0);
    this.resSignMesh = resSign;
    this.fasadMewahGroup.add(resSign);
    this.scene.add(this.fasadMewahGroup);

    // 3. LANTAI 2 (2nd Story: Balcony, Walkable Staircase, & Rooms 201–203)
    this.secondFloorGroup.visible = false;
    const floor2Y = 3.18;
    // 2nd-floor slab + balcony deck
    this.addBox(12.6, 0.22, 6.45, 0, floor2Y, -4.35, this.mat(0xe7e5e4, 0.78), this.secondFloorGroup);
    // Landing bridge flush with 2nd-floor slab & Room 201 wall (zero gap!) + safety guard rails
    this.addBox(1.88, 0.22, 2.48, -6.74, floor2Y, -2.35, this.mat(0xe7e5e4, 0.78), this.secondFloorGroup);
    // Back safety railing on landing (flush with Room 201 front wall line)
    this.addBox(1.75, 0.95, 0.08, -6.8, floor2Y + 0.52, -3.54, steelMat, this.secondFloorGroup);
    // Left safety railing on landing
    this.addBox(0.08, 0.95, 2.44, -7.62, floor2Y + 0.52, -2.34, steelMat, this.secondFloorGroup);
    // Right safety railing on 2nd-floor balcony (hidden automatically once Blok B Lantai 2 skybridge connects!)
    this.floor2RightRailMesh = this.addBox(0.08, 0.95, 2.35, 6.22, floor2Y + 0.52, -2.35, steelMat, this.secondFloorGroup);
    // Outer side, rear, & divider walls for 2nd floor — full-depth cream exterior matching front facade uniformly!
    this.addBox(0.22, 3.2, 7.25, -6.0, floor2Y + 1.65, -7.08, wallCream, this.secondFloorGroup);
    this.addBox(0.22, 3.2, 7.25, 6.0, floor2Y + 1.65, -7.08, wallCream, this.secondFloorGroup);
    this.addBox(12.22, 3.2, 0.18, 0, floor2Y + 1.65, -10.68, wallCream, this.secondFloorGroup);
    this.addBox(0.18, 3.18, 4.0, -2.0, floor2Y + 1.65, -5.5, wallCream, this.secondFloorGroup);
    this.addBox(0.18, 3.18, 4.0, 2.0, floor2Y + 1.65, -5.5, wallCream, this.secondFloorGroup);
    // 2nd-floor veranda pillars & sleek railing (open at left stair entrance)
    for (const px of [-6.0, -2.0, 2.0, 6.0]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.1, 14), woodMat);
      p.position.set(px, floor2Y + 1.6, -1.25);
      this.secondFloorGroup.add(p);
    }
    this.addBox(12.2, 0.08, 0.08, 0, floor2Y + 0.98, -1.22, darkWoodMat, this.secondFloorGroup);
    this.addBox(12.2, 0.05, 0.05, 0, floor2Y + 0.52, -1.22, steelMat, this.secondFloorGroup);
    for (let bx = -5.8; bx <= 5.8; bx += 0.65) {
      this.addBox(0.05, 0.92, 0.05, bx, floor2Y + 0.5, -1.22, steelMat, this.secondFloorGroup);
    }
    // Realistic exterior staircase on the left side with side stringers, handrails & balusters on BOTH sides!
    const railMat = this.mat(0x1f2937, 0.45);
    const stairRunZ = 1.5 - 10 * 0.28; // -1.3
    const stairRiseY = 0.22 + 10 * 0.295; // 3.17
    const stairLen = Math.hypot(1.5 - stairRunZ + 0.35, stairRiseY);
    const stairSlope = Math.atan2(stairRiseY, 1.5 - stairRunZ);
    for (let s = 0; s < 11; s++) {
      const sy = 0.22 + s * 0.295;
      const sz = 1.5 - s * 0.28;
      // Solid wooden step + dark riser flush with side wall (zero gap!)
      this.addBox(1.56, 0.14, 0.36, -6.82, sy, sz, woodMat, this.secondFloorGroup);
      this.addBox(1.52, 0.26, 0.06, -6.82, sy - 0.14, sz - 0.14, darkWoodMat, this.secondFloorGroup);
      // Vertical handrail posts (balusters) on BOTH left (-7.58) and right (-6.04) sides every 2 steps
      if (s % 2 === 0 || s === 10) {
        this.addBox(0.06, 0.98, 0.06, -7.58, sy + 0.52, sz, railMat, this.secondFloorGroup);
        this.addBox(0.06, 0.98, 0.06, -6.04, sy + 0.52, sz, railMat, this.secondFloorGroup);
      }
    }
    // Sloped top handrails & side stringer beams on BOTH left and right sides!
    [-7.58, -6.04].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, stairLen), darkWoodMat);
      rail.position.set(rx, stairRiseY / 2 + 0.98, (1.5 + stairRunZ) / 2);
      rail.rotation.x = stairSlope;
      this.secondFloorGroup.add(rail);

      const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, stairLen), railMat);
      midRail.position.set(rx, stairRiseY / 2 + 0.54, (1.5 + stairRunZ) / 2);
      midRail.rotation.x = stairSlope;
      this.secondFloorGroup.add(midRail);

      const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, stairLen), darkWoodMat);
      stringer.position.set(rx, stairRiseY / 2 + 0.04, (1.5 + stairRunZ) / 2);
      stringer.rotation.x = stairSlope;
      this.secondFloorGroup.add(stringer);
    });
    // Build upstairs rooms 201, 202, 203 (indices 3, 4, 5) with floor-2 colliders!
    [-4.0, 0.0, 4.0].forEach((cx, i) => {
      this.buildRoomFrontAndInterior(cx, 3 + i, 201 + i, wallCream, woodMat, darkWoodMat, this.secondFloorGroup, floor2Y, true, 2, 'A');
    });
    this.scene.add(this.secondFloorGroup);

    // 4. ADJACENT LAND PLOT ("TANAH DIJUAL") -> Transforms into KOS BLOK B (Rooms 301–303)!
    this.adjacentLotSign.visible = true;
    const postMat = this.mat(0x78350f, 0.82);
    const lotRailMat = this.mat(0xa16207, 0.8);
    // Perimeter wooden post-and-rail fence matching the left & right expansion lots (disappears when Blok B is built)
    const lotCx = 15.2;
    const lotCz = -1.14;
    const lotW = 13.6;
    const lotD = 14.32;
    const lotMinX = lotCx - lotW / 2;
    const lotMaxX = lotCx + lotW / 2;
    const lotMinZ = lotCz - lotD / 2;
    const lotMaxZ = lotCz + lotD / 2;
    this.addBox(lotW, 0.08, 0.08, lotCx, 0.78, lotMaxZ, lotRailMat, this.adjacentLotSign, false, false);
    this.addBox(lotW, 0.08, 0.08, lotCx, 0.42, lotMaxZ, lotRailMat, this.adjacentLotSign, false, false);
    this.addBox(lotW, 0.08, 0.08, lotCx, 0.78, lotMinZ, lotRailMat, this.adjacentLotSign, false, false);
    this.addBox(0.08, 0.08, lotD, lotMinX, 0.78, lotCz, lotRailMat, this.adjacentLotSign, false, false);
    this.addBox(0.08, 0.08, lotD, lotMaxX, 0.78, lotCz, lotRailMat, this.adjacentLotSign, false, false);
    for (let px = lotMinX; px <= lotMaxX + 0.01; px += lotW / 4) {
      this.addBox(0.14, 1.05, 0.14, px, 0.52, lotMaxZ, postMat, this.adjacentLotSign, false, false);
      this.addBox(0.14, 1.05, 0.14, px, 0.52, lotMinZ, postMat, this.adjacentLotSign, false, false);
    }
    for (let pz = lotMinZ + 3.35; pz < lotMaxZ - 0.5; pz += 3.35) {
      this.addBox(0.14, 1.05, 0.14, lotMinX, 0.52, pz, postMat, this.adjacentLotSign, false, false);
      this.addBox(0.14, 1.05, 0.14, lotMaxX, 0.52, pz, postMat, this.adjacentLotSign, false, false);
    }
    const saleSignPivot = new THREE.Group();
    saleSignPivot.position.set(15.2, 0, 5.15);
    saleSignPivot.rotation.y = 0;
    this.addBox(0.14, 1.9, 0.14, -1.0, 0.95, -0.09, postMat, saleSignPivot);
    this.addBox(0.14, 1.9, 0.14, 1.0, 0.95, -0.09, postMat, saleSignPivot);
    const saleTex = makeCanvasTexture(360, 180, (ctx, w, h) => {
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = '#dc2626';
      ctx.font = 'bold 38px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TANAH DIJUAL', w / 2, 68);
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('Cocok Bangun Kos Blok B!', w / 2, 124);
    });
    const saleBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.25, 0.12),
      new THREE.MeshStandardMaterial({ map: saleTex, roughness: 0.75 })
    );
    saleBoard.position.set(0, 1.65, 0);
    saleSignPivot.add(saleBoard);
    tagInteractable(saleSignPivot, {
      id: 'adjacent_lot_sale',
      kind: 'adjacent_lot_sale',
      label: 'Beli Lahan Baru — Kos Blok B (Klik Papan)',
    });
    this.interactables.push(saleSignPivot);
    this.adjacentLotSign.add(saleSignPivot);
    this.scene.add(this.adjacentLotSign);

    // KOS BLOK B (hidden until 'lahan_baru' is bought!)
    this.blockBGroup.visible = false;
    const bx = 14.5;
    // Connecting paved yard courtyard from Blok A to Blok B — exact same paving tone & roughness so there is ZERO seam!
    this.yardBMat = this.mat(0xffffff, 0.72, makeWarmFloorTexture('#cbb8a2', '#bfa991', '#9a8672', 6, 3));
    const yardB = new THREE.Mesh(
      new THREE.PlaneGeometry(14.2, 7.2),
      this.yardBMat
    );
    yardB.rotation.x = -Math.PI / 2;
    yardB.position.set(14.6, 0.014, 2.3);
    yardB.receiveShadow = true;
    this.blockBGroup.add(yardB);
    // Floor slab & veranda for Blok B (wider VIP depth covering extended bedrooms + spa bathrooms!)
    const modSlateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.36, metalness: 0.38 });
    const modGoldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.85 });
    const modSlatWood = this.mat(0xffffff, 0.58, makeWoodTexture('#7c4620', '#542c11'));
    const modGlassRail = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      metalness: 0.15,
    });
    const modLedWarm = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });
    this.addBox(12.4, 0.22, 6.4, bx, 0.08, -4.35, this.starterVerandaMat ?? this.mat(0xfef3c7, 0.8), this.blockBGroup);
    // Luxury cream-marble veranda overlay with sleek charcoal granite border trim (distinct boutique hotel feel!)
    const vipVerandaMarble = this.mat(0xffffff, 0.24, makeWarmFloorTexture('#f8f5f0', '#efe9df', '#ddd3c5', 8, 2));
    this.addBox(12.2, 0.025, 2.22, bx, 0.2, -2.26, vipVerandaMarble, this.blockBGroup, false, true);
    this.addBox(12.46, 0.045, 0.16, bx, 0.2, -1.16, modSlateMat, this.blockBGroup, false, false);
    // Recessed warm LED porch downlights under Blok B Lt.1 front overhang
    for (const dlx of [-4.6, -2.8, -0.9, 0.9, 2.8, 4.6]) {
      this.addBox(0.18, 0.03, 0.18, bx + dlx, 3.0, -1.65, modLedWarm, this.blockBGroup, false, false);
    }
    // Side, rear, & divider walls for Blok B VIP (extended depth z = -3.45 .. -12.68!)
    this.addBox(0.22, 3.2, 9.25, bx - 6.0, 1.68, -8.08, wallCream, this.blockBGroup);
    this.addBox(0.22, 3.2, 9.25, bx + 6.0, 1.68, -8.08, wallCream, this.blockBGroup);
    this.addBox(12.22, 3.2, 0.18, bx, 1.68, -12.68, wallCream, this.blockBGroup);
    this.addBox(0.18, 3.2, 5.9, bx - 2.0, 1.68, -6.45, wallCream, this.blockBGroup);
    this.addBox(0.18, 3.2, 5.9, bx + 2.0, 1.68, -6.45, wallCream, this.blockBGroup);
    // Modern architectural square pillars with vertical wood slats, charcoal base, gold collar, & warm wall sconces!
    for (const px of [-6.0, -2.0, 2.0, 6.0]) {
      this.addBox(0.36, 3.12, 0.36, bx + px, 1.62, -1.25, modSlateMat, this.blockBGroup);
      this.addBox(0.38, 2.35, 0.12, bx + px, 1.68, -1.07, modSlatWood, this.blockBGroup);
      this.addBox(0.42, 0.06, 0.42, bx + px, 0.48, -1.25, modGoldMat, this.blockBGroup);
      this.addBox(0.42, 0.06, 0.42, bx + px, 2.9, -1.25, modGoldMat, this.blockBGroup);
      this.addBox(0.1, 0.36, 0.08, bx + px, 2.05, -0.99, modLedWarm, this.blockBGroup, false, false);
      this.colliders.push({
        minX: bx + px - 0.24,
        maxX: bx + px + 0.24,
        minZ: -1.48,
        maxZ: -1.0,
        floor: 1,
        requireBlockB: true,
      });
    }
    // Modern horizontal charcoal fascia & warm LED cove strip along Blok B Lt.1 front canopy
    this.addBox(12.7, 0.24, 0.36, bx, 3.12, -1.16, modSlateMat, this.blockBGroup);
    this.addBox(12.5, 0.05, 0.06, bx, 2.98, -1.04, modLedWarm, this.blockBGroup, false, false);
    // Exclusive Blok B VIP Suite signboard (navy-charcoal & gold frame — wide 512px canvas so text never clips!)
    const blokBTex = makeCanvasTexture(512, 96, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#0f172a');
      g.addColorStop(1, '#1e293b');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 14);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(5, 5, w - 10, h - 10, 10);
      ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BLOK B · VIP RESIDENCE', w / 2, h / 2 + 2, w - 36);
    });
    const blokBSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 0.62),
      new THREE.MeshBasicMaterial({ map: blokBTex, transparent: true })
    );
    blokBSign.position.set(bx, 3.45, -0.84);
    this.blockBGroup.add(blokBSign);

    // Modern Minimalist Flat Overhanging Roof for Blok B (sleek charcoal slate slab + stepped penthouse + gold LED strip!)
    this.addBox(13.8, 0.26, 12.4, bx, 3.36, -6.9, modSlateMat, this.blockBRoof);
    this.addBox(13.9, 0.07, 0.14, bx, 3.24, -0.72, modGoldMat, this.blockBRoof);
    this.addBox(13.5, 0.05, 0.06, bx, 3.2, -0.78, modLedWarm, this.blockBRoof, false, false);
    this.addBox(12.4, 0.34, 10.6, bx, 3.66, -7.2, this.mat(0x334155, 0.5), this.blockBRoof);
    this.addBox(12.5, 0.06, 10.7, bx, 3.85, -7.2, modGoldMat, this.blockBRoof);
    this.blockBGroup.add(this.blockBRoof);
    // Blok B rooms 301, 302, 303 (indices 6, 7, 8) with colliders!
    [-4.0, 0.0, 4.0].forEach((ox, i) => {
      this.buildRoomFrontAndInterior(bx + ox, 6 + i, 301 + i, wallCream, woodMat, darkWoodMat, this.blockBGroup, 0, true, 1, 'B');
    });

    // BLOK B LANTAI 2 (hidden until 'blok_b_lantai_2' is bought! Rooms 401–403 + Skybridge from Blok A Lt.2!)
    this.blockBSecondFloorGroup.visible = false;
    // Floor 2 slab & balcony for Blok B
    this.addBox(12.4, 0.22, 6.4, bx, floor2Y + 0.08, -4.35, this.starterVerandaMat ?? this.mat(0xfef3c7, 0.8), this.blockBSecondFloorGroup);
    this.addBox(12.2, 0.025, 2.22, bx, floor2Y + 0.2, -2.26, vipVerandaMarble, this.blockBSecondFloorGroup, false, true);
    this.addBox(12.46, 0.045, 0.16, bx, floor2Y + 0.2, -1.16, modSlateMat, this.blockBSecondFloorGroup, false, false);
    for (const dlx of [-4.6, -2.8, -0.9, 0.9, 2.8, 4.6]) {
      this.addBox(0.18, 0.03, 0.18, bx + dlx, floor2Y + 3.0, -1.65, modLedWarm, this.blockBSecondFloorGroup, false, false);
    }
    // Connecting skybridge walkway between Blok A Lt.2 (x=6.0) & Blok B Lt.2 (x=8.5) — back side opens cleanly into the Glass Elevator!
    this.addBox(2.9, 0.2, 2.0, 7.25, floor2Y + 0.08, -2.15, modSlateMat, this.blockBSecondFloorGroup);
    this.addBox(2.9, 0.07, 0.07, 7.25, floor2Y + 1.0, -1.22, modSlateMat, this.blockBSecondFloorGroup);
    this.addBox(2.85, 0.84, 0.04, 7.25, floor2Y + 0.54, -1.22, modGlassRail, this.blockBSecondFloorGroup, false, false);
    // Side, rear, & divider walls for Blok B Lantai 2 (extended VIP depth!)
    this.addBox(0.22, 3.2, 9.25, bx - 6.0, floor2Y + 1.68, -8.08, wallCream, this.blockBSecondFloorGroup);
    this.addBox(0.22, 3.2, 9.25, bx + 6.0, floor2Y + 1.68, -8.08, wallCream, this.blockBSecondFloorGroup);
    this.addBox(12.22, 3.2, 0.18, bx, floor2Y + 1.68, -12.68, wallCream, this.blockBSecondFloorGroup);
    this.addBox(0.18, 3.2, 5.9, bx - 2.0, floor2Y + 1.68, -6.45, wallCream, this.blockBSecondFloorGroup);
    this.addBox(0.18, 3.2, 5.9, bx + 2.0, floor2Y + 1.68, -6.45, wallCream, this.blockBSecondFloorGroup);
    // Right-end modern frameless glass safety railing closing the balcony outside Kamar 403
    this.addBox(0.07, 0.07, 2.32, bx + 6.12, floor2Y + 1.0, -2.35, modSlateMat, this.blockBSecondFloorGroup);
    this.addBox(0.04, 0.84, 2.26, bx + 6.12, floor2Y + 0.54, -2.35, modGlassRail, this.blockBSecondFloorGroup, false, false);
    // Blok B Lantai 2 modern square wood-slat & gold pillars + frameless glass balcony railing
    for (const px of [-6.0, -2.0, 2.0, 6.0]) {
      this.addBox(0.36, 3.12, 0.36, bx + px, floor2Y + 1.62, -1.25, modSlateMat, this.blockBSecondFloorGroup);
      this.addBox(0.38, 2.35, 0.12, bx + px, floor2Y + 1.68, -1.07, modSlatWood, this.blockBSecondFloorGroup);
      this.addBox(0.42, 0.06, 0.42, bx + px, floor2Y + 0.48, -1.25, modGoldMat, this.blockBSecondFloorGroup);
      this.addBox(0.42, 0.06, 0.42, bx + px, floor2Y + 2.9, -1.25, modGoldMat, this.blockBSecondFloorGroup);
      this.addBox(0.1, 0.36, 0.08, bx + px, floor2Y + 2.05, -0.99, modLedWarm, this.blockBSecondFloorGroup, false, false);
      this.colliders.push({
        minX: bx + px - 0.24,
        maxX: bx + px + 0.24,
        minZ: -1.48,
        maxZ: -1.0,
        floor: 2,
        requireBlockB: true,
      });
    }
    this.addBox(12.2, 0.07, 0.07, bx, floor2Y + 1.0, -1.22, modSlateMat, this.blockBSecondFloorGroup);
    this.addBox(12.1, 0.84, 0.04, bx, floor2Y + 0.54, -1.22, modGlassRail, this.blockBSecondFloorGroup, false, false);
    // Matching luxury white-marble pillars + gold trim + warm LED sconces for Blok B Lantai 2 when 'fasad_mewah' is active!
    this.blockBFloor2LuxPillars.visible = false;
    for (const px of [-6.0, -2.0, 2.0, 6.0]) {
      this.addBox(0.42, 2.95, 0.42, bx + px, floor2Y + 1.54, -1.25, marbleMat, this.blockBFloor2LuxPillars);
      this.addBox(0.48, 0.14, 0.48, bx + px, floor2Y + 0.18, -1.25, steelMat, this.blockBFloor2LuxPillars);
      this.addBox(0.46, 0.07, 0.46, bx + px, floor2Y + 0.92, -1.25, goldMat, this.blockBFloor2LuxPillars);
      this.addBox(0.46, 0.07, 0.46, bx + px, floor2Y + 2.78, -1.25, goldMat, this.blockBFloor2LuxPillars);
      this.addBox(0.13, 0.32, 0.14, bx + px, floor2Y + 2.05, -1.01, steelMat, this.blockBFloor2LuxPillars);
      const bLedTop = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
      bLedTop.position.set(bx + px, floor2Y + 2.22, -0.98);
      this.blockBFloor2LuxPillars.add(bLedTop);
      const bLedBot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
      bLedBot.position.set(bx + px, floor2Y + 1.88, -0.98);
      this.blockBFloor2LuxPillars.add(bLedBot);
    }
    this.addBox(12.6, 0.07, 0.07, bx, floor2Y + 2.96, -1.08, ledStripMat, this.blockBFloor2LuxPillars);
    this.blockBSecondFloorGroup.add(this.blockBFloor2LuxPillars);
    // LUXURY PANORAMIC GLASS ELEVATOR (Lift Kaca Mewah) in the center corridor between Blok A & Blok B!
    this.buildLuxuryElevator(floor2Y);
    // Blok B Lantai 2 rooms 401, 402, 403 (indices 9, 10, 11)
    [-4.0, 0.0, 4.0].forEach((ox, i) => {
      this.buildRoomFrontAndInterior(bx + ox, 9 + i, 401 + i, wallCream, woodMat, darkWoodMat, this.blockBSecondFloorGroup, floor2Y, true, 2, 'B');
    });
    this.blockBGroup.add(this.blockBSecondFloorGroup);
    // Side Business Plot placed sideways along the right fence of Blok B so rooms 301–303 stay completely unobstructed!
    this.sideBusinessGroup.position.set(19.65, 0, 2.55);
    this.sideBusinessGroup.rotation.y = -Math.PI / 2;
    this.blockBGroup.add(this.sideBusinessGroup);

    // Solid enclosure colliders for expanded spacious Laundry area (5.1m wide x 3.5m deep):
    // Juragan can ONLY enter/exit via the Laundry Entry Door on the open Blok B yard side (lx = -2.50 -> wz = 0.05)!
    // Local->World: wx = 19.65 - lz, wz = 2.55 + lx
    // Back wall (lz = -1.35 -> wx = 21.00)
    this.colliders.push({ minX: 20.85, maxX: 21.18, minZ: -0.05, maxZ: 5.15, floor: 1, requireLaundry: true });
    // Front serving counter (lz = +1.85 -> wx = 17.80)
    this.colliders.push({ minX: 17.48, maxX: 18.12, minZ: -0.05, maxZ: 5.15, floor: 1, requireLaundry: true });
    // Right wall near front fence (lx = +2.50 -> wz = 5.05, completely solid!)
    this.colliders.push({ minX: 17.48, maxX: 21.18, minZ: 4.92, maxZ: 5.18, floor: 1, requireLaundry: true });
    // Left wall facing open Blok B yard (lx = -2.50 -> wz = 0.05) with 1.15m doorway at lz in [-0.15, +1.00] (wx in [18.65, 19.80])
    // Back segment behind doorway (lz in [-1.35, -0.15] -> wx in [19.80, 21.05])
    this.colliders.push({ minX: 19.8, maxX: 21.18, minZ: -0.08, maxZ: 0.2, floor: 1, requireLaundry: true });
    // Front segment in front of doorway (lz in [+1.00, +2.15] -> wx in [17.50, 18.65])
    this.colliders.push({ minX: 17.48, maxX: 18.65, minZ: -0.08, maxZ: 0.2, floor: 1, requireLaundry: true });
    // Laundry Entry Door leaf collider (blocks when closed, opens when state.laundry.doorOpen is true!)
    this.colliders.push({ minX: 18.62, maxX: 19.83, minZ: -0.08, maxZ: 0.18, floor: 1, requireLaundry: true, isLaundryDoor: true });
    // Solid collider for the 3 front-loading washing machines along the back wall (wx in [20.22, 20.92], wz in [1.26, 3.84]) so Juragan cannot walk through them!
    this.colliders.push({ minX: 20.22, maxX: 20.96, minZ: 1.24, maxZ: 3.86, floor: 1, requireLaundry: true });

    // Matching Front Fence (with Gate opening) + Right Perimeter Fence for Blok B — shares exact same exterior fence material as Blok A!
    if (!this.exteriorFenceMat) {
      this.exteriorFenceMat = this.mat(0xf0dfd0, 0.84);
    }
    const fenceMatB = this.exteriorFenceMat;
    const fenceCapMatB = this.mat(0x78350f, 0.72);
    // Front fence left section (x: 8.0 -> 12.8, z: 5.9)
    this.addBox(4.8, 1.15, 0.34, 10.4, 0.58, 5.9, fenceMatB, this.blockBGroup);
    this.addBox(4.86, 0.1, 0.4, 10.4, 1.2, 5.9, fenceCapMatB, this.blockBGroup);
    this.colliders.push({ minX: 8.0, maxX: 12.8, minZ: 5.65, maxZ: 6.15, floor: 1 });
    // Front fence right section (x: 16.2 -> 21.5, z: 5.9)
    this.addBox(5.3, 1.15, 0.34, 18.85, 0.58, 5.9, fenceMatB, this.blockBGroup);
    this.addBox(5.36, 0.1, 0.4, 18.85, 1.2, 5.9, fenceCapMatB, this.blockBGroup);
    this.colliders.push({ minX: 16.2, maxX: 21.6, minZ: 5.65, maxZ: 6.15, floor: 1 });
    // Gate pillars flanking the Blok B front entrance (x = 12.85 & x = 16.15)
    for (const gx of [12.85, 16.15]) {
      this.addBox(0.44, 1.85, 0.44, gx, 0.92, 5.9, fenceMatB, this.blockBGroup);
      this.addBox(0.5, 0.12, 0.5, gx, 1.88, 5.9, fenceCapMatB, this.blockBGroup);
    }
    // Right perimeter fence enclosing Blok B (x: 21.5, z: -7.5 -> 5.9)
    this.addBox(0.34, 1.25, 13.5, 21.5, 0.62, -0.8, fenceMatB, this.blockBGroup);
    this.addBox(0.4, 0.1, 13.56, 21.5, 1.28, -0.8, fenceCapMatB, this.blockBGroup);
    this.colliders.push({ minX: 21.2, maxX: 21.8, minZ: -7.6, maxZ: 6.1, floor: 1 });

    // Matching Luxury Facade for Blok B (active whenever 'fasad_mewah' is purchased so Blok A & Blok B look 100% unified!)
    this.blockBLuxGroup.visible = false;
    this.addBox(12.8, 0.56, 0.22, bx, 3.05, -1.18, steelMat, this.blockBLuxGroup);
    this.addBox(12.6, 0.07, 0.07, bx, 2.77, -1.08, ledStripMat, this.blockBLuxGroup);
    this.addBox(12.8, 0.06, 0.24, bx, 3.34, -1.16, goldMat, this.blockBLuxGroup);
    for (let sx = -5.8; sx <= 5.8; sx += 0.34) {
      this.addBox(0.11, 0.44, 0.09, bx + sx, 3.05, -1.06, teakMat, this.blockBLuxGroup);
    }
    for (const px of [-6.0, -2.0, 2.0, 6.0]) {
      this.addBox(0.42, 2.9, 0.42, bx + px, 1.52, -1.25, marbleMat, this.blockBLuxGroup);
      this.addBox(0.48, 0.14, 0.48, bx + px, 0.16, -1.25, steelMat, this.blockBLuxGroup);
      this.addBox(0.46, 0.07, 0.46, bx + px, 0.88, -1.25, goldMat, this.blockBLuxGroup);
      this.addBox(0.46, 0.07, 0.46, bx + px, 2.75, -1.25, goldMat, this.blockBLuxGroup);
      this.addBox(0.13, 0.32, 0.14, bx + px, 2.05, -1.01, steelMat, this.blockBLuxGroup);
      const bLedTop = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
      bLedTop.position.set(bx + px, 2.22, -0.98);
      this.blockBLuxGroup.add(bLedTop);
      const bLedBot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledStripMat);
      bLedBot.position.set(bx + px, 1.88, -0.98);
      this.blockBLuxGroup.add(bLedBot);
    }
    // Blok B veranda kept completely clear behind central pond & Laundry entry door!
    // Matching dark-marble & gold fence caps + illuminated marble gate pillars on Blok B front fence
    this.addBox(4.86, 0.14, 0.42, 10.4, 1.22, 5.9, steelMat, this.blockBLuxGroup);
    this.addBox(4.86, 0.05, 0.44, 10.4, 1.3, 5.9, goldMat, this.blockBLuxGroup);
    this.addBox(5.36, 0.14, 0.42, 18.85, 1.22, 5.9, steelMat, this.blockBLuxGroup);
    this.addBox(5.36, 0.05, 0.44, 18.85, 1.3, 5.9, goldMat, this.blockBLuxGroup);
    for (const gx of [12.85, 16.15]) {
      this.addBox(0.56, 2.35, 0.56, gx, 1.18, 5.9, marbleMat, this.blockBLuxGroup);
      this.addBox(0.6, 0.08, 0.6, gx, 2.35, 5.9, goldMat, this.blockBLuxGroup);
      const bGateLamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.32), ledStripMat);
      bGateLamp.position.set(gx, 2.52, 5.9);
      this.blockBLuxGroup.add(bGateLamp);
    }
    this.blockBGroup.add(this.blockBLuxGroup);

    this.scene.add(this.blockBGroup);
  }

  private buildRoomFrontAndInterior(
    cx: number,
    idx: number,
    roomNum: number,
    wallCream: THREE.Material,
    woodMat: THREE.Material,
    darkWoodMat: THREE.Material,
    parent: THREE.Object3D = this.scene,
    baseY = 0,
    addColliders = true,
    floor: 1 | 2 = 1,
    block: 'A' | 'B' = 'A'
  ) {
    // Dedicated paintable interior wall material per room!
    const wallMat = new THREE.MeshStandardMaterial({
      color: getWallPaint('krem').hex,
      roughness: 0.88,
      metalness: 0.02,
    });
    const isVipB = block === 'B';
    const bedExt = isVipB ? 1.2 : 0; // Blok B bedrooms are +1.2m deeper (5.85m VIP suite!)
    const divZ = -8.15 - bedExt; // -8.15 for Blok A, -9.35 for Blok B
    const bathDepth = isVipB ? 3.2 : 2.52; // Blok B spa bathrooms are 3.2m deep!
    const bathCenterZ = divZ - bathDepth / 2;
    const backZ = divZ - bathDepth + 0.12; // -10.55 for Blok A, -12.43 for Blok B
    const bedDepth = 4.65 + bedExt;
    const bedCenterZ = -3.5 - bedDepth / 2;

    // Expanded spacious bedroom depth (Blok A: z = -3.5 .. -8.15; Blok B VIP: z = -3.5 .. -9.35!)
    const leftWallMesh = this.addBox(0.04, 3.05, bedDepth, cx - 1.88, baseY + 1.64, bedCenterZ, wallMat, parent, false, true);
    const rightWallMesh = this.addBox(0.04, 3.05, bedDepth, cx + 1.88, baseY + 1.64, bedCenterZ, wallMat, parent, false, true);
    const bedFloorMat = isVipB
      ? this.mat(0xffffff, 0.28, makeWarmFloorTexture('#f8f4ee', '#efe7dc', '#dfd3c3', 6, 4))
      : this.mat(0xf5e6cc, 0.85);
    this.addBox(3.96, 0.16, 0.95 + bedExt, cx, baseY + 0.08, -7.72 - bedExt / 2, bedFloorMat, parent, false, true);
    if (isVipB) {
      // Seamless luxury cream-marble floor overlay across the entire VIP bedroom
      this.addBox(3.84, 0.02, bedDepth, cx, baseY + 0.17, bedCenterZ, bedFloorMat, parent, false, true);
    }
    this.addBox(0.18, 3.08, 0.85 + bedExt, cx - 1.92, baseY + 1.64, -7.75 - bedExt / 2, wallMat, parent);
    this.addBox(0.18, 3.08, 0.85 + bedExt, cx + 1.92, baseY + 1.64, -7.75 - bedExt / 2, wallMat, parent);

    // Divider wall at z = divZ between bedroom & rear bathroom with WIDE 1.04m doorway (cx - 0.16 .. cx + 0.88)!
    this.addBox(1.84, 3.08, 0.16, cx - 1.08, baseY + 1.64, divZ, wallMat, parent);
    this.addBox(1.12, 3.08, 0.16, cx + 1.44, baseY + 1.64, divZ, wallMat, parent);
    this.addBox(1.06, 0.88, 0.16, cx + 0.36, baseY + 2.74, divZ, wallMat, parent);
    // Frosted PVC bathroom doorway frame + REAL INTERACTIVE HINGED BATHROOM DOOR!
    this.addBox(0.06, 2.25, 0.18, cx - 0.16, baseY + 1.24, divZ, this.mat(0xe2e8f0, 0.4), parent);
    this.addBox(0.06, 2.25, 0.18, cx + 0.88, baseY + 1.24, divZ, this.mat(0xe2e8f0, 0.4), parent);
    const bathDoorPivot = new THREE.Group();
    bathDoorPivot.position.set(cx - 0.14, baseY + 0.16, divZ);
    const bathDoorPanel = this.addBox(1.0, 2.12, 0.08, 0.5, 1.06, 0, this.mat(isVipB ? 0x1e293b : 0xbae6fd, 0.3), bathDoorPivot);
    const bathKnob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), this.mat(isVipB ? 0xf59e0b : 0xe2e8f0, 0.25));
    bathKnob.position.set(0.86, 1.0, 0.06);
    bathDoorPivot.add(bathKnob);
    const bathKnobBack = bathKnob.clone();
    bathKnobBack.position.z = -0.06;
    bathDoorPivot.add(bathKnobBack);
    tagInteractable(bathDoorPivot, {
      id: `bath_door_${idx}`,
      kind: 'bath_door',
      roomIndex: idx,
      label: `Buka / Tutup Pintu Kamar Mandi ${roomNum}`,
    });
    parent.add(bathDoorPivot);
    this.interactables.push(bathDoorPanel);

    // REAR EN-SUITE BATHROOM EXTENSION (Blok B: spacious 3.2m luxury marble spa bathroom!)
    const bathFloorMat = isVipB
      ? this.mat(0xffffff, 0.25, makeWarmFloorTexture('#f1f5f9', '#e2e8f0', '#cbd5e1', 5, 4))
      : this.mat(0xbae6fd, 0.35);
    this.addBox(3.96, 0.16, bathDepth, cx, baseY + 0.08, bathCenterZ, bathFloorMat, parent, false, true);
    const backWallMesh = this.addBox(3.96, 3.08, 0.18, cx, baseY + 1.64, backZ, wallMat, parent);
    this.addBox(0.18, 3.08, bathDepth, cx - 1.92, baseY + 1.64, bathCenterZ, wallMat, parent);
    this.addBox(0.18, 3.08, bathDepth, cx + 1.92, baseY + 1.64, bathCenterZ, wallMat, parent);
    // Subtle bathroom ceiling light
    const bathBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0xbae6fd, emissiveIntensity: 0.6 })
    );
    bathBulb.position.set(cx, baseY + 2.95, bathCenterZ);
    parent.add(bathBulb);

    if (addColliders) {
      const reqB = block === 'B' ? true : undefined;
      // Full-depth bedroom & bathroom side-wall colliders (Blok B needs up to -3.4 since only Blok A had global partition colliders!)
      const sideMaxZ = block === 'B' ? -3.4 : -7.4;
      this.colliders.push({ minX: cx - 2.04, maxX: cx - 1.8, minZ: backZ - 0.15, maxZ: sideMaxZ, floor, requireBlockB: reqB });
      this.colliders.push({ minX: cx + 1.8, maxX: cx + 2.04, minZ: backZ - 0.15, maxZ: sideMaxZ, floor, requireBlockB: reqB });
      // Divider left & right of wide 1.04m bathroom doorway (cx - 0.16 .. cx + 0.88 is OPEN!)
      this.colliders.push({ minX: cx - 2.0, maxX: cx - 0.22, minZ: divZ - 0.1, maxZ: divZ + 0.1, floor, requireBlockB: reqB });
      this.colliders.push({ minX: cx + 0.92, maxX: cx + 2.0, minZ: divZ - 0.1, maxZ: divZ + 0.1, floor, requireBlockB: reqB });
      // Interactive bathroom door collider (opens when room.bathDoorOpen is true!)
      this.colliders.push({
        minX: cx - 0.18,
        maxX: cx + 0.9,
        minZ: divZ - 0.1,
        maxZ: divZ + 0.1,
        bathDoorRoomIndex: idx,
        floor,
        requireBlockB: reqB,
      });
      // Rear bathroom outer back wall
      this.colliders.push({ minX: cx - 2.0, maxX: cx + 2.0, minZ: backZ - 0.15, maxZ: backZ + 0.13, floor, requireBlockB: reqB });
    }

    // EXCLUSIVE BLOK B VIP SUITE FEATURES: 65" Luxury Smart TV + Marble Credenza, Accent Wood Panel, & Luxury Oval Spa Bathtub!
    if (isVipB) {
      const vipSlate = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.45 });
      const vipGold = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.88 });
      const vipMarble = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.18, metalness: 0.08 });
      const vipWalnut = this.mat(0xffffff, 0.52, makeWoodTexture('#6b3b18', '#42220d'));
      const vipLedWarm = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfbbf24,
        emissiveIntensity: 1.1,
        roughness: 0.2,
      });

      // 1. Luxury 65" Smart TV + Marble Credenza & Soundbar mounted on right bedroom wall (cx + 1.8, z = -8.32 — well clear of laptop desk!)
      const tvGroup = new THREE.Group();
      tvGroup.position.set(cx + 1.8, baseY + 0.16, -8.32);
      tvGroup.rotation.y = -Math.PI / 2;
      // Walnut wood-slat TV backdrop panel + warm backlight LED strip
      this.addBox(2.05, 2.35, 0.05, 0, 1.32, -0.02, vipWalnut, tvGroup, false, false);
      this.addBox(2.09, 0.03, 0.06, 0, 2.5, -0.01, vipGold, tvGroup, false, false);
      this.addBox(1.88, 1.08, 0.03, 0, 1.48, 0.02, vipLedWarm, tvGroup, false, false);
      // 65" ultra-slim TV bezel + gold bottom trim + glowing 4K Smart TV screen
      this.addBox(1.78, 1.0, 0.05, 0, 1.48, 0.055, vipSlate, tvGroup);
      this.addBox(1.78, 0.025, 0.055, 0, 0.985, 0.058, vipGold, tvGroup, false, false);
      const tvTex = makeCanvasTexture(256, 144, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#0f172a');
        g.addColorStop(0.5, '#1d4ed8');
        g.addColorStop(1, '#7c3aed');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.arc(w * 0.72, h * 0.35, 42, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SMART TV 4K · VIP', w / 2, h / 2 - 4);
        ctx.fillStyle = '#e0f2fe';
        ctx.font = '12px sans-serif';
        ctx.fillText('Netflix · YouTube · Spotify', w / 2, h / 2 + 18);
      });
      const tvScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(1.7, 0.92),
        new THREE.MeshBasicMaterial({ map: tvTex })
      );
      tvScreen.position.set(0, 1.48, 0.084);
      tvGroup.add(tvScreen);
      // Soundbar + floating marble & gold credenza cabinet below TV
      this.addBox(1.15, 0.075, 0.1, 0, 0.86, 0.08, vipSlate, tvGroup);
      this.addBox(1.9, 0.38, 0.38, 0, 0.44, 0.18, vipMarble, tvGroup);
      this.addBox(1.92, 0.035, 0.4, 0, 0.64, 0.18, vipGold, tvGroup, false, false);
      this.addBox(1.82, 0.025, 0.025, 0, 0.44, 0.38, vipGold, tvGroup, false, false);
      parent.add(tvGroup);
      if (addColliders) {
        this.colliders.push({
          minX: cx + 1.38,
          maxX: cx + 1.9,
          minZ: -9.28,
          maxZ: -7.36,
          floor,
          requireBlockB: true,
        });
      }

      // Warm ceiling cove LED accent strips in VIP bedroom
      this.addBox(3.5, 0.04, 0.05, cx, baseY + 3.04, divZ + 0.2, vipLedWarm, parent, false, false);
      this.addBox(3.5, 0.04, 0.05, cx, baseY + 3.04, -3.72, vipLedWarm, parent, false, false);

      // 2. Luxury Freestanding Oval White Bathtub + Gold Standing Faucet flush against BOTH rear & right bathroom walls (ZERO gap!)
      const tubGroup = new THREE.Group();
      const tubZ = backZ + 0.51;
      const tubX = cx + 0.92;
      tubGroup.position.set(tubX, baseY + 0.16, tubZ);
      // Outer sculpted marble tub shell (1.82m wide x 0.86m deep x 0.56m tall)
      const tubShell = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.38, 0.56, 20), vipMarble);
      tubShell.scale.set(2.05, 1, 0.98);
      tubShell.position.set(0, 0.28, 0);
      tubShell.castShadow = !this.isMobileGpu;
      tubShell.receiveShadow = true;
      tubGroup.add(tubShell);
      // Rounded glossy rim
      const tubRim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 10, 24), vipMarble);
      tubRim.rotation.x = Math.PI / 2;
      tubRim.scale.set(2.02, 0.96, 1);
      tubRim.position.set(0, 0.56, 0);
      tubGroup.add(tubRim);
      // Warm shimmering aqua bathwater surface inside tub
      const tubWater = new THREE.Mesh(
        new THREE.CylinderGeometry(0.39, 0.39, 0.04, 20),
        new THREE.MeshPhysicalMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.16,
          transparent: true,
          opacity: 0.78,
          roughness: 0.08,
          metalness: 0.1,
        })
      );
      tubWater.scale.set(1.94, 1, 0.9);
      tubWater.position.set(0, 0.44, 0);
      tubGroup.add(tubWater);
      // Luxury curved freestanding gold filler faucet + base plate on right-rear corner of tub
      const faucetBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.04, 12), vipGold);
      faucetBase.position.set(0.94, 0.02, -0.26);
      tubGroup.add(faucetBase);
      const faucetPole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.84, 10), vipGold);
      faucetPole.position.set(0.94, 0.44, -0.26);
      tubGroup.add(faucetPole);
      const faucetSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 10), vipGold);
      faucetSpout.rotation.z = Math.PI / 2.3;
      faucetSpout.position.set(0.82, 0.84, -0.22);
      tubGroup.add(faucetSpout);
      // Wooden spa bridge tray across tub with folded white towel & scented candle
      this.addBox(0.24, 0.03, 0.84, -0.22, 0.585, 0, vipWalnut, tubGroup);
      this.addBox(0.18, 0.08, 0.26, -0.22, 0.64, 0.18, vipMarble, tubGroup);
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.09, 10), vipLedWarm);
      candle.position.set(-0.22, 0.645, -0.16);
      tubGroup.add(candle);
      parent.add(tubGroup);
      if (addColliders) {
        this.colliders.push({
          minX: tubX - 0.94,
          maxX: tubX + 0.94,
          minZ: tubZ - 0.48,
          maxZ: tubZ + 0.48,
          floor,
          requireBlockB: true,
        });
      }
    }

    const frontWallGroup = new THREE.Group();
    parent.add(frontWallGroup);

    const requireBlockB = block === 'B' ? true : undefined;

    this.addBox(1.45, 3.2, 0.22, cx - 1.275, baseY + 1.68, -3.5, wallCream, frontWallGroup);
    if (addColliders) {
      this.colliders.push({ minX: cx - 2.0, maxX: cx - 0.55, minZ: -3.65, maxZ: -3.35, floor, requireBlockB });
    }

    this.addBox(1.45, 1.05, 0.22, cx + 1.275, baseY + 0.6, -3.5, wallCream, frontWallGroup);
    this.addBox(1.45, 1.0, 0.22, cx + 1.275, baseY + 2.78, -3.5, wallCream, frontWallGroup);
    this.addBox(0.32, 1.25, 0.22, cx + 0.71, baseY + 1.72, -3.5, wallCream, frontWallGroup);
    this.addBox(0.32, 1.25, 0.22, cx + 1.84, baseY + 1.72, -3.5, wallCream, frontWallGroup);

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xbfe6ff,
      emissive: 0xf59e0b,
      emissiveIntensity: 0,
      transparent: true,
      opacity: 0.48,
      roughness: 0.08,
      metalness: 0.1,
      reflectivity: 0.9,
      envMapIntensity: 1.45,
    });
    this.cozyWindowMats.push(glassMat);
    const ironBarMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.35, metalness: 0.72 });
    const stonePlinthMat = this.mat(0x57534e, 0.9);
    const stoneTrimMat = this.mat(0x44403c, 0.84);

    // Lower exterior natural stone skirting (Blok B: sleek dark charcoal marble plinth + architectural vertical wood louvers & marble accents!)
    if (isVipB) {
      const bPlinth = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.26, metalness: 0.35 });
      const bGold = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.86 });
      const bLouverWood = this.mat(0xffffff, 0.52, makeWoodTexture('#7c4620', '#542c11'));
      this.addBox(1.47, 0.46, 0.06, cx - 1.275, baseY + 0.34, -3.37, bPlinth, frontWallGroup);
      this.addBox(1.48, 0.035, 0.075, cx - 1.275, baseY + 0.58, -3.36, bGold, frontWallGroup, false, false);
      this.addBox(1.47, 0.46, 0.06, cx + 1.275, baseY + 0.34, -3.37, bPlinth, frontWallGroup);
      this.addBox(1.48, 0.035, 0.075, cx + 1.275, baseY + 0.58, -3.36, bGold, frontWallGroup, false, false);
      // Vertical architectural wood louver slats on the left front wall panel of every Blok B VIP room!
      for (let lx = -1.82; lx <= -0.72; lx += 0.16) {
        this.addBox(0.065, 2.42, 0.07, cx + lx, baseY + 1.82, -3.36, bLouverWood, frontWallGroup, false, false);
      }
      // Sleek modern matte-black framed panoramic window (NO traditional iron bars!) + warm LED header
      this.addBox(0.92, 1.22, 0.05, cx + 1.275, baseY + 1.72, -3.49, glassMat, frontWallGroup, false, false);
      this.addBox(1.02, 0.07, 0.28, cx + 1.275, baseY + 1.09, -3.48, bPlinth, frontWallGroup);
      this.addBox(1.02, 0.07, 0.28, cx + 1.275, baseY + 2.34, -3.48, bPlinth, frontWallGroup);
      this.addBox(0.065, 1.32, 0.28, cx + 0.8, baseY + 1.71, -3.48, bPlinth, frontWallGroup);
      this.addBox(0.065, 1.32, 0.28, cx + 1.75, baseY + 1.71, -3.48, bPlinth, frontWallGroup);
      this.addBox(1.08, 0.05, 0.3, cx + 1.275, baseY + 2.41, -3.38, bGold, frontWallGroup, false, false);
    } else {
      this.addBox(1.47, 0.42, 0.05, cx - 1.275, baseY + 0.32, -3.37, stonePlinthMat, frontWallGroup);
      this.addBox(1.48, 0.05, 0.07, cx - 1.275, baseY + 0.54, -3.36, stoneTrimMat, frontWallGroup);
      this.addBox(1.47, 0.42, 0.05, cx + 1.275, baseY + 0.32, -3.37, stonePlinthMat, frontWallGroup);
      this.addBox(1.48, 0.05, 0.07, cx + 1.275, baseY + 0.54, -3.36, stoneTrimMat, frontWallGroup);

      // Detailed Indonesian window: 4-sided timber frame + vertical/horizontal mullions + security iron bars (teralis) + concrete rain ledge (topi-topi)!
      this.addBox(0.82, 1.12, 0.05, cx + 1.275, baseY + 1.72, -3.5, glassMat, frontWallGroup, false, false);
      this.addBox(0.92, 0.08, 0.27, cx + 1.275, baseY + 1.14, -3.49, darkWoodMat, frontWallGroup);
      this.addBox(0.92, 0.08, 0.27, cx + 1.275, baseY + 2.28, -3.49, darkWoodMat, frontWallGroup);
      this.addBox(0.07, 1.22, 0.26, cx + 0.85, baseY + 1.71, -3.49, darkWoodMat, frontWallGroup);
      this.addBox(0.07, 1.22, 0.26, cx + 1.7, baseY + 1.71, -3.49, darkWoodMat, frontWallGroup);
      // Window cross mullions
      this.addBox(0.82, 0.04, 0.08, cx + 1.275, baseY + 1.72, -3.49, darkWoodMat, frontWallGroup);
      this.addBox(0.04, 1.12, 0.08, cx + 1.275, baseY + 1.72, -3.49, darkWoodMat, frontWallGroup);
      // Security iron bars (teralis jendela)
      for (const bx of [-0.22, 0, 0.22]) {
        this.addBox(0.02, 1.08, 0.02, cx + 1.275 + bx, baseY + 1.71, -3.43, ironBarMat, frontWallGroup, false, false);
      }
      // Concrete rain canopy ledge (topi-topi jendela)
      this.addBox(1.08, 0.09, 0.34, cx + 1.275, baseY + 2.38, -3.32, wallCream, frontWallGroup);
    }

    // Authentic Indonesian PLN prepaid electricity meter (Meteran Token Listrik) on wall beside each room door!
    const plnBox = new THREE.Group();
    plnBox.position.set(cx - 0.88, baseY + 1.88, -3.36);
    this.addBox(0.19, 0.27, 0.09, 0, 0, 0, this.mat(0xe2e8f0, 0.42), plnBox);
    this.addBox(0.13, 0.06, 0.02, 0, 0.05, 0.045, this.mat(0x94a3b8, 0.25), plnBox, false, false);
    this.addBox(0.11, 0.07, 0.02, 0, -0.04, 0.045, this.mat(0x1e3a8a, 0.5), plnBox, false, false);
    const ledDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.9 })
    );
    ledDot.position.set(0.055, 0.095, 0.048);
    plnBox.add(ledDot);
    // Conduit pipe going up to ceiling
    this.addBox(0.024, 1.15, 0.024, 0, 0.7, -0.02, this.mat(0xcbd5e1, 0.6), plnBox, false, false);
    frontWallGroup.add(plnBox);

    if (addColliders) {
      this.colliders.push({ minX: cx + 0.55, maxX: cx + 2.0, minZ: -3.65, maxZ: -3.35, floor, requireBlockB });
    }

    this.addBox(1.12, 0.96, 0.22, cx, baseY + 2.8, -3.5, wallCream, frontWallGroup);

    // 3-sided wooden door frame (kusen pintu) + louvered air vent (bovenlicht) above door!
    this.addBox(0.07, 2.26, 0.26, cx - 0.54, baseY + 1.24, -3.5, darkWoodMat, frontWallGroup);
    this.addBox(0.07, 2.26, 0.26, cx + 0.54, baseY + 1.24, -3.5, darkWoodMat, frontWallGroup);
    this.addBox(1.16, 0.08, 0.27, cx, baseY + 2.33, -3.5, darkWoodMat, frontWallGroup);
    // Air vent (ventilasi boven) above door
    this.addBox(0.96, 0.16, 0.18, cx, baseY + 2.88, -3.48, darkWoodMat, frontWallGroup);
    for (let vx = -0.36; vx <= 0.36; vx += 0.18) {
      this.addBox(0.03, 0.12, 0.14, cx + vx, baseY + 2.88, -3.44, this.mat(0x1c1917, 0.8), frontWallGroup, false, false);
    }

    const plaqueTex = makeCanvasTexture(160, 80, (ctx, w, h) => {
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 14);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(6, 6, w - 12, h - 12, 10);
      ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 40px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`K.${roomNum}`, w / 2, h / 2 + 2);
    });
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.28),
      new THREE.MeshBasicMaterial({ map: plaqueTex, transparent: true })
    );
    plaque.position.set(cx, baseY + 2.58, -3.37);
    frontWallGroup.add(plaque);

    const doorPivot = new THREE.Group();
    doorPivot.position.set(cx - 0.52, baseY + 0.16, -3.5);
    const doorPanel = this.addBox(1.04, 2.12, 0.09, 0.52, 1.06, 0, woodMat, doorPivot);
    // Raised 3D wood molding panels on front & back of door
    this.addBox(0.72, 0.72, 0.025, 0.52, 1.54, 0.048, darkWoodMat, doorPivot, false, false);
    this.addBox(0.72, 0.76, 0.025, 0.52, 0.62, 0.048, darkWoodMat, doorPivot, false, false);
    this.addBox(0.72, 0.72, 0.025, 0.52, 1.54, -0.048, darkWoodMat, doorPivot, false, false);
    this.addBox(0.72, 0.76, 0.025, 0.52, 0.62, -0.048, darkWoodMat, doorPivot, false, false);
    // Realistic brass lever door handle + backplate (front & back)
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.8 });
    this.addBox(0.05, 0.2, 0.02, 0.9, 1.0, 0.052, brassMat, doorPivot, false, false);
    this.addBox(0.12, 0.026, 0.04, 0.86, 1.03, 0.075, brassMat, doorPivot, false, false);
    this.addBox(0.05, 0.2, 0.02, 0.9, 1.0, -0.052, brassMat, doorPivot, false, false);
    this.addBox(0.12, 0.026, 0.04, 0.86, 1.03, -0.075, brassMat, doorPivot, false, false);

    tagInteractable(doorPivot, {
      id: `door_${idx}`,
      kind: 'door',
      roomIndex: idx,
      label: `Buka / Tutup Pintu Kamar ${roomNum}`,
    });
    parent.add(doorPivot);
    this.interactables.push(doorPanel);

    // Wall light switch mount inside room right beside the door (clickable to toggle room lamp!)
    const swMount = new THREE.Group();
    swMount.position.set(cx + 0.72, baseY + 1.38, -3.57);
    swMount.rotation.y = Math.PI;
    const swHit = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.34, 0.14),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    swMount.add(swHit);
    tagInteractable(swMount, {
      id: `light_switch_${idx}`,
      kind: 'lamp',
      roomIndex: idx,
      label: `Sakelar Lampu Kamar ${roomNum}`,
    });
    parent.add(swMount);
    this.interactables.push(swHit);
    this.lightSwitchMounts.push(swMount);
    if (addColliders) {
      this.colliders.push({
        minX: cx - 0.55,
        maxX: cx + 0.55,
        minZ: -3.62,
        maxZ: -3.38,
        doorRoomIndex: idx,
        floor,
        requireBlockB,
      });
    }

    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfde047,
      emissiveIntensity: 0.5,
      roughness: 0.25,
    });
    const bulbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), bulbMat);
    bulbMesh.position.set(cx, baseY + 3.08, -5.5);
    tagInteractable(bulbMesh, {
      id: `lamp_${idx}`,
      kind: 'lamp',
      roomIndex: idx,
      label: `Perbaiki Lampu Kamar ${roomNum}`,
    });
    parent.add(bulbMesh);
    this.interactables.push(bulbMesh);

    // Twin wall light switch plate (Saklar Lampu Kamar & Saklar Lampu Kamar Mandi sebelahan!) right inside the door at hand height (y = 1.22m)
    const bathBulbMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0xfef9c3,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });
    const bathBulbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), bathBulbMat);
    bathBulbMesh.position.set(cx, baseY + 3.04, bathCenterZ);
    parent.add(bathBulbMesh);
    const bathLight = new THREE.PointLight(0xfffbeb, 0.55, 5.2);
    bathLight.position.set(cx, baseY + 2.86, bathCenterZ);
    // Pooled via mobileRoomLight/mobileBathLight so 16 rooms don't add 32 PointLights to the GPU shader!

    const switchGroup = new THREE.Group();
    // Mounted on the right side of the front door frame (cx + 0.78, z = -3.62): 100% clear of kipas (cx - 1.45), tanaman (cx + 1.48), lemari, meja, & kasur!
    switchGroup.position.set(cx + 0.78, baseY + 1.2, -3.62);
    // White double-gang switch faceplate + side-by-side rockers (left = Kamar, right = Kamar Mandi)
    this.addBox(0.28, 0.24, 0.04, 0, 0, 0, this.mat(0xf8fafc, 0.45), switchGroup, false, false);
    this.addBox(0.085, 0.13, 0.035, -0.06, -0.01, -0.025, bulbMat, switchGroup, false, false);
    this.addBox(0.085, 0.13, 0.035, 0.06, -0.01, -0.025, bathBulbMat, switchGroup, false, false);
    tagInteractable(switchGroup, {
      id: `lamp_switch_${idx}`,
      kind: 'lamp',
      roomIndex: idx,
      label: `Saklar Lampu & Kipas Kamar ${roomNum}`,
    });
    parent.add(switchGroup);
    this.interactables.push(switchGroup);

    const ceilingLight = new THREE.PointLight(0xffe9bd, 0.75, 7.5);
    ceilingLight.position.set(cx, baseY + 2.9, -5.5);
    // Pooled via mobileRoomLight/mobileBathLight so 16 rooms don't add 32 PointLights to the GPU shader!

    const darknessBox = new THREE.Mesh(
      new THREE.BoxGeometry(4.62, 3.08, 4.12),
      new THREE.MeshBasicMaterial({
        color: 0x04060d,
        transparent: true,
        opacity: 0.74,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    darknessBox.position.set(cx, baseY + 1.56, -5.56);
    darknessBox.visible = false;
    darknessBox.renderOrder = 2;
    parent.add(darknessBox);

    const leakPuddle = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 16),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      })
    );
    leakPuddle.rotation.x = -Math.PI / 2;
    leakPuddle.position.set(cx + 0.32, baseY + 0.175, -5.2);
    leakPuddle.visible = false;
    parent.add(leakPuddle);

    const brokenAlertSprite = makeBadgeSprite('🔧', '#ea580c');
    brokenAlertSprite.position.set(cx, baseY + 2.28, -4.35);
    brokenAlertSprite.scale.set(0.58, 0.58, 1);
    brokenAlertSprite.visible = false;
    parent.add(brokenAlertSprite);

    const furnitureMeshes = {} as Record<FurnitureType, THREE.Group>;
    const slotMeshes = {} as Record<FurnitureType, THREE.Mesh>;
    const fanBlades = new THREE.Group();

    const chromeMetalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.85 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.72 });
    const brassKnobMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.78 });

    // 1. Kasur Busa — flush against BOTH left wall (cx - 1.86) AND rear bedroom wall (divZ) with ZERO gap!
    const bedZ = divZ + 1.05;
    const bedGroup = new THREE.Group();
    bedGroup.position.set(cx - 1.07, baseY + 0.16, bedZ);
    // 4 short wood bed legs + slatted base frame
    for (const [lx, lz] of [[-0.72, -0.94], [0.72, -0.94], [-0.72, 0.94], [0.72, 0.94]]) {
      this.addBox(0.08, 0.14, 0.08, lx, 0.07, lz, darkWoodMat, bedGroup);
    }
    this.addBox(1.56, 0.18, 2.02, 0, 0.19, 0, darkWoodMat, bedGroup);
    // Mattress + piping rim
    this.addBox(1.48, 0.24, 1.92, 0, 0.4, 0, this.mat(0xf8fafc, 0.88), bedGroup);
    // Folded blanket + top turn-back cuff
    this.addBox(1.51, 0.12, 1.18, 0, 0.51, 0.36, this.mat(0x0284c7, 0.85), bedGroup);
    this.addBox(1.52, 0.06, 0.22, 0, 0.56, -0.18, this.mat(0xbae6fd, 0.86), bedGroup);
    // Bantal kepala
    const pillow = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.14, 0.42, 8, 14),
      this.mat(0xfef3c7, 0.88)
    );
    pillow.rotation.z = Math.PI / 2;
    pillow.scale.set(0.7, 1, 1.15);
    pillow.position.set(-0.18, 0.56, -0.68);
    bedGroup.add(pillow);
    // Guling panjang khas Indonesia!
    const bolster = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11, 0.72, 8, 12),
      this.mat(0xe0f2fe, 0.88)
    );
    bolster.rotation.x = Math.PI / 2;
    bolster.position.set(0.42, 0.57, -0.18);
    bedGroup.add(bolster);
    // Slatted wooden headboard (2 posts + top rail + vertical slats)
    this.addBox(0.08, 0.84, 0.09, -0.74, 0.48, -0.98, darkWoodMat, bedGroup);
    this.addBox(0.08, 0.84, 0.09, 0.74, 0.48, -0.98, darkWoodMat, bedGroup);
    this.addBox(1.56, 0.09, 0.09, 0, 0.88, -0.98, darkWoodMat, bedGroup);
    for (let sx = -0.56; sx <= 0.56; sx += 0.28) {
      this.addBox(0.14, 0.56, 0.04, sx, 0.56, -0.98, woodMat, bedGroup);
    }
    bedGroup.visible = false;
    parent.add(bedGroup);
    this.bedModelGroups.push({ group: bedGroup, isLuxury: false });
    furnitureMeshes.kasur = bedGroup;
    slotMeshes.kasur = this.createSlotBox(cx - 1.07, baseY + 0.45, bedZ, 1.5, 0.55, 1.9, idx, 'kasur', 'Pasang Kasur', parent);

    // 1b. Kasur Springbed Empuk Mewah — flush against BOTH left & rear walls with ZERO gap!
    const luxBed = new THREE.Group();
    luxBed.position.set(cx - 0.99, baseY + 0.16, bedZ + 0.03);
    for (const [lx, lz] of [[-0.8, -0.98], [0.8, -0.98], [-0.8, 0.98], [0.8, 0.98]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.1, 8), darkMetalMat);
      leg.position.set(lx, 0.05, lz);
      luxBed.add(leg);
    }
    this.addBox(1.74, 0.24, 2.08, 0, 0.2, 0, this.mat(0x451a03, 0.72), luxBed);
    this.addBox(1.68, 0.34, 1.98, 0, 0.48, 0, this.mat(0xfffbeb, 0.88), luxBed);
    // Plush duvet + bed runner
    this.addBox(1.72, 0.18, 1.32, 0, 0.64, 0.32, this.mat(0xf472b6, 0.84), luxBed);
    this.addBox(1.74, 0.05, 0.34, 0, 0.72, 0.72, this.mat(0xbe185d, 0.82), luxBed);
    // 2 fluffy pillows + 1 bolster
    for (const px of [-0.38, 0.38]) {
      const p2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.38, 8, 14), this.mat(0xffffff, 0.86));
      p2.rotation.z = Math.PI / 2;
      p2.scale.set(0.78, 1, 1.15);
      p2.position.set(px, 0.73, -0.68);
      luxBed.add(p2);
    }
    const luxBolster = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11, 0.76, 8, 12),
      this.mat(0xfce7f3, 0.88)
    );
    luxBolster.rotation.x = Math.PI / 2;
    luxBolster.position.set(0, 0.74, -0.15);
    luxBed.add(luxBolster);
    // Tall tufted headboard with fabric buttons
    this.addBox(1.8, 1.14, 0.14, 0, 0.68, -1.0, this.mat(0x78350f, 0.65), luxBed);
    this.addBox(1.66, 0.86, 0.07, 0, 0.75, -0.92, this.mat(0xfde68a, 0.88), luxBed);
    for (const bx of [-0.55, -0.18, 0.18, 0.55]) {
      for (const by of [0.64, 0.92]) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), brassKnobMat);
        btn.position.set(bx, by, -0.88);
        luxBed.add(btn);
      }
    }
    luxBed.visible = false;
    parent.add(luxBed);
    this.bedModelGroups.push({ group: luxBed, isLuxury: true });
    furnitureMeshes.kasur_mewah = luxBed;
    slotMeshes.kasur_mewah = this.createSlotBox(cx - 0.96, baseY + 0.55, -6.88, 1.7, 0.65, 2.0, idx, 'kasur_mewah', 'Pasang Springbed Empuk', parent);

    // 2. Kipas Angin Berdiri (alas pemberat, tombol speed, tiang krom, sangkar kawat + 3 bilah kipas)
    const fanGroup = new THREE.Group();
    fanGroup.position.set(cx - 1.45, baseY + 0.16, -4.45);
    // Point fan neatly toward the bed & center of the room (NOT toward the wall!)
    fanGroup.rotation.y = Math.PI * 0.82;
    this.fanModelGroups.push(fanGroup);
    const fanBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.06, 20), this.mat(0x1e293b, 0.45));
    fanBase.position.y = 0.03;
    fanGroup.add(fanBase);
    const fanLowerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.55, 12), this.mat(0xf1f5f9, 0.4));
    fanLowerPole.position.y = 0.33;
    fanGroup.add(fanLowerPole);
    // Speed button panel (0/1/2/3)
    this.addBox(0.07, 0.16, 0.05, 0.03, 0.46, 0.04, this.mat(0x334155, 0.45), fanGroup);
    const speedColors = [0xef4444, 0x22c55e, 0x3b82f6];
    speedColors.forEach((sc, si) => {
      this.addBox(0.035, 0.022, 0.02, 0.045, 0.5 - si * 0.04, 0.065, this.mat(sc, 0.35), fanGroup, false, false);
    });
    const fanPole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.65, 12), chromeMetalMat);
    fanPole.position.y = 0.92;
    fanGroup.add(fanPole);
    // Motor housing + wire cage
    const fanHeadWrap = new THREE.Group();
    fanHeadWrap.position.set(0, 1.24, 0);
    const fanMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.18, 16), this.mat(0x0284c7, 0.38));
    fanMotor.rotation.x = Math.PI / 2;
    fanMotor.position.z = -0.09;
    fanHeadWrap.add(fanMotor);
    // Outer protective wire ring + inner ring
    const cageRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.012, 8, 24), chromeMetalMat);
    cageRing.position.z = 0.04;
    fanHeadWrap.add(cageRing);
    const cageMidRing = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.008, 6, 20), chromeMetalMat);
    cageMidRing.position.z = 0.085;
    fanHeadWrap.add(cageMidRing);
    // Front logo cap
    const cageCap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 14), this.mat(0x0284c7, 0.35));
    cageCap.rotation.x = Math.PI / 2;
    cageCap.position.z = 0.095;
    fanHeadWrap.add(cageCap);
    // Radial guard spokes
    for (let a = 0; a < 6; a++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.55, 6), chromeMetalMat);
      spoke.rotation.z = (a * Math.PI) / 6;
      spoke.position.z = 0.07;
      fanHeadWrap.add(spoke);
    }
    // 3 curved blades inside cage
    fanBlades.position.set(0, 0, 0.045);
    for (let b = 0; b < 3; b++) {
      const bladePivot = new THREE.Group();
      bladePivot.rotation.z = (b * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.012), this.mat(0x38bdf8, 0.35));
      blade.position.y = 0.13;
      blade.rotation.y = 0.22;
      bladePivot.add(blade);
      fanBlades.add(bladePivot);
    }
    fanHeadWrap.add(fanBlades);
    fanGroup.add(fanHeadWrap);
    fanGroup.visible = false;
    parent.add(fanGroup);
    furnitureMeshes.kipas = fanGroup;
    slotMeshes.kipas = this.createSlotBox(cx - 1.45, baseY + 0.7, -4.45, 0.6, 1.2, 0.6, idx, 'kipas', 'Pasang Kipas Angin', parent);

    // 2b. BUYABLE REAR BATHROOM ITEMS (Kloset Duduk + Jet Shower, Shower + Rak Sabun + Kaca, Wastafel + Keran Gooseneck + Cermin)
    const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0.08 });
    const chromeMat = chromeMetalMat;

    // Kloset Duduk Keramik — flush against wall with ZERO gap (Blok A: back wall; Blok B: left wall facing room, clear of bathtub!)
    const klosetZ = isVipB ? backZ + 0.72 : backZ + 0.37;
    const klosetX = isVipB ? cx - 1.56 : cx - 1.15;
    const klosetGroup = new THREE.Group();
    klosetGroup.position.set(klosetX, baseY + 0.16, klosetZ);
    if (isVipB) klosetGroup.rotation.y = Math.PI / 2;
    const toiletBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.24, 16), porcelainMat);
    toiletBase.position.set(0, 0.12, 0.06);
    klosetGroup.add(toiletBase);
    const toiletBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.15, 0.2, 18), porcelainMat);
    toiletBowl.scale.set(0.95, 1, 1.22);
    toiletBowl.position.set(0, 0.3, 0.09);
    klosetGroup.add(toiletBowl);
    // Cistern tank + overhanging lid + dual flush button
    this.addBox(0.42, 0.44, 0.19, 0, 0.56, -0.18, porcelainMat, klosetGroup);
    this.addBox(0.45, 0.045, 0.22, 0, 0.795, -0.18, porcelainMat, klosetGroup);
    const seatRing = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.026, 8, 20), this.mat(0xf8fafc, 0.22));
    seatRing.rotation.x = Math.PI / 2;
    seatRing.scale.set(0.95, 1.18, 1);
    seatRing.position.set(0, 0.415, 0.09);
    klosetGroup.add(seatRing);
    const flushBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 12), chromeMat);
    flushBtn.position.set(0, 0.825, -0.18);
    klosetGroup.add(flushBtn);
    // Jet shower / bidet sprayer on right side!
    const jetBody = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.14, 10), chromeMat);
    jetBody.position.set(0.32, 0.52, -0.18);
    klosetGroup.add(jetBody);
    klosetGroup.visible = false;
    parent.add(klosetGroup);
    furnitureMeshes.kloset = klosetGroup;
    slotMeshes.kloset = this.createSlotBox(klosetX, baseY + 0.55, klosetZ, 0.65, 0.85, 0.7, idx, 'kloset', 'Pasang Kloset Duduk', parent);

    // Shower & Keran Mandi (tiang + mixer keran, rain shower + hand shower, rak sabun + botol, kaca berbingkai)
    const showerZ = isVipB ? divZ - 1.05 : -9.92;
    const showerGroup = new THREE.Group();
    showerGroup.position.set(cx + 1.18, baseY + 0.16, showerZ);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.95, 12), chromeMat);
    pipe.position.set(0.32, 1.05, -0.32);
    showerGroup.add(pipe);
    // Mixer valve + handle
    this.addBox(0.18, 0.06, 0.07, 0.25, 1.02, -0.3, chromeMat, showerGroup);
    const showerArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.38, 10), chromeMat);
    showerArm.rotation.z = Math.PI / 2;
    showerArm.position.set(0.14, 1.98, -0.32);
    showerGroup.add(showerArm);
    const rainHead = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.035, 18), chromeMat);
    rainHead.position.set(-0.04, 1.94, -0.32);
    showerGroup.add(rainHead);
    // Soap rack + shampoo & body wash bottles
    this.addBox(0.3, 0.025, 0.12, 0.08, 1.18, -0.34, chromeMat, showerGroup);
    const shampoo = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.16, 10), this.mat(0x0284c7, 0.35));
    shampoo.position.set(0.02, 1.27, -0.34);
    showerGroup.add(shampoo);
    const soapBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.13, 10), this.mat(0x10b981, 0.35));
    soapBottle.position.set(0.12, 1.255, -0.34);
    showerGroup.add(soapBottle);
    // Anti-slip tray + chrome floor drain
    this.addBox(0.95, 0.06, 0.95, 0.05, 0.03, -0.05, this.mat(0xe0f2fe, 0.25), showerGroup);
    const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 12), chromeMat);
    drain.position.set(0.05, 0.062, -0.05);
    showerGroup.add(drain);
    // Tempered glass partition with aluminum frame
    const glassPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 1.85, 0.92),
      new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.36, roughness: 0.08, metalness: 0.1 })
    );
    glassPanel.position.set(-0.42, 0.96, -0.05);
    showerGroup.add(glassPanel);
    this.addBox(0.045, 1.88, 0.04, -0.42, 0.96, 0.41, chromeMat, showerGroup);
    this.addBox(0.045, 0.04, 0.94, -0.42, 1.88, -0.05, chromeMat, showerGroup);
    showerGroup.visible = false;
    parent.add(showerGroup);
    furnitureMeshes.shower = showerGroup;
    slotMeshes.shower = this.createSlotBox(cx + 1.18, baseY + 0.95, showerZ, 0.95, 1.8, 0.95, idx, 'shower', 'Pasang Shower & Keran', parent);

    // Wastafel & Cermin (kabinet 2 pintu + handle, cekungan porselen, keran gooseneck, sabun, & cermin berbingkai)
    const wastafelZ = divZ - 0.77;
    const wastafelGroup = new THREE.Group();
    wastafelGroup.position.set(cx - 1.48, baseY + 0.16, wastafelZ);
    this.addBox(0.46, 0.72, 0.68, 0, 0.36, 0, this.mat(0xf1f5f9, 0.45), wastafelGroup);
    // Cabinet seam + 2 chrome handles
    this.addBox(0.015, 0.62, 0.015, 0.235, 0.36, 0, darkMetalMat, wastafelGroup);
    this.addBox(0.02, 0.14, 0.018, 0.245, 0.42, -0.07, chromeMat, wastafelGroup);
    this.addBox(0.02, 0.14, 0.018, 0.245, 0.42, 0.07, chromeMat, wastafelGroup);
    // Countertop + recessed basin + drain
    this.addBox(0.5, 0.1, 0.72, 0.02, 0.77, 0, porcelainMat, wastafelGroup);
    const basinInner = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.04, 16), this.mat(0xe2e8f0, 0.2));
    basinInner.scale.set(0.85, 1, 1.25);
    basinInner.position.set(0.05, 0.81, 0);
    wastafelGroup.add(basinInner);
    // Gooseneck faucet (vertical stem + curved spout)
    const faucetStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.22, 10), chromeMat);
    faucetStem.position.set(-0.14, 0.92, 0);
    wastafelGroup.add(faucetStem);
    const faucetSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 10), chromeMat);
    faucetSpout.rotation.z = Math.PI / 2.2;
    faucetSpout.position.set(-0.08, 1.02, 0);
    wastafelGroup.add(faucetSpout);
    // Hand soap pump + toothbrush cup
    const soapPump = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.11, 10), this.mat(0x38bdf8, 0.3));
    soapPump.position.set(-0.1, 0.875, 0.22);
    wastafelGroup.add(soapPump);
    const toothCup = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.08, 10), this.mat(0xfef08a, 0.4));
    toothCup.position.set(-0.1, 0.86, -0.22);
    wastafelGroup.add(toothCup);
    // Framed wall mirror + small shelf
    this.addBox(0.04, 0.74, 0.62, -0.26, 1.48, 0, darkWoodMat, wastafelGroup);
    const mirror = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.64, 0.52),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, metalness: 0.85, roughness: 0.08 })
    );
    mirror.position.set(-0.24, 1.48, 0);
    wastafelGroup.add(mirror);
    this.addBox(0.12, 0.03, 0.56, -0.2, 1.1, 0, woodMat, wastafelGroup);
    const basinMount = new THREE.Group();
    basinMount.position.set(0.02, 0.82, 0);
    wastafelGroup.add(basinMount);
    this.basinModelGroups.push(basinMount);
    wastafelGroup.visible = false;
    parent.add(wastafelGroup);
    furnitureMeshes.wastafel = wastafelGroup;
    slotMeshes.wastafel = this.createSlotBox(cx - 1.48, baseY + 0.85, wastafelZ, 0.55, 1.2, 0.75, idx, 'wastafel', 'Pasang Wastafel & Cermin', parent);
    // Solid colliders for installed bathroom fixtures (kloset, wastafel) so player never clips through them!
    const reqBathBlockB = block === 'B' ? true : undefined;
    this.colliders.push({
      minX: cx - 1.75,
      maxX: cx - 1.18,
      minZ: wastafelZ - 0.38,
      maxZ: wastafelZ + 0.38,
      floor,
      furnitureRoomIndex: idx,
      furnitureTypes: ['wastafel'],
      requireBlockB: reqBathBlockB,
    });
    this.colliders.push({
      minX: klosetX - 0.3,
      maxX: klosetX + 0.3,
      minZ: klosetZ - 0.4,
      maxZ: klosetZ + 0.3,
      floor,
      furnitureRoomIndex: idx,
      furnitureTypes: ['kloset'],
      requireBlockB: reqBathBlockB,
    });

    // 3. Meja Belajar — on Blok B shifted forward to z = -5.82 so there is generous 2.5m spacing from the 65" Smart TV!
    const deskZ = isVipB ? -5.82 : -6.58;
    const deskGroup = new THREE.Group();
    deskGroup.position.set(cx + 1.46, baseY + 0.16, deskZ);
    deskGroup.rotation.y = -Math.PI / 2;
    this.addBox(1.24, 0.06, 0.64, 0, 0.76, 0, woodMat, deskGroup);
    for (const [lx, lz] of [[-0.56, -0.26], [0.56, -0.26], [-0.56, 0.26], [0.56, 0.26]]) {
      this.addBox(0.055, 0.74, 0.055, lx, 0.37, lz, darkWoodMat, deskGroup);
    }
    // Side 2-drawer pedestal under right half of desk
    this.addBox(0.36, 0.36, 0.54, 0.38, 0.54, 0, woodMat, deskGroup);
    this.addBox(0.32, 0.14, 0.02, 0.38, 0.62, 0.28, darkWoodMat, deskGroup);
    this.addBox(0.32, 0.14, 0.02, 0.38, 0.45, 0.28, darkWoodMat, deskGroup);
    this.addBox(0.09, 0.018, 0.025, 0.38, 0.62, 0.3, brassKnobMat, deskGroup);
    this.addBox(0.09, 0.018, 0.025, 0.38, 0.45, 0.3, brassKnobMat, deskGroup);
    // Laptop (base + keyboard + thin bezel + lit display)
    this.addBox(0.38, 0.022, 0.26, -0.14, 0.8, 0.02, darkMetalMat, deskGroup);
    this.addBox(0.38, 0.26, 0.018, -0.14, 0.93, -0.11, darkMetalMat, deskGroup);
    this.addBox(0.34, 0.21, 0.008, -0.14, 0.93, -0.098, new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45 }), deskGroup);
    // Stacked notebooks + coffee mug
    this.addBox(0.22, 0.032, 0.16, 0.36, 0.806, -0.08, this.mat(0xdc2626, 0.8), deskGroup);
    this.addBox(0.2, 0.028, 0.15, 0.35, 0.836, -0.07, this.mat(0xfacc15, 0.8), deskGroup);
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.09, 12), porcelainMat);
    mug.position.set(0.22, 0.835, 0.14);
    deskGroup.add(mug);
    // Realistic Eames Chair (.glb) mounted in front of the study desk
    const chairMount = new THREE.Group();
    chairMount.position.set(-0.06, 0, 0.56);
    chairMount.rotation.y = Math.PI;
    deskGroup.add(chairMount);
    this.chairModelGroups.push(chairMount);
    deskGroup.visible = false;
    parent.add(deskGroup);
    furnitureMeshes.meja = deskGroup;
    slotMeshes.meja = this.createSlotBox(cx + 1.46, baseY + 0.55, deskZ, 0.75, 0.85, 1.22, idx, 'meja', 'Pasang Meja Belajar', parent);

    // 3b. Meja Setup & Lampu Estetik (rangka besi hollow, mousepad, monitor + stand, speaker, lampu lengkung, kursi hidrolik)
    const proDesk = new THREE.Group();
    proDesk.position.set(cx + 1.46, baseY + 0.16, deskZ);
    proDesk.rotation.y = -Math.PI / 2;
    this.addBox(1.28, 0.06, 0.66, 0, 0.77, 0, this.mat(0xf8fafc, 0.32), proDesk);
    for (const lx of [-0.58, 0.58]) {
      this.addBox(0.05, 0.76, 0.05, lx, 0.38, -0.26, darkMetalMat, proDesk);
      this.addBox(0.05, 0.76, 0.05, lx, 0.38, 0.26, darkMetalMat, proDesk);
      this.addBox(0.04, 0.04, 0.54, lx, 0.06, 0, darkMetalMat, proDesk);
    }
    // Wide deskmat + keyboard + mouse
    this.addBox(0.76, 0.008, 0.32, -0.08, 0.804, 0.08, this.mat(0x1e293b, 0.9), proDesk);
    this.addBox(0.4, 0.022, 0.14, -0.14, 0.818, 0.1, darkMetalMat, proDesk);
    const mouse = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.04, 6, 10), this.mat(0x0f172a, 0.35));
    mouse.rotation.x = Math.PI / 2;
    mouse.position.set(0.18, 0.82, 0.1);
    proDesk.add(mouse);
    // Ultrawide monitor on stand + mini speakers
    this.addBox(0.22, 0.02, 0.14, -0.08, 0.81, -0.15, darkMetalMat, proDesk);
    this.addBox(0.05, 0.22, 0.04, -0.08, 0.92, -0.16, darkMetalMat, proDesk);
    this.addBox(0.74, 0.42, 0.035, -0.08, 1.12, -0.14, this.mat(0x0f172a, 0.28), proDesk);
    this.addBox(0.7, 0.38, 0.015, -0.08, 1.12, -0.118, new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.65 }), proDesk);
    this.addBox(0.09, 0.15, 0.1, -0.52, 0.875, -0.14, darkMetalMat, proDesk);
    // Aesthetic brass arch desk lamp
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.035, 14), brassKnobMat);
    lampBase.position.set(0.46, 0.818, -0.12);
    proDesk.add(lampBase);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.32, 8), brassKnobMat);
    lampStem.position.set(0.46, 0.98, -0.12);
    proDesk.add(lampStem);
    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.16, 14), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 0.78 }));
    lampShade.position.set(0.44, 1.16, -0.1);
    proDesk.add(lampShade);
    // Ergonomic office chair with hydraulic pedestal + star base + armrests
    const chairStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.38, 10), darkMetalMat);
    chairStem.position.set(-0.04, 0.24, 0.54);
    proDesk.add(chairStem);
    for (let w = 0; w < 5; w++) {
      const ang = (w * Math.PI * 2) / 5;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.035), darkMetalMat);
      spoke.position.set(-0.04 + Math.cos(ang) * 0.12, 0.05, 0.54 + Math.sin(ang) * 0.12);
      spoke.rotation.y = -ang;
      proDesk.add(spoke);
    }
    this.addBox(0.46, 0.07, 0.44, -0.04, 0.46, 0.54, this.mat(0x1e293b, 0.55), proDesk);
    this.addBox(0.44, 0.56, 0.07, -0.04, 0.78, 0.72, this.mat(0x0284c7, 0.52), proDesk);
    this.addBox(0.04, 0.18, 0.28, -0.27, 0.58, 0.54, darkMetalMat, proDesk);
    this.addBox(0.04, 0.18, 0.28, 0.19, 0.58, 0.54, darkMetalMat, proDesk);
    proDesk.visible = false;
    parent.add(proDesk);
    furnitureMeshes.meja_bagus = proDesk;
    slotMeshes.meja_bagus = this.createSlotBox(cx + 1.46, baseY + 0.6, deskZ, 0.8, 0.9, 1.28, idx, 'meja_bagus', 'Pasang Meja Setup Bagus', parent);

    // 4. Lemari Pakaian (lis mahkota, plinth bawah, 2 pintu berpanel + cermin, 2 laci bawah, & gagang logam)
    const wardZ = isVipB ? -4.38 : -4.72;
    const wardGroup = new THREE.Group();
    wardGroup.position.set(cx + 1.52, baseY + 0.16, wardZ);
    this.addBox(0.6, 0.08, 1.08, 0, 0.04, 0, darkWoodMat, wardGroup); // plinth base
    this.addBox(0.58, 1.76, 1.05, 0, 0.96, 0, woodMat, wardGroup); // cabinet body
    this.addBox(0.63, 0.07, 1.11, 0, 1.875, 0, darkWoodMat, wardGroup); // crown cornice
    // Left & right raised door panels + center seam
    this.addBox(0.025, 1.32, 0.44, -0.295, 1.14, -0.25, darkWoodMat, wardGroup);
    this.addBox(0.025, 1.32, 0.44, -0.295, 1.14, 0.25, darkWoodMat, wardGroup);
    // Tall wardrobe mirror on right door
    const wardMirror = new THREE.Mesh(
      new THREE.BoxGeometry(0.015, 1.14, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, metalness: 0.85, roughness: 0.08 })
    );
    wardMirror.position.set(-0.312, 1.14, 0.25);
    wardGroup.add(wardMirror);
    // 2 bottom drawers
    this.addBox(0.025, 0.16, 0.94, -0.295, 0.34, 0, darkWoodMat, wardGroup);
    this.addBox(0.025, 0.16, 0.94, -0.295, 0.16, 0, darkWoodMat, wardGroup);
    // Vertical brass handles on doors + horizontal pulls on drawers
    this.addBox(0.028, 0.2, 0.022, -0.32, 1.06, -0.06, brassKnobMat, wardGroup);
    this.addBox(0.028, 0.2, 0.022, -0.32, 1.06, 0.06, brassKnobMat, wardGroup);
    this.addBox(0.028, 0.022, 0.16, -0.32, 0.34, 0, brassKnobMat, wardGroup);
    this.addBox(0.028, 0.022, 0.16, -0.32, 0.16, 0, brassKnobMat, wardGroup);
    wardGroup.visible = false;
    parent.add(wardGroup);
    furnitureMeshes.lemari = wardGroup;
    slotMeshes.lemari = this.createSlotBox(cx + 1.52, baseY + 0.95, -4.72, 0.6, 1.75, 1.05, idx, 'lemari', 'Pasang Lemari Pakaian', parent);

    // Dynamic in-room furniture colliders (Kasur, Meja+Kursi, Lemari, Kipas, Kloset, Wastafel)
    if (addColliders) {
      const reqBlockB = block === 'B' ? true : undefined;
      this.colliders.push({
        minX: cx - 1.84,
        maxX: cx - 0.1,
        minZ: bedZ - 1.05,
        maxZ: bedZ + 1.05,
        floor,
        furnitureRoomIndex: idx,
        furnitureTypes: ['kasur', 'kasur_mewah'],
        requireBlockB: reqBlockB,
      });
      this.colliders.push({
        minX: cx + 0.98,
        maxX: cx + 1.88,
        minZ: deskZ - 0.64,
        maxZ: deskZ + 0.64,
        floor,
        furnitureRoomIndex: idx,
        furnitureTypes: ['meja', 'meja_bagus'],
        requireBlockB: reqBlockB,
      });
      this.colliders.push({
        minX: cx + 1.18,
        maxX: cx + 1.86,
        minZ: -5.28,
        maxZ: -4.16,
        floor,
        furnitureRoomIndex: idx,
        furnitureTypes: ['lemari'],
        requireBlockB: reqBlockB,
      });
      this.colliders.push({
        minX: cx - 1.72,
        maxX: cx - 1.18,
        minZ: -4.72,
        maxZ: -4.18,
        floor,
        furnitureRoomIndex: idx,
        furnitureTypes: ['kipas'],
        requireBlockB: reqBlockB,
      });
      this.colliders.push({
        minX: klosetX - 0.27,
        maxX: klosetX + 0.27,
        minZ: klosetZ - 0.35,
        maxZ: klosetZ + 0.33,
        floor,
        furnitureRoomIndex: idx,
        furnitureTypes: ['kloset'],
        requireBlockB: reqBlockB,
      });
      this.colliders.push({
        minX: cx - 1.76,
        maxX: cx - 1.18,
        minZ: wastafelZ - 0.38,
        maxZ: wastafelZ + 0.37,
        floor,
        furnitureRoomIndex: idx,
        furnitureTypes: ['wastafel'],
        requireBlockB: reqBlockB,
      });
    }

    // 5. AC 1/2 PK (bodi putih mengkilap, louver swing miring, display suhu LED, & pipa ke dinding)
    const acGroup = new THREE.Group();
    acGroup.position.set(cx - 0.9, baseY + 2.55, divZ + 0.17);
    const acBodyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22, metalness: 0.06 });
    this.addBox(1.16, 0.32, 0.26, 0, 0, 0, acBodyMat, acGroup);
    this.addBox(1.14, 0.04, 0.24, 0, 0.16, -0.01, this.mat(0xe2e8f0, 0.4), acGroup); // top intake grille
    this.addBox(1.02, 0.09, 0.03, 0, -0.11, 0.125, this.mat(0x1e293b, 0.5), acGroup); // vent recess
    const louver = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.035, 0.05), acBodyMat);
    louver.position.set(0, -0.13, 0.145);
    louver.rotation.x = 0.42;
    acGroup.add(louver);
    // Digital temp display + power LED
    this.addBox(0.14, 0.055, 0.01, 0.36, 0.03, 0.132, this.mat(0x0f172a, 0.2), acGroup, false, false);
    const acLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.025, 0.008),
      new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 0.9 })
    );
    acLed.position.set(0.36, 0.03, 0.138);
    acGroup.add(acLed);
    const acModelMount = new THREE.Group();
    acGroup.add(acModelMount);
    this.acModelGroups.push(acModelMount);
    // Insulated copper pipe exiting right side into wall
    const acPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.36, 8), this.mat(0xe2e8f0, 0.7));
    acPipe.rotation.z = Math.PI / 2;
    acPipe.position.set(0.74, -0.04, -0.05);
    acGroup.add(acPipe);
    acGroup.visible = false;
    parent.add(acGroup);
    furnitureMeshes.ac = acGroup;
    slotMeshes.ac = this.createSlotBox(cx - 0.9, baseY + 2.55, divZ + 0.17, 1.15, 0.36, 0.3, idx, 'ac', 'Pasang AC 1/2 PK', parent);

    // 6. Karpet Estetik Tenun (border tenun + rumbai kiri-kanan)
    const rugGroup = new THREE.Group();
    rugGroup.position.set(cx + 0.15, baseY + 0.175, -5.15);
    this.addBox(1.86, 0.026, 1.38, 0, 0, 0, this.mat(0xfef3c7, 0.96), rugGroup);
    this.addBox(1.62, 0.03, 1.14, 0, 0.002, 0, this.mat(0xfbcfe8, 0.96), rugGroup);
    this.addBox(1.36, 0.032, 0.88, 0, 0.003, 0, this.mat(0xfffbeb, 0.96), rugGroup);
    // Tassels along left & right edges
    for (let tz = -0.58; tz <= 0.58; tz += 0.16) {
      this.addBox(0.08, 0.014, 0.035, -0.96, 0, tz, this.mat(0xfde68a, 0.95), rugGroup, false, false);
      this.addBox(0.08, 0.014, 0.035, 0.96, 0, tz, this.mat(0xfde68a, 0.95), rugGroup, false, false);
    }
    rugGroup.visible = false;
    parent.add(rugGroup);
    furnitureMeshes.karpet = rugGroup;
    slotMeshes.karpet = this.createSlotBox(cx + 0.15, baseY + 0.22, -5.15, 1.8, 0.12, 1.5, idx, 'karpet', 'Pasang Karpet Estetik', parent);

    // Cozy Indonesian Room Ambient Details (tikar pandan, sajadah, jam dinding, kalender, gorden biru, & sinar matahari!)
    const tikarTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#e5b96f';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c89648';
      ctx.lineWidth = 2;
      for (let y = 6; y < h; y += 8) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#2d6a4f';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    });
    const tikar = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 1.2),
      new THREE.MeshStandardMaterial({ map: tikarTex, roughness: 0.92 })
    );
    tikar.rotation.x = -Math.PI / 2;
    tikar.position.set(cx - 0.1, baseY + 0.168, -5.05);
    parent.add(tikar);

    const sajadahTex = makeCanvasTexture(96, 160, (ctx, w, h) => {
      ctx.fillStyle = '#14532d';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 5;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.moveTo(w / 2, 26);
      ctx.lineTo(w - 22, 62);
      ctx.lineTo(w - 22, 126);
      ctx.lineTo(22, 126);
      ctx.lineTo(22, 62);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(w / 2 - 14, 72, 28, 34);
    });
    const sajadah = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 1.04),
      new THREE.MeshStandardMaterial({ map: sajadahTex, roughness: 0.9 })
    );
    sajadah.rotation.x = -Math.PI / 2;
    sajadah.position.set(cx + 1.05, baseY + 0.17, -4.65);
    parent.add(sajadah);

    // Wall clock & Indonesian calendar on back wall
    const clockTex = makeCanvasTexture(96, 96, (ctx, w, h) => {
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 39, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w / 2, h / 2);
      ctx.lineTo(w / 2, 24);
      ctx.moveTo(w / 2, h / 2);
      ctx.lineTo(w / 2 + 18, h / 2 + 6);
      ctx.stroke();
    });
    const wallClock = new THREE.Mesh(
      new THREE.CircleGeometry(0.22, 18),
      new THREE.MeshBasicMaterial({ map: clockTex })
    );
    wallClock.position.set(cx + 1.32, baseY + 2.35, divZ + 0.13);
    parent.add(wallClock);

    const calTex = makeCanvasTexture(96, 128, (ctx, w, h) => {
      ctx.fillStyle = '#fefefe';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 0, w, 34);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('2026', w / 2, 24);
      ctx.fillStyle = '#334155';
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 5; c++) {
          ctx.fillRect(10 + c * 16, 46 + r * 18, 10, 10);
        }
      }
    });
    // Compact calendar placed neatly above the desk (well clear of the AC!)
    const wallCal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.32),
      new THREE.MeshBasicMaterial({ map: calTex })
    );
    wallCal.position.set(cx + 1.44, baseY + 1.62, divZ + 0.13);
    parent.add(wallCal);

    // Blue curtains framing the front window + warm golden sunlight shafts on the room floor!
    const curtainMat = this.mat(0x38bdf8, 0.85);
    this.addBox(0.18, 1.02, 0.08, cx - 1.52, baseY + 1.62, -3.65, curtainMat, frontWallGroup, false, false);
    this.addBox(0.18, 1.02, 0.08, cx - 0.58, baseY + 1.62, -3.65, curtainMat, frontWallGroup, false, false);
    const sunShaftMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    for (let si = 0; si < 3; si++) {
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 1.25), sunShaftMat);
      shaft.rotation.x = -Math.PI / 2;
      shaft.rotation.z = -0.35;
      shaft.position.set(cx - 0.85 + si * 0.42, baseY + 0.174, -4.65);
      parent.add(shaft);
    }

    // 7. Tanaman Hias Monstera
    const plantGroup = new THREE.Group();
    plantGroup.position.set(cx + 1.48, baseY + 0.16, -3.98);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.34, 14), this.mat(0xd97706, 0.75));
    pot.position.y = 0.17;
    plantGroup.add(pot);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), this.mat(0x16a34a, 0.65));
      leaf.scale.set(1.2, 0.25, 0.95);
      leaf.position.set(Math.cos(ang) * 0.2, 0.48 + (i % 2) * 0.16, Math.sin(ang) * 0.2);
      leaf.rotation.set(0.35, ang, 0.25);
      plantGroup.add(leaf);
    }
    plantGroup.visible = false;
    parent.add(plantGroup);
    furnitureMeshes.tanaman = plantGroup;
    slotMeshes.tanaman = this.createSlotBox(cx + 1.48, baseY + 0.45, -3.98, 0.55, 0.7, 0.55, idx, 'tanaman', 'Pasang Tanaman Hias', parent);

    // 8. Lukisan & Wall Art
    const posterGroup = new THREE.Group();
    posterGroup.position.set(cx - 1.05, baseY + 1.75, divZ + 0.14);
    this.addBox(0.92, 0.68, 0.05, 0, 0, 0, darkWoodMat, posterGroup);
    const artTex = makeCanvasTexture(200, 140, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#fbcfe8');
      grad.addColorStop(0.5, '#fde68a');
      grad.addColorStop(1, '#bae6fd');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(w * 0.65, h * 0.38, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f766e';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(w * 0.45, h * 0.45);
      ctx.lineTo(w * 0.85, h);
      ctx.fill();
    });
    const artPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.82, 0.58),
      new THREE.MeshBasicMaterial({ map: artTex })
    );
    artPlane.position.z = 0.03;
    posterGroup.add(artPlane);
    posterGroup.visible = false;
    parent.add(posterGroup);
    furnitureMeshes.poster = posterGroup;
    slotMeshes.poster = this.createSlotBox(cx - 1.05, baseY + 1.75, divZ + 0.17, 0.95, 0.7, 0.14, idx, 'poster', 'Pasang Wall Art', parent);

    this.rooms.push({
      roomId: roomNum,
      floor,
      block,
      centerX: cx,
      baseY,
      wallMat,
      currentPaint: 'krem',
      frontWallGroup,
      backWallMesh,
      leftWallMesh,
      rightWallMesh,
      door: { pivot: doorPivot, targetAngle: 0, currentAngle: 0 },
      bathDoor: { pivot: bathDoorPivot, targetAngle: 0, currentAngle: 0 },
      ceilingLight,
      bulbMesh,
      bulbMat,
      bathLight,
      bathBulbMat,
      darknessBox,
      leakPuddle,
      brokenAlertSprite,
      furnitureMeshes,
      slotMeshes,
      fanBlades,
      tenantRig: null,
      tenantBadge: null,
    });
  }

  private createSlotBox(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    roomIndex: number,
    slotType: FurnitureType,
    label: string,
    parent: THREE.Object3D = this.scene
  ): THREE.Mesh {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.38,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.visible = false;
    tagInteractable(mesh, {
      id: `slot_${roomIndex}_${slotType}`,
      kind: 'furniture_slot',
      roomIndex,
      slotType,
      label,
    });
    parent.add(mesh);
    this.interactables.push(mesh);
    return mesh;
  }

  private buildYardAndProps() {
    if (!this.exteriorFenceMat) {
      this.exteriorFenceMat = this.mat(0xf0dfd0, 0.84);
    }
    const wallFenceMat = this.exteriorFenceMat;
    const brickMat = this.mat(0xb85226, 0.8);

    // Warm cream concrete perimeter walls (right wall opens automatically when Blok B is bought!)
    this.addBox(0.3, 1.25, 13.8, -8.0, 0.62, -0.8, wallFenceMat);
    this.colliders.push({ minX: -8.3, maxX: -7.7, minZ: -8.0, maxZ: 6.2 });
    this.rightFenceMesh = this.addBox(0.3, 1.25, 13.8, 8.0, 0.62, -0.8, wallFenceMat);
    this.colliders.push({ minX: 7.7, maxX: 8.3, minZ: -8.0, maxZ: 6.2, requireNoBlockB: true });
    this.addBox(6.4, 1.15, 0.3, -4.8, 0.58, 5.9, wallFenceMat);
    this.colliders.push({ minX: -8.2, maxX: -1.6, minZ: 5.65, maxZ: 6.15 });
    this.addBox(6.4, 1.15, 0.3, 4.8, 0.58, 5.9, wallFenceMat);
    this.colliders.push({ minX: 1.6, maxX: 8.2, minZ: 5.65, maxZ: 6.15 });

    // Gate pillars
    this.addBox(0.48, 2.35, 0.48, -1.65, 1.18, 5.9, brickMat);
    this.addBox(0.48, 2.35, 0.48, 1.65, 1.18, 5.9, brickMat);

    // Signboard (dynamically updates when player renames the kos!)
    const signTex = this.makeGateSignTexture(this.currentKosName);
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.92, 0.14),
      [
        this.mat(0x991b1b),
        this.mat(0x991b1b),
        this.mat(0x991b1b),
        this.mat(0x991b1b),
        new THREE.MeshBasicMaterial({ map: signTex }),
        new THREE.MeshBasicMaterial({ map: signTex }),
      ]
    );
    signBoard.position.set(0, 2.68, 5.9);
    signBoard.castShadow = true;
    this.gateSignMesh = signBoard;
    this.scene.add(signBoard);

    // Classic wrought-iron & slatted teak park bench facing the koi pond & building!
    const bench = new THREE.Group();
    bench.position.set(-4.3, 0, 4.15);
    bench.rotation.y = Math.PI;
    const bWood = this.mat(0xffffff, 0.62, makeWoodTexture('#9a5b2c', '#6e3d19'));
    const bIron = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.34, metalness: 0.8 });
    const bBrass = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.85 });

    // 4 individual teak seat slats with realistic spacing
    for (const sz of [-0.18, -0.06, 0.06, 0.18]) {
      this.addBox(1.86, 0.045, 0.095, 0, 0.45, sz, bWood, bench);
    }
    // 3 slightly reclined teak backrest slats
    for (let bi = 0; bi < 3; bi++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.095, 0.04), bWood);
      slat.position.set(0, 0.62 + bi * 0.125, -0.24 - bi * 0.025);
      slat.rotation.x = -0.18;
      slat.castShadow = true;
      slat.receiveShadow = true;
      bench.add(slat);
    }
    // 2 sculpted cast-iron leg frames + curved armrests + center support strap + brass bolts
    for (const lx of [-0.76, 0.76]) {
      // Front & rear legs
      this.addBox(0.055, 0.44, 0.055, lx, 0.22, 0.2, bIron, bench);
      this.addBox(0.055, 0.44, 0.055, lx, 0.22, -0.2, bIron, bench);
      // Lower horizontal & diagonal brace
      this.addBox(0.045, 0.04, 0.44, lx, 0.16, 0, bIron, bench, false, false);
      this.addBox(0.05, 0.045, 0.48, lx, 0.42, 0, bIron, bench, false, false);
      // Angled backrest upright iron bar
      const backBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.54, 0.045), bIron);
      backBar.position.set(lx, 0.7, -0.25);
      backBar.rotation.x = -0.18;
      backBar.castShadow = true;
      bench.add(backBar);
      // Raised cast-iron armrest + vertical front support
      this.addBox(0.05, 0.2, 0.045, lx, 0.53, 0.18, bIron, bench, false, false);
      this.addBox(0.06, 0.04, 0.44, lx, 0.63, -0.02, bIron, bench);
      // Brass carriage bolt heads on seat
      this.addBox(0.024, 0.012, 0.024, lx, 0.476, 0.18, bBrass, bench, false, false);
      this.addBox(0.024, 0.012, 0.024, lx, 0.476, -0.18, bBrass, bench, false, false);
    }
    // Center iron reinforcement strap under seat
    this.addBox(0.04, 0.035, 0.44, 0, 0.415, 0, bIron, bench, false, false);
    this.addBox(1.52, 0.035, 0.035, 0, 0.22, -0.18, bIron, bench, false, false);
    tagInteractable(bench, {
      id: 'garden_bench',
      kind: 'garden_bench',
      label: 'Duduk Santai di Kursi Taman',
    });
    this.oldGardenBench = bench;
    this.scene.add(bench);
    this.interactables.push(bench);
    this.colliders.push({ minX: -5.25, maxX: -3.35, minZ: 3.8, maxZ: 4.5, requireNoKolamMewah: true });

    // Ornamental plants are now purchased & placed freely by the player from Toko Online (customPlantsGroup)
    this.scene.add(this.customPlantsGroup);
    this.buildEarlyGamePolish();
  }

  private buildEarlyGamePolish() {
    // 1) Bobbing 3D Quest Waypoint Arrow (super lightweight 2-mesh golden arrow)
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xea580c,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 6), arrowMat);
    cone.rotation.x = Math.PI;
    cone.position.y = -0.1;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 6), arrowMat);
    stem.position.y = 0.14;
    this.questMarker.add(cone, stem);
    this.questMarker.visible = false;
    this.scene.add(this.questMarker);

    // 2) Interactive "Pasang Spanduk TERIMA KOS" on front-left fence (clear of gate & doors/windows)
    const bannerCanvas = document.createElement('canvas');
    bannerCanvas.width = 512;
    bannerCanvas.height = 192;
    const bctx = bannerCanvas.getContext('2d')!;
    bctx.fillStyle = '#dc2626';
    bctx.fillRect(0, 0, 512, 192);
    bctx.strokeStyle = '#facc15';
    bctx.lineWidth = 10;
    bctx.strokeRect(8, 8, 496, 176);
    bctx.fillStyle = '#fef08a';
    bctx.font = 'bold 54px system-ui, sans-serif';
    bctx.textAlign = 'center';
    bctx.fillText('TERIMA KOS', 256, 86);
    bctx.fillStyle = '#ffffff';
    bctx.font = 'bold 26px system-ui, sans-serif';
    bctx.fillText('KAMAR BERSIH • WIFI • STRATEGIS', 256, 140);
    const bannerTex = new THREE.CanvasTexture(bannerCanvas);
    bannerTex.colorSpace = THREE.SRGBColorSpace;

    const bannerMount = new THREE.Group();
    // Mounted cleanly above the front fence & luxury cap (fence top is y=1.32, z=5.9) so it is NEVER occluded by walls!
    bannerMount.position.set(-3.6, 1.74, 5.92);
    const poleMat = this.mat(0x334155, 0.45);
    const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), poleMat);
    poleL.position.set(-0.92, -0.36, 0);
    const poleR = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), poleMat);
    poleR.position.set(0.92, -0.36, 0);
    const installedGroup = new THREE.Group();
    const installedMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 0.8),
      new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.55, side: THREE.DoubleSide })
    );
    installedGroup.add(installedMesh, poleL, poleR);
    installedGroup.visible = false;
    this.gateBannerMesh = installedGroup;
    bannerMount.add(installedGroup);

    const placeholderMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.62, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xd97706,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.42,
      })
    );
    this.gateBannerPlaceholder = placeholderMesh;
    bannerMount.add(placeholderMesh);

    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.0, 0.55),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    bannerMount.add(hitBox);
    tagInteractable(bannerMount, {
      id: 'banner_kos',
      kind: 'banner_kos',
      label: 'Pasang Spanduk "TERIMA KOS"',
    });
    this.interactables.push(hitBox);
    this.scene.add(bannerMount);

    // 3) Subtle "Kos Kumuh Awal" moss/peeling patches strictly on solid dividing wall pillars (ZERO door/window overlap!)
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x4d5d42,
      roughness: 0.95,
      transparent: true,
      opacity: 0.48,
    });
    const stainMat = new THREE.MeshStandardMaterial({
      color: 0x78716c,
      roughness: 0.98,
      transparent: true,
      opacity: 0.42,
    });
    for (const px of [-7.28, -2.5, 2.5, 7.28]) {
      const moss = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.52), mossMat);
      moss.position.set(px, 0.42, -3.41);
      this.kumuhDecalGroup.add(moss);
      const stain = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.44), stainMat);
      stain.position.set(px, 2.55, -3.41);
      this.kumuhDecalGroup.add(stain);
    }
    this.scene.add(this.kumuhDecalGroup);
  }

  private buildClouds() {
    // Place clouds high & far in the background sky using a single InstancedMesh (32 spheres -> 1 draw call!)
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfffaf3,
      roughness: 1,
      metalness: 0,
      flatShading: false,
    });
    const puffs: [number, number, number, number][] = [
      [0, 0, 0, 1.25],
      [-1.0, -0.15, 0.1, 0.95],
      [1.05, -0.1, -0.1, 0.98],
      [0.35, 0.45, 0.15, 0.85],
    ];
    const cloudCount = 8;
    const totalInstances = cloudCount * puffs.length;
    const sphereGeo = new THREE.SphereGeometry(1, 12, 10);
    const inst = new THREE.InstancedMesh(sphereGeo, cloudMat, totalInstances);
    inst.frustumCulled = false;
    this.cloudData = [];
    for (let i = 0; i < cloudCount; i++) {
      this.cloudData.push({
        x: -48 + i * 15,
        y: 34 + (i % 3) * 3.8,
        z: -50 - (i % 3) * 14,
        scale: 2.15,
        puffs,
      });
    }
    this.cloudInstanced = inst;
    this.updateCloudMatrices();
    this.scene.add(inst);

    // Iconic Indonesian roadside PLN concrete utility poles & sagging power lines (Warung Life Simulator vibe!)
    const poleMat = this.mat(0x9ca3af, 0.88);
    const armMat = this.mat(0x475569, 0.6);
    const wireMat = new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.72 });
    const poleXs = [-24, -8.5, 9.2, 26];
    const poleZ = 7.55;
    for (const px of poleXs) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 7.6, 10), poleMat);
      pole.position.set(px, 3.8, poleZ);
      pole.castShadow = true;
      this.scene.add(pole);
      // Crossbar + ceramic insulators
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.08), armMat);
      arm.position.set(px, 7.15, poleZ);
      this.scene.add(arm);
      for (const ix of [-0.45, 0, 0.45]) {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 8), this.mat(0xe2e8f0, 0.35));
        ins.position.set(px + ix, 7.24, poleZ);
        this.scene.add(ins);
      }
    }
    for (let i = 0; i < poleXs.length - 1; i++) {
      const x1 = poleXs[i];
      const x2 = poleXs[i + 1];
      for (const dz of [-0.18, 0.18]) {
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(x1, 7.22, poleZ + dz),
          new THREE.Vector3((x1 + x2) / 2, 6.45, poleZ + dz),
          new THREE.Vector3(x2, 7.22, poleZ + dz)
        );
        const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(14));
        this.scene.add(new THREE.Line(geo, wireMat));
      }
    }
  }

  private isFemaleName(name: string, hasHijab: boolean): boolean {
    return isFemaleTenantName(name, hasHijab);
  }

  private syncCustomPlants(list: { id: string; kind: 'bonsai' | 'maple'; x: number; z: number }[]) {
    const validIds = new Set(list.map((p) => p.id));
    for (const [id, grp] of this.customPlantMeshes.entries()) {
      if (!validIds.has(id)) {
        this.removeInteractable(grp);
        this.customPlantsGroup.remove(grp);
        this.customPlantMeshes.delete(id);
      }
    }
    for (const p of list) {
      let grp = this.customPlantMeshes.get(p.id);
      if (!grp) {
        grp = new THREE.Group();
        grp.userData.plantKind = p.kind;
        grp.userData.plantId = p.id;
        grp.position.set(p.x, 0, p.z);
        this.customPlantsGroup.add(grp);
        this.customPlantMeshes.set(p.id, grp);
        this.populateCustomPlantMesh(grp);
        const plantLabel = p.kind === 'maple' ? 'Japanese Maple' : 'Pohon Bonsai';
        tagInteractable(grp, {
          id: `plant_${p.id}`,
          kind: 'placed_plant',
          label: `Angkat / Pindahkan ${plantLabel}`,
        });
        this.interactables.push(grp);
      } else {
        grp.position.set(p.x, 0, p.z);
      }
    }
  }

  private refreshCustomPlantModels() {
    for (const grp of this.customPlantMeshes.values()) {
      this.populateCustomPlantMesh(grp);
      if (grp.userData.interactable) {
        tagInteractable(grp, grp.userData.interactable);
      }
    }
  }

  private populateCustomPlantMesh(grp: THREE.Group) {
    const kind = grp.userData.plantKind as 'bonsai' | 'maple';
    const tpl = kind === 'maple' ? this.mapleTemplate : this.bonsaiTemplate;
    if (!tpl) return;
    grp.clear();
    const clone = tpl.clone(true);
    clone.scale.setScalar(kind === 'maple' ? 0.85 : 1.0);
    clone.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = !this.isMobileGpu;
        c.receiveShadow = true;
      }
    });
    grp.add(clone);
  }

  public syncState(state: GameState) {
    // Only rebuild architectural occlusion cache when actual building layout changes (avoids full-scene traversal freeze on trash clean!)
    const yd = state.yardDecor || {};
    const ydKey = Object.keys(yd).filter((k) => Boolean((yd as Record<string, boolean>)[k])).sort().join(',');
    const layoutKey = `${state.upgrades.lantai_2 ? 1 : 0}|${state.upgrades.lahan_baru ? 1 : 0}|${state.upgrades.blok_b_lantai_2 ? 1 : 0}|${state.upgrades.taman_mewah ? 1 : 0}|${state.upgrades.kolam_mewah ? 1 : 0}|${state.upgrades.fasad_mewah ? 1 : 0}|${state.sideBusiness || ''}|${ydKey}`;
    if (layoutKey !== this.lastOcclusionLayoutKey) {
      this.lastOcclusionLayoutKey = layoutKey;
      this.occlusionCacheDirty = true;
      this.shadowDirty = true;
    }
    // Sync luxury & property expansion upgrades
    const hasKolamMewah = Boolean(state.upgrades.kolam_mewah) && Boolean(state.upgrades.lahan_baru);
    this.tamanMewahGroup.visible = Boolean(state.upgrades.taman_mewah) && !hasKolamMewah;
    this.kolamMewahGroup.visible = hasKolamMewah;
    if (this.oldGardenBench) this.oldGardenBench.visible = !hasKolamMewah;
    const hasEmptyRoomForBanner = state.rooms.some((r) => !r.tenant);
    const bannerUnlocked = state.tenantsServed > 0 || state.rooms.some((r) => r.tenant !== null);
    if (this.gateBannerMesh) this.gateBannerMesh.visible = Boolean(state.bannerInstalled) && hasEmptyRoomForBanner;
    if (this.gateBannerPlaceholder) this.gateBannerPlaceholder.visible = bannerUnlocked && !state.bannerInstalled && hasEmptyRoomForBanner;
    this.kumuhDecalGroup.visible =
      !state.upgrades.fasad_mewah && (!state.exteriorPaint || state.exteriorPaint === 'default');
    this.syncCustomPlants(state.customPlants ?? []);
    this.rakSepatuGroup.visible = Boolean(state.upgrades.rak_sepatu);
    this.dispenserGroup.visible = Boolean(state.upgrades.dispenser_bersama);
    // Jemuran deferred to a future update per user request
    this.jemuranGroup.visible = false;
    const hasLuxFacade = Boolean(state.upgrades.fasad_mewah);
    this.fasadMewahGroup.visible = hasLuxFacade;
    this.starterKumuhGroup.visible = !hasLuxFacade;
    this.starterRoofPatchGroup.visible = !hasLuxFacade;
    const extPaint =
      state.exteriorPaint && state.exteriorPaint !== 'default'
        ? EXTERIOR_PAINT_CATALOG.find((p) => p.id === state.exteriorPaint)
        : null;
    const activeTheme =
      state.kosTheme && state.kosTheme !== 'klasik'
        ? KOS_THEME_CATALOG.find((t) => t.id === state.kosTheme)
        : null;
    if (this.starterWallMat) {
      this.starterWallMat.color.setHex(
        activeTheme ? activeTheme.wallHex : extPaint ? extPaint.hex : hasLuxFacade ? 0xffffff : 0xb5ab9a
      );
    }
    if (this.exteriorFenceMat) {
      this.exteriorFenceMat.color.setHex(
        activeTheme ? activeTheme.wallHex : extPaint ? extPaint.hex : hasLuxFacade ? 0xf8fafc : 0xf0dfd0
      );
    }
    if (this.starterVerandaMat) {
      this.starterVerandaMat.color.setHex(activeTheme ? activeTheme.trimHex : hasLuxFacade ? 0xffffff : 0x9ca3af);
    }
    if (this.starterRoofMat) {
      this.starterRoofMat.color.setHex(activeTheme ? activeTheme.roofHex : hasLuxFacade ? 0xffffff : 0x856a5a);
    }
    if (this.starterRibMat) {
      this.starterRibMat.color.setHex(activeTheme ? activeTheme.trimHex : hasLuxFacade ? 0xd45a2c : 0x6b4c38);
    }

    // 3D Hiasan Halaman Late-Game (Kanopi Parkiran Motor & Gazebo Taman)
    this.syncYardDecor3D(state);
    // 3D Emosi Bubble Drama Sosial Antar Anak Kos
    this.syncDramaBadge3D(state);
    const hasFloor2 = Boolean(state.upgrades.lantai_2);
    this.secondFloorGroup.visible = hasFloor2;
    this.roofGroup.position.y = hasFloor2 ? 3.18 : 0;
    this.ceilingMesh.position.y = hasFloor2 ? 6.4 : 3.22;

    const hasBlockB = Boolean(state.upgrades.lahan_baru);
    const hasBlockBFloor2 = hasBlockB && Boolean(state.upgrades.blok_b_lantai_2);
    this.adjacentLotSign.visible = !hasBlockB;
    this.blockBGroup.visible = hasBlockB;
    this.blockBSecondFloorGroup.visible = hasBlockBFloor2;
    this.elevatorGroup.visible = hasBlockB && Boolean(state.upgrades.lantai_2);
    this.blockBRoof.position.y = hasBlockBFloor2 ? 3.18 : 0;
    if (this.rightFenceMesh) {
      this.rightFenceMesh.visible = !hasBlockB;
    }

    // Update custom Kos Name on gate & residence signboards
    const nextKosName = (state.kosName || 'Kos Berkah').trim() || 'Kos Berkah';
    if (nextKosName !== this.currentKosName) {
      this.setKosName(nextKosName);
    }

    // Rebuild side business kiosk on Blok B when sideBusiness type or luxury upgrade changes
    const sbType = state.sideBusiness || 'none';
    const laundryLux = Boolean(state.upgrades.laundry_mewah);
    const sbKey = sbType === 'laundry' && laundryLux ? 'laundry_lux' : sbType;
    if (sbKey !== this.currentSideBusiness) {
      this.rebuildSideBusinessVisual(sbType, laundryLux);
    }
    this.syncLaundryVisuals(state);
    this.syncWarungTendaVisual(state);
    this.syncWarungVisuals(state);

    // Sync 3D Kucing Peliharaan
    if (state.hasPetCat && !this.petCatGroup) {
      const catName = state.petCatName || 'Kucing';
      const cat = this.buildPetCat3D(catName);
      cat.position.set(-1.6, 0.02, 2.2);
      tagInteractable(cat, {
        id: 'pet_cat_oyen',
        kind: 'pet_cat',
        label: `Elus ${catName} (Kucing Kos)`,
      });
      this.interactables.push(cat);
      this.scene.add(cat);
      this.petCatGroup = cat;
    } else if (!state.hasPetCat && this.petCatGroup) {
      this.removeInteractable(this.petCatGroup);
      removeAndDispose(this.scene, this.petCatGroup);
      this.petCatGroup = null;
      this.petCatTail = null;
      this.petCatLegs = [];
    }

    // Sync 3D Anjing Pug Peliharaan
    if (state.hasPetDog && !this.petDogGroup) {
      const dogName = state.petDogName || 'Pug';
      const dog = this.buildPetDog3D(dogName);
      dog.position.set(1.4, 0.02, 2.4);
      tagInteractable(dog, {
        id: 'pet_dog_pug',
        kind: 'pet_dog',
        label: `Elus ${dogName} (Anjing Pug)`,
      });
      this.interactables.push(dog);
      this.scene.add(dog);
      this.petDogGroup = dog;
    } else if (!state.hasPetDog && this.petDogGroup) {
      this.removeInteractable(this.petDogGroup);
      removeAndDispose(this.scene, this.petDogGroup);
      this.petDogGroup = null;
    }

    // Sync 3D Kang Ujang (Staf Penjaga & Kebersihan Kos)
    if (state.staffHired && !this.staffRig && !this.staffSpawning) {
      this.staffSpawning = true;
      quaterniusChars
        .createAsync({
          gender: 'male',
          outfitStyle: 'polo',
          accessory: 'cap',
          skinColor: 0xd69e72,
          hairColor: 0x1c1917,
          shirtColor: 0x15803d,
          pantsColor: 0x1e293b,
          bodyBuild: 58,
          heightRatio: 50,
          customGlbUrl: './models/smooth/montir-staff.glb',
          customGlbHeight: 1.7,
        })
        .then((rig) => {
          this.staffSpawning = false;
          if (!state.staffHired) return;
          rig.group.position.set(-3.2, 0.02, 2.1);
          rig.setWalking(true);
          const badge = makeBadgeSprite('STAF', '#16a34a');
          badge.position.set(0, 2.34, 0);
          rig.group.add(badge);
          tagInteractable(rig.group, {
            id: 'staff_kang_ujang',
            kind: 'staff_npc',
            label: 'Ngobrol dengan Kang Ujang (Penjaga Kos)',
          });
          this.interactables.push(rig.group);
          this.scene.add(rig.group);
          this.staffRig = rig;
        })
        .catch(() => {
          this.staffSpawning = false;
        });
    } else if (!state.staffHired && this.staffRig) {
      this.removeInteractable(this.staffRig.group);
      this.scene.remove(this.staffRig.group);
      this.staffRig = null;
    }

    // Sync 3D Rival Juragan Somad (Kos Melati) visiting outside the gate on 3 key story beats!
    const claimedCnt = state.story?.claimedChapters?.length ?? 0;
    const somadStage = state.story?.rivalSomadStage ?? 0;
    const somadShouldVisit =
      (somadStage === 0 && claimedCnt >= 2) ||
      (somadStage === 1 && (claimedCnt >= 5 || Boolean(state.upgrades.lahan_baru))) ||
      (somadStage === 2 && claimedCnt >= 6 && state.rating >= 4.25);
    if (somadShouldVisit && !this.rivalSomadRig && !this.rivalSomadSpawning) {
      this.rivalSomadSpawning = true;
      quaterniusChars
        .createAsync({
          gender: 'male',
          outfitStyle: 'batik',
          accessory: 'glasses',
          skinColor: 0xd69e72,
          hairColor: 0x1c1917,
          shirtColor: 0x7f1d1d,
          pantsColor: 0x0f172a,
          bodyBuild: 60,
          heightRatio: 54,
          customGlbUrl: './models/smooth/karyawan.glb',
          customGlbHeight: 1.74,
        })
        .then((rig) => {
          this.rivalSomadSpawning = false;
          rig.group.position.set(-1.15, 0.02, 6.45);
          rig.group.rotation.y = Math.PI;
          rig.setWalking(false);
          const badge = makeBadgeSprite('RIVAL!', '#dc2626');
          badge.position.set(0, 2.38, 0);
          rig.group.add(badge);
          tagInteractable(rig.group, {
            id: 'rival_somad',
            kind: 'rival_somad',
            label: 'Temui Juragan Somad (Rival Kos Melati)',
          });
          this.interactables.push(rig.group);
          this.scene.add(rig.group);
          this.rivalSomadRig = rig;
          this.onRivalArrived?.(somadStage);
        })
        .catch(() => {
          this.rivalSomadSpawning = false;
        });
    } else if (!somadShouldVisit && this.rivalSomadRig) {
      this.removeInteractable(this.rivalSomadRig.group);
      this.scene.remove(this.rivalSomadRig.group);
      this.rivalSomadRig = null;
    }

    // Sync 3D Mbak Rini (Staf Penjaga Laundry) behind the Laundry counter in Blok B
    const showLaundryStaff = Boolean(state.laundryStaffHired && state.sideBusiness === 'laundry');
    if (showLaundryStaff && !this.laundryStaffRig && !this.laundryStaffSpawning) {
      this.laundryStaffSpawning = true;
      quaterniusChars
        .createAsync({
          gender: 'female',
          outfitStyle: 'polo',
          accessory: 'none',
          skinColor: 0xe6b89c,
          hairColor: 0x1c1917,
          shirtColor: 0x0284c7,
          pantsColor: 0x1e293b,
          bodyBuild: 46,
          heightRatio: 48,
          customGlbUrl: './models/smooth/laundry-staff.glb',
          customGlbHeight: 1.62,
        })
        .then((rig) => {
          this.laundryStaffSpawning = false;
          if (!state.laundryStaffHired || state.sideBusiness !== 'laundry') return;
          rig.group.position.set(18.65, 0.02, 2.55);
          rig.group.rotation.y = -Math.PI / 2;
          rig.setWalking(false);
          // Attach carried dirty & clean 3D laundry baskets in Mbak Rini's hands!
          const bDirty = this.createLaundryBasketMesh(false, 4);
          bDirty.position.set(0, 0.92, 0.36);
          bDirty.visible = false;
          rig.group.add(bDirty);
          this.laundryStaffBasketDirty = bDirty;
          const bClean = this.createLaundryBasketMesh(true, 4);
          bClean.position.set(0, 0.92, 0.36);
          bClean.visible = false;
          rig.group.add(bClean);
          this.laundryStaffBasketClean = bClean;
          const badge = makeBadgeSprite('STAF LAUNDRY', '#0284c7');
          badge.position.set(0, 2.34, 0);
          rig.group.add(badge);
          tagInteractable(rig.group, {
            id: 'staff_laundry_rini',
            kind: 'staff_npc',
            label: 'Sapa Mbak Rini (Staf Penjaga Laundry)',
          });
          this.interactables.push(rig.group);
          this.scene.add(rig.group);
          this.laundryStaffRig = rig;
        })
        .catch(() => {
          this.laundryStaffSpawning = false;
        });
    } else if (!showLaundryStaff && this.laundryStaffRig) {
      this.removeInteractable(this.laundryStaffRig.group);
      this.scene.remove(this.laundryStaffRig.group);
      this.laundryStaffRig = null;
      this.laundryStaffBasketDirty = null;
      this.laundryStaffBasketClean = null;
    }

    const allTypes: FurnitureType[] = [
      'kasur',
      'kasur_mewah',
      'kipas',
      'meja',
      'meja_bagus',
      'lemari',
      'ac',
      'karpet',
      'tanaman',
      'poster',
      'kloset',
      'shower',
      'wastafel',
    ];

    state.rooms.forEach((rState, idx) => {
      const rv = this.rooms.find((r) => r.roomId === rState.id) ?? this.rooms[idx];
      if (!rv) return;

      // Sync wall paint color & dark state immediately!
      const paintId = rState.wallPaint ?? 'krem';
      const roomLampOn = rState.lampOn !== false;
      const bathLampOn = rState.bathLampOn !== false;
      const darkState: 'normal' | 'off' | 'broken' = rState.lampBroken
        ? 'broken'
        : !roomLampOn
          ? 'off'
          : 'normal';
      if (rv.currentPaint !== paintId || rv.lastDarkState !== darkState) {
        rv.currentPaint = paintId;
        rv.lastDarkState = darkState;
        const paintInfo = getWallPaint(paintId);
        rv.wallMat.color.setHex(paintInfo.hex);
        if (darkState === 'broken') {
          rv.wallMat.color.multiplyScalar(0.16);
        } else if (darkState === 'off') {
          rv.wallMat.color.multiplyScalar(0.45);
        }
      }

      rv.door.targetAngle = rState.doorOpen ? -Math.PI * 0.52 : 0;
      rv.bathDoor.targetAngle = rState.bathDoorOpen ? -Math.PI * 0.52 : 0;

      if (rState.lampBroken) {
        rv.bulbMat.emissive.setHex(0x450a0a);
        rv.bulbMat.emissiveIntensity = 0.22;
        rv.ceilingLight.intensity = 0;
        rv.darknessBox.visible = true;
        (rv.darknessBox.material as THREE.MeshBasicMaterial).opacity = 0.76;
      } else if (!roomLampOn) {
        rv.bulbMat.emissive.setHex(0x334155);
        rv.bulbMat.emissiveIntensity = 0.05;
        rv.ceilingLight.intensity = 0.02;
        rv.darknessBox.visible = true;
        (rv.darknessBox.material as THREE.MeshBasicMaterial).opacity = 0.42;
      } else {
        rv.bulbMat.emissive.setHex(0xfde047);
        rv.bulbMat.emissiveIntensity = 0.65;
        rv.ceilingLight.intensity = state.timeOfDay >= 17 || state.timeOfDay < 6.5 ? 1.35 : 0.65;
        rv.darknessBox.visible = false;
      }
      if (!bathLampOn) {
        rv.bathBulbMat.emissive.setHex(0x334155);
        rv.bathBulbMat.emissiveIntensity = 0.05;
        rv.bathLight.intensity = 0.02;
      } else {
        rv.bathBulbMat.emissive.setHex(0xfef9c3);
        rv.bathBulbMat.emissiveIntensity = 0.7;
        rv.bathLight.intensity = state.timeOfDay >= 17 || state.timeOfDay < 6.5 ? 1.05 : 0.48;
      }

      for (const ft of allTypes) {
        const installed = Boolean(rState.furniture[ft]);
        // If upgraded bed/desk is installed, hide basic counterpart so they don't overlap!
        const hiddenByUpgrade =
          (ft === 'kasur' && Boolean(rState.furniture.kasur_mewah)) ||
          (ft === 'meja' && Boolean(rState.furniture.meja_bagus));
        const shouldShow = installed && !hiddenByUpgrade;
        rv.furnitureMeshes[ft].userData.installed = shouldShow;
        rv.furnitureMeshes[ft].visible = shouldShow && !rv.interiorCulled;
        rv.slotMeshes[ft].visible = !installed && (state.inventory[ft] ?? 0) > 0;
      }

      // 3D visual feedback for broken furniture (<30% condition) & active leak/repair complaints
      const hasBrokenItem = Object.entries(rState.furnitureCondition || {}).some(
        ([k, v]) => Boolean(rState.furniture[k as FurnitureType]) && typeof v === 'number' && v < 30
      );
      const hasRepairComplaint = Boolean(
        rState.tenant?.complaint && !rState.tenant.complaint.resolved && (rState.tenant.complaint.repairCost ?? 0) > 0
      );
      rv.leakPuddle.visible = hasRepairComplaint;
      rv.brokenAlertSprite.visible = hasBrokenItem || hasRepairComplaint;

      const wantedId = rState.tenant ? rState.tenant.id : null;
      if (this.tenantIds[idx] !== wantedId) {
        if (rv.tenantRig) {
          this.removeInteractable(rv.tenantRig.group);
          rv.tenantRig.group.parent?.remove(rv.tenantRig.group);
          rv.tenantRig = null;
          rv.tenantBadge = null;
        }
        this.tenantIds[idx] = wantedId;
        if (!rState.tenant) {
          this.tenantGlbByRoom[idx] = null;
        }
        if (rState.tenant) {
          const t = rState.tenant;
          const female = this.isFemaleName(t.name, t.hasHijab);
          const outfitStyle =
            t.archetype === 'karyawan' || t.archetype === 'wfh'
              ? 'batik'
              : t.archetype === 'gamer' || t.archetype === 'desainer'
              ? 'hoodie'
              : t.archetype === 'kreator'
              ? 'shirt'
              : 'polo';
          const bodyBuild = 20 + ((t.name.length * 17) % 68);
          const heightRatio = 30 + ((t.name.charCodeAt(0) * 13) % 55);
          const customGlb = pickUniqueTenantGlbForRoom(state.rooms, idx);
          this.tenantGlbByRoom[idx] = customGlb;
          quaterniusChars
            .createAsync({
              gender: female ? 'female' : 'male',
              outfitStyle,
              bodyBuild,
              heightRatio,
              accessory: t.hasCap ? 'cap' : t.archetype === 'karyawan' || t.archetype === 'wfh' ? 'glasses' : 'none',
              skinColor: t.skinColor,
              hairColor: t.hairColor,
              shirtColor: t.shirtColor,
              pantsColor: t.pantsColor,
              customGlbUrl: customGlb.url,
              customGlbHeight: customGlb.height,
            })
            .then((rig) => {
              if (this.tenantIds[idx] !== wantedId) return;
              rig.group.position.set(rv.centerX - 0.15, rv.baseY + 0.16, -5.05);
              tagInteractable(rig.group, {
                id: `tenant_${idx}`,
                kind: 'tenant',
                roomIndex: idx,
                label: `Ngobrol / Tagih Sewa: ${t.name}`,
              });
              const parentObj =
                rState.floor === 2
                  ? this.secondFloorGroup
                  : rState.block === 'B'
                  ? this.blockBGroup
                  : this.scene;
              parentObj.add(rig.group);
              this.interactables.push(rig.group);
              rv.tenantRig = rig;
            })
            .catch((err) => logAssetError('Gagal memuat anak kos:', err));
        }
      }

      if (rv.tenantRig && rState.tenant) {
        const act = rState.tenant.activity || 'in_room';
        if (rv.tenantBadge) {
          rv.tenantRig.group.remove(rv.tenantBadge);
          rv.tenantBadge = null;
        }

        // Dynamic tenant activity placement (in_room, sleeping, out, garden_bench, shopping_kios, chatting_yard, strolling_yard, waiting_ojol)
        let walkingBackToRoom = false;
        if (act !== 'chatting_yard' && act !== 'garden_bench' && act !== 'strolling_yard' && act !== 'shopping_kios') {
          if (
            (act === 'sleeping' || act === 'in_room') &&
            rv.tenantRoam &&
            (rv.tenantRoam.returningForActivity || rv.tenantRig.group.position.z > -3.5)
          ) {
            walkingBackToRoom = true;
            if (rv.tenantRoam.returningForActivity !== act) {
              rv.tenantRoam.returningForActivity = act;
              rv.tenantRoam.mode = 'walking_to_room';
              const curPos = rv.tenantRig.group.position;
              const wps: { x: number; y: number; z: number }[] = [];
              if (curPos.z > 5.9) {
                wps.push({ x: 0.0, y: 0.0, z: 6.85 });
                wps.push({ x: 0.0, y: 0.0, z: 4.35 });
              }
              const startX = wps.length > 0 ? wps[wps.length - 1].x : curPos.x;
              const startZ = wps.length > 0 ? wps[wps.length - 1].z : curPos.z;
              if (rv.floor === 2) {
                // If already upstairs on Floor 2 balcony/stairs, walk directly along balcony into room — NEVER fly down to ground!
                if (curPos.y > 1.8) {
                  if (rv.block === 'B' && curPos.x < 7.25) wps.push({ x: 7.25, y: FLOOR2_Y, z: -2.22 });
                  wps.push({ x: rv.centerX, y: FLOOR2_Y, z: -2.22 });
                  wps.push({ x: rv.centerX, y: FLOOR2_Y, z: -5.1 });
                } else {
                  this.pushKolamSafeWaypoints(wps, startX, startZ, -6.82, 2.05);
                  wps.push({ x: -6.82, y: 0.0, z: 2.05 });
                  wps.push({ x: -6.82, y: 0.24, z: 1.5 });
                  wps.push({ x: -6.82, y: 3.24, z: -1.3 });
                  wps.push({ x: -6.82, y: FLOOR2_Y, z: -2.22 });
                  if (rv.block === 'B') wps.push({ x: 7.25, y: FLOOR2_Y, z: -2.22 });
                  wps.push({ x: rv.centerX, y: FLOOR2_Y, z: -2.22 });
                  wps.push({ x: rv.centerX, y: FLOOR2_Y, z: -5.1 });
                }
              } else {
                const entryX = rv.block === 'B' ? 11.8 : rv.centerX;
                const entryZ = rv.block === 'B' ? -0.35 : -1.95;
                this.pushKolamSafeWaypoints(wps, startX, startZ, entryX, entryZ);
                if (rv.block === 'B') wps.push({ x: 11.8, y: 0.0, z: -0.35 });
                wps.push({ x: rv.centerX, y: 0.08, z: -1.95 });
                wps.push({ x: rv.centerX, y: 0.14, z: -5.1 });
              }
              rv.tenantRoam.waypoints = wps;
              rv.tenantRoam.wpIdx = 0;
            }
          } else if (
            act === 'out' &&
            (rv.tenantRoam?.returningForActivity === 'out' || rv.tenantRig.group.visible)
          ) {
            // Walk out of room -> down the stairs (if Floor 2) -> out the front gate instead of vanishing on the spot!
            walkingBackToRoom = true;
            if (rv.tenantRoam?.returningForActivity !== 'out') {
              const curPos = rv.tenantRig.group.position;
              const wasUpstairs = curPos.y > 1.8 || (rv.floor === 2 && curPos.z < -3.0);
              const wps: { x: number; y: number; z: number }[] = [];
              if (curPos.z < -3.2) {
                rv.door.targetAngle = Math.PI * 0.56;
                wps.push({ x: rv.centerX, y: wasUpstairs ? FLOOR2_Y : 0.08, z: wasUpstairs ? -2.22 : -1.95 });
              }
              if (wasUpstairs) {
                if (rv.block === 'B' || curPos.x > 7.25) wps.push({ x: 7.25, y: FLOOR2_Y, z: -2.22 });
                wps.push({ x: -6.82, y: FLOOR2_Y, z: -2.22 });
                wps.push({ x: -6.82, y: 3.24, z: -1.3 });
                wps.push({ x: -6.82, y: 0.24, z: 1.5 });
                wps.push({ x: -6.82, y: 0.0, z: 2.05 });
              } else if (rv.block === 'B' && curPos.z < -1.0) {
                wps.push({ x: 11.8, y: 0.0, z: -0.35 });
              }
              const lastPt = wps.length > 0 ? wps[wps.length - 1] : curPos;
              this.pushKolamSafeWaypoints(wps, lastPt.x, lastPt.z, 0.0, 4.35);
              wps.push({ x: 0.0, y: 0.0, z: 4.35 });
              wps.push({ x: 0.0, y: 0.0, z: 7.45 });
              if (rv.tenantRig.group.parent !== this.scene) this.scene.add(rv.tenantRig.group);
              rv.tenantRoam = {
                mode: 'walking_out_gate',
                returningForActivity: 'out',
                waypoints: wps,
                wpIdx: 0,
                timer: 0,
                faceYaw: 0,
                doorAutoClose: true,
              };
            }
          } else {
            rv.tenantRoam = undefined;
          }
        }
        if (act === 'out' && !walkingBackToRoom) {
          rv.tenantRig.group.visible = false;
          rv.tenantRig.setSitting(false);
          rv.tenantRig.setWalking(false);
        } else if (walkingBackToRoom) {
          // Let tenant visibly walk back into their own room instead of popping/vanishing in the yard!
          if (rv.tenantRig.group.parent !== this.scene) this.scene.add(rv.tenantRig.group);
          rv.tenantRig.group.visible = true;
          rv.tenantRig.group.rotation.x = 0;
          rv.tenantRig.group.rotation.z = 0;
          rv.tenantRig.setSitting(false);
          rv.tenantRig.setWalking(true);
          const phoneProp = rv.tenantRig.group.getObjectByName('tenant_phone_prop');
          if (phoneProp) phoneProp.visible = false;
        } else {
          rv.tenantRig.group.visible = true;
          const chillingOnBed = act === 'in_room' && !rState.invitedIn;
          rv.tenantRig.setSitting(act === 'garden_bench' || chillingOnBed);
          rv.tenantRig.setWalking(act === 'strolling_yard');
          // Mini glowing smartphone shown while tenant chills on bed scrolling HP!
          let phoneProp = rv.tenantRig.group.getObjectByName('tenant_phone_prop');
          if (chillingOnBed && !phoneProp) {
            const pg = new THREE.Group();
            pg.name = 'tenant_phone_prop';
            this.addBox(0.085, 0.145, 0.014, 0, 0, 0, this.mat(0x0f172a, 0.35), pg);
            this.addBox(
              0.072,
              0.125,
              0.006,
              0,
              0,
              -0.008,
              new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.9 }),
              pg
            );
            pg.position.set(0.04, 0.96, 0.34);
            pg.rotation.x = -0.55;
            rv.tenantRig.group.add(pg);
            phoneProp = pg;
          }
          if (phoneProp) phoneProp.visible = chillingOnBed;

          if (act === 'sleeping') {
            // Lie cleanly ON TOP of the bed aligned to Blok A (z=-7.1) & Blok B VIP (z=-8.3)!
            const parentObj =
              rState.floor === 2
                ? rState.block === 'B'
                  ? this.blockBSecondFloorGroup
                  : this.secondFloorGroup
                : rState.block === 'B'
                  ? this.blockBGroup
                  : this.scene;
            if (rv.tenantRig.group.parent !== parentObj) parentObj.add(rv.tenantRig.group);
            const bedZ = rState.block === 'B' ? -8.3 : -7.1;
            rv.tenantRig.group.position.set(rv.centerX - 1.07, rv.baseY + 0.68, bedZ + 0.85);
            rv.tenantRig.group.rotation.set(-Math.PI / 2, 0, 0);
          } else if (act === 'garden_bench') {
            // Dynamic garden bench hangout — ALWAYS walks out from their own room first (never teleports straight into the yard!)
            if (rv.tenantRig.group.parent !== this.scene) this.scene.add(rv.tenantRig.group);
            if (!rv.tenantRoam) {
              const benchSpots = getYardBenchSeats(Boolean(state.upgrades.kolam_mewah));
              const occupiedSeats = this.rooms
                .filter((_, oIdx) => oIdx !== idx)
                .map((other) => other.tenantRoam?.benchSeat);
              const freeSeat = findFreeBenchSeat(benchSpots, occupiedSeats);
              const sitOnBench = Boolean(freeSeat);
              const seat: [number, number, number] = freeSeat ?? [3.15, 1.85, Math.PI / 2];
              rv.tenantRig.setSitting(false);
              rv.tenantRig.setWalking(true);
              rv.tenantRig.group.position.set(rv.centerX, rv.baseY + 0.14, -5.1);
              rv.tenantRig.group.rotation.set(0, 0, 0);
              rv.door.targetAngle = Math.PI * 0.56;
              rv.tenantRoam = {
                mode: 'returning_yard',
                waypoints: this.buildExitRoomWaypoints(rv, seat),
                wpIdx: 0,
                timer: 8.5 + ((idx * 2.9) % 6.5),
                faceYaw: seat[2],
                doorAutoClose: true,
                benchSeat: sitOnBench ? seat : undefined,
                sitAtHangout: sitOnBench,
              };
            }
          } else if (act === 'shopping_kios' && state.upgrades.lahan_baru && state.sideBusiness === 'warung') {
            // Spaced queue in front of the sideways Blok B Warung — walks out from room first!
            if (rv.tenantRig.group.parent !== this.scene) this.scene.add(rv.tenantRig.group);
            if (!rv.tenantRoam) {
              const shopSpots: [number, number, number][] = [
                [17.55, 1.65, Math.PI / 2],
                [17.55, 2.75, Math.PI / 2],
                [17.55, 3.85, Math.PI / 2],
                [16.35, 2.15, Math.PI / 2],
                [16.35, 3.35, Math.PI / 2],
                [15.25, 2.75, Math.PI / 2],
              ];
              const spot = shopSpots[idx % shopSpots.length];
              rv.tenantRig.setSitting(false);
              rv.tenantRig.setWalking(true);
              rv.tenantRig.group.position.set(rv.centerX, rv.baseY + 0.14, -5.1);
              rv.tenantRig.group.rotation.set(0, 0, 0);
              rv.door.targetAngle = Math.PI * 0.56;
              rv.tenantRoam = {
                mode: 'returning_yard',
                waypoints: this.buildExitRoomWaypoints(rv, spot),
                wpIdx: 0,
                timer: 8.0,
                faceYaw: spot[2],
                doorAutoClose: true,
              };
            }
          } else if (act === 'chatting_yard' || act === 'strolling_yard') {
            // Dynamic living yard hangout — ALWAYS walks out of their room first (opening door & descending stairs if Floor 2!)
            if (rv.tenantRig.group.parent !== this.scene) this.scene.add(rv.tenantRig.group);
            if (!rv.tenantRoam) {
              // Spread tenants widely across Blok A & Blok B yards/verandas (never clumping in one spot or inside the central pond!)
              const chatSpots: [number, number, number][] = state.upgrades.lahan_baru
                ? [
                    [-2.35, 3.85, Math.PI * 0.28],
                    [11.8, 4.5, Math.PI * 0.72],
                    [-3.1, -0.25, 0.12],
                    [15.2, 4.2, -Math.PI * 0.75],
                    [-0.8, 4.6, Math.PI * 0.85],
                    [12.6, -0.25, 0.18],
                    [2.4, -0.25, -0.2],
                    [16.8, -0.25, -0.22],
                    [3.1, 4.5, -Math.PI * 0.65],
                    [13.8, 1.9, Math.PI * 0.3],
                    [1.5, 1.85, Math.PI * 0.4],
                    [7.45, 5.15, Math.PI],
                  ]
                : [
                    [-2.35, 3.85, Math.PI * 0.28],
                    [3.1, 4.5, -Math.PI * 0.65],
                    [-3.1, -0.25, 0.12],
                    [2.4, -0.25, -0.2],
                    [-0.8, 4.6, Math.PI * 0.85],
                    [1.5, 1.85, Math.PI * 0.4],
                    [-2.2, 2.9, -Math.PI * 0.3],
                    [4.2, 1.8, -Math.PI * 0.55],
                    [0.3, 3.6, Math.PI],
                  ];
              const spot = chatSpots[idx % chatSpots.length];
              rv.tenantRig.setSitting(false);
              rv.tenantRig.setWalking(true);
              rv.tenantRig.group.position.set(rv.centerX, rv.baseY + 0.14, -5.1);
              rv.tenantRig.group.rotation.set(0, 0, 0);
              rv.door.targetAngle = Math.PI * 0.56;
              rv.tenantRoam = {
                mode: 'returning_yard',
                waypoints: this.buildExitRoomWaypoints(rv, spot),
                wpIdx: 0,
                timer: 3.5 + ((idx * 3.1) % 7.5),
                faceYaw: spot[2],
                doorAutoClose: true,
              };
            }
          } else {
            const parentObj =
              rState.floor === 2
                ? rState.block === 'B'
                  ? this.blockBSecondFloorGroup
                  : this.secondFloorGroup
                : rState.block === 'B'
                  ? this.blockBGroup
                  : this.scene;
            if (rv.tenantRig.group.parent !== parentObj) parentObj.add(rv.tenantRig.group);
            const bedZ = rState.block === 'B' ? -8.3 : -7.1;
            if (chillingOnBed) {
              // Awake tenant chills sitting right on the side edge of the mattress (aligned to Blok A & Blok B beds!)
              rv.tenantRig.group.position.set(rv.centerX - 0.44, rv.baseY + 0.16, bedZ + 0.05);
              rv.tenantRig.group.rotation.set(0, Math.PI / 2, 0);
            } else {
              // Once Juragan has been invited in, tenant stands up politely facing Juragan / doorway!
              rv.tenantRig.group.position.set(rv.centerX - 0.15, rv.baseY + 0.16, -5.05);
              rv.tenantRig.group.rotation.set(0, 0, 0);
            }
          }

          const hasReadyArc = Boolean(
            rState.tenant.storyArcId &&
              !rState.tenant.storyArcDone &&
              !rState.tenant.storyArcFailed &&
              (rState.tenant.storyArcStep ?? 0) < 3 &&
              state.day >= (rState.tenant.lastArcTriggerDay ?? 0) + 1
          );
          let badge: THREE.Sprite | null = null;
          if (act === 'sleeping') {
            badge = makeBadgeSprite('Zzz', '#4f46e5');
          } else if (hasReadyArc) {
            badge = makeBadgeSprite('★!', '#eab308');
          } else if (rState.tenant.rentStatus === 'late') {
            badge = makeBadgeSprite('!', '#dc2626');
          } else if (hasBrokenItem || hasRepairComplaint) {
            badge = makeBadgeSprite('🔧', '#ea580c');
          } else if (rState.tenant.complaint && !rState.tenant.complaint.resolved) {
            badge = makeBadgeSprite('💬', '#0284c7');
          } else if (rState.tenant.rentStatus === 'due') {
            badge = makeBadgeSprite('Rp', '#16a34a');
          } else if (act === 'garden_bench') {
            badge = makeBadgeSprite('☕', '#0d9488');
          } else if (act === 'shopping_kios' && state.sideBusiness === 'warung') {
            badge = makeBadgeSprite('🛍', '#ea580c');
          } else if (act === 'chatting_yard') {
            badge = makeBadgeSprite('💬', '#059669');
          }
          if (badge) {
            badge.position.set(0, act === 'sleeping' ? 0.65 : 2.25, act === 'sleeping' ? 0.65 : 0);
            rv.tenantRig.group.add(badge);
            rv.tenantBadge = badge;
          }
        }
      }
    });

    // Clean up any leftover tenant rigs from higher rooms (e.g. Lantai 2 / Blok B) when resetting to a New Game!
    for (let idx = state.rooms.length; idx < this.rooms.length; idx++) {
      const rv = this.rooms[idx];
      if (!rv) continue;
      if (rv.tenantRig) {
        this.removeInteractable(rv.tenantRig.group);
        rv.tenantRig.group.parent?.remove(rv.tenantRig.group);
        rv.tenantRig = null;
        rv.tenantBadge = null;
        rv.tenantRoam = undefined;
      }
      this.tenantIds[idx] = null;
      rv.leakPuddle.visible = false;
      rv.brokenAlertSprite.visible = false;
      rv.darknessBox.visible = false;
    }

    if (state.wifiBroken) {
      this.wifiLedMat.color.setHex(0xef4444);
      this.wifiLedMat.emissive.setHex(0xef4444);
      this.wifiAlertSprite.visible = true;
    } else {
      this.wifiLedMat.color.setHex(0x22c55e);
      this.wifiLedMat.emissive.setHex(0x22c55e);
      this.wifiAlertSprite.visible = false;
    }

    const activeIds = new Set<string>();
    for (const spot of state.trashSpots) {
      if (!spot.active) continue;
      activeIds.add(spot.id);
      if (!this.trashMeshes.has(spot.id)) {
        const tg = new THREE.Group();
        const trashRoom = spot.roomIndex !== null ? state.rooms[spot.roomIndex] : null;
        const trashY =
          trashRoom?.floor === 2
            ? FLOOR2_Y
            : trashRoom?.block === 'B' || (spot.z < -1.0 && spot.x > 9.8)
              ? 0.215
              : spot.roomIndex !== null || (spot.z < -1.0 && spot.x >= -6.6 && spot.x <= 6.6)
                ? 0.145
                : 0.04;
        tg.position.set(spot.x, trashY, spot.z);
        const bag = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), this.mat(0x475569));
        bag.scale.set(1, 0.85, 1);
        bag.position.set(0, 0.18, 0);
        bag.castShadow = true;
        tg.add(bag);
        const paper = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), this.mat(0xfef3c7));
        paper.position.set(0.22, 0.09, 0.12);
        tg.add(paper);
        const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 10), this.mat(0x38bdf8, 0.3));
        bottle.position.set(-0.18, 0.11, 0.15);
        bottle.rotation.z = 0.4;
        tg.add(bottle);

        tagInteractable(tg, {
          id: `trash_${spot.id}`,
          kind: 'trash',
          trashId: spot.id,
          label: 'Bersihkan Sampah (+Rp 15.000 & +Rating)',
        });
        this.scene.add(tg);
        this.interactables.push(tg);
        this.trashMeshes.set(spot.id, tg);
      }
    }
    for (const [id, group] of this.trashMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.removeInteractable(group);
        this.scene.remove(group);
        this.trashMeshes.delete(id);
      }
    }

    const pId = state.prospectiveTenant ? state.prospectiveTenant.id : null;
    if (this.prospectiveId !== pId) {
      if (this.prospectiveRig) {
        // Rejected / left without moving in -> walk cleanly back out the gate and down the sidewalk!
        this.removeInteractable(this.prospectiveRig.group);
        if (this.prospectiveBadge) this.prospectiveBadge.visible = false;
        this.prospectiveRig.playGesture?.('shake', 0.85);
        if (this.departingProspective) {
          this.scene.remove(this.departingProspective.rig.group);
        }
        this.departingProspective = {
          rig: this.prospectiveRig,
          stage: 0,
          exitX: this.prospectiveEntryDir * 22.0,
        };
        this.prospectiveRig = null;
        this.prospectiveBadge = null;
      }
      this.prospectiveId = pId;
      if (state.prospectiveTenant) {
        const pt = state.prospectiveTenant;
        const female = this.isFemaleName(pt.name, pt.hasHijab);
        const outfitStyle =
          pt.archetype === 'karyawan' || pt.archetype === 'wfh'
            ? 'batik'
            : pt.archetype === 'gamer' || pt.archetype === 'desainer'
            ? 'hoodie'
            : pt.archetype === 'kreator'
            ? 'shirt'
            : 'polo';
        const bodyBuild = 20 + ((pt.name.length * 17) % 68);
        const heightRatio = 30 + ((pt.name.charCodeAt(0) * 13) % 55);
        const entryDir: -1 | 1 = Math.random() < 0.5 ? -1 : 1;
        const usedRoomGlbs = new Set<string>();
        state.rooms.forEach((rm, rIdx) => {
          if (rm.tenant) usedRoomGlbs.add(pickUniqueTenantGlbForRoom(state.rooms, rIdx).url);
        });
        const customGlb = pickDynamicTenantGlb(pt.name, female, pt.archetype, usedRoomGlbs);
        quaterniusChars
          .createAsync({
            gender: female ? 'female' : 'male',
            outfitStyle,
            bodyBuild,
            heightRatio,
            accessory: pt.hasCap ? 'cap' : pt.archetype === 'karyawan' || pt.archetype === 'wfh' ? 'glasses' : 'none',
            skinColor: pt.skinColor,
            hairColor: pt.hairColor,
            shirtColor: pt.shirtColor,
            pantsColor: pt.pantsColor,
            customGlbUrl: customGlb.url,
            customGlbHeight: customGlb.height,
          })
          .then((rig) => {
            if (this.prospectiveId !== pId) return;
            // Start on the outer sidewalk and walk naturally into the front yard!
            rig.group.position.set(entryDir * 17.5, 0.13, 6.92);
            rig.group.rotation.y = entryDir < 0 ? Math.PI / 2 : -Math.PI / 2;
            rig.setWalking(true);
            const badge = makeBadgeSprite('?', '#f59e0b');
            badge.position.set(0, 2.15, 0);
            rig.group.add(badge);
            tagInteractable(rig.group, {
              id: 'prospective_tenant',
              kind: 'prospective',
              label: `Wawancara Calon Anak Kos: ${pt.name}`,
            });
            this.scene.add(rig.group);
            this.interactables.push(rig.group);
            this.prospectiveRig = rig;
            this.prospectiveBadge = badge;
            this.prospectiveEntryDir = entryDir;
            this.prospectivePhase = 'arriving_sidewalk';
          })
          .catch((err) => logAssetError('Gagal memuat calon anak kos:', err));
      }
    }

    if (state.nightGuest.active && !this.nightGuestRig && !this.nightGuestSpawning) {
      this.nightGuestSpawning = true;
      const ngReqId = ++this.nightGuestReqId;
      const rx = this.rooms[state.nightGuest.roomIndex]?.centerX ?? 0;
      const guestName = state.nightGuest.name;
      quaterniusChars
        .createAsync({
          gender: 'male',
          outfitStyle: 'hoodie',
          bodyBuild: 68,
          heightRatio: 58,
          accessory: 'cap',
          skinColor: 0xe0ac69,
          hairColor: 0x1c1917,
          shirtColor: 0x27272a,
          pantsColor: 0x3f3f46,
          customGlbUrl: './models/smooth/gamer.glb',
          customGlbHeight: 1.68,
        })
        .then((ng) => {
          this.nightGuestSpawning = false;
          if (ngReqId !== this.nightGuestReqId || !state.nightGuest.active) return;
          ng.group.position.set(rx + 0.8, 0.14, -2.2);
          const badge = makeBadgeSprite('!', '#ea580c');
          badge.position.set(0, 2.15, 0);
          ng.group.add(badge);
          tagInteractable(ng.group, {
            id: 'night_guest',
            kind: 'night_guest',
            label: `Tegur & Usir Tamu Jam Malam (${guestName})`,
          });
          ng.setUmbrella(this.isRaining, 0x334155);
          this.scene.add(ng.group);
          this.interactables.push(ng.group);
          this.nightGuestRig = ng;
        })
        .catch(() => {
          this.nightGuestSpawning = false;
        });
    } else if (!state.nightGuest.active && this.nightGuestRig) {
      // Scolded night guest walks out through the front gate and down the sidewalk instead of vanishing!
      this.removeInteractable(this.nightGuestRig.group);
      this.nightGuestRig.setWalking(true);
      this.departingNightGuest = { rig: this.nightGuestRig, stage: 0 };
      this.nightGuestRig = null;
    }

    // Ojol Food/Package Delivery Courier — rides in on an Indonesian green matic scooter with rear thermal bag,
    // parks outside the front gate, dismounts, opens the rear bag to take out the package, walks in, then rides away!
    const ojolActive = Boolean(state.ojolOrder?.active && !state.ojolOrder.pickedUp);
    if (ojolActive && !this.ojolRig && !this.ojolSpawning) {
      this.ojolSpawning = true;
      const ojolReqId = ++this.ojolReqId;
      const orderLabel = state.ojolOrder.itemLabel;
      const tName = state.ojolOrder.tenantName;
      // Always ride in from the left along the north asphalt lane (dir = +1) so Ojol never rides against traffic or on the sidewalk!
      const entryDir: -1 | 1 = -1;
      quaterniusChars
        .createAsync({
          gender: 'male',
          outfitStyle: 'hoodie',
          bodyBuild: 48,
          heightRatio: 52,
          accessory: 'cap',
          skinColor: 0xd9a066,
          hairColor: 0x1c1917,
          shirtColor: 0x16a34a, // Iconic Indonesian green Ojol jacket!
          pantsColor: 0x1e293b,
          isOjol: true,
        })
        .then((oj) => {
          this.ojolSpawning = false;
          if (ojolReqId !== this.ojolReqId) return;
          const scooter = this.buildOjolScooter();
          const startX = -22.5;
          const rideZ = 8.45; // Real asphalt road lane (sidewalk ends at z=7.72)!
          const faceYaw = Math.PI / 2;
          scooter.group.position.set(startX, 0.02, rideZ);
          scooter.group.rotation.y = faceYaw;
          this.scene.add(scooter.group);

          // Driver sits on the scooter while riding in (package is still inside the rear bag!)
          oj.group.position.set(startX - 0.12, 0.42, rideZ);
          oj.group.rotation.y = faceYaw;
          oj.setWalking(false);
          oj.setSitting(true);
          oj.setCarrying(false);

          // Cardboard package / food box (hidden until driver opens the rear bag after parking!)
          const pkgBox = new THREE.Mesh(
            new THREE.BoxGeometry(0.36, 0.28, 0.32),
            this.mat(state.ojolOrder.orderType === 'food' ? 0xf97316 : 0xd97706, 0.7)
          );
          pkgBox.position.set(0.0, 0.96, 0.34);
          pkgBox.castShadow = true;
          pkgBox.visible = false;
          oj.group.add(pkgBox);
          const badge = makeBadgeSprite('OJOL', '#16a34a');
          badge.position.set(0, 2.2, 0);
          oj.group.add(badge);
          tagInteractable(oj.group, {
            id: 'ojol_courier',
            kind: 'ojol_courier',
            label: `Terima ${orderLabel} (${tName})`,
          });
          this.scene.add(oj.group);
          this.interactables.push(oj.group);
          this.ojolRig = oj;
          this.ojolScooter = scooter;
          this.ojolPkgBox = pkgBox;
          this.ojolBadge = badge;
          this.ojolEntryDir = entryDir;
          this.ojolPhase = 'riding_in';
          this.ojolPhaseTimer = 0;
        })
        .catch(() => {
          this.ojolSpawning = false;
        });
    } else if (!ojolActive && this.ojolRig) {
      // Instead of disappearing, Ojol courier walks back out to his parked scooter, mounts up, & rides away!
      this.removeInteractable(this.ojolRig.group);
      if (this.ojolPkgBox) this.ojolPkgBox.visible = false;
      if (this.ojolBadge) this.ojolBadge.visible = false;
      this.ojolRig.setCarrying(false);
      this.ojolRig.setSitting(false);
      this.ojolRig.playGesture?.('nod', 0.8);
      if (this.departingOjol) {
        removeAndDispose(this.scene, this.departingOjol.rig.group);
        if (this.departingOjol.scooter) removeAndDispose(this.scene, this.departingOjol.scooter.group);
      }
      this.departingOjol = {
        rig: this.ojolRig,
        scooter: this.ojolScooter,
        stage: 0,
        exitX: -this.ojolEntryDir * 24.0,
      };
      this.ojolRig = null;
      this.ojolScooter = null;
      this.ojolPkgBox = null;
      this.ojolBadge = null;
    }
  }

  private buildOjolScooter(): { group: THREE.Group; wheels: THREE.Object3D[]; bagLid: THREE.Object3D } {
    // Indonesian green-black matic scooter facing +Z with rear insulated Ojol delivery bag & hinged lid!
    const g = new THREE.Group();
    attachContactShadow(g, 0.56, 0.96, 0.02);
    const wheels: THREE.Object3D[] = [];
    const tireMat = this.mat(0x111827, 0.92);
    const rimMat = this.mat(0xcbd5e1, 0.35);
    const greenMat = this.mat(0x16a34a, 0.45);
    const darkMat = this.mat(0x1e293b, 0.72);
    const metalMat = this.mat(0x94a3b8, 0.35);
    const stripeMat = this.mat(0xfacc15, 0.5);

    for (const wz of [0.62, -0.58]) {
      const wheelGrp = new THREE.Group();
      wheelGrp.position.set(0, 0.28, wz);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 14), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wheelGrp.add(tire);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.16, 10), rimMat);
      rim.rotation.z = Math.PI / 2;
      wheelGrp.add(rim);
      g.add(wheelGrp);
      wheels.push(wheelGrp);
    }

    // Lower deck / footboard + main green side body + black seat
    this.addBox(0.46, 0.12, 0.88, 0, 0.26, 0.02, darkMat, g);
    this.addBox(0.44, 0.34, 0.72, 0, 0.5, -0.26, greenMat, g);
    this.addBox(0.38, 0.14, 0.74, 0, 0.72, -0.22, darkMat, g);
    // Front shield fairing + glowing headlight + handlebars + mirrors
    const shield = this.addBox(0.44, 0.72, 0.16, 0, 0.68, 0.48, greenMat, g);
    shield.rotation.x = -0.18;
    const headLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.12, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 0.95 })
    );
    headLight.position.set(0, 0.84, 0.58);
    g.add(headLight);
    const tailLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.1, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.8 })
    );
    tailLight.position.set(0, 0.56, -0.64);
    g.add(tailLight);
    this.addBox(0.68, 0.05, 0.05, 0, 1.06, 0.36, metalMat, g);
    this.addBox(0.14, 0.06, 0.06, -0.34, 1.06, 0.36, darkMat, g);
    this.addBox(0.14, 0.06, 0.06, 0.34, 1.06, 0.36, darkMat, g);
    // Kickstand
    const stand = this.addBox(0.04, 0.32, 0.04, -0.24, 0.15, -0.08, metalMat, g);
    stand.rotation.z = 0.28;

    // Rear Ojol Insulated Delivery Bag/Box with hinged top lid!
    this.addBox(0.46, 0.4, 0.44, 0, 0.94, -0.66, greenMat, g);
    this.addBox(0.47, 0.07, 0.45, 0, 0.94, -0.66, stripeMat, g);
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 1.14, -0.88);
    const lidMesh = this.addBox(0.48, 0.08, 0.46, 0, 0.04, 0.22, this.mat(0x15803d, 0.45), lidPivot);
    lidMesh.castShadow = true;
    g.add(lidPivot);

    return { group: g, wheels, bagLid: lidPivot };
  }

  private isUnderRoof(x: number, y: number, z: number, state: GameState): boolean {
    // Kos Blok A rooms + roofed porch/teras (overhang reaches z = -1.1)
    if (x >= -7.8 && x <= 6.8 && z >= -11.2 && z <= -1.1) return true;
    // Kos Blok B rooms + roofed porch/teras
    if (state.upgrades.lahan_baru && x >= 7.8 && x <= 21.8 && z >= -11.2 && z <= -1.1) return true;
    // Floor 2 roofed corridor & connecting bridge
    if (y >= 2.2 && z <= -1.0) return true;
    // Side Business building (Laundry / Warung / Kios on Blok B right side, x=19.65, z=2.55)
    if (
      state.upgrades.lahan_baru &&
      state.sideBusiness &&
      state.sideBusiness !== 'none' &&
      x >= 16.4 &&
      x <= 22.8 &&
      z >= -0.6 &&
      z <= 5.8
    ) {
      return true;
    }
    return false;
  }

  private createKresekBag(): THREE.Group {
    const bag = new THREE.Group();
    const bagMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.35,
      metalness: 0.05,
      transparent: true,
      opacity: 0.9,
    });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.11), bagMat);
    body.position.y = -0.14;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.184, 0.045, 0.114), stripeMat);
    stripe.position.y = -0.13;
    const handleL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.08, 0.022), bagMat);
    handleL.position.set(-0.045, -0.01, 0);
    const handleR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.08, 0.022), bagMat);
    handleR.position.set(0.045, -0.01, 0);
    bag.add(body, stripe, handleL, handleR);
    bag.position.set(0.24, 0.78, 0.08);
    bag.visible = false;
    return bag;
  }

  private pushKolamSafeWaypoints(
    wps: { x: number; y: number; z: number }[],
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number
  ) {
    if (!this.kolamMewahGroup.visible) return;
    // Compact Central Koi Pond + flanking teak benches span x ∈ [3.95, 10.95], z ∈ [-0.45, 3.75]
    const dx = toX - fromX;
    const dz = toZ - fromZ;
    const steps = 10;
    let crosses = false;
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const sx = fromX + dx * t;
      const sz = fromZ + dz * t;
      if (sx > 3.95 && sx < 10.95 && sz > -0.45 && sz < 3.75) {
        crosses = true;
        break;
      }
    }
    if (!crosses) return;
    // Always route pond-crossing tenants along the wide-open south walkway (z = 4.45) — never along z = -1.15 where porch pillars & dispenser sit!
    const corridorZ = 4.45;
    if ((fromX < 3.95 && toX > 10.95) || (fromX > 10.95 && toX < 3.95)) {
      const firstX = fromX < toX ? 3.45 : 11.45;
      const secondX = fromX < toX ? 11.45 : 3.45;
      wps.push({ x: firstX, y: 0.0, z: corridorZ });
      wps.push({ x: secondX, y: 0.0, z: corridorZ });
    } else {
      const midX = Math.max(3.45, Math.min(11.45, (fromX + toX) * 0.5));
      wps.push({ x: midX, y: 0.0, z: corridorZ });
    }
  }

  private buildExitRoomWaypoints(rv: RoomVisuals, spot: [number, number, number]): { x: number; y: number; z: number }[] {
    const wps: { x: number; y: number; z: number }[] = [];
    if (rv.floor === 2) {
      wps.push({ x: rv.centerX, y: FLOOR2_Y, z: -2.22 });
      const useLift = this.elevatorGroup.visible && (rv.block === 'B' || Math.random() < 0.7);
      if (useLift) {
        wps.push({ x: 7.25, y: FLOOR2_Y, z: -2.22 });
        wps.push({ x: 7.25, y: FLOOR2_Y, z: -3.95 });
        wps.push({ x: 7.25, y: 0.16, z: -3.95 });
        wps.push({ x: 7.25, y: 0.0, z: -2.25 });
        wps.push({ x: spot[0] >= 7.25 ? 11.4 : 2.95, y: 0.0, z: 0.55 });
      } else {
        if (rv.block === 'B') {
          wps.push({ x: 7.25, y: FLOOR2_Y, z: -2.22 });
        }
        wps.push({ x: -6.82, y: FLOOR2_Y, z: -2.22 });
        wps.push({ x: -6.82, y: 3.24, z: -1.3 });
        wps.push({ x: -6.82, y: 0.24, z: 1.5 });
        wps.push({ x: -6.82, y: 0.0, z: 2.05 });
      }
    } else {
      wps.push({ x: rv.centerX, y: 0.08, z: -1.95 });
      if (rv.block === 'B') wps.push({ x: 11.8, y: 0.0, z: -0.35 });
    }
    // If central Koi Pond is active, insert clean detour waypoints around pond + flank benches
    if (this.kolamMewahGroup.visible && wps.length > 0) {
      const prev = wps[wps.length - 1];
      this.pushKolamSafeWaypoints(wps, prev.x, prev.z, spot[0], spot[1]);
    }
    wps.push({ x: spot[0], y: 0.0, z: spot[1] });
    return wps;
  }

  private makeGateSignTexture(name: string): THREE.CanvasTexture {
    return makeCanvasTexture(512, 160, (ctx, w, h) => {
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 18);
      ctx.fill();
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.roundRect(8, 8, w - 16, h - 16, 12);
      ctx.stroke();
      ctx.fillStyle = '#fffbeb';
      const upper = name.toUpperCase().slice(0, 18);
      ctx.font = `bold ${upper.length > 12 ? 42 : 54}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(upper, w / 2, 76);
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('TERIMA KOS PUTRA / PUTRI - FREE WIFI', w / 2, 126, w - 40);
    });
  }

  private makeResidenceSignTexture(name: string): THREE.CanvasTexture {
    return makeCanvasTexture(512, 110, (ctx, w, h) => {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 16);
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.roundRect(6, 6, w - 12, h - 12, 12);
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      const label = `★ ${name.toUpperCase().slice(0, 14)} RESIDENCE ★`;
      ctx.font = `bold ${label.length > 24 ? 26 : 32}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, w / 2, h / 2 + 2);
    });
  }

  public setKosName(name: string) {
    this.currentKosName = name;
    if (this.gateSignMesh) {
      const tex = this.makeGateSignTexture(name);
      const mats = this.gateSignMesh.material as THREE.Material[];
      if (Array.isArray(mats)) {
        (mats[4] as THREE.MeshBasicMaterial).map = tex;
        (mats[5] as THREE.MeshBasicMaterial).map = tex;
        mats[4].needsUpdate = true;
        mats[5].needsUpdate = true;
      }
    }
    if (this.resSignMesh) {
      const mat = this.resSignMesh.material as THREE.MeshBasicMaterial;
      mat.map = this.makeResidenceSignTexture(name);
      mat.needsUpdate = true;
    }
  }

  private rebuildSideBusinessVisual(type: string, laundryLuxury = false) {
    this.currentSideBusiness = type === 'laundry' && laundryLuxury ? 'laundry_lux' : type;
    this.laundryMachines = [];
    this.laundryRoofGroup = null;
    this.laundryBackWall = null;
    this.laundryRightWall = null;
    this.laundryLeftWallGroup = null;
    this.laundryDoorPivot = null;
    this.laundryDoorAngle = 0;
    for (const [, v] of this.laundryCustomerVisuals) {
      this.removeInteractable(v.root);
      removeAndDispose(v.root.parent, v.root);
    }
    this.laundryCustomerVisuals.clear();
    while (this.laundryCustomersGroup.children.length > 0) {
      removeAndDispose(this.laundryCustomersGroup, this.laundryCustomersGroup.children[0]);
    }
    while (this.sideBusinessGroup.children.length > 0) {
      const child = this.sideBusinessGroup.children[0];
      this.removeInteractable(child);
      removeAndDispose(this.sideBusinessGroup, child);
    }

    const g = new THREE.Group();
    if (type === 'none') {
      // Unmistakable open kiosk foundation + double-sided signboard + floating badge!
      this.addBox(3.8, 0.12, 2.8, 0, 0.06, 0, this.mat(0xd6d3d1, 0.85), g);
      const postMat = this.mat(0x78350f, 0.8);
      this.addBox(0.12, 1.75, 0.12, -1.15, 0.88, 0, postMat, g);
      this.addBox(0.12, 1.75, 0.12, 1.15, 0.88, 0, postMat, g);
      const tex = makeCanvasTexture(380, 160, (ctx, w, h) => {
        ctx.fillStyle = '#0f766e';
        ctx.beginPath();
        ctx.roundRect(0, 0, w, h, 16);
        ctx.fill();
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.roundRect(6, 6, w - 12, h - 12, 12);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 34px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('KLIK BUKA USAHA', w / 2, 62);
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 23px sans-serif';
        ctx.fillText('Warung Makan · Laundry', w / 2, 114);
      });
      const boardMat = new THREE.MeshBasicMaterial({ map: tex });
      const sideMat = this.mat(0x0f766e, 0.7);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 1.1, 0.12),
        [sideMat, sideMat, sideMat, sideMat, boardMat, boardMat]
      );
      board.position.set(0, 1.48, 0);
      g.add(board);
      const badge = makeBadgeSprite('BUKA', '#0d9488');
      badge.position.set(0, 2.65, 0);
      g.add(badge);
      tagInteractable(g, {
        id: 'side_business',
        kind: 'side_business',
        label: 'Buka Usaha di Lahan Sebelah (Warung / Laundry)',
      });
    } else {
      const isLaundry = type === 'laundry';
      const isLuxLaundry = isLaundry && laundryLuxury;
      const accent = type === 'warung' ? 0xea580c : isLuxLaundry ? 0x0f172a : type === 'laundry' ? 0x0284c7 : 0x16a34a;
      const title =
        type === 'warung'
          ? 'WARUNG MAKAN & KOPI'
          : isLuxLaundry
          ? 'LAUNDRY PREMIUM'
          : type === 'laundry'
          ? 'LAUNDRY KILOAN'
          : 'KIOS & MART 24 JAM';
      // Open-front cozy stylized kiosk (spacious 5.1m x 3.5m room for Laundry!)
      const floorMat = isLaundry
        ? new THREE.MeshStandardMaterial({
            map: makeCanvasTexture(256, 256, (ctx, w, h) => {
              ctx.fillStyle = isLuxLaundry ? '#faf7f0' : '#f1f5f9';
              ctx.fillRect(0, 0, w, h);
              // Subtle ceramic / marble grout grid (4x4 tiles)
              ctx.strokeStyle = isLuxLaundry ? '#d6cfc2' : '#cbd5e1';
              ctx.lineWidth = 3;
              for (let i = 0; i <= 4; i++) {
                const p = (i * w) / 4;
                ctx.beginPath();
                ctx.moveTo(p, 0);
                ctx.lineTo(p, h);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(0, p);
                ctx.lineTo(w, p);
                ctx.stroke();
              }
              if (isLuxLaundry) {
                // Subtle warm marble veins
                ctx.strokeStyle = 'rgba(180, 155, 110, 0.22)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(14, 30);
                ctx.quadraticCurveTo(95, 78, 220, 42);
                ctx.moveTo(40, 195);
                ctx.quadraticCurveTo(150, 145, 244, 210);
                ctx.stroke();
              }
            }),
            roughness: isLuxLaundry ? 0.22 : 0.58,
          })
        : this.mat(0xe7e5e4, 0.72);
      this.addBox(
        isLaundry ? 5.15 : 3.85,
        0.14,
        isLaundry ? 3.55 : 2.6,
        0,
        0.07,
        isLaundry ? 0.4 : 0,
        floorMat,
        g
      ); // tiled/marble floor slab
      const backWallMesh = this.addBox(
        isLaundry ? 5.1 : 3.75,
        2.55,
        0.16,
        0,
        1.35,
        isLaundry ? -1.35 : -1.1,
        this.mat(isLuxLaundry ? 0x1e293b : isLaundry ? 0xf8fafc : 0xfffbeb, isLuxLaundry ? 0.48 : 0.82),
        g
      ); // back wall

      if (isLaundry) {
        this.laundryBackWall = backWallMesh;
        const sideWallColor = isLuxLaundry ? 0xf8fafc : 0xe0f2fe;
        // Right side wall (lx = +2.50, near front fence) is completely solid!
        this.laundryRightWall = this.addBox(0.16, 2.55, 3.55, 2.5, 1.35, 0.4, this.mat(sideWallColor, isLuxLaundry ? 0.42 : 0.82), g);
        // Left side wall (lx = -2.50, facing wide-open Blok B courtyard!) has the 1.15m Juragan Entry Doorway (lz in [-0.15, +1.00])!
        const leftWallGrp = new THREE.Group();
        this.addBox(0.16, 2.55, 1.22, -2.5, 1.35, -0.76, this.mat(sideWallColor, isLuxLaundry ? 0.42 : 0.82), leftWallGrp); // back segment
        this.addBox(0.16, 2.55, 1.18, -2.5, 1.35, 1.59, this.mat(sideWallColor, isLuxLaundry ? 0.42 : 0.82), leftWallGrp); // front segment
        this.addBox(0.18, 0.44, 1.2, -2.5, 2.41, 0.425, this.mat(isLuxLaundry ? 0xd4af37 : 0x0284c7, isLuxLaundry ? 0.3 : 0.65), leftWallGrp); // door transom header
        // Luxury boutique architecture & interior upgrades when upgraded to Laundry Premium!
        if (isLuxLaundry) {
          const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.25, metalness: 0.72 });
          const darkWoodMat = this.mat(0x3b2314, 0.52);
          const ledWarmMat = new THREE.MeshStandardMaterial({
            color: 0xfef3c7,
            emissive: 0xfde047,
            emissiveIntensity: 1.4,
            roughness: 0.25,
          });
          const glassMat = new THREE.MeshStandardMaterial({
            color: 0xbae6fd,
            transparent: true,
            opacity: 0.34,
            roughness: 0.12,
            metalness: 0.15,
          });
          // Architectural gold-framed pillars + top crown cornice + warm LED strip under awning
          this.addBox(0.24, 2.6, 0.24, -2.52, 1.36, 2.12, goldMat, g);
          this.addBox(0.24, 2.6, 0.24, 2.52, 1.36, 2.12, goldMat, g);
          this.addBox(5.32, 0.14, 0.18, 0, 2.74, 2.24, goldMat, g);
          this.addBox(4.96, 0.05, 0.05, 0, 2.38, 2.22, ledWarmMat, g); // glowing front LED strip
          // Warm interior gold accent strip + vertical wood slats on back wall
          this.addBox(4.9, 0.06, 0.04, 0, 2.18, -1.25, goldMat, g);
          for (let sx = -2.1; sx <= 2.11; sx += 0.42) {
            this.addBox(0.05, 1.95, 0.03, sx, 1.12, -1.25, darkWoodMat, g, false, false);
          }
          // Premium Perfume & Folded Towel Wall Shelf (back wall upper)
          this.addBox(2.2, 0.06, 0.26, 0, 1.88, -1.14, darkWoodMat, g, false, false);
          this.addBox(2.24, 0.03, 0.04, 0, 1.88, -1.01, goldMat, g, false, false);
          const bottleColors = [0xec4899, 0x38bdf8, 0xa855f7, 0xfbbf24, 0x34d399];
          for (let bi = 0; bi < bottleColors.length; bi++) {
            const bx = -0.85 + bi * 0.28;
            this.addBox(0.11, 0.22, 0.11, bx, 2.02, -1.14, this.mat(bottleColors[bi], 0.25), g, false, false);
            this.addBox(0.06, 0.06, 0.06, bx, 2.16, -1.14, goldMat, g, false, false);
          }
          // Stacked white & cream luxury towels on right side of shelf
          for (let ti = 0; ti < 3; ti++) {
            this.addBox(0.38, 0.07, 0.22, 0.72, 1.95 + ti * 0.075, -1.14, this.mat(ti % 2 === 0 ? 0xffffff : 0xfef3c7, 0.85), g, false, false);
          }
          // Boutique Garment Hanging Rack along right interior wall (neatly pressed clothes!)
          this.addBox(0.06, 1.62, 0.06, 2.05, 0.92, -0.35, goldMat, g, false, false);
          this.addBox(0.06, 1.62, 0.06, 2.05, 0.92, 1.15, goldMat, g, false, false);
          this.addBox(0.05, 0.05, 1.56, 2.05, 1.72, 0.4, goldMat, g, false, false);
          const garmentColors = [0xf8fafc, 0x93c5fd, 0xfda4af, 0xfde68a, 0xc4b5fd, 0x334155];
          for (let gi = 0; gi < garmentColors.length; gi++) {
            const gz = -0.18 + gi * 0.23;
            this.addBox(0.32, 0.62, 0.06, 2.05, 1.34, gz, this.mat(garmentColors[gi], 0.72), g, false, false);
          }
          // Boutique frosted glass side showcase panels flanking front counter
          this.addBox(0.05, 1.15, 0.65, -2.38, 1.6, 1.85, glassMat, g, false, false);
          this.addBox(0.05, 1.15, 0.65, 2.38, 1.6, 1.85, glassMat, g, false, false);
          // Luxury potted ornamental plants outside front-left & front-right pillars
          for (const px of [-2.78, 2.78]) {
            this.addBox(0.38, 0.42, 0.38, px, 0.21, 2.28, this.mat(0xf8fafc, 0.35), g, false, false);
            this.addBox(0.4, 0.05, 0.4, px, 0.42, 2.28, goldMat, g, false, false);
            const foliage = new THREE.Mesh(
              new THREE.DodecahedronGeometry(0.32, 0),
              this.mat(0x15803d, 0.78)
            );
            foliage.position.set(px, 0.72, 2.28);
            g.add(foliage);
          }
          // Welcome mat at Laundry entrance
          this.addBox(0.55, 0.02, 0.95, -2.85, 0.015, 0.42, this.mat(0x1e293b, 0.88), g, false, false);
          // Wall-mounted AC Split indoor unit high on back wall (keeps Laundry Premium cool!)
          this.addBox(0.95, 0.26, 0.2, 1.55, 2.34, -1.16, this.mat(0xf8fafc, 0.28), g, false, false);
          this.addBox(0.86, 0.035, 0.03, 1.55, 2.25, -1.055, this.mat(0x334155, 0.4), g, false, false);
          this.addBox(0.05, 0.02, 0.02, 1.92, 2.36, -1.055, ledWarmMat, g, false, false);
        }

        // === REALISTIC LAUNDRY SHOP PROPS (both Standard & Premium!) ===
        const laundryCounterZ = 1.85;
        // 1. Digital Weighing Scale (Timbangan Digital) on counter left-center
        this.addBox(0.38, 0.07, 0.34, -0.72, 1.055, laundryCounterZ, this.mat(0x334155, 0.38), g, false, false);
        this.addBox(0.32, 0.025, 0.28, -0.72, 1.1, laundryCounterZ, new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.72, roughness: 0.2 }), g, false, false);
        this.addBox(0.04, 0.24, 0.04, -0.72, 1.19, laundryCounterZ - 0.14, this.mat(0x475569, 0.4), g, false, false);
        const scaleLcdTex = makeCanvasTexture(128, 64, (ctx, w, h) => {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#22c55e';
          ctx.font = 'bold 30px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('3.5 kg', w / 2, h / 2);
        });
        const scaleHead = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.12, 0.05),
          [
            this.mat(0x1e293b, 0.4),
            this.mat(0x1e293b, 0.4),
            this.mat(0x1e293b, 0.4),
            this.mat(0x1e293b, 0.4),
            new THREE.MeshBasicMaterial({ map: scaleLcdTex }),
            new THREE.MeshBasicMaterial({ map: scaleLcdTex }),
          ]
        );
        scaleHead.position.set(-0.72, 1.33, laundryCounterZ - 0.14);
        g.add(scaleHead);

        // 2. Neatly plastic-wrapped finished laundry bundles on counter center-left
        const wrapMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.45, roughness: 0.15 });
        const bundleCols = [0x60a5fa, 0xfb7185, 0x34d399];
        bundleCols.forEach((bcol, bi) => {
          const by = 1.07 + bi * 0.095;
          this.addBox(0.38, 0.08, 0.28, -0.15, by, laundryCounterZ - 0.02, this.mat(bcol, 0.78), g, false, false);
        });
        this.addBox(0.41, 0.3, 0.31, -0.15, 1.17, laundryCounterZ - 0.02, wrapMat, g, false, false);

        // 3. Detergent & Softener 5L Jerrycans + Laundry Basket on left back corner (x = -1.78)
        this.addBox(0.72, 0.04, 0.36, -1.82, 0.62, -1.06, this.mat(0x64748b, 0.45), g, false, false);
        this.addBox(0.18, 0.3, 0.14, -2.02, 0.79, -1.06, this.mat(0x2563eb, 0.35), g, false, false); // blue detergent 5L
        this.addBox(0.06, 0.05, 0.06, -2.02, 0.96, -1.06, this.mat(0xffffff, 0.4), g, false, false);
        this.addBox(0.18, 0.3, 0.14, -1.78, 0.79, -1.06, this.mat(0xec4899, 0.35), g, false, false); // pink softener 5L
        this.addBox(0.06, 0.05, 0.06, -1.78, 0.96, -1.06, this.mat(0xffffff, 0.4), g, false, false);
        this.addBox(0.16, 0.26, 0.12, -1.56, 0.77, -1.06, this.mat(0xf59e0b, 0.35), g, false, false); // yellow stain remover
        // Laundry hamper basket under detergent shelf
        this.addBox(0.46, 0.38, 0.36, -1.82, 0.33, -0.96, this.mat(isLuxLaundry ? 0xd6d3d1 : 0x38bdf8, 0.65), g, false, false);
        this.addBox(0.38, 0.12, 0.28, -1.82, 0.54, -0.96, this.mat(0xfef08a, 0.85), g, false, false);

        // 4. Steam Ironing Table + Iron (Meja Setrika Uap) in right back corner (x = +1.86)
        this.addBox(0.84, 0.05, 0.38, 1.86, 0.86, -0.88, this.mat(isLuxLaundry ? 0xe2e8f0 : 0xbae6fd, 0.78), g, false, false);
        this.addBox(0.05, 0.72, 0.05, 1.54, 0.5, -0.88, this.mat(0x475569, 0.45), g, false, false);
        this.addBox(0.05, 0.72, 0.05, 2.18, 0.5, -0.88, this.mat(0x475569, 0.45), g, false, false);
        // Compact steam iron resting on ironing board
        this.addBox(0.18, 0.04, 0.1, 2.08, 0.905, -0.88, new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.22 }), g, false, false);
        this.addBox(0.14, 0.07, 0.08, 2.08, 0.955, -0.88, this.mat(isLuxLaundry ? 0x0f172a : 0x0284c7, 0.35), g, false, false);

        // 5. Wall-mounted Service Pricelist Poster (Daftar Layanan) on right interior wall
        const menuPosterTex = makeCanvasTexture(220, 280, (ctx, w, h) => {
          ctx.fillStyle = isLuxLaundry ? '#0f172a' : '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = isLuxLaundry ? '#d4af37' : '#0284c7';
          ctx.lineWidth = 8;
          ctx.strokeRect(4, 4, w - 8, h - 8);
          ctx.fillStyle = isLuxLaundry ? '#d4af37' : '#0284c7';
          ctx.fillRect(8, 8, w - 16, 48);
          ctx.fillStyle = isLuxLaundry ? '#0f172a' : '#ffffff';
          ctx.font = 'bold 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('DAFTAR HARGA', w / 2, 40);
          ctx.textAlign = 'left';
          ctx.fillStyle = isLuxLaundry ? '#f8fafc' : '#1e293b';
          ctx.font = 'bold 16px sans-serif';
          const rows = isLuxLaundry
            ? [
                ['Cuci + Setrika', '7rb/pcs'],
                ['Express 3 Jam', '10rb/pcs'],
                ['Dry Clean Jas', '25rb/pcs'],
                ['Bedcover', '30rb/pcs'],
                ['Parfum Mewah', 'GRATIS'],
              ]
            : [
                ['Cuci Kering', '4rb/pcs'],
                ['Cuci + Setrika', '5rb/pcs'],
                ['Setrika Saja', '3rb/pcs'],
                ['Bedcover', '20rb/pcs'],
                ['Antar Jemput', 'GRATIS'],
              ];
          rows.forEach(([name, price], ri) => {
            const ry = 88 + ri * 36;
            ctx.fillStyle = isLuxLaundry ? '#e2e8f0' : '#334155';
            ctx.fillText(name, 16, ry);
            ctx.fillStyle = isLuxLaundry ? '#fde047' : '#0284c7';
            ctx.textAlign = 'right';
            ctx.fillText(price, w - 16, ry);
            ctx.textAlign = 'left';
          });
        });
        const menuPoster = new THREE.Mesh(
          new THREE.PlaneGeometry(0.66, 0.84),
          new THREE.MeshBasicMaterial({ map: menuPosterTex })
        );
        menuPoster.rotation.y = -Math.PI / 2;
        menuPoster.position.set(2.41, 1.56, 1.48);
        g.add(menuPoster);

        // 6. Sidewalk A-Frame Standing Promo Board outside front-left corner
        const aFrameGrp = new THREE.Group();
        aFrameGrp.position.set(-2.95, 0, 2.55);
        aFrameGrp.rotation.y = 0.25;
        const aFrameTex = makeCanvasTexture(180, 240, (ctx, w, h) => {
          ctx.fillStyle = isLuxLaundry ? '#0f172a' : '#0284c7';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = isLuxLaundry ? '#d4af37' : '#fde047';
          ctx.lineWidth = 8;
          ctx.strokeRect(6, 6, w - 12, h - 12);
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 24px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(isLuxLaundry ? 'PREMIUM' : 'EXPRESS', w / 2, 54);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 28px sans-serif';
          ctx.fillText('LAUNDRY', w / 2, 92);
          ctx.font = 'bold 18px sans-serif';
          ctx.fillStyle = '#bae6fd';
          ctx.fillText('BERSIH · WANGI', w / 2, 138);
          ctx.fillText('RAPI · CEPAT', w / 2, 166);
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 22px sans-serif';
          ctx.fillText(isLuxLaundry ? 'Rp 7.000/pcs' : 'Rp 5.000/pcs', w / 2, 210);
        });
        const aFaceMat = new THREE.MeshBasicMaterial({ map: aFrameTex });
        const aEdgeMat = this.mat(isLuxLaundry ? 0xd4af37 : 0x0f172a, 0.45);
        const aBoardFront = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.78, 0.04),
          [aEdgeMat, aEdgeMat, aEdgeMat, aEdgeMat, aFaceMat, aEdgeMat]
        );
        aBoardFront.position.set(0, 0.42, 0.09);
        aBoardFront.rotation.x = -0.18;
        aFrameGrp.add(aBoardFront);
        const aBoardBack = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.78, 0.04),
          [aEdgeMat, aEdgeMat, aEdgeMat, aEdgeMat, aEdgeMat, aFaceMat]
        );
        aBoardBack.position.set(0, 0.42, -0.09);
        aBoardBack.rotation.x = 0.18;
        aFrameGrp.add(aBoardBack);
        g.add(aFrameGrp);
        // Door frame posts
        this.addBox(0.2, 2.18, 0.08, -2.5, 1.15, -0.15, this.mat(0x0f172a, 0.5), leftWallGrp);
        this.addBox(0.2, 2.18, 0.08, -2.5, 1.15, 1.0, this.mat(0x0f172a, 0.5), leftWallGrp);
        g.add(leftWallGrp);
        this.laundryLeftWallGroup = leftWallGrp;
        // Interactive swinging Laundry Entry Door (opens outward into the wide Blok B courtyard!)
        const doorPivot = new THREE.Group();
        doorPivot.position.set(-2.5, 0.14, -0.13);
        const doorPanel = new THREE.Group();
        this.addBox(0.08, 2.04, 1.1, 0, 1.02, 0.55, this.mat(0xffffff, 0.45), doorPanel);
        // Upper frosted glass window on door
        this.addBox(
          0.1,
          0.82,
          0.78,
          0,
          1.44,
          0.55,
          new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.58, roughness: 0.15 }),
          doorPanel
        );
        // Stainless steel door handle (both sides)
        this.addBox(0.18, 0.18, 0.05, 0, 1.0, 0.96, this.mat(0x94a3b8, 0.25), doorPanel);
        doorPivot.add(doorPanel);
        tagInteractable(doorPivot, {
          id: 'laundry_door',
          kind: 'laundry_door',
          label: 'Buka / Tutup Pintu Masuk Area Laundry',
        });
        this.sideBusinessGroup.add(doorPivot);
        this.interactables.push(doorPivot);
        this.laundryDoorPivot = doorPivot;

        // "PINTU MASUK" sign above Laundry door facing Blok B courtyard (-X local)
        const doorSignTex = makeCanvasTexture(260, 64, (ctx, w, h) => {
          ctx.fillStyle = '#0369a1';
          ctx.beginPath();
          ctx.roundRect(0, 0, w, h, 10);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 24px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('PINTU MASUK', w / 2, h / 2);
        });
        const doorSign = new THREE.Mesh(
          new THREE.PlaneGeometry(1.08, 0.26),
          new THREE.MeshBasicMaterial({ map: doorSignTex, side: THREE.DoubleSide })
        );
        doorSign.rotation.y = -Math.PI / 2;
        doorSign.position.set(-2.61, 2.41, 0.425);
        g.add(doorSign);
      } else {
        this.addBox(0.16, 2.55, 2.2, -1.72, 1.35, 0, this.mat(0xfef3c7, 0.82), g); // left wall
        this.addBox(0.16, 2.45, 2.2, 1.72, 1.3, 0, this.mat(0xfef3c7, 0.85), g); // right wall
      }

      // Roof + front awning (placed in removable roof group for Laundry so Juragan POV inside is 100% clear!)
      const roofGrp = new THREE.Group();
      this.addBox(isLaundry ? 5.3 : 3.95, 0.18, isLaundry ? 3.7 : 2.7, 0, isLaundry ? 2.66 : 2.55, isLaundry ? 0.42 : 0.06, this.mat(accent, 0.65), roofGrp); // roof
      const awning = new THREE.Mesh(new THREE.BoxGeometry(isLaundry ? 5.3 : 3.95, 0.12, 0.95), this.mat(accent, 0.6));
      awning.position.set(0, isLaundry ? 2.48 : 2.38, isLaundry ? 2.46 : 1.52);
      awning.rotation.x = 0.28;
      roofGrp.add(awning);
      g.add(roofGrp);
      if (isLaundry) {
        this.laundryRoofGroup = roofGrp;
      }
      // Warm interior light globes (3 boutique pendant lamps for Laundry Premium!)
      const lampPositions = isLuxLaundry ? [-1.5, 0, 1.5] : [0];
      const lampMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: isLuxLaundry ? 1.35 : 1.0 });
      for (const lx of lampPositions) {
        const globe = new THREE.Mesh(new THREE.SphereGeometry(isLuxLaundry ? 0.12 : 0.14, 10, 8), lampMat);
        globe.position.set(lx, isLaundry ? 2.42 : 2.32, isLaundry ? 0.4 : 0.1);
        g.add(globe);
      }
      // Serving counter facing front yard (+Z)
      const counterZ = isLaundry ? 1.85 : 0.96;
      this.addBox(
        isLaundry ? 4.86 : 3.46,
        0.92,
        0.56,
        0,
        0.52,
        counterZ,
        this.mat(isLuxLaundry ? 0x0f172a : isLaundry ? 0xf8fafc : 0x92400e, isLuxLaundry ? 0.3 : 0.45),
        g
      );
      if (isLaundry) {
        // Luxury marble/gold or standard wood/blue trim on Laundry counter
        this.addBox(4.92, 0.06, 0.62, 0, 0.99, counterZ, this.mat(isLuxLaundry ? 0xfefce8 : 0xd97706, isLuxLaundry ? 0.2 : 0.5), g);
        this.addBox(4.88, 0.14, 0.04, 0, 0.82, counterZ + 0.29, this.mat(isLuxLaundry ? 0xd4af37 : 0x0284c7, isLuxLaundry ? 0.25 : 0.45), g);
        if (isLuxLaundry) {
          // Vertical fluted gold-accent slats across front of luxury counter + QRIS payment stand
          const fluteMat = this.mat(0x334155, 0.35);
          for (let fx = -2.25; fx <= 2.26; fx += 0.3) {
            this.addBox(0.05, 0.62, 0.03, fx, 0.44, counterZ + 0.29, fluteMat, g, false, false);
          }
          // Mini QRIS tabletop stand next to POS
          this.addBox(0.16, 0.22, 0.03, 0.95, 1.13, counterZ + 0.06, this.mat(0xf8fafc, 0.35), g, false, false);
          this.addBox(0.12, 0.12, 0.035, 0.95, 1.14, counterZ + 0.062, this.mat(0x0f172a, 0.4), g, false, false);
        }

        // Realistic POS Cash Register (Mesin Kasir Laundry) on counter right side!
        const posGroup = new THREE.Group();
        posGroup.position.set(1.55, 1.02, counterZ);
        // Cash drawer base + metallic key lock
        this.addBox(0.52, 0.12, 0.4, 0, 0.06, 0, this.mat(0x1e293b, 0.35), posGroup);
        this.addBox(0.46, 0.08, 0.02, 0, 0.06, -0.205, this.mat(0x334155, 0.4), posGroup);
        this.addBox(0.05, 0.04, 0.03, 0, 0.06, -0.215, this.mat(0xcbd5e1, 0.2), posGroup); // key slot
        // Angled touchscreen stand + bezel facing Juragan (-Z)
        this.addBox(0.08, 0.22, 0.08, -0.05, 0.2, 0.04, this.mat(0x0f172a, 0.4), posGroup);
        const screenHousing = new THREE.Group();
        screenHousing.position.set(-0.05, 0.34, 0.02);
        screenHousing.rotation.x = 0.28;
        this.addBox(0.42, 0.28, 0.04, 0, 0, 0, this.mat(0x0f172a, 0.3), screenHousing);
        const posTex = makeCanvasTexture(220, 140, (ctx, w, h) => {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = isLuxLaundry ? '#d4af37' : '#0284c7';
          ctx.fillRect(0, 0, w, 30);
          ctx.fillStyle = isLuxLaundry ? '#0f172a' : '#ffffff';
          ctx.font = 'bold 16px sans-serif';
          ctx.fillText(isLuxLaundry ? 'LAUNDRY PREMIUM' : 'KASIR LAUNDRY', 12, 21);
          ctx.fillStyle = isLuxLaundry ? '#fde047' : '#38bdf8';
          ctx.font = 'bold 22px monospace';
          ctx.fillText(isLuxLaundry ? 'Rp 7.000/pcs' : 'Rp 5.000/pcs', 12, 68);
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(12, 92, 90, 32);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 15px sans-serif';
          ctx.fillText('BAYAR', 32, 113);
        });
        const screenFace = new THREE.Mesh(
          new THREE.PlaneGeometry(0.38, 0.24),
          new THREE.MeshBasicMaterial({ map: posTex })
        );
        screenFace.rotation.y = Math.PI;
        screenFace.position.z = -0.022;
        screenHousing.add(screenFace);
        // Customer-facing mini price display on back of monitor
        const custDisplay = new THREE.Mesh(
          new THREE.PlaneGeometry(0.28, 0.1),
          new THREE.MeshBasicMaterial({ color: 0x0ea5e9 })
        );
        custDisplay.position.set(0, 0.04, 0.022);
        screenHousing.add(custDisplay);
        posGroup.add(screenHousing);
        // Receipt thermal printer + paper slip sticking out
        this.addBox(0.14, 0.11, 0.16, 0.19, 0.175, -0.02, this.mat(0x334155, 0.4), posGroup);
        this.addBox(0.08, 0.09, 0.01, 0.19, 0.25, -0.04, this.mat(0xf8fafc, 0.9), posGroup);
        // Keypad buttons on front
        this.addBox(0.14, 0.03, 0.12, -0.15, 0.135, -0.08, this.mat(0x475569, 0.5), posGroup);
        tagInteractable(posGroup, {
          id: 'side_business',
          kind: 'side_business',
          label: 'Mesin Kasir Laundry (Cek Omset & Antrian · Rp 5.000/pakaian)',
        });
        this.sideBusinessGroup.add(posGroup);
        this.interactables.push(posGroup);

        // Mini tabletop price sign on left of counter
        const priceSignTex = makeCanvasTexture(220, 110, (ctx, w, h) => {
          ctx.fillStyle = isLuxLaundry ? '#0f172a' : '#0369a1';
          ctx.fillRect(0, 0, w, h);
          if (isLuxLaundry) {
            ctx.strokeStyle = '#d4af37';
            ctx.lineWidth = 6;
            ctx.strokeRect(4, 4, w - 8, h - 8);
          }
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 24px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(isLuxLaundry ? 'LAUNDRY PREMIUM' : 'CUCI + SETRIKA', w / 2, 42);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 26px sans-serif';
          ctx.fillText(isLuxLaundry ? 'Rp 7.000 / pcs' : 'Rp 5.000 / pcs', w / 2, 84);
        });
        const priceStand = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.24, 0.05),
          [
            this.mat(0x0369a1, 0.5),
            this.mat(0x0369a1, 0.5),
            this.mat(0x0369a1, 0.5),
            this.mat(0x0369a1, 0.5),
            new THREE.MeshBasicMaterial({ map: priceSignTex }),
            new THREE.MeshBasicMaterial({ map: priceSignTex }),
          ]
        );
        priceStand.position.set(-1.65, 1.14, counterZ);
        g.add(priceStand);
      }
      // Detailed props per business type clearly visible in the open front!
      if (type === 'warung') {
        // Glass food display showcase (etalase warung) + warm bowls + stools!
        this.addBox(1.15, 0.56, 0.42, -0.6, 1.25, 0.95, new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.5 }), g);
        this.addBox(0.32, 0.14, 0.32, -0.82, 1.06, 0.95, this.mat(0xf59e0b, 0.6), g);
        this.addBox(0.32, 0.14, 0.32, -0.38, 1.06, 0.95, this.mat(0xef4444, 0.6), g);
        for (const sx of [-0.95, 0, 0.95]) {
          const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.48, 12), this.mat(0xf97316, 0.7));
          stool.position.set(sx, 0.24, 1.75);
          g.add(stool);
        }
        // Serve lightweight procedural steaming ramen bowls on the Warung counter (removed 7.3MB ramen.glb!)
        {
          const bowlMat = this.mat(0x1e293b, 0.35);
          const brothMat = this.mat(0xd97706, 0.3);
          for (const [rx, rz] of [
            [0.35, 1.0],
            [0.88, 1.0],
          ] as [number, number][]) {
            const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.09, 10), bowlMat);
            bowl.position.set(rx, 1.04, rz);
            const broth = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.01, 10), brothMat);
            broth.position.set(rx, 1.08, rz);
            g.add(bowl, broth);
          }
        }
      } else if (type === 'laundry') {
        // 3 hyper-detailed front-loading commercial washing machines placed tightly side-by-side along back wall!
        const machineXs = [-0.88, 0, 0.88];
        const brushedMetalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.42, roughness: 0.28 });
        const darkRubberMat = this.mat(0x1e293b, 0.88);
        const chromeBezelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.82, roughness: 0.16 });
        machineXs.forEach((wx, mi) => {
          const mg = new THREE.Group();
          mg.position.set(wx, 0.14, -0.92);
          // 4 rubber leveling feet + recessed dark plinth
          for (const fx of [-0.32, 0.32]) {
            for (const fz of [-0.25, 0.25]) {
              const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.045, 10), darkRubberMat);
              foot.position.set(fx, 0.022, fz);
              mg.add(foot);
            }
          }
          this.addBox(0.75, 0.05, 0.61, 0, 0.06, 0, this.mat(0x334155, 0.72), mg);
          // Main enameled appliance cabinet + sleek top worktop lid
          this.addBox(0.78, 0.9, 0.64, 0, 0.53, 0, this.mat(0xf8fafc, 0.22), mg);
          this.addBox(0.79, 0.04, 0.66, 0, 0.99, 0, brushedMetalMat, mg);
          // Side recessed shadow grooves
          this.addBox(0.79, 0.015, 0.02, 0, 0.8, 0.32, this.mat(0xcbd5e1, 0.4), mg);
          // Upper angled commercial control fascia
          this.addBox(0.78, 0.18, 0.045, 0, 0.89, 0.31, this.mat(0x0f172a, 0.32), mg);
          // Detergent & softener dispenser drawer (top-left) with chrome pull handle
          this.addBox(0.23, 0.12, 0.05, -0.24, 0.89, 0.32, brushedMetalMat, mg);
          this.addBox(0.15, 0.022, 0.022, -0.24, 0.89, 0.352, chromeBezelMat, mg);
          // Rotary wash-program dial (top-center) + metallic collar
          const dialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.056, 0.02, 18), chromeBezelMat);
          dialBase.rotation.x = Math.PI / 2;
          dialBase.position.set(0.01, 0.89, 0.338);
          mg.add(dialBase);
          const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.036, 18), this.mat(0x334155, 0.28));
          dial.rotation.x = Math.PI / 2;
          dial.position.set(0.01, 0.89, 0.352);
          mg.add(dial);
          // Digital LED status bar & power button (top-right)
          const ledMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.9,
          });
          const ledScreen = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.075, 0.02), ledMat);
          ledScreen.position.set(0.23, 0.89, 0.338);
          mg.add(ledScreen);
          // Small start/pause button
          const startBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.015, 10), this.mat(0x22c55e, 0.3));
          startBtn.rotation.x = Math.PI / 2;
          startBtn.position.set(0.11, 0.89, 0.34);
          mg.add(startBtn);

          // Heavy chrome outer door bezel + dark rubber door seal gasket + recessed dark drum cavity
          const chromeRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.038, 14, 28), chromeBezelMat);
          chromeRing.position.set(0, 0.46, 0.332);
          mg.add(chromeRing);
          const rubberGasket = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.022, 10, 24), darkRubberMat);
          rubberGasket.position.set(0, 0.46, 0.336);
          mg.add(rubberGasket);
          const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.15, 0.048), chromeBezelMat);
          doorHandle.position.set(0.245, 0.46, 0.355);
          mg.add(doorHandle);
          const cavityBack = new THREE.Mesh(new THREE.CircleGeometry(0.21, 24), this.mat(0x0f172a, 0.45));
          cavityBack.position.set(0, 0.46, 0.326);
          mg.add(cavityBack);

          // Spinning stainless inner drum with baffles + realistic tumbling clothes!
          const drumSpinGroup = new THREE.Group();
          drumSpinGroup.position.set(0, 0.46, 0.338);
          // Stainless perforated back-plate ring
          const drumBack = new THREE.Mesh(
            new THREE.RingGeometry(0.06, 0.19, 20),
            new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.35 })
          );
          drumBack.position.z = -0.008;
          drumSpinGroup.add(drumBack);
          // 3 Stainless drum lifter baffles
          for (let r = 0; r < 3; r++) {
            const ang = (r * Math.PI * 2) / 3;
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.15, 0.018), brushedMetalMat);
            rib.position.set(Math.cos(ang) * 0.13, Math.sin(ang) * 0.13, -0.004);
            rib.rotation.z = ang;
            drumSpinGroup.add(rib);
          }
          const clothesPile = new THREE.Group();
          // Tumbling colorful garments inside drum (t-shirts + denim + towel)
          const clothColors = [0xef4444, 0x2563eb, 0xf59e0b, 0x10b981, 0xec4899];
          clothColors.forEach((col, ci) => {
            const a = (ci * Math.PI * 2) / clothColors.length;
            const garment = new THREE.Mesh(
              new THREE.SphereGeometry(0.062, 10, 8),
              this.mat(col, 0.82)
            );
            garment.scale.set(1.35, 0.72, 0.55);
            garment.position.set(Math.cos(a) * 0.082, Math.sin(a) * 0.082, 0.003);
            garment.rotation.z = a + 0.6;
            clothesPile.add(garment);
          });
          clothesPile.visible = false;
          drumSpinGroup.add(clothesPile);
          mg.add(drumSpinGroup);

          // Swirling translucent water level inside porthole (clean water without foam bubbles!)
          const waterDisc = new THREE.Mesh(
            new THREE.CircleGeometry(0.195, 22, Math.PI, Math.PI),
            new THREE.MeshStandardMaterial({
              color: 0x38bdf8,
              emissive: 0x0284c7,
              emissiveIntensity: 0.25,
              transparent: true,
              opacity: 0.56,
              roughness: 0.12,
            })
          );
          waterDisc.position.set(0, 0.45, 0.352);
          waterDisc.visible = false;
          mg.add(waterDisc);

          // Curved tinted glass porthole cover over drum + water
          const glassDisc = new THREE.Mesh(
            new THREE.CircleGeometry(0.205, 24),
            new THREE.MeshStandardMaterial({
              color: 0xe0f2fe,
              transparent: true,
              opacity: 0.28,
              roughness: 0.06,
              metalness: 0.18,
            })
          );
          glassDisc.position.set(0, 0.46, 0.368);
          mg.add(glassDisc);

          // === TOP TIER: STACKED TUMBLE DRYER (Mesin Pengering Tingkat Atas) ===
          // Stacking bracket trim between bottom washer & top dryer
          this.addBox(0.79, 0.035, 0.65, 0, 1.02, 0, this.mat(0x334155, 0.55), mg);
          // Dryer main cabinet (warm pearl-silver tint to distinguish from bottom washer)
          this.addBox(0.78, 0.86, 0.62, 0, 1.465, -0.005, this.mat(0xf1f5f9, 0.24), mg);
          this.addBox(0.79, 0.035, 0.64, 0, 1.91, -0.005, brushedMetalMat, mg);
          // Dryer upper control fascia (dark slate + warm amber accent)
          this.addBox(0.78, 0.16, 0.045, 0, 1.81, 0.305, this.mat(0x1e293b, 0.32), mg);
          // Heat-vent louvres (top-left of dryer fascia)
          for (let vl = 0; vl < 3; vl++) {
            this.addBox(0.2, 0.018, 0.018, -0.24, 1.845 - vl * 0.034, 0.33, this.mat(0x64748b, 0.45), mg);
          }
          // Dryer heat selector dial (top-center)
          const dryerDial = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.032, 16), this.mat(0xf59e0b, 0.32));
          dryerDial.rotation.x = Math.PI / 2;
          dryerDial.position.set(0.01, 1.81, 0.338);
          mg.add(dryerDial);
          // Dryer digital LED status bar (top-right)
          const dryerLedMat = new THREE.MeshStandardMaterial({
            color: 0x94a3b8,
            emissive: 0x64748b,
            emissiveIntensity: 0.9,
          });
          const dryerLed = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.02), dryerLedMat);
          dryerLed.position.set(0.23, 1.81, 0.332);
          mg.add(dryerLed);

          // Dryer front-loading porthole bezel + rubber seal + handle + dark cavity
          const dryerChromeRing = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.036, 12, 24), chromeBezelMat);
          dryerChromeRing.position.set(0, 1.4, 0.322);
          mg.add(dryerChromeRing);
          const dryerGasket = new THREE.Mesh(new THREE.TorusGeometry(0.198, 0.02, 10, 22), darkRubberMat);
          dryerGasket.position.set(0, 1.4, 0.326);
          mg.add(dryerGasket);
          const dryerHandle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.044), chromeBezelMat);
          dryerHandle.position.set(0.235, 1.4, 0.345);
          mg.add(dryerHandle);
          const dryerCavity = new THREE.Mesh(new THREE.CircleGeometry(0.202, 22), this.mat(0x0f172a, 0.45));
          dryerCavity.position.set(0, 1.4, 0.316);
          mg.add(dryerCavity);

          // Spinning dryer drum + tumbling clothes inside top dryer
          const dryerSpinGroup = new THREE.Group();
          dryerSpinGroup.position.set(0, 1.4, 0.328);
          const dryerBack = new THREE.Mesh(
            new THREE.RingGeometry(0.055, 0.182, 18),
            new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.65, roughness: 0.38 })
          );
          dryerBack.position.z = -0.008;
          dryerSpinGroup.add(dryerBack);
          for (let r = 0; r < 3; r++) {
            const ang = (r * Math.PI * 2) / 3;
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.14, 0.016), brushedMetalMat);
            rib.position.set(Math.cos(ang) * 0.122, Math.sin(ang) * 0.122, -0.004);
            rib.rotation.z = ang;
            dryerSpinGroup.add(rib);
          }
          const dryerClothesPile = new THREE.Group();
          clothColors.forEach((col, ci) => {
            const a = (ci * Math.PI * 2) / clothColors.length;
            const garment = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), this.mat(col, 0.82));
            garment.scale.set(1.32, 0.72, 0.54);
            garment.position.set(Math.cos(a) * 0.078, Math.sin(a) * 0.078, 0.003);
            garment.rotation.z = a + 0.5;
            dryerClothesPile.add(garment);
          });
          dryerClothesPile.visible = false;
          dryerSpinGroup.add(dryerClothesPile);
          mg.add(dryerSpinGroup);

          // Warm amber heat glow disc inside top dryer while drying
          const dryerGlowDisc = new THREE.Mesh(
            new THREE.CircleGeometry(0.19, 20),
            new THREE.MeshStandardMaterial({
              color: 0xfb923c,
              emissive: 0xf97316,
              emissiveIntensity: 0.65,
              transparent: true,
              opacity: 0.34,
              roughness: 0.15,
            })
          );
          dryerGlowDisc.position.set(0, 1.4, 0.344);
          dryerGlowDisc.visible = false;
          mg.add(dryerGlowDisc);

          // Curved glass porthole cover on top dryer
          const dryerGlass = new THREE.Mesh(
            new THREE.CircleGeometry(0.198, 22),
            new THREE.MeshStandardMaterial({
              color: 0xffedd5,
              transparent: true,
              opacity: 0.24,
              roughness: 0.06,
              metalness: 0.16,
            })
          );
          dryerGlass.position.set(0, 1.4, 0.358);
          mg.add(dryerGlass);

          const badge = makeBadgeSprite(`M${mi + 1}`, '#64748b');
          badge.scale.set(0.38, 0.38, 1);
          badge.position.set(0, 2.22, 0.12);
          mg.add(badge);

          tagInteractable(mg, {
            id: `laundry_machine_${mi}`,
            kind: 'laundry_machine',
            laundryIndex: mi,
            label: `Mesin Cuci & Pengering #${mi + 1}`,
          });
          this.sideBusinessGroup.add(mg);
          this.interactables.push(mg);
          this.laundryMachines.push({
            group: mg,
            drumSpinGroup,
            clothesPile,
            waterDisc,
            dryerSpinGroup,
            dryerClothesPile,
            dryerGlowDisc,
            dryerLedMat,
            baseX: wx,
            ledMat,
            badge,
            lastBadgeKey: `M${mi + 1}|#64748b`,
          });
        });
        this.sideBusinessGroup.add(this.laundryCustomersGroup);
      } else {
        // Colorful snack & beverage shelves on back wall + counter!
        for (const sy of [0.75, 1.35, 1.9]) {
          this.addBox(3.0, 0.08, 0.38, 0, sy, -0.82, this.mat(0x16a34a, 0.6), g);
          for (const px of [-1.1, -0.55, 0, 0.55, 1.1]) {
            const cols = [0xef4444, 0xf59e0b, 0x3b82f6, 0xec4899, 0x22c55e];
            this.addBox(0.26, 0.32, 0.22, px, sy + 0.2, -0.82, this.mat(cols[Math.abs(Math.round(px * 2)) % cols.length], 0.55), g);
          }
        }
      }
      const signTex = makeCanvasTexture(480, 112, (ctx, w, h) => {
        ctx.fillStyle = '#' + accent.toString(16).padStart(6, '0');
        ctx.beginPath();
        ctx.roundRect(0, 0, w, h, 14);
        ctx.fill();
        ctx.strokeStyle = isLuxLaundry ? '#d4af37' : '#ffffff';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.roundRect(5, 5, w - 10, h - 10, 10);
        ctx.stroke();
        ctx.fillStyle = isLuxLaundry ? '#fde047' : '#ffffff';
        ctx.font = 'bold 30px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isLuxLaundry ? '★ LAUNDRY PREMIUM ★' : title, w / 2, isLaundry ? h / 2 - 12 : h / 2 + 2);
        if (isLaundry) {
          ctx.fillStyle = isLuxLaundry ? '#e2e8f0' : '#bae6fd';
          ctx.font = 'bold 17px sans-serif';
          ctx.fillText(isLuxLaundry ? 'DRY CLEAN · STEAM IRON · PARFUM MEWAH' : 'CUCI · KERING · SETRIKA · WANGI', w / 2, h / 2 + 24);
        }
      });
      if (isLaundry) {
        // 3D Illuminated Neon Lightbox Signboard with mounting brackets (not a flat paper plane!)
        const boxFrameMat = this.mat(isLuxLaundry ? 0xd4af37 : 0x1e293b, isLuxLaundry ? 0.25 : 0.45);
        const signFaceMat = new THREE.MeshBasicMaterial({ map: signTex });
        const neonBox = new THREE.Mesh(
          new THREE.BoxGeometry(3.85, 0.9, 0.22),
          [boxFrameMat, boxFrameMat, boxFrameMat, boxFrameMat, signFaceMat, boxFrameMat]
        );
        neonBox.position.set(0, 3.16, 2.18);
        g.add(neonBox);
        // Steel mounting posts holding the lightbox onto the roof
        this.addBox(0.08, 0.22, 0.08, -1.4, 2.74, 2.18, boxFrameMat, g, false, false);
        this.addBox(0.08, 0.22, 0.08, 1.4, 2.74, 2.18, boxFrameMat, g, false, false);
      } else {
        const signMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(3.4, 0.78),
          new THREE.MeshBasicMaterial({ map: signTex, transparent: true })
        );
        signMesh.position.set(0, 2.95, 1.25);
        g.add(signMesh);
      }

      if (type !== 'laundry') {
        tagInteractable(g, {
          id: 'side_business',
          kind: 'side_business',
          label: `Kelola ${title}`,
        });
      }
    }
    this.sideBusinessGroup.add(g);
    if (type === 'warung') {
      this.sideBusinessGroup.add(this.warungCustomersGroup);
    }
    if (type !== 'laundry') {
      this.interactables.push(g);
    }
  }

  public setElevatorTargetFloor(floor: 1 | 2) {
    this.elevatorTargetY = floor === 2 ? FLOOR2_Y : 0;
    this.elevatorDoorHoldTimer = 1.9;
  }

  private buildLuxuryElevator(floor2Y: number) {
    const g = this.elevatorGroup;
    g.visible = false;
    g.position.set(7.25, 0, -4.05);
    // Floor 1 tiled elevator lobby apron (covers grass cleanly between Blok A & Blok B porches)
    const lobbyTileMat = this.mat(0xffffff, 0.3, makeWarmFloorTexture('#f5f2ec', '#eae4da', '#d6cec2', 4, 4));
    this.addBox(2.95, 0.1, 3.45, 0, 0.05, 1.55, lobbyTileMat, g, false, true);
    const frameMat = this.mat(0x1e293b, 0.35);
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.65 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      roughness: 0.12,
      metalness: 0.25,
      transparent: true,
      opacity: 0.34,
    });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.55 });
    const ledWarm = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const shaftH = floor2Y + 3.35;
    for (const sx of [-0.96, 0.96]) {
      for (const sz of [-0.82, 0.82]) {
        this.addBox(0.14, shaftH, 0.14, sx, shaftH / 2, sz, frameMat, g);
      }
    }
    this.addBox(2.08, 0.24, 1.8, 0, shaftH + 0.1, 0, frameMat, g);
    this.addBox(2.12, 0.07, 1.84, 0, shaftH - 0.04, 0, goldMat, g);
    this.addBox(1.92, shaftH, 0.12, 0, shaftH / 2, -0.82, frameMat, g);
    this.addBox(0.05, shaftH - 0.2, 1.56, -0.96, shaftH / 2, 0, glassMat, g, false, false);
    this.addBox(0.05, shaftH - 0.2, 1.56, 0.96, shaftH / 2, 0, glassMat, g, false, false);

    const liftSignTex = makeCanvasTexture(220, 72, (ctx, w, h) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 5;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('▲ LIFT ▼', w / 2, 48);
    });
    const liftSignMat = new THREE.MeshStandardMaterial({
      map: liftSignTex,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.25,
      roughness: 0.35,
    });

    for (const f of [
      { floor: 1 as const, baseY: 0, id: 'elevator_f1', label: 'Naik Lift ke Lantai 2' },
      { floor: 2 as const, baseY: floor2Y, id: 'elevator_f2', label: 'Turun Lift ke Lantai 1' },
    ]) {
      this.addBox(2.04, 0.16, 1.8, 0, f.baseY + 0.08, 0, frameMat, g);
      this.addBox(2.04, 0.28, 0.16, 0, f.baseY + 2.48, 0.82, frameMat, g);
      this.addBox(1.56, 0.06, 0.18, 0, f.baseY + 2.34, 0.82, goldMat, g);
      const doorL = this.addBox(0.68, 2.16, 0.07, -0.36, f.baseY + 1.24, 0.81, doorMat, g);
      const doorR = this.addBox(0.68, 2.16, 0.07, 0.36, f.baseY + 1.24, 0.81, doorMat, g);
      this.elevatorDoors.push({ floor: f.floor, baseY: f.baseY, doorL, doorR, open: 0 });
      const panel = this.addBox(0.2, 0.38, 0.08, 0.84, f.baseY + 1.28, 0.88, frameMat, g);
      this.addBox(0.08, 0.08, 0.04, 0.84, f.baseY + 1.35, 0.93, ledWarm, g, false, false);
      this.addBox(0.08, 0.08, 0.04, 0.84, f.baseY + 1.21, 0.93, ledWarm, g, false, false);
      const signFace = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.38), liftSignMat);
      signFace.position.set(0, f.baseY + 2.52, 0.91);
      g.add(signFace);

      const info = { kind: 'elevator' as const, id: f.id, label: f.label };
      tagInteractable(doorL, info);
      tagInteractable(doorR, info);
      tagInteractable(panel, info);
      this.interactables.push(doorL, doorR, panel);
    }

    const cabin = new THREE.Group();
    this.addBox(1.66, 0.14, 1.48, 0, 0.18, 0, goldMat, cabin);
    this.addBox(1.66, 0.12, 1.48, 0, 2.26, 0, frameMat, cabin);
    this.addBox(1.3, 0.05, 1.1, 0, 2.19, 0, ledWarm, cabin, false, false);
    this.addBox(1.6, 2.02, 0.04, 0, 1.22, 0.72, glassMat, cabin, false, false);
    g.add(cabin);
    this.elevatorCabinGroup = cabin;

    this.scene.add(g);
    this.colliders.push({
      minX: 6.22,
      maxX: 8.28,
      minZ: -4.96,
      maxZ: -3.14,
      floor: 1,
      requireBlockB: true,
    });
  }

  private syncYardDecor3D(state: GameState) {
    if (this.motorCanopyGroup) {
      this.motorCanopyGroup.visible = false;
    }

    const wantGazebo = Boolean(state.yardDecor?.gazebo_taman);
    if (wantGazebo && !this.gazeboTamanGroup) {
      const g = new THREE.Group();
      g.position.set(-5.15, 0, 2.8);
      const wood = this.mat(0x92400e, 0.78);
      const darkWood = this.mat(0x5c2b0e, 0.8);
      const thatch = this.mat(0xb45309, 0.88);
      this.addBox(2.4, 0.24, 2.4, 0, 0.12, 0, darkWood, g);
      for (const px of [-1.05, 1.05]) {
        for (const pz of [-1.05, 1.05]) {
          this.addBox(0.11, 2.15, 0.11, px, 1.2, pz, wood, g);
        }
      }
      const benchBack = this.addBox(2.0, 0.08, 0.45, 0, 0.52, -0.85, wood, g);
      const benchFront = this.addBox(2.0, 0.08, 0.45, 0, 0.52, 0.85, wood, g);
      const tableMesh = this.addBox(0.9, 0.42, 0.65, 0, 0.44, 0, darkWood, g);
      const gazeboSeatInfo = { kind: 'garden_bench' as const, id: 'gazebo_taman', label: 'Duduk Santai di Gazebo' };
      tagInteractable(benchBack, gazeboSeatInfo);
      tagInteractable(benchFront, gazeboSeatInfo);
      tagInteractable(tableMesh, gazeboSeatInfo);
      this.interactables.push(benchBack, benchFront, tableMesh);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.05, 0.95, 4), thatch);
      roof.position.set(0, 2.7, 0);
      roof.rotation.y = Math.PI / 4;
      g.add(roof);
      this.scene.add(g);
      this.gazeboTamanGroup = g;
      this.colliders.push({ minX: -6.35, maxX: -3.95, minZ: 1.6, maxZ: 4.0, floor: 1, requireGazebo: true });
    }
    if (this.gazeboTamanGroup) this.gazeboTamanGroup.visible = wantGazebo;
  }

  private syncDramaBadge3D(state: GameState) {
    const drama = state.activeDrama && !state.activeDrama.resolved ? state.activeDrama : null;
    if (!drama) {
      if (this.dramaBadgeSprite) this.dramaBadgeSprite.visible = false;
      return;
    }
    if (!this.dramaBadgeSprite) {
      this.dramaBadgeSprite = makeBadgeSprite('DRAMA!', '#dc2626');
      this.dramaBadgeSprite.scale.set(0.85, 0.85, 1);
      this.scene.add(this.dramaBadgeSprite);
    }
    const rv = this.rooms[drama.roomIndex];
    if (rv) {
      const pos = rv.tenantRig?.group.position;
      if (pos && rv.tenantRig?.group.parent === this.scene) {
        this.dramaBadgeBaseY = pos.y + 2.45;
        this.dramaBadgeSprite.position.set(pos.x, this.dramaBadgeBaseY, pos.z);
      } else {
        this.dramaBadgeBaseY = rv.baseY + 2.75;
        this.dramaBadgeSprite.position.set(rv.centerX, this.dramaBadgeBaseY, -3.2);
      }
      this.dramaBadgeSprite.visible = true;
    }
  }

  private syncWarungTendaVisual(_state: GameState) {
    if (this.warungTendaBuilt === 'open') return;
    this.warungTendaBuilt = 'open';

    if (!this.warungTendaGroup.parent) {
      // Positioned flush at the front grass edge across the street (x=4.7, z=19.5), facing the Kos (-Z)!
      this.warungTendaGroup.position.set(4.7, 0.0, 19.5);
      this.warungTendaGroup.rotation.y = Math.PI;
      this.scene.add(this.warungTendaGroup);
      // Solid collider for Warung Pecel Bu Dewi so Ibu Kos / Bapak Kos never clips through the stall
      this.colliders.push({ minX: 2.85, maxX: 6.55, minZ: 18.25, maxZ: 20.8, floor: 1 });
    }
    this.removeInteractable(this.warungTendaGroup);
    while (this.warungTendaGroup.children.length > 0) {
      removeAndDispose(this.warungTendaGroup, this.warungTendaGroup.children[0]);
    }

    const g = this.warungTendaGroup;

    // === WARUNG TENDA PECEL AYAM BU DEWI (Custom 3D GLB Tent + Bu Dewi GLB!) ===
    const gltfLoader = createGltfLoader();
    gltfLoader.load(
      './models/smooth/warung-pecel-lele.glb',
      (gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const sz = new THREE.Vector3();
        const ctr = new THREE.Vector3();
        box.getSize(sz);
        box.getCenter(ctr);
        const sc = sz.y > 0.01 ? 2.85 / sz.y : 1;
        model.scale.setScalar(sc);
        // Putar 180° agar spanduk tulisan Pecel menghadap jalanan & penggorengan di belakang!
        model.rotation.y = Math.PI;
        model.position.set(ctr.x * sc, -box.min.y * sc, ctr.z * sc);
        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = !this.isAndroidGpu;
            obj.receiveShadow = true;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) {
              const std = mat as THREE.MeshStandardMaterial;
              if (std && std.map) {
                // Flip spanduk "PECEL LELE LAMONGAN" horizontally so it reads left-to-right from the road
                std.map.wrapS = THREE.RepeatWrapping;
                std.map.repeat.x = -1;
                std.map.offset.x = 1;
                std.map.needsUpdate = true;
              }
            }
          }
        });
        g.add(model);
      },
      undefined,
      (err) => logAssetError('Gagal memuat warung-pecel-lele.glb:', err)
    );

    // Warm incandescent hanging bulb under the tent
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.8 })
    );
    bulb.position.set(0, 2.38, 0.25);
    g.add(bulb);

    // Glowing embers marker (toggled 17:00-03:00)
    const embers = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.06, 0.25),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.5, roughness: 0.5 })
    );
    embers.position.set(0.95, 0.92, 0.35);
    embers.name = 'warung_embers';
    g.add(embers);

    // 3D NPC Bu Dewi (Custom Smooth GLB!) — visible 17:00-03:00
    const buDewi = new THREE.Group();
    buDewi.name = 'bu_dewi_npc';
    buDewi.position.set(0.1, 0, -0.35);
    const buBadge = makeBadgeSprite('BU DEWI', '#ea580c');
    buBadge.scale.set(0.62, 0.62, 1);
    buBadge.position.set(0, 2.05, 0);
    buDewi.add(buBadge);
    g.add(buDewi);

    quaterniusChars
      .createAsync({
        gender: 'female',
        outfitStyle: 'batik',
        accessory: 'none',
        skinColor: 0xdba882,
        hairColor: 0x1c1917,
        shirtColor: 0x0f766e,
        pantsColor: 0x1e293b,
        customGlbUrl: './models/smooth/bu-dewi.glb',
        customGlbHeight: 1.62,
      })
      .then((rig) => {
        rig.setWalking(false);
        this.buDewiRig = rig;
        buDewi.add(rig.group);
      })
      .catch((err) => logAssetError('Gagal memuat bu-dewi.glb:', err));

    const closedBadge = makeBadgeSprite('WARUNG TUTUP (17:00-03:00)', '#b91c1c');
    closedBadge.name = 'warung_closed_badge';
    closedBadge.scale.set(1.45, 0.42, 1);
    closedBadge.position.set(0.15, 1.55, 0.42);
    closedBadge.visible = false;
    g.add(closedBadge);

    tagInteractable(g, {
      id: 'warung_tenda',
      kind: 'warung_tenda',
      label: 'Warung Pecel Bu Dewi (Buka 17:00–03:00)',
    });
    this.interactables.push(g);
  }

  private syncWarungVisuals(state: GameState) {
    // Warung Tenda is operated by NPC Bu Dewi across the street (open 17:00 - 03:00); clear any legacy player-warung customers.
    if (this.warungCustomerVisuals.size > 0) {
      for (const [, vis] of this.warungCustomerVisuals.entries()) {
        this.removeInteractable(vis.root);
        this.warungCustomersGroup.remove(vis.root);
      }
      this.warungCustomerVisuals.clear();
    }
    const h = ((state.timeOfDay % 24) + 24) % 24;
    const isOpen = h >= 17 || h < 3;
    const buDewi = this.warungTendaGroup.getObjectByName('bu_dewi_npc');
    if (buDewi) buDewi.visible = isOpen;
    const embers = this.warungTendaGroup.getObjectByName('warung_embers');
    if (embers) embers.visible = isOpen;
    const closedBadge = this.warungTendaGroup.getObjectByName('warung_closed_badge');
    if (closedBadge) closedBadge.visible = !isOpen;
    const tag = this.warungTendaGroup.userData.interactable as { label?: string } | undefined;
    if (tag) {
      tag.label = isOpen
        ? 'Warung Pecel Bu Dewi (Buka · Beli Makan / Titipan)'
        : 'Warung Pecel Bu Dewi (TUTUP · Buka 17:00–03:00)';
    }
  }

  private createLaundryBasketMesh(clean: boolean, clothesCount = 2): THREE.Group {
    const bg = new THREE.Group();
    const count = Math.max(1, Math.min(4, clothesCount));

    if (clean) {
      // FINISHED LAUNDRY KILOAN PACKAGE: neatly ironed & folded crisp garments wrapped in glossy clear laundry plastic + ribbon + "BERSIH ✓" sticker!
      const cleanPalette = [0xf8fafc, 0xbae6fd, 0xd1fae5, 0xfce7f3];
      const stackH = 0.055 * count + 0.04;
      for (let i = 0; i < count; i++) {
        const shirtGrp = new THREE.Group();
        const col = cleanPalette[i % cleanPalette.length];
        const clothMat = this.mat(col, 0.65);
        // Crisp ironed folded torso + tucked sleeves + neat collar
        this.addBox(0.28, 0.048, 0.24, 0, 0, 0, clothMat, shirtGrp);
        this.addBox(0.03, 0.046, 0.16, -0.145, 0, 0.01, clothMat, shirtGrp);
        this.addBox(0.03, 0.046, 0.16, 0.145, 0, 0.01, clothMat, shirtGrp);
        this.addBox(0.1, 0.012, 0.045, 0, 0.026, -0.075, this.mat(0xffffff, 0.5), shirtGrp);
        shirtGrp.position.set(0, 0.045 + i * 0.052, 0);
        bg.add(shirtGrp);
      }
      // Glossy clear plastic laundry wrap enclosing the neat stack!
      const plasticWrap = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, stackH + 0.04, 0.3),
        new THREE.MeshStandardMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0.38,
          roughness: 0.08,
          metalness: 0.12,
        })
      );
      plasticWrap.position.y = stackH / 2 + 0.03;
      bg.add(plasticWrap);
      // Gathered plastic top knot + sky-blue laundry ribbon tie
      const knot = new THREE.Mesh(
        new THREE.ConeGeometry(0.07, 0.09, 10),
        new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.52, roughness: 0.1 })
      );
      knot.position.y = stackH + 0.085;
      bg.add(knot);
      const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.012, 8, 16), this.mat(0x0284c7, 0.35));
      ribbon.rotation.x = Math.PI / 2;
      ribbon.position.y = stackH + 0.055;
      bg.add(ribbon);
      // White "LAUNDRY BERSIH ✓" sticker label on top of plastic package
      this.addBox(0.14, 0.008, 0.09, 0, stackH + 0.052, 0.04, this.mat(0xffffff, 0.5), bg);
      this.addBox(0.11, 0.01, 0.02, 0, stackH + 0.054, 0.025, this.mat(0x0284c7, 0.4), bg);
      this.addBox(0.09, 0.01, 0.015, 0, stackH + 0.054, 0.055, this.mat(0x16a34a, 0.4), bg);
      return bg;
    }

    // DIRTY LAUNDRY HAMPER: ventilated woven basket overflowing with crumpled, mismatched worn clothes & sleeves hanging out!
    const tub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.175, 0.23, 14),
      this.mat(0xd97706, 0.68)
    );
    tub.position.y = 0.115;
    bg.add(tub);
    // Horizontal basket weave bands
    for (const wy of [0.07, 0.15]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.2 + wy * 0.18, 0.009, 6, 16), this.mat(0xb45309, 0.72));
      band.rotation.x = Math.PI / 2;
      band.position.y = wy;
      bg.add(band);
    }
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.238, 0.018, 8, 18),
      this.mat(0xb45309, 0.55)
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.23;
    bg.add(rim);
    // Side carry handles
    for (const sx of [-0.24, 0.24]) {
      this.addBox(0.032, 0.052, 0.095, sx, 0.23, 0, this.mat(0xfef3c7, 0.6), bg);
    }

    // Crumpled dirty clothes stuffed inside & overflowing rim (muted worn shirt, denim jeans, stained tee)
    const dirtyPalette = [0xb91c1c, 0x1d4ed8, 0xa16207, 0x6d28d9];
    for (let i = 0; i < count; i++) {
      const messyGrp = new THREE.Group();
      const col = dirtyPalette[i % dirtyPalette.length];
      const clothMat = this.mat(col, 0.92);
      // Rumpled cloth lump
      const lump = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), clothMat);
      lump.scale.set(1.32, 0.52, 1.15);
      messyGrp.add(lump);
      // Hanging wrinkled sleeve / pant leg flopping over edge
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.032, 0.14), clothMat);
      sleeve.position.set(i % 2 === 0 ? 0.12 : -0.12, -0.015, 0.07);
      sleeve.rotation.set(0.35, i % 2 === 0 ? -0.4 : 0.4, i % 2 === 0 ? -0.25 : 0.25);
      messyGrp.add(sleeve);
      // Subtle brownish dust/stain patch on dirty garment
      const stain = new THREE.Mesh(new THREE.CircleGeometry(0.032, 8), this.mat(0x78350f, 0.95));
      stain.rotation.x = -Math.PI / 2;
      stain.position.set((i % 2 === 0 ? -0.04 : 0.04), 0.062, 0.02);
      messyGrp.add(stain);

      messyGrp.position.set(
        (i % 2 === 0 ? -0.035 : 0.035),
        0.235 + i * 0.056,
        (i % 2 === 0 ? 0.025 : -0.025)
      );
      messyGrp.rotation.set(
        (i % 2 === 0 ? 0.14 : -0.11),
        (i - 1) * 0.42,
        (i % 2 === 0 ? -0.12 : 0.12)
      );
      bg.add(messyGrp);
    }
    return bg;
  }

  private setSpriteBadge(sprite: THREE.Sprite, text: string, bg: string) {
    const fresh = makeBadgeSprite(text, bg);
    const oldMat = sprite.material as THREE.SpriteMaterial;
    oldMat.map?.dispose();
    oldMat.dispose();
    sprite.material = fresh.material;
  }

  private syncLaundryVisuals(state: GameState) {
    // 1. Player held laundry basket
    if (!this.playerLaundryBasket) {
      const holder = new THREE.Group();
      holder.position.set(0, 0.86, 0.34);
      const dirty = this.createLaundryBasketMesh(false);
      const clean = this.createLaundryBasketMesh(true);
      holder.add(dirty);
      holder.add(clean);
      holder.visible = false;
      this.playerRoot.add(holder);
      this.playerLaundryBasket = holder;
      this.playerBasketDirtyGroup = dirty;
      this.playerBasketCleanGroup = clean;
    }
    const held = state.laundry?.held ?? null;
    const carryingPkg = Boolean(state.ojolOrder?.active && state.ojolOrder.pickedUp && !state.ojolOrder.placedAtDoor);
    const carryingKresek = Boolean(state.buDewiOrder && state.buDewiOrder.pickedUp && !state.buDewiOrder.placedAtDoor);
    if (!this.playerCarryPkgGroup) {
      const pg = new THREE.Group();
      pg.position.set(0, 0.84, 0.32);
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.22, 0.26),
        this.mat(0xd99b52, 0.82)
      );
      pg.add(box);
      const tape = new THREE.Mesh(
        new THREE.BoxGeometry(0.33, 0.035, 0.06),
        this.mat(0x92400e, 0.7)
      );
      tape.position.y = 0.095;
      pg.add(tape);
      const label = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.01, 0.09),
        this.mat(0xf8fafc, 0.5)
      );
      label.position.set(0.06, 0.112, 0.05);
      pg.add(label);
      pg.visible = false;
      this.playerRoot.add(pg);
      this.playerCarryPkgGroup = pg;
    }
    this.playerCarryPkgGroup.visible = carryingPkg && !held;
    if (this.playerCarryPkgGroup.visible) {
      // Rain: right hand holds umbrella, left hand holds package slightly on the left; Dry: both hands center!
      const isRainCarry = state.weather === 'rain' && this.playerRoot.position.z > -3.15;
      this.playerCarryPkgGroup.position.set(isRainCarry ? 0.16 : 0, 0.84, 0.32);
    }

    const buildKresekMesh = () => {
      const kg = new THREE.Group();
      const bagMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        roughness: 0.42,
        metalness: 0.05,
        transparent: true,
        opacity: 0.92,
      });
      const knotMat = this.mat(0xdc2626, 0.45);
      const boxMat = this.mat(0xf8fafc, 0.72);
      // Lower bulging plastic bag body
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.145, 0.24, 10), bagMat);
      body.position.y = 0.12;
      body.scale.set(1.08, 1.0, 0.78);
      kg.add(body);
      // Subtle white styrofoam meal box silhouette visible inside
      const styro = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.14), boxMat);
      styro.position.y = 0.08;
      kg.add(styro);
      // Tied plastic bag neck & handles on top
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.075, 0.06, 8), knotMat);
      neck.position.y = 0.255;
      kg.add(neck);
      const handleL = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.011, 6, 10, Math.PI), bagMat);
      handleL.position.set(-0.025, 0.29, 0);
      handleL.rotation.z = 0.25;
      kg.add(handleL);
      const handleR = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.011, 6, 10, Math.PI), bagMat);
      handleR.position.set(0.025, 0.29, 0);
      handleR.rotation.z = -0.25;
      kg.add(handleR);
      return kg;
    };

    if (!this.playerCarryKresekGroup) {
      const kg = buildKresekMesh();
      kg.position.set(0.24, 0.66, 0.28);
      kg.visible = false;
      this.playerRoot.add(kg);
      this.playerCarryKresekGroup = kg;
    }
    this.playerCarryKresekGroup.visible = carryingKresek && !held && !carryingPkg;
    if (this.playerCarryKresekGroup.visible) {
      // Rain: right hand (-X) holds umbrella, left hand (+X) holds kresek bag cleanly!
      const isRainKresek = state.weather === 'rain' && this.playerRoot.position.z > -3.15;
      this.playerCarryKresekGroup.position.set(isRainKresek ? 0.24 : 0.0, 0.68, 0.30);
    }

    if (!this.doorDroppedKresekGroup) {
      const dkg = buildKresekMesh();
      dkg.visible = false;
      this.scene.add(dkg);
      this.doorDroppedKresekGroup = dkg;
    }
    const showDoorKresek = Boolean(state.buDewiOrder && state.buDewiOrder.placedAtDoor);
    if (showDoorKresek && state.buDewiOrder) {
      const targetRv = this.rooms[state.buDewiOrder.roomIndex];
      if (targetRv) {
        this.doorDroppedKresekGroup.position.set(targetRv.centerX - 0.56, targetRv.baseY + 0.16, -3.12);
        this.doorDroppedKresekGroup.visible = true;
      } else {
        this.doorDroppedKresekGroup.visible = false;
      }
    } else {
      this.doorDroppedKresekGroup.visible = false;
    }

    if (!this.doorDroppedPkgGroup) {
      const dg = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.24, 0.28),
        this.mat(0xd99b52, 0.82)
      );
      box.position.y = 0.12;
      dg.add(box);
      const tape = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 0.035, 0.065),
        this.mat(0x92400e, 0.7)
      );
      tape.position.y = 0.225;
      dg.add(tape);
      const label = new THREE.Mesh(
        new THREE.BoxGeometry(0.13, 0.01, 0.09),
        this.mat(0xf8fafc, 0.5)
      );
      label.position.set(0.06, 0.242, 0.05);
      dg.add(label);
      dg.visible = false;
      this.scene.add(dg);
      this.doorDroppedPkgGroup = dg;
    }
    const showDoorPkg = Boolean(state.ojolOrder?.active && state.ojolOrder.placedAtDoor);
    if (showDoorPkg) {
      const targetRv = this.rooms[state.ojolOrder.roomIndex];
      if (targetRv) {
        this.doorDroppedPkgGroup.position.set(targetRv.centerX + 0.56, targetRv.baseY + 0.16, -3.12);
        this.doorDroppedPkgGroup.visible = true;
      } else {
        this.doorDroppedPkgGroup.visible = false;
      }
    } else {
      this.doorDroppedPkgGroup.visible = false;
    }

    this.playerLaundryBasket.visible = Boolean(held);
    this.playerRig?.setCarrying(Boolean(held) || carryingPkg || carryingKresek);
    if (held && this.playerBasketDirtyGroup && this.playerBasketCleanGroup) {
      this.playerBasketDirtyGroup.visible = !held.clean;
      this.playerBasketCleanGroup.visible = held.clean;
    }

    if (state.sideBusiness !== 'laundry' || !state.laundry) return;
    const laundry = state.laundry;

    // 2. Sync 3 stacked washer (bottom) + dryer (top) machines
    laundry.machines.forEach((m, i) => {
      const vm = this.laundryMachines[i];
      if (!vm) return;
      const inBottom = m.status === 'prep_wash' || m.status === 'washing' || m.status === 'washed';
      const inTop = m.status === 'drying' || m.status === 'done';
      vm.clothesPile.visible = inBottom;
      vm.dryerClothesPile.visible = inTop;

      let badgeText = `M${i + 1}`;
      let badgeBg = '#64748b';
      if (m.status === 'idle') {
        vm.ledMat.color.setHex(0x94a3b8);
        vm.ledMat.emissive.setHex(0x64748b);
        vm.dryerLedMat.color.setHex(0x94a3b8);
        vm.dryerLedMat.emissive.setHex(0x64748b);
        badgeText = held && !held.clean ? 'ISI' : `M${i + 1}`;
        badgeBg = held && !held.clean ? '#0284c7' : '#64748b';
      } else if (m.status === 'prep_wash') {
        vm.ledMat.color.setHex(0xfbbf24);
        vm.ledMat.emissive.setHex(0xd97706);
        vm.dryerLedMat.color.setHex(0x94a3b8);
        vm.dryerLedMat.emissive.setHex(0x64748b);
        badgeText = 'SABUN';
        badgeBg = '#d97706';
      } else if (m.status === 'washing') {
        vm.ledMat.color.setHex(0x38bdf8);
        vm.ledMat.emissive.setHex(0x0284c7);
        vm.dryerLedMat.color.setHex(0x94a3b8);
        vm.dryerLedMat.emissive.setHex(0x64748b);
        const pct = Math.min(99, Math.round(m.progress * 100));
        badgeText = `C ${pct}%`;
        badgeBg = '#0284c7';
      } else if (m.status === 'washed') {
        vm.ledMat.color.setHex(0x4ade80);
        vm.ledMat.emissive.setHex(0x16a34a);
        vm.dryerLedMat.color.setHex(0xfbbf24);
        vm.dryerLedMat.emissive.setHex(0xd97706);
        badgeText = 'ATAS↑';
        badgeBg = '#ea580c';
      } else if (m.status === 'drying') {
        vm.ledMat.color.setHex(0x94a3b8);
        vm.ledMat.emissive.setHex(0x64748b);
        vm.dryerLedMat.color.setHex(0xfb923c);
        vm.dryerLedMat.emissive.setHex(0xea580c);
        const pct = Math.min(99, Math.round(m.progress * 100));
        badgeText = `K ${pct}%`;
        badgeBg = '#ea580c';
      } else {
        vm.ledMat.color.setHex(0x94a3b8);
        vm.ledMat.emissive.setHex(0x64748b);
        vm.dryerLedMat.color.setHex(0x4ade80);
        vm.dryerLedMat.emissive.setHex(0x16a34a);
        badgeText = 'OK!';
        badgeBg = '#16a34a';
      }
      const key = `${badgeText}|${badgeBg}`;
      if (vm.lastBadgeKey !== key) {
        vm.lastBadgeKey = key;
        this.setSpriteBadge(vm.badge, badgeText, badgeBg);
      }
    });

    // 3. Sync active laundry customers (walking in with dirty laundry & walking away carrying clean packaged laundry!)
    const activeIds = new Set(laundry.customers.map((c) => c.id));
    for (const [cid, vis] of this.laundryCustomerVisuals.entries()) {
      if (!activeIds.has(cid)) {
        this.removeInteractable(vis.root);
        const laundryClosed = state.timeOfDay < 8 || state.timeOfDay >= 18;
        if (laundryClosed) {
          // Laundry closed: customer leaves empty-handed / with unwashed clothes saying "Yah tutup, besok lagi deh"
          const closedTex = makeCanvasTexture(380, 74, (ctx, w, h) => {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
            ctx.beginPath();
            ctx.roundRect(4, 4, w - 8, h - 14, 18);
            ctx.fill();
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.fillStyle = '#fef3c7';
            ctx.font = 'bold 24px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('Yah tutup, besok lagi deh', w / 2, (h - 8) / 2);
          });
          vis.badge.material.map?.dispose();
          vis.badge.material.map = closedTex;
          vis.badge.material.needsUpdate = true;
          vis.badge.scale.set(2.35, 0.48, 1);
          vis.badge.position.y = 2.28;
          vis.rig?.setCarrying(vis.basket.visible);
        } else {
          // Swap held basket to clean plastic-wrapped laundry package & walk customer away toward Blok B gate!
          vis.root.remove(vis.basket);
          const cleanPkg = this.createLaundryBasketMesh(true, vis.clothesCount);
          cleanPkg.position.set(0, 0.86, 0.34);
          vis.root.add(cleanPkg);
          this.setSpriteBadge(vis.badge, '✓', '#16a34a');
          vis.rig?.setCarrying(true);
        }
        vis.rig?.setWalking(true);
        this.departingLaundryCustomers.push({
          root: vis.root,
          rig: vis.rig,
          exitX: 2.2,
          exitZ: 5.8,
        });
        this.laundryCustomerVisuals.delete(cid);
      }
    }

    // Side-by-side queue in front of expanded laundry counter (mengantri ke samping!)
    const slotXs = [-1.55, 0, 1.55];
    laundry.customers.forEach((cust, idx) => {
      const sx = slotXs[idx % slotXs.length];
      let vis = this.laundryCustomerVisuals.get(cust.id);
      if (!vis) {
        const root = new THREE.Group();
        // Spawn near Blok B front gate so customer visibly walks in carrying dirty laundry to join the queue!
        root.position.set(1.9 + idx * 0.45, 0, 5.4);
        root.rotation.y = Math.PI;
        const basket = this.createLaundryBasketMesh(false, cust.clothesCount);
        basket.position.set(0, 0.86, 0.34);
        root.add(basket);
        const badge = makeBadgeSprite(`${cust.clothesCount}PCS`, '#f97316');
        badge.scale.set(0.62, 0.62, 1);
        badge.position.set(0, 2.15, 0);
        root.add(badge);
        // Invisible click hitbox so customer is always easy to click/tap even while rig loads
        const hit = new THREE.Mesh(
          new THREE.BoxGeometry(0.75, 1.75, 0.75),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hit.position.y = 0.9;
        root.add(hit);
        this.laundryCustomersGroup.add(root);
        vis = {
          root,
          rig: null,
          basket,
          badge,
          lastBadgeKey: `${cust.clothesCount}PCS|#f97316`,
          targetX: sx,
          targetZ: 2.95,
          clothesCount: cust.clothesCount,
        };
        this.laundryCustomerVisuals.set(cust.id, vis);
        this.interactables.push(root);

        const custGlb = pickDynamicTenantGlb(cust.name, cust.isFemale);
        void quaterniusChars
          .createAsync({
            gender: cust.isFemale ? 'female' : 'male',
            shirtColor: cust.shirtColor,
            pantsColor: cust.pantsColor,
            skinColor: cust.skinColor,
            hairColor: cust.hairColor,
            outfitStyle: 'polo',
            customGlbUrl: custGlb.url,
            customGlbHeight: custGlb.height,
          })
          .then((rig) => {
            if (!this.laundryCustomerVisuals.has(cust.id)) return;
            rig.setWalking(true);
            rig.setCarrying(cust.status === 'waiting_dropoff');
            rig.setUmbrella(this.isRaining, 0x0ea5e9);
            root.add(rig.group);
            vis!.rig = rig;
            tagInteractable(root, {
              id: `laundry_customer_${cust.id}`,
              kind: 'laundry_customer',
              laundryIndex: idx,
              label: `Pelanggan Laundry: ${cust.name} (${cust.clothesCount} pakaian)`,
            });
          });
      }
      vis.targetX = sx;
      vis.targetZ = 2.95;
      vis.clothesCount = cust.clothesCount;
      vis.basket.visible = cust.status === 'waiting_dropoff';
      vis.rig?.setCarrying(cust.status === 'waiting_dropoff');
      const readyToHandBack = Boolean(held && held.clean && held.customerId === cust.id);
      const bText = readyToHandBack
        ? 'BAYAR'
        : cust.status === 'waiting_dropoff'
        ? `${cust.clothesCount}PCS`
        : 'TUNGGU';
      const bColor = readyToHandBack
        ? '#16a34a'
        : cust.status === 'waiting_dropoff'
        ? '#f97316'
        : '#64748b';
      const bKey = `${bText}|${bColor}`;
      if (vis.lastBadgeKey !== bKey) {
        vis.lastBadgeKey = bKey;
        this.setSpriteBadge(vis.badge, bText, bColor);
      }
      tagInteractable(vis.root, {
        id: `laundry_customer_${cust.id}`,
        kind: 'laundry_customer',
        laundryIndex: idx,
        label: readyToHandBack
          ? `Serahkan cucian bersih ke ${cust.name} (+Rp ${(cust.clothesCount * 5_000).toLocaleString('id-ID')})`
          : cust.status === 'waiting_dropoff'
          ? `Terima ${cust.clothesCount} pakaian dari ${cust.name}`
          : `${cust.name} menunggu cucian (${cust.clothesCount} pakaian)`,
      });
    });
  }

  private createUmbrella(canopyHex: number): THREE.Group {
    const g = new THREE.Group();
    const poleMat = this.mat(0x334155, 0.35);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.92, 8), poleMat);
    pole.position.set(0.24, 1.56, 0.14);
    g.add(pole);
    // Dome canopy
    const canopyMat = new THREE.MeshStandardMaterial({
      color: canopyHex,
      roughness: 0.5,
      side: THREE.DoubleSide,
    });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.44),
      canopyMat
    );
    dome.position.set(0.24, 1.56, 0.14);
    dome.scale.set(1, 0.82, 1);
    dome.castShadow = true;
    g.add(dome);
    // Top finial tip
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.1, 8), poleMat);
    tip.position.set(0.24, 2.09, 0.14);
    g.add(tip);
    g.visible = false;
    return g;
  }

  private buildRainSystem() {
    const count = this.isMobileGpu ? 650 : 1150;
    const positions = new Float32Array(count * 6); // 2 vertices per streak
    const vels = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.32) * 54; // covers Blok A, Blok B, & road
      const ry = Math.random() * 14 + 0.5;
      const rz = (Math.random() - 0.42) * 32;
      positions[i * 6] = rx;
      positions[i * 6 + 1] = ry;
      positions[i * 6 + 2] = rz;
      positions[i * 6 + 3] = rx - 0.08;
      positions[i * 6 + 4] = ry - 0.55;
      positions[i * 6 + 5] = rz;
      vels[i] = 13 + Math.random() * 5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rainMaxVerts = count * 2;
    const mat = new THREE.LineBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.62,
    });
    const lines = new THREE.LineSegments(geo, mat);
    this.rainGroup.add(lines);
    this.rainGroup.visible = false;
    this.rainGeo = geo;
    this.rainVelocities = vels;
    this.scene.add(this.rainGroup);
  }

  private buildRealisticCar(color: number, isMpv: boolean): { group: THREE.Group; wheels: THREE.Object3D[] } {
    const car = new THREE.Group();
    const wheels: THREE.Object3D[] = [];
    // Use lightweight MeshStandardMaterial on mobile GPUs; reserve clearcoat MeshPhysicalMaterial for desktop!
    const paintMat = this.isMobileGpu
      ? new THREE.MeshStandardMaterial({
          color,
          roughness: 0.22,
          metalness: 0.42,
        })
      : new THREE.MeshPhysicalMaterial({
          color,
          roughness: 0.16,
          metalness: 0.42,
          clearcoat: 0.9,
          clearcoatRoughness: 0.1,
          envMapIntensity: 1.5,
        });
    const glassMat = this.isMobileGpu
      ? new THREE.MeshStandardMaterial({
          color: 0x0b1628,
          roughness: 0.12,
          metalness: 0.28,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x0b1628,
          roughness: 0.06,
          metalness: 0.2,
          clearcoat: 1.0,
          envMapIntensity: 2.0,
        });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.15, metalness: 0.88, envMapIntensity: 1.8 });
    const bumperMat = this.mat(0x181c22, 0.72);
    const tireMat = this.mat(0x121418, 0.88);
    const brakeMat = this.mat(0xb91c1c, 0.45);
    const plateMat = this.mat(0x0f172a, 0.4);
    const plateTextMat = this.mat(0xf8fafc, 0.5);
    const hlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 1.25 });
    const turnMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.55 });
    const tlMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.05 });

    // Sculpted side-profile body (sloped hood, windshield, roofline, trunk) extruded across car width
    const len = isMpv ? 3.55 : 3.35;
    const halfL = len / 2;
    const bodyW = 1.42;
    const profile = new THREE.Shape();
    if (isMpv) {
      profile.moveTo(-halfL, 0.3);
      profile.lineTo(halfL, 0.3);
      profile.lineTo(halfL + 0.05, 0.56);
      profile.lineTo(halfL - 0.08, 0.78);
      profile.lineTo(halfL - 0.85, 0.88);
      profile.lineTo(halfL - 1.32, 1.38);
      profile.lineTo(-halfL + 0.28, 1.38);
      profile.lineTo(-halfL + 0.04, 0.92);
      profile.lineTo(-halfL - 0.03, 0.45);
      profile.closePath();
    } else {
      profile.moveTo(-halfL, 0.28);
      profile.lineTo(halfL, 0.28);
      profile.lineTo(halfL + 0.06, 0.52);
      profile.lineTo(halfL - 0.1, 0.74);
      profile.lineTo(halfL - 0.95, 0.82);
      profile.lineTo(halfL - 1.45, 1.26);
      profile.lineTo(-halfL + 0.88, 1.26);
      profile.lineTo(-halfL + 0.35, 0.84);
      profile.lineTo(-halfL - 0.02, 0.72);
      profile.lineTo(-halfL - 0.04, 0.4);
      profile.closePath();
    }
    const bodyGeo = new THREE.ExtrudeGeometry(profile, {
      depth: bodyW,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3,
    });
    bodyGeo.translate(0, 0, -bodyW / 2);
    const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    car.add(bodyMesh);

    // Matte lower bumper / side skirt
    this.addBox(len + 0.14, 0.18, bodyW + 0.16, 0, 0.28, 0, bumperMat, car);
    // Front air intake + chrome grille slats
    this.addBox(0.08, 0.24, 0.88, halfL + 0.08, 0.52, 0, bumperMat, car, false, false);
    for (const gy of [0.46, 0.52, 0.58]) {
      this.addBox(0.09, 0.026, 0.82, halfL + 0.09, gy, 0, chromeMat, car, false, false);
    }
    // Indonesian black license plates front & rear
    for (const px of [halfL + 0.13, -halfL - 0.11]) {
      this.addBox(0.03, 0.11, 0.36, px, 0.35, 0, plateMat, car, false, false);
      this.addBox(0.034, 0.045, 0.26, px, 0.35, 0, plateTextMat, car, false, false);
    }

    // Windshield & rear glass positioned flush OUTSIDE the beveled slope (exact profile midpoint + outward normal offset!)
    const cabTopY = isMpv ? 1.38 : 1.26;
    const fLen = isMpv ? 0.64 : 0.62;
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, fLen, bodyW - 0.14), glassMat);
    if (isMpv) {
      frontGlass.position.set(halfL - 1.085 + 0.062, 1.13 + 0.058, 0);
      frontGlass.rotation.z = Math.atan2(0.47, 0.5);
    } else {
      frontGlass.position.set(halfL - 1.2 + 0.058, 1.04 + 0.064, 0);
      frontGlass.rotation.z = Math.atan2(0.5, 0.44);
    }
    car.add(frontGlass);
    // Subtle dark wiper blades at base of front windshield
    for (const wz of [-0.26, 0.22]) {
      this.addBox(0.025, 0.02, 0.34, isMpv ? halfL - 0.83 : halfL - 0.94, isMpv ? 0.94 : 0.89, wz, bumperMat, car, false, false);
    }

    const rLen = isMpv ? 0.48 : 0.62;
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, rLen, bodyW - 0.14), glassMat);
    if (isMpv) {
      rearGlass.position.set(-halfL + 0.16 - 0.068, 1.15 + 0.036, 0);
      rearGlass.rotation.z = -Math.atan2(0.24, 0.46);
    } else {
      rearGlass.position.set(-halfL + 0.615 - 0.054, 1.05 + 0.066, 0);
      rearGlass.rotation.z = -Math.atan2(0.53, 0.42);
    }
    car.add(rearGlass);

    const sideWinLen = isMpv ? 1.75 : 1.2;
    const sideWinX = isMpv ? -0.22 : -0.16;
    this.addBox(sideWinLen, 0.34, bodyW + 0.13, sideWinX, cabTopY - 0.24, 0, glassMat, car, false, false);
    this.addBox(0.09, 0.36, bodyW + 0.145, sideWinX + 0.05, cabTopY - 0.24, 0, bumperMat, car, false, false);
    for (const sz of [-(bodyW / 2 + 0.075), bodyW / 2 + 0.075]) {
      this.addBox(0.14, 0.035, 0.03, sideWinX + 0.3, 0.74, sz, chromeMat, car, false, false);
      this.addBox(0.14, 0.035, 0.03, sideWinX - 0.48, 0.74, sz, chromeMat, car, false, false);
      // Door seam line
      this.addBox(0.012, 0.42, 0.012, sideWinX + 0.05, 0.6, sz, bumperMat, car, false, false);
    }

    // Side mirrors on stalks
    for (const side of [-1, 1]) {
      const mz = side * (bodyW / 2 + 0.16);
      this.addBox(0.06, 0.04, 0.14, halfL - 1.0, 0.86, side * (bodyW / 2 + 0.08), bumperMat, car, false, false);
      this.addBox(0.12, 0.09, 0.14, halfL - 0.98, 0.9, mz, paintMat, car, false, false);
    }

    // LED headlights + amber turn signals + LED taillights
    for (const lz of [-0.5, 0.5]) {
      this.addBox(0.1, 0.12, 0.3, halfL + 0.06, 0.63, lz, hlMat, car, false, false);
      this.addBox(0.1, 0.05, 0.12, halfL + 0.06, 0.53, lz * 1.18, turnMat, car, false, false);
      this.addBox(0.1, 0.13, 0.32, -halfL - 0.06, 0.62, lz, tlMat, car, false, false);
    }
    const exhaustTip = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.16, 10), chromeMat);
    exhaustTip.rotation.z = Math.PI / 2;
    exhaustTip.position.set(-halfL - 0.1, 0.22, 0.44);
    car.add(exhaustTip);

    // Tires with 5-spoke alloy rims & red brake calipers
    const wheelXs = isMpv ? [-1.12, 1.12] : [-1.04, 1.04];
    for (const wx of wheelXs) {
      for (const wz of [-(bodyW / 2 + 0.02), bodyW / 2 + 0.02]) {
        const wGroup = new THREE.Group();
        wGroup.position.set(wx, 0.31, wz);
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.22, 22), tireMat);
        tire.rotation.x = Math.PI / 2;
        wGroup.add(tire);
        const rimOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.23, 18), chromeMat);
        rimOuter.rotation.x = Math.PI / 2;
        wGroup.add(rimOuter);
        const rimInner = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.235, 14), bumperMat);
        rimInner.rotation.x = Math.PI / 2;
        wGroup.add(rimInner);
        for (let s = 0; s < 5; s++) {
          const sp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.038, 0.24), chromeMat);
          sp.rotation.z = (s * Math.PI) / 5;
          wGroup.add(sp);
        }
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.25, 10), chromeMat);
        hub.rotation.x = Math.PI / 2;
        wGroup.add(hub);
        const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.16), brakeMat);
        caliper.position.set(0.1, 0.06, 0);
        wGroup.add(caliper);
        car.add(wGroup);
        wheels.push(wGroup);
      }
    }
    return { group: car, wheels };
  }

  private buildRealisticMotorbike(bodyColor: number, helmetColor: number): { group: THREE.Group; wheels: THREE.Object3D[] } {
    const bike = new THREE.Group();
    const wheels: THREE.Object3D[] = [];
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyColor,
      roughness: 0.2,
      metalness: 0.35,
      clearcoat: 0.85,
      envMapIntensity: 1.4,
    });
    const darkMat = this.mat(0x16181d, 0.78);
    const seatMat = this.mat(0x1e242c, 0.85);
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.16, metalness: 0.85, envMapIntensity: 1.7 });
    const discMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.8 });
    const hlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 1.25 });
    const tlMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.05 });

    // Tires with 5-spoke alloy wheels + brake discs
    for (const wx of [-0.64, 0.64]) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, 0.27, 0);
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.072, 12, 24), darkMat);
      wGroup.add(tire);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 20), chromeMat);
      wGroup.add(rim);
      for (let s = 0; s < 5; s++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.026, 0.04), chromeMat);
        sp.rotation.z = (s * Math.PI) / 5;
        wGroup.add(sp);
      }
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16), discMat);
      disc.rotation.x = Math.PI / 2;
      disc.position.z = 0.05;
      wGroup.add(disc);
      bike.add(wGroup);
      wheels.push(wGroup);
    }

    // Telescopic front forks + front fender
    for (const fz of [-0.09, 0.09]) {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.7, 8), chromeMat);
      fork.position.set(0.55, 0.58, fz);
      fork.rotation.z = 0.3;
      bike.add(fork);
    }
    const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.16), bodyMat);
    frontFender.position.set(0.66, 0.55, 0);
    frontFender.rotation.z = -0.12;
    bike.add(frontFender);

    // Matic scooter floorboard + sculpted extruded rear body
    this.addBox(0.92, 0.11, 0.38, -0.02, 0.3, 0, darkMat, bike);
    const rearBodyShape = new THREE.Shape();
    rearBodyShape.moveTo(-0.84, 0.5);
    rearBodyShape.lineTo(-0.02, 0.32);
    rearBodyShape.lineTo(0.06, 0.6);
    rearBodyShape.lineTo(-0.2, 0.74);
    rearBodyShape.lineTo(-0.78, 0.76);
    rearBodyShape.closePath();
    const rearGeo = new THREE.ExtrudeGeometry(rearBodyShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    rearGeo.translate(0, 0, -0.18);
    const rearBody = new THREE.Mesh(rearGeo, bodyMat);
    rearBody.castShadow = true;
    bike.add(rearBody);

    // Front leg shield fairing + inner deck + headlight cowl
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.74, 0.46), bodyMat);
    shield.position.set(0.47, 0.68, 0);
    shield.rotation.z = -0.28;
    shield.castShadow = true;
    bike.add(shield);
    this.addBox(0.1, 0.52, 0.34, 0.34, 0.6, 0, darkMat, bike, false, false);
    // Rear mudguard + plate
    const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.16), darkMat);
    rearFender.position.set(-0.86, 0.42, 0);
    rearFender.rotation.z = -0.35;
    bike.add(rearFender);
    this.addBox(0.03, 0.09, 0.17, -0.93, 0.46, 0, this.mat(0x0f172a, 0.4), bike, false, false);

    // Seat + chrome grab rail
    this.addBox(0.72, 0.13, 0.34, -0.26, 0.8, 0, seatMat, bike);
    this.addBox(0.2, 0.045, 0.34, -0.68, 0.81, 0, chromeMat, bike, false, false);
    // Handlebar + cowl + stalk mirrors + headlight + taillight
    this.addBox(0.07, 0.07, 0.72, 0.42, 1.05, 0, darkMat, bike, false, false);
    this.addBox(0.18, 0.14, 0.28, 0.47, 1.04, 0, bodyMat, bike, false, false);
    for (const mz of [-0.28, 0.28]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.18, 6), darkMat);
      stalk.position.set(0.42, 1.14, mz);
      stalk.rotation.x = mz > 0 ? -0.35 : 0.35;
      bike.add(stalk);
      this.addBox(0.04, 0.07, 0.11, 0.42, 1.23, mz * 1.18, darkMat, bike, false, false);
    }
    this.addBox(0.12, 0.11, 0.24, 0.6, 0.9, 0, hlMat, bike, false, false);
    this.addBox(0.08, 0.1, 0.22, -0.82, 0.68, 0, tlMat, bike, false, false);
    // Muffler + heat guard + rear shock
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.66, 12), darkMat);
    exhaust.rotation.z = Math.PI / 2 + 0.18;
    exhaust.position.set(-0.46, 0.37, 0.24);
    bike.add(exhaust);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.03), chromeMat);
    guard.position.set(-0.46, 0.38, 0.3);
    guard.rotation.z = 0.18;
    bike.add(guard);
    const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8), this.mat(0xdc2626, 0.4));
    shock.position.set(-0.56, 0.46, -0.17);
    shock.rotation.z = -0.25;
    bike.add(shock);

    // Rider: real smooth 3D GLB character seated on the motorcycle (ojol-smooth.glb / smooth civilian riders!)
    const riderGroup = new THREE.Group();
    riderGroup.name = 'BikeRider';
    const isOjolBike = helmetColor === 0x16a34a;
    const riderPool = [
      './models/smooth/mahasiswa.glb',
      './models/smooth/pekerja.glb',
      './models/smooth/atlet.glb',
      './models/smooth/karyawan.glb',
    ];
    const riderGlbUrl = isOjolBike
      ? './models/smooth/ojol-smooth.glb'
      : riderPool[Math.abs(helmetColor) % riderPool.length];
    // Keep bike hidden until its 3D GLB rider is seated on it (no riderless ghost bikes ever!)
    bike.visible = false;
    quaterniusChars
      .createAsync({
        gender: 'male',
        outfitStyle: 'polo',
        accessory: 'none',
        skinColor: 0xe6b89c,
        hairColor: 0x1c1917,
        shirtColor: isOjolBike ? 0x15803d : 0x334155,
        pantsColor: 0x1e293b,
        isOjol: isOjolBike,
        customGlbUrl: isOjolBike ? undefined : riderGlbUrl,
        customGlbHeight: 1.68,
      })
      .then((rig) => {
        rig.group.traverse((obj) => {
          obj.frustumCulled = false;
        });
        rig.group.position.set(-0.34, 0.32, 0);
        rig.group.rotation.order = 'YXZ';
        rig.group.rotation.set(0.1, Math.PI / 2, 0);
        riderGroup.add(rig.group);
        bike.updateMatrixWorld(true);
        rig.setWalking(false);
        rig.setSitting(true);
        // safeDt is clamped to 0.05s inside rig.update(), so step 25x after attaching to reach 100% seated pose!
        for (let step = 0; step < 25; step++) {
          rig.update(0.05);
        }
        bike.visible = true;
      })
      .catch(() => {
        // Keep riderless bike hidden if GLB fails to load
        bike.visible = false;
      });
    bike.add(riderGroup);

    return { group: bike, wheels };
  }

  private loadRealisticProps() {
    const loader = createGltfLoader();

    // 1. Realistic Air Conditioner (.glb) centered & scaled cleanly inside every room's AC slot
    loader.load('./models/props/ac.glb', (gltf) => {
      const tpl = gltf.scene;
      const b = new THREE.Box3().setFromObject(tpl);
      const sz = b.getSize(new THREE.Vector3());
      const ctr = b.getCenter(new THREE.Vector3());
      const maxDim = Math.max(sz.x, sz.z, 0.01);
      const sc = 1.1 / maxDim;
      const needsRotY = sz.z > sz.x;
      for (const mount of this.acModelGroups) {
        const holder = new THREE.Group();
        const clone = tpl.clone(true);
        clone.position.set(-ctr.x, -ctr.y, -ctr.z);
        clone.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.castShadow = !this.isMobileGpu;
            c.receiveShadow = true;
          }
        });
        holder.add(clone);
        holder.scale.setScalar(sc);
        if (needsRotY) holder.rotation.y = Math.PI / 2;
        mount.add(holder);
      }
    });

    // 2. Realistic Porcelain Basin (.glb) mounted on every room's bathroom vanity (desktop only; mobile keeps lightweight built-in basin to save 2.4MB x 12 rooms VRAM)
    if (!this.isMobileGpu) {
      loader.load('./models/props/basin.glb', (gltf) => {
        const tpl = gltf.scene;
        const b = new THREE.Box3().setFromObject(tpl);
        const sz = b.getSize(new THREE.Vector3());
        const ctr = b.getCenter(new THREE.Vector3());
        const sc = 0.64 / Math.max(sz.x, sz.z, 0.01);
        for (const mount of this.basinModelGroups) {
          const holder = new THREE.Group();
          const clone = tpl.clone(true);
          clone.position.set(-ctr.x, -b.min.y, -ctr.z);
          clone.traverse((c) => {
            if (c instanceof THREE.Mesh) {
              c.castShadow = true;
              c.receiveShadow = true;
            }
          });
          holder.add(clone);
          holder.scale.setScalar(sc);
          mount.add(holder);
        }
      });
    }

    // 3. Realistic Eames Chair (.glb) mounted on every room's study desk
    loader.load('./models/props/chair_eames.glb', (gltf) => {
      const tpl = gltf.scene;
      for (const mount of this.chairModelGroups) {
        const clone = tpl.clone(true);
        clone.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.castShadow = false;
            c.receiveShadow = true;
          }
        });
        mount.add(clone);
      }
    });

    // 4. Clean Realistic Oak Tree Model (.glb) mounted around the kos & street (tree_2/tree_3 had broken offset/tilted exports)
    const treeUrls = ['./models/props/tree.glb'];
    treeUrls.forEach((url, variantIdx) => {
      loader.load(url, (gltf) => {
        const tpl = gltf.scene;
        const treeBox = new THREE.Box3().setFromObject(tpl);
        const treeCtr = new THREE.Vector3();
        treeBox.getCenter(treeCtr);
        const normalizedTpl = new THREE.Group();
        tpl.position.set(-treeCtr.x, -treeBox.min.y, -treeCtr.z);
        normalizedTpl.add(tpl);

        this.treeModelMounts.forEach((mount, mountIdx) => {
          if (mountIdx % treeUrls.length !== variantIdx) return;
          mount.group.clear();
          const clone = normalizedTpl.clone(true);
          const scaleVar = 0.88 + ((mountIdx * 37) % 24) * 0.01;
          clone.scale.setScalar(mount.scale * scaleVar);
          clone.rotation.y = (mountIdx * 1.7) % (Math.PI * 2);
          clone.traverse((c) => {
            if (c instanceof THREE.Mesh) {
              c.castShadow = true;
              c.receiveShadow = true;
            }
          });
          mount.group.add(clone);
        });
      });
    });

    // 4b. Realistic 3D Bed (.glb) mounted on every room's bed & luxury bed slots
    loader.load('./models/props/bed.glb?v=2', (gltf) => {
      const tpl = gltf.scene;
      for (const entry of this.bedModelGroups) {
        entry.group.clear();
        const clone = tpl.clone(true);
        // Scale neatly to room bed footprint (luxury springbed slightly wider & plusher)
        clone.scale.set(entry.isLuxury ? 1.12 : 1.0, entry.isLuxury ? 1.12 : 1.0, entry.isLuxury ? 1.04 : 1.0);
        clone.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.castShadow = false;
            c.receiveShadow = true;
            if (entry.isLuxury && c.name === 'Plane001' && c.material instanceof THREE.MeshStandardMaterial) {
              const luxMat = c.material.clone();
              luxMat.color.setHex(0xe11d48);
              c.material = luxMat;
            }
          }
        });
        entry.group.add(clone);
      }
    });

    // 4c. Ornamental Bonsai (.glb) template for free player placement from Toko Online
    loader.load('./models/props/bonsai.glb?v=2', (gltf) => {
      this.bonsaiTemplate = gltf.scene;
      this.refreshCustomPlantModels();
    });

    // 4d. Ornamental Japanese Maple (.glb) template for free player placement from Toko Online
    loader.load('./models/props/japanese_maple.glb?v=2', (gltf) => {
      this.mapleTemplate = gltf.scene;
      this.refreshCustomPlantModels();
    });

    // 4e. Wall Light Switch (.glb) mounted beside every room's door
    loader.load('./models/props/light_switch.glb', (gltf) => {
      const tpl = gltf.scene;
      for (const mount of this.lightSwitchMounts) {
        mount.clear();
        const clone = tpl.clone(true);
        clone.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.castShadow = false;
            c.receiveShadow = true;
          }
        });
        mount.add(clone);
      }
    });

    // 4f. Realistic 3D Standing Fan (.glb) mounted on every room's fan slot (facing bed/center)
    loader.load('./models/props/fan_room.glb?v=2', (gltf) => {
      const tpl = gltf.scene;
      for (const fg of this.fanModelGroups) {
        fg.clear();
        const clone = tpl.clone(true);
        clone.scale.setScalar(1.0);
        clone.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.castShadow = false;
            c.receiveShadow = true;
          }
        });
        fg.add(clone);
      }
    });

    // (Removed broken roof_tile.glb instanced overlay whose raw un-transformed grey mesh clipped over the terracotta roof)

    // 4h. Winter Snow Season (Musim Salju): falling snowflakes + snow lawn blanket + Snowy Pine Trees (.glb)
    {
      const flakeCount = this.isMobileGpu ? 280 : 650;
      const positions = new Float32Array(flakeCount * 3);
      const speeds = new Float32Array(flakeCount);
      for (let i = 0; i < flakeCount; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 48;
        positions[i * 3 + 1] = 1 + Math.random() * 14;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 34;
        speeds[i] = 1.1 + Math.random() * 1.4;
      }
      this.snowGeo = new THREE.BufferGeometry();
      this.snowGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.snowSpeeds = speeds;
      // Soft radial snowflake sprite so snow looks gentle on high-DPR displays instead of harsh square dots
      const sc = document.createElement('canvas');
      sc.width = 32;
      sc.height = 32;
      const sctx = sc.getContext('2d')!;
      const sg = sctx.createRadialGradient(16, 16, 2, 16, 16, 15);
      sg.addColorStop(0, 'rgba(255,255,255,1)');
      sg.addColorStop(0.55, 'rgba(241,245,249,0.75)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      sctx.fillStyle = sg;
      sctx.fillRect(0, 0, 32, 32);
      const snowSpriteTex = new THREE.CanvasTexture(sc);
      const snowMat = new THREE.PointsMaterial({
        color: 0xffffff,
        map: snowSpriteTex,
        size: 0.3,
        transparent: true,
        opacity: 0.92,
        alphaTest: 0.04,
        depthWrite: false,
      });
      const snowPoints = new THREE.Points(this.snowGeo, snowMat);
      this.snowGroup.add(snowPoints);
      this.snowGroup.visible = false;
      this.scene.add(this.snowGroup);

      // Small decorative snow mounds/drifts around kos fences, corners, yard edges, & expansion lots (no flat white sheets over grass!)
      const moundSpots: [number, number, number, number][] = [
        // Front fence inner/outer edges (left & right of gate, never blocking gate x=-1.6..1.6)
        [-6.6, 5.45, 0.72, 0.24],
        [-4.9, 5.55, 0.58, 0.2],
        [-2.4, 5.5, 0.52, 0.18],
        [2.5, 5.5, 0.56, 0.2],
        // Scattered natural snow mounds along left & right expansion lots
        [-17.2, 4.4, 0.95, 0.26],
        [-12.2, 4.2, 0.85, 0.24],
        [-15.0, -3.5, 1.05, 0.28],
        [25.6, 4.4, 0.9, 0.26],
        [30.8, 4.2, 0.95, 0.26],
        [28.5, -3.5, 1.05, 0.28],
        [4.8, 5.55, 0.68, 0.23],
        [6.9, 5.42, 0.62, 0.21],
        // Left & right yard perimeter edges
        [-7.15, 3.6, 0.65, 0.22],
        [-7.15, 1.3, 0.55, 0.19],
        [-7.0, -1.2, 0.48, 0.17],
        [7.35, 3.2, 0.58, 0.2],
        [7.35, 0.4, 0.52, 0.18],
        // Blok B edges & fence corners
        [10.2, 5.5, 0.66, 0.22],
        [13.8, 5.52, 0.6, 0.2],
        [18.2, 5.45, 0.72, 0.24],
        [20.4, 3.5, 0.62, 0.21],
        [20.4, 0.5, 0.58, 0.19],
        // Outer lawn & roadside snow drifts
        [-9.2, 5.2, 0.95, 0.3],
        [-9.8, 1.5, 1.05, 0.34],
        [-9.4, -3.2, 0.9, 0.28],
        [22.4, 5.0, 0.92, 0.3],
        [22.8, 0.8, 1.0, 0.32],
        [-6.2, 18.6, 1.1, 0.34],
        [0.8, 18.7, 0.95, 0.28],
        [8.5, 18.6, 1.15, 0.35],
        [16.2, 18.6, 1.0, 0.3],
      ];
      const moundGeo = new THREE.SphereGeometry(1, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.5);
      const moundMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.92, metalness: 0.02 });
      const moundInst = new THREE.InstancedMesh(moundGeo, moundMat, moundSpots.length);
      const dummy = new THREE.Object3D();
      moundSpots.forEach(([mx, mz, rad, h], idx) => {
        dummy.position.set(mx, 0.01, mz);
        dummy.rotation.set(0, idx * 1.1, 0);
        dummy.scale.set(rad, h, rad * (0.82 + (idx % 3) * 0.14));
        dummy.updateMatrix();
        moundInst.setMatrixAt(idx, dummy.matrix);
      });
      moundInst.instanceMatrix.needsUpdate = true;
      moundInst.castShadow = false;
      moundInst.receiveShadow = true;
      this.snowCoverGroup.add(moundInst);
      this.snowCoverGroup.visible = false;
      this.scene.add(this.snowCoverGroup);

      loader.load('./models/props/snow_pine.glb', (gltf) => {
        const tpl = gltf.scene;
        const pineSpots: [number, number, number][] = [
          [-11.2, 4.0, 0.72],
          [-11.6, -4.5, 0.82],
          [23.6, 3.8, 0.76],
          [24.0, -4.2, 0.8],
          [-18.5, 19.6, 0.78],
          [16.5, 19.6, 0.82],
        ];
        for (const [px, pz, sc] of pineSpots) {
          const clone = tpl.clone(true);
          clone.position.set(px, 0, pz);
          clone.scale.setScalar(sc);
          clone.rotation.y = (px + pz) * 0.7;
          clone.traverse((c) => {
            if (c instanceof THREE.Mesh) {
              c.castShadow = true;
              c.receiveShadow = true;
            }
          });
          this.snowCoverGroup.add(clone);
        }
      });
    }

    // 4i. Highway Road 3D (.glb) tiled seamlessly along main street at FULL 7m asphalt width (z=7.72..14.72)
    loader.load('./models/props/highway_road.glb', (gltf) => {
      const tpl = gltf.scene;
      const segLen = 14.75;
      for (let i = -3; i <= 3; i++) {
        const seg = tpl.clone(true);
        seg.position.set(i * segLen, -0.015, 11.22);
        seg.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.castShadow = false;
            c.receiveShadow = true;
            if (c.name === 'road' && this.roadTileMat) {
              c.material = this.roadTileMat;
            }
          }
        });
        this.scene.add(seg);
      }
    });

  }

  private buildStreetLife() {
    // 1. Realistic stylized cars & motorbikes cruising along both road lanes!
    const vehicleSpecs: {
      kind: 'car' | 'mpv' | 'bike';
      color: number;
      helmet?: number;
      x: number;
      laneZ: number;
      dir: 1 | -1;
      speed: number;
    }[] = [
      // Aligned lane speeds (~5.0 m/s) centered cleanly inside widened 7m road (curbs at z=7.72 and z=14.72)
      { kind: 'car', color: 0xdc2626, x: -24, laneZ: 9.45, dir: 1, speed: 5.0 },
      { kind: 'bike', color: 0x0f172a, helmet: 0x16a34a, x: -6, laneZ: 9.45, dir: 1, speed: 5.0 },
      { kind: 'mpv', color: 0xf1f5f9, x: 14, laneZ: 9.45, dir: 1, speed: 5.0 },
      { kind: 'car', color: 0x1d4ed8, x: 26, laneZ: 12.95, dir: -1, speed: 5.0 },
      { kind: 'bike', color: 0xe11d48, helmet: 0xf8fafc, x: 8, laneZ: 12.95, dir: -1, speed: 5.0 },
      { kind: 'mpv', color: 0x1e293b, x: -12, laneZ: 12.95, dir: -1, speed: 5.0 },
    ];
    const audiSlots: { group: THREE.Group; color: number; vehicleRefIdx: number }[] = [];
    const jeepSlots: { group: THREE.Group; color: number; vehicleRefIdx: number }[] = [];
    const bikeSlots: { group: THREE.Group; color: number; vehicleRefIdx: number }[] = [];
    for (const v of vehicleSpecs) {
      const built =
        v.kind === 'bike'
          ? this.buildRealisticMotorbike(v.color, v.helmet ?? 0x1e293b)
          : this.buildRealisticCar(v.color, v.kind === 'mpv');
      built.group.position.set(v.x, 0.02, v.laneZ);
      built.group.rotation.y = v.dir === 1 ? 0 : Math.PI;
      this.scene.add(built.group);
      const refIdx = this.trafficVehicles.length;
      this.trafficVehicles.push({
        kind: v.kind,
        group: built.group,
        wheels: built.wheels,
        baseSpeed: v.speed,
        currentSpeed: v.speed,
        dir: v.dir,
        laneZ: v.laneZ,
        halfLen: v.kind === 'bike' ? 1.08 : 2.25,
        halfWidth: v.kind === 'bike' ? 0.52 : 1.02,
        omelanSprite: null,
        omelanTimer: 0,
        lastOmelanIdx: -1,
      });
      if (v.kind === 'car') {
        audiSlots.push({ group: built.group, color: v.color, vehicleRefIdx: refIdx });
      } else if (v.kind === 'mpv') {
        jeepSlots.push({ group: built.group, color: v.color, vehicleRefIdx: refIdx });
      } else {
        bikeSlots.push({ group: built.group, color: v.color, vehicleRefIdx: refIdx });
      }
    }

    const gltfLoader = createGltfLoader();
    const bakeMeshToParentGeo = (mesh: THREE.Mesh): THREE.BufferGeometry => {
      mesh.updateMatrix();
      const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
      const posAttr = src.getAttribute('position');
      const normAttr = src.getAttribute('normal');
      const uvAttr = src.getAttribute('uv');
      const count = posAttr.count;
      const posOut = new Float32Array(count * 3);
      const normOut = normAttr ? new Float32Array(count * 3) : null;
      const uvOut = uvAttr ? new Float32Array(count * 2) : null;
      const v = new THREE.Vector3();
      const n = new THREE.Vector3();
      const uv = new THREE.Vector2();
      const normalMat = new THREE.Matrix3().getNormalMatrix(mesh.matrix);
      for (let i = 0; i < count; i++) {
        // fromBufferAttribute automatically de-normalizes KHR_mesh_quantization Int16 attributes
        v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrix);
        posOut[i * 3] = v.x;
        posOut[i * 3 + 1] = v.y;
        posOut[i * 3 + 2] = v.z;
        if (normAttr && normOut) {
          n.fromBufferAttribute(normAttr, i).applyMatrix3(normalMat).normalize();
          normOut[i * 3] = n.x;
          normOut[i * 3 + 1] = n.y;
          normOut[i * 3 + 2] = n.z;
        }
        if (uvAttr && uvOut) {
          uv.fromBufferAttribute(uvAttr as THREE.BufferAttribute, i);
          uvOut[i * 2] = uv.x;
          uvOut[i * 2 + 1] = uv.y;
        }
      }
      const baked = new THREE.BufferGeometry();
      baked.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
      if (normOut) baked.setAttribute('normal', new THREE.BufferAttribute(normOut, 3));
      else baked.computeVertexNormals();
      if (uvOut) baked.setAttribute('uv', new THREE.BufferAttribute(uvOut, 2));
      return baked;
    };

    const splitCarWheelsIntoPivots = (root: THREE.Object3D): THREE.Object3D[] => {
      const tireMesh = root.getObjectByName('Tire') as THREE.Mesh | undefined;
      const rimsMesh = root.getObjectByName('Rims') as THREE.Mesh | undefined;
      if (!tireMesh || !tireMesh.geometry || !tireMesh.parent) return [];

      const parentObj = tireMesh.parent;
      // Bake both Tire & Rims into parentObj Float32 space so quantized Int16 scales/offsets match 1:1
      const tireBaked = bakeMeshToParentGeo(tireMesh);
      const rimsBaked = rimsMesh?.geometry ? bakeMeshToParentGeo(rimsMesh) : null;
      const tPos = tireBaked.getAttribute('position');

      // Step 1: Detect the 4 true circular wheel cylinders from each quadrant's bottom ground-contact patch.
      // This cleanly separates round tires from merged black fender flares / mudguards / underbody skirts!
      const qYMin = [Infinity, Infinity, Infinity, Infinity];
      const qYMax = [-Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = 0; i < tPos.count; i++) {
        const x = tPos.getX(i), y = tPos.getY(i), z = tPos.getZ(i);
        const q = (x >= 0 ? 1 : 0) + (z >= 0 ? 2 : 0);
        if (y < qYMin[q]) qYMin[q] = y;
        if (y > qYMax[q]) qYMax[q] = y;
      }

      const bMinX = [Infinity, Infinity, Infinity, Infinity];
      const bMaxX = [-Infinity, -Infinity, -Infinity, -Infinity];
      const bMinZ = [Infinity, Infinity, Infinity, Infinity];
      const bMaxZ = [-Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = 0; i < tPos.count; i++) {
        const x = tPos.getX(i), y = tPos.getY(i), z = tPos.getZ(i);
        const q = (x >= 0 ? 1 : 0) + (z >= 0 ? 2 : 0);
        const spanY = Math.max(0.01, qYMax[q] - qYMin[q]);
        if (y <= qYMin[q] + spanY * 0.08) {
          if (x < bMinX[q]) bMinX[q] = x;
          if (x > bMaxX[q]) bMaxX[q] = x;
          if (z < bMinZ[q]) bMinZ[q] = z;
          if (z > bMaxZ[q]) bMaxZ[q] = z;
        }
      }

      type WheelSpec = { cx: number; cy: number; cz: number; halfW: number; radius: number };
      const wheelSpecs: (WheelSpec | null)[] = [null, null, null, null];
      for (let q = 0; q < 4; q++) {
        if (!Number.isFinite(bMinX[q]) || !Number.isFinite(qYMin[q])) continue;
        const tireW = Math.max(0.01, bMaxX[q] - bMinX[q]);
        const fullH = Math.max(0.01, qYMax[q] - qYMin[q]);
        const radius = Math.min(fullH * 0.5, tireW * 1.42);
        wheelSpecs[q] = {
          cx: (bMinX[q] + bMaxX[q]) * 0.5,
          cy: qYMin[q] + radius,
          cz: (bMinZ[q] + bMaxZ[q]) * 0.5,
          halfW: tireW * 0.62,
          radius,
        };
      }

      const isInsideWheel = (spec: WheelSpec | null, x: number, y: number, z: number, pad = 1.07): boolean => {
        if (!spec) return false;
        if (Math.abs(x - spec.cx) > spec.halfW * pad) return false;
        const dy = y - spec.cy;
        const dz = z - spec.cz;
        return dy * dy + dz * dz <= spec.radius * spec.radius * pad * pad;
      };

      const buildBucketGeo = (b: { p: number[]; n: number[]; u: number[] }): THREE.BufferGeometry | null => {
        if (b.p.length === 0) return null;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
        if (b.n.length === b.p.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
        else g.computeVertexNormals();
        if (b.u.length > 0) g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
        return g;
      };

      const splitMeshByWheels = (
        geo: THREE.BufferGeometry,
        pad: number
      ): { wheels: (THREE.BufferGeometry | null)[]; rest: THREE.BufferGeometry | null } => {
        const nonIdx = geo.index ? geo.toNonIndexed() : geo;
        const pos = nonIdx.getAttribute('position');
        const norm = nonIdx.getAttribute('normal');
        const uv = nonIdx.getAttribute('uv');
        const wheelBuckets = [
          { p: [] as number[], n: [] as number[], u: [] as number[] },
          { p: [] as number[], n: [] as number[], u: [] as number[] },
          { p: [] as number[], n: [] as number[], u: [] as number[] },
          { p: [] as number[], n: [] as number[], u: [] as number[] },
        ];
        const staticBucket = { p: [] as number[], n: [] as number[], u: [] as number[] };
        for (let i = 0; i < pos.count; i += 3) {
          const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
          const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
          const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
          let matchedQ = -1;
          for (let q = 0; q < 4; q++) {
            if (isInsideWheel(wheelSpecs[q], cx, cy, cz, pad)) {
              matchedQ = q;
              break;
            }
          }
          const b = matchedQ >= 0 ? wheelBuckets[matchedQ] : staticBucket;
          for (let k = 0; k < 3; k++) {
            const idx = i + k;
            b.p.push(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
            if (norm) b.n.push(norm.getX(idx), norm.getY(idx), norm.getZ(idx));
            if (uv) b.u.push(uv.getX(idx), uv.getY(idx));
          }
        }
        return {
          wheels: wheelBuckets.map(buildBucketGeo),
          rest: buildBucketGeo(staticBucket),
        };
      };

      const splitTires = splitMeshByWheels(tireBaked, 1.07);
      const splitRims = rimsBaked ? splitMeshByWheels(rimsBaked, 1.04) : { wheels: [null, null, null, null], rest: null };
      tireBaked.dispose();
      rimsBaked?.dispose();

      if (splitTires.rest) {
        const staticTireMesh = new THREE.Mesh(splitTires.rest, tireMesh.material);
        staticTireMesh.castShadow = !this.isMobileGpu;
        staticTireMesh.receiveShadow = true;
        parentObj.add(staticTireMesh);
      }
      if (splitRims.rest && rimsMesh) {
        const staticRimMesh = new THREE.Mesh(splitRims.rest, rimsMesh.material);
        staticRimMesh.castShadow = !this.isMobileGpu;
        staticRimMesh.receiveShadow = true;
        parentObj.add(staticRimMesh);
      }

      const wheelPivots: THREE.Object3D[] = [];
      for (let q = 0; q < 4; q++) {
        const tg = splitTires.wheels[q];
        const rg = splitRims.wheels[q];
        const spec = wheelSpecs[q];
        if ((!tg && !rg) || !spec) continue;
        const pivot = new THREE.Group();
        pivot.position.set(spec.cx, spec.cy, spec.cz);
        pivot.userData.spinAxis = 'x';
        pivot.userData.spinDir = 1;
        if (tg) {
          tg.translate(-spec.cx, -spec.cy, -spec.cz);
          const tm = new THREE.Mesh(tg, tireMesh.material);
          tm.castShadow = !this.isMobileGpu;
          tm.receiveShadow = true;
          pivot.add(tm);
        }
        if (rg && rimsMesh) {
          rg.translate(-spec.cx, -spec.cy, -spec.cz);
          const rm = new THREE.Mesh(rg, rimsMesh.material);
          rm.castShadow = !this.isMobileGpu;
          rm.receiveShadow = true;
          pivot.add(rm);
        }
        parentObj.add(pivot);
        wheelPivots.push(pivot);
      }
      tireMesh.visible = false;
      if (rimsMesh) rimsMesh.visible = false;
      return wheelPivots;
    };

    const mountCarGlb = (
      url: string,
      slots: { group: THREE.Group; color: number; vehicleRefIdx: number }[]
    ) => {
      gltfLoader.load(
        url,
        (gltf) => {
          const template = gltf.scene;
          for (const slot of slots) {
            const clone = template.clone(true);
            const paintMat = this.isMobileGpu
              ? new THREE.MeshStandardMaterial({
                  color: slot.color,
                  roughness: 0.22,
                  metalness: 0.55,
                })
              : new THREE.MeshPhysicalMaterial({
                  color: slot.color,
                  roughness: 0.18,
                  metalness: 0.55,
                  clearcoat: 0.92,
                  clearcoatRoughness: 0.1,
                });
            clone.traverse((child) => {
              if (!(child instanceof THREE.Mesh)) return;
              child.castShadow = !this.isMobileGpu;
              child.receiveShadow = true;
              if (child.name === 'CarPaint') {
                child.material = paintMat;
              } else if (child.name === 'Headlights') {
                child.material = new THREE.MeshStandardMaterial({
                  color: 0xfffbeb,
                  emissive: 0xfff6cc,
                  emissiveIntensity: 1.6,
                  roughness: 0.18,
                });
              } else if (child.name === 'Taillights') {
                child.material = new THREE.MeshStandardMaterial({
                  color: 0xdc2626,
                  emissive: 0xef4444,
                  emissiveIntensity: 1.5,
                  roughness: 0.2,
                });
              }
            });
            const wheels = splitCarWheelsIntoPivots(clone);
            while (slot.group.children.length > 0) {
              slot.group.remove(slot.group.children[0]);
            }
            slot.group.add(clone);
            this.trafficVehicles[slot.vehicleRefIdx].wheels = wheels;
          }
        },
        undefined,
        () => {}
      );
    };

    mountCarGlb('./models/vehicles/audi_rs_q8.glb', audiSlots);
    mountCarGlb('./models/vehicles/jeep_compass.glb', jeepSlots);

    // Load realistic sport motorcycle (.glb) for road bikes while keeping seated rider & spinning wheels!
    gltfLoader.load(
      './models/vehicles/motor_sport.glb',
      (gltf) => {
        const template = gltf.scene;
        for (const slot of bikeSlots) {
          const clone = template.clone(true);
          const paintMat = this.isMobileGpu
            ? new THREE.MeshStandardMaterial({
                color: slot.color,
                roughness: 0.24,
                metalness: 0.52,
              })
            : new THREE.MeshPhysicalMaterial({
                color: slot.color,
                roughness: 0.2,
                metalness: 0.55,
                clearcoat: 0.9,
                clearcoatRoughness: 0.12,
              });
          clone.traverse((child) => {
            if (!(child instanceof THREE.Mesh)) return;
            child.castShadow = !this.isMobileGpu;
            child.receiveShadow = true;
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            const mapped = mats.map((m) => (m?.name === 'BikePaint' ? paintMat : m));
            child.material = Array.isArray(child.material) ? mapped : mapped[0];
          });
          // Extract front & rear wheel pivots (pneu & pneu_arr are Groups containing tire + rim) so bike tires spin smoothly!
          clone.updateMatrixWorld(true);
          const bikeWheels: THREE.Object3D[] = [];
          for (const wheelGroupName of ['pneu', 'pneu_arr']) {
            const wObj = clone.getObjectByName(wheelGroupName);
            if (!wObj || !wObj.parent) continue;
            const parentObj = wObj.parent;
            const box = new THREE.Box3().setFromObject(wObj);
            if (box.isEmpty()) continue;
            const worldCenter = new THREE.Vector3();
            box.getCenter(worldCenter);
            const localCenter = parentObj.worldToLocal(worldCenter.clone());
            const pivot = new THREE.Group();
            pivot.position.copy(localCenter);
            pivot.userData.spinAxis = 'x';
            pivot.userData.spinDir = -1;
            parentObj.add(pivot);
            pivot.updateMatrixWorld(true);
            pivot.attach(wObj);
            bikeWheels.push(pivot);
          }
          const rider = slot.group.getObjectByName('BikeRider');
          while (slot.group.children.length > 0) {
            slot.group.remove(slot.group.children[0]);
          }
          slot.group.add(clone);
          if (rider) slot.group.add(rider);
          this.trafficVehicles[slot.vehicleRefIdx].wheels = bikeWheels;
        }
      },
      undefined,
      () => {}
    );

    // 2. Friendly pedestrian NPCs walking along the sidewalk in front of & across the kos (clickable to chat!)
    // Keep 4 active walkers on-screen for mobile thermals, rotating through 10 distinct neighborhood citizens on each wrap.
    const walkerLanes: { x: number; laneZ: number; dir: 1 | -1; speed: number }[] = [
      { x: -16, laneZ: 6.92, dir: 1, speed: 1.45 },
      { x: 18, laneZ: 6.92, dir: -1, speed: 1.25 },
      { x: -6, laneZ: 16.47, dir: 1, speed: 1.35 },
      { x: 12, laneZ: 16.47, dir: -1, speed: 1.3 },
    ];
    const walkerSpecs = walkerLanes.map((lane, idx) => ({
      ...this.streetWalkerPool[idx],
      ...lane,
      poolIdx: idx,
    }));
    const mountWalker = (rig: AnimatedFbxCharacter, w: (typeof walkerSpecs)[number], idx: number) => {
      this.applyWalkerTint(rig.group, w.tint);
      rig.group.position.set(w.x, 0.12, w.laneZ);
      rig.group.rotation.y = w.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      rig.setWalking(true);
      tagInteractable(rig.group, {
        id: `street_npc_${idx}`,
        kind: 'street_npc',
        label: `Ngobrol dengan ${w.name} (${w.role})`,
        npcName: w.name,
        npcRole: w.role,
      });
      const umbrellaColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981];
      const umbrellaColor = umbrellaColors[idx % umbrellaColors.length];
      rig.setUmbrella(this.isRaining, umbrellaColor);
      const kresekMesh = this.createKresekBag();
      rig.group.add(kresekMesh);
      this.scene.add(rig.group);
      this.interactables.push(rig.group);
      this.streetWalkers.push({
        id: `street_npc_${idx}`,
        rig,
        umbrellaColor,
        speed: w.speed,
        dir: w.dir,
        laneZ: w.laneZ,
        zOffset: 0,
        spawnT: 0,
        kresekMesh,
        pecelPhase: 'walk',
        pecelTimer: 0,
        pecelCooldown: 0,
        poolIdx: w.poolIdx,
      });
    };
    const spawnWalker = (w: (typeof walkerSpecs)[number], idx: number, useGlb = true) => {
      quaterniusChars
        .createAsync({
          gender: w.gender,
          outfitStyle: w.gender === 'female' ? 'polo' : 'shirt',
          bodyBuild: 42,
          heightRatio: 48,
          accessory: 'none',
          skinColor: 0xe6b89c,
          hairColor: 0x1c1917,
          shirtColor: w.shirt,
          pantsColor: 0x334155,
          ...(useGlb ? { customGlbUrl: w.glb, customGlbHeight: w.glbHeight } : {}),
        })
        .then((rig) => mountWalker(rig, w, idx))
        .catch(() => {
          if (!useGlb) return;
          // A missing/broken GLB must never make the NPC disappear silently.
          console.warn(`Model untuk ${w.name} gagal dimuat, memakai karakter cadangan.`);
          spawnWalker(w, idx, false);
        });
    };
    window.setTimeout(() => walkerSpecs.forEach((w, idx) => spawnWalker(w, idx)), 2500);
  }

  private applyWalkerTint(root: THREE.Object3D, tintHex: number) {
    const tintColor = new THREE.Color(tintHex);
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.material || obj.name === '__contactShadow') return;
      const applyTint = (m: THREE.Material) => {
        const cloned = m.clone();
        cloned.userData.__walkerTintClone = true;
        if ('color' in cloned && cloned.color instanceof THREE.Color) {
          cloned.color.multiply(tintColor);
        }
        return cloned;
      };
      obj.material = Array.isArray(obj.material)
        ? obj.material.map(applyTint)
        : applyTint(obj.material);
    });
  }

  private rotateStreetWalker(w: (typeof this.streetWalkers)[number], spawnX: number) {
    if (w.swapping || this.talkingStreetNpcId === w.id) return;
    // Throttle SkinnedMesh cloning to at most once every 35s to prevent periodic GC/skeleton-clone micro-stutters!
    const nowMs = performance.now();
    if (nowMs - this.lastWalkerRotateAt < 35_000) return;
    this.lastWalkerRotateAt = nowMs;
    const activePoolIdxs = new Set(this.streetWalkers.map((item) => item.poolIdx));
    let nextIdx = -1;
    for (let step = 0; step < this.streetWalkerPool.length; step++) {
      const candidate = (this.streetWalkerCursor + step) % this.streetWalkerPool.length;
      if (!activePoolIdxs.has(candidate)) {
        nextIdx = candidate;
        this.streetWalkerCursor = (candidate + 1) % this.streetWalkerPool.length;
        break;
      }
    }
    if (nextIdx < 0) return;

    const spec = this.streetWalkerPool[nextIdx];
    w.swapping = true;
    quaterniusChars
      .createAsync({
        gender: spec.gender,
        outfitStyle: spec.gender === 'female' ? 'polo' : 'shirt',
        bodyBuild: 42,
        heightRatio: 48,
        accessory: 'none',
        skinColor: 0xe6b89c,
        hairColor: 0x1c1917,
        shirtColor: spec.shirt,
        pantsColor: 0x334155,
        customGlbUrl: spec.glb,
        customGlbHeight: spec.glbHeight,
      })
      .then((newRig) => {
        w.swapping = false;
        if (this.talkingStreetNpcId === w.id) return;
        this.applyWalkerTint(newRig.group, spec.tint);
        // Remove previous rig cleanly (dispose only cloned materials; geometries & textures are shared in cache)
        const oldGroup = w.rig.group;
        this.removeInteractable(oldGroup);
        oldGroup.remove(w.kresekMesh);
        this.scene.remove(oldGroup);
        oldGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.material && obj.name !== '__contactShadow') {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => {
              if (m.userData?.__walkerTintClone) m.dispose();
            });
          }
        });

        newRig.group.position.set(spawnX, 0.12, w.laneZ);
        newRig.group.rotation.y = w.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        newRig.setWalking(true);
        newRig.setUmbrella(this.isRaining, w.umbrellaColor);
        tagInteractable(newRig.group, {
          id: w.id,
          kind: 'street_npc',
          label: `Ngobrol dengan ${spec.name} (${spec.role})`,
          npcName: spec.name,
          npcRole: spec.role,
        });
        newRig.group.add(w.kresekMesh);
        this.scene.add(newRig.group);
        this.interactables.push(newRig.group);
        w.rig = newRig;
        w.poolIdx = nextIdx;
        w.spawnT = 1;
      })
      .catch(() => {
        w.swapping = false;
      });
  }

  /** Zero-allocation combined collider fill for PlayerControls.update() (avoids per-frame array/object GC churn). */
  public fillAllColliders(out: AABB[]): AABB[] {
    out.length = 0;
    for (let i = 0; i < this.colliders.length; i++) {
      out.push(this.colliders[i]);
    }
    let poolIdx = 0;
    const allocBox = (minX: number, maxX: number, minZ: number, maxZ: number, floor: 1 | 2) => {
      let box = this.dynamicColliderPool[poolIdx];
      if (!box) {
        box = { minX, maxX, minZ, maxZ, floor };
        this.dynamicColliderPool[poolIdx] = box;
      } else {
        box.minX = minX;
        box.maxX = maxX;
        box.minZ = minZ;
        box.maxZ = maxZ;
        box.floor = floor;
      }
      poolIdx++;
      out.push(box);
    };
    for (let i = 0; i < this.trafficVehicles.length; i++) {
      const v = this.trafficVehicles[i];
      if (!v.group.visible) continue;
      allocBox(
        v.group.position.x - v.halfLen,
        v.group.position.x + v.halfLen,
        v.laneZ - v.halfWidth,
        v.laneZ + v.halfWidth,
        1
      );
    }
    const pushChar = (pos: THREE.Vector3, visible = true) => {
      if (!visible) return;
      const inDoorway = pos.z > -4.05 && pos.z < -2.85;
      const half = inDoorway ? 0.16 : 0.28;
      allocBox(pos.x - half, pos.x + half, pos.z - half, pos.z + half, pos.y > 1.8 ? 2 : 1);
    };
    for (let i = 0; i < this.rooms.length; i++) {
      const rv = this.rooms[i];
      if (rv.tenantRig && rv.tenantRig.group.visible) {
        pushChar(rv.tenantRig.group.position, true);
      }
    }
    if (this.prospectiveRig && this.prospectiveRig.group.visible) {
      pushChar(this.prospectiveRig.group.position, true);
    }
    if (this.staffRig && this.staffRig.group.visible) {
      pushChar(this.staffRig.group.position, true);
    }
    for (let i = 0; i < this.streetWalkers.length; i++) {
      const w = this.streetWalkers[i];
      pushChar(w.rig.group.position, w.rig.group.visible);
    }
    return out;
  }

  /** Live AABB colliders for moving traffic vehicles so Juragan can NEVER walk through cars or motorbikes! */
  public getTrafficColliders(): AABB[] {
    return this.trafficVehicles
      .filter((v) => v.group.visible)
      .map((v) => ({
        minX: v.group.position.x - v.halfLen,
        maxX: v.group.position.x + v.halfLen,
        minZ: v.laneZ - v.halfWidth,
        maxZ: v.laneZ + v.halfWidth,
        floor: 1,
      }));
  }

  /** Live AABB colliders for tenants (inside OR outside in the yard/veranda), prospective tenant, Kang Ujang, & street NPCs so Juragan cannot walk through them! */
  public getCharacterColliders(): AABB[] {
    const out: AABB[] = [];
    const pushChar = (pos: THREE.Vector3, visible = true) => {
      if (!visible) return;
      // Slightly slimmer inside narrow doorways (z ~ -3.4) so Juragan never gets permanently wedged
      const inDoorway = pos.z > -4.05 && pos.z < -2.85;
      const half = inDoorway ? 0.16 : 0.28;
      out.push({
        minX: pos.x - half,
        maxX: pos.x + half,
        minZ: pos.z - half,
        maxZ: pos.z + half,
        floor: pos.y > 1.8 ? 2 : 1,
      });
    };

    for (const rv of this.rooms) {
      if (rv.tenantRig && rv.tenantRig.group.visible) {
        pushChar(rv.tenantRig.group.position, true);
      }
    }
    if (this.prospectiveRig && this.prospectiveRig.group.visible) {
      pushChar(this.prospectiveRig.group.position, true);
    }
    if (this.staffRig && this.staffRig.group.visible) {
      pushChar(this.staffRig.group.position, true);
    }
    for (const w of this.streetWalkers) {
      pushChar(w.rig.group.position, w.rig.group.visible);
    }
    return out;
  }

  private makeOmelanSprite(text: string): THREE.Sprite {
    const tex = makeCanvasTexture(560, 144, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const bx = 16;
      const by = 12;
      const bw = w - 32;
      const bh = h - 42;
      const r = 28;
      const tailX = w / 2;
      const tailY = by + bh;

      // Helper path for unified rounded speech bubble + seamless pointer tail
      const drawBubblePath = () => {
        ctx.beginPath();
        ctx.moveTo(bx + r, by);
        ctx.lineTo(bx + bw - r, by);
        ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + r);
        ctx.lineTo(bx + bw, by + bh - r);
        ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - r, by + bh);
        ctx.lineTo(tailX + 16, tailY);
        ctx.lineTo(tailX, h - 8);
        ctx.lineTo(tailX - 16, tailY);
        ctx.lineTo(bx + r, by + bh);
        ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - r);
        ctx.lineTo(bx, by + r);
        ctx.quadraticCurveTo(bx, by, bx + r, by);
        ctx.closePath();
      };

      // Soft elevated shadow
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.42)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      const bg = ctx.createLinearGradient(0, by, 0, by + bh);
      bg.addColorStop(0, '#fffdf7');
      bg.addColorStop(1, '#ffedd5');
      ctx.fillStyle = bg;
      drawBubblePath();
      ctx.fill();
      ctx.restore();

      // Crisp warm coral-red outer border + inner top gloss highlight
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      drawBubblePath();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(bx + 5, by + 5, bw - 10, bh - 10, r - 4);
      ctx.stroke();

      // Left vibrant alert badge (!)
      const cx = bx + 42;
      const cy = by + bh / 2;
      const badgeGrad = ctx.createLinearGradient(cx - 20, cy - 20, cx + 20, cy + 20);
      badgeGrad.addColorStop(0, '#fb923c');
      badgeGrad.addColorStop(1, '#dc2626');
      ctx.fillStyle = badgeGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', cx, cy + 1);

      // Bold readable dialog text (auto-fitted so never clipped)
      const textCenterX = bx + 74 + (bw - 94) / 2;
      ctx.fillStyle = '#7f1d1d';
      ctx.font = '800 27px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, textCenterX, cy + 1, bw - 104);
    });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(2.15, 0.55, 1);
    return sp;
  }

  /** Returns the actual vehicle type ('motor' | 'car') nearest to the player when crossing the road. */
  public getNearestRoadVehicleKind(x: number, z: number): 'motor' | 'car' | null {
    let bestDist = Infinity;
    let bestKind: 'motor' | 'car' | null = null;
    for (const v of this.trafficVehicles) {
      if (!v.group.visible) continue;
      const dist = Math.hypot(v.group.position.x - x, v.laneZ - z);
      if (dist < 10.5 && dist < bestDist) {
        bestDist = dist;
        bestKind = v.kind === 'bike' ? 'motor' : 'car';
      }
    }
    return bestKind;
  }

  /** Detects the closest moving 3D vehicle passing near Juragan for real synchronized motor/car engine sounds. */
  public getPassingVehicleSound(px: number, pz: number): { kind: 'motor' | 'car'; proximity: number } | null {
    let bestDist = Infinity;
    let bestKind: 'motor' | 'car' | null = null;
    for (const v of this.trafficVehicles) {
      if (!v.group.visible || v.currentSpeed < 1.2) continue;
      const dist = Math.hypot(v.group.position.x - px, v.laneZ - pz);
      if (dist < 13.5 && dist < bestDist) {
        bestDist = dist;
        bestKind = v.kind === 'bike' ? 'motor' : 'car';
      }
    }
    if (!bestKind) return null;
    return { kind: bestKind, proximity: Math.max(0.25, Math.min(1, 1 - bestDist / 14)) };
  }

  /** Returns true if a passing vehicle is too close to safely cross the road at (x, z). */
  public isVehicleNearRoadCrossing(x: number, z: number): boolean {
    if (z < 7.75 || z > 14.65) return false;
    for (const v of this.trafficVehicles) {
      if (!v.group.visible) continue;
      const vx = v.group.position.x;
      // Check horizontal proximity (slightly wider ahead of vehicle direction for realistic reaction time)
      const dx = x - vx;
      const aheadDist = v.dir === 1 ? dx : -dx;
      const nearX = aheadDist > -3.4 && aheadDist < 6.2;
      const nearZ = Math.abs(v.laneZ - z) < 2.25;
      if (nearX && nearZ) {
        return true;
      }
    }
    return false;
  }

  private removeInteractable(obj: THREE.Object3D) {
    const idx = this.interactables.indexOf(obj);
    if (idx !== -1) this.interactables.splice(idx, 1);
  }

  private refreshActorPositions() {
    const arr = this.actorPositions;
    arr.length = 0;
    arr.push({
      obj: this.playerRoot,
      x: this.playerRoot.position.x,
      y: this.playerRoot.position.y,
      z: this.playerRoot.position.z,
    });
    for (const rv of this.rooms) {
      if (rv.tenantRig && rv.tenantRig.group.visible) {
        const p = rv.tenantRig.group.position;
        arr.push({ obj: rv.tenantRig.group, x: p.x, y: p.y, z: p.z });
      }
    }
    if (this.staffRig && this.staffRig.group.visible) {
      const p = this.staffRig.group.position;
      arr.push({ obj: this.staffRig.group, x: p.x, y: p.y, z: p.z });
    }
    if (this.laundryStaffRig && this.laundryStaffRig.group.visible) {
      const p = this.laundryStaffRig.group.position;
      arr.push({ obj: this.laundryStaffRig.group, x: p.x, y: p.y, z: p.z });
    }
    if (this.prospectiveRig && this.prospectiveRig.group.visible) {
      const p = this.prospectiveRig.group.position;
      arr.push({ obj: this.prospectiveRig.group, x: p.x, y: p.y, z: p.z });
    }
    if (this.movingInTenant) {
      const p = this.movingInTenant.rig.group.position;
      arr.push({ obj: this.movingInTenant.rig.group, x: p.x, y: p.y, z: p.z });
    }
    if (this.pakRtRig && this.pakRtRig.group.visible) {
      const p = this.pakRtRig.group.position;
      arr.push({ obj: this.pakRtRig.group, x: p.x, y: p.y, z: p.z });
    }
    for (const vis of this.laundryCustomerVisuals.values()) {
      const p = vis.root.position;
      arr.push({ obj: vis.root, x: p.x, y: p.y, z: p.z });
    }
    if (this.nightGuestRig && this.nightGuestRig.group.visible) {
      const p = this.nightGuestRig.group.position;
      arr.push({ obj: this.nightGuestRig.group, x: p.x, y: p.y, z: p.z });
    }
    for (const sw of this.streetWalkers) {
      if (sw.rig.group.visible) {
        const p = sw.rig.group.position;
        arr.push({ obj: sw.rig.group, x: p.x, y: p.y, z: p.z });
      }
    }
  }

  private resolveNpcColliderPushout(pos: THREE.Vector3, state: GameState, skipBench = false) {
    // Prevent tenant/staff/visitor NPCs from walking through benches, tables, koi ponds, pillars, gazebo, or warung!
    if (pos.y > 1.8) return; // Ground-floor yard & veranda props only (never blocks stairs/balcony)
    const r = 0.34;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.floor === 2) continue;
      if (c.maxZ < -2.75) continue; // Keep room interiors & doorways unobstructed for tenant pathing
      if (c.requireNoBlockB && state.upgrades.lahan_baru) continue;
      if (c.requireBlockB && !state.upgrades.lahan_baru) continue;
      if (c.requireTaman && (!state.upgrades.taman_mewah || state.upgrades.kolam_mewah)) continue;
      if (c.requireFasadMewah && !state.upgrades.fasad_mewah) continue;
      if (c.requireGazebo && !state.yardDecor?.gazebo_taman) continue;
      if (c.requireKolamMewah && !state.upgrades.kolam_mewah) continue;
      if (c.requireNoKolamMewah && state.upgrades.kolam_mewah) continue;
      if (c.requireLaundry && state.sideBusiness !== 'laundry') continue;
      if (c.isLaundryDoor && state.laundry?.doorOpen) continue;
      // Never pinch NPCs against yard/poolside benches (benches still collide for the player, while NPCs route cleanly around them!)
      if (c.minZ >= 3.5 && c.maxZ <= 4.7 && c.minX >= -5.5 && c.maxX <= -3.1) continue;
      if (c.requireKolamMewah && c.maxX - c.minX < 1.2) continue;
      const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < r * r) {
        if (dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const push = r - d;
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
        } else {
          const toL = Math.abs(pos.x - c.minX);
          const toR = Math.abs(c.maxX - pos.x);
          const toT = Math.abs(pos.z - c.minZ);
          const toB = Math.abs(c.maxZ - pos.z);
          const m = Math.min(toL, toR, toT, toB);
          if (m === toL) pos.x = c.minX - r;
          else if (m === toR) pos.x = c.maxX + r;
          else if (m === toT) pos.z = c.minZ - r;
          else pos.z = c.maxZ + r;
        }
      }
    }
  }

  private resolvePlayerActorCollisions(playerPos: THREE.Vector3) {
    // Solid circle-vs-circle pushout so Ibu Kos / Bapak Kos never walks through or clips into any NPC!
    const px = playerPos.x;
    const py = playerPos.y;
    const pz = playerPos.z;
    const minDist = 0.62;
    let nx = px;
    let nz = pz;
    for (let i = 1; i < this.actorPositions.length; i++) {
      const a = this.actorPositions[i];
      if (Math.abs(a.y - py) > 1.2) continue;
      const dx = nx - a.x;
      const dz = nz - a.z;
      const d = Math.hypot(dx, dz);
      if (d < minDist) {
        if (d > 0.001) {
          const push = minDist - d;
          nx += (dx / d) * push;
          nz += (dz / d) * push;
        } else {
          nz += minDist;
        }
      }
    }
    if (nx !== px || nz !== pz) {
      playerPos.x = nx;
      playerPos.z = nz;
      this.playerRoot.position.x = nx;
      this.playerRoot.position.z = nz;
    }
  }

  private npcAvoidTurn = new WeakMap<THREE.Object3D, { sign: 1 | -1; expiresAt: number }>();

  private steerAroundActors(
    selfObj: THREE.Object3D,
    pos: THREE.Vector3,
    goalDx: number,
    goalDz: number,
    state?: GameState,
    skipBench = false
  ): { dirX: number; dirZ: number } {
    const len = Math.hypot(goalDx, goalDz);
    if (len < 0.001) return { dirX: 0, dirZ: 0 };
    const fx = goalDx / len;
    const fz = goalDz / len;
    let steerX = 0;
    let steerZ = 0;
    for (const a of this.actorPositions) {
      if (a.obj === selfObj) continue;
      if (skipBench) continue; // Approaching a reserved bench seat: never bounce off seated neighbors!
      if (Math.abs(a.y - pos.y) > 1.2) continue;
      const ox = a.x - pos.x;
      const oz = a.z - pos.z;
      const d = Math.hypot(ox, oz);
      if (d < 0.001 || d > 1.55) continue;
      const dot = (ox * fx + oz * fz) / d;
      if (d < 0.78 || dot > 0.12) {
        // Cross product determines whether obstacle is to the right or left -> sidestep smoothly around!
        const cross = fx * oz - fz * ox;
        const sideX = cross >= 0 ? fz : -fz;
        const sideZ = cross >= 0 ? -fx : fx;
        const closeness = 1 - Math.min(1, d / 1.55);
        const w = (closeness * closeness * 2.1) + (d < 0.7 ? 0.9 : 0.35);
        steerX += sideX * w;
        steerZ += sideZ * w;
        if (d < 0.65) {
          steerX -= (ox / d) * 0.75;
          steerZ -= (oz / d) * 0.75;
        }
      }
    }
    // Steer NPCs smoothly around static ground-floor props (benches, chairs, ponds, gazebo, pillars, warung) so they curve around instead of walking in place!
    if (state && pos.y < 1.8) {
      const lookX = pos.x + fx * 0.85;
      const lookZ = pos.z + fz * 0.85;
      for (let i = 0; i < this.colliders.length; i++) {
        const c = this.colliders[i];
        if (c.floor === 2 || c.maxZ < -2.75) continue;
        if (c.requireNoBlockB && state.upgrades.lahan_baru) continue;
        if (c.requireBlockB && !state.upgrades.lahan_baru) continue;
        if (c.requireTaman && (!state.upgrades.taman_mewah || state.upgrades.kolam_mewah)) continue;
      if (c.requireFasadMewah && !state.upgrades.fasad_mewah) continue;
        if (c.requireGazebo && !state.yardDecor?.gazebo_taman) continue;
        if (c.requireKolamMewah && !state.upgrades.kolam_mewah) continue;
        if (c.requireNoKolamMewah && state.upgrades.kolam_mewah) continue;
        if (c.requireLaundry && state.sideBusiness !== 'laundry') continue;
        if (c.isLaundryDoor && state.laundry?.doorOpen) continue;
        if (skipBench && c.minZ >= 3.5 && c.maxZ <= 4.7 && c.minX >= -5.5 && c.maxX <= -3.1) continue;
        if (skipBench && c.requireKolamMewah && c.maxX - c.minX < 1.2) continue;

        const clX = Math.max(c.minX, Math.min(lookX, c.maxX));
        const clZ = Math.max(c.minZ, Math.min(lookZ, c.maxZ));
        const ld = Math.hypot(lookX - clX, lookZ - clZ);
        const curClX = Math.max(c.minX, Math.min(pos.x, c.maxX));
        const curClZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const cd = Math.hypot(pos.x - curClX, pos.z - curClZ);

        if (ld < 0.72 || cd < 0.70) {
          const cx = (c.minX + c.maxX) * 0.5;
          const cz = (c.minZ + c.maxZ) * 0.5;
          // Use true surface normal from closest box edge (fallback to center) so rectangular benches/pillars/planters push cleanly outward
          const nx = cd > 0.001 ? (pos.x - curClX) / cd : (pos.x - cx) / (Math.hypot(pos.x - cx, pos.z - cz) || 1);
          const nz = cd > 0.001 ? (pos.z - curClZ) / cd : (pos.z - cz) / (Math.hypot(pos.x - cx, pos.z - cz) || 1);
          // If goal direction already points cleanly away from this obstacle, do NOT keep orbiting it (prevents pillar/post circling!)
          const movingAway = fx * nx + fz * nz;
          if (movingAway > 0.25 && ld >= cd) continue;
          const t1x = -nz;
          const t1z = nx;
          const t2x = nz;
          const t2z = -nx;
          const dot1 = t1x * fx + t1z * fz;
          const dot2 = t2x * fx + t2z * fz;
          const sideBias = (pos.x - cx) * t1x + (pos.z - cz) * t1z;
          const nowMs = performance.now();
          const prevTurn = this.npcAvoidTurn.get(selfObj);
          const lockedSign = prevTurn && prevTurn.expiresAt > nowMs ? prevTurn.sign : undefined;
          const turnSign = chooseObstacleTurnSign(dot1, dot2, sideBias, lockedSign);
          // Lock turn direction for 1.4s so the NPC commits to curving cleanly around the obstacle (never left-right shuffling!)
          this.npcAvoidTurn.set(selfObj, { sign: turnSign, expiresAt: nowMs + 1400 });
          const tanX = turnSign === 1 ? t1x : t2x;
          const tanZ = turnSign === 1 ? t1z : t2z;
          if (cd < 0.56 && movingAway < 0.15) {
            // Very close to obstacle and still heading into it: decisively turn along the edge instead of pushing nose in
            const outX = tanX * 0.88 + nx * 0.47;
            const outZ = tanZ * 0.88 + nz * 0.47;
            const oLen = Math.hypot(outX, outZ) || 1;
            return { dirX: outX / oLen, dirZ: outZ / oLen };
          }
          const urgency = cd < 0.64 ? 3.2 : 2.0;
          steerX += tanX * urgency + nx * (cd < 0.58 ? 1.35 : 0.5);
          steerZ += tanZ * urgency + nz * (cd < 0.58 ? 1.35 : 0.5);
        }
      }
    }

    // Steer NPCs smoothly around the compact central luxury koi pond without stuttering (tangent matches travel direction!)
    if (this.kolamMewahGroup.visible && pos.y < 1.8) {
      const px = 7.45 - pos.x;
      const pz = 1.65 - pos.z;
      const pd = Math.hypot(px, pz);
      if (pd > 0.001 && pd < 2.65) {
        const outX = -px / pd;
        const outZ = -pz / pd;
        // Pick whichever tangent (CW or CCW) aligns with the NPC's intended forward direction so it NEVER fights itself!
        let tangX = -outZ;
        let tangZ = outX;
        if (tangX * fx + tangZ * fz < 0) {
          tangX = -tangX;
          tangZ = -tangZ;
        }
        const tRamp = 1 - pd / 2.65;
        const pushTang = tRamp * 1.75;
        const pushOut = pd < 2.25 ? ((2.25 - pd) / 0.45) * 1.9 : 0;
        steerX += tangX * pushTang + outX * pushOut;
        steerZ += tangZ * pushTang + outZ * pushOut;
      }
    }
    const rx = fx + steerX;
    const rz = fz + steerZ;
    const rLen = Math.hypot(rx, rz);
    if (rLen < 0.001) return { dirX: fx, dirZ: fz };
    return { dirX: rx / rLen, dirZ: rz / rLen };
  }

  public update(
    dt: number,
    elapsed: number,
    state: GameState,
    playerPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    isIsometric: boolean
  ) {
    this.refreshActorPositions();
    this.resolvePlayerActorCollisions(playerPos);
    // Smoothly glide luxury elevator cabin between Floor 1 & Floor 2 + slide doors open when Juragan or tenants use it
    if (this.elevatorCabinGroup && this.elevatorGroup.visible) {
      const diffY = this.elevatorTargetY - this.elevatorCabinGroup.position.y;
      if (Math.abs(diffY) > 0.005) {
        this.elevatorCabinGroup.position.y += diffY * Math.min(1, dt * 6.5);
      } else {
        this.elevatorCabinGroup.position.y = this.elevatorTargetY;
      }
      if (this.elevatorDoorHoldTimer > 0) {
        this.elevatorDoorHoldTimer = Math.max(0, this.elevatorDoorHoldTimer - dt);
      }
      const cabinY = this.elevatorCabinGroup.position.y;
      const cabinMoving = Math.abs(this.elevatorTargetY - cabinY) > 0.14;
      for (const ed of this.elevatorDoors) {
        const cabinAtFloor = !cabinMoving && Math.abs(cabinY - ed.baseY) < 0.16;
        let wantOpen = false;
        if (cabinAtFloor) {
          if (this.elevatorDoorHoldTimer > 0 && Math.abs(this.elevatorTargetY - ed.baseY) < 0.2) {
            wantOpen = true;
          } else if (
            Math.abs(playerPos.x - 7.25) < 1.35 &&
            playerPos.z < -2.35 &&
            playerPos.z > -4.35 &&
            Math.abs(playerPos.y - ed.baseY) < 0.8
          ) {
            wantOpen = true;
          } else {
            for (const rv of this.rooms) {
              const tPos = rv.tenantRig?.group.position;
              if (
                tPos &&
                rv.tenantRig?.group.parent === this.scene &&
                Math.abs(tPos.x - 7.25) < 1.25 &&
                tPos.z < -2.2 &&
                tPos.z > -4.55 &&
                Math.abs(tPos.y - ed.baseY) < 0.65
              ) {
                wantOpen = true;
                break;
              }
            }
          }
        }
        const targetOpen = wantOpen ? 1 : 0;
        ed.open += (targetOpen - ed.open) * Math.min(1, dt * 5.5);
        ed.doorL.position.x = -0.36 - ed.open * 0.44;
        ed.doorR.position.x = 0.36 + ed.open * 0.44;
      }
    }
    // Animate temporary 3D hand prop (broom, watering can, coffee mug)
    if (this.playerHandPropGroup && this.playerHandPropTimer > 0) {
      this.playerHandPropTimer -= dt;
      if (this.playerHandPropKind === 'broom') {
        this.playerHandPropGroup.rotation.set(0, Math.sin(elapsed * 10) * 0.22, Math.sin(elapsed * 10) * 0.14);
      } else if (this.playerHandPropKind === 'watering') {
        this.playerHandPropGroup.rotation.x = 0.25 + Math.sin(elapsed * 8) * 0.18;
      } else {
        this.playerHandPropGroup.rotation.set(0, 0, Math.sin(elapsed * 6) * 0.08);
      }
      if (this.playerHandPropTimer <= 0) {
        this.playerHandPropGroup.visible = false;
        this.playerHandPropKind = null;
      }
    }

    this.animFrameCounter = (this.animFrameCounter + 1) & 3;
    this.animFrameParity = this.animFrameCounter & 1;
    // Soft pulse on active interactable ground highlight ring
    if (this.interactRing?.visible && this.interactRingMat) {
      const pulse = 1 + Math.sin(elapsed * 5.2) * 0.07;
      this.interactRing.scale.set(pulse, 1, pulse);
      this.interactRingMat.opacity = 0.56 + Math.sin(elapsed * 5.2) * 0.18;
    }
    // Update bobbing 3D Quest Waypoint Marker (throttle target scan to 4Hz, keep 60fps smooth bobbing!)
    if (this.questMarker) {
      this.questTargetTimer -= dt;
      if (this.questTargetTimer <= 0) {
        this.questTargetTimer = 0.25;
        let target: { x: number; y: number; z: number } | null = null;
        const activeTrash = state.trashSpots.find((t) => t.active);
        const brokenRoomIdx = state.rooms.findIndex((r) => r.lampBroken);
        const claimedChaps = state.story?.claimedChapters ?? [];
        const isEarlyTutorial = !claimedChaps.includes(1);
        const bannerUnlocked = state.tenantsServed > 0 || state.rooms.some((r) => r.tenant !== null);
        const hasEmptyRoomForBanner = state.rooms.some((r) => !r.tenant);

        if (state.ojolOrder?.active && state.ojolOrder.pickedUp && !state.ojolOrder.placedAtDoor) {
          const rv = this.rooms[state.ojolOrder.roomIndex];
          if (rv) target = { x: rv.centerX, y: rv.baseY + 2.55, z: -3.15 };
        } else if (state.buDewiOrder && state.buDewiOrder.pickedUp && !state.buDewiOrder.placedAtDoor) {
          const rv = this.rooms[state.buDewiOrder.roomIndex];
          if (rv) target = { x: rv.centerX, y: rv.baseY + 2.55, z: -3.15 };
        } else if (isEarlyTutorial && activeTrash) {
          target = { x: activeTrash.x, y: 1.25, z: activeTrash.z };
        } else if (isEarlyTutorial && brokenRoomIdx >= 0 && this.rooms[brokenRoomIdx]) {
          const rv = this.rooms[brokenRoomIdx];
          target = { x: rv.centerX + 0.72, y: rv.baseY + 2.35, z: -3.2 };
        } else if (isEarlyTutorial && state.prospectiveTenant) {
          target = { x: 1.45, y: 2.45, z: 3.85 };
        } else if (!claimedChaps.includes(2) && bannerUnlocked && !state.bannerInstalled && hasEmptyRoomForBanner) {
          target = { x: -3.6, y: 2.05, z: 5.75 };
        }
        this.cachedQuestTarget = target;
      }
      if (this.cachedQuestTarget) {
        this.questMarker.visible = true;
        this.questMarker.position.set(
          this.cachedQuestTarget.x,
          this.cachedQuestTarget.y + Math.sin(elapsed * 4.2) * 0.16,
          this.cachedQuestTarget.z
        );
        this.questMarker.rotation.y = elapsed * 2.2;
      } else {
        this.questMarker.visible = false;
      }
    }
    // The Sims-style deterministic cutaway: consistently hide roofs & upper floor above the player's current room/veranda
    // (for BOTH Blok A & Blok B, Floor 1 & Floor 2, rooms & bathrooms) so rotating the camera NEVER flickers!
    const inBuilding = playerPos.z < -2.35;
    const inRoom = playerPos.z < -3.25;
    const inBlockB = playerPos.x > 7.8;
    const playerFloor: 1 | 2 = playerPos.y > 1.8 ? 2 : 1;
    const camBehindRoof = cameraPos.z < -2.5 && playerPos.z > cameraPos.z + 1.2;
    const showRoofA = !isIsometric || (!(inBuilding && !inBlockB) && !camBehindRoof);
    const showRoofB = !isIsometric || (!(inBuilding && inBlockB) && !camBehindRoof);
    this.roofGroup.visible = showRoofA;
    this.ceilingMesh.visible = showRoofA;
    this.blockBRoof.visible = showRoofB;
    // Laundry interior roof cutaway + smooth swinging entry door!
    const inLaundry =
      state.upgrades.lahan_baru &&
      state.sideBusiness === 'laundry' &&
      playerPos.x >= 18.08 &&
      playerPos.x <= 20.95 &&
      playerPos.z >= 0.08 &&
      playerPos.z <= 4.98;
    if (this.laundryRoofGroup) {
      this.laundryRoofGroup.visible = !inLaundry;
    }
    if (this.laundryDoorPivot) {
      const targetAngle = state.laundry?.doorOpen ? Math.PI * 0.52 : 0;
      this.laundryDoorAngle += (targetAngle - this.laundryDoorAngle) * Math.min(1, dt * 8);
      this.laundryDoorPivot.rotation.y = this.laundryDoorAngle;
    }
    // CRITICAL: When inside a Floor 1 room/veranda of Blok A OR Blok B, hide Floor 2 of that block cleanly ala The Sims!
    const hideFloor2A = isIsometric && inBuilding && !inBlockB && playerFloor === 1;
    const hideFloor2B = isIsometric && inBuilding && inBlockB && playerFloor === 1;
    this.secondFloorGroup.visible = Boolean(state.upgrades.lantai_2) && !hideFloor2A;
    this.blockBSecondFloorGroup.visible = Boolean(state.upgrades.blok_b_lantai_2) && !hideFloor2B;
    if (this.floor2RightRailMesh) {
      this.floor2RightRailMesh.visible = !state.upgrades.blok_b_lantai_2;
    }
    // Also hide the front kos residence sign when inside a room so it never obscures the view!
    this.fasadMewahGroup.visible = Boolean(state.upgrades.fasad_mewah) && showRoofA;
    this.floor2LuxPillars.visible = Boolean(state.upgrades.fasad_mewah) && !hideFloor2A;
    this.blockBLuxGroup.visible = Boolean(state.upgrades.fasad_mewah) && showRoofB;
    this.blockBFloor2LuxPillars.visible = Boolean(state.upgrades.fasad_mewah) && !hideFloor2B;

    // Animate luxury centerpiece koi pond (swimming koi + expanding ripples) when owned & near camera!
    if (this.kolamMewahGroup.visible && Math.hypot(playerPos.x - 7.45, playerPos.z - 1.65) < 20) {
      const cxK = 7.45;
      const czK = 1.65;
      for (const koi of this.kolamMewahKoi) {
        const ang = elapsed * koi.speed + koi.phase;
        koi.mesh.position.x = cxK + Math.cos(ang) * koi.radius;
        koi.mesh.position.z = czK + Math.sin(ang) * koi.radius;
        koi.mesh.rotation.y = -ang + (koi.speed > 0 ? 0 : Math.PI);
      }
      for (let i = 0; i < this.kolamMewahRipples.length; i++) {
        const rp = this.kolamMewahRipples[i];
        const phase = (elapsed * 0.65 + i / this.kolamMewahRipples.length) % 1;
        const sc = 0.6 + phase * 1.65;
        rp.scale.set(sc, sc, 1);
        (rp.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.45;
      }
      for (const drop of this.kolamMewahDrops) {
        const t = (elapsed * 1.35 + drop.phase) % 1;
        let r = 0;
        let y = 0.32;
        if (drop.tier === 0) {
          // Top spire jet spraying up & arcing down into upper bowl (y: 1.96 -> 2.32 -> 1.56)
          r = 0.06 + t * 0.36;
          y = 1.94 + Math.sin(t * Math.PI) * 0.42 - t * 0.38;
        } else if (drop.tier === 1) {
          // Cascading from upper bowl rim (r=0.48, y=1.56) into lower bowl (r=0.72, y=0.96)
          r = 0.47 + t * 0.24;
          y = 1.56 - t * t * 0.6;
        } else {
          // Cascading from lower bowl rim (r=0.88, y=0.96) into koi pond surface (r=1.18, y=0.32)
          r = 0.87 + t * 0.3;
          y = 0.96 - t * t * 0.64;
        }
        drop.mesh.position.set(cxK + Math.cos(drop.angle) * r, y, czK + Math.sin(drop.angle) * r);
      }
    }

    // Animate sparkling water fountain arcs + cascading lower-ring splashes + expanding pond ripples when nearby!
    if (
      this.tamanMewahGroup.visible &&
      this.fountainDrops.length > 0 &&
      Math.hypot(playerPos.x - -4.3, playerPos.z - 1.35) < 19
    ) {
      const half = Math.floor(this.fountainDrops.length / 2);
      for (let i = 0; i < this.fountainDrops.length; i++) {
        const drop = this.fountainDrops[i];
        if (i < half) {
          // Upper nozzle arcs falling into upper & lower bowls
          const phase = (elapsed * 1.45 + i / half) % 1;
          const angle = (i / half) * Math.PI * 2 + elapsed * 0.45;
          const radius = 0.06 + phase * 0.56;
          const y = 1.76 - 0.96 * phase * phase + 0.28 * phase;
          drop.position.set(-4.3 + Math.cos(angle) * radius, y, 1.35 + Math.sin(angle) * radius);
          drop.scale.setScalar(0.75 + (1 - phase) * 0.45);
        } else {
          // Lower bowl rim cascading splash droplets landing right into the lower pond ring!
          const j = i - half;
          const phase = (elapsed * 1.85 + j / half) % 1;
          const angle = (j / half) * Math.PI * 2 - elapsed * 0.35;
          const radius = 0.64 + phase * 0.42;
          const y = 0.85 - 0.62 * phase * phase + 0.08 * phase;
          drop.position.set(-4.3 + Math.cos(angle) * radius, y, 1.35 + Math.sin(angle) * radius);
          drop.scale.setScalar(0.65 + (1 - phase) * 0.55);
        }
      }
      // Expanding concentric ripple rings across the lower pond ring
      for (let ri = 0; ri < this.fountainRipples.length; ri++) {
        const rMesh = this.fountainRipples[ri];
        const phase = (elapsed * 0.72 + ri / this.fountainRipples.length) % 1;
        const sc = 0.72 + phase * 0.66;
        rMesh.scale.set(sc, sc, 1);
        (rMesh.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.62;
      }
    }

    // Smart 360° Line-of-Sight Wall Cutaway for Laundry walls so walls NEVER block camera view of Juragan!
    if (this.laundryBackWall) {
      const blocksBack = segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, 20.85, 21.15, 0.0, 5.1);
      this.laundryBackWall.visible = !blocksBack;
    }
    if (this.laundryRightWall) {
      const blocksRight = segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, 17.5, 21.1, 4.92, 5.18);
      this.laundryRightWall.visible = !blocksRight;
    }
    if (this.laundryLeftWallGroup) {
      const blocksLeft = segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, 17.5, 21.1, -0.08, 0.2);
      this.laundryLeftWallGroup.visible = !blocksLeft;
    }

    // Smart 360° Line-of-Sight Wall Cutaway for ALL kos rooms (both Floor 1 & Floor 2, Blok A & Blok B!):
    // Automatically hides any room wall standing between the camera and Juragan from ANY rotation angle!
    const camBehindBuilding = cameraPos.z < -2.5 && playerPos.z > cameraPos.z + 1.2;
    if (camBehindBuilding && isIsometric) {
      this.roofGroup.visible = false;
      this.blockBRoof.visible = false;
      this.ceilingMesh.visible = false;
    }
    for (const rv of this.rooms) {
      const isPlayerInThisRoom =
        inRoom &&
        rv.floor === playerFloor &&
        Math.abs(playerPos.x - rv.centerX) < 2.05;
      // Generous padded bounds so adjacent wall/door/window panels never fill the lens when rotating camera
      const pad = 1.45;
      const blocksFront = segmentIntersectsBox2D(
        cameraPos.x, cameraPos.z, playerPos.x, playerPos.z,
        rv.centerX - 2.0 - pad, rv.centerX + 2.0 + pad, -3.65, -2.85
      );
      const blocksBack = segmentIntersectsBox2D(
        cameraPos.x, cameraPos.z, playerPos.x, playerPos.z,
        rv.centerX - 2.05 - pad, rv.centerX + 2.05 + pad, -8.55, -7.75
      );
      const blocksLeft = segmentIntersectsBox2D(
        cameraPos.x, cameraPos.z, playerPos.x, playerPos.z,
        rv.centerX - 2.35, rv.centerX - 1.65, -8.4 - pad * 0.5, -2.9 + pad * 0.5
      );
      const blocksRight = segmentIntersectsBox2D(
        cameraPos.x, cameraPos.z, playerPos.x, playerPos.z,
        rv.centerX + 1.65, rv.centerX + 2.35, -8.4 - pad * 0.5, -2.9 + pad * 0.5
      );

      if (isPlayerInThisRoom) {
        rv.frontWallGroup.visible = false;
        rv.backWallMesh.visible = !blocksBack && cameraPos.z > -7.9;
        rv.leftWallMesh.visible = !blocksLeft;
        rv.rightWallMesh.visible = !blocksRight;
      } else {
        rv.frontWallGroup.visible = !blocksFront;
        rv.backWallMesh.visible = !blocksBack;
        rv.leftWallMesh.visible = !blocksLeft;
        rv.rightWallMesh.visible = !blocksRight;
      }
    }

    // Universal Camera-to-Juragan Raycast Occlusion Fade:
    // Any 3D object (wall, fence, pillar, roof, tree, awning, kiosk) standing between camera & Juragan turns translucent automatically!
    this.updateCameraOcclusionFade(cameraPos, playerPos);

    if (this.playerRig) {
      const targetLean = this.playerSprinting ? 0.14 : 0;
      this.playerRig.group.rotation.x += (targetLean - this.playerRig.group.rotation.x) * Math.min(1, dt * 10);
      this.playerRig.update(dt);
    }

    // Update 3D action feedback particles (coins, sparkles, hearts, dust, alerts)
    for (let i = this.feedbackParticles.length - 1; i >= 0; i--) {
      const p = this.feedbackParticles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.scene.remove(p.mesh);
        const pMat = p.mesh.material as THREE.MeshBasicMaterial;
        if (this.feedbackMatPool.length < 16) {
          this.feedbackMatPool.push(pMat);
        } else {
          pMat.dispose();
        }
        this.feedbackParticles.splice(i, 1);
        continue;
      }
      const k = p.age / p.life;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y -= 2.2 * dt;
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * 1.2 * dt;
      const sc = Math.max(0.01, 1 - k * 0.85);
      p.mesh.scale.setScalar(sc);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - k;
    }

    this.rooms.forEach((rv, idx) => {
      rv.door.currentAngle += (rv.door.targetAngle - rv.door.currentAngle) * Math.min(1, dt * 8);
      rv.door.pivot.rotation.y = rv.door.currentAngle;
      rv.bathDoor.currentAngle += (rv.bathDoor.targetAngle - rv.bathDoor.currentAngle) * Math.min(1, dt * 8);
      rv.bathDoor.pivot.rotation.y = rv.bathDoor.currentAngle;

      // Closed-room interior culling: hide high-poly beds/chairs/fans/furniture inside closed rooms when player is outside!
      // Cuts late-game draw calls by ~600+ meshes with zero visual difference (re-enables the instant door opens > 3° or roof cuts away).
      const roomInteriorVisible =
        rv.door.currentAngle > 0.05 ||
        (playerPos.z < -2.2 && Math.abs(playerPos.x - rv.centerX) < 3.6 && Math.abs(playerPos.y - rv.baseY) < 2.2) ||
        (!showRoofA && rv.block === 'A') ||
        (!showRoofB && rv.block === 'B');
      const shouldCullInterior = !roomInteriorVisible;
      if (rv.interiorCulled !== shouldCullInterior) {
        rv.interiorCulled = shouldCullInterior;
        for (const ft in rv.furnitureMeshes) {
          const fg = rv.furnitureMeshes[ft as FurnitureType];
          fg.visible = !shouldCullInterior && Boolean(fg.userData.installed);
        }
      }

      const rState = state.rooms[idx];
      if (!shouldCullInterior && rv.furnitureMeshes.kipas.visible && rState?.fanOn !== false) {
        rv.fanBlades.rotation.z += dt * 11;
        rv.furnitureMeshes.kipas.rotation.y = Math.PI * 0.25 + Math.sin(elapsed * 1.4 + idx) * 0.42;
      }
      const act = rState?.tenant?.activity;
      if (rv.tenantRig && this.talkingTenantRoomIndex === idx && act !== 'sleeping') {
        // Tenant stops walking & turns politely toward Juragan during conversation!
        rv.tenantRig.setWalking(false);
        rv.tenantRig.group.getWorldPosition(this.tmpTenantWorld);
        const dx = playerPos.x - this.tmpTenantWorld.x;
        const dz = playerPos.z - this.tmpTenantWorld.z;
        if (Math.hypot(dx, dz) > 0.05) {
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - rv.tenantRig.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          rv.tenantRig.group.rotation.y += diff * Math.min(1, dt * 8);
        }
      } else if (
        rv.tenantRig &&
        rv.tenantRoam &&
        (act === 'chatting_yard' ||
          act === 'garden_bench' ||
          act === 'strolling_yard' ||
          act === 'shopping_kios' ||
          Boolean(rv.tenantRoam.returningForActivity))
      ) {
        const roam = rv.tenantRoam;
        const pos = rv.tenantRig.group.position;
        if (rv.tenantRig.group.parent !== this.scene) this.scene.add(rv.tenantRig.group);

        const pickYardSpot = (): [number, number, number] => {
          const spots: [number, number, number][] = [
            [2.4, 0.3, Math.PI * 0.35],
            [2.8, 3.85, -Math.PI * 0.65],
            [-1.85, 0.45, Math.PI * 0.25],
            [-3.4, 0.55, -Math.PI * 0.25],
            [-3.5, 4.65, Math.PI * 0.75],
            [1.6, 4.55, Math.PI],
            [-5.2, 0.2, Math.PI * 0.2],
            [3.15, -0.45, Math.PI * 0.4],
          ];
          if (state.upgrades.lahan_baru) {
            spots.push(
              [12.4, 4.45, Math.PI * 0.75],
              [13.6, 2.25, Math.PI * 0.45],
              [15.6, 4.1, -Math.PI * 0.7],
              [12.6, -0.35, 0.15],
              [15.2, 0.6, -Math.PI * 0.35],
              [7.45, 4.65, Math.PI]
            );
            if (state.sideBusiness === 'laundry') {
              spots.push(
                [18.5, 0.65, -Math.PI * 0.5],
                [18.2, 2.6, -Math.PI * 0.45]
              );
            }
          }
          if (state.yardDecor?.gazebo_taman) {
            spots.push([-3.55, 2.8, -Math.PI * 0.5]);
          }
          // Prefer spots at least 1.8m away from every other tenant AND >= 3.2m from current position so NPCs don't pace back and forth in one spot!
          const takenCoords: [number, number][] = [];
          this.rooms.forEach((other, oIdx) => {
            if (oIdx === idx || !other.tenantRig || !other.tenantRig.group.visible) return;
            takenCoords.push([other.tenantRig.group.position.x, other.tenantRig.group.position.z]);
            const oWps = other.tenantRoam?.waypoints;
            if (oWps && oWps.length > 0) {
              const last = oWps[oWps.length - 1];
              takenCoords.push([last.x, last.z]);
            }
          });
          const freeSpots = spots.filter(
            (s) =>
              Math.hypot(s[0] - pos.x, s[1] - pos.z) >= 3.2 &&
              !takenCoords.some(([tx, tz]) => Math.hypot(s[0] - tx, s[1] - tz) < 1.8)
          );
          const fallbackFree = spots.filter(
            (s) => !takenCoords.some(([tx, tz]) => Math.hypot(s[0] - tx, s[1] - tz) < 1.8)
          );
          const pool = freeSpots.length > 0 ? freeSpots : fallbackFree.length > 0 ? fallbackFree : spots;
          return pool[Math.floor(Math.random() * pool.length)];
        };

        const buildToRoomWaypoints = (): { x: number; y: number; z: number }[] => {
          const wps: { x: number; y: number; z: number }[] = [];
          if (rv.floor === 2) {
            const useLift = this.elevatorGroup.visible && (rv.block === 'B' || Math.random() < 0.7);
            if (useLift) {
              const approachX = pos.x >= 7.25 ? 11.4 : 2.95;
              this.pushKolamSafeWaypoints(wps, pos.x, pos.z, approachX, 0.55);
              wps.push({ x: approachX, y: 0.0, z: 0.55 });
              wps.push({ x: 7.25, y: 0.0, z: -2.25 });
              wps.push({ x: 7.25, y: 0.16, z: -3.95 });
              wps.push({ x: 7.25, y: FLOOR2_Y, z: -3.95 });
              wps.push({ x: 7.25, y: FLOOR2_Y, z: -2.22 });
            } else {
              this.pushKolamSafeWaypoints(wps, pos.x, pos.z, -6.82, 2.05);
              wps.push({ x: -6.82, y: 0.0, z: 2.05 });
              wps.push({ x: -6.82, y: 0.24, z: 1.5 });
              wps.push({ x: -6.82, y: 3.24, z: -1.3 });
              wps.push({ x: -6.82, y: FLOOR2_Y, z: -2.22 });
              if (rv.block === 'B') {
                wps.push({ x: 7.25, y: FLOOR2_Y, z: -2.22 });
              }
            }
            wps.push({ x: rv.centerX, y: FLOOR2_Y, z: -2.22 });
            wps.push({ x: rv.centerX, y: FLOOR2_Y, z: -5.1 });
          } else {
            const entryX = rv.block === 'B' ? 11.8 : rv.centerX;
            const entryZ = rv.block === 'B' ? -0.35 : -1.95;
            this.pushKolamSafeWaypoints(wps, pos.x, pos.z, entryX, entryZ);
            if (rv.block === 'B') wps.push({ x: 11.8, y: 0.0, z: -0.35 });
            wps.push({ x: rv.centerX, y: 0.08, z: -1.95 });
            wps.push({ x: rv.centerX, y: 0.14, z: -5.1 });
          }
          return wps;
        };

        const buildFromRoomToYardWaypoints = (spot: [number, number, number]): { x: number; y: number; z: number }[] => {
          return this.buildExitRoomWaypoints(rv, spot);
        };

        if (roam.mode === 'hangout' || roam.mode === 'in_room_brief' || roam.mode === 'away_outside') {
          rv.tenantRig.setWalking(false);
          const atBenchSeat =
            roam.mode === 'hangout' &&
            Boolean(roam.sitAtHangout && roam.benchSeat) &&
            Math.hypot(pos.x - roam.benchSeat![0], pos.z - roam.benchSeat![1]) < 0.45;
          rv.tenantRig.setSitting(atBenchSeat);
          roam.timer -= dt;
          if (roam.mode === 'hangout') {
            // Smoothly face hangout orientation
            let diff = roam.faceYaw - rv.tenantRig.group.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            rv.tenantRig.group.rotation.y += diff * Math.min(1, dt * 4);
            // Subtle periodic social gestures (nod / wave) so yard hangouts feel lively
            if (Math.random() < dt * 0.22) {
              rv.tenantRig.playGesture?.(atBenchSeat ? 'nod' : Math.random() < 0.55 ? 'nod' : 'wave', 1.25);
            }
          }
          if (roam.timer <= 0) {
            if (roam.mode === 'hangout') {
              const benchSeats = getYardBenchSeats(Boolean(state.upgrades.kolam_mewah));
              const occupiedSeats = this.rooms
                .filter((_, oIdx) => oIdx !== idx)
                .map((other) => other.tenantRoam?.benchSeat);
              const freeBench = findFreeBenchSeat(benchSeats, occupiedSeats);
              const roll = Math.random();
              const facilitySpots: [number, number, number][] = [];
              if (state.upgrades.lahan_baru && state.sideBusiness === 'laundry') {
                facilitySpots.push([18.5, 0.65, -Math.PI * 0.5], [18.2, 2.6, -Math.PI * 0.45]);
              }
              if (state.yardDecor?.gazebo_taman) {
                facilitySpots.push([-3.55, 2.8, -Math.PI * 0.5]);
              }
              if (roll < 0.30) {
                // Walk out through the front gate for errands / snacks outside the kos instead of pacing in the yard!
                roam.mode = 'walking_out_gate';
                roam.benchSeat = undefined;
                roam.sitAtHangout = false;
                const exitSideX = Math.random() < 0.5 ? -8.5 : 8.5;
                const wps: { x: number; y: number; z: number }[] = [];
                this.pushKolamSafeWaypoints(wps, pos.x, pos.z, 0.0, 4.35);
                wps.push({ x: 0.0, y: 0.0, z: 4.35 });
                wps.push({ x: 0.0, y: 0.0, z: 7.2 });
                wps.push({ x: exitSideX, y: 0.0, z: 7.6 });
                roam.waypoints = wps;
                roam.wpIdx = 0;
              } else if (!atBenchSeat && freeBench && roll < 0.52) {
                // Walk over to the garden/poolside bench and sit down to relax!
                roam.mode = 'returning_yard';
                roam.faceYaw = freeBench[2];
                roam.benchSeat = freeBench;
                roam.sitAtHangout = true;
                const wps: { x: number; y: number; z: number }[] = [];
                this.pushKolamSafeWaypoints(wps, pos.x, pos.z, freeBench[0], freeBench[1]);
                wps.push({ x: freeBench[0], y: 0.0, z: freeBench[1] });
                roam.waypoints = wps;
                roam.wpIdx = 0;
              } else if (facilitySpots.length > 0 && roll < 0.70) {
                // Visit Laundry or Gazebo with purpose!
                const fSpot = facilitySpots[Math.floor(Math.random() * facilitySpots.length)];
                roam.mode = 'returning_yard';
                roam.faceYaw = fSpot[2];
                roam.benchSeat = undefined;
                roam.sitAtHangout = false;
                const wps: { x: number; y: number; z: number }[] = [];
                this.pushKolamSafeWaypoints(wps, pos.x, pos.z, fSpot[0], fSpot[1]);
                wps.push({ x: fSpot[0], y: 0.0, z: fSpot[1] });
                roam.waypoints = wps;
                roam.wpIdx = 0;
              } else if (roll < 0.88) {
                // Walk back to their own room to chill briefly (including climbing stairs to Floor 2!)
                roam.mode = 'walking_to_room';
                roam.benchSeat = undefined;
                roam.sitAtHangout = false;
                roam.waypoints = buildToRoomWaypoints();
                roam.wpIdx = 0;
              } else {
                // Stroll to a distant open spot inside the kos yard
                const spot = pickYardSpot();
                roam.mode = 'returning_yard';
                roam.faceYaw = spot[2];
                roam.benchSeat = undefined;
                roam.sitAtHangout = false;
                const wps: { x: number; y: number; z: number }[] = [];
                this.pushKolamSafeWaypoints(wps, pos.x, pos.z, spot[0], spot[1]);
                wps.push({ x: spot[0], y: 0.0, z: spot[1] });
                roam.waypoints = wps;
                roam.wpIdx = 0;
              }
            } else if (roam.mode === 'in_room_brief') {
              // Walk back out of room (& down the stairs if Floor 2!) to yard
              const spot = pickYardSpot();
              roam.mode = 'returning_yard';
              roam.faceYaw = spot[2];
              roam.waypoints = buildFromRoomToYardWaypoints(spot);
              roam.wpIdx = 0;
            } else if (roam.mode === 'away_outside') {
              // Return from down the street through the front gate back into the kos yard
              const spot = pickYardSpot();
              roam.mode = 'returning_yard';
              roam.faceYaw = spot[2];
              const wps: { x: number; y: number; z: number }[] = [
                { x: 0.0, y: 0.0, z: 6.95 },
                { x: 0.0, y: 0.0, z: 4.35 },
              ];
              this.pushKolamSafeWaypoints(wps, 0.0, 4.35, spot[0], spot[1]);
              wps.push({ x: spot[0], y: 0.0, z: spot[1] });
              roam.waypoints = wps;
              roam.wpIdx = 0;
            }
          }
        } else {
          // Actively walking along 3D waypoints!
          const wp = roam.waypoints[roam.wpIdx];
          if (wp) {
            const dx = wp.x - pos.x;
            const dy = wp.y - pos.y;
            const dz = wp.z - pos.z;
            const dist3 = Math.hypot(dx, dy, dz);
            const speed = 1.48;
            if (dist3 > 0.12) {
              const step = Math.min(dist3, speed * dt);
              const horiz = Math.hypot(dx, dz);
              if (horiz > 0.04) {
                const prevX = pos.x;
                const prevZ = pos.z;
                const nearLiftShaft =
                  this.elevatorGroup.visible && Math.abs(pos.x - 7.25) < 1.15 && (pos.z < -2.35 || wp.z < -2.35);
                const onStairsOrBalcony = pos.y > 0.2 || wp.y > 0.2 || nearLiftShaft;
                const { dirX, dirZ } = onStairsOrBalcony
                  ? { dirX: dx / horiz, dirZ: dz / horiz }
                  : this.steerAroundActors(rv.tenantRig.group, pos, dx, dz, state, Boolean(roam.benchSeat));
                const horizStep = (horiz / dist3) * step;
                pos.x += dirX * horizStep;
                pos.z += dirZ * horizStep;
                pos.y += (dy / dist3) * step;
                if (!onStairsOrBalcony) {
                  this.resolveNpcColliderPushout(pos, state, Boolean(roam.benchSeat));
                }
                const moved = Math.hypot(pos.x - prevX, pos.z - prevZ);
                const newDist3 = Math.hypot(wp.x - pos.x, wp.y - pos.y, wp.z - pos.z);
                const rAny = roam as unknown as {
                  stuckSec?: number;
                  bestDist?: number;
                  stuckCount?: number;
                };
                if (rAny.bestDist === undefined || newDist3 < rAny.bestDist - 0.06) {
                  rAny.bestDist = newDist3;
                  rAny.stuckSec = 0;
                } else if (!onStairsOrBalcony && (moved < horizStep * 0.35 || newDist3 >= rAny.bestDist - 0.03)) {
                  rAny.stuckSec = (rAny.stuckSec ?? 0) + dt;
                  if (rAny.stuckSec > 0.5) {
                    // Anti-shuffle & anti-stuck detour: commit to a clear side turn around the obstacle!
                    rAny.stuckSec = 0;
                    rAny.bestDist = undefined;
                    rAny.stuckCount = (rAny.stuckCount ?? 0) + 1;
                    const cachedTurn = this.npcAvoidTurn.get(rv.tenantRig.group);
                    const turnSign: 1 | -1 = cachedTurn
                      ? (rAny.stuckCount % 2 === 1 ? cachedTurn.sign : (cachedTurn.sign === 1 ? -1 : 1))
                      : (rAny.stuckCount % 2 === 1 ? 1 : -1);
                    this.npcAvoidTurn.set(rv.tenantRig.group, { sign: turnSign, expiresAt: performance.now() + 1800 });
                    if (rAny.stuckCount >= 3 && roam.wpIdx < roam.waypoints.length - 1) {
                      // Skip blocked intermediate/detour waypoint so NPC never loops around a pillar or narrow porch gap
                      roam.wpIdx += 1;
                      rAny.stuckCount = 0;
                    } else if (pos.y < 1.8 && pos.z < -0.6 && pos.x > 3.6 && pos.x < 9.2) {
                      // Step cleanly off the dispenser / corner-pillar / elevator porch pocket into open yard
                      roam.waypoints.splice(roam.wpIdx, 0, { x: pos.x < 6.5 ? 2.8 : 11.4, y: 0.0, z: 0.65 });
                    } else if (this.kolamMewahGroup.visible && pos.y < 1.8 && pos.x > 3.9 && pos.x < 11.0 && pos.z > -0.7 && pos.z < 4.0) {
                      const escZ = pos.z < 1.65 ? -1.15 : 4.45;
                      const escX = pos.x < 5.6 ? 3.75 : pos.x > 9.3 ? 11.15 : pos.x;
                      roam.waypoints.splice(roam.wpIdx, 0, { x: escX, y: 0.0, z: escZ });
                    } else if (pos.y < 1.8 && pos.x < -2.6 && pos.z > 2.6) {
                      roam.waypoints.splice(roam.wpIdx, 0, { x: -2.2, y: 0.0, z: 2.2 });
                    } else if (roam.mode === 'returning_yard' && rAny.stuckCount >= 2) {
                      const fresh = pickYardSpot();
                      roam.faceYaw = fresh[2];
                      roam.benchSeat = undefined;
                      const wps: { x: number; y: number; z: number }[] = [{ x: 0.0, y: 0.0, z: 2.2 }];
                      this.pushKolamSafeWaypoints(wps, 0.0, 2.2, fresh[0], fresh[1]);
                      wps.push({ x: fresh[0], y: 0.0, z: fresh[1] });
                      roam.waypoints = wps;
                      roam.wpIdx = 0;
                      rAny.stuckCount = 0;
                    } else {
                      const detour = computeSideDetour(pos.x, pos.z, dx, dz, turnSign, 1.65, Boolean(state.upgrades.lahan_baru));
                      if (roam.waypoints.length >= 10) {
                        roam.waypoints[roam.wpIdx] = { x: detour.x, y: pos.y, z: detour.z };
                      } else {
                        roam.waypoints.splice(roam.wpIdx, 0, { x: detour.x, y: pos.y, z: detour.z });
                      }
                    }
                  }
                }
                const targetYaw = Math.atan2(dirX, dirZ);
                let diff = targetYaw - rv.tenantRig.group.rotation.y;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                rv.tenantRig.group.rotation.y += diff * Math.min(1, dt * 8);
              } else {
                const liftStep = Math.min(Math.abs(dy), 2.4 * dt);
                pos.y += Math.sign(dy) * liftStep;
                if (this.elevatorGroup.visible && Math.abs(pos.x - 7.25) < 0.85 && pos.z < -3.05) {
                  this.elevatorTargetY = Math.max(0, Math.min(FLOOR2_Y, pos.y));
                  rv.tenantRig.group.rotation.y = 0;
                  rv.tenantRig.setWalking(false);
                  rv.tenantRig.setSitting(false);
                }
              }
              if (horiz > 0.04) {
                rv.tenantRig.setWalking(true);
                rv.tenantRig.setSitting(false);
              }
            } else {
              pos.set(wp.x, wp.y, wp.z);
              roam.wpIdx += 1;
              const rReset = roam as unknown as { stuckSec?: number; bestDist?: number; stuckCount?: number };
              rReset.stuckSec = 0;
              rReset.bestDist = undefined;
              rReset.stuckCount = 0;
              if (roam.wpIdx >= roam.waypoints.length) {
                rv.tenantRig.setWalking(false);
                if (roam.mode === 'walking_to_room' && roam.returningForActivity) {
                  const targetAct = roam.returningForActivity;
                  if (roam.doorAutoClose) {
                    rv.door.targetAngle = rState?.doorOpen ? Math.PI * 0.55 : 0;
                  }
                  rv.tenantRoam = undefined;
                  const parentObj =
                    rv.floor === 2
                      ? rv.block === 'B'
                        ? this.blockBSecondFloorGroup
                        : this.secondFloorGroup
                      : rv.block === 'B'
                        ? this.blockBGroup
                        : this.scene;
                  if (rv.tenantRig.group.parent !== parentObj) parentObj.add(rv.tenantRig.group);
                  const bedZ = rv.block === 'B' ? -8.3 : -7.1;
                  if (targetAct === 'sleeping') {
                    rv.tenantRig.setSitting(false);
                    rv.tenantRig.group.position.set(rv.centerX - 1.07, rv.baseY + 0.68, bedZ + 0.85);
                    rv.tenantRig.group.rotation.set(-Math.PI / 2, 0, 0);
                  } else {
                    const chilling = !rState?.invitedIn;
                    rv.tenantRig.setSitting(chilling);
                    rv.tenantRig.group.position.set(
                      rv.centerX - (chilling ? 0.62 : 0.25),
                      rv.baseY + (chilling ? 0.14 : 0.08),
                      chilling ? bedZ + 0.35 : -5.1
                    );
                    rv.tenantRig.group.rotation.set(0, chilling ? Math.PI * 0.45 : 0, 0);
                  }
                } else if (roam.mode === 'walking_to_room') {
                  roam.mode = 'in_room_brief';
                  roam.timer = 12 + Math.random() * 8;
                } else if (roam.mode === 'walking_out_gate' && roam.returningForActivity === 'out') {
                  if (roam.doorAutoClose) {
                    rv.door.targetAngle = rState?.doorOpen ? Math.PI * 0.55 : 0;
                  }
                  rv.tenantRoam = undefined;
                  rv.tenantRig.group.visible = false;
                } else if (roam.mode === 'walking_out_gate') {
                  roam.mode = 'away_outside';
                  roam.timer = 18 + Math.random() * 14;
                } else {
                  roam.mode = 'hangout';
                  roam.timer = roam.sitAtHangout && roam.benchSeat ? 14 + Math.random() * 8 : 10 + Math.random() * 7;
                }
              }
            }
          }
        }

        // Auto-open & close tenant's own room door cleanly as they walk through it!
        const nearOwnDoor =
          Math.abs(pos.x - rv.centerX) < 0.85 &&
          Math.abs(pos.z - -3.5) < 1.15 &&
          Math.abs(pos.y - rv.baseY) < 0.85;
        if (nearOwnDoor) {
          rv.door.targetAngle = Math.PI * 0.55;
          roam.doorAutoClose = true;
        } else if (roam.doorAutoClose) {
          rv.door.targetAngle = rState?.doorOpen ? Math.PI * 0.55 : 0;
          roam.doorAutoClose = false;
        }
      }
      if (rv.tenantRig) {
        const hiddenAway = act === 'out' || rv.tenantRoam?.mode === 'away_outside';
        // Hide static room tenantRig while the newly accepted tenant is still walking into the room or away outside!
        rv.tenantRig.group.visible = !hiddenAway && !(this.movingInTenant && this.movingInTenant.roomIndex === idx);
        if (rv.tenantRig.group.visible) {
          // Cull bone updates for indoor tenants behind closed doors when Juragan is outside!
          const tp = rv.tenantRig.group.position;
          const closedIndoor =
            !isIsometric &&
            tp.z < -3.65 &&
            !rState?.doorOpen &&
            rv.door.currentAngle < 0.15 &&
            playerPos.z > -3.15 &&
            this.talkingTenantRoomIndex !== idx;
          if (!closedIndoor) {
            // Subtle head look-at when Juragan is talking or standing nearby!
            const nearJuragan =
              act !== 'sleeping' &&
              Math.abs(tp.y - playerPos.y) < 1.2 &&
              Math.hypot(tp.x - playerPos.x, tp.z - playerPos.z) < 4.0;
            rv.tenantRig.setLookTarget?.(
              this.talkingTenantRoomIndex === idx || nearJuragan ? playerPos : null
            );
            // Tiered LOD animation rate for large kos (12–16+ tenants): full rate nearby, 1/2 mid, 1/4 far!
            const tenantDist = Math.hypot(tp.x - playerPos.x, tp.z - playerPos.z);
            if (tenantDist < 11) {
              rv.tenantRig.update(dt);
            } else if (tenantDist < 20) {
              if ((this.animFrameCounter & 1) === (idx & 1)) {
                rv.tenantRig.update(dt * 2);
              }
            } else if ((this.animFrameCounter & 3) === (idx & 3)) {
              rv.tenantRig.update(dt * 4);
            }
          }
        }
      }
    });

    // Live outdoor anti-stacking separation pass so tenants, prospective tenant, Kang Ujang, & Juragan NEVER overlap!
    const outdoorRigs: { pos: THREE.Vector3; movable: boolean }[] = [];
    if (this.playerRoot.position.y < 1.5 && this.playerRoot.position.z > -2.5) {
      outdoorRigs.push({ pos: this.playerRoot.position, movable: false });
    }
    this.rooms.forEach((rv, idx) => {
      const act = state.rooms[idx]?.tenant?.activity;
      if (
        rv.tenantRig &&
        rv.tenantRig.group.visible &&
        rv.tenantRig.group.position.y < 0.5 &&
        rv.tenantRig.group.position.z > -1.0 &&
        rv.tenantRig.group.position.z < 4.8 &&
        (act === 'chatting_yard' || act === 'strolling_yard' || act === 'shopping_kios')
      ) {
        outdoorRigs.push({ pos: rv.tenantRig.group.position, movable: true });
      }
    });
    if (this.prospectiveRig && this.prospectiveRig.group.visible) {
      outdoorRigs.push({ pos: this.prospectiveRig.group.position, movable: false });
    }
    const minSep = 0.88;
    for (let i = 0; i < outdoorRigs.length; i++) {
      for (let j = i + 1; j < outdoorRigs.length; j++) {
        const a = outdoorRigs[i];
        const b = outdoorRigs[j];
        if (!a.movable && !b.movable) continue;
        let dx = b.pos.x - a.pos.x;
        let dz = b.pos.z - a.pos.z;
        let dist = Math.hypot(dx, dz);
        if (dist < minSep) {
          if (dist < 0.001) {
            dx = 0.7;
            dz = 0.7;
            dist = 1;
          }
          const push = (minSep - dist) * 0.55;
          const nx = (dx / dist) * push;
          const nz = (dz / dist) * push;
          if (a.movable && b.movable) {
            a.pos.x -= nx;
            a.pos.z -= nz;
            b.pos.x += nx;
            b.pos.z += nz;
          } else if (a.movable) {
            a.pos.x -= nx * 1.6;
            a.pos.z -= nz * 1.6;
          } else if (b.movable) {
            b.pos.x += nx * 1.6;
            b.pos.z += nz * 1.6;
          }
        }
      }
    }

    // Animate 3D Pak RT Hendra Intro Cutscene (approach Juragan -> talk -> walk out gate & down sidewalk!)
    if (this.pakRtRig) {
      this.pakRtRig.setUmbrella(state.weather === 'rain', 0x7c2d12);
      this.pakRtRig.update(dt);
      const pos = this.pakRtRig.group.position;
      if (this.pakRtPhase === 'approach') {
        const tx = 0.0;
        const tz = 2.35;
        const dx = tx - pos.x;
        const dz = tz - pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.14) {
          const step = Math.min(d, dt * 1.65);
          pos.x += (dx / d) * step;
          pos.z += (dz / d) * step;
          this.pakRtRig.group.rotation.y = Math.atan2(dx, dz);
          this.pakRtRig.setWalking(true);
        } else {
          pos.set(tx, 0.02, tz);
          this.pakRtRig.group.rotation.y = 0; // face Juragan at z ~ 3.65
          this.pakRtRig.setWalking(false);
          this.pakRtRig.playGesture?.('wave', 1.2);
          this.pakRtPhase = 'talking';
          const cb = this.pakRtOnArrived;
          this.pakRtOnArrived = null;
          cb?.();
        }
      } else if (this.pakRtPhase === 'leaving_sidestep') {
        // Step cleanly around Juragan (standing at x = 0, z = 3.72) without ever colliding/clipping!
        const tx = -1.05;
        const tz = 3.95;
        const dx = tx - pos.x;
        const dz = tz - pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.16) {
          const step = Math.min(d, dt * 1.85);
          pos.x += (dx / d) * step;
          pos.z += (dz / d) * step;
          this.pakRtRig.group.rotation.y = Math.atan2(dx, dz);
          this.pakRtRig.setWalking(true);
        } else {
          this.pakRtPhase = 'leaving_gate';
        }
      } else if (this.pakRtPhase === 'leaving_gate') {
        const tx = -0.35;
        const tz = 6.95;
        const dx = tx - pos.x;
        const dz = tz - pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.2) {
          const step = Math.min(d, dt * 1.9);
          pos.x += (dx / d) * step;
          pos.z += (dz / d) * step;
          this.pakRtRig.group.rotation.y = Math.atan2(dx, dz);
          this.pakRtRig.setWalking(true);
        } else {
          pos.y = 0.13;
          this.pakRtPhase = 'leaving_sidewalk';
        }
      } else if (this.pakRtPhase === 'leaving_sidewalk') {
        const tx = 17.8;
        const tz = 6.95;
        const dx = tx - pos.x;
        const dz = tz - pos.z;
        const d = Math.hypot(dx, dz);
        const step = Math.min(d, dt * 2.1);
        pos.x += (dx / (d || 1)) * step;
        pos.z += (dz / (d || 1)) * step;
        this.pakRtRig.group.rotation.y = Math.atan2(dx, dz);
        this.pakRtRig.setWalking(true);
        if (!this.pakRtLeftNotified && pos.x >= 5.2) {
          this.pakRtLeftNotified = true;
          const cb = this.pakRtOnLeft;
          this.pakRtOnLeft = null;
          cb?.();
        }
        if (pos.x >= 17.2) {
          this.scene.remove(this.pakRtRig.group);
          this.pakRtRig = null;
          this.pakRtBadge = null;
          this.pakRtPhase = 'done';
        }
      }
      if (this.pakRtBadge) {
        this.pakRtBadge.position.y = 2.38 + Math.sin(elapsed * 3.5) * 0.05;
      }
    }

    // Animate 3D Kucing Oyen: shelter under kos terrace roof during rain, stroll in the yard when clear!
    if (this.petCatGroup) {
      if (state.weather === 'rain') {
        const shelterX = -1.75;
        const shelterZ = -2.15;
        const dx = shelterX - this.petCatGroup.position.x;
        const dz = shelterZ - this.petCatGroup.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.08) {
          const step = Math.min(dist, dt * 1.9);
          this.petCatGroup.position.x += (dx / dist) * step;
          this.petCatGroup.position.z += (dz / dist) * step;
          this.petCatGroup.position.y = 0.02 + Math.abs(Math.sin(elapsed * 8.5)) * 0.025;
          this.petCatGroup.rotation.y = Math.atan2(dx, dz);
          this.petCatGroup.rotation.z = Math.sin(elapsed * 8.5) * 0.035;
        } else {
          this.petCatGroup.position.set(shelterX, 0.02, shelterZ);
          let diff = 0.22 - this.petCatGroup.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.petCatGroup.rotation.y += diff * Math.min(1, dt * 5);
          this.petCatGroup.rotation.z = 0;
        }
      } else {
        // Natural pet behavior: cozy rest/observe for ~6s, then playful short hop to next yard spot!
        const catSpots: [number, number][] = [
          [-1.3, 1.35],
          [0.9, 2.25],
          [2.1, 1.05],
          [-0.5, 2.85],
        ];
        const spotIdx = Math.floor(elapsed / 8.5) % catSpots.length;
        const [targetX, targetZ] = catSpots[spotIdx];
        const dx = targetX - this.petCatGroup.position.x;
        const dz = targetZ - this.petCatGroup.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.1) {
          const step = Math.min(dist, dt * 1.45);
          this.petCatGroup.position.x += (dx / dist) * step;
          this.petCatGroup.position.z += (dz / dist) * step;
          const hop = Math.abs(Math.sin(elapsed * 9.5));
          this.petCatGroup.position.y = 0.02 + hop * 0.055;
          this.petCatGroup.rotation.z = Math.sin(elapsed * 9.5) * 0.05;
          this.petCatGroup.rotation.x = -hop * 0.06;
          this.petCatGroup.rotation.y = Math.atan2(dx, dz);
        } else {
          this.petCatGroup.position.y = 0.02;
          this.petCatGroup.scale.set(1, 1 + Math.sin(elapsed * 2.4) * 0.018, 1);
          this.petCatGroup.rotation.z = Math.sin(elapsed * 1.1) * 0.025;
          this.petCatGroup.rotation.x = 0;
        }
      }
    }

    // Animate 3D Anjing Pug: shelter beside terrace roof during rain, playful hop & rest in the yard when clear!
    if (this.petDogGroup) {
      if (state.weather === 'rain') {
        const shelterX = -0.85;
        const shelterZ = -2.15;
        const dx = shelterX - this.petDogGroup.position.x;
        const dz = shelterZ - this.petDogGroup.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.08) {
          const step = Math.min(dist, dt * 1.95);
          this.petDogGroup.position.x += (dx / dist) * step;
          this.petDogGroup.position.z += (dz / dist) * step;
          this.petDogGroup.position.y = 0.02 + Math.abs(Math.sin(elapsed * 9.0)) * 0.04;
          this.petDogGroup.rotation.y = Math.atan2(dx, dz);
          this.petDogGroup.rotation.z = Math.sin(elapsed * 9.0) * 0.05;
        } else {
          this.petDogGroup.position.set(shelterX, 0.02, shelterZ);
          let diff = -0.18 - this.petDogGroup.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.petDogGroup.rotation.y += diff * Math.min(1, dt * 5);
          this.petDogGroup.rotation.z = 0;
          this.petDogGroup.rotation.x = 0;
        }
      } else {
        const dogSpots: [number, number][] = [
          [1.6, 2.4],
          [-0.2, 1.5],
          [2.6, 1.6],
          [0.6, 3.1],
        ];
        const spotIdx = Math.floor((elapsed + 3.5) / 9.0) % dogSpots.length;
        const [targetX, targetZ] = dogSpots[spotIdx];
        const dx = targetX - this.petDogGroup.position.x;
        const dz = targetZ - this.petDogGroup.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.1) {
          const step = Math.min(dist, dt * 1.5);
          this.petDogGroup.position.x += (dx / dist) * step;
          this.petDogGroup.position.z += (dz / dist) * step;
          const hop = Math.abs(Math.sin(elapsed * 10.5));
          this.petDogGroup.position.y = 0.02 + hop * 0.065;
          this.petDogGroup.rotation.z = Math.sin(elapsed * 10.5) * 0.06;
          this.petDogGroup.rotation.x = -hop * 0.06;
          this.petDogGroup.rotation.y = Math.atan2(dx, dz);
        } else {
          this.petDogGroup.position.y = 0.02;
          this.petDogGroup.scale.set(1, 1 + Math.sin(elapsed * 2.8) * 0.02, 1);
          this.petDogGroup.rotation.z = Math.sin(elapsed * 1.4) * 0.03;
          this.petDogGroup.rotation.x = 0;
        }
      }
    }

    // Animate 3D Kang Ujang (Staf Penjaga Kos):
    // 06:00-17:30 smooth waypoint patrol & sweep yard; 17:30-23:00 guard front gate; 23:00-06:00 off-duty (goes home).
    // If an unauthorized night guest is present during duty hours (06:00-23:00), Kang Ujang walks over to expel them!
    if (this.staffRig) {
      const staffOnDuty = state.timeOfDay >= 6 && state.timeOfDay < 23;
      this.staffRig.group.visible = staffOnDuty;
      if (staffOnDuty) {
        const sp = this.staffRig.group.position;
        let tx = sp.x;
        let tz = sp.z;
        let guardFaceYaw: number | null = null;
        let waiting = false;
        const chasingGuest = Boolean(state.nightGuest.active && this.nightGuestRig);

        if (chasingGuest && this.nightGuestRig) {
          const np = this.nightGuestRig.group.position;
          tx = np.x;
          tz = np.z + 0.9;
          this.staffWaitTimer = 0;
        } else if (state.timeOfDay >= 17.5) {
          // Evening gate guard shift (17:30 - 23:00)
          tx = -2.3;
          tz = 5.35;
          guardFaceYaw = 0;
          this.staffWaitTimer = 0;
        } else {
          // Daytime yard patrol & sweeping (06:00 - 17:30) using clean waypoints clear of the koi pond
          const waypoints: [number, number][] = [
            [-1.2, 4.4],
            [3.3, 3.6],
            [3.5, 0.9],
            [0.6, 0.85],
            [-1.4, 1.5],
          ];
          const [wx, wz] = waypoints[this.staffPatrolIdx % waypoints.length];
          tx = wx;
          tz = wz;
          const distToWp = Math.hypot(tx - sp.x, tz - sp.z);
          if (distToWp <= 0.22) {
            waiting = true;
            this.staffWaitTimer += dt;
            if (this.staffWaitTimer >= 2.4) {
              this.staffWaitTimer = 0;
              this.staffPatrolIdx = (this.staffPatrolIdx + 1) % waypoints.length;
              waiting = false;
            }
          }
        }

        const dx = tx - sp.x;
        const dz = tz - sp.z;
        const dStaff = Math.hypot(dx, dz);
        const speed = chasingGuest ? 2.25 : 1.28;
        const isMoving = !waiting && dStaff > 0.18;
        if (isMoving) {
          const { dirX, dirZ } = this.steerAroundActors(this.staffRig.group, sp, dx, dz, state, false);
          const blend = Math.min(1, dt * 6.5);
          this.staffDirX += (dirX - this.staffDirX) * blend;
          this.staffDirZ += (dirZ - this.staffDirZ) * blend;
          const dLen = Math.hypot(this.staffDirX, this.staffDirZ) || 1;
          const nx = this.staffDirX / dLen;
          const nz = this.staffDirZ / dLen;

          const step = Math.min(dStaff, dt * speed);
          sp.x += nx * step;
          sp.z += nz * step;
          sp.y = 0.02;
          this.resolveNpcColliderPushout(sp, state, false);

          const targetYaw = Math.atan2(nx, nz);
          let diff = targetYaw - this.staffRig.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.staffRig.group.rotation.y += diff * Math.min(1, dt * 6);
        } else if (guardFaceYaw !== null) {
          let diff = guardFaceYaw - this.staffRig.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.staffRig.group.rotation.y += diff * Math.min(1, dt * 5);
        }
        this.staffRig.setWalking(isMoving);
        this.staffRig.setUmbrella(state.weather === 'rain', 0x15803d);
        const staffDist = Math.hypot(
          this.staffRig.group.position.x - playerPos.x,
          this.staffRig.group.position.z - playerPos.z
        );
        if (staffDist < 15) {
          this.staffRig.update(dt);
        } else if (staffDist < 24 && this.animFrameParity === 0) {
          this.staffRig.update(dt * 2);
        }
      }
    }
    if (this.rivalSomadRig) {
      this.rivalSomadRig.setUmbrella(state.weather === 'rain', 0x991b1b);
      const rivalDist = Math.hypot(
        this.rivalSomadRig.group.position.x - playerPos.x,
        this.rivalSomadRig.group.position.z - playerPos.z
      );
      if (rivalDist < 15) {
        this.rivalSomadRig.update(dt);
      } else if (rivalDist < 24 && this.animFrameParity === 0) {
        this.rivalSomadRig.update(dt * 2);
      }
    }

    // Animate 3D Mbak Rini (Staf Penjaga Laundry): works 08:00-18:00, goes home when Laundry is closed!
    if (this.laundryStaffRig) {
      const laundryOpen = state.timeOfDay >= 8 && state.timeOfDay < 18;
      this.laundryStaffRig.group.visible = laundryOpen;
      if (laundryOpen) {
        const pos = this.laundryStaffRig.group.position;
        const dx = this.laundryStaffTargetX - pos.x;
        const dz = this.laundryStaffTargetZ - pos.z;
        const dist = Math.hypot(dx, dz);
        const moving = dist > 0.08;
        if (moving) {
          const step = Math.min(dist, 2.35 * dt);
          pos.x += (dx / dist) * step;
          pos.z += (dz / dist) * step;
          const moveYaw = Math.atan2(dx, dz);
          let diff = moveYaw - this.laundryStaffRig.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.laundryStaffRig.group.rotation.y += diff * Math.min(1, dt * 10);
        } else {
          let diff = this.laundryStaffFaceYaw - this.laundryStaffRig.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.laundryStaffRig.group.rotation.y += diff * Math.min(1, dt * 8);
        }
        this.laundryStaffRig.setWalking(moving);
        this.laundryStaffRig.setCarrying(this.laundryStaffCarry !== 'none');
        if (this.laundryStaffBasketDirty) {
          this.laundryStaffBasketDirty.visible = this.laundryStaffCarry === 'dirty';
        }
        if (this.laundryStaffBasketClean) {
          this.laundryStaffBasketClean.visible = this.laundryStaffCarry === 'clean';
        }
        const laundryStaffDist = Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z);
        if (laundryStaffDist < 15) {
          this.laundryStaffRig.update(dt);
        } else if (laundryStaffDist < 24 && this.animFrameParity === 0) {
          this.laundryStaffRig.update(dt * 2);
        }
      }
    }

    // Animate arriving prospective tenant walking in from outer sidewalk -> gate -> waiting spot!
    if (this.prospectiveRig) {
      const pr = this.prospectiveRig;
      if (this.prospectivePhase !== 'waiting') {
        const pos = pr.group.position;
        const tx = this.prospectivePhase === 'arriving_sidewalk' ? 0.35 : 1.45;
        const tz = this.prospectivePhase === 'arriving_sidewalk' ? 6.92 : 3.85;
        const dx = tx - pos.x;
        const dz = tz - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.28) {
          if (this.prospectivePhase === 'arriving_sidewalk') {
            this.prospectivePhase = 'arriving_gate';
          } else {
            this.prospectivePhase = 'waiting';
            pos.set(1.45, 0.02, 3.85);
            pr.group.rotation.y = Math.PI * 0.88;
            pr.setWalking(false);
            pr.playGesture?.('wave', 1.2);
          }
        } else {
          const step = Math.min(dist, dt * 2.15);
          const { dirX, dirZ } = this.steerAroundActors(pr.group, pos, dx, dz, state, false);
          pos.x += dirX * step;
          pos.z += dirZ * step;
          pos.y = pos.z >= 6.02 ? 0.13 : 0.02;
          this.resolveNpcColliderPushout(pos, state, false);
          pr.group.rotation.y = Math.atan2(dirX, dirZ);
          pr.setWalking(true);
        }
      }
      pr.update(dt);
    }

    // Animate newly accepted tenant walking into their new room!
    if (this.movingInTenant) {
      const mt = this.movingInTenant;
      const wp = mt.waypoints[mt.wpIdx];
      const pos = mt.rig.group.position;
      const dx = wp.x - pos.x;
      const dy = wp.y - pos.y;
      const dz = wp.z - pos.z;
      const dist = Math.hypot(dx, dy, dz);
      // Open room door smoothly when approaching the room entrance
      const targetRv = this.rooms[mt.roomIndex];
      if (targetRv && mt.wpIdx >= mt.waypoints.length - 1) {
        targetRv.door.targetAngle = -Math.PI * 0.52;
      }
      if (dist < 0.28) {
        mt.wpIdx += 1;
        if (mt.wpIdx >= mt.waypoints.length) {
          this.scene.remove(mt.rig.group);
          if (targetRv) {
            targetRv.door.targetAngle = 0;
            if (targetRv.tenantRig) targetRv.tenantRig.group.visible = true;
          }
          this.movingInTenant = null;
        }
      } else {
        const step = Math.min(dist, dt * 2.25);
        const horiz = Math.hypot(dx, dz);
        if (horiz > 0.05) {
          const { dirX, dirZ } = this.steerAroundActors(mt.rig.group, pos, dx, dz, state, false);
          const horizStep = (horiz / dist) * step;
          pos.x += dirX * horizStep;
          pos.z += dirZ * horizStep;
          this.resolveNpcColliderPushout(pos, state, false);
          pos.y += (dy / dist) * step;
          mt.rig.group.rotation.y = Math.atan2(dirX, dirZ);
        } else {
          pos.y += (dy / dist) * step;
        }
        mt.rig.setWalking(true);
        mt.rig.update(dt);
      }
    }

    // Animate rejected prospective tenant walking back out through the gate and down the sidewalk!
    if (this.departingProspective) {
      const dp = this.departingProspective;
      const pos = dp.rig.group.position;
      const tx = dp.stage === 0 ? 0.35 : dp.exitX;
      const tz = 6.92;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.35) {
        if (dp.stage === 0) {
          dp.stage = 1;
        } else {
          this.scene.remove(dp.rig.group);
          this.departingProspective = null;
        }
      } else {
        const step = Math.min(dist, dt * 2.1);
        const { dirX, dirZ } = this.steerAroundActors(dp.rig.group, pos, dx, dz, state, false);
        pos.x += dirX * step;
        pos.z += dirZ * step;
        pos.y = pos.z >= 6.02 ? 0.13 : 0.02;
        dp.rig.group.rotation.y = Math.atan2(dirX, dirZ);
        dp.rig.setWalking(true);
        dp.rig.update(dt);
      }
    }

    this.nightGuestRig?.update(dt);

    // Animate Ojol courier: ride scooter to front gate -> park & dismount -> open rear bag & take package -> walk inside gate -> wait!
    if (this.ojolRig) {
      const oj = this.ojolRig;
      const sc = this.ojolScooter;
      const parkX = -2.35;
      const parkZ = 7.98; // Asphalt roadside curb right outside sidewalk (z=7.72) — NEVER on the sidewalk!
      const laneZ = 8.45;
      if (this.ojolPhase === 'riding_in' && sc) {
        const dx = parkX - sc.group.position.x;
        const dist = Math.abs(dx);
        const targetZ = dist < 4.5 ? parkZ : laneZ;
        if (dist < 0.25) {
          sc.group.position.set(parkX, 0.02, parkZ);
          sc.group.rotation.y = Math.PI / 2;
          // Dismount onto the sidewalk right beside the rear delivery bag!
          oj.setSitting(false);
          oj.setWalking(false);
          oj.group.position.set(parkX - 0.55, 0.13, 7.12);
          oj.group.rotation.y = 0; // Face the rear delivery bag (+Z)
          oj.playGesture?.('repair', 1.0);
          this.ojolPhase = 'dismount_bag';
          this.ojolPhaseTimer = 1.05;
          this.onOjolParked?.();
        } else {
          // Yield to any visible traffic vehicle directly ahead in the north lane so Ojol never clips through cars!
          let ojolBlocked = false;
          for (const tv of this.trafficVehicles) {
            if (!tv.group.visible || tv.dir !== 1) continue;
            const gapAhead = (tv.group.position.x - sc.group.position.x) - (tv.halfLen + 1.15);
            if (gapAhead > -0.6 && gapAhead < 3.0 && Math.abs(tv.laneZ - sc.group.position.z) < 1.35) {
              ojolBlocked = true;
              break;
            }
          }
          const speed = ojolBlocked ? 0 : Math.min(dist, dt * 6.8);
          const dir = dx >= 0 ? 1 : -1;
          const baseYaw = dir >= 0 ? Math.PI / 2 : -Math.PI / 2;
          if (speed > 0.001) {
            const prevZ = sc.group.position.z;
            sc.group.position.x += dir * speed;
            sc.group.position.z += (targetZ - sc.group.position.z) * Math.min(1, dt * 2.4);
            const dzStep = sc.group.position.z - prevZ;
            const rawHeading = Math.atan2(dir * speed, dzStep);
            const deltaYaw = Math.max(-0.26, Math.min(0.26, rawHeading - baseYaw));
            sc.group.rotation.y += (baseYaw + deltaYaw - sc.group.rotation.y) * Math.min(1, dt * 8);
            for (const w of sc.wheels) w.rotation.x += speed * 3.5;
          } else {
            sc.group.rotation.y += (baseYaw - sc.group.rotation.y) * Math.min(1, dt * 6);
          }
          oj.group.position.set(sc.group.position.x - dir * 0.14, 0.34, sc.group.position.z);
          oj.group.rotation.y = sc.group.rotation.y;
          oj.setSitting(true);
          oj.setWalking(false);
        }
      } else if (this.ojolPhase === 'dismount_bag') {
        this.ojolPhaseTimer -= dt;
        // Open rear bag lid while reaching inside, then close it after pulling out the package!
        if (sc) {
          const targetLid = this.ojolPhaseTimer > 0.28 ? -1.2 : 0;
          sc.bagLid.rotation.x += (targetLid - sc.bagLid.rotation.x) * Math.min(1, dt * 10);
        }
        if (this.ojolPhaseTimer <= 0.35 && this.ojolPkgBox && !this.ojolPkgBox.visible) {
          this.ojolPkgBox.visible = true;
          oj.setCarrying(true);
        }
        if (this.ojolPhaseTimer <= 0) {
          if (sc) sc.bagLid.rotation.x = 0;
          this.ojolPhase = 'walk_gate';
        }
      } else if (this.ojolPhase === 'walk_gate' || this.ojolPhase === 'walk_spot') {
        const pos = oj.group.position;
        const tx = this.ojolPhase === 'walk_gate' ? -0.35 : -1.15;
        const tz = this.ojolPhase === 'walk_gate' ? 6.72 : 4.35;
        const dx = tx - pos.x;
        const dz = tz - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.26) {
          if (this.ojolPhase === 'walk_gate') {
            this.ojolPhase = 'walk_spot';
          } else {
            this.ojolPhase = 'waiting';
            pos.set(-1.15, 0.02, 4.35);
            oj.group.rotation.y = Math.PI * 0.92;
            oj.setWalking(false);
            oj.playGesture?.('wave', 1.15);
          }
        } else {
          const step = Math.min(dist, dt * 2.35);
          pos.x += (dx / dist) * step;
          pos.z += (dz / dist) * step;
          pos.y = pos.z >= 6.02 ? 0.13 : 0.02;
          oj.group.rotation.y = Math.atan2(dx, dz);
          oj.setWalking(true);
        }
      }
      oj.update(dt);
    }

    // Animate departing Ojol courier: walk back out gate -> return to parked scooter -> remount -> ride away!
    if (this.departingOjol) {
      const doj = this.departingOjol;
      const pos = doj.rig.group.position;
      const sc = doj.scooter;
      if (doj.stage === 0 || doj.stage === 1) {
        const tx = doj.stage === 0 ? -0.35 : -2.35;
        const tz = doj.stage === 0 ? 6.85 : 7.12;
        const dx = tx - pos.x;
        const dz = tz - pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.3) {
          if (doj.stage === 0) {
            doj.stage = 1;
          } else if (sc) {
            // Mount back onto the scooter!
            doj.stage = 2;
            const dir = doj.exitX >= sc.group.position.x ? 1 : -1;
            const faceYaw = dir >= 0 ? Math.PI / 2 : -Math.PI / 2;
            sc.group.rotation.y = faceYaw;
            doj.rig.setWalking(false);
            doj.rig.setSitting(true);
            doj.rig.group.position.set(sc.group.position.x - dir * 0.14, 0.34, sc.group.position.z);
            doj.rig.group.rotation.y = faceYaw;
          } else {
            removeAndDispose(this.scene, doj.rig.group);
            this.departingOjol = null;
          }
        } else {
          const step = Math.min(dist, dt * 2.3);
          pos.x += (dx / dist) * step;
          pos.z += (dz / dist) * step;
          pos.y = pos.z >= 6.02 ? 0.13 : 0.02;
          doj.rig.group.rotation.y = Math.atan2(dx, dz);
          doj.rig.setWalking(true);
        }
        doj.rig.update(dt);
      } else if (doj.stage === 2 && sc) {
        const dx = doj.exitX - sc.group.position.x;
        const dist = Math.abs(dx);
        if (dist < 0.5) {
          removeAndDispose(this.scene, doj.rig.group);
          removeAndDispose(this.scene, sc.group);
          this.departingOjol = null;
        } else {
          const dir = dx >= 0 ? 1 : -1;
          const baseYaw = dir >= 0 ? Math.PI / 2 : -Math.PI / 2;
          let ojolBlocked = false;
          for (const tv of this.trafficVehicles) {
            if (!tv.group.visible || tv.dir !== dir) continue;
            const ahead = dir === 1 ? tv.group.position.x - sc.group.position.x : sc.group.position.x - tv.group.position.x;
            const gapAhead = ahead - (tv.halfLen + 1.15);
            if (gapAhead > -0.6 && gapAhead < 3.0 && Math.abs(tv.laneZ - sc.group.position.z) < 1.35) {
              ojolBlocked = true;
              break;
            }
          }
          const speed = ojolBlocked ? 0 : Math.min(dist, dt * 7.2);
          if (speed > 0.001) {
            const prevZ = sc.group.position.z;
            sc.group.position.x += dir * speed;
            // Smoothly merge from roadside curb (7.98) back into the asphalt road lane (8.45)!
            sc.group.position.z += (8.45 - sc.group.position.z) * Math.min(1, dt * 2.2);
            const rawHeading = Math.atan2(dir * speed, sc.group.position.z - prevZ);
            const deltaYaw = Math.max(-0.26, Math.min(0.26, rawHeading - baseYaw));
            sc.group.rotation.y += (baseYaw + deltaYaw - sc.group.rotation.y) * Math.min(1, dt * 8);
            for (const w of sc.wheels) w.rotation.x += speed * 3.6;
          } else {
            sc.group.rotation.y += (baseYaw - sc.group.rotation.y) * Math.min(1, dt * 6);
          }
          doj.rig.group.position.set(sc.group.position.x - dir * 0.14, 0.34, sc.group.position.z);
          doj.rig.group.rotation.y = sc.group.rotation.y;
          doj.rig.setSitting(true);
          doj.rig.update(dt);
        }
      }
    }

    // Animate scolded night guest walking smoothly out the front gate and down the sidewalk!
    if (this.departingNightGuest) {
      const dg = this.departingNightGuest;
      const pos = dg.rig.group.position;
      const tx = dg.stage === 0 ? 0.0 : -22.0;
      const tz = dg.stage === 0 ? 6.92 : 6.92;
      const dx = tx - pos.x;
      const dz = tz - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.35) {
        if (dg.stage === 0) {
          dg.stage = 1;
        } else {
          removeAndDispose(this.scene, dg.rig.group);
          this.departingNightGuest = null;
        }
      } else {
        const step = Math.min(dist, dt * 1.95);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        pos.y = pos.z >= 6.02 ? 0.13 : pos.z < -1.1 ? 0.14 : 0.0;
        dg.rig.group.rotation.y = Math.atan2(dx, dz);
        dg.rig.setWalking(true);
        dg.rig.update(dt);
      }
    }

    // Animate spinning stacked washer (bottom) & dryer (top) drums, swirling water, warm heat glow, & vibration!
    if (state.sideBusiness === 'laundry' && state.laundry) {
      state.laundry.machines.forEach((m, i) => {
        const vm = this.laundryMachines[i];
        if (!vm) return;
        const isWashing = m.status === 'washing';
        const isDrying = m.status === 'drying';
        vm.waterDisc.visible = isWashing;
        vm.dryerGlowDisc.visible = isDrying;
        if (isWashing) {
          vm.drumSpinGroup.rotation.z += dt * 8.5;
          vm.waterDisc.rotation.z = Math.sin(elapsed * 6.5 + i * 1.3) * 0.28;
          vm.group.position.x = vm.baseX + Math.sin(elapsed * 42 + i * 2) * 0.0045;
        } else if (isDrying) {
          vm.dryerSpinGroup.rotation.z -= dt * 6.2;
          vm.group.position.x = vm.baseX + Math.sin(elapsed * 32 + i * 2) * 0.003;
        } else {
          vm.group.position.x = vm.baseX;
        }
        vm.badge.position.y = 1.48 + (m.status === 'done' ? Math.sin(elapsed * 5.5 + i) * 0.08 : 0);
      });
      for (const vis of this.laundryCustomerVisuals.values()) {
        const dx = vis.targetX - vis.root.position.x;
        const dz = vis.targetZ - vis.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.06) {
          const step = Math.min(dist, dt * 1.65);
          vis.root.position.x += (dx / dist) * step;
          vis.root.position.z += (dz / dist) * step;
          vis.root.rotation.y = Math.atan2(dx, dz);
          vis.rig?.setWalking(true);
        } else {
          vis.root.position.x = vis.targetX;
          vis.root.position.z = vis.targetZ;
          vis.root.rotation.y = Math.PI;
          vis.rig?.setWalking(false);
        }
        vis.rig?.update(dt);
        vis.badge.position.y = 2.15 + Math.sin(elapsed * 3.5) * 0.06;
      }
      // Walk served customers out toward Blok B gate carrying their clean plastic-wrapped laundry!
      for (let i = this.departingLaundryCustomers.length - 1; i >= 0; i--) {
        const dep = this.departingLaundryCustomers[i];
        const dx = dep.exitX - dep.root.position.x;
        const dz = dep.exitZ - dep.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.18) {
          const step = Math.min(dist, dt * 1.75);
          dep.root.position.x += (dx / dist) * step;
          dep.root.position.z += (dz / dist) * step;
          dep.root.rotation.y = Math.atan2(dx, dz);
          dep.rig?.setWalking(true);
          dep.rig?.update(dt);
        } else {
          dep.root.parent?.remove(dep.root);
          this.departingLaundryCustomers.splice(i, 1);
        }
      }
    }

    // Animate interactive Warung Blok B customers walking in, waiting at counter, & departing!
    if (state.sideBusiness === 'warung') {
      for (const vis of this.warungCustomerVisuals.values()) {
        const dx = vis.targetX - vis.root.position.x;
        const dz = vis.targetZ - vis.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.06) {
          const step = Math.min(dist, dt * 1.55);
          vis.root.position.x += (dx / dist) * step;
          vis.root.position.z += (dz / dist) * step;
          vis.root.rotation.y = Math.atan2(dx, dz);
          vis.rig?.setWalking(true);
        } else {
          vis.root.rotation.y = Math.PI;
          vis.rig?.setWalking(false);
        }
        vis.rig?.update(dt);
        vis.badge.position.y = 2.15 + Math.sin(elapsed * 3.5) * 0.06;
      }
      for (let i = this.departingWarungCustomers.length - 1; i >= 0; i--) {
        const dep = this.departingWarungCustomers[i];
        const dx = dep.exitX - dep.root.position.x;
        const dz = dep.exitZ - dep.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.2) {
          const step = Math.min(dist, dt * 1.7);
          dep.root.position.x += (dx / dist) * step;
          dep.root.position.z += (dz / dist) * step;
          dep.root.rotation.y = Math.atan2(dx, dz);
          dep.rig?.setWalking(true);
          dep.rig?.update(dt);
        } else {
          dep.root.parent?.remove(dep.root);
          this.departingWarungCustomers.splice(i, 1);
        }
      }
    }

    // Animate street traffic vehicles with automatic emergency braking, following-vehicle queueing, & driver omelan!
    const omelanLines = [
      'WOY LIHAT-LIHAT DONG!',
      'HATI-HATI NYEBRANG MENDADAK!',
      'TIN TIIIN!! MAU KEMANA SIH?!',
      'ADUH HAMPIR KETABRAK NIH!',
      'BUSSET NGEREM MENDADAK!',
    ];
    const queueLines = ['WOY KOK MACET?!', 'TIN TIIIN!! JALAN DONG!', 'ADA APA SIH DI DEPAN?!'];
    const ojolBlockLines = [
      'WOY BANG OJOL MINGGIR DIKIT!',
      'TIIIN!! JANGAN PARKIR DI JALAN!',
      'CEPETAN BANG OJOL, MACET NIH!',
    ];
    const activeOjolScooter = this.ojolScooter?.group ?? this.departingOjol?.scooter?.group ?? null;
    if (this.ojolHonkCooldown > 0) this.ojolHonkCooldown -= dt;

    for (const v of this.trafficVehicles) {
      if (!v.group.visible) continue;
      const vx = v.group.position.x;
      let mustBrake = false;
      let brakedForPlayer = false;
      let brakedForVehicle = false;
      let brakedForOjol = false;

      // 1. Check if Juragan is stepping onto / crossing this lane!
      if (playerPos.z >= 7.15 && playerPos.z <= 14.95 && Math.abs(v.laneZ - playerPos.z) < 2.05) {
        const aheadPlayer = v.dir === 1 ? playerPos.x - vx : vx - playerPos.x;
        if (aheadPlayer > 0.2 && aheadPlayer < v.halfLen + 5.8) {
          mustBrake = true;
          brakedForPlayer = true;
        }
      }

      // 1b. Check if the Ojol scooter is parked / riding ahead in this lane (NEVER clip through Ojol — stop & honk!)
      let ojolGap = Infinity;
      if (activeOjolScooter && v.dir === 1 && Math.abs(v.laneZ - activeOjolScooter.position.z) < 1.35) {
        const dxOj = activeOjolScooter.position.x - vx;
        const bumperGapOj = dxOj - (v.halfLen + 1.15);
        if (bumperGapOj > -0.9 && bumperGapOj < 4.8) {
          mustBrake = true;
          brakedForOjol = true;
          ojolGap = bumperGapOj;
        }
      }

      // 2. Check distance to any vehicle ahead in the SAME lane (strictly same laneZ so roadside cyclist never blocks main lane!)
      let minGapAhead = Infinity;
      let leadSpeed = v.baseSpeed;
      for (const other of this.trafficVehicles) {
        if (other === v || !other.group.visible || other.dir !== v.dir || Math.abs(other.laneZ - v.laneZ) > 0.75) continue;
        const dx = v.dir === 1 ? other.group.position.x - vx : vx - other.group.position.x;
        if (dx <= 0) continue; // only brake for vehicles genuinely ahead in the same lane
        const bumperGap = dx - (v.halfLen + other.halfLen);
        if (bumperGap < minGapAhead) {
          minGapAhead = bumperGap;
          leadSpeed = other.currentSpeed;
        }
      }
      if (minGapAhead < 4.5) {
        mustBrake = true;
        brakedForVehicle = true;
      }
      // Hard anti-overlap guard: if two same-lane vehicles ever get within 0.8m bumper-to-bumper, hold & separate cleanly!
      if (minGapAhead < 0.8) {
        v.currentSpeed = 0;
        v.group.position.x -= v.dir * Math.min(0.6, 0.85 - minGapAhead);
      }

      // Smooth proportional target speed (no abrupt step switching that causes stutter!)
      let targetSpeed = v.baseSpeed;
      if (brakedForPlayer) {
        targetSpeed = 0;
      } else if (brakedForOjol) {
        targetSpeed = ojolGap < 2.4 ? 0 : v.baseSpeed * Math.max(0, Math.min(1, (ojolGap - 2.2) / 3.0));
      } else if (minGapAhead < 6.5) {
        const factor = Math.max(0, Math.min(1, (minGapAhead - 2.0) / 4.5));
        targetSpeed = factor <= 0.02 ? 0 : Math.min(v.baseSpeed, leadSpeed + (v.baseSpeed - leadSpeed) * factor);
      }

      // Frame-rate-independent smooth acceleration & braking damping
      const dampRate = targetSpeed < v.currentSpeed ? (brakedForPlayer ? 11.0 : 5.5) : 2.8;
      v.currentSpeed += (targetSpeed - v.currentSpeed) * (1 - Math.exp(-dampRate * dt));
      if (v.currentSpeed < 0.05 && targetSpeed === 0) v.currentSpeed = 0;

      // Smoothly lerped nose-dip suspension pitch when braking (never snaps!)
      const desiredPitch = brakedForPlayer && v.currentSpeed > 0.35 ? -0.03 * v.dir : 0;
      v.group.rotation.z += (desiredPitch - v.group.rotation.z) * (1 - Math.exp(-8.0 * dt));

      // Show angry Indonesian driver omelan speech bubble when braking for Juragan, blocked by Ojol, or stuck in queue!
      if (brakedForPlayer && v.omelanTimer <= 0) {
        v.lastOmelanIdx = (v.lastOmelanIdx + 1) % omelanLines.length;
        if (v.omelanSprite) {
          v.group.remove(v.omelanSprite);
          disposeSprite(v.omelanSprite);
        }
        v.omelanSprite = this.makeOmelanSprite(omelanLines[v.lastOmelanIdx]);
        v.omelanSprite.position.set(0, v.kind === 'bike' ? 2.25 : 2.55, 0);
        v.group.add(v.omelanSprite);
        v.omelanTimer = 2.6;
      } else if (brakedForOjol && v.currentSpeed < 0.45) {
        if (v.omelanTimer <= 0) {
          if (v.omelanSprite) {
            v.group.remove(v.omelanSprite);
            disposeSprite(v.omelanSprite);
          }
          const line = ojolBlockLines[Math.floor(Math.random() * ojolBlockLines.length)];
          v.omelanSprite = this.makeOmelanSprite(line);
          v.omelanSprite.position.set(0, v.kind === 'bike' ? 2.25 : 2.55, 0);
          v.group.add(v.omelanSprite);
          v.omelanTimer = 2.5;
        }
        if (this.ojolHonkCooldown <= 0 && playerPos.z >= 4.2) {
          this.ojolHonkCooldown = 6.5 + Math.random() * 2.5;
          this.onTrafficHonk?.(v.kind === 'bike' ? 'motor' : 'car');
        }
      } else if (brakedForVehicle && v.currentSpeed < 0.3 && v.omelanTimer <= 0 && Math.random() < 0.03) {
        if (v.omelanSprite) {
          v.group.remove(v.omelanSprite);
          disposeSprite(v.omelanSprite);
        }
        const line = queueLines[Math.floor(Math.random() * queueLines.length)];
        v.omelanSprite = this.makeOmelanSprite(line);
        v.omelanSprite.position.set(0, v.kind === 'bike' ? 2.25 : 2.55, 0);
        v.group.add(v.omelanSprite);
        v.omelanTimer = 2.1;
      }
      if (v.omelanTimer > 0) {
        v.omelanTimer -= dt;
        if (v.omelanTimer <= 0 && v.omelanSprite) {
          v.group.remove(v.omelanSprite);
          disposeSprite(v.omelanSprite);
          v.omelanSprite = null;
        }
      }

      v.group.position.x += v.dir * v.currentSpeed * dt;
      if (Math.abs(v.group.position.x - playerPos.x) < 22) {
        for (const w of v.wheels) {
          if (w.userData.spinAxis === 'x') {
            w.rotation.x += (w.userData.spinDir ?? 1) * v.currentSpeed * dt * 2.8;
          } else {
            w.rotation.z -= v.currentSpeed * dt * 2.8;
          }
        }
      }
      if (v.dir === 1 && v.group.position.x > 48) {
        let spawnX = -(78 + Math.random() * 52);
        for (const other of this.trafficVehicles) {
          if (other !== v && other.dir === 1 && Math.abs(other.laneZ - v.laneZ) <= 0.75) {
            if (Math.abs(other.group.position.x - spawnX) < 16) {
              spawnX = Math.min(spawnX, other.group.position.x - 18);
            }
          }
        }
        v.group.position.x = spawnX;
      }
      if (v.dir === -1 && v.group.position.x < -48) {
        let spawnX = 78 + Math.random() * 52;
        for (const other of this.trafficVehicles) {
          if (other !== v && other.dir === -1 && Math.abs(other.laneZ - v.laneZ) <= 0.75) {
            if (Math.abs(other.group.position.x - spawnX) < 16) {
              spawnX = Math.max(spawnX, other.group.position.x + 18);
            }
          }
        }
        v.group.position.x = spawnX;
      }
    }

    // On mobile/tablet GPUs (Android & iOS), cull distant room interiors to slash draw calls as kos expands to Floor 2 & Blok B
    if (this.buDewiRig) {
      const buDewiDist = Math.hypot(
        this.buDewiRig.group.position.x - playerPos.x,
        this.buDewiRig.group.position.z - playerPos.z
      );
      if (buDewiDist < 15) {
        this.buDewiRig.update(dt);
      } else if (buDewiDist < 24 && this.animFrameParity === 0) {
        this.buDewiRig.update(dt * 2);
      }
    }
    if (this.dramaBadgeSprite && this.dramaBadgeSprite.visible) {
      this.dramaBadgeSprite.position.y = this.dramaBadgeBaseY + Math.sin(elapsed * 4.2) * 0.08;
    }
    this.mobileCullFrame++;
    if (this.isMobileGpu && this.rooms.length > 0 && (!this.isAndroidGpu || this.mobileCullFrame % 4 === 0)) {
      const cullDistSq = this.isAndroidGpu ? 132 : 196;
      for (const rv of this.rooms) {
        const dx = playerPos.x - rv.centerX;
        const dy = (playerPos.y - rv.baseY) * 2.2;
        const dz = playerPos.z - -6.0;
        const showInterior = dx * dx + dy * dy + dz * dz < cullDistSq;
        const fm = rv.furnitureMeshes as Record<string, THREE.Group>;
        for (const k in fm) {
          const fg = fm[k];
          if (fg.userData.installed) {
            fg.visible = showInterior;
          }
        }
      }
    }

    // On mobile/tablet GPUs, move the 2 pooled room PointLights to whichever room the player is closest to
    // (cuts active PointLights in WebGL fragment shaders from 31 down to 4 — massive tablet FPS boost!)
    if (this.mobileRoomLight && this.mobileBathLight && this.rooms.length > 0) {
      let bestRv = this.rooms[0];
      let bestD2 = Infinity;
      for (const rv of this.rooms) {
        const dx = playerPos.x - rv.centerX;
        const dy = (playerPos.y - rv.baseY) * 2.5;
        const dz = playerPos.z - -6.5;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestRv = rv;
        }
      }
      if (bestD2 < 72) {
        this.mobileRoomLight.position.copy(bestRv.ceilingLight.position);
        this.mobileRoomLight.intensity = bestRv.ceilingLight.intensity;
        this.mobileRoomLight.visible = bestRv.ceilingLight.intensity > 0.02;
        this.mobileBathLight.position.copy(bestRv.bathLight.position);
        this.mobileBathLight.intensity = bestRv.bathLight.intensity;
        this.mobileBathLight.visible = bestRv.bathLight.intensity > 0.02;
      } else {
        this.mobileRoomLight.intensity = 0;
        this.mobileRoomLight.visible = false;
        this.mobileBathLight.intensity = 0;
        this.mobileBathLight.visible = false;
      }
    }

    // Rain weather system + realistic hand-held umbrellas for Ibu/Bapak Kos & ALL outdoor NPCs!
    const raining = state.weather === 'rain';
    // Smoothly wet the asphalt road, courtyard tiles, & rain puddles only while raining or drying (skip on dry sunny frames!)
    const targetWet = raining ? 1 : 0;
    const prevWet = this.wetness;
    if (raining || prevWet > 0.001) {
      this.wetness += (targetWet - this.wetness) * Math.min(1, dt * (raining ? 0.9 : 0.45));
      if (!raining && this.wetness < 0.002) this.wetness = 0;
      const w = this.wetness;
      this.rainPuddlesGroup.visible = w > 0.08;
      for (const child of this.rainPuddlesGroup.children) {
        const m = (child as THREE.Mesh).material;
        if (m instanceof THREE.MeshStandardMaterial) {
          m.opacity = 0.88 * w;
        }
      }
      // Animate expanding concentric raindrop ripples across every puddle while raining!
      for (const rp of this.puddleRipples) {
        if (raining && w > 0.15) {
          rp.phase = (rp.phase + dt * rp.speed) % 1;
          const sc = 0.35 + rp.phase * rp.maxScale;
          rp.mesh.scale.set(sc, sc, 1);
          (rp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - rp.phase) * 0.52 * w;
        } else {
          (rp.mesh.material as THREE.MeshBasicMaterial).opacity = 0;
        }
      }
      if (this.roadMat) {
        this.roadMat.roughness = 0.92 - w * 0.72;
        this.roadMat.metalness = 0.03 + w * 0.24;
        this.roadMat.color.setRGB(1 - w * 0.3, 1 - w * 0.27, 1 - w * 0.21);
      }
      if (this.roadTileMat) {
        this.roadTileMat.roughness = 0.92 - w * 0.72;
        this.roadTileMat.metalness = 0.03 + w * 0.24;
        this.roadTileMat.color.setRGB(1 - w * 0.3, 1 - w * 0.27, 1 - w * 0.21);
      }
      for (const ym of [this.yardFloorMat, this.yardBMat]) {
        if (ym) {
          ym.roughness = 0.72 - w * 0.46;
          ym.metalness = 0.04 + w * 0.16;
          ym.color.setRGB(1 - w * 0.15, 1 - w * 0.13, 1 - w * 0.1);
        }
      }
    }
    const rainChanged = raining !== this.isRaining;
    if (rainChanged) {
      this.isRaining = raining;
      this.rainGroup.visible = raining;
      for (const w of this.streetWalkers) {
        w.rig.setUmbrella(raining, w.umbrellaColor);
      }
      for (const vis of this.laundryCustomerVisuals.values()) {
        vis.rig?.setUmbrella(raining, 0x0ea5e9);
      }
      for (const dep of this.departingLaundryCustomers) {
        dep.rig?.setUmbrella(raining, 0x0ea5e9);
      }
    }
    // Only evaluate per-NPC roof/umbrella checks when raining or on rain transition (skips 30+ checks/frame in clear weather!)
    if (raining || rainChanged) {
      this.prospectiveRig?.setUmbrella(
        raining && !this.isUnderRoof(this.prospectiveRig.group.position.x, this.prospectiveRig.group.position.y, this.prospectiveRig.group.position.z, state),
        0xec4899
      );
      this.departingProspective?.rig.setUmbrella(raining, 0xec4899);
      if (this.movingInTenant) {
        const mp = this.movingInTenant.rig.group.position;
        this.movingInTenant.rig.setUmbrella(raining && !this.isUnderRoof(mp.x, mp.y, mp.z, state), 0xec4899);
      }
      for (const vis of this.laundryCustomerVisuals.values()) {
        const p = vis.root.position;
        vis.rig?.setUmbrella(raining && !this.isUnderRoof(p.x, p.y, p.z, state), 0x0ea5e9);
      }
      for (const vis of this.warungCustomerVisuals.values()) {
        const p = vis.root.position;
        vis.rig?.setUmbrella(raining && !this.isUnderRoof(p.x, p.y, p.z, state), 0xf97316);
      }
      for (const dep of this.departingWarungCustomers) dep.rig?.setUmbrella(raining, 0xf97316);
      this.ojolRig?.setUmbrella(false);
      this.ojolRig?.setRaincoat?.(raining, 0x16a34a);
      this.departingOjol?.rig.setUmbrella(false);
      this.departingOjol?.rig.setRaincoat?.(raining, 0x16a34a);
      this.nightGuestRig?.setUmbrella(
        raining && !this.isUnderRoof(this.nightGuestRig.group.position.x, this.nightGuestRig.group.position.y, this.nightGuestRig.group.position.z, state),
        0x334155
      );
      this.departingNightGuest?.rig.setUmbrella(raining, 0x334155);
      if (this.playerRig) {
        const playerOutdoors = !this.isUnderRoof(playerPos.x, playerPos.y, playerPos.z, state);
        const playerUmbColor = state.player.gender === 'female' ? 0xe11d48 : 0x0f766e;
        this.playerRig.setUmbrella(raining && playerOutdoors, playerUmbColor);
      }
    }
    this.updateConstructionAnimation(dt);
    if (raining && this.rainGeo && this.rainVelocities) {
      const heavyRain = state.activeSeasonEvent?.kind === 'hujan_ekstrem';
      this.rainGeo.setDrawRange(0, heavyRain ? this.rainMaxVerts : Math.floor(this.rainMaxVerts * 0.62));
      const posAttr = this.rainGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < this.rainVelocities.length; i++) {
        const fall = this.rainVelocities[i] * dt;
        arr[i * 6 + 1] -= fall;
        arr[i * 6 + 4] -= fall;
        if (arr[i * 6 + 1] < 0.2) {
          const ny = 12 + Math.random() * 4;
          arr[i * 6 + 1] = ny;
          arr[i * 6 + 4] = ny - 0.55;
        }
      }
      posAttr.needsUpdate = true;
    }

    // Winter Snow Season (Musim Salju): drifting snowflakes + frosted ground + snowy pine trees!
    const snowing = state.weather === 'snow';
    if (snowing !== this.isSnowing) {
      this.isSnowing = snowing;
      this.snowGroup.visible = snowing;
      this.snowCoverGroup.visible = snowing;
    }
    if (snowing && this.snowGeo && this.snowSpeeds) {
      const posAttr = this.snowGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const tSnow = performance.now() * 0.001;
      for (let i = 0; i < this.snowSpeeds.length; i++) {
        arr[i * 3] += Math.sin(tSnow * 0.9 + i) * 0.35 * dt;
        arr[i * 3 + 1] -= this.snowSpeeds[i] * dt;
        if (arr[i * 3 + 1] < 0.15) {
          arr[i * 3] = (Math.random() - 0.5) * 48;
          arr[i * 3 + 1] = 12 + Math.random() * 4;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 34;
        }
      }
      posAttr.needsUpdate = true;
    }

    // Keep outdoor tenants holding umbrellas ONLY when outside under open sky (auto-fold under roofs/teras/rooms!)
    this.rooms.forEach((rv, idx) => {
      const rState = state.rooms[idx];
      if (!rv.tenantRig || !rState?.tenant) return;
      const act = rState.tenant.activity || 'in_room';
      const tp = rv.tenantRig.group.position;
      const isOutdoors =
        act !== 'in_room' &&
        act !== 'sleeping' &&
        act !== 'out' &&
        !this.isUnderRoof(tp.x, tp.y, tp.z, state);
      const umbColor = [0xec4899, 0x0ea5e9, 0xf59e0b, 0x8b5cf6][idx % 4];
      rv.tenantRig.setUmbrella(raining && isOutdoors, umbColor);
    });

    // Animate sidewalk pedestrian NPCs: stop & face Juragan when talking, and sidestep smoothly so walking NPCs NEVER clip through each other!
    for (let i = 0; i < this.streetWalkers.length; i++) {
      const w = this.streetWalkers[i];
      if (!w.rig.group.visible) continue;
      if (w.spawnT < 1) {
        // Soft grow-in instead of an abrupt pop when the deferred GLB finishes loading.
        w.spawnT = Math.min(1, w.spawnT + dt / 0.35);
        const ease = 1 - (1 - w.spawnT) * (1 - w.spawnT);
        w.rig.group.scale.setScalar(0.01 + 0.99 * ease);
      }
      if (this.talkingStreetNpcId && w.id === this.talkingStreetNpcId) {
        // Stop strolling & turn politely toward Juragan during conversation!
        w.rig.setWalking(false);
        const dx = playerPos.x - w.rig.group.position.x;
        const dz = playerPos.z - w.rig.group.position.z;
        if (Math.hypot(dx, dz) > 0.05) {
          w.rig.group.rotation.y = Math.atan2(dx, dz);
        }
        w.rig.update(dt);
        continue;
      }

      if (w.pecelCooldown > 0) w.pecelCooldown = Math.max(0, w.pecelCooldown - dt);
      const warungOpenNow = state.timeOfDay >= 17 || state.timeOfDay < 3;
      const anyoneAtWarung = this.streetWalkers.some(
        (other) => other !== w && (other.pecelPhase === 'to_warung' || other.pecelPhase === 'waiting')
      );
      if (
        w.pecelPhase === 'walk' &&
        warungOpenNow &&
        w.laneZ > 12 &&
        w.pecelCooldown <= 0 &&
        !anyoneAtWarung &&
        Math.abs(w.rig.group.position.x - 4.7) < 1.15
      ) {
        w.pecelPhase = 'to_warung';
        w.pecelTimer = 0;
      }

      if (w.pecelPhase !== 'walk') {
        const targetX = 4.7;
        const targetZ = w.pecelPhase === 'from_warung' ? w.laneZ : 17.75;
        if (w.pecelPhase === 'waiting') {
          w.rig.setWalking(false);
          w.rig.group.rotation.y = 0; // Face Bu Dewi at the stall (+Z)
          w.pecelTimer += dt;
          if (w.pecelTimer >= 3.2 || !warungOpenNow) {
            if (warungOpenNow) w.kresekMesh.visible = true;
            w.pecelPhase = 'from_warung';
            w.pecelCooldown = 36;
          }
          w.rig.update(dt);
          continue;
        }
        const dxW = targetX - w.rig.group.position.x;
        const dzW = targetZ - w.rig.group.position.z;
        const distW = Math.hypot(dxW, dzW);
        if (distW > 0.14) {
          const stepW = Math.min(distW, w.speed * dt);
          w.rig.group.position.x += (dxW / distW) * stepW;
          w.rig.group.position.z += (dzW / distW) * stepW;
          w.rig.group.rotation.y = Math.atan2(dxW, dzW);
          w.rig.setWalking(true);
        } else {
          w.rig.group.position.set(targetX, 0.12, targetZ);
          if (w.pecelPhase === 'to_warung') {
            w.pecelPhase = 'waiting';
            w.pecelTimer = 0;
            w.rig.setWalking(false);
          } else {
            w.pecelPhase = 'walk';
          }
        }
        w.rig.update(dt);
        continue;
      }

      // Check for oncoming / nearby sidewalk pedestrians or Juragan and smoothly sidestep so nobody clips through anyone!
      let desiredOffset = 0;
      const wx = w.rig.group.position.x;
      const wz = w.rig.group.position.z;
      for (let j = 0; j < this.streetWalkers.length; j++) {
        if (i === j) continue;
        const other = this.streetWalkers[j];
        const ox = other.rig.group.position.x;
        const oz = other.rig.group.position.z;
        const ahead = (ox - wx) * w.dir;
        if (ahead > -0.45 && ahead < 2.2 && Math.abs(oz - wz) < 0.82) {
          // One steps slightly north (-Z), the other slightly south (+Z) — staying strictly inside the wide sidewalk!
          desiredOffset = w.dir === 1 ? -0.38 : 0.38;
          break;
        }
      }
      // Also sidestep politely around Juragan when passing on the sidewalk
      const aheadP = (playerPos.x - wx) * w.dir;
      if (aheadP > -0.35 && aheadP < 1.8 && Math.abs(playerPos.z - wz) < 0.75) {
        desiredOffset = playerPos.z >= w.laneZ ? -0.38 : 0.38;
      }

      w.zOffset += (desiredOffset - w.zOffset) * Math.min(1, dt * 5.5);
      w.rig.setWalking(true);
      w.rig.group.position.x += w.dir * w.speed * dt;
      // Clamp strictly within sidewalk corridors (Kos side 6.48..7.38, across-street 15.05..17.9) — never steps onto the asphalt (7.72..14.72)!
      const minSafeZ = w.laneZ < 10 ? 6.48 : 15.05;
      const maxSafeZ = w.laneZ < 10 ? 7.38 : 17.9;
      w.rig.group.position.z = Math.max(minSafeZ, Math.min(maxSafeZ, w.laneZ + w.zOffset));
      w.rig.group.rotation.y = w.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      // Cull off-screen sidewalk pedestrian bone updates (>22m away) & throttle mid-distance (14..22m) without touching resolution!
      const walkerDist = Math.hypot(
        w.rig.group.position.x - playerPos.x,
        w.rig.group.position.z - playerPos.z
      );
      if (walkerDist < 14) {
        w.rig.update(dt);
      } else if (walkerDist < 22 && (i & 1) === this.animFrameParity) {
        w.rig.update(dt * 2);
      }
      if (w.dir === 1 && w.rig.group.position.x > 28) {
        w.rig.group.position.x = -28;
        w.kresekMesh.visible = false;
        this.rotateStreetWalker(w, -28);
      }
      if (w.dir === -1 && w.rig.group.position.x < -28) {
        w.rig.group.position.x = 28;
        w.kresekMesh.visible = false;
        this.rotateStreetWalker(w, 28);
      }
    }

    if (state.wifiBroken) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 8);
      this.wifiLedMat.emissiveIntensity = 0.2 + pulse * 1.4;
      this.wifiAlertSprite.position.y = 0.65 + pulse * 0.12;
    }

    for (const c of this.cloudData) {
      c.x += dt * 0.4;
      if (c.x > 36) c.x = -36;
    }
    if (this.animFrameParity === 0) {
      this.updateCloudMatrices();
    }

    this.updateDayNightLighting(state.timeOfDay, raining);
  }

  public consumeShadowDirty(): boolean {
    if (!this.shadowDirty) return false;
    this.shadowDirty = false;
    return true;
  }

  private updateCloudMatrices() {
    if (!this.cloudInstanced) return;
    let idx = 0;
    for (const c of this.cloudData) {
      for (const [px, py, pz, r] of c.puffs) {
        this.cloudTmpObj.position.set(c.x + px * c.scale, c.y + py * c.scale, c.z + pz * c.scale);
        this.cloudTmpObj.scale.setScalar(r * c.scale);
        this.cloudTmpObj.updateMatrix();
        this.cloudInstanced.setMatrixAt(idx++, this.cloudTmpObj.matrix);
      }
    }
    this.cloudInstanced.instanceMatrix.needsUpdate = true;
  }

  private updateCameraOcclusionFade(cameraPos: THREE.Vector3, playerPos: THREE.Vector3) {
    // Throttle occlusion checks to prevent CPU lag & wall flickering when camera/player barely moved
    this.occFrameCount++;
    const camMovedSq = cameraPos.distanceToSquared(this.lastOccCamPos);
    const playerMovedSq = playerPos.distanceToSquared(this.lastOccPlayerPos);
    if (camMovedSq < 0.004 && playerMovedSq < 0.004 && this.occFrameCount % 8 !== 0) {
      return;
    }
    if (this.isMobileGpu && this.occFrameCount % 3 !== 0 && camMovedSq < 0.08 && playerMovedSq < 0.08) {
      return;
    }
    if (!this.isMobileGpu && this.occFrameCount % 2 !== 0 && camMovedSq < 0.06 && playerMovedSq < 0.06) {
      return;
    }
    this.lastOccCamPos.copy(cameraPos);
    this.lastOccPlayerPos.copy(playerPos);

    // Restore previously occluded meshes
    for (const mesh of this.occludingMeshes) {
      mesh.visible = true;
    }
    this.occludingMeshes.clear();

    // Rebuild cached architectural occluder list ONLY when scene layout changes (not every frame!)
    if (this.occlusionCacheDirty || this.occlusionCandidates.length === 0) {
      this.occlusionCacheDirty = false;
      this.occlusionCandidates.length = 0;
      const collectMeshes = (obj: THREE.Object3D) => {
        if (
          obj === this.playerRoot ||
          obj === this.rainGroup ||
          obj === this.rainPuddlesGroup ||
          obj === this.snowGroup ||
          obj === this.snowCoverGroup ||
          obj === this.customPlantsGroup ||
          obj === this.groundPlane
        ) {
          return;
        }
        if (obj instanceof THREE.Sprite || obj instanceof THREE.SkinnedMesh || obj instanceof THREE.InstancedMesh || obj instanceof THREE.Points) {
          return;
        }
        if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BoxGeometry) {
          const p = obj.geometry.parameters;
          obj.getWorldPosition(this.occWorldPos);
          if (
            isOccluderCandidate({
              width: p.width,
              height: p.height,
              depth: p.depth,
              x: this.occWorldPos.x,
              z: this.occWorldPos.z,
            })
          ) {
            this.occlusionCandidates.push(obj);
          }
        }
        for (const child of obj.children) {
          collectMeshes(child);
        }
      };
      for (const rootChild of this.scene.children) {
        collectMeshes(rootChild);
      }
    }
    const candidates = this.occlusionCandidates;

    // The Sims-style deterministic front-wall & bathroom-wall cutaway when player is inside a room/bathroom!
    // Never flickers when rotating the camera!
    const inRoomCutaway = playerPos.z < -3.25;
    if (inRoomCutaway) {
      const pFloorY = playerPos.y > 1.8 ? 3.18 : 0;
      const inBathroom = playerPos.z < -7.5;
      for (let i = 0; i < candidates.length; i++) {
        const m = candidates[i];
        m.getWorldPosition(this.occWorldPos);
        // Same floor band as player
        if (this.occWorldPos.y < pFloorY - 0.3 || this.occWorldPos.y > pFloorY + 3.25) continue;
        // Same block & near player's room horizontally
        if (Math.abs(this.occWorldPos.x - playerPos.x) > 3.6) continue;
        // Always hide front room wall (z ≈ -3.5) and bathroom divider wall (when inside bathroom)
        const isFrontWall = this.occWorldPos.z >= -3.85 && this.occWorldPos.z <= -3.05;
        const isBathWall = inBathroom && this.occWorldPos.z >= -8.65 && this.occWorldPos.z <= -7.15;
        if (isFrontWall || isBathWall) {
          m.visible = false;
          this.occludingMeshes.add(m);
        }
      }
    }

    // Cast fast rays from camera to Juragan so pillars/side walls never block view without lag!
    const side = sideAxis(cameraPos, playerPos);
    const offsets = occlusionRayOffsets(this.isMobileGpu);
    for (const offset of offsets) {
      const target = rayTarget(playerPos, side, offset);
      this.occTarget.set(target.x, target.y, target.z);
      this.occDir.subVectors(this.occTarget, cameraPos);
      const dist = this.occDir.length();
      if (dist < 0.7) continue;
      this.occDir.divideScalar(dist);
      this.occRaycaster.set(cameraPos, this.occDir);
      this.occRaycaster.near = 0.2;
      this.occRaycaster.far = dist - 0.45;

      const hits = this.occRaycaster.intersectObjects(candidates, false);
      for (const hit of hits) {
        const obj = hit.object;
        if (!(obj instanceof THREE.Mesh)) continue;
        if (hit.point.y <= playerPos.y + 0.35) continue;
        if (this.occludingMeshes.has(obj)) continue;
        obj.visible = false;
        this.occludingMeshes.add(obj);
      }
    }
  }

  private updateDayNightLighting(hour: number, isRaining = false) {
    if (Math.abs(hour - this.lastLitHour) < 0.015 && isRaining === this.lastLitRain) {
      return;
    }
    this.lastLitHour = hour;
    this.lastLitRain = isRaining;

    // Semua angka pencahayaan dihitung di modul murni lighting.ts (mudah diuji & diatur).
    const light = computeLighting(hour, isRaining);
    const {
      sunIntensity,
      hemiIntensity,
      ambientIntensity,
      nightLampIntensity,
      cozyGlow,
      bulbGlow,
      sunAngle,
    } = light;

    // Warna langit: lerp antar palet sesuai fase hari.
    if (light.phase === 'morning') {
      this.currentSky.copy(this.skyColorMorning).lerp(this.skyColorDay, light.t);
    } else if (light.phase === 'day') {
      this.currentSky.copy(this.skyColorDay);
    } else if (light.phase === 'evening') {
      this.currentSky.copy(this.skyColorDay).lerp(this.skyColorEvening, light.t);
    } else if (light.phase === 'dusk') {
      this.currentSky.copy(this.skyColorEvening).lerp(this.skyColorNight, light.t);
    } else {
      // Realistic atmospheric Indonesian night: dark moonlit sky + warm golden porch & street lamps!
      this.currentSky.copy(this.skyColorNight);
    }

    if (isRaining) {
      this.currentSky.lerp(this.skyColorRain, 0.52);
    }

    // Cozy warm amber window glow & glowing porch bulbs (balanced for ACES so bulbs stay warm golden, not clipped white!)
    for (const wm of this.cozyWindowMats) {
      wm.emissiveIntensity = cozyGlow;
    }
    for (const bm of this.porchBulbMats) {
      bm.emissiveIntensity = bulbGlow;
    }

    this.scene.background = this.currentSky;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(this.currentSky);
      this.scene.fog.near = this.isRaining ? 22 : 34;
      this.scene.fog.far = this.isRaining ? 62 : 88;
    }

    const newSunX = Math.cos(sunAngle) * 20;
    const newSunY = Math.max(5, Math.sin(sunAngle) * 24);
    this.sunLight.position.set(newSunX, newSunY, 15);
    if (Math.abs(newSunX - this.lastShadowSunX) + Math.abs(newSunY - this.lastShadowSunY) > 0.35) {
      this.lastShadowSunX = newSunX;
      this.lastShadowSunY = newSunY;
      this.shadowDirty = true;
    }
    this.sunLight.intensity = sunIntensity;
    this.sunLight.color.setHex(light.sunColorHex);
    this.hemiLight.intensity = hemiIntensity;
    this.ambientLight.intensity = ambientIntensity;
    this.ambientLight.color.setHex(light.ambientColorHex);
    this.fillLight.intensity = light.fillLightIntensity;

    // Sync atmospheric sky dome gradient + sun halo with time of day & weather (zero-allocation scratch colors)
    if (this.skyDomeMat) {
      const horizon = this.tmpSkyHorizon.copy(this.currentSky);
      const zenith = this.tmpSkyZenith.copy(this.currentSky);
      if (light.zenithHex !== null && light.horizonHex !== null) {
        zenith.setHex(light.zenithHex);
        horizon.setHex(light.horizonHex);
      } else {
        zenith.multiplyScalar(0.76);
      }
      this.skyDomeMat.uniforms.topColor.value.copy(zenith);
      this.skyDomeMat.uniforms.horizonColor.value.copy(horizon);
      this.skyDomeMat.uniforms.sunDir.value.copy(this.sunLight.position).normalize();
      this.skyDomeMat.uniforms.sunStrength.value = light.sunStrength;
    }

    const lampOn = nightLampIntensity > 0.02;
    for (const pl of this.porchLights) {
      pl.intensity = nightLampIntensity;
      pl.visible = lampOn;
    }
    this.streetLight.intensity = nightLampIntensity * 1.4;
    this.streetLight.visible = lampOn;
    if (this.nightLampHaloMat) {
      this.nightLampHaloMat.opacity = light.haloOpacity;
      for (const sp of this.nightLampHalos) {
        sp.visible = lampOn && light.haloOpacity > 0.02;
      }
    }
  }
}
