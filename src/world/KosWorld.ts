import { catRoutine } from '../game/core/homeCat.ts';
import { catPrompt, catVisiting } from '../game/core/visitingCat.ts';
import { WarungPlayer, type WarungAction } from './warungPlayer.ts';
import { WarungShift } from './warungShift.ts';
import type { WarungLights } from './warungLights.ts';
import { BU_DEWI_HOURS } from '../game/economy/businessHours.ts';
import { WarungVisits } from './warungVisits.ts';
import { laundryLoad } from './laundryTierProps.ts';
import { deferHiddenVisual, markRoomInterior } from './kosTransforms.ts';
import { seatedViews } from './roomSight.ts';
import { registerKosSurface } from './kosSurface.ts';
import { KosInstancePass } from './kosInstancePass.ts';
import { KosScene } from './kosScene.ts';
import { KosShadowVolume } from './kosShadowVolume.ts';
import { installSunShadowTarget } from './sunShadowTarget.ts';
import { getSeasonGrassTint } from '../game/core/seasons.ts';
import { bindStaticColliderPrefix } from './staticColliderIndex.ts';
import { buildWorldStages, yieldWorldFrame } from './worldBuildStages';
import { roomDoorOpenForView, showRoomDetails } from './roomDetailVisibility';
import { RoomAmbientDetails } from './roomAmbientDetails';
import { CozyRoomFront } from './cozyRoomFront';
import { CozyTenantKit } from './cozyTenantKit';
import { DEWI_SPAWN_Z, southZ } from '../game/core/streetLayout.ts';
import * as THREE from 'three';
import { GRAPHICS_PRESETS, type GraphicsPresetId } from '../game/core/graphicsPreset';
import { createGltfLoader } from './gltfLoader';
import { syncSceneMetalnessFallback, type SkyEnvParams } from './proceduralEnvMap';
import { computeLighting, computeMorningMist, type MistWeather } from './lighting';
import { computeAtmosphereColors } from './atmosphereColors';
import { isFemaleTenantName, pickDynamicTenantGlb, pickUniqueTenantGlbForRoom } from './tenantModels';
import { disposeBadgeTextures, repaintProgress, makeBadgeSprite, makeCanvasTexture, segmentIntersectsBox2D, tagInteractable } from './kosUtils';
import { isOccluderCandidate, occlusionRayOffsets, rayTarget, sideAxis } from './occlusion';
import { disposeObject3D, removeAndDispose } from './disposeObject';
import { clampPlayerPosition } from './walkArea';
import { SultanThemeFx } from './sultanThemeFx';
import { BoxGeometryCache } from './geometryCache';
import { chooseObstacleTurnSign, computeSideDetour, isBenchSeatTaken } from './tenantRoam';
import { STREET_WALKER_POOL } from './streetWalkers';
import {
  getExitRoomBaseWaypoints,
  getSkybridgeJunctionWaypoint,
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
  type SteerOptions,
} from './actorCollision';
import {
  makeBlockBSignTexture as makeBlockBSignTextureImpl,
  makeGateSignTexture as makeGateSignTextureImpl,
  makeKosBannerTexture,
  makeOmelanSprite as makeOmelanSpriteImpl,
  makeResidenceSignTexture as makeResidenceSignTextureImpl,
} from './signTextures';
import { updatePetName, buildPetCatMesh, buildPetDogMesh } from './petMeshes';
import { createFurnitureSlotBox } from './propMeshes';
import { buildOjolScooterMesh, disposeOjolScooterTextures } from './ojolScooterMesh';
import {
  createDetailedBroomMesh,
  createDetailedCoffeeMugMesh,
  createDetailedKresekMesh,
  createDetailedParcelMesh,
  createDetailedUmbrellaMesh,
  createDetailedWateringCanMesh,
  disposeHandPropTextures,
} from './handPropMeshes';
import { CloudSystem } from './clouds';
import { RainParticles } from './rainParticles';
import { DrySeasonLitter } from './drySeasonLitter';
import { RainWetness } from './rainWetness';
import { appendKolamSafeWaypoints, buildExitRoomWaypointsInRoom, isUnderRoofInBounds, type RoofBoundsContext } from './roomNavigation';
import { FeedbackSystem } from './feedback';
import { normalizeOwnerHouse, sameOwnerHouse, type OwnerHouseProgress } from '../game/core/ownerHouseProgress';
import { syncOwnerHouseFacade } from './ownerHouseFacade';
import { OwnerRoomScene } from './ownerRoomScene';
import { OwnerRoomAssets } from './ownerRoomAssets';
import { buildOwnerHomeEntrance } from './ownerRoomDoor';
import { InteractionRing } from './interactionRing';
import { NightLampHalos } from './nightLampHalos';
import { ConstructionAnimation, type ConstructionKind } from './constructionAnimation';
import { triggerConstructionAnimation, type ConstructionCameraTarget } from './constructionAnimTrigger';
import { buildRoomShellAndBathroom } from './roomShellBuilder';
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
import { approachStreetCrowdLevelsInto, computeStreetCrowdLevelsInto, type StreetCrowdLevels } from './streetCrowdSchedule';
import { computeKosLiveliness } from './kosLiveliness';
import {
  nearbyResident, nearbyCompanion,
  updateTenantRoamStep,
  type TenantRoamHost,
  type TenantRoamState,
} from './tenantRoamController';
import { buildGardenPondsGroup } from './gardenPondsBuilder';
import { buildBlockBExpansionGroup } from './blockBBuilder';
import { buildDedicatedLaundryBuilding } from './laundryBuildingBuilder';
import { needsService } from '../game/economy/laundryOperations.ts';
import { carryMotion } from './laundryHandover.ts';
import { isPointInsideLaundryInterior, LAUNDRY_BASIC_LOT, LAUNDRY_LOT } from './laundryBounds';
import {
  buildSideBusinessProps as buildSideBusinessPropsGroup,
  buildSideBusinessShell as buildSideBusinessShellGroup,
  buildSideBusinessSign as buildSideBusinessSignGroup,
  type SideBusinessHost,
} from './sideBusinessBuilder';
import {
  buildRealisticCar as buildRealisticCarMesh,
  buildRealisticMotorbike as buildRealisticMotorbikeMesh,
  disposeVehicleFactorySharedResources,
  type VehicleFactoryHost,
} from './vehicleFactory';
import { WorldAtmosphereFx } from './atmosphereFx';
import { villageProgress } from '../game/core/villageProjects.ts';
import { syncVillageTrim } from './villageProjects.ts';
import { buildEnvironmentWorld } from './environmentBuilder';
import {
  buildRoomDecor as buildRoomDecorGroup,
  buildRoomFront as buildRoomFrontGroup,
  buildRoomFurniture as buildRoomFurnitureGroup,
  type RoomInteriorHost,
} from './roomInteriorBuilder';
import { buildStreetLifeWorld } from './streetLifeBuilder';
import { loadRealisticPropsWorld } from './realisticPropsLoader';
import {
  buildBlockBRoofSnowCaps,
  buildKosRoofSnowCaps,
  updateNeighborRoofSnowCaps,
  updateSnowRoofCaps,
  type NeighborRoofSnowRefs,
  type SnowRoofRefs,
} from './snowDeco';
import { SeasonalFoliageSystem } from './seasonalFoliageSystem';
import { KosTreeBatches } from './kosTreeBatches.ts';
import { SeasonalPlantScatter } from './seasonalPlantScatter';
import { getSeasonForDay } from '../game/core/seasons';
import { OJOL_RIDER_SEAT_Y, updateOjolSystem, type OjolSystemHost } from './ojolSystem';
import { syncOjolCourierActor, type OjolCourierSyncHost } from './ojolCourierSync';
import { buildKosBuildingMesh, type KosBuildingHost } from './kosBuildingBuilder';
import { type RoofAccentTiles } from './roofAccentTiles';
import {
  updateNeighborRoofRunoff,
  updateRoofRunoff,
  type NeighborRoofRunoffRefs,
  type RoofRunoffRefs,
} from './roofRunoff';
import type { RoofEdgeLightRefs } from './roofEdgeLights';
import { buildGardenLamps, type GardenLampRefs } from './gardenLamps';
import { buildTerraceNoticeBoard, updateTerraceNoticeBoard, type TerraceNoticeBoardRefs } from './terraceNoticeBoard';
import { buildTerraceStringLights, updateTerraceStringLights, type TerraceStringLightsRefs } from './terraceStringLights';
import { buildTerraceWallClock, updateTerraceWallClock, type TerraceWallClockRefs } from './terraceWallClock';
import {
  buildTerraceWeatherBoard,
  updateTerraceWeatherBoard,
  type TerraceWeatherBoardRefs,
} from './terraceWeatherBoard';
import {
  buildTerraceWindChime,
  updateTerraceWindChime,
  WindChimeTimer,
  type TerraceWindChimeRefs,
} from './terraceWindChime';
import { buildTerraceHangingPot, updateTerraceHangingPot, type TerraceHangingPotRefs } from './terraceHangingPot';
import type { TerraceNotice } from '../game/core/terraceNotice';
import { updateStaffSystem, type StaffSystemHost } from './staffSystem';
import { updateProspectiveFlowSystem, type ProspectiveFlowHost } from './prospectiveFlowSystem';
import { buildRoomVipExtrasGroup } from './roomVipExtrasBuilder';
import { buildLaundryBasketMesh } from './laundryBasketMesh';
import { syncPlayerCarryPropsVisuals, updatePlayerCarryKresekHand } from './playerCarryVisuals';
import { stepFountainAnimation, stepPetsAnimation, type FountainAnimHost, type PetsAnimHost } from './yardAmbientAnimations';
import { stepRoomDamageVisuals } from './roomDamageFx';
import { stepGardenLifeAnimation, syncGardenButterflyLiveliness, type ButterflyRef, type FernSwayRef, type GardenLifeHost } from './gardenLifeSystem';
import { applyCameraWallClamp, stepCameraOcclusionFade, type CameraOcclusionHost } from './cameraOcclusionSystem';
import { syncStaffActorsVisual } from './staffActorSync';
import { updateQuestMarkerSystem, type QuestMarkerHost } from './questMarkerSystem';
import { buildLuxuryElevatorGroup } from './elevatorBuilder';
import { updateElevatorSystem, type ElevatorSystemHost } from './elevatorSystem';
import { buildCheapUpgradesGroup } from './cheapUpgradesBuilder';
import { buildLuxuryFacadeGroup } from './luxuryFacadeBuilder';
import { buildFloor2BlockAGroup } from './floor2Builder';
import type { StarterWeeds } from './starterWeeds.ts';
import { buildStarterKumuhDetailsGroup } from './starterKumuhBuilder';
import { syncLayoutFacadeState, type LayoutFacadeSyncHost } from './layoutFacadeSync';
import { syncRoomShellState, syncTenantPlacementState, type RoomTenantSyncHost } from './roomTenantSync';
import { updateFurnitureColliderBounds } from './furnitureColliderLayout';
import { fillAllCollidersFrom, type ColliderFillHost } from './colliderFill';
import { updateWallCutawayState, type WallCutawayHost } from './wallCutaway';
import { updateOutdoorSeparationState, type OutdoorSeparationHost } from './outdoorSeparation';
import { startPakRtIntroState, updatePakRtIntroState, type PakRtIntroHost } from './pakRtIntroSystem';
import {
  applyWalkerTintColor,
  rotateStreetWalkerFor,
  type StreetWalkerSwapHost,
} from './streetWalkerSwap';
import { resetTransientActorsState, type TransientResetHost } from './transientReset';
import { updateBuDewiWalkState, type BuDewiWalkHost } from './buDewiWalkSystem';
import { updateMobilePerfState, type MobilePerfHost } from './mobilePerfSystem';
import { rebuildSideBusinessVisualState, type SideBusinessRebuildHost } from './sideBusinessRebuild';
import { createEmptyLaundryRealismRefs, type LaundryRealismRefs } from './laundryRealismEnhancements';
import {
  syncLaundryCustomersVisuals,
  type DepartingLaundryCustomerEntry,
  type LaundryCustomerVisualEntry,
} from './laundryCustomerSync';
import { syncWarungTendaVisuals } from './warungTendaSync';
import { syncVisitorsAndTrashVisuals } from './visitorsAndTrashSync';
import { buildYardPropsAndEarlyPolish } from './yardPropsBuilder';
import type { RoomStatusIndicatorRefs } from './roomStatusIndicator';
export { isFemaleTenantName, pickDynamicTenantGlb, pickUniqueTenantGlbForRoom };
import {
  FurniturePlacement,
  FurnitureType,
  GameState,
  InteractableInfo,
  PlayerAppearance,
  WallPaintId,
} from '../types';
import { getWallPaint, roomHasBed } from '../data/data';
import { recordRuntimeError } from '../game/core/errorLog';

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
  disposeStylizedTextures,
  makeGrassTexture,
  makeWarmFloorTexture,
} from './stylized';
import { detailNormalScale, disposeDetailTextures, getDetailMetalnessTexture, getDetailNormalTexture, getDetailRoughnessTexture, getDetailTexture, pickDetailKind } from './detailTextures';
import { disposeTrashPileAssets } from './trashPileMesh';
import { addContactShadowDecal, addPropContactShadow, disposeContactShadowResources } from './buildingContactShadows';
import { disposePropTextures } from './propTextures';
import { disposeWaterTextures } from './waterTextures';
import { disposeFishModels } from './fishModels';
import { disposePatternTextures, getPatternNormalTexture, getPatternRoughnessTexture } from './textureNormals';
import {
  disposeRoomSurfaceTextures,
  getRoomSurfaceBumpTexture,
  getRoomSurfaceRoughnessTexture,
  getRoomSurfaceTexture,
} from './roomSurfaceTextures';
import {
  disposeBedSheetTextures,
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
  FishingPose,
  quaterniusChars,
  quaterniusOptsFromPlayer,
} from './QuaterniusCharacterLoader';
import { isStationaryGesture } from './characters/stationaryGesture';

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
  /** Pot hias di bawah tangga luar: nonaktif begitu Lantai 2 (tangga) dibangun. */
  requireNoLantai2?: boolean;
  requireLaundry?: boolean;
  requireBasicLaundry?: boolean;
  requireLuxLaundry?: boolean;
  isLaundryDoor?: boolean;
}

export interface DoorVisual {
  pivot: THREE.Group;
  targetAngle: number;
  currentAngle: number;
}

export interface RoomVisuals {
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
  doorSandals?: THREE.Group;
  ceilingLight: THREE.PointLight;
  bulbMesh: THREE.Mesh;
  bulbMat: THREE.MeshStandardMaterial;
  bathLight: THREE.PointLight;
  bathBulbMat: THREE.MeshStandardMaterial;
  darknessBox: THREE.Mesh;
  leakPuddle: THREE.Mesh;
  leakDropsGroup: THREE.Group;
  leakDrops: THREE.Mesh[];
  brokenAlertSprite: THREE.Sprite;
  statusIndicator?: RoomStatusIndicatorRefs;
  lastDarkState?: 'normal' | 'off' | 'broken';
  interiorCulled?: boolean;
  indoorDetails: THREE.Group;
  furnitureMeshes: Record<FurnitureType, THREE.Group>;
  slotMeshes: Record<FurnitureType, THREE.Mesh>;
  fanBlades: THREE.Group;
  tenantRig: AnimatedFbxCharacter | null;
  tenantBadge: THREE.Sprite | null;
  tenantRoam?: TenantRoamState;
}

export class KosWorld {
  public scene: KosScene;
  public colliders: AABB[] = [];
  public interactables: THREE.Object3D[] = [];
  public playerRoot = new THREE.Group();
  public groundPlane!: THREE.Mesh;
  /** Callback saat penghuni kos di halaman berpapasan akrab dengan kucing/anjing kos. */
  public onTenantPetWarmMoment: ((roomIndex: number, petKind: 'cat' | 'dog') => void) | null = null;
  private petGreetCheckTimer = 0;
  private readonly petGreetCooldownByRoom = new Float32Array(12);
  private readonly tmpPetWorld = new THREE.Vector3();
  private readonly tmpDogWorld = new THREE.Vector3();

  private playerRig: AnimatedFbxCharacter | null = null;
  private playerReqId = 0;
  private roofGroup!: THREE.Group;
  private starterKumuhGroup = new THREE.Group();
  private starterWeeds: StarterWeeds | null = null;
  private starterRenovatedGroup = new THREE.Group();
  private starterWallMat: THREE.MeshStandardMaterial | null = null;
  private starterAbandonedWallTex: THREE.Texture | null = null;
  private exteriorFenceMat: THREE.MeshStandardMaterial | null = null;
  private gatePillarMat: THREE.MeshStandardMaterial | null = null;
  private gatePillarCleanTex: THREE.Texture | null = null;
  private gatePillarAbandonedTex: THREE.Texture | null = null;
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
  private neighborRoofRunoff: NeighborRoofRunoffRefs | null = null;
  private roofEdgeLights: RoofEdgeLightRefs | null = null;
  private gardenLamps: GardenLampRefs | null = null;
  private terraceStringLights: TerraceStringLightsRefs | null = null;
  private terraceWindChime: TerraceWindChimeRefs | null = null;
  private terraceHangingPot: TerraceHangingPotRefs | null = null;
  private terraceWallClock: TerraceWallClockRefs | null = null;
  private terraceWeatherBoard: TerraceWeatherBoardRefs | null = null;
  private noticeBoard: TerraceNoticeBoardRefs | null = null;
  private sultanFx!: SultanThemeFx;
  private ceilingMesh!: THREE.Mesh;
  private tamanMewahGroup = new THREE.Group();
  private tamanLampsGroup = new THREE.Group();
  private kolamMewahGroup = new THREE.Group();
  private oldGardenBench: THREE.Group | null = null;
  /** Pot hias halaman yang berada di bawah tangga luar; disembunyikan setelah Lantai 2 berdiri. */
  private yardUnderStairsPot: THREE.Group | null = null;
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
  private jemuranClothesGroup = new THREE.Group();
  private jemuranShirtPivots: THREE.Group[] = [];
  private readonly roomAmbient = new RoomAmbientDetails();
  private tvWindowMats: THREE.MeshStandardMaterial[] = [];
  private vehicleHeadlightMats: THREE.MeshBasicMaterial[] = [];
  private swayTrees: { group: THREE.Group; phase: number }[] = [];
  private atmosphereFx!: WorldAtmosphereFx;
  private warungCookingSteam: THREE.Object3D | null = null;
  private ambientSwayElapsed = 0;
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
  /** Papan nama di gapura gerbang Blok B (ikut gaya plang Blok A). */
  private blockBGateSignMesh: THREE.Mesh | null = null;
  /** Plang Blok B mengikuti plang Blok A: lapuk sebelum dicat, enamel tema setelah dicat. */
  private blockBSignPainted = true;
  private blockBSignThemeId: string | null = null;
  private blockBSignStyleKey = '';
  /** Tema kos aktif (dipakai juga saat membangun plang Blok B). */
  private kosThemeId: string | null = null;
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
  private laundryRealismRefs: LaundryRealismRefs = createEmptyLaundryRealismRefs();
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
  /** Jarak kamera→tembok terdekat dari pass raycast terakhir (untuk collision kamera). */
  private cameraWallHitDist = Number.POSITIVE_INFINITY;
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
  private warungVisits?: WarungVisits;
  readonly warungPlayer = new WarungPlayer();

  focusWarung(camera: THREE.PerspectiveCamera, overlay: HTMLElement) {
    if (!this.playerRig || !this.buDewiRig || !this.warungVisits?.group.visible || this.playerRig.isSitting) return;
    this.warungPlayer.begin(camera, overlay, this.playerRoot, this.playerRig, this.buDewiRig, this.warungVisits, this.playerCarryingProp);
  }

  playWarungAction(action: WarungAction) {
    return this.warungPlayer.play(action, this.playerCarryKresekGroup);
  }

