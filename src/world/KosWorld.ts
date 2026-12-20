import * as THREE from 'three';
import { createGltfLoader } from './gltfLoader';
import { isFemaleTenantName, pickDynamicTenantGlb, pickUniqueTenantGlbForRoom } from './tenantModels';
import { disposeSprite, makeBadgeSprite, makeCanvasTexture, segmentIntersectsBox2D, tagInteractable } from './kosUtils';
import { isOccluderCandidate, occlusionRayOffsets, rayTarget, sideAxis } from './occlusion';
import { disposeObject3D, removeAndDispose } from './disposeObject';
import { clampPlayerPosition } from './walkArea';
import { SultanThemeFx } from './sultanThemeFx';
import { BoxGeometryCache } from './geometryCache';
import { chooseObstacleTurnSign, computeSideDetour, findFreeBenchSeat, getYardBenchSeats, isBenchSeatTaken } from './tenantRoam';
import { STREET_WALKER_POOL } from './streetWalkers';
import {
  getExitRoomBaseWaypoints,
  getSkybridgeJunctionWaypoint,
  getStairwayDownWaypoints,
  getStairwayUpWaypoints,
} from './tenantWaypoints';
import {
  getNearestRoadVehicleKind,
  getPassingVehicleSound,
  isVehicleNearRoadCrossing,
} from './roadTraffic';
import { getKolamSafeWaypoints } from './pondWaypoints';
import {
  characterColliderAabb,
  resolveNpcColliderPushout as resolveNpcColliderPushoutImpl,
  resolvePlayerActorCollisions as resolvePlayerActorCollisionsImpl,
  steerAroundActors as steerAroundActorsImpl,
} from './actorCollision';
import {
  makeGateSignTexture as makeGateSignTextureImpl,
  makeOmelanSprite as makeOmelanSpriteImpl,
  makeResidenceSignTexture as makeResidenceSignTextureImpl,
} from './signTextures';
import { buildPetCatMesh, buildPetDogMesh } from './petMeshes';
import { createFurnitureSlotBox } from './propMeshes';
import { buildOjolScooterMesh } from './ojolScooterMesh';
import {
  createDetailedBroomMesh,
  createDetailedCoffeeMugMesh,
  createDetailedKresekMesh,
  createDetailedParcelMesh,
  createDetailedUmbrellaMesh,
  createDetailedWateringCanMesh,
} from './handPropMeshes';
import { CloudSystem } from './clouds';
import { RainParticles } from './rainParticles';
import { RainWetness } from './rainWetness';
import { appendKolamSafeWaypoints, buildExitRoomWaypointsInRoom, isUnderRoofInBounds } from './roomNavigation';
import { FeedbackSystem } from './feedback';
import { InteractionRing } from './interactionRing';
import { NightLampHalos } from './nightLampHalos';
import { ConstructionAnimation, type ConstructionKind } from './constructionAnimation';
import { RenovationSpotFx } from './renovationSpotFx';
import { WeatherSkySystem, type WeatherSkyHost } from './weatherSkySystem';
import { LightningStorm } from './lightningStorm';
import { ShootingStar } from './shootingStar';
import {
  stepKoiPondAnimation,
  stepLaundryAnimation,
  stepWarungAnimation,
  type KoiPondAnimHost,
  type SideBusinessAnimHost,
} from './sideBusinessAnimSystem';
import {
  updateStreetWalkersSystem,
  updateTrafficSystem,
  type StreetWalkerEntity,
  type StreetWalkerUpdateContext,
  type TrafficUpdateContext,
} from './streetTrafficSystem';
import {
  updateTenantRoamStep,
  type TenantRoamHost,
  type TenantRoamState,
} from './tenantRoamController';
import { buildGardenPondsGroup } from './gardenPondsBuilder';
import { buildBlockBExpansionGroup } from './blockBBuilder';
import { buildDedicatedLaundryBuilding } from './laundryBuildingBuilder';
import { isPointInsideLaundryInterior, LAUNDRY_LOT } from './laundryBounds';
import {
  buildSideBusinessProps as buildSideBusinessPropsGroup,
  buildSideBusinessShell as buildSideBusinessShellGroup,
  buildSideBusinessSign as buildSideBusinessSignGroup,
  type SideBusinessHost,
} from './sideBusinessBuilder';
import {
  buildRealisticCar as buildRealisticCarMesh,
  buildRealisticMotorbike as buildRealisticMotorbikeMesh,
  type VehicleFactoryHost,
} from './vehicleFactory';
import { buildEnvironmentWorld } from './environmentBuilder';
import {
  buildRoomDecor as buildRoomDecorGroup,
  buildRoomFront as buildRoomFrontGroup,
  buildRoomFurniture as buildRoomFurnitureGroup,
  type RoomInteriorHost,
} from './roomInteriorBuilder';
import { buildStreetLifeWorld } from './streetLifeBuilder';
import { loadRealisticPropsWorld } from './realisticPropsLoader';
import { buildBlockBRoofSnowCaps, buildKosRoofSnowCaps, updateSnowRoofCaps, type SnowRoofRefs } from './snowDeco';
import { SeasonalFoliageSystem } from './seasonalFoliageSystem';
import { OJOL_RIDER_SEAT_Y, updateOjolSystem, type OjolSystemHost } from './ojolSystem';
import { buildKosBuildingMesh, type KosBuildingHost } from './kosBuildingBuilder';
import { setRoofAccentTheme, type RoofAccentTiles } from './roofAccentTiles';
import { blockBRoofTrimFor } from './blockBRoofTrim';
import { updateRoofRunoff, type RoofRunoffRefs } from './roofRunoff';
import type { RoofEdgeLightRefs } from './roofEdgeLights';
import { buildGardenLamps, type GardenLampRefs } from './gardenLamps';
import { buildTerraceNoticeBoard, updateTerraceNoticeBoard, type TerraceNoticeBoardRefs } from './terraceNoticeBoard';
import { buildTerraceStringLights, updateTerraceStringLights, type TerraceStringLightsRefs } from './terraceStringLights';
import { buildTerraceWallClock, updateTerraceWallClock, type TerraceWallClockRefs } from './terraceWallClock';
import {
  buildTerraceWindChime,
  updateTerraceWindChime,
  WindChimeTimer,
  type TerraceWindChimeRefs,
} from './terraceWindChime';
import type { TerraceNotice } from '../game/core/terraceNotice';
import { updateStaffSystem, type StaffSystemHost } from './staffSystem';
import { updateProspectiveFlowSystem, type ProspectiveFlowHost } from './prospectiveFlowSystem';
import { buildRoomVipExtrasGroup } from './roomVipExtrasBuilder';
import { buildLaundryBasketMesh } from './laundryBasketMesh';
import { syncPlayerCarryPropsVisuals, updatePlayerCarryKresekHand } from './playerCarryVisuals';
import { stepFountainAnimation, stepPetsAnimation, type FountainAnimHost, type PetsAnimHost } from './yardAmbientAnimations';
import { stepGardenLifeAnimation, type ButterflyRef, type FernSwayRef, type GardenLifeHost } from './gardenLifeSystem';
import { stepCameraOcclusionFade, type CameraOcclusionHost } from './cameraOcclusionSystem';
import { syncStaffActorsVisual } from './staffActorSync';
import {
  syncLaundryCustomersVisuals,
  type DepartingLaundryCustomerEntry,
  type LaundryCustomerVisualEntry,
} from './laundryCustomerSync';
import { syncWarungTendaVisuals } from './warungTendaSync';
import { syncVisitorsAndTrashVisuals } from './visitorsAndTrashSync';
import { buildYardPropsAndEarlyPolish } from './yardPropsBuilder';
export { isFemaleTenantName, pickDynamicTenantGlb, pickUniqueTenantGlbForRoom };
import {
  FurnitureType,
  GameState,
  InteractableInfo,
  PlayerAppearance,
  WallPaintId,
} from '../types';
import { EXTERIOR_PAINT_CATALOG, getWallPaint, KOS_THEME_CATALOG, roomHasBed } from '../data/data';
import { ALL_FURNITURE_TYPES } from '../game/core/furniture';
import { recordRuntimeError } from '../game/core/errorLog';

const CLASSIC_KOS_THEME = KOS_THEME_CATALOG.find((theme) => theme.id === 'klasik')!;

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
  makeAbandonedWallTexture,
  makeAsphaltBumpTexture,
  makeAsphaltTexture,
  makeCrackedCementTexture,
  makeGrassTexture,
  getKosRoofTexture,
  getKosWallTexture,
  makeWarmFloorTexture,
  makeWoodTexture,
} from './stylized';
import { detailNormalScale, getDetailMetalnessTexture, getDetailNormalTexture, getDetailRoughnessTexture, getDetailTexture, pickDetailKind } from './detailTextures';
import { addContactShadowDecal, addPropContactShadow } from './buildingContactShadows';
import { getPatternNormalTexture } from './textureNormals';
import { getRoomSurfaceTexture } from './roomSurfaceTextures';
import {
  getSheetPatternTexture,
  sheetPaletteForTheme,
  sheetPatternForRoom,
  sheetRoleColor,
  type SheetRole,
} from './bedSheetTextures';
import {
  AnimatedFbxCharacter,
  attachContactShadow,
  CharacterGesture,
  quaterniusChars,
  quaterniusOptsFromPlayer,
} from './QuaterniusCharacterLoader';

export const FLOOR2_Y = 3.28;

