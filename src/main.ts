import * as THREE from 'three';
import './style.css';
import { setTextureMaxAnisotropy, setTextureQualityScale } from './world/stylized';
import { createPostProcess, type PostProcessRig } from './world/postProcess';
import { getSeasonForDay, pickWeatherForSeason } from './game/core/seasons.ts';
import {
  CameraDistancePreset,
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
import { createDefaultLaundryState, createDefaultRiskState, createInitialState, createRoom, loadState } from './game/save/saveState';
import {
  blockBFloor2MissingRequirements,
  blockBMissingRequirements,
  canBuildBlockBFloor2,
  canBuildFloor2,
  canBuyFasadMewah,
  canBuyTamanMewah,
  canOpenBlockB,
  canUseKosTheme,
  fasadMewahMissingRequirements,
  floor2MissingRequirements,
  canBuildLift,
  canBuyRakSepatu,
  canBuyWifiPro,
  canHireKosGuard,
  canUpgradeLaundryMewah,
  getNextExpansionReminder,
  groundFloorFullyOccupied,
  isBuildingPainted,
  isHiddenUpgrade,
  isRoomFloorFull,
  kosGuardMissingRequirements,
  laundryMewahMissingRequirements,
  liftMissingRequirements,
  rakSepatuMissingRequirements,
  wifiProMissingRequirements,
} from './game/progressionRules';
import { backupCurrentSave } from './game/save/saveBackup';
import { SaveManager } from './game/save/saveManager';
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
import { describeJuraganLevel } from './game/core/progression';
import { computeEffectiveRoomRent, getRoomBlock } from './game/economy/roomRent';
import {
  applyGlobalUpgradeRentAdjustment,
  applyRoomUpgradeRentAdjustment,
  computeRoomEffectiveRentForState,
  resolveRentNegotiation,
} from './game/economy/rentUpgrade';
import { shouldGuardBuyBedFirst } from './game/core/qaResilience';
import { DEFAULT_CAMERA_PRESET, isCameraDistancePreset } from './controls/cameraPresets';
import { clearPhoneBadge, pushPhoneBadge, syncPhoneBadgeSeen } from './game/core/phoneBadge';
import {
  DAILY_TASKS_ALL_DONE_TOAST,
  markDailyTasksCelebrated,
  shouldCelebrateDailyTasks,
  type DailyTaskId,
} from './game/core/dailyTaskList';
import {
  computeRoomRent,
  EXTERIOR_PAINT_CATALOG,
  formatRp as formatRupiah,
  FURNITURE_CATALOG,
  generateProspectiveTenant,
  getWallPaint,
  GLOBAL_UPGRADES,
  KOS_THEME_CATALOG,
  LAUNDRY_CUSTOMER_POOL,
  roomHasBed,
  YARD_DECOR_CATALOG,
} from './data/data';
import {
  ensureStoryProgress,
  getActiveChapter,
  getCurrentPlayerLevel,
  getRivalStats,
  MAX_STORY_LEVEL,
  syncAlumni,
} from './story/story';
import { TENANT_SIDE_STORIES } from './story/sideStories';
import { CHARACTER_ARCS } from './story/arcs';
import { ENDING_CATALOG, getEndingSummary, recordEndingIfNeeded } from './story/endings';
import { ACHIEVEMENTS } from './story/achievements';
import { STORY_MILESTONES } from './story/milestones';
import { applyRatingDelta, BILLING_CYCLE_DAYS, computeMinInstallment, ECONOMY_CONFIG, effectiveLateChance, getRatingTierInfo, hasSuppliesInStock, loanBalanceAfterBorrow, nextRentBillDay, politePayDelayDays } from './data/economyConfig';
import { decideRentDay } from './game/economy/rentDay';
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
import { getWhatsAppThreadKey } from './ui/phone/whatsAppTab';
import { QuaterniusCharOptions } from './world/QuaterniusCharacterLoader';
import { playCinematic } from './ui/dialogue/cinematic';
import {
  openBuDewiStoryEpisode as openBuDewiStoryEpisodeDialog,
  openChapterCelebrationDialogue as openChapterCelebrationDialog,
  openEpilogueEndingModal as openEpilogueEndingDialog,
  openKangUjangStoryEpisode as openKangUjangStoryEpisodeDialog,
  openRivalSomadVisitDialogue as openRivalSomadVisitDialog,
  type StoryEpisodesHost,
} from './ui/dialogue/storyEpisodes';
import {
  maybeTriggerDailyDramaDialog,
  maybeTriggerDilemmaOrWeeklyOrIncidentDialog,
  type DailyEventsHost,
} from './ui/dialogue/dailyEvents';
import { handleWarungCustomerInteraction } from './ui/interactions/warungCustomer';
import { notifyDoorPackageWaAction } from './ui/interactions/doorPackageWa';
import { openCharacterArcStepDialog } from './ui/dialogue/characterArcStep';
import { tickLaundrySystem, type LaundryTickHost } from './game/laundryTick';
import type { HelpTab } from './ui/help/helpContent';
import { renderSettingsModalHtml, type SettingsTab } from './ui/settings/settingsContent';
import { escapeHtml } from './ui/html';
import { renderBankruptcyModalHtml } from './ui/modals/bankruptcyModal';
import { renderIntroLetterModalHtml } from './ui/modals/introLetterModal';
import type { StarterTraitId } from './types';
import { HUD_TOUR_STEPS, renderHudTourCard } from './ui/help/hudTour';
import { pauseMenuText } from './ui/modals/pauseMenu';
import {
  openNewGameDifficultyModal,
  openTitleSlotPickerModal,
  syncReturnToTitleDom,
  type TitleScreenHost,
} from './ui/titleScreen';
import { playIntroReveal } from './ui/introReveal';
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
  DIFFICULTY_PRESETS,
  getDifficulty,
  loadDifficultyPreference,
  saveDifficultyPreference,
  scaleLateChance,
  setDifficulty,
  type DifficultyId,
} from './game/core/difficulty';
import { getTextSpeedId, setTextSpeed, TEXT_SPEED_ORDER, TEXT_SPEEDS } from './ui/settings/textSpeed';
import { applyTextScaleToBody, getTextScaleId, setTextScale, TEXT_SCALE_ORDER, TEXT_SCALES } from './ui/settings/textScale';
import {
  applyReducedMotionToBody,
  getMotionPreference,
  resolveReducedMotion,
  setMotionPreference,
  type MotionPreference,
} from './ui/settings/motionPref';
import { clearErrorLog, formatErrorReport, loadErrorLog, recordRuntimeError } from './game/core/errorLog';
import { installSeededRandomFromQuery } from './game/core/rng';
import { isInteractionSkipped, type InteractionProbe } from './game/core/interactionRules';
import { computeObjectiveHint } from './game/core/objectiveHint';
import { consumeLaundrySupplies, laundryPricePerItem } from './game/economy/laundryService';
import { supplyPackCost } from './game/economy/supplyService';
import { isBuDewiOpenTime, isLaundryOpenTime } from './game/economy/businessHours';
import { staffGoingHomeWaMessages } from './game/economy/staffHomeWa';
import { openExportSaveModal, openImportSaveModal } from './ui/modals/saveModals';
import { sendRentReminderWaAction } from './ui/interactions/rentReminderWa';
import { handleLaundryMachineInteractAction } from './ui/interactions/laundryMachineInteract';
import { refreshTenantActivitiesTick } from './game/tenantActivityRefresh';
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
import { launchBrewCoffeeMinigame } from './ui/modals/brewCoffeeMinigame';
import { launchSweepCleanMinigame } from './ui/modals/sweepCleanMinigame';
import { isPointInsideLaundryInterior, LAUNDRY_BASIC_LOT, LAUNDRY_LOT } from './world/laundryBounds';
import type { LaundryCamView } from './controls/camera';
import { openRoomsModal } from './ui/modals/roomsModal';
import { openTenantModal, type TenantModalHost } from './ui/modals/tenantModal';
import { openSettingsModal, type SettingsModalHost } from './ui/modals/settingsModal';
import { openProspectiveModal, type ProspectiveModalHost } from './ui/modals/prospectiveModal';
import { openWarungCashierModal, type WarungCashierModalHost } from './ui/modals/warungCashierModal';
import { openLaundryCashierModal, type LaundryCashierModalHost } from './ui/modals/laundryCashierModal';
import { openLaundryPanelModal, type LaundryPanelModalHost } from './ui/modals/laundryPanelModal';
import { updateHUD, type HudUpdateHost } from './ui/hud/updateHud';
import { updateRoomDoorLabel, type RoomDoorLabelHost } from './ui/hud/roomDoorLabel';
import { openDaySummaryModal, type DaySummaryModalHost } from './ui/modals/daySummaryModal';
import { openBuDewiWarungModal, type BuDewiWarungModalHost } from './ui/modals/buDewiWarungModal';
import { advanceToNextDay, type AdvanceDayHost } from './ui/advanceDay';
import { performBathDoorInteraction, performRoomDoorInteraction, type RoomDoorHost } from './ui/interactions/roomDoor';
import {
  performAdjacentLotInteraction,
  performBannerInteraction,
  performFutureLotInteraction,
  type LotAndBannerHost,
} from './ui/interactions/lotAndBanner';
import {
  performBedSleepInteraction,
  performNightGuestInteraction,
  performProspectiveInteraction,
  performTenantInteraction,
  type TenantsAndGuestsHost,
} from './ui/interactions/tenantsAndGuests';
import {
  performBenchInteraction,
  performElevatorInteraction,
  performOjolCourierInteraction,
  type OutdoorHost,
} from './ui/interactions/outdoor';
import {
  performLaundryCustomerInteraction,
  performLaundryDoorInteraction,
  performLaundryIroningInteraction,
  performLaundryMachineInteraction,
  performLaundryStainBoardInteraction,
  performSideBusinessInteraction,
  performWarungCustomerInteraction,
  performWarungTendaInteraction,
  type BusinessInteractionHost,
} from './ui/interactions/business';
import {
  performPetCatInteraction,
  performPetDogInteraction,
  performPlacedPlantInteraction,
  performRivalSomadInteraction,
  performStaffNpcInteraction,
  performStreetNpcInteraction,
  type PlantsPetsAndNpcsHost,
} from './ui/interactions/plantsPetsAndNpcs';
import { performTrashInteraction, performWeedInteraction, performYardChoreInteraction, type YardTrashHost } from './ui/interactions/yardTrash';
import { performDispenserInteraction, type KioskHost } from './ui/interactions/kiosk';
import { performNoticeBoardInteraction, type TerraceNoticeHost } from './ui/interactions/terraceNotice';
import { computeTerraceNotice } from './game/core/terraceNotice';
import {
  performFurnitureSlotInteraction,
  performLampInteraction,
  performWifiInteraction,
  type RoomFacilitiesHost,
} from './ui/interactions/roomFacilities';
import { openHelpModal } from './ui/modals/helpModal';
import { openAdoptPetModal } from './ui/modals/petAdoptModal';
import { openStoryChaptersModal } from './ui/modals/storyChaptersModal';
import {
  openSideBusinessModal,
  openWarungTendaPurchaseModal,
  type SideBusinessModalHost,
} from './ui/modals/sideBusinessModal';