  private warungBuDewi: THREE.Object3D | null = null;
  private warungEmbers: THREE.Object3D | null = null;
  private readonly warungShift = new WarungShift();
  private warungLights?: WarungLights;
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
  // Move a carrier, never the rig itself: removing the rig releases its GLB and mixer.
  private readonly catCarrier = new THREE.Group();
  private get yardCat() { return this.catCarrier.parent === this.scene ? this.petCatGroup : null; }
  private petCatGroup: THREE.Group | null = null;
  private petCatTail: THREE.Object3D | null = null;
  private petCatLegs: THREE.Object3D[] = [];
  private petDogGroup: THREE.Group | null = null;
  private readonly tenantKit = new CozyTenantKit();
  private bonsaiMounts: THREE.Group[] = [];
  private mapleMounts: THREE.Group[] = [];
  private customPlantsGroup = new THREE.Group();
  private customPlantMeshes = new Map<string, THREE.Group>();
  private questMarker = new THREE.Group();
  private gateBannerMesh: THREE.Object3D | null = null;
  private gateBannerPlaceholder: THREE.Mesh | null = null;
  private bonsaiTemplate: THREE.Group | null = null;
  private mapleTemplate: THREE.Group | null = null;
  private snowGroup = new THREE.Group();
  private snowCoverGroup = new THREE.Group();
  private roofSnowCaps: SnowRoofRefs | null = null;
  private blockBRoofSnowCaps: SnowRoofRefs | null = null;
  private neighborRoofSnowCaps: NeighborRoofSnowRefs | null = null;
  private snowGeo: THREE.BufferGeometry | null = null;
  private snowSpeeds: Float32Array | null = null;
  private isSnowing = false;
  private actorPositions: { obj: THREE.Object3D; x: number; y: number; z: number }[] = [];
  private readonly actorPool: { obj: THREE.Object3D; x: number; y: number; z: number }[] = [];
  /** Objek aktor yang sudah masuk daftar frame ini — dedupe O(1) tanpa loop bersarang. */
  private readonly actorSeen = new Set<THREE.Object3D>();
  private actorCount = 0;
  private readonly _clampOut = { x: 0, z: 0 };
  private readonly _passingSoundOut: { kind: 'motor' | 'car'; proximity: number } = { kind: 'motor', proximity: 0 };
  private readonly _roofCtx: RoofBoundsContext = { blockBActive: false, sideBusiness: 'none', laundryLuxury: false };
  private readonly _steerOut = { dirX: 0, dirZ: 0 };
  private readonly outdoorRigPool: { pos: THREE.Vector3; movable: boolean }[] = [];
  private outdoorRigCount = 0;
  private readonly trafficCollidersPool: AABB[] = [];
  private readonly trafficCollidersOut: AABB[] = [];
  private static readonly BU_DEWI_ARRIVE_ROUTE = [
    { x: 14.5, y: 0.13, z: DEWI_SPAWN_Z }, // spawn di trotoar timur
    { x: 7.25, y: 0.13, z: DEWI_SPAWN_Z }, // ikut trotoar sampai depan sisi timur Warung Pecel
    { x: 7.25, y: 0.0, z: southZ(20.95) }, // muter sisi timur warung (bebas collider maxX=6.55 & pohon x=8.5)
    { x: 4.6, y: 0.0, z: southZ(20.95) }, // ke belakang tenda warung
    { x: 4.6, y: 0.0, z: southZ(19.27) }, // posisi jaga di balik meja pecel
  ] as const;
  private readonly treeBatches: KosTreeBatches;
  private instances?: KosInstancePass;
  private shadowVolume?: KosShadowVolume;
  private treeModelMounts: { group: THREE.Group; scale: number }[] = [];
  private grassSeasonDay = -1;
  private grassSeasonWeather = '';
  private readonly seasonalFoliage = new SeasonalFoliageSystem();
  private kosanPlantScatter!: SeasonalPlantScatter;
  private kosanPlantScatterSeason: string | null = null;
  private kosanPlantScatterMounts: { group: THREE.Group; scale: number }[] = [];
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
    pecelPhase: StreetWalkerEntity['pecelPhase'];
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
  private drySeasonLitter!: DrySeasonLitter;
  /** Material atap genteng, teras, & pagar yang ikut basah saat hujan. */
  private readonly rainWetExtMats: THREE.MeshStandardMaterial[] = [];
  private roadMat: THREE.MeshStandardMaterial | null = null;
  private yardFloorMat: THREE.MeshStandardMaterial | null = null;
  private yardBMat: THREE.MeshStandardMaterial | null = null;
  private get isRaining(): boolean {
    return this.weatherSky.isRaining;
  }
  private readonly roomFrontKit = new CozyRoomFront();
  private cozyWindowMats: THREE.MeshStandardMaterial[] = [];
  private porchBulbMats: THREE.MeshStandardMaterial[] = [];
  private rightFenceMesh!: THREE.Mesh;
  private gateSignMesh!: THREE.Mesh;
  /** Plang kosan sudah dicat rapi? (false = papan kayu lapuk warisan kos lama). */
  private syncYardPaint?: (painted: boolean) => void;
  private gateSignPainted = false;
  private gateSignThemeId: string | null = null;
  private gateSignStyleKey = '';
  /** Tema kos yang dipakai kain spanduk "TERIMA KOS" (awal: palet klasik). */
  private gateBannerThemeId = 'klasik';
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
  /** Titik cahaya lampu jalan di tengah aspal depan kos (diisi modul streetLamps). */
  private streetLamps: THREE.PointLight[] = [];
  /** Material piringan pendar tanah lampu jalan (diisi modul streetLamps). */
  private streetLampGlowMats: THREE.MeshBasicMaterial[] = [];
  private shadowDirty = true;
  private lastShadowSunX = -999;
  private lastShadowSunY = -999;
  private animFrameCounter = 0;
  private dynamicColliderPool: AABB[] = [];
  private lastWalkerRotateAt = 0;
  private clouds = new CloudSystem();
  private rooms: RoomVisuals[] = [];
  private furnitureBase = new Map<number, {
    mesh: Partial<Record<FurnitureType, { x: number; y: number; z: number; ry: number }>>;
    slot: Partial<Record<FurnitureType, { x: number; y: number; z: number; ry: number }>>;
    coll: { ref: AABB; minX: number; maxX: number; minZ: number; maxZ: number }[];
  }>();
  /** Interior Rumah Juragan (kamar pribadi pemilik kos) — tersembunyi sampai pemain masuk. */
  private readonly ownerRoomAssets = new OwnerRoomAssets(undefined, () => { this.shadowDirty = true; });
  private ownerRoomScene = new OwnerRoomScene(undefined, undefined, this.ownerRoomAssets);
  private readonly ownerRoomEffects = new THREE.Group();
  private get ownerRoomActive() { return this.scene.inOwnerRoom; }
  private readonly ownerRoomBackdrop = new THREE.Color(0xe5ddcf);
  private readonly outdoorFog = new THREE.Fog(0x9bd6f2, 28, 78);

  private wifiLedMat!: THREE.MeshStandardMaterial;
  private wifiAlertSprite!: THREE.Sprite;
  private trashMeshes = new Map<string, THREE.Group>();

  private prospectiveRig: AnimatedFbxCharacter | null = null;
  private prospectiveId: string | null = null;
  private prospectiveGlb: { url: string; height: number } | null = null;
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
  /** Detak jam dinding teras (volume 0..1) saat menit in-game berganti & pemain dekat jam. */
  public onClockTick: ((volume: number) => void) | null = null;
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

  /** Keramaian jalan (pejalan kaki, kendaraan, laju) — target dihitung saat jam/cuaca berubah,
   *  lalu level aktif digeser halus (approach) setiap frame agar tidak melompat. */
  private readonly streetCrowdLevels: StreetCrowdLevels = {
    phase: 'midday',
    pedestrianDensity: 0,
    trafficDensity: 1,
    trafficSpeedMultiplier: 1,
  };
  private readonly streetCrowdTargets: StreetCrowdLevels = {
    phase: 'midday',
    pedestrianDensity: 1,
    trafficDensity: 1,
    trafficSpeedMultiplier: 1,
  };
  private streetCrowdHour = -1;
  private streetCrowdRain = false;
  /** Skala efek visual dari preset grafis aktif (weatherParticleScale 0.45..1). */
  private fxPresetScale = 1;
  /** Skala liveliness kupu-kupu dasar (sebelum dikali skala preset grafis). */
  private gardenLivelinessBase = 0;
  /** Skala kupu-kupu taman terakhir yang sudah diterapkan (cache agar tidak menulis tiap sync). */
  private gardenLifeScaleCache = -1;

  private skyDomeMat!: THREE.ShaderMaterial;

  static async create(incremental: boolean, completed?: (count: number, total: number) => void): Promise<KosWorld> {
    const world = new KosWorld();
    try {
      await buildWorldStages([
        () => world.buildLandscape(),
        () => world.buildHousing(),
        () => world.buildYardAndProps(),
        () => world.buildHomeAndTerrace(),
        () => world.buildScenery(),
        () => world.buildStreetLife(),
        () => world.buildWeatherAndInteraction(),
      ], incremental ? yieldWorldFrame : undefined, completed);
      world.shadowVolume = new KosShadowVolume(world.sunLight, world.scene, world.playerRoot);
      world.instances = new KosInstancePass(world.scene, [
        world.sideBusinessGroup, world.ownerRoomScene.group, world.playerRoot,
        ...world.trafficVehicles.map(slot => slot.group),
      ], world.shadowVolume, world.rooms);
      return world;
    } catch (error) {
      world.dispose();
      throw error;
    }
  }

