import { DeferredFrameWork } from './game/core/deferredFrameWork';
import { FirstKosLoad } from './ui/firstKosLoad';
import { yieldWorldFrame } from './world/worldBuildStages';
import { runGameBoot, showGameBootFailure } from './ui/bootFailure.ts';
import { recordRunActivity, recordRunTransaction } from './game/core/lifetimeStats.ts';
import { rewardForLevel } from './game/core/questAgenda.ts';
import './ui/phone/hub.css';
import {
  createNotificationCenter,
  isBannerLevel,
  pushIncomeNotification,
  pushNotification,
  recentHistory,
  reopenNotification,
  resetNotificationCenter,
  tickNotificationCenter,
  TOAST_VISIBLE_MS,
  type NotificationCenter,
  type NotificationEntry,
  type NotificationLevel,
} from './ui/notifications/notificationCenter';
import { isNotificationEnabled, type NotificationCategory } from './ui/settings/notificationPrefs';
import { ZoneFadeOverlay } from './ui/zoneFade';
import { StabilityMonitor, type StabilityIssue } from './game/core/stabilityMonitor';
import { RuntimeRecoveryScreen } from './ui/runtimeRecoveryScreen';
import { bindTransactionTapGuard } from './ui/transactionTapGuard';
import { prefetchMapNetworkAssets } from './world/mapNetworkPreload';
import { prefetchMapLoadingArt } from './ui/mapLoadingScreen';
import { mapAssetSnapshot, waitForMapAssets, warmMapShaders, withMapBuildDeadline } from './world/mapAssetReadiness';
import {
  findNearBrokenFurniture,
  forecastLeavingTenants,
  predictCashShortfall,
  summarizeDueSoonBills,
} from './game/core/dailyAlerts';

import * as THREE from 'three';
import './style.css';
import './ui/settings/accessibility.css';
import { bindAccessibility } from './ui/settings/accessibility';
import { setMaxProceduralTextureSize, setTextureMaxAnisotropy, setTextureQualityScale } from './world/stylized';
import { createAndroidFxaa } from './world/androidFxaa';
import { createPostProcess, type PostProcessRig } from './world/postProcess';
import { configureGltfKtx2Support } from './world/gltfLoader';
import { ProceduralEnvMap, syncSceneMetalnessFallback } from './world/proceduralEnvMap';
import type { LeftLotZone } from './world/sideZone/leftLotScene';
import type { MarketZone } from './world/sideZone/marketScene';
import {
  applyGraphicsPresetToScene,
  disposeSideZoneGpuExtras,
  SideZoneIdleDisposer,
  SideZoneLightOcclusion,
} from './world/sideZone/sideZonePerf';
import {
  createPortalFloorMarker,
  pulsePortalFloorMarker,
  pulsePortalFloorMarkers,
  ZonePortalWalkthroughTracker,
  type PortalFloorMarker,
} from './world/zonePortalWalkthrough';
import { performGardenFieldAction } from './ui/interactions/gardenFieldAction';
import { advanceLeftLotGardenDay, enableGardenField, syncRainAutoWater } from './game/sideZone/gardenRules';
import { isPlayerOnFishingPier } from './game/sideZone/gardenAnimState';
import {
  canSleepNow,
  EARLY_SLEEP_HOUR,
  hasActiveLaundryWork,
  needsEarlySleepConfirmation,
} from './game/core/sleepRules';
import {
  checkDailyLoginReward,
  claimDailyLoginReward,
  claimOfflineIncome,
  computeOfflineIncome,
  touchLastSeenTimestamp,
} from './game/core/retentionRules';
import { ensureWeeklyChallengeState } from './game/core/weeklyChallengeRules';
import { renderReturnTargetBlock } from './ui/phone/retentionAuditCard';
import { ensureLeftLotShippingBin } from './game/sideZone/shippingBinRules';
import { fulfillCommunityOrder } from './game/sideZone/communityOrderRules';
import { claimAlbumMilestone, type AlbumMilestoneId } from './story/collectionBook';
import { advanceLeftLotExpansionDay, ensureLeftLotExpansion } from './game/sideZone/leftLotExpansionRules';
import { upgradeBagInShop } from './game/sideZone/bagRules';
import {
  GARDEN_EXPANSION_TAB,
  openLeftLotGardenModal,
  type LeftLotGardenModalHost,
} from './ui/modals/leftLotGardenModal';
import {
  closeLeftLotFishingOverlay,
  isLeftLotFishingCastInProgress,
  isLeftLotFishingOverlayOpen,
  openLeftLotFishingModal,
  type LeftLotFishingModalHost,
} from './ui/modals/leftLotFishingModal';
import { openLeftLotShippingBinModal, type LeftLotShippingBinModalHost } from './ui/modals/leftLotShippingBinModal';
import {
  openMarketFishingShopModal,
  openMarketShopModalByKind,
  type MarketShopModalHost,
} from './ui/modals/marketShopModal';
import { openLeftLotBagModal, type LeftLotBagModalHost } from './ui/modals/leftLotBagModal';
import { getSeasonForDay } from './game/core/seasons.ts';
import { weatherAtHour } from './game/core/weatherApp.ts';
import {
  CameraDistancePreset,
  EndgameGoalId,
  FurnitureType,
  GameState,
  InteractableInfo,
  KosThemeId,
  LaundryState,
  RoomState,
  StaffId,
  TenantComplaint,
  WeeklyChallengeState,
  YardDecorId,
} from './types';
import { createDefaultLaundryState, createDefaultRiskState, createInitialState, createRoom, loadStateDetailed, type SaveLoadSource } from './game/save/saveState';
import {
  canUseKosTheme,
  groundFloorFullyOccupied,
  isRoomFloorFull,
} from './game/progressionRules';
import { backupCurrentSave } from './game/save/saveBackup';
import { SaveManager } from './game/save/saveManager';
import {
  classifyDayTxRecovery,
  clearDayTxMarker,
  createDayAdvanceTransaction,
  planDayAdvanceFailure,
  readDayTxMarker,
  recordDayAdvancePhase,
  resolveStateForConsistentSave,
  verifyDayAdvanceResult,
  writeDayTxMarker,
  type DayAdvanceTransaction,
} from './game/save/dayAdvanceTransaction';
import {
  getDefaultSaveStorage,
  hydrateDefaultSaveStorage,
  isCapacitorNativePlatform,
  setSaveWriteErrorHandler,
} from './game/save/saveStorage';
import {
  initCapacitorLifecycle,
  type CapacitorLifecycleHandle,
} from './native/capacitorLifecycle';
import { clearCheckpoint, readCheckpoint, writeCheckpoint } from './game/save/checkpoint';
import { listSaveSlots } from './game/save/saveSlots';
import {
  acceptWaBuDewiRequest,
  cancelAcceptedBuDewiOrder,
  cleanupBuDewiOrderForVacatedRoom,
  declineWaBuDewiRequest,
  evaluateBuDewiDeadline,
  trySpawnWaBuDewiRequest,
} from './game/economy/buDewiErrand';
import { createRandomComplaintForRoom } from './game/tenant/complaints';
import { applySatisfactionChange } from './game/tenant/tenantRules';
import {
  FPS_CAP_ORDER,
  fpsCapLabel,
  getBatterySaver,
  getFpsCap,
  minFrameMsForFps,
  nextFpsCap,
  resolveFpsTarget,
  setBatterySaver,
  setFpsCap,
  type FpsCap,
} from './game/core/perfPrefs';
import {
  createDisplayPeriodTracker,
  isFrameDue,
  trackDisplayPeriod,
  type DisplayPeriodTracker,
} from './game/core/framePacing';
import { boundedSimulationDelta } from './game/core/simulationTiming';
import { GardenRainSync } from './game/sideZone/gardenRainSync';
import { canonicalRoomLayout } from './game/core/canonicalRoomLayout';
import { recordDailyReportSnapshot } from './game/core/weeklyReport';
import { describeJuraganLevel } from './game/core/progression';
import { computeEffectiveRoomRent, getHighestAvailableRoomClass, getRoomBlock } from './game/economy/roomRent';
import { getAccreditationRentCapBonus } from './game/core/accreditation';
import {
  applyGlobalUpgradeRentAdjustment,
  applyRoomUpgradeRentAdjustment,
  computeRoomEffectiveRentForState,
  resolveRentNegotiation,
} from './game/economy/rentUpgrade';
import { getContractPeriodText, scaleMonthlyRentForContract } from './game/economy/rentContracts';
import { DEFAULT_CAMERA_PRESET, isCameraDistancePreset } from './controls/cameraPresets';
import { clearPhoneBadge, pushPhoneBadge } from './game/core/phoneBadge';
import { DAILY_TASKS_ALL_DONE_TOAST, markDailyTasksCelebrated, shouldCelebrateDailyTasks } from './game/core/dailyTaskList';
import { getDailyTaskChallenge, markDailyTaskChallengeClaimed } from './game/core/dailyTaskVariety';
import {
  computeRoomRent,
  formatRp as formatRupiah,
  generateProspectiveTenant,
  GLOBAL_UPGRADES,
  KOS_THEME_CATALOG,
  LAUNDRY_CUSTOMER_POOL,
  roomHasBed,
  YARD_DECOR_CATALOG,
} from './data/data';
import {
  createNamedArcTenant,
  ensureStoryProgress,
  getActiveChapter,
  getCurrentPlayerLevel,
  getRivalStats,
  MAX_STORY_LEVEL,
  pickNextNamedArcForChapter,
  syncAlumni,
} from './story/story';
import { TENANT_SIDE_STORIES } from './story/sideStories';
import { CHARACTER_ARCS } from './story/arcs';
import { ENDING_CATALOG, getEndingSummary, recordEndingAtMilestone } from './story/endings';
import { latchActiveChapterMissions } from './game/core/missionProgress';
import { claimEndgameGoal } from './game/core/endgameGoals';
import { recordTenantDecision } from './game/tenant/tenantLoyalty';
import { getAvailableSideStoriesForTenant } from './game/tenant/tenantStoryAudit';
import { completeSideStoryChoice } from './game/tenant/sideStoryChoice';
import { applyRatingDelta, BILLING_CYCLE_DAYS, ECONOMY_CONFIG, effectiveLateChance, getRatingTierInfo, hasSuppliesInStock, nextRentBillDay, politePayDelayDays } from './data/economyConfig';
import { decideRentDay } from './game/economy/rentDay';
import { getTenantPetWarmReaction } from './game/tenant/yardPetHarmony';
import { playActionJuice } from './ui/hud/actionJuice';
import { classifyTransactionFeedback } from './ui/hud/transactionFeedback';
import { sfx } from './audio';
import { AABB, FLOOR2_Y, isFemaleTenantName, KosWorld, pickDynamicTenantGlb, pickUniqueTenantGlbForRoom } from './world/KosWorld';
import { CONSTRUCTION_DURATION_SEC, type ConstructionKind } from './world/constructionAnimation';
import { pickAvailableSideSeat } from './world/tenantRoam';
import { makeSpeakerIconDataUrl, resolveNonHumanSpeakerIcon, resolveStreetNpcPortraitProfile } from './world/streetWalkers';
import { PlayerControls } from './controls/PlayerControls';
import { CharacterCreatorUI, DEFAULT_APPEARANCE } from './ui/CharacterCreator';
import { runUnlockAllForTesting, runCustomTestScenario, type TestModeUnlockHost } from './game/testModeUnlock';
import type { TestModeVariant, TestScenarioConfig } from './game/testScenarios';
import { DialogueChoice, NpcDialogueUI } from './ui/dialogue/NpcDialogueUI';
import { JuraganPhoneUI, makeUniqueNpcAvatar } from './ui/phone/JuraganPhoneUI';
import type { PhoneCallbacks } from './ui/phone/JuraganPhoneUI';
import { createSaveOrchestrator, type SaveOrchestrator } from './game/save/saveOrchestration';
import { checkExpansionReminders as runExpansionReminders, checkStoryMilestones as runStoryMilestones, type StoryReminderHost } from './story/storyReminders';
import { createPhoneCallbacks, type PhoneCallbacksHost } from './ui/phone/phoneCallbacks';
import { bindMainHudButtons, bindPauseMenuButtons, type HudBindingsHost } from './ui/hudButtonBindings';
import { bindCameraPresetButtons, bindHudTopButtons, syncCameraPresetUi, type HudTopBindingsHost } from './ui/hudTopBindings';
import { bindKeyboardShortcuts, bindTouchButtons, bindWorldClick, type WorldInputBindingsHost } from './ui/worldInputBindings';
import { bindTitleScreenButtons, type TitleScreenBindingsHost } from './ui/titleScreenBindings';
import { QuaterniusCharOptions } from './world/QuaterniusCharacterLoader';
import { playCinematic } from './ui/dialogue/cinematic';
import {
  openBuDewiStoryEpisode as openBuDewiStoryEpisodeDialog,
  openChapterCelebrationDialogue as openChapterCelebrationDialog,
  openEpilogueEndingModal as openEpilogueEndingDialog,
  openKangUjangStoryEpisode as openKangUjangStoryEpisodeDialog,
  openMbakRiniStoryEpisode as openMbakRiniStoryEpisodeDialog,
  openNpcGiftDialogue as openNpcGiftDialog,
  openPakRtStoryEpisode as openPakRtStoryEpisodeDialog,
  openRivalSomadVisitDialogue as openRivalSomadVisitDialog,
  type StoryEpisodesHost,
} from './ui/dialogue/storyEpisodes';
import type { VillageNpcId } from './story/friendship';
import {
  maybeTriggerDailyDramaDialog,
  maybeTriggerDilemmaOrWeeklyOrIncidentDialog,
  type DailyEventsHost,
} from './ui/dialogue/dailyEvents';
import { notifyDoorPackageWaAction } from './ui/interactions/doorPackageWa';
import { openCharacterArcStepDialog } from './ui/dialogue/characterArcStep';
import { tickLaundrySystem, type LaundryTickHost } from './game/laundryTick';
import { fillActiveLaundryActivity, isPlayerInsideLaundryZone } from './game/core/laundryActivity';
import type { HelpTab } from './ui/help/helpContent';
import { renderSettingsModalHtml, type SettingsTab } from './ui/settings/settingsContent';
import { escapeHtml } from './ui/html';
import { renderBankruptcyModalHtml } from './ui/modals/bankruptcyModal';
import { collectIntroMilestones, getIntroMemory, unlockIntroMemory, type IntroMemoryId } from './story/introNarrative';
import {
  buildIntroClosingMonologueText,
  buildPakRtNameReactionText,
  buildPakRtPrologueText,
} from './story/introDialogues';
import type { StarterTraitId } from './types';
import { HUD_TOUR_STEPS, renderHudTourCard, setHudTourHighlight } from './ui/help/hudTour';
import {
  defaultGuideStorage,
  getFirstTenantTutorialStage,
  hasCompletedPhoneTour,
  hasFirstTenant,
  isTutorialRewardClaimed,
  markDebtGuideSeen,
  markFeatureGuideSeen,
  markRentCycleGuideSeen,
  nextPendingFeatureGuide,
  readyRoomIds,
  setFirstTenantTutorialStage,
  shouldShowDebtGuide,
  shouldShowRentCycleGuide,
  shouldStartFirstTenantTutorial,
  claimTutorialReward,
  claimDay1CompletionReward,
} from './game/core/onboardingGuide';
import {
  renderFirstTenantGuideCard,
  showDebtGuideModal,
  showFeatureGuideModal,
  showRentCycleGuideModal,
  type OnboardingGuideHost,
} from './ui/help/onboardingGuideUI';
import { pauseMenuText } from './ui/modals/pauseMenu';
import { syncReturnToTitleDom } from './ui/titleScreen';
import { runSelfTests, showSelfTestResults } from './ui/selftest';
import { getRoomCenterX as getRoomCenterXCoord, updateTenantActivities } from './game/tenant/tenantSchedule';
import {
  applySalaryOffer,
  canNegotiateStaffSalary,
  getStaffMorale,
  getStaffSalary,
  markStaffSalaryNegotiated,
  setStaffStrikeUntil,
  staffProductivityRatingBonus,
  staffStrikeChance,
} from './game/economy/staffSalary';
import { areAllTenantsHappy, isBillingDay, nextHappyStreak, settleBillingCycle } from './game/economy/dayTick';
import {
  DIFFICULTY_ORDER,
  getDifficulty,
  loadDifficultyPreference,
  scaleLateChance,
  setDifficulty,
} from './game/core/difficulty';
import { getTextSpeedId, setTextSpeed, TEXT_SPEED_ORDER, TEXT_SPEEDS } from './ui/settings/textSpeed';
import { applyTextScaleToBody, getTextScaleId, setTextScale, TEXT_SCALE_ORDER, TEXT_SCALES } from './ui/settings/textScale';
import { applyHudModeToBody, getHudModeId } from './ui/settings/hudMode';
import { applyHudSizeToBody, getHudSizeId } from './ui/settings/hudSize';
import { applyControlButtonSizeToBody, getControlButtonSizeId } from './ui/settings/controlButtonSize';
import { isReducedMotionActive } from './ui/settings/motionPref';
import { clearErrorLog, formatErrorReport, loadErrorLog, recordRuntimeError } from './game/core/errorLog';
import { installSeededRandomFromQuery } from './game/core/rng';
import { isInteractionSkipped, type InteractionProbe } from './game/core/interactionRules';
import { interactionUnavailableReason } from './game/core/interactionUnavailable';
import { pickTouchInteractable, type TouchPickHost } from './ui/interactions/touchPick';
import {
  beginHudActivity,
  createHudActivityCache,
  createHudActivitySnapshot,
  readTimedActivity,
  renderHudActivity,
  type HudActivityCache,
  type HudActivityElements,
  type HudActivitySnapshot,
} from './ui/hud/activityProgress';
import { computeObjectiveHint } from './game/core/objectiveHint';
import {
  LAUNDRY_KILAT_DEADLINE_SECONDS,
  consumeLaundrySupplies,
  laundryPricePerItem,
  pickLaundryServiceTier,
  pickTenantLaundrySubscriber,
} from './game/economy/laundryService';
import { supplyPackCost } from './game/economy/supplyService';
import { isBuDewiOpenTime, isLaundryOpenTime } from './game/economy/businessHours';
import { computeKosAttractivenessDelayFactor, getLaundryQueueCapacity } from './game/economy/laundryAudit';
import { staffGoingHomeWaMessages } from './game/economy/staffHomeWa';
import { openExportSaveModal, openImportSaveModal } from './ui/modals/saveModals';
import { sendRentReminderWaAction } from './ui/interactions/rentReminderWa';
import { handleLaundryMachineInteractAction } from './ui/interactions/laundryMachineInteract';
import { refreshTenantActivitiesTick } from './game/tenantActivityRefresh';
import { tickTenantReactions, type TenantReactionHost } from './game/tenant/tenantReactionTick';
import { openFurnitureRepairModalDialog } from './ui/modals/furnitureRepairModal';
import { openDramaMediationDialog } from './ui/dialogue/dramaMediation';
import { triggerSocialDramaIfEligible } from './game/socialDramaTrigger';
import {
  handleLaundryCustomerInteraction,
  openLaundryMachinePrepDialog,
  renderLaundryServeBar,
  type LaundryUiFlowsHost,
} from './ui/interactions/laundryUiFlows';
import { updateRaycastTarget, type RaycastTargetHost } from './ui/interactions/raycastTargetSystem';
import { launchRpgDialogue } from './ui/dialogue/rpgDialogueLauncher';
import { launchQuickRepairMinigame } from './ui/modals/quickRepairMinigame';
import { launchWateringMinigame } from './ui/modals/wateringMinigame';
import { launchBrewCoffeeMinigame } from './ui/modals/brewCoffeeMinigame';
import { launchSweepCleanMinigame } from './ui/modals/sweepCleanMinigame';
import { isPointInsideLaundryInterior, LAUNDRY_BASIC_LOT, LAUNDRY_LOT } from './world/laundryBounds';
import { updateAutoCloseDoorsState, type AutoCloseDoorsHost } from './ui/autoCloseDoors';
import { buildFastTravelSpots, type FastTravelTargetId } from './game/core/kosMap';
import {
  OWNER_ROOM_ENTRY,
  OWNER_ROOM_EXTERIOR_SPAWN,
  OWNER_ROOM_GROUND_Y,
  OWNER_ROOM_WAKE_SPOT,
  getOwnerRoomWalkBounds,
} from './game/core/ownerRoom';
import { openDecorEditor } from './ui/ownerDecorEditor';
import { worldPoint } from './game/core/ownerDecor';
import './ui/modals/ownerFurnitureShop.css';
import { openOwnerFurnitureShop } from './ui/modals/ownerFurnitureShop';
import { openOwnerHouseModal, type OwnerHouseModalHost } from './ui/modals/ownerHouseModal';
import {
  cancelOwnerRoomDeskRead,
  type OwnerRoomDeskHost,
  type OwnerRoomSwitchHost,
} from './ui/interactions/ownerRoom';
import {
  defaultGraphicsPresetForDevice,
  GRAPHICS_PRESETS,
  parseGraphicsPreset,
  resolvePixelRatioCap,
  resolvePostProcessEnabled,
  resolveKosRenderMode,
  resolveTextureBudget,
  type GraphicsPresetId,
} from './game/core/graphicsPreset';
import {
  checkTenantRoomPrivacyState,
  isTenantPhysicallyInRoomState,
  requestTenantRoomPermissionState,
  stepOutOfRoomState,
  type TenantRoomPrivacyHost,
} from './ui/tenantRoomPrivacy';
import { triggerRouterInstallFx, type RouterInstallFxHost } from './ui/routerInstallFx';
import {
  RenderFpsCounter,
  disposePerfOverlay,
  setPerfOverlayVisible,
  togglePerfOverlay,
  type PerfOverlayHost,
  type PerfStats,
} from './ui/perfOverlay';
import {
  triggerExpansionConstructionFx,
  type ExpansionConstructionHost,
} from './ui/expansionConstructionBanner';
import {
  tickSpontaneousComplaintState,
  type SpontaneousComplaintHost,
} from './game/tenant/spontaneousComplaint';
import {
  getProspectiveArrivalRateMultiplierValues,
  isProspectiveArrivalWindowOpen,
  tickGameClockState,
  type GameClockTickHost,
} from './game/core/gameClockTick';
import { tickNightGuestEventsState, type NightGuestTickHost } from './game/core/nightGuestTick';
import {
  updatePlayerAudioAndEnergyState,
  type PlayerAudioEnergyHost,
} from './ui/playerAudioEnergy';
import { SleepCutscene } from './ui/sleepCutscene';
import type { LaundryCamView } from './controls/camera';
import { openFurnitureLayoutModal, openRoomsModal } from './ui/modals/roomsModal';
import { openTenantModal, type TenantModalHost } from './ui/modals/tenantModal';
import { openSettingsModal, type SettingsModalHost } from './ui/modals/settingsModal';
import { openProspectiveModal, type ProspectiveModalHost } from './ui/modals/prospectiveModal';
import { openLaundryCashierModal, type LaundryCashierModalHost } from './ui/modals/laundryCashierModal';
import { openLaundryPanelModal, type LaundryPanelModalHost } from './ui/modals/laundryPanelModal';
import { updateHUD, type HudUpdateHost } from './ui/hud/updateHud';
import {
  computeOffscreenArrowInto,
  fillActiveObjectiveTarget,
  type MutableObjectiveWorldTarget,
  type MutableOffscreenArrowResult,
} from './ui/hud/objectiveArrow';
import { updateRoomDoorLabel, type RoomDoorLabelHost } from './ui/hud/roomDoorLabel';
import { openDaySummaryModal, type DaySummaryModalHost } from './ui/modals/daySummaryModal';
import { openBuDewiWarungModal, type BuDewiWarungModalHost } from './ui/modals/buDewiWarungModal';
import {
  ADVANCE_DAY_PHASE_COUNT,
  finishAdvanceDay,
  runAdvanceDayPhase,
  type AdvanceDayCtx,
  type AdvanceDayHost,
} from './ui/advanceDay';
import type { RoomDoorHost } from './ui/interactions/roomDoor';
import type { LotAndBannerHost } from './ui/interactions/lotAndBanner';
import type { TenantsAndGuestsHost } from './ui/interactions/tenantsAndGuests';
import type { OutdoorHost } from './ui/interactions/outdoor';
import type { BusinessInteractionHost } from './ui/interactions/business';
import type { PlantsPetsAndNpcsHost } from './ui/interactions/plantsPetsAndNpcs';
import { performYardChoreInteraction, type YardTrashHost } from './ui/interactions/yardTrash';
import type { KioskHost } from './ui/interactions/kiosk';
import type { TerraceNoticeHost } from './ui/interactions/terraceNotice';
import { computeTerraceNotice } from './game/core/terraceNotice';
import type { RoomFacilitiesHost } from './ui/interactions/roomFacilities';
import { dispatchWorldInteraction } from './ui/interactions/performInteraction';
import { runIntroCutscene } from './ui/intro/introCutscene';
import { VillageCinematic } from './ui/intro/villageCinematic';
import { openHelpModal } from './ui/modals/helpModal';
import { openAdoptPetModal } from './ui/modals/petAdoptModal';
import { openStoryChaptersModal } from './ui/modals/storyChaptersModal';
import {
  openSideBusinessModal,
  openWarungTendaPurchaseModal,
  type SideBusinessModalHost,
} from './ui/modals/sideBusinessModal';

const GFX_PRESET_KEY = 'juragan_kos_gfx_preset_v1';
/** Preferensi efek cuaca visual (OPT-40). */
const WEATHER_FX_KEY = 'juragan_kos_weather_fx_v1';
const APP_VERSION = '0.2.0';
/** Batas frame layar judul (~12 FPS) & dialog (30 FPS) khusus mobile — kelipatan vsync via `framePacing`. */
const TITLE_SCREEN_FRAME_MS = 75;
const DIALOGUE_FRAME_MS = 33;

function getJuraganLevel(state: GameState): { level: number; title: string; nextHint: string } {
  return describeJuraganLevel(getActiveChapter(state), getCurrentPlayerLevel(state), MAX_STORY_LEVEL);
}

class JuraganKosGame {
  private state: GameState;
  private hasExistingSave = false;
  private creator: CharacterCreatorUI;
  private dialogue: NpcDialogueUI;
  private phone!: JuraganPhoneUI;
  private renderer!: THREE.WebGLRenderer;
  private isMobileDevice = false;
  private isAndroidDevice = false;
  private lastRenderTime = 0;
  /** Waktu callback rAF sebelumnya + perkiraan periode refresh layar untuk pembatas FPS mobile. */
  private lastRafAt = 0;
  private readonly displayPeriod: DisplayPeriodTracker = createDisplayPeriodTracker();
  private lastPlayerInputAt = performance.now();
  private mobileFrameCount = 0;
  private camera!: THREE.PerspectiveCamera;
  private world!: KosWorld;
  private controls!: PlayerControls;
  private raycaster = new THREE.Raycaster();
  private timer = new THREE.Timer();

  private currentTarget: InteractableInfo | null = null;
  private activeZone: 'kos' | 'left_lot' | 'market' = 'kos';
  private leftLotZone: LeftLotZone | null = null;
  private marketZone: MarketZone | null = null;
  private zoneTransitioning = false;
  private zoneLoading = false;
  private mapLoadAbort: AbortController | null = null;
  private decorEditor: ReturnType<typeof openDecorEditor> | null = null;
  private readonly decorButton = document.getElementById('btn-owner-decor');
  private readonly furnitureShopButton = document.getElementById('btn-owner-shop');
  /** True saat Juragan berada di dalam Rumah Juragan (interior terpisah dari halaman kos). */
  private ownerRoomActive = false;
  private ownerRoomTransitioning = false;
  private readonly portalWalkthrough = new ZonePortalWalkthroughTracker();
  private readonly sideZoneDisposer = new SideZoneIdleDisposer();
  /** Detik tanpa input saat menunggu preload zona berikutnya (OPT-50). */
  private zonePreloadIdleSec = 0;
  private gardenModulePrefetched = false;
  private readonly sideZoneOcclusion = new SideZoneLightOcclusion();
  private readonly tenantPetGreetedDayByRoom = new Map<number, number>();
  private tenantPetRatingDay = -1;
  private readonly kosPortalMarkers: PortalFloorMarker[] = [];
  private leftLotPortalMarker: PortalFloorMarker | null = null;
  private leftLotWestPortalMarker: PortalFloorMarker | null = null;
  private marketPortalMarker: PortalFloorMarker | null = null;
  /** Penanda asal masuk Pasar dari gapura barat Lahan Kiri, agar gapura gang kembali ke gapura yang sama. */
  private marketEnteredFromWestGate = false;
  private sideZoneIdleCheckTimer = 0;
  private readonly zoneFade = new ZoneFadeOverlay();
  private modalOpen = false;
  private modalBackToPause = false;
  private lastFocusedBeforeModal: HTMLElement | null = null;
  private pakRtIntroLocked = false;
  private isSleepingWalk = false;
  /** Animasi tidur di kasur Rumah Juragan (dibuat saat pertama dipakai, lihat `./ui/sleepCutscene`). */
  private _sleepCutscene: SleepCutscene | null = null;
  /** Kunci idempotensi pergantian hari (lihat `advanceToNextDay`). */
  private isAdvancingDay = false;
  /** Transaksi ganti hari berjalan: snapshot state valid sebelum perubahan hari (FINAL-01/FINAL-02). */
  private dayAdvanceTx: DayAdvanceTransaction | null = null;
  /** Konteks pergantian hari yang sedang berjalan bertahap antar-frame. */
  private pendingDayCtx: AdvanceDayCtx | null = null;
  private pendingDayCtxPrevDayPhase = 0;
  private dayPhaseFrameToken = 0;
  private pendingDayStartedAt = 0;
  private pendingDayPrevDay = 0;
  private pendingDayWasRain = false;
  private pendingDayPrevWeather = 'sunny';
  private waMsgSeq = 0;
  private readonly _rayNdc = new THREE.Vector2(0, 0);
  private readonly _rayWorldPos = new THREE.Vector3();
  private readonly _highlightPos = new THREE.Vector3();
  private readonly _rayHits: THREE.Intersection[] = [];
  // Scratch buffer for the third-person "nearby interactables" filter: reused every
  // frame so the raycast pass never allocates a new array (~60×/sec on desktop).
  private readonly _rayTargets: THREE.Object3D[] = [];
  private graphicsLite = false;
  private graphicsPreset: GraphicsPresetId = 'standar';
  /** Preset pilihan pemain — tidak ikut tertimpa mode hemat baterai / auto-drop sesi. */
  private preferredGraphicsPreset: GraphicsPresetId = 'standar';
  /** Batas FPS pilihan pemain (OPT-61). `auto` mengikuti preset grafis. */
  private fpsCap: FpsCap = 'auto';
  /** Mode hemat baterai (OPT-62): memaksa 30 FPS & preset Hemat. */
  private batterySaver = false;
  /** Efek cuaca visual (OPT-40): mematikan hujan/kilat tanpa mengubah mekanik. */
  private weatherFxEnabled = true;
  private timeSpeed: 1 | 2 | 3 = 1;
  private started = false;
  private retentionWelcomePending = false;
  private contextLost = false;
  private recoveryPaused = false;
  private readonly stabilityMonitor = new StabilityMonitor();
  private resourcePressureUntil = 0;
  private readonly recoveryScreen = new RuntimeRecoveryScreen();
  private isBackgrounded = false;
  private titleScreenFrozen = false;
  private titleBootFramesLeft = 45;
  private introWalkActive = false;
  private introCinActive = false;
  private villageCinematic: VillageCinematic | null = null;
  private introCamElapsed = 0;
  private introCinDoneCb: (() => void) | null = null;
  private firstProspectScheduled = false;
  /** Kelas body hud-focus-dim terakhir (UX-28: pudarkan panel sekunder saat dekat objek). */
  private lastHudFocusDim = false;
  /** Panduan Awal (tur HUD) sedang tampil: cegah panel HUD ikut dipudarkan. */
  private hudTourOpen = false;
  /** Cooldown feedback stamina tidak cukup (ms). */
  private lastStaminaWarnAt = 0;
  /** Langkah kartu tutorial penghuni pertama yang sedang tampil (null = tidak tampil). */
  private onboardingGuideCardStage: 'greet' | 'place' | null = null;
  /** Langkah kartu tutorial yang sudah ditutup pemain (tidak tampil ulang sampai langkah berubah). */
  private onboardingGuideDismissedStage: 'greet' | 'place' | null = null;
  /** Timer cek panduan onboarding (tiap 0,5 dtk, bukan tiap frame). */
  private onboardingGuideCheckTimer = 0;
  private elapsed = 0;
  // Resolusi render sengaja tetap (tanpa penurunan pixel ratio dinamis — AGENTS.md §4.4).
  private basePixelRatio = 1;

  // DOM refs
  private elMoney = document.getElementById('hud-money-val')!;
  private elDay = document.getElementById('hud-day-val')!;
  private elSeason = document.getElementById('hud-season-badge');
  private elClock = document.getElementById('hud-clock-val')!;
  private elPhase = document.getElementById('hud-phase-badge')!;
  private elRating = document.getElementById('hud-rating-val')!;
  private elObj = document.getElementById('obj-text')!;
  private elPrompt = document.getElementById('interact-prompt')!;
  private elPromptLabel = document.getElementById('interact-label')!;
  private elTouchInteract = document.getElementById('touch-interact-btn')!;
  private elJoyBase = document.getElementById('joystick-base');
  private elJoyKnob = document.getElementById('joystick-knob');
  private elTouchSprint = document.getElementById('touch-sprint-btn');
  private lastSprintVisual = false;
  private lastSprintLockedVisual = false;
  private lastEnergyPct = -1;
  private elCarryPlantBar = document.getElementById('carry-plant-bar')!;
  private elCarryPlantLabel = document.getElementById('carry-plant-label')!;
  private elHudActivityBar = document.getElementById('hud-activity-bar');
  private elHudActivityName = document.getElementById('hud-activity-name');
  private elHudActivityTime = document.getElementById('hud-activity-time');
  private elHudActivityFill = document.getElementById('hud-activity-fill');
  private _activityBarElements: HudActivityElements | null = null;
  private readonly _activitySnapshot: HudActivitySnapshot = createHudActivitySnapshot();
  private readonly _activityCache: HudActivityCache = createHudActivityCache();
  private btnPlaceCarriedPlant = document.getElementById('btn-place-carried-plant')!;
  private btnCancelCarriedPlant = document.getElementById('btn-cancel-carried-plant')!;
  private carriedPlantKind: 'bonsai' | 'maple' | null = null;
  private elModalBackdrop = document.getElementById('modal-backdrop')!;
  private elModalTitle = document.getElementById('modal-title')!;
  elModalBody = document.getElementById('modal-body')!;
  private elModalBack = document.getElementById('modal-back');
  private elToastContainer = document.getElementById('toast-container')!;
  private elStartOverlay = document.getElementById('start-overlay')!;
  private elPauseOverlay = document.getElementById('pause-overlay')!;
  private elEnergyFill = document.getElementById('hud-energy-fill');
  private elPhoneUnreadBadge = document.getElementById('phone-unread-badge');
  private elHudObjective = document.getElementById('hud-objective');
  private elHudAlerts = document.getElementById('hud-alerts');
  private elHudZoneBadge = document.getElementById('hud-zone-badge');
  private elHudObjArrow = document.getElementById('hud-obj-arrow');
  private readonly _objArrowVec = new THREE.Vector3();
  private readonly _objArrowTarget: MutableObjectiveWorldTarget = { label: '', x: 0, y: 0, z: 0 };
  private readonly _objArrowResult: MutableOffscreenArrowResult = { visible: false, leftPx: 0, topPx: 0, angleDeg: 0 };
  private lastObjArrowVisible = false;
  private lastObjArrowLabel = '';
  private lastObjArrowDistance: number | null = null;
  private lastObjArrowLeft = -1;
  private lastObjArrowTop = -1;
  private lastObjArrowAngle = -1;
  private _objArrowChev: HTMLElement | null = null;
  private _objArrowLbl: HTMLElement | null = null;
  /** Ukuran panggung tersimpan (diperbarui saat resize) agar render loop tidak membaca layout DOM tiap frame. */
  private stageWidth = window.innerWidth || 1;
  private stageHeight = window.innerHeight || 1;
  private elHudBagBtn = document.getElementById('btn-hud-bag');
  private elHudBagVal = document.getElementById('hud-bag-val');
  private elHudWeatherChip = document.getElementById('hud-weather-chip');
  private elHudWeatherTime = document.getElementById('hud-weather-time');
  private elHudWeatherIco = document.getElementById('hud-weather-ico');
  private elHudWeatherDay = document.getElementById('hud-weather-day');
  private elHudRoomsPill = document.getElementById('hud-rooms-pill');
  private elHudRoomsVal = document.getElementById('hud-rooms-val');
  private elHudXpBar = document.getElementById('hud-xp-bar');
  private elHudXpFill = document.getElementById('hud-xp-fill');
  private elHudXpVal = document.getElementById('hud-xp-val');
  private elHudProfileName = document.getElementById('hud-profile-name');
  private elHudLevelVal = document.getElementById('hud-level-val');
  private elHudTargetInfo = document.getElementById('hud-target-info');
  private elRoomDoorLabel = document.getElementById('room-door-label');
  private elRoomDoorLabelName = document.getElementById('room-door-label-name');
  private elRoomDoorLabelDays = document.getElementById('room-door-label-days');
  private elSleepFade = document.getElementById('sleep-fade-overlay');
  private elSleepFadeLabel = document.getElementById('sleep-fade-label');
  private elFloatLayer = document.getElementById('float-feedback-layer');
  private elPhotoModeBar = document.getElementById('photo-mode-bar');
  private elPhotoModeHint = document.getElementById('photo-mode-hint');
  private elCameraPanel = document.getElementById('camera-panel');
  private elCamMenuBtn = document.getElementById('btn-cam-menu');
  /** Panel lipat kamera (Kamera/Foto/Preset) terbuka dari tombol di dock. */
  private cameraPanelOpen = false;
  /** Mode Foto aktif: waktu & simulasi dibekukan, HUD disembunyikan, kamera bebas. */
  private photoModeActive = false;
  private cameraPresetBtns: HTMLButtonElement[] = [];
  private lastCameraPresetUi: CameraDistancePreset | null = null;
  private readonly _floatProj = new THREE.Vector3();

  // Cached HUD values & reusable buffers to eliminate per-frame DOM thrashing & GC churn
  private hudHost: HudUpdateHost | null = null;
  private hudCache = {
    money: '',
    day: '',
    clock: '',
    phase: '',
    rating: '',
    energy: -1,
    notif: -1,
    obj: '',
    alertsKey: '',
    chapReady: false,
    lastMoney: null as number | null,
    lastRating: null as number | null,
    lastLevel: null as number | null,
  };
  private combinedColliders: AABB[] = [];
  private elPauseSaveNote = document.getElementById('pause-save-note')!;
  private elHudAutosaveDot = document.getElementById('hud-autosave-dot');
  private autosaveDotTimer: number | null = null;
  private lastSavedClockText = '';
  private lastSavedAtMs = 0;

  constructor() {
    this.isMobileDevice =
      window.matchMedia?.('(pointer: coarse)').matches ||
      /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    this.isAndroidDevice = /Android/i.test(navigator.userAgent);
    let savedGfx: string | null = null;
    try {
      savedGfx = localStorage.getItem(GFX_PRESET_KEY);
    } catch {
      savedGfx = null;
    }
    const defaultPreset = defaultGraphicsPresetForDevice(this.isAndroidDevice, this.isMobileDevice);
    this.preferredGraphicsPreset = parseGraphicsPreset(savedGfx, defaultPreset);
    this.graphicsPreset = this.preferredGraphicsPreset;
    this.fpsCap = getFpsCap(localStorage);
    this.batterySaver = getBatterySaver(localStorage);
    try {
      this.weatherFxEnabled = localStorage.getItem(WEATHER_FX_KEY) !== '0';
    } catch {
      this.weatherFxEnabled = true;
    }
    if (this.batterySaver) this.graphicsPreset = 'hemat';
    this.graphicsLite = this.graphicsPreset === 'hemat';

    // Environment badge: label the build by git branch (dev/test/main) + version/sha.
    const envBadge = document.getElementById('env-badge');
    if (envBadge) {
      const branch = __GIT_BRANCH__;
      const envName = branch === 'dev' ? 'DEV' : branch === 'test' ? 'TEST' : 'MAIN';
      envBadge.className = `env-badge env-${envName.toLowerCase()}`;
      envBadge.textContent = [envName, __GIT_VERSION__].filter(Boolean).join(' · ');
      if (branch === 'dev') {
        // Build dev: F3 (desktop) atau ketuk badge 3× (HP) membuka overlay performa.
        window.addEventListener('keydown', (ev) => {
          if (ev.key === 'F3') {
            ev.preventDefault();
            this.togglePerfOverlay();
          }
        }, { signal: this.uiAbort.signal });
        let badgeTaps = 0;
        let lastTapAt = 0;
        envBadge.addEventListener('pointerdown', () => {
          const now = performance.now();
          badgeTaps = now - lastTapAt < 600 ? badgeTaps + 1 : 1;
          lastTapAt = now;
          if (badgeTaps >= 3) {
            badgeTaps = 0;
            this.togglePerfOverlay();
          }
        }, { signal: this.uiAbort.signal });
      }
    }
    applyTextScaleToBody(getTextScaleId(localStorage), document.body.classList);
    applyHudModeToBody(getHudModeId(localStorage), document.body.classList);
    applyHudSizeToBody(getHudSizeId(localStorage), document.body.classList);
    applyControlButtonSizeToBody(getControlButtonSizeId(localStorage), document.body.classList);
    bindAccessibility(this.uiAbort.signal);
    // Adapter native menulis save secara asinkron; kegagalannya dulu ditelan diam-diam.
    setSaveWriteErrorHandler((info) => {
      if (info.operation !== 'write') return;
      const now = performance.now();
      if (now - this.lastSaveFailToastAt < 8000) return;
      this.lastSaveFailToastAt = now;
      this.toast(
        'Gagal menulis save ke penyimpanan HP — progres hanya aman selama aplikasi tetap terbuka. Cek ruang penyimpanan.',
        'danger'
      );
    });
    const loaded = loadStateDetailed();
    const saved = loaded.state;
    this.hasExistingSave = saved !== null;
    // FINAL-01: bila aplikasi sempat mati di tengah ganti hari, save berisi snapshot valid
    // (hari lama); cocokkan penanda transaksi lalu bersihkan.
    this.resolveStaleDayAdvanceMarker(saved && typeof saved.day === 'number' ? saved.day : null);
    document.body.classList.add('on-title-screen');
    if (saved) {
      if (!saved.player) saved.player = { ...DEFAULT_APPEARANCE };
      this.state = saved;
      this.ensureRoomsAligned();
      document.getElementById('btn-reset-save')?.classList.remove('hidden');
      document.getElementById('btn-load-slot-title')?.classList.remove('hidden');
      const playBtn = document.getElementById('btn-play')!;
      playBtn.classList.add('is-continue');
      const playLbl = document.getElementById('title-play-lbl');
      if (playLbl) playLbl.textContent = '▶ Lanjutkan Main';
      const playSub = document.getElementById('title-play-sub');
      if (playSub) {
        playSub.textContent = `${saved.kosName || 'Kos Berkah'} · Hari ${saved.day} · ★${(saved.rating ?? 2).toFixed(1)} · ${formatRupiah(saved.money ?? 0)}`;
      }
    } else {
      this.state = createInitialState(loadDifficultyPreference(localStorage));
      if (loaded.source === 'corrupt') {
        // Save ada tetapi semua salinannya tak terbaca: jangan diam-diam mulai dari nol.
        document.getElementById('btn-reset-save')?.classList.remove('hidden');
      }
      if (listSaveSlots(getDefaultSaveStorage()).some(Boolean)) {
        document.getElementById('btn-load-slot-title')?.classList.remove('hidden');
      }
    }
    this.showSaveRecoveryNotice(loaded.source);

    this.creator = new CharacterCreatorUI();
    this.dialogue = new NpcDialogueUI();
    this.phone = new JuraganPhoneUI(this.createPhoneCallbacks());
    this.bindTitleScreenButtons();
    this.bindHudAndPauseUi();
    this.initViewportSync();
    this.registerModalFocusTrap();
    const versionEl = document.getElementById('app-version');
    if (versionEl) versionEl.textContent = `v${APP_VERSION}`;
    const titleVersionEl = document.getElementById('title-version');
    if (titleVersionEl) titleVersionEl.textContent = `Versi ${APP_VERSION}`;
    if (new URLSearchParams(window.location.search).get('selftest') === '1') {
      window.setTimeout(() => {
        const results = runSelfTests();
        const rows = showSelfTestResults(results, (msg, variant) => this.toast(msg, variant));
        this.openModal('Self-test Logika', rows);
      }, 1200);
    }
    this.elStartOverlay.dataset.ready = '1';
    const splash = document.getElementById('intro-overlay');
    if (splash) {
      splash.dataset.gameReady = '1';
      splash.dispatchEvent(new Event('game-ready'));
    }
  }

  private syncStageSize?: () => void;
  private pendingThirdPerson = false;

  private async finishWorldBoot(report: (text: string, percent: number) => void): Promise<void> {
    report('Menyiapkan peta…', 0);
    await yieldWorldFrame();
    this.bootStartedAt = performance.now();
    this.initRenderer();
    report('Membangun lingkungan kos…', 5);
    if (this.isMobileDevice) await yieldWorldFrame();
    await this.initCameraAndWorld(report);
    report('Menyiapkan penghuni…', 50);
    if (this.isMobileDevice) await yieldWorldFrame();
    document.getElementById('game-container')!.appendChild(this.renderer.domElement);
    this.initWorldCallbacksAndControls();
    this.syncStageSize?.();
    this.registerLifecycleListeners();
    report('Memuat aset dan lingkungan…', 55);
  }

  private lastQuotaToastAt = -Infinity;
  private lastSaveFailToastAt = -Infinity;

  /**
   * Beri tahu pemain saat progres dipulihkan dari cadangan atau saat semua salinan rusak.
   * Dulu kedua kondisi ini lolos tanpa pesan apa pun.
   */
  private showSaveRecoveryNotice(source: SaveLoadSource): void {
    if (source === 'backup') {
      this.toast('Save utama rusak — progres dipulihkan otomatis dari cadangan terakhir.', 'warn');
    } else if (source === 'corrupt') {
      this.toast(
        'Save tidak terbaca & semua cadangan ikut rusak. Salinan mentahnya disimpan — coba Muat Slot atau impor JSON sebelum mulai baru.',
        'danger'
      );
    }
  }
  private capacitorLifecycle: CapacitorLifecycleHandle | null = null;
  private saveManager = new SaveManager(
    getDefaultSaveStorage(),
    () => clearErrorLog(localStorage),
    (reason) => {
      const now = performance.now();
      if (now - this.lastQuotaToastAt < 8000) return;
      this.lastQuotaToastAt = now;
      this.toast(reason === 'unavailable'
        ? 'Penyimpanan browser tidak tersedia — progres sementara di memori. Ekspor save sebelum menutup game.'
        : 'Memori penyimpanan HP penuh — autosave gagal! Hapus slot lama atau ekspor save JSON.', 'danger');
    },
    {
      // Kuota bisa pulih sendiri (cache dibersihkan / ruang HP lega): retry berhasil → beri tahu.
      onRetrySucceeded: () => {
        this.lastQuotaToastAt = -Infinity;
        if (this.elPauseSaveNote && this.started) {
          this.elPauseSaveNote.textContent = 'Penyimpanan pulih — progres berhasil disimpan lagi.';
        }
        this.flashAutosaveDot();
      },
    }
  );

  /**
   * Batas pixel ratio statis per kelas perangkat & preset — TIDAK pernah diturunkan dinamis saat frame drop.
   * Android kelas menengah/bawah (mis. Redmi Pad SE 1920×1200, Adreno 610) memakai cap lebih hemat;
   * iOS/iPadOS & desktop tetap tajam 1,5–2,0× supaya layar Retina tidak buram.
   */
  private calcPixelRatio(): number {
    const cap = resolvePixelRatioCap(this.graphicsPreset, this.isMobileDevice, this.isAndroidDevice);
    return Math.min(window.devicePixelRatio || 1, cap);
  }

  private initRenderer(): void {
    // Android low-end: MSAA dimatikan (mahal di GPU tile seperti Adreno 610) & low-power untuk
    // menekan panas; iOS/iPadOS & desktop tetap MSAA agar tepi objek tidak bergerigi.
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isAndroidDevice,
      powerPreference: this.isMobileDevice ? 'low-power' : 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.basePixelRatio = this.calcPixelRatio();
    this.renderer.setPixelRatio(this.basePixelRatio);
    // Soft real-time sun shadows (PCF = soft penumbra; PCFSoftShadowMap sudah tidak didukung di three 0.187).
    // The shadow map is only re-rendered when the sun moves or the layout changes (autoUpdate=false),
    // so even phones pay a depth pass a few times per in-game hour, not every frame.
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Protect mobile/tablet WebGL tabs from sudden context loss or silent data loss on OS tab suspend
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      if (!this.world) return;
      this.flushSaveNow();
      this.recoveryScreen.waitForGraphics();
      // Lepas resource lama sebelum Three memasang konteks baru (INVALID_OPERATION).
      this.world.scene.environment = null;
      if (this.leftLotZone) this.leftLotZone.scene.environment = null;
      if (this.marketZone) this.marketZone.scene.environment = null;
      this.proceduralEnv.dispose();
      this.postProcess?.dispose();
      this.postProcess = null;
      this.toast('Tampilan 3D terputus sementara — memulihkan otomatis...', 'warn');
    }, { signal: this.uiAbort.signal });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      try {
        this.contextLost = false;
        if (!this.world) return;
        this.aaResetPending = true;
        this.renderer.shadowMap.needsUpdate = true;
        this.rebuildEnvironmentMap();
        if (!document.hidden && !this.isBackgrounded) this.renderer.render(this.scene(), this.camera);
        if (!this.recoveryPaused) this.recoveryScreen.hide();
        this.toast('Tampilan 3D berhasil dipulihkan!', 'ok');
      } catch (error) {
        this.contextLost = true;
        this.recoveryScreen.show('Tampilan belum dapat dipulihkan. Muat ulang dari simpanan terakhir.');
        recordRuntimeError({ source: 'error', message: 'Pemulihan WebGL gagal', detail: String(error) }, localStorage);
      }
    }, { signal: this.uiAbort.signal });
    // pagehide/visibilitychange sudah ditangani sekali di bawah lewat flushSaveNow() (simpan sinkron),
    // jadi tidak didaftarkan lagi di sini agar tidak menulis save dua kali.
    const markInputActive = () => {
      this.lastPlayerInputAt = performance.now();
    };
    window.addEventListener('pointerdown', markInputActive, { passive: true, signal: this.uiAbort.signal });
    window.addEventListener('pointermove', markInputActive, { passive: true, signal: this.uiAbort.signal });
    window.addEventListener('touchstart', markInputActive, { passive: true, signal: this.uiAbort.signal });
    window.addEventListener('touchmove', markInputActive, { passive: true, signal: this.uiAbort.signal });
    window.addEventListener('keydown', markInputActive, { passive: true, signal: this.uiAbort.signal });
    configureGltfKtx2Support(this.renderer);
  }

  private async initCameraAndWorld(report: (text: string, percent: number) => void): Promise<void> {
    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.4,
      220
    );

    // Budget tekstur prosedural per kelas perangkat: desktop 1,5× (cap 768px), iOS/iPad 1× (cap 512px),
    // Android low-end 1× (cap 256px) — anisotropi & ketajaman ikut kelasnya.
    const texBudget = resolveTextureBudget(this.isMobileDevice, this.isAndroidDevice);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    setTextureMaxAnisotropy(Math.min(texBudget.anisotropyCap, maxAniso));
    setTextureQualityScale(texBudget.qualityScale);
    setMaxProceduralTextureSize(texBudget.maxSize);
    this.world = await KosWorld.create(true, (done, total) => {
      report('Membangun lingkungan kos…', 5 + 45 * done / total);
    });
    this.world.onTenantPetWarmMoment = (roomIndex, petKind) => {
      const room = this.state.rooms[roomIndex];
      const tenant = room?.tenant;
      if (!tenant) return;
      if (this.tenantPetGreetedDayByRoom.get(roomIndex) === this.state.day) return;
      this.tenantPetGreetedDayByRoom.set(roomIndex, this.state.day);
      const petName = petKind === 'cat' ? this.state.petCatName : this.state.petDogName;
      const reaction = getTenantPetWarmReaction(tenant.name, petKind, petName);
      this.adjustTenantSatisfaction(tenant, reaction.satisfactionDelta);
      if (this.tenantPetRatingDay !== this.state.day) {
        this.tenantPetRatingDay = this.state.day;
        this.clampRating(0.02, 'satisfaction');
      }
      playActionJuice({ text: reaction.floatingText, tone: 'harvest', hapticMs: 0 });
    };
    const leftLotGateMarker = createPortalFloorMarker(-10.2, 0.04, -4.3, Math.PI, 0x4ade80);
    const marketGateMarker = createPortalFloorMarker(34.2, 0.06, 6.25, Math.PI / 2, 0x38bdf8);
    this.world.scene.add(leftLotGateMarker.group);
    this.world.scene.add(marketGateMarker.group);
    this.kosPortalMarkers.push(leftLotGateMarker, marketGateMarker);
    this.proceduralEnv.setMaxCachedPhases(this.graphicsLite ? 2 : this.isMobileDevice ? 3 : 6);
    // Mode hemat baterai hanya override sesi — preset pilihan pemain di localStorage tidak ditimpa.
    this.applyGraphicsPreset(this.graphicsPreset, false, !this.batterySaver);
    // Sebelum PMREM selesai dibangun, clamp metalness tinggi agar material logam tidak sempat gelap.
    syncSceneMetalnessFallback(this.world.scene);
  }

  // ── Environment map dinamis (PMREM prosedural ringan) ─────────────────────
  private readonly proceduralEnv = new ProceduralEnvMap();
  private envRefreshTimer = 0;

  /**
   * Bangun (atau bangun ulang) environment map dari warna langit, pantulan tanah, & arah
   * matahari saat ini, supaya pantulan di kayu/keramik/air/logam ikut berubah alami.
   */
  private rebuildEnvironmentMap(): void {
    if (this.disposed || this.contextLost) return;
    try {
      const tex = this.proceduralEnv.rebuild(this.renderer, this.world.getSkyEnv());
      this.world.scene.environment = tex ?? null;
      // Presets are applied when selected/entering a zone, not on every PMREM
      // change. The shared environment is propagated once in the finally block.
      // environmentIntensity diatur weatherSkySystem (mengikuti fase & kekuatan matahari).
    } catch {
      this.world.scene.environment = null;
      // Fallback safely on restricted WebGL contexts
    } finally {
      syncSceneMetalnessFallback(this.world.scene);
      const weather = this.state?.weather ?? 'sunny';
      const hour = this.state?.timeOfDay;
      if (this.leftLotZone) {
        this.world.applySharedEnvironmentTo(this.leftLotZone.scene, hour, weather);
      }
      if (this.marketZone) {
        this.world.applySharedEnvironmentTo(this.marketZone.scene, hour, weather);
      }
    }
  }

  /** Cek berkala apakah langit berubah cukup jauh untuk membangun ulang environment map. */
  private readonly envRefreshGate = new DeferredFrameWork();
  private readonly zoneReleaseGate = new DeferredFrameWork();

  private maybeRefreshEnvironmentMap(dt: number): void {
    // Mode hemat (termasuk default Android): tanpa refresh envMap berkala.
    if (!GRAPHICS_PRESETS[this.graphicsPreset].envRefreshEnabled) return;
    this.envRefreshTimer -= dt;
    if (this.envRefreshTimer > 0) return;
    this.envRefreshTimer = this.isMobileDevice ? 8 : 4;
    if (this.activeZone !== 'kos') {
      this.world.syncDayNightLighting(this.state.timeOfDay, this.state.weather ?? 'sunny');
    }
    const sky = this.world.getSkyEnv();
    if (!sky) return;
    if (this.proceduralEnv.needsRefresh(sky)) {
      // Cache hits are cheap; defer only a new PMREM GPU convolution while
      // input is active, for at most one second with the same quality.
      if (!this.proceduralEnv.hasCachedPhase(sky) &&
          !this.envRefreshGate.canRun(performance.now(), this.isMobileDevice && this.controls.isInputActive(), 1000)) {
        this.envRefreshTimer = 0.2;
        return;
      }
      this.envRefreshGate.reset();
      this.rebuildEnvironmentMap();
    } else this.envRefreshGate.reset();
  }

  /** Render satu frame lewat post-processing (desktop / HP modern sesuai preset) atau langsung. */
  private renderScene(): void {
    const mode = resolveKosRenderMode(this.graphicsPreset, this.isMobileDevice, this.isAndroidDevice);
    if (
      // Use the real output chain under the loading overlay too. The first
      // visible frame then reuses the HDR, bloom and AA programs and targets.
      this.activeZone === 'kos' &&
      !this.zoneTransitioning &&
      mode !== 'direct' &&
      !this.postProcessDisabled
    ) {
      if (!this.postProcess) {
        try {
          this.postProcess = mode === 'fxaa'
            ? createAndroidFxaa(this.renderer, this.scene(), this.camera)
            : createPostProcess(this.renderer, this.scene(), this.camera, { mobile: this.isMobileDevice });
          const size = this.renderer.getSize(new THREE.Vector2());
          this.postProcess.resize(size.x, size.y, this.renderer.getPixelRatio());
        } catch {
          this.postProcess?.dispose();
          this.postProcess = null;
          this.postProcessDisabled = true;
        }
      }
      if (this.postProcess) {
        this.postProcess.render();
        return;
      }
    }
    this.renderer.render(this.scene(), this.camera);
  }

  private postProcess: PostProcessRig | null = null;
  private postProcessDisabled = false;

  private initWorldCallbacksAndControls(): void {
    this.world.onOjolParked = () => {
      sfx.playHorn('motor');
    };
    let lastNotifiedRivalStage = -1;
    this.world.onRivalArrived = (stage: number) => {
      if (!this.started || stage === lastNotifiedRivalStage) return;
      lastNotifiedRivalStage = stage;
      sfx.playBell();
      const msg =
        stage === 0
          ? 'Juragan Somad (Rival Kos Melati) datang di gerbang depan! Temui dia di gerbang.'
          : stage === 1
            ? 'Juragan Somad (Rival Kos Melati) datang lagi di gerbang depan!'
            : 'Juragan Somad datang di gerbang depan ingin bicara denganmu!';
      this.toast(msg);
      this.updateHUD();
    };
    this.world.onTrafficHonk = (kind) => {
      sfx.playHorn(kind);
    };
    this.world.onLightningThunder = (distance, pan) => {
      sfx.playThunder(distance, pan);
    };
    this.world.onWindChime = (volume) => {
      sfx.playWindChime(volume);
    };
    this.world.onClockTick = (volume) => {
      sfx.playClockTick(volume);
    };
    this.controls = new PlayerControls(
      this.camera,
      this.renderer.domElement,
      this.world.playerRoot,
      (walking) => this.world.setPlayerWalking(walking)
    );

    if (this.pendingThirdPerson) this.controls.toggleCameraMode();
    if (this.hasExistingSave) {
      this.world.setPlayerAppearance(this.state.player);
    }
    this.world.syncState(this.state);
    this.updateHUD();
    this.bindUI();

    // Prune shadow casting on small/late-loaded static decor meshes once after boot & late loads
    // (<0.75m mobile, <0.45m desktop; characters keep crisp shadows) — slashes shadow-pass draw calls!
    this.world.pruneMobileShadowCasters();
    window.setTimeout(() => { if (!this.disposed) this.world.pruneMobileShadowCasters(); }, 2500);
    window.setTimeout(() => { if (!this.disposed) this.world.pruneMobileShadowCasters(); }, 7000);
  }

  private initViewportSync(): void {
    let lastViewportW = 0;
    let lastViewportH = 0;
    let lastAppliedDpr = 0;
    const syncViewportSize = () => {
      const vv = window.visualViewport;
      const vw = Math.max(1, Math.round(vv?.width ?? window.innerWidth));
      const vh = Math.max(1, Math.round(vv?.height ?? window.innerHeight));
      const isPhonePortrait = this.isMobileDevice && vh > vw && Math.min(vw, vh) <= 560;
      document.body.classList.toggle('auto-landscape-rotated', isPhonePortrait);
      const container = document.getElementById('game-container') || document.body;
      const w = isPhonePortrait ? vh : Math.max(1, container.clientWidth || vw);
      const h = isPhonePortrait ? vw : Math.max(1, container.clientHeight || vh);
      this.stageWidth = w;
      this.stageHeight = h;
      if (isPhonePortrait) {
        document.body.style.width = `${w}px`;
        document.body.style.height = `${h}px`;
        document.body.style.top = `${Math.round(vv?.offsetTop ?? 0)}px`;
        document.body.style.left = `${Math.round((vv?.offsetLeft ?? 0) + vw)}px`;
      } else {
        document.body.style.width = '';
        document.body.style.height = '';
        document.body.style.top = '';
        document.body.style.left = '';
      }
      if (!this.camera || !this.renderer) return;
      const nextDpr = (this.basePixelRatio = this.calcPixelRatio());
      if (w !== lastViewportW || h !== lastViewportH || Math.abs(nextDpr - lastAppliedDpr) > 0.001) {
        lastViewportW = w;
        lastViewportH = h;
        lastAppliedDpr = nextDpr;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setPixelRatio(nextDpr);
        this.renderer.setSize(w, h, false);
        this.postProcess?.resize(w, h, nextDpr);
        this.aaResetPending = true;
        this.renderer.domElement.style.width = '100%';
        this.renderer.domElement.style.height = '100%';
        this.renderer.domElement.style.display = 'block';
      }
      if (!this.started && this.titleScreenFrozen) {
        this.titleScreenFrozen = false;
        this.titleBootFramesLeft = 2;
      }
    };
    this.syncStageSize = syncViewportSize;
    syncViewportSize();
    window.addEventListener('resize', syncViewportSize, { signal: this.uiAbort.signal });
    window.addEventListener('orientationchange', () => {
      if (this.orientationSyncTimer) window.clearTimeout(this.orientationSyncTimer);
      this.orientationSyncTimer = window.setTimeout(() => {
        this.orientationSyncTimer = 0;
        if (!this.disposed) syncViewportSize();
      }, 150);
    }, { signal: this.uiAbort.signal });
    window.visualViewport?.addEventListener('resize', syncViewportSize, { signal: this.uiAbort.signal });
    window.visualViewport?.addEventListener('scroll', syncViewportSize, { signal: this.uiAbort.signal });
    const canvasHost = document.getElementById('game-container');
    if (canvasHost && typeof ResizeObserver !== 'undefined') {
      this.viewportResizeObserver?.disconnect();
      this.viewportResizeObserver = new ResizeObserver(syncViewportSize);
      this.viewportResizeObserver.observe(canvasHost);
    }
    // Tinggi topbar dipakai panel misi & kolom notifikasi (CSS `--hud-topbar-h`) supaya
    // tidak ada lagi strip yang menutupi bar XP/energi maupun kartu rating & saldo.
    this.syncHudTopbarHeight();
    const topbarEl = document.getElementById('hud-topbar');
    if (topbarEl && typeof ResizeObserver !== 'undefined') {
      this.hudTopbarResizeObserver?.disconnect();
      this.hudTopbarResizeObserver = new ResizeObserver(() => this.syncHudTopbarHeight());
      this.hudTopbarResizeObserver.observe(topbarEl);
    }
  }

  /** Ukur tinggi topbar HUD lalu simpan sebagai variabel CSS (hanya saat nilainya berubah). */
  private syncHudTopbarHeight(): void {
    const topbar = document.getElementById('hud-topbar');
    if (!topbar) return;
    const h = Math.round(topbar.getBoundingClientRect().height);
    if (h <= 0 || h === this.hudTopbarHeight) return;
    this.hudTopbarHeight = h;
    document.documentElement.style.setProperty('--hud-topbar-h', `${h}px`);
  }

  private resetAfterResume(): void {
    this.controls.resetInputState();
    this.lastRafAt = 0;
    this.lastRenderTime = 0;
    this.timer.reset();
    this.stabilityMonitor.heartbeat(performance.now(), false);
    this.renderer.shadowMap.needsUpdate = true;
    this.aaResetPending = true;
  }

  private registerLifecycleListeners(): void {
    window.addEventListener('kos-before-update', event => {
      if (this.zoneTransitioning || this.ownerRoomTransitioning || this.isAdvancingDay) {
        event.preventDefault();
        this.toast('Pembaruan tersedia. Tunggu aktivitas selesai sebelum memperbarui.', 'warn');
      } else if (this.started && !this.state.testMode && !this.recoveryPaused && !this.flushSaveNow()) {
        event.preventDefault();
        this.toast('Save belum berhasil disimpan. Coba lagi sebelum memperbarui.', 'warn');
      }
    }, { signal: this.uiAbort.signal });
    window.addEventListener('pagehide', (ev) => {
      this.flushSaveNow();
      this.isBackgrounded = true;
      // Saat halaman masuk bfcache (`persisted`) halaman akan dipakai lagi tanpa reload,
      // jadi AudioContext & scene GPU jangan dibuang — nanti semua suara/render mati sampai reload manual.
      if (!ev.persisted) {
        this.dispose();
        sfx.dispose();
      } else {
        sfx.pauseForBackground('document');
      }
    }, { signal: this.uiAbort.signal });
    window.addEventListener('pageshow', () => {
      // Kembali dari bfcache/background: pastikan AudioContext & BGM hidup lagi.
      this.isBackgrounded = false;
      this.resetAfterResume();
      sfx.resumeFromBackground('document');
      if (this.started && ensureStoryProgress(this.state).prologueSeen) {
        this.maybeShowRetentionWelcomeModal();
      }
    }, { signal: this.uiAbort.signal });
    let lastAssetErrToastAt = 0;
    window.addEventListener('kos-asset-error', () => {
      // Model GLB gagal dimuat (biasanya cache/jaringan): beri tahu sekali per 4 detik,
      // jangan spam toast saat banyak NPC gagal sekaligus.
      const now = performance.now();
      if (now - lastAssetErrToastAt < 4000) return;
      lastAssetErrToastAt = now;
      this.toast(
        'Sebagian model 3D gagal dimuat — memakai model cadangan. Cek koneksi lalu muat ulang halaman.',
        'warn'
      );
    }, { signal: this.uiAbort.signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.controls.resetInputState();
        this.flushSaveNow();
        this.isBackgrounded = true;
        sfx.pauseForBackground('document');
      } else {
        this.isBackgrounded = false;
        this.resetAfterResume();
        sfx.resumeFromBackground('document');
        if (this.started && ensureStoryProgress(this.state).prologueSeen) {
          this.maybeShowRetentionWelcomeModal();
        }
      }
    }, { signal: this.uiAbort.signal });
    // Native Capacitor lifecycle (lock landscape, auto-pause/mute background, & tombol Back Android in-game).
    const self = this;
    void initCapacitorLifecycle({
      get started() {
        return self.started;
      },
      get dialogueVisible() {
        return self.dialogue.visible;
      },
      get modalOpen() {
        // HP juga mengunci kontrol tanpa menampilkan modal.
        return self.modalOpen && (!self.phone.visible ||
          !self.elModalBackdrop.classList.contains('hidden') ||
          !self.elPauseOverlay.classList.contains('hidden'));
      },
      get phoneVisible() {
        return self.phone.visible;
      },
      closeDialogue: () => {
        if (this.pakRtIntroLocked) return;
        this.dialogue.close();
      },
      closeModal: () => {
        if (!this.elPauseOverlay.classList.contains('hidden')) {
          this.closePauseMenu();
        } else {
          this.closeModal();
        }
      },
      closePhone: () => this.phone.navigateBack(),
      openExitConfirmModal: (onConfirmExit) => this.openNativeExitConfirmModal(onConfirmExit),
      flushSaveNow: () => this.flushSaveNow(),
      flushNativeStorage: () => getDefaultSaveStorage().flushPendingWrites(),
      pauseForBackground: () => {
        this.isBackgrounded = true;
        sfx.pauseForBackground();
      },
      resumeFromBackground: () => {
        this.isBackgrounded = false;
        this.resetAfterResume();
        sfx.resumeFromBackground();
        if (this.started && ensureStoryProgress(this.state).prologueSeen) {
          this.maybeShowRetentionWelcomeModal();
        }
      },
    }).then((handle) => {
      if (this.disposed) {
        void handle.dispose();
      } else {
        this.capacitorLifecycle = handle;
      }
    });
    // Android / WebView Hardware Back guard: tutup modal/HP aktif atau buka Menu Pause (jangan langsung keluar game).
    try {
      window.history.pushState({ koskitaGuard: true }, '');
    } catch { /* ignore restricted history */ }
    window.addEventListener('popstate', () => {
      if (!this.started) return;
      try {
        window.history.pushState({ koskitaGuard: true }, '');
      } catch { /* ignore */ }
      if (this.dialogue.visible) {
        this.dialogue.close();
      } else if (this.modalOpen) {
        this.closeModal();
      } else if (this.phone.visible) {
        this.phone.close();
      } else {
        this.openPauseMenu();
      }
    }, { signal: this.uiAbort.signal });
    bindTransactionTapGuard(this.elModalBody, this.uiAbort.signal);
    let lastErrToastAt = 0;
    window.addEventListener('error', (ev) => {
      const msg = String(ev?.message || '');
      if (!msg || msg === 'Script error.') return;
      recordRuntimeError(
        {
          source: 'error',
          message: msg,
          detail: ev?.filename ? `${ev.filename}:${ev.lineno ?? 0}:${ev.colno ?? 0}` : undefined,
        },
        localStorage
      );
      const now = performance.now();
      if (this.started && !this.recoveryPaused && this.stabilityMonitor.repeatedError(msg, now)) {
        // Do not persist possibly inconsistent runtime state; keep the last good save.
        this.recoveryPaused = true;
        this.saveManager.cancelPending();
        this.controls.resetInputState();
        this.recoveryScreen.show('Gangguan berulang terdeteksi. Muat ulang untuk melanjutkan dari simpanan terakhir.');
        return;
      }
      if (now - lastErrToastAt < 5000) return;
      lastErrToastAt = now;
      this.toast(`Gangguan ringan terdeteksi (${msg.slice(0, 60)}).`, 'warn');
    }, { signal: this.uiAbort.signal });
    window.addEventListener('unhandledrejection', (ev) => {
      const reason = String((ev as PromiseRejectionEvent)?.reason || '');
      if (reason.includes('NotAllowedError') || reason.includes('AudioContext')) return;
      recordRuntimeError({ source: 'rejection', message: reason || 'Unhandled promise rejection' }, localStorage);
      const now = performance.now();
      if (now - lastErrToastAt < 5000) return;
      lastErrToastAt = now;
      this.toast('Terjadi gangguan jaringan/memori ringan — game tetap lanjut.', 'warn');
    }, { signal: this.uiAbort.signal });
  }

  private registerModalFocusTrap(): void {
    // Modal keyboard focus trap (Tab / Shift+Tab stays inside open modal)
    this.elModalBackdrop.addEventListener('keydown', (ev) => {
      if (!this.modalOpen || ev.key !== 'Tab') return;
      const focusables = Array.from(
        this.elModalBackdrop.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (ev.shiftKey && document.activeElement === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first.focus();
      }
    }, { signal: this.uiAbort.signal });
  }

  /** Callback aplikasi HP (WA, Toko, Staf, Tanaman, Pinjaman, Tema, Tugas) — isinya di
   * `./ui/phone/phoneCallbacks.ts`; di sini hanya penyusunan host. */
  private createPhoneCallbacks(): PhoneCallbacks {
    return createPhoneCallbacks(this.phoneCallbacksHost());
  }

  private phoneCallbacksHost(): PhoneCallbacksHost {
    const self = this;
    return {
      openPhoneSettings: () => this.openSettingsModal(),
      phoneNotices: () => recentHistory(this._notifications, 30),
      get state() {
        return self.state;
      },
      toast: (msg, variant) => this.toast(msg, variant),
      clampRating: (delta, source) => this.clampRating(delta, source),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      syncAndSave: () => this.syncAndSave(),
      save: () => this.save(),
      updateHUD: () => this.updateHUD(),
      ensureRisk: () => this.ensureRisk(),
      ensureDailyChores: () => this.ensureDailyChores(),
      adjustTenantSatisfaction: (t, delta) => this.adjustTenantSatisfaction(t, delta),
      adjustReputation: (delta) => this.adjustReputation(delta),
      portraitImageForTenant: (t) => this.portraitImageForTenant(t),
      closePhone: () => this.phone.close(),
      refreshPhone: () => this.phone.refresh(this.state),
      renderPhone: () => this.phone.render(),
      openPhone: (tab) => this.openPhone(tab),
      openRoomsModal: (roomId) => this.openRoomsModal(roomId),
      openRoomsLayoutModal: (roomIdx) => this.openRoomsLayoutModal(roomIdx),
      fastTravelTo: (targetId) => this.fastTravelTo(targetId),
      enterOwnerRoom: () => this.fastTravelToOwnerRoom(),
      openTenantModal: (roomIdx) => this.openTenantModal(roomIdx),
      openAdoptPetModal: (kind, price) => this.openAdoptPetModal(kind, price),
      openLaundryPanelModal: () => this.openLaundryPanelModal(),
      openSideBusinessModal: () => this.openSideBusinessModal(),
      setModalOpen: (open) => {
        this.modalOpen = open;
      },
      setControlsEnabled: (enabled) => this.controls.setEnabled(enabled),
      checkExpansionReminders: () => this.checkExpansionReminders(),
      playerPos: () => ({ x: this.controls.playerPos.x, z: this.controls.playerPos.z }),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      spawnPlayerFeedback: (kind) => this.world.spawnPlayerFeedback(kind),
      performYardChore: () => performYardChoreInteraction(this.yardTrashHost()),
      startCarryingPlant: (kind) => this.startCarryingPlant(kind),
      triggerExpansionConstruction: (kind, label, duration) =>
        this.triggerExpansionConstruction(kind as ConstructionKind, label, duration),
      triggerRenovationSpot: (label, x, y, z, colorHex, duration) =>
        this.triggerRenovationSpot(label, x, y, z, colorHex, duration),
      triggerRouterInstall: (label) => this.triggerRouterInstall(label),
      ensureRoomsAligned: () => this.ensureRoomsAligned(),
      resolvePaidComplaint: (roomIdx) => this.resolvePaidComplaint(roomIdx),
      claimWishReward: (roomIdx) => this.claimWishReward(roomIdx),
      sendRentReminderWa: (roomIdx) => this.sendRentReminderWa(roomIdx),
      handleBuDewiWaAction: (roomIdx, action) => this.handleBuDewiWaAction(roomIdx, action),
      notifyDoorPackageWa: () => this.notifyDoorPackageWa(),
      buyOrEquipKosTheme: (themeId) => this.buyOrEquipKosTheme(themeId),
      buyYardDecor: (decorId) => this.buyYardDecor(decorId),
      claimWeeklyChallenge: () => this.claimWeeklyChallenge(),
      claimDailyTaskChallenge: () => this.claimDailyTaskChallenge(),
      claimEndgameGoal: (id) => this.handleClaimEndgameGoal(id),
      fulfillCommunityOrder: () => this.handleFulfillCommunityOrder(),
      claimAlbumMilestone: (milestoneId) => this.handleClaimAlbumMilestone(milestoneId),
      payLebaranThr: () => this.payLebaranThr(),
      maybeShowBab6Ending: () => this.maybeShowBab6Ending(),
      hireLaundryStaff: () => this.hireLaundryStaff(),
      negotiateStaffSalary: (id, offer) => this.negotiateStaffSalary(id, offer),
      payStaffArrears: () => this.payStaffArrears(),
      upgradeBag: () => this.upgradeBag(),
    };
  }

  private saveOrchestratorInstance: SaveOrchestrator | null = null;

  /** Orkestrasi simpan (debounce, mode tes, backup, jam simpan) ada di `./game/save/saveOrchestration.ts`. */
  private get saveOrchestrator(): SaveOrchestrator {
    if (!this.saveOrchestratorInstance) {
      const self = this;
      this.saveOrchestratorInstance = createSaveOrchestrator({
        get testMode() {
          return Boolean(self.state.testMode);
        },
        // Preview layar judul bukan run yang sudah dikonfirmasi pemain.
        canPersist: () => !self.recoveryPaused && (self.hasExistingSave || self.started),
        get elPauseSaveNote() {
          return self.elPauseSaveNote;
        },
        get isPlayerBusy() {
          // Bergantung pada `started` agar layar judul tidak pernah menahan save.
          return self.started && self.controls.isInputActive();
        },
        isDayAdvancing: () => self.isAdvancingDay || self.pendingDayCtx !== null,
        backup: () => backupCurrentSave(),
        writeNow: () => self.saveManager.writeNow(self.stateForConsistentSave()),
        cancelPending: () => self.saveManager.cancelPending(),
        onSaved: (clockText) => {
          self.lastSavedClockText = clockText;
          self.lastSavedAtMs = Date.now();
          self.flashAutosaveDot();
        },
      });
    }
    return this.saveOrchestratorInstance;
  }

  private flushSaveNow() {
    if (this.recoveryPaused) return false;
    if (this.started && !this.retentionWelcomePending && !this.isBackgrounded) {
      touchLastSeenTimestamp(this.state, Date.now());
    }
    return this.saveOrchestrator.flushSaveNow();
  }

  /**
   * FINAL-01: state yang aman ditulis ke save. Saat hari masih berganti bertahap, tulis
   * snapshot terakhir yang valid (bukan state setengah jadi) supaya autosave/lifecycle flush
   * tidak pernah menyimpan hari yang belum selesai.
   */
  private stateForConsistentSave(): GameState {
    return resolveStateForConsistentSave(this.isAdvancingDay, this.dayAdvanceTx, this.state);
  }

  /** FINAL-01: cocokkan penanda ganti hari yang tertinggal (crash) dengan hari pada save. */
  private resolveStaleDayAdvanceMarker(savedDay: number | null): void {
    const storage = getDefaultSaveStorage();
    const marker = readDayTxMarker(storage);
    if (!marker) return;
    const recovery = classifyDayTxRecovery(marker, savedDay);
    if (recovery === 'unfinished_pre_day') {
      this.toast('Ganti hari terakhir terputus — progres dipulihkan dari snapshot terakhir yang valid.', 'warn');
    } else if (recovery === 'unexpected') {
      recordRuntimeError(
        {
          source: 'error',
          message: 'Penanda ganti hari tidak cocok dengan save',
          detail: `Hari save ${String(savedDay)} vs transaksi ${marker.prevDay} (status ${marker.status})`,
        },
        localStorage
      );
    }
    clearDayTxMarker(storage);
  }

  private flashAutosaveDot(): void {
    const el = this.elHudAutosaveDot;
    if (!el || !this.started) return;
    el.classList.remove('hidden');
    el.classList.add('visible');
    if (this.autosaveDotTimer !== null) {
      window.clearTimeout(this.autosaveDotTimer);
    }
    this.autosaveDotTimer = window.setTimeout(() => {
      el.classList.remove('visible');
      el.classList.add('hidden');
      this.autosaveDotTimer = null;
    }, 1800);
  }

  private save() {
    if (this.started && !this.retentionWelcomePending && !this.isBackgrounded) {
      touchLastSeenTimestamp(this.state, Date.now());
    }
    this.saveOrchestrator.save();
  }

  private readonly _notifications: NotificationCenter = createNotificationCenter();
  private readonly _notifOut: NotificationEntry[] = [];
  private _notifBannerEl: HTMLElement | null = null;
  private _notifBannerTimer: number | null = null;
  private _notifHistoryBtn: HTMLButtonElement | null = null;
  private _notifHistoryPanel: HTMLElement | null = null;
  private _dailyAlertDay = -1;
  private readonly _dailyAlertKeys = new Set<string>();

  toast(msg: string, variant: 'ok' | 'warn' | 'danger' = 'ok') {
    const nowMs = performance.now();
    // Pemasukan sewa yang terjadi berdekatan digabung jadi satu notifikasi (UX-88).
    if (variant === 'ok' && /Sewa/i.test(msg) && msg.includes('+Rp') && isNotificationEnabled('pemasukan', localStorage)) {
      const m = msg.match(/\+Rp\s*([\d.]+)/);
      const amount = m ? Number(m[1].replace(/\./g, '')) : 0;
      if (amount > 0) {
        pushIncomeNotification(this._notifications, 'Sewa', amount, nowMs, formatRupiah);
        this.flushNotifications(nowMs);
        return;
      }
    }
    const level: NotificationLevel = variant === 'danger' ? 'kritis' : variant === 'warn' ? 'peringatan' : 'sukses';
    pushNotification(this._notifications, level, msg, nowMs);
    this.flushNotifications(nowMs);
  }

  /** Notifikasi berkategori: ikut setelan jenis notifikasi, kecuali kritis (gagal simpan). */
  private notify(level: NotificationLevel, category: NotificationCategory, msg: string) {
    if (level !== 'kritis' && !isNotificationEnabled(category, localStorage)) return;
    pushNotification(this._notifications, level, msg, performance.now());
    this.flushNotifications(performance.now());
  }

  private flushNotifications(nowMs: number) {
    const out = this._notifOut;
    tickNotificationCenter(this._notifications, nowMs, out);
    for (let i = 0; i < out.length; i++) this.renderNotification(out[i], nowMs);
  }

  private renderNotification(entry: NotificationEntry, nowMs: number) {
    sfx.playBell();
    if (isBannerLevel(entry.level)) {
      this.showNotificationBanner(entry);
    } else {
      this.appendToastEl(entry.level, entry.level === 'pencapaian' ? `✨ ${entry.message}` : entry.message);
    }
    this.refreshNotifHistoryUi(nowMs);
  }

  private appendToastEl(level: NotificationLevel, msg: string) {
    const div = document.createElement('div');
    const legacy = level === 'peringatan' ? 'warn' : level === 'kritis' ? 'danger' : '';
    div.className = `toast ${legacy} notif-${level}`.trim();
    const cue = level === 'kritis' ? 'Kritis · ' : level === 'peringatan' ? 'Perhatian · ' : '';
    div.textContent = cue + msg;
    this.elToastContainer.appendChild(div);
    setTimeout(() => {
      div.remove();
    }, TOAST_VISIBLE_MS);
  }

  /** Banner atas untuk peringatan & kritis (hilang sendiri). */
  private showNotificationBanner(entry: NotificationEntry) {
    let el = this._notifBannerEl;
    if (!el) {
      el = document.createElement('div');
      el.id = 'notif-banner';
      el.className = 'notif-banner hidden';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
      this._notifBannerEl = el;
    }
    el.textContent = `${entry.level === 'kritis' ? '⛔' : '⚠️'} ${entry.message}`;
    el.classList.toggle('notif-banner-kritis', entry.level === 'kritis');
    el.classList.remove('hidden');
    // Timer UI tidak boleh bergantung pada game loop yang berhenti saat Pause/HP terbuka.
    if (this._notifBannerTimer !== null) window.clearTimeout(this._notifBannerTimer);
    this._notifBannerTimer = window.setTimeout(() => {
      this.hideNotificationBanner();
    }, TOAST_VISIBLE_MS * 1.6);
  }

  private hideNotificationBanner() {
    if (this._notifBannerTimer !== null) {
      window.clearTimeout(this._notifBannerTimer);
      this._notifBannerTimer = null;
    }
    this._notifBannerEl?.classList.add('hidden');
  }

  private tickNotifications(nowMs: number) {
    this.flushNotifications(nowMs);
  }

  /** Tombol "riwayat" + panel notifikasi yang bisa dibuka kembali (UX-93). */
  private refreshNotifHistoryUi(nowMs: number) {
    const entries = recentHistory(this._notifications, 10);
    let btn = this._notifHistoryBtn;
    if (!btn) {
      if (entries.length === 0) return;
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'hud-notif-history';
      btn.className = 'hud-notif-history';
      btn.setAttribute('aria-label', 'Riwayat notifikasi');
      btn.textContent = '🔔 Riwayat';
      btn.addEventListener('click', () => this.toggleNotifHistoryPanel(nowMs));
      document.body.appendChild(btn);
      this._notifHistoryBtn = btn;
      const panel = document.createElement('div');
      panel.id = 'hud-notif-history-panel';
      panel.className = 'hud-notif-history-panel hidden';
      document.body.appendChild(panel);
      this._notifHistoryPanel = panel;
    }
    const panel = this._notifHistoryPanel;
    if (!panel || panel.classList.contains('hidden')) return;
    panel.innerHTML = '';
    for (const e of entries) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `hud-notif-history-row notif-${e.level}`;
      row.textContent = e.message;
      row.addEventListener('click', () => {
        reopenNotification(this._notifications, e.id, performance.now());
        this.flushNotifications(performance.now());
      });
      panel.appendChild(row);
    }
  }

  private toggleNotifHistoryPanel(nowMs: number) {
    if (this.pakRtIntroLocked || document.getElementById('hud-tour-backdrop')) return;
    const panel = this._notifHistoryPanel;
    if (!panel) return;
    const wasHidden = panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !wasHidden);
    if (wasHidden) this.refreshNotifHistoryUi(nowMs);
  }

  /** Reset riwayat & antrean notifikasi saat mulai game baru, muat slot, impor, atau reset Hari 1. */
  private resetNotificationHistory() {
    resetNotificationCenter(this._notifications);
    this._notifOut.length = 0;
    this._notifHistoryBtn?.remove();
    this._notifHistoryBtn = null;
    this._notifHistoryPanel?.remove();
    this._notifHistoryPanel = null;
    this.hideNotificationBanner();
    this.elToastContainer.replaceChildren();
    this._dailyAlertDay = -1;
    this._dailyAlertKeys.clear();
  }

  /** Peringatan harian sekali per hari: tagihan besok, saldo kurang, furnitur, penghuni keluar. */
  private checkDailyAlerts() {
    if (!this.started) return;
    const day = this.state.day;
    if (this._dailyAlertDay !== day) {
      this._dailyAlertDay = day;
      this._dailyAlertKeys.clear();
    }
    const due = summarizeDueSoonBills(this.state);
    if (due && !this._dailyAlertKeys.has(`due:${day}`)) {
      this._dailyAlertKeys.add(`due:${day}`);
      this.notify('peringatan', 'tagihan', `⏳ ${due.text}.`);
    }
    const cash = predictCashShortfall(this.state);
    if (cash && !this._dailyAlertKeys.has(`cash:${day}`)) {
      this._dailyAlertKeys.add(`cash:${day}`);
      this.notify('peringatan', 'tagihan', `⚠️ ${cash.text}`);
    }
    for (const f of findNearBrokenFurniture(this.state)) {
      const key = `furn:${day}:${f.roomIndex}:${f.furnitureId}`;
      if (this._dailyAlertKeys.has(key)) continue;
      this._dailyAlertKeys.add(key);
      this.notify(
        'peringatan',
        'furnitur',
        `🔧 ${f.name} Kamar ${f.roomId} tinggal ${f.condition}% — servis preventif biar tidak rusak.`
      );
    }
    for (const lv of forecastLeavingTenants(this.state)) {
      const key = `leave:${day}:${lv.roomIndex}:${lv.reason}`;
      if (this._dailyAlertKeys.has(key)) continue;
      this._dailyAlertKeys.add(key);
      this.notify('mendesak', 'penghuni', `🚪 ${lv.text}`);
    }
  }

  private ensureDailyChores() {
    if (!this.state.dailyChores || this.state.dailyChores.day !== this.state.day) {
      this.state.dailyChores = {
        day: this.state.day,
        sweptMorning: false,
        wateredAfternoon: false,
        codDelivered: false,
        coffeeSoldCount: 0,
        coffeeTenantIds: [],
        galonRefilled: false,
        comboCount: 0,
        bonusClaimed: false,
      };
    }
    return this.state.dailyChores;
  }

  /** Topik side-story yang sudah dipakai hari ini (reset otomatis saat hari berganti). */
  private ensureDailySideStoryTopics(): { day: number; ids: Set<string> } {
    if (this.dailySideStoryTopics.day !== this.state.day) {
      this.dailySideStoryTopics = { day: this.state.day, ids: new Set<string>() };
    }
    return this.dailySideStoryTopics;
  }

  private scaleRewardByLevel(baseRp: number): number {
    const lvl = getActiveChapter(this.state)?.id ?? 6;
    return rewardForLevel(baseRp, lvl);
  }

  private getEffectiveUnlockLevel(): number {
    if (this.state.testMode) return 10;
    return getCurrentPlayerLevel(this.state);
  }

  private ensureWeeklyChallenge(): WeeklyChallengeState {
    return ensureWeeklyChallengeState(this.state);
  }

  private recordWeeklyProgress(kind: WeeklyChallengeState['kind'], amount = 1) {
    const wc = this.ensureWeeklyChallenge();
    if (wc.kind === kind && !wc.claimed && wc.progress < wc.target) {
      wc.progress = Math.min(wc.target, wc.progress + amount);
      if (wc.progress >= wc.target) {
        this.toast(`Target Mingguan selesai! Klaim hadiahnya di HP → Rival & Misi.`);
      }
    }
  }

  private claimWeeklyChallenge() {
    const wc = this.ensureWeeklyChallenge();
    if (wc.claimed || wc.progress < wc.target) return;
    wc.claimed = true;
    this.state.money += wc.rewardMoney;
    this.state.totalEarned += wc.rewardMoney;
    this.clampRating(wc.rewardRating);
    this.logBankTx(`Hadiah Target Mingguan #${wc.week}`, wc.rewardMoney, 'lainnya');
    sfx.playCash();
    this.toast(`Hadiah Mingguan diklaim: +${formatRupiah(wc.rewardMoney)} & +${wc.rewardRating.toFixed(2)}★!`);
    this.syncAndSave();
  }

  /** P4-05: klaim hadiah tantangan aktivitas harian late game (sekali per hari). */
  private claimDailyTaskChallenge() {
    const challenge = getDailyTaskChallenge(this.state);
    if (!challenge) return;
    if (challenge.claimed) {
      sfx.playClick();
      this.toast('🏆 Tantangan harian hari ini sudah diklaim ✓');
      return;
    }
    if (!challenge.done) {
      sfx.playAlert();
      this.toast(`🏆 Tantangan harian belum tuntas (${challenge.progress}/${challenge.def.target}).`, 'warn');
      return;
    }
    const reward = this.scaleRewardByLevel(challenge.def.rewardBaseRp);
    markDailyTaskChallengeClaimed(this.state);
    this.state.money += reward;
    this.state.totalEarned += reward;
    this.logBankTx(`Tantangan Harian: ${challenge.def.title}`, reward, 'lainnya');
    this.clampRating(challenge.def.rewardRating, 'satisfaction');
    this.adjustReputation(3);
    sfx.playCash();
    this.toast(
      `🏆 ${challenge.def.title} tuntas! +${formatRupiah(reward)} & +${challenge.def.rewardRating.toFixed(2)}★`
    );
    this.syncAndSave();
  }

  private handleFulfillCommunityOrder() {
    const res = fulfillCommunityOrder(this.state);
    if (!res.ok || !res.order) {
      sfx.playAlert();
      this.toast(res.reason ?? 'Pesanan Komunitas belum bisa diselesaikan.', 'warn');
      return;
    }
    this.logBankTx(`Pesanan Komunitas: ${res.order.title}`, res.order.rewardMoney, 'usaha');
    sfx.playCash();
    this.toast(
      `📣 Pesanan ${res.order.requester} selesai! +${formatRupiah(res.order.rewardMoney)}, Reputasi +${res.order.rewardReputation}, & ${res.order.rewardSeedQty}× Bibit ${res.seedName ?? 'sayur'}!`
    );
    this.syncAndSave();
  }

  private handleClaimAlbumMilestone(milestoneId: AlbumMilestoneId) {
    const res = claimAlbumMilestone(this.state, milestoneId);
    if (!res.ok || !res.milestone) {
      sfx.playAlert();
      this.toast(res.reason ?? 'Milestone Album RT 04 belum bisa diklaim.', 'warn');
      return;
    }
    this.logBankTx(`Milestone ${res.milestone.title}`, res.milestone.rewardMoney, 'lainnya');
    sfx.playCash();
    this.toast(
      `🏆 ${res.milestone.title} diklaim! +${formatRupiah(res.milestone.rewardMoney)} · Reputasi +${res.milestone.rewardReputation} · ${res.milestone.collectorBonusLabel}!`
    );
    this.syncAndSave();
  }

  /** P4-21/22: klaim hadiah target akhir (setelah fasilitas lengkap / pasca level maksimal). */
  private handleClaimEndgameGoal(id: EndgameGoalId) {
    const res = claimEndgameGoal(this.state, id);
    if (!res.ok || !res.goal) {
      sfx.playAlert();
      this.toast(res.reason ?? 'Target akhir belum bisa diklaim.', 'warn');
      return;
    }
    if (res.rewardRp > 0) this.logBankTx(`Target Akhir: ${res.goal.title}`, res.rewardRp, 'lainnya');
    if (res.costRp) this.logBankTx(`Proyek Akhir: ${res.goal.title}`, -res.costRp, 'lainnya');
    if (res.ratingDelta > 0) this.clampRating(res.ratingDelta, 'story');
    sfx.playCash();
    this.toast(
      `🏆 ${res.goal.title} tercapai!${res.rewardRp > 0 ? ` +${formatRupiah(res.rewardRp)}` : ' Tanda jasa diperoleh.'}${
        res.ratingDelta > 0 ? ` & +${res.ratingDelta.toFixed(2)}★` : ''
      }${res.reputation > 0 ? ` · Reputasi +${res.reputation}` : ''}`
    );
    this.syncAndSave();
  }

  private addCariKosReview(author: string, stars: number, text: string, tag: string) {
    this.state.cariKosReviews ??= [];
    this.state.cariKosReviews.unshift({
      id: `rev_${this.state.day}_${Math.random().toString(36).slice(2, 6)}`,
      author,
      stars: Math.max(1, Math.min(5, Math.round(stars))),
      text,
      day: this.state.day,
      tag,
    });
    if (this.state.cariKosReviews.length > 18) {
      this.state.cariKosReviews.length = 18;
    }
  }

  private updateSeasonEventOnNewDay(events: string[]) {
    const lvl = this.getEffectiveUnlockLevel();
    const calDate = ((this.state.day - 1) % 30) + 1;
    const seasonMeta = getSeasonForDay(this.state.day);
    if (seasonMeta.dayInSeason === 1 && this.state.day > 1) {
      events.push(`${seasonMeta.icon} ${seasonMeta.label} telah tiba! Nikmati suasana & cuaca baru selama 10 hari ke depan.`);
    }
    this.state.weather = weatherAtHour(this.state.day, this.state.timeOfDay);
    this.state.rainOccurredToday = this.state.weather === 'rain';

    if (lvl < 3) {
      this.state.activeSeasonEvent = {
        kind: 'normal',
        label: 'Hari Biasa (Terbuka Event Musiman di Lv. 3)',
        desc: 'Naik ke Level 3 untuk membuka Event Musiman (Tanggal Tua, Musim Maba, Hujan Ekstrem, & Lebaran).',
        dayStarted: this.state.day,
      };
      return;
    }
    if (lvl >= 5 && this.state.day % 28 === 0) {
      this.state.activeSeasonEvent = {
        kind: 'lebaran',
        label: 'Pekan Lebaran & Mudik',
        desc: 'Suasana Lebaran! Kamu bisa bagi THR Staf (Rp 150.000) di HP untuk bonus +0,20★ rating.',
        dayStarted: this.state.day,
        thrPaid: false,
      };
      events.push('🌙 Pekan Lebaran tiba! Cek HP → Rival & Misi buat bagi THR staf & raih rating tinggi.');
      return;
    }
    if (calDate >= 25) {
      this.state.activeSeasonEvent = {
        kind: 'tanggal_tua',
        label: 'Tanggal Tua',
        desc: 'Akhir bulan! Anak kos lagi irit dan kadang minta kelonggaran tempo sewa.',
        dayStarted: this.state.day,
      };
      if (calDate === 25) {
        events.push('📅 Memasuki Tanggal Tua (tgl 25–30): anak kos lagi hemat, siapkan manajemen kas ya!');
      }
      return;
    }

    const cycle = Math.floor((this.state.day - 1) / 4) % 3;
    if (cycle === 1) {
      this.state.activeSeasonEvent = {
        kind: 'musim_maba',
        label: 'Musim Mahasiswa Baru',
        desc: 'Banyak maba cari kos! Calon penyewa lebih cepat datang & berani sewa sedikit lebih tinggi.',
        dayStarted: this.state.day,
      };
      if ((this.state.day - 1) % 4 === 0) {
        events.push('🎓 Musim Mahasiswa Baru dimulai! Peluang calon penghuni datang ke gerbang meningkat.');
      }
    } else if (cycle === 2) {
      this.state.activeSeasonEvent = {
        kind: 'hujan_ekstrem',
        label: 'Musim Hujan Ekstrem',
        desc: 'Hujan sering turun — anak kos lebih sering lapar malam & nitip Warung Bu Dewi!',
        dayStarted: this.state.day,
      };
      this.state.weather = weatherAtHour(this.state.day, this.state.timeOfDay, true);
      this.state.rainOccurredToday = this.state.weather === 'rain';
      if ((this.state.day - 1) % 4 === 0) {
        events.push('🌧️ Musim Hujan Ekstrem! Bawa payung & cek jastip Warung Pecel Bu Dewi malam ini.');
      }
    } else {
      this.state.activeSeasonEvent = {
        kind: 'normal',
        label: 'Cuaca Cerah Normal',
        desc: 'Suasana kosan kondusif, cocok buat renovasi kamar atau kembangkan usaha.',
        dayStarted: this.state.day,
      };
    }
  }

  private maybeTriggerSocialDrama(events: string[]) {
    triggerSocialDramaIfEligible(
      {
        state: this.state,
        getEffectiveUnlockLevel: () => this.getEffectiveUnlockLevel(),
        portraitImageForTenant: (t) => this.portraitImageForTenant(t),
      },
      events
    );
  }

  private openDramaMediation(room: RoomState) {
    openDramaMediationDialog(
      {
        state: this.state,
        openModal: (title, body) => this.openModal(title, body),
        closeModal: () => this.closeModal(),
        logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
        clampRating: (delta, source) => this.clampRating(delta, source),
        addCariKosReview: (author, stars, text, tag) => this.addCariKosReview(author, stars, text, tag),
        recordWeeklyProgress: (kind, delta) => this.recordWeeklyProgress(kind, delta),
        syncAndSave: () => this.syncAndSave(),
        toast: (msg, tone) => this.toast(msg, tone),
      },
      room
    );
  }

  private buyOrEquipKosTheme(themeId: KosThemeId) {
    const item = KOS_THEME_CATALOG.find((t) => t.id === themeId);
    if (!item) return;
    if (themeId !== 'klasik' && !canUseKosTheme(this.state) && !this.state.testMode) {
      sfx.playAlert();
      this.toast(
        !this.state.upgrades.lantai_2
          ? 'Tema Kos baru terbuka setelah Bangun Lantai 2 & kamar 201–203 penuh!'
          : 'Penuhi dulu semua kamar Lantai 2 (201–203) untuk membuka Tema Kos!',
        'warn'
      );
      return;
    }
    const lvl = this.getEffectiveUnlockLevel();
    if (lvl < item.unlockLevel) {
      sfx.playAlert();
      this.toast(`Tema ${item.name} terbuka di Level ${item.unlockLevel}!`, 'warn');
      return;
    }
    this.state.unlockedThemes ??= ['klasik'];
    if (!this.state.unlockedThemes.includes(themeId)) {
      if (!this.state.testMode && this.state.money < item.price) {
        sfx.playAlert();
        this.toast(`Saldo kurang! Butuh ${formatRupiah(item.price)} untuk tema ${item.name}.`, 'danger');
        return;
      }
      if (!this.state.testMode) {
        this.state.money -= item.price;
        this.logBankTx(`Renovasi Tema Fasad: ${item.name}`, -item.price, 'belanja');
      }
      this.state.unlockedThemes.push(themeId);
      this.clampRating(item.ratingBonus);
      this.addCariKosReview(
        'Calon Penyewa CariKos',
        5,
        `Kosan makin estetik pakai tema ${item.name}! Langsung masuk wishlist.`,
        item.name
      );
    }
    this.state.kosTheme = themeId;
    const summary = applyGlobalUpgradeRentAdjustment(
      this.state,
      `Tema ${item.name}`,
      (t) => this.portraitImageForTenant(t)
    );
    sfx.playCash();
    this.toast(
      summary.affectedCount > 0
        ? `Tema Fasad "${item.name}" aktif! Tarif ${summary.affectedCount} kamar menyesuaikan mulai tagihan depan.`
        : `Tema Fasad "${item.name}" aktif! Sewa naik +${item.rentBonusPct}%.`
    );
    this.syncAndSave();
    this.phone.close();
    this.triggerExpansionConstruction('tema_kos', `Tema ${item.name}`, 2.6);
  }

  private buyYardDecor(decorId: YardDecorId) {
    if (decorId === 'gazebo_taman') return;
    const item = YARD_DECOR_CATALOG.find((d) => d.id === decorId);
    if (!item) return;
    const lvl = this.getEffectiveUnlockLevel();
    if (lvl < item.unlockLevel) {
      sfx.playAlert();
      this.toast(`${item.name} terbuka di Level ${item.unlockLevel}!`, 'warn');
      return;
    }
    if (item.requiredUpgrade && !this.state.upgrades[item.requiredUpgrade]) {
      const reqName = GLOBAL_UPGRADES.find((u) => u.id === item.requiredUpgrade)?.name ?? 'bangunan prasyarat';
      sfx.playAlert();
      this.toast(`${item.name} baru bisa dibeli setelah ${reqName}!`, 'warn');
      return;
    }
    this.state.yardDecor ??= {};
    if (this.state.yardDecor[decorId]) {
      this.toast(`${item.name} sudah terpasang di halaman!`);
      return;
    }
    if (!this.state.testMode && this.state.money < item.price) {
      sfx.playAlert();
      this.toast(`Saldo kurang! Butuh ${formatRupiah(item.price)}.`, 'danger');
      return;
    }
    if (!this.state.testMode) {
      this.state.money -= item.price;
      this.logBankTx(`Bangun ${item.name}`, -item.price, 'belanja');
    }
    this.state.yardDecor[decorId] = true;
    if (decorId === 'lonceng_angin') {
      // Hiasan kecil di tiang teras: langsung terpasang dengan sorot penempatan singkat di lokasinya.
      sfx.playCash();
      this.syncAndSave();
      this.phone.close();
      this.toast('🔔 Lonceng angin terpasang di tiang teras!');
      this.triggerRenovationSpot('Lonceng Angin Teras', 0.0, 2.4, -1.25, 0xfbbf24, 2.2);
      return;
    }
    if (decorId === 'jam_dinding') {
      // Jam dinding teras: hiasan dinding, langsung terpasang dengan sorot penempatan singkat.
      sfx.playCash();
      this.syncAndSave();
      this.phone.close();
      this.toast('🕒 Jam dinding terpasang di dinding teras!');
      this.triggerRenovationSpot('Jam Dinding Teras', -1.2, 2.7, -3.1, 0xfbbf24, 2.2);
      return;
    }
    if (decorId === 'pot_gantung') {
      // Pot gantung teras: hiasan gantung, langsung terpasang dengan sorot penempatan singkat.
      sfx.playCash();
      this.syncAndSave();
      this.phone.close();
      this.toast('🪴 Pot gantung terpasang di balok teras!');
      this.triggerRenovationSpot('Pot Gantung Teras', 5.0, 2.5, -1.25, 0x34d399, 2.2);
      return;
    }
    if (decorId === 'lampu_hias') {
      // Lampu hias atap & teras: baru terpasang setelah dibeli, menyala saat senja/malam & hujan.
      sfx.playCash();
      this.syncAndSave();
      this.phone.close();
      this.toast('✨ Lampu hias atap & teras terpasang — menyala hangat saat senja & malam!');
      this.triggerRenovationSpot('Lampu Hias Atap & Teras', 0.0, 3.05, -0.45, 0xffb85c, 2.4);
      return;
    }
    this.clampRating(item.ratingBonus);
    this.addCariKosReview(
      'Anak Kos',
      5,
      `Keren sekarang ada ${item.name} di halaman! Makin betah ngekos di sini.`,
      'Fasilitas Halaman'
    );
    sfx.playCash();
    this.syncAndSave();
    this.phone.close();
    this.triggerExpansionConstruction('yard_decor', item.name, 2.4);
  }

  private payLebaranThr() {
    const ev = this.state.activeSeasonEvent;
    if (!ev || ev.kind !== 'lebaran' || ev.thrPaid) return;
    const cost = 150_000;
    if (!this.state.testMode && this.state.money < cost) {
      sfx.playAlert();
      this.toast(`Saldo kurang Rp 150.000 untuk bagi THR.`, 'danger');
      return;
    }
    if (!this.state.testMode) {
      this.state.money -= cost;
      this.logBankTx('Bagi THR Lebaran Staf & Anak Kos', -cost, 'lainnya');
    }
    ev.thrPaid = true;
    this.clampRating(0.2);
    this.addCariKosReview(
      'Penghuni & Staf',
      5,
      `Alhamdulillah Juragan baik banget bagi THR Lebaran! Berkah selalu kosannya.`,
      'Lebaran'
    );
    sfx.playCash();
    this.toast('THR Lebaran dibagikan! Rating +0,20★ & semua penghuni senang.');
    this.syncAndSave();
  }

  private recordDailyActivity() {
    const sp = ensureStoryProgress(this.state);
    sp.dailyActivityCount = (sp.dailyActivityCount ?? 0) + 1;
    const chores = this.ensureDailyChores();
    chores.comboCount = (chores.comboCount ?? 0) + 1;
    const chestBonus = this.scaleRewardByLevel(8_000);
    if (chores.comboCount >= 3 && !chores.bonusClaimed) {
      chores.bonusClaimed = true;
      this.state.money += chestBonus;
      this.state.totalEarned += chestBonus;
      this.state.energy = Math.min(100, (this.state.energy ?? 100) + 20);
      this.logBankTx('Peti Target Harian (3/3 Juragan Rajin)', chestBonus, 'lainnya');
      this.clampRating(0.15, 'satisfaction');
      sfx.playCash();
      this.toast(`Target Harian 3/3 Tuntas! Peti Juragan Rajin +${formatRupiah(chestBonus)}, +0,15★ Rating, & +20 Energi!`);
    } else if (!chores.bonusClaimed) {
      const rem = 3 - chores.comboCount;
      this.toast(`Target Harian ${chores.comboCount}/3 — ${rem} aktivitas lagi cair Peti Bonus ${formatRupiah(chestBonus)}!`);
    }
  }

  ensureRisk() {
    if (!this.state.risk) {
      this.state.risk = createDefaultRiskState();
    }
    return this.state.risk;
  }

  private adjustReputation(delta: number) {
    this.state.reputation = Math.max(0, Math.min(100, Math.round((this.state.reputation ?? 60) + delta)));
  }

  adjustTenantSatisfaction(t: NonNullable<RoomState['tenant']>, delta: number) {
    const { satisfaction, applied } = applySatisfactionChange(t.satisfaction, delta);
    t.lastSatisfactionDelta = (t.lastSatisfactionDelta ?? 0) + applied;
    t.satisfaction = satisfaction;
  }

  clampRating(
    delta: number,
    source: 'routine' | 'upgrade' | 'story' | 'cleanliness' | 'satisfaction' = 'routine'
  ) {
    const prev = this.state.rating;
    this.state.rating = applyRatingDelta(this.state.rating, delta, source);
    recordRunActivity(this.state, 0);
    const applied = +(this.state.rating - prev).toFixed(2);
    if (applied >= 0.05 && this.started) {
      this.spawnFloatingFeedback(`+${applied.toFixed(2).replace(/0$/, '')}★`, 'rating');
    }
  }

  private spawnFloatingFeedback(text: string, kind: 'cash' | 'rating' | 'energy' | 'expense' = 'cash') {
    const layer = this.elFloatLayer;
    if (!layer || !this.started) return;
    if (layer.childElementCount >= 6) {
      layer.firstElementChild?.remove();
    }
    const el = document.createElement('div');
    el.className = `float-pop ${kind}`;
    el.textContent = text;
    // Project player head into viewport when camera is ready; otherwise center-top
    let xPct = 50 + (Math.random() - 0.5) * 10;
    let yPct = 40;
    if (this.camera && this.world?.playerRoot) {
      this._floatProj.copy(this.world.playerRoot.position);
      this._floatProj.y += 2.05;
      this._floatProj.project(this.camera);
      if (this._floatProj.z > -1 && this._floatProj.z < 1) {
        xPct = Math.max(18, Math.min(82, (this._floatProj.x * 0.5 + 0.5) * 100 + (Math.random() - 0.5) * 6));
        yPct = Math.max(18, Math.min(72, (-this._floatProj.y * 0.5 + 0.5) * 100));
      }
    }
    el.style.left = `${xPct.toFixed(1)}%`;
    el.style.top = `${yPct.toFixed(1)}%`;
    el.addEventListener('animationend', () => el.remove(), { once: true });
    layer.appendChild(el);
  }

  private bindUI() {
    this.bindHudButtons();
    this.bindCameraPresetButtons();
    this.bindWorldClick();
    this.bindTouchButtons();
    this.bindKeyboardShortcuts();
    // Klik/tap di luar panel kamera menutup panelnya lagi.
    window.addEventListener('pointerdown', (e) => {
      if (!this.cameraPanelOpen) return;
      const target = e.target instanceof Node ? e.target : null;
      if (target && (this.elCameraPanel?.contains(target) || this.elCamMenuBtn?.contains(target))) return;
      this.setCameraPanelOpen(false);
    }, { signal: this.uiAbort.signal });
  }

  /** Buka/tutup panel lipat kamera (Kamera, Foto, preset jarak) di samping dock. */
  private setCameraPanelOpen(open: boolean): void {
    if (this.cameraPanelOpen === open) return;
    this.cameraPanelOpen = open;
    this.elCameraPanel?.classList.toggle('hidden', !open);
    this.elCamMenuBtn?.classList.toggle('active', open);
    this.elCamMenuBtn?.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  /** Tiga tombol preset jarak kamera di panel kamera HUD (dekat / sedang / lebar). */
  /** Host binding HUD atas (preset kamera, kecepatan waktu, kartu jam, reputasi, kopi). */
  private hudTopBindingsHost(): HudTopBindingsHost {
    const self = this;
    return {
      get started() {
        return self.started;
      },
      get pakRtIntroLocked() {
        return self.pakRtIntroLocked;
      },
      get modalOpen() {
        return self.modalOpen;
      },
      get state() {
        return self.state;
      },
      get cameraPresetBtns() {
        return self.cameraPresetBtns;
      },
      getTimeSpeed: () => this.timeSpeed,
      setTimeSpeed: (next) => {
        this.timeSpeed = next;
      },
      getLastCameraPresetUi: () => this.lastCameraPresetUi,
      setLastCameraPresetUi: (preset) => {
        this.lastCameraPresetUi = preset;
      },
      getControlsCameraPreset: () => this.controls.cameraPreset,
      setControlsCameraPreset: (preset, instant) => this.controls.setCameraPreset(preset, instant),
      setStateCameraPreset: (preset) => {
        this.state.cameraPreset = preset;
      },
      save: () => this.save(),
      syncAndSave: () => this.syncAndSave(),
      toast: (msg, variant) => this.toast(msg, variant),
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      openPhone: (tab) => this.openPhone(tab),
      openStoryChaptersModal: () => this.openStoryChaptersModal(),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      spawnPlayerFeedback: (kind) => this.world.spawnPlayerFeedback(kind),
    };
  }

  /** Wiring tiga tombol preset jarak kamera ada di `./ui/hudTopBindings.ts`. */
  private bindCameraPresetButtons(): void {
    bindCameraPresetButtons(this.hudTopBindingsHost());
  }

  /** Pasang preset jarak kamera ke kontrol (halus) dan simpan pilihannya di state. */
  private applyCameraPreset(preset: CameraDistancePreset, instant = false): void {
    this.state.cameraPreset = preset;
    this.controls.setCameraPreset(preset, instant);
    syncCameraPresetUi(this.hudTopBindingsHost(), preset);
  }

  /** Tandai tombol preset aktif (hanya menulis DOM saat pilihannya berubah). */
  private syncCameraPresetUi(preset: CameraDistancePreset): void {
    syncCameraPresetUi(this.hudTopBindingsHost(), preset);
  }

  private lockLandscapeNow(): void {
      if (!this.isMobileDevice) return;
      const docEl = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
      const reqFs = docEl.requestFullscreen?.bind(docEl) ?? docEl.webkitRequestFullscreen?.bind(docEl);
      const tryOrient = () => {
        const orient = screen.orientation as unknown as { lock?: (m: string) => Promise<void> };
        orient?.lock?.('landscape').catch(() => {});
      };
      if (reqFs && !document.fullscreenElement) {
        Promise.resolve(reqFs()).then(tryOrient).catch(tryOrient);
      } else {
        tryOrient();
      }
  }

  private enterGame(): void {
      document.body.classList.remove('on-title-screen');
      this.titleScreenFrozen = false;
      this.modalOpen = false;
      this.started = true;

      // Dunia yang sudah dipakai bisa kembali dari menu dengan waktu permainan berbeda.
      if (this.renderFrameToken) window.setTimeout(() => this.rebuildEnvironmentMap(), 120);
      this.elPauseOverlay.classList.add('hidden');
      this.elStartOverlay.classList.add('hidden');
      // Ingat pilihan preset jarak kamera dari save (langsung pas, tanpa animasi).
      const savedPreset = this.state.cameraPreset;
      this.applyCameraPreset(isCameraDistancePreset(savedPreset) ? savedPreset : DEFAULT_CAMERA_PRESET, true);
      this.controls.syncCameraImmediate(this.state);
      this.controls.setEnabled(true);
      this.controls.showTouchControlsIfMobile();
      this.timer.update();
      this.lastRenderTime = 0;
      this.lastPlayerInputAt = performance.now();
      sfx.setGamePaused(false);
      sfx.startBgm();
      sfx.setDucking(false);
      this.lockLandscapeNow();
      const sp = ensureStoryProgress(this.state);
      if (!sp.prologueSeen) {
        this.retentionWelcomePending = false;
        this.startIntroCutscene();
      } else {
        this.retentionWelcomePending = true;
        this.toast(`Selamat datang, ${this.state.player.name}!`);
        window.setTimeout(() => {
          if (!this.maybeShowRetentionWelcomeModal()) {
            this.startHudOnboardingTour();
          }
        }, 450);
      }
  }

  /** Tampilkan modal ringkas klaim Offline Income & Daily Login Streak (1×/hari) untuk pemain yang kembali. */
  private maybeShowRetentionWelcomeModal(): boolean {
    if (this.modalOpen || this.pakRtIntroLocked) return false;
    const now = Date.now();
    const offline = computeOfflineIncome(this.state, now);
    const daily = checkDailyLoginReward(this.state, now);
    if (!offline.eligible && !daily.canClaim) {
      this.retentionWelcomePending = false;
      touchLastSeenTimestamp(this.state, now);
      return false;
    }
    this.retentionWelcomePending = true;

    const blocks: string[] = [];
    if (offline.eligible) {
      const bizParts: string[] = [];
      if (offline.occupiedRooms > 0) {
        bizParts.push(
          `${offline.occupiedRooms} kamar terisi${offline.lateRooms > 0 ? ` (${offline.lateRooms} menunggak ×50%)` : ''}`
        );
      }
      if (offline.hasLaundry) bizParts.push('Laundry');
      blocks.push(`
        <div class="dialog-bubble" style="margin-bottom:8px;">
          <strong>💤 Pendapatan Saat Offline (${offline.cappedHours} jam)</strong>
          <p style="margin:4px 0 0;font-size:12.5px;">Dari ${bizParts.join(' · ')} → <b style="color:#15803d;">+${formatRupiah(offline.amount)}</b></p>
        </div>
      `);
    }
    if (daily.canClaim) {
      blocks.push(`
        <div class="dialog-bubble" style="margin-bottom:8px;">
          <strong>🎁 Absen Harian · Hari ${daily.nextStreak}/7</strong>
          <p style="margin:4px 0 0;font-size:12.5px;">${daily.tier.label} → <b style="color:#0f766e;">${daily.tier.summary}</b></p>
        </div>
      `);
    }
    // P4-52: ringkasan target berikutnya saat pemain kembali bermain.
    const returnTargetsBlock = renderReturnTargetBlock(this.state);

    this.openModal(
      '👋 Selamat datang kembali, Juragan!',
      `
        ${blocks.join('')}
        ${returnTargetsBlock}
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:6px;">
          <button class="btn-success" id="btn-claim-retention-welcome">✨ Klaim Semua Hadiah</button>
        </div>
      `
    );

    document.getElementById('btn-claim-retention-welcome')?.addEventListener('click', () => {
      const claimNow = Date.now();
      const parts: string[] = [];
      if (offline.eligible) {
        const res = claimOfflineIncome(this.state, claimNow);
        if (res.eligible) {
          this.logBankTx(`Pendapatan Offline (${res.cappedHours} jam)`, res.amount, 'usaha');
          parts.push(`Offline +${formatRupiah(res.amount)}`);
        }
      } else {
        touchLastSeenTimestamp(this.state, claimNow);
      }
      if (daily.canClaim) {
        const res = claimDailyLoginReward(this.state, claimNow);
        if (res.claimed) {
          if (res.tier.money > 0) {
            this.logBankTx(`Absen Harian (Hari ${res.streak}/7)`, res.tier.money, 'lainnya');
          }
          parts.push(`Absen Hari ${res.streak}/7 (${res.tier.summary})`);
        }
      }
      sfx.playCash();
      this.world.playPlayerGesture('celebrate', 0.9);
      this.world.spawnPlayerFeedback('sparkle');
      if (parts.length > 0) this.toast(`Diklaim: ${parts.join(' · ')}`);
      this.closeModal();
      this.syncAndSave();
      window.setTimeout(() => this.startHudOnboardingTour(), 300);
    });
    return true;
  }

  /** Wiring tombol HUD atas ada di `./ui/hudTopBindings.ts`. */
  private bindHudButtons(): void {
    bindHudTopButtons(this.hudTopBindingsHost());
  }

  /** Host binding layar judul (mulai, kesulitan, Mode Tes, pengaturan, muat slot). */
  private titleScreenBindingsHost(): TitleScreenBindingsHost {
    const self = this;
    return {
      get state() {
        return self.state;
      },
      setState: (next) => {
        this.state = next;
      },
      setPlayerAndKosName: (appearance, kosName) => {
        this.state.player = appearance;
        this.state.kosName = kosName;
      },
      get hasExistingSave() {
        return self.hasExistingSave;
      },
      setHasExistingSave: (value) => {
        this.hasExistingSave = value;
      },
      get elStartOverlay() {
        return self.elStartOverlay;
      },
      lockLandscapeNow: () => this.lockLandscapeNow(),
      prepareWorld: () => this.firstKosLoad.prepare(report => this.finishWorldBoot(report)),
      enterGame: () => {
        this.world.setGameStarted(true);
        this.world.syncState(this.state);
        void this.firstKosLoad.finish(
          () => {
            this.world.syncDayNightLighting(this.state.timeOfDay, this.state.weather ?? 'sunny');
            this.rebuildEnvironmentMap();
          },
          () => this.renderer.compileAsync(this.scene(), this.camera),
          () => {
            this.shadersWarmed = true;
            this.controls.syncCameraImmediate(this.state);
            this.renderScene();
          },
          () => {
            this.enterGame();
            if (!this.renderFrameToken) this.animate();
          },
        );
      },
      save: () => this.save(),
      syncAndSave: () => this.syncAndSave(),
      toast: (msg, tone) => this.toast(msg, tone),
      openModal: (title, bodyHtml) => this.openModal(title, bodyHtml),
      closeModal: () => this.closeModal(),
      openSettingsModal: () => this.openSettingsModal(),
      updateHUD: () => this.updateHUD(),
      ensureRoomsAligned: () => this.ensureRoomsAligned(),
      unlockAllForTesting: () => this.unlockAllForTesting(),
      worldSetKosName: (kosName) => this.world.setKosName(kosName),
      worldSetPlayerAppearance: (appearance) => this.world.setPlayerAppearance(appearance),
      worldResetTransientActors: () => this.world.resetTransientActors(),
      worldSyncState: (state) => this.world.syncState(state),
      setSleepingWalk: (value) => {
        this.isSleepingWalk = value;
      },
      setPakRtIntroLocked: (value) => {
        this.pakRtIntroLocked = value;
      },
      resetNotifications: () => this.resetNotificationHistory(),
      openCharacterCreator: (appearance, isEdit, onConfirm, kosName, onCancel) =>
        this.creator.open(appearance, isEdit, onConfirm, kosName, onCancel),
    };
  }

  /** Wiring tombol layar judul ada di `./ui/titleScreenBindings.ts`. */
  private bindTitleScreenButtons(): void {
    bindTitleScreenButtons(this.titleScreenBindingsHost());
  }

  /** Wiring tombol HUD utama & menu Pause ada di `./ui/hudButtonBindings.ts`. */
  private bindHudAndPauseUi(): void {
    const host: HudBindingsHost = {
      get started() {
        return self.started;
      },
      get modalOpen() {
        return self.modalOpen;
      },
      get pakRtIntroLocked() {
        return self.pakRtIntroLocked;
      },
      get cameraPanelOpen() {
        return self.cameraPanelOpen;
      },
      get isTestMode() {
        return Boolean(self.state.testMode);
      },
      get hasMewahLaundry() {
        return Boolean(self.state.upgrades.laundry_mewah);
      },
      get elTouchSprint() {
        return (self.elTouchSprint as HTMLButtonElement | null) ?? null;
      },
      get elPauseOverlay() {
        return self.elPauseOverlay;
      },
      get elModalBack() {
        return self.elModalBack;
      },
      get elModalBackdrop() {
        return self.elModalBackdrop;
      },
      toast: (msg, variant) => this.toast(msg, variant),
      openPhone: () => this.openPhone(),
      openRooms: () => this.openPhone('rooms'),
      setCameraPanelOpen: (open) => this.setCameraPanelOpen(open),
      toggleCameraMode: () => this.controls.toggleCameraMode(),
      togglePhotoMode: () => this.togglePhotoMode(),
      openBagModal: () => {
        if (isLeftLotFishingCastInProgress()) {
          this.toast('Selesaikan tarikan pancing dulu sebelum membuka Tas!', 'warn');
          return;
        }
        closeLeftLotFishingOverlay();
        openLeftLotBagModal(this.leftLotBagHost());
      },
      openFastTravelMap: () => {
        if (isLeftLotFishingCastInProgress()) {
          this.toast('Selesaikan tarikan pancing dulu sebelum membuka Peta!', 'warn');
          return;
        }
        closeLeftLotFishingOverlay();
        this.openPhone('peta');
      },
      exitPhotoMode: () => this.exitPhotoMode(),
      openPauseMenu: () => this.openPauseMenu(),
      closePauseMenu: () => this.closePauseMenu(),
      toggleSprintLock: () => this.tryToggleSprintLock(),
      setSprintLockedVisual: (locked) => {
        this.lastSprintLockedVisual = locked;
      },
      updateLaundryServeBar: () => this.updateLaundryServeBar(),
      setLaundryCamView: (view, facingYaw) => {
        this.controls.laundryCamView = view;
        if (facingYaw !== undefined) this.controls.charFacingYaw = facingYaw;
      },
      movePlayerTo: (x, z, facingYaw) => {
        this.controls.playerPos.set(x, 0, z);
        this.controls.charFacingYaw = facingYaw;
      },
      clearWalkTarget: () => this.controls.clearWalkTarget(),
      handleLaundryCustomerInteract: (index, fromDialogue) =>
        this.handleLaundryCustomerInteract(index, fromDialogue),
      handleLaundryMachineInteract: (index, fromDialogue) =>
        this.handleLaundryMachineInteract(index, fromDialogue),
      save: () => this.save(),
      closeModal: () => this.closeModal(),
      openSettingsModal: (tab) => this.openSettingsModal(tab),
      openHelpModal: () => this.openHelpModal(),
      returnToMainMenu: () => this.returnToMainMenu(),
      setModalBackToPause: (value) => {
        this.modalBackToPause = value;
      },
    };
    const self = this;
    bindMainHudButtons(host);
    bindPauseMenuButtons(host);
  }

  /** Host binding input dunia (klik 3D, tombol sentuh, keyboard). */
  private worldInputBindingsHost(): WorldInputBindingsHost {
    const self = this;
    return {
      get started() {
        return self.started;
      },
      get modalOpen() {
        return self.modalOpen;
      },
      get dialogueVisible() {
        return self.dialogue.visible;
      },
      get pakRtIntroLocked() {
        return self.pakRtIntroLocked;
      },
      get hudTourActive() {
        return document.getElementById('hud-tour-backdrop') !== null;
      },
      get photoModeActive() {
        return self.photoModeActive;
      },
      get currentTarget() {
        return self.currentTarget;
      },
      get elTouchInteract() {
        return self.elTouchInteract;
      },
      get btnPlaceCarriedPlant() {
        return self.btnPlaceCarriedPlant;
      },
      get btnCancelCarriedPlant() {
        return self.btnCancelCarriedPlant;
      },
      get elPauseOverlay() {
        return self.elPauseOverlay;
      },
      get canvasEl() {
        return self.renderer.domElement;
      },
      get camera() {
        return self.camera;
      },
      get raycaster() {
        return self.raycaster;
      },
      get rayNdc() {
        return self._rayNdc;
      },
      get rayWorldPos() {
        return self._rayWorldPos;
      },
      get interactables() {
        if (self.activeZone === 'left_lot' && self.leftLotZone) {
          return self.leftLotZone.interactables;
        }
        if (self.activeZone === 'market' && self.marketZone) {
          return self.marketZone.interactables;
        }
        return self.world.interactables;
      },
      get isCameraModeIsometric() {
        return self.controls.cameraMode === 'isometric';
      },
      get wasDragging() {
        return self.controls.wasDragging;
      },
      get playerPos() {
        return self.controls.playerPos;
      },
      get uiAbortSignal() {
        return self.uiAbort.signal;
      },
      get phoneVisible() {
        return self.phone.visible;
      },
      toggleCameraMode: () => this.controls.toggleCameraMode(),
      performInteraction: (info) => this.performInteraction(info),
      isInteractableSkipped: (info) => this.isInteractableSkipped(info),
      pickTouchInteractableAt: (clientX, clientY) => this.pickTouchInteractableAt(clientX, clientY),
      exitPhotoMode: () => this.exitPhotoMode(),
      closePauseMenu: () => this.closePauseMenu(),
      closeModal: () => this.closeModal(),
      openPauseMenu: () => this.openPauseMenu(),
      openShopModal: () => this.openShopModal(),
      closePhone: () => this.phone.close(),
      openPhone: () => this.openPhone(),
      openRoomsModal: () => this.openRoomsModal(),
      toast: (msg) => this.toast(msg),
      placeCarriedPlant: () => this.placeCarriedPlant(),
      cancelCarryingPlant: () => this.cancelCarryingPlant(),
    };
  }

  /** Wiring klik dunia, tombol sentuh, & pintasan keyboard ada di `./ui/worldInputBindings.ts`. */
  private bindWorldClick(): void {
    bindWorldClick(this.worldInputBindingsHost());
  }

  private bindTouchButtons(): void {
    bindTouchButtons(this.worldInputBindingsHost());
  }

  private bindKeyboardShortcuts(): void {
    bindKeyboardShortcuts(this.worldInputBindingsHost());
  }

  logBankTx(
    title: string,
    amount: number,
    category: 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya'
  ) {
    recordRunTransaction(this.state, amount);
    if (!this.state.bankHistory) this.state.bankHistory = [];
    this.state.bankHistory.push({
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      day: this.state.day,
      title,
      amount,
      category,
    });
    if (amount < 0) {
      this.state.totalSpent = (this.state.totalSpent || 0) + Math.abs(amount);
    }
    if (this.started && amount !== 0) {
      const feedback = classifyTransactionFeedback(title, amount, category);
      if (feedback) {
        this.spawnFloatingFeedback(feedback.text, feedback.flow === 'expense' ? 'expense' : 'cash');
      }
    }
    if (this.state.bankHistory.length > 60) {
      this.state.bankHistory = this.state.bankHistory.slice(-60);
    }
  }

  private pushWaComplaint(roomIndex: number, complaint: TenantComplaint) {
    const room = this.state.rooms[roomIndex];
    if (!room?.tenant) return;
    if (!this.state.whatsappMessages) this.state.whatsappMessages = [];
    if (this.state.whatsappMessages.some((m) => m.complaintId === complaint.id)) return;
    const h = Math.floor(this.state.timeOfDay) % 24;
    const m = Math.floor((this.state.timeOfDay % 1) * 60);
    sfx.playWhatsapp();
    this.state.whatsappMessages.push({
      id: `wa_${complaint.id}`,
      roomIndex,
      roomId: room.id,
      senderName: room.tenant.name,
      senderRole: room.tenant.archetypeLabel,
      avatarUrl: this.portraitImageForTenant(room.tenant),
      day: this.state.day,
      timeLabel: `${String(h).padStart(2, '0')}.${String(m).padStart(2, '0')}`,
      text: complaint.message,
      read: false,
      complaintId: complaint.id,
    });
    // Notifikasi badge merah HP Juragan: keluhan penghuni.
    pushPhoneBadge(this.state, 'complaint');
    this.updateHUD();
  }

  private openPhone(tab: 'home' | 'wa' | 'calendar' | 'tugas' | 'peta' | 'rooms' | 'billing' | 'bank' | 'shop' | 'renovasi' | 'staf' | 'rival' = 'home') {
    if (this.photoModeActive) this.exitPhotoMode(false);
    this.setCameraPanelOpen(false);
    // HP dibuka: notifikasi dianggap sudah dilihat, badge merah hilang.
    const badgeCleared = clearPhoneBadge(this.state);
    if (badgeCleared) {
      this.updateHUD();
      this.save();
    }
    this.dialogue.close(true);
    this.elModalBackdrop.classList.add('hidden');
    this.modalOpen = true;
    this.controls.setEnabled(false);
    this.controls.releasePointerLock();
    this.phone.setPlayerPosition(this.controls.playerPos, this.activeZone, this.ownerRoomActive);
    this.phone.open(this.state, tab);
    this.world.setPlayerWalking(false);
    this.world.setPlayerHoldingPhone(true, true);
    if (this.isMobileDevice) {
      // Render 1 frame pose pegang HP sebelum 3D dipause di HP (tetap 0% panas GPU saat baca HP).
      this.world.update(
        0.016,
        this.elapsed,
        this.state,
        this.controls.playerPos,
        this.camera.position,
        this.controls.cameraMode === 'isometric'
      );
      this.renderer.render(this.scene(), this.camera);
    }
  }

  private resolvePaidComplaint(roomIndex: number) {
    const room = this.state.rooms[roomIndex];
    const t = room?.tenant;
    const c = t?.complaint;
    if (!t || !c || c.resolved || !c.repairCost) return;
    if (this.state.money < c.repairCost) {
      sfx.playAlert();
      this.toast('Saldo tidak cukup untuk biaya perbaikan!');
      return;
    }
    this.state.money -= c.repairCost;
    this.logBankTx(`Perbaikan Kamar ${room.id} (${c.kind.replace('_', ' ')})`, -c.repairCost, 'perbaikan');
    c.resolved = true;
    ensureStoryProgress(this.state).complaintsResolvedCount += 1;
    // P4-30: keluhan yang benar-benar dibereskan menaikkan loyalitas jangka panjang.
    recordTenantDecision(this.state, room.id, t, 'selesaikan_keluhan');
    const wa = (this.state.whatsappMessages || []).find((m) => m.complaintId === c.id);
    // Balasan pilihan Juragan di WhatsApp tidak boleh ditimpa saat keluhan diselesaikan.
    if (wa && !wa.replyText) wa.replyText = 'Oke siap, tukang langsung saya kirim buat perbaiki sekarang ya!';
    const latestRoomWa = (this.state.whatsappMessages || []).find((m) => m.roomIndex === roomIndex);
    if (latestRoomWa && !latestRoomWa.replyText) {
      latestRoomWa.replyText = 'Oke siap, tukang langsung saya kirim buat perbaiki sekarang ya!';
    }
    this.clampRating(0.15);
    sfx.playCash();
    this.toast(`Biaya perbaikan −${formatRupiah(c.repairCost)}. ${t.name} lega & Rating +0.15!`);
    this.syncAndSave();
    this.phone.refresh(this.state);
  }

  private claimWishReward(roomIndex: number) {
    const room = this.state.rooms[roomIndex];
    const t = room?.tenant;
    const c = t?.complaint;
    if (!t || !c || c.resolved) return;
    c.resolved = true;
    ensureStoryProgress(this.state).complaintsResolvedCount += 1;
    // P4-30: permintaan yang dipenuhi juga menaikkan loyalitas penghuni.
    recordTenantDecision(this.state, room.id, t, 'selesaikan_keluhan');
    // Tarif baru selalu diselaraskan ke siklus kontrak penyewa (mingguan 5 / standar 10 / 3 bulan 30 hari)
    // supaya perbandingan dengan agreedRent/pendingRent tidak mencampur satuan.
    const newRentStandard = computeRoomEffectiveRentForState(this.state, room);
    const newRent = scaleMonthlyRentForContract(newRentStandard, t.contractType, this.state.day);
    if (newRent > Math.max(t.agreedRent || 0, t.pendingRent || 0)) {
      t.pendingRent = newRent;
      t.pendingRentDay = this.state.day;
    }
    this.adjustTenantSatisfaction(t, 15);
    const wa = (this.state.whatsappMessages || []).find((m) => m.complaintId === c.id);
    // Pertahankan balasan yang sudah dipilih Juragan; isi otomatis hanya bila belum ada.
    if (wa && !wa.replyText) wa.replyText = 'Sudah saya pasang/ganti sesuai permintaan ya, semoga makin betah!';
    const latestRoomWa = (this.state.whatsappMessages || []).find((m) => m.roomIndex === roomIndex);
    if (latestRoomWa && !latestRoomWa.replyText) {
      latestRoomWa.replyText = 'Sudah saya pasang/ganti sesuai permintaan ya, semoga makin betah!';
    }
    this.clampRating(0.25);
    sfx.playCash();
    const displayRent = t.pendingRent || t.agreedRent || newRent;
    this.toast(
      `${t.name} super senang! Kepuasan +15%, Rating +0,25★, & sewa Kamar ${room.id} jadi ${formatRupiah(displayRent)}/${getContractPeriodText(t.contractType)} mulai tagihan depan!`
    );
    this.syncAndSave();
    this.phone.refresh(this.state);
  }

  private handleBuDewiWaAction(roomIdx: number, action: 'accept' | 'decline' | 'cancel'): void {
    if (action === 'accept') {
      const res = acceptWaBuDewiRequest(this.state, roomIdx);
      if (!res) return;
      this.logBankTx(`Uang Titipan Makan Bu Dewi (${res.tenantName})`, res.cost, 'usaha');
      this.pushWaSimple(
        roomIdx,
        `Makasih Juragan! Uang ${formatRupiah(res.cost)} sudah saya transfer ya buat ${res.itemLabel}. Nanti pas diantar saya kasih tip ${formatRupiah(res.tip)}!`
      );
      sfx.playCash();
      this.toast(`${res.tenantName} transfer ${formatRupiah(res.cost)} untuk titip ${res.itemLabel} — beli di Warung Bu Dewi sebelum 21:30!`);
      this.syncAndSave();
      this.phone.refresh(this.state);
      return;
    }
    if (action === 'decline') {
      const res = declineWaBuDewiRequest(this.state, roomIdx);
      if (!res) return;
      this.pushWaSimple(roomIdx, `Siap Juragan, nggak apa-apa kalau lagi sibuk! Saya cari makan sendiri aja ya.`);
      sfx.playClick();
      this.toast(`Titipan ${res.itemLabel} dari ${res.tenantName} ditolak sopan (tanpa penalti rating).`);
      this.syncAndSave();
      this.phone.refresh(this.state);
      return;
    }
    const wasViaWa = this.state.buDewiOrder?.viaWa === true;
    const res = cancelAcceptedBuDewiOrder(this.state, roomIdx);
    if (!res.ok) {
      this.toast(
        res.reason === 'insufficient_funds'
          ? `Saldo kurang untuk mengembalikan uang titipan ${formatRupiah(res.needed ?? 0)}.`
          : 'Titipan sudah tidak bisa dibatalkan.',
        'warn'
      );
      return;
    }
    if (res.refunded > 0) {
      this.logBankTx(`Kembalikan Uang Titipan Bu Dewi (${res.tenantName})`, -res.refunded, 'usaha');
    }
    if (wasViaWa) {
      this.pushWaSimple(
        roomIdx,
        `Siap Juragan, nggak apa-apa kalau lagi sibuk. Uang titipan ${res.itemLabel} sudah saya terima balik ya!`
      );
    }
    sfx.playClick();
    this.toast(`Titipan ${res.itemLabel} dibatalkan & uang ${formatRupiah(res.refunded)} dikembalikan ke ${res.tenantName}.`);
    this.syncAndSave();
    this.phone.refresh(this.state);
  }

  private notifyDoorPackageWa() {
    const self = this;
    notifyDoorPackageWaAction({
      state: this.state,
      phone: this.phone,
      get waMsgSeq() { return self.waMsgSeq; },
      set waMsgSeq(v) { self.waMsgSeq = v; },
      adjustTenantSatisfaction: (tenant, delta) => this.adjustTenantSatisfaction(tenant, delta),
      clampRating: (delta, source) => this.clampRating(delta, source),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      portraitImageForTenant: (tenant) => this.portraitImageForTenant(tenant),
      recordDailyActivity: () => this.recordDailyActivity(),
      recordWeeklyProgress: (kind, delta) => this.recordWeeklyProgress(kind, delta),
      scaleRewardByLevel: (base) => this.scaleRewardByLevel(base),
      syncAndSave: () => this.syncAndSave(),
      toast: (msg, tone) => this.toast(msg, tone),
      isTenantInsideRoom: (roomIdx) => this.world.isTenantRigInsideRoom(roomIdx),
      isTenantSleeping: (roomIdx) => this.world.isTenantRigSleeping(roomIdx),
    });
  }

  private sendRentReminderWa(roomIndex: number) {
    const self = this;
    sendRentReminderWaAction(
      {
        get state() { return self.state; },
        get phone() { return self.phone; },
        get world() { return self.world; },
        get waMsgSeq() { return self.waMsgSeq; },
        set waMsgSeq(v) { self.waMsgSeq = v; },
        logBankTx: (title, amount, category) => self.logBankTx(title, amount, category),
        portraitImageForTenant: (tenant) => self.portraitImageForTenant(tenant),
        recordWeeklyProgress: (kind, delta) => self.recordWeeklyProgress(kind, delta),
        save: () => self.save(),
        syncAndSave: () => self.syncAndSave(),
        toast: (msg, tone) => self.toast(msg, tone),
      },
      roomIndex
    );
  }

  private portraitImageForTenant(t: {
    name: string;
    gender?: 'male' | 'female';
    archetypeLabel?: string;
    shirtColor?: number;
    skinColor?: number;
  }): string {
    return makeUniqueNpcAvatar(t.name, t.archetypeLabel || '', t.shirtColor, t.skinColor, t.gender);
  }

  private portraitForTenant(
    t: { id?: string; name: string; gender?: 'male' | 'female'; shirtColor: number; archetype?: string; hasHijab?: boolean },
    roomIdxOverride?: number
  ): QuaterniusCharOptions {
    const female = isFemaleTenantName(t.name, t.hasHijab, t.gender);
    const gender: 'male' | 'female' = female ? 'female' : 'male';
    const roomIdx =
      roomIdxOverride !== undefined && roomIdxOverride >= 0
        ? roomIdxOverride
        : t.id
          ? this.state.rooms.findIndex((r) => r.tenant && r.tenant.id === t.id)
          : this.state.rooms.findIndex((r) => r.tenant && r.tenant.name === t.name);
    const isProspective = Boolean(t.id && this.state.prospectiveTenant?.id === t.id);
    const glb =
      (roomIdx >= 0 ? this.world.getTenantGlbForRoom(roomIdx) : null) ??
      (isProspective ? this.world.getProspectiveGlb() : null) ??
      (roomIdx >= 0
        ? pickUniqueTenantGlbForRoom(this.state.rooms, roomIdx)
        : pickDynamicTenantGlb(t.name, female, t.archetype));
    return {
      gender,
      outfitStyle: gender === 'female' ? 'polo' : 'shirt',
      bodyBuild: 45,
      heightRatio: 50,
      accessory: 'none',
      skinColor: 0xe6b89c,
      hairColor: 0x1c1917,
      shirtColor: t.shirtColor,
      pantsColor: 0x334155,
      customGlbUrl: glb.url,
      customGlbHeight: glb.height,
    };
  }

  private portraitForStreetNpc(name: string): QuaterniusCharOptions {
    const m = resolveStreetNpcPortraitProfile(name);
    return {
      gender: m.gender,
      outfitStyle: m.gender === 'female' ? 'polo' : 'shirt',
      bodyBuild: 44,
      heightRatio: 50,
      accessory: 'none',
      skinColor: 0xe6b89c,
      hairColor: 0x1c1917,
      shirtColor: m.shirt,
      pantsColor: 0x334155,
      customGlbUrl: m.glb,
      customGlbHeight: m.glbHeight,
    };
  }

  private startCarryingPlant(kind: 'bonsai' | 'maple') {
    this.carriedPlantKind = kind;
    this.world.setPlayerCarriedPlant(kind);
    const left = this.state.plantStock?.[kind] ?? 0;
    const label = kind === 'maple' ? 'Japanese Maple' : 'Pohon Bonsai';
    this.elCarryPlantLabel.textContent = `🪴 Bawa ${label} (Stok: ${left})`;
    this.elCarryPlantBar.classList.remove('hidden');
  }

  private cancelCarryingPlant() {
    this.carriedPlantKind = null;
    this.world.setPlayerCarriedPlant(null);
    this.elCarryPlantBar.classList.add('hidden');
    sfx.playClick();
  }

  private placeCarriedPlant() {
    const kind = this.carriedPlantKind;
    if (!kind) return;
    if (this.activeZone !== 'kos') {
      sfx.playAlert();
      this.toast('Taruh tanaman hias di area halaman Lantai 1 KosKita ya!', 'warn');
      return;
    }
    if (!this.state.plantStock || (this.state.plantStock[kind] || 0) <= 0) {
      this.cancelCarryingPlant();
      this.toast('Stok tanaman habis — beli dulu di Toko Online!', 'warn');
      return;
    }
    const yaw = this.world.playerRoot.rotation.y;
    const px = this.controls.playerPos.x + Math.sin(yaw) * 1.15;
    const pz = this.controls.playerPos.z + Math.cos(yaw) * 1.15;
    if (pz < -2.2 || pz > 5.6 || px < -7.4 || px > 20.8 || this.controls.playerPos.y > 0.5) {
      sfx.playAlert();
      this.toast('Taruh tanaman hias di area halaman Lantai 1 ya (di dalam pagar kos)!', 'warn');
      return;
    }
    this.state.plantStock[kind] -= 1;
    if (!this.state.customPlants) this.state.customPlants = [];
    this.state.customPlants.push({
      id: `plant_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind,
      x: Number(px.toFixed(2)),
      z: Number(pz.toFixed(2)),
    });
    sfx.playRepair();
    this.world.playRenovationSpot(px, 0.45, pz, kind === 'maple' ? 0xf97316 : 0x22c55e, 0.9);
    this.world.spawnPlayerFeedback('sparkle');
    const name = kind === 'maple' ? 'Japanese Maple' : 'Pohon Bonsai';
    this.toast(`${name} berhasil ditaruh di posisimu!`);
    if ((this.state.plantStock[kind] || 0) > 0) {
      this.startCarryingPlant(kind);
    } else {
      this.carriedPlantKind = null;
      this.world.setPlayerCarriedPlant(null);
      this.elCarryPlantBar.classList.add('hidden');
    }
    this.syncAndSave();
  }

  private openRpgDialogue(cfg: Parameters<NpcDialogueUI['open']>[0]) {
    const self = this;
    launchRpgDialogue(
      {
        state: this.state,
        get started() { return self.started; },
        elModalBackdrop: this.elModalBackdrop,
        dialogue: this.dialogue,
        get modalOpen() { return self.modalOpen; },
        set modalOpen(v) { self.modalOpen = v; },
        setControlsEnabled: (enabled) => this.controls.setEnabled(enabled),
        releasePointerLock: () => this.controls.releasePointerLock(),
        setTalkingStreetNpc: (id) => this.world.setTalkingStreetNpc(id),
        setTalkingTenantRoom: (idx) => this.world.setTalkingTenantRoom(idx),
      },
      cfg
    );
  }

  private openQuickRepairMinigame(
    title: string,
    desc: string,
    onDone: (perfect?: boolean) => void
  ) {
    const self = this;
    launchQuickRepairMinigame(
      {
        get staffHired() { return Boolean(self.state.staffHired); },
        get modalOpen() { return self.modalOpen; },
        openModal: (t, h) => this.openModal(t, h),
        closeModal: () => this.closeModal(),
        recordWeeklyProgress: (k, d) => this.recordWeeklyProgress(k, d),
        clampRating: (d) => this.clampRating(d),
      },
      title,
      desc,
      onDone
    );
  }

  private openWateringMinigame(
    title: string,
    desc: string,
    onDone: (perfect?: boolean) => void
  ) {
    const self = this;
    launchWateringMinigame(
      {
        get staffHired() { return Boolean(self.state.staffHired); },
        get modalOpen() { return self.modalOpen; },
        openModal: (t, h) => this.openModal(t, h),
        closeModal: () => this.closeModal(),
        recordWeeklyProgress: (k, d) => this.recordWeeklyProgress(k, d),
        clampRating: (d) => this.clampRating(d),
      },
      title,
      desc,
      onDone
    );
  }

  private openBrewCoffeeMinigame(title: string, desc: string, onDone: () => void) {
    const self = this;
    launchBrewCoffeeMinigame(
      {
        get modalOpen() { return self.modalOpen; },
        openModal: (t, h) => this.openModal(t, h),
        closeModal: () => this.closeModal(),
        recordWeeklyProgress: (k, d) => this.recordWeeklyProgress(k, d),
      },
      title,
      desc,
      onDone
    );
  }

  private openSweepCleanMinigame(
    title: string,
    desc: string,
    onDone: (sweptManually: boolean) => void
  ) {
    const self = this;
    launchSweepCleanMinigame(
      {
        get modalOpen() { return self.modalOpen; },
        openModal: (t, h) => this.openModal(t, h),
        closeModal: () => this.closeModal(),
        recordWeeklyProgress: (k, d) => this.recordWeeklyProgress(k, d),
        clampRating: (d, src) => this.clampRating(d, src),
      },
      title,
      desc,
      onDone
    );
  }

  private enterPhotoMode() {
    if (this.photoModeActive || !this.started || this.modalOpen || this.phone.visible || this.dialogue.visible) return;
    this.photoModeActive = true;
    this.setCameraPanelOpen(false);
    this.controls.releasePointerLock();
    this.controls.enterPhotoMode();
    this.world.setPlayerWalking(false);
    document.body.classList.add('photo-mode');
    if (this.elPhotoModeHint) {
      this.elPhotoModeHint.textContent = this.isMobileDevice
        ? 'Seret: putar · Cubit: zoom · Seret kiri: geser'
        : 'Seret: putar · Gulir: zoom · WASD: geser';
    }
    this.elPhotoModeBar?.classList.remove('hidden');
  }

  /** Keluar Mode Foto: waktu & permainan lanjut, kamera kembali halus ke Juragan. */
  private exitPhotoMode(announce = true) {
    if (!this.photoModeActive) return;
    this.photoModeActive = false;
    this.controls.exitPhotoMode();
    document.body.classList.remove('photo-mode');
    this.elPhotoModeBar?.classList.add('hidden');
    this.controls.setEnabled(this.started && !this.modalOpen);
    this.timer.update();
    this.lastRenderTime = 0;
    this.lastPlayerInputAt = performance.now();
    this.updateHUD();
    if (announce) this.toast('Keluar Mode Foto — waktu berjalan lagi.');
  }

  private togglePhotoMode() {
    if (this.photoModeActive) this.exitPhotoMode();
    else this.enterPhotoMode();
  }

  openModal(title: string, html: string) {
    cancelOwnerRoomDeskRead();
    if (this.photoModeActive) this.exitPhotoMode(false);
    this.setCameraPanelOpen(false);
    this.dialogue.close(true);
    if (this.phone.visible) this.phone.close();
    if (!this.modalOpen && document.activeElement instanceof HTMLElement) {
      this.lastFocusedBeforeModal = document.activeElement;
    }
    this.modalOpen = true;
    this.controls?.setEnabled(false);
    this.controls?.releasePointerLock();
    this.elModalTitle.textContent = title;
    this.elModalBody.innerHTML = html;
    this.elModalBack?.classList.toggle('hidden', !this.modalBackToPause);
    this.elModalBackdrop.classList.remove('hidden');
    this.elModalBody.scrollTop = 0;
    if (this.elModalBody.parentElement) this.elModalBody.parentElement.scrollTop = 0;
    const closeBtn = document.getElementById('modal-close');
    if (closeBtn instanceof HTMLElement) closeBtn.focus({ preventScroll: true });
  }

  closeModal() {
    if (this.decorEditor) {
      this.decorEditor.cancel();
      return;
    }
    this.dialogue.close(true);
    this.modalOpen = false;
    // Selesai membaca Buku Catatan di Rumah Juragan: bangkit dari kursi meja.
    if (this.controls?.isSitting && this.world.ownerInterior.layout.isSeated(this.controls.playerPos.x, this.controls.playerPos.z)) {
      const spot = this.world.ownerInterior.layout.stand;
      this.controls?.standUpAt(spot.x, spot.y, spot.z, spot.facingYaw);
      this.world?.setPlayerSitting(false);
    }
    this.retentionWelcomePending = false;
    this.modalBackToPause = false;
    this.elModalBack?.classList.add('hidden');
    this.laundryPanelOpen = false;
    this.world?.setTalkingStreetNpc(null);
    this.world?.setTalkingTenantRoom(null);
    this.elModalBackdrop.classList.add('hidden');
    if (this.lastFocusedBeforeModal && document.contains(this.lastFocusedBeforeModal)) {
      this.lastFocusedBeforeModal.focus({ preventScroll: true });
    }
    this.lastFocusedBeforeModal = null;
    if (this.started) {
      this.controls.setEnabled(true);
      queueMicrotask(() => this.checkExpansionReminders());
    }
  }

  /** Buka dialog RPG mode blokir (modal & kontrol pemain dimatikan sementara). */
  private openBlockingDialogue(cfg: Parameters<NpcDialogueUI['open']>[0]) {
    if (this.photoModeActive) this.exitPhotoMode(false);
    this.modalOpen = true;
    this.controls.setEnabled(false);
    this.dialogue.open(cfg);
  }

  /** Tutup dialog RPG lalu kembalikan kontrol pemain. */
  private closeDialogueAndResume() {
    this.dialogue.close();
    this.modalOpen = false;
    this.controls.setEnabled(true);
  }

  /** Kembalikan kontrol pemain saja (dipakai saat dialog ditutup sendiri). */
  private resumeAfterDialogue() {
    this.modalOpen = false;
    this.controls.setEnabled(true);
  }

  /** Bagian kelas yang dipakai interaksi lahan & spanduk kos. */
  private lotAndBannerHost(): LotAndBannerHost {
    return {
      currentState: () => this.state,
      openBlockingDialogue: (cfg) => this.openBlockingDialogue(cfg),
      closeDialogueAndResume: () => this.closeDialogueAndResume(),
      resumeAfterDialogue: () => this.resumeAfterDialogue(),
      toast: (msg, variant) => this.toast(msg, variant),
      clampRating: (delta, source) => this.clampRating(delta, source),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      ensureRoomsAligned: () => this.ensureRoomsAligned(),
      syncAndSave: () => this.syncAndSave(),
      triggerExpansionConstruction: (kind, label) => this.triggerExpansionConstruction(kind, label),
      openPhone: (tab) => this.openPhone(tab),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      spawnPlayerFeedback: (kind) => this.world.spawnPlayerFeedback(kind),
      scheduleFirstProspectiveAfterLamp: () => this.scheduleFirstProspectiveAfterLamp(),
    };
  }

  /** Bagian kelas yang dipakai interaksi pintu kamar (pintu kamar & kamar mandi). */
  private roomDoorHost(): RoomDoorHost {
    return {
      currentState: () => this.state,
      playerPosZ: () => this.controls.playerPos.z,
      requestTenantRoomPermission: (roomIdx, what, onAllow) => this.requestTenantRoomPermission(roomIdx, what, onAllow),
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      toast: (msg, variant) => this.toast(msg, variant),
      syncAndSave: () => this.syncAndSave(),
      refreshTenantActivities: () => this.refreshTenantActivities(),
      openRpgDialogue: (cfg) => this.openRpgDialogue(cfg),
      portraitForTenant: (t, roomIdx) => this.portraitForTenant(t, roomIdx),
      portraitImageForTenant: (t) => this.portraitImageForTenant(t),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      playTenantGesture: (roomIdx, gesture, duration) => this.world.playTenantGesture(roomIdx, gesture, duration),
      getTenantWalkState: (roomIdx) => this.world.getTenantWalkState(roomIdx),
      isTenantInsideRoom: (roomIdx) => this.world.isTenantRigInsideRoom(roomIdx),
      isTenantSleeping: (roomIdx) => this.world.isTenantRigSleeping(roomIdx),
      recordDailyActivity: () => this.recordDailyActivity(),
      markCodDelivered: () => {
        this.ensureDailyChores().codDelivered = true;
      },
    };
  }

  /** Bagian kelas yang dipakai interaksi sampah & tugas halaman. */
  private yardTrashHost(): YardTrashHost {
    return {
      currentState: () => this.state,
      ensureDailyChores: () => this.ensureDailyChores(),
      toast: (msg, variant) => this.toast(msg, variant),
      clampRating: (delta, source) => this.clampRating(delta, source),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      syncAndSave: () => this.syncAndSave(),
      scaleRewardByLevel: (baseRp) => this.scaleRewardByLevel(baseRp),
      recordDailyActivity: () => this.recordDailyActivity(),
      adjustTenantSatisfaction: (t, delta) => this.adjustTenantSatisfaction(t, delta),
      openQuickRepairMinigame: (title, desc, onDone) => this.openQuickRepairMinigame(title, desc, onDone),
      openWateringMinigame: (title, desc, onDone) => this.openWateringMinigame(title, desc, onDone),
      openSweepCleanMinigame: (title, desc, onDone) => this.openSweepCleanMinigame(title, desc, onDone),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      setPlayerHandProp: (kind, duration) => this.world.setPlayerHandProp(kind, duration),
      spawnPlayerFeedback: (kind) => this.world.spawnPlayerFeedback(kind),
    };
  }

  /** Bagian kelas yang dipakai interaksi Kios Teras (galon & token). */
  private kioskHost(): KioskHost {
    return {
      currentState: () => this.state,
      ensureDailyChores: () => this.ensureDailyChores(),
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      toast: (msg, variant) => this.toast(msg, variant),
      clampRating: (delta, source) => this.clampRating(delta, source),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      syncAndSave: () => this.syncAndSave(),
      spendEnergy: (amount) => this.spendEnergy(amount),
      recordDailyActivity: () => this.recordDailyActivity(),
      adjustTenantSatisfaction: (t, delta) => this.adjustTenantSatisfaction(t, delta),
      openQuickRepairMinigame: (title, desc, onDone) => this.openQuickRepairMinigame(title, desc, onDone),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      spawnPlayerFeedback: (kind) => this.world.spawnPlayerFeedback(kind),
    };
  }

  /** Bagian kelas yang dipakai papan pengumuman di dinding teras. */
  private noticeBoardHost(): TerraceNoticeHost {
    return {
      currentState: () => this.state,
      openPhone: (tab) => this.openPhone(tab),
    };
  }

  private ownerHouseHost(): OwnerHouseModalHost {
    return {
      currentState: () => this.state,
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      toast: (msg, variant) => this.toast(msg, variant),
      onFurnitureTrade: (label, amount) => {
        this.logBankTx(`${amount < 0 ? 'Beli' : 'Jual'} Furnitur: ${label}`, amount, amount < 0 ? 'belanja' : 'lainnya');
        this.syncAndSave();
        this.currentTarget = null;
        this.renderer.shadowMap.needsUpdate = true;
        this.aaResetPending = true;
      },
      onPurchased: (label, amount) => {
        this.logBankTx(`Renovasi Rumah: ${label}`, -amount, 'belanja');
        this.currentTarget = null;
        this.syncAndSave();
        this.controls.customWalkBounds = getOwnerRoomWalkBounds(this.state.ownerHouse?.house);
        this.renderer.shadowMap.needsUpdate = true;
        this.aaResetPending = true;
      },
  };
  }

  /** Bagian kelas yang dipakai buku catatan di meja Rumah Juragan. */
  private ownerRoomDeskHost(): OwnerRoomDeskHost {
    return {
      currentState: () => this.state,
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      openHomeUpgrades: () => openOwnerHouseModal(this.ownerHouseHost()),
      sitOnDeskChair: () => {
        const seat = this.world.ownerInterior.layout.seat;
        this.controls.sitDownAt(seat.x, seat.y, seat.z, seat.facingYaw);
      },
      isSittingOnDeskChair: () =>
        this.controls.isSitting && this.world.ownerInterior.layout.isSeated(this.controls.playerPos.x, this.controls.playerPos.z),
      schedule: (callback, delayMs) => {
        const timer = window.setTimeout(callback, delayMs);
        return () => window.clearTimeout(timer);
      },
    };
  }

  /** Bagian kelas yang dipakai saklar lampu Rumah Juragan. */
  private ownerRoomSwitchHost(): OwnerRoomSwitchHost {
    return {
      toggleOwnerRoomLamp: () => this.world.toggleOwnerRoomLamp(),
      toast: (msg, variant) => this.toast(msg, variant),
    };
  }

  /** Bagian kelas yang dipakai interaksi WiFi, saklar lampu, & furnitur kamar. */
  private roomFacilitiesHost(): RoomFacilitiesHost {
    return {
      currentState: () => this.state,
      toast: (msg, variant) => this.toast(msg, variant),
      clampRating: (delta, source) => this.clampRating(delta, source),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      syncAndSave: () => this.syncAndSave(),
      closeModal: () => this.closeModal(),
      requestTenantRoomPermission: (roomIdx, what, onAllow) => this.requestTenantRoomPermission(roomIdx, what, onAllow),
      openRpgDialogue: (cfg) => this.openRpgDialogue(cfg),
      openQuickRepairMinigame: (title, desc, onDone) => this.openQuickRepairMinigame(title, desc, onDone),
      scheduleFirstProspectiveAfterLamp: () => this.scheduleFirstProspectiveAfterLamp(),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      spawnPlayerFeedback: (kind) => this.world.spawnPlayerFeedback(kind),
      spawnRoomFeedback: (roomIdx, kind) => this.world.spawnRoomFeedback(roomIdx, kind),
    };
  }

  /** Bagian kelas yang dipakai interaksi calon penghuni, anak kos, tamu malam, & tidur. */
  private tenantsAndGuestsHost(): TenantsAndGuestsHost {
    return {
      currentState: () => this.state,
      faceProspectiveTowardPlayer: () => this.world.faceProspectiveTowardPlayer(this.controls.playerPos),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      playProspectGesture: (gesture, duration) => this.world.playProspectGesture(gesture, duration),
      playTenantGesture: (roomIdx, gesture, duration) => this.world.playTenantGesture(roomIdx, gesture, duration),
      playNightGuestGesture: (gesture, duration) => this.world.playNightGuestGesture(gesture, duration),
      spawnPlayerFeedback: (kind) => this.world.spawnPlayerFeedback(kind),
      setTalkingTenantRoom: (roomIdx) => this.world.setTalkingTenantRoom(roomIdx),
      openProspectiveModal: () => this.openProspectiveModal(),
      openTenantModal: (roomIdx) => this.openTenantModal(roomIdx),
      clampRating: (delta, source) => this.clampRating(delta, source),
      toast: (msg, variant) => this.toast(msg, variant),
      syncAndSave: () => this.syncAndSave(),
      startSleepSequence: () => this.startSleepSequence(),
    };
  }

  /** Bagian kelas yang dipakai interaksi kursi taman, lift, & kurir Ojol. */
  private outdoorHost(): OutdoorHost {
    return {
      currentState: () => this.state,
      playerXZ: () => ({ x: this.controls.playerPos.x, y: this.controls.playerPos.y, z: this.controls.playerPos.z }),
      isSitting: () => this.controls.isSitting,
      standUp: () => this.controls.standUp(),
      sitAt: (x, y, z, rot) => this.controls.sitAt(x, y, z, rot),
      sitDownAt: (x, y, z, rot) => this.controls.sitDownAt(x, y, z, rot),
      teleportTo: (x, y, z, rot) => this.controls.teleportTo(x, y, z, rot),
      setPlayerSitting: (sitting) => this.world.setPlayerSitting(sitting),
      getOccupiedBenchSeats: () => this.world.getOccupiedBenchSeats(),
      findSeatedTenantNear: (x, z) => this.world.findSeatedTenantNear(x, z),
      setElevatorTargetFloor: (floor) => this.world.setElevatorTargetFloor(floor),
      isOjolReadyForPickup: () => this.world.isOjolReadyForPickup(),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      toast: (msg, variant) => this.toast(msg, variant),
      syncAndSave: () => this.syncAndSave(),
    };
  }

  /** Bagian kelas yang dipakai interaksi usaha sampingan (Laundry) & warung Bu Dewi. */
  private businessInteractionHost(): BusinessInteractionHost {
    const game = this;
    return {
      currentState: () => this.state,
      ensureLaundry: () => this.ensureLaundry(),
      isInsideLaundry: () => this.controls.isInsideLaundry(this.state),
      setLaundryDoorOpen: (open) => {
        this.ensureLaundry().doorOpen = open;
      },
      setLaundryCamView: (view) => {
        this.controls.laundryCamView = view;
      },
      setPlayerPos: (x, y, z) => {
        this.controls.playerPos.set(x, y, z);
      },
      setFacingYaw: (yaw) => {
        this.controls.charFacingYaw = yaw;
      },
      clearWalkTarget: () => this.controls.clearWalkTarget(),
      updateLaundryServeBar: () => this.updateLaundryServeBar(),
      openLaundryPanelModal: () => this.openLaundryPanelModal(),
      openSideBusinessModal: () => this.openSideBusinessModal(),
      openBuDewiWarungModal: () => this.openBuDewiWarungModal(),
      handleLaundryCustomerInteract: (slotIdx) => this.handleLaundryCustomerInteract(slotIdx),
      handleLaundryMachineInteract: (machineIdx) => this.handleLaundryMachineInteract(machineIdx),
      get modalOpen() {
        return game.modalOpen;
      },
      openModal: (title, bodyHtml) => this.openModal(title, bodyHtml),
      closeModal: () => this.closeModal(),
      spendEnergy: (amount) => this.spendEnergy(amount),
      toast: (msg, variant) => this.toast(msg, variant),
      syncAndSave: () => this.syncAndSave(),
    };
  }

  /** Bagian kelas yang dipakai interaksi tanaman, hewan peliharaan, staf, & warga. */
  private plantsPetsAndNpcsHost(): PlantsPetsAndNpcsHost {
    return {
      currentState: () => this.state,
      carriedPlantKind: () => this.carriedPlantKind,
      startCarryingPlant: (kind) => this.startCarryingPlant(kind),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      spawnPlayerFeedback: (kind) => this.world.spawnPlayerFeedback(kind),
      playStaffGesture: (gesture, duration) => this.world.playStaffGesture(gesture, duration),
      spawnFeedbackBurst: (position, kind) => this.world.spawnFeedbackBurst(position, kind),
      petCatPos: () => this.world.getPetCatPos(),
      petDogPos: () => this.world.getPetDogPos(),
      triggerPetHappy: (kind) => this.world.triggerPetHappy(kind, this.controls.playerPos),
      openRpgDialogue: (cfg) => this.openRpgDialogue(cfg),
      closeModal: () => this.closeModal(),
      toast: (msg, variant) => this.toast(msg, variant),
      syncAndSave: () => this.syncAndSave(),
      save: () => this.save(),
      clampRating: (delta, source) => this.clampRating(delta, source),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      openKangUjangStoryEpisode: (ep) => this.openKangUjangStoryEpisode(ep),
      openMbakRiniStoryEpisode: (ep) => this.openMbakRiniStoryEpisode(ep),
      openPakRtStoryEpisode: (ep) => this.openPakRtStoryEpisode(ep),
      openNpcGiftDialogue: (npcId) => this.openNpcGiftDialogue(npcId),
      openRivalSomadVisitDialogue: () => this.openRivalSomadVisitDialogue(),
      openMarketShop: (shop) => openMarketShopModalByKind(this.marketShopHost(), shop),
      setTalkingStreetNpc: (id) => this.world.setTalkingStreetNpc(id),
      hasGreetedStreetNpc: (id) => this.greetedStreetNpcIds.has(id),
      markGreetedStreetNpc: (id) => this.greetedStreetNpcIds.add(id),
      ensureDailyChores: () => this.ensureDailyChores(),
      portraitForStreetNpc: (name) => this.portraitForStreetNpc(name),
      setProspectiveSpawnTimer: (seconds) => {
        this.prospectiveSpawnTimer = Math.min(this.prospectiveSpawnTimer, seconds);
      },
      setStreetDealDay: (day) => {
        this.streetDealDay = day;
      },
      setStreetHelpDay: (day) => {
        this.streetHelpDay = day;
      },
      setStreetHelpCount: (count) => {
        this.streetHelpCount = count;
      },
    };
  }

  private rememberIntroVisit(id: IntroMemoryId) {
    if (!unlockIntroMemory(this.state, id)) return;
    this.save();
    this.toast(getIntroMemory(id).text);
  }

  private performInteraction(target: InteractableInfo) {
    if (target.kind === 'lake_bench' && this.activeZone !== 'left_lot') return;
    dispatchWorldInteraction(
      {
        roomDoorHost: () => this.roomDoorHost(),
        yardTrashHost: () => this.yardTrashHost(),
        lotAndBannerHost: () => this.lotAndBannerHost(),
        kioskHost: () => this.kioskHost(),
        noticeBoardHost: () => this.noticeBoardHost(),
        roomFacilitiesHost: () => this.roomFacilitiesHost(),
        tenantsAndGuestsHost: () => this.tenantsAndGuestsHost(),
        outdoorHost: () => this.outdoorHost(),
        businessInteractionHost: () => this.businessInteractionHost(),
        plantsPetsAndNpcsHost: () => this.plantsPetsAndNpcsHost(),
        ownerRoomDeskHost: () => this.ownerRoomDeskHost(),
        ownerRoomSwitchHost: () => this.ownerRoomSwitchHost(),
        enterOwnerRoom: () => this.enterOwnerRoom(),
        exitOwnerRoom: () => this.exitOwnerRoom(),
        transitionToZone: (zone) => this.transitionToZone(zone),
        openLeftLotGarden: (plotIndex) => {
          this.rememberIntroVisit('kebun');
          performGardenFieldAction(this.leftLotGardenHost(), plotIndex);
        },
        openLeftLotFishing: () => {
          this.rememberIntroVisit('danau');
          openLeftLotFishingModal(this.leftLotFishingHost());
        },
        openLeftLotShippingBin: () => openLeftLotShippingBinModal(this.leftLotShippingBinHost()),
        openLeftLotExpansion: () =>
          openLeftLotGardenModal(this.leftLotGardenHost(), GARDEN_EXPANSION_TAB),
        toast: (msg, kind) => this.toast(msg, kind),
      },
      target
    );
  }

  private laundrySpawnTimer = 2.0;
  private raycastTimer = 0;
  private roomDoorLabelTimer = 0;
  private objectiveArrowTimer = 0;
  private lastToneExposure = 1.18;
  /** Jeda antar-refresh shadow map saat ada aktor bergerak (detik). */
  private shadowActorRefreshTimer = 0;
  // Deteksi kamera diam untuk temporal AA (skalar, tanpa alokasi objek di render loop).
  private aaCamX = Number.NaN;
  private aaCamY = 0;
  private aaCamZ = 0;
  private aaCamQx = 0;
  private aaCamQy = 0;
  private aaCamQz = 0;
  private aaCamQw = 0;
  private aaCamFov = 0;
  private aaResetPending = true;
  private laundryNotifiedOpenDay = -1;
  private laundryNotifiedCloseDay = -1;
  private buDewiRemindDay = -1;
  private prospectiveSpawnTimer = 24;
  private streetHelpDay = 0;
  private streetHelpCount = 0;
  private hangoutDay = 0;
  private laundrySyncTimer = 0;
  private laundryStaffJob: {
    phase: 'idle' | 'to_cust_pickup' | 'to_machine_load' | 'to_machine_unload' | 'to_cust_deliver';
    pauseTimer: number;
    customerId: string | null;
    customerName: string;
    clothesCount: number;
    machineIdx: number;
  } = {
    phase: 'idle',
    pauseTimer: 0,
    customerId: null,
    customerName: '',
    clothesCount: 0,
    machineIdx: -1,
  };
  private laundryModalRefreshTimer = 0;
  private laundryPanelOpen = false;

  private openShopModal() {
    this.openPhone('shop');
  }

  /** Buka Toko Online langsung ke barang/cat yang diminta calon penghuni di kamar tertentu. */
  private openShopForWish(kind: 'paint' | 'furniture', id: string, roomIndex: number) {
    this.openPhone('shop');
    if (this.state.rooms.length > 0) {
      this.phone.shopRoomIdx = Math.max(0, Math.min(roomIndex, this.state.rooms.length - 1));
    }
    const isDecor = id === 'karpet' || id === 'tanaman' || id === 'poster';
    const isBath = id === 'kloset' || id === 'shower' || id === 'wastafel';
    this.phone.shopCategory = kind === 'paint' || isDecor ? 'dekor_cat' : isBath ? 'kamar_mandi' : 'furnitur';
    this.phone.refresh(this.state);
    requestAnimationFrame(() => {
      const hl = this.phone.screenEl.querySelector('.shop-requested');
      if (hl) hl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }



  private openRoomsModal(focusRoomId?: number) {
    openRoomsModal(this, focusRoomId);
  }

  private openRoomsLayoutModal(roomIdx: number) {
    openFurnitureLayoutModal(this, roomIdx);
  }

  applyFurnitureLayout(roomIndex: number, roomId: number, pos: RoomState['furniturePos']): void {
    const room = this.state.rooms[roomIndex];
    if (room?.id === roomId) this.world.setRoomFurnitureLayout(roomIndex, roomId, room.furniture, pos);
  }

  /** Kilau 3D singkat di kamar saat furnitur baru terpasang. */
  playRoomInstallFx(roomIndex: number): void {
    this.world.spawnRoomFeedback(roomIndex, 'sparkle');
  }


  private openProspectiveModal(stage: 'chat' | 'rooms' = 'chat', rentMultiplier = 1.0) {
    // Tutorial penghuni pertama: wawancara dimulai → lanjut ke langkah penempatan kamar.
    const guideStorage = defaultGuideStorage();
    if (guideStorage && getFirstTenantTutorialStage(guideStorage) === 'greet') {
      setFirstTenantTutorialStage(guideStorage, 'place');
      this.onboardingGuideDismissedStage = null;
    }
    openProspectiveModal(this.prospectiveModalHost(), stage, rentMultiplier);
  }

  /** Bagian kelas yang dipakai modal calon anak kos (obrolan di gerbang & pilih kamar). */
  private prospectiveModalHost(): ProspectiveModalHost {
    return {
      currentState: () => this.state,
      openRpgDialogue: (cfg) => this.openRpgDialogue(cfg),
      closeModal: () => this.closeModal(),
      toast: (msg, variant) => this.toast(msg, variant),
      syncAndSave: () => this.syncAndSave(),
      openProspectiveModal: (stage, rentMultiplier) => this.openProspectiveModal(stage, rentMultiplier),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      clampRating: (delta, source) => this.clampRating(delta, source),
      portraitForTenant: (t) => this.portraitForTenant(t),
      portraitImageForTenant: (t) => this.portraitImageForTenant(t),
      walkProspectiveIntoRoom: (roomIdx) => this.world.walkProspectiveIntoRoom(roomIdx),
      openShop: () => this.openShopModal(),
      openShopForWish: (kind, id, roomIdx) => this.openShopForWish(kind, id, roomIdx),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      spawnPlayerFeedback: (kind) => this.world.spawnPlayerFeedback(kind),
    };
  }

  private openTenantModal(roomIndex: number) {
    openTenantModal(this.tenantModalHost(), roomIndex);
  }

  /** Bagian kelas yang dipakai modal penghuni kos (obrolan RPG & semua aksi pilihannya). */
  private tenantModalHost(): TenantModalHost {
    return {
      currentState: () => this.state,
      openRpgDialogue: (cfg) => this.openRpgDialogue(cfg),
      closeRpgDialogue: () => this.dialogue.close(),
      closeModal: () => this.closeModal(),
      toast: (msg, variant) => this.toast(msg, variant),
      syncAndSave: () => this.syncAndSave(),
      clampRating: (delta, source) => this.clampRating(delta, source),
      adjustReputation: (delta) => this.adjustReputation(delta),
      adjustTenantSatisfaction: (t, delta) => this.adjustTenantSatisfaction(t, delta),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      scaleRewardByLevel: (baseRp) => this.scaleRewardByLevel(baseRp),
      recordDailyActivity: () => this.recordDailyActivity(),
      recordWeeklyProgress: (kind, amount) => this.recordWeeklyProgress(kind, amount),
      ensureRisk: () => this.ensureRisk(),
      ensureDailyChores: () => this.ensureDailyChores(),
      ensureDailySideStoryTopics: () => this.ensureDailySideStoryTopics(),
      hangoutDay: () => this.hangoutDay,
      setHangoutDay: (day) => {
        this.hangoutDay = day;
      },
      isBuDewiOpen: () => this.isBuDewiOpen(),
      pushWaSimple: (roomIdx, text) => this.pushWaSimple(roomIdx, text),
      openShopModal: () => this.openShopModal(),
      openQuickRepairMinigame: (title, desc, onDone) => this.openQuickRepairMinigame(title, desc, onDone),
      openBrewCoffeeMinigame: (title, desc, onDone) => this.openBrewCoffeeMinigame(title, desc, onDone),
      openFurnitureRepairModal: (roomIdx, fId) => this.openFurnitureRepairModal(roomIdx, fId),
      openDramaMediation: (room) => this.openDramaMediation(room),
      openCharacterArcStep: (roomIdx, arcId, stepIdx) => this.openCharacterArcStep(roomIdx, arcId, stepIdx),
      openTenantSideStory: (roomIdx, storyId) => this.openTenantSideStory(roomIdx, storyId),
      portraitForTenant: (t, roomIdx) => this.portraitForTenant(t, roomIdx),
      portraitImageForTenant: (t) => this.portraitImageForTenant(t),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      playTenantGesture: (roomIdx, gesture, duration) => this.world.playTenantGesture(roomIdx, gesture, duration),
      spawnRoomFeedback: (roomIdx, kind) => this.world.spawnRoomFeedback(roomIdx, kind),
      setPlayerHandProp: (kind, duration) => this.world.setPlayerHandProp(kind, duration),
    };
  }

  private settingsTab: SettingsTab = 'audio';

  private applyGraphicsPreset(preset: GraphicsPresetId, showToast = false, persist = true) {
    const cfg = GRAPHICS_PRESETS[preset];
    const lite = preset === 'hemat';
    this.graphicsPreset = preset;
    this.graphicsLite = lite;
    if (persist) {
      this.preferredGraphicsPreset = preset;
      try {
        localStorage.setItem(GFX_PRESET_KEY, preset);
      } catch {
        // ignore storage errors
      }
    }
    if (!this.renderer || !this.world) return;
    this.renderer.shadowMap.enabled = cfg.shadowsEnabled;
    if (cfg.shadowsEnabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    // Jarak pandang menyesuaikan preset grafis — TANPA pernah menurunkan pixelRatio dinamis.
    if (this.camera.far !== cfg.cameraFar) {
      this.camera.far = cfg.cameraFar;
      this.camera.updateProjectionMatrix();
    }
    // Pixel ratio statis mengikuti preset & kelas perangkat (iOS preset Tinggi boleh 2,0×).
    const nextDpr = this.calcPixelRatio();
    if (Math.abs(nextDpr - this.renderer.getPixelRatio()) > 0.001) {
      this.basePixelRatio = nextDpr;
      this.renderer.setPixelRatio(nextDpr);
      const size = this.renderer.getSize(new THREE.Vector2());
      this.postProcess?.resize(size.x, size.y, nextDpr);
      this.aaResetPending = true;
    }
    // Post-processing hanya untuk perangkat yang sanggup; selain itu composer dibuang.
    if (resolveKosRenderMode(preset, this.isMobileDevice, this.isAndroidDevice) === 'direct' && this.postProcess) {
      this.postProcess.dispose();
      this.postProcess = null;
      // Matikan jitter subpiksel temporal AA agar proyeksi kamera kembali normal.
      this.camera.clearViewOffset();
      this.aaResetPending = true;
    }
    // Saat env refresh aktif setelah boot: environment map dinamis dibangun lagi.
    if (cfg.envRefreshEnabled && this.bootLoaderDismissed) {
      this.rebuildEnvironmentMap();
    } else {
      syncSceneMetalnessFallback(this.world.scene);
    }
    this.world.setGraphicsPreset(preset);
    this.world.setWeatherFxEnabled(this.weatherFxEnabled);
    if (this.leftLotZone) {
      this.leftLotZone.setGraphicsPreset(preset, this.world.scene.environment, this.isMobileDevice);
      this.leftLotZone.setWeatherFxEnabled(this.weatherFxEnabled);
    }
    if (this.marketZone) {
      applyGraphicsPresetToScene(this.marketZone.scene, preset, this.world.scene.environment, this.isMobileDevice);
      this.marketZone.setWeatherFxEnabled(this.weatherFxEnabled);
    }
    this.proceduralEnv.setMaxCachedPhases(this.graphicsLite ? 2 : this.isMobileDevice ? 3 : 6);
    if (showToast) {
      this.toast(`Grafis: ${cfg.label} aktif — ${cfg.desc}`);
    }
  }

  openSettingsModal(tab?: SettingsTab) {
    openSettingsModal(this.settingsModalHost(), tab);
  }

  /** Bagian kelas yang dipakai modal pengaturan (suara, kos & kamera, save & panduan). */
  private settingsModalHost(): SettingsModalHost {
    return {
      currentState: () => this.state,
      elModalBody: this.elModalBody,
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      toast: (msg, variant) => this.toast(msg, variant),
      openSettingsModal: (nextTab) => this.openSettingsModal(nextTab),
      getSettingsTab: () => this.settingsTab,
      setSettingsTab: (nextTab) => {
        this.settingsTab = nextTab;
      },
      save: () => this.save(),
      flushSaveNow: () => this.flushSaveNow(),
      syncAndSave: () => this.syncAndSave(),
      cameraMode: () => this.controls?.cameraMode ?? (this.pendingThirdPerson ? 'third_person' : 'isometric'),
      toggleCameraMode: () => {
        if (this.controls) this.controls.toggleCameraMode();
        else this.pendingThirdPerson = !this.pendingThirdPerson;
      },
      graphicsLite: () => this.graphicsLite,
      graphicsPreset: () => this.graphicsPreset,
      fpsCap: () => this.fpsCap,
      fpsCapLabel: () => fpsCapLabel(this.fpsCap),
      cycleFpsCap: () => {
        this.fpsCap = nextFpsCap(this.fpsCap);
        setFpsCap(localStorage, this.fpsCap);
        this.toast(`Batas FPS: ${fpsCapLabel(this.fpsCap)}${this.batterySaver ? ' (hemat baterai aktif → 30 FPS)' : ''}`);
      },
      batterySaver: () => this.batterySaver,
      toggleBatterySaver: () => {
        this.batterySaver = !this.batterySaver;
        setBatterySaver(localStorage, this.batterySaver);
        if (this.batterySaver) {
          // Override sesi saja: preset pilihan pemain tetap tersimpan untuk dikembalikan nanti.
          this.applyGraphicsPreset('hemat', false, false);
        } else {
          this.applyGraphicsPreset(this.preferredGraphicsPreset, false, false);
        }
        this.toast(
          this.batterySaver
            ? 'Mode Hemat Baterai aktif: grafis Hemat & batas 30 FPS — HP lebih dingin.'
            : 'Mode Hemat Baterai nonaktif: kualitas grafis kembali ke preset pilihanmu.'
        );
      },
      weatherFxEnabled: () => this.weatherFxEnabled,
      toggleWeatherFx: () => {
        this.weatherFxEnabled = !this.weatherFxEnabled;
        try {
          localStorage.setItem(WEATHER_FX_KEY, this.weatherFxEnabled ? '1' : '0');
        } catch {
          // abaikan storage diblokir
        }
        this.world?.setWeatherFxEnabled(this.weatherFxEnabled);
        this.leftLotZone?.setWeatherFxEnabled(this.weatherFxEnabled);
        this.marketZone?.setWeatherFxEnabled(this.weatherFxEnabled);
        this.toast(
          this.weatherFxEnabled
            ? 'Efek cuaca visual: ON (hujan & kilat tampil).'
            : 'Efek cuaca visual: OFF — hujan & kilat disembunyikan, mekanik tetap jalan.'
        );
      },
      applyGraphicsPreset: (preset, showToast) => this.applyGraphicsPreset(preset, showToast),
      replaceState: (next) => {
        this.world?.cancelConstructionAnimation();
        this.world?.setPlayerSitting(false);
        this.world?.setTalkingTenantRoom(null);
        this.laundryPanelOpen = false;
        this.carriedPlantKind = null;
        this.controls?.teleportTo(0, 0, 2.2, Math.PI);
        this.state = next;
        this.hasExistingSave = true;
        this.resetNotificationHistory();
      },
      applyPlayerAndKosNameToWorld: () => {
        this.world?.setPlayerAppearance(this.state.player);
        this.world?.setKosName(this.state.kosName || 'Kos Berkah');
      },
      ensureRoomsAligned: () => this.ensureRoomsAligned(),
      renameKos: (name) => {
        this.state.kosName = name;
        this.world?.setKosName(name);
        this.save();
      },
      editPlayerCharacter: () => {
        this.controls?.setEnabled(false);
        this.creator.open(
          this.state.player,
          true,
          (appearance, kosName) => {
            this.state.player = appearance;
            this.state.kosName = kosName;
            this.world?.setPlayerAppearance(appearance);
            this.world?.setKosName(kosName);
            this.save();
            this.controls?.setEnabled(true);
            this.toast(`Karakter ${appearance.name} & nama "${kosName}" berhasil disimpan!`);
          },
          this.state.kosName,
          () => {
            this.controls?.setEnabled(true);
          }
        );
      },
      enterPhotoMode: () => this.enterPhotoMode(),
      startHudOnboardingTour: (force) => this.startHudOnboardingTour(force),
      unlockAllForTesting: (variant) => this.unlockAllForTesting(variant),
      runCustomTestScenario: (cfg) => this.runCustomTestScenario(cfg),
      openHelpModal: () => this.openHelpModal(),
      openExportSaveModal: () => this.openExportSaveModal(),
      openImportSaveModal: () => this.openImportSaveModal(),
      appVersion: () => APP_VERSION,
    };
  }

  private getAvailableRoomRents(): number[] {
    const lux = this.state.upgrades.fasad_mewah;
    const vacantWithBed = this.state.rooms.filter((r) => !r.tenant && roomHasBed(r));
    const source = vacantWithBed.length > 0 ? vacantWithBed : this.state.rooms;
    const tierMult = getRatingTierInfo(this.state.rating).rentMultiplier;
    const markupPct = this.state.risk?.rentMarkupPct ?? 0;
    // Pakai sewa efektif (tier rating, markup, delta kamar) supaya budget calon penghuni
    // selalu cocok dengan harga kamar yang tampil di modal pilih kamar.
    return source.map((r) => {
      const block = getRoomBlock(r);
      const base = computeRoomRent(r.furniture, r.wallPaint, lux, this.state.kosTheme, block);
      return computeEffectiveRoomRent(base, tierMult, markupPct, r.customRentDelta, block, getAccreditationRentCapBonus(this.state));
    });
  }

  private getExistingTenantNames(): string[] {
    return this.state.rooms
      .map((r) => r.tenant?.name)
      .filter((n): n is string => Boolean(n));
  }

  private testModeHost(): TestModeUnlockHost {
    return {
      state: this.state,
      ensureRisk: () => this.ensureRisk(),
      ensureRoomsAligned: () => this.ensureRoomsAligned(),
      getAvailableRoomRents: () => this.getAvailableRoomRents(),
      getExistingTenantNames: () => this.getExistingTenantNames(),
      pushWaComplaint: (roomIndex, complaint) => this.pushWaComplaint(roomIndex, complaint),
      spawnLaundryCustomer: (silent) => this.spawnLaundryCustomer(silent),
      syncAndSave: () => this.syncAndSave(),
      toast: (msg, tone) => this.toast(msg, tone),
    };
  }

  private unlockAllForTesting(variant: TestModeVariant = 'unlock-all') {
    runUnlockAllForTesting(this.testModeHost(), variant);
  }

  private runCustomTestScenario(cfg: TestScenarioConfig) {
    runCustomTestScenario(this.testModeHost(), cfg);
  }

  private ensureLaundry(): LaundryState {
    if (!this.state.laundry || !Array.isArray(this.state.laundry.machines) || this.state.laundry.machines.length < 3) {
      this.state.laundry = createDefaultLaundryState();
    }
    return this.state.laundry;
  }

  private lastLaundryServeBarHtml = '';

  /** Auto-switch camera inside the dedicated Laundry Simulator between counter (pelanggan) & free camera! */
  private focusLaundryCamera(target: LaundryCamView) {
    if (this.state.sideBusiness !== 'laundry') return;
    const p = this.controls.playerPos;
    const isLux = Boolean(this.state.upgrades.laundry_mewah);
    const insideLaundry = isPointInsideLaundryInterior(p.x, p.z, isLux);
    if (!insideLaundry) return;
    this.controls.laundryCamView = target;
    if (isLux) {
      if (target === 'machines') this.controls.charFacingYaw = Math.PI;
      else if (target === 'counter') this.controls.charFacingYaw = 0;
      else if (target === 'ironing') this.controls.charFacingYaw = Math.PI / 2;
    } else {
      if (target === 'machines') this.controls.charFacingYaw = Math.PI / 2;
      else if (target === 'counter') this.controls.charFacingYaw = -Math.PI / 2;
    }
    this.updateLaundryServeBar();
  }

  private _laundryUiFlowsHost: LaundryUiFlowsHost | null = null;

  private getLaundryUiFlowsHost(): LaundryUiFlowsHost {
    if (!this._laundryUiFlowsHost) {
      const self = this;
      this._laundryUiFlowsHost = {
        get state() { return self.state; },
        get started() { return self.started; },
        get activeZone() { return self.activeZone; },
        get modalOpen() { return self.modalOpen; },
        get phoneVisible() { return self.phone.visible; },
        get playerPos() { return self.controls.playerPos; },
        get laundryCamView() { return self.controls.laundryCamView; },
        get laundryPanelOpen() { return self.laundryPanelOpen; },
        set laundryPanelOpen(v) { self.laundryPanelOpen = v; },
        get lastLaundryServeBarHtml() { return self.lastLaundryServeBarHtml; },
        set lastLaundryServeBarHtml(v) { self.lastLaundryServeBarHtml = v; },
        ensureLaundry: () => this.ensureLaundry(),
        ensureRisk: () => this.ensureRisk(),
        isLaundryOpen: () => this.isLaundryOpen(),
        focusLaundryCamera: (v) => this.focusLaundryCamera(v),
        openLaundryPanelModal: () => this.openLaundryPanelModal(),
        openLaundryCashierModal: (slotIdx, ret) => this.openLaundryCashierModal(slotIdx, ret),
        openModal: (t, h) => this.openModal(t, h),
        closeModal: () => this.closeModal(),
        syncAndSave: () => this.syncAndSave(),
        toast: (m, tone) => this.toast(m, tone),
      };
    }
    return this._laundryUiFlowsHost;
  }

  private updateLaundryServeBar() {
    renderLaundryServeBar(this.getLaundryUiFlowsHost());
  }

  private isLaundryOpen(): boolean {
    return (
      this.state.sideBusiness === 'laundry' &&
      !this.state.laundry?.manuallyClosed &&
      isLaundryOpenTime(this.state.timeOfDay)
    );
  }

  private spawnLaundryCustomer(silent = false) {
    const laundry = this.ensureLaundry();
    if (laundry.customers.length >= getLaundryQueueCapacity(this.state)) return;
    const usedNames = new Set(laundry.customers.map((c) => c.name));
    const tenantSub = pickTenantLaundrySubscriber(this.state, usedNames);
    const pool = LAUNDRY_CUSTOMER_POOL.filter((p) => !usedNames.has(p.name));
    const fallbackPick = pool.length > 0
      ? pool[Math.floor(Math.random() * pool.length)]
      : LAUNDRY_CUSTOMER_POOL[Math.floor(Math.random() * LAUNDRY_CUSTOMER_POOL.length)];
    const pick = tenantSub ?? fallbackPick;
    const serviceTier = pickLaundryServiceTier(this.state.weather);
    const clothesCount = 1 + Math.floor(Math.random() * 4); // 1..4 pakaian
    const pricePerItem = laundryPricePerItem(Boolean(this.state.upgrades.laundry_mewah), serviceTier);
    const baseTotal = clothesCount * pricePerItem;
    const paymentMethod: 'cash' | 'qris' = Math.random() < 0.42 ? 'qris' : 'cash';
    let cashGiven = baseTotal;
    if (paymentMethod === 'cash') {
      const bills = [10_000, 15_000, 20_000, 25_000, 30_000, 50_000, 100_000].filter((b) => b >= baseTotal + 5_000);
      const larger = bills.filter((b) => b > baseTotal + 5_000);
      const pickPool = larger.length > 0 && Math.random() < 0.85 ? larger : bills;
      cashGiven = pickPool[Math.floor(Math.random() * Math.min(3, pickPool.length))] ?? 50_000;
    }
    laundry.customers.push({
      id: `lc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: pick.name,
      clothesCount,
      status: 'waiting_dropoff',
      paymentMethod,
      cashGiven,
      serviceTier,
      ...(serviceTier === 'kilat' ? { deadlineSeconds: LAUNDRY_KILAT_DEADLINE_SECONDS } : {}),
      ...(tenantSub ? { tenantRoomId: tenantSub.roomId } : {}),
      shirtColor: pick.shirtColor,
      pantsColor: pick.pantsColor,
      skinColor: pick.skinColor,
      hairColor: pick.hairColor,
      isFemale: pick.isFemale,
      hasHijab: pick.hasHijab,
    });
    if (!silent) {
      this.world.syncState(this.state);
    }
  }

  private openWarungTendaPurchaseModal() {
    openWarungTendaPurchaseModal(this.sideBusinessHost());
  }

  private isBuDewiOpen(): boolean {
    return isBuDewiOpenTime(this.state.timeOfDay);
  }

  private openBuDewiWarungModal() {
    openBuDewiWarungModal(this.buDewiWarungHost());
  }

  /** Bagian kelas yang dipakai modal Warung Pecel Bu Dewi. */
  private buDewiWarungHost(): BuDewiWarungModalHost {
    return {
      currentState: () => this.state,
      isBuDewiOpen: () => this.isBuDewiOpen(),
      elModalBody: this.elModalBody,
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      toast: (msg, variant) => this.toast(msg, variant),
      syncAndSave: () => this.syncAndSave(),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      clampRating: (delta, source) => this.clampRating(delta, source),
      adjustTenantSatisfaction: (t, delta) => this.adjustTenantSatisfaction(t, delta),
      openBuDewiWarungModal: () => this.openBuDewiWarungModal(),
      openRpgDialogue: (cfg) => this.openRpgDialogue(cfg),
      openBuDewiStoryEpisode: (ep) => this.openBuDewiStoryEpisode(ep),
      openBuDewiGiftDialogue: () => this.openNpcGiftDialogue('bu_dewi'),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      spawnPlayerFeedback: (kind) => this.world.spawnPlayerFeedback(kind),
    };
  }

  private _laundryTickHost: LaundryTickHost | null = null;

  private tickLaundry(dt: number) {
    let host = this._laundryTickHost;
    if (!host) {
      const self = this;
      host = {
        get state() { return self.state; },
        get world() { return self.world; },
        get laundryNotifiedOpenDay() { return self.laundryNotifiedOpenDay; },
        set laundryNotifiedOpenDay(v) { self.laundryNotifiedOpenDay = v; },
        get laundryNotifiedCloseDay() { return self.laundryNotifiedCloseDay; },
        set laundryNotifiedCloseDay(v) { self.laundryNotifiedCloseDay = v; },
        get laundrySpawnTimer() { return self.laundrySpawnTimer; },
        set laundrySpawnTimer(v) { self.laundrySpawnTimer = v; },
        get laundrySyncTimer() { return self.laundrySyncTimer; },
        set laundrySyncTimer(v) { self.laundrySyncTimer = v; },
        get laundryStaffJob() { return self.laundryStaffJob; },
        set laundryStaffJob(v) { self.laundryStaffJob = v; },
        ensureLaundry: () => self.ensureLaundry(),
        ensureRisk: () => self.ensureRisk(),
        isLaundryOpen: () => self.isLaundryOpen(),
        getKosAttractivenessDelayFactor: () => self.getKosAttractivenessDelayFactor(),
        spawnLaundryCustomer: (silent) => self.spawnLaundryCustomer(silent),
        clampRating: (delta, source) => self.clampRating(delta, source),
        logBankTx: (title, amount, category) => self.logBankTx(title, amount, category),
        save: () => self.save(),
        toast: (msg, tone) => self.toast(msg, tone),
      };
      this._laundryTickHost = host;
    }
    tickLaundrySystem(host, dt);
  }

  /** Lunasi tunggakan gaji staf kapan saja dari HP Juragan (juga mencabut status mogok karena telat gaji). */
  private payStaffArrears() {
    const risk = this.ensureRisk();
    const arrears = risk.unpaidStaffSalary ?? 0;
    if (arrears <= 0) return;
    if (this.state.money < arrears) {
      sfx.playAlert();
      this.toast(`Saldo belum cukup untuk lunasi tunggakan gaji (${formatRupiah(arrears)}).`, 'warn');
      return;
    }
    this.state.money -= arrears;
    risk.unpaidStaffSalary = 0;
    if ((risk.staffStrikeUntilDay ?? 0) >= this.state.day) {
      risk.staffStrikeUntilDay = 0;
    }
    this.logBankTx('Pelunasan Tunggakan Gaji Staf', -arrears, 'lainnya');
    sfx.playCash();
    this.syncAndSave();
    this.toast(`Tunggakan gaji staf (${formatRupiah(arrears)}) lunas! Staf siap bekerja kembali.`);
  }

  /** Negosiasi gaji staf: naik = moral naik, turun = hemat tapi bisa ditolak & bikin mogok (cooldown 7 hari/staf) */
  private negotiateStaffSalary(id: StaffId, offer: number) {
    const hired = id === 'ujang' ? this.state.staffHired : this.state.laundryStaffHired;
    if (!hired) return;
    const label = id === 'ujang' ? 'Kang Ujang' : 'Mbak Rini';
    const cd = canNegotiateStaffSalary(this.state, id, this.state.day);
    if (!cd.allowed) {
      sfx.playAlert();
      this.toast(`${label} baru saja negosiasi gaji. Bisa ajukan lagi dalam ${cd.daysLeft} hari.`, 'warn');
      return;
    }
    const before = getStaffSalary(this.state, id);
    const result = applySalaryOffer(this.state, id, offer);
    markStaffSalaryNegotiated(this.state, id, this.state.day);
    const morale = getStaffMorale(this.state, id);

    if (!result.accepted) {
      sfx.playAlert();
      this.toast(
        `${label} menolak gaji ${formatRupiah(result.salary)} — terlalu rendah! Gaji tetap ${formatRupiah(before)}. Moral turun jadi ${morale}%.`,
        'warn'
      );
    } else if (result.reason === 'naik') {
      sfx.playCash();
      this.toast(`${label} senang! Gaji naik jadi ${formatRupiah(result.salary)}/10 hari. Moral ${morale}%.`);
    } else if (result.reason === 'turun') {
      sfx.playClick();
      this.toast(
        `${label} menerima gaji ${formatRupiah(result.salary)}/10 hari, tapi moral turun jadi ${morale}%. Hati-hati mogok kerja.`,
        'warn'
      );
    } else {
      sfx.playClick();
      this.toast(`${label} tetap digaji ${formatRupiah(result.salary)}/10 hari. Moral ${morale}%.`);
    }
    this.syncAndSave();
    this.phone.refresh(this.state);
  }

  private hireLaundryStaff() {
    if (this.state.laundryStaffHired) {
      this.toast('Mbak Rini (Staf Penjaga Laundry) sudah bekerja menjaga Laundry!');
      return;
    }
    if (this.state.sideBusiness !== 'laundry') {
      this.toast('Buka usaha Laundry dulu di Blok B sebelum merekrut staf Laundry!', 'warn');
      return;
    }
    if (this.state.money < 1_500_000) {
      this.toast('Saldo belum cukup! Butuh Rp 1.500.000 untuk merekrut Staf Penjaga Laundry.', 'warn');
      return;
    }
    this.state.money -= 1_500_000;
    this.state.laundryStaffHired = true;
    this.clampRating(0.15);
    this.logBankTx('Rekrut Mbak Rini (Staf Penjaga Laundry)', -1_500_000, 'belanja');
    sfx.playCash();
    this.world.playPlayerGesture('celebrate', 1.1);
    this.toast('Mbak Rini resmi jaga Laundry! Pelanggan & mesin cuci sekarang dilayani otomatis.');
    this.syncAndSave();
    this.phone.refresh(this.state);
  }

  private handleLaundryCustomerInteract(slotIdx: number, fromModal = false) {
    handleLaundryCustomerInteraction(this.getLaundryUiFlowsHost(), slotIdx, fromModal);
  }

  private openLaundryCashierModal(slotIdx: number, returnToLaundryPanel = false) {
    openLaundryCashierModal(this.laundryCashierHost(), slotIdx, returnToLaundryPanel);
  }

  /** Bagian kelas yang dipakai kasir Laundry (bayar tunai / QRIS + serahkan cucian). */
  private laundryCashierHost(): LaundryCashierModalHost {
    return {
      currentState: () => this.state,
      ensureRisk: () => this.ensureRisk(),
      ensureLaundry: () => this.ensureLaundry(),
      elModalBody: this.elModalBody,
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      openLaundryPanelModal: () => this.openLaundryPanelModal(),
      setLaundryPanelOpen: (open) => {
        this.laundryPanelOpen = open;
      },
      toast: (msg, variant) => this.toast(msg, variant),
      syncAndSave: () => this.syncAndSave(),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      clampRating: (delta, source) => this.clampRating(delta, source),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      spawnPlayerFeedback: (kind) => this.world.spawnPlayerFeedback(kind),
    };
  }

  private openLaundryMachinePrepModal(machineIdx: number, returnToLaundryPanel = false) {
    openLaundryMachinePrepDialog(this.getLaundryUiFlowsHost(), machineIdx, returnToLaundryPanel);
  }

  private handleLaundryMachineInteract(machineIdx: number, fromModal = false) {
    handleLaundryMachineInteractAction(
      {
        state: this.state,
        ensureLaundry: () => this.ensureLaundry(),
        ensureRisk: () => this.ensureRisk(),
        openLaundryMachinePrepModal: (idx, fm) => this.openLaundryMachinePrepModal(idx, fm),
        openLaundryPanelModal: () => this.openLaundryPanelModal(),
        focusLaundryCamera: (target) => this.focusLaundryCamera(target),
        syncAndSave: () => this.syncAndSave(),
        toast: (msg, tone) => this.toast(msg, tone),
      },
      machineIdx,
      fromModal
    );
  }

  private openLaundryPanelModal() {
    openLaundryPanelModal(this.laundryPanelHost());
  }

  /** Bagian kelas yang dipakai panel Laundry (konter pelanggan & 3 mesin cuci). */
  private laundryPanelHost(): LaundryPanelModalHost {
    return {
      currentState: () => this.state,
      ensureLaundry: () => this.ensureLaundry(),
      ensureRisk: () => this.ensureRisk(),
      logBankTx: (label, amount, category) => this.logBankTx(label, amount, category),
      isLaundryOpen: () => this.isLaundryOpen(),
      elModalBody: this.elModalBody,
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      openLaundryPanelModal: () => this.openLaundryPanelModal(),
      setLaundryPanelOpen: (open) => {
        this.laundryPanelOpen = open;
      },
      openSideBusinessModal: () => this.openSideBusinessModal(),
      handleLaundryCustomerInteract: (slotIdx, fromPanel) => this.handleLaundryCustomerInteract(slotIdx, fromPanel),
      handleLaundryMachineInteract: (machineIdx, fromPanel) => this.handleLaundryMachineInteract(machineIdx, fromPanel),
      closeLaundryAndExit: () => {
        const laundry = this.ensureLaundry();
        laundry.manuallyClosed = true;
        laundry.doorOpen = false;
        laundry.customers = laundry.customers.filter((c) => c.status !== 'waiting_dropoff');
        sfx.playDoor(false);
        this.controls.playerPos.set(19.2, 0, -1.05);
        this.controls.clearWalkTarget();
        this.toast('Laundry ditutup sementara & kamu keluar dari area Laundry. Bisa dibuka lagi sebelum jam 18:00!');
        this.syncAndSave();
        this.closeModal();
      },
      setLaundrySpawnTimer: (seconds) => {
        this.laundrySpawnTimer = seconds;
      },
      toast: (msg, variant) => this.toast(msg, variant),
      syncAndSave: () => this.syncAndSave(),
    };
  }

  /** Bagian kelas yang dipakai modal usaha sampingan (Laundry). */
  private sideBusinessHost(): SideBusinessModalHost {
    return {
      currentState: () => this.state,
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      toast: (msg, variant) => this.toast(msg, variant),
      clampRating: (delta) => this.clampRating(delta),
      syncAndSave: () => this.syncAndSave(),
      openLaundry: () => {
        this.state.sideBusiness = 'laundry';
        this.ensureLaundry();
        // Bangunan laundry muncul sekarang — kalau pemain sedang berdiri di dalam
        // lahannya (mis. habis klik papan di depan), geser keluar ke depan pintu
        // supaya tidak ketelan bangunan / nembus ke dalam secara tiba-tiba.
        {
          const isLux = Boolean(this.state.upgrades.laundry_mewah);
          const p = this.controls.playerPos;
          if (isPointInsideLaundryInterior(p.x, p.z, isLux)) {
            if (isLux) {
              p.set((LAUNDRY_LOT.doorMinX + LAUNDRY_LOT.doorMaxX) / 2, 0, LAUNDRY_LOT.doorZ + 1.3);
            } else {
              p.set((LAUNDRY_BASIC_LOT.doorMinX + LAUNDRY_BASIC_LOT.doorMaxX) / 2, 0, LAUNDRY_BASIC_LOT.doorZ - 0.95);
            }
            this.controls.clearWalkTarget();
          }
        }
        this.laundrySpawnTimer = 1.5;
        if (this.isLaundryOpen() && this.state.laundry!.customers.length === 0) {
          this.spawnLaundryCustomer(true);
        }
      },
      openPhoneShopStaff: () => {
        this.closeModal();
        this.openPhone('staf');
      },
      triggerExpansionConstruction: (kind, label) => {
        this.triggerExpansionConstruction(kind, label);
      },
    };
  }

  private openSideBusinessModal() {
    openSideBusinessModal(this.sideBusinessHost());
  }

  /** Animasi tidur di kasur Rumah Juragan (`./ui/sleepCutscene`). */
  private get sleepCutscene(): SleepCutscene {
    if (!this._sleepCutscene) {
      this._sleepCutscene = new SleepCutscene({
        playerRoot: this.world.playerRoot,
        fxRoot: this.world.ownerRoomEffectRoot,
        controls: this.controls,
        setWalking: (walking) => this.world.setPlayerWalking(walking),
        setSleepPose: (sitBlend, lieBlend) => this.world.setPlayerSleepPose(sitBlend, lieBlend),
      });
    }
    return this._sleepCutscene;
  }

  private startSleepSequence(force = false) {
    if (this.modalOpen || this.isSleepingWalk || this.pakRtIntroLocked) return;
    const canSleep =
      force ||
      canSleepNow(this.state.timeOfDay, this.state.energy ?? 100, Boolean(this.state.testMode));
    if (!canSleep) {
      this.toast(`Belum sore — tidur di kasur Rumah Juragan bisa mulai jam ${EARLY_SLEEP_HOUR}.00 (atau saat Energi 0%).`, 'warn');
      return;
    }
    if (!force && needsEarlySleepConfirmation(this.state.timeOfDay, this.state.energy ?? 100, Boolean(this.state.testMode))) {
      if (hasActiveLaundryWork(this.state)) {
        this.toast('Selesaikan cucian & pelanggan Laundry dulu sebelum tidur lebih awal!', 'warn');
        return;
      }
      const hh = Math.floor(this.state.timeOfDay);
      const mm = Math.floor((this.state.timeOfDay - hh) * 60);
      const clockStr = `${String(hh).padStart(2, '0')}.${String(mm).padStart(2, '0')}`;
      this.openModal(
        '🌙 Istirahat Lebih Awal?',
        `
          <div class="dialog-bubble">
            Sekarang masih jam <b>${clockStr}</b>. Yakin mau tidur sekarang untuk ganti ke <b>Hari ${this.state.day + 1}</b> dan memulihkan Energi 100%?
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
            <button class="btn-primary" id="btn-confirm-early-sleep">🛏️ Ya, Tidur Sekarang (Ganti Hari)</button>
            <button class="btn-secondary" id="btn-cancel-early-sleep">Lanjut Keliling Dulu</button>
          </div>
        `
      );
      document.getElementById('btn-confirm-early-sleep')?.addEventListener('click', () => {
        sfx.playClick();
        this.closeModal();
        this.startSleepSequence(true);
      });
      document.getElementById('btn-cancel-early-sleep')?.addEventListener('click', () => {
        sfx.playClick();
        this.closeModal();
      });
      return;
    }
    const runWake = (fadeLabel = '🌙 Beristirahat...') => {
      const fadeEl = this.elSleepFade;
      const labelEl = this.elSleepFadeLabel;
      // Satu-satunya jalan bangun: timer fade dan fallback tanpa overlay tidak boleh
      // sama-sama memicu pergantian hari.
      let woke = false;
      const finishWake = () => {
        if (woke) return;
        woke = true;
        this.isSleepingWalk = false;
        // Layar sudah gelap: lepas pose berbaring & selimut, lalu bangun tetap di dalam kamar.
        this._sleepCutscene?.stop();
        this.wakeInOwnerRoomImmediate();
        this.advanceToNextDay();
        if (labelEl) labelEl.textContent = `☀️ Selamat Pagi · Hari ${this.state.day}`;
        sfx.playBell();
        if (fadeEl) {
          window.setTimeout(() => {
            fadeEl.classList.remove('visible');
          }, 420);
        }
      };
      if (fadeEl) {
        if (labelEl) labelEl.textContent = fadeLabel;
        fadeEl.classList.add('visible');
        window.setTimeout(finishWake, 340);
      } else {
        finishWake();
      }
    };
    if (this.ownerRoomActive || this.ownerRoomTransitioning) {
      // Sudah di kamar sendiri: tidak perlu jalan pulang, langsung tidur di kasur.
      this.isSleepingWalk = true;
      this.controls.walkTarget = null;
      this.controls.standUp();
      this.world.setPlayerSitting(false);
      // Animasi naik ke kasur & tidur berbaring beberapa detik dulu sebelum ganti hari.
      // Pakai fade untuk perjalanan jauh, termasuk setelah kasur dipindahkan.
      const bed = this.world.ownerInterior.layout.get('bed');
      const foot = worldPoint(bed, 0, 1.49);
      const pos = this.controls.playerPos;
      if (this.ownerRoomActive && Math.hypot(pos.x - foot.x, pos.z - foot.z) <= 4 && !isReducedMotionActive()) {
        this.sleepCutscene.start(() => runWake(), bed);
        return;
      }
      runWake();
      return;
    }
    // Belum di rumah: jalan pulang ke Rumah Juragan di seberang jalan lalu tidur.
    this.returnToKosZoneImmediate();
    this.isSleepingWalk = true;
    this.toast(`${this.state.player.name} berjalan pulang ke Rumah Juragan untuk beristirahat...`);
    this.controls.startDepartureWalk(() => {
      runWake('🌙 Sampai di Rumah Juragan — beristirahat...');
    });
  }

  private refreshTenantActivities() {
    const self = this;
    refreshTenantActivitiesTick({
      get state() { return self.state; },
      get world() { return self.world; },
      get waMsgSeq() { return self.waMsgSeq; },
      set waMsgSeq(v) { self.waMsgSeq = v; },
      scaleRewardByLevel: (base) => self.scaleRewardByLevel(base),
      portraitImageForTenant: (tenant) => self.portraitImageForTenant(tenant),
      logBankTx: (title, amount, category) => self.logBankTx(title, amount, category),
      adjustTenantSatisfaction: (tenant, delta) => self.adjustTenantSatisfaction(tenant, delta),
      clampRating: (delta, source) => self.clampRating(delta, source),
      recordWeeklyProgress: (kind, delta) => self.recordWeeklyProgress(kind, delta),
      toast: (msg, tone) => self.toast(msg, tone),
    });
  }

  /** Sorot penempatan barang renovasi kecil (tanaman/lonceng/hiasan) + fokus kamera singkat. */
  private triggerRenovationSpot(
    label: string,
    x: number,
    y: number,
    z: number,
    colorHex = 0xfacc15,
    durationSec = 2.0,
  ) {
    const focus = this.world.playRenovationSpot(x, y, z, colorHex);
    this.controls.startCinematicOrbit(
      focus.targetX,
      focus.targetY,
      focus.targetZ,
      focus.radius,
      focus.height,
      durationSec,
    );
    sfx.playPlace();
    // Bar progres kecil di HUD (label + sisa waktu) — hilang otomatis saat durasi habis.
    beginHudActivity(`🛠️ Memasang ${label}`, durationSec);
  }

  private _expansionConstructionHost: ExpansionConstructionHost | null = null;

  /** Animasi pembangunan/renovasi ekspansi — isinya di `./ui/expansionConstructionBanner.ts`. */
  private triggerExpansionConstruction(
    kind: ConstructionKind,
    label: string,
    durationSec: number = CONSTRUCTION_DURATION_SEC,
  ) {
    let host = this._expansionConstructionHost;
    if (!host) {
      const self = this;
      host = {
        get world() { return self.world; },
        get controls() { return self.controls; },
        toast: (msg, variant) => this.toast(msg, variant),
      };
      this._expansionConstructionHost = host;
    }
    triggerExpansionConstructionFx(host, kind, label, durationSec);
  }

  /** Animasi pasang Router WiFi: sorot router di dinding teras + gelombang sinyal (bukan animasi bangun gedung). */
  private _routerInstallFxHost: RouterInstallFxHost | null = null;

  /** Pemasangan router WiFi (FX + banner progres) — isinya di `./ui/routerInstallFx.ts`. */
  private triggerRouterInstall(label: string) {
    let host = this._routerInstallFxHost;
    if (!host) {
      const self = this;
      host = {
        get world() { return self.world; },
        get controls() { return self.controls; },
        toast: (msg, variant) => this.toast(msg, variant),
      };
      this._routerInstallFxHost = host;
    }
    triggerRouterInstallFx(host, label);
  }

  /** State yang sedang aktif (dipakai modal backup save). */
  currentState(): GameState {
    return this.state;
  }

  /** Pasang save hasil import: state, tampilan pemain, nama kos, lalu autosave. */
  applyLoadedSave(state: GameState) {
    if (this.ownerRoomActive || this.ownerRoomTransitioning) this.exitOwnerRoomImmediate();
    this.state = state;
    this.hasExistingSave = true;
    this.resetNotificationHistory();
    this.world?.setPlayerAppearance(this.state.player);
    this.world?.setKosName(this.state.kosName || 'Kos Berkah');
    this.syncAndSave();
  }

  private openExportSaveModal() {
    openExportSaveModal(this);
  }

  private openImportSaveModal() {
    openImportSaveModal(this);
  }

  private helpTab: HelpTab = 'kontrol';

  private openAdoptPetModal(kind: 'cat' | 'dog', price: number) {
    openAdoptPetModal(
      {
        currentState: () => this.state,
        openModal: (title, html) => this.openModal(title, html),
        closeModal: () => this.closeModal(),
        toast: (msg, variant) => this.toast(msg, variant),
        logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
        clampRating: (delta) => this.clampRating(delta),
        syncAndSave: () => this.syncAndSave(),
        petHeartFeedback: () => this.world.spawnPlayerFeedback('heart'),
        refreshPhone: () => this.phone.refresh(this.state),
      },
      kind,
      price
    );
  }

  getHelpTab(): HelpTab {
    return this.helpTab;
  }

  setHelpTab(tab: HelpTab) {
    this.helpTab = tab;
  }

  private openHelpModal(tab?: HelpTab) {
    openHelpModal(this, tab);
  }

  private pushWaSimple(roomIndex: number, text: string, senderOverride?: { name: string; role: string }) {
    const room = this.state.rooms[roomIndex];
    const t = room?.tenant;
    if (!this.state.whatsappMessages) this.state.whatsappMessages = [];
    const hh = String(Math.floor(this.state.timeOfDay) % 24).padStart(2, '0');
    const mm = String(Math.floor((this.state.timeOfDay % 1) * 60)).padStart(2, '0');
    this.state.whatsappMessages.push({
      id: `wa_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      roomIndex: Math.max(0, roomIndex),
      roomId: room?.id ?? 101,
      senderName: senderOverride?.name ?? t?.name ?? 'Pak RT Hendra',
      senderRole: senderOverride?.role ?? (room ? `Kamar ${room.id}` : 'Pengumuman RT 04'),
      avatarUrl: t ? this.portraitImageForTenant(t) : '',
      day: this.state.day,
      timeLabel: `${hh}.${mm}`,
      text,
      read: false,
    });
    if (this.state.whatsappMessages.length > 40) {
      this.state.whatsappMessages = this.state.whatsappMessages.slice(-40);
    }
  }

  private openCharacterArcStep(roomIndex: number, arcId: import('./types').NamedArcId, stepIdx: number) {
    openCharacterArcStepDialog(
      {
        state: this.state,
        adjustReputation: (delta) => this.adjustReputation(delta),
        adjustTenantSatisfaction: (tenant, delta) => this.adjustTenantSatisfaction(tenant, delta),
        clampRating: (delta, source) => this.clampRating(delta, source),
        logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
        portraitForTenant: (tenant) => this.portraitForTenant(tenant),
        portraitImageForTenant: (tenant) => this.portraitImageForTenant(tenant),
        openRpgDialogue: (cfg) => this.openRpgDialogue(cfg),
        closeModal: () => this.closeModal(),
        syncAndSave: () => this.syncAndSave(),
        toast: (msg, tone) => this.toast(msg, tone),
      },
      roomIndex,
      arcId,
      stepIdx
    );
  }

  private openFurnitureRepairModal(roomIndex: number, fId: FurnitureType) {
    openFurnitureRepairModalDialog(
      {
        state: this.state,
        ensureRisk: () => this.ensureRisk(),
        portraitForTenant: (tenant) => this.portraitForTenant(tenant),
        portraitImageForTenant: (tenant) => this.portraitImageForTenant(tenant),
        portraitForStreetNpc: (name) => this.portraitForStreetNpc(name),
        openRpgDialogue: (cfg) => this.openRpgDialogue(cfg),
        logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
        adjustTenantSatisfaction: (tenant, delta) => this.adjustTenantSatisfaction(tenant, delta),
        clampRating: (delta, source) => this.clampRating(delta, source),
        syncAndSave: () => this.syncAndSave(),
        closeModal: () => this.closeModal(),
        toast: (msg, tone) => this.toast(msg, tone),
      },
      roomIndex,
      fId
    );
  }

  private saveChapterCheckpoint() {
    const storage = getDefaultSaveStorage();
    const lvl = getCurrentPlayerLevel(this.state);
    const existing = readCheckpoint(storage);
    if (!existing || existing.level < lvl) {
      // Simpan ringkas di kunci sendiri (bukan di dalam GameState) agar save utama tidak dobel.
      const { chapterCheckpointJson: _ignoredJson, chapterCheckpointLevel: _ignoredLevel, ...rest } = this.state;
      writeCheckpoint(storage, lvl, JSON.stringify(rest));
    }
  }

  private maybeShowBab6Ending() {
    const sp = ensureStoryProgress(this.state);
    if (sp.endingSeen || this.modalOpen || this.dialogue.visible) return;
    const rival = getRivalStats(this.state);
    const hasBlokB = Boolean(this.state.upgrades.lahan_baru);
    if ((sp.kosMelatiBought || (rival.defeated && hasBlokB && getCurrentPlayerLevel(this.state) >= 6))) {
      sp.endingSeen = true;
      const ending = getEndingSummary(this.state);
      this.openModal(
        ending.title,
        `
          <div class="dialog-bubble" style="background:linear-gradient(135deg,#fef3c7,#fffbeb);border:2px solid #f59e0b;">
            <div style="font-weight:800;color:#b45309;font-size:13px;margin-bottom:4px;">🏆 ${escapeHtml(ending.subtitle)}</div>
            <p style="margin:0;line-height:1.6;">${escapeHtml(ending.body)}</p>
            <div style="margin-top:8px;font-size:12.5px;color:#475569;">
              Rating: <b>★${this.state.rating.toFixed(2)}</b> · Reputasi: <b>${this.state.reputation ?? 60}/100</b> · Cerita Arc Anak Kos: <b>${sp.completedCharacterArcs?.length ?? 0}/${Object.keys(CHARACTER_ARCS).length}</b>
            </div>
          </div>
          <button class="btn-primary" id="btn-ending-continue">Lanjutkan Bermain &amp; Ekspansi Cabang</button>
        `
      );
      document.getElementById('btn-ending-continue')?.addEventListener('click', () => {
        sfx.playClick();
        this.closeModal();
      });
      const newEnding = recordEndingAtMilestone(this.state, 'rival');
      if (newEnding) {
        const summary = getEndingSummary(this.state);
        const catalog = ENDING_CATALOG.find((e) => e.id === newEnding);
        playCinematic({
          title: summary.title,
          subtitle: summary.subtitle,
          body: summary.body,
          accent: newEnding === 'emas' || newEnding === 'sahabat' ? '#fde047' : newEnding === 'bangkrut' || newEnding === 'kalah_rival' ? '#fca5a5' : '#fde68a',
          holdMs: 3400,
        });
        this.toast(`🏁 Ending "${catalog?.title ?? summary.title}" masuk koleksi!`, 'ok');
      }
      this.syncAndSave();
    }
  }

  private openBankruptcyModal(reasonTitle: string) {
    if (this.state.testMode) return;
    const risk = this.ensureRisk();
    const checkpointStorage = getDefaultSaveStorage();
    const checkpoint = readCheckpoint(checkpointStorage);
    const ctx = {
      reasonTitle,
      rating: this.state.rating,
      money: this.state.money,
      loanBalance: risk.loanBalance,
      forceCollectTotalCount: risk.forceCollectTotalCount,
      lateRepairsCount: risk.lateRepairsCount,
      hasCheckpoint: Boolean(checkpoint),
      checkpointLevel: checkpoint?.level,
    };

    recordEndingAtMilestone(this.state, 'bankruptcy');
    const bankruptcyEndings = [...(this.state.story?.seenEndings ?? [])];
    const bankruptcyHistory = [...(this.state.story?.endingHistory ?? [])];
    this.save();
    this.openModal('💸 JURAGAN BANGKRUT — Kos Disita!', renderBankruptcyModalHtml(ctx));
    document.getElementById('btn-bankrupt-retry')?.addEventListener('click', () => {
      const saved = readCheckpoint(checkpointStorage);
      if (saved) {
        try {
          const restored = JSON.parse(saved.state) as GameState;
          this.state = {
            ...restored,
            risk: { ...createDefaultRiskState(), ...(restored.risk ?? {}), criticalDebtStartDay: null, emergencyRescueStartDay: null },
            money: Math.max(250_000, restored.money),
            rating: Math.max(2.0, restored.rating),
          };
          const restoredStory = ensureStoryProgress(this.state);
          restoredStory.seenEndings = [...new Set([...(restoredStory.seenEndings ?? []), ...bankruptcyEndings])];
          restoredStory.endingHistory = bankruptcyHistory;
          this.toast('Berhasil mengulang dari save otomatis awal bab!');
          this.closeModal();
          this.syncAndSave();
          return;
        } catch {
          // fallback below
        }
      }
      this.closeModal();
    });
    document.getElementById('btn-bankrupt-new')?.addEventListener('click', () => {
      const fresh = createInitialState(getDifficulty(this.state).id);
      fresh.kosName = this.state.kosName;
      fresh.player = { ...this.state.player };
      fresh.risk = { ...createDefaultRiskState(), bonusStarterRecipe: true };
      ensureStoryProgress(fresh).seenEndings = bankruptcyEndings;
      ensureStoryProgress(fresh).prologueSeen = true;
      ensureStoryProgress(fresh).mbahDarmiRecipeUnlocked = true;
      this.state = fresh;
      clearCheckpoint(checkpointStorage);
      this.resetNotificationHistory();
      this.toast('Mulai baru dengan bonus 1 Resep Warung Rahasia sudah terbuka!');
      this.closeModal();
      this.syncAndSave();
    });
  }

  private maybeTriggerDilemmaOrWeeklyOrIncident() {
    maybeTriggerDilemmaOrWeeklyOrIncidentDialog(this.getDailyEventsHost());
  }

  private advanceToNextDay() {
    // Idempotensi: satu pergantian hari diproses sekali. Efeknya menyentuh uang, rating,
    // tagihan, dan tanggal, jadi pemicu ganda (timer fade, tombol, event) harus ditolak.
    if (this.isAdvancingDay || this.recoveryPaused) return;
    this.flushSaveNow();
    this.isAdvancingDay = true;
    const dayStartedAt = performance.now();
    const st = this.state;
    // FINAL-01: snapshot state terakhir yang valid SEBELUM satu pun mutasi hari dimulai.
    this.dayAdvanceTx = createDayAdvanceTransaction(st, dayStartedAt);
    this.startPendingDay(st, dayStartedAt);
    // Fase dijalankan satu per frame supaya kos besar tidak membekukan satu frame panjang.
    this.stepAdvanceDay();
  }

  /** Siapkan konteks & penanda transaksi untuk satu percobaan ganti hari (dipakai juga saat retry). */
  private startPendingDay(st: GameState, startedAtMs: number) {
    const rooms = st.rooms;
    this.pendingDayCtx = {
      host: this.advanceDayHost(),
      st,
      rooms,
      trashSpots: st.trashSpots,
      events: [],
      risk: this.ensureRisk(),
      sp: ensureStoryProgress(st),
      monthlyBillSummaryHtml: '',
      bankruptcyTriggered: null,
      occupiedCount: 0,
    };
    this.pendingDayStartedAt = startedAtMs;
    this.pendingDayPrevDay = st.day;
    this.pendingDayWasRain = st.rainOccurredToday === true || st.weather === 'rain';
    this.pendingDayPrevWeather = this.pendingDayWasRain ? 'rain' : st.weather ?? 'sunny';
    this.saveChapterCheckpoint();
    recordDailyReportSnapshot(st);
    rooms.forEach((r) => {
      if (r.tenant) r.tenant.lastSatisfactionDelta = 0;
    });
    this.pendingDayCtxPrevDayPhase = 0;
    if (this.dayAdvanceTx) {
      writeDayTxMarker(getDefaultSaveStorage(), this.dayAdvanceTx, 'running');
    }
  }

  /** Jalankan fase pergantian hari berikutnya (0..4), lalu fase penutup saat sudah habis. */
  private stepAdvanceDay() {
    const ctx = this.pendingDayCtx;
    if (!ctx) return;
    const phase = this.pendingDayCtxPrevDayPhase;
    if (phase < ADVANCE_DAY_PHASE_COUNT) {
      try {
        runAdvanceDayPhase(phase, ctx);
      } catch (err) {
        this.handleDayPhaseFailure(ctx, phase, err);
        return;
      }
      if (this.dayAdvanceTx) {
        this.dayAdvanceTx = recordDayAdvancePhase(this.dayAdvanceTx, phase);
      }
      this.pendingDayCtxPrevDayPhase = phase + 1;
      if (this.pendingDayCtxPrevDayPhase < ADVANCE_DAY_PHASE_COUNT) {
        // Satu frame jeda: biarkan render + input jalan sebelum fase berikutnya.
        this.dayPhaseFrameToken = requestAnimationFrame(() => this.stepAdvanceDay());
        return;
      }
    }
    // FINAL-02: cocokkan hasil & transaksinya sebelum hari benar-benar ditutup.
    const tx = this.dayAdvanceTx;
    if (tx) {
      const check = verifyDayAdvanceResult(tx, this.state);
      if (!check.ok) {
        this.handleDayPhaseFailure(
          ctx,
          ADVANCE_DAY_PHASE_COUNT - 1,
          new Error(check.reason ?? 'Hasil ganti hari tidak konsisten')
        );
        return;
      }
    }
    this.finishPendingDay(ctx);
  }

  /**
   * FINAL-02: satu fase gagal → catat ke log error, rollback state ke snapshot sebelum
   * perubahan hari, lalu coba ulang sekali (kalau masih ada jatah) atau batalkan hari
   * dengan selamat agar state setengah jadi tidak pernah tersimpan.
   */
  private handleDayPhaseFailure(ctx: AdvanceDayCtx, phase: number, err: unknown) {
    recordRuntimeError(
      {
        source: 'error',
        message: `Ganti hari gagal di fase ${phase}`,
        detail: err instanceof Error ? err.message : String(err),
      },
      localStorage
    );
    const tx = this.dayAdvanceTx ?? createDayAdvanceTransaction(this.state, this.pendingDayStartedAt);
    const plan = planDayAdvanceFailure(tx, phase, err);
    this.dayAdvanceTx = plan.tx;
    if (this.dayPhaseFrameToken !== 0) {
      cancelAnimationFrame(this.dayPhaseFrameToken);
      this.dayPhaseFrameToken = 0;
    }
    if (!plan.restored) {
      // Snapshot tak bisa dipulihkan (sangat jarang): jalur lama — lewati sisa fase,
      // catat ke ringkasan, lalu tetap tutup pergantian hari agar game tidak terkunci.
      ctx.events.push('Ada kendala saat pergantian hari — sebagian perubahan hari ini dilewati.');
      this.pendingDayCtxPrevDayPhase = ADVANCE_DAY_PHASE_COUNT;
      this.finishPendingDay(ctx);
      return;
    }
    this.pendingDayCtx = null;
    this.pendingDayCtxPrevDayPhase = 0;
    this.applyDayRollbackState(plan.restored);
    if (plan.action === 'retry') {
      // Coba ulang sekali dari awal transaksi pada frame berikut (render & input tetap jalan).
      this.dayPhaseFrameToken = requestAnimationFrame(() => this.retryAdvanceDayFromSnapshot());
      return;
    }
    // Rollback final: hari belum berubah, simpan kondisi valid & beri tahu pemain.
    this.isAdvancingDay = false;
    writeDayTxMarker(getDefaultSaveStorage(), plan.tx, 'rolled_back');
    this.toast('Ganti hari gagal — progres dikembalikan ke kondisi sebelumnya. Coba tidur lagi.', 'warn');
    this.save();
  }

  /** FINAL-02: ulangi ganti hari dari snapshot yang sudah dipulihkan (percobaan kedua). */
  private retryAdvanceDayFromSnapshot() {
    this.dayPhaseFrameToken = 0;
    const tx = this.dayAdvanceTx;
    if (!tx || !this.isAdvancingDay) {
      this.isAdvancingDay = false;
      return;
    }
    this.startPendingDay(this.state, tx.startedAt);
    this.stepAdvanceDay();
  }

  /** Pasang state hasil rollback ke dunia & HUD (kondisi sebelum perubahan hari). */
  private applyDayRollbackState(restored: GameState) {
    this.state = restored;
    this.ensureRoomsAligned();
    this.world.syncState(this.state);
    if (this.leftLotZone) {
      this.leftLotZone.syncGarden(enableGardenField(this.state));
      this.leftLotZone.syncShippingBin(ensureLeftLotShippingBin(this.state));
      this.leftLotZone.syncHotItem(this.state.day, this.state);
      this.leftLotZone.syncExpansion(this.state.leftLotExpansion);
    }
    this.updateHUD();
  }

  private finishPendingDay(ctx: AdvanceDayCtx) {
    try {
      // Hari 1 pertama kali selesai: beri hadiah kecil sebelum Ringkasan Malam → Pagi.
      if (this.state.day > this.pendingDayPrevDay) {
        // P4-17: kunci progres misi yang tercapai sebelum kondisi harian berubah.
        latchActiveChapterMissions(this.state, getActiveChapter(this.state));
        this.maybeAwardDay1CompletionReward();
      }
      finishAdvanceDay(ctx);
      if (this.state.day > this.pendingDayPrevDay) {
        advanceLeftLotGardenDay(this.state, this.pendingDayWasRain);
        advanceLeftLotExpansionDay(this.state, this.pendingDayPrevWeather);
        this.leftLotZone?.syncGarden(this.state.leftLotGarden);
        this.leftLotZone?.syncShippingBin(this.state.leftLotShippingBin);
        this.leftLotZone?.syncExpansion(this.state.leftLotExpansion);
        this.syncAndSave();
      }
    } catch (error) {
      if (this.dayAdvanceTx) {
        const plan = planDayAdvanceFailure(this.dayAdvanceTx, ADVANCE_DAY_PHASE_COUNT - 1, error);
        if (plan.restored) {
          this.handleDayPhaseFailure(ctx, ADVANCE_DAY_PHASE_COUNT - 1, error);
          return;
        }
      }
      this.recoveryPaused = true;
      this.saveManager.cancelPending();
      this.recoveryScreen.show('Pergantian hari belum selesai. Muat ulang dari simpanan terakhir.');
      return;
    }
    this.pendingDayCtx = null;
    this.pendingDayCtxPrevDayPhase = 0;
    this.isAdvancingDay = false;
    this.lastDayAdvanceMs = performance.now() - this.pendingDayStartedAt;
    this.dayAdvanceTx = null;
    // A journal is useful until the completed day is actually persisted.
    if (this.flushSaveNow() || this.state.testMode) clearDayTxMarker(getDefaultSaveStorage());
  }

  private leftLotGardenHost(): LeftLotGardenModalHost {
    return {
      currentState: () => this.state,
      ensureRisk: () => this.ensureRisk(),
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      toast: (msg, variant) => this.toast(msg, variant),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      syncGardenVisuals: () => this.leftLotZone?.syncGarden(this.state.leftLotGarden),
      syncShippingBinVisuals: () => this.leftLotZone?.syncShippingBin(this.state.leftLotShippingBin),
      syncExpansionVisuals: () => this.leftLotZone?.syncExpansion(this.state.leftLotExpansion),
      playGardenAnim: (kind, plotIndex, colorHex, crop) => {
        const yaw = this.leftLotZone?.playGardenActionAnim(
          kind,
          plotIndex,
          colorHex,
          this.world.playerRoot, crop
        );
        if (yaw !== null && yaw !== undefined) {
          this.controls.charFacingYaw = yaw;
        }
      },
      playExpansionAnim: (kind, plotId, colorHex) => {
        const yaw = this.leftLotZone?.playExpansionActionAnim(
          kind,
          plotId,
          colorHex,
          this.world.playerRoot
        );
        if (yaw !== null && yaw !== undefined) {
          this.controls.charFacingYaw = yaw;
        }
      },
      syncAndSave: () => this.syncAndSave(),
      refreshPhone: () => this.phone.refresh(this.state),
    };
  }

  private openBagUpgradeShop() {
    openMarketFishingShopModal(this.marketShopHost());
  }

  private leftLotBagHost(): LeftLotBagModalHost {
    return {
      currentState: () => this.state,
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      openShopModal: () => this.openBagUpgradeShop(),
      toast: (msg, variant) => this.toast(msg, variant),
      syncAndSave: () => {
        this.leftLotZone?.syncShippingBin(this.state.leftLotShippingBin);
        this.syncAndSave();
        this.phone.refresh(this.state);
      },
    };
  }

  private upgradeBag() {
    const res = upgradeBagInShop(this.state);
    if (!res.ok || !res.spec) {
      sfx.playAlert();
      this.toast(res.reason ?? 'Belum bisa upgrade Tas.', 'warn');
      return;
    }
    if (res.costPaid && res.costPaid > 0) {
      this.logBankTx(`Upgrade Tas: ${res.spec.name}`, -res.costPaid, 'belanja');
    }
    sfx.playCash();
    this.toast(`🎒 Berhasil upgrade ke ${res.spec.name} (kapasitas ${res.spec.capacity} item)!`, 'ok');
    this.syncAndSave();
    this.phone.refresh(this.state);
  }

  private leftLotFishingHost(): LeftLotFishingModalHost {
    return {
      state: this.state,
      getWeather: () => this.state.weather ?? 'sunny',
      setFishingAnimState: (phase, rarityColorHex, reelTension, catchId) => {
        if (phase !== 'idle') {
          this.controls.charFacingYaw = Math.PI / 2;
        }
        this.world.setPlayerFishingPose(phase === 'idle' ? null : phase, reelTension ?? 0);
        this.leftLotZone?.setFishingAnimState(phase, rarityColorHex, reelTension, catchId);
      },
      openBagModal: () => openLeftLotBagModal(this.leftLotBagHost()),
      openShopModal: () => this.openBagUpgradeShop(),
      toast: (msg, variant) => this.toast(msg, variant),
      syncAndSave: () => {
        this.leftLotZone?.syncShippingBin(this.state.leftLotShippingBin);
        this.syncAndSave();
        this.phone.refresh(this.state);
      },
    };
  }

  private leftLotShippingBinHost(): LeftLotShippingBinModalHost {
    return {
      currentState: () => this.state,
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      openBagModal: () => openLeftLotBagModal(this.leftLotBagHost()),
      toast: (msg, variant) => this.toast(msg, variant),
      syncAndSave: () => {
        this.leftLotZone?.syncShippingBin(this.state.leftLotShippingBin);
        this.syncAndSave();
        this.phone.refresh(this.state);
      },
    };
  }

  /** Bagian kelas yang dipakai siklus ganti hari (efek pagi, tagihan, staf, penghuni). */
  private advanceDayHost(): AdvanceDayHost {
    return {
      currentState: () => this.state,
      ensureRisk: () => this.ensureRisk(),
      ensureLaundry: () => this.ensureLaundry(),
      saveChapterCheckpoint: () => this.saveChapterCheckpoint(),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      clampRating: (delta, source) => this.clampRating(delta, source),
      adjustTenantSatisfaction: (t, delta) => this.adjustTenantSatisfaction(t, delta),
      addCariKosReview: (author, stars, text, tag) => this.addCariKosReview(author, stars, text, tag),
      pushWaSimple: (roomIdx, text, senderOverride) => this.pushWaSimple(roomIdx, text, senderOverride),
      pushWaComplaint: (roomIdx, complaint) => this.pushWaComplaint(roomIdx, complaint),
      scaleRewardByLevel: (baseRp) => this.scaleRewardByLevel(baseRp),
      recordWeeklyProgress: (kind) => this.recordWeeklyProgress(kind),
      ensureWeeklyChallenge: () => this.ensureWeeklyChallenge(),
      updateSeasonEventOnNewDay: (events) => this.updateSeasonEventOnNewDay(events),
      maybeTriggerSocialDrama: (events) => this.maybeTriggerSocialDrama(events),
      portraitImageForTenant: (t) => this.portraitImageForTenant(t),
      despawnNightGuestImmediate: () => this.world.despawnNightGuestImmediate(),
      clearGreetedStreetNpcs: () => this.greetedStreetNpcIds.clear(),
      setLaundrySpawnTimer: (seconds) => {
        this.laundrySpawnTimer = seconds;
      },
      getAvailableRoomRents: () => this.getAvailableRoomRents(),
      getExistingTenantNames: () => this.getExistingTenantNames(),
      openBankruptcyModal: (reasonTitle) => this.openBankruptcyModal(reasonTitle),
      openDaySummaryModal: (events, monthlyBillSummaryHtml) =>
        openDaySummaryModal(this.daySummaryHost(), events, monthlyBillSummaryHtml),
      syncAndSave: () => this.syncAndSave(),
    };
  }

  /** Bagian kelas yang dipakai kartu ringkasan malam → pagi. */
  private daySummaryHost(): DaySummaryModalHost {
    return {
      currentState: () => this.state,
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      maybeTriggerDilemmaOrWeeklyOrIncident: () => this.maybeTriggerDilemmaOrWeeklyOrIncident(),
      maybeShowBab6Ending: () => this.maybeShowBab6Ending(),
    };
  }

  private spendEnergy(amount: number) {
    const effective =
      this.state.starterTrait === 'cekatan' ? Math.max(1, Math.round(amount * 0.8)) : amount;
    const cur = this.state.energy ?? 100;
    this.state.energy = Math.max(0, cur - effective);
    if (this.state.energy <= 0 && !this.modalOpen) {
      const coffeePrice = this.state.testMode ? 0 : 15_000;
      const canBuy = this.state.money >= coffeePrice;
      const atHome = this.ownerRoomActive || this.ownerRoomTransitioning;
      const sleepHint = atHome
        ? 'Tinggal tidur di kasur rumah sekarang untuk memulihkan Energi 100% &amp; ganti hari.'
        : 'Pulang ke <b>Rumah Juragan</b> di seberang jalan lalu <b>tidur di kasur</b> untuk memulihkan Energi 100% &amp; ganti hari.';
      this.openModal(
        '⚡ Energi Habis (0%)!',
        `
          <div class="dialog-bubble">
            <strong>Stamina habis — saatnya pulang!</strong>
            <p style="margin:6px 0 0;font-size:13.5px;">${sleepHint} Kalau mau lanjut aktivitas hari ini, beli kopi panas dulu (${formatRupiah(coffeePrice)}).</p>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
            <button class="btn-success" id="btn-energy-coffee" ${canBuy ? '' : 'disabled'}>
              ☕ Beli Kopi Panas (+45% Energi · ${coffeePrice === 0 ? 'GRATIS · Mode Tes' : `Bayar ${formatRupiah(coffeePrice)}`})
            </button>
            <button class="btn-primary" id="btn-energy-go-home">${atHome ? '🛏️ Oke, Tidur di Kasur' : '🏠 Oke, Pulang ke Rumah Juragan'}</button>
          </div>
        `
      );
      document.getElementById('btn-energy-coffee')?.addEventListener('click', () => {
        if (this.state.money < coffeePrice) return;
        this.state.money -= coffeePrice;
        this.state.energy = 45;
        if (coffeePrice > 0) this.logBankTx('Beli Kopi Darurat (Energi Habis)', -coffeePrice, 'lainnya');
        sfx.playCash();
        this.toast('Segar lagi! +45% Energi dari kopi panas.');
        this.closeModal();
        this.syncAndSave();
      });
      document.getElementById('btn-energy-go-home')?.addEventListener('click', () => {
        sfx.playClick();
        this.closeModal();
        this.toast(
          this.ownerRoomActive || this.ownerRoomTransitioning
            ? 'Tidur di kasur rumah untuk memulihkan Energi & ganti hari ya!'
            : 'Pulang ke Rumah Juragan di seberang jalan, lalu tidur di kasur ya!'
        );
      });
    } else if (this.state.energy <= 0) {
      this.toast('Stamina habis — pulang ke Rumah Juragan di seberang jalan & tidur di kasur ya!', 'warn');
    } else if (this.state.energy <= 15) {
      this.toast('Energimu mulai tipis! Klik ☕ di kiri atas untuk beli kopi (Rp 15.000) atau pulang ke Rumah Juragan buat tidur.', 'warn');
    }
  }

  private getDailyEventsHost(): DailyEventsHost {
    return {
      state: this.state,
      world: this.world,
      ensureRisk: () => this.ensureRisk(),
      adjustReputation: (delta) => this.adjustReputation(delta),
      adjustTenantSatisfaction: (tenant, delta) => this.adjustTenantSatisfaction(tenant, delta),
      clampRating: (delta, source) => this.clampRating(delta, source),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      portraitForStreetNpc: (name) => this.portraitForStreetNpc(name),
      openRpgDialogue: (opts) => this.openRpgDialogue(opts),
      closeModal: () => this.closeModal(),
      syncAndSave: () => this.syncAndSave(),
      toast: (msg, tone) => this.toast(msg, tone),
    };
  }

  private maybeTriggerDailyDrama() {
    maybeTriggerDailyDramaDialog(this.getDailyEventsHost());
  }

  private ensureRoomsAligned() {
    // Guarantee room indices match KosWorld's fixed door/slot indices:
    // 0..2 = 101..103 (Blok A Lt.1), 3..5 = 201..203 (Blok A Lt.2), 6..8 = 301..303 (Blok B Lt.1), 9..11 = 401..403 (Blok B Lt.2)
    // Typical transactions do not change layout; keep canonical room arrays intact.
    const rooms = this.state.rooms;
    if (canonicalRoomLayout(rooms, this.state.upgrades)) return;
    const byId = new Map(rooms.map((r) => [r.id, r]));
    const needB2 = Boolean(this.state.upgrades.blok_b_lantai_2) || byId.has(401);
    const needB1 = needB2 || Boolean(this.state.upgrades.lahan_baru) || byId.has(301);
    const needA2 = needB1 || Boolean(this.state.upgrades.lantai_2) || byId.has(201);
    const ordered: RoomState[] = [];
    for (const id of [101, 102, 103]) ordered.push(byId.get(id) ?? createRoom(id, 1, 'A', id === 101, id === 103));
    if (needA2) for (const id of [201, 202, 203]) ordered.push(byId.get(id) ?? createRoom(id, 2, 'A', false, false));
    if (needB1) for (const id of [301, 302, 303]) ordered.push(byId.get(id) ?? createRoom(id, 1, 'B', false, false));
    if (needB2) for (const id of [401, 402, 403]) ordered.push(byId.get(id) ?? createRoom(id, 2, 'B', false, false));
    this.state.rooms = ordered;
  }

  syncAndSave() {
    if (!this.world) { this.save(); return; }
    // Auto-take down "TERIMA KOS" banner whenever every unlocked room is occupied; Juragan puts it back up once a room frees up!
    if (this.state.bannerInstalled && this.state.rooms.length > 0 && !this.state.rooms.some((r) => !r.tenant)) {
      this.state.bannerInstalled = false;
      this.toast('Semua kamar sudah penuh! Spanduk "TERIMA KOS" dilepas dulu — pasang lagi nanti kalau ada kamar kosong.');
    }
    // Rayakan semua tugas harian tuntas sekali per hari (flag ikut tersimpan di dailyChores).
    this.checkDailyTasksCelebration();
    const newAlumnus = syncAlumni(this.state);
    if (newAlumnus) {
      // Alumni yang baik merekomendasikan kos ke teman/kantornya: bonus reputasi kecil
      this.clampRating(0.05, 'satisfaction');
      this.toast(
        `🎓 ${newAlumnus.name} (Kamar ${newAlumnus.roomId}) pindah, tercatat sebagai alumni & merekomendasikan kos ke temannya (+0,05★).`,
        'ok'
      );
    }
    this.ensureRoomsAligned();
    this.world.syncState(this.state);
    // Inactive maps resync on entry. Do not rebuild their visuals on every transaction.
    if (this.leftLotZone && this.activeZone === 'left_lot') {
      if (this.gardenRainSync.shouldSync(this.state, true)) syncRainAutoWater(this.state);
      this.leftLotZone.syncGarden(enableGardenField(this.state));
      this.leftLotZone.syncShippingBin(ensureLeftLotShippingBin(this.state));
      this.leftLotZone.syncHotItem(this.state.day, this.state);
      this.leftLotZone.syncExpansion(this.state.leftLotExpansion);
    }
    if (this.marketZone && this.activeZone === 'market') {
      this.marketZone.syncDailyPromo(this.state.day);
    }
    this.updateHUD();
    const newMemories = collectIntroMilestones(this.state);
    if (newMemories.length) this.toast('Kenangan baru tercatat di HP Juragan → Rival & Prestasi → Cerita.');
    this.save();
    this.checkStoryMilestones();
    this.checkExpansionReminders();
  }

  /** Perayaan kecil sekali per hari saat keempat tugas harian tuntas. */
  private checkDailyTasksCelebration() {
    if (!this.started || !shouldCelebrateDailyTasks(this.state)) return;
    markDailyTasksCelebrated(this.state);
    sfx.playCheer();
    this.world.spawnYardCelebrationSparkles();
    this.toast(DAILY_TASKS_ALL_DONE_TOAST);
  }

  /** Host pengingat ekspansi & momen cerita (isi modul di `./story/storyReminders.ts`). */
  private storyReminderHost(): StoryReminderHost {
    const self = this;
    return {
      get started() {
        return self.started;
      },
      get modalOpen() {
        return self.modalOpen;
      },
      get dialogueVisible() {
        return self.dialogue.visible;
      },
      get phoneVisible() {
        return self.phone.visible;
      },
      get pakRtIntroLocked() {
        return self.pakRtIntroLocked;
      },
      get state() {
        return self.state;
      },
      kosNameOr: (fallback) => self.state.kosName || fallback,
      playerNameOr: (fallback) => self.state.player.name || fallback,
      save: () => this.save(),
      updateHUD: () => this.updateHUD(),
      toast: (msg, tone) => this.toast(msg, tone),
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      openRpgDialogue: (cfg) => this.openRpgDialogue(cfg),
      closeDialogueAndResume: () => this.closeDialogueAndResume(),
      openPhone: (tab) => this.openPhone(tab),
      setRenovasiFilter: (filter) => {
        this.phone.renovasiFilter = filter;
      },
      openSideBusinessModal: () => this.openSideBusinessModal(),
      teleportTo: (x, y, z, yaw) => this.controls.teleportTo(x, y, z, yaw),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      checkDay1IntroBeats: (sp) => this.checkDay1IntroBeats(sp),
    };
  }

  private checkExpansionReminders() {
    runExpansionReminders(this.storyReminderHost());
  }

  private checkStoryMilestones() {
    runStoryMilestones(this.storyReminderHost());
  }

  private updateHUD() {
    updateHUD(this.hudUpdateHost());
    // Papan pengumuman teras ikut pengingat paling penting hari ini (gambar ulang hanya saat berubah).
    this.world.setTerraceNotice(computeTerraceNotice(this.state));
  }

  /** Host HUD: elemen DOM, cache nilai terakhir, & aksi pill peringatan. */
  private hudUpdateHost(): HudUpdateHost {
    if (!this.hudHost) {
      this.hudHost = {
        currentState: () => this.state,
        activeZone: () => this.activeZone,
        updateLaundryServeBar: () => this.updateLaundryServeBar(),
        elements: {
          money: this.elMoney,
          day: this.elDay,
          season: this.elSeason,
          clock: this.elClock,
          phase: this.elPhase,
          rating: this.elRating,
          energyFill: this.elEnergyFill,
          phoneBadge: this.elPhoneUnreadBadge,
          objective: this.elHudObjective,
          obj: this.elObj,
          alerts: this.elHudAlerts,
          zoneBadge: this.elHudZoneBadge,
          bagBtn: this.elHudBagBtn,
          bagVal: this.elHudBagVal,
          weatherChip: this.elHudWeatherChip,
          weatherTime: this.elHudWeatherTime,
          weatherIco: this.elHudWeatherIco,
          weatherDay: this.elHudWeatherDay,
          roomsPill: this.elHudRoomsPill,
          roomsVal: this.elHudRoomsVal,
          xpBar: this.elHudXpBar,
          xpFill: this.elHudXpFill,
          xpVal: this.elHudXpVal,
          profileName: this.elHudProfileName,
          levelVal: this.elHudLevelVal,
        },
        cache: this.hudCache,
        openPhone: (tab) => this.openPhone(tab),
        toast: (msg, variant) => this.toast(msg, variant),
      };
    }
    return this.hudHost;
  }
  private startIntroCutscene() {
    runIntroCutscene({
      state: this.state,
      setPakRtIntroLocked: (locked) => {
        this.pakRtIntroLocked = locked;
      },
      setControlsEnabled: (enabled) => {
        this.controls.setEnabled(enabled);
      },
      setPlayerStartTransform: (x, y, z, yaw) => {
        this.controls.playerPos.set(x, y, z);
        this.controls.charFacingYaw = yaw;
      },
      setPlayerZ: (z) => {
        this.controls.playerPos.z = z;
      },
      setPlayerWalking: (walking) => {
        this.world.setPlayerWalking(walking);
      },
      setIntroWalkActive: (active) => {
        this.introWalkActive = active;
      },
      setIntroCinState: (active, elapsed, doneCb) => {
        this.introCinActive = active;
        if (elapsed !== undefined) this.introCamElapsed = elapsed;
        if (doneCb !== undefined) this.introCinDoneCb = doneCb;
      },
      clampRating: (delta, source) => this.clampRating(delta, source),
      logBankTx: (desc, amount, category) => this.logBankTx(desc, amount, category),
      save: () => this.save(),
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      toast: (msg, kind) => this.toast(msg, kind),
      startPakRtIntro: (onArrive) => this.world.startPakRtIntro(onArrive),
      showStoryPrologue: () => this.showStoryPrologue(),
    });
  }

  private showStoryPrologue() {
    const pakRtPortrait: QuaterniusCharOptions = {
      gender: 'male',
      outfitStyle: 'batik',
      skinColor: 0xd9a074,
      hairColor: 0x334155,
      shirtColor: 0x7c2d12,
      pantsColor: 0x1e293b,
      accessory: 'peci',
    };
    this.openRpgDialogue({
      speakerName: 'Pak RT Hendra',
      speakerRole: 'Ketua RT 04 · Prolog Cerita',
      portrait: pakRtPortrait,
      text: buildPakRtPrologueText(this.state.player.name),
      onClose: () => this.skipPrologueFlow(),
      choices: [
        {
          label: 'Tentukan Nama Kosan Sekarang',
          sublabel: 'Nama kos akan langsung terpasang di papan gerbang depan',
          tone: 'success',
          onSelect: () => {
            this.closeModal();
            this.openKosNameIntroModal(pakRtPortrait);
          },
        },
      ],
    });
  }

  /** Lewati seluruh dialog pembuka Hari 1 → langsung mulai tur HUD. */
  private skipPrologueFlow() {
    this.finishIntroPrologue(true);
  }

  /** Intro selesai atau dilewati: jalur tunggal, pesan panduan & save hanya sekali. */
  private finishIntroPrologue(skipped: boolean) {
    if (!this.pakRtIntroLocked) return;
    this.clearVillageCinematic();
    if (!this.state.kosName) this.state.kosName = 'Kos Berkah';
    ensureStoryProgress(this.state).prologueSeen = true;
    this.pakRtIntroLocked = false;
    document.body.classList.remove('cutscene-locked');
    this.closeModal();
    this.controls.setEnabled(true);
    this.controls.syncCameraImmediate(this.state);
    this.world.sendPakRtAway(() => {});
    if (!skipped) {
      sfx.playBell();
      this.world.playPlayerGesture('celebrate', 1.0);
      this.showChapterBanner('BAB 1', 'WARISAN KOS TERBENGKALAI');
    }
    this.pushWaSimple(-1,
      'Selamat pulang! Mulai dari sapu halaman, perbaiki lampu Kamar 103, lalu sambut calon penghuni. Kalau lelah, beristirahatlah di Rumah Juragan. Jelajahi kebun, danau, serta pasar saat siap; cek jam buka ruko.',
      { name: 'Pak RT Hendra', role: 'Ketua RT 04 · Panduan Hari 1' });
    this.save();
    this.startHudOnboardingTour();
  }

  private openKosNameIntroModal(pakRtPortrait: QuaterniusCharOptions) {
    this.openModal(
      'Beri Nama Kosanmu',
      `
      <div style="text-align:left;padding:4px 0;">
        <p style="font-size:13.5px;color:#44403c;line-height:1.5;margin-bottom:12px;">
          Pak RT Hendra menunggu papan nama kosanmu dipasang di gerbang depan. Mau dinamai apa kosan ini?
        </p>
        <input id="intro-kos-name-input" type="text" maxlength="20"
          value="${escapeHtml(this.state.kosName || 'Kos Berkah')}"
          placeholder="Contoh: Kos Harmoni / Kos Sejahtera"
          style="width:100%;padding:11px 13px;border-radius:12px;border:2px solid #d6d3d1;font-size:15px;font-weight:700;margin-bottom:12px;" />
        <button id="btn-confirm-intro-kos" class="btn-primary" style="width:100%;">
          Pasang Nama Kosan!
        </button>
      </div>
      `
    );
    const inp = document.getElementById('intro-kos-name-input') as HTMLInputElement | null;
    inp?.focus();
    inp?.select();
    const confirm = () => {
      const chosen = (inp?.value || '').trim().slice(0, 20) || 'Kos Berkah';
      this.state.kosName = chosen;
      this.world.syncState(this.state);
      this.save();
      sfx.playCash();
      this.world.playPakRtGesture('celebrate', 1.3);
      this.world.playPlayerGesture('nod', 0.9);
      this.closeModal();
      this.toast(`Papan nama "${chosen}" terpasang di gerbang depan!`, 'ok');
      this.showPakRtNameReaction(chosen, pakRtPortrait);
    };
    document.getElementById('btn-confirm-intro-kos')?.addEventListener('click', confirm, { once: true });
    inp?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') confirm();
    });
  }

  private showPakRtNameReaction(chosenName: string, pakRtPortrait: QuaterniusCharOptions) {
    const finishPakRtIntro = () => {
      sfx.playClick();
      this.closeModal();
      this.controls.setEnabled(false);
      this.startVillageCinematic();
    };

    this.openRpgDialogue({
      speakerName: 'Pak RT Hendra',
      speakerRole: 'Ketua RT 04 · Kenal lingkungan',
      portrait: pakRtPortrait,
      text: buildPakRtNameReactionText(chosenName, this.state.player.name, this.state.starterTrait, !isReducedMotionActive()),
      onClose: () => this.skipPrologueFlow(),
      choices: [
        {
          label: isReducedMotionActive() ? 'Terima kasih, Pak!' : 'Boleh, Pak. Kenalkan lingkungan sekitar.',
          sublabel: 'Lihat kebun, danau, dan pasar',
          tone: 'success',
          onSelect: finishPakRtIntro,
        },
      ],
    });
  }

  private clearVillageCinematic(): void {
    if (!this.villageCinematic) return;
    this.villageCinematic.dispose();
    this.villageCinematic = null;
    this.renderer.shadowMap.needsUpdate = true;
    this.aaResetPending = true;
    this.controls.syncCameraImmediate(this.state);
    sfx.updateAmbience(0, this.state.timeOfDay, this.state.weather ?? 'sunny', false, false, 'grass');
  }

  private startVillageCinematic(): void {
    const done = (failed = false) => {
      this.clearVillageCinematic();
      if (!this.disposed && this.pakRtIntroLocked) {
        this.world.playPlayerGesture('wave', 1.2);
        if (failed) {
          this.openRpgDialogue({
            speakerName: 'Pak RT Hendra',
            speakerRole: 'Ketua RT 04',
            text: 'Di belakang kos ada kebun. Ada juga danau untuk memancing dan Pasar RT 04 untuk berbelanja. Jelajahi saat siap, ya!',
            choices: [{ label: 'Terima kasih, Pak!', onSelect: () => this.showIntroClosingMonologue() }],
            onClose: () => this.skipPrologueFlow(),
          });
        } else this.showIntroClosingMonologue();
      }
    };
    if (isReducedMotionActive()) { done(); return; }
    if (this.villageCinematic) return;
    this.villageCinematic = new VillageCinematic({
      camera: this.camera,
      renderer: this.renderer,
      load: async (zone) => {
        if (zone === 'kos') return { scene: this.world.scene, update: (dt) => this.world.updatePlayerRigOnly(dt) };
        await this.buildSideZone(zone);
        if (this.disposed || !this.villageCinematic) return null;
        const preview = zone === 'left_lot' ? this.leftLotZone : this.marketZone;
        if (!preview) return null;
        if (zone === 'left_lot') this.leftLotZone?.syncGarden(this.state.leftLotGarden);
        else this.marketZone?.syncDailyPromo(this.state.day);
        preview.syncLighting(this.state.timeOfDay, this.state.weather ?? 'sunny', this.state.day);
        this.world.applySharedEnvironmentTo(preview.scene, this.state.timeOfDay, this.state.weather ?? 'sunny');
        return { scene: preview.scene, update: (dt) => preview.update(dt) };
      },
      ambience: (dt, zone) => sfx.updateAmbience(dt, this.state.timeOfDay,
        this.state.weather ?? 'sunny', false, false, 'grass', 1, 1, zone),
      onDone: done,
    });
    this.villageCinematic.start();
  }

  private getKosAttractivenessDelayFactor(): number {
    // Rumusnya murni di `sideBusinessAudit.ts` (dipakai Laundry, calon penghuni, & evaluasi).
    return computeKosAttractivenessDelayFactor(this.state);
  }

  private tickOjolTimeout() {
    const ojol = this.state.ojolOrder;
    if (!ojol || !ojol.active || ojol.placedAtDoor) return;
    if (ojol.arrivedDay === undefined || ojol.arrivedHour === undefined) {
      ojol.arrivedDay = this.state.day;
      ojol.arrivedHour = this.state.timeOfDay;
      return;
    }
    const waitedHours =
      (this.state.day - ojol.arrivedDay) * 24 +
      (this.state.timeOfDay - ojol.arrivedHour);
    if (waitedHours < 3 || this.modalOpen || this.dialogue.visible) return;

    const rm = this.state.rooms[ojol.roomIndex];
    const tenantName = ojol.tenantName || rm?.tenant?.name || 'Anak Kos';
    const itemLabel = ojol.itemLabel || 'Paket';
    const refund = ojol.price ?? (ojol.orderType === 'food' ? 35000 : 85000);
    const wasPickedUp = ojol.pickedUp;

    ojol.active = false;
    ojol.pickedUp = false;
    ojol.placedAtDoor = false;
    ojol.notifiedViaWa = false;

    this.state.money = Math.max(0, this.state.money - refund);
    this.logBankTx(`Ganti Rugi ${itemLabel} (${tenantName})`, -refund, 'lainnya');
    this.clampRating(-0.12);
    if (rm?.tenant) {
      this.adjustTenantSatisfaction(rm.tenant, -12);
      const hr = Math.floor(this.state.timeOfDay);
      const mn = Math.floor((this.state.timeOfDay - hr) * 60);
      const timeLabel = `${String(hr).padStart(2, '0')}.${String(mn).padStart(2, '0')}`;
      this.state.whatsappMessages ??= [];
      this.state.whatsappMessages.push({
        id: `wa_ojol_missed_${Date.now()}`,
        roomIndex: ojol.roomIndex,
        roomId: rm.id,
        senderName: tenantName,
        senderRole: rm.tenant.archetypeLabel || 'Anak Kos',
        avatarUrl: this.portraitImageForTenant(rm.tenant),
        day: this.state.day,
        timeLabel,
        text: wasPickedUp
          ? `Juragan, ${itemLabel} saya udah diambil dari kurir kok nggak dianter ke kamar sampai > 3 jam?! Saya minta ganti rugi ${formatRupiah(refund)} ya 😠`
          : `Juragan! ${itemLabel} saya ditungguin kurir > 3 jam nggak diambil-ambil sampai kurirnya pulang lagi! Tolong ganti rugi ${formatRupiah(refund)} ya 😠`,
        read: false,
      });
    }
    sfx.playAlert();
    this.toast(
      `⚠️ Kurir Ojol pulang karena > 3 jam tidak diurus! ${tenantName} ngomel & kamu ganti rugi ${formatRupiah(refund)} (-0,12★).`,
      'danger'
    );
    this.syncAndSave();
  }

  private tickProspectiveArrival(dt: number) {
    // Anti-numpuk: ALWAYS at most 1 prospective tenant at the gate at a time!
    if (this.state.prospectiveTenant) {
      if (this.state.prospectiveArrivedDay === undefined || this.state.prospectiveArrivedHour === undefined) {
        this.state.prospectiveArrivedDay = this.state.day;
        this.state.prospectiveArrivedHour = this.state.timeOfDay;
      }
      const waitedHours =
        (this.state.day - this.state.prospectiveArrivedDay) * 24 +
        (this.state.timeOfDay - this.state.prospectiveArrivedHour);
      if (waitedHours >= 3 && !this.modalOpen && !this.dialogue.visible) {
        const leftName = this.state.prospectiveTenant.name;
        this.state.prospectiveTenant = null;
        this.state.prospectiveArrivedDay = undefined;
        this.state.prospectiveArrivedHour = undefined;
        this.clampRating(-0.15);
        sfx.playAlert();
        this.toast(`⚠️ ${leftName} pulang karena menunggu > 3 jam tidak dilayani! Rating kos turun -0,15★.`, 'warn');
        this.prospectiveSpawnTimer = (26 + Math.random() * 10) * this.getKosAttractivenessDelayFactor();
        this.syncAndSave();
        return;
      }
      this.prospectiveSpawnTimer = (26 + Math.random() * 10) * this.getKosAttractivenessDelayFactor();
      return;
    }
    // Day 1: wait until Kamar 103 lamp is fixed before daytime arrivals start
    if (this.state.day === 1 && this.state.tenantsServed === 0) {
      let hasBrokenLamp = false;
      for (let i = 0; i < this.state.rooms.length; i++) {
        if (this.state.rooms[i].lampBroken) {
          hasBrokenLamp = true;
          break;
        }
      }
      if (hasBrokenLamp) return;
    }
    // Hari 2+: calon penyewa hanya datang siang–malam (12.00–21.00) agar pagi bebas urus Lahan Usaha;
    // Hari 1 / belum terima penghuni pertama tetap boleh datang sejak 08.00.
    if (!isProspectiveArrivalWindowOpen(this.state.day, this.state.timeOfDay, this.state.tenantsServed)) return;
    let hasReadyRoom = false;
    for (let i = 0; i < this.state.rooms.length; i++) {
      const room = this.state.rooms[i];
      if (!room.tenant && roomHasBed(room)) {
        hasReadyRoom = true;
        break;
      }
    }
    if (!hasReadyRoom) return;

    const risk = this.ensureRisk();
    const arrivalRate = getProspectiveArrivalRateMultiplierValues(
      this.state.promoDiscountActive,
      this.state.bannerInstalled,
      risk.badReviewPenaltyUntilDay,
      this.state.day
    );
    this.prospectiveSpawnTimer -= dt * arrivalRate;
    if (this.prospectiveSpawnTimer <= 0) {
      const sp = ensureStoryProgress(this.state);
      const nextNamed =
        this.state.day > 1 && sp.namedArcProspectDay !== this.state.day
          ? pickNextNamedArcForChapter(this.state)
          : null;
      if (nextNamed) {
        sp.namedArcProspectDay = this.state.day;
        this.state.prospectiveTenant = createNamedArcTenant(nextNamed, this.getAvailableRoomRents());
        this.state.prospectiveArrivedDay = this.state.day;
        this.state.prospectiveArrivedHour = this.state.timeOfDay;
        this.prospectiveSpawnTimer = (26 + Math.random() * 10) * this.getKosAttractivenessDelayFactor();
        sfx.playBell();
        this.toast(
          `⭐ Calon anak kos spesial (${this.state.prospectiveTenant.name} — ${CHARACTER_ARCS[nextNamed].roleLabel}) mendekati gerbang depan!`
        );
        this.syncAndSave();
        return;
      }
      const hasACRoom = this.state.rooms.some((r) => !r.tenant && Boolean(r.furniture.ac));
      this.state.prospectiveTenant = generateProspectiveTenant(
        hasACRoom,
        this.getAvailableRoomRents(),
        this.getExistingTenantNames(),
        getHighestAvailableRoomClass(this.state.rooms)
      );
      this.state.prospectiveArrivedDay = this.state.day;
      this.state.prospectiveArrivedHour = this.state.timeOfDay;
      this.prospectiveSpawnTimer = (26 + Math.random() * 10) * this.getKosAttractivenessDelayFactor();
      sfx.playBell();
      this.toast(`Calon anak kos baru (${this.state.prospectiveTenant.name}) berjalan mendekati gerbang depan!`);
      this.syncAndSave();
    }
  }

  private scheduleFirstProspectiveAfterLamp() {
    if (
      this.firstProspectScheduled ||
      this.state.prospectiveTenant ||
      this.state.tenantsServed > 0 ||
      this.state.rooms.some((r) => r.tenant !== null)
    ) {
      return;
    }
    this.firstProspectScheduled = true;
    window.setTimeout(() => {
      if (this.state.prospectiveTenant) return;
      const hasACRoom = this.state.rooms.some((r) => !r.tenant && Boolean(r.furniture.ac));
      this.state.prospectiveTenant = generateProspectiveTenant(hasACRoom, this.getAvailableRoomRents());
      this.state.prospectiveArrivedDay = this.state.day;
      this.state.prospectiveArrivedHour = this.state.timeOfDay;
      sfx.playBell();
      this.toast(`Calon anak kos pertama (${this.state.prospectiveTenant.name}) berjalan mendekati gerbang depan!`);
      this.syncAndSave();
    }, 3500);
  }

  private showIntroClosingMonologue() {
    const p = this.state.player;
    const portraitImage =
      p.gender === 'female'
        ? './portraits/pemilik_wanita.jpg'
        : './portraits/pemilik_pria.jpg';
    this.openRpgDialogue({
      speakerName: p.name,
      speakerRole: `Pemilik ${this.state.kosName || 'Kos Berkah'}`,
      portraitImage,
      portrait: {
        gender: p.gender,
        outfitStyle: p.outfitStyle,
        skinColor: p.skinColor,
        hairColor: p.hairColor,
        shirtColor: p.shirtColor,
        pantsColor: p.pantsColor,
        accessory: p.accessory,
        isIbuKos: Boolean(p.useIbuKosModel),
      },
      text: buildIntroClosingMonologueText(this.state.kosName || 'Kos Berkah', this.state.introNarrative?.motivation),
      onClose: () => this.skipPrologueFlow(),
      choices: [
        {
          label: 'Ayo Mulai Kelola Kosan!',
          sublabel: 'Mulai Bab 1: Warisan Kos Terbengkalai',
          tone: 'success',
          onSelect: () => {
            this.finishIntroPrologue(false);
          },
        },
      ],
    });
  }

  startHudOnboardingTour(force = false) {
    if (document.getElementById('hud-tour-backdrop')) return;
    if (!force) {
      try {
        if (localStorage.getItem('juragan_kos_hud_tour_v2') === '1') return;
      } catch {
        // ignore
      }
    }
    const steps = HUD_TOUR_STEPS;

    let idx = 0;
    let highlighted: HTMLElement | null = null;
    const clearHighlight = () => {
      if (highlighted) {
        setHudTourHighlight(highlighted, false);
        highlighted = null;
      }
    };

    const backdrop = document.createElement('div');
    backdrop.id = 'hud-tour-backdrop';
    document.body.appendChild(backdrop);
    document.body.classList.add('hud-tour-active');
    this.hudTourOpen = true;
    this.controls.setEnabled(false);

    const finish = (completed: boolean) => {
      clearHighlight();
      backdrop.remove();
      document.body.classList.remove('hud-tour-active');
      this.hudTourOpen = false;
      this.controls.setEnabled(true);
      try {
        localStorage.setItem('juragan_kos_hud_tour_v2', '1');
      } catch {
        // ignore
      }
      if (completed) this.maybeAwardTutorialReward();
      if (
        (this.state.story?.claimedChapters?.length ?? 0) === 0 &&
        (this.state.trashSpots.some((t) => t.active) || this.state.rooms.some((r) => r.lampBroken))
      ) {
        this.toast('Langkah pertama: bersihkan sampah di halaman/teras, lalu masuk Kamar 103 (kanan) untuk perbaiki lampu!');
      }
    };

    const renderStep = () => {
      clearHighlight();
      const s = steps[idx];
      const target = document.querySelector<HTMLElement>(s.selector);
      if (target) {
        highlighted = target;
        setHudTourHighlight(target, true);
      }
      const isLast = idx === steps.length - 1;
      backdrop.classList.toggle('hud-tour-card-top', s.cardPlacement === 'top');
      backdrop.innerHTML = renderHudTourCard(s, idx, steps.length);
      document.getElementById('hud-tour-skip')?.addEventListener('click', () => {
        sfx.playClick();
        finish(false);
      });
      document.getElementById('hud-tour-next')?.addEventListener('click', () => {
        sfx.playClick();
        if (isLast) finish(true);
        else {
          idx++;
          renderStep();
        }
      });
    };

    renderStep();
  }

  /** Hadiah kecil sekali saja ketika pemain menuntaskan tur HUD/HP (UX-12). */
  private maybeAwardTutorialReward(): void {
    const storage = defaultGuideStorage();
    if (!storage || isTutorialRewardClaimed(storage)) return;
    const res = claimTutorialReward(this.state, storage);
    if (!res.granted) return;
    this.logBankTx('Hadiah Menyelesaikan Tutorial', res.money, 'lainnya');
    sfx.playCash();
    this.world.playPlayerGesture('celebrate', 1.0);
    this.world.spawnPlayerFeedback('sparkle');
    this.toast(`🎁 Hadiah tutorial: +${formatRupiah(res.money)} & +${res.energy}⚡ Energi!`, 'ok');
    this.updateHUD();
    this.save();
  }

  /** Hadiah kecil sekali saja saat pemain menyelesaikan Hari 1 (alur 10 menit pertama). */
  private maybeAwardDay1CompletionReward(): void {
    const storage = defaultGuideStorage();
    if (!storage) return;
    const res = claimDay1CompletionReward(this.state, storage);
    if (!res.granted) return;
    this.logBankTx('Hadiah Selesai Hari Pertama', res.money, 'lainnya');
    sfx.playCash();
    this.toast(
      `🎁 Hari 1 selesai! Bonus +${formatRupiah(res.money)} & +${res.energy}⚡ Energi — target Hari 2 ada di Ringkasan!`,
      'ok'
    );
  }

  /** Host modal panduan onboarding (penjelasan sewa/utang & fitur baru terbuka). */
  private onboardingGuideModalHost(): OnboardingGuideHost {
    return {
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      openPhone: (tab) => this.openPhone(tab),
      openSideBusinessModal: () => this.openSideBusinessModal(),
    };
  }

  /** UI lain (modal/dialog/HP/foto/tur HUD) sedang terbuka? */
  private onboardingUiBusy(): boolean {
    return (
      this.modalOpen ||
      this.dialogue.visible ||
      this.phone.visible ||
      this.photoModeActive ||
      this.titleScreenFrozen ||
      this.pakRtIntroLocked ||
      this.introCinActive ||
      this.zoneTransitioning ||
      this.isSleepingWalk ||
      document.getElementById('hud-tour-backdrop') !== null
    );
  }

  /** Transisi tahap tutorial penghuni pertama (idle → greet → place → done). */
  private syncFirstTenantTutorial(
    storage: NonNullable<ReturnType<typeof defaultGuideStorage>>
  ): void {
    const stage = getFirstTenantTutorialStage(storage);
    if (shouldStartFirstTenantTutorial(this.state, stage)) {
      setFirstTenantTutorialStage(storage, 'greet');
      this.onboardingGuideDismissedStage = null;
      return;
    }
    if (stage === 'greet' || stage === 'place') {
      if (hasFirstTenant(this.state)) {
        setFirstTenantTutorialStage(storage, 'done');
        this.removeOnboardingGuideCard();
      } else if (!this.state.prospectiveTenant) {
        setFirstTenantTutorialStage(storage, 'idle');
        this.removeOnboardingGuideCard();
      }
    }
  }

  /** Tampilkan kartu spotlight tutorial penghuni pertama (tanpa memblokir kontrol). */
  private syncFirstTenantTutorialCard(stage: 'greet' | 'place'): void {
    if (this.onboardingGuideDismissedStage === stage) {
      if (this.onboardingGuideCardStage) this.removeOnboardingGuideCard();
      return;
    }
    if (
      this.onboardingGuideCardStage === stage &&
      document.getElementById('onboarding-guide-backdrop')
    ) {
      return;
    }
    this.removeOnboardingGuideCard();
    this.onboardingGuideCardStage = stage;
    const backdrop = document.createElement('div');
    backdrop.id = 'onboarding-guide-backdrop';
    backdrop.innerHTML = renderFirstTenantGuideCard(stage, readyRoomIds(this.state));
    document.body.appendChild(backdrop);
    setHudTourHighlight(this.elHudObjective, true);
    document.getElementById('btn-onboarding-guide-skip')?.addEventListener('click', () => {
      sfx.playClick();
      const storage = defaultGuideStorage();
      if (storage) setFirstTenantTutorialStage(storage, 'done');
      this.onboardingGuideDismissedStage = null;
      this.removeOnboardingGuideCard();
    });
    document.getElementById('btn-onboarding-guide-next')?.addEventListener('click', () => {
      sfx.playClick();
      this.onboardingGuideDismissedStage = stage;
      if (stage === 'place') {
        const storage = defaultGuideStorage();
        if (storage) setFirstTenantTutorialStage(storage, 'done');
      }
      this.removeOnboardingGuideCard();
    });
  }

  /** Hapus kartu tutorial penghuni pertama & lepas sorotan HUD. */
  private removeOnboardingGuideCard(): void {
    document.getElementById('onboarding-guide-backdrop')?.remove();
    setHudTourHighlight(this.elHudObjective, false);
    this.onboardingGuideCardStage = null;
  }

  /** Cek berkala (tiap 0,5 dtk): tutorial, penjelasan sewa/utang, & fitur baru terbuka. */
  private maybeShowOnboardingGuide(): void {
    if (!this.started || this.disposed) return;
    const storage = defaultGuideStorage();
    if (!storage) return;

    // Tur HP selesai (bukan dilewati) → beri hadiah tutorial sekali saja.
    if (!isTutorialRewardClaimed(storage) && hasCompletedPhoneTour(storage)) {
      this.maybeAwardTutorialReward();
    }

    this.syncFirstTenantTutorial(storage);

    if (this.onboardingUiBusy()) {
      if (this.onboardingGuideCardStage) this.removeOnboardingGuideCard();
      return;
    }
    const firstStage = getFirstTenantTutorialStage(storage);
    if (firstStage === 'greet' || firstStage === 'place') {
      this.syncFirstTenantTutorialCard(firstStage);
    } else if (this.onboardingGuideCardStage) {
      this.removeOnboardingGuideCard();
    }

    // Modal penjelasan hanya saat kartu tutorial tidak sedang tampil.
    if (this.onboardingGuideCardStage) return;
    if (shouldShowRentCycleGuide(this.state, storage)) {
      markRentCycleGuideSeen(storage);
      showRentCycleGuideModal(this.onboardingGuideModalHost());
      return;
    }
    if (shouldShowDebtGuide(this.state, 'minus', storage)) {
      markDebtGuideSeen(storage, 'minus');
      showDebtGuideModal(this.onboardingGuideModalHost(), 'minus');
      return;
    }
    if (shouldShowDebtGuide(this.state, 'loan', storage)) {
      markDebtGuideSeen(storage, 'loan');
      showDebtGuideModal(this.onboardingGuideModalHost(), 'loan');
      return;
    }
    const nowMs = performance.now();
    if (nowMs - this.lastFeatureGuideCheckAt < 1500) return;
    this.lastFeatureGuideCheckAt = nowMs;
    const feature = nextPendingFeatureGuide(this.state, storage);
    if (feature) {
      markFeatureGuideSeen(storage, feature.id);
      showFeatureGuideModal(this.onboardingGuideModalHost(), feature);
    }
  }

  private openPauseMenu() {
    if (this.photoModeActive) this.exitPhotoMode(false);
    this.setCameraPanelOpen(false);
    this.modalOpen = true;
    this.controls.setEnabled(false);
    const info = pauseMenuText({
      day: this.state.day,
      level: getCurrentPlayerLevel(this.state),
      rating: this.state.rating,
      money: this.state.money,
      testMode: Boolean(this.state.testMode),
      lastSavedClockText: this.lastSavedClockText,
      lastSavedAtMs: this.lastSavedAtMs || undefined,
    });
    const muteBtn = document.getElementById('btn-pause-mute');
    if (muteBtn) {
      const muted = sfx.settings.muted;
      muteBtn.textContent = muted ? '🔇' : '🔊';
      muteBtn.classList.toggle('muted', muted);
      muteBtn.setAttribute('aria-pressed', String(muted));
    }
    const elDay = document.getElementById('pause-stat-day');
    const elLvl = document.getElementById('pause-stat-lvl');
    const elMoney = document.getElementById('pause-stat-money');
    if (elDay) elDay.textContent = info.day;
    if (elLvl) elLvl.textContent = info.level;
    if (elMoney) elMoney.textContent = info.money;
    this.elPauseSaveNote.textContent = info.saveNote;
    document.getElementById('btn-pause-exit-test')?.classList.toggle('hidden', !info.showExitTest);
    this.elPauseOverlay.classList.remove('hidden');
    sfx.setDucking(false);
    sfx.setGamePaused(true);
  }

  private closePauseMenu() {
    this.elPauseOverlay.classList.add('hidden');
    this.modalOpen = false;
    if (this.started) this.controls.setEnabled(true);
    this.timer.update();
    this.lastRenderTime = 0;
    this.lastPlayerInputAt = performance.now();
    sfx.setGamePaused(false);
    sfx.setDucking(false);
  }

  private returnToMainMenu() {
    if (this.photoModeActive) this.exitPhotoMode(false);
    this.setCameraPanelOpen(false);
    this.started = false;
    this.titleScreenFrozen = false;
    this.titleBootFramesLeft = 1;
    this.modalOpen = false;
    this.elPauseOverlay.classList.add('hidden');
    this.controls.clearWalkTarget();
    this.controls.setEnabled(false);
    sfx.setGamePaused(true);
    sfx.setDucking(true);
    this.hasExistingSave = true;
    syncReturnToTitleDom(this.state, this.elStartOverlay);
    // Kembalikan refleksi sunset layar judul (cache hit di ProceduralEnvMap) untuk mode Lite juga.
    window.setTimeout(() => {
      if (!this.started) {
        this.rebuildEnvironmentMap();
        if (this.titleScreenFrozen) this.renderScene();
      }
    }, 120);
    if (this.ownerRoomActive || this.ownerRoomTransitioning) this.exitOwnerRoomImmediate();
  }

  private expandedStoryLevels = new Set<number>();
  private storyFilterTab: 'active' | 'done' | 'all' = 'active';

  private getStoryEpisodesHost(): StoryEpisodesHost {
    return {
      getState: () => this.state,
      openRpgDialogue: (opts) => this.openRpgDialogue(opts),
      openModal: (title, bodyHtml) => this.openModal(title, bodyHtml),
      closeModal: () => this.closeModal(),
      openStoryChaptersModal: () => this.openStoryChaptersModal(),
      clampRating: (delta) => this.clampRating(delta),
      adjustReputation: (delta) => this.adjustReputation(delta),
      adjustTenantSatisfaction: (tenant, delta) => this.adjustTenantSatisfaction(tenant, delta),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      spawnPlayerFeedback: (kind) => this.world.spawnPlayerFeedback(kind),
      toast: (msg, tone) => this.toast(msg, tone),
      save: () => this.save(),
      syncAndSave: () => this.syncAndSave(),
    };
  }

  private openRivalSomadVisitDialogue() {
    openRivalSomadVisitDialog(this.getStoryEpisodesHost());
  }

  private openBuDewiStoryEpisode(ep: number) {
    openBuDewiStoryEpisodeDialog(this.getStoryEpisodesHost(), ep);
  }

  private openKangUjangStoryEpisode(ep: number) {
    openKangUjangStoryEpisodeDialog(this.getStoryEpisodesHost(), ep);
  }

  private openMbakRiniStoryEpisode(ep: number) {
    openMbakRiniStoryEpisodeDialog(this.getStoryEpisodesHost(), ep);
  }

  private openPakRtStoryEpisode(ep: number) {
    openPakRtStoryEpisodeDialog(this.getStoryEpisodesHost(), ep);
  }

  private openNpcGiftDialogue(npcId: VillageNpcId) {
    const meta: Record<
      VillageNpcId,
      { name: string; role: string; portrait: QuaterniusCharOptions & { isPakRt?: boolean } }
    > = {
      bu_dewi: {
        name: 'Bu Dewi',
        role: 'Pemilik Warung Pecel',
        portrait: {
          gender: 'female',
          outfitStyle: 'batik',
          accessory: 'none',
          skinColor: 0xe6b89c,
          hairColor: 0x1c1917,
          shirtColor: 0xd97706,
          pantsColor: 0x1e293b,
          customGlbUrl: './models/smooth/bu-dewi.glb',
        },
      },
      kang_ujang: {
        name: 'Kang Ujang',
        role: 'Staf Penjaga Kos',
        portrait: {
          gender: 'male',
          outfitStyle: 'polo',
          accessory: 'cap',
          skinColor: 0xd69e72,
          hairColor: 0x1c1917,
          shirtColor: 0x15803d,
          pantsColor: 0x1e293b,
        },
      },
      mbak_rini: {
        name: 'Mbak Rini',
        role: 'Staf Laundry Kos',
        portrait: {
          gender: 'female',
          outfitStyle: 'polo',
          accessory: 'none',
          skinColor: 0xe6b89c,
          hairColor: 0x1c1917,
          shirtColor: 0x0284c7,
          pantsColor: 0x1e293b,
        },
      },
      pak_rt: {
        name: 'Pak RT Hendra',
        role: 'Ketua RT 04',
        portrait: {
          gender: 'male',
          outfitStyle: 'batik',
          accessory: 'glasses',
          skinColor: 0xd69e72,
          hairColor: 0x334155,
          shirtColor: 0x475569,
          pantsColor: 0x1e293b,
          isPakRt: true,
        },
      },
    };
    const info = meta[npcId];
    openNpcGiftDialog(this.getStoryEpisodesHost(), npcId, info.name, info.role, info.portrait);
  }

  private openChapterCelebrationDialogue(chapterId: number) {
    openChapterCelebrationDialog(this.getStoryEpisodesHost(), chapterId);
  }

  private openEpilogueEndingModal() {
    openEpilogueEndingDialog(this.getStoryEpisodesHost());
  }

  getStoryFilterTab(): 'active' | 'done' | 'all' {
    return this.storyFilterTab;
  }

  setStoryFilterTab(tab: 'active' | 'done' | 'all') {
    this.storyFilterTab = tab;
  }

  isStoryLevelExpanded(id: number): boolean {
    return this.expandedStoryLevels.has(id);
  }

  toggleStoryLevelExpanded(id: number) {
    if (this.expandedStoryLevels.has(id)) this.expandedStoryLevels.delete(id);
    else this.expandedStoryLevels.add(id);
  }

  /** Animasi selebrasi + efek uang saat bonus level diklaim. */
  celebrateChapterReward() {
    this.world.playPlayerGesture('celebrate', 1.3);
    this.world.spawnPlayerFeedback('cash');
  }

  /** Setelah klaim level: ending epilog, dialog selebrasi bab, atau buka ulang modal. */
  afterChapterClaim(chapterId: number) {
    const sp = ensureStoryProgress(this.state);
    if (chapterId === 15 && !sp.epilogueSeen) {
      this.openEpilogueEndingModal();
    } else if ([3, 10, 13, 20].includes(chapterId) && !(sp.celebratedChapters || []).includes(chapterId)) {
      this.openChapterCelebrationDialogue(chapterId);
    } else {
      this.openStoryChaptersModal();
    }
  }

  private openStoryChaptersModal(filter?: 'active' | 'done' | 'all') {
    openStoryChaptersModal(this, filter);
  }

  private openTenantSideStory(roomIndex: number, storyId: string) {
    const room = this.state.rooms[roomIndex];
    const t = room?.tenant;
    const def = TENANT_SIDE_STORIES.find((s) => s.id === storyId);
    if (!room || !t || !def) return;
    const sp = ensureStoryProgress(this.state);
    const originalState = this.state;
    if (!getAvailableSideStoriesForTenant(sp.completedSideStories, t, sp.sideStoryChoices).includes(def)
      || (t.lastSideStoryDay ?? -1) >= this.state.day || this.ensureDailySideStoryTopics().ids.has(def.id)) return;
    // Mark topic as discussed today & set per-tenant daily cooldown immediately so the same topic never repeats today!
    this.ensureDailySideStoryTopics().ids.add(def.id);
    t.lastSideStoryDay = this.state.day;
    this.save();
    this.openRpgDialogue({
      speakerName: t.name,
      speakerRole: `Cerita Pribadi · ${def.title}`,
      portrait: this.portraitForTenant(t),
      portraitImage: this.portraitImageForTenant(t),
      text: def.intro(t.name, room.id),
      choices: [
        {
          label: def.optionA.label,
          sublabel: def.optionA.sublabel,
          tone: 'success',
          disabled: (def.optionA.cost ?? 0) > this.state.money,
          onSelect: () => {
            if (this.state !== originalState || this.state.rooms[roomIndex]?.tenant !== t
              || this.state.money < (def.optionA.cost ?? 0)
              || !completeSideStoryChoice(this.state, room.id, t, def.id, 'A')) return;
            if (def.optionA.cost) {
              this.state.money -= def.optionA.cost;
              this.logBankTx(`Cerita Pribadi: ${def.title} (${t.name})`, -def.optionA.cost, 'belanja');
            }
            if (def.optionA.rewardMoney) {
              this.state.money += def.optionA.rewardMoney;
              this.state.totalEarned += def.optionA.rewardMoney;
              this.logBankTx(`Hadiah Cerita Pribadi: ${def.title} (${t.name})`, def.optionA.rewardMoney, 'sewa');
            }
            this.clampRating(def.optionA.rewardRating);
            sfx.playCash();
            this.world.playPlayerGesture('nod', 1.0);
            this.world.playTenantGesture(roomIndex, 'celebrate', 1.25);
            this.world.spawnRoomFeedback(roomIndex, 'heart');
            this.toast(def.optionA.outcome(t.name));
            this.syncAndSave();
            this.closeModal();
          },
        },
        {
          label: def.optionB.label,
          sublabel: def.optionB.sublabel,
          tone: 'default',
          onSelect: () => {
            if (this.state !== originalState || this.state.rooms[roomIndex]?.tenant !== t
              || !completeSideStoryChoice(this.state, room.id, t, def.id, 'B')) return;
            if (def.optionB.rewardMoney) {
              this.state.money += def.optionB.rewardMoney;
              this.state.totalEarned += def.optionB.rewardMoney;
              this.logBankTx(`Hadiah Cerita Pribadi: ${def.title} (${t.name})`, def.optionB.rewardMoney, 'lainnya');
            }
            this.clampRating(def.optionB.rewardRating);
            sfx.playClick();
            this.toast(def.optionB.outcome(t.name));
            this.syncAndSave();
            this.closeModal();
          },
        },
      ],
    });
  }

  private _raycastHost: RaycastTargetHost | null = null;

  private _roomDoorLabelHost: RoomDoorLabelHost | null = null;

  /** Label ringkas di atas pintu kamar terisi (nama penyewa + sisa hari sewa). */
  private updateRoomDoorLabel(): void {
    let host = this._roomDoorLabelHost;
    if (!host) {
      const self = this;
      host = {
        get state() { return self.state; },
        get started() { return self.started; },
        get hidden() {
          return (
            self.activeZone !== 'kos' ||
            self.modalOpen ||
            self.dialogue.visible ||
            self.photoModeActive ||
            self.pakRtIntroLocked ||
            self.ownerRoomActive
          );
        },
        get isIsometric() { return self.controls.cameraMode === 'isometric'; },
        camera: this.camera,
        get playerPos() { return self.controls.playerPos; },
        get interactables() { return self.world.interactables; },
        get stageWidth() {
          return self.stageWidth;
        },
        get stageHeight() {
          return self.stageHeight;
        },
        labelEl: this.elRoomDoorLabel,
        nameEl: this.elRoomDoorLabelName,
        daysEl: this.elRoomDoorLabelDays,
      };
      this._roomDoorLabelHost = host;
    }
    updateRoomDoorLabel(host);
  }

  private updateRaycast() {
    let host = this._raycastHost;
    if (!host) {
      const self = this;
      host = {
        get state() { return self.state; },
        get started() { return self.started; },
        get modalOpen() { return self.modalOpen || (self._sleepCutscene?.isActive() ?? false); },
        get pakRtIntroLocked() { return self.pakRtIntroLocked; },
        get isSitting() { return self.controls.isSitting; },
        camera: this.camera,
        raycaster: this.raycaster,
        get cameraMode() { return self.controls.cameraMode; },
        get playerPos() { return self.controls.playerPos; },
        get interactables() {
          return self.activeZoneInteractables();
        },
        rayNdc: this._rayNdc,
        rayHits: this._rayHits,
        rayWorldPos: this._rayWorldPos,
        highlightPos: this._highlightPos,
        elPrompt: this.elPrompt,
        elPromptLabel: this.elPromptLabel,
        elTouchInteract: this.elTouchInteract,
        elTargetInfo: this.elHudTargetInfo,
        get touchUi() { return self.isMobileDevice; },
        get currentTarget() { return self.currentTarget; },
        set currentTarget(v) { self.currentTarget = v; },
        setInteractHighlight: (pos) => this.world.setInteractHighlight(pos),
        isInteractableSkipped: (info, wp, d) => this.isInteractableSkipped(info, wp, d),
        unavailableReason: (info, wp, d) => this.unavailableInteractionReason(info, wp, d),
      };
      this._raycastHost = host;
    }
    updateRaycastTarget(host);
  }

  /** Daftar objek interaktif untuk zona yang sedang aktif (KosKita / Lahan Kiri / Pasar). */
  private activeZoneInteractables(): ReadonlyArray<THREE.Object3D> {
    if (this.activeZone === 'left_lot' && this.leftLotZone) return this.leftLotZone.interactables;
    if (this.activeZone === 'market' && this.marketZone) return this.marketZone.interactables;
    return this.world.interactables;
  }

  private _touchPickHost: TouchPickHost | null = null;

  /** Pilih objek interaktif dalam radius jari (mode sentuh) — objek kecil tetap mudah ditekan. */
  private pickTouchInteractableAt(clientX: number, clientY: number): InteractableInfo | null {
    if (!this.isMobileDevice) return null;
    let host = this._touchPickHost;
    if (!host) {
      const self = this;
      host = {
        get interactables() { return self.activeZoneInteractables(); },
        get camera() { return self.camera; },
        get playerPos() { return self.controls.playerPos; },
        get isIsometric() { return self.controls.cameraMode === 'isometric'; },
        isInteractableSkipped: (info, wp, d) => this.isInteractableSkipped(info, wp, d),
      };
      this._touchPickHost = host;
    }
    const rotated = document.body.classList.contains('auto-landscape-rotated');
    return pickTouchInteractable(host, clientX, clientY, rotated, window.innerWidth, window.innerHeight);
  }

  // Scratch probe for `isInteractionSkipped` (dipanggil puluhan kali per frame saat raycast):
  // objeknya dipakai ulang supaya loop tidak membuat objek baru tiap kandidat.
  private readonly _skipWorldPos: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 };
  private readonly _skipProbe: InteractionProbe = {
    player: { x: 0, y: 0, z: 0 },
    isSitting: false,
    worldPos: undefined,
    dist: undefined,
    carryingPlant: false,
    ojolReadyForPickup: false,
  };

  private fillSkipProbe(worldPos?: THREE.Vector3, dist?: number): InteractionProbe {
    const probe = this._skipProbe;
    probe.player.x = this.controls.playerPos.x;
    probe.player.y = this.controls.playerPos.y;
    probe.player.z = this.controls.playerPos.z;
    probe.isSitting = this.controls.isSitting;
    if (worldPos) {
      this._skipWorldPos.x = worldPos.x;
      this._skipWorldPos.y = worldPos.y;
      this._skipWorldPos.z = worldPos.z;
      probe.worldPos = this._skipWorldPos;
    } else {
      probe.worldPos = undefined;
    }
    probe.dist = dist;
    probe.carryingPlant = Boolean(this.carriedPlantKind);
    probe.ojolReadyForPickup = this.world.isOjolReadyForPickup();
    return probe;
  }

  private isInteractableSkipped(info: InteractableInfo, worldPos?: THREE.Vector3, dist?: number): boolean {
    return isInteractionSkipped(info, this.state, this.fillSkipProbe(worldPos, dist));
  }

  /** Alasan singkat objek ini sedang tidak bisa dipakai (null kalau tidak ada alasan jelas). */
  private unavailableInteractionReason(
    info: InteractableInfo,
    worldPos?: THREE.Vector3,
    dist?: number
  ): string | null {
    return interactionUnavailableReason(info, this.state, this.fillSkipProbe(worldPos, dist));
  }

  /** Jenis kendaraan terdekat di zona aktif (kos atau pasar) saat Juragan menyeberang. */
  private getNearestRoadVehicleKind(x: number, z: number): 'motor' | 'car' | null {
    if (this.activeZone === 'market' && this.marketZone) return this.marketZone.getNearestRoadVehicleKind(x, z);
    return this.world.getNearestRoadVehicleKind(x, z);
  }

  private readonly checkRoadCrossing = (x: number, z: number): boolean => {
    if (this.activeZone === 'market' && this.marketZone) return this.marketZone.isVehicleNearRoadCrossing(x, z);
    if (this.activeZone !== 'kos') return false;
    return this.world.isVehicleNearRoadCrossing(x, z);
  };

  private readonly handleRoadCrossingHonk = (): void => {
    const vehKind = this.getNearestRoadVehicleKind(this.controls.playerPos.x, this.controls.playerPos.z) ?? 'car';
    sfx.playHorn(vehKind);
    this.toast(
      vehKind === 'motor'
        ? 'TIIIT-TIIT!! Motor mengerem mendadak & klakson saat kamu nyebrang!'
        : 'TIIIN-TIIIN!! Mobil mengerem mendadak & klakson saat kamu nyebrang!',
      'danger'
    );
  };

  private viewportResizeObserver: ResizeObserver | null = null;
  private hudTopbarResizeObserver: ResizeObserver | null = null;
  private hudTopbarHeight = 0;
  private readonly uiAbort = new AbortController();
  private readonly firstKosLoad = new FirstKosLoad(this.zoneFade, this.uiAbort.signal);
  private disposed = false;
  private renderFrameToken = 0;
  private orientationSyncTimer = 0;
  /** Penunda cek peringatan harian (cukup tiap 4 dtk, bukan 2× per detik di render loop). */
  private dailyAlertsTimer = 0;
  /** Waktu cek terakhir panduan fitur baru (dibatasi ~1,5 dtk agar tidak memindai state tiap 0,5 dtk). */
  private lastFeatureGuideCheckAt = 0;
  /** Penanda pemain baru berhenti di mobile → satu kali refresh bayangan terakhir. */
  private shadowWasMoving = false;
  private readonly _clockTickResult = { prevHour: 0, curHour: 0 };

  /** Modal konfirmasi keluar in-game untuk tombol Back Android di aplikasi native Capacitor (tanpa window.confirm). */
  private openNativeExitConfirmModal(onConfirmExit: () => void): void {
    sfx.playClick();
    this.openModal(
      'Keluar dari KosKita?',
      `<div class="setting-card">
        <p class="setting-hint">Progres kosanmu akan disimpan otomatis sebelum aplikasi ditutup.</p>
        <div class="newgame-diff-actions">
          <button id="btn-native-exit-cancel" class="btn-secondary" type="button">Lanjut Main</button>
          <button id="btn-native-exit-confirm" class="btn-danger" type="button">Simpan &amp; Keluar</button>
        </div>
      </div>`
    );
    document.getElementById('btn-native-exit-cancel')?.addEventListener('click', () => {
      sfx.playClick();
      this.closeModal();
    });
    document.getElementById('btn-native-exit-confirm')?.addEventListener('click', () => {
      sfx.playClick();
      this.closeModal();
      onConfirmExit();
    });
  }

  /** Tears down the game: stops the render loop, input listeners, world GPU resources, and the renderer. Safe to call once on page unload (non-persisted). */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.decorEditor?.cancel();
    if (this.decorButton) this.decorButton.onclick = null;
    if (this.furnitureShopButton) this.furnitureShopButton.onclick = null;
    if (this.renderFrameToken) cancelAnimationFrame(this.renderFrameToken);
    this.renderFrameToken = 0;
    if (this.orientationSyncTimer) window.clearTimeout(this.orientationSyncTimer);
    this.orientationSyncTimer = 0;
    this.saveOrchestratorInstance?.dispose();
    this.saveManager.cancelPending();
    setSaveWriteErrorHandler(null);
    this.clearVillageCinematic();
    if (this.dayPhaseFrameToken) cancelAnimationFrame(this.dayPhaseFrameToken);
    this.dayPhaseFrameToken = 0;
    if (this.autosaveDotTimer !== null) {
      window.clearTimeout(this.autosaveDotTimer);
      this.autosaveDotTimer = null;
    }
    this.hideNotificationBanner();
    void this.capacitorLifecycle?.dispose();
    this.capacitorLifecycle = null;
    this.viewportResizeObserver?.disconnect();
    this.viewportResizeObserver = null;
    this.hudTopbarResizeObserver?.disconnect();
    this.hudTopbarResizeObserver = null;
    this.uiAbort.abort();
    this.phone.dispose();
    this._sleepCutscene?.dispose();
    this._sleepCutscene = null;
    this.controls.dispose();
    // Keep the player-owned character resources out of disposable side scenes.
    this.world.scene.add(this.world.playerRoot);
    if (this.leftLotZone) {
      this.sideZoneOcclusion.clearForScene(this.leftLotZone.scene);
      disposeSideZoneGpuExtras(this.leftLotZone.scene);
      this.leftLotZone.dispose();
      this.leftLotZone = null;
    }
    if (this.marketZone) {
      this.sideZoneOcclusion.clearForScene(this.marketZone.scene);
      disposeSideZoneGpuExtras(this.marketZone.scene);
      this.marketZone.dispose();
      this.marketZone = null;
    }
    this.world.dispose();
    this.dialogue.dispose();
    this.mapLoadAbort?.abort();
    this.zoneFade.dispose();
    this.recoveryScreen.dispose();
    this.postProcess?.dispose();
    this.postProcess = null;
    this.proceduralEnv.dispose();
    disposePerfOverlay();
    this.renderer.dispose();
  }

  private animate = (now = performance.now()) => {
    if (this.disposed) return;
    this.renderFrameToken = requestAnimationFrame(this.animate);
    const active = this.started && !document.hidden && !this.isBackgrounded && !this.contextLost &&
      !this.zoneTransitioning && !this.modalOpen && !this.phone.visible && !this.recoveryPaused &&
      !this.isAdvancingDay && !this.villageCinematic && !this.photoModeActive && !this.ownerRoomTransitioning;
    if (this.stabilityMonitor.heartbeat(now, active)) this.reportStability('frame-stall', now);
    // Ukur periode refresh layar dari jarak antar-callback rAF (60/90/120 Hz) untuk pembatas FPS mobile.
    if (this.lastRafAt > 0) trackDisplayPeriod(this.displayPeriod, now - this.lastRafAt);
    this.lastRafAt = now;
    // Jeda render saat tab/app tersembunyi (battery-saver) & pembatas FPS mobile di bawah.
    if (document.hidden || this.isBackgrounded || this.contextLost || this.zoneLoading || this.recoveryPaused) {
      this.timer.update(now);
      return;
    }
    if (this.decorEditor) {
      this.timer.update(now);
      this.decorEditor.render();
      return;
    }
    const isPaused = this.started && !this.elPauseOverlay.classList.contains('hidden');
    if (isPaused || (!this.started && this.titleScreenFrozen)) {
      this.timer.update(now);
      return;
    }
    if (this.isMobileDevice) {
      // Pause 3D world completely while full-screen Phone or non-dialogue Modal is open -> 0% 3D GPU heat!
      const isOpaqueUiOpen =
        this.started &&
        (this.phone.visible || (this.modalOpen && !this.dialogue.visible && !this.laundryPanelOpen));
      if (isOpaqueUiOpen) {
        this.timer.update(now);
        return;
      }
      // Pembatas FPS berbasis kelipatan periode refresh layar (60/90/120 Hz): frame hanya digambar
      // tiap N vsync penuh supaya ritme rata tanpa beat stutter, dan FPS tidak lagi diturunkan saat
      // pemain diam (transisi jalan ↔ berhenti tidak terasa patah).
      // - Layar judul: ~12 FPS · Dialog: 30 FPS · Main: target preset/batas FPS pemain (OPT-61)
      // Mode hemat baterai selalu memaksa 30 FPS.
      const fpsTarget = resolveFpsTarget(this.fpsCap, this.graphicsPreset, this.batterySaver);
      const activeFrameMs = minFrameMsForFps(fpsTarget);
      const minFrameMs = !this.started
        ? Math.max(TITLE_SCREEN_FRAME_MS, activeFrameMs)
        : this.dialogue.visible
          ? Math.max(DIALOGUE_FRAME_MS, activeFrameMs)
          : activeFrameMs;
      if (!isFrameDue(now, this.lastRenderTime, minFrameMs, this.displayPeriod.periodMs)) return;
      this.lastRenderTime = now;
    }
    this.timer.update(now);
    const frameSeconds = this.timer.getDelta();
    const dt = boundedSimulationDelta(frameSeconds);
    if (this.villageCinematic) {
      this.villageCinematic.update(frameSeconds);
      return;
    }
    if (this.started && !this.modalOpen && !this.photoModeActive && !document.hidden) recordRunActivity(this.state, frameSeconds);
    const photoModeNow = this.started && this.photoModeActive;
    if (!photoModeNow) this.elapsed += dt;

    if (this.started && !this.modalOpen && !photoModeNow) {
      const { prevHour, curHour } = this.tickGameClock(dt);
      this.tickLaundry(dt);
      this.tickProspectiveArrival(dt);
      this.tickSpontaneousComplaint(dt);

      this.tickNightGuestEvents(prevHour, curHour);
      this.tickHourChangeEvents(prevHour, curHour);
      this.tickOjolTimeout();
      this.maybePreloadNextZone(dt);
      this.onboardingGuideCheckTimer -= dt;
      if (this.onboardingGuideCheckTimer <= 0) {
        this.onboardingGuideCheckTimer = 0.5;
        this.maybeShowOnboardingGuide();
      }

      this.dailyAlertsTimer -= dt;
      if (this.dailyAlertsTimer <= 0) {
        this.dailyAlertsTimer = 4;
        this.checkDailyAlerts();
      }
      if (curHour !== prevHour || Math.floor(this.elapsed * 2) !== Math.floor((this.elapsed - dt) * 2)) {
        this.updateHUD();
      }
    } else if (this.started && this.modalOpen && this.laundryPanelOpen) {
      // Keep washing machine timers ticking live while viewing the Laundry Kasir panel!
      this.tickLaundry(dt);
      this.tickProspectiveArrival(dt);
      this.laundryModalRefreshTimer += dt;
      if (this.laundryModalRefreshTimer >= 0.6) {
        this.laundryModalRefreshTimer = 0;
        this.openLaundryPanelModal();
      }
    }

    const prevPx = this.controls.playerPos.x;
    const prevPz = this.controls.playerPos.z;
    let isSprintingNow = false;
    if (photoModeNow) {
      // Mode Foto: waktu & simulasi beku, hanya kamera bebas yang bergerak.
      const activeColliders = this.ownerRoomActive
        ? this.world.ownerRoomColliders
        : this.activeZone === 'left_lot' && this.leftLotZone
          ? this.leftLotZone.colliders
          : this.activeZone === 'market' && this.marketZone
            ? this.marketZone.colliders
            : this.world.fillAllColliders(this.combinedColliders);
      this.controls.update(
        dt,
        this.elapsed,
        activeColliders,
        this.state,
        this.checkRoadCrossing,
        this.handleRoadCrossingHonk
      );
    } else {
      isSprintingNow = this.updatePlayerAudioAndEnergy(dt, prevPx, prevPz);
    }
    // Animasi tidur di kasur Rumah Juragan: pose naik ke kasur, selimut, & "Zzz".
    if (!photoModeNow) this._sleepCutscene?.update(dt);
    const onTitleScreen = !this.started && !this.elStartOverlay.classList.contains('hidden');
    const savedTime = this.state.timeOfDay;
    const savedWeather = this.state.weather;
    if (onTitleScreen) {
      // Tampilkan pencahayaan senja hangat pada layar menu utama tanpa mengubah save pemain
      this.state.timeOfDay = 17.6;
      this.state.weather = 'sunny';
    }
    this.world.setPlayerSitting(this.controls.isSitting);
    this.world.setPlayerSprinting(isSprintingNow);
    this.world.setPlayerHoldingPhone(this.phone.visible);
    if (this.activeZone === 'left_lot' && this.leftLotZone) {
      if (
        isLeftLotFishingOverlayOpen() &&
        !isPlayerOnFishingPier(this.controls.playerPos.x, this.controls.playerPos.z)
      ) {
        closeLeftLotFishingOverlay();
      }
      this.syncRainWateringOnChange();
      this.world.updatePlayerRigOnly(photoModeNow ? 0 : dt);
      const zoneWeather = this.state.weather ?? 'sunny';
      this.leftLotZone.syncLighting(this.state.timeOfDay, zoneWeather, this.state.day);
      this.world.syncSharedEnvironmentIntensity(this.leftLotZone.scene, this.state.timeOfDay, zoneWeather);
      this.leftLotZone.update(photoModeNow ? 0 : dt, this.world.playerRoot);
      if (this.leftLotPortalMarker) {
        pulsePortalFloorMarker(this.leftLotPortalMarker, this.elapsed);
      }
      if (this.leftLotWestPortalMarker) {
        pulsePortalFloorMarker(this.leftLotWestPortalMarker, this.elapsed);
      }
      if (!photoModeNow) {
        this.sideZoneOcclusion.update(
          this.leftLotZone.scene,
          this.world.playerRoot,
          this.controls.playerPos,
          this.camera.position,
          this.isMobileDevice
        );
      }
    } else if (this.activeZone === 'market' && this.marketZone) {
      this.world.updatePlayerRigOnly(photoModeNow ? 0 : dt);
      const zoneWeather = this.state.weather ?? 'sunny';
      this.marketZone.syncLighting(this.state.timeOfDay, zoneWeather, this.state.day);
      this.world.syncSharedEnvironmentIntensity(this.marketZone.scene, this.state.timeOfDay, zoneWeather);
      this.marketZone.update(photoModeNow ? 0 : dt, this.controls.playerPos, this.camera);
      if (this.marketPortalMarker) {
        pulsePortalFloorMarker(this.marketPortalMarker, this.elapsed);
      }
      if (!photoModeNow) {
        this.sideZoneOcclusion.update(
          this.marketZone.scene,
          this.world.playerRoot,
          this.controls.playerPos,
          this.camera.position,
          this.isMobileDevice
        );
      }
    } else {
      this.world.update(
        photoModeNow ? 0 : dt,
        this.elapsed,
        this.state,
        this.controls.playerPos,
        this.camera.position,
        this.controls.cameraMode === 'isometric'
      );
      pulsePortalFloorMarkers(this.kosPortalMarkers, this.elapsed);
    }
    // An inactive side zone must be eligible even while exploring the other one.
    this.maybeDisposeIdleSideZones(dt);
    const canWalkthrough =
      this.started &&
      !photoModeNow &&
      !this.zoneTransitioning &&
      !this.ownerRoomActive &&
      !this.ownerRoomTransitioning &&
      !this.modalOpen &&
      !this.controls.isSitting &&
      !this.isSleepingWalk &&
      !this.introCinActive &&
      !this.pakRtIntroLocked;
    const autoZoneTarget = this.portalWalkthrough.update(
      photoModeNow ? 0 : dt,
      this.activeZone,
      this.controls.playerPos.x,
      this.controls.playerPos.z,
      canWalkthrough
    );
    if (autoZoneTarget) {
      if (this.activeZone === 'left_lot' && autoZoneTarget === 'market') {
        // Gapura barat jalan Lahan Kiri → gang kecil Pasar RT 04.
        this.transitionToZone('market', 'market_gang_west');
      } else if (this.activeZone === 'market' && autoZoneTarget === 'left_lot') {
        this.transitionToZone('left_lot', 'lake_top');
      } else {
        this.transitionToZone(autoZoneTarget);
      }
    }
    if (onTitleScreen) {
      this.state.timeOfDay = savedTime;
      this.state.weather = savedWeather;
    }
    this.raycastTimer += dt;
    if (!photoModeNow && this.raycastTimer >= (this.isAndroidDevice ? 0.22 : this.isMobileDevice ? 0.16 : 0.1)) {
      this.raycastTimer = 0;
      this.updateRaycast();
    }
    if (onTitleScreen) this.updateTitleCamera();
    else if (this.introCinActive) this.updateIntroCinematicCamera(dt);
    this.roomDoorLabelTimer += dt;
    const doorLabelStep = this.isAndroidDevice ? 0.18 : this.isMobileDevice ? 0.14 : 0.08;
    const doorLabelHidden =
      this.activeZone !== 'kos' ||
      this.modalOpen ||
      this.dialogue.visible ||
      this.photoModeActive ||
      this.pakRtIntroLocked ||
      this.ownerRoomActive;
    if (doorLabelHidden) {
      this.roomDoorLabelTimer = 0;
      this.updateRoomDoorLabel();
    } else if (this.roomDoorLabelTimer >= doorLabelStep) {
      this.roomDoorLabelTimer = 0;
      this.updateRoomDoorLabel();
    }
    const hideObjArrow =
      onTitleScreen || photoModeNow || this.modalOpen || this.phone.visible || this.ownerRoomActive;
    if (hideObjArrow) {
      this.objectiveArrowTimer = 0;
      this.updateOffscreenObjectiveArrow(true);
    } else {
      this.objectiveArrowTimer += dt;
      const arrowStep = this.isMobileDevice ? 0.12 : 0.05;
      if (this.objectiveArrowTimer >= arrowStep) {
        this.objectiveArrowTimer = 0;
        this.updateOffscreenObjectiveArrow(false);
      }
    }
    this.updateHudFocusDim(
      onTitleScreen ||
        photoModeNow ||
        this.modalOpen ||
        this.phone.visible ||
        this.hudTourOpen ||
        this.onboardingGuideCardStage !== null
    );
    this.updateActivityBar(now, onTitleScreen || photoModeNow || this.modalOpen || this.phone.visible);
    this.tickNotifications(now);
    let actorsMoving = true;
    if (this.renderer.shadowMap.enabled) {
      // Kos geometry changes do not invalidate the lake's independent sun map.
      if (this.activeZone !== 'left_lot' && this.world.consumeShadowDirty()) {
        this.renderer.shadowMap.needsUpdate = true;
      } else {
        // Aktor bergerak → segarkan shadow map berkala supaya bayangan tidak tertinggal.
        const playerStep = Math.hypot(
          this.controls.playerPos.x - prevPx,
          this.controls.playerPos.z - prevPz
        );
        const worldMoving =
          this.activeZone !== 'kos' || this.ownerRoomActive ||
            (this.isMobileDevice && !resolvePostProcessEnabled(this.graphicsPreset, true, this.isAndroidDevice))
            ? playerStep > 0.002
            : this.world.hasMovingActors(this.controls.playerPos);
        actorsMoving = worldMoving;
        let shadowMoved: boolean;
        if (this.activeZone !== 'kos') {
          shadowMoved = playerStep > 0.002;
        } else if (this.isMobileDevice) {
          // Di HP, bayangan hanya di-refresh saat pemain bergerak (bukan tiap kali NPC latar berjalan)
          // supaya tidak ada depth-pass berkala 4×/dtk yang membuat frame tersendat.
          if (playerStep > 0.002) {
            this.shadowWasMoving = true;
            shadowMoved = true;
          } else if (this.shadowWasMoving) {
            // Pemain baru berhenti: satu kali segarkan agar bayangan mendarat di posisi akhir.
            this.shadowWasMoving = false;
            this.shadowActorRefreshTimer = 0;
            shadowMoved = true;
          } else {
            shadowMoved = false;
          }
        } else {
          shadowMoved = worldMoving;
        }
        // Market walking at 45 Hz covers 0.102 units per frame. Use the
        // sprint state instead of accidentally selecting the fast cadence.
        const rushing = this.started && (isSprintingNow || (this.activeZone !== 'market' && playerStep > 0.085));
        this.shadowActorRefreshTimer -= dt;
        if (shadowMoved && !photoModeNow && this.shadowActorRefreshTimer <= 0) {
          this.shadowActorRefreshTimer = this.isMobileDevice
            ? rushing
              ? 0.14
              : 0.25
            : rushing
              ? 0.05
              : 0.12;
          this.renderer.shadowMap.needsUpdate = true;
        }
      }
    }
    const toneExposure = this.world.getToneMappingExposure();
    if (toneExposure !== this.lastToneExposure) {
      this.lastToneExposure = toneExposure;
      this.renderer.toneMappingExposure = toneExposure;
    }
    // Temporal AA: jalan hanya saat kamera & semua aktor diam (tanpa ghosting).
    const camMoved =
      Number.isNaN(this.aaCamX) ||
      Math.abs(this.camera.position.x - this.aaCamX) +
        Math.abs(this.camera.position.y - this.aaCamY) +
        Math.abs(this.camera.position.z - this.aaCamZ) +
        Math.abs(this.camera.quaternion.x - this.aaCamQx) +
        Math.abs(this.camera.quaternion.y - this.aaCamQy) +
        Math.abs(this.camera.quaternion.z - this.aaCamQz) +
        Math.abs(this.camera.quaternion.w - this.aaCamQw) >
        0.002 ||
      Math.abs(this.camera.fov - this.aaCamFov) > 0.02;
    this.aaCamX = this.camera.position.x;
    this.aaCamY = this.camera.position.y;
    this.aaCamZ = this.camera.position.z;
    this.aaCamQx = this.camera.quaternion.x;
    this.aaCamQy = this.camera.quaternion.y;
    this.aaCamQz = this.camera.quaternion.z;
    this.aaCamQw = this.camera.quaternion.w;
    this.aaCamFov = this.camera.fov;
    const aaStill = !camMoved && !actorsMoving && !this.aaResetPending;
    this.aaResetPending = false;
    this.postProcess?.setStill(aaStill);
    // Menu HTML menutup kanvas. Tetap panaskan shader tanpa menggambar dunia tersembunyi.
    if (!onTitleScreen || !this.isMobileDevice) {
      this.maybeRefreshEnvironmentMap(dt);
      this.renderScene();
      this.renderFps.record(frameSeconds);
    }
    if (active && this.isMobileDevice && this.stabilityMonitor.shouldSample(now)) {
      const info = this.renderer.info;
      const issue = this.stabilityMonitor.sample(this.activeZone, {
        calls: info.render.calls, triangles: info.render.triangles,
        geometries: info.memory.geometries, textures: info.memory.textures,
      });
      if (issue === 'resource-growth') this.resourcePressureUntil = Date.now() + 60_000;
      if (issue) this.reportStability(issue, now);
    }
    if (onTitleScreen) {
      this.titleBootFramesLeft -= 1;
      if (this.titleBootFramesLeft <= 0) {
        this.titleScreenFrozen = true;
      }
    }
    if (!this.shadersWarmed) {
      // Pre-compile shader tanpa memblokir main thread agar awal game tidak freeze.
      this.shadersWarmed = true;
      if (typeof this.renderer.compileAsync === 'function') {
        void this.renderer.compileAsync(this.scene(), this.camera).catch(() => {});
      } else if (!this.isMobileDevice) {
        this.renderer.compile(this.scene(), this.camera);
      }
    }
    if (!this.bootLoaderDismissed) {
      this.bootLoaderDismissed = true;
      this.bootDurationMs = performance.now() - this.bootStartedAt;
    }
  };

  private reportStability(issue: StabilityIssue, now: number): void {
    if (!this.stabilityMonitor.canReport(now)) return;
    const info = this.renderer.info;
    recordRuntimeError({
      source: 'error',
      message: 'Stabilitas: ' + issue,
      detail: this.activeZone + ' · draw ' + info.render.calls + ' · tri ' + info.render.triangles +
        ' · geo ' + info.memory.geometries + ' · tex ' + info.memory.textures,
    }, localStorage);
  }

  private _gameClockTickHost: GameClockTickHost | null = null;

  /** Tick jam permainan (timeOfDay, energi per jam, titipan Bu Dewi) — isinya di `./game/core/gameClockTick.ts`. */
  private tickGameClock(dt: number): { prevHour: number; curHour: number } {
    let host = this._gameClockTickHost;
    if (!host) {
      const self = this;
      host = {
        get state() { return self.state; },
        get controls() { return self.controls; },
        get timeSpeed() { return self.timeSpeed; },
        get laundryPanelOpen() { return self.laundryPanelOpen; },
        set laundryPanelOpen(v) { self.laundryPanelOpen = v; },
        get buDewiRemindDay() { return self.buDewiRemindDay; },
        set buDewiRemindDay(v) { self.buDewiRemindDay = v; },
        spendEnergy: (amount) => this.spendEnergy(amount),
        updateHUD: () => this.updateHUD(),
        logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
        syncAndSave: () => this.syncAndSave(),
        save: () => this.save(),
        pushWaSimple: (roomIndex, text) => this.pushWaSimple(roomIndex, text),
        adjustTenantSatisfaction: (t, delta) => this.adjustTenantSatisfaction(t, delta),
        scaleRewardByLevel: (baseRp) => this.scaleRewardByLevel(baseRp),
        toast: (msg, variant) => this.toast(msg, variant),
      };
      this._gameClockTickHost = host;
    }
    return tickGameClockState(host, dt, this._clockTickResult);
  }

  private _nightGuestTickHost: NightGuestTickHost | null = null;

  /** Event tamu jam malam (patroli 20:00 & penertiban Kang Ujang) — isinya di `./game/core/nightGuestTick.ts`. */
  private tickNightGuestEvents(prevHour: number, curHour: number): void {
    let host = this._nightGuestTickHost;
    if (!host) {
      const self = this;
      host = {
        get state() { return self.state; },
        get world() { return self.world; },
        clampRating: (delta) => this.clampRating(delta),
        toast: (msg, variant) => this.toast(msg, variant),
        pushWaSimple: (roomIndex, text, senderOverride) => this.pushWaSimple(roomIndex, text, senderOverride),
        syncAndSave: () => this.syncAndSave(),
      };
      this._nightGuestTickHost = host;
    }
    tickNightGuestEventsState(host, prevHour, curHour);
  }

  private _tenantReactionHost: TenantReactionHost | null = null;

  /** Reaksi penghuni (6.5.3 & 6.5.4) — isinya di `./game/tenant/tenantReactionTick.ts`. */
  private tickTenantReactionEvents(): void {
    let host = this._tenantReactionHost;
    if (!host) {
      const self = this;
      host = {
        get state() { return self.state; },
        pushWa: (roomIndex, text) => self.pushWaSimple(roomIndex, text),
        notify: (message) => self.notify('info', 'penghuni', message),
        syncAndSave: () => self.syncAndSave(),
      };
      this._tenantReactionHost = host;
    }
    tickTenantReactions(host);
  }

  private tickHourChangeEvents(prevHour: number, curHour: number): void {
      if (curHour !== prevHour) {
        this.refreshTenantActivities();
        // 6.5.3 & 6.5.4: reaksi penghuni terhadap fasilitas baru, kebersihan, & kerusakan.
        this.tickTenantReactionEvents();
        // Aturan 4: staf yang pulang kerja mengabari lewat WA — Mbak Rini (18.00, ikut jam tutup Laundry)
        // & Kang Ujang (23.00, selesai jaga gerbang). Bukan jaga 24 jam.
        const staffHomeWa = staffGoingHomeWaMessages(this.state, prevHour, curHour);
        for (const msg of staffHomeWa) {
          this.pushWaSimple(0, msg.text, { name: msg.name, role: msg.role });
        }
        if (staffHomeWa.length > 0) {
          this.syncAndSave();
        }
        if (curHour === 21) {
          sfx.playBell();
          this.toast('Sudah jam 21.00 malam! Pulang ke Rumah Juragan di seberang jalan & tidur di kasur untuk istirahat + pulihkan Energi 100%.', 'warn');
        } else if (curHour === 23) {
          sfx.playAlert();
          this.toast('Sudah larut malam (23.00) & Juragan mulai mengantuk! Yuk pulang ke Rumah Juragan di seberang jalan untuk tidur.', 'danger');
        }
        // Frekuensi Ojol alami: kadang 1×/hari (~40%), kadang 2×/hari (~20%), kadang jeda kosong hingga maks 3 hari (~40%)
        if ((curHour === 9 || curHour === 12 || curHour === 16) && !this.state.ojolOrder.active) {
          const occupied = this.state.rooms.filter((r) => r.tenant !== null);
          const choresOjol = this.ensureDailyChores();
          const arrivedToday = choresOjol.ojolArrivedToday ?? 0;
          const daysSinceLastOjol = this.state.day - (this.state.ojolOrder.arrivedDay ?? 0);
          const dayRoll = (this.state.day * 37 + 13) % 10;
          let dailyQuota = dayRoll < 4 ? 0 : dayRoll < 8 ? 1 : 2;
          if (daysSinceLastOjol >= 3 && dailyQuota === 0) dailyQuota = 1;
          const remainingNeed = dailyQuota - arrivedToday;
          const remainingSlots = (curHour <= 9 ? 1 : 0) + (curHour <= 12 ? 1 : 0) + (curHour <= 16 ? 1 : 0);
          const spawnChance = remainingNeed >= remainingSlots ? 1 : 0.55;
          if (occupied.length > 0 && remainingNeed > 0 && Math.random() < spawnChance) {
            const lastIdx = this.state.ojolOrder.roomIndex;
            const otherRooms = occupied.filter((r) => this.state.rooms.indexOf(r) !== lastIdx);
            const pool = otherRooms.length > 0 ? otherRooms : occupied;
            const picked = pool[Math.floor(Math.random() * pool.length)];
            const pIdx = this.state.rooms.indexOf(picked);
            const isFood = Math.random() < 0.55;
            const foods: [string, number][] = [
              ['Nasi Goreng & Es Teh', 32000],
              ['Mie Ayam Bakso', 28000],
              ['Ayam Geprek Sambal Matah', 35000],
              ['Kopi Susu Gula Aren', 26000],
            ];
            const pkgs: [string, number][] = [
              ['Paket Belanja Online', 85000],
              ['Paket COD Skincare', 115000],
              ['Paket Aksesoris Gaming', 135000],
            ];
            const chosen = isFood
              ? foods[Math.floor(Math.random() * foods.length)]
              : pkgs[Math.floor(Math.random() * pkgs.length)];
            this.state.ojolOrder = {
              active: true,
              roomIndex: pIdx,
              tenantName: picked.tenant!.name,
              itemLabel: `${chosen[0]} (${isFood ? 'Ojol' : 'Kurir'})`,
              orderType: isFood ? 'food' : 'package',
              pickedUp: false,
              price: chosen[1],
              arrivedDay: this.state.day,
              arrivedHour: this.state.timeOfDay,
            };
            choresOjol.ojolArrivedToday = arrivedToday + 1;
            sfx.playBell();
            this.toast(`Kurir Ojol tiba di gerbang bawa pesanan untuk ${picked.tenant!.name} (Kamar ${picked.id})!`);
            this.world.syncState(this.state);
          }
        }
      }
  }

  private checkDay1IntroBeats(sp: ReturnType<typeof ensureStoryProgress>): boolean {
    if (this.state.testMode || sp.claimedChapters.length > 0) return false;
    const done = sp.completedSideStories;
    const kosName = this.state.kosName || 'Kos Berkah';

    // Beat 1: Bu Dewi brings a free welcome Es Teh (+25% energy) once yard trash is all swept!
    if (!done.includes('intro_bu_dewi_esteh') && this.state.trashSpots.every((t) => !t.active)) {
      done.push('intro_bu_dewi_esteh');
      this.save();
      sfx.playBell();
      this.openRpgDialogue({
        speakerName: 'Bu Dewi',
        speakerRole: 'Tetangga · Pemilik Warung Pecel',
        portrait: {
          gender: 'female',
          outfitStyle: 'batik',
          accessory: 'none',
          skinColor: 0xe6b89c,
          hairColor: 0x1c1917,
          shirtColor: 0xd97706,
          pantsColor: 0x1e293b,
          customGlbUrl: './models/smooth/bu-dewi.glb',
          customGlbHeight: 1.62,
        },
        text: `"Wah, bersih banget halamannya, ${this.state.player.name}! Dulu Ayah dan Ibumu sering mampir ke warung saya. Ini Es Teh Manis gratis untuk Juragan baru ${kosName}. Semangat, ya!"`,
        choices: [
          {
            label: 'Terima kasih banyak, Bu Dewi! (+25% Energi)',
            sublabel: 'Minum Es Teh Manis segar',
            tone: 'success',
            onSelect: () => {
              sfx.playCash();
              this.state.energy = Math.min(100, (this.state.energy ?? 100) + 25);
              this.save();
              this.updateHUD();
              this.closeModal();
              this.toast('Segar! Energi bertambah +25% dari Es Teh Bu Dewi.', 'ok');
            },
          },
        ],
      });
      return true;
    }

    // Beat 2: Rival Juragan Somad passes by on the sidewalk & taunts once Room 103 lamp is fixed!
    if (!done.includes('intro_somad_taunt') && this.state.rooms.every((r) => !r.lampBroken)) {
      done.push('intro_somad_taunt');
      this.save();
      this.openRpgDialogue({
        speakerName: 'Juragan Somad',
        speakerRole: 'Rival · Pemilik Kos Melati',
        portrait: {
          gender: 'male',
          outfitStyle: 'batik',
          accessory: 'glasses',
          skinColor: 0xd69e72,
          hairColor: 0x1c1917,
          shirtColor: 0x7f1d1d,
          pantsColor: 0x0f172a,
          customGlbUrl: './models/smooth/juragan-somad.glb',
          customGlbHeight: 1.74,
        },
        text: `"Oh, jadi kamu yang mengurus ${kosName} sekarang? Saya Somad, pemilik Kos Melati. Pencari kos sekarang makin banyak pilihan. Mari lihat siapa yang bisa memberi pelayanan terbaik."`,
        choices: [
          {
            label: '"Lihat saja nanti, Juragan Somad!"',
            sublabel: 'Buktikan kosan ini bakal jadi kebanggaan RT 04',
            tone: 'primary',
            onSelect: () => {
              sfx.playClick();
              this.closeModal();
              this.toast('Tekad membara! Rapikan, cat luar, & buat Juragan Somad melongo!', 'ok');
            },
          },
          {
            label: '"Pelan-pelan saja, yang penting berkah."',
            sublabel: 'Tetap tenang & fokus melayani penghuni (+0,05 Rating)',
            tone: 'success',
            onSelect: () => {
              sfx.playClick();
              this.clampRating(0.05, 'story');
              this.save();
              this.closeModal();
              this.toast('Sikap tenangmu dipuji warga sekitar (+0,05 Rating).', 'ok');
            },
          },
        ],
      });
      return true;
    }
    return false;
  }

  private updateIntroCinematicCamera(dt: number) {
    const total = 5.5;
    if (isReducedMotionActive()) {
      // Kurangi Animasi: lewati sapuan kamera 3D, cutscene langsung selesai.
      this.introCamElapsed = total;
      const cb = this.introCinDoneCb;
      this.introCinDoneCb = null;
      this.introCinActive = false;
      cb?.();
      return;
    }
    this.introCamElapsed += dt;
    if (this.introCamElapsed >= total) {
      const cb = this.introCinDoneCb;
      this.introCinDoneCb = null;
      this.introCinActive = false;
      cb?.();
      return;
    }
    const split = 2.8;
    if (this.introCamElapsed < split) {
      // Phase 1 (0–2.8s): low eye-level sweep showing the abandoned Blok A facade as Juragan walks in.
      const u = this.introCamElapsed / split;
      const s = u * u * (3 - 2 * u);
      const cx = -3.45 + (-1.65 - -3.45) * s;
      const cy = 1.92 + (1.72 - 1.92) * s;
      const cz = 6.95 + (5.95 - 6.95) * s;
      const lx = 0.0;
      const ly = 1.82 + (1.42 - 1.82) * s;
      const lz = -1.9 + (3.65 - -1.9) * s;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(lx, ly, lz);
    } else {
      // Phase 2 (2.8–5.5s): smooth eye-level orbit showing Juragan from the front + Pak RT Hendra!
      const u = Math.min(1, (this.introCamElapsed - split) / (total - split));
      const s = u * u * (3 - 2 * u);
      const pivotX = this.controls.playerPos.x;
      const pivotZ = Math.min(4.0, this.controls.playerPos.z);
      const startAngle = Math.atan2(5.95 - pivotZ, -1.65 - pivotX);
      const endAngle = 0.58;
      const angle = startAngle + (endAngle - startAngle) * s;
      const radius = 2.82 + (2.55 - 2.82) * s;
      const cx = pivotX + Math.cos(angle) * radius;
      const cz = pivotZ + Math.sin(angle) * radius;
      const cy = 1.72 + (1.66 - 1.72) * s;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(pivotX, 1.38, pivotZ - 0.15);
    }
  }

  private showChapterBanner(kicker: string, title: string) {
    document.getElementById('chapter-title-banner')?.remove();
    const el = document.createElement('div');
    el.id = 'chapter-title-banner';
    el.setAttribute('aria-live', 'polite');
    el.style.cssText =
      'position:fixed;top:16%;left:50%;transform:translate(-50%,-6px);z-index:420;pointer-events:none;' +
      'text-align:center;padding:10px 24px;border-radius:14px;' +
      'background:linear-gradient(90deg,rgba(28,25,23,0),rgba(28,25,23,0.78) 20%,rgba(28,25,23,0.78) 80%,rgba(28,25,23,0));' +
      'color:#fefce8;opacity:0;transition:opacity 0.45s ease,transform 0.45s ease;max-width:90vw;';
    el.innerHTML =
      `<div style="font-size:11px;font-weight:800;letter-spacing:0.22em;color:#fcd34d;margin-bottom:2px;">${kicker}</div>` +
      `<div style="font-size:18px;font-weight:900;letter-spacing:0.06em;text-shadow:0 2px 8px rgba(0,0,0,0.45);">${title}</div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => {
      el.style.opacity = '1';
      el.style.transform = 'translate(-50%,0)';
    });
    window.setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translate(-50%,-6px)';
      window.setTimeout(() => el.remove(), 480);
    }, 2400);
  }

  private _playerAudioEnergyHost: PlayerAudioEnergyHost | null = null;

  /** Update pemain per frame (gerak, ambience, energi) — isinya di `./ui/playerAudioEnergy.ts`. */
  private updatePlayerAudioAndEnergy(dt: number, prevPx: number, prevPz: number): boolean {
    let host = this._playerAudioEnergyHost;
    if (!host) {
      const self = this;
      host = {
        get controls() { return self.controls; },
        get world() { return self.world; },
        get state() { return self.state; },
        get elapsed() { return self.elapsed; },
        get timeSpeed() { return self.timeSpeed; },
        get combinedColliders() { return self.combinedColliders; },
        get overrideColliders() {
          if (self.ownerRoomActive) return self.world.ownerRoomColliders;
          if (self.activeZone === 'left_lot' && self.leftLotZone) return self.leftLotZone.colliders;
          if (self.activeZone === 'market' && self.marketZone) return self.marketZone.colliders;
          return null;
        },
        get activeZone() { return self.activeZone; },
        get forceMovementLocked() { return self.zoneTransitioning || self.ownerRoomTransitioning; },
        get introWalkActive() { return self.introWalkActive; },
        get isStarted() { return self.started; },
        get isModalOpen() { return self.modalOpen; },
        get isDialogueVisible() { return self.dialogue.visible; },
        get isPhoneVisible() { return self.phone.visible; },
        get elEnergyFill() { return self.elEnergyFill; },
        get elJoyBase() { return self.elJoyBase; },
        get elJoyKnob() { return self.elJoyKnob; },
        get elTouchSprint() { return self.elTouchSprint; },
        get lastEnergyPct() { return self.lastEnergyPct; },
        set lastEnergyPct(v) { self.lastEnergyPct = v; },
        get lastSprintVisual() { return self.lastSprintVisual; },
        set lastSprintVisual(v) { self.lastSprintVisual = v; },
        get lastSprintLockedVisual() { return self.lastSprintLockedVisual; },
        set lastSprintLockedVisual(v) { self.lastSprintLockedVisual = v; },
        checkRoadCrossing: (x, z) => self.checkRoadCrossing(x, z),
        handleRoadCrossingHonk: () => {
          if (self.activeZone === 'kos' || self.activeZone === 'market') self.handleRoadCrossingHonk();
        },
        getPassingVehicleSound: (px, pz) =>
          self.activeZone === 'market' && self.marketZone
            ? self.marketZone.getPassingVehicleSound(px, pz)
            : self.world.getPassingVehicleSound(px, pz),
        updateAutoCloseDoors: () => {
          if (self.activeZone === 'kos') this.updateAutoCloseDoors();
        },
        checkTenantRoomPrivacy: (d) => {
          if (self.activeZone === 'kos') this.checkTenantRoomPrivacy(d);
        },
        staminaLowFeedback: () => this.staminaLowFeedback(),
      };
      this._playerAudioEnergyHost = host;
    }
    return updatePlayerAudioAndEnergyState(host, dt, prevPx, prevPz);
  }

  private updateTitleCamera(): void {
      // Fokus ke depan bangunan Kos Berkah dengan ayunan orbit pelan: di portrait tepat di tengah layar, di landscape split kiri sinematik
      const sway = Math.sin(this.elapsed * 0.07);
      if (this.camera.aspect < 1.0) {
        this.camera.position.set(1.2 + sway * 0.9, 6.2, 16.5);
        this.camera.lookAt(0.0, 2.0, -2.5);
      } else {
        const angle = -0.1 + sway * 0.22;
        const radius = 17.8;
        this.camera.position.set(Math.sin(angle) * radius - 2.6, 7.2, 1.8 + Math.cos(angle) * radius);
        this.camera.lookAt(-2.6, 2.1, -2.2);
      }
  }

  private bootLoaderDismissed = false;
  private shadersWarmed = false;

  // ── Instrumen performa (hanya build dev) ────────────────────────────────
  private bootStartedAt = performance.now();
  private bootDurationMs: number | null = null;
  private lastDayAdvanceMs: number | null = null;
  private readonly renderFps = new RenderFpsCounter();
  private _perfOverlayHost: PerfOverlayHost | null = null;

  /** Host overlay perf: angka mentah dari renderer & loop, tanpa alokasi per frame. */
  private perfOverlayHost(): PerfOverlayHost {
    let host = this._perfOverlayHost;
    if (!host) {
      const self = this;
      host = {
        get isDevBuild() {
          return __GIT_BRANCH__ === 'dev';
        },
        stats: () => self.perfStats(),
      };
      this._perfOverlayHost = host;
    }
    return host;
  }

  private perfStats(): PerfStats {
    const info = this.renderer?.info;
    const memory = info?.memory;
    const perfMemory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    return {
      fps: this.renderFps.fps,
      calls: info?.render.calls ?? 0,
      triangles: info?.render.triangles ?? 0,
      geometries: memory?.geometries ?? 0,
      textures: memory?.textures ?? 0,
      heapMb: perfMemory ? perfMemory.usedJSHeapSize / (1024 * 1024) : null,
      bootMs: this.bootDurationMs,
      dayMs: this.lastDayAdvanceMs,
      preset: this.graphicsPreset,
    };
  }

  /** Nyalakan/matikan overlay perf. Hanya berfungsi di build dev. */
  togglePerfOverlay(): void {
    const on = togglePerfOverlay(this.perfOverlayHost());
    this.toast(on ? 'Overlay performa: ON' : 'Overlay performa: OFF');
  }

  private passedDoors = new Set<string>();
  private greetedStreetNpcIds = new Set<string>();
  private streetDealDay = -1;
  private dailySideStoryTopics = { day: -1, ids: new Set<string>() };
  private spontaneousComplaintTimer = 45;
  private roomPrivacyPermitted = new Set<number>();
  private roomPrivacyCooldown = 0;

  private _spontaneousComplaintHost: SpontaneousComplaintHost | null = null;

  /** Keluhan spontan penghuni — isinya di `./game/tenant/spontaneousComplaint.ts`. */
  private tickSpontaneousComplaint(dt: number) {
    let host = this._spontaneousComplaintHost;
    if (!host) {
      const self = this;
      host = {
        get state() { return self.state; },
        get spontaneousComplaintTimer() { return self.spontaneousComplaintTimer; },
        set spontaneousComplaintTimer(v) { self.spontaneousComplaintTimer = v; },
        pushWaComplaint: (roomIndex, complaint) => this.pushWaComplaint(roomIndex, complaint),
        toast: (msg, variant) => this.toast(msg, variant),
        syncAndSave: () => this.syncAndSave(),
      };
      this._spontaneousComplaintHost = host;
    }
    tickSpontaneousComplaintState(host, dt);
  }

  private getJuraganCallName(): string {
    return this.state.player.gender === 'female' ? 'Bu Kos' : 'Pak Kos';
  }

  private getRoomCenterX(roomIdx: number): number {
    return getRoomCenterXCoord(roomIdx);
  }

  private _tenantRoomPrivacyHost: TenantRoomPrivacyHost | null = null;

  private getTenantRoomPrivacyHost(): TenantRoomPrivacyHost {
    let host = this._tenantRoomPrivacyHost;
    if (!host) {
      const self = this;
      host = {
        get state() { return self.state; },
        get world() { return self.world; },
        get playerPos() { return self.controls.playerPos; },
        get roomPrivacyPermitted() { return self.roomPrivacyPermitted; },
        get isStarted() { return self.started; },
        get isModalOpen() { return self.modalOpen; },
        get isDialogueVisible() { return self.dialogue.visible; },
        get roomPrivacyCooldown() { return self.roomPrivacyCooldown; },
        set roomPrivacyCooldown(v) { self.roomPrivacyCooldown = v; },
        movePlayerTo: (x, y, z) => this.controls.playerPos.set(x, y, z),
        setWalkTarget: (x, z) => this.controls.setWalkTarget(x, z),
        playDoor: () => sfx.playDoor(false),
        syncAndSave: () => this.syncAndSave(),
        getJuraganCallName: () => this.getJuraganCallName(),
        openRpgDialogue: (cfg) => this.openRpgDialogue(cfg),
        portraitForTenant: (t) => this.portraitForTenant(t),
        portraitImageForTenant: (t) => this.portraitImageForTenant(t),
        toast: (msg) => this.toast(msg),
        closeModal: () => this.closeModal(),
      };
      this._tenantRoomPrivacyHost = host;
    }
    return host;
  }

  /** Keluar dari kamar penghuni — isinya di `./ui/tenantRoomPrivacy.ts`. */
  private stepOutOfRoom(roomIdx: number) {
    stepOutOfRoomState(this.getTenantRoomPrivacyHost(), roomIdx);
  }

  /** Apakah penghuni benar-benar di dalam kamar — isinya di `./ui/tenantRoomPrivacy.ts`. */
  private isTenantPhysicallyInRoom(roomIdx: number): boolean {
    return isTenantPhysicallyInRoomState(this.getTenantRoomPrivacyHost(), roomIdx);
  }

  /** Minta izin masuk kamar yang ditempati — isinya di `./ui/tenantRoomPrivacy.ts`. */
  private requestTenantRoomPermission(roomIdx: number, actionDesc: string, onGranted: () => void) {
    requestTenantRoomPermissionState(this.getTenantRoomPrivacyHost(), roomIdx, actionDesc, onGranted);
  }

  /** Teguran privasi kamar saat jam tidur/istirahat — isinya di `./ui/tenantRoomPrivacy.ts`. */
  private checkTenantRoomPrivacy(dt: number) {
    checkTenantRoomPrivacyState(this.getTenantRoomPrivacyHost(), dt);
  }

  private _autoCloseDoorsHost: AutoCloseDoorsHost | null = null;

  /** Tutup otomatis pintu kamar/mandi/laundry yang ditinggal — isinya di `./ui/autoCloseDoors.ts`. */
  private updateAutoCloseDoors() {
    let host = this._autoCloseDoorsHost;
    if (!host) {
      const self = this;
      host = {
        get state() { return self.state; },
        get playerPos() { return self.controls.playerPos; },
        get passedDoors() { return self.passedDoors; },
        onDoorOpened: () => {
          sfx.playDoor(true);
          self.world.syncState(self.state);
        },
        onDoorClosed: () => {
          sfx.playDoor(false);
          self.world.syncState(self.state);
        },
      };
      this._autoCloseDoorsHost = host;
    }
    updateAutoCloseDoorsState(host);
  }

  private fastTravelTo(targetId: FastTravelTargetId): void {
    if (this.ownerRoomActive || this.ownerRoomTransitioning) this.exitOwnerRoomImmediate();
    const spots = buildFastTravelSpots(this.state);
    const spot = spots.find((s) => s.id === targetId);
    if (!spot) return;
    if (!spot.unlocked) {
      sfx.playAlert();
      this.toast(spot.lockReason ?? `${spot.label} belum terbuka.`, 'warn');
      return;
    }
    this.controls.walkTarget = null;
    this.controls.standUp();
    this.world.setPlayerSitting(false);
    if (spot.zone === 'left_lot') {
      if (this.activeZone === 'left_lot') {
        this.controls.teleportTo(spot.x, spot.y, spot.z, spot.yaw);
        this.controls.syncCameraImmediate();
        this.toast(`Tiba di ${spot.label}!`, 'ok');
      } else {
        this.transitionToZone('left_lot');
      }
      return;
    }
    if (spot.zone === 'market') {
      if (this.activeZone === 'market') {
        this.controls.teleportTo(spot.x, spot.y, spot.z, spot.yaw);
        this.controls.syncCameraImmediate();
        this.toast(`Tiba di ${spot.label}!`, 'ok');
      } else {
        this.transitionToZone('market');
      }
      return;
    }
    if (this.activeZone !== 'kos') {
      this.returnToKosZoneImmediate();
    }
    this.controls.teleportTo(spot.x, spot.y, spot.z, spot.yaw);
    this.controls.syncCameraImmediate();
    this.currentTarget = null;
    this.renderer.shadowMap.needsUpdate = true;
    this.aaResetPending = true;
    this.toast(`Tiba di ${spot.label}!`, 'ok');
  }

  private enableDecorButton() {
    if (!this.decorButton) return;
    this.decorButton.classList.remove('hidden');
    if (this.furnitureShopButton) {
      this.furnitureShopButton.classList.remove('hidden');
      this.furnitureShopButton.onclick = () => {
        if (!this.ownerRoomActive || this.ownerRoomTransitioning || this.decorEditor || this.modalOpen ||
            this.phone.visible || this.photoModeActive || this.isSleepingWalk || this._sleepCutscene?.isActive()) return;
        cancelOwnerRoomDeskRead();
        this.controls.releasePointerLock();
        const host = this.ownerHouseHost();
        openOwnerFurnitureShop({ ...host, onTrade: host.onFurnitureTrade!, back: () => openOwnerHouseModal(host) });
      };
    }
    this.decorButton.onclick = () => {
      if (!this.ownerRoomActive || this.ownerRoomTransitioning || this.decorEditor || this.modalOpen ||
        this.phone.visible || this.photoModeActive || this.isSleepingWalk || this.controls.isSitting ||
        this._sleepCutscene?.isActive()) return;
      cancelOwnerRoomDeskRead();
      this.setCameraPanelOpen(false);
      this.controls.releasePointerLock();
      this.controls.setEnabled(false);
      this.modalOpen = true;
      this.decorEditor = openDecorEditor(this.world.ownerInterior, this.world.playerRoot,
        this.world.scene, this.renderer, layout => {
          this.decorEditor = null;
          this.modalOpen = false;
          if (this.disposed) return;
          this.controls.setEnabled(true);
          if (layout) {
            this.state.ownerDecor = layout;
            this.world.ownerInterior.layout.saved = layout;
            const p = OWNER_ROOM_ENTRY;
            this.controls.resetStandingAt(p.x, p.y, p.z, p.facingYaw);
            this.world.setPlayerSitting(false);
            this.save();
            this.toast('Dekor kamar diterapkan.', 'ok');
          }
          this.currentTarget = null;
          this.aaResetPending = true;
        });
    };
  }

  /** Lompat cepat ke Rumah Juragan dari pin Peta Kos: langsung masuk lewat pintu rumah. */
  private fastTravelToOwnerRoom(): void {
    if (this.ownerRoomActive || this.ownerRoomTransitioning) {
      this.toast('Kamu sudah di Rumah Juragan.', 'ok');
      return;
    }
    this.enterOwnerRoom();
  }

  /** Masuk ke dalam Rumah Juragan (kamar pribadi pemilik kos) lewat pintu teras. */
  private enterOwnerRoom(): void {
    if (this.ownerRoomActive || this.ownerRoomTransitioning || this.zoneTransitioning) return;
    if (this.activeZone !== 'kos') {
      this.returnToKosZoneImmediate();
    }
    this.ownerRoomTransitioning = true;
    this.controls.walkTarget = null;
    this.controls.standUp();
    this.world.setPlayerSitting(false);
    this.currentTarget = null;
    sfx.playDoor(true);
    this.zoneFade.toBlack(() => {
      if (!this.ownerRoomTransitioning) return;
      this.ownerRoomActive = true;
      this.world.enterOwnerRoom();
      this.enableDecorButton();
      this.controls.customWalkBounds = getOwnerRoomWalkBounds(this.state.ownerHouse?.house);
      this.controls.customGroundY = () => OWNER_ROOM_GROUND_Y;
      this.controls.teleportTo(
        OWNER_ROOM_ENTRY.x,
        OWNER_ROOM_ENTRY.y,
        OWNER_ROOM_ENTRY.z,
        OWNER_ROOM_ENTRY.facingYaw
      );
      this.renderer.shadowMap.needsUpdate = true;
      this.aaResetPending = true;
      this.zoneFade.fromBlack(() => {
        this.ownerRoomTransitioning = false;
      });
    });
  }

  /** Keluar dari Rumah Juragan kembali ke teras depan pintu. */
  private exitOwnerRoom(): void {
    if (!this.ownerRoomActive || this.ownerRoomTransitioning) return;
    this.ownerRoomTransitioning = true;
    this.controls.walkTarget = null;
    this.controls.standUp();
    this.world.setPlayerSitting(false);
    this.currentTarget = null;
    sfx.playDoor(true);
    this.zoneFade.toBlack(() => {
      if (!this.ownerRoomTransitioning) return;
      this.finishExitOwnerRoom();
      this.zoneFade.fromBlack(() => {
        this.ownerRoomTransitioning = false;
      });
    });
  }

  private finishExitOwnerRoom(): void {
    this.decorEditor?.cancel();
    this.decorButton?.classList.add('hidden');
    this.furnitureShopButton?.classList.add('hidden');
    cancelOwnerRoomDeskRead();
    // Keluar rumah di tengah animasi tidur (mis. lompat cepat dari HP atau muat save):
    // lepas pose berbaring supaya tidak menarik pemain kembali ke kasur.
    if (this._sleepCutscene?.isActive()) {
      this._sleepCutscene.stop();
      this.isSleepingWalk = false;
    }
    this.ownerRoomActive = false;
    this.ownerRoomTransitioning = false;
    this.world.exitOwnerRoom();
    this.controls.customWalkBounds = null;
    this.controls.customGroundY = null;
    this.controls.teleportTo(
      OWNER_ROOM_EXTERIOR_SPAWN.x,
      OWNER_ROOM_EXTERIOR_SPAWN.y,
      OWNER_ROOM_EXTERIOR_SPAWN.z,
      OWNER_ROOM_EXTERIOR_SPAWN.facingYaw
    );
    this.renderer.shadowMap.needsUpdate = true;
    this.aaResetPending = true;
  }

  /** Bangun tidur di Rumah Juragan: tetap di dalam kamar, berdiri di samping kasur. */
  private wakeInOwnerRoomImmediate(): void {
    this.zoneFade.fromBlack();
    this.ownerRoomActive = true;
    this.ownerRoomTransitioning = false;
    this.world.enterOwnerRoom();
    this.controls.customWalkBounds = getOwnerRoomWalkBounds(this.state.ownerHouse?.house);
    this.controls.customGroundY = () => OWNER_ROOM_GROUND_Y;
    this.enableDecorButton();
    const bed = this.world.ownerInterior.layout.get('bed');
    const wake = this.state.ownerDecor?.bed ? worldPoint(bed, 0, 1.49) : OWNER_ROOM_WAKE_SPOT;
    this.controls.resetStandingAt(wake.x, wake.y, wake.z, wake.facingYaw);
    this.world.setPlayerSitting(false);
    this.currentTarget = null;
    this.renderer.shadowMap.needsUpdate = true;
    this.aaResetPending = true;
  }

  private exitOwnerRoomImmediate(): void {
    if (!this.ownerRoomActive && !this.ownerRoomTransitioning) return;
    this.zoneFade.fromBlack();
    this.finishExitOwnerRoom();
  }

  private marketShopHost(): MarketShopModalHost {
    const cbs = this.createPhoneCallbacks();
    return {
      currentState: () => this.state,
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      toast: (msg, variant) => this.toast(msg, variant),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      syncAndSave: () => this.syncAndSave(),
      refreshPhone: () => this.phone.refresh(this.state),
      buyGlobalUpgrade: (id) => cbs.onBuyUpgrade(id),
      buyExteriorPaint: (paintId) => cbs.onBuyExteriorPaint(paintId),
      buyOrEquipKosTheme: (themeId) => this.buyOrEquipKosTheme(themeId),
      buyYardDecor: (decorId) => this.buyYardDecor(decorId),
      openAdoptPetModal: (kind, price) => this.openAdoptPetModal(kind, price),
    };
  }

  private readonly gardenRainSync = new GardenRainSync();

  private syncRainWateringOnChange(force = false): void {
    if (this.gardenRainSync.shouldSync(this.state, force) && syncRainAutoWater(this.state) > 0) {
      this.leftLotZone?.syncGarden(this.state.leftLotGarden);
    }
  }

  /** Auto-dispose zona samping yang lama tidak dikunjungi untuk menjaga VRAM. */
  private maybeDisposeIdleSideZones(dt: number): void {
    if (this.zoneTransitioning) return;
    this.sideZoneIdleCheckTimer += dt;
    if (this.sideZoneIdleCheckTimer < 5) return;
    this.sideZoneIdleCheckTimer = 0;
    const now = Date.now();
    const pressure = this.resourcePressureUntil > now;
    const expireLeftLot = this.leftLotZone && this.sideZoneDisposer.shouldDispose(
      'left_lot', this.activeZone, this.graphicsPreset, this.isMobileDevice, now, pressure ? 30_000 : undefined);
    const expireMarket = this.marketZone && this.sideZoneDisposer.shouldDispose(
      'market', this.activeZone, this.graphicsPreset, this.isMobileDevice, now, pressure ? 30_000 : undefined);
    if (!expireLeftLot && !expireMarket) { this.zoneReleaseGate.reset(); return; }
    if (!this.zoneReleaseGate.canRun(now, !pressure && this.controls.isInputActive(), 2000)) {
      this.sideZoneIdleCheckTimer = 4.75;
      return;
    }
    if (expireLeftLot && this.leftLotZone) {
      this.sideZoneOcclusion.clearForScene(this.leftLotZone.scene);
      disposeSideZoneGpuExtras(this.leftLotZone.scene);
      this.leftLotZone.dispose();
      this.leftLotZone = null;
      this.leftLotPortalMarker = null;
      this.leftLotWestPortalMarker = null;
      this.sideZoneDisposer.clear('left_lot');
    }
    // Never release two large scenes in the same frame. If both expired,
    // check the second on a later frame; memory pressure still skips the input gate.
    if (expireLeftLot && expireMarket) { this.sideZoneIdleCheckTimer = 5; return; }
    if (expireMarket && this.marketZone) {
      this.sideZoneOcclusion.clearForScene(this.marketZone.scene);
      disposeSideZoneGpuExtras(this.marketZone.scene);
      this.marketZone.dispose();
      this.marketZone = null;
      this.marketPortalMarker = null;
      this.sideZoneDisposer.clear('market');
    }
  }

  /**
   * OPT-50: setelah beberapa detik tanpa input, bangun zona samping berikutnya di latar
   * belakang supaya transisi portal tidak terasa jeda. Desktop Tinggi boleh membuat scene;
   * HP/preset rendah hanya mengunduh kode, tanpa mengalokasikan scene atau tekstur GPU.
   */
  private maybePreloadNextZone(dt: number): void {
    if (!this.started || this.activeZone !== 'kos' || this.zoneTransitioning) return;
    if (this.modalOpen || this.phone.visible || this.controls.isInputActive()) {
      this.zonePreloadIdleSec = 0;
      return;
    }
    const canBuildInBackground = !this.batterySaver && !this.isMobileDevice && this.graphicsPreset === 'tinggi';
    if (canBuildInBackground ? this.leftLotZone && this.marketZone : this.gardenModulePrefetched) return;
    this.zonePreloadIdleSec += dt;
    if (this.zonePreloadIdleSec < 3) return;
    this.zonePreloadIdleSec = 0;
    if (!canBuildInBackground) {
      // Smartphone: prefetch code only. Do not create a second scene/GL textures in the background.
      this.gardenModulePrefetched = true;
      prefetchMapLoadingArt();
      if (!this.batterySaver) prefetchMapNetworkAssets();
      void Promise.all([import('./world/sideZone/leftLotScene'), import('./world/sideZone/marketScene')]).catch(() => { this.gardenModulePrefetched = false; });
      return;
    }
    if (!this.leftLotZone) {
      void this.buildSideZone('left_lot').catch(() => {});
    } else if (!this.marketZone) {
      void this.buildSideZone('market').catch(() => {});
    }
  }

  /** Bangun zona samping tanpa memindahkan pemain (dipakai preload idle & transisi portal). */
  private async buildSideZone(target: 'left_lot' | 'market'): Promise<void> {
    if (target === 'left_lot' && !this.leftLotZone) {
      const { LeftLotZone } = await import('./world/sideZone/leftLotScene');
      if (this.disposed || this.leftLotZone) return;
      const zone = await LeftLotZone.build(() => this.disposed || !!this.leftLotZone);
      if (!zone) return;
      this.leftLotZone = zone;
      this.leftLotPortalMarker = createPortalFloorMarker(11.85, 0.05, 7.8, Math.PI / 2, 0xfbbf24);
      this.leftLotZone.scene.add(this.leftLotPortalMarker.group);
      this.leftLotWestPortalMarker = createPortalFloorMarker(-12.15, 0.05, 9.35, -Math.PI / 2, 0x38bdf8);
      this.leftLotZone.scene.add(this.leftLotWestPortalMarker.group);
      this.leftLotZone.onLightningThunder = (distance, pan) => {
        sfx.playThunder(distance, pan);
      };
      this.leftLotZone.setGraphicsPreset(this.graphicsPreset, this.world.scene.environment, this.isMobileDevice);
      this.leftLotZone.setWeatherFxEnabled(this.weatherFxEnabled);
      this.sideZoneDisposer.touch('left_lot', Date.now());
    } else if (target === 'market' && !this.marketZone) {
      const { MarketZone } = await import('./world/sideZone/marketScene');
      if (this.disposed || this.marketZone) return;
      this.marketZone = new MarketZone();
      this.marketPortalMarker = createPortalFloorMarker(-20.85, 0.06, 6.1, -Math.PI / 2, 0x38bdf8);
      this.marketZone.scene.add(this.marketPortalMarker.group);
      applyGraphicsPresetToScene(this.marketZone.scene, this.graphicsPreset, this.world.scene.environment, this.isMobileDevice);
      this.marketZone.setWeatherFxEnabled(this.weatherFxEnabled);
      this.sideZoneDisposer.touch('market', Date.now());
    }
  }

  private returnToKosZoneImmediate(): void {
    if (this.ownerRoomActive || this.ownerRoomTransitioning) this.exitOwnerRoomImmediate();
    if (this.activeZone === 'kos') return;
    const prevZone = this.activeZone;
    this.sideZoneOcclusion.restoreAll();
    this.sideZoneDisposer.touch(prevZone, Date.now());
    closeLeftLotFishingOverlay();
    this.leftLotZone?.cancelGardenActionAnim(this.world.playerRoot);
    this.activeZone = 'kos';
    this.controls.customWalkBounds = null;
    this.controls.customGroundY = null;
    this.controls.walkTarget = null;
    this.world.scene.add(this.world.playerRoot);
    if (prevZone === 'market') {
      this.controls.playerPos.set(33.5, 0, 6.25);
      this.controls.charFacingYaw = -Math.PI / 2;
    } else {
      this.controls.playerPos.set(-10.2, 0, 4.4);
      this.controls.charFacingYaw = 0;
    }
    this.marketEnteredFromWestGate = false;
    this.portalWalkthrough.armSpawnCooldown();
    this.controls.syncCameraImmediate();
    this.currentTarget = null;
    this.renderer.shadowMap.needsUpdate = true;
    this.aaResetPending = true;
  }

  /** Coba aktifkan/matikan sprint lock; bila ditolak karena stamina kurang, beri feedback. */
  private tryToggleSprintLock(): boolean {
    const wasLocked = this.controls.sprintLocked;
    const active = this.controls.toggleSprintLock();
    if (!active && !wasLocked && !this.controls.sprintLocked) this.staminaLowFeedback();
    return active;
  }

  /** Feedback singkat saat stamina tidak cukup untuk lari (cooldown 2,5 detik). */
  staminaLowFeedback(): void {
    const now = performance.now();
    if (now - this.lastStaminaWarnAt < 2500) return;
    this.lastStaminaWarnAt = now;
    const fill = this.elEnergyFill;
    if (fill?.parentElement) {
      fill.parentElement.classList.remove('energy-low-pulse');
      void fill.parentElement.offsetWidth;
      fill.parentElement.classList.add('energy-low-pulse');
    }
    if (this.started) {
      sfx.playAlert();
      this.toast('⚡ Stamina kurang — ngopi atau pulang ke Rumah Juragan buat tidur ya!', 'warn');
    }
  }

  /**
   * Bar progres kecil di HUD untuk aktivitas berdurasi (UX-53): pembangunan/renovasi,
   * pemasangan router, & mesin cuci/pengering yang sedang jalan. Hilang otomatis saat
   * aktivitas selesai/dibatalkan; DOM hanya disentuh saat label/waktu/persen berubah.
   */
  private updateActivityBar(nowMs: number, hidden: boolean): void {
    let els = this._activityBarElements;
    if (!els) {
      els = {
        root: this.elHudActivityBar,
        name: this.elHudActivityName,
        time: this.elHudActivityTime,
        fill: this.elHudActivityFill,
      };
      this._activityBarElements = els;
    }
    const snap = this._activitySnapshot;
    if (hidden) {
      snap.active = false;
    } else {
      readTimedActivity(nowMs, snap);
      if (!snap.active) {
        const p = this.controls.playerPos;
        if (
          isPlayerInsideLaundryZone(
            this.activeZone,
            p.x,
            p.z,
            Boolean(this.state.upgrades.laundry_mewah)
          )
        ) {
          fillActiveLaundryActivity(this.state, snap);
        }
      }
    }
    renderHudActivity(els, this._activityCache, snap);
  }

  /** Pudarkan panel HUD sekunder saat dekat objek interaktif atau kamera terlalu dekat (UX-28). */
  private updateHudFocusDim(suppressed: boolean): void {
    let near = false;
    if (!suppressed && this.started) {
      if (this.currentTarget !== null) {
        near = true;
      } else {
        const dx = this.camera.position.x - this.controls.playerPos.x;
        const dy = this.camera.position.y - (this.controls.playerPos.y + 1.2);
        const dz = this.camera.position.z - this.controls.playerPos.z;
        near = dx * dx + dy * dy + dz * dz < 2.1 * 2.1;
      }
    }
    if (near === this.lastHudFocusDim) return;
    this.lastHudFocusDim = near;
    document.body.classList.toggle('hud-focus-dim', near);
  }

  private ensureObjArrowParts(el: HTMLElement): void {
    if (
      this._objArrowChev &&
      this._objArrowChev.isConnected &&
      this._objArrowLbl &&
      this._objArrowLbl.isConnected
    ) {
      return;
    }
    const existingChev = el.querySelector('.obj-arrow-chev');
    const existingLbl = el.querySelector('.obj-arrow-lbl');
    if (existingChev instanceof HTMLElement && existingLbl instanceof HTMLElement) {
      this._objArrowChev = existingChev;
      this._objArrowLbl = existingLbl;
      return;
    }
    const chev = document.createElement('span');
    chev.className = 'obj-arrow-chev';
    chev.textContent = '➤';
    const lbl = document.createElement('span');
    lbl.className = 'obj-arrow-lbl';
    el.replaceChildren(chev, lbl);
    this._objArrowChev = chev;
    this._objArrowLbl = lbl;
  }

  private hideOffscreenObjectiveArrow(el: HTMLElement): void {
    if (!this.lastObjArrowVisible) return;
    this.lastObjArrowVisible = false;
    el.classList.add('hidden');
  }

  private updateOffscreenObjectiveArrow(hide: boolean): void {
    const el = this.elHudObjArrow;
    if (!el) return;
    if (hide || !this.started) {
      this.hideOffscreenObjectiveArrow(el);
      return;
    }
    // Scratch dipakai ulang tiap frame: tanpa objek target/arrow/string key baru di render loop.
    const target = this._objArrowTarget;
    if (!fillActiveObjectiveTarget(this.state, this.activeZone, target)) {
      this.hideOffscreenObjectiveArrow(el);
      return;
    }
    this._objArrowVec.set(target.x, target.y, target.z);
    this._objArrowVec.applyMatrix4(this.camera.matrixWorldInverse);
    const behind = this._objArrowVec.z > 0;
    this._objArrowVec.set(target.x, target.y, target.z).project(this.camera);
    const arrow = this._objArrowResult;
    computeOffscreenArrowInto(
      this._objArrowVec.x,
      this._objArrowVec.y,
      behind,
      this.stageWidth,
      this.stageHeight,
      arrow
    );
    if (!arrow.visible) {
      this.hideOffscreenObjectiveArrow(el);
      return;
    }
    const distance = this.activeZone === 'kos' && target.pinned
      ? Math.round(Math.hypot(target.x - this.controls.playerPos.x, target.z - this.controls.playerPos.z)) : null;
    const isNewlyVisible = !this.lastObjArrowVisible;
    const labelChanged =
      isNewlyVisible || distance !== this.lastObjArrowDistance || target.label !== this.lastObjArrowLabel;
    const moved = isNewlyVisible || arrow.leftPx !== this.lastObjArrowLeft || arrow.topPx !== this.lastObjArrowTop;
    const angleChanged = isNewlyVisible || arrow.angleDeg !== this.lastObjArrowAngle;
    if (labelChanged || moved || angleChanged) {
      this.lastObjArrowVisible = true;
      this.lastObjArrowDistance = distance;
      this.lastObjArrowLabel = target.label;
      this.lastObjArrowLeft = arrow.leftPx;
      this.lastObjArrowTop = arrow.topPx;
      this.lastObjArrowAngle = arrow.angleDeg;
      el.classList.remove('hidden');
      if (moved) {
        el.style.left = `${arrow.leftPx}px`;
        el.style.top = `${arrow.topPx}px`;
      }
      this.ensureObjArrowParts(el);
      if (angleChanged && this._objArrowChev) {
        this._objArrowChev.style.transform = `rotate(${arrow.angleDeg}deg)`;
      }
      if (labelChanged && this._objArrowLbl) {
        this._objArrowLbl.textContent =
          target.label + (distance == null ? '' : ' · ' + distance + ' m');
      }
    }
  }

  private transitionToZone(target: 'kos' | 'left_lot' | 'market', spawn: 'default' | 'lake_top' | 'market_gang_west' = 'default'): void {
    if (this.zoneTransitioning || this.activeZone === target || this.recoveryPaused) return;
    this.flushSaveNow();
    if (this.ownerRoomActive || this.ownerRoomTransitioning) this.exitOwnerRoomImmediate();
    const prevZone = this.activeZone;
    this.zoneTransitioning = true;
    this.portalWalkthrough.armSpawnCooldown();
    this.sideZoneOcclusion.restoreAll();
    if (prevZone !== 'kos') {
      this.sideZoneDisposer.touch(prevZone, Date.now());
    }
    this.controls.walkTarget = null;
    this.controls.standUp();
    sfx.playZoneTransition();
    sfx.pulseZoneCrossfade(400);

    // Harvest Moon-style: layar menggelap cepat dulu, peta baru disiapkan saat layar hitam,
    // lalu layar menguat perlahan ke peta tujuan.
    this.zoneFade.toBlack(() => {
      void this.performZoneSwitch(target, spawn, prevZone);
    }, target);
  }

  private async performZoneSwitch(
    target: 'kos' | 'left_lot' | 'market',
    spawn: 'default' | 'lake_top' | 'market_gang_west',
    prevZone: 'kos' | 'left_lot' | 'market'
  ): Promise<void> {
    if (this.disposed) return;
    this.zoneLoading = true;
    const loadAbort = new AbortController();
    this.mapLoadAbort = loadAbort;
    const assetStart = mapAssetSnapshot();
    const report = ({ loaded, total }: { loaded: number; total: number }) => {
      // Denominator can grow as GLTF discovers textures. 100% is reserved for a rendered map.
      if (total > 0) this.zoneFade.mapStage('Memuat aset dan lingkungan…', Math.min(94, loaded / total * 94));
      else this.zoneFade.mapStage('Menyiapkan lingkungan…');
    };
    try {
      // Kos composer is unused in side zones. Release its render targets before building
      // the garden, reducing peak VRAM on mobile, and reset any saved temporal jitter.
      if (target !== 'kos' && this.isMobileDevice && this.postProcess) {
        this.postProcess.dispose();
        this.postProcess = null;
        this.camera.clearViewOffset();
      }
      if (target !== 'kos') await withMapBuildDeadline(() => this.buildSideZone(target), loadAbort.signal);
      if (this.disposed) return;
      if (target === 'market') this.marketZone?.prepareForEntry();
      if (target === 'left_lot') this.leftLotZone?.preparePlants(this.state.day);
      // Wait before reparenting the player; on timeout the previous map stays usable.
      await waitForMapAssets(assetStart, report, loadAbort.signal);
      if (this.disposed) return;
      closeLeftLotFishingOverlay();
      this.leftLotZone?.cancelGardenActionAnim(this.world.playerRoot);
      if (target === 'left_lot') {
        if (!this.leftLotZone) {
          throw new Error('Side zone was not built');
        }
        this.leftLotZone.setGraphicsPreset(this.graphicsPreset, this.world.scene.environment, this.isMobileDevice);
        this.leftLotZone.setWeatherFxEnabled(this.weatherFxEnabled);
        this.sideZoneDisposer.touch('left_lot', Date.now());
        this.activeZone = 'left_lot';
        this.leftLotZone.scene.add(this.world.playerRoot);
        syncRainAutoWater(this.state);
        this.leftLotZone.syncGarden(enableGardenField(this.state));
        this.leftLotZone.syncShippingBin(ensureLeftLotShippingBin(this.state));
        this.leftLotZone.syncHotItem(this.state.day, this.state);
        this.leftLotZone.syncExpansion(ensureLeftLotExpansion(this.state));
        this.leftLotZone.syncLighting(this.state.timeOfDay, this.state.weather ?? 'sunny', this.state.day);
        this.world.applySharedEnvironmentTo(
          this.leftLotZone.scene,
          this.state.timeOfDay,
          this.state.weather ?? 'sunny'
        );
        this.controls.customWalkBounds = this.leftLotZone.walkBounds;
        this.controls.customGroundY = (x, z) =>
          this.leftLotZone ? this.leftLotZone.getGroundY(x, z) : 0;
        this.controls.playerPos.set(11.4, 0, 6.25);
        this.controls.charFacingYaw = -Math.PI / 2;
        if (spawn === 'lake_top') {
          // Kembali dari gang kecil pasar lewat gapura barat -> mendarat di depan gapura barat Lahan Kiri.
          this.marketEnteredFromWestGate = false;
          this.controls.playerPos.set(-10.6, 0, 7.8);
          this.controls.charFacingYaw = Math.PI / 2;
        }
        this.toast('🌱 Kebun & Danau KosKita — siap tanam & panen!', 'ok');
      } else if (target === 'market') {
        if (!this.marketZone) {
          throw new Error('Side zone was not built');
        }
        applyGraphicsPresetToScene(this.marketZone.scene, this.graphicsPreset, this.world.scene.environment, this.isMobileDevice);
        this.marketZone.setWeatherFxEnabled(this.weatherFxEnabled);
        this.sideZoneDisposer.touch('market', Date.now());
        this.activeZone = 'market';
        this.marketZone.scene.add(this.world.playerRoot);
        this.marketZone.syncDailyPromo(this.state.day);
        this.marketZone.syncLighting(this.state.timeOfDay, this.state.weather ?? 'sunny', this.state.day);
        this.world.applySharedEnvironmentTo(
          this.marketZone.scene,
          this.state.timeOfDay,
          this.state.weather ?? 'sunny'
        );
        this.controls.customWalkBounds = this.marketZone.walkBounds;
        this.controls.customGroundY = (x, z) =>
          this.marketZone ? this.marketZone.getGroundY(x, z) : 0;
        this.controls.playerPos.set(-18.8, 0, 6.1);
        this.controls.charFacingYaw = Math.PI / 2;
        this.marketEnteredFromWestGate = false;
        if (spawn === 'market_gang_west') {
          // Muncul di mulut gang kecil pasar (di luar kotak portal balik), menghadap jalan pasar.
          this.controls.playerPos.set(-10.4, 0, -3.2);
          this.controls.charFacingYaw = 0;
          this.marketEnteredFromWestGate = true;
        }
        this.toast('🏪 Pasar Kampung RT 04 — 7 ruko belanja tanpa ongkir (cek jam buka tiap ruko ya)!', 'ok');
        this.rememberIntroVisit('pasar');
      } else {
        this.activeZone = 'kos';
        this.marketEnteredFromWestGate = false;
        this.world.scene.add(this.world.playerRoot);
        this.controls.customWalkBounds = null;
        this.controls.customGroundY = null;
        if (prevZone === 'market') {
          this.controls.playerPos.set(33.5, 0, 6.25);
          this.controls.charFacingYaw = -Math.PI / 2;
          this.toast('🏠 Kembali ke KosKita (Ujung Jalan Kanan)', 'ok');
        } else {
          this.controls.playerPos.set(-10.2, 0, 4.4);
          this.controls.charFacingYaw = 0;
          this.toast('🏠 Kembali ke KosKita (Gang Samping)', 'ok');
        }
      }
      this.controls.syncCameraImmediate();
      this.currentTarget = null;
      this.renderer.shadowMap.needsUpdate = true;
      this.aaResetPending = true;

      // Weather/season/state sync can request additional models.
      const assets = await waitForMapAssets(assetStart, report, loadAbort.signal);
      if (this.disposed) return;
      this.zoneFade.mapStage('Menyiapkan tampilan…', 96);
      const lighting = target === 'market' ? this.marketZone : target === 'left_lot' ? this.leftLotZone : null;
      await warmMapShaders(() => lighting
        ? lighting.compileLightingVariants(this.renderer, this.camera)
        : this.renderer.compileAsync(this.scene(), this.camera), loadAbort.signal);
      if (this.disposed) return;
      if (this.contextLost) throw new Error('WebGL context unavailable');
      this.renderScene();
      if (target === 'left_lot' && this.isAndroidDevice && this.graphicsPreset === 'standar') {
        try {
          this.leftLotZone?.warmEntry(this.renderer, this.camera);
        } catch (error) {
          if (this.contextLost) throw error;
          console.warn('[lake] optional warmup skipped', error);
        }
      }
      this.zoneFade.mapStage('Siap!', 100);
      if (assets.errors.length) this.toast('Sebagian dekorasi belum termuat. Peta tetap bisa dimainkan.', 'warn');

    } catch (err) {
      if (!this.disposed) {
        console.warn('[side-zone] setup failed', err);
        // Any scene setup exception (not only import failure) must unlock the portal.
        // If it happened after reparenting, place the player safely back at Kos.
        if (this.activeZone !== prevZone && this.activeZone !== 'kos') this.returnToKosZoneImmediate();
        this.toast('Area belum berhasil dimuat. Coba masuk lagi.', 'warn');
      }
    } finally {
      this.mapLoadAbort = null;
      this.zoneLoading = false;
      if (!this.disposed) this.zoneFade.fromBlack(() => {
        this.zoneTransitioning = false;
      });
    }
  }

  private scene() {
    if (this.activeZone === 'left_lot' && this.leftLotZone) return this.leftLotZone.scene;
    if (this.activeZone === 'market' && this.marketZone) return this.marketZone.scene;
    return this.world.scene;
  }
}

export function startGame(): void {
  requestAnimationFrame(() => requestAnimationFrame(launchGame));
}

function launchGame(): void {
  // `?seed=123` membuat urutan acak bisa diulang untuk reproduksi bug; tanpa seed tidak berubah apa pun.
  installSeededRandomFromQuery(window.location.search);
  if (isCapacitorNativePlatform()) {
    void hydrateDefaultSaveStorage()
      .catch(() => {})
      .finally(() => {
        runGameBoot(() => { new JuraganKosGame(); }, showGameBootFailure);
      });
  } else {
    runGameBoot(() => { new JuraganKosGame(); }, showGameBootFailure);
  }
}