/** Titik kilau kecil di halaman depan (kiri, tengah, kanan) saat semua tugas harian tuntas. */
const YARD_CELEBRATION_SPOTS: readonly THREE.Vector3[] = [
  new THREE.Vector3(-4.4, 0.15, 4.3),
  new THREE.Vector3(0, 0.9, 5.0),
  new THREE.Vector3(4.4, 0.15, 4.3),
];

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
  requireLift?: boolean;
  requireTaman?: boolean;
  requireFasadMewah?: boolean;
  requireGazebo?: boolean;
  requireKolamMewah?: boolean;
  requireNoKolamMewah?: boolean;
  requireLaundry?: boolean;
  requireBasicLaundry?: boolean;
  requireLuxLaundry?: boolean;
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
  tenantRoam?: TenantRoamState;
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
  private starterWeedGroups = new Map<string, THREE.Group>();
  private starterRoofPatchGroup = new THREE.Group();
  private starterRenovatedGroup = new THREE.Group();
  private starterWallMat: THREE.MeshStandardMaterial | null = null;
  private starterAbandonedWallTex: THREE.Texture | null = null;
  private exteriorFenceMat: THREE.MeshStandardMaterial | null = null;
  private starterVerandaMat: THREE.MeshStandardMaterial | null = null;
  private starterCleanVerandaTex: THREE.Texture | null = null;
  private starterAbandonedVerandaTex: THREE.Texture | null = null;
  private starterRoofMat: THREE.MeshStandardMaterial | null = null;
  private starterRibMat: THREE.MeshStandardMaterial | null = null;
  private starterRidgeMat: THREE.MeshStandardMaterial | null = null;
  private roofAccentTiles: RoofAccentTiles | null = null;
  private starterGutterMat: THREE.MeshStandardMaterial | null = null;
  private starterFasciaMat: THREE.MeshStandardMaterial | null = null;
  private roofRunoffStreams: RoofRunoffRefs | null = null;
  private roofEdgeLights: RoofEdgeLightRefs | null = null;
  private gardenLamps: GardenLampRefs | null = null;
  private terraceStringLights: TerraceStringLightsRefs | null = null;
  private terraceWindChime: TerraceWindChimeRefs | null = null;
  private terraceWallClock: TerraceWallClockRefs | null = null;
  private noticeBoard: TerraceNoticeBoardRefs | null = null;
  private sultanFx!: SultanThemeFx;
  private ceilingMesh!: THREE.Mesh;
  private tamanMewahGroup = new THREE.Group();
  private tamanLampsGroup = new THREE.Group();
  private kolamMewahGroup = new THREE.Group();
  private oldGardenBench: THREE.Group | null = null;
  private kolamMewahKoi: { mesh: THREE.Group; radius: number; speed: number; phase: number }[] = [];
  private kolamMewahRipples: THREE.Mesh[] = [];
  private readonly tamanFerns: FernSwayRef[] = [];
  private readonly kolamFerns: FernSwayRef[] = [];
  private readonly tamanButterflies: ButterflyRef[] = [];
  private kolamMewahDrops: { mesh: THREE.Mesh; angle: number; phase: number; tier: number }[] = [];
  private fountainDrops: THREE.Mesh[] = [];
  private fountainRipples: THREE.Mesh[] = [];
  private fasadMewahGroup = new THREE.Group();
  private rakSepatuGroup = new THREE.Group();
  private rakSepatuFloor2Group = new THREE.Group();
  private rakSepatuBlockBGroup = new THREE.Group();
  private rakSepatuBlockBFloor2Group = new THREE.Group();
  private dispenserGroup = new THREE.Group();
  private jemuranGroup = new THREE.Group();
  private yardChoreGroup = new THREE.Group();
  private floor1BasePillars = new THREE.Group();
  private floor2BasePillars = new THREE.Group();
  private floor2LuxPillars = new THREE.Group();
  private secondFloorGroup = new THREE.Group();
  private floor2RightRailMesh: THREE.Mesh | null = null;
  private adjacentLotSign = new THREE.Group();
  private blockBGroup = new THREE.Group();
  private blockBSecondFloorGroup = new THREE.Group();
  private skybridgeBackRailGroup = new THREE.Group();
  private liftFloor2LandingGroup = new THREE.Group();
  private blokBSignMesh!: THREE.Mesh;
  private blockBFloor1BasePillars = new THREE.Group();
  private blockBFloor2BasePillars = new THREE.Group();
  private blockBFloor2LuxPillars = new THREE.Group();
  private blockBLuxGroup = new THREE.Group();
  private blockBRoof = new THREE.Group();
  private blockBRoofFasciaMat: THREE.MeshStandardMaterial | null = null;
  private blockBRoofEdgeMat: THREE.MeshStandardMaterial | null = null;
  private blockBRoofMetalMat: THREE.MeshStandardMaterial | null = null;
  private elevatorGroup = new THREE.Group();
  private elevatorCabinGroup: THREE.Group | null = null;
  private elevatorTargetY = 0;
  private elevatorDoorHoldTimer = 0;
  private elevatorDoors: { floor: 1 | 2; baseY: number; doorL: THREE.Mesh; doorR: THREE.Mesh; open: number }[] = [];
  private construction = new ConstructionAnimation();
  private readonly renovationSpotFx = new RenovationSpotFx();
  private sideBusinessGroup = new THREE.Group();
  private laundryExpansionLotGroup: THREE.Group | null = null;
  private currentSideBusiness: string = '';
  private laundryRoofGroup: THREE.Group | null = null;
  private laundryBackWall: THREE.Object3D | null = null;
  private laundryRightWall: THREE.Object3D | null = null;
  private laundryLeftWallGroup: THREE.Group | null = null;
  private laundryDoorPivot: THREE.Group | null = null;
  private laundryDoorAngle = 0;
  private customerNearLaundryDoor = false;
  private occRaycaster = new THREE.Raycaster();
  private occDir = new THREE.Vector3();
  private occTarget = new THREE.Vector3();
  private occWorldPos = new THREE.Vector3();
  private tmpTenantWorld = new THREE.Vector3();
  private weatherSky = new WeatherSkySystem();
  private mobileCullFrame = 0;
  private pakRtReqId = 0;
  private nightGuestReqId = 0;
  private ojolReqId = 0;
  private occludingMeshes = new Set<THREE.Mesh>();
  private occlusionMissStreak = new Map<THREE.Mesh, number>();
  private occlusionCandidates: THREE.Mesh[] = [];
  private occlusionCandidatePos = new Float32Array(0);
  private tenantPlacementKeys: Array<string | null> = [];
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
  private laundryCustomerVisuals = new Map<string, LaundryCustomerVisualEntry>();
  private departingLaundryCustomers: DepartingLaundryCustomerEntry[] = [];
  private warungCustomersGroup = new THREE.Group();
  private warungTendaGroup = new THREE.Group();
  private warungBuDewi: THREE.Object3D | null = null;
  private warungEmbers: THREE.Object3D | null = null;
  private warungClosedBadge: THREE.Object3D | null = null;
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
  private roofSnowCaps: SnowRoofRefs | null = null;
  private blockBRoofSnowCaps: SnowRoofRefs | null = null;
  private snowGeo: THREE.BufferGeometry | null = null;
  private snowSpeeds: Float32Array | null = null;
  private isSnowing = false;
  private actorPositions: { obj: THREE.Object3D; x: number; y: number; z: number }[] = [];
  private readonly actorPool: { obj: THREE.Object3D; x: number; y: number; z: number }[] = [];
  private actorCount = 0;
  private readonly outdoorRigPool: { pos: THREE.Vector3; movable: boolean }[] = [];
  private outdoorRigCount = 0;
  private readonly trafficCollidersPool: AABB[] = [];
  private readonly trafficCollidersOut: AABB[] = [];
  private static readonly BU_DEWI_ARRIVE_ROUTE = [
    { x: 14.5, y: 0.13, z: 16.9 }, // spawn di trotoar timur
    { x: 7.25, y: 0.13, z: 16.9 }, // ikut trotoar sampai depan sisi timur Warung Pecel
    { x: 7.25, y: 0.0, z: 20.95 }, // muter sisi timur warung (bebas collider maxX=6.55 & pohon x=8.5)
    { x: 4.6, y: 0.0, z: 20.95 }, // ke belakang tenda warung
    { x: 4.6, y: 0.0, z: 19.85 }, // posisi jaga di balik meja pecel
  ] as const;
  private treeModelMounts: { group: THREE.Group; scale: number }[] = [];
  private readonly seasonalFoliage = new SeasonalFoliageSystem();
  private staffRig: AnimatedFbxCharacter | null = null;
  private staffPatrolIdx = 0;
  private staffWaitTimer = 0;
  private staffStuckTimer = 0;
  private staffLastX = 0;
  private staffLastZ = 0;
  private staffDirX = 0;
  private staffDirZ = 1;
  private staffSpawning = false;
  private rivalSomadRig: AnimatedFbxCharacter | null = null;
  private rivalSomadSpawning = false;
  private departingRivalSomad: { rig: AnimatedFbxCharacter; dir: 1 | -1; laneZ: number } | null = null;
  private laundryStaffRig: AnimatedFbxCharacter | null = null;
  private laundryStaffSpawning = false;
  private laundryStaffBasketDirty: THREE.Group | null = null;
  private laundryStaffBasketClean: THREE.Group | null = null;
  private laundryStaffTargetX: number = LAUNDRY_LOT.staffHomeX;
  private laundryStaffTargetZ: number = LAUNDRY_LOT.staffHomeZ;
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
  private rain = new RainParticles();
  private rainWetness = new RainWetness();
  /** Material atap genteng, teras, & pagar yang ikut basah saat hujan. */
  private readonly rainWetExtMats: THREE.MeshStandardMaterial[] = [];
  private roadMat: THREE.MeshStandardMaterial | null = null;
  private roadTileMat: THREE.MeshStandardMaterial | null = null;
  private yardFloorMat: THREE.MeshStandardMaterial | null = null;
  private yardBMat: THREE.MeshStandardMaterial | null = null;
  private get isRaining(): boolean {
    return this.weatherSky.isRaining;
  }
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
  private nightLampHalos = new NightLampHalos();
  private interactRingView = new InteractionRing();

  private mobileRoomLight: THREE.PointLight | null = null;
  private mobileBathLight: THREE.PointLight | null = null;
  private streetLight: THREE.PointLight;
  private shadowDirty = true;
  private lastShadowSunX = -999;
  private lastShadowSunY = -999;
  private animFrameCounter = 0;
  private dynamicColliderPool: AABB[] = [];
  private lastWalkerRotateAt = 0;
  private clouds = new CloudSystem();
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
    elapsedSec: number;
  } | null = null;
  private nightGuestRig: AnimatedFbxCharacter | null = null;
  private nightGuestArrival: { stage: 0 | 1 | 2; targetX: number; targetZ: number } | null = null;
  private nightGuestSpawning = false;
  private departingNightGuest: { rig: AnimatedFbxCharacter; stage: 0 | 1 } | null = null;
  private ojolRig: AnimatedFbxCharacter | null = null;
  private ojolSpawning = false;
  private ojolPkgBox: THREE.Object3D | null = null;
  private playerCarryPkgGroup: THREE.Group | null = null;
  private playerCarryingProp = false;
  private doorDroppedPkgGroup: THREE.Group | null = null;
  private playerCarryKresekGroup: THREE.Group | null = null;
  private doorDroppedKresekGroup: THREE.Group | null = null;
  private playerHandPropGroup: THREE.Group | null = null;
  private playerHandPropMeshes: Record<'broom' | 'watering' | 'coffee', THREE.Group> | null = null;
  private playerHandPropKind: 'broom' | 'watering' | 'coffee' | 'serve_coffee' | null = null;
  private playerHandPropTimer = 0;
  private playerHandPropDuration = 1.6;
  private readonly _handPropR = new THREE.Vector3();
  private readonly _handPropL = new THREE.Vector3();
  private readonly _handPropDir = new THREE.Vector3();
  private readonly _handPropUp = new THREE.Vector3(0, 1, 0);
  private readonly _actorWorldPos = new THREE.Vector3();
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
  /** Guntur lembut dipicu setelah kilatan petir (jarak 0..1 & pan -0.7..0.7). */
  public onLightningThunder: ((distance: number, pan: number) => void) | null = null;
  /** Denting lonceng angin teras (volume 0..1) saat sudah dimiliki & tertiup angin. */
  public onWindChime: ((volume: number) => void) | null = null;
  private readonly lightningStorm = new LightningStorm();
  private readonly shootingStar = new ShootingStar();
  private readonly windChimeTimer = new WindChimeTimer();
  private shootingStarLine: THREE.Line | null = null;
  private shootingStarMat: THREE.LineBasicMaterial | null = null;
  private shootingStarGeo: THREE.BufferGeometry | null = null;
  private shootingStarPosAttr: THREE.BufferAttribute | null = null;
  private shootingStarPosArr: Float32Array | null = null;
  private shootingStarVisible = false;
  private ojolHonkCooldown = 0;
  private tenantIds: (string | null)[] = Array(12).fill(null);

  private skyDomeMat!: THREE.ShaderMaterial;

  constructor() {
    this.scene = new THREE.Scene();
    this.sultanFx = new SultanThemeFx(this.scene);
    this.scene.background = this.weatherSky.currentSky;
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
        lightningDir: { value: new THREE.Vector3(0, 1, -0.2).normalize() },
        lightningPower: { value: 0 },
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
        uniform vec3 lightningDir;
        uniform float lightningPower;
        varying vec3 vPos;
        void main() {
          vec3 dir = normalize(vPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.52));
          float sd = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.94, 0.80) * pow(sd, 120.0) * 1.4 * sunStrength;
          col += vec3(1.0, 0.88, 0.68) * pow(sd, 12.0) * 0.25 * sunStrength;
          float ld = max(dot(dir, lightningDir), 0.0);
          col += vec3(0.78, 0.86, 1.0) * (pow(ld, 22.0) * 1.8 + 0.22) * lightningPower;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(165, 24, 16), this.skyDomeMat);
    skyDome.renderOrder = -1;
    this.scene.add(skyDome);

    // Satu geometri garis tipis bersama untuk bintang jatuh di langit malam.
    const starPosArr = new Float32Array(6);
    const starPosAttr = new THREE.BufferAttribute(starPosArr, 3);
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', starPosAttr);
    const starMat = new THREE.LineBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    const starLine = new THREE.Line(starGeo, starMat);
    starLine.name = 'shooting-star';
    starLine.frustumCulled = false;
    starLine.visible = false;
    this.shootingStarGeo = starGeo;
    this.shootingStarMat = starMat;
    this.shootingStarPosAttr = starPosAttr;
    this.shootingStarPosArr = starPosArr;
    this.shootingStarLine = starLine;
    this.scene.add(starLine);

    // Bright, pleasant daylight & clear moonlit night (never pitch black on mobile/Android!)
    // Ambient/hemisphere are deliberately low relative to the sun so surfaces keep readable
    // form and shadow depth instead of washing out flat. Live values come from computeLighting().
    this.ambientLight = new THREE.AmbientLight(0xeef4ff, 0.2);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xdbeeff, 0x9c8b78, 0.44);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe8cc, 2.05);
    this.sunLight.position.set(16, 24, 18);
    const isMobileGpu =
      (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) ||
      (typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
    this.isMobileGpu = isMobileGpu;
    // Soft real-time sun shadows on every device. The shadow map only re-renders when the sun
    // moves or the layout changes (renderer.shadowMap.autoUpdate = false), so a phone pays a
    // depth pass a handful of times per in-game hour instead of every frame.
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(isMobileGpu ? 1024 : 2048, isMobileGpu ? 1024 : 2048);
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
    this.nightLampHalos.add(this.scene, -6.5, 4.3, 7.2, 2.35);

    // Player root group; populated via setPlayerAppearance()
    this.playerRoot.position.set(0, 0, 2.8);
    this.playerRoot.rotation.y = Math.PI;
    this.scene.add(this.playerRoot);
    this.ensurePlayerHandProps();

    this.buildEnvironment();
    // Lampu taman dibuat sekali sebelum bangunan taman/kolam (kaca lampu taman memakai material bersama).
    this.gardenLamps = buildGardenLamps(this.scene, this.isMobileGpu);
    this.buildKosBuilding();
    // Tutup salju di genteng Blok A (Lt.1/Lt.2) & Blok B (Lt.1/Lt.2); ikut naik bersama atapnya.
    this.roofSnowCaps = buildKosRoofSnowCaps(this.roofGroup);
    this.blockBRoofSnowCaps = buildBlockBRoofSnowCaps(this.blockBRoof);
    // Untaian lampu hias di tepi atap teras (menyala & berkelip pelan saat malam).
    this.terraceStringLights = buildTerraceStringLights(this.roofGroup);
    // Lonceng angin kecil di tiang teras (tersembunyi sampai dibeli di Toko).
    this.terraceWindChime = buildTerraceWindChime(this.scene);
    this.collectRainWetGroup(this.blockBRoof);
    this.buildYardAndProps();
    // Papan pengumuman kecil di dinding teras (dibuat sekali, teks diperbarui saat pengingat berubah).
    this.noticeBoard = buildTerraceNoticeBoard(this.scene, this.interactables);
    // Jam dinding teras: dial digambar sekali, jarum hanya diputar saat menit in-game berubah.
    this.terraceWallClock = buildTerraceWallClock(this.scene);
    this.loadRealisticProps();
    this.seasonalFoliage.init(this.scene);
    this.buildClouds();
    this.buildStreetLife();
    this.buildRainSystem();
    this.interactRingView.build(this.scene);
  }


  public setInteractHighlight(worldPos: THREE.Vector3 | null) {
    this.interactRingView.setHighlight(worldPos);
  }

  /** Perbarui teks papan pengumuman teras (hanya menggambar ulang saat isinya berubah). */
  public setTerraceNotice(notice: TerraceNotice | null): void {
    updateTerraceNoticeBoard(this.noticeBoard, notice);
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
        char.setCarrying(this.playerCarryingProp);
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

  /** Returns all bench seats currently occupied or reserved by tenants (for preventing player overlap). */
  public getOccupiedBenchSeats(): [number, number, number][] {
    return this.collectOccupiedBenchSeats(-1, false);
  }

  /** Collects all occupied/reserved bench seat coordinates, optionally excluding a room and including the seated player. */
  private collectOccupiedBenchSeats(excludeRoomIdx: number, includePlayer: boolean): [number, number, number][] {
    const seats: [number, number, number][] = [];
    this.rooms.forEach((rv, idx) => {
      if (idx === excludeRoomIdx) return;
      if (rv.tenantRoam?.benchSeat) {
        seats.push(rv.tenantRoam.benchSeat);
      }
      if (rv.tenantRig?.isSitting && rv.tenantRig.group.visible) {
        seats.push([rv.tenantRig.group.position.x, rv.tenantRig.group.position.z, 0]);
      }
    });
    if (includePlayer && this.playerRig?.isSitting) {
      seats.push([this.playerRoot.position.x, this.playerRoot.position.z, 0]);
    }
    return seats;
  }

  /** Finds a visible seated tenant sitting right beside (x, z) and plays a friendly wave gesture. */
  public findSeatedTenantNear(x: number, z: number, radius = 1.65): number | null {
    for (let i = 0; i < this.rooms.length; i++) {
      const rv = this.rooms[i];
      if (!rv.tenantRig?.isSitting || !rv.tenantRig.group.visible) continue;
      const p = rv.tenantRig.group.position;
      if (Math.hypot(p.x - x, p.z - z) <= radius) {
        rv.tenantRig.playGesture?.('wave', 1.6);
        return i;
      }
    }
    return null;
  }

  private playerSprinting = false;

  public setPlayerSprinting(sprinting: boolean) {
    this.playerSprinting = sprinting;
    this.playerRig?.setSprinting?.(sprinting);
  }

  public setPlayerHoldingPhone(holding: boolean, instant = false) {
    this.playerRig?.setHoldingPhone?.(holding, instant);
  }

  /** Toggle lightweight graphics preset (reduces street walkers, traffic vehicles & the soft sun shadow pass without lowering 1.0x resolution) */
  public setGraphicsLite(lite: boolean) {
    this.streetWalkers.forEach((w, idx) => {
      w.rig.group.visible = !lite || idx < 2;
    });
    this.trafficVehicles.forEach((v, idx) => {
      v.group.visible = !lite || idx < 2;
    });
    this.sunLight.castShadow = !lite;
    this.shadowDirty = true;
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
   * Play a 6-second construction animation (bamboo scaffolding + orange tarp + rising dust puffs
   * + smooth rise + golden completion sparkles) for any of the 6 major expansions, and return
   * the cinematic camera orbit focus preset.
   */
  public playConstructionAnimation(kind: ConstructionKind): {
    targetX: number;
    targetY: number;
    targetZ: number;
    radius: number;
    height: number;
  } {
    if (kind === 'cat_bangunan') {
      this.construction.start(this.scene, kind, null, null, 0, 0, {
        centerZ: -4.35,
        halfW: 6.55,
        scafH: 3.35,
        duration: 3.2,
        scanColor: this.starterWallMat?.color ? this.starterWallMat.color.getHex() : 0xfde68a,
      });
      return { targetX: 0, targetY: 2.0, targetZ: -3.4, radius: 13.5, height: 4.8 };
    }
    if (kind === 'fasad_mewah') {
      this.construction.start(this.scene, kind, this.fasadMewahGroup, null, 0, 0, {
        centerZ: -1.5,
        halfW: 6.65,
        scafH: 3.45,
        duration: 3.4,
      });
      return { targetX: 0, targetY: 2.2, targetZ: -2.2, radius: 14.5, height: 5.2 };
    }
    if (kind === 'tema_kos') {
      this.construction.start(this.scene, kind, null, null, 0, 0, {
        centerZ: -4.35,
        halfW: 6.55,
        scafH: 3.35,
        duration: 2.6,
        scanColor: this.starterRoofMat?.color ? this.starterRoofMat.color.getHex() : 0xf59e0b,
      });
      return { targetX: 0, targetY: 2.1, targetZ: -3.2, radius: 13.8, height: 4.9 };
    }
    if (kind === 'taman_mewah') {
      this.construction.start(this.scene, kind, this.tamanMewahGroup, null, 0, -4.3, {
        centerZ: 1.35,
        halfW: 2.2,
        scafH: 2.1,
        duration: 3.0,
      });
      return { targetX: -4.3, targetY: 1.2, targetZ: 1.35, radius: 8.6, height: 4.2 };
    }
    if (kind === 'kolam_mewah') {
      this.construction.start(this.scene, kind, this.kolamMewahGroup, null, 0, 7.45, {
        centerZ: 1.65,
        halfW: 2.4,
        scafH: 2.4,
        duration: 3.4,
      });
      return { targetX: 7.45, targetY: 1.4, targetZ: 1.65, radius: 9.8, height: 4.8 };
    }
    if (kind === 'rak_sepatu') {
      this.construction.start(this.scene, kind, this.rakSepatuGroup, null, 0, 0, {
        centerZ: -2.2,
        halfW: 4.8,
        scafH: 1.9,
        duration: 2.4,
      });
      return { targetX: 0, targetY: 1.2, targetZ: -2.2, radius: 10.5, height: 4.0 };
    }
    if (kind === 'dispenser_bersama') {
      this.construction.start(this.scene, kind, this.dispenserGroup, null, 0, 5.4, {
        centerZ: -2.6,
        halfW: 1.4,
        scafH: 2.0,
        duration: 2.4,
      });
      return { targetX: 5.4, targetY: 1.2, targetZ: -2.6, radius: 7.5, height: 3.6 };
    }
    if (kind === 'fasilitas') {
      this.construction.start(this.scene, kind, null, null, 0, 0, {
        centerZ: -3.2,
        halfW: 5.6,
        scafH: 3.2,
        duration: 2.4,
        scanColor: 0x94a3b8,
      });
      return { targetX: 0, targetY: 2.0, targetZ: -2.8, radius: 12.6, height: 4.6 };
    }
    if (kind === 'yard_decor') {
      this.construction.start(this.scene, kind, null, null, 0, 0, {
        centerZ: 2.4,
        halfW: 4.2,
        scafH: 2.2,
        duration: 2.4,
        scanColor: 0xfacc15,
      });
      return { targetX: 0, targetY: 1.4, targetZ: 2.2, radius: 10.5, height: 4.4 };
    }
    if (kind === 'lantai_2') {
      this.construction.start(this.scene, kind, this.secondFloorGroup, this.roofGroup, 3.18, 0, {
        centerZ: -4.35,
        halfW: 6.55,
        scafH: 3.35,
      });
      return { targetX: 0, targetY: 4.5, targetZ: -4.35, radius: 15.5, height: 8.8 };
    }
    if (kind === 'blok_b_lantai_2') {
      this.construction.start(this.scene, kind, this.blockBSecondFloorGroup, this.blockBRoof, 3.18, 14.5, {
        centerZ: -4.35,
        halfW: 6.55,
        scafH: 3.35,
      });
      return { targetX: 14.5, targetY: 4.5, targetZ: -4.35, radius: 16.0, height: 9.0 };
    }
    if (kind === 'lift') {
      this.construction.start(this.scene, kind, this.elevatorGroup, null, 0, 7.25, {
        centerZ: -4.05,
        halfW: 2.1,
        scafH: 6.1,
      });
      return { targetX: 7.25, targetY: 3.2, targetZ: -4.05, radius: 11.5, height: 6.8 };
    }
    if (kind === 'laundry') {
      this.construction.start(this.scene, kind, this.sideBusinessGroup, null, 0, 19.65, {
        centerZ: 2.55,
        halfW: 2.8,
        scafH: 3.2,
      });
      return { targetX: 19.65, targetY: 1.8, targetZ: 2.55, radius: 10.5, height: 5.6 };
    }
    if (kind === 'laundry_mewah') {
      this.construction.start(
        this.scene,
        kind,
        this.sideBusinessGroup,
        null,
        0,
        LAUNDRY_LOT.centerX,
        {
          centerZ: LAUNDRY_LOT.centerZ,
          halfW: 4.6,
          scafH: 4.2,
        },
      );
      return {
        targetX: LAUNDRY_LOT.centerX,
        targetY: 2.4,
        targetZ: LAUNDRY_LOT.centerZ,
        radius: 14.0,
        height: 7.4,
      };
    }
    // lahan_baru (Blok B)
    this.construction.start(this.scene, kind, this.blockBGroup, null, 0, 14.5, {
      centerZ: -4.35,
      halfW: 6.55,
      scafH: 3.35,
    });
    return { targetX: 14.5, targetY: 2.2, targetZ: -4.35, radius: 16.0, height: 8.4 };
  }

  public cancelConstructionAnimation(): void {
    this.construction.cancel(this.scene);
    this.renovationSpotFx.cancel(this.scene);
    this.shadowDirty = true;
  }

  /**
   * Sorot penempatan barang renovasi di titik tertentu (lonceng angin, tanaman,
   * hiasan halaman). Mengembalikan fokus kamera sinematik singkat di titik itu.
   */
  public playRenovationSpot(
    x: number,
    y: number,
    z: number,
    colorHex = 0xfacc15,
    radius = 1.0
  ): { targetX: number; targetY: number; targetZ: number; radius: number; height: number } {
    this.renovationSpotFx.start(this.scene, x, y, z, colorHex, radius);
    return {
      targetX: x,
      targetY: Math.max(0.8, y + 0.5),
      targetZ: z,
      radius: 6.6,
      height: 4.0,
    };
  }

  private updateConstructionAnimation(dt: number) {
    if (this.construction.update(dt, this.scene)) this.shadowDirty = true;
    this.renovationSpotFx.update(dt, this.scene);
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

  /** Kunci gerak pemain sementara saat animasi menyapu sampah berlangsung agar tidak meluncur aneh. */
  public isPlayerMovementLocked(): boolean {
    return this.playerHandPropKind === 'broom' && this.playerHandPropTimer > 0;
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
    if (this.departingRivalSomad) {
      removeAndDispose(this.scene, this.departingRivalSomad.rig.group);
      this.departingRivalSomad = null;
    }
  }

  private ensurePlayerHandProps() {
    if (this.playerHandPropGroup) return;
    const matFn = (c: number, r?: number, m?: THREE.Texture) => this.mat(c, r, m);
    const root = new THREE.Group();
    root.position.set(0, 0, 0);

    const broom = createDetailedBroomMesh(matFn);
    broom.rotation.set(0, 0, 0);
    const watering = createDetailedWateringCanMesh(matFn);
    const coffee = createDetailedCoffeeMugMesh(matFn);

    root.add(broom, watering, coffee);
    root.visible = false;
    this.playerRoot.add(root);
    this.playerHandPropGroup = root;
    this.playerHandPropMeshes = { broom, watering, coffee };
  }

  public setPlayerHandProp(kind: 'broom' | 'watering' | 'coffee' | 'serve_coffee' | null, duration = 1.6) {
    this.ensurePlayerHandProps();
    this.playerHandPropKind = kind;
    this.playerHandPropDuration = Math.max(0.2, duration);
    this.playerHandPropTimer = kind ? duration : 0;
    if (this.playerHandPropGroup && this.playerHandPropMeshes) {
      this.playerHandPropGroup.visible = Boolean(kind);
      this.playerHandPropMeshes.broom.visible = kind === 'broom';
      this.playerHandPropMeshes.watering.visible = kind === 'watering';
      this.playerHandPropMeshes.coffee.visible = kind === 'coffee' || kind === 'serve_coffee';
    }
    if (kind && this.playerRig?.playGesture) {
      const gesture =
        kind === 'broom'
          ? 'sweep'
          : kind === 'coffee'
            ? 'sip'
            : kind === 'serve_coffee'
              ? 'serve_coffee'
              : 'water';
      this.playerRig.playGesture(gesture, duration);
    }
  }

  public setPlayerCarriedPlant(kind: 'bonsai' | 'maple' | null) {
    this.playerCarriedPlantKind = kind;
    if (!kind) {
      if (this.playerCarriedPlantGroup) this.playerCarriedPlantGroup.visible = false;
      const stillCarryingOther =
        Boolean(this.playerLaundryBasket?.visible) ||
        Boolean(this.playerCarryPkgGroup?.visible) ||
        Boolean(this.playerCarryKresekGroup?.visible);
      this.playerCarryingProp = stillCarryingOther;
      this.playerRig?.setCarrying(
        stillCarryingOther,
        Boolean(this.playerCarryKresekGroup?.visible) ? 'one_hand' : 'two_hand'
      );
      return;
    }
    if (!this.playerCarriedPlantGroup) {
      this.playerCarriedPlantGroup = new THREE.Group();
      this.playerCarriedPlantGroup.position.set(0, 1.04, 0.34);
      this.playerRoot.add(this.playerCarriedPlantGroup);
    }
    const g = this.playerCarriedPlantGroup;
    g.position.set(0, 1.04, 0.34);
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
    this.playerCarryingProp = true;
    this.playerRig?.setCarrying(true, 'two_hand');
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

        const badge = makeBadgeSprite('PAK RT', '#d97706');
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

  public triggerPetHappy(kind: 'cat' | 'dog', playerPos?: THREE.Vector3, duration = 1.65): void {
    const pet = kind === 'cat' ? this.petCatGroup : this.petDogGroup;
    if (!pet) return;
    pet.userData.petHappyTimer = duration;
    pet.userData.petHappyDur = duration;
    if (playerPos) {
      pet.userData.petHappyTargetX = playerPos.x;
      pet.userData.petHappyTargetZ = playerPos.z;
    }
  }

  public playStaffGesture(gesture: CharacterGesture, duration = 1.1) {
    this.staffRig?.playGesture?.(gesture, duration);
  }

  private buildPetCat3D(petName = 'Kucing'): THREE.Group {
    const pet = buildPetCatMesh(petName);
    this.petCatLegs = pet.legs;
    this.petCatTail = pet.tail;
    return pet.group;
  }

  private buildPetDog3D(petName = 'Pug'): THREE.Group {
    return buildPetDogMesh(petName);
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

  /** Physical truth for "is the tenant inside this room right now": rig visible and within the room bounds. */
  public isTenantRigInsideRoom(roomIndex: number): boolean {
    const rv = this.rooms[roomIndex];
    const rig = rv?.tenantRig;
    if (!rv || !rig || !rig.group.visible) return false;
    rig.group.getWorldPosition(this.tmpTenantWorld);
    const p = this.tmpTenantWorld;
    return Math.abs(p.x - rv.centerX) < 2.05 && p.z < -3.4 && p.z > -13.2 && Math.abs(p.y - rv.baseY) < 3.4;
  }

  /** True when the tenant rig is in the lying-down sleeping pose (rotation.x ≈ -90° from placement). */
  public isTenantRigSleeping(roomIndex: number): boolean {
    const rig = this.rooms[roomIndex]?.tenantRig;
    return Boolean(rig && rig.group.visible && rig.group.rotation.x < -1);
  }

  public getTenantWalkState(roomIndex: number): 'moving_in' | 'walking_back' | 'in_room_brief' | null {
    if (this.movingInTenant && this.movingInTenant.roomIndex === roomIndex) {
      return 'moving_in';
    }
    const rv = this.rooms[roomIndex];
    if (rv?.tenantRoam?.mode === 'walking_to_room') {
      return 'walking_back';
    }
    if (rv?.tenantRoam?.mode === 'in_room_brief') {
      return 'in_room_brief';
    }
    return null;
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
      // Walk around Koi Pond if present -> exterior stairs on left -> climb up -> Floor 2 balcony (& skybridge if Blok B)
      this.pushKolamSafeWaypoints(waypoints, rig.group.position.x, rig.group.position.z, -6.82, 2.05);
      waypoints.push(...getStairwayUpWaypoints(FLOOR2_Y, 0.02));
      if (rv.block === 'B') {
        waypoints.push(getSkybridgeJunctionWaypoint(FLOOR2_Y));
      }
      waypoints.push({ x: rv.centerX, y: FLOOR2_Y, z: -2.22 });
      waypoints.push({ x: rv.centerX, y: FLOOR2_Y, z: -5.2 });
    } else if (rv.block === 'B') {
      this.pushKolamSafeWaypoints(waypoints, rig.group.position.x, rig.group.position.z, 11.8, -0.35);
      waypoints.push({ x: 11.8, y: 0.04, z: -0.35 });
      waypoints.push({ x: rv.centerX, y: 0.12, z: -1.9 });
      waypoints.push({ x: rv.centerX, y: 0.14, z: -5.2 });
    } else {
      this.pushKolamSafeWaypoints(waypoints, rig.group.position.x, rig.group.position.z, rv.centerX, -1.9);
      waypoints.push({ x: rv.centerX, y: 0.12, z: -1.9 });
      waypoints.push({ x: rv.centerX, y: 0.14, z: -5.2 });
    }
    rig.setWalking(true);
    this.movingInTenant = { rig, roomIndex, waypoints, wpIdx: 0, elapsedSec: 0 };
  }

  public playNightGuestGesture(gesture: CharacterGesture, duration = 1.2) {
    this.nightGuestRig?.playGesture?.(gesture, duration);
  }

  private feedback = new FeedbackSystem();

  public spawnFeedbackBurst(pos: THREE.Vector3, kind: FeedbackBurstKind) {
    this.feedback.spawn(this.scene, pos, kind, this.isMobileGpu);
  }

  /** Kilau kecil di halaman saat semua tugas harian tuntas (sekali per hari, titik tetap tanpa alokasi). */
  public spawnYardCelebrationSparkles() {
    for (let i = 0; i < YARD_CELEBRATION_SPOTS.length; i++) {
      this.spawnFeedbackBurst(YARD_CELEBRATION_SPOTS[i], 'sparkle');
    }
  }

  public spawnPlayerFeedback(kind: FeedbackBurstKind) {
    this.feedback.spawn(this.scene, this.playerRoot.position, kind, this.isMobileGpu);
  }

  private readonly _tmpFeedbackPos = new THREE.Vector3();

  public spawnRoomFeedback(roomIndex: number, kind: FeedbackBurstKind) {
    const rv = this.rooms[roomIndex];
    if (!rv) {
      this.spawnPlayerFeedback(kind);
      return;
    }
    if (rv.tenantRig) {
      this.spawnFeedbackBurst(rv.tenantRig.group.position, kind);
    } else {
      this._tmpFeedbackPos.set(rv.centerX, rv.baseY, -5.2);
      this.spawnFeedbackBurst(this._tmpFeedbackPos, kind);
    }
  }

  private readonly boxGeoCache = new BoxGeometryCache();
  /** Tema kos aktif untuk warna sprei (klasik/minimalis/industrial/japandi/sultan). */
  private bedSheetTheme = 'klasik';
  /** Semua material sprei yang dibuat, supaya warnanya ikut berganti saat tema kos berubah. */
  private readonly bedSheetMats: { mat: THREE.MeshStandardMaterial; roomIdx: number; role: SheetRole }[] = [];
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
    // Material polos (tanpa tekstur dari pemanggil) tetap diberi tekstur detail mikro prosedural
    // yang netral & kontras rendah, supaya permukaannya tidak terlihat seperti plastik datar.
    const detailKind = pickDetailKind(roughness);
    const surfaceMap = map ?? getDetailTexture(detailKind);
    if (this.isAndroidGpu) {
      // Fast Lambert shader on Android GPUs (3x-4x faster fragment throughput on Adreno 610/Mali, same crisp colors & textures!)
      const lambertParams: THREE.MeshLambertMaterialParameters = { color, map: surfaceMap };
      return new THREE.MeshLambertMaterial(lambertParams) as unknown as THREE.MeshStandardMaterial;
    }
    const params: THREE.MeshStandardMaterialParameters = {
      color,
      roughness,
      metalness: 0.04,
      flatShading: false,
      map: surfaceMap,
    };
    // Normal map mikro (dari pola detail yang sama) supaya cahaya menangkap butiran
    // anyaman/plester/goresan logam — ini yang membuat permukaan terasa "bertekstur",
    // bukan cat rata. Menggantikan bumpMap lama yang lebih kasar & kurang akurat.
    // Kalau material memakai tekstur pola dunia (genteng, bata, ubin, kayu), normal map
    // diturunkan dari pola itu: mortar bata masuk, lengkung genteng & nat ubin kena cahaya.
    const patternNormal =
      map && map.userData?.relief === true && !this.isAndroidGpu
        ? getPatternNormalTexture(map, map.userData?.reliefInvert === true)
        : null;
    if (patternNormal) {
      params.normalMap = patternNormal;
      params.normalScale = new THREE.Vector2(0.55, 0.55);
    } else {
      const normalScale = detailNormalScale(detailKind);
      params.normalMap = getDetailNormalTexture(detailKind);
      params.normalScale = new THREE.Vector2(normalScale, normalScale);
    }

    // Tambahkan roughness map sederhana (berbasis pola detail) supaya permukaan tidak
    // terlihat terlalu glossy seragam. Nilainya di-clamp agar tidak terlalu kasar.
    const roughnessTex = getDetailRoughnessTexture(detailKind);
    if (roughnessTex) {
      params.roughnessMap = roughnessTex;
      params.roughness = roughness; // tetap pakai nilai dasar sebagai multiplier
    }
    // Metalness map sangat ringan (0..0.15) agar kilau logam/keramik tidak rata.
    const metalTex = getDetailMetalnessTexture(detailKind);
    if (metalTex) {
      params.metalnessMap = metalTex;
      params.metalness = 0.04;
    }

    return new THREE.MeshStandardMaterial(params);
  }

  /** Material sprei bermotif: warna dari palet tema kos aktif, motif dari nomor kamar. */
  private bedSheetMaterial(roomIndex: number, role: SheetRole, roughness = 0.85): THREE.MeshStandardMaterial {
    const palette = sheetPaletteForTheme(this.bedSheetTheme);
    const mat = this.mat(
      sheetRoleColor(palette, role),
      roughness,
      getSheetPatternTexture(sheetPatternForRoom(roomIndex))
    );
    this.bedSheetMats.push({ mat, roomIdx: roomIndex, role });
    return mat;
  }

  /** Ganti warna seluruh sprei saat tema kos berganti (motif tiap kamar tetap sama). */
  private refreshBedSheets(themeId: string): void {
    const palette = sheetPaletteForTheme(themeId);
    for (const entry of this.bedSheetMats) {
      entry.mat.color.setHex(sheetRoleColor(palette, entry.role));
    }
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
    const mesh = new THREE.Mesh(this.boxGeoCache.get(w, h, d), material);
    mesh.position.set(x, y, z);
    // On mobile/tablet GPUs, skip shadow casting for small decor/trim boxes (<1.5m) to slash shadow draw calls
    mesh.castShadow = castShadow && (!this.isMobileGpu || Math.max(w, h, d) >= 1.5);
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    return mesh;
  }

  private buildEnvironment() {
    const self = this;
    buildEnvironmentWorld({
      scene: this.scene,
      colliders: this.colliders,
      interactables: this.interactables,
      rainWetness: this.rainWetness,
      get groundPlane() { return self.groundPlane; },
      set groundPlane(v) { self.groundPlane = v; },
      get roadMat() { return self.roadMat; },
      set roadMat(v) { self.roadMat = v; },
      get roadTileMat() { return self.roadTileMat; },
      set roadTileMat(v) { self.roadTileMat = v; },
      get yardFloorMat() { return self.yardFloorMat; },
      set yardFloorMat(v) { self.yardFloorMat = v; },
      get laundryExpansionLotGroup() { return self.laundryExpansionLotGroup; },
      set laundryExpansionLotGroup(v) { self.laundryExpansionLotGroup = v; },
      mat: (color, roughness, map) => this.mat(color, roughness, map),
      addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
        this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
      addFluffyTree: (x, z, scale) => this.addFluffyTree(x, z, scale),
    });
  }

  private addFluffyTree(x: number, z: number, scale = 1) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ((x * 7 + z * 13) % 6.28);
    // Bayangan kontak lembut di pangkal pohon supaya tidak terlihat melayang.
    addPropContactShadow(g, 0, 0, 0.9 * scale);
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
    // Stage 1 (Hari 1): Kosan Warisan Terbengkalai — plester kelupas bata, lumut, seng karat + terpal biru,
    // palang jendela 103, papan miring pudar, sulur liar di tiang, semen retak, & rumput liar.
    // Stage 2 (Cat Eksterior): Semua hilang -> starterRenovatedGroup (papan Tamu Wajib Lapor, keran air).
    // Stage 3 (fasad_mewah): Kos Berkah Residence modern mewah!
    if (this.starterWallMat) {
      this.starterAbandonedWallTex = makeAbandonedWallTexture();
      this.starterWallMat.map = this.starterAbandonedWallTex;
      this.starterWallMat.needsUpdate = true;
    }
    if (this.starterVerandaMat) {
      this.starterCleanVerandaTex = this.starterVerandaMat.map;
      this.starterAbandonedVerandaTex = makeCrackedCementTexture();
      this.starterVerandaMat.map = this.starterAbandonedVerandaTex;
      this.starterVerandaMat.needsUpdate = true;
    }

    const mossMat = this.mat(0x45582e, 0.96);
    const dampMat = this.mat(0x6b6356, 0.94);
    const plasterMat = this.mat(0x8c857b, 0.92);
    const rustMat = this.mat(0x7c3f23, 0.88);
    const oldWoodMat = this.mat(0x6b4d33, 0.94);
    const weedMat = this.mat(0x4b7028, 0.94);
    const dryWeedMat = this.mat(0x827745, 0.95);
    const vineMat = this.mat(0x3b5e26, 0.95);

    // 1. Damp/moss water-damage stains & peeling plaster patches strictly on SOLID wall sections (NEVER across open doorways!)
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

    // 3. Corrugated rusty zinc patches + faded blue leak tarp + moss patches on starter roof
    const corrugatedTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#7b8084';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 8) {
        ctx.fillStyle = x % 16 === 0 ? 'rgba(205,212,218,0.35)' : 'rgba(40,44,48,0.38)';
        ctx.fillRect(x, 0, 4, h);
      }
      ctx.fillStyle = 'rgba(138,56,22,0.58)';
      ctx.fillRect(12, 16, 52, 42);
      ctx.fillRect(62, 62, 48, 38);
      ctx.fillStyle = 'rgba(98,42,18,0.45)';
      ctx.fillRect(24, 74, 34, 28);
    });
    const texturedZincMat = new THREE.MeshStandardMaterial({ map: corrugatedTex, roughness: 0.86, metalness: 0.22 });
    const zincPatch = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.04, 1.75), texturedZincMat);
    zincPatch.position.set(2.35, 4.13, -2.5);
    zincPatch.rotation.set(0.34, 0, 0.03);
    this.starterRoofPatchGroup.add(zincPatch);
    const rustPatch = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.04, 1.45), texturedZincMat);
    rustPatch.position.set(-3.35, 4.17, -2.55);
    rustPatch.rotation.set(0.34, 0, -0.02);
    this.starterRoofPatchGroup.add(rustPatch);
    // Faded blue plastic tarp patched over roof leak
    const tarpMat = new THREE.MeshStandardMaterial({ color: 0x2563a6, roughness: 0.78 });
    const tarpPatch = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.038, 1.6), tarpMat);
    tarpPatch.position.set(-0.6, 4.22, -2.75);
    tarpPatch.rotation.set(0.34, 0, 0.04);
    this.starterRoofPatchGroup.add(tarpPatch);
    // Roof moss patches
    const roofMoss1 = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.03, 1.15), mossMat);
    roofMoss1.position.set(4.85, 4.02, -2.1);
    roofMoss1.rotation.x = 0.34;
    this.starterRoofPatchGroup.add(roofMoss1);
    const roofMoss2 = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.03, 1.05), mossMat);
    roofMoss2.position.set(-5.1, 3.98, -2.0);
    roofMoss2.rotation.x = 0.34;
    this.starterRoofPatchGroup.add(roofMoss2);
    this.roofGroup.add(this.starterRoofPatchGroup);

    // 4. Boarded wooden planks on Room 103 window + crooked faded "TERIMA KOS (LAMA KOSONG)" plaque (clear of WiFi router at x=-2!)
    const board1 = this.addBox(1.06, 0.15, 0.045, 5.275, 1.6, -3.35, oldWoodMat, this.starterKumuhGroup, false, false);
    board1.rotation.z = -0.16;
    const board2 = this.addBox(1.0, 0.14, 0.045, 5.275, 1.92, -3.34, oldWoodMat, this.starterKumuhGroup, false, false);
    board2.rotation.z = 0.11;

    const oldSignTex = makeCanvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#c7beaa';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#5c4b3b';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#4a3c31';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TERIMA KOS', w / 2, 54);
      ctx.font = '600 20px sans-serif';
      ctx.fillText('(LAMA KOSONG)', w / 2, 92);
      ctx.fillStyle = 'rgba(72,62,48,0.34)';
      ctx.fillRect(10, 82, 92, 38);
      ctx.fillRect(162, 10, 82, 34);
    });
    const oldSign = this.addBox(
      0.86,
      0.42,
      0.035,
      2.0,
      2.08,
      -3.35,
      new THREE.MeshStandardMaterial({ map: oldSignTex, roughness: 0.78 }),
      this.starterKumuhGroup,
      false,
      false
    );
    oldSign.rotation.z = -0.15;

    // 5. Creeping wild vines climbing the outer left & right veranda pillars
    const vineGeo = new THREE.DodecahedronGeometry(0.14, 0);
    for (const vx of [-6.0, 6.0]) {
      for (let i = 0; i < 10; i++) {
        const leaf = new THREE.Mesh(vineGeo, vineMat);
        leaf.scale.setScalar(0.85 + (i % 3) * 0.22);
        leaf.position.set(vx + Math.sin(i * 1.4) * 0.18, 0.34 + i * 0.26, -1.22 + Math.cos(i * 1.3) * 0.14);
        this.starterKumuhGroup.add(leaf);
      }
    }

    // 7. Wild weed clumps along veranda edge, front fence, & yard edges (bisa dicabut satu-satu ala Harvest Moon!)
    const weedSpots: [number, number][] = [
      [-5.7, -0.96], [-3.7, -0.98], [-1.6, -0.96], [1.8, -0.97], [4.5, -0.95], [6.1, -0.94],
      [-6.2, 5.1], [-4.8, 5.25], [-2.4, 5.3], [2.8, 5.2], [5.1, 5.15], [6.4, 4.8],
      [-6.5, 1.8], [-6.4, -0.4], [6.5, 1.4], [6.4, -0.6],
    ];
    const shortBladeGeo = new THREE.ConeGeometry(0.11, 0.34, 5);
    const tallBladeGeo = new THREE.ConeGeometry(0.11, 0.48, 5);
    weedSpots.forEach(([wx, wz], wIdx) => {
      const weedId = `weed_${wIdx}`;
      const weedGrp = new THREE.Group();
      weedGrp.position.set(wx, 0, wz);
      for (let i = 0; i < 3; i++) {
        const blade = new THREE.Mesh(
          i % 2 === 1 ? tallBladeGeo : shortBladeGeo,
          i === 1 ? dryWeedMat : weedMat
        );
        blade.position.set((i - 1) * 0.12, 0.18, ((i * 7) % 3 - 1) * 0.09);
        blade.rotation.z = (i - 1) * 0.24;
        weedGrp.add(blade);
      }
      tagInteractable(weedGrp, {
        id: weedId,
        kind: 'weed',
        weedId,
        label: '🌿 Cabut Rumput Liar',
      });
      this.starterKumuhGroup.add(weedGrp);
      this.starterWeedGroups.set(weedId, weedGrp);
      this.interactables.push(weedGrp);
    });

    this.scene.add(this.starterKumuhGroup);

    // Stage 2 (Cat Eksterior / Renovasi Rapi): tidy veranda details (shown once painted, before Fasad Mewah)
    const cleanSignTex = makeCanvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#78350f';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TAMU WAJIB LAPOR', w / 2, 54);
      ctx.font = '600 18px sans-serif';
      ctx.fillText('1x24 JAM · KOS BERKAH', w / 2, 92);
    });
    this.addBox(
      0.86,
      0.42,
      0.035,
      2.0,
      2.08,
      -3.35,
      new THREE.MeshStandardMaterial({ map: cleanSignTex, roughness: 0.45 }),
      this.starterRenovatedGroup,
      false,
      false
    );
    // Wall water faucet on far-left veranda wall
    this.addBox(0.04, 0.62, 0.04, -5.58, 0.45, -3.36, this.mat(0x64748b, 0.55), this.starterRenovatedGroup, false, false);
    this.addBox(0.04, 0.04, 0.15, -5.58, 0.74, -3.28, this.mat(0x334155, 0.4), this.starterRenovatedGroup, false, false);
    this.starterRenovatedGroup.visible = false;
    this.scene.add(this.starterRenovatedGroup);
  }

  private buildKosBuilding() {
    buildKosBuildingMesh(this.getKosBuildingHost());
    // Bayangan kontak lembut di tanah untuk Blok A & terasnya (shadow map real-time mati di HP).
    addContactShadowDecal(this.scene, { centerX: 0, centerZ: -7.085, halfWidth: 6.11, halfDepth: 3.685 });
    addContactShadowDecal(this.scene, { centerX: 0, centerZ: -2.3, halfWidth: 6.5, halfDepth: 1.2 });
  }

  private getKosBuildingHost(): KosBuildingHost {
    const self = this;
    return {
      get scene() { return self.scene; },
      get isMobileGpu() { return self.isMobileGpu; },
      get colliders() { return self.colliders; },
      get interactables() { return self.interactables; },
      get porchBulbMats() { return self.porchBulbMats; },
      get porchLights() { return self.porchLights; },
      get nightLampHalos() { return self.nightLampHalos; },
      get floor1BasePillars() { return self.floor1BasePillars; },
      get acModelGroups() { return self.acModelGroups; },
      set acModelGroups(v) { self.acModelGroups = v; },
      get basinModelGroups() { return self.basinModelGroups; },
      set basinModelGroups(v) { self.basinModelGroups = v; },
      get chairModelGroups() { return self.chairModelGroups; },
      set chairModelGroups(v) { self.chairModelGroups = v; },
      get starterWallMat() { return self.starterWallMat; },
      set starterWallMat(v) { self.starterWallMat = v; },
      get starterVerandaMat() { return self.starterVerandaMat; },
      set starterVerandaMat(v) { self.starterVerandaMat = v; self.addRainWetExt(v); },
      get starterRoofMat() { return self.starterRoofMat; },
      set starterRoofMat(v) { self.starterRoofMat = v; self.addRainWetExt(v); },
      get starterRibMat() { return self.starterRibMat; },
      set starterRibMat(v) { self.starterRibMat = v; self.addRainWetExt(v); },
      get starterRidgeMat() { return self.starterRidgeMat; },
      set starterRidgeMat(v) { self.starterRidgeMat = v; self.addRainWetExt(v); },
      get roofAccentTiles() { return self.roofAccentTiles; },
      set roofAccentTiles(v) { self.roofAccentTiles = v; },
      get starterGutterMat() { return self.starterGutterMat; },
      set starterGutterMat(v) { self.starterGutterMat = v; self.addRainWetExt(v); },
      get starterFasciaMat() { return self.starterFasciaMat; },
      set starterFasciaMat(v) { self.starterFasciaMat = v; self.addRainWetExt(v); },
      get roofRunoffStreams() { return self.roofRunoffStreams; },
      set roofRunoffStreams(v) { self.roofRunoffStreams = v; },
      get roofEdgeLights() { return self.roofEdgeLights; },
      set roofEdgeLights(v) { self.roofEdgeLights = v; },
      get ceilingMesh() { return self.ceilingMesh; },
      set ceilingMesh(v) { self.ceilingMesh = v; },
      get roofGroup() { return self.roofGroup; },
      set roofGroup(v) { self.roofGroup = v; },
      get wifiLedMat() { return self.wifiLedMat; },
      set wifiLedMat(v) { self.wifiLedMat = v; },
      get wifiAlertSprite() { return self.wifiAlertSprite; },
      set wifiAlertSprite(v) { self.wifiAlertSprite = v; },
      mat: (color, roughness, map) => self.mat(color, roughness, map),
      addBox: (w, h, d, x, y, z, material, parent, cast, receive) =>
        self.addBox(w, h, d, x, y, z, material, parent, cast, receive),
      buildStarterKumuhDetails: () => self.buildStarterKumuhDetails(),
      buildRoomFrontAndInterior: (cx, idx, roomNum, wallCream, woodMat, darkWoodMat) =>
        self.buildRoomFrontAndInterior(cx, idx, roomNum, wallCream, woodMat, darkWoodMat),
      buildLuxuryAndExpansionUpgrades: (wallCream, woodMat, darkWoodMat, roofTileMat) =>
        self.buildLuxuryAndExpansionUpgrades(wallCream, woodMat, darkWoodMat, roofTileMat),
    };
  }

  private buildLuxuryAndExpansionUpgrades(
    wallCream: THREE.Material,
    woodMat: THREE.Material,
    darkWoodMat: THREE.Material,
    roofTileMat: THREE.Material
  ) {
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
    const floor2Y = 3.18;
    this.buildCheapUpgrades(wallCream, woodMat, darkWoodMat);
    this.buildGardenPonds(wallCream, woodMat, darkWoodMat, roofTileMat);
    this.buildLuxuryFacade(wallCream, woodMat, darkWoodMat, roofTileMat, steelMat, marbleMat, goldMat, teakMat, ledStripMat);
    this.buildFloor2BlockA(wallCream, woodMat, darkWoodMat, roofTileMat, steelMat, marbleMat, goldMat, teakMat, ledStripMat, floor2Y);
    this.buildBlockBExpansion(wallCream, woodMat, darkWoodMat, roofTileMat, steelMat, marbleMat, goldMat, teakMat, ledStripMat, floor2Y);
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
      map: getRoomSurfaceTexture('plaster'),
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
      : this.mat(0xf5e6cc, 0.85, getRoomSurfaceTexture('woodPlank'));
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
      : this.mat(0xbae6fd, 0.42, getRoomSurfaceTexture('bathTile'));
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

    this.buildRoomVipExtras(cx, baseY, divZ, backZ, isVipB, parent, floor, addColliders);

    const { frontWallGroup, doorPivot, ceilingLight, bulbMesh, bulbMat, bathLight, bathBulbMat, darknessBox, leakPuddle, brokenAlertSprite } = this.buildRoomFront(cx, idx, roomNum, wallCream, darkWoodMat, woodMat, parent, baseY, isVipB, bathCenterZ, addColliders, floor, block);

    const { furnitureMeshes, slotMeshes, fanBlades } = this.buildRoomFurniture(cx, idx, baseY, divZ, bedExt, isVipB, parent, darkWoodMat, woodMat, backZ, addColliders, floor, block);
    this.buildRoomDecor(cx, idx, baseY, divZ, parent, darkWoodMat, furnitureMeshes, slotMeshes, frontWallGroup);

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

  private buildRoomVipExtras(cx: number, baseY: number, divZ: number, backZ: number, isVipB: boolean, parent: THREE.Object3D, floor: 1 | 2, addColliders: boolean) {
    buildRoomVipExtrasGroup(
      {
        isMobileGpu: this.isMobileGpu,
        colliders: this.colliders,
        mat: (color, roughness, map) => this.mat(color, roughness, map),
        addBox: (w, h, d, x, y, z, material, p, cast, receive) =>
          this.addBox(w, h, d, x, y, z, material, p, cast, receive),
      },
      cx,
      baseY,
      divZ,
      backZ,
      isVipB,
      parent,
      floor,
      addColliders
    );
  }

  private getRoomInteriorHost(): RoomInteriorHost {
    return {
      colliders: this.colliders,
      interactables: this.interactables,
      cozyWindowMats: this.cozyWindowMats,
      acModelGroups: this.acModelGroups,
      basinModelGroups: this.basinModelGroups,
      chairModelGroups: this.chairModelGroups,
      bedModelGroups: this.bedModelGroups,
      lightSwitchMounts: this.lightSwitchMounts,
      fanModelGroups: this.fanModelGroups,
      mat: (color, roughness, map) => this.mat(color, roughness, map),
      sheetMat: (roomIndex, role, roughness) => this.bedSheetMaterial(roomIndex, role, roughness),
      addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
        this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
      createSlotBox: (x, y, z, w, h, d, roomIndex, slotType, label, parent) =>
        this.createSlotBox(x, y, z, w, h, d, roomIndex, slotType, label, parent),
    };
  }

  private buildRoomFront(cx: number, idx: number, roomNum: number, wallCream: THREE.Material, darkWoodMat: THREE.Material, woodMat: THREE.Material, parent: THREE.Object3D, baseY: number, isVipB: boolean, bathCenterZ: number, addColliders: boolean, floor: 1 | 2, block: 'A' | 'B') {
    return buildRoomFrontGroup(this.getRoomInteriorHost(), cx, idx, roomNum, wallCream, darkWoodMat, woodMat, parent, baseY, isVipB, bathCenterZ, addColliders, floor, block);
  }

  private buildRoomFurniture(cx: number, idx: number, baseY: number, divZ: number, bedExt: number, isVipB: boolean, parent: THREE.Object3D, darkWoodMat: THREE.Material, woodMat: THREE.Material, backZ: number, addColliders: boolean, floor: 1 | 2, block: 'A' | 'B') {
    return buildRoomFurnitureGroup(this.getRoomInteriorHost(), cx, idx, baseY, divZ, bedExt, isVipB, parent, darkWoodMat, woodMat, backZ, addColliders, floor, block);
  }

  private buildRoomDecor(cx: number, idx: number, baseY: number, divZ: number, parent: THREE.Object3D, darkWoodMat: THREE.Material, furnitureMeshes: Record<FurnitureType, THREE.Group>, slotMeshes: Record<FurnitureType, THREE.Mesh>, frontWallGroup: THREE.Group) {
    buildRoomDecorGroup(this.getRoomInteriorHost(), cx, idx, baseY, divZ, parent, darkWoodMat, furnitureMeshes, slotMeshes, frontWallGroup);
  }

  private buildCheapUpgrades(wallCream: THREE.Material, woodMat: THREE.Material, darkWoodMat: THREE.Material) {
    // 0. UPGRADE MURAH AWAL (Rak Sepatu & Keset Teras merata per kamar & blok, Dispenser Galon) + Sapu & Penyiram Harian
    const shoeMatBlue = this.mat(0x2563eb, 0.75);
    const shoeMatRed = this.mat(0xdc2626, 0.75);
    const shoeMatGreen = this.mat(0x16a34a, 0.75);
    const kesetMat = this.mat(0x92400e, 0.92);
    const addRoomRackAndMat = (
      cx: number,
      baseY: number,
      pairAlt: boolean,
      target: THREE.Group
    ) => {
      const rx = cx - 1.18;
      const rz = -3.18;
      this.addBox(0.72, 0.035, 0.28, rx, baseY + 0.14, rz, woodMat, target);
      this.addBox(0.72, 0.035, 0.28, rx, baseY + 0.40, rz, woodMat, target);
      this.addBox(0.72, 0.035, 0.28, rx, baseY + 0.66, rz, woodMat, target);
      this.addBox(0.045, 0.70, 0.28, rx - 0.34, baseY + 0.35, rz, darkWoodMat, target);
      this.addBox(0.045, 0.70, 0.28, rx + 0.34, baseY + 0.35, rz, darkWoodMat, target);
      const s1 = pairAlt ? shoeMatGreen : shoeMatBlue;
      const s2 = pairAlt ? shoeMatBlue : shoeMatRed;
      this.addBox(0.10, 0.04, 0.20, rx - 0.18, baseY + 0.18, rz, s1, target);
      this.addBox(0.10, 0.04, 0.20, rx - 0.06, baseY + 0.18, rz, s1, target);
      this.addBox(0.10, 0.04, 0.20, rx + 0.08, baseY + 0.44, rz, s2, target);
      this.addBox(0.10, 0.04, 0.20, rx + 0.20, baseY + 0.44, rz, s2, target);
      this.addBox(0.75, 0.02, 0.45, cx, baseY + 0.16, -2.55, kesetMat, target);
    };

    this.rakSepatuGroup.visible = false;
    this.rakSepatuFloor2Group.visible = false;
    this.rakSepatuBlockBGroup.visible = false;
    this.rakSepatuBlockBFloor2Group.visible = false;
    [-4.0, 0, 4.0].forEach((cx, i) => {
      addRoomRackAndMat(cx, 0, i % 2 === 1, this.rakSepatuGroup);
      addRoomRackAndMat(cx, 3.18, i % 2 === 0, this.rakSepatuFloor2Group);
    });
    [10.5, 14.5, 18.5].forEach((cx, i) => {
      addRoomRackAndMat(cx, 0, i % 2 === 0, this.rakSepatuBlockBGroup);
      addRoomRackAndMat(cx, 3.18, i % 2 === 1, this.rakSepatuBlockBFloor2Group);
    });
    this.scene.add(this.rakSepatuGroup);
    this.secondFloorGroup.add(this.rakSepatuFloor2Group);
    this.blockBGroup.add(this.rakSepatuBlockBGroup);
    this.blockBSecondFloorGroup.add(this.rakSepatuBlockBFloor2Group);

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
  }

  private buildGardenPonds(wallCream: THREE.Material, woodMat: THREE.Material, darkWoodMat: THREE.Material, roofTileMat: THREE.Material) {
    buildGardenPondsGroup(
      {
        scene: this.scene,
        colliders: this.colliders,
        interactables: this.interactables,
        tamanMewahGroup: this.tamanMewahGroup,
        tamanLampsGroup: this.tamanLampsGroup,
        kolamMewahGroup: this.kolamMewahGroup,
        gardenLampBulbMat: this.gardenLamps ? this.gardenLamps.bulbMat : null,
        fountainDrops: this.fountainDrops,
        fountainRipples: this.fountainRipples,
        kolamMewahDrops: this.kolamMewahDrops,
        kolamMewahKoi: this.kolamMewahKoi,
        kolamMewahRipples: this.kolamMewahRipples,
        tamanFerns: this.tamanFerns,
        kolamFerns: this.kolamFerns,
        tamanButterflies: this.tamanButterflies,
        mat: (color, roughness, map) => this.mat(color, roughness, map),
        addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
          this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
      },
      wallCream,
      woodMat,
      darkWoodMat,
      roofTileMat
    );
  }

  private buildLuxuryFacade(wallCream: THREE.Material, woodMat: THREE.Material, darkWoodMat: THREE.Material, roofTileMat: THREE.Material, steelMat: THREE.Material, marbleMat: THREE.Material, goldMat: THREE.Material, teakMat: THREE.Material, ledStripMat: THREE.Material) {
    // 2. RENOVASI KOS MEWAH MODERN (sleek resort-style luxury architecture: full marble pillars, warm LED strips, designer planters, grand entrance!)
    this.fasadMewahGroup.visible = false;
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
  }

  private buildFloor2BlockA(wallCream: THREE.Material, woodMat: THREE.Material, darkWoodMat: THREE.Material, roofTileMat: THREE.Material, steelMat: THREE.Material, marbleMat: THREE.Material, goldMat: THREE.Material, teakMat: THREE.Material, ledStripMat: THREE.Material, floor2Y: number) {
    // 3. LANTAI 2 (2nd Story: Balcony, Walkable Staircase, & Rooms 201–203)
    this.secondFloorGroup.visible = false;
    // 2nd-floor slab + balcony deck (shares starterVerandaMat so Kos Theme colors apply seamlessly)
    const floor2DeckMat = this.starterVerandaMat ?? this.mat(0xe7e5e4, 0.78);
    this.addBox(12.6, 0.22, 6.45, 0, floor2Y, -4.35, floor2DeckMat, this.secondFloorGroup);
    // Landing bridge flush with 2nd-floor slab & Room 201 wall (zero gap!) + safety guard rails
    this.addBox(1.88, 0.22, 2.48, -6.74, floor2Y, -2.35, floor2DeckMat, this.secondFloorGroup);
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
    // 2nd-floor veranda pillars, wooden knee-braces, stone wall plinth & sleek railing (open at left stair entrance)
    const f2PlinthMat = this.mat(0x64748b, 0.88);
    for (const [segMinX, segMaxX] of [
      [-6.05, -4.62],
      [-3.38, -0.62],
      [0.62, 3.38],
      [4.62, 6.05],
    ] as const) {
      const w = segMaxX - segMinX;
      this.addBox(w, 0.22, 0.06, (segMinX + segMaxX) / 2, floor2Y + 0.25, -3.37, f2PlinthMat, this.secondFloorGroup, false, true);
    }
    this.addBox(12.24, 0.16, 0.2, 0, floor2Y + 3.06, -1.25, darkWoodMat, this.secondFloorGroup);
    for (const px of [-6.0, -2.0, 2.0, 6.0]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.1, 14), woodMat);
      p.position.set(px, floor2Y + 1.6, -1.25);
      this.floor2BasePillars.add(p);
      this.addBox(0.32, 0.09, 0.32, px, floor2Y + 2.98, -1.25, darkWoodMat, this.floor2BasePillars, false, false);
      for (const dir of [-1, 1] as const) {
        if ((px === -6.0 && dir === -1) || (px === 6.0 && dir === 1)) continue;
        const brace = this.addBox(0.36, 0.07, 0.075, px + dir * 0.2, floor2Y + 2.83, -1.25, darkWoodMat, this.floor2BasePillars, false, false);
        brace.rotation.z = dir * 0.72;
      }
    }
    this.secondFloorGroup.add(this.floor2BasePillars);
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
  }

  private buildBlockBExpansion(wallCream: THREE.Material, woodMat: THREE.Material, darkWoodMat: THREE.Material, roofTileMat: THREE.Material, steelMat: THREE.Material, marbleMat: THREE.Material, goldMat: THREE.Material, teakMat: THREE.Material, ledStripMat: THREE.Material, floor2Y: number) {
    const self = this;
    buildBlockBExpansionGroup(
      {
        scene: this.scene,
        colliders: this.colliders,
        interactables: this.interactables,
        adjacentLotSign: this.adjacentLotSign,
        blockBGroup: this.blockBGroup,
        blockBSecondFloorGroup: this.blockBSecondFloorGroup,
        skybridgeBackRailGroup: this.skybridgeBackRailGroup,
        get blokBSignMesh() { return self.blokBSignMesh; },
        set blokBSignMesh(v) { self.blokBSignMesh = v; },
        blockBFloor1BasePillars: this.blockBFloor1BasePillars,
        blockBFloor2BasePillars: this.blockBFloor2BasePillars,
        blockBFloor2LuxPillars: this.blockBFloor2LuxPillars,
        blockBLuxGroup: this.blockBLuxGroup,
        blockBRoof: this.blockBRoof,
        get blockBRoofFasciaMat() { return self.blockBRoofFasciaMat; },
        set blockBRoofFasciaMat(v) { self.blockBRoofFasciaMat = v; self.addRainWetExt(v); },
        get blockBRoofEdgeMat() { return self.blockBRoofEdgeMat; },
        set blockBRoofEdgeMat(v) { self.blockBRoofEdgeMat = v; self.addRainWetExt(v); },
        get blockBRoofMetalMat() { return self.blockBRoofMetalMat; },
        set blockBRoofMetalMat(v) { self.blockBRoofMetalMat = v; self.addRainWetExt(v); },
        sideBusinessGroup: this.sideBusinessGroup,
        get exteriorFenceMat() { return self.exteriorFenceMat; },
        set exteriorFenceMat(v) { self.exteriorFenceMat = v; self.addRainWetExt(v); },
        starterVerandaMat: this.starterVerandaMat,
        get yardBMat() { return self.yardBMat; },
        set yardBMat(v) { self.yardBMat = v; },
        mat: (color, roughness, map) => this.mat(color, roughness, map),
        addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
          this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
        buildRoomFrontAndInterior: (cx, idx, roomNum, wc, wm, dwm, parent, baseY, addColliders, floor, block) =>
          this.buildRoomFrontAndInterior(cx, idx, roomNum, wc, wm, dwm, parent, baseY, addColliders, floor, block),
        buildLuxuryElevator: (f2y) => this.buildLuxuryElevator(f2y),
      },
      wallCream,
      woodMat,
      darkWoodMat,
      roofTileMat,
      steelMat,
      marbleMat,
      goldMat,
      teakMat,
      ledStripMat,
      floor2Y
    );
    // Bayangan kontak lembut di tanah untuk Blok B — menempel di grupnya agar ikut tersembunyi
    // selama lahan_baru belum dibeli.
    addContactShadowDecal(this.blockBGroup, { centerX: 14.5, centerZ: -6.935, halfWidth: 6.11, halfDepth: 5.835 });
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
    parent: THREE.Object3D
  ): THREE.Mesh {
    const mesh = createFurnitureSlotBox({ x, y, z, w, h, d, roomIndex, slotType, label, parent });
    this.interactables.push(mesh);
    return mesh;
  }

  private buildYardAndProps() {
    const self = this;
    buildYardPropsAndEarlyPolish({
      scene: this.scene,
      colliders: this.colliders,
      interactables: this.interactables,
      customPlantsGroup: this.customPlantsGroup,
      questMarker: this.questMarker,
      kumuhDecalGroup: this.kumuhDecalGroup,
      currentKosName: this.currentKosName,
      get exteriorFenceMat() { return self.exteriorFenceMat; },
      set exteriorFenceMat(v) { self.exteriorFenceMat = v; self.addRainWetExt(v); },
      get rightFenceMesh() { return self.rightFenceMesh; },
      set rightFenceMesh(v) { self.rightFenceMesh = v; },
      get gateSignMesh() { return self.gateSignMesh; },
      set gateSignMesh(v) { self.gateSignMesh = v; },
      get oldGardenBench() { return self.oldGardenBench; },
      set oldGardenBench(v) { self.oldGardenBench = v; },
      get gateBannerMesh() { return self.gateBannerMesh; },
      set gateBannerMesh(v) { self.gateBannerMesh = v; },
      get gateBannerPlaceholder() { return self.gateBannerPlaceholder; },
      set gateBannerPlaceholder(v) { self.gateBannerPlaceholder = v; },
      mat: (c, r, m) => this.mat(c, r, m),
      addBox: (w, h, d, x, y, z, mat, parent, cs, rs) => this.addBox(w, h, d, x, y, z, mat, parent, cs, rs),
      makeGateSignTexture: (name) => this.makeGateSignTexture(name),
    });
  }

  private buildClouds() {
    this.clouds.build(this.scene);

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
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    grp.add(clone);
    // Bayangan kontak lembut di bawah pot supaya tidak terlihat melayang.
    addPropContactShadow(grp, 0, 0, kind === 'maple' ? 0.75 : 0.55);
  }

  public syncState(state: GameState) {
    this.syncLayoutFacade(state);
    this.syncPets(state);
    this.syncStaffActors(state);
    this.syncRooms(state);
    this.syncVisitorsAndTrash(state);
    this.syncOjolActor(state);
  }

  private syncLayoutFacade(state: GameState) {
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
    this.tamanLampsGroup.visible = Boolean(state.upgrades.taman_mewah);
    this.kolamMewahGroup.visible = hasKolamMewah;
    if (this.oldGardenBench) this.oldGardenBench.visible = !hasKolamMewah;
    const hasEmptyRoomForBanner = state.rooms.some((r) => !r.tenant);
    const bannerUnlocked = state.tenantsServed > 0 || state.rooms.some((r) => r.tenant !== null);
    if (this.gateBannerMesh) this.gateBannerMesh.visible = Boolean(state.bannerInstalled) && hasEmptyRoomForBanner;
    if (this.gateBannerPlaceholder) {
      this.gateBannerPlaceholder.name = 'gateBannerPlaceholder';
      this.gateBannerPlaceholder.visible = bannerUnlocked && !state.bannerInstalled && hasEmptyRoomForBanner;
    }
    this.kumuhDecalGroup.visible =
      !state.upgrades.fasad_mewah && (!state.exteriorPaint || state.exteriorPaint === 'default');
    this.syncCustomPlants(state.customPlants ?? []);
    const hasRakSepatu = Boolean(state.upgrades.rak_sepatu);
    this.rakSepatuGroup.visible = hasRakSepatu;
    this.rakSepatuFloor2Group.visible = hasRakSepatu;
    this.rakSepatuBlockBGroup.visible = hasRakSepatu;
    this.rakSepatuBlockBFloor2Group.visible = hasRakSepatu;
    this.dispenserGroup.visible = Boolean(state.upgrades.dispenser_bersama);
    // Jemuran deferred to a future update per user request
    this.jemuranGroup.visible = false;
    const hasLuxFacade = Boolean(state.upgrades.fasad_mewah);
    const extPaint =
      state.exteriorPaint && state.exteriorPaint !== 'default'
        ? EXTERIOR_PAINT_CATALOG.find((p) => p.id === state.exteriorPaint)
        : null;
    const activeTheme =
      state.kosTheme && state.kosTheme !== 'klasik'
        ? KOS_THEME_CATALOG.find((t) => t.id === state.kosTheme)
        : null;
    // Warna sprei mengikuti tema kos aktif (motif tiap kamar tetap, tanpa tekstur baru)
    const sheetTheme = state.kosTheme && state.kosTheme !== 'klasik' ? state.kosTheme : 'klasik';
    if (sheetTheme !== this.bedSheetTheme) {
      this.bedSheetTheme = sheetTheme;
      this.refreshBedSheets(sheetTheme);
      if (this.roofAccentTiles) setRoofAccentTheme(this.roofAccentTiles, sheetTheme);
    }
    // 3-stage progression: Stage 1 (abandoned) -> Stage 2 (painted/cleaned up) -> Stage 3 (fasad_mewah)
    const isCleanedUp = hasLuxFacade || Boolean(extPaint) || Boolean(activeTheme);
    const roofTrimTheme = activeTheme ?? (isCleanedUp ? CLASSIC_KOS_THEME : null);
    this.fasadMewahGroup.visible = hasLuxFacade;
    this.starterKumuhGroup.visible = !isCleanedUp;
    const pulledWeeds = state.pulledWeedIds;
    this.starterWeedGroups.forEach((grp, weedId) => {
      grp.visible = !isCleanedUp && !(pulledWeeds && pulledWeeds.includes(weedId));
    });
    this.starterRoofPatchGroup.visible = !isCleanedUp;
    this.starterRenovatedGroup.visible = isCleanedUp && !hasLuxFacade;
    if (this.starterWallMat) {
      const targetWallMap = !isCleanedUp
        ? this.starterAbandonedWallTex
        : getKosWallTexture(activeTheme?.id ?? 'klasik');
      if (targetWallMap && this.starterWallMat.map !== targetWallMap) {
        this.starterWallMat.map = targetWallMap;
        this.starterWallMat.needsUpdate = true;
      }
      this.starterWallMat.color.setHex(
        activeTheme ? activeTheme.wallHex : extPaint ? extPaint.hex : hasLuxFacade ? 0xffffff : 0xdad4c8
      );
      this.starterWallMat.roughness = activeTheme?.id === 'sultan' ? 0.45 : activeTheme?.id === 'japandi' ? 0.72 : 0.88;
      this.starterWallMat.metalness = activeTheme?.id === 'sultan' ? 0.08 : 0.0;
    }
    if (this.exteriorFenceMat) {
      const targetFenceMap = getKosWallTexture(activeTheme?.id ?? 'klasik');
      if (targetFenceMap && this.exteriorFenceMat.map !== targetFenceMap) {
        this.exteriorFenceMat.map = targetFenceMap;
        this.exteriorFenceMat.needsUpdate = true;
      }
      this.exteriorFenceMat.color.setHex(
        activeTheme ? activeTheme.wallHex : extPaint ? extPaint.hex : hasLuxFacade ? 0xf8fafc : 0xf0dfd0
      );
    }
    if (this.starterVerandaMat) {
      const targetVerandaMap = isCleanedUp ? this.starterCleanVerandaTex : this.starterAbandonedVerandaTex;
      if (targetVerandaMap && this.starterVerandaMat.map !== targetVerandaMap) {
        this.starterVerandaMat.map = targetVerandaMap;
        this.starterVerandaMat.needsUpdate = true;
      }
      this.starterVerandaMat.color.setHex(activeTheme ? activeTheme.trimHex : isCleanedUp ? 0xffffff : 0xb8b3a8);
      this.starterVerandaMat.roughness = activeTheme?.id === 'sultan' ? 0.38 : activeTheme?.id === 'japandi' ? 0.62 : 0.85;
      this.starterVerandaMat.metalness = activeTheme?.id === 'sultan' ? 0.18 : 0.0;
    }
    if (this.starterRoofMat) {
      const targetRoofMap = getKosRoofTexture(activeTheme?.id ?? 'klasik');
      if (this.starterRoofMat.map !== targetRoofMap) {
        this.starterRoofMat.map = targetRoofMap;
        this.starterRoofMat.needsUpdate = true;
      }
      const roofTint =
        activeTheme?.id === 'japandi'
          ? 0xa66b3f
          : activeTheme?.id === 'industrial'
            ? 0x53565a
            : activeTheme?.roofHex;
      this.starterRoofMat.color.setHex(roofTint ?? (isCleanedUp ? 0xffffff : 0x7d604e));
      this.starterRoofMat.roughness =
        activeTheme?.id === 'sultan' ? 0.34 : activeTheme?.id === 'japandi' ? 0.52 : activeTheme?.id === 'industrial' ? 0.65 : 0.82;
      this.starterRoofMat.metalness = activeTheme?.id === 'sultan' ? 0.28 : activeTheme?.id === 'minimalis' ? 0.12 : 0.04;
    }
    if (this.starterRibMat) {
      this.starterRibMat.color.setHex(
        roofTrimTheme ? (roofTrimTheme.ribHex ?? roofTrimTheme.trimHex) : isCleanedUp ? 0xd45a2c : 0x654533
      );
      this.starterRibMat.roughness = activeTheme?.id === 'sultan' ? 0.25 : activeTheme?.id === 'japandi' ? 0.5 : 0.78;
      this.starterRibMat.metalness = activeTheme?.id === 'sultan' ? 0.62 : activeTheme?.id === 'industrial' ? 0.22 : 0.05;
    }
    if (this.starterRidgeMat) {
      this.starterRidgeMat.color.setHex(roofTrimTheme?.ridgeHex ?? (isCleanedUp ? 0x9e3514 : 0x654533));
      this.starterRidgeMat.roughness = activeTheme?.id === 'sultan' ? 0.25 : activeTheme?.id === 'japandi' ? 0.5 : 0.72;
      this.starterRidgeMat.metalness = activeTheme?.id === 'sultan' ? 0.58 : activeTheme?.id === 'industrial' ? 0.18 : 0.05;
    }
    if (this.starterGutterMat) {
      this.starterGutterMat.color.setHex(roofTrimTheme?.gutterHex ?? 0x64748b);
      this.starterGutterMat.roughness = activeTheme?.id === 'sultan' ? 0.24 : 0.42;
      this.starterGutterMat.metalness = activeTheme?.id === 'sultan' ? 0.72 : activeTheme?.id === 'japandi' ? 0.25 : 0.45;
    }
    if (this.starterFasciaMat) {
      this.starterFasciaMat.color.setHex(roofTrimTheme?.fasciaHex ?? 0x451a03);
      this.starterFasciaMat.roughness = activeTheme?.id === 'sultan' ? 0.32 : activeTheme?.id === 'japandi' ? 0.52 : 0.78;
      this.starterFasciaMat.metalness = activeTheme?.id === 'sultan' ? 0.55 : activeTheme?.id === 'industrial' ? 0.16 : 0.04;
    }
    // Blok B: lisplang, tepi atap & aksen metal ikut tema kos yang sama dengan Blok A
    if (roofTrimTheme) {
      const blockBTrim = blockBRoofTrimFor(roofTrimTheme);
      if (this.blockBRoofFasciaMat) {
        this.blockBRoofFasciaMat.color.setHex(blockBTrim.fasciaHex);
        this.blockBRoofFasciaMat.roughness = blockBTrim.fasciaRoughness;
        this.blockBRoofFasciaMat.metalness = blockBTrim.fasciaMetalness;
      }
      if (this.blockBRoofEdgeMat) {
        this.blockBRoofEdgeMat.color.setHex(blockBTrim.edgeHex);
        this.blockBRoofEdgeMat.roughness = blockBTrim.edgeRoughness;
        this.blockBRoofEdgeMat.metalness = blockBTrim.edgeMetalness;
      }
      if (this.blockBRoofMetalMat) {
        this.blockBRoofMetalMat.color.setHex(blockBTrim.metalHex);
        this.blockBRoofMetalMat.roughness = blockBTrim.metalRoughness;
        this.blockBRoofMetalMat.metalness = blockBTrim.metalMetalness;
      }
    }
    this.sultanFx.setState(
      activeTheme?.id === 'sultan',
      state.upgrades.lantai_2,
      this.starterRibMat,
      this.starterWallMat
    );

    // 3D Hiasan Halaman Late-Game (Kanopi Parkiran Motor & Gazebo Taman)
    this.syncYardDecor3D(state);
    // 3D Emosi Bubble Drama Sosial Antar Anak Kos
    this.syncDramaBadge3D(state);
    const hasFloor2 = Boolean(state.upgrades.lantai_2);
    this.secondFloorGroup.visible = hasFloor2;
    this.roofGroup.position.y = hasFloor2 ? 3.18 : 0;
    this.ceilingMesh.position.y = hasFloor2 ? 6.4 : 3.22;
    if (this.resSignMesh) {
      this.resSignMesh.position.set(0, hasFloor2 ? 3.38 : 3.04, hasFloor2 ? -1.0 : -0.92);
    }

    const hasBlockB = Boolean(state.upgrades.lahan_baru);
    const hasBlockBFloor2 = hasBlockB && Boolean(state.upgrades.blok_b_lantai_2);
    this.adjacentLotSign.visible = !hasBlockB;
    this.blockBGroup.visible = hasBlockB;
    this.blockBSecondFloorGroup.visible = hasBlockBFloor2;
    // Plang nama Blok B tertutup selama Blok B masih lantai 1.
    if (this.blokBSignMesh) this.blokBSignMesh.visible = hasBlockBFloor2;
    const hasLift = hasBlockB && Boolean(state.upgrades.lantai_2) && Boolean(state.upgrades.lift);
    this.elevatorGroup.visible = hasLift;
    this.skybridgeBackRailGroup.visible = !hasLift;
    this.liftFloor2LandingGroup.visible = hasLift && !hasBlockBFloor2;
    this.blockBRoof.position.y = hasBlockBFloor2 ? 3.18 : 0;
    if (this.rightFenceMesh) {
      this.rightFenceMesh.visible = !hasBlockB;
    }

    // Update custom Kos Name on gate & residence signboards
    const nextKosName = (state.kosName || 'Kos Berkah').trim() || 'Kos Berkah';
    if (nextKosName !== this.currentKosName) {
      this.setKosName(nextKosName);
    }

    // Rebuild side business kiosk (front of Blok B for basic Laundry/Warung/Kios; dedicated adjacent-lot building AFTER `laundry_mewah`)
    const sbType = state.sideBusiness || 'none';
    const laundryLux = Boolean(state.upgrades.laundry_mewah);
    const hasDedicatedLaundry = hasBlockB && sbType === 'laundry' && laundryLux;
    if (this.laundryExpansionLotGroup) {
      this.laundryExpansionLotGroup.visible = !hasDedicatedLaundry;
    }
    const sbKey =
      sbType === 'laundry'
        ? `laundry_${laundryLux ? 'lux' : 'std'}_${nextKosName}`
        : sbType;
    if (sbKey !== this.currentSideBusiness) {
      if (sbType === 'laundry' && laundryLux) {
        this.sideBusinessGroup.position.set(LAUNDRY_LOT.centerX, 0, LAUNDRY_LOT.centerZ);
        this.sideBusinessGroup.rotation.y = 0;
      } else {
        this.sideBusinessGroup.position.set(19.65, 0, 2.55);
        this.sideBusinessGroup.rotation.y = -Math.PI / 2;
      }
      this.rebuildSideBusinessVisual(sbType, laundryLux, nextKosName, sbKey);
    }
    this.syncLaundryVisuals(state);
    this.syncWarungTendaVisual(state);
    this.syncWarungVisuals(state);
  }

  private syncPets(state: GameState) {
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
  }

  private syncStaffActors(state: GameState) {
    const self = this;
    syncStaffActorsVisual(
      {
        scene: this.scene,
        interactables: this.interactables,
        get staffRig() { return self.staffRig; },
        set staffRig(v) { self.staffRig = v; },
        get staffSpawning() { return self.staffSpawning; },
        set staffSpawning(v) { self.staffSpawning = v; },
        get rivalSomadRig() { return self.rivalSomadRig; },
        set rivalSomadRig(v) { self.rivalSomadRig = v; },
        get rivalSomadSpawning() { return self.rivalSomadSpawning; },
        set rivalSomadSpawning(v) { self.rivalSomadSpawning = v; },
        get departingRivalSomad() { return self.departingRivalSomad; },
        set departingRivalSomad(v) { self.departingRivalSomad = v; },
        get laundryStaffRig() { return self.laundryStaffRig; },
        set laundryStaffRig(v) { self.laundryStaffRig = v; },
        get laundryStaffSpawning() { return self.laundryStaffSpawning; },
        set laundryStaffSpawning(v) { self.laundryStaffSpawning = v; },
        get laundryStaffBasketDirty() { return self.laundryStaffBasketDirty; },
        set laundryStaffBasketDirty(v) { self.laundryStaffBasketDirty = v; },
        get laundryStaffBasketClean() { return self.laundryStaffBasketClean; },
        set laundryStaffBasketClean(v) { self.laundryStaffBasketClean = v; },
        get onRivalArrived() { return self.onRivalArrived; },
        removeInteractable: (obj) => this.removeInteractable(obj),
        createLaundryBasketMesh: (clean, cnt) => this.createLaundryBasketMesh(clean, cnt),
      },
      state
    );
  }

  private syncRooms(state: GameState) {
    state.rooms.forEach((rState, idx) => {
      const rv = this.rooms.find((r) => r.roomId === rState.id) ?? this.rooms[idx];
      if (!rv) return;

      const { hasBrokenItem, hasRepairComplaint } = this.syncRoomShell(state, rState, idx, rv);
      this.syncTenantPlacement(state, rState, idx, rv, hasBrokenItem, hasRepairComplaint);
    });
  }

  private syncRoomShell(state: GameState, rState: GameState['rooms'][number], idx: number, rv: RoomVisuals): { hasBrokenItem: boolean; hasRepairComplaint: boolean } {
      // Sync wall paint color & dark state immediately!
      const paintId = rState.wallPaint ?? 'krem';
      const roomLampOn = rState.lampOn !== false;
      const bathLampOn = rState.bathLampOn !== false;
      const lampFault = Boolean(
        rState.lampBroken ||
          (rState.tenant?.complaint &&
            !rState.tenant.complaint.resolved &&
            rState.tenant.complaint.kind === 'mati_lampu')
      );
      const darkState: 'normal' | 'off' | 'broken' = lampFault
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

      if (lampFault) {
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
      if (lampFault || !bathLampOn) {
        rv.bathBulbMat.emissive.setHex(0x334155);
        rv.bathBulbMat.emissiveIntensity = 0.05;
        rv.bathLight.intensity = 0.02;
      } else {
        rv.bathBulbMat.emissive.setHex(0xfef9c3);
        rv.bathBulbMat.emissiveIntensity = 0.7;
        rv.bathLight.intensity = state.timeOfDay >= 17 || state.timeOfDay < 6.5 ? 1.05 : 0.48;
      }

      for (const ft of ALL_FURNITURE_TYPES) {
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
          disposeSprite(rv.tenantBadge);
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
                  ? rState.block === 'B'
                    ? this.blockBSecondFloorGroup
                    : this.secondFloorGroup
                  : rState.block === 'B'
                  ? this.blockBGroup
                  : this.scene;
              const bedZ = rState.block === 'B' ? -8.3 : -7.1;
              if ((rState.tenant?.activity || 'in_room') === 'in_room' && !rState.invitedIn) {
                rig.setSitting(true);
                rig.group.position.set(rv.centerX - 0.44, rv.baseY + 0.16, bedZ + 0.05);
                rig.group.rotation.set(0, Math.PI / 2, 0);
              }
              if (this.movingInTenant && this.movingInTenant.roomIndex === idx) {
                rig.group.visible = false;
              }
              parentObj.add(rig.group);
              this.interactables.push(rig.group);
              rv.tenantRig = rig;
            })
            .catch((err) => logAssetError('Gagal memuat anak kos:', err));
        }
      }
    return { hasBrokenItem, hasRepairComplaint };
  }

  private syncTenantPlacement(state: GameState, rState: GameState['rooms'][number], idx: number, rv: RoomVisuals, hasBrokenItem: boolean, hasRepairComplaint: boolean) {
      if (rv.tenantRig && rState.tenant) {
        const act = rState.tenant.activity || 'in_room';
        if (rv.tenantBadge) {
          rv.tenantRig.group.remove(rv.tenantBadge);
          disposeSprite(rv.tenantBadge);
          rv.tenantBadge = null;
        }

        // Rebuilding waypoints is the allocation-heavy part of placement; when the tenant's
        // activity/room context is unchanged and a roam state already exists, only the badge
        // needs refreshing (movement itself is driven per-frame by updateRoamWalking).
        const placementKey = `${act}|${rState.invitedIn ? 1 : 0}|${rState.doorOpen ? 1 : 0}|${rState.floor}|${rState.block}`;
        if (rv.tenantRoam && this.tenantPlacementKeys[idx] === placementKey) {
          this.syncTenantBadge(state, rState, rv, act, hasBrokenItem, hasRepairComplaint);
          return;
        }
        this.tenantPlacementKeys[idx] = placementKey;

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
                  if (rv.block === 'B' && curPos.x < 7.25) {
                    wps.push(getSkybridgeJunctionWaypoint(FLOOR2_Y));
                  }
                  wps.push({ x: rv.centerX, y: FLOOR2_Y, z: -2.22 });
                  wps.push({ x: rv.centerX, y: FLOOR2_Y, z: -5.1 });
                } else {
                  this.pushKolamSafeWaypoints(wps, startX, startZ, -6.82, 2.05);
                  wps.push(...getStairwayUpWaypoints(FLOOR2_Y));
                  if (rv.block === 'B') wps.push(getSkybridgeJunctionWaypoint(FLOOR2_Y));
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
                if (rv.block === 'B' || curPos.x > 7.25) {
                  wps.push(getSkybridgeJunctionWaypoint(FLOOR2_Y));
                }
                wps.push(...getStairwayDownWaypoints(FLOOR2_Y));
              } else if (rv.block === 'A' && rv.centerX < -2.0 && this.tamanMewahGroup.visible) {
                wps.push({ x: 0.0, y: 0.08, z: -1.95 });
                wps.push({ x: 0.0, y: 0.0, z: -0.4 });
              } else if (rv.block === 'B' && curPos.z < -1.0) {
                wps.push({ x: 11.8, y: 0.0, z: -0.35 });
              }
              const lastPt = wps.length > 0 ? wps[wps.length - 1] : curPos;
              this.pushKolamSafeWaypoints(wps, lastPt.x, lastPt.z, 0.0, 4.35);
              const exitSideX = (idx % 2 === 0 ? -1 : 1) * 24;
              wps.push({ x: 0.0, y: 0.0, z: 4.35 });
              wps.push({ x: 0.0, y: 0.13, z: 6.92 });
              wps.push({ x: exitSideX, y: 0.13, z: 6.92 });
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
          this.syncTenantPhoneProp(rv, chillingOnBed);
          if (act === 'sleeping') {
            this.placeSleepingTenant(rState, rv);
          } else if (act === 'garden_bench') {
            this.placeGardenBenchTenant(state, rState, idx, rv);
          } else if (act === 'shopping_kios' && state.upgrades.lahan_baru && state.sideBusiness === 'warung') {
            this.placeShoppingKiosTenant(state, rState, idx, rv);
          } else if (act === 'chatting_yard' || act === 'strolling_yard') {
            this.placeYardTenant(state, rState, idx, rv, chillingOnBed);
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
          this.syncTenantBadge(state, rState, rv, act, hasBrokenItem, hasRepairComplaint);

        }
      }
  }

  private syncTenantBadge(state: GameState, rState: GameState['rooms'][number], rv: RoomVisuals, act: string, hasBrokenItem: boolean, hasRepairComplaint: boolean): void {
    const tenant = rState.tenant;
    if (!tenant) return;
          const hasReadyArc = Boolean(
            tenant.storyArcId &&
              !tenant.storyArcDone &&
              !tenant.storyArcFailed &&
              (tenant.storyArcStep ?? 0) < 3 &&
              state.day >= (tenant.lastArcTriggerDay ?? 0) + 1
          );
          let badge: THREE.Sprite | null = null;
          const isSleepingInBed =
            act === 'sleeping' &&
            !rv.tenantRoam &&
            Boolean(
              rv.tenantRig &&
                rv.tenantRig.group.position.z < -3.5 &&
                Math.abs(rv.tenantRig.group.rotation.x) > 0.5
            );
          if (isSleepingInBed) {
            badge = makeBadgeSprite('Zzz', '#4f46e5');
          } else if (act === 'sleeping') {
            // Sedang jalan pulang ke kamar untuk tidur — jangan tampilkan badge Zzz di luar kamar!
            badge = null;
          } else if (hasReadyArc) {
            badge = makeBadgeSprite('★!', '#eab308');
          } else if (tenant.rentStatus === 'late') {
            badge = makeBadgeSprite('!', '#dc2626');
          } else if (hasBrokenItem || hasRepairComplaint) {
            badge = makeBadgeSprite('🔧', '#ea580c');
          } else if (tenant.complaint && !tenant.complaint.resolved) {
            badge = makeBadgeSprite('💬', '#0284c7');
          } else if (tenant.rentStatus === 'due') {
            badge = makeBadgeSprite('Rp', '#16a34a');
          } else if (act === 'garden_bench') {
            badge = makeBadgeSprite('☕', '#0d9488');
          } else if (act === 'shopping_kios' && state.sideBusiness === 'warung') {
            badge = makeBadgeSprite('🛍', '#ea580c');
          } else if (act === 'chatting_yard') {
            badge = makeBadgeSprite('💬', '#059669');
          } else if ((tenant.satisfaction ?? 74) >= 88) {
            badge = makeBadgeSprite('😊', '#16a34a');
          } else if ((tenant.satisfaction ?? 74) <= 45) {
            badge = makeBadgeSprite('😟', '#d97706');
          }
          if (badge) {
            badge.position.set(0, act === 'sleeping' ? 0.65 : 2.25, act === 'sleeping' ? 0.65 : 0);
            rv.tenantRig?.group.add(badge);
            rv.tenantBadge = badge;
          }
  }

  private syncTenantPhoneProp(rv: RoomVisuals, chillingOnBed: boolean): void {
    const rig = rv.tenantRig;
    if (!rig) return;
          // Mini glowing smartphone shown while tenant chills on bed scrolling HP!
          let phoneProp = rig.group.getObjectByName('tenant_phone_prop');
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
            rig.group.add(pg);
            phoneProp = pg;
          }
          if (phoneProp) phoneProp.visible = chillingOnBed;
  }

  private placeSleepingTenant(rState: GameState['rooms'][number], rv: RoomVisuals): void {
    const rig = rv.tenantRig;
    if (!rig) return;
            // Lie cleanly ON TOP of the bed aligned to Blok A (z=-7.1) & Blok B VIP (z=-8.3)!
            const parentObj =
              rState.floor === 2
                ? rState.block === 'B'
                  ? this.blockBSecondFloorGroup
                  : this.secondFloorGroup
                : rState.block === 'B'
                  ? this.blockBGroup
                  : this.scene;
            if (rig.group.parent !== parentObj) parentObj.add(rig.group);
            const bedZ = rState.block === 'B' ? -8.3 : -7.1;
            rig.group.position.set(rv.centerX - 1.07, rv.baseY + 0.68, bedZ + 0.85);
            rig.group.rotation.set(-Math.PI / 2, 0, 0);
  }

  private placeGardenBenchTenant(state: GameState, rState: GameState['rooms'][number], idx: number, rv: RoomVisuals): void {
    const rig = rv.tenantRig;
    if (!rig) return;
            // Dynamic garden bench hangout — ALWAYS walks out from their own room first (never teleports straight into the yard!)
            if (rig.group.parent !== this.scene) this.scene.add(rig.group);
            if (!rv.tenantRoam) {
              const benchSpots = getYardBenchSeats(Boolean(state.upgrades.kolam_mewah));
              const occupiedSeats = this.collectOccupiedBenchSeats(idx, true);
              const freeSeat = findFreeBenchSeat(benchSpots, occupiedSeats);
              const sitOnBench = Boolean(freeSeat);
              const seat: [number, number, number] = freeSeat ?? [3.15, 1.85, Math.PI / 2];
              rig.setSitting(false);
              rig.setWalking(true);
              rig.group.position.set(rv.centerX, rv.baseY + 0.14, -5.1);
              rig.group.rotation.set(0, 0, 0);
              rv.door.targetAngle = Math.PI * 0.56;
              rv.tenantRoam = {
                mode: 'returning_yard',
                waypoints: this.buildExitRoomWaypoints(rv, seat),
                wpIdx: 0,
                timer: 35 + ((idx * 4.3) % 20),
                faceYaw: seat[2],
                doorAutoClose: true,
                benchSeat: sitOnBench ? seat : undefined,
                sitAtHangout: sitOnBench,
              };
            }
  }

  private placeShoppingKiosTenant(state: GameState, rState: GameState['rooms'][number], idx: number, rv: RoomVisuals): void {
    const rig = rv.tenantRig;
    if (!rig) return;
            // Spaced queue in front of the sideways Blok B Warung — walks out from room first!
            if (rig.group.parent !== this.scene) this.scene.add(rig.group);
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
              rig.setSitting(false);
              rig.setWalking(true);
              rig.group.position.set(rv.centerX, rv.baseY + 0.14, -5.1);
              rig.group.rotation.set(0, 0, 0);
              rv.door.targetAngle = Math.PI * 0.56;
              rv.tenantRoam = {
                mode: 'returning_yard',
                waypoints: this.buildExitRoomWaypoints(rv, spot),
                wpIdx: 0,
                timer: 30 + ((idx * 3.5) % 16),
                faceYaw: spot[2],
                doorAutoClose: true,
              };
            }
  }

  private placeYardTenant(state: GameState, rState: GameState['rooms'][number], idx: number, rv: RoomVisuals, chillingOnBed: boolean): void {
    const rig = rv.tenantRig;
    if (!rig) return;
            // Dynamic living yard hangout — ALWAYS walks out of their room first (opening door & descending stairs if Floor 2!)
            if (rig.group.parent !== this.scene) this.scene.add(rig.group);
            if (!rv.tenantRoam) {
              // Fixed, obstacle-free hangout spots (own veranda, dispenser, gazebo, or spaced yard spots)
              const chatSpots: [number, number, number][] = [];
              if (rv.floor === 1) {
                chatSpots.push([rv.centerX + 0.65, -1.85, 0]);
              }
              if (state.upgrades.dispenser_bersama) {
                chatSpots.push([4.85, -2.55, Math.PI * 0.5]);
              }
              if (state.upgrades.lahan_baru) {
                chatSpots.push(
                  [-2.35, 3.85, Math.PI * 0.28],
                  [12.4, 4.45, Math.PI * 0.72],
                  [15.6, 4.1, -Math.PI * 0.75],
                  [2.4, 0.3, Math.PI * 0.35],
                  [13.6, 2.25, Math.PI * 0.45]
                );
              } else {
                chatSpots.push(
                  [-2.35, 3.85, Math.PI * 0.28],
                  [2.8, 3.85, -Math.PI * 0.65],
                  [2.4, 0.3, Math.PI * 0.35],
                  [-1.85, 0.45, Math.PI * 0.25],
                  [1.6, 4.55, Math.PI]
                );
              }
              const spot = chatSpots[idx % chatSpots.length];
              rig.setSitting(false);
              rig.setWalking(true);
              rig.group.position.set(rv.centerX, rv.baseY + 0.14, -5.1);
              rig.group.rotation.set(0, 0, 0);
              rv.door.targetAngle = Math.PI * 0.56;
              rv.tenantRoam = {
                mode: 'returning_yard',
                waypoints: this.buildExitRoomWaypoints(rv, spot),
                wpIdx: 0,
                timer: 30 + ((idx * 3.7) % 18),
                faceYaw: spot[2],
                doorAutoClose: true,
              };
            }
  }

  private syncVisitorsAndTrash(state: GameState) {
    const self = this;
    syncVisitorsAndTrashVisuals(
      {
        scene: this.scene,
        rooms: this.rooms,
        tenantIds: this.tenantIds,
        wifiLedMat: this.wifiLedMat,
        wifiAlertSprite: this.wifiAlertSprite,
        trashMeshes: this.trashMeshes,
        interactables: this.interactables,
        get isRaining() { return self.isRaining; },
        get prospectiveId() { return self.prospectiveId; },
        set prospectiveId(v) { self.prospectiveId = v; },
        get prospectiveRig() { return self.prospectiveRig; },
        set prospectiveRig(v) { self.prospectiveRig = v; },
        get prospectiveBadge() { return self.prospectiveBadge; },
        set prospectiveBadge(v) { self.prospectiveBadge = v; },
        get prospectiveEntryDir() { return self.prospectiveEntryDir; },
        set prospectiveEntryDir(v) { self.prospectiveEntryDir = v; },
        get prospectivePhase() { return self.prospectivePhase; },
        set prospectivePhase(v) { self.prospectivePhase = v; },
        get departingProspective() { return self.departingProspective; },
        set departingProspective(v) { self.departingProspective = v; },
        get nightGuestRig() { return self.nightGuestRig; },
        set nightGuestRig(v) { self.nightGuestRig = v; },
        get nightGuestArrival() { return self.nightGuestArrival; },
        set nightGuestArrival(v) { self.nightGuestArrival = v ?? null; },
        get nightGuestSpawning() { return self.nightGuestSpawning; },
        set nightGuestSpawning(v) { self.nightGuestSpawning = v; },
        get nightGuestReqId() { return self.nightGuestReqId; },
        set nightGuestReqId(v) { self.nightGuestReqId = v; },
        get departingNightGuest() { return self.departingNightGuest; },
        set departingNightGuest(v) { self.departingNightGuest = v; },
        mat: (c, r, m) => this.mat(c, r, m),
        removeInteractable: (obj) => this.removeInteractable(obj),
        isFemaleName: (n, h) => this.isFemaleName(n, Boolean(h)),
        logAssetError: (ctx, err) => logAssetError(ctx, err),
      },
      state
    );
  }

  private syncOjolActor(state: GameState) {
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
          const scooter = buildOjolScooterMesh((c, r) => this.mat(c, r));
          const startX = -22.5;
          const rideZ = 8.45; // Real asphalt road lane (sidewalk ends at z=7.72)!
          const faceYaw = Math.PI / 2;
          scooter.group.position.set(startX, 0.02, rideZ);
          scooter.group.rotation.y = faceYaw;
          // Bayangan kontak lembut di bawah motor ojol (ikut bergerak bersama motornya).
          addPropContactShadow(scooter.group, 0, 0, 1.0);
          this.scene.add(scooter.group);

          // Driver sits on the scooter while riding in (package is still inside the rear bag!)
          oj.group.position.set(startX - 0.12, OJOL_RIDER_SEAT_Y, rideZ);
          oj.group.rotation.y = faceYaw;
          oj.setWalking(false);
          oj.setSitting(true);
          oj.setRiding?.(true);
          oj.setCarrying(false);

          // Realistic kraft cardboard parcel / food box (hidden until driver opens the rear bag after parking!)
          const pkgBox = createDetailedParcelMesh((c, r) => this.mat(c, r), 0.34, 0.24, 0.28);
          pkgBox.position.set(0.0, 1.12, 0.34);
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
      this.ojolRig.setRiding?.(false);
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

  private isUnderRoof(x: number, y: number, z: number, state: GameState): boolean {
    return isUnderRoofInBounds(x, y, z, {
      blockBActive: Boolean(state.upgrades.lahan_baru),
      sideBusiness: state.sideBusiness,
      laundryLuxury: Boolean(state.upgrades.laundry_mewah),
    });
  }

  private createKresekBag(): THREE.Group {
    const kg = createDetailedKresekMesh((c, r) => this.mat(c, r));
    kg.position.set(0.24, 0.54, 0.14);
    kg.visible = false;
    return kg;
  }

  private pushKolamSafeWaypoints(
    wps: { x: number; y: number; z: number }[],
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number
  ) {
    appendKolamSafeWaypoints(wps, fromX, fromZ, toX, toZ, this.kolamMewahGroup.visible);
  }

  private buildExitRoomWaypoints(rv: RoomVisuals, spot: [number, number, number]): { x: number; y: number; z: number }[] {
    return buildExitRoomWaypointsInRoom(spot, {
      floor: rv.floor,
      block: rv.block,
      centerX: rv.centerX,
      floor2Y: FLOOR2_Y,
      elevatorVisible: this.elevatorGroup.visible,
      koiPondVisible: this.kolamMewahGroup.visible,
      tamanPondVisible: this.tamanMewahGroup.visible,
    });
  }

  private makeGateSignTexture(name: string): THREE.CanvasTexture {
    return makeGateSignTextureImpl(name);
  }

  private makeResidenceSignTexture(name: string): THREE.CanvasTexture {
    return makeResidenceSignTextureImpl(name);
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

  private rebuildSideBusinessVisual(type: string, laundryLuxury = false, kosName = 'Kos Berkah', cacheKey?: string) {
    this.currentSideBusiness = cacheKey ?? (type === 'laundry' && laundryLuxury ? 'laundry_lux' : type);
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
      this.buildEmptySideBusinessPlot(g);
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
      if (isLuxLaundry) {
        buildDedicatedLaundryBuilding(this.getSideBusinessHost(), g, kosName, isLuxLaundry);
      } else {
        this.buildSideBusinessShell(type, g, isLaundry, isLuxLaundry, accent);
        this.buildSideBusinessProps(type, g, isLuxLaundry);
        this.buildSideBusinessSign(type, g, accent, title, isLaundry, isLuxLaundry);
      }
      if (type !== 'laundry') {
        tagInteractable(g, {
          id: 'side_business',
          kind: 'side_business',
          label: `Kelola ${title}`,
        });
      }
    }
    if (type === 'laundry' && laundryLuxury) {
      // Gedung Laundry premium di lot sendiri: floor 9.8 x 7.4 di pusat grup.
      addContactShadowDecal(g, { centerX: 0, centerZ: 0, halfWidth: 4.9, halfDepth: 3.7 });
    } else if (type === 'laundry') {
      // Kios laundry standar: floor 5.15 x 3.55, z bergeser 0.4.
      addContactShadowDecal(g, { centerX: 0, centerZ: 0.4, halfWidth: 2.58, halfDepth: 1.78 });
    } else if (type !== 'none') {
      // Kios / warung: floor 3.85 x 2.6 di pusat grup.
      addContactShadowDecal(g, { centerX: 0, centerZ: 0, halfWidth: 1.93, halfDepth: 1.3 });
    }
    this.sideBusinessGroup.add(g);
    if (type === 'warung') {
      this.sideBusinessGroup.add(this.warungCustomersGroup);
    }
    if (type !== 'laundry') {
      this.interactables.push(g);
    }
  }

  private buildEmptySideBusinessPlot(g: THREE.Group) {
      // Lahan kosong polos: pembukaan laundry dipindah ke HP → Toko Online → Renovasi,
      // jadi tidak ada papan "KLIK BUKA USAHA" yang berdiri di lahan kosong lagi.
      // Sengaja kosong total — tidak ada slab/pondasi putih yang tertinggal.
  }

  private getSideBusinessHost(): SideBusinessHost {
    const self = this;
    return {
      interactables: this.interactables,
      sideBusinessGroup: this.sideBusinessGroup,
      laundryCustomersGroup: this.laundryCustomersGroup,
      laundryMachines: this.laundryMachines,
      get laundryRoofGroup() { return self.laundryRoofGroup; },
      set laundryRoofGroup(v) { self.laundryRoofGroup = v; },
      get laundryBackWall() { return self.laundryBackWall; },
      set laundryBackWall(v) { self.laundryBackWall = v; },
      get laundryRightWall() { return self.laundryRightWall; },
      set laundryRightWall(v) { self.laundryRightWall = v; },
      get laundryLeftWallGroup() { return self.laundryLeftWallGroup; },
      set laundryLeftWallGroup(v) { self.laundryLeftWallGroup = v; },
      get laundryDoorPivot() { return self.laundryDoorPivot; },
      set laundryDoorPivot(v) { self.laundryDoorPivot = v; },
      mat: (color, roughness, map) => this.mat(color, roughness, map),
      addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
        this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
    };
  }

  private buildSideBusinessShell(type: string, g: THREE.Group, isLaundry: boolean, isLuxLaundry: boolean, accent: number) {
    buildSideBusinessShellGroup(this.getSideBusinessHost(), type, g, isLaundry, isLuxLaundry, accent);
  }

  private buildSideBusinessProps(type: string, g: THREE.Group, isLuxLaundry: boolean) {
    buildSideBusinessPropsGroup(this.getSideBusinessHost(), type, g, isLuxLaundry);
  }

  private buildSideBusinessSign(type: string, g: THREE.Group, accent: number, title: string, isLaundry: boolean, isLuxLaundry: boolean) {
    buildSideBusinessSignGroup(this.getSideBusinessHost(), type, g, accent, title, isLaundry, isLuxLaundry);
  }

  public setElevatorTargetFloor(floor: 1 | 2) {
    this.elevatorTargetY = floor === 2 ? 3.18 : 0;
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

    // Floor 2 connecting landing bridge from Blok A balcony to Elevator door (shown only before Blok B Lt.2 skybridge replaces it!)
    this.addBox(2.55, 0.2, 2.0, -0.05, floor2Y + 0.08, 1.9, frameMat, this.liftFloor2LandingGroup);
    this.addBox(2.55, 0.07, 0.07, -0.05, floor2Y + 1.0, 2.83, frameMat, this.liftFloor2LandingGroup);
    this.addBox(2.48, 0.84, 0.04, -0.05, floor2Y + 0.54, 2.83, glassMat, this.liftFloor2LandingGroup, false, false);
    this.addBox(0.07, 0.07, 2.0, 1.18, floor2Y + 1.0, 1.9, frameMat, this.liftFloor2LandingGroup);
    this.addBox(0.04, 0.84, 1.92, 1.18, floor2Y + 0.54, 1.9, glassMat, this.liftFloor2LandingGroup, false, false);
    g.add(this.liftFloor2LandingGroup);

    this.scene.add(g);
    this.colliders.push({
      minX: 6.22,
      maxX: 8.28,
      minZ: -4.96,
      maxZ: -3.14,
      floor: 1,
      requireBlockB: true,
      requireLift: true,
    });
  }

  private syncYardDecor3D(_state: GameState) {
    if (this.motorCanopyGroup) {
      this.motorCanopyGroup.visible = false;
    }
    if (this.gazeboTamanGroup) {
      this.gazeboTamanGroup.visible = false;
    }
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
    if (!rv) {
      this.dramaBadgeSprite.visible = false;
      return;
    }
    const rig = rv.tenantRig;
    if (rig && !rig.group.visible) {
      this.dramaBadgeSprite.visible = false;
      return;
    }
    const pos = rig?.group.position;
    if (pos && rig?.group.parent === this.scene) {
      this.dramaBadgeBaseY = pos.y + 2.45;
      this.dramaBadgeSprite.position.set(pos.x, this.dramaBadgeBaseY, pos.z);
    } else {
      this.dramaBadgeBaseY = rv.baseY + 2.75;
      this.dramaBadgeSprite.position.set(rv.centerX, this.dramaBadgeBaseY, -3.2);
    }
    this.dramaBadgeSprite.visible = true;
  }

  /** Per-frame badge follow: tracks the drama tenant while walking and hides itself when the tenant is away or drama ends. */
  private updateDramaBadge(state: GameState, elapsed: number): void {
    const sprite = this.dramaBadgeSprite;
    if (!sprite) return;
    const drama = state.activeDrama && !state.activeDrama.resolved ? state.activeDrama : null;
    const rv = drama ? this.rooms[drama.roomIndex] : undefined;
    if (!drama || !rv) {
      sprite.visible = false;
      return;
    }
    const rig = rv.tenantRig;
    if (rig && !rig.group.visible) {
      sprite.visible = false;
      return;
    }
    sprite.visible = true;
    const bob = Math.sin(elapsed * 4.2) * 0.08;
    if (rig && rig.group.parent === this.scene) {
      sprite.position.set(rig.group.position.x, rig.group.position.y + 2.45 + bob, rig.group.position.z);
    } else {
      sprite.position.set(rv.centerX, rv.baseY + 2.75 + bob, -3.2);
    }
  }

  private syncWarungTendaVisual(_state: GameState) {
    const self = this;
    syncWarungTendaVisuals({
      scene: this.scene,
      warungTendaGroup: this.warungTendaGroup,
      colliders: this.colliders,
      interactables: this.interactables,
      isAndroidGpu: this.isAndroidGpu,
      get warungTendaBuilt() { return self.warungTendaBuilt; },
      set warungTendaBuilt(v) { self.warungTendaBuilt = v; },
      get buDewiRig() { return self.buDewiRig; },
      set buDewiRig(v) { self.buDewiRig = v; },
      removeInteractable: (obj) => this.removeInteractable(obj),
      logAssetError: (ctx, err) => logAssetError(ctx, err),
    });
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
    // Resolve the named warung objects once and reuse them on every sync
    // (re-checking parentage guards against the group ever being rebuilt).
    if (!this.warungBuDewi || this.warungBuDewi.parent === null) {
      this.warungBuDewi = this.warungTendaGroup.getObjectByName('bu_dewi_npc') ?? null;
    }
    if (!this.warungEmbers || this.warungEmbers.parent === null) {
      this.warungEmbers = this.warungTendaGroup.getObjectByName('warung_embers') ?? null;
    }
    if (!this.warungClosedBadge || this.warungClosedBadge.parent === null) {
      this.warungClosedBadge = this.warungTendaGroup.getObjectByName('warung_closed_badge') ?? null;
    }
    if (this.warungBuDewi) this.warungBuDewi.visible = isOpen;
    if (this.warungEmbers) this.warungEmbers.visible = isOpen;
    if (this.warungClosedBadge) this.warungClosedBadge.visible = !isOpen;
    const tag = this.warungTendaGroup.userData.interactable as { label?: string } | undefined;
    if (tag) {
      tag.label = isOpen
        ? 'Warung Pecel Bu Dewi (Buka · Beli Makan / Titipan)'
        : 'Warung Pecel Bu Dewi (TUTUP · Buka 17:00–03:00)';
    }
  }

  private createLaundryBasketMesh(clean: boolean, clothesCount = 2): THREE.Group {
    return buildLaundryBasketMesh(
      {
        mat: (color, roughness, map) => this.mat(color, roughness, map),
        addBox: (w, h, d, x, y, z, material, p, cast, receive) =>
          this.addBox(w, h, d, x, y, z, material, p, cast, receive),
      },
      clean,
      clothesCount
    );
  }

  private setSpriteBadge(sprite: THREE.Sprite, text: string, bg: string) {
    const fresh = makeBadgeSprite(text, bg);
    const oldMat = sprite.material as THREE.SpriteMaterial;
    oldMat.map?.dispose();
    oldMat.dispose();
    sprite.material = fresh.material;
  }

  private syncLaundryVisuals(state: GameState) {
    this.syncPlayerCarryProps(state);
    const held = state.laundry?.held ?? null;
    if (state.sideBusiness !== 'laundry' || !state.laundry) return;
    const laundry = state.laundry;

    this.syncLaundryMachinesVisual(state, laundry, held);

    this.syncLaundryCustomersVisual(state, laundry, held);
  }

  private syncPlayerCarryProps(state: GameState) {
    const held = state.laundry?.held ?? null;
    const carryingPkg = Boolean(state.ojolOrder?.active && state.ojolOrder.pickedUp && !state.ojolOrder.placedAtDoor);
    const carryingKresek = Boolean(state.buDewiOrder && state.buDewiOrder.pickedUp && !state.buDewiOrder.placedAtDoor);
    const carryingPlant = Boolean(this.playerCarriedPlantKind);
    this.playerCarryingProp = Boolean(held) || carryingPkg || carryingKresek || carryingPlant;
    const self = this;
    syncPlayerCarryPropsVisuals(
      {
        get scene() { return self.scene; },
        get playerRoot() { return self.playerRoot; },
        get playerRig() { return self.playerRig; },
        get rooms() { return self.rooms; },
        carryingPlant,
        get playerLaundryBasket() { return self.playerLaundryBasket; },
        set playerLaundryBasket(v) { self.playerLaundryBasket = v; },
        get playerBasketDirtyGroup() { return self.playerBasketDirtyGroup; },
        set playerBasketDirtyGroup(v) { self.playerBasketDirtyGroup = v; },
        get playerBasketCleanGroup() { return self.playerBasketCleanGroup; },
        set playerBasketCleanGroup(v) { self.playerBasketCleanGroup = v; },
        get playerCarryPkgGroup() { return self.playerCarryPkgGroup; },
        set playerCarryPkgGroup(v) { self.playerCarryPkgGroup = v; },
        get playerCarryKresekGroup() { return self.playerCarryKresekGroup; },
        set playerCarryKresekGroup(v) { self.playerCarryKresekGroup = v; },
        get doorDroppedKresekGroup() { return self.doorDroppedKresekGroup; },
        set doorDroppedKresekGroup(v) { self.doorDroppedKresekGroup = v; },
        get doorDroppedPkgGroup() { return self.doorDroppedPkgGroup; },
        set doorDroppedPkgGroup(v) { self.doorDroppedPkgGroup = v; },
        mat: (color, roughness, map) => self.mat(color, roughness, map),
        createLaundryBasketMesh: (clean, count) => self.createLaundryBasketMesh(clean, count),
      },
      state
    );
  }

  private syncLaundryMachinesVisual(state: GameState, laundry: NonNullable<GameState['laundry']>, held: NonNullable<GameState['laundry']>['held']) {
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
  }

  private syncLaundryCustomersVisual(state: GameState, laundry: NonNullable<GameState['laundry']>, held: NonNullable<GameState['laundry']>['held']) {
    const self = this;
    syncLaundryCustomersVisuals(
      {
        laundryCustomersGroup: this.laundryCustomersGroup,
        laundryCustomerVisuals: this.laundryCustomerVisuals,
        departingLaundryCustomers: this.departingLaundryCustomers,
        interactables: this.interactables,
        get isRaining() { return self.isRaining; },
        removeInteractable: (obj) => this.removeInteractable(obj),
        createLaundryBasketMesh: (clean, cnt) => this.createLaundryBasketMesh(clean, cnt),
        setSpriteBadge: (sp, text, bg) => this.setSpriteBadge(sp, text, bg),
      },
      state,
      laundry,
      held
    );
  }

  private createUmbrella(canopyHex: number): THREE.Group {
    return createDetailedUmbrellaMesh(canopyHex, (color, roughness) => this.mat(color, roughness));
  }

  private buildRainSystem() {
    this.rain.build(this.scene, this.isMobileGpu ? 650 : 1150);
  }

  private getVehicleFactoryHost(): VehicleFactoryHost {
    return {
      isMobileGpu: this.isMobileGpu,
      mat: (color, roughness, map) => this.mat(color, roughness, map),
      addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
        this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
    };
  }

  private buildRealisticCar(bodyColor: number, isMpv: boolean): { group: THREE.Group; wheels: THREE.Object3D[] } {
    return buildRealisticCarMesh(this.getVehicleFactoryHost(), bodyColor, isMpv);
  }

  private buildRealisticMotorbike(bodyColor: number, helmetColor: number): { group: THREE.Group; wheels: THREE.Object3D[] } {
    return buildRealisticMotorbikeMesh(this.getVehicleFactoryHost(), bodyColor, helmetColor);
  }

  private loadRealisticProps() {
    const self = this;
    loadRealisticPropsWorld({
      scene: this.scene,
      isMobileGpu: this.isMobileGpu,
      acModelGroups: this.acModelGroups,
      basinModelGroups: this.basinModelGroups,
      bedModelGroups: this.bedModelGroups,
      chairModelGroups: this.chairModelGroups,
      fanModelGroups: this.fanModelGroups,
      lightSwitchMounts: this.lightSwitchMounts,
      treeModelMounts: this.treeModelMounts,
      snowGroup: this.snowGroup,
      snowCoverGroup: this.snowCoverGroup,
      get snowGeo() { return self.snowGeo; },
      set snowGeo(v) { self.snowGeo = v; },
      get snowSpeeds() { return self.snowSpeeds; },
      set snowSpeeds(v) { self.snowSpeeds = v; },
      roadTileMat: this.roadTileMat,
      get bonsaiTemplate() { return self.bonsaiTemplate; },
      set bonsaiTemplate(v) { self.bonsaiTemplate = v; },
      get mapleTemplate() { return self.mapleTemplate; },
      set mapleTemplate(v) { self.mapleTemplate = v; },
      refreshCustomPlantModels: () => this.refreshCustomPlantModels(),
    });
  }

  private buildStreetLife() {
    buildStreetLifeWorld({
      scene: this.scene,
      interactables: this.interactables,
      isMobileGpu: this.isMobileGpu,
      isRaining: this.isRaining,
      streetWalkerPool: this.streetWalkerPool,
      streetWalkers: this.streetWalkers,
      trafficVehicles: this.trafficVehicles,
      applyWalkerTint: (root, tintHex) => this.applyWalkerTint(root, tintHex),
      createKresekBag: () => this.createKresekBag(),
      buildRealisticCar: (bodyColor, isMpv) => this.buildRealisticCar(bodyColor, isMpv),
      buildRealisticMotorbike: (bodyColor, helmetColor) => this.buildRealisticMotorbike(bodyColor, helmetColor),
    });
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
    // Ojol courier scooter (parked/riding/departing): yaw-aware AABB so the whole bike
    // is solid, not just the center circle — previously the ends could be walked through.
    const pushScooter = (grp: THREE.Group) => {
      const yaw = grp.rotation.y;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const ex = Math.abs(fx) * 0.95 + Math.abs(fz) * 0.3;
      const ez = Math.abs(fz) * 0.95 + Math.abs(fx) * 0.3;
      const p = grp.position;
      allocBox(p.x - ex, p.x + ex, p.z - ez, p.z + ez, 1);
    };
    if (this.ojolScooter?.group.visible) pushScooter(this.ojolScooter.group);
    // Active trash piles are solid little heaps you bump into, not walk through.
    for (const grp of this.trashMeshes.values()) {
      if (!grp.visible) continue;
      const p = grp.position;
      allocBox(p.x - 0.4, p.x + 0.4, p.z - 0.4, p.z + 0.4, 1);
    }
    if (this.departingOjol?.scooter?.group.visible) pushScooter(this.departingOjol.scooter.group);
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
    // Full cast pass-through guard: every other rigged character/group that can stand
    // or walk in the world also blocks the player.
    if (this.laundryStaffRig) pushChar(this.laundryStaffRig.group.position, this.laundryStaffRig.group.visible);
    if (this.pakRtRig) pushChar(this.pakRtRig.group.position, this.pakRtRig.group.visible);
    if (this.nightGuestRig) pushChar(this.nightGuestRig.group.position, this.nightGuestRig.group.visible);
    if (this.movingInTenant) pushChar(this.movingInTenant.rig.group.position, true);
    if (this.ojolRig) pushChar(this.ojolRig.group.position, this.ojolRig.group.visible);
    if (this.departingOjol) pushChar(this.departingOjol.rig.group.position, this.departingOjol.rig.group.visible);
    if (this.rivalSomadRig) pushChar(this.rivalSomadRig.group.position, this.rivalSomadRig.group.visible);
    if (this.buDewiRig) pushChar(this.buDewiRig.group.position, this.buDewiRig.group.visible);
    if (this.departingProspective) pushChar(this.departingProspective.rig.group.position, this.departingProspective.rig.group.visible);
    if (this.departingNightGuest) pushChar(this.departingNightGuest.rig.group.position, this.departingNightGuest.rig.group.visible);
    if (this.petCatGroup) pushChar(this.petCatGroup.position, this.petCatGroup.visible);
    if (this.petDogGroup) pushChar(this.petDogGroup.position, this.petDogGroup.visible);
    const pushObjChar = (obj: THREE.Object3D | null | undefined) => {
      if (!obj || !this.isInVisibleScene(obj)) return;
      pushChar(this.getActorWorldPos(obj), true);
    };
    for (const vis of this.laundryCustomerVisuals.values()) {
      pushObjChar(vis.root);
    }
    for (const vis of this.warungCustomerVisuals.values()) {
      pushObjChar(vis.rig?.group ?? vis.root);
    }
    for (const dep of this.departingWarungCustomers) pushObjChar(dep.root);
    for (const dep of this.departingLaundryCustomers) pushObjChar(dep.root);
    return out;
  }

  /** Live AABB colliders for moving traffic vehicles so Juragan can NEVER walk through cars or motorbikes! */
  public getTrafficColliders(): AABB[] {
    let count = 0;
    for (let i = 0; i < this.trafficVehicles.length; i++) {
      const v = this.trafficVehicles[i];
      if (!v.group.visible) continue;
      let slot = this.trafficCollidersPool[count];
      if (!slot) {
        slot = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, floor: 1 };
        this.trafficCollidersPool[count] = slot;
      }
      slot.minX = v.group.position.x - v.halfLen;
      slot.maxX = v.group.position.x + v.halfLen;
      slot.minZ = v.laneZ - v.halfWidth;
      slot.maxZ = v.laneZ + v.halfWidth;
      slot.floor = 1;
      this.trafficCollidersOut[count] = slot;
      count++;
    }
    this.trafficCollidersOut.length = count;
    return this.trafficCollidersOut;
  }

  /** Live AABB colliders for tenants (inside OR outside in the yard/veranda), prospective tenant, Kang Ujang, & street NPCs so Juragan cannot walk through them! */
  /** Live AABB colliders for tenants (inside OR outside in the yard/veranda), prospective tenant, Kang Ujang, & street NPCs so Juragan cannot walk through them! */
  public getCharacterColliders(): AABB[] {
    const out: AABB[] = [];
    for (const rv of this.rooms) {
      if (rv.tenantRig && rv.tenantRig.group.visible) out.push(characterColliderAabb(rv.tenantRig.group.position));
    }
    if (this.prospectiveRig && this.prospectiveRig.group.visible) {
      out.push(characterColliderAabb(this.prospectiveRig.group.position));
    }
    if (this.staffRig && this.staffRig.group.visible) {
      out.push(characterColliderAabb(this.staffRig.group.position));
    }
    for (const w of this.streetWalkers) {
      if (w.rig.group.visible) out.push(characterColliderAabb(w.rig.group.position));
    }
    return out;
  }

  private makeOmelanSprite(text: string): THREE.Sprite {
    return makeOmelanSpriteImpl(text);
  }

  /** Returns the actual vehicle type ('motor' | 'car') nearest to the player when crossing the road. */
  public getNearestRoadVehicleKind(x: number, z: number): 'motor' | 'car' | null {
    return getNearestRoadVehicleKind(this.trafficVehicles, x, z);
  }

  /** Detects the closest moving 3D vehicle passing near Juragan for real synchronized motor/car engine sounds. */
  public getPassingVehicleSound(px: number, pz: number): { kind: 'motor' | 'car'; proximity: number } | null {
    return getPassingVehicleSound(this.trafficVehicles, px, pz);
  }

  /** Returns true if a passing vehicle is too close to safely cross the road at (x, z). */
  public isVehicleNearRoadCrossing(x: number, z: number): boolean {
    return isVehicleNearRoadCrossing(this.trafficVehicles, x, z);
  }

  private removeInteractable(obj: THREE.Object3D) {
    const idx = this.interactables.indexOf(obj);
    if (idx !== -1) this.interactables.splice(idx, 1);
  }

  private isInVisibleScene(obj: THREE.Object3D): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) return false;
      if (cur === this.scene) return true;
      cur = cur.parent;
    }
    return false;
  }

  private getActorWorldPos(obj: THREE.Object3D): THREE.Vector3 {
    if (obj.parent === this.scene) return obj.position;
    return obj.getWorldPosition(this._actorWorldPos);
  }

  private pushActorPooled(obj: THREE.Object3D | undefined, checkVisible = true): void {
    if (!obj) return;
    if (checkVisible && !this.isInVisibleScene(obj)) return;
    if (!checkVisible && !obj.parent) return;
    const p = this.getActorWorldPos(obj);
    const idx = this.actorCount++;
    let slot = this.actorPool[idx];
    if (!slot) {
      slot = { obj, x: p.x, y: p.y, z: p.z };
      this.actorPool[idx] = slot;
    } else {
      slot.obj = obj;
      slot.x = p.x;
      slot.y = p.y;
      slot.z = p.z;
    }
    this.actorPositions[idx] = slot;
  }

  private refreshActorPositions() {
    this.actorCount = 0;
    this.pushActorPooled(this.playerRoot, false);
    for (let i = 0; i < this.rooms.length; i++) {
      const rig = this.rooms[i].tenantRig;
      if (rig) this.pushActorPooled(rig.group);
    }
    if (this.staffRig) this.pushActorPooled(this.staffRig.group);
    if (this.laundryStaffRig) this.pushActorPooled(this.laundryStaffRig.group);
    if (this.prospectiveRig) this.pushActorPooled(this.prospectiveRig.group);
    if (this.movingInTenant) this.pushActorPooled(this.movingInTenant.rig.group, false);
    if (this.pakRtRig) this.pushActorPooled(this.pakRtRig.group);
    for (const vis of this.laundryCustomerVisuals.values()) {
      this.pushActorPooled(vis.root, true);
    }
    if (this.nightGuestRig) this.pushActorPooled(this.nightGuestRig.group);
    for (let i = 0; i < this.streetWalkers.length; i++) {
      this.pushActorPooled(this.streetWalkers[i].rig.group);
    }
    // Remaining cast (ojol + scooter, Somad, Bu Dewi, departings, customers, pets) is
    // solid to the player too — previously missing, Juragan walked straight through them.
    this.pushActorPooled(this.ojolRig?.group);
    this.pushActorPooled(this.departingOjol?.rig.group);
    this.pushActorPooled(this.ojolScooter?.group);
    this.pushActorPooled(this.rivalSomadRig?.group);
    this.pushActorPooled(this.buDewiRig?.group);
    this.pushActorPooled(this.departingProspective?.rig.group);
    this.pushActorPooled(this.departingNightGuest?.rig.group);
    this.pushActorPooled(this.petCatGroup ?? undefined);
    this.pushActorPooled(this.petDogGroup ?? undefined);
    for (const vis of this.warungCustomerVisuals.values()) this.pushActorPooled(vis.rig?.group ?? vis.root);
    for (let i = 0; i < this.departingWarungCustomers.length; i++) this.pushActorPooled(this.departingWarungCustomers[i].root);
    for (let i = 0; i < this.departingLaundryCustomers.length; i++) this.pushActorPooled(this.departingLaundryCustomers[i].root);
    // Jaring pengaman otomatis: karakter NPC baru yang terdaftar di interactables juga selalu solid bagi pemain.
    for (let i = 0; i < this.interactables.length; i++) {
      const obj = this.interactables[i];
      if (!this.isInVisibleScene(obj)) continue;
      const meta = obj.userData?.interactable as { kind?: string } | undefined;
      const kind = meta?.kind;
      if (
        kind === 'tenant' ||
        kind === 'prospective' ||
        kind === 'street_npc' ||
        kind === 'pak_rt' ||
        kind === 'bu_dewi' ||
        kind === 'ojol' ||
        kind === 'staff' ||
        kind === 'laundry_staff' ||
        kind === 'rival' ||
        kind === 'night_guest' ||
        kind === 'laundry_customer' ||
        kind === 'warung_customer' ||
        kind === 'pet'
      ) {
        let already = false;
        for (let k = 1; k < this.actorCount; k++) {
          if (this.actorPositions[k].obj === obj) {
            already = true;
            break;
          }
        }
        if (!already) {
          this.pushActorPooled(obj, false);
        }
      }
    }
    this.actorPositions.length = this.actorCount;
  }

  private resolveNpcColliderPushout(pos: THREE.Vector3, state: GameState, skipBench = false) {
    resolveNpcColliderPushoutImpl(pos, this.colliders, state, skipBench);
  }

  private resolvePlayerActorCollisions(playerPos: THREE.Vector3, state: GameState) {
    const prevZ = playerPos.z;
    resolvePlayerActorCollisionsImpl(playerPos, this.actorPositions, this.playerRoot);
    const clamped = clampPlayerPosition(
      playerPos.x,
      playerPos.z,
      prevZ,
      state.upgrades.lahan_baru,
      Boolean(state.upgrades.lahan_baru && state.sideBusiness === 'laundry' && state.upgrades.laundry_mewah)
    );
    if (clamped.x !== playerPos.x || clamped.z !== playerPos.z) {
      playerPos.x = clamped.x;
      playerPos.z = clamped.z;
      this.playerRoot.position.x = clamped.x;
      this.playerRoot.position.z = clamped.z;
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
    return steerAroundActorsImpl(selfObj, pos, goalDx, goalDz, {
      actorPositions: this.actorPositions,
      colliders: this.colliders,
      koiPondVisible: this.kolamMewahGroup.visible,
      npcAvoidTurn: this.npcAvoidTurn,
      state,
      skipBench,
      playerObj: this.playerRoot,
    });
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
    if (!this.playerRig?.isSitting) {
      this.resolvePlayerActorCollisions(playerPos, state);
    }
    this.updateElevator(dt, playerPos);
    this.updatePlayerHandProp(dt, elapsed, state);
    this.updateQuestMarker(dt, elapsed, state);
    const { inRoom, playerFloor, showRoofA, showRoofB } = this.updateRoomCutaway(dt, playerPos, cameraPos, isIsometric, state);
    this.updateKoiPond(elapsed, playerPos);
    this.updateFountain(elapsed, playerPos);
    this.updateGardenLife(elapsed, playerPos);
    this.sultanFx.update(elapsed, this.starterRibMat, this.starterWallMat);

    this.updateWallCutaway(cameraPos, playerPos, isIsometric, inRoom, playerFloor);
    this.updateOcclusion(cameraPos, playerPos, state, dt, elapsed, isIsometric, showRoofA, showRoofB);

    this.updateOutdoorSeparation(state);
    this.updatePakRtIntro(dt, elapsed, playerPos, state);
    this.updateBuDewiWalk(dt, state);
    this.updatePets(dt, elapsed, state);
    this.updateStaff(dt, elapsed, state, playerPos);
    this.updateProspectiveFlow(dt, state);
    this.updateOjol(dt);
    this.updateNightGuest(dt);
    this.updateLaundryMachines(dt, elapsed, state);
    this.updateWarungCustomers(dt, elapsed, state);
    this.updateTraffic(dt, playerPos);
    this.updateMobilePerf(dt, elapsed, playerPos);
    this.updateDramaBadge(state, elapsed);
    const raining = this.updateWeather(dt, elapsed, state, playerPos);
    this.updateStreetWalkers(dt, state, playerPos);
    this.updateWifiAlert(elapsed, state);
    this.updateRouterInstallFx(dt);
    this.clouds.drift(dt);
    if (this.animFrameParity === 0) {
      this.updateCloudMatrices();
    }

    this.updateDayNightLighting(state.timeOfDay, raining, state.weather ?? 'sunny');
    this.updateLightning(dt, state.timeOfDay, raining);
    this.updateShootingStar(dt, state.timeOfDay, state.weather ?? 'sunny');
    this.updateTerraceStringLights(elapsed, state.timeOfDay, state.weather ?? 'sunny');
    this.updateTerraceWindChime(
      dt,
      elapsed,
      state.timeOfDay,
      state.weather ?? 'sunny',
      Boolean(state.yardDecor?.lonceng_angin)
    );
    this.updateTerraceWallClock(state.timeOfDay, Boolean(state.yardDecor?.jam_dinding));
  }

  private updateWallCutaway(cameraPos: THREE.Vector3, playerPos: THREE.Vector3, isIsometric: boolean, inRoom: boolean, playerFloor: number) {
    // Smart 360° Line-of-Sight Wall Cutaway for Laundry (dedicated adjacent building after `laundry_mewah`, or classic front kiosk before)
    const isLuxLaundryNow = this.currentSideBusiness.startsWith('laundry_lux_');
    if (isLuxLaundryNow) {
      const lcx = LAUNDRY_LOT.centerX;
      const lcz = LAUNDRY_LOT.centerZ;
      const playerInLaundryBounds = isPointInsideLaundryInterior(playerPos.x, playerPos.z, true);
      if (this.laundryBackWall) {
        const blocksBack = segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, lcx - 5.0, lcx + 5.0, lcz - 3.9, lcz - 3.45);
        this.laundryBackWall.visible = !blocksBack;
      }
      if (this.laundryRightWall) {
        const blocksRight = segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, lcx + 4.65, lcx + 5.1, lcz - 3.9, lcz + 3.85);
        this.laundryRightWall.visible = !blocksRight;
      }
      if (this.laundryLeftWallGroup) {
        const blocksFront =
          playerInLaundryBounds ||
          segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, lcx - 5.0, lcx + 5.0, lcz + 3.4, lcz + 3.95);
        this.laundryLeftWallGroup.visible = !blocksFront;
      }
    } else {
      const playerInBasicLaundry = isPointInsideLaundryInterior(playerPos.x, playerPos.z, false);
      if (this.laundryBackWall) {
        const blocksBack = segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, 20.8, 21.3, -0.1, 5.2);
        this.laundryBackWall.visible = !blocksBack;
      }
      if (this.laundryRightWall) {
        const blocksRight = segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, 17.4, 21.3, 4.85, 5.25);
        this.laundryRightWall.visible = !blocksRight;
      }
      if (this.laundryLeftWallGroup) {
        const blocksLeft =
          playerInBasicLaundry ||
          segmentIntersectsBox2D(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, 17.4, 21.3, -0.15, 0.25);
        this.laundryLeftWallGroup.visible = !blocksLeft;
      }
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
      const isVipB = rv.block === 'B';
      const backMinZ = isVipB ? -12.75 : -8.55;
      const backMaxZ = isVipB ? -11.95 : -7.75;
      const sideMinZ = isVipB ? -12.6 : -8.4;
      const backCamThreshold = isVipB ? -12.1 : -7.9;
      const blocksFront = segmentIntersectsBox2D(
        cameraPos.x, cameraPos.z, playerPos.x, playerPos.z,
        rv.centerX - 2.0 - pad, rv.centerX + 2.0 + pad, -3.65, -2.85
      );
      const blocksBack = segmentIntersectsBox2D(
        cameraPos.x, cameraPos.z, playerPos.x, playerPos.z,
        rv.centerX - 2.05 - pad, rv.centerX + 2.05 + pad, backMinZ, backMaxZ
      );
      const blocksLeft = segmentIntersectsBox2D(
        cameraPos.x, cameraPos.z, playerPos.x, playerPos.z,
        rv.centerX - 2.35, rv.centerX - 1.65, sideMinZ - pad * 0.5, -2.9 + pad * 0.5
      );
      const blocksRight = segmentIntersectsBox2D(
        cameraPos.x, cameraPos.z, playerPos.x, playerPos.z,
        rv.centerX + 1.65, rv.centerX + 2.35, sideMinZ - pad * 0.5, -2.9 + pad * 0.5
      );

      if (isPlayerInThisRoom) {
        rv.frontWallGroup.visible = false;
        rv.backWallMesh.visible = !blocksBack && cameraPos.z > backCamThreshold;
        rv.leftWallMesh.visible = !blocksLeft;
        rv.rightWallMesh.visible = !blocksRight;
      } else {
        rv.frontWallGroup.visible = !blocksFront;
        rv.backWallMesh.visible = !blocksBack;
        rv.leftWallMesh.visible = !blocksLeft;
        rv.rightWallMesh.visible = !blocksRight;
      }
    }
  }

  private pushOutdoorRig(pos: THREE.Vector3, movable: boolean): void {
    const idx = this.outdoorRigCount++;
    let slot = this.outdoorRigPool[idx];
    if (!slot) {
      slot = { pos, movable };
      this.outdoorRigPool[idx] = slot;
    } else {
      slot.pos = pos;
      slot.movable = movable;
    }
  }

  private updateOutdoorSeparation(state: GameState) {
    // Live anti-stacking separation pass untuk semua NPC lantai 1 (penghuni, staf, tamu, ojol, warga trotoar, pelanggan).
    // Pemain TIDAK ikut di sini karena pemain tidak boleh mendorong/menggeser NPC.
    this.outdoorRigCount = 0;
    for (let idx = 0; idx < this.rooms.length; idx++) {
      const rv = this.rooms[idx];
      if (
        rv.tenantRig &&
        rv.tenantRig.group.visible &&
        rv.tenantRig.group.position.y < 0.15 &&
        rv.tenantRig.group.position.z > -2.6 &&
        !(rv.tenantRig.group.position.x < -5.85 && rv.tenantRig.group.position.z < 2.25)
      ) {
        const isSeated = Boolean(
          rv.tenantRig.isSitting ||
            (rv.tenantRoam?.sitAtHangout && rv.tenantRoam.benchSeat && rv.tenantRoam.mode === 'hangout')
        );
        this.pushOutdoorRig(rv.tenantRig.group.position, !isSeated);
      }
    }
    if (this.prospectiveRig && this.prospectiveRig.group.visible) {
      this.pushOutdoorRig(this.prospectiveRig.group.position, false);
    }
    if (this.staffRig && this.staffRig.group.visible && this.staffRig.group.position.y < 0.5) {
      this.pushOutdoorRig(this.staffRig.group.position, true);
    }
    if (this.laundryStaffRig && this.laundryStaffRig.group.visible) {
      this.pushOutdoorRig(this.laundryStaffRig.group.position, false);
    }
    if (this.pakRtRig && this.pakRtRig.group.visible) {
      this.pushOutdoorRig(this.pakRtRig.group.position, false);
    }
    if (this.nightGuestRig && this.nightGuestRig.group.visible && this.nightGuestRig.group.position.y < 0.5) {
      this.pushOutdoorRig(this.nightGuestRig.group.position, true);
    }
    if (this.movingInTenant && this.movingInTenant.rig.group.visible && this.movingInTenant.rig.group.position.y < 0.5) {
      this.pushOutdoorRig(this.movingInTenant.rig.group.position, true);
    }
    if (this.departingProspective && this.departingProspective.rig.group.visible) {
      this.pushOutdoorRig(this.departingProspective.rig.group.position, true);
    }
    if (this.departingNightGuest && this.departingNightGuest.rig.group.visible && this.departingNightGuest.rig.group.position.y < 0.5) {
      this.pushOutdoorRig(this.departingNightGuest.rig.group.position, true);
    }
    if (this.ojolRig && this.ojolRig.group.visible) {
      this.pushOutdoorRig(this.ojolRig.group.position, false);
    }
    if (this.departingOjol && this.departingOjol.rig.group.visible) {
      this.pushOutdoorRig(this.departingOjol.rig.group.position, true);
    }
    if (this.rivalSomadRig && this.rivalSomadRig.group.visible) {
      this.pushOutdoorRig(this.rivalSomadRig.group.position, this.rivalSomadRig.isWalking);
    }
    if (this.buDewiRig && this.buDewiRig.group.visible) {
      this.pushOutdoorRig(this.buDewiRig.group.position, this.buDewiWalkState !== 'present');
    }
    for (let i = 0; i < this.streetWalkers.length; i++) {
      const w = this.streetWalkers[i];
      if (w.rig.group.visible) {
        this.pushOutdoorRig(w.rig.group.position, w.pecelPhase === 'walk');
      }
    }
    // Catatan: pelanggan Laundry & Warung berada di ruang koordinat lokal `sideBusinessGroup`,
    // jadi tidak boleh dicampur ke pool koordinat dunia ini (menghindari dorongan hantu & deadlock di depan kasir).

    const minSep = 0.78;
    const count = this.outdoorRigCount;
    for (let i = 0; i < count; i++) {
      const a = this.outdoorRigPool[i];
      for (let j = i + 1; j < count; j++) {
        const b = this.outdoorRigPool[j];
        if (!a.movable && !b.movable) continue;
        if (Math.abs(a.pos.y - b.pos.y) > 0.6) continue;
        let dx = b.pos.x - a.pos.x;
        let dz = b.pos.z - a.pos.z;
        let dist = Math.hypot(dx, dz);
        if (dist < minSep) {
          if (dist < 0.001) {
            dx = 0.7;
            dz = 0.7;
            dist = 1;
          }
          const push = (minSep - dist) * 0.54;
          const ux = dx / dist;
          const uz = dz / dist;
          // Tambah geseran lateral ke kanan agar 2 NPC yang papasan adu kepala selalu saling minggir, tidak deadlock.
          const lx = -uz * push * 0.42;
          const lz = ux * push * 0.42;
          const nx = ux * push;
          const nz = uz * push;
          if (a.movable && b.movable) {
            a.pos.x -= nx - lx;
            a.pos.z -= nz - lz;
            b.pos.x += nx + lx;
            b.pos.z += nz + lz;
          } else if (a.movable) {
            a.pos.x -= nx * 1.45 - lx * 1.35;
            a.pos.z -= nz * 1.45 - lz * 1.35;
          } else if (b.movable) {
            b.pos.x += nx * 1.45 + lx * 1.35;
            b.pos.z += nz * 1.45 + lz * 1.35;
          }
        }
      }
    }
  }

  private buDewiWalkState: 'away' | 'arriving' | 'present' | 'leaving' = 'away';
  private buDewiRouteIdx = 0;

  /**
   * Bu Dewi walks to her warung at opening (17:00) and walks home at closing (03:00)
   * instead of popping in/out. She follows the sidewalk up to Warung Pecel, then loops
   * around the east side behind the stall so she never clips through the warung counter.
   */
  private updateBuDewiWalk(dt: number, state: GameState): void {
    const rig = this.buDewiRig;
    if (!rig) return;
    const h = ((state.timeOfDay % 24) + 24) % 24;
    const isOpen = h >= 17 || h < 3;
    const pos = rig.group.position;
    const route = KosWorld.BU_DEWI_ARRIVE_ROUTE;
    const lastIdx = route.length - 1;
    if (isOpen && this.buDewiWalkState === 'away') {
      this.buDewiWalkState = 'arriving';
      this.buDewiRouteIdx = 1;
      pos.set(route[0].x, route[0].y, route[0].z);
      rig.group.visible = true;
      rig.setWalking(true);
    } else if (isOpen && this.buDewiWalkState === 'leaving') {
      this.buDewiWalkState = 'arriving';
      this.buDewiRouteIdx = Math.min(lastIdx, this.buDewiRouteIdx + 1);
      rig.setWalking(true);
    } else if (!isOpen && this.buDewiWalkState === 'present') {
      this.buDewiWalkState = 'leaving';
      this.buDewiRouteIdx = lastIdx - 1;
      rig.setWalking(true);
    } else if (!isOpen && this.buDewiWalkState === 'arriving') {
      this.buDewiWalkState = 'leaving';
      this.buDewiRouteIdx = Math.max(0, this.buDewiRouteIdx - 1);
      rig.setWalking(true);
    }
    if (this.buDewiWalkState === 'arriving' || this.buDewiWalkState === 'leaving') {
      const target = route[this.buDewiRouteIdx];
      const dx = target.x - pos.x;
      const dz = target.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.14) {
        pos.set(target.x, target.y, target.z);
        if (this.buDewiWalkState === 'arriving') {
          if (this.buDewiRouteIdx < lastIdx) {
            this.buDewiRouteIdx++;
          } else {
            this.buDewiWalkState = 'present';
            rig.setWalking(false);
            rig.group.rotation.y = Math.PI;
          }
        } else {
          if (this.buDewiRouteIdx > 0) {
            this.buDewiRouteIdx--;
          } else {
            this.buDewiWalkState = 'away';
            rig.setWalking(false);
            rig.group.visible = false;
          }
        }
      } else {
        const step = Math.min(dist, dt * 1.35);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        pos.y += (target.y - pos.y) * Math.min(1, dt * 6);
        rig.group.rotation.y = Math.atan2(dx, dz);
        rig.setWalking(true);
      }
    }
    const buDewiWalkingOutside =
      this.buDewiWalkState === 'arriving' || this.buDewiWalkState === 'leaving';
    rig.setUmbrella(this.isRaining && buDewiWalkingOutside, 0xd97706);
  }

  private updateMobilePerf(dt: number, elapsed: number, playerPos: THREE.Vector3) {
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

  }

  /** Daftarkan material atap/teras/pagar supaya ikut basah saat hujan (satu material sekali). */
  private addRainWetExt(mat: THREE.Material | null | undefined) {
    if (!mat) return;
    const sm = mat as THREE.MeshStandardMaterial;
    if (!(sm.color instanceof THREE.Color)) return;
    if (this.rainWetExtMats.includes(sm)) return;
    this.rainWetExtMats.push(sm);
  }

  /** Kumpulkan material atap dari grup atap (mis. atap Blok B) sekali waktu dunia dibangun. */
  private collectRainWetGroup(group: THREE.Object3D) {
    group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!(m instanceof THREE.Material)) continue;
        const sm = m as THREE.MeshStandardMaterial;
        if (!(sm.color instanceof THREE.Color)) continue;
        // Material salju bersama tidak perlu ikut digelapkan basah hujan.
        if (sm.userData?.shared) continue;
        // Lampu/LED yang menyala tetap terang — jangan digelapkan basah hujan
        if (sm.emissive && sm.emissive.r + sm.emissive.g + sm.emissive.b > 0.05) continue;
        this.addRainWetExt(m);
      }
    });
  }

  private _weatherSkyHost: WeatherSkyHost | null = null;
  private _tenantRoamHost: TenantRoamHost | null = null;
  private _streetWalkerCtx: StreetWalkerUpdateContext | null = null;
  private _trafficCtx: TrafficUpdateContext | null = null;

  private getWeatherSkyHost(): WeatherSkyHost {
    if (this._weatherSkyHost) return this._weatherSkyHost;
    const self = this;
    this._weatherSkyHost = {
      get scene() { return self.scene; },
      get rain() { return self.rain; },
      get rainWetness() { return self.rainWetness; },
      get roadMat() { return self.roadMat; },
      get roadTileMat() { return self.roadTileMat; },
      get yardFloorMat() { return self.yardFloorMat; },
      get yardBMat() { return self.yardBMat; },
      get rainWetExtMats() { return self.rainWetExtMats; },
      get snowGroup() { return self.snowGroup; },
      get snowCoverGroup() { return self.snowCoverGroup; },
      get snowGeo() { return self.snowGeo; },
      get snowSpeeds() { return self.snowSpeeds; },
      get skyDomeMat() { return self.skyDomeMat; },
      get sunLight() { return self.sunLight; },
      get hemiLight() { return self.hemiLight; },
      get ambientLight() { return self.ambientLight; },
      get fillLight() { return self.fillLight; },
      get porchLights() { return self.porchLights; },
      get streetLight() { return self.streetLight; },
      get nightLampHalos() { return self.nightLampHalos; },
      get cozyWindowMats() { return self.cozyWindowMats; },
      get porchBulbMats() { return self.porchBulbMats; },
      get playerRig() { return self.playerRig; },
      get streetWalkers() { return self.streetWalkers; },
      get laundryCustomerVisuals() { return self.laundryCustomerVisuals; },
      get departingLaundryCustomers() { return self.departingLaundryCustomers; },
      get warungCustomerVisuals() { return self.warungCustomerVisuals; },
      get departingWarungCustomers() { return self.departingWarungCustomers; },
      get prospectiveRig() { return self.prospectiveRig; },
      get departingProspective() { return self.departingProspective; },
      get movingInTenant() { return self.movingInTenant; },
      get ojolRig() { return self.ojolRig; },
      get departingOjol() { return self.departingOjol; },
      get nightGuestRig() { return self.nightGuestRig; },
      get departingNightGuest() { return self.departingNightGuest; },
      get rooms() { return self.rooms; },
      get roofEdgeLights() { return self.roofEdgeLights; },
      get gardenLamps() { return self.gardenLamps; },
      isUnderRoof: (x, y, z, s) => self.isUnderRoof(x, y, z, s),
      updateConstructionAnimation: (dt) => self.updateConstructionAnimation(dt),
      markShadowDirty: () => {
        self.shadowDirty = true;
      },
    };
    return this._weatherSkyHost;
  }

  private getTenantRoamHost(): TenantRoamHost {
    if (this._tenantRoamHost) return this._tenantRoamHost;
    const self = this;
    const host: TenantRoamHost = {
      get scene() { return self.scene; },
      get rooms() { return self.rooms; },
      get elevatorGroup() { return self.elevatorGroup; },
      get kolamMewahGroup() { return self.kolamMewahGroup; },
      get tamanMewahGroup() { return self.tamanMewahGroup; },
      get secondFloorGroup() { return self.secondFloorGroup; },
      get blockBGroup() { return self.blockBGroup; },
      get blockBSecondFloorGroup() { return self.blockBSecondFloorGroup; },
      floor2Y: FLOOR2_Y,
      get npcAvoidTurn() { return self.npcAvoidTurn; },
      setElevatorTargetY: (y) => { self.elevatorTargetY = y; },
      pushKolamSafeWaypoints: (wps, fx, fz, tx, tz) => self.pushKolamSafeWaypoints(wps, fx, fz, tx, tz),
      buildExitRoomWaypoints: (rv, spot) => self.buildExitRoomWaypoints(rv as RoomVisuals, spot),
      collectOccupiedBenchSeats: (excludeRoomIdx, includePlayer) =>
        self.collectOccupiedBenchSeats(excludeRoomIdx, includePlayer),
      steerAroundActors: (selfObj, pos, dx, dz, state, ignoreBenchSeat) =>
        self.steerAroundActors(selfObj, pos, dx, dz, state, ignoreBenchSeat),
      resolveNpcColliderPushout: (pos, state, ignoreBenchSeat) =>
        self.resolveNpcColliderPushout(pos, state, ignoreBenchSeat),
    };
    this._tenantRoamHost = host;
    return host;
  }

  private updateWeather(dt: number, elapsed: number, state: GameState, playerPos: THREE.Vector3): boolean {
    const isRaining = this.weatherSky.updateWeather(this.getWeatherSkyHost(), dt, state, playerPos);
    this.seasonalFoliage.update(dt, elapsed, state.day, state.weather ?? 'sunny', this.treeModelMounts);
    updateRoofRunoff(this.roofRunoffStreams, dt, isRaining);
    // Salju di genteng Blok A & Blok B hanya tampil saat cuaca salju (tanpa alokasi per frame).
    const snowing = state.weather === 'snow';
    updateSnowRoofCaps(this.roofSnowCaps, snowing);
    updateSnowRoofCaps(this.blockBRoofSnowCaps, snowing);
    return isRaining;
  }

  private updateStreetWalkers(dt: number, state: GameState, playerPos: THREE.Vector3) {
    if (!this._streetWalkerCtx) {
      const self = this;
      this._streetWalkerCtx = {
        get walkers() { return self.streetWalkers; },
        get talkingStreetNpcId() { return self.talkingStreetNpcId; },
        get animFrameParity() { return self.animFrameParity; },
        rotateStreetWalker: (w: StreetWalkerEntity, spawnX: number) =>
          self.rotateStreetWalker(w as (typeof self.streetWalkers)[number], spawnX),
      };
    }
    updateStreetWalkersSystem(this._streetWalkerCtx, dt, state, playerPos);
  }

  private updateWifiAlert(elapsed: number, state: GameState) {
    if (state.wifiBroken) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 8);
      this.wifiLedMat.emissiveIntensity = 0.2 + pulse * 1.4;
      this.wifiAlertSprite.position.y = 0.65 + pulse * 0.12;
    }

  }

  private routerInstallGroup: THREE.Group | null = null;
  private routerInstallT = 0;

  /** Efek pasang Router WiFi: gelombang sinyal mengembang dari router (tanpa perancah bangun gedung). */
  public playRouterInstallFx(): { targetX: number; targetY: number; targetZ: number; radius: number; height: number } {
    this.cancelRouterInstallFx();
    const g = new THREE.Group();
    g.position.set(-2.0, 2.05, -3.32);
    const ringGeo = new THREE.RingGeometry(0.09, 0.125, 24);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(ringGeo, i === 0 ? mat : mat.clone());
      r.position.z = 0.05;
      g.add(r);
    }
    this.scene.add(g);
    this.routerInstallGroup = g;
    this.routerInstallT = 1.6;
    return { targetX: -2.0, targetY: 2.05, targetZ: -3.32, radius: 4.2, height: 2.3 };
  }

  public cancelRouterInstallFx() {
    const g = this.routerInstallGroup;
    if (!g) return;
    removeAndDispose(this.scene, g);
    this.routerInstallGroup = null;
    this.routerInstallT = 0;
  }

  private updateRouterInstallFx(dt: number) {
    const g = this.routerInstallGroup;
    if (!g) return;
    this.routerInstallT -= dt;
    if (this.routerInstallT <= 0) {
      this.cancelRouterInstallFx();
      return;
    }
    const t = 1 - this.routerInstallT / 1.6;
    for (let i = 0; i < g.children.length; i++) {
      const r = g.children[i] as THREE.Mesh;
      const p = (t * 1.6 + i / 3) % 1;
      const sc = 0.7 + p * 3.2;
      r.scale.set(sc, sc, 1);
      (r.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
    }
  }

  public consumeShadowDirty(): boolean {
    if (!this.shadowDirty) return false;
    this.shadowDirty = false;
    return true;
  }

  private shadowMotionProbe: number | null = null;

  /**
   * Deteksi murah apakah ada aktor (pemain, penghuni, pejalan kaki, lalu lintas)
   * yang berpindah sejak pemanggilan terakhir. Dipakai main.ts untuk menyegarkan
   * shadow map secara berkala hanya saat ada yang bergerak — bayangan tidak lagi
   * tertinggal di posisi lama, tapi HP tetap tidak kena depth pass tiap frame.
   */
  public hasMovingActors(playerPos: THREE.Vector3): boolean {
    let probe = playerPos.x * 1.7 + playerPos.z * 2.3;
    for (const rv of this.rooms) {
      const rig = rv.tenantRig;
      const p = rig?.group.position;
      if (rig?.group.visible && p) probe += p.x * 3.1 + p.z * 5.7;
    }
    for (const w of this.streetWalkers) {
      const p = w.rig.group.position;
      probe += p.x * 7.9 + p.z * 11.3;
    }
    for (const v of this.trafficVehicles) {
      const p = v.group.position;
      probe += p.x * 13.7 + p.z * 17.9;
    }
    const prev = this.shadowMotionProbe;
    this.shadowMotionProbe = probe;
    if (prev === null) return true;
    return Math.abs(probe - prev) > 0.002;
  }

  /** Eksposur tone-mapping terkini dari pencahayaan siang-malam (diterapkan renderer di main.ts). */
  public getToneMappingExposure(): number {
    return this.weatherSky.exposure;
  }

  private skyEnvCache: { top: THREE.Color; horizon: THREE.Color; sunDir: THREE.Vector3 } | null = null;

  /**
   * Referensi langsung ke warna langit & arah matahari yang sedang aktif (tanpa alokasi).
   * Dipakai main.ts untuk membangun ulang environment map PMREM saat jam berganti.
   */
  public getSkyEnv(): { top: THREE.Color; horizon: THREE.Color; sunDir: THREE.Vector3 } | null {
    if (!this.skyDomeMat) return null;
    if (!this.skyEnvCache) {
      const u = this.skyDomeMat.uniforms;
      this.skyEnvCache = {
        top: u.topColor.value as THREE.Color,
        horizon: u.horizonColor.value as THREE.Color,
        sunDir: u.sunDir.value as THREE.Vector3,
      };
    }
    return this.skyEnvCache;
  }

  private updateCloudMatrices() {
    this.clouds.updateMatrices();
  }

  private _occlusionHost: CameraOcclusionHost | null = null;

  private updateCameraOcclusionFade(cameraPos: THREE.Vector3, playerPos: THREE.Vector3) {
    let host = this._occlusionHost;
    if (!host) {
      const self = this;
      host = {
        scene: this.scene,
        playerRoot: this.playerRoot,
        rainGroup: this.rain.group,
        puddlesGroup: this.rainWetness.puddlesGroup,
        get snowGroup() { return self.snowGroup; },
        get snowCoverGroup() { return self.snowCoverGroup; },
        customPlantsGroup: this.customPlantsGroup,
        groundPlane: this.groundPlane,
        isMobileGpu: this.isMobileGpu,
        occRaycaster: this.occRaycaster,
        occDir: this.occDir,
        occTarget: this.occTarget,
        occWorldPos: this.occWorldPos,
        lastOccCamPos: this.lastOccCamPos,
        lastOccPlayerPos: this.lastOccPlayerPos,
        occludingMeshes: this.occludingMeshes,
        occlusionMissStreak: this.occlusionMissStreak,
        occlusionCandidates: this.occlusionCandidates,
        get occlusionCandidatePos() { return self.occlusionCandidatePos; },
        set occlusionCandidatePos(v) { self.occlusionCandidatePos = v; },
        get occFrameCount() { return self.occFrameCount; },
        set occFrameCount(v) { self.occFrameCount = v; },
        get occlusionCacheDirty() { return self.occlusionCacheDirty; },
        set occlusionCacheDirty(v) { self.occlusionCacheDirty = v; },
      };
      this._occlusionHost = host;
    }
    stepCameraOcclusionFade(host, cameraPos, playerPos);
  }

  private updateDayNightLighting(
    hour: number,
    isRaining = false,
    weather: 'sunny' | 'rain' | 'snow' = 'sunny'
  ) {
    this.weatherSky.updateDayNightLighting(this.getWeatherSkyHost(), hour, isRaining, weather);
  }

  /** Untaian lampu teras: nyala & berkelip pelan saat malam, redup saat hujan, padam siang. */
  private updateTerraceStringLights(elapsed: number, hour: number, weather: 'sunny' | 'rain' | 'snow') {
    updateTerraceStringLights(this.terraceStringLights, elapsed, hour, weather);
  }

  /** Lonceng angin teras: bergoyang pelan memakai elapsed & berbunyi "ting-ting" sesekali. */
  private updateTerraceWindChime(
    dt: number,
    elapsed: number,
    hour: number,
    weather: 'sunny' | 'rain' | 'snow',
    owned: boolean
  ) {
    updateTerraceWindChime(this.terraceWindChime, elapsed, owned);
    const volume = this.windChimeTimer.update(dt, hour, weather, owned);
    if (volume > 0) this.onWindChime?.(volume);
  }

  /** Jam dinding teras: terlihat setelah dibeli, jarumnya mengikuti jam in-game. */
  private updateTerraceWallClock(hour: number, owned: boolean) {
    updateTerraceWallClock(this.terraceWallClock, hour, owned);
  }

  /** Kilatan petir singkat di langit + picu suara guntur; berhenti saat hujan reda. */
  private updateLightning(dt: number, hour: number, raining: boolean) {
    const storm = this.lightningStorm;
    storm.update(dt, raining, hour);
    this.weatherSky.applyLightning(
      this.getWeatherSkyHost(),
      storm.flashPower,
      storm.flashDirX,
      storm.flashDirY,
      storm.flashDirZ
    );
    if (storm.struckThisFrame) {
      this.onLightningThunder?.(storm.strikeDistance, storm.strikePan);
    }
  }

  /** Bintang jatuh sesekali di malam cerah; garis tipis bersama, tanpa alokasi per frame. */
  private updateShootingStar(dt: number, hour: number, weather: 'sunny' | 'rain' | 'snow') {
    const star = this.shootingStar;
    star.update(dt, hour, weather);
    const line = this.shootingStarLine;
    const mat = this.shootingStarMat;
    const attr = this.shootingStarPosAttr;
    const arr = this.shootingStarPosArr;
    if (!line || !mat || !attr || !arr) return;
    if (!star.active) {
      if (this.shootingStarVisible) {
        this.shootingStarVisible = false;
        line.visible = false;
        mat.opacity = 0;
      }
      return;
    }
    arr[0] = star.headX;
    arr[1] = star.headY;
    arr[2] = star.headZ;
    arr[3] = star.tailX;
    arr[4] = star.tailY;
    arr[5] = star.tailZ;
    attr.needsUpdate = true;
    mat.opacity = star.alpha * 0.85;
    if (!this.shootingStarVisible) {
      this.shootingStarVisible = true;
      line.visible = true;
    }
  }

  private updateElevator(dt: number, playerPos: THREE.Vector3) {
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
  }

  private updatePlayerHandProp(dt: number, elapsed: number, state: GameState) {
    // Keep 1-hand kresek snapped cleanly below the player's carrying hand fingertips every frame
    const isRainOutside = state.weather === 'rain' && this.playerRoot.position.z > -3.15;
    updatePlayerCarryKresekHand(this.playerCarryKresekGroup, this.playerRig, elapsed, isRainOutside);

    // Animate temporary 3D hand prop (2-hand broom sweep, coffee sip-to-lips, watering can pour)
    if (this.playerHandPropGroup && this.playerHandPropMeshes && this.playerHandPropTimer > 0) {
      this.playerHandPropTimer -= dt;
      const rig = this.playerRig;
      if (this.playerHandPropKind === 'broom') {
        const broom = this.playerHandPropMeshes.broom;
        if (rig?.getHandPosition?.('right', this._handPropR) && rig.getHandPosition('left', this._handPropL)) {
          this._handPropDir.subVectors(this._handPropR, this._handPropL).normalize();
          broom.quaternion.setFromUnitVectors(this._handPropUp, this._handPropDir);
          broom.position.copy(this._handPropL).addScaledVector(this._handPropDir, 0.12);
          broom.position.z += 0.038;
        }
      } else if (this.playerHandPropKind === 'coffee') {
        const mug = this.playerHandPropMeshes.coffee;
        const progress = 1 - Math.max(0, this.playerHandPropTimer) / this.playerHandPropDuration;
        const sipLift =
          progress < 0.32 ? progress / 0.32 : progress < 0.68 ? 1 : Math.max(0, (1 - progress) / 0.32);
        const s = sipLift * sipLift * (3 - 2 * sipLift);
        if (rig?.getHandPosition?.('right', this._handPropR)) {
          mug.position.set(this._handPropR.x + 0.125, this._handPropR.y + 0.055, this._handPropR.z + 0.032);
          mug.rotation.set(0.22 * s, Math.PI - 0.15, -0.26 * s);
        }
      } else if (this.playerHandPropKind === 'serve_coffee') {
        const mug = this.playerHandPropMeshes.coffee;
        if (rig?.getHandPosition?.('right', this._handPropR)) {
          mug.position.set(this._handPropR.x + 0.04, this._handPropR.y + 0.055, this._handPropR.z + 0.085);
          mug.rotation.set(0, Math.PI, 0);
        }
      } else if (this.playerHandPropKind === 'watering') {
        const can = this.playerHandPropMeshes.watering;
        if (rig?.getHandPosition?.('right', this._handPropR)) {
          can.position.set(this._handPropR.x - 0.02, this._handPropR.y - 0.1, this._handPropR.z + 0.08);
          can.rotation.set(0.28 + Math.sin(elapsed * 6.5) * 0.16, 0, 0);
        }
      }
      if (this.playerHandPropTimer <= 0) {
        this.playerHandPropGroup.visible = false;
        this.playerHandPropKind = null;
      }
    }
  }

  private updateQuestMarker(dt: number, elapsed: number, state: GameState) {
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
  }
  private updateRoomCutaway(
    dt: number,
    playerPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    isIsometric: boolean,
    state: GameState
  ): { inRoom: boolean; playerFloor: 1 | 2; showRoofA: boolean; showRoofB: boolean } {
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
      isPointInsideLaundryInterior(playerPos.x, playerPos.z, Boolean(state.upgrades.laundry_mewah));
    if (this.laundryRoofGroup) {
      this.laundryRoofGroup.visible = !inLaundry;
    }
    if (this.laundryDoorPivot) {
      const targetAngle =
        state.laundry?.doorOpen || this.customerNearLaundryDoor ? Math.PI * 0.52 : 0;
      this.laundryDoorAngle += (targetAngle - this.laundryDoorAngle) * Math.min(1, dt * 8);
      this.laundryDoorPivot.rotation.y = this.laundryDoorAngle;
    }
    // CRITICAL: When inside a Floor 1 room/veranda of Blok A OR Blok B, hide Floor 2 of that block cleanly ala The Sims!
    const hideFloor2A = isIsometric && inBuilding && !inBlockB && playerFloor === 1;
    const hideFloor2B = isIsometric && inBuilding && inBlockB && playerFloor === 1;
    this.secondFloorGroup.visible = Boolean(state.upgrades.lantai_2) && !hideFloor2A;
    this.blockBSecondFloorGroup.visible = Boolean(state.upgrades.blok_b_lantai_2) && !hideFloor2B;
    if (this.blokBSignMesh) this.blokBSignMesh.visible = Boolean(state.upgrades.blok_b_lantai_2) && !hideFloor2B;
    if (this.floor2RightRailMesh) {
      const hasLiftAccess = Boolean(state.upgrades.lift && state.upgrades.lahan_baru);
      this.floor2RightRailMesh.visible = !state.upgrades.blok_b_lantai_2 && !hasLiftAccess;
    }
    // Also hide the front kos residence sign when inside a room so it never obscures the view!
    // Tiang dasar (kayu/slate) dan tiang marmer Fasad Mewah dibuat saling eksklusif agar tidak pernah menumpuk dobel di kamera The Sims.
    const hasFasadMewah = Boolean(state.upgrades.fasad_mewah);
    this.fasadMewahGroup.visible = hasFasadMewah && showRoofA;
    this.floor1BasePillars.visible = !hasFasadMewah;
    this.floor2LuxPillars.visible = hasFasadMewah && !hideFloor2A;
    this.floor2BasePillars.visible = !hasFasadMewah;
    this.blockBLuxGroup.visible = hasFasadMewah && showRoofB;
    this.blockBFloor1BasePillars.visible = !hasFasadMewah;
    this.blockBFloor2LuxPillars.visible = hasFasadMewah && !hideFloor2B;
    this.blockBFloor2BasePillars.visible = !hasFasadMewah;
    return { inRoom, playerFloor, showRoofA, showRoofB };
  }

  private _koiPondHost: KoiPondAnimHost | null = null;
  private _sideBusinessAnimHost: SideBusinessAnimHost | null = null;

  private getSideBusinessAnimHost(): SideBusinessAnimHost {
    let host = this._sideBusinessAnimHost;
    if (!host) {
      const self = this;
      host = {
        get laundryMachines() { return self.laundryMachines; },
        get laundryCustomerVisuals() { return self.laundryCustomerVisuals; },
        get departingLaundryCustomers() { return self.departingLaundryCustomers; },
        get warungCustomerVisuals() { return self.warungCustomerVisuals; },
        get departingWarungCustomers() { return self.departingWarungCustomers; },
        get customerNearLaundryDoor() { return self.customerNearLaundryDoor; },
        set customerNearLaundryDoor(v: boolean) { self.customerNearLaundryDoor = v; },
      };
      this._sideBusinessAnimHost = host;
    }
    return host;
  }

  private updateKoiPond(elapsed: number, playerPos: THREE.Vector3) {
    let host = this._koiPondHost;
    if (!host) {
      host = {
        kolamMewahGroup: this.kolamMewahGroup,
        kolamMewahKoi: this.kolamMewahKoi,
        kolamMewahRipples: this.kolamMewahRipples,
        kolamMewahDrops: this.kolamMewahDrops,
      };
      this._koiPondHost = host;
    }
    stepKoiPondAnimation(host, elapsed, playerPos);
  }

  private _fountainHost: FountainAnimHost | null = null;
  private _petsHost: PetsAnimHost | null = null;

  private updateFountain(elapsed: number, playerPos: THREE.Vector3) {
    let host = this._fountainHost;
    if (!host) {
      host = {
        tamanMewahGroup: this.tamanMewahGroup,
        fountainDrops: this.fountainDrops,
        fountainRipples: this.fountainRipples,
      };
      this._fountainHost = host;
    }
    stepFountainAnimation(host, elapsed, playerPos);
  }

  private _gardenLifeHost: GardenLifeHost | null = null;

  private updateGardenLife(elapsed: number, playerPos: THREE.Vector3) {
    let host = this._gardenLifeHost;
    if (!host) {
      host = {
        tamanMewahGroup: this.tamanMewahGroup,
        kolamMewahGroup: this.kolamMewahGroup,
        tamanFerns: this.tamanFerns,
        kolamFerns: this.kolamFerns,
        tamanButterflies: this.tamanButterflies,
      };
      this._gardenLifeHost = host;
    }
    stepGardenLifeAnimation(host, elapsed, playerPos);
  }
  private updateOcclusion(
    cameraPos: THREE.Vector3,
    playerPos: THREE.Vector3,
    state: GameState,
    dt: number,
    elapsed: number,
    isIsometric: boolean,
    showRoofA: boolean,
    showRoofB: boolean
  ) {
    // Universal Camera-to-Juragan Raycast Occlusion Fade:
    // Any 3D object (wall, fence, pillar, roof, tree, awning, kiosk) standing between camera & Juragan turns translucent automatically!
    this.updateCameraOcclusionFade(cameraPos, playerPos);

    if (this.playerRig) {
      // Postur lari tetap tegak lurus (tanpa condong miring ke depan).
      this.playerRig.group.rotation.x = 0;
      this.playerRig.update(dt);
    }

    this.feedback.update(dt, this.scene);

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
        updateTenantRoamStep(this.getTenantRoamHost(), rv, idx, rState, state, dt);
      }
      if (rv.tenantRig) {
        const walkingOutNow = rv.tenantRoam?.mode === 'walking_out_gate';
        const hiddenAway = (act === 'out' && !walkingOutNow) || rv.tenantRoam?.mode === 'away_outside';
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
  }

  private updatePakRtIntro(dt: number, elapsed: number, playerPos: THREE.Vector3, state: GameState) {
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

  }

  private updatePets(dt: number, elapsed: number, state: GameState) {
    let host = this._petsHost;
    if (!host) {
      const self = this;
      host = {
        get petCatGroup() { return self.petCatGroup; },
        get petDogGroup() { return self.petDogGroup; },
        get actorPositions() { return self.actorPositions; },
        get colliders() { return self.colliders; },
      };
      this._petsHost = host;
    }
    stepPetsAnimation(host, dt, elapsed, state);
  }

  private _staffHost: StaffSystemHost | null = null;

  private updateStaff(dt: number, _elapsed: number, state: GameState, playerPos: THREE.Vector3) {
    let host = this._staffHost;
    if (!host) {
      const self = this;
      host = {
        get staffRig() { return self.staffRig; },
        get nightGuestRig() { return self.nightGuestRig; },
        get rivalSomadRig() { return self.rivalSomadRig; },
        get departingRivalSomad() { return self.departingRivalSomad; },
        set departingRivalSomad(v) { self.departingRivalSomad = v; },
        removeDepartingRival: (group) => removeAndDispose(self.scene, group),
        get laundryStaffRig() { return self.laundryStaffRig; },
        get laundryStaffTargetX() { return self.laundryStaffTargetX; },
        get laundryStaffTargetZ() { return self.laundryStaffTargetZ; },
        get laundryStaffFaceYaw() { return self.laundryStaffFaceYaw; },
        get laundryStaffCarry() { return self.laundryStaffCarry; },
        get laundryStaffBasketDirty() { return self.laundryStaffBasketDirty; },
        get laundryStaffBasketClean() { return self.laundryStaffBasketClean; },
        get animFrameParity() { return self.animFrameParity; },
        get staffWaitTimer() { return self.staffWaitTimer; },
        set staffWaitTimer(v) { self.staffWaitTimer = v; },
        get staffStuckTimer() { return self.staffStuckTimer; },
        set staffStuckTimer(v) { self.staffStuckTimer = v; },
        get staffLastX() { return self.staffLastX; },
        set staffLastX(v) { self.staffLastX = v; },
        get staffLastZ() { return self.staffLastZ; },
        set staffLastZ(v) { self.staffLastZ = v; },
        get staffPatrolIdx() { return self.staffPatrolIdx; },
        set staffPatrolIdx(v) { self.staffPatrolIdx = v; },
        get staffDirX() { return self.staffDirX; },
        set staffDirX(v) { self.staffDirX = v; },
        get staffDirZ() { return self.staffDirZ; },
        set staffDirZ(v) { self.staffDirZ = v; },
        steerAroundActors: (o, pos, dx, dz, st, allow) => self.steerAroundActors(o, pos, dx, dz, st, allow),
        resolveNpcColliderPushout: (pos, st, f2) => self.resolveNpcColliderPushout(pos, st, f2),
      };
      this._staffHost = host;
    }
    updateStaffSystem(host, dt, state, playerPos);
  }

  private _prospectiveHost: ProspectiveFlowHost | null = null;

  private updateProspectiveFlow(dt: number, state: GameState) {
    let host = this._prospectiveHost;
    if (!host) {
      const self = this;
      host = {
        get scene() { return self.scene; },
        get rooms() { return self.rooms; },
        get prospectiveRig() { return self.prospectiveRig; },
        get nightGuestRig() { return self.nightGuestRig; },
        get nightGuestArrival() { return self.nightGuestArrival; },
        set nightGuestArrival(v) { self.nightGuestArrival = v ?? null; },
        get prospectivePhase() { return self.prospectivePhase; },
        set prospectivePhase(v) { self.prospectivePhase = v; },
        get movingInTenant() { return self.movingInTenant; },
        set movingInTenant(v) { self.movingInTenant = v; },
        get departingProspective() { return self.departingProspective; },
        set departingProspective(v) { self.departingProspective = v; },
        steerAroundActors: (o, pos, dx, dz, st, allow) => self.steerAroundActors(o, pos, dx, dz, st, allow),
        resolveNpcColliderPushout: (pos, st, f2) => self.resolveNpcColliderPushout(pos, st, f2),
      };
      this._prospectiveHost = host;
    }
    updateProspectiveFlowSystem(host, dt, state);
  }

  private _ojolHost: OjolSystemHost | null = null;

  private updateOjol(dt: number) {
    if (!this._ojolHost) {
      const self = this;
      this._ojolHost = {
        get scene() { return self.scene; },
        get playerPos() { return self.playerRoot.position; },
        get trafficVehicles() { return self.trafficVehicles; },
        get ojolRig() { return self.ojolRig; },
        get ojolScooter() { return self.ojolScooter; },
        get ojolPkgBox() { return self.ojolPkgBox; },
        get ojolPhase() { return self.ojolPhase; },
        set ojolPhase(v) { self.ojolPhase = v; },
        get ojolPhaseTimer() { return self.ojolPhaseTimer; },
        set ojolPhaseTimer(v) { self.ojolPhaseTimer = v; },
        get departingOjol() { return self.departingOjol; },
        set departingOjol(v) { self.departingOjol = v; },
        get onOjolParked() { return self.onOjolParked; },
      };
    }
    updateOjolSystem(this._ojolHost, dt);
  }

  private updateNightGuest(dt: number) {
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

  }

  private updateLaundryMachines(dt: number, elapsed: number, state: GameState) {
    stepLaundryAnimation(this.getSideBusinessAnimHost(), dt, elapsed, state);
  }

  private updateWarungCustomers(dt: number, elapsed: number, state: GameState) {
    stepWarungAnimation(this.getSideBusinessAnimHost(), dt, elapsed, state);
  }

  private updateTraffic(dt: number, playerPos: THREE.Vector3) {
    if (!this._trafficCtx) {
      const self = this;
      this._trafficCtx = {
        get vehicles() { return self.trafficVehicles; },
        get activeOjolScooter() { return self.ojolScooter?.group ?? self.departingOjol?.scooter?.group ?? null; },
        get ojolHonkCooldown() { return self.ojolHonkCooldown; },
        set ojolHonkCooldown(v: number) { self.ojolHonkCooldown = v; },
        makeOmelanSprite: (text) => self.makeOmelanSprite(text),
        get onTrafficHonk() { return self.onTrafficHonk; },
      };
    }
    this.ojolHonkCooldown = updateTrafficSystem(this._trafficCtx, dt, playerPos);
  }

  /** Disposes scene GPU resources and clears runtime collections when tearing down the world. */
  public dispose(): void {
    this.feedback.dispose(this.scene);
    this.clouds.dispose();
    this.rain.dispose();
    this.nightLampHalos.dispose();
    this.interactRingView.dispose();
    this.rainWetness.dispose();
    this.sultanFx.dispose();
    this.construction.dispose(this.scene);
    this.renovationSpotFx.dispose(this.scene);
    disposeObject3D(this.scene);
    this.boxGeoCache.dispose();
    this.interactables.length = 0;
    this.colliders.length = 0;
    this.actorPositions.length = 0;
    this.actorPool.length = 0;
    this.outdoorRigPool.length = 0;
    this.trafficCollidersPool.length = 0;
    this.trafficCollidersOut.length = 0;
    this.occludingMeshes.clear();
    this.occlusionMissStreak.clear();
  }

}