  private constructor() {
    this.scene = new KosScene();
    this.treeBatches = new KosTreeBatches(this.scene);
    this.kosanPlantScatter = new SeasonalPlantScatter(this.scene, 'kosan', this.treeBatches);
    this.sultanFx = new SultanThemeFx(this.scene);
    this.atmosphereFx = new WorldAtmosphereFx(this.scene);
    this.scene.background = this.weatherSky.currentSky;
    this.scene.fog = this.outdoorFog;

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
        // Bulan ikut jam in-game (terbit sore, terbenam pagi) & sebaran bintang berputar pelan.
        moonDir: { value: new THREE.Vector3(-0.415, 0.545, -0.728).normalize() },
        starTwist: { value: new THREE.Vector2(1.0, 0.0) },
        lightningDir: { value: new THREE.Vector3(0, 1, -0.2).normalize() },
        lightningPower: { value: 0 },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          // Keep sky at the far plane without increasing draw distance on Hemat.
          vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
          gl_Position = clip.xyww;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform float sunStrength;
        uniform vec3 moonDir;
        uniform vec2 starTwist;
        uniform vec3 lightningDir;
        uniform float lightningPower;
        varying vec3 vPos;
        void main() {
          float vLen = length(vPos);
          vec3 dir = vLen > 1e-5 ? vPos / vLen : vec3(0.0, 1.0, 0.0);
          float h = clamp(dir.y, 0.0, 1.0);
          float hSafe = max(h, 1e-4);
          vec3 col = mix(horizonColor, topColor, pow(hSafe, 0.54));
          // Pita kabut atmosfer halus di dekat cakrawala + pendar Mie di sekitar matahari
          // Guard pow(0.0, y) agar tidak menghasilkan NaN pada GPU Metal/Adreno/Mali.
          float horizonBand = exp(-h * 7.5);
          float sd = max(dot(dir, sunDir), 0.0);
          float sdSafe = max(sd, 1e-4);
          float sdMask = step(1e-4, sd);
          col += horizonColor * horizonBand * 0.14 * (0.35 + 0.65 * sunStrength);
          col += vec3(1.0, 0.94, 0.80) * (pow(sdSafe, 128.0) * sdMask) * 1.45 * sunStrength;
          col += vec3(1.0, 0.86, 0.64) * (pow(sdSafe, 10.0) * sdMask) * 0.28 * sunStrength;
          col += vec3(1.0, 0.78, 0.52) * (pow(sdSafe, 3.0) * sdMask) * horizonBand * 0.22 * sunStrength;
          // Bintang malam halus + cakram Bulan & halo lembut (0 VRAM ekstra, guard anti-NaN Metal/Adreno)
          float skyLuma = dot(topColor, vec3(0.299, 0.587, 0.114));
          float nightMask = smoothstep(0.18, 0.04, skyLuma) * smoothstep(0.12, 0.45, h) * (1.0 - clamp(sunStrength, 0.0, 1.0));
          if (nightMask > 0.01) {
            // Sebaran bintang berputar pelan mengikuti jam malam (starTwist = cos/sin).
            vec2 starPlane = dir.xz / (dir.y + 0.18);
            vec2 starRot = vec2(
              starPlane.x * starTwist.x - starPlane.y * starTwist.y,
              starPlane.x * starTwist.y + starPlane.y * starTwist.x
            );
            vec2 starUv = floor(starRot * 120.0);
            float starHash = fract(sin(dot(starUv, vec2(127.1, 311.7))) * 43758.5453);
            float star = step(0.9965, starHash) * (0.55 + 0.45 * fract(starHash * 19.3));
            col += vec3(0.88, 0.93, 1.0) * star * nightMask * 0.9;
            float md = max(dot(dir, moonDir), 0.0);
            float mdSafe = max(md, 1e-4);
            float mdMask = step(1e-4, md);
            float moonDisc = smoothstep(0.9982, 0.9989, md);
            float moonHalo = (pow(mdSafe, 26.0) * mdMask) * 0.34 + (pow(mdSafe, 6.0) * mdMask) * 0.08;
            col += (vec3(0.96, 0.97, 1.0) * moonDisc * 1.15 + vec3(0.76, 0.86, 1.0) * moonHalo) * nightMask;
          }
          // Redupkan bagian bawah cakrawala secara halus agar menyatu dengan fog tanah
          if (dir.y < 0.0) {
            col = mix(col, horizonColor * 0.78, clamp(-dir.y * 4.0, 0.0, 1.0));
          }
          float ld = max(dot(dir, lightningDir), 0.0);
          float ldSafe = max(ld, 1e-4);
          float ldMask = step(1e-4, ld);
          col += vec3(0.78, 0.86, 1.0) * (pow(ldSafe, 22.0) * ldMask * 1.8 + 0.22) * lightningPower;
          col = clamp(col, vec3(0.0), vec3(4.0));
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
    this.sunLight.shadow.bias = -0.00025;
    this.sunLight.shadow.normalBias = 0.028;
    this.sunLight.shadow.radius = 3.5;
    this.scene.add(this.sunLight);
    installSunShadowTarget(this.scene, this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0xaac8e8, 0.14);
    this.fillLight.position.set(-16, 14, -12);
    this.scene.add(this.fillLight);

    this.streetLight = new THREE.PointLight(0xffcf77, 0, 24, 1);
    this.streetLight.position.set(-7.2, 4.25, 7.26);
    this.scene.add(this.streetLight);
    // Halo tiang lampu jalan (termasuk yang di seberang) didaftarkan modul streetLamps.

    // Player root group; populated via setPlayerAppearance()
    this.playerRoot.position.set(0, 0, 2.8);
    this.playerRoot.rotation.y = Math.PI;
    this.scene.add(this.playerRoot);
    this.ensurePlayerHandProps();

  }

  private buildLandscape(): void {
    this.buildEnvironment();
    this.drySeasonLitter = new DrySeasonLitter(this.scene, [[-6.9, 0.022, 4.7], [6.6, 0.022, 4.8], [-5.8, 0.022, 2.4]]);
  }

  private buildHousing(): void {
    // Lampu taman dibuat sekali sebelum bangunan taman/kolam (kaca lampu taman memakai material bersama).
    this.gardenLamps = buildGardenLamps(this.scene, this.isMobileGpu);
    this.buildKosBuilding();
    // Tutup salju di genteng Blok A (Lt.1/Lt.2) & Blok B (Lt.1/Lt.2); ikut naik bersama atapnya.
    // Untaian lampu hias di tepi atap teras (menyala & berkelip pelan saat malam, tampil setelah dibeli di Toko).
    this.terraceStringLights = buildTerraceStringLights(this.roofGroup);
    // Lonceng angin kecil di tiang teras (tersembunyi sampai dibeli di Toko).
    this.terraceWindChime = buildTerraceWindChime(this.scene);
    // Pot gantung di balok teras (tersembunyi sampai dibeli di Toko).
    this.terraceHangingPot = buildTerraceHangingPot(this.scene);
    this.collectRainWetGroup(this.blockBRoof);
  }

  private buildHomeAndTerrace(): void {
    // Rumah Juragan: interior hangat (ditampilkan saat masuk) + gerbang rumah seberang
    // jalan di samping Warung Bu Dewi.
    this.ownerRoomScene.group.add(this.ownerRoomEffects);
    deferHiddenVisual(this.ownerRoomScene.group);
    this.scene.add(this.ownerRoomScene.group);
    for (const obj of this.ownerRoomScene.getInteractables()) this.interactables.push(obj);
    // Load without blocking the title screen. Swap only while the owner room is hidden,
    // so edit-mode pointer maps, sleep and desk interaction retain stable object identities.
    void this.ownerRoomAssets.load();
    buildOwnerHomeEntrance(this.scene, this.interactables);
    // Papan pengumuman kecil di dinding teras (dibuat sekali, teks diperbarui saat pengingat berubah).
    this.noticeBoard = buildTerraceNoticeBoard(this.scene, this.interactables);
    // Jam dinding teras: dial digambar sekali, jarum hanya diputar saat menit in-game berubah.
    this.terraceWallClock = buildTerraceWallClock(this.scene);
    // Papan prakiraan cuaca kecil di samping jam dinding (satu tekstur kanvas, diperbarui saat jam/hari berubah).
    this.terraceWeatherBoard = buildTerraceWeatherBoard(this.scene);
  }

  private buildScenery(): void {
    this.loadRealisticProps();
    this.seasonalFoliage.init(this.scene);
    this.buildClouds();
  }

  private buildWeatherAndInteraction(): void {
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
      this.playerRig.dispose?.();
      this.playerRig = null;
    }
    return quaterniusChars
      .createAsync(quaterniusOptsFromPlayer(appearance))
      .then((char) => {
        if (reqId !== this.playerReqId) {
          char.dispose?.();
          return;
        }
        if (this.playerRig) {
          this.playerRoot.remove(this.playerRig.group);
          this.playerRig.dispose?.();
        }
        this.playerRig = char;
        this.playerRoot.add(char.group);
        char.setSleepPose?.(this.playerSleepSit, this.playerSleepLie);
        char.setCarrying(this.playerCarryingProp);
        char.setFishingPose?.(this.playerFishingPose, this.playerFishingTension);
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

  public getProspectiveGlb(): { url: string; height: number } | null {
    return this.prospectiveGlb;
  }

  public setTalkingTenantRoom(roomIndex: number | null) {
    this.talkingTenantRoomIndex = roomIndex;
  }

  private reservedPlayerSeat?: [number, number, number];

  public setPlayerSitting(sitting: boolean, seat?: [number, number, number]) {
    if (!sitting || seat) this.reservedPlayerSeat = seat;
    this.playerRig?.setSitting(sitting);
  }

  private playerSleepSit = 0;
  private playerSleepLie = 0;

  /** Pose tidur prosedural rig pemain (duduk di tepi kasur → telentang rileks). */
  public setPlayerSleepPose(sitBlend: number, lieBlend: number) {
    this.playerSleepSit = sitBlend;
    this.playerSleepLie = lieBlend;
    this.playerRig?.setSleepPose?.(sitBlend, lieBlend);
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
    if (includePlayer && this.reservedPlayerSeat) {
      seats.push(this.reservedPlayerSeat);
    } else if (includePlayer && this.playerRig?.isSitting) {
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

  private playerFishingPose: FishingPose | null = null;
  private playerFishingTension = 0;

  /** Pose memancing pemain di dermaga Lahan Kiri (null = kembali berdiri biasa). */
  public setPlayerFishingPose(pose: FishingPose | null, tension = 0) {
    this.playerFishingPose = pose;
    this.playerFishingTension = Number.isFinite(tension) ? tension : 0;
    this.playerRig?.setFishingPose?.(pose, this.playerFishingTension);
  }

  public updatePlayerRigOnly(dt: number): void {
    if (!this.playerRig) return;
    this.playerRig.group.rotation.x = 0;
    this.playerRig.update(dt);
  }

  private graphicsPreset: GraphicsPresetId = 'standar';
  private roomCullDistSq = 196;
  /** Ambang jarak animasi penghuni penuh & setengah laju (ikut preset grafis). */
  private tenantAnimNearDist = 11;
  private tenantAnimMidDist = 20;
  /** Efek cuaca visual (hujan/salju/kilat) boleh digambar? (OPT-40) */
  private weatherFxEnabled = true;

  /**
   * Matikan/nyalakan efek cuaca visual (OPT-40). Mekanik tetap sama — hanya hujan,
   * salju, & kilat yang disembunyikan supaya GPU hemat di perangkat lemah.
   */
  public setWeatherFxEnabled(enabled: boolean) {
    this.weatherFxEnabled = enabled;
    this.rain.setEnabled(enabled);
    this.rainWetness.setEnabled(enabled);
    if (!enabled) {
      // Opsi efek cuaca OFF: bersihkan kilatan petir yang sedang menyala di langit.
      this.lightningStorm.reset();
      this.weatherSky.applyLightning(this.getWeatherSkyHost(), 0, 0, 1, 0);
    }
  }

  /** Terapkan salah satu dari 3 preset grafis (hemat / standar / tinggi) tanpa menurunkan pixelRatio. */
  public setGraphicsPreset(preset: GraphicsPresetId) {
    this.graphicsPreset = preset;
    const cfg = GRAPHICS_PRESETS[preset];
    this.roomCullDistSq = cfg.roomCullDistSq;
    this.tenantAnimNearDist = cfg.tenantAnimNearDist;
    this.tenantAnimMidDist = cfg.tenantAnimMidDist;
    this.fxPresetScale = cfg.weatherParticleScale;
    this.rain.setDensityScale(cfg.weatherParticleScale);
    this.applyPresetScaledLiveliness();
    this.streetWalkers.forEach((w, idx) => {
      if (idx >= cfg.maxStreetWalkers) w.rig.group.visible = false;
    });
    // updateTrafficSystem menerapkan batas preset tanpa membangunkan kendaraan yang diparkir.
    this.sunLight.castShadow = cfg.shadowsEnabled;
    if (cfg.shadowsEnabled && cfg.shadowMapSize > 0) {
      const targetSize = this.isMobileGpu ? Math.min(cfg.shadowMapSize, 1024) : cfg.shadowMapSize;
      if (this.sunLight.shadow.mapSize.x !== targetSize || this.sunLight.shadow.mapSize.y !== targetSize) {
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
        this.sunLight.shadow.mapSize.set(targetSize, targetSize);
      }
    }
    this.shadowDirty = true;
  }

  /** Toggle lightweight graphics preset (kompatibilitas lama -> memetakan ke preset 'hemat' / 'standar'). */
  public setGraphicsLite(lite: boolean) {
    this.setGraphicsPreset(lite ? 'hemat' : 'standar');
  }

  public getGraphicsPreset(): GraphicsPresetId {
    return this.graphicsPreset;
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

  public isLaundryStaffAtTarget(customerId?: string | null): boolean {
    if (customerId) {
      const v = this.laundryCustomerVisuals.get(customerId);
      if (v && Math.hypot(v.root.position.x - v.targetX, v.root.position.z - v.targetZ) > 0.15) return false;
    }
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
  public playConstructionAnimation(kind: ConstructionKind, durationSec?: number): ConstructionCameraTarget {
    return triggerConstructionAnimation(
      {
        scene: this.scene,
        construction: this.construction,
        starterWallMat: this.starterWallMat,
        starterRoofMat: this.starterRoofMat,
        fasadMewahGroup: this.fasadMewahGroup,
        tamanMewahGroup: this.tamanMewahGroup,
        kolamMewahGroup: this.kolamMewahGroup,
        rakSepatuGroup: this.rakSepatuGroup,
        dispenserGroup: this.dispenserGroup,
        secondFloorGroup: this.secondFloorGroup,
        roofGroup: this.roofGroup,
        blockBSecondFloorGroup: this.blockBSecondFloorGroup,
        blockBRoof: this.blockBRoof,
        elevatorGroup: this.elevatorGroup,
        sideBusinessGroup: this.sideBusinessGroup,
        blockBGroup: this.blockBGroup,
      },
      kind,
      durationSec
    );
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
    // Rig mengabaikan gestur saat berjalan, termasuk ketika joystick masih ditahan.
    if (isStationaryGesture(gesture)) this.setPlayerWalking(false);
    this.playerRig?.playGesture?.(gesture, duration);
  }

  public isPlayerMovementLocked(): boolean {
    return this.playerHandPropTimer > 0 || isStationaryGesture(this.playerRig?.activeGesture);
  }

  private _transientResetHost: TransientResetHost | null = null;

  /** Reset semua aktor sementara — isinya di `./transientReset.ts`. */
  public resetTransientActors() {
    let host = this._transientResetHost;
    if (!host) {
      const self = this;
      host = {
        scene: this.scene,
        get pakRtReqId() { return self.pakRtReqId; },
        set pakRtReqId(v) { self.pakRtReqId = v; },
        get nightGuestReqId() { return self.nightGuestReqId; },
        set nightGuestReqId(v) { self.nightGuestReqId = v; },
        get ojolReqId() { return self.ojolReqId; },
        set ojolReqId(v) { self.ojolReqId = v; },
        get prospectiveId() { return self.prospectiveId; },
        set prospectiveId(v) { self.prospectiveId = v; },
        get nightGuestSpawning() { return self.nightGuestSpawning; },
        set nightGuestSpawning(v) { self.nightGuestSpawning = v; },
        get ojolSpawning() { return self.ojolSpawning; },
        set ojolSpawning(v) { self.ojolSpawning = v; },
        get movingInTenant() { return self.movingInTenant; },
        set movingInTenant(v) { self.movingInTenant = v; },
        get departingProspective() { return self.departingProspective; },
        set departingProspective(v) { self.departingProspective = v; },
        get prospectiveRig() { return self.prospectiveRig; },
        set prospectiveRig(v) { self.prospectiveRig = v; },
        get prospectiveBadge() { return self.prospectiveBadge; },
        set prospectiveBadge(v) { self.prospectiveBadge = v; },
        get departingOjol() { return self.departingOjol; },
        set departingOjol(v) { self.departingOjol = v; },
        get ojolRig() { return self.ojolRig; },
        set ojolRig(v) { self.ojolRig = v; },
        get ojolBadge() { return self.ojolBadge; },
        set ojolBadge(v) { self.ojolBadge = v; },
        get ojolPkgBox() { return self.ojolPkgBox; },
        set ojolPkgBox(v) { self.ojolPkgBox = v; },
        get ojolScooter() { return self.ojolScooter; },
        set ojolScooter(v) { self.ojolScooter = v; },
        get departingNightGuest() { return self.departingNightGuest; },
        set departingNightGuest(v) { self.departingNightGuest = v; },
        get nightGuestRig() { return self.nightGuestRig; },
        set nightGuestRig(v) { self.nightGuestRig = v; },
        get pakRtRig() { return self.pakRtRig; },
        set pakRtRig(v) { self.pakRtRig = v; },
        get pakRtBadge() { return self.pakRtBadge; },
        set pakRtBadge(v) { self.pakRtBadge = v; },
        get pakRtPhase() { return self.pakRtPhase; },
        set pakRtPhase(v) { self.pakRtPhase = v; },
        get rivalSomadRig() { return self.rivalSomadRig; },
        set rivalSomadRig(v) { self.rivalSomadRig = v; },
        get rivalSomadSpawning() { return self.rivalSomadSpawning; },
        set rivalSomadSpawning(v) { self.rivalSomadSpawning = v; },
        get departingRivalSomad() { return self.departingRivalSomad; },
        set departingRivalSomad(v) { self.departingRivalSomad = v; },
        removeInteractable: (obj) => this.removeInteractable(obj),
      };
      this._transientResetHost = host;
    }
    resetTransientActorsState(host);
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
    deferHiddenVisual(root);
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
      this.playPlayerGesture(gesture, duration);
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

  /** Mulai cutscene Pak RT (muat rig & jalan mendekat) — isinya di `./pakRtIntroSystem.ts`. */
  public startPakRtIntro(onArrived: () => void, atGate = false) {
    startPakRtIntroState(this.getPakRtIntroHost(), onArrived, atGate);
  }

  public playPakRtGesture(gesture: CharacterGesture, duration = 1.1) {
    this.pakRtRig?.playGesture?.(gesture, duration);
  }

  public getPetCatPos(): THREE.Vector3 | null {
    return this.petCatGroup ? this.petCatGroup.getWorldPosition(new THREE.Vector3()) : null;
  }

  public feedPetCat() {
    if (this.petCatGroup && !this.yardCat) this.petCatGroup.userData.mealPending = true;
    else this.triggerPetHappy('cat');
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
      // Prolog dilewati sebelum rig selesai dimuat: batalkan callback/rig yang tertunda.
      this.pakRtReqId++;
      this.pakRtPhase = 'done';
      this.pakRtOnArrived = null;
      onLeft();
      return;
    }
    this.pakRtPhase = 'leaving_sidestep';
    this.pakRtOnLeft = onLeft;
    this.pakRtLeftNotified = false;
    this.pakRtRig.setWalking(true);
  }

  public nearbyCompanionIndex(index: number): number {
    return nearbyCompanion(this.rooms, index);
  }

  public nearbyResidentIndex(player: THREE.Vector3): number {
    return nearbyResident(this.rooms, player);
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
    this.prospectiveGlb = null;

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
    this.feedback.spawn(this.scene, pos, kind, this.isMobileGpu, this.fxPresetScale);
  }

  /** Kilau kecil di halaman saat semua tugas harian tuntas (sekali per hari, titik tetap tanpa alokasi). */
  public spawnYardCelebrationSparkles() {
    for (let i = 0; i < YARD_CELEBRATION_SPOTS.length; i++) {
      this.spawnFeedbackBurst(YARD_CELEBRATION_SPOTS[i], 'sparkle');
    }
  }

  public spawnPlayerFeedback(kind: FeedbackBurstKind) {
    this.feedback.spawn(this.scene, this.playerRoot.position, kind, this.isMobileGpu, this.fxPresetScale);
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
  private readonly matCache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly normalScaleCache = new Map<number, THREE.Vector2>();
  private vipBedFloorTex: THREE.Texture | null = null;
  /** Tema kos aktif untuk warna sprei (klasik/minimalis/industrial/japandi/sultan). */
  private bedSheetTheme = 'klasik';
  /** Semua material sprei yang dibuat, supaya warnanya ikut berganti saat tema kos berubah. */
  private readonly bedSheetMats: { mat: THREE.MeshStandardMaterial; roomIdx: number; role: SheetRole }[] = [];
  private isMobileGpu =
    (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) ||
    (typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
  private isAndroidGpu =
    typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

  private getNormalScale(scale: number): THREE.Vector2 {
    let v = this.normalScaleCache.get(scale);
    if (!v) {
      v = new THREE.Vector2(scale, scale);
      this.normalScaleCache.set(scale, v);
    }
    return v;
  }

  private mat(
    color: number,
    roughness = 0.78,
    map?: THREE.Texture,
    mutable = false
  ): THREE.MeshStandardMaterial {
    const cacheKey = mutable ? '' : `${color}|${roughness}|${map ? map.uuid : ''}`;
    if (!mutable) {
      const cached = this.matCache.get(cacheKey);
      if (cached) return cached;
    }
    // Material polos (tanpa tekstur dari pemanggil) tetap diberi tekstur detail mikro prosedural
    // yang netral & kontras rendah, supaya permukaannya tidak terlihat seperti plastik datar.
    const detailKind = pickDetailKind(roughness);
    const surfaceMap = map ?? getDetailTexture(detailKind);
    if (this.isAndroidGpu) {
      // Fast Lambert shader on Android GPUs (3x-4x faster fragment throughput on Adreno 610/Mali, same crisp colors & textures!)
      const lambertParams: THREE.MeshLambertMaterialParameters = { color, map: surfaceMap };
      const out = new THREE.MeshLambertMaterial(lambertParams) as unknown as THREE.MeshStandardMaterial;
      if (!mutable) {
        out.userData.shared = true;
        registerKosSurface(out);
        this.matCache.set(cacheKey, out);
      }
      return out;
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
      map && map.userData?.relief === true && !this.isMobileGpu
        ? getPatternNormalTexture(map, map.userData?.reliefInvert === true)
        : null;
    if (patternNormal) {
      params.normalMap = patternNormal;
      params.normalScale = this.getNormalScale(0.55);
    } else {
      const normalScale = detailNormalScale(detailKind);
      params.normalMap = getDetailNormalTexture(detailKind);
      params.normalScale = this.getNormalScale(normalScale);
    }

    // Di iOS/iPad (mobile non-Android), hemat 2 texture sampler per fragmen pada material polos
    // dengan tetap memakai scalar roughness & metalness + map + normalMap.
    if (!this.isMobileGpu) {
      // Tambahkan roughness map: jika ada tekstur pola dunia (genteng, bata, ubin, kayu),
      // pakai roughness map turunan pola supaya nat/celah lebih kasar daripada permukaan ubin/kayu.
      const patternRoughness =
        patternNormal && map
          ? getPatternRoughnessTexture(map, map.userData?.reliefInvert === true)
          : null;
      const roughnessTex = patternRoughness ?? getDetailRoughnessTexture(detailKind);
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
    }

    const out = new THREE.MeshStandardMaterial(params);
    if (!mutable) {
      out.userData.shared = true;
      registerKosSurface(out);
      this.matCache.set(cacheKey, out);
    }
    return out;
  }

  /** Material sprei bermotif: warna dari palet tema kos aktif, motif dari nomor kamar. */
  private bedSheetMaterial(roomIndex: number, role: SheetRole, roughness = 0.85): THREE.MeshStandardMaterial {
    const palette = sheetPaletteForTheme(this.bedSheetTheme);
    const mat = this.mat(
      sheetRoleColor(palette, role),
      roughness,
      getSheetPatternTexture(sheetPatternForRoom(roomIndex)),
      true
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

  /** Disables shadow casting on small static decor meshes across mobile (<0.75m) & desktop (<0.45m); characters keep their shadows. */
  public pruneMobileShadowCasters() {
    const minRadius = this.isMobileGpu ? 0.75 : 0.45;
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
      if (radius < minRadius) o.castShadow = false;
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
    // Skip shadow casting for tiny decor/trim boxes (<1.5m mobile, <0.45m desktop) to slash shadow-pass draw calls
    const minShadowDim = this.isMobileGpu ? 1.5 : 0.45;
    mesh.castShadow = castShadow && Math.max(w, h, d) >= minShadowDim;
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
      get yardFloorMat() { return self.yardFloorMat; },
      set yardFloorMat(v) { self.yardFloorMat = v; },
      get laundryExpansionLotGroup() { return self.laundryExpansionLotGroup; },
      set laundryExpansionLotGroup(v) { self.laundryExpansionLotGroup = v; },
      get neighborRoofSnowCaps() { return self.neighborRoofSnowCaps; },
      set neighborRoofSnowCaps(v) { self.neighborRoofSnowCaps = v; },
      get neighborRoofRunoff() { return self.neighborRoofRunoff; },
      set neighborRoofRunoff(v) { self.neighborRoofRunoff = v; },
      porchBulbMats: this.porchBulbMats,
      porchLights: this.porchLights,
      streetLamps: this.streetLamps,
      streetLampGlowMats: this.streetLampGlowMats,
      nightLampHalos: this.nightLampHalos,
      isMobileGpu: this.isMobileGpu,
      cozyWindowMats: this.cozyWindowMats,
      tvWindowMats: this.tvWindowMats,
      addRainWetExt: (mat) => self.addRainWetExt(mat),
      mat: (color, roughness, map, mutable?: boolean) => this.mat(color, roughness, map, mutable),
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
    this.swayTrees.push({ group: g, phase: x * 0.73 + z * 0.41 });
    this.colliders.push({
      minX: x - 0.38 * scale,
      maxX: x + 0.38 * scale,
      minZ: z - 0.38 * scale,
      maxZ: z + 0.38 * scale,
      floor: 1,
    });

    this.scene.add(g);
  }

  /** Detail kos terbengkalai (Stage 1) & renovasi rapi (Stage 2) — isinya di `./starterKumuhBuilder.ts`. */
  private buildStarterKumuhDetails() {
    const self = this;
    this.starterWeeds = buildStarterKumuhDetailsGroup({
      scene: this.scene,
      interactables: this.interactables,
      starterKumuhGroup: this.starterKumuhGroup,
      starterRenovatedGroup: this.starterRenovatedGroup,
      get starterWallMat() { return self.starterWallMat; },
      get starterVerandaMat() { return self.starterVerandaMat; },
      get starterAbandonedWallTex() { return self.starterAbandonedWallTex; },
      set starterAbandonedWallTex(v) { self.starterAbandonedWallTex = v; },
      get starterCleanVerandaTex() { return self.starterCleanVerandaTex; },
      set starterCleanVerandaTex(v) { self.starterCleanVerandaTex = v; },
      get starterAbandonedVerandaTex() { return self.starterAbandonedVerandaTex; },
      set starterAbandonedVerandaTex(v) { self.starterAbandonedVerandaTex = v; },
      mat: (color, roughness, map, mutable?: boolean) => this.mat(color, roughness, map, mutable),
      addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
        this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
    });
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
      mat: (color, roughness, map, mutable?: boolean) => self.mat(color, roughness, map, mutable),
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
    const steelMat = this.mat(0x20493e, 0.45);
    const marbleMat = this.mat(0xf8fafc, 0.22);
    const goldMat = this.mat(0xc59450, 0.41);
    const teakMat = this.mat(0xa3653c, 0.57);
    const ledStripMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });
    const floor2Y = 3.18;
    this.buildCheapUpgrades(floor2Y);
    this.buildGardenPonds(wallCream, woodMat, darkWoodMat, roofTileMat);
    this.buildLuxuryFacade(steelMat, marbleMat, goldMat, teakMat, ledStripMat);
    this.buildFloor2BlockA(wallCream, woodMat, darkWoodMat, steelMat, floor2Y);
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
    const self = this;
    const {
      wallMat,
      leftWallMesh,
      rightWallMesh,
      backWallMesh,
      bathDoorPivot,
      isVipB,
      bedExt,
      divZ,
      bathCenterZ,
      backZ,
    } = buildRoomShellAndBathroom(
      {
        isAndroidGpu: this.isAndroidGpu,
        get vipBedFloorTex() { return self.vipBedFloorTex; },
        set vipBedFloorTex(v) { self.vipBedFloorTex = v; },
        interactables: this.interactables,
        colliders: this.colliders,
        mat: (color, roughness, map, mutable) => this.mat(color, roughness, map, mutable),
        addBox: (w, h, d, x, y, z, material, p, castShadow, receiveShadow) =>
          this.addBox(w, h, d, x, y, z, material, p, castShadow, receiveShadow),
      },
      { cx, idx, roomNum, parent, baseY, addColliders, floor, block }
    );

    const { indoorDetails, frontWallGroup, doorPivot, doorSandals, ceilingLight, bulbMesh, bulbMat, bathLight, bathBulbMat, darknessBox, leakPuddle, leakDropsGroup, leakDrops, brokenAlertSprite, statusIndicator } = this.buildRoomFront(cx, idx, roomNum, wallCream, parent, baseY, isVipB, bathCenterZ, addColliders, floor, block);

    this.buildRoomVipExtras(cx, baseY, divZ, backZ, isVipB, indoorDetails, floor, addColliders);
    const { furnitureMeshes, slotMeshes, fanBlades } = this.buildRoomFurniture(cx, idx, baseY, divZ, bedExt, isVipB, parent, darkWoodMat, woodMat, backZ, addColliders, floor, block);
    this.roomAmbient.mount(parent, indoorDetails, cx, baseY, divZ);
    this.buildRoomDecor(cx, idx, baseY, divZ, parent, darkWoodMat, furnitureMeshes, slotMeshes);

    const rv: RoomVisuals = {
      roomId: roomNum,
      floor,
      block,
      centerX: cx,
      baseY,
      wallMat,
      currentPaint: 'krem',
      frontWallGroup,
      indoorDetails,
      backWallMesh,
      leftWallMesh,
      rightWallMesh,
      door: { pivot: doorPivot, targetAngle: 0, currentAngle: 0 },
      bathDoor: { pivot: bathDoorPivot, targetAngle: 0, currentAngle: 0 },
      doorSandals,
      ceilingLight,
      bulbMesh,
      bulbMat,
      bathLight,
      bathBulbMat,
      darknessBox,
      leakPuddle,
      leakDropsGroup,
      leakDrops,
      brokenAlertSprite,
      statusIndicator,
      furnitureMeshes,
      slotMeshes,
      fanBlades,
      tenantRig: null,
      tenantBadge: null,
    };
    for (const group of Object.values(furnitureMeshes)) markRoomInterior(group);
    this.rooms.push(rv);
    this.captureFurnitureBase(idx, rv);
  }

  private buildRoomVipExtras(cx: number, baseY: number, divZ: number, backZ: number, isVipB: boolean, parent: THREE.Object3D, floor: 1 | 2, addColliders: boolean) {
    buildRoomVipExtrasGroup(
      {
        isMobileGpu: this.isMobileGpu,
        colliders: this.colliders,
        mat: (color, roughness, map, mutable?: boolean) => this.mat(color, roughness, map, mutable),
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
      tenantKit: this.tenantKit,
      roomFrontKit: this.roomFrontKit,
      mat: (color, roughness, map, mutable?: boolean) => this.mat(color, roughness, map, mutable),
      sheetMat: (roomIndex, role, roughness) => this.bedSheetMaterial(roomIndex, role, roughness),
      addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
        this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
      createSlotBox: (x, y, z, w, h, d, roomIndex, slotType, label, parent) =>
        this.createSlotBox(x, y, z, w, h, d, roomIndex, slotType, label, parent),
    };
  }

  private buildRoomFront(cx: number, idx: number, roomNum: number, wallCream: THREE.Material, parent: THREE.Object3D, baseY: number, isVipB: boolean, bathCenterZ: number, addColliders: boolean, floor: 1 | 2, block: 'A' | 'B') {
    return buildRoomFrontGroup(this.getRoomInteriorHost(), cx, idx, roomNum, wallCream, parent, baseY, isVipB, bathCenterZ, addColliders, floor, block);
  }

  private buildRoomFurniture(cx: number, idx: number, baseY: number, divZ: number, bedExt: number, isVipB: boolean, parent: THREE.Object3D, darkWoodMat: THREE.Material, woodMat: THREE.Material, backZ: number, addColliders: boolean, floor: 1 | 2, block: 'A' | 'B') {
    return buildRoomFurnitureGroup(this.getRoomInteriorHost(), cx, idx, baseY, divZ, bedExt, isVipB, parent, darkWoodMat, woodMat, backZ, addColliders, floor, block);
  }

  private buildRoomDecor(cx: number, idx: number, baseY: number, divZ: number, parent: THREE.Object3D, darkWoodMat: THREE.Material, furnitureMeshes: Record<FurnitureType, THREE.Group>, slotMeshes: Record<FurnitureType, THREE.Mesh>) {
    buildRoomDecorGroup(this.getRoomInteriorHost(), cx, idx, baseY, divZ, parent, darkWoodMat, furnitureMeshes, slotMeshes);
  }

  /** Upgrade murah awal (rak sepatu, keset, dispenser, jemuran) — isinya di `./cheapUpgradesBuilder.ts`. */
  private buildCheapUpgrades(floor2Y: number) {
    buildCheapUpgradesGroup(
      {
        scene: this.scene,
        interactables: this.interactables,
        rakSepatuGroup: this.rakSepatuGroup,
        rakSepatuFloor2Group: this.rakSepatuFloor2Group,
        rakSepatuBlockBGroup: this.rakSepatuBlockBGroup,
        rakSepatuBlockBFloor2Group: this.rakSepatuBlockBFloor2Group,
        dispenserGroup: this.dispenserGroup,
        jemuranGroup: this.jemuranGroup,
        jemuranClothesGroup: this.jemuranClothesGroup,
        jemuranShirtPivots: this.jemuranShirtPivots,
        secondFloorGroup: this.secondFloorGroup,
        blockBGroup: this.blockBGroup,
        blockBSecondFloorGroup: this.blockBSecondFloorGroup,
        mat: (color, roughness, map, mutable?: boolean) => this.mat(color, roughness, map, mutable),
        addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
          this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
      },
      floor2Y
    );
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
        mat: (color, roughness, map, mutable?: boolean) => this.mat(color, roughness, map, mutable),
        addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
          this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
      },
      wallCream,
      woodMat,
      darkWoodMat,
      roofTileMat
    );
  }

  /** Fasad Kos Mewah (pilar marmer, LED, pagar gerbang, papan nama) — isinya di `./luxuryFacadeBuilder.ts`. */
  private buildLuxuryFacade(steelMat: THREE.Material, marbleMat: THREE.Material, goldMat: THREE.Material, teakMat: THREE.Material, ledStripMat: THREE.Material) {
    const self = this;
    buildLuxuryFacadeGroup(
      {
        scene: this.scene,
        fasadMewahGroup: this.fasadMewahGroup,
        floor2LuxPillars: this.floor2LuxPillars,
        secondFloorGroup: this.secondFloorGroup,
        get currentKosName() { return self.currentKosName; },
        get resSignMesh() { return self.resSignMesh; },
        set resSignMesh(v) { self.resSignMesh = v; },
        makeResidenceSignTexture: (name) => this.makeResidenceSignTexture(name),
        addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
          this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
      },
      steelMat,
      marbleMat,
      goldMat,
      teakMat,
      ledStripMat
    );
  }

  /** Lantai 2 Blok A (slab, balkon, pilar, tangga, kamar 201–203) — isinya di `./floor2Builder.ts`. */
  private buildFloor2BlockA(wallCream: THREE.Material, woodMat: THREE.Material, darkWoodMat: THREE.Material, steelMat: THREE.Material, floor2Y: number) {
    const self = this;
    buildFloor2BlockAGroup(
      {
        scene: this.scene,
        secondFloorGroup: this.secondFloorGroup,
        floor2BasePillars: this.floor2BasePillars,
        get starterVerandaMat() { return self.starterVerandaMat; },
        porchBulbMats: this.porchBulbMats,
        get floor2RightRailMesh() { return self.floor2RightRailMesh; },
        set floor2RightRailMesh(v) { self.floor2RightRailMesh = v; },
        mat: (color, roughness, map, mutable?: boolean) => this.mat(color, roughness, map, mutable),
        addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
          this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
        buildRoomFrontAndInterior: (cx, idx, roomNum, wc, wm, dwm, parent, baseY, addColliders, floor, block) =>
          this.buildRoomFrontAndInterior(cx, idx, roomNum, wc, wm, dwm, parent, baseY, addColliders, floor, block),
      },
      wallCream,
      woodMat,
      darkWoodMat,
      steelMat,
      floor2Y
    );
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
        get blockBGateSignMesh() { return self.blockBGateSignMesh; },
        set blockBGateSignMesh(v) { self.blockBGateSignMesh = v; },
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
        porchBulbMats: this.porchBulbMats,
        nightLampHalos: this.nightLampHalos,
        get currentKosName() { return self.currentKosName; },
        get kosThemeId() { return self.kosThemeId; },
        makeBlockBSignTexture: (name, painted, themeId) =>
          this.makeBlockBSignTexture(name, painted, themeId),
        get exteriorFenceMat() { return self.exteriorFenceMat; },
        set exteriorFenceMat(v) { self.exteriorFenceMat = v; self.addRainWetExt(v); },
        get gatePillarMat() { return self.gatePillarMat; },
        set gatePillarMat(v) { self.gatePillarMat = v; self.addRainWetExt(v); },
        get gatePillarCleanTex() { return self.gatePillarCleanTex; },
        set gatePillarCleanTex(v) { self.gatePillarCleanTex = v; },
        get gatePillarAbandonedTex() { return self.gatePillarAbandonedTex; },
        set gatePillarAbandonedTex(v) { self.gatePillarAbandonedTex = v; },
        starterVerandaMat: this.starterVerandaMat,
        get yardBMat() { return self.yardBMat; },
        set yardBMat(v) { self.yardBMat = v; },
        mat: (color, roughness, map, mutable?: boolean) => this.mat(color, roughness, map, mutable),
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
    this.syncYardPaint = buildYardPropsAndEarlyPolish({
      scene: this.scene,
      colliders: this.colliders,
      interactables: this.interactables,
      customPlantsGroup: this.customPlantsGroup,
      questMarker: this.questMarker,
      currentKosName: this.currentKosName,
      get exteriorFenceMat() { return self.exteriorFenceMat; },
      set exteriorFenceMat(v) { self.exteriorFenceMat = v; self.addRainWetExt(v); },
      get gatePillarMat() { return self.gatePillarMat; },
      set gatePillarMat(v) { self.gatePillarMat = v; self.addRainWetExt(v); },
      get gatePillarCleanTex() { return self.gatePillarCleanTex; },
      set gatePillarCleanTex(v) { self.gatePillarCleanTex = v; },
      get gatePillarAbandonedTex() { return self.gatePillarAbandonedTex; },
      set gatePillarAbandonedTex(v) { self.gatePillarAbandonedTex = v; },
      get rightFenceMesh() { return self.rightFenceMesh; },
      set rightFenceMesh(v) { self.rightFenceMesh = v; },
      get gateSignMesh() { return self.gateSignMesh; },
      set gateSignMesh(v) { self.gateSignMesh = v; },
      get oldGardenBench() { return self.oldGardenBench; },
      set oldGardenBench(v) { self.oldGardenBench = v; },
      get yardUnderStairsPot() { return self.yardUnderStairsPot; },
      set yardUnderStairsPot(v) { self.yardUnderStairsPot = v; },
      get gateBannerMesh() { return self.gateBannerMesh; },
      set gateBannerMesh(v) { self.gateBannerMesh = v; },
      get gateBannerPlaceholder() { return self.gateBannerPlaceholder; },
      set gateBannerPlaceholder(v) { self.gateBannerPlaceholder = v; },
      mat: (c, r, m, mutable?: boolean) => this.mat(c, r, m, mutable),
      addBox: (w, h, d, x, y, z, mat, parent, cs, rs) => this.addBox(w, h, d, x, y, z, mat, parent, cs, rs),
      makeGateSignTexture: (name) => this.makeGateSignTexture(name),
    });
  }

  private buildClouds() {
    this.clouds.build(this.scene);
  }

  private isFemaleName(name: string, hasHijab: boolean, gender?: 'male' | 'female'): boolean {
    return isFemaleTenantName(name, hasHijab, gender);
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

  private villageStage = -1;

  public syncState(state: GameState) {
    const stage = villageProgress(state).stage;
    if (stage !== this.villageStage) {
      this.villageStage = stage;
      syncVillageTrim(this.scene, 'kos', stage);
      for (const lamp of this.streetLamps) lamp.color.setHex(stage >= 2 ? 0xffba59 : 0xffcf77);
      for (const glow of this.streetLampGlowMats) glow.color.setHex(stage >= 2 ? 0xffbd70 : 0xffd9a0);
    }
    const roomReloaded = this.syncOwnerRoomProgress(state.ownerHouse, state.ownerDecor, state.ownerFurniture, state.ownerLife?.look);
    const layout = this.ownerRoomScene.layout;
    // If a renovation made a purchased item's pose invalid, the item stays owned
    // in the warehouse. Reconcile its saved pose so it can be placed/sold again.
    if (roomReloaded && state.ownerDecor && layout.warehouse.some(p => state.ownerDecor?.[p.id])) {
      state.ownerDecor = layout.snapshot();
      layout.saved = state.ownerDecor;
    }
    this.syncLayoutFacade(state);
    this.syncPets(state);
    this.syncStaffActors(state);
    this.syncRooms(state);
    this.syncVisitorsAndTrash(state);
    this.syncOjolActor(state);
    this.syncKosLiveliness(state);
  }

  /**
   * Suasana halaman mengikuti perkembangan kos: makin banyak kamar terisi & makin
   * banyak area terbangun, makin banyak kunang-kunang/burung malam dan kupu-kupu taman.
   * Hanya menskala pool efek yang sudah ada (tanpa objek baru di render loop).
   */
  private syncKosLiveliness(state: GameState) {
    let occupiedRooms = 0;
    for (let i = 0; i < state.rooms.length; i++) {
      if (state.rooms[i].tenant) occupiedRooms++;
    }
    const liveliness = computeKosLiveliness({
      totalRooms: state.rooms.length,
      occupiedRooms,
      hasGarden: Boolean(state.upgrades.taman_mewah || state.upgrades.kolam_mewah),
      hasSecondFloor: Boolean(state.upgrades.lantai_2),
      hasBlockB: Boolean(state.upgrades.lahan_baru),
      hasSideBusiness: (state.sideBusiness ?? 'none') !== 'none',
    });
    this.atmosphereFx.setLiveliness(liveliness.nightLifeScale);
    this.gardenLivelinessBase = liveliness.gardenLifeScale;
    this.applyPresetScaledLiveliness();
  }

  /** Terapkan skala preset grafis ke efek yang sudah ada (kunang-kunang, burung, kupu-kupu). */
  private applyPresetScaledLiveliness(): void {
    this.atmosphereFx.setPresetScale(this.fxPresetScale);
    this.gardenLifeScaleCache = syncGardenButterflyLiveliness(
      this.tamanButterflies,
      this.gardenLivelinessBase * this.fxPresetScale,
      this.gardenLifeScaleCache
    );
  }

  private _layoutFacadeHost: LayoutFacadeSyncHost | null = null;

  /** Sinkronisasi tata letak & fasad dari state — isinya di `./layoutFacadeSync.ts`. */
  private syncLayoutFacade(state: GameState) {
    let host = this._layoutFacadeHost;
    if (!host) {
      const self = this;
      host = {
        get lastOcclusionLayoutKey() { return self.lastOcclusionLayoutKey; },
        set lastOcclusionLayoutKey(v) { self.lastOcclusionLayoutKey = v; },
        get occlusionCacheDirty() { return self.occlusionCacheDirty; },
        set occlusionCacheDirty(v) { self.occlusionCacheDirty = v; },
        get shadowDirty() { return self.shadowDirty; },
        set shadowDirty(v) { self.shadowDirty = v; },
        get bedSheetTheme() { return self.bedSheetTheme; },
        set bedSheetTheme(v) { self.bedSheetTheme = v; },
        get currentKosName() { return self.currentKosName; },
        get currentSideBusiness() { return self.currentSideBusiness; },
        get tamanMewahGroup() { return self.tamanMewahGroup; },
        get tamanLampsGroup() { return self.tamanLampsGroup; },
        get kolamMewahGroup() { return self.kolamMewahGroup; },
        get oldGardenBench() { return self.oldGardenBench; },
        get yardUnderStairsPot() { return self.yardUnderStairsPot; },
        get gateBannerMesh() { return self.gateBannerMesh; },
        get gateBannerPlaceholder() { return self.gateBannerPlaceholder; },
        get rakSepatuGroup() { return self.rakSepatuGroup; },
        get rakSepatuFloor2Group() { return self.rakSepatuFloor2Group; },
        get rakSepatuBlockBGroup() { return self.rakSepatuBlockBGroup; },
        get rakSepatuBlockBFloor2Group() { return self.rakSepatuBlockBFloor2Group; },
        get dispenserGroup() { return self.dispenserGroup; },
        get jemuranGroup() { return self.jemuranGroup; },
        get roofAccentTiles() { return self.roofAccentTiles; },
        get starterKumuhGroup() { return self.starterKumuhGroup; },
        get starterWeeds() { return self.starterWeeds; },
        get starterRenovatedGroup() { return self.starterRenovatedGroup; },
        get fasadMewahGroup() { return self.fasadMewahGroup; },
        get secondFloorGroup() { return self.secondFloorGroup; },
        get roofGroup() { return self.roofGroup; },
        get ceilingMesh() { return self.ceilingMesh; },
        get resSignMesh() { return self.resSignMesh; },
        get adjacentLotSign() { return self.adjacentLotSign; },
        get blockBGroup() { return self.blockBGroup; },
        get blockBSecondFloorGroup() { return self.blockBSecondFloorGroup; },
        get blokBSignMesh() { return self.blokBSignMesh; },
        get elevatorGroup() { return self.elevatorGroup; },
        get skybridgeBackRailGroup() { return self.skybridgeBackRailGroup; },
        get liftFloor2LandingGroup() { return self.liftFloor2LandingGroup; },
        get blockBRoof() { return self.blockBRoof; },
        get rightFenceMesh() { return self.rightFenceMesh; },
        get laundryExpansionLotGroup() { return self.laundryExpansionLotGroup; },
        get sideBusinessGroup() { return self.sideBusinessGroup; },
        get starterWallMat() { return self.starterWallMat; },
        get starterAbandonedWallTex() { return self.starterAbandonedWallTex; },
        get exteriorFenceMat() { return self.exteriorFenceMat; },
        get gatePillarMat() { return self.gatePillarMat; },
        get gatePillarCleanTex() { return self.gatePillarCleanTex; },
        get gatePillarAbandonedTex() { return self.gatePillarAbandonedTex; },
        get starterVerandaMat() { return self.starterVerandaMat; },
        get starterCleanVerandaTex() { return self.starterCleanVerandaTex; },
        get starterAbandonedVerandaTex() { return self.starterAbandonedVerandaTex; },
        get starterRoofMat() { return self.starterRoofMat; },
        get starterRibMat() { return self.starterRibMat; },
        get starterRidgeMat() { return self.starterRidgeMat; },
        get starterGutterMat() { return self.starterGutterMat; },
        get starterFasciaMat() { return self.starterFasciaMat; },
        get blockBRoofFasciaMat() { return self.blockBRoofFasciaMat; },
        get blockBRoofEdgeMat() { return self.blockBRoofEdgeMat; },
        get blockBRoofMetalMat() { return self.blockBRoofMetalMat; },
        get sultanFx() { return self.sultanFx; },
        syncCustomPlants: (list) => this.syncCustomPlants(list),
        refreshBedSheets: (themeId) => this.refreshBedSheets(themeId),
        syncGateSignAppearance: (painted, themeId) => this.syncGateSignAppearance(painted, themeId),
        syncBlockBSignAppearance: (painted, themeId) => this.syncBlockBSignAppearance(painted, themeId),
        syncGateBannerAppearance: (themeId) => this.syncGateBannerAppearance(themeId),
        syncYardDecor3D: (s) => this.syncYardDecor3D(s),
        syncDramaBadge3D: (s) => this.syncDramaBadge3D(s),
        setKosName: (name) => this.setKosName(name),
        rebuildSideBusinessVisual: (type, laundryLuxury, kosName, cacheKey) =>
          this.rebuildSideBusinessVisual(type, laundryLuxury, kosName, cacheKey),
        syncLaundryVisuals: (s) => this.syncLaundryVisuals(s),
        syncWarungTendaVisual: (s) => this.syncWarungTendaVisual(s),
        syncWarungVisuals: (s) => this.syncWarungVisuals(s),
      };
      this._layoutFacadeHost = host;
    }
    syncLayoutFacadeState(host, state);
  }

  public syncPets(state: GameState) {
    // Sync 3D Kucing Peliharaan
    const visiting = catVisiting(state);
    const showCat = state.hasPetCat || visiting;
    const catName = visiting ? 'Oyen' : state.petCatName || 'Kucing';
    if (showCat && !this.petCatGroup) {
      const cat = this.buildPetCat3D(catName);
      cat.position.set(-1.6, 0.02, visiting ? 3.6 : 2.2);
      tagInteractable(cat, {
        id: 'pet_cat_oyen',
        kind: 'pet_cat',
        label: catPrompt(state),
      });
      this.catCarrier.add(cat);
      this.petCatGroup = cat;
    } else if (showCat && this.petCatGroup) {
      this.petCatGroup.userData.interactable.label = catPrompt(state);
      updatePetName(this.petCatGroup, catName);
    } else if (this.petCatGroup) {
      this.removeInteractable(this.petCatGroup);
      this.ownerRoomScene.rest.invalidate();
      removeAndDispose(this.catCarrier, this.petCatGroup);
      this.catCarrier.removeFromParent();
      this.petCatGroup = null;
      this.petCatTail = null;
      this.petCatLegs = [];
    }

    const cat = this.petCatGroup;
    if (cat) {
      const outdoors = visiting || catRoutine(state.timeOfDay) === 'yard';
      const parent = outdoors ? this.scene : this.ownerRoomEffects;
      if (this.catCarrier.parent !== parent) {
        this.ownerRoomScene.rest.leave();
        parent.add(this.catCarrier);
        cat.visible = outdoors;
        cat.userData.petHappyTimer = 0;
        delete cat.userData.mealPending;
        if (outdoors) {
          cat.position.set(-1.6, .02, visiting ? 3.6 : 2.2);
          cat.rotation.set(0, 0, 0);
          cat.scale.setScalar(1);
          this.interactables.push(cat);
        } else this.removeInteractable(cat);
      }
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
        set laundryStaffBasketDirty(v) { if (v) deferHiddenVisual(v); self.laundryStaffBasketDirty = v; },
        get laundryStaffBasketClean() { return self.laundryStaffBasketClean; },
        set laundryStaffBasketClean(v) { if (v) deferHiddenVisual(v); self.laundryStaffBasketClean = v; },
        get onRivalArrived() { return self.onRivalArrived; },
        removeInteractable: (obj) => this.removeInteractable(obj),
      },
      state
    );
  }

  private syncRooms(state: GameState) {
    state.rooms.forEach((rState, idx) => {
      const rv = this.rooms.find((r) => r.roomId === rState.id) ?? this.rooms[idx];
      if (!rv) return;

      this.applyFurnitureLayout(idx, rv, rState.furniture, rState.furniturePos);
      const { hasBrokenItem, hasRepairComplaint } = this.syncRoomShell(state, rState, idx, rv);
      this.syncTenantPlacement(state, rState, idx, rv, hasBrokenItem, hasRepairComplaint);
    });
  }

  private _roomTenantHost: RoomTenantSyncHost | null = null;
  private _gameStarted = false;
  public setGameStarted(v: boolean): void { this._gameStarted = v; }

  private getRoomTenantHost(): RoomTenantSyncHost {
    let host = this._roomTenantHost;
    if (!host) {
      const self = this;
      host = {
        scene: this.scene,
        interactables: this.interactables,
        get blockBGroup() { return self.blockBGroup; },
        get blockBSecondFloorGroup() { return self.blockBSecondFloorGroup; },
        get secondFloorGroup() { return self.secondFloorGroup; },
        get tamanMewahGroup() { return self.tamanMewahGroup; },
        get tenantIds() { return self.tenantIds; },
        get tenantGlbByRoom() { return self.tenantGlbByRoom; },
        get tenantPlacementKeys() { return self.tenantPlacementKeys; },
        get movingInTenant() { return self.movingInTenant; },
        isGameStarted: () => self._gameStarted,
        mat: (c, r, m) => this.mat(c, r, m),
        addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
          this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
        isFemaleName: (name, hasHijab, gender) => this.isFemaleName(name, hasHijab, gender),
        removeInteractable: (obj) => this.removeInteractable(obj),
        collectOccupiedBenchSeats: (excludeRoomIdx, includePlayer) =>
          this.collectOccupiedBenchSeats(excludeRoomIdx, includePlayer),
        pushKolamSafeWaypoints: (wps, fromX, fromZ, toX, toZ) =>
          this.pushKolamSafeWaypoints(wps, fromX, fromZ, toX, toZ),
        buildExitRoomWaypoints: (rv, spot) => this.buildExitRoomWaypoints(rv, spot),
        logAssetError: (ctx, err) => logAssetError(ctx, err),
      };
      this._roomTenantHost = host;
    }
    return host;
  }

  /** Sinkronisasi shell kamar (cat, lampu, furnitur, rig penghuni) — isinya di `./roomTenantSync.ts`. */
  private captureFurnitureBase(roomIndex: number, rv: RoomVisuals): void {
    const mesh: Partial<Record<FurnitureType, { x: number; y: number; z: number; ry: number }>> = {};
    const slot: Partial<Record<FurnitureType, { x: number; y: number; z: number; ry: number }>> = {};
    for (const ft of Object.keys(rv.furnitureMeshes) as FurnitureType[]) {
      const m = rv.furnitureMeshes[ft];
      const s = rv.slotMeshes[ft];
      if (m) mesh[ft] = { x: m.position.x, y: m.position.y, z: m.position.z, ry: m.rotation.y };
      if (s) slot[ft] = { x: s.position.x, y: s.position.y, z: s.position.z, ry: s.rotation.y };
    }
    const coll = this.colliders
      .filter((c) => c.furnitureRoomIndex === roomIndex && c.furnitureTypes && c.furnitureTypes.length > 0)
      .map((ref) => ({ ref, minX: ref.minX, maxX: ref.maxX, minZ: ref.minZ, maxZ: ref.maxZ }));
    this.furnitureBase.set(roomIndex, { mesh, slot, coll });
  }

  public setRoomFurnitureLayout(roomIndex: number, roomId: number, installed: Record<FurnitureType, boolean>, posMap?: Partial<Record<FurnitureType, FurniturePlacement>>): void {
    const rv = this.rooms.find((r) => r.roomId === roomId) ?? this.rooms[roomIndex];
    if (!rv) return;
    this.applyFurnitureLayout(roomIndex, rv, installed, posMap);
  }

  private applyFurnitureLayout(roomIndex: number, rv: RoomVisuals, installed: Record<FurnitureType, boolean>, posMap?: Partial<Record<FurnitureType, FurniturePlacement>>): void {
    const base = this.furnitureBase.get(roomIndex);
    if (!base) return;
    for (const ft of Object.keys(rv.furnitureMeshes) as FurnitureType[]) {
      const m = rv.furnitureMeshes[ft];
      const s = rv.slotMeshes[ft];
      const bm = base.mesh[ft];
      const bs = base.slot[ft];
      const p = posMap?.[ft];
      const dx = p?.dx ?? 0;
      const dz = p?.dz ?? 0;
      const ry = p?.ry ?? 0;
      if (m && bm) {
        m.position.x = bm.x + dx;
        m.position.z = bm.z + dz;
        m.rotation.y = bm.ry + ry;
      }
      if (s && bs) {
        s.position.x = bs.x + dx;
        s.position.z = bs.z + dz;
        s.rotation.y = bs.ry + ry;
      }
    }
    for (const c of base.coll) {
      if (c.ref.furnitureTypes) {
        updateFurnitureColliderBounds(c.ref, c, c.ref.furnitureTypes, installed, posMap, base.mesh);
      }
    }
  }

  private syncRoomShell(state: GameState, rState: GameState['rooms'][number], idx: number, rv: RoomVisuals): { hasBrokenItem: boolean; hasRepairComplaint: boolean } {
    return syncRoomShellState(this.getRoomTenantHost(), state, rState, idx, rv);
  }

  /** Penempatan aktivitas penghuni (tidur, taman, kios, halaman, jalan pulang) — isinya di `./roomTenantSync.ts`. */
  private syncTenantPlacement(state: GameState, rState: GameState['rooms'][number], idx: number, rv: RoomVisuals, hasBrokenItem: boolean, hasRepairComplaint: boolean) {
    syncTenantPlacementState(this.getRoomTenantHost(), state, rState, idx, rv, hasBrokenItem, hasRepairComplaint);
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
        get prospectiveGlb() { return self.prospectiveGlb; },
        set prospectiveGlb(v) { self.prospectiveGlb = v; },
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
        isFemaleName: (n, h, g) => this.isFemaleName(n, Boolean(h), g),
        logAssetError: (ctx, err) => logAssetError(ctx, err),
      },
      state
    );
  }

  private _ojolCourierHost: OjolCourierSyncHost | null = null;

  /** Aktor kurir Ojol (datang/pulang) — isinya di `./ojolCourierSync.ts`. */
  private syncOjolActor(state: GameState) {
    let host = this._ojolCourierHost;
    if (!host) {
      const self = this;
      host = {
        scene: this.scene,
        interactables: this.interactables,
        get ojolRig() { return self.ojolRig; },
        set ojolRig(v) { self.ojolRig = v; },
        get ojolScooter() { return self.ojolScooter; },
        set ojolScooter(v) { self.ojolScooter = v; },
        get ojolPkgBox() { return self.ojolPkgBox; },
        set ojolPkgBox(v) { self.ojolPkgBox = v; },
        get ojolBadge() { return self.ojolBadge; },
        set ojolBadge(v) { self.ojolBadge = v; },
        get ojolEntryDir() { return self.ojolEntryDir; },
        set ojolEntryDir(v) { self.ojolEntryDir = v; },
        get ojolSpawning() { return self.ojolSpawning; },
        set ojolSpawning(v) { self.ojolSpawning = v; },
        get ojolReqId() { return self.ojolReqId; },
        set ojolReqId(v) { self.ojolReqId = v; },
        get ojolPhase() { return self.ojolPhase; },
        set ojolPhase(v) { self.ojolPhase = v; },
        get ojolPhaseTimer() { return self.ojolPhaseTimer; },
        set ojolPhaseTimer(v) { self.ojolPhaseTimer = v; },
        get departingOjol() { return self.departingOjol; },
        set departingOjol(v) { self.departingOjol = v; },
        mat: (c, r, m) => this.mat(c, r, m),
        removeInteractable: (obj) => this.removeInteractable(obj),
      };
      this._ojolCourierHost = host;
    }
    syncOjolCourierActor(host, state);
  }

  private isUnderRoof(x: number, y: number, z: number, state: GameState): boolean {
    const ctx = this._roofCtx;
    ctx.blockBActive = Boolean(state.upgrades.lahan_baru);
    ctx.sideBusiness = state.sideBusiness;
    ctx.laundryLuxury = Boolean(state.upgrades.laundry_mewah);
    ctx.ownerHouseTier = state.ownerHouse?.house;
    return isUnderRoofInBounds(x, y, z, ctx);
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
    return makeGateSignTextureImpl(name, this.gateSignPainted, this.gateSignThemeId);
  }

  private makeBlockBSignTexture(
    name: string,
    painted = this.blockBSignPainted,
    themeId: string | null = this.blockBSignThemeId
  ): THREE.CanvasTexture {
    return makeBlockBSignTextureImpl(name, painted, themeId);
  }

  /**
   * Plang Blok B memakai gaya yang sama dengan plang Blok A supaya kedua bangunan
   * tidak terlihat berbeda: lapuk sebelum dicat, lalu enamel rapi mengikuti tema kos.
   * Tekstur hanya digambar ulang saat status/tema benar-benar berubah.
   */
  public syncBlockBSignAppearance(painted: boolean, themeId?: string | null): void {
    this.kosThemeId = themeId && themeId !== 'klasik' ? themeId : 'klasik';
    if (!this.blokBSignMesh && !this.blockBGateSignMesh) return;
    const key = `${painted ? 1 : 0}|${this.kosThemeId}`;
    if (key === this.blockBSignStyleKey) return;
    this.blockBSignStyleKey = key;
    this.blockBSignPainted = painted;
    this.blockBSignThemeId = this.kosThemeId;
    const tex = this.makeBlockBSignTexture(this.currentKosName);
    const oldMaps: (THREE.Texture | null)[] = [];
    for (const mesh of [this.blokBSignMesh, this.blockBGateSignMesh]) {
      if (!mesh) continue;
      const mats = mesh.material as THREE.Material[];
      if (!Array.isArray(mats)) continue;
      const front = mats[4] as THREE.MeshBasicMaterial;
      const back = mats[5] as THREE.MeshBasicMaterial;
      if (front.map !== tex && front.map && !oldMaps.includes(front.map)) oldMaps.push(front.map);
      front.map = tex;
      back.map = tex;
      front.needsUpdate = true;
      back.needsUpdate = true;
    }
    // Papan lama dibuang sekali saja (dipakai bersama oleh dua papan), bukan per mesh.
    for (const oldMap of oldMaps) {
      if (oldMap && oldMap !== tex) oldMap.dispose();
    }
  }

  /**
   * Plang kosan mengikuti progres cat: papan kayu lapuk saat kos masih warisan,
   * lalu papan dicat & bingkai berwarna tema begitu upgrade cat/tema dibeli.
   * Tekstur hanya digambar ulang saat statusnya benar-benar berubah.
   */
  public syncGateSignAppearance(painted: boolean, themeId?: string | null): void {
    if (!this.gateSignMesh) return;
    const theme = themeId && themeId !== 'klasik' ? themeId : 'klasik';
    const key = `${painted ? 1 : 0}|${theme}`;
    if (key === this.gateSignStyleKey) return;
    this.gateSignStyleKey = key;
    this.syncYardPaint?.(painted);
    this.roomFrontKit.syncPaint(painted);
    this.gateSignPainted = painted;
    this.gateSignThemeId = theme;
    const mats = this.gateSignMesh.material as THREE.Material[];
    if (!Array.isArray(mats)) return;
    const front = mats[4] as THREE.MeshBasicMaterial;
    const back = mats[5] as THREE.MeshBasicMaterial;
    const oldMap = front.map;
    const tex = this.makeGateSignTexture(this.currentKosName);
    front.map = tex;
    back.map = tex;
    front.needsUpdate = true;
    back.needsUpdate = true;
    if (oldMap && oldMap !== tex) oldMap.dispose();
  }

  /**
   * Spanduk "TERIMA KOS" ikut palet tema kos aktif supaya warna kainnya menyatu
   * dengan dinding & genteng (krem-terakota di tema klasik, emas gelap di Sultan, dst.).
   * Tekstur hanya digambar ulang saat tema benar-benar berubah.
   */
  public syncGateBannerAppearance(themeId?: string | null): void {
    if (!this.gateBannerMesh) return;
    const theme = themeId && themeId !== 'klasik' ? themeId : 'klasik';
    if (theme === this.gateBannerThemeId) return;
    const cloth = this.gateBannerMesh.getObjectByName('gateBannerCloth');
    if (!(cloth instanceof THREE.Mesh)) return;
    const mat = cloth.material;
    if (!(mat instanceof THREE.MeshStandardMaterial)) return;
    this.gateBannerThemeId = theme;
    const oldMap = mat.map;
    const tex = makeKosBannerTexture(theme);
    mat.map = tex;
    mat.needsUpdate = true;
    if (oldMap && oldMap !== tex) oldMap.dispose();
  }

  private makeResidenceSignTexture(name: string): THREE.CanvasTexture {
    return makeResidenceSignTextureImpl(name);
  }

  public setKosName(name: string) {
    this.currentKosName = name;
    if (this.gateSignMesh) {
      // Nama berubah: gambar ulang plang dengan gaya (lapuk/dicat) yang sedang dipakai.
      this.gateSignStyleKey = '';
      this.syncGateSignAppearance(this.gateSignPainted, this.gateSignThemeId);
    }
    if (this.blokBSignMesh || this.blockBGateSignMesh) {
      this.blockBSignStyleKey = '';
      this.syncBlockBSignAppearance(this.blockBSignPainted, this.blockBSignThemeId);
    }
    if (this.resSignMesh) {
      const mat = this.resSignMesh.material as THREE.MeshBasicMaterial;
      mat.map = this.makeResidenceSignTexture(name);
      mat.needsUpdate = true;
    }
  }

  private _sideBusinessRebuildHost: SideBusinessRebuildHost | null = null;

  /** Bangun ulang visual bangunan usaha sampingan — isinya di `./sideBusinessRebuild.ts`. */
  private rebuildSideBusinessVisual(type: string, laundryLuxury = false, kosName = 'Kos Berkah', cacheKey?: string) {
    let host = this._sideBusinessRebuildHost;
    if (!host) {
      const self = this;
      host = {
        interactables: this.interactables,
        get currentSideBusiness() { return self.currentSideBusiness; },
        set currentSideBusiness(v) { self.currentSideBusiness = v; },
        get laundryMachines() { return self.laundryMachines; },
        set laundryMachines(v) { self.laundryMachines = v; },
        get laundryRealismRefs() { return self.laundryRealismRefs; },
        set laundryRealismRefs(v) { self.laundryRealismRefs = v; },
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
        get laundryDoorAngle() { return self.laundryDoorAngle; },
        set laundryDoorAngle(v) { self.laundryDoorAngle = v; },
        get laundryCustomerVisuals() { return self.laundryCustomerVisuals; },
        get laundryCustomersGroup() { return self.laundryCustomersGroup; },
        get sideBusinessGroup() { return self.sideBusinessGroup; },
        get warungCustomersGroup() { return self.warungCustomersGroup; },
        removeInteractable: (obj) => this.removeInteractable(obj),
        getSideBusinessHost: () => this.getSideBusinessHost(),
        buildSideBusinessShell: (t, g, isLaundry, isLuxLaundry, accent) =>
          this.buildSideBusinessShell(t, g, isLaundry, isLuxLaundry, accent),
        buildSideBusinessProps: (t, g, isLuxLaundry) => this.buildSideBusinessProps(t, g, isLuxLaundry),
        buildSideBusinessSign: (t, g, accent, title, isLaundry, isLuxLaundry) =>
          this.buildSideBusinessSign(t, g, accent, title, isLaundry, isLuxLaundry),
      };
      this._sideBusinessRebuildHost = host;
    }
    rebuildSideBusinessVisualState(host, type, laundryLuxury, kosName, cacheKey);
    this.instances?.replaceShop(this.sideBusinessGroup);
  }

  private getSideBusinessHost(): SideBusinessHost {
    const self = this;
    return {
      interactables: this.interactables,
      sideBusinessGroup: this.sideBusinessGroup,
      laundryCustomersGroup: this.laundryCustomersGroup,
      laundryMachines: this.laundryMachines,
      get laundryRealismRefs() { return self.laundryRealismRefs; },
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
      // Side business & premium laundry groups are destroyed and rebuilt on upgrade / save-slot switch;
      // bypass matCache for per-rebuild custom textures so removeAndDispose() can reclaim their canvases.
      mat: (color, roughness, map, mutable?: boolean) => {
        const surface = this.mat(color, roughness, map, mutable ?? Boolean(map));
        if (surface.userData.shared) registerKosSurface(surface);
        return surface;
      },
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

  /** Lift kaca (shaft, pintu 2 lantai, kabin, landing) — isinya di `./elevatorBuilder.ts`. */
  private buildLuxuryElevator(floor2Y: number) {
    const self = this;
    buildLuxuryElevatorGroup(
      {
        scene: this.scene,
        colliders: this.colliders,
        interactables: this.interactables,
        elevatorGroup: this.elevatorGroup,
        liftFloor2LandingGroup: this.liftFloor2LandingGroup,
        elevatorDoors: this.elevatorDoors,
        get elevatorCabinGroup() { return self.elevatorCabinGroup; },
        set elevatorCabinGroup(v) { self.elevatorCabinGroup = v; },
        mat: (color, roughness, map, mutable?: boolean) => this.mat(color, roughness, map, mutable),
        addBox: (w, h, d, x, y, z, material, parent, castShadow, receiveShadow) =>
          this.addBox(w, h, d, x, y, z, material, parent, castShadow, receiveShadow),
      },
      floor2Y
    );
  }

  private syncYardDecor3D(state: GameState) {
    if (this.motorCanopyGroup) {
      this.motorCanopyGroup.visible = false;
    }
    if (this.gazeboTamanGroup) {
      this.gazeboTamanGroup.visible = false;
    }
    // Lampu hias atap & teras baru tampil setelah dibeli di Toko.
    const hasLampuHias = Boolean(state.yardDecor?.lampu_hias);
    if (this.roofEdgeLights) this.roofEdgeLights.group.visible = hasLampuHias;
    if (this.terraceStringLights) this.terraceStringLights.group.visible = hasLampuHias;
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
      get shadowVolume() { return self.shadowVolume; },
      scene: this.scene,
      warungTendaGroup: this.warungTendaGroup,
      colliders: this.colliders,
      interactables: this.interactables,
      isAndroidGpu: this.isAndroidGpu,
      get warungTendaBuilt() { return self.warungTendaBuilt; },
      set warungTendaBuilt(v) { self.warungTendaBuilt = v; },
      installLights: lights => { self.warungLights = lights; },
      get buDewiRig() { return self.buDewiRig; },
      set buDewiRig(v) { self.buDewiRig = v; },
      removeInteractable: (obj) => this.removeInteractable(obj),
      logAssetError: (ctx, err) => logAssetError(ctx, err),
    });
  }

  private syncWarungVisuals(state: GameState) {
    // Warung Tenda is operated by NPC Bu Dewi across the street; clear any legacy player-warung customers.
    if (this.warungCustomerVisuals.size > 0) {
      for (const [, vis] of this.warungCustomerVisuals.entries()) {
        this.removeInteractable(vis.root);
        this.warungCustomersGroup.remove(vis.root);
      }
      this.warungCustomerVisuals.clear();
    }
    // Resolve the named warung objects once and reuse them on every sync
    // (re-checking parentage guards against the group ever being rebuilt).
    if (!this.warungBuDewi || this.warungBuDewi.parent === null) {
      this.warungBuDewi = this.warungTendaGroup.getObjectByName('bu_dewi_npc') ?? null;
    }
    if (!this.warungEmbers || this.warungEmbers.parent === null) {
      this.warungEmbers = this.warungTendaGroup.getObjectByName('warung_embers') ?? null;
      this.warungCookingSteam = this.warungTendaGroup.getObjectByName('warung_cooking_steam') ?? null;
    }
    const tag = this.warungTendaGroup.userData.interactable as { label?: string } | undefined;
    if (tag) tag.label = 'Warung Pecel Bu Dewi (' + BU_DEWI_HOURS + ')';
  }

  private createLaundryBasketMesh(clean: boolean, clothesCount = 2): THREE.Group {
    return buildLaundryBasketMesh(
      {
        mat: (color, roughness, map, mutable?: boolean) => this.mat(color, roughness, map, mutable),
        addBox: (w, h, d, x, y, z, material, p, cast, receive) =>
          this.addBox(w, h, d, x, y, z, material, p, cast, receive),
      },
      clean,
      clothesCount
    );
  }

  private setSpriteBadge(sprite: THREE.Sprite, text: string, bg: string, cache = true) {
    const fresh = makeBadgeSprite(text, bg, '#ffffff', cache);
    const oldMat = sprite.material as THREE.SpriteMaterial;
    if (oldMat.map && !oldMat.map.userData?.shared) {
      oldMat.map.dispose();
    }
    oldMat.dispose();
    sprite.material = fresh.material;
  }

  private syncLaundryVisuals(state: GameState) {
    this.syncPlayerCarryProps(state);
    const held = state.laundry?.held ?? null;
    if (state.sideBusiness !== 'laundry' || !state.laundry) return;
    const laundry = state.laundry;

    this.syncLaundryMachinesVisual(laundry, held);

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
        set playerBasketDirtyGroup(v) { if (v) deferHiddenVisual(v); self.playerBasketDirtyGroup = v; },
        get playerBasketCleanGroup() { return self.playerBasketCleanGroup; },
        set playerBasketCleanGroup(v) { if (v) deferHiddenVisual(v); self.playerBasketCleanGroup = v; },
        get playerCarryPkgGroup() { return self.playerCarryPkgGroup; },
        set playerCarryPkgGroup(v) { if (v) deferHiddenVisual(v); self.playerCarryPkgGroup = v; },
        get playerCarryKresekGroup() { return self.playerCarryKresekGroup; },
        set playerCarryKresekGroup(v) { if (v) deferHiddenVisual(v); self.playerCarryKresekGroup = v; },
        get doorDroppedKresekGroup() { return self.doorDroppedKresekGroup; },
        set doorDroppedKresekGroup(v) { if (v) deferHiddenVisual(v); self.doorDroppedKresekGroup = v; },
        get doorDroppedPkgGroup() { return self.doorDroppedPkgGroup; },
        set doorDroppedPkgGroup(v) { if (v) deferHiddenVisual(v); self.doorDroppedPkgGroup = v; },
        mat: (color, roughness, map, mutable?: boolean) => self.mat(color, roughness, map, mutable),
      },
      state
    );
  }

  public syncMachineProgress(state: GameState): void {
    if (state.sideBusiness === 'laundry' && state.laundry) {
      this.syncLaundryMachinesVisual(state.laundry, state.laundry.held ?? null);
    }
  }

  private syncLaundryMachinesVisual(laundry: NonNullable<GameState['laundry']>, held: NonNullable<GameState['laundry']>['held']) {
    const loadable = held && !held.clean && held.stainCleaned !== false;
    // 2. Sync 3 stacked washer (bottom) + dryer (top) machines
    for (let i = 0; i < laundry.machines.length; i++) {
      const m = laundry.machines[i];
      const vm = this.laundryMachines[i];
      if (!vm) continue;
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
        badgeText = loadable && !needsService(m) ? 'ISI' : `M${i + 1}`;
        badgeBg = loadable && !needsService(m) ? '#0284c7' : '#64748b';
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
        badgeText = `C${i + 1} ${pct}%`;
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
        badgeText = `K${i + 1} ${pct}%`;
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
        const cacheBadge = m.status !== 'washing' && m.status !== 'drying';
        const size = this.currentSideBusiness.startsWith('laundry_lux_') ? 0.84 : 0.62;
        vm.badge.scale.set(!cacheBadge || badgeText.length > 3 ? size * 2 : size * 0.76,
          !cacheBadge ? size : size * 0.76, 1);
        if (!cacheBadge && repaintProgress(vm.badge, badgeText, badgeBg)) continue;
        this.setSpriteBadge(vm.badge, badgeText, badgeBg, cacheBadge);
        const map = vm.badge.material.map;
        if (!cacheBadge && map) map.userData.machineProgress = true;
      }
    }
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
        createLaundryBasketMesh: (clean, cnt) => clean
          ? laundryLoad(Boolean(state.upgrades.laundry_mewah), true, cnt)
          : this.createLaundryBasketMesh(false, cnt),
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
      vehicleHeadlightMats: this.vehicleHeadlightMats,
      mat: (color, roughness, map, mutable?: boolean) => this.mat(color, roughness, map, mutable),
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
      treeModelMounts: this.treeModelMounts,
      snowGroup: this.snowGroup,
      snowCoverGroup: this.snowCoverGroup,
      get snowGeo() { return self.snowGeo; },
      set snowGeo(v) { self.snowGeo = v; },
      get snowSpeeds() { return self.snowSpeeds; },
      set snowSpeeds(v) { self.snowSpeeds = v; },
      get bonsaiTemplate() { return self.bonsaiTemplate; },
      set bonsaiTemplate(v) { self.bonsaiTemplate = v; },
      get mapleTemplate() { return self.mapleTemplate; },
      set mapleTemplate(v) { self.mapleTemplate = v; },
      refreshCustomPlantModels: () => this.refreshCustomPlantModels(),
    }, this.treeBatches);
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

  /** Warnai material warga trotoar — isinya di `./streetWalkerSwap.ts`. */
  private applyWalkerTint(root: THREE.Object3D, tintHex: number) {
    applyWalkerTintColor(root, tintHex);
  }

  private _streetWalkerSwapHost: StreetWalkerSwapHost | null = null;

  /** Ganti rig warga trotoar dengan spesimen pool berikutnya — isinya di `./streetWalkerSwap.ts`. */
  private rotateStreetWalker(w: (typeof this.streetWalkers)[number], spawnX: number) {
    let host = this._streetWalkerSwapHost;
    if (!host) {
      const self = this;
      host = {
        scene: this.scene,
        interactables: this.interactables,
        get streetWalkers() { return self.streetWalkers; },
        streetWalkerPool: this.streetWalkerPool,
        get streetWalkerCursor() { return self.streetWalkerCursor; },
        set streetWalkerCursor(v) { self.streetWalkerCursor = v; },
        get lastWalkerRotateAt() { return self.lastWalkerRotateAt; },
        set lastWalkerRotateAt(v) { self.lastWalkerRotateAt = v; },
        get talkingStreetNpcId() { return self.talkingStreetNpcId; },
        get isRaining() { return self.isRaining; },
        removeInteractable: (obj) => this.removeInteractable(obj),
      };
      this._streetWalkerSwapHost = host;
    }
    rotateStreetWalkerFor(host, w, spawnX);
  }

  /** Zero-allocation combined collider fill for PlayerControls.update() (avoids per-frame array/object GC churn). */
  private _colliderFillHost: ColliderFillHost | null = null;

  /** Collider aktif frame ini (statis + kendaraan + aktor) — isinya di `./colliderFill.ts`. */
  public fillAllColliders(out: AABB[]): AABB[] {
    let host = this._colliderFillHost;
    if (!host) {
      const self = this;
      host = {
        colliders: this.colliders,
        dynamicColliderPool: this.dynamicColliderPool,
        get trafficVehicles() { return self.trafficVehicles; },
        get ojolScooter() { return self.ojolScooter; },
        get trashMeshes() { return self.trashMeshes; },
        get departingOjol() { return self.departingOjol; },
        get rooms() { return self.rooms; },
        get prospectiveRig() { return self.prospectiveRig; },
        get staffRig() { return self.staffRig; },
        get laundryStaffRig() { return self.laundryStaffRig; },
        get pakRtRig() { return self.pakRtRig; },
        get nightGuestRig() { return self.nightGuestRig; },
        get movingInTenant() { return self.movingInTenant; },
        get ojolRig() { return self.ojolRig; },
        get rivalSomadRig() { return self.rivalSomadRig; },
        get buDewiRig() { return self.buDewiRig; },
        get departingProspective() { return self.departingProspective; },
        get departingNightGuest() { return self.departingNightGuest; },
        get petCatGroup() { return self.yardCat; },
        get petDogGroup() { return self.petDogGroup; },
        get streetWalkers() { return self.streetWalkers; },
        get laundryCustomerVisuals() { return self.laundryCustomerVisuals; },
        get warungCustomerVisuals() { return self.warungCustomerVisuals; },
        get departingWarungCustomers() { return self.departingWarungCustomers; },
        get departingLaundryCustomers() { return self.departingLaundryCustomers; },
        isInVisibleScene: (obj) => this.isInVisibleScene(obj),
        getActorWorldPos: (obj) => this.getActorWorldPos(obj),
      };
      this._colliderFillHost = host;
    }
    return fillAllCollidersFrom(host, out);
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
    return getPassingVehicleSound(this.trafficVehicles, px, pz, this._passingSoundOut);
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
    this.actorSeen.add(obj);
  }

  private refreshActorPositions() {
    this.actorCount = 0;
    this.actorSeen.clear();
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
    this.pushActorPooled(this.yardCat ?? undefined);
    this.pushActorPooled(this.petDogGroup ?? undefined);
    for (const vis of this.warungCustomerVisuals.values()) this.pushActorPooled(vis.rig?.group ?? vis.root);
    for (let i = 0; i < this.departingWarungCustomers.length; i++) this.pushActorPooled(this.departingWarungCustomers[i].root);
    for (let i = 0; i < this.departingLaundryCustomers.length; i++) this.pushActorPooled(this.departingLaundryCustomers[i].root);
    // Jaring pengaman otomatis: karakter NPC baru yang terdaftar di interactables juga selalu solid bagi pemain.
    for (let i = 0; i < this.interactables.length; i++) {
      const obj = this.interactables[i];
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
        if (!this.actorSeen.has(obj) && this.isInVisibleScene(obj)) {
          this.pushActorPooled(obj, false);
        }
      }
    }
    this.actorPositions.length = this.actorCount;
  }

  private resolveNpcColliderPushout(pos: THREE.Vector3, state: GameState, skipBench = false) {
    bindStaticColliderPrefix(this.colliders);
    resolveNpcColliderPushoutImpl(pos, this.colliders, state, skipBench);
  }

  private resolvePlayerActorCollisions(playerPos: THREE.Vector3, state: GameState) {
    // Di dalam Rumah Juragan batas geraknya customWalkBounds (interior), bukan area halaman kos.
    if (this.ownerRoomActive) return;
    const prevZ = playerPos.z;
    resolvePlayerActorCollisionsImpl(playerPos, this.actorPositions, this.playerRoot);
    const clamped = clampPlayerPosition(
      playerPos.x,
      playerPos.z,
      prevZ,
      state.upgrades.lahan_baru,
      Boolean(state.upgrades.lahan_baru && state.sideBusiness === 'laundry' && state.upgrades.laundry_mewah),
      this._clampOut
    );
    if (clamped.x !== playerPos.x || clamped.z !== playerPos.z) {
      playerPos.x = clamped.x;
      playerPos.z = clamped.z;
      this.playerRoot.position.x = clamped.x;
      this.playerRoot.position.z = clamped.z;
    }
  }

  private npcAvoidTurn = new WeakMap<THREE.Object3D, { sign: 1 | -1; expiresAt: number }>();
  private readonly _steerOptions: SteerOptions = {
    actorPositions: this.actorPositions,
    colliders: this.colliders,
    koiPondVisible: false,
    npcAvoidTurn: this.npcAvoidTurn,
    state: undefined,
    skipBench: false,
    playerObj: this.playerRoot,
  };

  private steerAroundActors(
    selfObj: THREE.Object3D,
    pos: THREE.Vector3,
    goalDx: number,
    goalDz: number,
    state?: GameState,
    skipBench = false
  ): { dirX: number; dirZ: number } {
    const opts = this._steerOptions;
    opts.actorPositions = this.actorPositions;
    opts.colliders = this.colliders;
    opts.koiPondVisible = this.kolamMewahGroup.visible;
    opts.npcAvoidTurn = this.npcAvoidTurn;
    opts.state = state;
    opts.skipBench = skipBench;
    opts.playerObj = this.playerRoot;
    return steerAroundActorsImpl(selfObj, pos, goalDx, goalDz, opts, this._steerOut);
  }

  /** Rebuild hanya ketika progres berubah; root efek tidur tetap stabil. */
  public get ownerInterior() { return this.ownerRoomScene; }

  private syncOwnerRoomProgress(raw: OwnerHouseProgress | undefined, decor: GameState['ownerDecor'], inventory?: GameState['ownerFurniture'], look?: OwnerRoomScene['savedLook']): boolean {
    const progress = normalizeOwnerHouse(raw);
    const useNewAssets = this.ownerRoomAssets.ready && !this.ownerRoomScene.assets && !this.ownerRoomActive;
    if (sameOwnerHouse(progress, this.ownerRoomScene.progress) && !useNewAssets) {
      const layout = this.ownerRoomScene.layout;
      if (layout.saved !== decor || layout.savedInventory !== inventory || this.ownerRoomScene.savedLook !== look) {
        layout.load(decor, inventory);
        this.ownerRoomScene.loadLook(look);
        this.shadowDirty = true;
        return true;
      }
      return false;
    }
    const previous = this.ownerRoomScene;
    if (progress.house !== previous.progress.house) syncOwnerHouseFacade(this.scene, progress.house);
    const assets = previous.assets ?? (this.ownerRoomAssets.ready && !this.ownerRoomActive ? this.ownerRoomAssets : undefined);
    const next = new OwnerRoomScene(progress, assets, this.ownerRoomAssets);
    next.layout.load(decor, inventory);
    next.loadLook(look);
    next.group.visible = this.ownerRoomActive;
    if (!previous.lampEnabled) next.toggleLamp();
    for (const obj of previous.getInteractables()) this.removeInteractable(obj);
    next.group.add(this.ownerRoomEffects);
    previous.guest.hide();
    removeAndDispose(this.scene, previous.group);
    this.ownerRoomScene = next;
    this.scene.add(next.group);
    if (this.ownerRoomActive) this.scene.showOwnerRoom(next.group, this.playerRoot);
    for (const obj of next.getInteractables()) this.interactables.push(obj);
    this.shadowDirty = true;
    return true;
  }

  /** Collider perabot Rumah Juragan (dipakai saat pemain berada di dalam rumah). */
  public get ownerRoomColliders(): AABB[] {
    return this.ownerRoomScene.colliders;
  }

  /** Wadah visual interior Rumah Juragan (tempat efek tidur di kasur ditempel agar tidak ikut tersembunyi). */
  public get ownerRoomEffectRoot(): THREE.Object3D {
    return this.ownerRoomEffects;
  }

  /** Tekan saklar lampu Rumah Juragan; true = lampu menyala. */
  public toggleOwnerRoomLamp(): boolean {
    return this.ownerRoomScene.toggleLamp();
  }

  /** Tampilkan interior Rumah Juragan & sembunyikan dunia luar sampai pemain keluar. */
  public enterOwnerRoom(): void {
    if (!this.ownerRoomActive) {
      // If loading finished since the last world sync, install before the room becomes visible.
      if (this.ownerRoomAssets.ready && !this.ownerRoomScene.assets) {
        this.syncOwnerRoomProgress(this.ownerRoomScene.progress, this.ownerRoomScene.layout.saved, this.ownerRoomScene.layout.savedInventory, this.ownerRoomScene.savedLook);
      }
      this.treeBatches.setSuspended(true);
      this.scene.background = this.ownerRoomBackdrop;
      this.scene.fog = null;
    }
    this.scene.showOwnerRoom(this.ownerRoomScene.group, this.playerRoot);
    this.shadowDirty = true;
  }

  public exitOwnerRoom(): void {
    if (!this.ownerRoomActive) return;
    this.ownerRoomScene.rest.leave();
    this.scene.showExterior();
    this.treeBatches.setSuspended(false);
    this.scene.background = this.weatherSky.currentSky;
    this.scene.fog = this.outdoorFog;
    this.shadowDirty = true;
  }

  public update(
    dt: number,
    elapsed: number,
    state: GameState,
    playerPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    isIsometric: boolean
  ) {
    this.animFrameCounter = (this.animFrameCounter + 1) & 7;
    this.animFrameParity = this.animFrameCounter & 1;
    this.refreshActorPositions();
    if (!this.warungPlayer.active && !this.playerRig?.isSitting) {
      this.resolvePlayerActorCollisions(playerPos, state);
    }
    this.updateElevator(dt, playerPos);
    this.updatePlayerHandProp(dt, elapsed, state);
    this.updateQuestMarker(dt, elapsed, state);
    const cutaway = this.updateRoomCutaway(dt, playerPos, cameraPos, isIsometric, state);
    const { inRoom, playerFloor, showRoofA, showRoofB } = cutaway;
    if (!this.ownerRoomActive) {
      this.updateKoiPond(elapsed, playerPos);
      this.updateFountain(elapsed, playerPos);
      this.updateGardenLife(elapsed, playerPos);
      this.sultanFx.update(elapsed, this.starterRibMat, this.starterWallMat);
    }

    this.updateWallCutaway(cameraPos, playerPos, isIsometric, inRoom, playerFloor);
    this.roomFrontKit.rows.sync();
    this.updateOcclusion(cameraPos, playerPos, state, dt, elapsed, isIsometric, showRoofA, showRoofB);
    this.roomAmbient.rows.sync();

    this.updateOutdoorSeparation(state);
    this.updatePakRtIntro(dt, elapsed, playerPos, state);
    this.updateBuDewiWalk(dt, state);
    if (!this.ownerRoomActive) this.updatePets(dt, elapsed, state);
    this.updateStaff(dt, elapsed, state, playerPos);
    this.updateProspectiveFlow(dt, state);
    this.updateOjol(dt);
    this.updateNightGuest(dt);
    this.updateLaundryMachines(dt, elapsed, state);
    this.updateWarungCustomers(dt, elapsed, state);
    this.syncStreetCrowd(state.timeOfDay, state.weather === 'rain', dt);
    this.updateTraffic(dt, playerPos);
    this.updateMobilePerf(dt, elapsed, playerPos);
    this.updateDramaBadge(state, elapsed);
    const raining = this.updateWeather(dt, elapsed, state, playerPos);
    this.updateStreetWalkers(dt, state, playerPos);
    if (this.warungPlayer.active) this.warungPlayer.props();
    this.updateWifiAlert(elapsed, state);
    this.updateRouterInstallFx(dt);
    this.clouds.drift(dt);
    if (!this.ownerRoomActive && this.animFrameParity === 0) {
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
    this.updateTerraceWallClock(
      state.timeOfDay,
      Boolean(state.yardDecor?.jam_dinding),
      playerPos.x,
      playerPos.z,
      state.weather ?? 'sunny'
    );
    this.updateTerraceWeatherBoard(state.day, state.timeOfDay, state.weather, state.activeSeasonEvent?.kind === 'hujan_ekstrem');
    this.updateTerraceHangingPot(elapsed, Boolean(state.yardDecor?.pot_gantung));
    this.atmosphereFx.update(
      dt,
      state.timeOfDay,
      raining,
      this.weatherSky.isSnowing,
      playerPos.x,
      playerPos.z,
      getSeasonForDay(state.day).id,
      this.weatherFxEnabled
    );
    this.updateAmbientWindAndSteam(dt, raining);
    if (this.ownerRoomActive) {
      const room=this.ownerRoomScene;
      room.rest.step(room.group, room.layout, this.yardCat ? null : this.petCatGroup, state, dt);
      this.ownerRoomScene.setLampForHour(state.timeOfDay);
      this.ownerRoomScene.updateWallCutaway(cameraPos.x, cameraPos.z, playerPos.x, playerPos.z, dt);
      this.scene.showOwnerRoom(this.ownerRoomScene.group, this.playerRoot);
    }
  }

  /** Animasi zero-alloc: pohon bergoyang angin, jemuran bergoyang & diangkat saat hujan, serta uap masakan Warung Bu Dewi. */
  private updateAmbientWindAndSteam(dt: number, isRaining: boolean): void {
    this.ambientSwayElapsed += dt;
    const t = this.ambientSwayElapsed;
    const windAmp = isRaining ? 0.042 : 0.016;
    const windFreq = isRaining ? 2.6 : 1.25;
    // Keep the wind clock but don't touch hidden outdoor geometry.
    if (this.ownerRoomActive) return;
    for (let i = 0; i < this.swayTrees.length; i++) {
      const tr = this.swayTrees[i];
      tr.group.rotation.z = Math.sin(t * windFreq + tr.phase) * windAmp;
      tr.group.rotation.x = Math.cos(t * windFreq * 0.8 + tr.phase) * windAmp * 0.55;
    }

    // Baju jemuran bergoyang angin & otomatis diangkat/sembunyi saat hujan deras
    this.jemuranClothesGroup.visible = !isRaining;
    if (!isRaining && this.jemuranGroup.visible) {
      for (let i = 0; i < this.jemuranShirtPivots.length; i++) {
        this.jemuranShirtPivots[i].rotation.x = Math.sin(t * 2.1 + i * 1.15) * 0.14;
      }
    }

    // Kepulan uap masakan Warung Bu Dewi saat warung buka & Bu Dewi hadir (ikut visibilitas bara api)
    if (this.warungCookingSteam) {
      const steamOn = Boolean(this.warungEmbers?.visible);
      this.warungCookingSteam.visible = steamOn;
      if (steamOn) {
        const frying = this.buDewiRig?.activeGesture === 'fry';
        const puffs = this.warungCookingSteam.children;
        for (let i = 0; i < puffs.length; i++) {
          const puff = puffs[i] as THREE.Mesh;
          const ph = ((t * 0.72 + (typeof puff.userData.phase === 'number' ? puff.userData.phase : i)) % 1.0);
          puff.position.y = ph * (frying ? .82 : .56);
          puff.position.x = (i - 2) * 0.04 + Math.sin(t * 1.8 + i * 1.3) * 0.08 * ph;
          const sc = 0.65 + ph * 0.9;
          puff.scale.setScalar(sc);
          const m = puff.material as THREE.MeshBasicMaterial;
          m.opacity = Math.sin(ph * Math.PI) * (frying ? .23 : .115);
        }
      }
    }
  }

  private _wallCutawayHost: WallCutawayHost | null = null;

  /** Cutaway dinding/atap pemburu garis pandang kamera — isinya di `./wallCutaway.ts`. */
  private updateWallCutaway(cameraPos: THREE.Vector3, playerPos: THREE.Vector3, isIsometric: boolean, inRoom: boolean, playerFloor: number) {
    let host = this._wallCutawayHost;
    if (!host) {
      const self = this;
      host = {
        get currentSideBusiness() { return self.currentSideBusiness; },
        get laundryBackWall() { return self.laundryBackWall; },
        get laundryRightWall() { return self.laundryRightWall; },
        get laundryLeftWallGroup() { return self.laundryLeftWallGroup; },
        get roofGroup() { return self.roofGroup; },
        get blockBRoof() { return self.blockBRoof; },
        get ceilingMesh() { return self.ceilingMesh; },
        get rooms() { return self.rooms; },
      };
      this._wallCutawayHost = host;
    }
    updateWallCutawayState(host, cameraPos, playerPos, isIsometric, inRoom, playerFloor);
  }

  private _outdoorSeparationHost: OutdoorSeparationHost | null = null;

  /** Pemisahan anti-tumpuk NPC lantai 1 — isinya di `./outdoorSeparation.ts`. */
  private updateOutdoorSeparation(_state: GameState) {
    let host = this._outdoorSeparationHost;
    if (!host) {
      const self = this;
      host = {
        get outdoorRigCount() { return self.outdoorRigCount; },
        set outdoorRigCount(v) { self.outdoorRigCount = v; },
        get outdoorRigPool() { return self.outdoorRigPool; },
        get rooms() { return self.rooms; },
        get prospectiveRig() { return self.prospectiveRig; },
        get staffRig() { return self.staffRig; },
        get laundryStaffRig() { return self.laundryStaffRig; },
        get pakRtRig() { return self.pakRtRig; },
        get nightGuestRig() { return self.nightGuestRig; },
        get movingInTenant() { return self.movingInTenant; },
        get departingProspective() { return self.departingProspective; },
        get departingNightGuest() { return self.departingNightGuest; },
        get ojolRig() { return self.ojolRig; },
        get departingOjol() { return self.departingOjol; },
        get rivalSomadRig() { return self.rivalSomadRig; },
        get buDewiRig() { return self.buDewiRig; },
        get buDewiWalkState() { return self.buDewiWalkState; },
        get streetWalkers() { return self.streetWalkers; },
      };
      this._outdoorSeparationHost = host;
    }
    updateOutdoorSeparationState(host);
  }

  private buDewiWalkState: 'away' | 'arriving' | 'present' | 'leaving' = 'away';
  private buDewiRouteIdx = 0;

  /**
   * Bu Dewi walks to her warung before service and walks home after cleanup
   * instead of popping in/out. She follows the sidewalk up to Warung Pecel, then loops
   * around the east side behind the stall so she never clips through the warung counter.
   */
  private _buDewiWalkHost: BuDewiWalkHost | null = null;

  /** Langkah Bu Dewi ke/pulang warung — isinya di `./buDewiWalkSystem.ts`. */
  private updateBuDewiWalk(dt: number, state: GameState): void {
    let host = this._buDewiWalkHost;
    if (!host) {
      const self = this;
      host = {
        get buDewiRig() { return self.buDewiRig; },
        buDewiRoute: KosWorld.BU_DEWI_ARRIVE_ROUTE,
        get isRaining() { return self.isRaining; },
        get buDewiWalkState() { return self.buDewiWalkState; },
        set buDewiWalkState(v) { self.buDewiWalkState = v; },
        get buDewiRouteIdx() { return self.buDewiRouteIdx; },
        set buDewiRouteIdx(v) { self.buDewiRouteIdx = v; },
      };
      this._buDewiWalkHost = host;
    }
    const shift = this.warungShift;
    const onDuty = shift.update(dt, state.day, state.timeOfDay, host, !!this.warungVisits?.occupied);
    updateBuDewiWalkState(host, dt, onDuty, shift.approachSpeed);
    this.warungLights?.sync(shift, this.buDewiRig);
    if (this.warungBuDewi) this.warungBuDewi.visible = onDuty;
    if (this.warungEmbers) this.warungEmbers.visible = shift.heat;
  }

  private _mobilePerfHost: MobilePerfHost | null = null;

  /** Optimasi mobile (cull interior & lampu kamar) — isinya di `./mobilePerfSystem.ts`. */
  private updateMobilePerf(dt: number, _elapsed: number, playerPos: THREE.Vector3) {
    let host = this._mobilePerfHost;
    if (!host) {
      const self = this;
      host = {
        get buDewiRig() { return self.buDewiRig; },
        get animFrameParity() { return self.animFrameParity; },
        get isMobileGpu() { return self.isMobileGpu; },
        get isAndroidGpu() { return self.isAndroidGpu; },
        get roomCullDistSq() { return self.roomCullDistSq; },
        get mobileCullFrame() { return self.mobileCullFrame; },
        set mobileCullFrame(v) { self.mobileCullFrame = v; },
        get rooms() { return self.rooms; },
        get mobileRoomLight() { return self.mobileRoomLight; },
        get mobileBathLight() { return self.mobileBathLight; },
      };
      this._mobilePerfHost = host;
    }
    updateMobilePerfState(host, dt, playerPos);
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
      get yardFloorMat() { return self.yardFloorMat; },
      get yardBMat() { return self.yardBMat; },
      get rainWetExtMats() { return self.rainWetExtMats; },
      get snowGroup() { return self.snowGroup; },
      get snowCoverGroup() { return self.snowCoverGroup; },
      get snowGeo() { return self.snowGeo; },
      get snowSpeeds() { return self.snowSpeeds; },
      get weatherFxEnabled() { return self.weatherFxEnabled; },
      get outdoorVisualsVisible() { return !self.ownerRoomActive; },
      get outdoorFog() { return self.outdoorFog; },
      get skyDomeMat() { return self.skyDomeMat; },
      get sunLight() { return self.sunLight; },
      get hemiLight() { return self.hemiLight; },
      get ambientLight() { return self.ambientLight; },
      get fillLight() { return self.fillLight; },
      get porchLights() { return self.porchLights; },
      get streetLight() { return self.streetLight; },
      get streetLamps() { return self.streetLamps; },
      get streetLampGlowMats() { return self.streetLampGlowMats; },
      get nightLampHalos() { return self.nightLampHalos; },
      get cozyWindowMats() { return self.cozyWindowMats; },
      get tvWindowMats() { return self.tvWindowMats; },
      get porchBulbMats() { return self.porchBulbMats; },
      get sunShaftMats() { return self.roomAmbient.sunShaftMats; },
      get vehicleHeadlightMats() { return self.vehicleHeadlightMats; },
      get clouds() { return self.clouds; },
      get playerRig() { return self.warungPlayer.active ? null : self.playerRig; },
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
    const seasonId = getSeasonForDay(state.day).id;
    if (seasonId !== this.kosanPlantScatterSeason) {
      this.kosanPlantScatterSeason = seasonId;
      void this.kosanPlantScatter.setSeason(seasonId).then(() => {
        if (this.kosanPlantScatterMounts.length > 0) {
          for (const old of this.kosanPlantScatterMounts) {
            const idx = this.treeModelMounts.indexOf(old);
            if (idx >= 0) this.treeModelMounts.splice(idx, 1);
          }
          this.kosanPlantScatterMounts.length = 0;
        }
        for (const m of this.kosanPlantScatter.getFoliageMounts()) {
          const mount = { group: m.group, scale: m.scale };
          this.treeModelMounts.push(mount);
          this.kosanPlantScatterMounts.push(mount);
        }
      });
    }
    const weather = state.weather ?? 'sunny';
    if (this.grassSeasonDay !== state.day || this.grassSeasonWeather !== weather) {
      this.grassSeasonDay = state.day;
      this.grassSeasonWeather = weather;
      const grass = this.groundPlane.material;
      if (grass instanceof THREE.MeshStandardMaterial || grass instanceof THREE.MeshLambertMaterial) grass.color.setHex(getSeasonGrassTint(state.day, weather));
    }
    this.seasonalFoliage.update(dt, elapsed, state.day, weather, this.treeModelMounts);
    this.drySeasonLitter.sync(state.day, weather, this.weatherFxEnabled && !this.ownerRoomActive);
    updateRoofRunoff(this.roofRunoffStreams, dt, isRaining && this.weatherFxEnabled);
    updateNeighborRoofRunoff(this.neighborRoofRunoff, dt, isRaining && this.weatherFxEnabled);
    return isRaining;
  }

  private updateStreetWalkers(dt: number, state: GameState, playerPos: THREE.Vector3) {
    if (!this._streetWalkerCtx) {
      const self = this;
      this._streetWalkerCtx = {
        get walkers() { return self.streetWalkers; },
        get talkingStreetNpcId() { return self.talkingStreetNpcId; },
        get animFrameParity() { return self.animFrameParity; },
        get buDewiPresent() { return self.buDewiWalkState === 'present' && !self.warungVisits?.group.visible; },
        rotateStreetWalker: (w: StreetWalkerEntity, spawnX: number) =>
          self.rotateStreetWalker(w as (typeof self.streetWalkers)[number], spawnX),
      };
    }
    const radius = this.warungVisits?.group.visible ? 15 : 12;
    const near = (playerPos.x - 4.7) ** 2 + (playerPos.z - southZ(19.5)) ** 2 < radius * radius;
    const shift = this.warungShift;
    const serving = this.buDewiWalkState === 'present' && (shift.phase === 'open' || shift.phase === 'last');
    if (!this.warungVisits && near && serving) {
      this.warungVisits = new WarungVisits();
      this.scene.add(this.warungVisits.group);
    }
    this.warungVisits?.update(dt, this.buDewiRig, serving, near, this.streetWalkers, this.isRaining,
      GRAPHICS_PRESETS[this.graphicsPreset].maxStreetWalkers, this.talkingStreetNpcId, shift.admit, shift.heat);
    updateStreetWalkersSystem(
      this._streetWalkerCtx,
      dt,
      state,
      playerPos,
      this.streetCrowdLevels.pedestrianDensity,
      GRAPHICS_PRESETS[this.graphicsPreset].maxStreetWalkers
    );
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

  private skyEnvCache: SkyEnvParams | null = null;

  /**
   * Referensi langsung ke warna langit, pantulan tanah, & arah matahari yang sedang aktif (tanpa alokasi).
   * Dipakai main.ts untuk membangun ulang environment map PMREM saat jam berganti.
   */
  public getSkyEnv(): SkyEnvParams | null {
    if (!this.skyDomeMat) return null;
    const u = this.skyDomeMat.uniforms;
    if (!this.skyEnvCache) {
      this.skyEnvCache = {
        top: u.topColor.value as THREE.Color,
        horizon: u.horizonColor.value as THREE.Color,
        ground: this.weatherSky.currentGroundColor,
        sunDir: u.sunDir.value as THREE.Vector3,
        sunStrength: u.sunStrength.value as number,
        warmBounceStrength: this.weatherSky.warmBounceStrength,
      };
    } else {
      this.skyEnvCache.sunStrength = u.sunStrength.value as number;
      this.skyEnvCache.warmBounceStrength = this.weatherSky.warmBounceStrength;
    }
    return this.skyEnvCache;
  }

  /** Ambil intensitas pantulan lingkungan (PMREM) aktif agar zona samping bisa berbagi tanpa membuat PMREM baru. */
  public getEnvironmentIntensity(): number {
    const envScene = this.scene as THREE.Scene & { environmentIntensity?: number };
    const v = envScene.environmentIntensity;
    return typeof v === 'number' && Number.isFinite(v) ? v : 0.35;
  }

  /**
   * Bagikan PMREM `scene.environment` milik KosWorld ke scene zona samping (0 VRAM tambahan),
   * selaraskan `environmentIntensity`, dan terapkan fallback metalness aman jika envMap belum siap.
   */
  public applySharedEnvironmentTo(
    targetScene: THREE.Scene,
    timeOfDay?: number,
    weather: MistWeather = 'sunny'
  ): void {
    targetScene.environment = this.scene.environment;
    this.syncSharedEnvironmentIntensity(targetScene, timeOfDay, weather);
    syncSceneMetalnessFallback(targetScene);
  }

  private sharedEnvHour = Number.NaN;
  private sharedEnvWeather: MistWeather | null = null;
  private sharedEnvIntensity = 0.35;

  /**
   * Perbarui `environmentIntensity` scene zona samping mengikuti jam & cuaca secara ringan (zero-alloc,
   * tanpa traverse seluruh scene tiap frame). Hasil dihitung ulang hanya saat jam/cuaca berubah berarti.
   */
  public syncSharedEnvironmentIntensity(
    targetScene: THREE.Scene,
    timeOfDay?: number,
    weather: MistWeather = 'sunny'
  ): void {
    let intensity = this.getEnvironmentIntensity();
    if (typeof timeOfDay === 'number' && Number.isFinite(timeOfDay)) {
      if (!(Math.abs(timeOfDay - this.sharedEnvHour) < 0.05 && weather === this.sharedEnvWeather)) {
        const isRaining = weather === 'rain';
        const isSnow = weather === 'cloudy';
        const light = computeLighting(timeOfDay, isRaining);
        const mist = computeMorningMist(timeOfDay, weather);
        intensity = computeAtmosphereColors(
          light.phase,
          light.t,
          light.sunIntensity,
          isRaining,
          mist,
          isSnow
        ).envIntensity;
        this.sharedEnvHour = timeOfDay;
        this.sharedEnvWeather = weather;
        this.sharedEnvIntensity = intensity;
      } else {
        intensity = this.sharedEnvIntensity;
      }
    }
    const envTarget = targetScene as THREE.Scene & { environmentIntensity?: number };
    if (envTarget.environmentIntensity !== intensity) {
      envTarget.environmentIntensity = intensity;
    }
  }

  /**
   * Sinkronkan state langit siang-malam KosWorld tanpa menjalankan loop update penuh,
   * supaya `getSkyEnv()` & refresh PMREM tetap akurat saat pemain berada di zona samping.
   */
  public syncDayNightLighting(hour: number, weather: MistWeather = 'sunny'): void {
    this.updateDayNightLighting(hour, weather === 'rain', weather);
  }

  private updateCloudMatrices() {
    this.clouds.updateMatrices();
  }

  private _occlusionHost: CameraOcclusionHost | null = null;

  private updateCameraOcclusionFade(cameraPos: THREE.Vector3, playerPos: THREE.Vector3, cameraClampEnabled = true) {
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
        get cameraWallHitDist() { return self.cameraWallHitDist; },
        set cameraWallHitDist(v) { self.cameraWallHitDist = v; },
      };
      this._occlusionHost = host;
    }
    if (!cameraClampEnabled) host.cameraWallHitDist = Number.POSITIVE_INFINITY;
    stepCameraOcclusionFade(host, cameraPos, playerPos);
    if (cameraClampEnabled) applyCameraWallClamp(host, cameraPos, playerPos);
  }

  private updateDayNightLighting(
    hour: number,
    isRaining = false,
    weather: 'sunny' | 'rain' | 'cloudy' = 'sunny'
  ) {
    this.weatherSky.updateDayNightLighting(this.getWeatherSkyHost(), hour, isRaining, weather);
  }

  /** Untaian lampu teras: nyala & berkelip pelan saat malam, redup saat hujan, padam siang. */
  private updateTerraceStringLights(elapsed: number, hour: number, weather: 'sunny' | 'rain' | 'cloudy') {
    updateTerraceStringLights(this.terraceStringLights, elapsed, hour, weather);
  }

  /** Lonceng angin teras: bergoyang pelan memakai elapsed & berbunyi "ting-ting" sesekali. */
  private updateTerraceWindChime(
    dt: number,
    elapsed: number,
    hour: number,
    weather: 'sunny' | 'rain' | 'cloudy',
    owned: boolean
  ) {
    updateTerraceWindChime(this.terraceWindChime, elapsed, owned);
    const volume = this.windChimeTimer.update(dt, hour, weather, owned);
    if (volume > 0) this.onWindChime?.(volume);
  }

  /** Jam dinding teras: terlihat setelah dibeli, jarum mengikuti jam in-game, & berdetak saat pemain dekat. */
  private updateTerraceWallClock(
    hour: number,
    owned: boolean,
    playerX: number,
    playerZ: number,
    weather: 'sunny' | 'rain' | 'cloudy'
  ) {
    const volume = updateTerraceWallClock(this.terraceWallClock, hour, owned, playerX, playerZ, weather);
    if (volume > 0) this.onClockTick?.(volume);
  }

  /** Papan prakiraan cuaca teras: 3 jam terdekat & terbit/terbenam, digambar ulang saat jam/hari berubah. */
  private updateTerraceWeatherBoard(day: number, hour: number, weather: GameState['weather'], extremeRain: boolean) {
    updateTerraceWeatherBoard(this.terraceWeatherBoard, day, hour, weather, extremeRain);
  }

  /** Pot gantung teras: terlihat setelah dibeli, pot & daun sulurnya bergoyang pelan. */
  private updateTerraceHangingPot(elapsed: number, owned: boolean) {
    updateTerraceHangingPot(this.terraceHangingPot, elapsed, owned);
  }

  /** Kilatan petir singkat di langit + picu suara guntur; berhenti saat hujan reda. */
  private updateLightning(dt: number, hour: number, raining: boolean) {
    const storm = this.lightningStorm;
    // Opsi "Efek cuaca" OFF: jangan gambar kilat sama sekali & bersihkan sisa kilatan (mekanik tetap).
    if (!this.weatherFxEnabled) {
      if (storm.flashing || storm.struckThisFrame) {
        storm.reset();
        this.weatherSky.applyLightning(this.getWeatherSkyHost(), 0, 0, 1, 0);
      }
      return;
    }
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
  private updateShootingStar(dt: number, hour: number, weather: 'sunny' | 'rain' | 'cloudy') {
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

  private _elevatorHost: ElevatorSystemHost | null = null;

  /** Animasi kabin & pintu lift — isinya di `./elevatorSystem.ts`. */
  private updateElevator(dt: number, playerPos: THREE.Vector3) {
    let host = this._elevatorHost;
    if (!host) {
      const self = this;
      host = {
        scene: this.scene,
        get rooms() { return self.rooms; },
        get elevatorGroup() { return self.elevatorGroup; },
        get elevatorCabinGroup() { return self.elevatorCabinGroup; },
        get elevatorTargetY() { return self.elevatorTargetY; },
        get elevatorDoors() { return self.elevatorDoors; },
        get elevatorDoorHoldTimer() { return self.elevatorDoorHoldTimer; },
        set elevatorDoorHoldTimer(v) { self.elevatorDoorHoldTimer = v; },
      };
      this._elevatorHost = host;
    }
    updateElevatorSystem(host, dt, playerPos);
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

  private _questMarkerHost: QuestMarkerHost | null = null;

  /** Penanda tugas 3D (logikanya di `./questMarkerSystem.ts`). */
  private updateQuestMarker(dt: number, elapsed: number, state: GameState) {
    let host = this._questMarkerHost;
    if (!host) {
      const self = this;
      host = {
        get questMarker() {
          return self.questMarker;
        },
        get rooms() {
          return self.rooms;
        },
        get questTargetTimer() {
          return self.questTargetTimer;
        },
        set questTargetTimer(v: number) {
          self.questTargetTimer = v;
        },
        get cachedQuestTarget() {
          return self.cachedQuestTarget;
        },
        set cachedQuestTarget(v) {
          self.cachedQuestTarget = v;
        },
      };
      this._questMarkerHost = host;
    }
    updateQuestMarkerSystem(host, dt, elapsed, state);
  }
  /** State cutaway dipakai ulang tiap frame (tanpa objek hasil baru di render loop). */
  private readonly _roomCutaway = {
    inRoom: false,
    playerFloor: 1 as 1 | 2,
    showRoofA: true,
    showRoofB: true,
  };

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
    const out = this._roomCutaway;
    out.inRoom = inRoom;
    out.playerFloor = playerFloor;
    out.showRoofA = showRoofA;
    out.showRoofB = showRoofB;
    return out;
  }

  private _koiPondHost: KoiPondAnimHost | null = null;
  private _sideBusinessAnimHost: SideBusinessAnimHost | null = null;

  private getSideBusinessAnimHost(): SideBusinessAnimHost {
    let host = this._sideBusinessAnimHost;
    if (!host) {
      const self = this;
      host = {
        get laundryMachines() { return self.laundryMachines; },
        get laundryRealismRefs() { return self.laundryRealismRefs; },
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
    this.updateCameraOcclusionFade(cameraPos, this.warungPlayer.active ? this.playerRoot.position : playerPos, dt > 0);

    if (this.playerRig) {
      // Postur lari tetap tegak lurus (tanpa condong miring ke depan).
      this.playerRig.group.rotation.x = 0;
      this.playerRig.update(dt);
    }

    this.feedback.update(dt, this.scene);

    for (let idx = 0; idx < this.rooms.length; idx++) {
      const rv = this.rooms[idx];
      rv.door.currentAngle += (rv.door.targetAngle - rv.door.currentAngle) * Math.min(1, dt * 8);
      rv.door.pivot.rotation.y = rv.door.currentAngle;
      rv.bathDoor.currentAngle += (rv.bathDoor.targetAngle - rv.bathDoor.currentAngle) * Math.min(1, dt * 8);
      rv.bathDoor.pivot.rotation.y = rv.bathDoor.currentAngle;

      // Closed-room interior culling: hide high-poly beds/chairs/fans/furniture inside closed rooms when player is outside!
      // Cuts late-game draw calls by ~600+ meshes with zero visual difference (re-enables the instant door opens > 3° or roof cuts away).
      const roomInteriorVisible =
        roomDoorOpenForView(rv.door.currentAngle) ||
        (playerPos.z < -2.2 && Math.abs(playerPos.x - rv.centerX) < 3.6 && Math.abs(playerPos.y - rv.baseY) < 2.2) ||
        (!showRoofA && rv.block === 'A') ||
        (!showRoofB && rv.block === 'B');
      const shouldCullInterior = !roomInteriorVisible;
      rv.indoorDetails.visible = showRoomDetails(
        shouldCullInterior, rv.frontWallGroup.visible, cameraPos.x, cameraPos.z,
        playerPos.x, playerPos.z, rv.centerX
      );
      if (rv.interiorCulled !== shouldCullInterior) {
        rv.interiorCulled = shouldCullInterior;
        for (const ft in rv.furnitureMeshes) {
          const fg = rv.furnitureMeshes[ft as FurnitureType];
          fg.visible = !shouldCullInterior && Boolean(fg.userData.installed);
        }
      }

      const rState = state.rooms[idx];
      if (!this.ownerRoomActive) stepRoomDamageVisuals(rv, rState, elapsed, idx, shouldCullInterior);
      if (!this.ownerRoomActive && !shouldCullInterior && rv.furnitureMeshes.kipas.visible && rState?.fanOn !== false) {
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
        if (!this.ownerRoomActive && rv.tenantRig.group.visible) {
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
            // Ambang jaraknya mengikuti preset grafis (Hemat lebih agresif daripada Tinggi).
            const tenantDist = Math.hypot(tp.x - playerPos.x, tp.z - playerPos.z);
            const hiddenIdle = isIsometric && shouldCullInterior && act === 'in_room' &&
              !rState?.doorOpen && !rState?.invitedIn && !rv.tenantRig.activeGesture &&
              this.talkingTenantRoomIndex !== idx && !nearJuragan && tp.z < -3.65 &&
              seatedViews.get(rv.tenantRig.group)?.hidden;
            if (hiddenIdle) {
              // Keep simulation and interaction live. Only sample the hidden
              // idle pose at the far tier, staggered across the four frames.
              if ((this.animFrameCounter & 3) === (idx & 3)) rv.tenantRig.update(dt * 4);
            } else if (tenantDist < this.tenantAnimNearDist) {
              rv.tenantRig.update(dt);
            } else if (tenantDist < this.tenantAnimMidDist) {
              if ((this.animFrameCounter & 1) === (idx & 1)) {
                rv.tenantRig.update(dt * 2);
              }
            } else if ((this.animFrameCounter & 3) === (idx & 3)) {
              rv.tenantRig.update(dt * 4);
            }
          }
        }
      }
    }
  }

  private _pakRtIntroHost: PakRtIntroHost | null = null;

  private getPakRtIntroHost(): PakRtIntroHost {
    let host = this._pakRtIntroHost;
    if (!host) {
      const self = this;
      host = {
        scene: this.scene,
        get pakRtReqId() { return self.pakRtReqId; },
        set pakRtReqId(v) { self.pakRtReqId = v; },
        get pakRtRig() { return self.pakRtRig; },
        set pakRtRig(v) { self.pakRtRig = v; },
        get pakRtBadge() { return self.pakRtBadge; },
        set pakRtBadge(v) { self.pakRtBadge = v; },
        get pakRtPhase() { return self.pakRtPhase; },
        set pakRtPhase(v) { self.pakRtPhase = v; },
        get pakRtOnArrived() { return self.pakRtOnArrived; },
        set pakRtOnArrived(v) { self.pakRtOnArrived = v; },
        get pakRtOnLeft() { return self.pakRtOnLeft; },
        set pakRtOnLeft(v) { self.pakRtOnLeft = v; },
        get pakRtLeftNotified() { return self.pakRtLeftNotified; },
        set pakRtLeftNotified(v) { self.pakRtLeftNotified = v; },
      };
      this._pakRtIntroHost = host;
    }
    return host;
  }

  /** Cutscene Pak RT Hendra — isinya di `./pakRtIntroSystem.ts`. */
  private updatePakRtIntro(dt: number, elapsed: number, _playerPos: THREE.Vector3, state: GameState) {
    updatePakRtIntroState(this.getPakRtIntroHost(), dt, elapsed, state);
  }

  private updatePets(dt: number, elapsed: number, state: GameState) {
    let host = this._petsHost;
    if (!host) {
      const self = this;
      host = {
        get petCatGroup() { return self.yardCat; },
        get petDogGroup() { return self.petDogGroup; },
        get actorPositions() { return self.actorPositions; },
        get colliders() { return self.colliders; },
      };
      this._petsHost = host;
    }
    stepPetsAnimation(host, dt, elapsed, state);
    this.stepTenantPetWarmReactions(dt, state);
  }

  private stepTenantPetWarmReactions(dt: number, state: GameState): void {
    const hasCat = Boolean(state.hasPetCat && this.yardCat?.visible);
    const hasDog = Boolean(this.petDogGroup && this.petDogGroup.visible);
    if (!hasCat && !hasDog) return;
    for (let i = 0; i < this.petGreetCooldownByRoom.length; i++) {
      if (this.petGreetCooldownByRoom[i] > 0) {
        this.petGreetCooldownByRoom[i] = Math.max(0, this.petGreetCooldownByRoom[i] - dt);
      }
    }
    this.petGreetCheckTimer -= dt;
    if (this.petGreetCheckTimer > 0) return;
    this.petGreetCheckTimer = 1.25;
    // Query each pet at most once during this sweep across the yard.
    let cat: THREE.Vector3 | undefined;
    let dog: THREE.Vector3 | undefined;

    for (let idx = 0; idx < this.rooms.length; idx++) {
      if (this.petGreetCooldownByRoom[idx] > 0) continue;
      const rv = this.rooms[idx];
      const rig = rv.tenantRig;
      const rState = state.rooms[idx];
      const act = rState?.tenant?.activity;
      if (
        !rig ||
        !rig.group.visible ||
        (act !== 'chatting_yard' && act !== 'garden_bench' && act !== 'strolling_yard')
      ) {
        continue;
      }
      rig.group.getWorldPosition(this.tmpTenantWorld);
      if (this.tmpTenantWorld.y > 0.6) continue;

      let matchedKind: 'cat' | 'dog' | null = null;
      if (hasCat && this.petCatGroup) {
        cat ??= this.petCatGroup.getWorldPosition(this.tmpPetWorld);
        const dx = this.tmpTenantWorld.x - cat.x;
        const dz = this.tmpTenantWorld.z - cat.z;
        if (dx * dx + dz * dz < 2.6 * 2.6) {
          matchedKind = 'cat';
        }
      }
      if (!matchedKind && hasDog && this.petDogGroup) {
        dog ??= this.petDogGroup.getWorldPosition(this.tmpDogWorld);
        const dx = this.tmpTenantWorld.x - dog.x;
        const dz = this.tmpTenantWorld.z - dog.z;
        if (dx * dx + dz * dz < 2.6 * 2.6) {
          matchedKind = 'dog';
        }
      }
      if (matchedKind) {
        this.petGreetCooldownByRoom[idx] = 45;
        this.triggerPetHappy(matchedKind);
        const pet = matchedKind === 'cat' ? this.tmpPetWorld : this.tmpDogWorld;
        pet.y += 0.65;
        this.spawnFeedbackBurst(pet, 'heart');
        this.onTenantPetWarmMoment?.(idx, matchedKind);
        break;
      }
    }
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
    if (state.sideBusiness !== 'laundry') return;
    const p = this.playerRoot.position;
    const lux = Boolean(state.upgrades.laundry_mewah);
    const lot = lux ? LAUNDRY_LOT : LAUNDRY_BASIC_LOT;
    const inside = isPointInsideLaundryInterior(p.x, p.z, lux);
    const nearby = Math.abs(p.x - lot.centerX) < 14 && Math.abs(p.z - lot.centerZ) < 14;
    if (this.playerLaundryBasket?.visible) {
      carryMotion(this.playerLaundryBasket, Boolean(this.playerRig?.isWalking), elapsed, 0.92, 0.34);
    }
    stepLaundryAnimation(this.getSideBusinessAnimHost(), dt, elapsed, state, inside, nearby);
  }

  private updateWarungCustomers(dt: number, elapsed: number, state: GameState) {
    stepWarungAnimation(this.getSideBusinessAnimHost(), dt, elapsed, state);
  }

  private updateTraffic(dt: number, playerPos: THREE.Vector3) {
    if (!this._trafficCtx) {
      const self = this;
      this._trafficCtx = {
        initialPlacement: true,
        get vehicles() { return self.trafficVehicles; },
        get activeOjolScooter() { return self.ojolScooter?.group ?? self.departingOjol?.scooter?.group ?? null; },
        get ojolHonkCooldown() { return self.ojolHonkCooldown; },
        set ojolHonkCooldown(v: number) { self.ojolHonkCooldown = v; },
        makeOmelanSprite: (text) => self.makeOmelanSprite(text),
        get onTrafficHonk() { return self.onTrafficHonk; },
      };
    }
    this.ojolHonkCooldown = updateTrafficSystem(
      this._trafficCtx,
      dt,
      playerPos,
      this.streetCrowdLevels.trafficDensity,
      this.streetCrowdLevels.trafficSpeedMultiplier,
      GRAPHICS_PRESETS[this.graphicsPreset].maxTrafficVehicles
    );
  }

  /** Keramaian jalan mengikuti jam & cuaca — target dihitung ulang saat jam/cuaca berubah,
   *  lalu level aktif digeser halus tiap frame agar perpindahan kendaraan/NPC tidak melompat. */
  private syncStreetCrowd(hour: number, isRaining: boolean, dt: number): void {
    if (hour !== this.streetCrowdHour || isRaining !== this.streetCrowdRain) {
      const firstSync = this.streetCrowdHour === -1;
      this.streetCrowdHour = hour;
      this.streetCrowdRain = isRaining;
      computeStreetCrowdLevelsInto(this.streetCrowdTargets, hour, isRaining);
      if (firstSync) this.streetCrowdLevels.trafficDensity = this.streetCrowdTargets.trafficDensity;
    }
    approachStreetCrowdLevelsInto(this.streetCrowdLevels, this.streetCrowdTargets, dt);
  }

  /** Disposes scene GPU resources and clears runtime collections when tearing down the world. */
  public dispose(): void {
    this.ownerRoomScene.guest.hide();
    this.ownerRoomScene.rest.leave();
    if (this.petCatGroup) removeAndDispose(this.catCarrier, this.petCatGroup);
    this.ownerRoomAssets.dispose();
    this._gameStarted = false;
    for (const room of this.rooms) room.tenantRig?.dispose?.();
    this.playerRig?.dispose?.();
    this.staffRig?.dispose?.();
    for (const walker of this.streetWalkers) walker.rig.dispose?.();
    this.streetWalkers.length = 0;
    this.feedback.dispose(this.scene);
    this.clouds.dispose();
    this.atmosphereFx.dispose();
    disposeVehicleFactorySharedResources();
    disposeTrashPileAssets();
    this.rain.dispose();
    this.nightLampHalos.dispose();
    this.interactRingView.dispose();
    this.rainWetness.dispose();
    this.sultanFx.dispose();
    this.construction.dispose(this.scene);
    this.renovationSpotFx.dispose(this.scene);
    this.roomFrontKit.rows.clear();
    this.roomAmbient.rows.clear();
    this.kosanPlantScatter.dispose();
    this.sunLight.dispose();
    this.instances?.dispose();
    this.shadowVolume?.dispose();
    this.treeBatches.dispose();
    disposeObject3D(this.scene);
    this.kosanPlantScatterMounts.length = 0;
    this.laundryRealismRefs = createEmptyLaundryRealismRefs();
    this.boxGeoCache.dispose();
    for (const m of this.matCache.values()) {
      m.dispose();
    }
    this.matCache.clear();
    this.normalScaleCache.clear();
    if (this.vipBedFloorTex && !this.vipBedFloorTex.userData?.shared) {
      this.vipBedFloorTex.dispose();
    }
    this.vipBedFloorTex = null;
    if (this.gatePillarCleanTex && !this.gatePillarCleanTex.userData?.shared) {
      this.gatePillarCleanTex.dispose();
    }
    this.gatePillarCleanTex = null;
    if (this.gatePillarAbandonedTex && !this.gatePillarAbandonedTex.userData?.shared) {
      this.gatePillarAbandonedTex.dispose();
    }
    this.gatePillarAbandonedTex = null;
    disposeStylizedTextures();
    disposeBadgeTextures();
    disposeRoomSurfaceTextures();
    disposePatternTextures();
    disposeDetailTextures();
    disposePropTextures();
    disposeBedSheetTextures();
    disposeWaterTextures();
    disposeFishModels();
    disposeContactShadowResources();
    disposeHandPropTextures();
    disposeOjolScooterTextures();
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