const GFX_PRESET_KEY = 'juragan_kos_gfx_preset_v1';
const APP_VERSION = '0.2.0';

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
  private lastPlayerInputAt = performance.now();
  private mobileFrameCount = 0;
  private camera!: THREE.PerspectiveCamera;
  private world!: KosWorld;
  private controls!: PlayerControls;
  private raycaster = new THREE.Raycaster();
  private timer = new THREE.Timer();

  private currentTarget: InteractableInfo | null = null;
  private modalOpen = false;
  private modalBackToPause = false;
  private lastFocusedBeforeModal: HTMLElement | null = null;
  private pakRtIntroLocked = false;
  private isSleepingWalk = false;
  private waMsgSeq = 0;
  private readonly _rayNdc = new THREE.Vector2(0, 0);
  private readonly _rayWorldPos = new THREE.Vector3();
  private readonly _highlightPos = new THREE.Vector3();
  private readonly _rayHits: THREE.Intersection[] = [];
  // Scratch buffer for the third-person "nearby interactables" filter: reused every
  // frame so the raycast pass never allocates a new array (~60×/sec on desktop).
  private readonly _rayTargets: THREE.Object3D[] = [];
  private graphicsLite = false;
  private timeSpeed: 1 | 2 | 3 = 1;
  private started = false;
  private titleScreenFrozen = false;
  private titleBootFramesLeft = 45;
  private introWalkActive = false;
  private introCinActive = false;
  private introCamElapsed = 0;
  private introCinDoneCb: (() => void) | null = null;
  private firstProspectScheduled = false;
  private elapsed = 0;
  // Adaptive render quality: lower the pixel ratio when actual GPU frame time stays over budget.
  private basePixelRatio = 1;
  private dynQualityScale = 1;
  private renderCostAccum = 0;
  private renderCostSamples = 0;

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
  private elRoomDoorLabel = document.getElementById('room-door-label');
  private elRoomDoorLabelName = document.getElementById('room-door-label-name');
  private elRoomDoorLabelDays = document.getElementById('room-door-label-days');
  private elSleepBtn = document.getElementById('btn-sleep');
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
    sleepRemind: false,
    lastMoney: null as number | null,
    lastRating: null as number | null,
    lastLevel: null as number | null,
  };
  private combinedColliders: AABB[] = [];
  private elPauseSaveNote = document.getElementById('pause-save-note')!;
  private lastSavedClockText = '';

  constructor() {
    // Environment badge: label the build by git branch (dev/test/main) + version/sha.
    const envBadge = document.getElementById('env-badge');
    if (envBadge) {
      const branch = __GIT_BRANCH__;
      const envName = branch === 'dev' ? 'DEV' : branch === 'test' ? 'TEST' : 'MAIN';
      envBadge.className = `env-badge env-${envName.toLowerCase()}`;
      envBadge.textContent = [envName, __GIT_VERSION__].filter(Boolean).join(' · ');
    }
    applyTextScaleToBody(getTextScaleId(localStorage), document.body.classList);
    applyReducedMotionToBody(
      resolveReducedMotion(
        getMotionPreference(localStorage),
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
      ),
      document.body.classList
    );
    const saved = loadState();
    this.hasExistingSave = saved !== null;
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
      if (listSaveSlots(localStorage).some(Boolean)) {
        document.getElementById('btn-load-slot-title')?.classList.remove('hidden');
      }
    }

    this.creator = new CharacterCreatorUI();
    this.dialogue = new NpcDialogueUI();
    this.phone = new JuraganPhoneUI(this.createPhoneCallbacks());
    this.initRenderer();
    this.initCameraAndWorld();
    this.initWorldCallbacksAndControls();
    this.initViewportSync();
    this.registerLifecycleListeners();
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
    this.animate();
  }

  private lastQuotaToastAt = 0;
  private saveManager = new SaveManager(
    localStorage,
    () => clearErrorLog(localStorage),
    () => {
      const now = performance.now();
      if (now - this.lastQuotaToastAt < 8000) return;
      this.lastQuotaToastAt = now;
      this.toast('Memori penyimpanan HP penuh — autosave gagal! Hapus slot lama atau ekspor save JSON.', 'danger');
    }
  );
  private saveDebounceTimer: number | null = null;

  private calcPixelRatio(w: number, h: number): number {
    if (!this.isMobileDevice) return Math.min(window.devicePixelRatio, 1.5);
    // Crisp, anti-aliased graphics on iOS & Android (never pixelated) with lower GPU thermal load
    const isLargeTablet = w * h >= 700_000;
    return Math.min(window.devicePixelRatio, isLargeTablet ? 1.25 : 1.35);
  }

  private initRenderer(): void {
    const container = document.getElementById('game-container')!;
    this.isMobileDevice =
      window.matchMedia?.('(pointer: coarse)').matches ||
      /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    this.isAndroidDevice = /Android/i.test(navigator.userAgent);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: this.isMobileDevice ? 'low-power' : 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.basePixelRatio = this.calcPixelRatio(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(this.basePixelRatio * this.dynQualityScale);
    // Soft real-time sun shadows (PCFSoft = the wide, soft penumbra that reads as "real light").
    // The shadow map is only re-rendered when the sun moves or the layout changes (autoUpdate=false),
    // so even phones pay a depth pass a few times per in-game hour, not every frame.
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Protect mobile/tablet WebGL tabs from sudden context loss or silent data loss on OS tab suspend
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.flushSaveNow();
      this.toast('Tampilan 3D terputus sementara (RAM HP penuh) — memulihkan otomatis...', 'warn');
    }, { signal: this.uiAbort.signal });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.world.syncState(this.state);
      this.renderer.render(this.scene(), this.camera);
      this.toast('Tampilan 3D berhasil dipulihkan!', 'ok');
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
  }

  private initCameraAndWorld(): void {
    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.1,
      220
    );

    // Desktop boleh anisotropi 8 (tekstur tajam saat dilihat miring); HP dibatasi 4 demi suhu.
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    setTextureMaxAnisotropy(this.isMobileDevice ? Math.min(4, maxAniso) : maxAniso);
    // Desktop: tekstur prosedural digambar 1.5× lebih besar supaya tidak blur saat kamera dekat.
    // HP tetap 1× demi memori & waktu muat.
    setTextureQualityScale(this.isMobileDevice ? 1 : 1.5);
    this.world = new KosWorld();
    let savedGfx: string | null = null;
    try {
      savedGfx = localStorage.getItem(GFX_PRESET_KEY);
    } catch {
      savedGfx = null;
    }
    this.graphicsLite = savedGfx ? savedGfx === 'lite' : this.isAndroidDevice;
    this.applyGraphicsPreset(this.graphicsLite, false);
    // Procedural HDRI Sky Environment Map via PMREMGenerator (deferred after first frame so boot loader stays smooth; skip on Android GPUs)
    if (!this.isAndroidDevice || !this.graphicsLite) {
      window.setTimeout(() => this.rebuildEnvironmentMap(), 150);
    }
  }

  // ── Environment map dinamis (PMREM) ───────────────────────────────────────
  private envRT: THREE.WebGLRenderTarget | null = null;
  private envScene: THREE.Scene | null = null;
  private envGeo: THREE.SphereGeometry | null = null;
  private envMat: THREE.ShaderMaterial | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;
  private readonly envBuiltTop = new THREE.Color(0x5ea9e8);
  private readonly envBuiltHorizon = new THREE.Color(0xfff1dc);
  private readonly envBuiltSunDir = new THREE.Vector3(0.5, 0.72, 0.48);
  private envRefreshTimer = 0;

  /**
   * Bangun (atau bangun ulang) environment map dari warna langit & arah matahari saat ini,
   * supaya pantulan di logam/keramik ikut berubah saat pagi → siang → senja → malam.
   */
  private rebuildEnvironmentMap(): void {
    try {
      const sky = this.world.getSkyEnv();
      if (sky) {
        this.envBuiltTop.copy(sky.top);
        this.envBuiltHorizon.copy(sky.horizon);
        this.envBuiltSunDir.copy(sky.sunDir).normalize();
      }
      if (!this.envScene) {
        this.envScene = new THREE.Scene();
        this.envGeo = new THREE.SphereGeometry(20, 24, 16);
        this.envMat = new THREE.ShaderMaterial({
          side: THREE.BackSide,
          uniforms: {
            topColor: { value: new THREE.Color(0x5ea9e8) },
            horizonColor: { value: new THREE.Color(0xfff1dc) },
            bottomColor: { value: new THREE.Color(0x7c6550) },
            sunDir: { value: new THREE.Vector3(0.5, 0.72, 0.48).normalize() },
          },
          vertexShader: `
            varying vec3 vWorldPos;
            void main() {
              vWorldPos = position;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform vec3 topColor;
            uniform vec3 horizonColor;
            uniform vec3 bottomColor;
            uniform vec3 sunDir;
            varying vec3 vWorldPos;
            void main() {
              vec3 dir = normalize(vWorldPos);
              float h = dir.y;
              vec3 col = h >= 0.0
                ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.55))
                : mix(horizonColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.5));
              float sunDot = max(dot(dir, sunDir), 0.0);
              col += vec3(1.0, 0.92, 0.76) * pow(sunDot, 24.0) * 1.6;
              gl_FragColor = vec4(col, 1.0);
            }
          `,
        });
        this.envScene.add(new THREE.Mesh(this.envGeo, this.envMat));
      }
      const envMat = this.envMat;
      if (!envMat) return;
      (envMat.uniforms.topColor.value as THREE.Color).copy(this.envBuiltTop);
      (envMat.uniforms.horizonColor.value as THREE.Color).copy(this.envBuiltHorizon);
      (envMat.uniforms.sunDir.value as THREE.Vector3).copy(this.envBuiltSunDir).normalize();

      if (!this.pmrem) {
        this.pmrem = new THREE.PMREMGenerator(this.renderer);
        this.pmrem.compileEquirectangularShader();
      }
      const nextRT = this.pmrem.fromScene(this.envScene, 0.04);
      const prevRT = this.envRT;
      this.world.scene.environment = nextRT.texture;
      this.envRT = nextRT;
      prevRT?.dispose();
      // environmentIntensity diatur weatherSkySystem (mengikuti kekuatan matahari).
    } catch {
      // Fallback safely on restricted WebGL contexts
    }
  }

  /** Cek berkala apakah langit berubah cukup jauh untuk membangun ulang environment map. */
  private maybeRefreshEnvironmentMap(dt: number): void {
    // Mode ringan (termasuk default Android): tanpa environment map dinamis.
    if (this.graphicsLite) return;
    this.envRefreshTimer -= dt;
    if (this.envRefreshTimer > 0) return;
    this.envRefreshTimer = this.isMobileDevice ? 3 : 1.5;
    const sky = this.world.getSkyEnv();
    if (!sky) return;
    const dTop =
      Math.abs(sky.top.r - this.envBuiltTop.r) +
      Math.abs(sky.top.g - this.envBuiltTop.g) +
      Math.abs(sky.top.b - this.envBuiltTop.b);
    const dHor =
      Math.abs(sky.horizon.r - this.envBuiltHorizon.r) +
      Math.abs(sky.horizon.g - this.envBuiltHorizon.g) +
      Math.abs(sky.horizon.b - this.envBuiltHorizon.b);
    const dSun = sky.sunDir.distanceTo(this.envBuiltSunDir);
    // Ambang lebar: lingkungan hanya dibangun ulang beberapa kali per hari in-game,
    // jadi pantulan ikut jam tanpa biaya PMREM tiap beberapa detik.
    if (dTop > 0.16 || dHor > 0.16 || dSun > 0.35) {
      this.rebuildEnvironmentMap();
    }
  }

  /** Render satu frame lewat post-processing (desktop & HP non-ringan) atau langsung (mode ringan). */
  private renderScene(): void {
    if (!this.graphicsLite && !this.postProcessDisabled) {
      if (!this.postProcess) {
        try {
          this.postProcess = createPostProcess(this.renderer, this.scene(), this.camera, {
            mobile: this.isMobileDevice,
          });
          const size = this.renderer.getSize(new THREE.Vector2());
          this.postProcess.resize(size.x, size.y, this.renderer.getPixelRatio());
        } catch {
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
    this.controls = new PlayerControls(
      this.camera,
      this.renderer.domElement,
      this.world.playerRoot,
      (walking) => this.world.setPlayerWalking(walking)
    );

    if (this.hasExistingSave) {
      this.world.setPlayerAppearance(this.state.player);
    }
    this.world.syncState(this.state);
    this.updateHUD();
    this.bindUI();

    if (this.isMobileDevice) {
      // Prune shadow casting on small/late-loaded GLB decor meshes once after boot & late loads (no infinite 3s interval stutter!)
      this.world.pruneMobileShadowCasters();
      window.setTimeout(() => this.world.pruneMobileShadowCasters(), 2500);
      window.setTimeout(() => this.world.pruneMobileShadowCasters(), 7000);
    }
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
      const nextDpr = (this.basePixelRatio = this.calcPixelRatio(w, h)) * this.dynQualityScale;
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
    syncViewportSize();
    window.addEventListener('resize', syncViewportSize, { signal: this.uiAbort.signal });
    window.addEventListener('orientationchange', () => setTimeout(syncViewportSize, 150), { signal: this.uiAbort.signal });
    window.visualViewport?.addEventListener('resize', syncViewportSize, { signal: this.uiAbort.signal });
    window.visualViewport?.addEventListener('scroll', syncViewportSize, { signal: this.uiAbort.signal });
    const canvasHost = document.getElementById('game-container');
    if (canvasHost && typeof ResizeObserver !== 'undefined') {
      this.viewportResizeObserver?.disconnect();
      this.viewportResizeObserver = new ResizeObserver(syncViewportSize);
      this.viewportResizeObserver.observe(canvasHost);
    }
  }

  private registerLifecycleListeners(): void {
    window.addEventListener('pagehide', (ev) => {
      this.flushSaveNow();
      this.dialogue.dispose();
      // Saat halaman masuk bfcache (`persisted`) halaman akan dipakai lagi tanpa reload,
      // jadi AudioContext & scene GPU jangan dibuang — nanti semua suara/render mati sampai reload manual.
      if (!ev.persisted) {
        this.dispose();
        sfx.dispose();
      }
    }, { signal: this.uiAbort.signal });
    window.addEventListener('pageshow', () => {
      // Kembali dari bfcache/background: pastikan AudioContext & BGM hidup lagi.
      sfx.resumeFromBackground();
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
        this.flushSaveNow();
        sfx.pauseForBackground();
      } else {
        sfx.resumeFromBackground();
      }
    }, { signal: this.uiAbort.signal });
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

  private createPhoneCallbacks(): PhoneCallbacks {
    return {
      ...this.phoneWaCallbacks(),
      ...this.phoneShopCallbacks(),
      ...this.phoneStaffCallbacks(),
      ...this.phonePlantCallbacks(),
      ...this.phoneLoanCallbacks(),
      ...this.phoneThemeCallbacks(),
      ...this.phoneTaskCallbacks(),
    };
  }

  /** Callback aplikasi Tugas di HP Juragan: ketuk baris tugas harian. */
  private phoneTaskCallbacks(): Pick<PhoneCallbacks, 'onTapDailyTask'> {
    return {
      onTapDailyTask: (taskId) => this.handleDailyTaskTap(taskId),
    };
  }

  /** Ketuk baris Tugas Harian: langsung kerjakan atau arahkan ke lokasinya. */
  private handleDailyTaskTap(taskId: DailyTaskId) {
    const st = this.state;
    const chores = this.ensureDailyChores();
    if (taskId === 'sweep') {
      if (chores.sweptMorning) {
        sfx.playClick();
        this.toast('Sapu halaman pagi sudah beres hari ini ✓');
        return;
      }
      if (st.timeOfDay >= 14) {
        sfx.playAlert();
        this.toast('Sapu halaman dikerjakan pagi (sebelum 14.00) — besok pagi ya!', 'warn');
        return;
      }
      this.phone.close();
      performYardChoreInteraction(this.yardTrashHost());
      return;
    }
    if (taskId === 'water') {
      if (chores.wateredAfternoon) {
        sfx.playClick();
        this.toast('Siram tanaman & rapikan teras sore sudah beres hari ini ✓');
        return;
      }
      if (st.timeOfDay < 14) {
        sfx.playAlert();
        this.toast('Siram tanaman & rapikan teras bisa dikerjakan sore (mulai 14.00).', 'warn');
        return;
      }
      this.phone.close();
      performYardChoreInteraction(this.yardTrashHost());
      return;
    }
    if (taskId === 'coffee') {
      if (chores.coffeeSoldCount >= 3) {
        sfx.playClick();
        this.toast('Traktir kopi sudah 3× hari ini ✓');
        return;
      }
      const roomIdx = st.rooms.findIndex((r) => Boolean(r.tenant));
      if (roomIdx < 0) {
        sfx.playAlert();
        this.toast('Belum ada penghuni — isi kamar dulu buat traktir kopi hangat.', 'warn');
        return;
      }
      this.phone.close();
      this.openTenantModal(roomIdx);
      return;
    }
    // Antar paket Ojol/COD ke kamar penghuni.
    if (chores.codDelivered) {
      sfx.playClick();
      this.toast('Paket COD hari ini sudah diantar ✓');
      return;
    }
    const order = st.ojolOrder;
    if (!order || !order.active) {
      sfx.playAlert();
      this.toast('Belum ada paket Ojol/COD buat diantar hari ini.', 'warn');
      return;
    }
    const room = st.rooms[order.roomIndex];
    if (!order.pickedUp) {
      this.phone.close();
      sfx.playClick();
      this.toast(`Ambil dulu paket ${order.itemLabel} di gerbang depan, lalu antar ke Kamar ${room?.id ?? order.roomIndex + 101}.`, 'warn');
      return;
    }
    if (order.placedAtDoor) {
      this.phone.close();
      sfx.playClick();
      this.toast(`Paket sudah di depan pintu Kamar ${room?.id ?? order.roomIndex + 101} — buka HP → WA buat kabari ${order.tenantName}.`);
      return;
    }
    this.phone.close();
    if (room?.tenant) this.openTenantModal(order.roomIndex);
    else this.toast(`Antar ${order.itemLabel} ke Kamar ${room?.id ?? order.roomIndex + 101}.`, 'warn');
  }

  private phoneWaCallbacks(): Pick<PhoneCallbacks, 'onResolvePaidComplaint' | 'onClaimWishReward' | 'onOpenShop' | 'onSendRentReminder' | 'onQuickReplyWa' | 'onResolveRentNegotiation' | 'onBuDewiWaAction' | 'onNotifyDoorPackage' | 'onMarkWaRead'> {
    return {
      onResolvePaidComplaint: (roomIdx) => this.resolvePaidComplaint(roomIdx),
      onClaimWishReward: (roomIdx) => this.claimWishReward(roomIdx),
      onOpenShop: () => this.openPhone('shop'),
      onSendRentReminder: (roomIdx) => this.sendRentReminderWa(roomIdx),
      onResolveRentNegotiation: (roomIdx, decision) => {
        const room = this.state.rooms[roomIdx];
        const avatar = room?.tenant ? this.portraitImageForTenant(room.tenant) : '';
        const res = resolveRentNegotiation(this.state, roomIdx, decision, avatar);
        if (!res.ok) return;
        sfx.playClick();
        if (res.toastText) {
          this.toast(res.toastText, res.outcome === 'will_move_out' ? 'warn' : 'ok');
        }
        this.syncAndSave();
        this.phone.refresh(this.state);
      },
      onBuDewiWaAction: (roomIdx, action) => this.handleBuDewiWaAction(roomIdx, action),
      onQuickReplyWa: (msgId, replyText) => {
        const msg = (this.state.whatsappMessages || []).find((m) => m.id === msgId);
        if (!msg || msg.replyText) return;
        msg.replyText = replyText;
        msg.read = true;
        syncPhoneBadgeSeen(this.state);
        const room = msg.roomIndex >= 0 ? this.state.rooms[msg.roomIndex] : undefined;
        if (room?.tenant && room.tenant.name === msg.senderName) {
          this.adjustTenantSatisfaction(room.tenant, 1);
        }
        sfx.playClick();
        this.toast(`Balasan WA ke ${msg.senderName} terkirim ✓✓`, 'ok');
        this.save();
        this.updateHUD();
        this.phone.render();
      },
      onNotifyDoorPackage: () => this.notifyDoorPackageWa(),
      onMarkWaRead: (threadKey?: string) => {
        if (threadKey) {
          (this.state.whatsappMessages || []).forEach((m) => {
            if (getWhatsAppThreadKey(m) === threadKey) m.read = true;
          });
          syncPhoneBadgeSeen(this.state);
        } else {
          const spWa = ensureStoryProgress(this.state);
          spWa.waOpenedCount = (spWa.waOpenedCount ?? 0) + 1;
        }
        this.updateHUD();
        this.save();
      },
    };
  }

  private phoneShopCallbacks(): Pick<PhoneCallbacks, 'onBuyPaint' | 'onInstallStock' | 'onBuyFurniture' | 'onBuyExteriorPaint' | 'onTogglePromo' | 'onBuyUpgrade' | 'onOpenSideBusiness'> {
    return {
      onBuyPaint: (roomIdx, pid) => {
        const paint = getWallPaint(pid);
        const room = this.state.rooms[roomIdx];
        if (room && room.wallPaint !== pid && this.state.money >= paint.price) {
          if (shouldGuardBuyBedFirst(this.state, paint.price, false)) {
            sfx.playAlert();
            this.toast('Simpan modal untuk beli Kasur dulu ya Juragan, supaya kamar pertama bisa langsung disewa!', 'warn');
            return;
          }
          this.state.money -= paint.price;
          room.wallPaint = pid;
          if (pid !== 'krem') this.clampRating(0.15);
          if (paint.price > 0) this.logBankTx(`Cat ${paint.name} (K.${room.id})`, -paint.price, 'belanja');
          sfx.playPlace();
          const rentRes = applyRoomUpgradeRentAdjustment(this.state, roomIdx, `Cat ${paint.name}`, {
            wallPaint: pid,
            avatarUrl: room.tenant ? this.portraitImageForTenant(room.tenant) : '',
          });
          this.toast(rentRes.toastText ?? `Kamar ${room.id} dicat ${paint.name}!`);
          this.syncAndSave();
          this.phone.refresh(this.state);
        }
      },
      onInstallStock: (roomIdx, id) => {
        const item = FURNITURE_CATALOG.find((c) => c.id === id);
        const room = this.state.rooms[roomIdx];
        if (item && room && !room.furniture[id] && (this.state.inventory[id] ?? 0) > 0) {
          this.state.inventory[id] -= 1;
          room.furniture[id] = true;
          this.clampRating(item.ratingBonus);
          sfx.playPlace();
          const rentRes = applyRoomUpgradeRentAdjustment(this.state, roomIdx, item.name, {
            furnitureId: id,
            avatarUrl: room.tenant ? this.portraitImageForTenant(room.tenant) : '',
          });
          this.toast(
            rentRes.toastText ??
              `${item.name} terpasang di K.${room.id}! Sewa ${formatRupiah(rentRes.newRent)}/10 hari.`
          );
          this.syncAndSave();
          this.phone.refresh(this.state);
        }
      },
      onBuyFurniture: (roomIdx, id) => {
        const item = FURNITURE_CATALOG.find((c) => c.id === id);
        const room = this.state.rooms[roomIdx];
        if (item && room && !room.furniture[id] && this.state.money >= item.price) {
          if (!this.state.testMode && (id === 'ac' || id === 'kasur_mewah')) {
            const req = room.tenant?.complaint;
            const hasMatchingReq = Boolean(req && !req.resolved && req.kind === id);
            const prospect = this.state.prospectiveTenant;
            const wantedByProspect = Boolean(
              prospect &&
                !room.tenant &&
                ((id === 'ac' && (prospect.needsAC || prospect.preferredFurniture.includes('ac'))) ||
                  (id === 'kasur_mewah' && prospect.preferredFurniture.includes('kasur_mewah')))
            );
            if (!hasMatchingReq && !wantedByProspect) {
              sfx.playAlert();
              this.toast(
                `${item.name} hanya bisa dipasang saat penghuni kamar ini memintanya lewat WA (setelah lantai terisi penuh).`,
                'warn'
              );
              return;
            }
          }
          const isBed = id === 'kasur' || id === 'kasur_mewah';
          if (shouldGuardBuyBedFirst(this.state, item.price, isBed)) {
            sfx.playAlert();
            this.toast('Simpan modal untuk beli Kasur dulu ya Juragan, supaya kamar pertama bisa langsung disewa!', 'warn');
            return;
          }
          this.state.money -= item.price;
          room.furniture[id] = true;
          this.clampRating(item.ratingBonus);
          this.logBankTx(`Beli ${item.name} (K.${room.id})`, -item.price, 'belanja');
          sfx.playPlace();
          const rentRes = applyRoomUpgradeRentAdjustment(this.state, roomIdx, item.name, {
            furnitureId: id,
            avatarUrl: room.tenant ? this.portraitImageForTenant(room.tenant) : '',
          });
          this.toast(
            rentRes.toastText ??
              `${item.name} terpasang di K.${room.id}! Sewa ${formatRupiah(rentRes.newRent)}/10 hari.`
          );
          this.syncAndSave();
          this.phone.refresh(this.state);
        }
      },
      onBuyExteriorPaint: (paintId) => {
        const paint = EXTERIOR_PAINT_CATALOG.find((p) => p.id === paintId);
        if (!paint) return;
        if ((this.state.exteriorPaint || 'default') === paintId) return;
        if (this.state.money < paint.price) {
          sfx.playAlert();
          this.toast(`Saldo belum cukup untuk cat luar ${paint.name} (${formatRupiah(paint.price)}).`, 'warn');
          return;
        }
        const wasUncleaned = !isBuildingPainted(this.state);
        if (paint.price > 0) {
          this.state.money -= paint.price;
          this.logBankTx(`Cat Luar Kos: ${paint.name}`, -paint.price, 'belanja');
        }
        this.state.exteriorPaint = paintId;
        this.clampRating(0.08);
        this.syncAndSave();
        this.phone.close();
        if (wasUncleaned && paintId !== 'default') {
          this.triggerExpansionConstruction('cat_bangunan', 'Rapikan & Cat Bangunan Kos', 3.2);
        } else {
          this.triggerExpansionConstruction('cat_bangunan', `Cat Luar ${paint.name}`, 2.4);
        }
        this.phone.refresh(this.state);
      },
      onTogglePromo: () => {
        this.state.promoDiscountActive = !this.state.promoDiscountActive;
        this.toast(
          this.state.promoDiscountActive
            ? 'Promo Diskon 15% Kamar Kosong AKTIF! Calon anak kos datang 2× lebih cepat.'
            : 'Promo Diskon 15% dimatikan — harga sewa kembali normal.'
        );
        this.syncAndSave();
        this.phone.refresh(this.state);
      },
      onBuyUpgrade: (id) => {
        const upg = GLOBAL_UPGRADES.find((u) => u.id === id);
        if (isHiddenUpgrade(id)) {
          sfx.playAlert();
          this.toast('Fasilitas ini belum tersedia di Toko saat ini.', 'warn');
          return;
        }
        if (id === 'wifi_pro' && !canBuyWifiPro(this.state)) {
          sfx.playAlert();
          this.toast(
            `Router WiFi Fiber belum terbuka. Syarat: ${wifiProMissingRequirements(this.state).join(' + ')}.`,
            'warn'
          );
          return;
        }
        if (id === 'rak_sepatu' && !canBuyRakSepatu(this.state)) {
          sfx.playAlert();
          this.toast(
            `Rak Sepatu belum terbuka. Syarat: ${rakSepatuMissingRequirements(this.state).join(' + ')}.`,
            'warn'
          );
          return;
        }
        if (id === 'taman_mewah' && !canBuyTamanMewah(this.state)) {
          sfx.playAlert();
          this.toast('Rapikan & Cat Bangunan dulu sebelum membangun Taman Hias!', 'warn');
          return;
        }
        if (id === 'fasad_mewah' && !canBuyFasadMewah(this.state)) {
          sfx.playAlert();
          this.toast(
            `Renovasi Kos Mewah Modern belum bisa dibeli. Syarat: ${fasadMewahMissingRequirements(this.state).join(' + ')}.`,
            'warn'
          );
          return;
        }
        if (id === 'kolam_mewah' && !this.state.upgrades.lahan_baru) {
          sfx.playAlert();
          this.toast('Beli Zona Kedua (Lahan Blok B) dulu untuk membuka Kolam Koi Mewah Tengah!', 'warn');
          return;
        }
        if (id === 'lantai_2' && !canBuildFloor2(this.state)) {
          sfx.playAlert();
          this.toast(
            `Lantai 2 belum bisa dibangun. Syarat: ${floor2MissingRequirements(this.state).join(' + ')}.`,
            'warn'
          );
          return;
        }
        if (id === 'lahan_baru' && !canOpenBlockB(this.state)) {
          sfx.playAlert();
          this.toast(
            `Lahan Blok B belum bisa dibuka. Syarat: ${blockBMissingRequirements(this.state).join(' + ')}.`,
            'warn'
          );
          return;
        }
        if (id === 'blok_b_lantai_2' && !canBuildBlockBFloor2(this.state)) {
          sfx.playAlert();
          this.toast(
            `Lantai 2 Blok B belum bisa dibangun. Syarat: ${blockBFloor2MissingRequirements(this.state).join(' + ')}.`,
            'warn'
          );
          return;
        }
        if (id === 'lift' && !canBuildLift(this.state)) {
          sfx.playAlert();
          this.toast(
            `Lift belum bisa dipasang. Syarat: ${liftMissingRequirements(this.state).join(' + ')}.`,
            'warn'
          );
          return;
        }
        if (id === 'laundry_mewah' && !canUpgradeLaundryMewah(this.state)) {
          sfx.playAlert();
          this.toast(
            `Laundry Premium belum bisa di-upgrade. Syarat: ${laundryMewahMissingRequirements(this.state).join(' + ')}.`,
            'warn'
          );
          return;
        }
        if (upg && !this.state.upgrades[id] && this.state.money >= upg.price) {
          this.state.money -= upg.price;
          this.state.upgrades[id] = true;
          this.clampRating(upg.ratingBonus);
          this.logBankTx(`Renovasi: ${upg.name}`, -upg.price, 'belanja');
          if (id === 'lantai_2' && !this.state.rooms.some((r) => r.id === 201)) {
            this.state.rooms.push(
              createRoom(201, 2, 'A', false, false),
              createRoom(202, 2, 'A', false, false),
              createRoom(203, 2, 'A', false, false)
            );
          }
          if (id === 'lahan_baru' && !this.state.rooms.some((r) => r.id === 301)) {
            this.state.rooms.push(
              createRoom(301, 1, 'B', false, false),
              createRoom(302, 1, 'B', false, false),
              createRoom(303, 1, 'B', false, false)
            );
          }
          if (id === 'blok_b_lantai_2' && !this.state.rooms.some((r) => r.id === 401)) {
            this.state.rooms.push(
              createRoom(401, 2, 'B', false, false),
              createRoom(402, 2, 'B', false, false),
              createRoom(403, 2, 'B', false, false)
            );
          }
          this.ensureRoomsAligned();
          if (id === 'fasad_mewah') {
            applyGlobalUpgradeRentAdjustment(this.state, 'Fasad Mewah', (t) => this.portraitImageForTenant(t));
          }
          this.syncAndSave();
          this.phone.close();
          if (
            id === 'lantai_2' ||
            id === 'lahan_baru' ||
            id === 'blok_b_lantai_2' ||
            id === 'lift' ||
            id === 'laundry_mewah'
          ) {
            this.triggerExpansionConstruction(id, upg.name);
          } else if (id === 'wifi_pro') {
            this.triggerRouterInstall(upg.name);
          } else if (id === 'fasad_mewah' || id === 'kolam_mewah') {
            this.triggerExpansionConstruction(id, upg.name, 3.4);
          } else if (id === 'taman_mewah') {
            this.triggerExpansionConstruction('taman_mewah', upg.name, 3.0);
          } else if (id === 'rak_sepatu' || id === 'dispenser_bersama') {
            this.triggerExpansionConstruction(id, upg.name, 2.4);
          } else {
            this.triggerExpansionConstruction('fasilitas', upg.name, 2.4);
          }
          this.phone.refresh(this.state);
        }
      },
      onOpenSideBusiness: () => {
        this.phone.close();
        if (this.state.sideBusiness === 'laundry') {
          this.openLaundryPanelModal();
        } else {
          this.openSideBusinessModal();
        }
      },
    };
  }

  private phoneStaffCallbacks(): Pick<PhoneCallbacks, 'onClaimAchievement' | 'onAdoptPetCat' | 'onAdoptPetDog' | 'onHireStaff' | 'onHireLaundryStaff' | 'onNegotiateStaffSalary' | 'onPayStaffArrears'> {
    return {
      onClaimAchievement: (achId) => {
        const ach = ACHIEVEMENTS.find((a) => a.id === achId);
        if (!ach || !ach.isUnlocked(this.state)) return;
        const sp = ensureStoryProgress(this.state);
        if (!sp.claimedAchievements) sp.claimedAchievements = [];
        if (sp.claimedAchievements.includes(achId)) return;
        sp.claimedAchievements.push(achId);
        syncPhoneBadgeSeen(this.state);
        this.state.money += ach.rewardMoney;
        this.state.totalEarned += ach.rewardMoney;
        this.clampRating(ach.rewardRating);
        this.logBankTx(`Prestasi: ${ach.title}`, ach.rewardMoney, 'lainnya');
        sfx.playCash();
        this.world.playPlayerGesture('celebrate', 1.25);
        this.world.spawnPlayerFeedback('cash');
        this.toast(`Prestasi "${ach.title}" diklaim! +${formatRupiah(ach.rewardMoney)} & +${ach.rewardRating.toFixed(2)}★`);
        this.syncAndSave();
        this.phone.refresh(this.state);
      },
      onAdoptPetCat: () => {
        if (this.state.hasPetCat || this.state.money < 150_000) return;
        this.phone.close();
        this.openAdoptPetModal('cat', 150_000);
      },
      onAdoptPetDog: () => {
        if (this.state.hasPetDog || this.state.money < 150_000) return;
        this.phone.close();
        this.openAdoptPetModal('dog', 150_000);
      },
      onHireStaff: () => {
        if (this.state.staffHired) return;
        if (!canHireKosGuard(this.state)) {
          sfx.playAlert();
          this.toast(
            `Belum bisa rekrut Kang Ujang. Syarat: ${kosGuardMissingRequirements(this.state).join(' + ')}.`,
            'warn'
          );
          return;
        }
        if (this.state.money < 2_500_000) return;
        this.state.money -= 2_500_000;
        this.state.staffHired = true;
        this.clampRating(0.2);
        this.logBankTx('Rekrut Kang Ujang (Staf Penjaga Kos)', -2_500_000, 'belanja');
        sfx.playCash();
        this.world.playPlayerGesture('celebrate', 1.1);
        this.toast('Kang Ujang resmi bergabung menjaga & membersihkan halaman kos setiap hari!');
        this.syncAndSave();
        this.phone.refresh(this.state);
      },
      onHireLaundryStaff: () => {
        this.hireLaundryStaff();
      },
      onNegotiateStaffSalary: (id, offer) => {
        this.negotiateStaffSalary(id, offer);
      },
      onPayStaffArrears: () => {
        this.payStaffArrears();
      },
    };
  }

  private phonePlantCallbacks(): Pick<PhoneCallbacks, 'onBuyPlant' | 'onPlacePlant' | 'onRemoveNearestPlant'> {
    return {
      onBuyPlant: (kind) => {
        const price = kind === 'maple' ? 180_000 : 75_000;
        if (this.state.money < price) {
          sfx.playAlert();
          this.toast('Uang kurang untuk beli tanaman hias!', 'danger');
          return;
        }
        this.state.money -= price;
        if (!this.state.plantStock) this.state.plantStock = { bonsai: 0, maple: 0 };
        this.state.plantStock[kind] = (this.state.plantStock[kind] || 0) + 1;
        this.logBankTx(kind === 'maple' ? 'Beli Japanese Maple' : 'Beli Pohon Bonsai', -price, 'belanja');
        sfx.playCash();
        this.syncAndSave();
        this.phone.close();
        this.startCarryingPlant(kind);
        this.toast(
          `${kind === 'maple' ? 'Japanese Maple' : 'Pohon Bonsai'} sudah di tangan! Jalan ke titik halaman lalu klik "Taruh di Sini".`
        );
      },
      onPlacePlant: (kind) => {
        if (!this.state.plantStock || (this.state.plantStock[kind] || 0) <= 0) {
          sfx.playAlert();
          this.toast('Stok tanaman habis — beli dulu di Toko Online!', 'warn');
          return;
        }
        this.phone.close();
        this.startCarryingPlant(kind);
        this.toast(
          `Membawa ${kind === 'maple' ? 'Japanese Maple' : 'Pohon Bonsai'} — jalan ke lokasi halaman lalu klik "Taruh di Sini"!`
        );
      },
      onRemoveNearestPlant: () => {
        const list = this.state.customPlants || [];
        if (list.length === 0) return;
        const p = this.controls.playerPos;
        let bestIdx = 0;
        let bestDist = Infinity;
        list.forEach((item, i) => {
          const d = Math.hypot(item.x - p.x, item.z - p.z);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        });
        const [removed] = list.splice(bestIdx, 1);
        if (!this.state.plantStock) this.state.plantStock = { bonsai: 0, maple: 0 };
        this.state.plantStock[removed.kind] = (this.state.plantStock[removed.kind] || 0) + 1;
        sfx.playClick();
        this.toast(`${removed.kind === 'maple' ? 'Japanese Maple' : 'Pohon Bonsai'} dicabut & dikembalikan ke stok!`);
        this.syncAndSave();
      },
    };
  }

  private phoneLoanCallbacks(): Pick<PhoneCallbacks, 'onBuyKosMelati' | 'onTakeLoan' | 'onToggleLoanAutoDebit' | 'onRepayLoan' | 'onBuySupplies' | 'onEmergencySellFurniture' | 'onEmergencyDailyRent'> {
    return { ...this.phoneLoanTakeCallbacks(), ...this.phoneRepayCallbacks(), ...this.phoneEmergencyCallbacks() };
  }

  private phoneLoanTakeCallbacks(): Pick<PhoneCallbacks, 'onBuyKosMelati' | 'onTakeLoan' | 'onToggleLoanAutoDebit'> {
    return {
      onBuyKosMelati: () => {
        const sp = ensureStoryProgress(this.state);
        if (sp.kosMelatiBought) return;
        if (getCurrentPlayerLevel(this.state) < 7) {
          sfx.playAlert();
          this.toast('Akuisisi Kos Melati baru terbuka di Level 7 (babak Rival Juragan Somad)!', 'warn');
          return;
        }
        const price = this.state.testMode ? 0 : ECONOMY_CONFIG.kosMelati.buyoutPrice;
        if (this.state.money < price) {
          sfx.playAlert();
          this.toast(`Saldo belum cukup ${formatRupiah(price)} untuk akuisisi Kos Melati!`, 'warn');
          return;
        }
        this.state.money -= price;
        if (price > 0) this.logBankTx('Akuisisi Lahan Kos Melati (Seberang)', -price, 'belanja');
        sp.kosMelatiBought = true;
        sp.kosMelatiDefeated = true;
        sp.rivalSomadStage = Math.max(sp.rivalSomadStage ?? 0, 3);
        this.clampRating(0.35, 'story');
        this.adjustReputation(15);
        sfx.playCash();
        this.toast('Lahan Kos Melati resmi diakuisisi! Kamu sekarang penguasa properti RT 04!');
        this.syncAndSave();
        this.phone.refresh(this.state);
        this.maybeShowBab6Ending();
      },
      onTakeLoan: (kind) => {
        const risk = this.ensureRisk();
        if (risk.loanBalance > 0) {
          this.toast('Lunasi dulu pinjaman aktif sebelum mengajukan lagi.', 'warn');
          return;
        }
        const tier = getRatingTierInfo(this.state.rating);
        if ((kind === 'bank' || kind === 'kur') && !tier.loanAllowed) {
          sfx.playAlert();
          this.toast('Bank menolak pinjaman karena Rating < 2,5★! Tersisa opsi Rentenir (20%/bln).', 'danger');
          return;
        }
        const amt =
          kind === 'kur'
            ? 2_500_000
            : kind === 'bank'
              ? ECONOMY_CONFIG.debt.bankLoanAmount
              : ECONOMY_CONFIG.debt.sharkLoanAmount;
        const rate =
          kind === 'kur'
            ? 0.05
            : kind === 'bank'
              ? ECONOMY_CONFIG.debt.bankMonthlyInterestRate
              : ECONOMY_CONFIG.debt.sharkMonthlyInterestRate;
        this.state.money += amt;
        risk.loanBalance = loanBalanceAfterBorrow(amt, rate);
        risk.loanSource = kind;
        risk.loanInterestRate = rate;
        this.logBankTx(
          kind === 'kur'
            ? 'Pencairan Kredit KUR Modal Lantai 2 (Bunga 5%/bln)'
            : kind === 'bank'
              ? 'Pencairan Pinjaman Bank/RT (Bunga 10%/bln)'
              : 'Pinjaman Rentenir Darurat (Bunga 20%/bln)',
          amt,
          'lainnya'
        );
        sfx.playCash();
        this.toast(
          kind === 'kur'
            ? `Kredit KUR ${formatRupiah(amt)} cair! Langsung bangun Lantai 2 di Toko, total cicilan ${formatRupiah(risk.loanBalance)}.`
            : `Pinjaman ${formatRupiah(amt)} cair! Total kewajiban: ${formatRupiah(risk.loanBalance)}.`,
          kind === 'kur' ? 'ok' : 'warn'
        );
        this.syncAndSave();
      },
      onToggleLoanAutoDebit: () => {
        const risk = this.ensureRisk();
        risk.loanAutoDebit = !risk.loanAutoDebit;
        this.toast(
          risk.loanAutoDebit
            ? '🏦 Auto-Debit Cicilan Bulanan AKTIF — cicilan minimal otomatis terpotong tiap 30 hari jika saldo cukup.'
            : '🏦 Auto-Debit Cicilan Bulanan dimatikan (kembali bayar manual di m-Banking).'
        );
        this.syncAndSave();
      },
    };
  }

  private phoneRepayCallbacks(): Pick<PhoneCallbacks, 'onRepayLoan' | 'onBuySupplies'> {
    return {
      onRepayLoan: (amount?: number) => {
        const risk = this.ensureRisk();
        if (risk.loanBalance <= 0) return;
        const minInstallment = computeMinInstallment(risk.loanBalance);
        let pay: number;
        if (typeof amount === 'number' && Number.isFinite(amount)) {
          const requested = Math.round(amount);
          if (requested <= 0) {
            sfx.playAlert();
            this.toast('Masukkan nominal cicilan yang valid!', 'warn');
            return;
          }
          pay = Math.min(requested, risk.loanBalance);
          if (pay < minInstallment) {
            sfx.playAlert();
            this.toast(`Minimal cicilan ${formatRupiah(minInstallment)}!`, 'warn');
            return;
          }
          if (this.state.money < pay) {
            sfx.playAlert();
            this.toast(
              `Saldo kas kurang (${formatRupiah(Math.max(0, this.state.money))}) untuk cicil ${formatRupiah(pay)}!`,
              'warn'
            );
            return;
          }
        } else {
          if (this.state.money < risk.loanBalance) {
            sfx.playAlert();
            this.toast(
              `Saldo kas belum cukup untuk melunasi ${formatRupiah(risk.loanBalance)}. Pilih Nyicil dulu ya!`,
              'warn'
            );
            return;
          }
          pay = risk.loanBalance;
        }
        this.state.money -= pay;
        risk.loanBalance -= pay;
        const isFull = risk.loanBalance <= 0;
        this.logBankTx(isFull ? 'Pelunasan Utang' : 'Cicilan Utang', -pay, 'lainnya');
        if (isFull) {
          risk.loanBalance = 0;
          risk.loanSource = 'none';
          // Samakan dengan auto-debit: bunga yang tersisa jangan nyangkut di utang yang sudah lunas.
          risk.loanInterestRate = 0;
          if (this.state.money >= 0) risk.criticalDebtStartDay = null;
          this.toast('Alhamdulillah! Utang lunas total!');
        } else {
          this.toast(`Cicil utang ${formatRupiah(pay)}. Sisa utang: ${formatRupiah(risk.loanBalance)}.`);
        }
        sfx.playCash();
        this.syncAndSave();
      },
      onBuySupplies: (kind) => {
        const risk = this.ensureRisk();
        const cost = this.state.testMode ? 0 : supplyPackCost(kind, Boolean(this.state.story?.ucokCourierActive));
        if (this.state.money < cost) {
          sfx.playAlert();
          this.toast(`Saldo belum cukup ${formatRupiah(cost)} untuk beli stok bahan!`, 'warn');
          return;
        }
        this.state.money -= cost;
        if (kind === 'laundry') {
          risk.laundrySupplies = (risk.laundrySupplies ?? 0) + ECONOMY_CONFIG.sideBusiness.laundrySupplyPackUnits;
          if (cost > 0) this.logBankTx('Beli Stok Deterjen & Pewangi Laundry', -cost, 'belanja');
          this.toast(`Stok deterjen bertambah +${ECONOMY_CONFIG.sideBusiness.laundrySupplyPackUnits} pakaian!`);
        } else {
          risk.warungSupplies = (risk.warungSupplies ?? 0) + ECONOMY_CONFIG.sideBusiness.warungSupplyPackUnits;
          if (cost > 0) this.logBankTx('Beli Bahan Baku Dagangan Warung', -cost, 'belanja');
          this.toast(`Stok bahan Warung bertambah +${ECONOMY_CONFIG.sideBusiness.warungSupplyPackUnits} porsi!`);
        }
        sfx.playCash();
        this.syncAndSave();
      },
    };
  }

  private phoneEmergencyCallbacks(): Pick<PhoneCallbacks, 'onEmergencySellFurniture' | 'onEmergencyDailyRent'> {
    return {
      onEmergencySellFurniture: () => {
        // Sell one non-bed furniture item at 50% buy price
        for (const r of this.state.rooms) {
          const sellable = FURNITURE_CATALOG.find(
            (f) => f.id !== 'kasur' && f.id !== 'kasur_mewah' && r.furniture[f.id]
          );
          if (sellable) {
            r.furniture[sellable.id] = false;
            const refund = Math.round(sellable.price * ECONOMY_CONFIG.debt.sellFurnitureRefundRatio);
            this.state.money += refund;
            this.logBankTx(`Jual Darurat ${sellable.name} (Kamar ${r.id}, 50%)`, refund, 'lainnya');
            if (r.tenant) this.adjustTenantSatisfaction(r.tenant, -12);
            sfx.playCash();
            this.toast(`Jual ${sellable.name} Kamar ${r.id} → dapat +${formatRupiah(refund)}!`);
            this.syncAndSave();
            return;
          }
        }
        this.toast('Tidak ada furnitur non-kasur yang bisa dijual.', 'warn');
      },
      onEmergencyDailyRent: () => {
        const chores = this.ensureDailyChores();
        if (chores.emergencyDailyRentUsed) {
          this.toast('Sewa harian darurat sudah dipakai hari ini (maks. 1×/hari).', 'warn');
          return;
        }
        const emptyRoom = this.state.rooms.find((r) => !r.tenant && roomHasBed(r));
        if (!emptyRoom) {
          this.toast('Butuh minimal 1 kamar kosong berkasur untuk sewa harian darurat.', 'warn');
          return;
        }
        chores.emergencyDailyRentUsed = true;
        const income = ECONOMY_CONFIG.debt.dailyRentalMinIncome + (emptyRoom.furniture.ac ? 35_000 : 0);
        this.state.money += income;
        this.state.totalEarned += income;
        this.logBankTx(`Sewa Harian Darurat Kamar ${emptyRoom.id}`, income, 'sewa');
        this.clampRating(-0.04, 'routine');
        sfx.playCash();
        this.toast(`Kamar ${emptyRoom.id} disewakan harian +${formatRupiah(income)}!`);
        this.syncAndSave();
      },
    };
  }

  private phoneThemeCallbacks(): Pick<PhoneCallbacks, 'onEmergencyAdvanceRent' | 'onBuyKosTheme' | 'onBuyYardDecor' | 'onClaimWeeklyChallenge' | 'onPayLebaranThr' | 'onOpenRooms' | 'onClose'> {
    return {
      onEmergencyAdvanceRent: () => {
        const chores = this.ensureDailyChores();
        if (chores.emergencyAdvanceRentUsed) {
          this.toast('Minta bayar di muka sudah dipakai hari ini (maks. 1×/hari).', 'warn');
          return;
        }
        const target = this.state.rooms.find(
          (r) =>
            r.tenant &&
            r.tenant.rentStatus === 'paid' &&
            ((r.tenant.nextBillDay ?? nextRentBillDay(this.state.day)) - this.state.day) <= BILLING_CYCLE_DAYS
        );
        if (!target?.tenant) {
          this.toast(`Tidak ada penghuni aktif (jatuh tempo ≤${BILLING_CYCLE_DAYS} hari) yang bisa dimintai bayar di muka.`, 'warn');
          return;
        }
        chores.emergencyAdvanceRentUsed = true;
        const advance = Math.round((target.tenant.agreedRent || 250_000) * 0.5);
        this.state.money += advance;
        this.state.totalEarned += advance;
        target.tenant.nextBillDay = (target.tenant.nextBillDay ?? nextRentBillDay(this.state.day)) + Math.ceil(BILLING_CYCLE_DAYS / 2);
        this.adjustTenantSatisfaction(target.tenant, ECONOMY_CONFIG.debt.advanceRentSatisfactionPenalty);
        this.logBankTx(`Minta Bayar di Muka Kamar ${target.id} (${target.tenant.name})`, advance, 'sewa');
        sfx.playCash();
        this.toast(`${target.tenant.name} bayar di muka +${formatRupiah(advance)}, tapi kepuasannya turun!`, 'warn');
        this.syncAndSave();
      },
      onBuyKosTheme: (themeId) => {
        this.buyOrEquipKosTheme(themeId);
      },
      onBuyYardDecor: (decorId) => {
        this.buyYardDecor(decorId);
      },
      onClaimWeeklyChallenge: () => {
        this.claimWeeklyChallenge();
      },
      onPayLebaranThr: () => {
        this.payLebaranThr();
      },
      onOpenRooms: (roomId) => {
        this.phone.close();
        this.openRoomsModal(roomId);
      },
      onClose: () => {
        this.modalOpen = false;
        if (this.started) this.controls.setEnabled(true);
        queueMicrotask(() => this.checkExpansionReminders());
      },
    };
  }

  private flushSaveNow() {
    if (this.saveDebounceTimer !== null) {
      window.clearTimeout(this.saveDebounceTimer);
      this.saveDebounceTimer = null;
    }
    // Mode Tes runs in-memory only so it NEVER overwrites the player's real progress save!
    if (this.state.testMode) {
      this.saveManager.cancelPending();
      if (this.elPauseSaveNote) {
        this.elPauseSaveNote.textContent = 'Mode Tes aktif · progres aslimu tetap aman (tidak tertimpa).';
      }
      return;
    }
    // Ring backup dulu (lapis terakhir bila HP mati di tengah tulis), lalu envelope SaveManager.
    // Kuota penuh ditangani SaveManager dengan mengosongkan log error lalu mencoba sekali lagi.
    backupCurrentSave();
    const result = this.saveManager.writeNow(this.state);
    if (result.ok) {
      this.markSavedNow();
    } else if (this.elPauseSaveNote) {
      this.elPauseSaveNote.textContent = 'Peringatan: gagal menyimpan ke penyimpanan browser (kuota penuh).';
    }
  }

  /** Catat jam simpan terakhir di catatan menu Pause. */
  private markSavedNow() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    this.lastSavedClockText = `${hh}.${mm}`;
    if (this.elPauseSaveNote) {
      this.elPauseSaveNote.textContent = `Tersimpan otomatis · terakhir pukul ${this.lastSavedClockText}. Dimuat lagi di tempat yang sama.`;
    }
  }

  private save() {
    // Debounce synchronous localStorage writes so rapid actions (cleaning trash, doors, etc.) never freeze mobile frames!
    if (this.saveDebounceTimer !== null) {
      window.clearTimeout(this.saveDebounceTimer);
    }
    this.saveDebounceTimer = window.setTimeout(() => {
      this.saveDebounceTimer = null;
      this.flushSaveNow();
    }, 220);
  }

  toast(msg: string, variant: 'ok' | 'warn' | 'danger' = 'ok') {
    const div = document.createElement('div');
    div.className = `toast ${variant === 'ok' ? '' : variant}`;
    div.textContent = msg;
    this.elToastContainer.appendChild(div);
    setTimeout(() => {
      div.remove();
    }, 3600);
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
    const mult = [1.0, 1.25, 1.6, 2.0, 2.5, 3.0][Math.max(0, Math.min(5, lvl - 1))] ?? 1.0;
    return Math.round((baseRp * mult) / 500) * 500;
  }

  private getEffectiveUnlockLevel(): number {
    if (this.state.testMode) return 10;
    return getCurrentPlayerLevel(this.state);
  }

  private ensureWeeklyChallenge(): WeeklyChallengeState {
    const week = Math.floor((Math.max(1, this.state.day) - 1) / 7) + 1;
    if (!this.state.weeklyChallenge || this.state.weeklyChallenge.week !== week) {
      const pool: Array<Omit<WeeklyChallengeState, 'week' | 'progress' | 'claimed'>> = [
        {
          kind: 'repair_or_clean',
          title: 'Juragan Rajin: Perbaiki / Bersihkan 4× minggu ini',
          target: 4,
          rewardMoney: 55_000,
          rewardRating: 0.1,
          rewardLabel: 'Rp 55.000 + 0,10★',
        },
        {
          kind: 'collect_rent',
          title: 'Tagih Sewa Tepat Waktu 3× minggu ini',
          target: 3,
          rewardMoney: 65_000,
          rewardRating: 0.12,
          rewardLabel: 'Rp 65.000 + 0,12★',
        },
        {
          kind: 'resolve_drama',
          title: 'Mediator Andal: Selesaikan 2 Drama Anak Kos',
          target: 2,
          rewardMoney: 75_000,
          rewardRating: 0.15,
          rewardLabel: 'Rp 75.000 + 0,15★',
        },
        {
          kind: 'jastip_warung',
          title: 'Sahabat Malam: Antar 2× Titipan Warung Bu Dewi',
          target: 2,
          rewardMoney: 50_000,
          rewardRating: 0.1,
          rewardLabel: 'Rp 50.000 + 0,10★',
        },
      ];
      const pick = pool[(week - 1) % pool.length];
      this.state.weeklyChallenge = {
        week,
        ...pick,
        progress: 0,
        claimed: false,
      };
    }
    return this.state.weeklyChallenge;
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
    this.state.weather = pickWeatherForSeason(seasonMeta.id, Math.random());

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
      if (seasonMeta.id !== 'winter') {
        this.state.weather = Math.random() < 0.75 ? 'rain' : 'sunny';
      }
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
      // Hiasan kecil di tiang teras: langsung terpasang tanpa animasi renovasi & HP tetap terbuka.
      sfx.playCash();
      this.syncAndSave();
      this.toast('🔔 Lonceng angin terpasang di tiang teras!');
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
    const applied = +(this.state.rating - prev).toFixed(2);
    if (applied >= 0.05 && this.started) {
      this.spawnFloatingFeedback(`+${applied.toFixed(2).replace(/0$/, '')}★`, 'rating');
    }
  }

  private spawnFloatingFeedback(text: string, kind: 'cash' | 'rating' | 'energy' = 'cash') {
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
    this.bindTitleScreenButtons();
    this.bindMainHudButtons();
    this.bindCameraPresetButtons();
    this.bindPauseMenuButtons();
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
  private bindCameraPresetButtons(): void {
    const btns = document.querySelectorAll<HTMLButtonElement>('#camera-panel [data-cam-preset]');
    for (const btn of Array.from(btns)) {
      this.cameraPresetBtns.push(btn);
      btn.addEventListener('click', () => {
        if (!this.started || this.pakRtIntroLocked) return;
        const preset = btn.dataset.camPreset;
        if (!isCameraDistancePreset(preset)) return;
        sfx.playClick();
        this.applyCameraPreset(preset);
        this.save();
      });
    }
    this.syncCameraPresetUi(this.controls.cameraPreset);
  }

  /** Pasang preset jarak kamera ke kontrol (halus) dan simpan pilihannya di state. */
  private applyCameraPreset(preset: CameraDistancePreset, instant = false): void {
    this.state.cameraPreset = preset;
    this.controls.setCameraPreset(preset, instant);
    this.syncCameraPresetUi(preset);
  }

  /** Tandai tombol preset aktif (hanya menulis DOM saat pilihannya berubah). */
  private syncCameraPresetUi(preset: CameraDistancePreset): void {
    if (this.lastCameraPresetUi === preset) return;
    this.lastCameraPresetUi = preset;
    for (const btn of this.cameraPresetBtns) {
      const on = btn.dataset.camPreset === preset;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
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
        this.startIntroCutscene();
      } else {
        this.toast(`Selamat datang, ${this.state.player.name}!`);
        window.setTimeout(() => this.startHudOnboardingTour(), 450);
      }
  }

  private bindHudButtons(): void {
    const openObjectiveModal = () => {
      sfx.playClick();
      this.openStoryChaptersModal();
    };
    const hudObjEl = document.getElementById('hud-objective');
    hudObjEl?.addEventListener('click', openObjectiveModal);
    hudObjEl?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        openObjectiveModal();
      }
    });

    const btnTimeSpeed = document.getElementById('btn-time-speed');
    btnTimeSpeed?.addEventListener('click', (e) => {
      e.stopPropagation();
      sfx.playClick();
      this.timeSpeed = this.timeSpeed === 1 ? 2 : this.timeSpeed === 2 ? 3 : 1;
      btnTimeSpeed.textContent = `${this.timeSpeed}×`;
      btnTimeSpeed.classList.toggle('fast', this.timeSpeed > 1);
      this.toast(
        this.timeSpeed === 1
          ? 'Kecepatan waktu normal (1×).'
          : `Kecepatan waktu dipercepat ${this.timeSpeed}×!`
      );
    });

    const openClockCalendar = () => {
      if (!this.started || this.modalOpen) return;
      sfx.playClick();
      this.openPhone('calendar');
    };
    const hudClockCard = document.getElementById('hud-clock-card');
    hudClockCard?.addEventListener('click', openClockCalendar);
    hudClockCard?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openClockCalendar();
      }
    });

    const openReputationPopup = () => {
      if (!this.started || this.modalOpen) return;
      sfx.playClick();
      const rating = this.state.rating;
      const tier = getRatingTierInfo(rating);
      const lvl = getCurrentPlayerLevel(this.state);
      const activeChapter = getActiveChapter(this.state);
      const curEnergy = Math.round(this.state.energy ?? 100);
      const occupied = this.state.rooms.filter((r) => r.tenant).length;
      const totalRooms = this.state.rooms.length;
      const nextGoalHtml = activeChapter
        ? `<div style="font-size:12.5px;margin-top:4px;color:#334155;">
            <strong>Lv.${activeChapter.id} — ${activeChapter.title}</strong><br/>
            <span>🎯 ${activeChapter.objectiveLabel}</span>
          </div>`
        : `<div style="font-size:12.5px;margin-top:4px;color:#15803d;"><strong>🏆 Semua ${MAX_STORY_LEVEL} level sudah tuntas!</strong></div>`;
      this.openModal(
        '⭐ Ringkasan Reputasi & Level Kos',
        `
          <div style="display:grid;gap:8px;font-size:13px;">
            <div class="dialog-bubble" style="margin:0;padding:9px 11px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <strong>★ ${rating.toFixed(1)} / 5.0 · Lv.${lvl}/${MAX_STORY_LEVEL}</strong>
                <span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:${tier.badgeColor};color:#fff;">${tier.label}</span>
              </div>
              <div style="font-size:12px;color:#475569;margin-top:4px;">${tier.effectsSummary}</div>
              <div style="font-size:11.5px;color:#64748b;margin-top:3px;">🏠 Kamar terisi: <strong>${occupied}/${totalRooms}</strong></div>
            </div>
            <div class="dialog-bubble" style="margin:0;padding:9px 11px;">
              <strong>📈 Syarat Naik Level Berikutnya</strong>
              ${nextGoalHtml}
            </div>
            <div class="dialog-bubble" style="margin:0;padding:9px 11px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong>⚡ Energi Juragan</strong>
                <strong>${curEnergy}%</strong>
              </div>
              <div style="height:8px;border-radius:999px;background:#e2e8f0;overflow:hidden;margin-top:5px;">
                <div style="height:100%;width:${Math.max(0, Math.min(100, curEnergy))}%;background:${curEnergy <= 25 ? '#ef4444' : curEnergy <= 55 ? '#f59e0b' : '#22c55e'};border-radius:999px;"></div>
              </div>
            </div>
          </div>
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
            <button class="btn-primary" id="btn-rep-open-missions" style="flex:1;min-width:120px;">📋 Misi &amp; Level</button>
            <button class="btn-success" id="btn-rep-open-coffee" style="flex:1;min-width:120px;">☕ Ngopi / Tidur</button>
            <button class="btn-secondary" id="btn-rep-close">Tutup</button>
          </div>
        `
      );
      document.getElementById('btn-rep-open-missions')?.addEventListener('click', () => {
        sfx.playClick();
        this.closeModal();
        this.openStoryChaptersModal();
      });
      document.getElementById('btn-rep-open-coffee')?.addEventListener('click', () => {
        sfx.playClick();
        this.closeModal();
        document.getElementById('btn-coffee')?.click();
      });
      document.getElementById('btn-rep-close')?.addEventListener('click', () => {
        sfx.playClick();
        this.closeModal();
      });
    };
    const hudRepCard = document.getElementById('hud-reputation-card');
    hudRepCard?.addEventListener('click', openReputationPopup);
    hudRepCard?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openReputationPopup();
      }
    });

    document.getElementById('btn-coffee')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const cur = Math.round(this.state.energy ?? 100);
      const coffeePrice = this.state.testMode ? 0 : 15_000;
      const canBuy = this.state.money >= coffeePrice;
      const canSleepModal =
        this.state.timeOfDay >= 21 ||
        this.state.timeOfDay < 5 ||
        cur <= 0 ||
        Boolean(this.state.testMode);
      this.openModal(
        '☕ Istirahat & Pulihkan Energi',
        `
          <div class="dialog-bubble">
            <strong>Energi saat ini: ${cur}%</strong>
            <p style="margin:6px 0 0;font-size:13.5px;">Pilih mau beli kopi panas untuk lanjut beraktivitas atau pulang tidur untuk memulihkan energi 100% keesokan harinya.</p>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
            <button class="btn-success" id="btn-opt-buy-coffee" ${canBuy && cur < 98 ? '' : 'disabled'}>
              ☕ Beli Kopi Panas (+45% Energi · ${coffeePrice === 0 ? 'GRATIS · Mode Tes' : `Bayar ${formatRupiah(coffeePrice)}`})${cur >= 98 ? ' — Energi Penuh' : !canBuy ? ' — Saldo Kurang' : ''}
            </button>
            <button class="btn-primary" id="btn-opt-go-sleep" ${canSleepModal ? '' : 'disabled style="opacity:0.5;"'}>
              ${canSleepModal ? '🛏️ Tidur / Pulang (Pulih 100% → Ganti Hari)' : '🛏️ Tidur Aktif Mulai Jam 21.00 (atau Energi 0%)'}
            </button>
            <button class="btn-secondary" id="btn-opt-cancel-coffee">Nanti dulu</button>
          </div>
        `
      );
      document.getElementById('btn-opt-buy-coffee')?.addEventListener('click', () => {
        if (this.state.money < coffeePrice || cur >= 98) return;
        this.state.money -= coffeePrice;
        this.state.energy = Math.min(100, cur + 45);
        if (coffeePrice > 0) this.logBankTx('Beli Kopi Panas (+45 Energi)', -coffeePrice, 'lainnya');
        sfx.playCash();
        this.world.playPlayerGesture('celebrate', 0.85);
        this.world.spawnPlayerFeedback('sparkle');
        this.toast(`Segar! Beli kopi panas${coffeePrice > 0 ? ' −Rp 15.000' : ''} (+45 Energi, sekarang ${Math.round(this.state.energy)}%).`);
        this.closeModal();
        this.syncAndSave();
      });
      document.getElementById('btn-opt-go-sleep')?.addEventListener('click', () => {
        sfx.playClick();
        this.closeModal();
        this.startSleepSequence();
      });
      document.getElementById('btn-opt-cancel-coffee')?.addEventListener('click', () => {
        sfx.playClick();
        this.closeModal();
      });
    });
  }

  private bindTitleScreenButtons(): void {
    document.getElementById('btn-play')!.addEventListener('click', () => {
      sfx.playClick();
      if (this.hasExistingSave) {
        this.enterGame();
      } else {
        this.lockLandscapeNow();
        this.elStartOverlay.classList.add('hidden');
        this.creator.open(
          this.state.player,
          false,
          async (appearance, kosName) => {
            this.state.player = appearance;
            this.state.kosName = kosName;
            this.world.setKosName(kosName);
            this.hasExistingSave = true;
            this.save();
            await this.world.setPlayerAppearance(appearance);
            this.enterGame();
          },
          this.state.kosName,
          () => {
            this.elStartOverlay.classList.remove('hidden');
          }
        );
      }
    });

    // Pilih kesulitan di layar judul: hanya berlaku untuk game baru (belum ada save).
    const syncDifficultyChips = () => {
      const current = this.hasExistingSave ? getDifficulty(this.state).id : loadDifficultyPreference(localStorage);
      document.getElementById('title-difficulty')?.classList.toggle('hidden', this.hasExistingSave);
      document.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach((chip) => {
        chip.classList.toggle('active', chip.dataset.difficulty === current);
      });
    };
    document.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const id = chip.dataset.difficulty as DifficultyId;
        sfx.playClick();
        saveDifficultyPreference(id, localStorage);
        if (!this.hasExistingSave) {
          this.state = createInitialState(id);
        } else {
          setDifficulty(this.state, id);
          this.save();
        }
        syncDifficultyChips();
        this.toast(`Kesulitan ${DIFFICULTY_PRESETS[id].label}: ${DIFFICULTY_PRESETS[id].desc}`, 'ok');
      });
    });
    syncDifficultyChips();

    document.getElementById('btn-sandbox-start')?.addEventListener('click', () => {
      this.lockLandscapeNow();
      sfx.playCash();
      if (!this.hasExistingSave) {
        this.world.setPlayerAppearance(this.state.player);
      }
      this.unlockAllForTesting();
      this.hasExistingSave = true;
      this.enterGame();
    });
    // Tombol Mode Tes hanya untuk build dev — di test/main disembunyikan.
    if (__GIT_BRANCH__ !== 'dev') {
      document.getElementById('btn-sandbox-start')?.classList.add('hidden');
    }

    document.getElementById('btn-title-settings')?.addEventListener('click', () => {
      sfx.playClick();
      this.openSettingsModal();
    });

    const titleHost: TitleScreenHost = {
      getState: () => this.state,
      setState: (next) => {
        this.state = next;
      },
      hasExistingSave: () => this.hasExistingSave,
      setHasExistingSave: (value) => {
        this.hasExistingSave = value;
      },
      getStartOverlay: () => this.elStartOverlay,
      openModal: (title, bodyHtml) => this.openModal(title, bodyHtml),
      closeModal: () => this.closeModal(),
      toast: (msg, tone) => this.toast(msg, tone),
      lockLandscapeNow: () => this.lockLandscapeNow(),
      enterGame: () => this.enterGame(),
      save: () => this.save(),
      syncAndSave: () => this.syncAndSave(),
      ensureRoomsAligned: () => this.ensureRoomsAligned(),
      resetTransientWorldForNewGame: (kosName, freshState) => {
        this.pakRtIntroLocked = false;
        this.isSleepingWalk = false;
        document.body.classList.remove('cutscene-locked');
        this.world.resetTransientActors();
        this.world.setKosName(kosName);
        this.world.syncState(freshState);
      },
      setKosName: (kosName) => this.world.setKosName(kosName),
      setPlayerAppearance: (appearance) => this.world.setPlayerAppearance(appearance),
      updateHUD: () => this.updateHUD(),
      openCharacterCreator: (appearance, isEdit, onConfirm, kosName, onCancel) =>
        this.creator.open(appearance, isEdit, onConfirm, kosName, onCancel),
    };

    document.getElementById('btn-load-slot-title')?.addEventListener('click', () => {
      sfx.playClick();
      openTitleSlotPickerModal(titleHost);
    });

    document.getElementById('btn-reset-save')!.addEventListener('click', () => {
      sfx.playClick();
      openNewGameDifficultyModal(titleHost);
    });
  }

  private bindMainHudButtons(): void {
    document.getElementById('btn-phone')!.addEventListener('click', () => {
      sfx.playClick();
      this.openPhone();
    });

    document.getElementById('btn-cam-menu')?.addEventListener('click', () => {
      sfx.playClick();
      this.setCameraPanelOpen(!this.cameraPanelOpen);
    });

    document.getElementById('btn-cam')!.addEventListener('click', () => {
      sfx.playClick();
      const mode = this.controls.toggleCameraMode();
      this.toast(mode === 'isometric' ? 'Kamera: Diorama Isometrik' : 'Kamera: Third-Person Dekat');
    });

    document.getElementById('btn-hud-photo')?.addEventListener('click', () => {
      if (this.pakRtIntroLocked) return;
      sfx.playClick();
      this.togglePhotoMode();
    });

    document.getElementById('btn-exit-photo-mode')?.addEventListener('click', () => {
      sfx.playClick();
      this.exitPhotoMode();
    });

    if (this.elTouchSprint) {
      this.elTouchSprint.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
      this.elTouchSprint.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.pakRtIntroLocked) return;
        sfx.playClick();
        const active = this.controls.toggleSprintLock();
        this.lastSprintLockedVisual = active;
        this.elTouchSprint!.classList.toggle('active', active);
        this.elTouchSprint!.textContent = active ? '🏃 Lari: ON' : '🏃 Lari';
      });
    }

    document.getElementById('btn-sleep')!.addEventListener('click', () => {
      if (this.pakRtIntroLocked) return;
      sfx.playClick();
      this.startSleepSequence();
    });

    document.getElementById('btn-settings')!.addEventListener('click', () => {
      if (this.pakRtIntroLocked) return;
      sfx.playClick();
      this.openPauseMenu();
    });

    document.getElementById('laundry-serve-bar')?.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement)?.closest('button') as HTMLButtonElement | null;
      if (!target) return;
      if (target.dataset.lbarView) {
        sfx.playClick();
        const v = target.dataset.lbarView as LaundryCamView;
        this.controls.laundryCamView = v;
        if (v === 'machines') this.controls.charFacingYaw = Math.PI;
        else if (v === 'counter') this.controls.charFacingYaw = 0;
        else if (v === 'ironing') this.controls.charFacingYaw = Math.PI / 2;
        this.updateLaundryServeBar();
        return;
      }
      if (target.dataset.lbarExit) {
        sfx.playClick();
        this.controls.laundryCamView = 'free';
        if (this.state.upgrades.laundry_mewah) {
          this.controls.playerPos.set(LAUNDRY_LOT.centerX - 1.65, 0, LAUNDRY_LOT.doorZ + 1.25);
          this.controls.charFacingYaw = 0;
        } else {
          this.controls.playerPos.set((LAUNDRY_BASIC_LOT.doorMinX + LAUNDRY_BASIC_LOT.doorMaxX) * 0.5, 0, LAUNDRY_BASIC_LOT.doorZ - 0.95);
          this.controls.charFacingYaw = Math.PI;
        }
        this.controls.clearWalkTarget();
        this.updateLaundryServeBar();
        return;
      }
      if (target.dataset.lbarCust !== undefined) {
        this.handleLaundryCustomerInteract(Number(target.dataset.lbarCust), false);
        this.updateLaundryServeBar();
        return;
      }
      if (target.dataset.lbarMach !== undefined) {
        this.handleLaundryMachineInteract(Number(target.dataset.lbarMach), false);
        this.updateLaundryServeBar();
      }
    });
  }

  private bindPauseMenuButtons(): void {
    document.getElementById('btn-pause-resume')?.addEventListener('click', () => {
      sfx.playClick();
      this.closePauseMenu();
    });
    document.getElementById('btn-pause-save')?.addEventListener('click', () => {
      sfx.playClick();
      if (this.state.testMode) {
        this.toast('Mode Tes aktif — progres tes tidak menimpa save asli.', 'warn');
        return;
      }
      this.save();
      this.closePauseMenu();
      this.modalBackToPause = true;
      this.openSettingsModal('save');
    });
    document.getElementById('btn-pause-exit-test')?.addEventListener('click', () => {
      sfx.playClick();
      window.location.reload();
    });
    document.getElementById('btn-pause-guide')?.addEventListener('click', () => {
      sfx.playClick();
      this.closePauseMenu();
      this.modalBackToPause = true;
      this.openHelpModal();
    });
    document.getElementById('btn-pause-settings')?.addEventListener('click', () => {
      sfx.playClick();
      this.closePauseMenu();
      this.modalBackToPause = true;
      this.openSettingsModal();
    });
    this.elModalBack?.addEventListener('click', () => {
      sfx.playClick();
      this.closeModal();
      this.openPauseMenu();
    });
    document.getElementById('btn-pause-mainmenu')?.addEventListener('click', () => {
      sfx.playClick();
      this.save();
      this.elPauseOverlay.classList.add('hidden');
      this.returnToMainMenu();
    });
    this.elPauseOverlay?.addEventListener('click', (e) => {
      if (e.target === this.elPauseOverlay) {
        sfx.playClick();
        this.closePauseMenu();
      }
    });

    document.getElementById('modal-close')!.addEventListener('click', () => {
      if (this.pakRtIntroLocked) {
        this.toast('Selesaikan obrolan dengan Pak RT dulu ya!', 'warn');
        return;
      }
      sfx.playClick();
      this.closeModal();
    });

    this.elModalBackdrop.addEventListener('click', (e) => {
      if (this.pakRtIntroLocked) return;
      if (e.target === this.elModalBackdrop) this.closeModal();
    });
  }

  private bindWorldClick(): void {
    // Click / Tap on 3D world: interact directly or walk to clicked ground point!
    this.renderer.domElement.addEventListener('click', (e) => {
      if (!this.started || this.modalOpen || this.pakRtIntroLocked || this.photoModeActive || this.controls.wasDragging) return;

      if (this.controls.cameraMode === 'isometric') {
        const rect = this.renderer.domElement.getBoundingClientRect();
        const isRot = document.body.classList.contains('auto-landscape-rotated');
        const ndc = this._rayNdc.set(
          isRot
            ? ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1
            : ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
          isRot
            ? ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
            : -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
        );
        this.raycaster.setFromCamera(ndc, this.camera);
        this.raycaster.far = 45;

        // 1. Did user click an interactable object directly?
        const objHits = this.raycaster.intersectObjects(this.world.interactables, true);
        for (const hit of objHits) {
          let visible = true;
          let cur: THREE.Object3D | null = hit.object;
          while (cur) {
            if (!cur.visible) {
              visible = false;
              break;
            }
            cur = cur.parent;
          }
          if (!visible) continue;
          const info = hit.object.userData.interactable as InteractableInfo | undefined;
          if (info && !this.isInteractableSkipped(info)) {
            hit.object.getWorldPosition(this._rayWorldPos);
            const dist = Math.hypot(
              this._rayWorldPos.x - this.controls.playerPos.x,
              this._rayWorldPos.z - this.controls.playerPos.z
            );
            const dy = Math.abs(this._rayWorldPos.y - (this.controls.playerPos.y + 0.9));
            const maxDist =
              info.kind === 'garden_bench' ||
              info.kind === 'elevator' ||
              info.kind === 'side_business' ||
              info.kind === 'laundry_customer' ||
              info.kind === 'laundry_machine' ||
              info.kind === 'laundry_stain_board' ||
              info.kind === 'laundry_ironing' ||
              info.kind === 'street_npc'
                ? 5.5
                : 3.6;
            if (dist <= maxDist && dy <= 2.2) {
              this.performInteraction(info);
            }
            return;
          }
        }

        // Tap-to-walk dihapus — pergerakan karakter murni lewat joystick / WASD
        return;
      }

      if (this.currentTarget) {
        this.performInteraction(this.currentTarget);
      }
    });
  }

  private bindTouchButtons(): void {
    // Touch interact button
    this.elTouchInteract.addEventListener('click', () => {
      if (this.currentTarget && !this.modalOpen) {
        this.performInteraction(this.currentTarget);
      }
    });
    this.btnPlaceCarriedPlant.addEventListener('click', () => {
      this.placeCarriedPlant();
    });
    this.btnCancelCarriedPlant.addEventListener('click', () => {
      this.cancelCarryingPlant();
    });
  }

  private bindKeyboardShortcuts(): void {
    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (!this.started || this.pakRtIntroLocked) return;
      if (this.photoModeActive) {
        // Saat Mode Foto hanya Esc yang aktif (kamera bebas pakai drag + WASD/Q/E).
        if (e.code === 'Escape') {
          sfx.playClick();
          this.exitPhotoMode();
        }
        return;
      }
      if (e.code === 'Escape') {
        if (!this.elPauseOverlay.classList.contains('hidden')) {
          this.closePauseMenu();
          return;
        }
        if (this.modalOpen || this.dialogue.visible) {
          this.closeModal();
          return;
        }
        this.openPauseMenu();
        return;
      }
      if (e.code === 'KeyB') {
        if (this.modalOpen) this.closeModal();
        else this.openShopModal();
        return;
      }
      if (e.code === 'KeyP') {
        if (this.phone.visible) this.phone.close();
        else this.openPhone();
        return;
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        if (this.modalOpen) this.closeModal();
        else this.openRoomsModal();
        return;
      }
      if (e.code === 'KeyV' && !this.modalOpen) {
        sfx.playClick();
        const mode = this.controls.toggleCameraMode();
        this.toast(mode === 'isometric' ? 'Kamera: Diorama Isometrik' : 'Kamera: Third-Person Dekat');
        return;
      }
      if ((e.code === 'KeyE' || e.code === 'KeyF') && !this.modalOpen && this.currentTarget) {
        this.performInteraction(this.currentTarget);
      }
    }, { signal: this.uiAbort.signal });
  }

  logBankTx(
    title: string,
    amount: number,
    category: 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya'
  ) {
    if (!this.state.bankHistory) this.state.bankHistory = [];
    this.state.bankHistory.push({
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      day: this.state.day,
      title,
      amount,
      category,
    });
    if (amount > 0 && this.started) {
      this.spawnFloatingFeedback(`+${formatRupiah(amount)}`, 'cash');
    } else if (amount < 0) {
      this.state.totalSpent = (this.state.totalSpent || 0) + Math.abs(amount);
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

  private openPhone(tab: 'home' | 'wa' | 'calendar' | 'tugas' | 'peta' | 'billing' | 'bank' | 'shop' | 'renovasi' | 'staf' | 'rival' = 'home') {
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
    this.phone.setPlayerPosition(this.controls.playerPos);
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
    const newRent = computeRoomEffectiveRentForState(this.state, room);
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
      `${t.name} super senang! Kepuasan +15%, Rating +0,25★, & sewa Kamar ${room.id} jadi ${formatRupiah(displayRent)}/10 hari mulai tagihan depan!`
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
    this.pushWaSimple(
      roomIdx,
      `Siap Juragan, nggak apa-apa kalau lagi sibuk. Uang titipan ${res.itemLabel} sudah saya terima balik ya!`
    );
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
    archetypeLabel?: string;
    shirtColor?: number;
    skinColor?: number;
  }): string {
    return makeUniqueNpcAvatar(t.name, t.archetypeLabel || '', t.shirtColor, t.skinColor);
  }

  private portraitForTenant(
    t: { id?: string; name: string; shirtColor: number; archetype?: string; hasHijab?: boolean },
    roomIdxOverride?: number
  ): QuaterniusCharOptions {
    const female = isFemaleTenantName(t.name, t.hasHijab);
    const gender: 'male' | 'female' = female ? 'female' : 'male';
    const roomIdx =
      roomIdxOverride !== undefined && roomIdxOverride >= 0
        ? roomIdxOverride
        : t.id
          ? this.state.rooms.findIndex((r) => r.tenant && r.tenant.id === t.id)
          : this.state.rooms.findIndex((r) => r.tenant && r.tenant.name === t.name);
    const glb =
      (roomIdx >= 0 ? this.world.getTenantGlbForRoom(roomIdx) : null) ??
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
    if (this.photoModeActive) this.exitPhotoMode(false);
    this.setCameraPanelOpen(false);
    this.dialogue.close(true);
    if (this.phone.visible) this.phone.close();
    if (!this.modalOpen && document.activeElement instanceof HTMLElement) {
      this.lastFocusedBeforeModal = document.activeElement;
    }
    this.modalOpen = true;
    this.controls.setEnabled(false);
    this.controls.releasePointerLock();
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
    this.dialogue.close(true);
    this.modalOpen = false;
    this.modalBackToPause = false;
    this.elModalBack?.classList.add('hidden');
    this.laundryPanelOpen = false;
    this.world.setTalkingStreetNpc(null);
    this.world.setTalkingTenantRoom(null);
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

  /** Bagian kelas yang dipakai interaksi usaha sampingan (Laundry & Warung). */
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
      handleWarungCustomerInteract: (slotIdx) => this.handleWarungCustomerInteract(slotIdx),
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
      openRivalSomadVisitDialogue: () => this.openRivalSomadVisitDialogue(),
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

  private performInteraction(target: InteractableInfo) {
    switch (target.kind) {
      case 'bath_door': {
        performBathDoorInteraction(this.roomDoorHost(), target.roomIndex!);
        break;
      }
      case 'door': {
        performRoomDoorInteraction(this.roomDoorHost(), target.roomIndex!);
        break;
      }
      case 'trash': {
        performTrashInteraction(this.yardTrashHost(), target.trashId);
        break;
      }
      case 'weed': {
        performWeedInteraction(this.yardTrashHost(), target.weedId);
        break;
      }
      case 'future_lot_sale': {
        performFutureLotInteraction(this.lotAndBannerHost());
        break;
      }
      case 'adjacent_lot_sale': {
        performAdjacentLotInteraction(this.lotAndBannerHost());
        break;
      }
      case 'banner_kos': {
        performBannerInteraction(this.lotAndBannerHost());
        break;
      }
      case 'yard_chore': {
        performYardChoreInteraction(this.yardTrashHost());
        break;
      }
      case 'dispenser_galon': {
        performDispenserInteraction(this.kioskHost(), target);
        break;
      }
      case 'notice_board': {
        performNoticeBoardInteraction(this.noticeBoardHost());
        break;
      }
      case 'wifi': {
        performWifiInteraction(this.roomFacilitiesHost());
        break;
      }
      case 'lamp': {
        performLampInteraction(this.roomFacilitiesHost(), target.roomIndex!);
        break;
      }
      case 'furniture_slot': {
        performFurnitureSlotInteraction(this.roomFacilitiesHost(), target.roomIndex!, target.slotType!);
        break;
      }
      case 'prospective': {
        performProspectiveInteraction(this.tenantsAndGuestsHost());
        break;
      }
      case 'tenant': {
        performTenantInteraction(this.tenantsAndGuestsHost(), target.roomIndex!);
        break;
      }
      case 'night_guest': {
        performNightGuestInteraction(this.tenantsAndGuestsHost());
        break;
      }
      case 'bed_sleep': {
        performBedSleepInteraction(this.tenantsAndGuestsHost());
        break;
      }
      case 'garden_bench': {
        performBenchInteraction(this.outdoorHost(), target);
        break;
      }
      case 'elevator': {
        performElevatorInteraction(this.outdoorHost(), target);
        break;
      }
      case 'ojol_courier': {
        performOjolCourierInteraction(this.outdoorHost());
        break;
      }
      case 'side_business': {
        performSideBusinessInteraction(this.businessInteractionHost());
        break;
      }
      case 'laundry_customer': {
        performLaundryCustomerInteraction(this.businessInteractionHost(), target.laundryIndex ?? 0);
        break;
      }
      case 'laundry_machine': {
        performLaundryMachineInteraction(this.businessInteractionHost(), target.laundryIndex ?? 0);
        break;
      }
      case 'laundry_stain_board': {
        performLaundryStainBoardInteraction(this.businessInteractionHost());
        break;
      }
      case 'laundry_ironing': {
        performLaundryIroningInteraction(this.businessInteractionHost());
        break;
      }
      case 'laundry_door': {
        performLaundryDoorInteraction(this.businessInteractionHost());
        break;
      }
      case 'warung_tenda': {
        performWarungTendaInteraction(this.businessInteractionHost());
        break;
      }
      case 'warung_customer': {
        performWarungCustomerInteraction(this.businessInteractionHost(), target.warungIndex ?? 0);
        break;
      }
      case 'placed_plant': {
        performPlacedPlantInteraction(this.plantsPetsAndNpcsHost(), target);
        break;
      }
      case 'pet_cat': {
        performPetCatInteraction(this.plantsPetsAndNpcsHost());
        break;
      }
      case 'pet_dog': {
        performPetDogInteraction(this.plantsPetsAndNpcsHost());
        break;
      }
      case 'staff_npc': {
        performStaffNpcInteraction(this.plantsPetsAndNpcsHost());
        break;
      }
      case 'rival_somad': {
        performRivalSomadInteraction(this.plantsPetsAndNpcsHost());
        break;
      }
      case 'street_npc': {
        performStreetNpcInteraction(this.plantsPetsAndNpcsHost(), target);
        break;
      }
    }
  }

  private laundrySpawnTimer = 2.0;
  private raycastTimer = 0;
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
  private warungSpawnTimer = 2.5;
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


  private openProspectiveModal(stage: 'chat' | 'rooms' = 'chat', rentMultiplier = 1.0) {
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

  private applyGraphicsPreset(lite: boolean, showToast = false) {
    this.graphicsLite = lite;
    try {
      localStorage.setItem(GFX_PRESET_KEY, lite ? 'lite' : 'standard');
    } catch {
      // ignore storage errors
    }
    this.renderer.shadowMap.enabled = !lite;
    if (!lite) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    // Mode ringan: buang composer post-processing supaya GPU tidak menanggung pass tambahan.
    if (lite && this.postProcess) {
      this.postProcess.dispose();
      this.postProcess = null;
      // Matikan jitter subpiksel temporal AA agar proyeksi kamera kembali normal.
      this.camera.clearViewOffset();
      this.aaResetPending = true;
    }
    // Kembali ke grafis standar setelah boot: environment map dinamis dibangun lagi.
    if (!lite && this.bootLoaderDismissed) {
      this.rebuildEnvironmentMap();
    }
    this.world.setGraphicsLite(lite);
    if (showToast) {
      this.toast(
        lite
          ? 'Grafis: Ringan aktif (hemat baterai & lebih mulus di HP/Android, resolusi tetap tajam 1,0×).'
          : 'Grafis: Standar aktif (bayangan & lalu lintas penuh).'
      );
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
      syncAndSave: () => this.syncAndSave(),
      cameraMode: () => this.controls.cameraMode,
      toggleCameraMode: () => {
        this.controls.toggleCameraMode();
      },
      graphicsLite: () => this.graphicsLite,
      applyGraphicsPreset: (lite, showToast) => this.applyGraphicsPreset(lite, showToast),
      replaceState: (next) => {
        this.world.cancelConstructionAnimation();
        this.world.setPlayerSitting(false);
        this.world.setTalkingTenantRoom(null);
        this.laundryPanelOpen = false;
        this.carriedPlantKind = null;
        this.controls.teleportTo(0, 0, 2.2, Math.PI);
        this.state = next;
        this.hasExistingSave = true;
      },
      applyPlayerAndKosNameToWorld: () => {
        this.world.setPlayerAppearance(this.state.player);
        this.world.setKosName(this.state.kosName || 'Kos Berkah');
      },
      ensureRoomsAligned: () => this.ensureRoomsAligned(),
      renameKos: (name) => {
        this.state.kosName = name;
        this.world.setKosName(name);
        const h1 = document.querySelector('#start-overlay h1');
        if (h1) h1.textContent = name;
        this.save();
      },
      editPlayerCharacter: () => {
        this.controls.setEnabled(false);
        this.creator.open(
          this.state.player,
          true,
          (appearance, kosName) => {
            this.state.player = appearance;
            this.state.kosName = kosName;
            this.world.setPlayerAppearance(appearance);
            this.world.setKosName(kosName);
            const h1 = document.querySelector('#start-overlay h1');
            if (h1) h1.textContent = kosName;
            this.save();
            this.controls.setEnabled(true);
            this.toast(`Karakter ${appearance.name} & nama "${kosName}" berhasil disimpan!`);
          },
          this.state.kosName,
          () => {
            this.controls.setEnabled(true);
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
      return computeEffectiveRoomRent(base, tierMult, markupPct, r.customRentDelta, block);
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
    if (laundry.customers.length >= 3) return;
    const usedNames = new Set(laundry.customers.map((c) => c.name));
    const pool = LAUNDRY_CUSTOMER_POOL.filter((p) => !usedNames.has(p.name));
    const pick = pool.length > 0
      ? pool[Math.floor(Math.random() * pool.length)]
      : LAUNDRY_CUSTOMER_POOL[Math.floor(Math.random() * LAUNDRY_CUSTOMER_POOL.length)];
    const clothesCount = 1 + Math.floor(Math.random() * 4); // 1..4 pakaian (Rp 5.000 - Rp 20.000)
    const pricePerItem = laundryPricePerItem(Boolean(this.state.upgrades.laundry_mewah));
    const baseTotal = clothesCount * pricePerItem;
    const paymentMethod: 'cash' | 'qris' = Math.random() < 0.42 ? 'qris' : 'cash';
    let cashGiven = baseTotal;
    if (paymentMethod === 'cash') {
      const bills = [10_000, 15_000, 20_000, 25_000, 30_000, 50_000, 100_000].filter((b) => b >= baseTotal + 2_000);
      const larger = bills.filter((b) => b > baseTotal + 2_000);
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

  private ensureWarung() {
    if (!this.state.warung) {
      this.state.warung = {
        customers: [],
        todayServed: 0,
        todayRevenue: 0,
        totalRevenue: 0,
      };
    }
    return this.state.warung;
  }

  private isWarungOwned(): boolean {
    return Boolean(this.state.warungTendaOwned || this.state.sideBusiness === 'warung');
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
      openBuDewiStoryEpisode: (ep) => this.openBuDewiStoryEpisode(ep),
      playPlayerGesture: (gesture, duration) => this.world.playPlayerGesture(gesture, duration),
      spawnPlayerFeedback: (kind) => this.world.spawnPlayerFeedback(kind),
    };
  }

  private tickWarung(_dt: number) {
    // Warung Tenda is now operated by NPC Bu Dewi across the street.
  }

  private spawnWarungCustomer() {
    const w = this.ensureWarung();
    if (w.customers.length >= 3) return;
    const menu = [
      { itemName: 'Pecel Ayam + Nasi + Es Teh Manis', price: 22_000 },
      { itemName: 'Pecel Lele + Nasi + Es Teh Manis', price: 18_000 },
      { itemName: 'Sate Usus + Nasi + Es Teh Manis', price: 16_000 },
      { itemName: 'Sate Kulit Ayam + Nasi + Es Teh Manis', price: 17_000 },
      { itemName: 'Pecel Ayam + Nasi + Kopi', price: 23_000 },
      { itemName: 'Pecel Lele + Nasi + Susu', price: 20_000 },
      { itemName: 'Sate Kulit Ayam + Nasi + Kopi', price: 18_000 },
      { itemName: 'Sate Usus + Nasi + Susu', price: 18_000 },
    ];
    const names = ['Budi', 'Siti', 'Rian', 'Dewi', 'Fajar', 'Lestari', 'Agus', 'Nadia', 'Hendra', 'Putri'];
    const pickMenu = menu[Math.floor(Math.random() * menu.length)];
    const name = names[Math.floor(Math.random() * names.length)];
    const isFemale = /siti|dewi|lestari|nadia|putri/i.test(name);
    const shirts = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xec4899, 0x0ea5e9];
    const pants = [0x1e293b, 0x334155, 0x3f3f46, 0x451a03];
    const paymentMethod: 'cash' | 'qris' = Math.random() < 0.3 ? 'qris' : 'cash';
    let cashGiven = pickMenu.price;
    if (paymentMethod === 'cash') {
      const bills = [20_000, 25_000, 30_000, 40_000, 50_000, 100_000].filter((b) => b >= pickMenu.price + 3_000);
      const bigger = bills.filter((b) => b > pickMenu.price + 3_000);
      const pool = bigger.length > 0 && Math.random() < 0.85 ? bigger : bills;
      cashGiven = pool[Math.floor(Math.random() * Math.min(3, pool.length))] ?? 50_000;
    }
    w.customers.push({
      id: `wc_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      name,
      itemName: pickMenu.itemName,
      price: pickMenu.price,
      paymentMethod,
      cashGiven,
      shirtColor: shirts[Math.floor(Math.random() * shirts.length)],
      pantsColor: pants[Math.floor(Math.random() * pants.length)],
      skinColor: 0xe6b89c,
      hairColor: 0x1c1917,
      isFemale,
      hasHijab: isFemale && Math.random() < 0.4,
    });
    this.world.syncState(this.state);
  }

  private handleWarungCustomerInteract(slotIdx: number) {
    handleWarungCustomerInteraction(
      {
        state: this.state,
        modalOpen: this.modalOpen,
        ensureRisk: () => this.ensureRisk(),
        ensureWarung: () => this.ensureWarung(),
        openModal: (title, bodyHtml) => this.openModal(title, bodyHtml),
        openWarungCashierModal: (idx, cust, cookTip) => this.openWarungCashierModal(idx, cust, cookTip),
        toast: (msg, tone) => this.toast(msg, tone),
      },
      slotIdx
    );
  }

  private openWarungCashierModal(slotIdx: number, cust: import('./types').WarungCustomer, cookTip = 0) {
    openWarungCashierModal(this.warungCashierHost(), slotIdx, cust, cookTip);
  }

  /** Bagian kelas yang dipakai kasir Warung Tenda (bayar tunai / QRIS). */
  private warungCashierHost(): WarungCashierModalHost {
    return {
      currentState: () => this.state,
      ensureRisk: () => this.ensureRisk(),
      ensureWarung: () => this.ensureWarung(),
      elModalBody: this.elModalBody,
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      toast: (msg, variant) => this.toast(msg, variant),
      syncAndSave: () => this.syncAndSave(),
      logBankTx: (title, amount, category) => this.logBankTx(title, amount, category),
      clampRating: (delta, source) => this.clampRating(delta, source),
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

  /** Bagian kelas yang dipakai modal usaha sampingan (Warung Tenda & Laundry). */
  private sideBusinessHost(): SideBusinessModalHost {
    return {
      currentState: () => this.state,
      openModal: (title, html) => this.openModal(title, html),
      closeModal: () => this.closeModal(),
      toast: (msg, variant) => this.toast(msg, variant),
      clampRating: (delta) => this.clampRating(delta),
      syncAndSave: () => this.syncAndSave(),
      isWarungOwned: () => this.isWarungOwned(),
      openWarung: () => {
        this.state.warungTendaOwned = true;
        this.ensureWarung();
        this.warungSpawnTimer = 1.5;
        if (this.state.timeOfDay >= 10 && this.state.timeOfDay < 23 && this.state.warung!.customers.length === 0) {
          this.spawnWarungCustomer();
        }
      },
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

  private startSleepSequence(force = false) {
    if (this.modalOpen || this.isSleepingWalk || this.pakRtIntroLocked) return;
    const canSleepNow =
      force ||
      this.state.timeOfDay >= 21 ||
      this.state.timeOfDay < 5 ||
      (this.state.energy ?? 100) <= 0 ||
      Boolean(this.state.testMode);
    if (!canSleepNow) {
      this.toast('Belum malam — tidur baru bisa mulai jam 21.00 (atau saat Energi 0%).', 'warn');
      return;
    }
    this.isSleepingWalk = true;
    this.toast(`${this.state.player.name} berjalan pulang beristirahat...`);
    this.controls.startDepartureWalk(() => {
      const fadeEl = this.elSleepFade;
      const labelEl = this.elSleepFadeLabel;
      const finishWake = () => {
        this.isSleepingWalk = false;
        this.controls.resetToYard();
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
        if (labelEl) labelEl.textContent = '🌙 Beristirahat...';
        fadeEl.classList.add('visible');
        window.setTimeout(finishWake, 340);
      } else {
        finishWake();
      }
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

  private triggerExpansionConstruction(
    kind: ConstructionKind,
    label: string,
    durationSec: number = CONSTRUCTION_DURATION_SEC,
  ) {
    const focus = this.world.playConstructionAnimation(kind);
    this.controls.startCinematicOrbit(
      focus.targetX,
      focus.targetY,
      focus.targetZ,
      focus.radius,
      focus.height,
      durationSec,
    );
    sfx.playRepair();

    // Floating construction progress banner on HUD with optional Skip button
    document.getElementById('hud-build-progress')?.remove();
    const banner = document.createElement('div');
    banner.id = 'hud-build-progress';
    banner.className = 'hud-build-progress';
    const actionVerb =
      kind === 'cat_bangunan'
        ? 'Mengecat'
        : kind === 'fasad_mewah'
          ? 'Merenovasi'
          : kind === 'tema_kos'
            ? 'Mengganti'
            : kind === 'rak_sepatu' || kind === 'dispenser_bersama' || kind === 'fasilitas'
              ? 'Memasang'
              : 'Membangun';
    banner.innerHTML = `
      <div class="hud-build-head">
        <div class="hud-build-title">🏗️ ${actionVerb} ${escapeHtml(label)}...</div>
        <button type="button" class="hud-build-skip" id="btn-skip-construction">Lewati</button>
      </div>
      <div class="hud-build-track"><div class="hud-build-fill" id="hud-build-fill"></div></div>
    `;
    document.body.appendChild(banner);

    let finished = false;
    const startAt = performance.now();
    const durationMs = durationSec * 1000;
    const hammerDelays = [400, 1250, 2150, 3050, 3950, 4650].filter((ms) => ms < durationMs - 300);
    const timers: number[] = [];
    for (const ms of hammerDelays) {
      timers.push(window.setTimeout(() => {
        if (!finished) sfx.playPlace();
      }, ms));
    }

    const finishConstruction = (skipped: boolean) => {
      if (finished) return;
      finished = true;
      for (const tid of timers) window.clearTimeout(tid);
      banner.remove();
      if (skipped) {
        this.world.cancelConstructionAnimation();
        this.controls.stopCinematicOrbit();
      }
      sfx.playBell();
      if (kind === 'lahan_baru') {
        this.toast(
          `🎉 ${label} selesai dibangun! Fitur baru terbuka: warga yang lewat di jalan kadang menawarkan Promo Furnitur Keliling (-30%)!`,
        );
      } else if (kind === 'lift') {
        this.toast(`🎉 ${label} siap dipakai! Penghuni & Juragan kini bisa naik-turun lewat Lift Kaca!`);
      } else if (kind === 'laundry' || kind === 'laundry_mewah') {
        this.toast(`🎉 ${label} selesai dibangun & siap melayani pelanggan!`);
      } else if (kind === 'fasad_mewah') {
        this.toast(`✨ ${label} selesai! Tiang marmer, lampu LED, & fasad mewah aktif!`);
      } else if (kind === 'tema_kos') {
        this.toast(`🎨 ${label} berhasil diterapkan ke seluruh bangunan kos!`);
      } else if (kind === 'cat_bangunan') {
        this.toast(`🎨 ${label} selesai! Tampilan bangunan kos makin segar!`);
      } else if (kind === 'taman_mewah' || kind === 'kolam_mewah' || kind === 'yard_decor') {
        this.toast(`🌿 ${label} selesai dibangun di halaman kos! Makin asri & nyaman!`);
      } else if (kind === 'rak_sepatu' || kind === 'dispenser_bersama' || kind === 'fasilitas') {
        this.toast(`🔧 ${label} selesai dipasang & langsung aktif untuk seluruh penghuni!`);
      } else {
        this.toast(`🎉 ${label} resmi selesai dibangun! Kamar baru siap disewakan, Juragan!`);
      }
    };

    document.getElementById('btn-skip-construction')?.addEventListener('click', () => {
      sfx.playClick();
      finishConstruction(true);
    });

    const tickBar = () => {
      if (finished) return;
      const pct = Math.min(100, Math.round(((performance.now() - startAt) / durationMs) * 100));
      const fill = document.getElementById('hud-build-fill');
      if (fill) fill.style.width = `${pct}%`;
      if (pct < 100) {
        window.requestAnimationFrame(tickBar);
      } else {
        finishConstruction(false);
      }
    };
    window.requestAnimationFrame(tickBar);
  }

  /** Animasi pasang Router WiFi: sorot router di dinding teras + gelombang sinyal (bukan animasi bangun gedung). */
  private triggerRouterInstall(label: string) {
    const focus = this.world.playRouterInstallFx();
    this.controls.startCinematicOrbit(
      focus.targetX,
      focus.targetY,
      focus.targetZ,
      focus.radius,
      focus.height,
      1.6,
    );
    sfx.playRepair();

    document.getElementById('hud-build-progress')?.remove();
    const banner = document.createElement('div');
    banner.id = 'hud-build-progress';
    banner.className = 'hud-build-progress';
    banner.innerHTML = `
      <div class="hud-build-head">
        <div class="hud-build-title">📡 Memasang ${escapeHtml(label)}...</div>
        <button type="button" class="hud-build-skip" id="btn-skip-construction">Lewati</button>
      </div>
      <div class="hud-build-track"><div class="hud-build-fill" id="hud-build-fill"></div></div>
    `;
    document.body.appendChild(banner);

    let finished = false;
    const startAt = performance.now();
    const durationMs = 1600;
    const finish = (skipped: boolean) => {
      if (finished) return;
      finished = true;
      banner.remove();
      if (skipped) {
        this.world.cancelRouterInstallFx();
        this.controls.stopCinematicOrbit();
      }
      sfx.playBell();
      this.toast(`📡 ${label} terpasang! WiFi kos makin kencang & jarang gangguan.`);
    };
    document.getElementById('btn-skip-construction')?.addEventListener('click', () => {
      sfx.playClick();
      finish(true);
    });
    const tickBar = () => {
      if (finished) return;
      const pct = Math.min(100, Math.round(((performance.now() - startAt) / durationMs) * 100));
      const fill = document.getElementById('hud-build-fill');
      if (fill) fill.style.width = `${pct}%`;
      if (pct < 100) window.requestAnimationFrame(tickBar);
      else finish(false);
    };
    window.requestAnimationFrame(tickBar);
  }

  /** State yang sedang aktif (dipakai modal backup save). */
  currentState(): GameState {
    return this.state;
  }

  /** Pasang save hasil import: state, tampilan pemain, nama kos, lalu autosave. */
  applyLoadedSave(state: GameState) {
    this.state = state;
    this.hasExistingSave = true;
    this.world.setPlayerAppearance(this.state.player);
    this.world.setKosName(this.state.kosName || 'Kos Berkah');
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
    const lvl = getCurrentPlayerLevel(this.state);
    const existing = readCheckpoint(localStorage);
    if (!existing || existing.level < lvl) {
      // Simpan ringkas di kunci sendiri (bukan di dalam GameState) agar save utama tidak dobel.
      const { chapterCheckpointJson: _ignoredJson, chapterCheckpointLevel: _ignoredLevel, ...rest } = this.state;
      writeCheckpoint(localStorage, lvl, JSON.stringify(rest));
    }
  }

  private maybeShowBab6Ending() {
    const sp = ensureStoryProgress(this.state);
    if (sp.endingSeen) return;
    const rival = getRivalStats(this.state);
    const hasBlokB = Boolean(this.state.upgrades.lahan_baru);
    if ((sp.kosMelatiBought || (rival.defeated && hasBlokB && getCurrentPlayerLevel(this.state) >= 6))) {
      sp.endingSeen = true;
      const ending = getEndingSummary(this.state);
      this.openModal(
        ending.title,
        `
          <div class="dialog-bubble" style="background:linear-gradient(135deg,#fef3c7,#fffbeb);border:2px solid #f59e0b;">
            <div style="font-weight:800;color:#b45309;font-size:13px;margin-bottom:4px;">🏆 ${ending.subtitle}</div>
            <p style="margin:0;line-height:1.6;">${ending.body}</p>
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
      this.syncAndSave();
    }
  }

  private openBankruptcyModal(reasonTitle: string) {
    if (this.state.testMode) return;
    const risk = this.ensureRisk();
    const checkpoint = readCheckpoint(localStorage);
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

    this.openModal('💸 JURAGAN BANGKRUT — Kos Disita!', renderBankruptcyModalHtml(ctx));
    document.getElementById('btn-bankrupt-retry')?.addEventListener('click', () => {
      const saved = readCheckpoint(localStorage);
      if (saved) {
        try {
          const restored = JSON.parse(saved.state) as GameState;
          this.state = {
            ...restored,
            risk: { ...createDefaultRiskState(), ...(restored.risk ?? {}), criticalDebtStartDay: null, emergencyRescueStartDay: null },
            money: Math.max(250_000, restored.money),
            rating: Math.max(2.0, restored.rating),
          };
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
      ensureStoryProgress(fresh).prologueSeen = true;
      ensureStoryProgress(fresh).mbahDarmiRecipeUnlocked = true;
      this.state = fresh;
      clearCheckpoint(localStorage);
      this.toast('Mulai baru dengan bonus 1 Resep Warung Rahasia sudah terbuka!');
      this.closeModal();
      this.syncAndSave();
    });
  }

  private maybeTriggerDilemmaOrWeeklyOrIncident() {
    maybeTriggerDilemmaOrWeeklyOrIncidentDialog(this.getDailyEventsHost());
  }

  private advanceToNextDay() {
    advanceToNextDay(this.advanceDayHost());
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
      this.openModal(
        '⚡ Energi Habis (0%)!',
        `
          <div class="dialog-bubble">
            <strong>Kamu kecapekan banget!</strong>
            <p style="margin:6px 0 0;font-size:13.5px;">Untuk lanjut aktivitas hari ini, kamu bisa beli kopi panas (bayar ${formatRupiah(coffeePrice)}) atau langsung tidur untuk pulih 100% keesokan harinya.</p>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
            <button class="btn-success" id="btn-energy-coffee" ${canBuy ? '' : 'disabled'}>
              ☕ Beli Kopi Panas (+45% Energi · ${coffeePrice === 0 ? 'GRATIS · Mode Tes' : `Bayar ${formatRupiah(coffeePrice)}`})
            </button>
            <button class="btn-primary" id="btn-energy-sleep">🛏️ Harus Tidur Sekarang (Pulih 100% → Ganti Hari)</button>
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
      document.getElementById('btn-energy-sleep')?.addEventListener('click', () => {
        sfx.playClick();
        this.closeModal();
        this.startSleepSequence();
      });
    } else if (this.state.energy <= 15) {
      this.toast('Energimu mulai tipis! Klik ☕ di kiri atas untuk beli kopi (Rp 15.000) atau tidur.', 'warn');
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
    const byId = new Map(this.state.rooms.map((r) => [r.id, r]));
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
    // Auto-take down "TERIMA KOS" banner whenever every unlocked room is occupied; Juragan puts it back up once a room frees up!
    if (this.state.bannerInstalled && this.state.rooms.length > 0 && !this.state.rooms.some((r) => !r.tenant)) {
      this.state.bannerInstalled = false;
      this.toast('Semua kamar sudah penuh! Spanduk "TERIMA KOS" dilepas dulu — pasang lagi nanti kalau ada kamar kosong.');
    }
    // Rayakan semua tugas harian tuntas sekali per hari (flag ikut tersimpan di dailyChores).
    this.checkDailyTasksCelebration();
    const newEnding = recordEndingIfNeeded(this.state);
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
    this.updateHUD();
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

  private checkExpansionReminders() {
    if (!this.started || this.modalOpen || this.dialogue.visible || this.phone.visible || this.pakRtIntroLocked) {
      return;
    }
    const sp = ensureStoryProgress(this.state);
    if (!sp.prologueSeen) return;
    if (this.checkDay1IntroBeats(sp)) return;
    const reminder = getNextExpansionReminder(this.state);
    if (!reminder) return;

    if (!this.state.seenExpansionReminders) this.state.seenExpansionReminders = [];
    this.state.seenExpansionReminders.push(reminder.id);
    this.save();
    sfx.playCash();

    const kosName = this.state.kosName || 'KosKita';
    const playerName = this.state.player.name || 'Juragan';
    const choices: DialogueChoice[] = [
      {
        label: reminder.actionLabel,
        sublabel: reminder.actionSublabel,
        tone: 'success',
        onSelect: () => {
          this.closeDialogueAndResume();
          if (reminder.actionTarget === 'renovasi') {
            this.phone.renovasiFilter = 'ekspansi';
            this.openPhone('renovasi');
          } else if (reminder.actionTarget === 'adjacent_lot') {
            this.controls.teleportTo(15.2, 0, 6.7, Math.PI);
            this.toast('Kamu sudah di depan Papan Tanah Dijual Blok B — klik papan untuk beli!', 'ok');
          } else if (reminder.actionTarget === 'side_business') {
            this.openSideBusinessModal();
          }
        },
      },
      {
        label: reminder.dismissLabel,
        tone: 'default',
        onSelect: () => {
          this.closeDialogueAndResume();
          queueMicrotask(() => this.checkExpansionReminders());
        },
      },
    ];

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
      speakerRole: reminder.role,
      portrait: pakRtPortrait,
      text: reminder.text(kosName, playerName),
      choices,
      onClose: () => {
        queueMicrotask(() => this.checkExpansionReminders());
      },
    });
  }

  private checkStoryMilestones() {
    if (this.modalOpen || this.dialogue.visible || this.phone.visible) return;
    const sp = ensureStoryProgress(this.state);
    if (!sp.prologueSeen) return;
    if (!sp.seenMilestones) sp.seenMilestones = [];
    const next = STORY_MILESTONES.find(
      (m) => !sp.seenMilestones!.includes(m.id) && m.isTriggered(this.state)
    );
    if (!next) return;

    sp.seenMilestones.push(next.id);
    if (next.rewardMoney) {
      this.state.money += next.rewardMoney;
      this.state.totalEarned += next.rewardMoney;
      this.logBankTx(`Cerita: ${next.title}`, next.rewardMoney, 'lainnya');
    }
    if (next.rewardRating) {
      this.state.rating = Math.min(5.0, +(this.state.rating + next.rewardRating).toFixed(2));
    }
    this.save();
    this.updateHUD();
    sfx.playCash();

    const rewardBits: string[] = [];
    if (next.rewardMoney) rewardBits.push(`+${formatRupiah(next.rewardMoney)}`);
    if (next.rewardRating) rewardBits.push(`+${next.rewardRating.toFixed(2)}★`);

    this.openModal(
      next.title,
      `
        <div class="dialog-bubble" style="background:#fffbeb;border-color:#fde68a;">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
            <span style="font-size:28px;line-height:1;">${next.avatarEmoji}</span>
            <div>
              <div style="font-weight:800;font-size:15px;color:#1e293b;">${next.speaker}</div>
              <div style="font-size:12px;color:#64748b;">${next.speakerRole}</div>
            </div>
          </div>
          <p style="margin:0;line-height:1.55;font-size:14px;color:#334155;">${next.body(this.state.kosName || 'Kos Sejahtera')}</p>
        </div>
        ${rewardBits.length > 0 ? `<div class="ds-bill-note" style="background:#dcfce7;border-color:#86efac;color:#166534;">🎁 Hadiah Momen Cerita: <b>${rewardBits.join(' · ')}</b></div>` : ''}
        <button class="btn-primary" id="btn-milestone-ok">Lanjutkan Perjalanan!</button>
      `
    );
    document.getElementById('btn-milestone-ok')?.addEventListener('click', () => {
      sfx.playClick();
      this.closeModal();
    });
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
          sleepBtn: this.elSleepBtn,
          alerts: this.elHudAlerts,
        },
        cache: this.hudCache,
        openPhone: (tab) => this.openPhone(tab),
        toast: (msg, variant) => this.toast(msg, variant),
      };
    }
    return this.hudHost;
  }
  private startIntroCutscene() {
    // Show vintage polaroid + inheritance letter + starter trait picker before Juragan walks in.
    this.pakRtIntroLocked = true;
    document.body.classList.add('cutscene-locked');
    this.controls.setEnabled(false);
    this.controls.playerPos.set(0.0, 0.02, 7.05);
    this.controls.charFacingYaw = Math.PI;
    let selectedTrait: StarterTraitId = this.state.starterTrait ?? 'ramah';
    let walkStarted = false;

    const beginWalk = () => {
      if (walkStarted) return;
      walkStarted = true;
      sfx.playClick();
      this.state.starterTrait = selectedTrait;
      if (selectedTrait === 'ramah') {
        this.clampRating(0.15, 'story');
      } else if (selectedTrait === 'hemat') {
        this.state.money += 50_000;
        this.logBankTx('Tabungan Awal (Bakat Hemat)', 50_000, 'lainnya');
      }
      this.save();
      this.closeModal();
      this.controls.setEnabled(false);
      this.playIntroMorningFade();
      this.world.setPlayerWalking(true);
      this.introWalkActive = true;
      this.introCinActive = true;
      this.introCamElapsed = 0;
      const traitLabel =
        selectedTrait === 'ramah'
          ? 'Bakat Ramah (+0,15 Rating)'
          : selectedTrait === 'cekatan'
            ? 'Bakat Cekatan (Hemat 20% Energi)'
            : 'Bakat Hemat (+Rp 50rb Modal)';
      this.toast(`Hari 1 dimulai · ${traitLabel}`);

      let pakRtArrived = false;
      let cinDone = false;
      let prologueOpened = false;
      const removeSkipBtn = () => document.getElementById('btn-skip-intro-cin')?.remove();
      const openPrologueOnce = () => {
        if (prologueOpened) return;
        prologueOpened = true;
        this.introCinActive = false;
        this.introCinDoneCb = null;
        removeSkipBtn();
        this.showStoryPrologue();
      };

      this.introCinDoneCb = () => {
        cinDone = true;
        this.introCinActive = false;
        this.introCinDoneCb = null;
        removeSkipBtn();
        if (pakRtArrived) openPrologueOnce();
      };

      removeSkipBtn();
      const skipBtn = document.createElement('button');
      skipBtn.id = 'btn-skip-intro-cin';
      skipBtn.type = 'button';
      skipBtn.textContent = 'Lewati ⏭';
      skipBtn.style.cssText =
        'position:fixed;right:16px;bottom:16px;z-index:430;padding:8px 14px;border-radius:999px;' +
        'border:1px solid rgba(255,255,255,0.35);background:rgba(28,25,23,0.72);color:#fefce8;' +
        'font-size:12.5px;font-weight:800;cursor:pointer;backdrop-filter:blur(4px);';
      skipBtn.addEventListener(
        'click',
        () => {
          sfx.playClick();
          this.introWalkActive = false;
          this.world.setPlayerWalking(false);
          this.controls.playerPos.z = 3.72;
          pakRtArrived = true;
          cinDone = true;
          openPrologueOnce();
        },
        { once: true }
      );
      document.body.appendChild(skipBtn);

      this.world.startPakRtIntro(() => {
        this.introWalkActive = false;
        this.world.setPlayerWalking(false);
        pakRtArrived = true;
        if (cinDone) openPrologueOnce();
      });
    };

    const renderLetter = () => {
      this.openModal(
        'Surat Wasiat Orang Tua',
        renderIntroLetterModalHtml(this.state.player.name, selectedTrait)
      );
      document.querySelectorAll<HTMLButtonElement>('#intro-trait-list .intro-trait-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const picked = btn.dataset.trait as StarterTraitId | undefined;
          if (!picked || picked === selectedTrait) return;
          sfx.playClick();
          selectedTrait = picked;
          renderLetter();
        });
      });
      document.getElementById('btn-start-intro-walk')?.addEventListener('click', beginWalk, { once: true });
      document.getElementById('modal-close')?.addEventListener('click', beginWalk, { once: true });
    };

    renderLetter();
  }

  private playIntroMorningFade() {
    document.getElementById('intro-morning-fade')?.remove();
    const curtain = document.createElement('div');
    curtain.id = 'intro-morning-fade';
    curtain.style.cssText =
      'position:fixed;inset:0;z-index:410;pointer-events:none;' +
      'background:radial-gradient(circle at 50% 35%,rgba(254,243,199,0.35),rgba(28,25,23,0.92));' +
      'opacity:1;transition:opacity 0.9s ease-out;';
    document.body.appendChild(curtain);
    sfx.playBell();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        curtain.style.opacity = '0';
      });
    });
    window.setTimeout(() => curtain.remove(), 950);
  }

  private showStoryPrologue() {
    const sp = ensureStoryProgress(this.state);
    sp.prologueSeen = true;
    this.save();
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
      text: `"Wah, akhirnya datang juga! Selamat datang di RT 04, ${this.state.player.name}! Saya Pak RT Hendra. Almarhum orang tuamu dulu titip pesan agar kosan 3 kamar ini diteruskan. Memang kondisinya agak terbengkalai — tembok kelupas, atap tambalan, & halaman berantakan — tapi pelan-pelan dibersihkan, dicat luar, lalu renovasi Fasad Mewah pasti ramai lagi! Sebelum mulai, kamu mau kasih nama apa buat kosan ini?"`,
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

  private openKosNameIntroModal(pakRtPortrait: QuaterniusCharOptions) {
    this.openModal(
      'Beri Nama Kosanmu',
      `
      <div style="text-align:left;padding:4px 0;">
        <p style="font-size:13.5px;color:#44403c;line-height:1.5;margin-bottom:12px;">
          Pak RT Hendra menunggu papan nama kosanmu dipasang di gerbang depan. Mau dinamai apa kosan ini?
        </p>
        <input id="intro-kos-name-input" type="text" maxlength="20"
          value="${(this.state.kosName || 'Kos Berkah').replace(/"/g, '&quot;')}"
          placeholder="Contoh: Kos Melati / Kos Sultan"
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
    document.getElementById('btn-confirm-intro-kos')?.addEventListener('click', confirm);
    inp?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') confirm();
    });
  }

  private showPakRtNameReaction(chosenName: string, pakRtPortrait: QuaterniusCharOptions) {
    this.openRpgDialogue({
      speakerName: 'Pak RT Hendra',
      speakerRole: 'Ketua RT 04',
      portrait: pakRtPortrait,
      text: `"Wah, '${chosenName}'! Nama yang cakep banget, adem didengar, dan insyaAllah bawa hoki, ${this.state.player.name}! Papan namanya sudah langsung terpasang gagah di gerbang tuh. Saya pamit keliling warga dulu ya — semoga kamar-kamarnya cepat penuh dan jadi kos kebanggaan RT 04!"`,
      choices: [
        {
          label: 'Terima kasih banyak Pak RT! Hati-hati di jalan!',
          sublabel: 'Pak RT berpamitan keluar gerbang',
          tone: 'primary',
          onSelect: () => {
            sfx.playClick();
            this.closeModal();
            this.controls.setEnabled(false);
            this.world.playPlayerGesture('wave', 1.2);
            this.toast('Pak RT Hendra berpamitan & berjalan keluar gerbang...');
            this.world.sendPakRtAway(() => {
              this.showIntroClosingMonologue();
            });
          },
        },
      ],
    });
  }

  private getKosAttractivenessDelayFactor(): number {
    // Higher rating, clean yard, & upgrades make customers arrive noticeably faster (1.0x down to 0.42x delay)!
    const ratingNorm = Math.max(0, Math.min(1, (this.state.rating - 2.5) / 2.5));
    let factor = 1.0 - ratingNorm * 0.36;
    if (this.state.upgrades.fasad_mewah) factor -= 0.08;
    if (this.state.upgrades.taman_mewah) factor -= 0.06;
    if (this.state.upgrades.wifi_pro) factor -= 0.05;
    if (this.state.hasPetCat) factor -= 0.04;
    const dirtyTrash = this.state.trashSpots.filter((s) => s.active).length;
    if (dirtyTrash === 0) factor -= 0.05;
    else factor += Math.min(0.2, dirtyTrash * 0.05);
    return Math.max(0.42, Math.min(1.25, factor));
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
    if (this.state.day === 1 && this.state.tenantsServed === 0 && this.state.rooms.some((r) => r.lampBroken)) {
      return;
    }
    // Daytime arrival window 08:00 - 20:00, only when at least 1 empty room has a bed ready
    if (this.state.timeOfDay < 8 || this.state.timeOfDay >= 20) return;
    const hasReadyRoom = this.state.rooms.some((r) => !r.tenant && roomHasBed(r));
    if (!hasReadyRoom) return;

    this.prospectiveSpawnTimer -= dt * (this.state.promoDiscountActive ? 2.0 : 1.0);
    if (this.prospectiveSpawnTimer <= 0) {
      const hasACRoom = this.state.rooms.some((r) => !r.tenant && Boolean(r.furniture.ac));
      this.state.prospectiveTenant = generateProspectiveTenant(
        hasACRoom,
        this.getAvailableRoomRents(),
        this.getExistingTenantNames()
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
      text: `"Resmi juga jadi Juragan ${this.state.kosName || 'Kos Berkah'}! Memang sekarang masih terbengkalai — tembok kelupas, halaman berantakan, dan lampu Kamar 103 masih putus. Yuk kita sapu halaman dan perbaiki lampu kamar dulu, baru kita sambut anak kos pertama dan renovasi pelan-pelan!"`,
      choices: [
        {
          label: 'Ayo Mulai Kelola Kosan!',
          sublabel: 'Mulai Bab 1: Warisan Kos Terbengkalai',
          tone: 'success',
          onSelect: () => {
            sfx.playBell();
            this.pakRtIntroLocked = false;
            document.body.classList.remove('cutscene-locked');
            this.closeModal();
            this.controls.setEnabled(true);
            this.world.playPlayerGesture('celebrate', 1.0);
            this.showChapterBanner('BAB 1', 'WARISAN KOS TERBENGKALAI');
            this.pushWaSimple(
              -1,
              `Halo Juragan! Selamat menempati ${this.state.kosName || 'Kos Berkah'}. Biar cepat ramai, mulai dari: 1) Sapu sampah halaman, 2) Perbaiki lampu Kamar 103, 3) Sambut calon penghuni pertama di depan. Semangat ya!`,
              { name: 'Pak RT Hendra', role: 'Ketua RT 04 · Panduan Hari 1' }
            );
            this.save();
            this.toast(`Bab 1 dimulai! Sapu halaman & ganti bohlam Kamar 103 dulu ya!`);
            this.startHudOnboardingTour();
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
        highlighted.classList.remove('hud-tour-highlight');
        highlighted = null;
      }
    };

    const backdrop = document.createElement('div');
    backdrop.id = 'hud-tour-backdrop';
    document.body.appendChild(backdrop);
    this.controls.setEnabled(false);

    const finish = () => {
      clearHighlight();
      backdrop.remove();
      this.controls.setEnabled(true);
      try {
        localStorage.setItem('juragan_kos_hud_tour_v2', '1');
      } catch {
        // ignore
      }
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
        target.classList.add('hud-tour-highlight');
      }
      const isLast = idx === steps.length - 1;
      backdrop.innerHTML = renderHudTourCard(s, idx, steps.length);
      document.getElementById('hud-tour-skip')?.addEventListener('click', () => {
        sfx.playClick();
        finish();
      });
      document.getElementById('hud-tour-next')?.addEventListener('click', () => {
        sfx.playClick();
        if (isLast) finish();
        else {
          idx++;
          renderStep();
        }
      });
    };

    renderStep();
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
    });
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
      adjustTenantSatisfaction: (tenant, delta) => this.adjustTenantSatisfaction(tenant, delta),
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
    } else if ([3, 5, 6, 8, 13].includes(chapterId) && !(sp.celebratedChapters || []).includes(chapterId)) {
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
    const key = `${def.id}_${t.name}`;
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
            if (!sp.completedSideStories.includes(key)) sp.completedSideStories.push(key);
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
            if (!sp.completedSideStories.includes(key)) sp.completedSideStories.push(key);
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
          return self.modalOpen || self.dialogue.visible || self.photoModeActive || self.pakRtIntroLocked;
        },
        get isIsometric() { return self.controls.cameraMode === 'isometric'; },
        camera: this.camera,
        get interactables() { return self.world.interactables; },
        get stageWidth() {
          return document.body.classList.contains('auto-landscape-rotated') ? window.innerHeight : window.innerWidth;
        },
        get stageHeight() {
          return document.body.classList.contains('auto-landscape-rotated') ? window.innerWidth : window.innerHeight;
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
        get modalOpen() { return self.modalOpen; },
        camera: this.camera,
        raycaster: this.raycaster,
        get cameraMode() { return self.controls.cameraMode; },
        get playerPos() { return self.controls.playerPos; },
        get interactables() { return self.world.interactables; },
        rayNdc: this._rayNdc,
        rayHits: this._rayHits,
        rayWorldPos: this._rayWorldPos,
        highlightPos: this._highlightPos,
        elPrompt: this.elPrompt,
        elPromptLabel: this.elPromptLabel,
        elTouchInteract: this.elTouchInteract,
        get currentTarget() { return self.currentTarget; },
        set currentTarget(v) { self.currentTarget = v; },
        setInteractHighlight: (pos) => this.world.setInteractHighlight(pos),
        isInteractableSkipped: (info, wp, d) => this.isInteractableSkipped(info, wp, d),
      };
      this._raycastHost = host;
    }
    updateRaycastTarget(host);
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

  private isInteractableSkipped(info: InteractableInfo, worldPos?: THREE.Vector3, dist?: number): boolean {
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
    return isInteractionSkipped(info, this.state, probe);
  }

  private readonly checkRoadCrossing = (x: number, z: number): boolean =>
    this.world.isVehicleNearRoadCrossing(x, z);

  private readonly handleRoadCrossingHonk = (): void => {
    const vehKind = this.world.getNearestRoadVehicleKind(this.controls.playerPos.x, this.controls.playerPos.z) ?? 'car';
    sfx.playHorn(vehKind);
    this.toast(
      vehKind === 'motor'
        ? 'TIIIT-TIIT!! Motor mengerem mendadak & klakson saat kamu nyebrang!'
        : 'TIIIN-TIIIN!! Mobil mengerem mendadak & klakson saat kamu nyebrang!',
      'danger'
    );
  };

  private viewportResizeObserver: ResizeObserver | null = null;
  private readonly uiAbort = new AbortController();
  private disposed = false;

  /** Tears down the game: stops the render loop, input listeners, world GPU resources, and the renderer. Safe to call once on page unload (non-persisted). */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.viewportResizeObserver?.disconnect();
    this.viewportResizeObserver = null;
    this.uiAbort.abort();
    this.phone.dispose();
    this.controls.dispose();
    this.world.dispose();
    this.dialogue.dispose();
    this.postProcess?.dispose();
    this.postProcess = null;
    this.envRT?.dispose();
    this.envRT = null;
    this.envGeo?.dispose();
    this.envGeo = null;
    this.envMat?.dispose();
    this.envMat = null;
    this.pmrem?.dispose();
    this.pmrem = null;
    this.renderer.dispose();
  }

  private animate = (now = performance.now()) => {
    if (this.disposed) return;
    requestAnimationFrame(this.animate);
    // Battery-saver: pause 3D rendering when tab/app is hidden; cap mobile to smooth ~36 FPS!
    if (document.hidden) {
      this.timer.update(now);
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
      // Vsync-aligned thermal-friendly frame pacing on 60Hz iOS & Android (avoids 36ms/50ms vsync beat stutter!):
      // - Title screen: ~12 FPS (75ms)
      // - Dialogue open: ~25 FPS (38ms)
      // - Standing idle >1.5s: locked 20 FPS (45ms, never drops to 15 FPS)
      // - Walking / camera drag: locked 30 FPS (30ms = every 2nd 60Hz vsync, silky smooth & cool!)
      const isStandingIdle = !this.controls.isInputActive() && now - this.lastPlayerInputAt > 1500;
      const minFrameMs = !this.started
        ? 75
        : this.dialogue.visible
          ? 38
          : isStandingIdle
            ? 45
            : 30;
      if (now - this.lastRenderTime < minFrameMs) return;
      this.lastRenderTime = now;
    }
    this.timer.update(now);
    const dt = Math.min(this.timer.getDelta(), 0.05);
    const photoModeNow = this.started && this.photoModeActive;
    if (!photoModeNow) this.elapsed += dt;

    if (this.started && !this.modalOpen && !photoModeNow) {
      const { prevHour, curHour } = this.tickGameClock(dt);
      this.tickLaundry(dt);
      this.tickWarung(dt);
      this.tickProspectiveArrival(dt);
      this.tickSpontaneousComplaint(dt);

      this.tickNightGuestEvents(prevHour, curHour);
      this.tickHourChangeEvents(prevHour, curHour);
      this.tickOjolTimeout();

      if (curHour !== prevHour || Math.floor(this.elapsed * 2) !== Math.floor((this.elapsed - dt) * 2)) {
        this.updateHUD();
      }
    } else if (this.started && this.modalOpen && this.laundryPanelOpen) {
      // Keep washing machine timers ticking live while viewing the Laundry Kasir panel!
      this.tickLaundry(dt);
      this.tickWarung(dt);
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
      this.controls.update(
        dt,
        this.elapsed,
        this.world.fillAllColliders(this.combinedColliders),
        this.state,
        this.checkRoadCrossing,
        this.handleRoadCrossingHonk
      );
    } else {
      isSprintingNow = this.updatePlayerAudioAndEnergy(dt, prevPx, prevPz);
    }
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
    this.world.update(
      photoModeNow ? 0 : dt,
      this.elapsed,
      this.state,
      this.controls.playerPos,
      this.camera.position,
      this.controls.cameraMode === 'isometric'
    );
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
    this.updateRoomDoorLabel();
    let actorsMoving = true;
    if (this.renderer.shadowMap.enabled) {
      if (this.world.consumeShadowDirty()) {
        this.renderer.shadowMap.needsUpdate = true;
      } else {
        // Aktor bergerak → segarkan shadow map berkala supaya bayangan tidak tertinggal.
        const moved = this.world.hasMovingActors(this.controls.playerPos);
        actorsMoving = moved;
        // Pemain lari / bergerak cepat: refresh tiap frame supaya bayangan pemain
        // tidak pernah tertinggal (semua perangkat).
        const playerStep = Math.hypot(
          this.controls.playerPos.x - prevPx,
          this.controls.playerPos.z - prevPz
        );
        const rushing = this.started && (isSprintingNow || playerStep > 0.085);
        this.shadowActorRefreshTimer -= dt;
        if (moved && !photoModeNow && this.shadowActorRefreshTimer <= 0) {
          this.shadowActorRefreshTimer = rushing ? 0 : this.isMobileDevice ? 0.2 : 0.08;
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
    this.maybeRefreshEnvironmentMap(dt);
    this.renderScene();
    if (onTitleScreen) {
      this.titleBootFramesLeft -= 1;
      if (this.titleBootFramesLeft <= 0) {
        this.titleScreenFrozen = true;
      }
    }
    if (!this.shadersWarmed) {
      // Pre-compile every shader program in the built scene once, behind the boot
      // loader, so materials first revealed mid-gameplay cannot hitch on compile.
      this.shadersWarmed = true;
      this.renderer.compile(this.scene(), this.camera);
    }
    if (!this.bootLoaderDismissed) {
      this.bootLoaderDismissed = true;
      playIntroReveal();
    }
  };

  private tickGameClock(dt: number): { prevHour: number; curHour: number } {
      this.laundryPanelOpen = false;
      // Progress in-game clock (~1 hour per 28 real seconds at 1× — sengaja pelan biar santai)
      const prevHour = Math.floor(this.state.timeOfDay);
      this.state.timeOfDay += (dt / 28) * this.timeSpeed;
      if (this.state.timeOfDay >= 23.5) {
        this.state.timeOfDay = 23.5;
      }
      const curHour = Math.floor(this.state.timeOfDay);
      // Natural hourly stamina drain (-5 energi setiap ganti jam saat tidak sedang duduk beristirahat)
      if (curHour > prevHour && !this.controls.isSitting) {
        this.spendEnergy(5);
        this.updateHUD();
      }
      // Auto-clean orphaned Bu Dewi order if tenant moved out/vacated
      if (this.state.buDewiOrder && !this.state.rooms[this.state.buDewiOrder.roomIndex]?.tenant) {
        const cleaned = cleanupBuDewiOrderForVacatedRoom(this.state, this.state.buDewiOrder.roomIndex);
        if (cleaned.cleared && cleaned.refunded > 0) {
          this.logBankTx('Kembalikan Titipan Bu Dewi (Kamar Kosong)', -cleaned.refunded, 'usaha');
        }
        this.syncAndSave();
      }
      // Spawn at most 1 optional WA food-errand request between 18:00–20:00 (when not heavy rain)
      if (
        curHour > prevHour &&
        curHour >= 18 &&
        curHour <= 20 &&
        this.state.weather !== 'rain' &&
        !this.state.buDewiOrder &&
        this.state.buDewiWaPromptDay !== this.state.day &&
        Math.random() < 0.45
      ) {
        const spawned = trySpawnWaBuDewiRequest(this.state, (b) => this.scaleRewardByLevel(b));
        if (spawned) {
          this.pushWaSimple(spawned.roomIndex, spawned.waText);
          sfx.playBell();
          this.toast(
            `📱 WA Baru: ${spawned.tenantName} tanya boleh titip ${spawned.itemLabel} di Bu Dewi (bisa Terima/Tolak di WA).`,
            'ok'
          );
          this.updateHUD();
          this.save();
        }
      }
      // Enforce 21:30 deadline live
      if (this.state.buDewiOrder && this.state.timeOfDay >= (this.state.buDewiOrder.deadlineHour ?? 21.5)) {
        const dl = evaluateBuDewiDeadline(this.state);
        if (dl.kind === 'expired_pending_wa') {
          this.pushWaSimple(dl.roomIndex, dl.waText);
          this.syncAndSave();
        } else if (dl.kind === 'expired_unbought') {
          const rm = this.state.rooms[dl.roomIndex];
          if (rm?.tenant) this.adjustTenantSatisfaction(rm.tenant, dl.satisfactionDelta);
          if (dl.refunded > 0) {
            this.logBankTx(`Kembalikan Titipan Bu Dewi Lewat 21:30 (${dl.tenantName})`, -dl.refunded, 'usaha');
          }
          this.pushWaSimple(dl.roomIndex, dl.waText);
          this.toast(
            `⏰ Titipan ${dl.itemLabel} (${dl.tenantName}) lewat 21:30 & belum dibeli — dibatalkan otomatis, uang titipan dikembalikan.`,
            'warn'
          );
          this.syncAndSave();
        }
      }
      if (
        this.state.buDewiOrder &&
        this.state.buDewiOrder.status !== 'pending_wa' &&
        !this.state.buDewiOrder.placedAtDoor &&
        this.state.timeOfDay >= 21.0 &&
        this.state.timeOfDay < 21.5 &&
        this.buDewiRemindDay !== this.state.day
      ) {
        this.buDewiRemindDay = this.state.day;
        sfx.playBell();
        const bd = this.state.buDewiOrder;
        this.toast(
          `⏰ Pengingat: Titipan ${bd.itemLabel} buat ${bd.tenantName} belum diantar! Sebentar lagi jam tidur (21:30).`,
          'warn'
        );
      }
      return { prevHour, curHour };
  }

  private tickNightGuestEvents(prevHour: number, curHour: number): void {
      // Tamu malam tidak boleh tersisa di pagi/siang hari (06:00-19:30)
      if (this.state.nightGuest.active && this.state.timeOfDay >= 6 && this.state.timeOfDay < 19.5) {
        this.state.nightGuest.active = false;
        this.world.despawnNightGuestImmediate();
      }

      // Night patrol event at 20:00 if tenants exist
      if (prevHour < 20 && curHour >= 20 && !this.state.nightGuest.active) {
        const occupied = this.state.rooms.filter((r) => r.tenant);
        const guestChance = this.state.upgrades.cctv_gerbang ? 0.25 : 0.6;
        if (occupied.length > 0 && Math.random() < guestChance) {
          const picked = occupied[Math.floor(Math.random() * occupied.length)];
          const pickedIdx = this.state.rooms.indexOf(picked);
          this.state.nightGuest = {
            active: true,
            roomIndex: Math.max(0, pickedIdx),
            name: 'Tamu Jam Malam',
          };
          sfx.playAlert();
          this.toast(`Patroli Malam: ada tamu mencurigakan di depan Kamar ${picked.id}!`, 'danger');
          this.world.syncState(this.state);
        }
      }

      // Kang Ujang automatically confronts & expels unauthorized night guests during duty hours (06:00-23:00)!
      if (
        this.state.staffHired &&
        this.state.nightGuest.active &&
        this.state.timeOfDay >= 6 &&
        this.state.timeOfDay < 23 &&
        this.world.isStaffNearNightGuest()
      ) {
        this.state.nightGuest.active = false;
        this.clampRating(0.15);
        sfx.playBell();
        this.world.playStaffGesture('shake', 1.1);
        this.world.playNightGuestGesture('shake', 1.1);
        this.toast('Kang Ujang berhasil menertibkan & memulangkan tamu jam malam! (+Rating)');
        // Aturan 5: kerja selesai dikabarkan sendiri lewat WA, tanpa disuruh.
        this.pushWaSimple(
          Math.max(0, this.state.nightGuest.roomIndex),
          'Juragan, tamu jam malam tanpa izin sudah saya tertibkan & pulangkan. Kos aman lagi 👍',
          { name: 'Kang Ujang', role: 'Penjaga & Kebersihan Kos' }
        );
        this.syncAndSave();
      }
  }

  private tickHourChangeEvents(prevHour: number, curHour: number): void {
      if (curHour !== prevHour) {
        this.refreshTenantActivities();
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
          this.toast('Sudah jam 21.00 malam! Ketuk tombol Tidur di kanan bawah untuk istirahat & pulihkan Energi 100%.', 'warn');
        } else if (curHour === 23) {
          sfx.playAlert();
          this.toast('Sudah larut malam (23.00) & Juragan mulai mengantuk! Yuk ketuk tombol Tidur sekarang.', 'danger');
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
        text: `"Wah, bersih banget halamannya, ${this.state.player.name}! Saya Bu Dewi, tetangga warung seberang. Ini saya bawakan Es Teh Manis gratis buat Juragan baru ${kosName} biar makin semangat beres-beres!"`,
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
        text: `"Hehe, cuma ganti bohlam doang? Kosan tua tembok kelupas kayak ${kosName} ini paling sebulan juga tutup lagi! Anak kos zaman sekarang maunya kos rapi & mewah, bukan bangunan terbengkalai."`,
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
    this.introCamElapsed += dt;
    const total = 5.5;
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

  private updatePlayerAudioAndEnergy(dt: number, prevPx: number, prevPz: number): boolean {
    this.controls.movementLocked = this.world.isPlayerMovementLocked();
    this.controls.update(
      dt,
      this.elapsed,
      this.world.fillAllColliders(this.combinedColliders),
      this.state,
      this.checkRoadCrossing,
      this.handleRoadCrossingHonk
    );
    if (this.introWalkActive) {
      // Auto-walk Juragan smoothly from the outside sidewalk through the gate into the yard!
      const targetZ = 3.72;
      if (this.controls.playerPos.z > targetZ) {
        this.controls.playerPos.z = Math.max(targetZ, this.controls.playerPos.z - dt * 1.95);
        this.controls.charFacingYaw = Math.PI;
        this.world.setPlayerWalking(true);
      } else {
        this.world.setPlayerWalking(false);
      }
    }
    const moveStep = Math.hypot(this.controls.playerPos.x - prevPx, this.controls.playerPos.z - prevPz);
    const isWalkingNow = this.started && !this.controls.isSitting && moveStep > 0.004;
    const pzNow = this.controls.playerPos.z;
    const pxNow = this.controls.playerPos.x;
    const isIndoorsNow = pzNow < -3.55 || (pxNow > 16.0 && pxNow < 21.3 && pzNow > 0.7 && pzNow < 4.4);
    const surfaceNow = isIndoorsNow || pzNow < -1.1 ? 'tile' : pzNow >= 5.9 ? 'road' : 'grass';
    const moveSpeedRatio = dt > 0.001 ? (moveStep / dt) / 3.8 : 1;
    sfx.updateAmbience(
      dt,
      this.state.timeOfDay,
      this.state.weather ?? 'sunny',
      isWalkingNow,
      isIndoorsNow,
      surfaceNow,
      moveSpeedRatio,
      this.timeSpeed
    );
    const uiOverlayOpen = !this.started || this.modalOpen || this.dialogue.visible || this.phone.visible;
    sfx.setDucking(uiOverlayOpen);
    const passingVeh = this.started && !isIndoorsNow && pzNow >= 2.2
      ? this.world.getPassingVehicleSound(pxNow, pzNow)
      : null;
    sfx.updateTrafficAudio(dt, this.started && !isIndoorsNow && pzNow >= 2.2, passingVeh);
    this.updateAutoCloseDoors();
    this.checkTenantRoomPrivacy(dt);
    this.controls.canSprint = (this.state.energy ?? 100) > 8;
    const isSprintingNow = this.started && isWalkingNow && this.controls.isSprinting;
    if (isSprintingNow) {
      // Gentle realistic stamina drain while sprinting (~2.1% energy/sec; stops automatically at 8%)
      this.state.energy = Math.max(8, (this.state.energy ?? 100) - dt * 2.1);
      const pct = Math.round(this.state.energy);
      if (this.elEnergyFill && pct !== this.lastEnergyPct) {
        this.lastEnergyPct = pct;
        this.elEnergyFill.style.width = `${pct}%`;
      }
    } else if (this.controls.isSitting && (this.state.energy ?? 100) < 100) {
      this.state.energy = Math.min(100, (this.state.energy ?? 100) + dt * 5.5);
      const pct = Math.round(this.state.energy);
      if (this.elEnergyFill && pct !== this.lastEnergyPct) {
        this.lastEnergyPct = pct;
        this.elEnergyFill.style.width = `${pct}%`;
      }
    }
    if (isSprintingNow !== this.lastSprintVisual) {
      this.lastSprintVisual = isSprintingNow;
      this.elJoyBase?.classList.toggle('sprinting', isSprintingNow);
      this.elJoyKnob?.classList.toggle('sprinting', isSprintingNow);
    }
    const locked = this.controls.sprintLocked;
    if (this.elTouchSprint && locked !== this.lastSprintLockedVisual) {
      this.lastSprintLockedVisual = locked;
      this.elTouchSprint.classList.toggle('active', locked);
      this.elTouchSprint.textContent = locked ? '🏃 Lari: ON' : '🏃 Lari';
    }
    return isSprintingNow;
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

  /**
   * Keep pixel ratio sharp (user preference: never downgrade rendering resolution dynamically).
   */
  private sampleRenderCost(_ms: number) {
    // Intentionally a no-op so rendering stays crisp at basePixelRatio.
  }

  private passedDoors = new Set<string>();
  private greetedStreetNpcIds = new Set<string>();
  private streetDealDay = -1;
  private dailySideStoryTopics = { day: -1, ids: new Set<string>() };
  private spontaneousComplaintTimer = 45;
  private roomPrivacyPermitted = new Set<number>();
  private roomPrivacyCooldown = 0;

  private tickSpontaneousComplaint(dt: number) {
    if (this.state.timeOfDay < 9.5 || this.state.timeOfDay > 18.5) return;
    this.spontaneousComplaintTimer -= dt;
    if (this.spontaneousComplaintTimer > 0) return;
    this.spontaneousComplaintTimer = 65;

    const sp = ensureStoryProgress(this.state);
    const daysSinceLast = this.state.day - (sp.lastComplaintDay ?? -99);
    if (daysSinceLast < 2) return;

    const hasAnyActive = this.state.rooms.some((r) => r.tenant?.complaint && !r.tenant.complaint.resolved);
    if (hasAnyActive) return;

    const candidates = this.state.rooms.filter((r) => r.tenant && (!r.tenant.complaint || r.tenant.complaint.resolved));
    if (candidates.length === 0) return;

    const targetRoom = candidates[Math.floor(Math.random() * candidates.length)];
    const targetIdx = this.state.rooms.indexOf(targetRoom);
    const occupiedRoomsCount = this.state.rooms.filter((r) => r.tenant !== null).length;
    const cmp = createRandomComplaintForRoom(
      targetRoom,
      this.state.day,
      Math.random,
      getCurrentPlayerLevel(this.state),
      {
        blockAFull: groundFloorFullyOccupied(this.state),
        floorFull: isRoomFloorFull(this.state, targetRoom),
        hasWifiPro: Boolean(this.state.upgrades.wifi_pro),
        hasRakSepatu: Boolean(this.state.upgrades.rak_sepatu),
        occupiedCount: occupiedRoomsCount,
      }
    );
    targetRoom.tenant!.complaint = cmp;
    sp.lastComplaintDay = this.state.day;
    this.pushWaComplaint(targetIdx, cmp);
    sfx.playBell();
    if (cmp.kind === 'wifi_pro') {
      this.toast(
        `WA Baru dari ${targetRoom.tenant!.name} (K.${targetRoom.id}): WiFi lemot! Buka HP → WhatsApp → klik "Buka Toko" (Renovasi → Fasilitas → Router WiFi Fiber).`,
        'warn'
      );
    } else if (cmp.kind === 'rak_sepatu') {
      this.toast(
        `WA Baru dari ${targetRoom.tenant!.name} (K.${targetRoom.id}): Minta Rak Sepatu! Buka HP → WhatsApp → klik "Buka Toko" (Renovasi → Fasilitas → Rak Sepatu).`,
        'warn'
      );
    } else if (cmp.kind === 'ac') {
      this.toast(
        `WA Baru dari ${targetRoom.tenant!.name} (K.${targetRoom.id}): Minta upgrade AC (+Rp 260.000/10 hr sewa)! Cek HP → WhatsApp.`,
        'warn'
      );
    } else if (cmp.kind === 'kasur_mewah') {
      this.toast(
        `WA Baru dari ${targetRoom.tenant!.name} (K.${targetRoom.id}): Minta upgrade Kasur Springbed (+Rp 160.000/10 hr sewa)! Cek HP → WhatsApp.`,
        'warn'
      );
    } else {
      this.toast(`WA Baru dari ${targetRoom.tenant!.name} (Kamar ${targetRoom.id})! Ada keluhan kamar — cek HP Juragan.`, 'warn');
    }
    this.syncAndSave();
  }

  private getJuraganCallName(): string {
    return this.state.player.gender === 'female' ? 'Bu Kos' : 'Pak Kos';
  }

  private getRoomCenterX(roomIdx: number): number {
    return getRoomCenterXCoord(roomIdx);
  }

  private stepOutOfRoom(roomIdx: number) {
    const room = this.state.rooms[roomIdx];
    const cx = this.getRoomCenterX(roomIdx);
    const outY = room.floor === 2 ? FLOOR2_Y : 0;
    this.controls.playerPos.set(cx, outY, -1.95);
    this.controls.setWalkTarget(cx, -1.95);
    room.doorOpen = false;
    room.bathDoorOpen = false;
    room.invitedIn = false;
    this.roomPrivacyPermitted.delete(roomIdx);
    sfx.playDoor(false);
    this.syncAndSave();
  }

  private isTenantPhysicallyInRoom(roomIdx: number): boolean {
    const room = this.state.rooms[roomIdx];
    const t = room?.tenant;
    if (!t) return false;
    // Physical presence wins over the schedule: a tenant visibly inside counts as in-room
    // even when their scheduled activity still says otherwise (e.g. just walked back in).
    if (this.world.isTenantRigInsideRoom(roomIdx)) return true;
    const act = t.activity || 'in_room';
    const walkState = this.world.getTenantWalkState(roomIdx);
    return (
      walkState === 'in_room_brief' ||
      ((act === 'in_room' || act === 'sleeping') && walkState !== 'moving_in' && walkState !== 'walking_back')
    );
  }

  private requestTenantRoomPermission(roomIdx: number, actionDesc: string, onGranted: () => void) {
    const room = this.state.rooms[roomIdx];
    const t = room?.tenant;
    const act = t?.activity || 'in_room';
    const tenantInRoom = this.isTenantPhysicallyInRoom(roomIdx);
    if (!tenantInRoom || this.roomPrivacyPermitted.has(roomIdx)) {
      onGranted();
      return;
    }

    const title = this.getJuraganCallName();
    sfx.playClick();
    this.openRpgDialogue({
      speakerName: `${t!.name} (Penghuni Kamar ${room.id})`,
      speakerRole: `Privasi Kamar ${room.id}`,
      text: `Kamar ${room.id} sedang ditempati ${t!.name}. Minta izin dulu sebelum ${actionDesc}?`,
      portrait: this.portraitForTenant(t!),
      portraitImage: this.portraitImageForTenant(t!),
      choices: [
        {
          label: `"Permisi ${t!.name}, boleh saya ${actionDesc}?"`,
          sublabel: 'Minta izin sopan ke penghuni kamar',
          tone: 'primary',
          onSelect: () => {
            const hasUrgentIssue = Boolean(room.lampBroken || (t!.complaint && !t!.complaint.resolved));
            const wantsPrivacy =
              !hasUrgentIssue &&
              (this.world.isTenantRigSleeping(roomIdx) ||
                this.state.timeOfDay >= 20.8 ||
                Math.random() < 0.22);
            if (wantsPrivacy) {
              sfx.playClick();
              this.world.playTenantGesture(roomIdx, 'shake', 1.0);
              this.openRpgDialogue({
                speakerName: t!.name,
                speakerRole: `Penghuni Kamar ${room.id}`,
                text:
                  act === 'sleeping' || this.state.timeOfDay >= 20.8
                    ? `"Maaf ${title}, saya mau tidur dulu ya. Lagi nggak bisa diganggu, boleh saya istirahat sebentar?"`
                    : `"Maaf ${title}, saya lagi nggak bisa diganggu dulu ya. Boleh nanti aja?"`,
                portrait: this.portraitForTenant(t!),
                portraitImage: this.portraitImageForTenant(t!),
                choices: [
                  {
                    label: 'Oh iya maaf, saya keluar dulu ya.',
                    sublabel: `Keluar dari Kamar ${room.id} & tutup pintu`,
                    tone: 'primary',
                    onSelect: () => {
                      this.closeModal();
                      this.stepOutOfRoom(roomIdx);
                      this.roomPrivacyCooldown = 8;
                      this.toast(`Kamu keluar dari Kamar ${room.id} agar ${t!.name} bisa istirahat.`);
                    },
                  },
                ],
              });
              return;
            }
            this.roomPrivacyPermitted.add(roomIdx);
            this.world.playTenantGesture(roomIdx, 'nod', 1.0);
            this.toast(`${t!.name}: "Oh iya silakan ${title}, nggak apa-apa kok!"`);
            this.closeModal();
            onGranted();
          },
        },
        {
          label: 'Oh maaf, nggak jadi deh.',
          onSelect: () => {
            sfx.playClick();
            this.closeModal();
          },
        },
      ],
    });
  }

  private checkTenantRoomPrivacy(dt: number) {
    if (!this.started) return;
    if (this.roomPrivacyCooldown > 0) this.roomPrivacyCooldown = Math.max(0, this.roomPrivacyCooldown - dt);

    const px = this.controls.playerPos.x;
    const py = this.controls.playerPos.y;
    const pz = this.controls.playerPos.z;
    const playerFloor: 1 | 2 = py > 1.8 ? 2 : 1;

    // Clear visit permissions whenever Juragan is outside rooms
    if (pz > -3.45) {
      this.roomPrivacyPermitted.clear();
      return;
    }

    if (this.modalOpen || this.dialogue.visible || this.roomPrivacyCooldown > 0) return;

    for (let i = 0; i < this.state.rooms.length; i++) {
      const room = this.state.rooms[i];
      if (!room.tenant || room.floor !== playerFloor) continue;
      const cx = this.getRoomCenterX(i);
      if (Math.abs(px - cx) > 1.85 || pz > -3.7) continue;

      const t = room.tenant;
      if (!this.isTenantPhysicallyInRoom(i)) continue;
      const act = t.activity || 'in_room';
      const hasUrgentIssue = Boolean(room.lampBroken || (t.complaint && !t.complaint.resolved));
      const isBedtime = this.world.isTenantRigSleeping(i) || this.state.timeOfDay >= 20.8;
      const wantsAlone = this.state.timeOfDay >= 13.0 && this.state.timeOfDay <= 14.0 && !room.invitedIn;

      if (!hasUrgentIssue && (isBedtime || wantsAlone)) {
        const title = this.getJuraganCallName();
        this.roomPrivacyCooldown = 12;
        sfx.playClick();
        this.world.playTenantGesture(i, 'wave', 1.1);
        this.openRpgDialogue({
          speakerName: t.name,
          speakerRole: `Penghuni Kamar ${room.id}`,
          text: isBedtime
            ? `"Permisi ${title}, sudah malam nih saya mau tidur dulu ya. Boleh saya istirahat sekarang?"`
            : `"Maaf ${title}, saya lagi nggak bisa diganggu dulu ya. Boleh saya minta privasi sebentar?"`,
          portrait: this.portraitForTenant(t),
          portraitImage: this.portraitImageForTenant(t),
          choices: [
            {
              label: isBedtime ? 'Oh iya, selamat istirahat ya!' : 'Oh iya maaf, saya keluar dulu ya.',
              sublabel: `Keluar dari Kamar ${room.id} & tutup pintu`,
              tone: 'primary',
              onSelect: () => {
                this.closeModal();
                this.stepOutOfRoom(i);
                this.toast(`Kamu keluar dari Kamar ${room.id} supaya ${t.name} bisa istirahat.`);
              },
            },
          ],
        });
        break;
      }
    }
  }

  private updateAutoCloseDoors() {
    const px = this.controls.playerPos.x;
    const py = this.controls.playerPos.y;
    const pz = this.controls.playerPos.z;
    const playerFloor: 1 | 2 = py > 1.8 ? 2 : 1;
    let anyClosed = false;

    const rooms = this.state.rooms;
    for (let i = 0; i < rooms.length; i++) {
      const room = rooms[i];
      const floor: 1 | 2 = room.floor === 2 ? 2 : 1;
      if (room.doorOpen) {
        const key = `room_${i}`;
        const cx = this.getRoomCenterX(i);
        const dist = playerFloor === floor ? Math.hypot(px - cx, pz - -2.4) : 99;
        if (dist < 1.25) {
          this.passedDoors.add(key);
        } else if ((this.passedDoors.has(key) && dist > 1.55) || dist > 3.6) {
          this.passedDoors.delete(key);
          room.doorOpen = false;
          room.invitedIn = false;
          anyClosed = true;
        }
      } else if (this.passedDoors.size > 0) {
        this.passedDoors.delete(`room_${i}`);
      }

      if (room.bathDoorOpen) {
        const key = `bath_${i}`;
        const cx = this.getRoomCenterX(i);
        const dist = playerFloor === floor ? Math.hypot(px - cx, pz - -8.15) : 99;
        if (dist < 1.25) {
          this.passedDoors.add(key);
        } else if ((this.passedDoors.has(key) && dist > 1.55) || dist > 3.6) {
          this.passedDoors.delete(key);
          room.bathDoorOpen = false;
          anyClosed = true;
        }
      } else if (this.passedDoors.size > 0) {
        this.passedDoors.delete(`bath_${i}`);
      }
    }

    const laundry = this.state.laundry;
    if (laundry?.doorOpen) {
      const activeLot = this.state.upgrades.laundry_mewah ? LAUNDRY_LOT : LAUNDRY_BASIC_LOT;
      const doorCx = (activeLot.doorMinX + activeLot.doorMaxX) * 0.5;
      const dist = playerFloor === 1 ? Math.hypot(px - doorCx, pz - activeLot.doorZ) : 99;
      if (dist < 1.35) {
        this.passedDoors.add('laundry_door');
      } else if ((this.passedDoors.has('laundry_door') && dist > 1.75) || dist > 4.2) {
        this.passedDoors.delete('laundry_door');
        laundry.doorOpen = false;
        anyClosed = true;
      }
    } else if (this.passedDoors.size > 0) {
      this.passedDoors.delete('laundry_door');
    }

    if (anyClosed) {
      sfx.playDoor(false);
      this.world.syncState(this.state);
    }
  }

  private scene() {
    return this.world.scene;
  }
}

requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    // `?seed=123` membuat urutan acak bisa diulang untuk reproduksi bug; tanpa seed tidak berubah apa pun.
    installSeededRandomFromQuery(window.location.search);
    new JuraganKosGame();
  });
});

