import * as THREE from 'three';
import './style.css';
import { setTextureMaxAnisotropy } from './world/stylized';
import {
  FurnitureType,
  GameState,
  GlobalUpgradeType,
  InteractableInfo,
  KosThemeId,
  LaundryState,
  RoomState,
  SideBusinessType,
  StaffId,
  TenantActivity,
  TenantComplaint,
  TrashSpotState,
  WallPaintId,
  WeeklyChallengeState,
  YardDecorId,
} from './types';
import { ALL_FURNITURE_TYPES, createEmptyFurniture, createEmptyInventory, migrateFurniture } from './game/furniture';
import { clearAllSaveProgress, createDefaultLaundryState, createDefaultRiskState, createDefaultUpgrades, createInitialState, createRoom, getFrontOfRoomTrashCoords, loadState, SAVE_KEY, TRASH_CANDIDATES } from './game/saveState';
import { backupCurrentSave, rotateBackup, SAVE_BACKUP_KEYS } from './game/saveBackup';
import { clearCheckpoint, readCheckpoint, writeCheckpoint } from './game/checkpoint';
import { deleteSlot, listSaveSlots, readSlot, saveToSlot } from './game/saveSlots';
import { decodeSaveCode, encodeSaveCode, isValidSaveState } from './game/saveCode';
import { getWarungOrderSpec } from './game/warungOrders';
import { createRandomComplaintForRoom } from './game/complaints';
import { applySatisfactionChange, shouldWarnMoveOut } from './game/tenantRules';
import { describeJuraganLevel } from './game/progression';
import { clampCustomRentDelta, computeEffectiveRoomRent, computeHudAlerts } from './game/roomRent';
import {
  computeRoomRent,
  evaluateTenantRoomMatch,
  EXTERIOR_PAINT_CATALOG,
  formatRp as formatRupiah,
  FURNITURE_CATALOG,
  generateProspectiveTenant,
  getWallPaint,
  GLOBAL_UPGRADES,
  KOS_THEME_CATALOG,
  LAUNDRY_CLOSE_HOUR,
  LAUNDRY_CUSTOMER_POOL,
  LAUNDRY_OPEN_HOUR,
  LAUNDRY_PRICE_PER_ITEM,
  LAUNDRY_WASH_SECONDS,
  roomHasBed,
  SIDE_BUSINESS_CATALOG,
  WALL_PAINT_CATALOG,
  YARD_DECOR_CATALOG,
} from './data';
import {
  ACHIEVEMENTS,
  CHARACTER_ARCS,
  createNamedArcTenant,
  DILEMMA_CARDS,
  ENDING_CATALOG,
  ensureStoryProgress,
  getActiveChapter,
  getCurrentPlayerLevel,
  getDailyVillageGossip,
  getEndingSummary,
  getNightCliffhanger,
  getRivalStats,
  getTomorrowTargets,
  MAX_STORY_LEVEL,
  pickNextNamedArcForChapter,
  recordEndingIfNeeded,
  STORY_CHAPTERS,
  STORY_MILESTONES,
  syncAlumni,
  TENANT_SIDE_STORIES,
  TRAIT_LABELS,
  WEEKLY_EVENTS,
} from './story';
import { applyRatingDelta, BILLING_CYCLE_DAYS, computeDeposit, computeMinInstallment, ECONOMY_CONFIG, effectiveLateChance, getRatingTierInfo, hasSuppliesInStock, loanBalanceAfterBorrow, nextRentBillDay, politePayDelayDays, shouldTenantFlee } from './economyConfig';
import { sfx } from './audio';
import { AABB, FLOOR2_Y, isFemaleTenantName, KosWorld, pickDynamicTenantGlb, pickUniqueTenantGlbForRoom } from './world/KosWorld';
import { makeSpeakerIconDataUrl, resolveNonHumanSpeakerIcon, resolveStreetNpcPortraitProfile } from './world/streetWalkers';
import { PlayerControls } from './controls/PlayerControls';
import { CharacterCreatorUI, DEFAULT_APPEARANCE } from './ui/CharacterCreator';
import { DialogueChoice, NpcDialogueUI } from './ui/NpcDialogueUI';
import { JuraganPhoneUI, makeUniqueNpcAvatar } from './ui/JuraganPhoneUI';
import { QuaterniusCharOptions } from './world/QuaterniusCharacterLoader';
import { playCinematic } from './ui/cinematic';
import { renderHelpModalHtml, type HelpTab } from './ui/helpContent';
import { renderSettingsModalHtml, type SettingsTab } from './ui/settingsContent';
import { escapeHtml } from './ui/html';
import { renderBankruptcyModalHtml } from './ui/bankruptcyModal';
import { HUD_TOUR_STEPS, renderHudTourCard } from './ui/hudTour';
import { pauseMenuText } from './ui/pauseMenu';
import { runSelfTests, showSelfTestResults } from './selftest';
import { getRoomCenterX as getRoomCenterXCoord, updateTenantActivities } from './game/tenantSchedule';
import {
  applySalaryOffer,
  canNegotiateStaffSalary,
  getStaffMorale,
  getStaffSalary,
  isStaffOnStrike,
  markStaffSalaryNegotiated,
  setStaffStrikeUntil,
  staffProductivityRatingBonus,
  staffStrikeChance,
} from './game/staffSalary';
import { areAllTenantsHappy, isMonthlyBillDay, nextHappyStreak, settleMonthlyCharges } from './game/dayTick';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PRESETS,
  getDifficulty,
  loadDifficultyPreference,
  saveDifficultyPreference,
  scaleLateChance,
  setDifficulty,
  type DifficultyId,
} from './game/difficulty';
import { getTextSpeedId, setTextSpeed, TEXT_SPEED_ORDER, TEXT_SPEEDS } from './ui/textSpeed';
import { applyTextScaleToBody, getTextScaleId, setTextScale, TEXT_SCALE_ORDER, TEXT_SCALES } from './ui/textScale';
import {
  applyReducedMotionToBody,
  getMotionPreference,
  resolveReducedMotion,
  setMotionPreference,
  type MotionPreference,
} from './ui/motionPref';
import { clearErrorLog, formatErrorReport, loadErrorLog, recordRuntimeError } from './game/errorLog';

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
  private renderer: THREE.WebGLRenderer;
  private isMobileDevice = false;
  private isAndroidDevice = false;
  private lastRenderTime = 0;
  private lastPlayerInputAt = performance.now();
  private mobileFrameCount = 0;
  private camera: THREE.PerspectiveCamera;
  private world: KosWorld;
  private controls: PlayerControls;
  private raycaster = new THREE.Raycaster();
  private clock = new THREE.Clock();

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
  private graphicsLite = false;
  private timeSpeed: 1 | 2 | 3 = 1;
  private started = false;
  private titleScreenFrozen = false;
  private titleBootFramesLeft = 45;
  private introWalkActive = false;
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
  private elClock = document.getElementById('hud-clock-val')!;
  private elPhase = document.getElementById('hud-phase-badge')!;
  private elRating = document.getElementById('hud-rating-val')!;
  private elObj = document.getElementById('obj-text')!;
  private elPrompt = document.getElementById('interact-prompt')!;
  private elPromptLabel = document.getElementById('interact-label')!;
  private elTouchInteract = document.getElementById('touch-interact-btn')!;
  private elCarryPlantBar = document.getElementById('carry-plant-bar')!;
  private elCarryPlantLabel = document.getElementById('carry-plant-label')!;
  private btnPlaceCarriedPlant = document.getElementById('btn-place-carried-plant')!;
  private btnCancelCarriedPlant = document.getElementById('btn-cancel-carried-plant')!;
  private carriedPlantKind: 'bonsai' | 'maple' | null = null;
  private elModalBackdrop = document.getElementById('modal-backdrop')!;
  private elModalTitle = document.getElementById('modal-title')!;
  private elModalBody = document.getElementById('modal-body')!;
  private elModalBack = document.getElementById('modal-back');
  private elToastContainer = document.getElementById('toast-container')!;
  private elStartOverlay = document.getElementById('start-overlay')!;
  private elPauseOverlay = document.getElementById('pause-overlay')!;
  private elEnergyFill = document.getElementById('hud-energy-fill');
  private elPhoneUnreadBadge = document.getElementById('phone-unread-badge');
  private elHudObjective = document.getElementById('hud-objective');
  private elHudAlerts = document.getElementById('hud-alerts');
  private elSleepBtn = document.getElementById('btn-sleep');
  private elSleepFade = document.getElementById('sleep-fade-overlay');
  private elSleepFadeLabel = document.getElementById('sleep-fade-label');
  private elFloatLayer = document.getElementById('float-feedback-layer');
  private readonly _floatProj = new THREE.Vector3();

  // Cached HUD values & reusable buffers to eliminate per-frame DOM thrashing & GC churn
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
  };
  private combinedColliders: AABB[] = [];
  private elPauseSaveNote = document.getElementById('pause-save-note')!;
  private lastSavedClockText = '';

  constructor() {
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
      document.getElementById('btn-play')!.textContent = '▶ Lanjutkan Main';
      const savePill = document.getElementById('title-save-pill');
      if (savePill) {
        savePill.textContent = `Save: Hari ${saved.day} · ★${(saved.rating ?? 2).toFixed(1)} · ${formatRupiah(saved.money ?? 0)}`;
        savePill.classList.remove('hidden');
      }
    } else {
      this.state = createInitialState(loadDifficultyPreference(localStorage));
      if (listSaveSlots(localStorage).some(Boolean)) {
        document.getElementById('btn-load-slot-title')?.classList.remove('hidden');
      }
    }

    this.creator = new CharacterCreatorUI();
    this.dialogue = new NpcDialogueUI();
    this.phone = new JuraganPhoneUI({
      onResolvePaidComplaint: (roomIdx) => this.resolvePaidComplaint(roomIdx),
      onClaimWishReward: (roomIdx) => this.claimWishReward(roomIdx),
      onOpenShop: () => this.openPhone('shop'),
      onSendRentReminder: (roomIdx) => this.sendRentReminderWa(roomIdx),
      onNotifyDoorPackage: () => this.notifyDoorPackageWa(),
      onMarkWaRead: () => {
        (this.state.whatsappMessages || []).forEach((m) => {
          m.read = true;
        });
        const spWa = ensureStoryProgress(this.state);
        spWa.waOpenedCount = (spWa.waOpenedCount ?? 0) + 1;
        this.updateHUD();
        this.save();
      },
      onBuyPaint: (roomIdx, pid) => {
        const paint = getWallPaint(pid);
        const room = this.state.rooms[roomIdx];
        if (room && room.wallPaint !== pid && this.state.money >= paint.price) {
          this.state.money -= paint.price;
          room.wallPaint = pid;
          if (pid !== 'krem') this.clampRating(0.15);
          if (paint.price > 0) this.logBankTx(`Cat ${paint.name} (K.${room.id})`, -paint.price, 'belanja');
          sfx.playPlace();
          this.toast(`Kamar ${room.id} dicat ${paint.name}!`);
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
          const newRent = computeRoomRent(room.furniture, room.wallPaint, this.state.upgrades.fasad_mewah, this.state.kosTheme);
          this.toast(`${item.name} terpasang di K.${room.id}! Sewa ${formatRupiah(newRent)}/10 hari.`);
          this.syncAndSave();
          this.phone.refresh(this.state);
        }
      },
      onBuyFurniture: (roomIdx, id) => {
        const item = FURNITURE_CATALOG.find((c) => c.id === id);
        const room = this.state.rooms[roomIdx];
        if (item && room && !room.furniture[id] && this.state.money >= item.price) {
          this.state.money -= item.price;
          room.furniture[id] = true;
          this.clampRating(item.ratingBonus);
          this.logBankTx(`Beli ${item.name} (K.${room.id})`, -item.price, 'belanja');
          sfx.playPlace();
          const newRent = computeRoomRent(room.furniture, room.wallPaint, this.state.upgrades.fasad_mewah, this.state.kosTheme);
          this.toast(`${item.name} terpasang di K.${room.id}! Sewa ${formatRupiah(newRent)}/10 hari.`);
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
        if (paint.price > 0) {
          this.state.money -= paint.price;
          this.logBankTx(`Cat Luar Kos: ${paint.name}`, -paint.price, 'belanja');
        }
        this.state.exteriorPaint = paintId;
        this.clampRating(0.08);
        sfx.playPlace();
        this.world.spawnPlayerFeedback('sparkle');
        this.toast(`Cat luar bangunan kos berubah jadi ${paint.name}!`);
        this.syncAndSave();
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
        if (id === 'kolam_mewah' && !this.state.upgrades.lahan_baru) {
          sfx.playAlert();
          this.toast('Beli Zona Kedua (Lahan Blok B) dulu untuk membuka Kolam Koi Mewah Tengah!', 'warn');
          return;
        }
        if (id === 'blok_b_lantai_2' && (!this.state.upgrades.lantai_2 || !this.state.upgrades.lahan_baru)) {
          sfx.playAlert();
          this.toast('Bangun Lantai 2 Blok A & beli Lahan Blok B dulu sebelum tingkatkan Lantai 2 Blok B!', 'warn');
          return;
        }
        if (id === 'laundry_mewah' && this.state.sideBusiness !== 'laundry') {
          sfx.playAlert();
          this.toast('Buka usaha Laundry Kiloan dulu di lahan sebelah sebelum upgrade Laundry Mewah!', 'warn');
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
          this.syncAndSave();
          if (id === 'lantai_2' || id === 'lahan_baru' || id === 'blok_b_lantai_2') {
            this.phone.close();
            this.triggerExpansionConstruction(id, upg.name);
          } else {
            sfx.playRepair();
            this.toast(`${upg.name} selesai dibangun! Selamat Juragan!`);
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
      onClaimAchievement: (achId) => {
        const ach = ACHIEVEMENTS.find((a) => a.id === achId);
        if (!ach || !ach.isUnlocked(this.state)) return;
        const sp = ensureStoryProgress(this.state);
        if (!sp.claimedAchievements) sp.claimedAchievements = [];
        if (sp.claimedAchievements.includes(achId)) return;
        sp.claimedAchievements.push(achId);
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
        if (this.state.staffHired || this.state.money < 2_500_000) return;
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
      onBuyKosMelati: () => {
        const sp = ensureStoryProgress(this.state);
        if (sp.kosMelatiBought) return;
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
        const disc = this.state.story?.ucokCourierActive ? 0.8 : 1.0;
        const rawCost =
          kind === 'laundry'
            ? ECONOMY_CONFIG.sideBusiness.laundrySupplyPackCost
            : ECONOMY_CONFIG.sideBusiness.warungSupplyPackCost;
        const cost = this.state.testMode ? 0 : Math.round(rawCost * disc);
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
      onClose: () => {
        this.modalOpen = false;
        if (this.started) this.controls.enabled = true;
      },
    });

    const container = document.getElementById('game-container')!;
    this.isMobileDevice =
      window.matchMedia?.('(pointer: coarse)').matches ||
      /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    this.isAndroidDevice = /Android/i.test(navigator.userAgent);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: this.isMobileDevice ? 'low-power' : 'high-performance',
    });
    const calcPixelRatio = (w: number, h: number) => {
      if (!this.isMobileDevice) return Math.min(window.devicePixelRatio, 1.5);
      // Crisp, anti-aliased graphics on iOS & Android (never pixelated) with lower GPU thermal load
      const isLargeTablet = w * h >= 700_000;
      return Math.min(window.devicePixelRatio, isLargeTablet ? 1.25 : 1.35);
    };
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.basePixelRatio = calcPixelRatio(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(this.basePixelRatio * this.dynQualityScale);
    // Disable heavy real-time shadow pass on mobile to keep sharp 1.5x+AA resolution cool & stutter-free;
    // PC keeps full real-time soft shadows!
    this.renderer.shadowMap.enabled = !this.isMobileDevice;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Protect mobile/tablet WebGL tabs from sudden context loss or silent data loss on OS tab suspend
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.save();
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.world.syncState(this.state);
      this.renderer.render(this.scene(), this.camera);
    });
    // pagehide/visibilitychange sudah ditangani sekali di bawah lewat flushSaveNow() (simpan sinkron),
    // jadi tidak didaftarkan lagi di sini agar tidak menulis save dua kali.
    const markInputActive = () => {
      this.lastPlayerInputAt = performance.now();
    };
    window.addEventListener('pointerdown', markInputActive, { passive: true });
    window.addEventListener('pointermove', markInputActive, { passive: true });
    window.addEventListener('keydown', markInputActive, { passive: true });

    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.1,
      220
    );

    setTextureMaxAnisotropy(this.renderer.capabilities.getMaxAnisotropy());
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
    if (!this.isAndroidDevice) {
      window.setTimeout(() => {
        try {
          const pmrem = new THREE.PMREMGenerator(this.renderer);
          pmrem.compileEquirectangularShader();
          const envScene = new THREE.Scene();
          const envGeo = new THREE.SphereGeometry(20, 24, 16);
          const envMat = new THREE.ShaderMaterial({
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
          envScene.add(new THREE.Mesh(envGeo, envMat));
          const envRT = pmrem.fromScene(envScene, 0.04);
          this.world.scene.environment = envRT.texture;
          (this.world.scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = 0.36;
          envGeo.dispose();
          envMat.dispose();
          pmrem.dispose();
        } catch {
          // Fallback safely on restricted WebGL contexts
        }
      }, 150);
    }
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
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio((this.basePixelRatio = calcPixelRatio(w, h)) * this.dynQualityScale);
      this.renderer.setSize(w, h, false);
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
      this.renderer.domElement.style.display = 'block';
      if (!this.started && this.titleScreenFrozen) {
        this.titleScreenFrozen = false;
        this.titleBootFramesLeft = 2;
      }
    };
    syncViewportSize();
    window.addEventListener('resize', syncViewportSize);
    window.addEventListener('orientationchange', () => setTimeout(syncViewportSize, 150));
    window.visualViewport?.addEventListener('resize', syncViewportSize);
    window.visualViewport?.addEventListener('scroll', syncViewportSize);
    const canvasHost = document.getElementById('game-container');
    if (canvasHost && typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(syncViewportSize).observe(canvasHost);
    }

    window.addEventListener('pagehide', () => {
      this.flushSaveNow();
      this.dialogue.dispose();
      sfx.dispose();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.flushSaveNow();
        sfx.pauseForBackground();
      } else {
        sfx.resumeFromBackground();
      }
    });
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
    });
    window.addEventListener('unhandledrejection', (ev) => {
      const reason = String((ev as PromiseRejectionEvent)?.reason || '');
      if (reason.includes('NotAllowedError') || reason.includes('AudioContext')) return;
      recordRuntimeError({ source: 'rejection', message: reason || 'Unhandled promise rejection' }, localStorage);
      const now = performance.now();
      if (now - lastErrToastAt < 5000) return;
      lastErrToastAt = now;
      this.toast('Terjadi gangguan jaringan/memori ringan — game tetap lanjut.', 'warn');
    });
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
    });
    const versionEl = document.getElementById('app-version');
    if (versionEl) versionEl.textContent = `v${APP_VERSION}`;
    if (new URLSearchParams(window.location.search).get('selftest') === '1') {
      window.setTimeout(() => {
        const results = runSelfTests();
        const rows = showSelfTestResults(results, (msg, variant) => this.toast(msg, variant));
        this.openModal('Self-test Logika', rows);
      }, 1200);
    }
    this.animate();
  }

  private saveDebounceTimer: number | null = null;

  private flushSaveNow() {
    if (this.saveDebounceTimer !== null) {
      window.clearTimeout(this.saveDebounceTimer);
      this.saveDebounceTimer = null;
    }
    // Mode Tes runs in-memory only so it NEVER overwrites the player's real progress save!
    if (this.state.testMode) {
      if (this.elPauseSaveNote) {
        this.elPauseSaveNote.textContent = 'Mode Tes aktif · progres aslimu tetap aman (tidak tertimpa).';
      }
      return;
    }
    try {
      backupCurrentSave();
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
      this.markSavedNow();
    } catch {
      // Kuota localStorage bisa penuh karena save aktif + 3 cadangan + 3 slot + checkpoint + log error.
      // Log error paling tidak berharga, jadi kosongkan dulu lalu coba simpan sekali lagi.
      clearErrorLog(localStorage);
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
        this.markSavedNow();
      } catch {
        if (this.elPauseSaveNote) {
          this.elPauseSaveNote.textContent = 'Peringatan: gagal menyimpan ke penyimpanan browser (kuota penuh).';
        }
      }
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

  private toast(msg: string, variant: 'ok' | 'warn' | 'danger' = 'ok') {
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
        this.toast(`Target Mingguan selesai! Klaim hadiahnya di HP → CariKos & Mingguan.`);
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
    if (lvl < 3) {
      this.state.activeSeasonEvent = {
        kind: 'normal',
        label: 'Hari Biasa (Terbuka Event Musiman di Lv. 3)',
        desc: 'Naik ke Level 3 untuk membuka Event Musiman (Tanggal Tua, Musim Maba, Hujan Ekstrem, & Lebaran).',
        dayStarted: this.state.day,
      };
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
    if (lvl >= 5 && this.state.day % 28 === 0) {
      this.state.activeSeasonEvent = {
        kind: 'lebaran',
        label: 'Pekan Lebaran & Mudik',
        desc: 'Suasana Lebaran! Kamu bisa bagi THR Staf (Rp 150.000) di HP untuk bonus +0,20★ rating.',
        dayStarted: this.state.day,
        thrPaid: false,
      };
      events.push('🌙 Pekan Lebaran tiba! Cek HP → CariKos & Event buat bagi THR staf & raih rating tinggi.');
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
      this.state.weather = Math.random() < 0.75 ? 'rain' : 'sunny';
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
    const lvl = this.getEffectiveUnlockLevel();
    if (lvl < 2) return;
    if (this.state.activeDrama && !this.state.activeDrama.resolved) return;
    const occupied = this.state.rooms
      .map((r, idx) => ({ r, idx }))
      .filter((x) => x.r.tenant !== null);
    if (occupied.length < 2) return;
    if (this.state.day - (this.state.lastDramaDay ?? 0) < 2) return;
    if (Math.random() > 0.65) return;

    const a = occupied[Math.floor(Math.random() * occupied.length)];
    const others = occupied.filter((x) => x.idx !== a.idx);
    const b = others[Math.floor(Math.random() * others.length)];
    const templates: Array<{
      kind: 'musik_malam' | 'teras_berantakan' | 'jemuran_hilang' | 'masak_bareng';
      title: string;
      desc: string;
    }> = [
      {
        kind: 'musik_malam',
        title: 'Musik Kencang Tengah Malam',
        desc: `${a.r.tenant!.name} (Kamar ${a.r.id}) menyetel musik terlalu kencang sampai ${b.r.tenant!.name} tidak bisa tidur!`,
      },
      {
        kind: 'teras_berantakan',
        title: 'Sandal & Sampah di Teras',
        desc: `${a.r.tenant!.name} & ${b.r.tenant!.name} cekcok soal sandal dan bungkus makanan yang berserakan di teras depan kamar!`,
      },
      {
        kind: 'jemuran_hilang',
        title: 'Kaos Kesayangan Tertukar',
        desc: `Baju ${a.r.tenant!.name} tertukar dengan milik ${b.r.tenant!.name} dan keduanya saling nuduh!`,
      },
      {
        kind: 'masak_bareng',
        title: 'Patungan Masak Bareng Halaman',
        desc: `${a.r.tenant!.name} & ${b.r.tenant!.name} mengajak bikin acara masak mie bareng di halaman kos!`,
      },
    ];
    const pick = templates[Math.floor(Math.random() * templates.length)];
    this.state.lastDramaDay = this.state.day;
    this.state.activeDrama = {
      id: `drama_${this.state.day}_${pick.kind}`,
      kind: pick.kind,
      title: pick.title,
      desc: pick.desc,
      roomIndex: a.idx,
      tenantA: a.r.tenant!.name,
      tenantB: b.r.tenant!.name,
      dayTriggered: this.state.day,
      resolved: false,
    };
    this.state.whatsappMessages ??= [];
    this.state.whatsappMessages.push({
      id: `wa_drama_${this.state.day}_${Date.now()}`,
      roomIndex: a.idx,
      roomId: a.r.id,
      senderName: a.r.tenant!.name,
      senderRole: 'Grup WA Kos',
      avatarUrl: this.portraitImageForTenant(a.r.tenant!),
      day: this.state.day,
      timeLabel: '07.15',
      text: `[DRAMA KOS] ${pick.title}: ${pick.desc} Yuk temui ${a.r.tenant!.name} di Kamar ${a.r.id} untuk mediasi!`,
      read: false,
    });
    events.push(`💬 Drama Anak Kos: ${pick.title} — temui ${a.r.tenant!.name} (Kamar ${a.r.id})!`);
  }

  private openDramaMediation(room: RoomState) {
    const drama = this.state.activeDrama;
    if (!drama || drama.resolved) return;
    const isPositive = drama.kind === 'masak_bareng';
    this.openModal(
      `Mediasi Drama: ${drama.title}`,
      `
        <div class="dialog-bubble" style="margin-bottom:12px;">
          <b>${drama.title}</b><br/>${drama.desc}
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button id="btn-drama-a" class="btn-primary" style="text-align:left;padding:10px 12px;">
            <b>${isPositive ? 'Ikut Nimbrung & Sumbang Telur/Kopi (-Rp 15.000)' : 'Damaikan dengan Bijak & Buat Jadwal Adil'}</b><br/>
            <span style="font-size:11.5px;opacity:0.9;">${isPositive ? 'Semua anak kos makin akrab (+12% kepuasan, +0,12★)' : 'Win-win solution (+8% kepuasan semua, +0,08★)'}</span>
          </button>
          <button id="btn-drama-b" class="btn-secondary" style="text-align:left;padding:10px 12px;">
            <b>${isPositive ? 'Izinkan Pakai Halaman (Gratis)' : 'Tegur Tegas Sesuai Tata Tertib Kos'}</b><br/>
            <span style="font-size:11.5px;opacity:0.85;">${isPositive ? 'Tetap ramah tanpa keluar biaya (+5% kepuasan, +0,05★)' : 'Kos jadi tertib (+0,06★, kepuasan pelaku -5%)'}</span>
          </button>
        </div>
      `
    );

    const resolve = (choice: 'a' | 'b') => {
      if (choice === 'a' && isPositive) {
        if (this.state.money < 15_000) {
          sfx.playAlert();
          this.toast('Saldo kurang Rp 15.000 untuk ikut patungan.', 'danger');
          return;
        }
        this.state.money -= 15_000;
        this.logBankTx('Patungan Masak Bareng Anak Kos', -15_000, 'lainnya');
        this.state.rooms.forEach((r) => {
          if (r.tenant) r.tenant.satisfaction = Math.min(100, (r.tenant.satisfaction ?? 80) + 12);
        });
        this.clampRating(0.12);
        this.addCariKosReview(
          drama.tenantA,
          5,
          `Juragan ikut patungan masak bareng di halaman, serasa keluarga sendiri!`,
          'Suasana Akrab'
        );
      } else if (choice === 'a') {
        this.state.rooms.forEach((r) => {
          if (r.tenant) r.tenant.satisfaction = Math.min(100, (r.tenant.satisfaction ?? 80) + 8);
        });
        this.clampRating(0.08);
        this.addCariKosReview(
          drama.tenantB,
          5,
          `Kemarin sempat ada drama ${drama.title.toLowerCase()}, tapi Juragan nengahin dengan adil.`,
          'Juragan Bijak'
        );
      } else if (isPositive) {
        this.state.rooms.forEach((r) => {
          if (r.tenant) r.tenant.satisfaction = Math.min(100, (r.tenant.satisfaction ?? 80) + 5);
        });
        this.clampRating(0.05);
      } else {
        if (room.tenant) room.tenant.satisfaction = Math.max(20, (room.tenant.satisfaction ?? 80) - 5);
        this.clampRating(0.06);
        this.addCariKosReview(
          drama.tenantB,
          4,
          `Kosnya tertib banget, Juragan langsung tegas kalau ada yang bikin ribut.`,
          'Tertib'
        );
      }
      drama.resolved = true;
      this.recordWeeklyProgress('resolve_drama', 1);
      sfx.playCash();
      this.closeModal();
      this.toast(`Drama "${drama.title}" berhasil diselesaikan!`);
      this.syncAndSave();
    };

    document.getElementById('btn-drama-a')?.addEventListener('click', () => resolve('a'));
    document.getElementById('btn-drama-b')?.addEventListener('click', () => resolve('b'));
  }

  private buyOrEquipKosTheme(themeId: KosThemeId) {
    const item = KOS_THEME_CATALOG.find((t) => t.id === themeId);
    if (!item) return;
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
    for (const r of this.state.rooms) {
      if (r.tenant) {
        const updatedRent = computeRoomRent(r.furniture, r.wallPaint, this.state.upgrades.fasad_mewah, themeId);
        if (updatedRent > (r.tenant.agreedRent || 0)) {
          r.tenant.agreedRent = updatedRent;
        }
      }
    }
    sfx.playCash();
    this.toast(`Tema Fasad "${item.name}" aktif! Sewa naik +${item.rentBonusPct}%.`);
    this.syncAndSave();
  }

  private buyYardDecor(decorId: YardDecorId) {
    const item = YARD_DECOR_CATALOG.find((d) => d.id === decorId);
    if (!item) return;
    const lvl = this.getEffectiveUnlockLevel();
    if (lvl < item.unlockLevel) {
      sfx.playAlert();
      this.toast(`${item.name} terbuka di Level ${item.unlockLevel}!`, 'warn');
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
    this.clampRating(item.ratingBonus);
    this.addCariKosReview(
      'Anak Kos',
      5,
      `Keren sekarang ada ${item.name} di halaman! Makin betah ngekos di sini.`,
      'Fasilitas Halaman'
    );
    sfx.playCash();
    this.toast(`${item.name} selesai dibangun di halaman (+${item.ratingBonus.toFixed(2)}★)!`);
    this.syncAndSave();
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

  private ensureRisk() {
    if (!this.state.risk) {
      this.state.risk = createDefaultRiskState();
    }
    return this.state.risk;
  }

  private adjustReputation(delta: number) {
    this.state.reputation = Math.max(0, Math.min(100, Math.round((this.state.reputation ?? 60) + delta)));
  }

  private adjustTenantSatisfaction(t: NonNullable<RoomState['tenant']>, delta: number) {
    const { satisfaction, applied } = applySatisfactionChange(t.satisfaction, delta);
    t.lastSatisfactionDelta = (t.lastSatisfactionDelta ?? 0) + applied;
    t.satisfaction = satisfaction;
  }

  private clampRating(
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
    const lockLandscapeNow = () => {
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
    };
    const enterGame = () => {
      document.body.classList.remove('on-title-screen');
      this.titleScreenFrozen = false;
      this.started = true;
      this.controls.enabled = true;
      this.elStartOverlay.classList.add('hidden');
      this.controls.showTouchControlsIfMobile();
      sfx.startBgm();
      sfx.setDucking(false);
      lockLandscapeNow();
      const sp = ensureStoryProgress(this.state);
      if (!sp.prologueSeen) {
        this.startIntroCutscene();
      } else {
        this.toast(`Selamat datang, ${this.state.player.name}!`);
        window.setTimeout(() => this.startHudOnboardingTour(), 450);
      }
    };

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
    btnTimeSpeed?.addEventListener('click', () => {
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

    document.getElementById('btn-coffee')?.addEventListener('click', () => {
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

    document.getElementById('btn-play')!.addEventListener('click', () => {
      lockLandscapeNow();
      sfx.playClick();
      if (this.hasExistingSave) {
        enterGame();
      } else {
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
            enterGame();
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

    document.getElementById('btn-sandbox-start')!.addEventListener('click', () => {
      lockLandscapeNow();
      sfx.playCash();
      if (!this.hasExistingSave) {
        this.world.setPlayerAppearance(this.state.player);
      }
      this.unlockAllForTesting();
      this.hasExistingSave = true;
      enterGame();
    });

    const openTitleSlotPicker = () => {
      const slots = listSaveSlots(localStorage);
      const autosaveCard = this.hasExistingSave
        ? `<div class="setting-card">
            <div class="setting-card-head">Autosave Terakhir</div>
            <div class="setting-slot-row">
              <div class="setting-slot-info">
                <span class="setting-slot-title">${escapeHtml(this.state.kosName || 'Kos Berkah')}</span>
                <span class="setting-slot-meta">Hari ${this.state.day} · Lv.${getCurrentPlayerLevel(this.state)} · ★${this.state.rating.toFixed(1)} · ${formatRupiah(this.state.money)}</span>
              </div>
              <div class="setting-slot-actions">
                <button id="btn-title-play-autosave" class="btn-primary">Mainkan</button>
              </div>
            </div>
          </div>`
        : '';
      const slotsHtml = [1, 2, 3]
        .map((i) => {
          const slot = slots[i - 1];
          const label = slot
            ? `${slot.kosName} · Hari ${slot.day} · ★${slot.rating.toFixed(2)}`
            : 'Kosong';
          const title = slot?.note ? `Slot ${i} — ${slot.note}` : `Slot ${i}`;
          return `<div class="setting-slot-row">
            <div class="setting-slot-info">
              <span class="setting-slot-title">${escapeHtml(title)}</span>
              <span class="setting-slot-meta">${escapeHtml(label)}</span>
            </div>
            <div class="setting-slot-actions">
              <button id="btn-title-slot-play-${i}" class="btn-primary" ${slot ? '' : 'disabled'}>Mainkan</button>
              <button id="btn-title-slot-del-${i}" class="btn-danger" aria-label="Hapus Slot ${i}" ${slot ? '' : 'disabled'}>Hapus</button>
            </div>
          </div>`;
        })
        .join('');
      this.openModal(
        'Pilih Save untuk Dilanjutkan',
        `${autosaveCard}
         <div class="setting-card">
           <div class="setting-card-head">Slot Save Manual (3 Slot)</div>
           <div class="setting-slot-list">${slotsHtml}</div>
         </div>`
      );
      document.getElementById('btn-title-play-autosave')?.addEventListener('click', () => {
        lockLandscapeNow();
        sfx.playClick();
        this.closeModal();
        enterGame();
      });
      for (const i of [1, 2, 3]) {
        document.getElementById(`btn-title-slot-play-${i}`)?.addEventListener('click', async () => {
          const raw = readSlot(localStorage, i);
          if (!raw) return;
          try {
            const parsed = JSON.parse(raw) as GameState;
            if (!isValidSaveState(parsed)) throw new Error('invalid');
            if (this.hasExistingSave) {
              this.save();
              rotateBackup(localStorage);
            }
            localStorage.setItem(SAVE_KEY, JSON.stringify(parsed));
            const loaded = loadState();
            if (!loaded) throw new Error('invalid');
            this.state = loaded;
            this.hasExistingSave = true;
            this.ensureRoomsAligned();
            this.world.setKosName(this.state.kosName || 'Kos Berkah');
            await this.world.setPlayerAppearance(this.state.player);
            this.syncAndSave();
            lockLandscapeNow();
            sfx.playCash();
            this.closeModal();
            enterGame();
            this.toast(`Melanjutkan dari Slot ${i}: "${this.state.kosName}" (Hari ${this.state.day}).`);
          } catch {
            sfx.playAlert();
            this.toast(`Slot ${i} rusak atau tidak valid.`, 'danger');
          }
        });
        document.getElementById(`btn-title-slot-del-${i}`)?.addEventListener('click', () => {
          sfx.playClick();
          const meta = slots[i - 1];
          const desc = meta
            ? `"${meta.kosName}" (Hari ${meta.day})${meta.note ? ` — ${meta.note}` : ''}`
            : `Slot ${i}`;
          if (!window.confirm(`Yakin hapus permanen Slot ${i}: ${desc}?`)) return;
          deleteSlot(localStorage, i);
          this.toast(`Slot ${i} dikosongkan.`);
          openTitleSlotPicker();
        });
      }
    };

    document.getElementById('btn-load-slot-title')?.addEventListener('click', () => {
      sfx.playClick();
      openTitleSlotPicker();
    });

    document.getElementById('btn-reset-save')!.addEventListener('click', () => {
      sfx.playClick();
      let chosenDiff: DifficultyId = loadDifficultyPreference(localStorage);
      const cardsHtml = DIFFICULTY_ORDER.map((id) => {
        const p = DIFFICULTY_PRESETS[id];
        return `<button type="button" data-newgame-diff="${id}" class="btn-secondary" style="text-align:left;padding:10px 12px;border-radius:10px;border:2px solid ${id === chosenDiff ? '#ea580c' : '#e5d4be'};background:${id === chosenDiff ? '#fff7ed' : '#fff'};display:flex;flex-direction:column;gap:2px;">
          <span style="font-weight:800;font-size:13.5px;color:#3b281c;">${p.label} — Modal ${formatRupiah(p.startingMoney)} · ★${p.startingRating.toFixed(1)}</span>
          <span style="font-size:11.5px;color:#6b523e;">${p.desc}</span>
        </button>`;
      }).join('');
      this.openModal(
        'Mulai Permainan Baru',
        `<div class="setting-card">
          <div class="setting-card-head">Pilih Tingkat Kesulitan (berlaku untuk run baru ini)</div>
          <div id="newgame-diff-list" style="display:flex;flex-direction:column;gap:8px;">${cardsHtml}</div>
          <p class="setting-hint">Autosave aktif akan diganti saat karakter selesai dipilih (Slot 1–3 manual tetap aman).</p>
          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:6px;">
            <button id="btn-newgame-cancel" class="btn-secondary" type="button">Batal</button>
            <button id="btn-newgame-confirm" class="btn-primary" type="button">Lanjut Pilih Karakter →</button>
          </div>
        </div>`
      );
      const diffBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-newgame-diff]'));
      for (const btn of diffBtns) {
        btn.addEventListener('click', () => {
          const picked = btn.dataset.newgameDiff as DifficultyId;
          if (!DIFFICULTY_PRESETS[picked]) return;
          sfx.playClick();
          chosenDiff = picked;
          for (const b of diffBtns) {
            const active = b.dataset.newgameDiff === chosenDiff;
            b.style.borderColor = active ? '#ea580c' : '#e5d4be';
            b.style.background = active ? '#fff7ed' : '#fff';
          }
        });
      }
      document.getElementById('btn-newgame-cancel')?.addEventListener('click', () => {
        sfx.playClick();
        this.closeModal();
      });
      document.getElementById('btn-newgame-confirm')?.addEventListener('click', () => {
        lockLandscapeNow();
        sfx.playClick();
        saveDifficultyPreference(chosenDiff, localStorage);
        this.closeModal();
        const freshState = createInitialState(chosenDiff);
        this.elStartOverlay.classList.add('hidden');
        this.creator.open(
          freshState.player,
          false,
          async (appearance, kosName) => {
            clearAllSaveProgress(localStorage);
            this.state = freshState;
            this.state.player = appearance;
            this.state.kosName = kosName;
            this.pakRtIntroLocked = false;
            this.isSleepingWalk = false;
            document.body.classList.remove('cutscene-locked');
            this.world.resetTransientActors();
            this.world.setKosName(kosName);
            this.world.syncState(this.state);
            this.updateHUD();
            this.hasExistingSave = true;
            this.save();
            await this.world.setPlayerAppearance(appearance);
            enterGame();
          },
          freshState.kosName,
          () => {
            this.elStartOverlay.classList.remove('hidden');
          }
        );
      });
    });

    document.getElementById('btn-phone')!.addEventListener('click', () => {
      sfx.playClick();
      this.openPhone();
    });

    document.getElementById('btn-cam')!.addEventListener('click', () => {
      sfx.playClick();
      const mode = this.controls.toggleCameraMode();
      this.toast(mode === 'isometric' ? 'Kamera: Diorama Isometrik' : 'Kamera: Third-Person Dekat');
    });

    document.getElementById('btn-shop')?.addEventListener('click', () => {
      if (this.pakRtIntroLocked) return;
      sfx.playClick();
      this.openPhone('shop');
    });

    document.getElementById('btn-rooms')!.addEventListener('click', () => {
      if (this.pakRtIntroLocked) return;
      sfx.playClick();
      this.openRoomsModal();
    });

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
        const v = target.dataset.lbarView as 'counter' | 'machines' | 'free';
        this.controls.laundryCamView = v;
        if (v === 'machines') this.controls.charFacingYaw = Math.PI / 2;
        else if (v === 'counter') this.controls.charFacingYaw = -Math.PI / 2;
        this.updateLaundryServeBar();
        return;
      }
      if (target.dataset.lbarExit) {
        sfx.playClick();
        this.controls.laundryCamView = 'counter';
        // Step right outside the side door of Laundry (19.22, 0.05) into Blok B yard, not teleported to front fence!
        this.controls.playerPos.set(19.15, 0, -0.95);
        this.controls.charFacingYaw = Math.PI;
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

    document.getElementById('btn-pause-resume')?.addEventListener('click', () => {
      sfx.playClick();
      this.closePauseMenu();
    });
    document.getElementById('btn-pause-save')?.addEventListener('click', () => {
      if (this.state.testMode) {
        sfx.playClick();
        this.toast('Mode Tes aktif — progres tes tidak menimpa save asli.', 'warn');
        return;
      }
      sfx.playCash();
      this.save();
      this.toast(`Progres disimpan (${this.lastSavedClockText || 'barusan'})!`);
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
      this.closePauseMenu();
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

    // Click / Tap on 3D world: interact directly or walk to clicked ground point!
    this.renderer.domElement.addEventListener('click', (e) => {
      if (!this.started || this.modalOpen || this.pakRtIntroLocked || this.controls.wasDragging) return;

      if (this.controls.cameraMode === 'isometric') {
        const rect = this.renderer.domElement.getBoundingClientRect();
        const isRot = document.body.classList.contains('auto-landscape-rotated');
        const ndc = isRot
          ? new THREE.Vector2(
              ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1,
              ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
            )
          : new THREE.Vector2(
              ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
              -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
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
            const wp = new THREE.Vector3();
            hit.object.getWorldPosition(wp);
            const dist = Math.hypot(wp.x - this.controls.playerPos.x, wp.z - this.controls.playerPos.z);
            const maxDist =
              info.kind === 'garden_bench' ||
              info.kind === 'elevator' ||
              info.kind === 'side_business' ||
              info.kind === 'laundry_customer' ||
              info.kind === 'laundry_machine' ||
              info.kind === 'street_npc'
                ? 5.5
                : 3.6;
            if (dist <= maxDist) {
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

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (!this.started || this.pakRtIntroLocked) return;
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
    });
  }

  private logBankTx(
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
  }

  private openPhone(tab: 'home' | 'wa' | 'calendar' | 'billing' | 'bank' | 'shop' = 'home') {
    this.dialogue.close(true);
    this.elModalBackdrop.classList.add('hidden');
    this.modalOpen = true;
    this.controls.enabled = false;
    this.controls.releasePointerLock();
    this.phone.open(this.state, tab);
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
    if (wa) wa.replyText = 'Oke siap, tukang langsung saya kirim buat perbaiki sekarang ya!';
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
    const newRent = computeRoomRent(room.furniture, room.wallPaint, this.state.upgrades.fasad_mewah, this.state.kosTheme);
    if (newRent > (t.agreedRent || 0)) t.agreedRent = newRent;
    this.adjustTenantSatisfaction(t, 15);
    const wa = (this.state.whatsappMessages || []).find((m) => m.complaintId === c.id);
    if (wa) wa.replyText = 'Sudah saya pasang/ganti sesuai permintaan ya, semoga makin betah!';
    this.clampRating(0.25);
    sfx.playCash();
      this.toast(`${t.name} super senang! Kepuasan +15%, Rating +0,25★, & sewa Kamar ${room.id} jadi ${formatRupiah(t.agreedRent || newRent)}/10 hari!`);
    this.syncAndSave();
    this.phone.refresh(this.state);
  }

  private notifyDoorPackageWa() {
    // Support BOTH Ojol packages AND Bu Dewi kresek food orders dropped at the room door!
    const bdOrder = this.state.buDewiOrder;
    if (bdOrder && bdOrder.pickedUp && bdOrder.placedAtDoor && !bdOrder.notifiedViaWa) {
      const room = this.state.rooms[bdOrder.roomIndex];
      const t = room?.tenant;
      bdOrder.notifiedViaWa = true;
      this.recordDailyActivity();
      const totalBack = bdOrder.paidUpfront ? bdOrder.tip : bdOrder.cost + bdOrder.tip;
      const payDesc = bdOrder.paidUpfront ? `tip ${formatRupiah(totalBack)}` : `${formatRupiah(totalBack)} (termasuk tip)`;
      const isSleeping = t?.activity === 'sleeping';
      const isOut = t?.activity === 'out';
      const hh = String(Math.floor(this.state.timeOfDay) % 24).padStart(2, '0');
      const mm = String(Math.floor((this.state.timeOfDay % 1) * 60)).padStart(2, '0');
      if (!this.state.whatsappMessages) this.state.whatsappMessages = [];

      if (isSleeping) {
        this.state.whatsappMessages.push({
          id: `wa_bdpkg_${this.state.day}_${Date.now()}`,
          roomIndex: bdOrder.roomIndex,
          roomId: room?.id ?? 101,
          senderName: bdOrder.tenantName,
          senderRole: t?.archetypeLabel || 'Anak Kos',
          avatarUrl: t ? this.portraitImageForTenant(t) : '',
          day: this.state.day,
          timeLabel: `${hh}.${mm}`,
          text: '',
          replyText: `Halo ${bdOrder.tenantName}, titipan ${bdOrder.itemLabel} dari Warung Bu Dewi sudah saya taruh rapi di kresek depan pintu Kamar ${room?.id ?? ''} ya!`,
          isReminder: true,
          read: true,
        });
        sfx.playClick();
        this.toast(`Chat info makanan terkirim ke WA ${bdOrder.tenantName}! Nanti pas bangun dia ambil kreseknya & transfer ${payDesc}.`);
        this.syncAndSave();
        this.phone.refresh(this.state);
        return;
      }

      this.state.money += totalBack;
      this.state.totalEarned += bdOrder.tip;
      this.logBankTx(`Titip Beli Bu Dewi Depan Pintu (${bdOrder.tenantName})`, totalBack, 'usaha');
      this.recordWeeklyProgress('jastip_warung', 1);
      if (t) this.adjustTenantSatisfaction(t, 12);
      this.clampRating(0.06, 'satisfaction');
      const replyBody = isOut
        ? `Makasih banyak Juragan! Begitu sampai kos langsung saya ambil kresek ${bdOrder.itemLabel}-nya. Ini saya transfer ${payDesc} ya!`
        : `Makasih banyak Juragan! Sebentar lagi saya buka pintu ambil kresek ${bdOrder.itemLabel}-nya. Ini saya transfer ${payDesc} ya!`;
      this.state.whatsappMessages.push({
        id: `wa_bdpkg_${this.state.day}_${Date.now()}`,
        roomIndex: bdOrder.roomIndex,
        roomId: room?.id ?? 101,
        senderName: bdOrder.tenantName,
        senderRole: t?.archetypeLabel || 'Anak Kos',
        avatarUrl: t ? this.portraitImageForTenant(t) : '',
        day: this.state.day,
        timeLabel: `${hh}.${mm}`,
        text: replyBody,
        replyText: `Halo ${bdOrder.tenantName}, titipan ${bdOrder.itemLabel} dari Warung Bu Dewi sudah saya taruh rapi di kresek depan pintu Kamar ${room?.id ?? ''} ya!`,
        isReminder: true,
        read: true,
      });
      sfx.playCash();
      this.toast(`Info kresek makanan terkirim ke WA ${bdOrder.tenantName}! Ditransfer ${payDesc}.`);
      this.syncAndSave();
      this.phone.refresh(this.state);
      return;
    }

    const order = this.state.ojolOrder;
    if (!order || !order.active || !order.placedAtDoor || order.notifiedViaWa) return;
    const room = this.state.rooms[order.roomIndex];
    const t = room?.tenant;
    order.notifiedViaWa = true;
    this.recordDailyActivity();
    const tip = this.scaleRewardByLevel(4_000);
    const isSleeping = t?.activity === 'sleeping';
    const isOut = t?.activity === 'out';

    const hh = String(Math.floor(this.state.timeOfDay) % 24).padStart(2, '0');
    const mm = String(Math.floor((this.state.timeOfDay % 1) * 60)).padStart(2, '0');
    if (!this.state.whatsappMessages) this.state.whatsappMessages = [];

    if (isSleeping) {
      // Tenant is asleep in their room — send Juragan's WA first without an unrealistic instant reply;
      // they will reply & transfer the tip once they wake up and pick up the package!
      this.state.whatsappMessages.push({
        id: `wa_pkg_${this.state.day}_${Date.now()}_${++this.waMsgSeq}`,
        roomIndex: order.roomIndex,
        roomId: room?.id ?? 101,
        senderName: order.tenantName,
        senderRole: t?.archetypeLabel || 'Anak Kos',
        avatarUrl: t ? this.portraitImageForTenant(t) : '',
        day: this.state.day,
        timeLabel: `${hh}.${mm}`,
        text: '',
        replyText: `Halo ${order.tenantName}, ${order.itemLabel} sudah saya terima & taruh rapi di depan pintu Kamar ${room?.id ?? ''} ya. Kalau sudah bangun langsung diambil aja!`,
        isReminder: true,
        read: true,
      });
      sfx.playClick();
      this.toast(
        `Chat info paket terkirim ke WA ${order.tenantName}! Karena lagi tidur, nanti dia balas & transfer tip saat bangun.`
      );
      this.syncAndSave();
      this.phone.refresh(this.state);
      return;
    }

    this.state.money += tip;
    this.state.totalEarned += tip;
    this.logBankTx(`Tip Paket Depan Pintu (${order.tenantName})`, tip, 'lainnya');
    if (t) this.adjustTenantSatisfaction(t, 5);
    this.clampRating(0.15, 'satisfaction');

    const replyBody = isOut
      ? `Makasih banyak Juragan! Nanti begitu pulang ke Kamar ${room?.id ?? ''} langsung saya ambil paketnya. Ini saya transfer tip ${formatRupiah(tip)} ya!`
      : `Makasih banyak Juragan! Sebentar lagi saya buka pintu ambil paketnya. Ini saya transfer tip ${formatRupiah(tip)} ya!`;

    this.state.whatsappMessages.push({
      id: `wa_pkg_${this.state.day}_${Date.now()}_${++this.waMsgSeq}`,
      roomIndex: order.roomIndex,
      roomId: room?.id ?? 101,
      senderName: order.tenantName,
      senderRole: t?.archetypeLabel || 'Anak Kos',
      avatarUrl: t ? this.portraitImageForTenant(t) : '',
      day: this.state.day,
      timeLabel: `${hh}.${mm}`,
      text: replyBody,
      replyText: `Halo ${order.tenantName}, ${order.itemLabel} sudah saya terima & taruh rapi di depan pintu Kamar ${room?.id ?? ''} ya!`,
      isReminder: true,
      read: true,
    });
    sfx.playCash();
    this.toast(`Info paket terkirim ke WA ${order.tenantName}! Paket tetap rapi di depan pintu + dapat tip ${formatRupiah(tip)}.`);
    this.syncAndSave();
    this.phone.refresh(this.state);
  }

  private sendRentReminderWa(roomIndex: number) {
    const room = this.state.rooms[roomIndex];
    const t = room?.tenant;
    if (!t) return;
    const rent = t.agreedRent || computeRoomRent(room.furniture, room.wallPaint, this.state.upgrades.fasad_mewah, this.state.kosTheme);
    const timeLabel = `${String(Math.floor(this.state.timeOfDay) % 24).padStart(2, '0')}.${String(
      Math.floor((this.state.timeOfDay % 1) * 60)
    ).padStart(2, '0')}`;
    if (!this.state.whatsappMessages) this.state.whatsappMessages = [];

    // If tenant is DUE or LATE, billing via WA triggers real Bank Transfer visible in m-Banking!
    if (t.rentStatus === 'due' || t.rentStatus === 'late') {
      const wasLate = t.rentStatus === 'late';
      // Late tenants may stall once on first WA chase so player can chase again via WA!
      const alreadyChasedLate = this.state.whatsappMessages.some(
        (m) => m.roomId === room.id && m.day === this.state.day && m.isReminder && m.text.includes('tagih ulang')
      );
      if (wasLate && !alreadyChasedLate && Math.random() < 0.35) {
        this.state.whatsappMessages.push({
          id: `wa_rem_${Date.now()}_${++this.waMsgSeq}_${room.id}`,
          roomIndex,
          roomId: room.id,
          senderName: t.name,
          senderRole: t.archetypeLabel,
          avatarUrl: this.portraitImageForTenant(t),
          day: this.state.day,
          timeLabel,
          replyText: `Halo ${t.name}, sewa Kamar ${room.id} (${formatRupiah(rent)}) sudah menunggak. Mohon segera transfer ya.`,
          text: `Maaf banget Juragan 🙏 gaji baru cair sebentar lagi — tolong tagih ulang lewat WA ini ya, langsung saya transfer!`,
          read: true,
          isReminder: true,
        });
        sfx.playBell();
        this.toast(`${t.name} masih menunggak — ketuk "Tagih Ulang via WA" di WhatsApp/Tagihan!`, 'warn');
        this.save();
        this.phone.refresh(this.state);
        return;
      }

      // Penghuni yang sudah mencicil 50% hanya menagih SISANYA, jangan ditagih sewa penuh lagi.
      const owed = Math.max(0, rent - (t.partialRentPaid ?? 0));
      const lateFee = wasLate ? 25_000 : 0;
      const totalPaid = owed + lateFee;
      this.state.money += totalPaid;
      this.state.totalEarned += totalPaid;
      t.rentStatus = 'paid';
      this.recordWeeklyProgress('collect_rent', 1);
      t.missedPayments = 0;
      t.politePayDay = undefined;
      t.politeEvictOnMiss = false;
      t.partialRentPaid = 0;
      t.nextBillDay = nextRentBillDay(this.state.day);
      ensureStoryProgress(this.state).rentsCollectedCount += 1;

      this.logBankTx(
        wasLate
          ? `Transfer Tunggakan WA · ${t.name} (K.${room.id})`
          : `Transfer Sewa WA · ${t.name} (K.${room.id})`,
        totalPaid,
        'sewa'
      );

      this.state.whatsappMessages.push({
        id: `wa_rem_${Date.now()}_${++this.waMsgSeq}_${room.id}`,
        roomIndex,
        roomId: room.id,
        senderName: t.name,
        senderRole: t.archetypeLabel,
        avatarUrl: this.portraitImageForTenant(t),
        day: this.state.day,
        timeLabel,
        replyText: wasLate
          ? `Halo ${t.name}, penagihan ulang tunggakan sewa Kamar ${room.id} sebesar ${formatRupiah(totalPaid)} (termasuk denda keterlambatan) ya.`
          : `Halo ${t.name}, pengingat tagihan kos bulanan Kamar ${room.id} sebesar ${formatRupiah(rent)} ya.`,
        text: `Siap Juragan! Barusan sudah saya transfer ${formatRupiah(totalPaid)} ke rekening m-Banking Juragan ya. Terima kasih 🙏`,
        read: true,
        isReminder: true,
      });

      sfx.playCash();
      this.world.spawnRoomFeedback(roomIndex, 'cash');
      this.toast(`Transfer masuk +${formatRupiah(totalPaid)} dari ${t.name} (K.${room.id})! Cek di m-Banking.`);
      this.syncAndSave();
      this.phone.refresh(this.state);
      return;
    }

    // Tenant already paid — only allow friendly schedule reminder within 2 days of due date, once per cycle
    const billDay = t.nextBillDay ?? this.state.day;
    if (billDay - this.state.day > 2) return;
    if (t.lastScheduleReminderBillDay === billDay) return;
    t.lastScheduleReminderBillDay = billDay;
    this.state.whatsappMessages.push({
      id: `wa_rem_${Date.now()}_${++this.waMsgSeq}_${room.id}`,
      roomIndex,
      roomId: room.id,
      senderName: t.name,
      senderRole: t.archetypeLabel,
      avatarUrl: this.portraitImageForTenant(t),
      day: this.state.day,
      timeLabel,
      text: `Siap Juragan! Catatan jadwal sewa berikutnya Kamar ${room.id} (${formatRupiah(rent)}/10 hari) sudah saya simpan.`,
      replyText: `Halo ${t.name}, pengingat ramah jadwal tagihan kos Kamar ${room.id} sebesar ${formatRupiah(rent)} untuk jatuh tempo berikutnya ya.`,
      read: true,
      isReminder: true,
    });
    sfx.playBell();
    this.toast(`Pengingat jadwal WA terkirim ke ${t.name} (Kamar ${room.id})!`);
    this.save();
    this.phone.refresh(this.state);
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
    this.elModalBackdrop.classList.add('hidden');
    this.modalOpen = true;
    this.controls.enabled = false;
    this.controls.releasePointerLock();
    // Ensure every speaker's 3D dialogue portrait uses the EXACT same GLB model as in-world!
    const spName = (cfg.speakerName || '').toLowerCase();
    const spRole = (cfg.speakerRole || '').toLowerCase();
    const isPlayerOrObjectDialog =
      spName.startsWith('saklar') ||
      spName.startsWith('pintu') ||
      spName.startsWith('kamar ') ||
      spName.startsWith('kejadian') ||
      spName.startsWith('info') ||
      spName.startsWith('notifikasi') ||
      spName.startsWith('mesin') ||
      spName.startsWith('sapu') ||
      spName.includes('ibu kos') ||
      spName.includes('bapak kos') ||
      spName.includes('juragan') ||
      spRole.includes('saklar') ||
      spRole.includes('insiden') ||
      spRole.includes('juragan') ||
      spName === (this.state.player.name || '').toLowerCase();

    const nonHumanIcon = resolveNonHumanSpeakerIcon(cfg.speakerName || '');
    if (nonHumanIcon) {
      this.dialogue.open({
        ...cfg,
        portrait: undefined,
        portraitImage: cfg.portraitImage ?? makeSpeakerIconDataUrl(nonHumanIcon.emoji, nonHumanIcon.bg),
      });
      return;
    }

    if (!cfg.portrait) {
      this.dialogue.open(cfg);
      return;
    }

    const p = { ...cfg.portrait };
    if (!p.customGlbUrl && !p.isPakRw && !p.isOjol && !p.isIbuKos && !p.isBapakKos) {
      if (isPlayerOrObjectDialog) {
        if (this.state.player.useIbuKosModel || this.state.player.gender === 'female') {
          p.isIbuKos = true;
          p.gender = 'female';
        } else {
          p.isBapakKos = true;
          p.gender = 'male';
        }
      } else if (spName.includes('pak rt') || spName.includes('pak rw') || spName.includes('hendra')) {
        p.isPakRw = true;
      } else if (spName.includes('ojol') || spRole.includes('kurir') || spRole.includes('ojol') || spRole.includes('ojek')) {
        p.isOjol = true;
      } else if (spName.includes('bu dewi') || spRole.includes('warung')) {
        p.customGlbUrl = './models/smooth/bu-dewi.glb';
        p.customGlbHeight = 1.62;
      } else if (spName.includes('kang ujang') || spRole.includes('penjaga kos')) {
        p.customGlbUrl = './models/smooth/montir-staff.glb';
        p.customGlbHeight = 1.7;
      } else if (spName.includes('mbak rini') || spRole.includes('laundry')) {
        p.customGlbUrl = './models/smooth/laundry-staff.glb';
        p.customGlbHeight = 1.62;
      } else {
        const glb = pickDynamicTenantGlb(cfg.speakerName || 'Warga', p.gender === 'female');
        p.customGlbUrl = glb.url;
        p.customGlbHeight = glb.height;
      }
    }
    cfg = { ...cfg, portrait: p };
    const voiceGender = cfg.portrait?.gender === 'female' ? 'female' : 'male';
    const voiceMood = cfg.speakerRole?.toLowerCase().includes('keluhan')
      ? 'angry'
      : cfg.speakerRole?.toLowerCase().includes('saklar')
        ? 'neutral'
        : 'happy';
    if (!cfg.speakerName.startsWith('Saklar')) {
      sfx.playNpcVoice(voiceGender, voiceMood);
    }
    this.dialogue.open({
      ...cfg,
      onClose: () => {
        this.modalOpen = false;
        this.world.setTalkingStreetNpc(null);
        this.world.setTalkingTenantRoom(null);
        if (this.started) this.controls.enabled = true;
        cfg.onClose?.();
      },
    });
  }

  private openQuickRepairMinigame(
    title: string,
    desc: string,
    onDone: (perfect?: boolean) => void
  ) {
    let progress = 0;
    let perfectHits = 0;
    let pos = 10;
    let dir = 1;
    let rafId = 0;
    let lastTs = performance.now();
    let finished = false;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    };

    this.openModal(
      title,
      `
        <div style="font-size:12px;color:#44403c;margin-bottom:6px;line-height:1.35;">${desc}</div>
        <div style="font-size:11.5px;color:#15803d;font-weight:700;margin-bottom:4px;text-align:center;">
          Ketuk tepat saat jarum di <strong>Zona Hijau</strong> (+0,04★ Rating)!
        </div>
        <div id="repair-track" style="position:relative;height:30px;border-radius:999px;background:#cbd5e1;overflow:hidden;border:2px solid #94a3b8;margin-bottom:6px;">
          <div style="position:absolute;left:35%;width:30%;top:0;bottom:0;background:rgba(34,197,94,0.55);border-left:2px solid #15803d;border-right:2px solid #15803d;"></div>
          <div id="repair-needle" style="position:absolute;left:0;top:2px;bottom:2px;width:10px;border-radius:5px;background:#dc2626;box-shadow:0 0 6px rgba(220,38,38,0.8);will-change:transform;transform:translate3d(20px,0,0);"></div>
        </div>
        <div style="background:#e2e8f0;border-radius:999px;height:10px;overflow:hidden;margin-bottom:6px;">
          <div id="repair-bar-fill" style="height:100%;width:0%;background:linear-gradient(90deg,#f59e0b,#22c55e);transition:width 0.14s;"></div>
        </div>
        <div id="repair-feedback" style="text-align:center;font-size:11.5px;font-weight:700;min-height:16px;color:#0f766e;margin-bottom:6px;"></div>
        <div class="btn-row" style="gap:6px;">
          <button id="btn-repair-tap" class="btn-success" style="flex:1;font-size:13.5px;padding:9px 10px;">
            Kerjakan Sekarang! (0%)
          </button>
          ${
            this.state.staffHired
              ? `<button id="btn-repair-skip" class="btn-secondary" style="font-size:12px;padding:9px 10px;">Serahkan Kang Ujang</button>`
              : ''
          }
        </div>
      `
    );

    const track = document.getElementById('repair-track') as HTMLElement | null;
    const needle = document.getElementById('repair-needle') as HTMLElement | null;
    const bar = document.getElementById('repair-bar-fill') as HTMLElement | null;
    const fb = document.getElementById('repair-feedback') as HTMLElement | null;
    const btn = document.getElementById('btn-repair-tap') as HTMLButtonElement | null;
    const skipBtn = document.getElementById('btn-repair-skip') as HTMLButtonElement | null;
    const trackW = Math.max(120, (track?.clientWidth || 260) - 8);

    const tick = (now: number) => {
      if (finished || !this.modalOpen || !needle) {
        cleanup();
        return;
      }
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      pos += dir * dt * 112;
      if (pos >= 96) {
        pos = 96;
        dir = -1;
      } else if (pos <= 4) {
        pos = 4;
        dir = 1;
      }
      const curTrackW = Math.max(120, (track?.clientWidth || trackW || 260) - 10);
      needle.style.transform = `translate3d(${((pos / 100) * curTrackW).toFixed(1)}px,0,0)`;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    const finishAction = (isPerfect: boolean) => {
      if (finished) return;
      finished = true;
      cleanup();
      this.closeModal();
      this.recordWeeklyProgress('repair_or_clean', 1);
      if (isPerfect) {
        this.clampRating(0.04);
      }
      onDone(isPerfect);
    };

    btn?.addEventListener('click', () => {
      const inZone = pos >= 36 && pos <= 64;
      if (inZone) {
        progress += 50;
        perfectHits += 1;
        sfx.playCash();
        if (fb) {
          fb.style.color = '#15803d';
          fb.textContent = 'PAS SEMPURNA! Kerja super rapi!';
        }
      } else {
        progress += 34;
        sfx.playClick();
        if (fb) {
          fb.style.color = '#b45309';
          fb.textContent = 'Lumayan! Coba pas di zona hijau ya.';
        }
      }
      const pct = Math.min(100, Math.round(progress));
      if (bar) bar.style.width = `${pct}%`;
      if (btn) btn.textContent = `Kerjakan Sekarang! (${pct}%)`;
      if (progress >= 100) {
        finishAction(perfectHits >= 2);
      }
    });

    skipBtn?.addEventListener('click', () => {
      sfx.playClick();
      finishAction(false);
    });
  }

  private enterPhotoMode() {
    document.body.classList.add('photo-mode');
    document.getElementById('btn-exit-photo-mode')?.remove();
    const exitBtn = document.createElement('button');
    exitBtn.id = 'btn-exit-photo-mode';
    exitBtn.textContent = 'Keluar Mode Foto';
    exitBtn.style.cssText =
      'position:fixed;bottom:18px;right:18px;z-index:9999;padding:10px 16px;border-radius:999px;border:none;background:rgba(15,23,42,0.82);color:#fff;font-weight:700;font-size:13px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,0.35);';
    exitBtn.addEventListener('click', () => {
      sfx.playClick();
      document.body.classList.remove('photo-mode');
      exitBtn.remove();
    });
    document.body.appendChild(exitBtn);
    this.toast('Mode Foto aktif! Putar kamera & ambil screenshot hasil dekorasi kosmu.');
  }

  private openModal(title: string, html: string) {
    this.dialogue.close(true);
    if (!this.modalOpen && document.activeElement instanceof HTMLElement) {
      this.lastFocusedBeforeModal = document.activeElement;
    }
    this.modalOpen = true;
    this.controls.enabled = false;
    this.controls.releasePointerLock();
    this.elModalTitle.textContent = title;
    this.elModalBody.innerHTML = html;
    this.elModalBack?.classList.toggle('hidden', !this.modalBackToPause);
    this.elModalBackdrop.classList.remove('hidden');
    const closeBtn = document.getElementById('modal-close');
    if (closeBtn instanceof HTMLElement) closeBtn.focus({ preventScroll: true });
  }

  private closeModal() {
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
      this.controls.enabled = true;
    }
  }

  private performInteraction(target: InteractableInfo) {
    switch (target.kind) {
      case 'bath_door': {
        const roomIdx = target.roomIndex!;
        const room = this.state.rooms[roomIdx];
        if (!room.bathDoorOpen) {
          this.requestTenantRoomPermission(roomIdx, 'membuka & cek kamar mandi (WC)', () => {
            room.bathDoorOpen = true;
            sfx.playDoor(true);
            this.syncAndSave();
          });
        } else {
          room.bathDoorOpen = false;
          sfx.playDoor(false);
          this.syncAndSave();
        }
        break;
      }
      case 'door': {
        const room = this.state.rooms[target.roomIndex!];
        if (!room) break;
        const isOutsideRoom = this.controls.playerPos.z > -3.55;
        const carryingKresekForThisRoom = Boolean(
          this.state.buDewiOrder &&
            this.state.buDewiOrder.pickedUp &&
            !this.state.buDewiOrder.placedAtDoor &&
            this.state.buDewiOrder.roomIndex === target.roomIndex
        );
        if (carryingKresekForThisRoom && isOutsideRoom && this.state.buDewiOrder) {
          const bdOrder = this.state.buDewiOrder;
          const act = room.tenant?.activity || 'in_room';
          if (!room.doorOpen) {
            sfx.playClick();
            this.openModal(
              `🛍️ Antar ${bdOrder.itemLabel} — Kamar ${room.id}`,
              `
                <div class="dialog-bubble">
                  <strong>${bdOrder.tenantName} (Kamar ${room.id})</strong>
                  <p style="margin:6px 0 0;font-size:13.5px;">
                    ${
                      act === 'sleeping'
                        ? `${bdOrder.tenantName} sedang tidur & pintu terkunci. Taruh kresek makanannya di depan pintu — nanti pas bangun langsung dia ambil sendiri & kirim WA makasih.`
                        : act !== 'in_room'
                        ? `${bdOrder.tenantName} sedang tidak di kamar & pintu terkunci. Taruh kresek makanannya di depan pintu — nanti langsung dia ambil sendiri & kirim WA makasih!`
                        : `Pintu Kamar ${room.id} tertutup. Taruh kresek di depan pintu (nanti dia langsung ambil sendiri) atau ketuk pintu dulu?`
                    }
                  </p>
                </div>
                <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
                  <button class="btn-success" id="btn-drop-kresek-door">🛍️ Taruh Kresek di Depan Pintu Kamar ${room.id}</button>
                  ${
                    act === 'in_room'
                      ? `<button class="btn-secondary" id="btn-open-door-kresek">🚪 Ketuk &amp; Buka Pintu Kamar</button>`
                      : ''
                  }
                </div>
              `
            );
            document.getElementById('btn-drop-kresek-door')?.addEventListener('click', () => {
              bdOrder.placedAtDoor = true;
              bdOrder.notifiedViaWa = true;
              sfx.playPlace();
              this.world.playPlayerGesture('repair', 0.8);
              this.closeModal();
              const isAwakeHere = room.tenant && room.tenant.activity !== 'sleeping' && room.tenant.activity !== 'out';
              this.toast(
                isAwakeHere
                  ? `Kresek ${bdOrder.itemLabel} ditaruh rapi di depan pintu Kamar ${room.id}! ${bdOrder.tenantName} langsung ambil sendiri & kirim WA makasih.`
                  : `Kresek ${bdOrder.itemLabel} ditaruh rapi di depan pintu Kamar ${room.id}! Begitu ${bdOrder.tenantName} bangun/pulang, langsung dia ambil sendiri & kirim WA makasih.`
              );
              this.syncAndSave();
              if (isAwakeHere) this.refreshTenantActivities();
            });
            document.getElementById('btn-open-door-kresek')?.addEventListener('click', () => {
              room.doorOpen = true;
              sfx.playDoor(true);
              this.closeModal();
              this.syncAndSave();
            });
            return;
          }
        }

        const carryingForThisRoom = Boolean(
          this.state.ojolOrder?.active &&
            this.state.ojolOrder.pickedUp &&
            !this.state.ojolOrder.placedAtDoor &&
            this.state.ojolOrder.roomIndex === target.roomIndex
        );
        if (carryingForThisRoom && isOutsideRoom) {
          const order = this.state.ojolOrder;
          const act = room.tenant?.activity || 'in_room';
          const isLockedOrAway = !room.doorOpen && (act === 'sleeping' || act === 'out' || !room.tenant);
          if (isLockedOrAway || !room.doorOpen) {
            sfx.playClick();
            this.openModal(
              `📦 Antar ${order.itemLabel} — Kamar ${room.id}`,
              `
                <div class="dialog-bubble">
                  <strong>${order.tenantName} (Kamar ${room.id})</strong>
                  <p style="margin:6px 0 0;font-size:13.5px;">
                    ${
                      act === 'sleeping'
                        ? `${order.tenantName} sedang tidur & pintu terkunci. Taruh paketnya di depan pintu — nanti pas bangun langsung dia ambil sendiri & kirim WA makasih.`
                        : act !== 'in_room'
                        ? `${order.tenantName} sedang tidak di kamar & pintu terkunci. Taruh paketnya di depan pintu — nanti langsung dia ambil sendiri & kirim WA makasih!`
                        : `Pintu Kamar ${room.id} tertutup. Taruh paket di depan pintu (nanti dia langsung ambil sendiri) atau ketuk pintu dulu?`
                    }
                  </p>
                </div>
                <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
                  <button class="btn-success" id="btn-drop-pkg-door">📦 Taruh di Depan Pintu Kamar ${room.id}</button>
                  ${
                    act === 'in_room'
                      ? `<button class="btn-secondary" id="btn-open-door-pkg">🚪 Ketuk &amp; Buka Pintu Kamar</button>`
                      : ''
                  }
                </div>
              `
            );
            document.getElementById('btn-drop-pkg-door')?.addEventListener('click', () => {
              order.placedAtDoor = true;
              order.notifiedViaWa = true;
              sfx.playPlace();
              this.world.playPlayerGesture('repair', 0.8);
              this.closeModal();
              const isAwakeHere = room.tenant && room.tenant.activity !== 'sleeping' && room.tenant.activity !== 'out';
              this.toast(
                isAwakeHere
                  ? `Paket ditaruh rapi di depan pintu Kamar ${room.id}! ${order.tenantName} langsung ambil sendiri & kirim WA makasih.`
                  : `Paket ditaruh rapi di depan pintu Kamar ${room.id}! Begitu ${order.tenantName} bangun/pulang, langsung dia ambil sendiri & kirim WA makasih.`
              );
              this.syncAndSave();
              if (isAwakeHere) this.refreshTenantActivities();
            });
            document.getElementById('btn-open-door-pkg')?.addEventListener('click', () => {
              this.closeModal();
              room.doorOpen = true;
              sfx.playDoor(true);
              this.syncAndSave();
            });
            break;
          }
        }
        if (!room.doorOpen && room.tenant && isOutsideRoom) {
          const t = room.tenant;
          const act = t.activity || 'in_room';
          const hasLampRepairRequest = Boolean(
            room.lampBroken ||
              (t.complaint && !t.complaint.resolved && t.complaint.kind === 'mati_lampu')
          );
          if (hasLampRepairRequest && act !== 'in_room') {
            room.doorOpen = true;
            sfx.playDoor(true);
            this.toast(`🔑 Masuk pakai kunci cadangan — ${t.name} minta benerin lampu Kamar ${room.id}.`);
            this.syncAndSave();
            break;
          }
          sfx.playKnock();
          this.world.playPlayerGesture('knock', 1.0);
          if (act === 'sleeping') {
            // Do NOT wake sleeping tenants — let them rest peacefully!
            sfx.playClick();
            this.toast(`Zzz... ${t.name} sedang tidur pulas di Kamar ${room.id}. Biarkan istirahat dulu ya, jangan dibangunkan!`);
            break;
          }
          if (act !== 'in_room') {
            // Occupied room is locked whenever tenant is away or hanging out outside (all blocks)
            sfx.playAlert();
            this.toast(
              `🔒 Kamar ${room.id} dikunci — ${t.name} sedang tidak ada di kamar. Tidak bisa masuk tanpa penghuni (kecuali ada WA minta benerin lampu).`,
              'warn'
            );
            break;
          }
          if (act === 'in_room') {
            // Ask polite permission before entering an occupied room while tenant is awake!
            sfx.playClick();
            this.openRpgDialogue({
              speakerName: `Pintu Kamar ${room.id}`,
              speakerRole: `${t.name} sedang bersantai di kasur`,
              text: `Tok tok tok... "Permisi ${t.name}, boleh saya masuk ke Kamar ${room.id} sebentar?"`,
              portrait: this.portraitForTenant(t, target.roomIndex!),
              portraitImage: this.portraitImageForTenant(t),
              choices: [
                {
                  label: `Minta Izin Masuk ke Kamar ${room.id}`,
                  sublabel: `${t.name} akan mempersilakan masuk & berdiri menghadapmu`,
                  tone: 'primary',
                  onSelect: () => {
                    room.doorOpen = true;
                    room.invitedIn = true;
                    sfx.playDoor(true);
                    this.world.playTenantGesture(target.roomIndex!, 'wave', 1.2);
                    this.toast(`${t.name}: "Eh iya Juragan, silakan masuk aja!"`);
                    this.syncAndSave();
                    this.closeModal();
                  },
                },
                {
                  label: 'Nanti aja deh (tidak jadi masuk)',
                  onSelect: () => {
                    sfx.playClick();
                    this.closeModal();
                  },
                },
              ],
            });
            break;
          }
        }
        room.doorOpen = !room.doorOpen;
        if (!room.doorOpen) room.invitedIn = false;
        sfx.playDoor(room.doorOpen);
        this.syncAndSave();
        break;
      }
      case 'trash': {
        const spot = this.state.trashSpots.find((t) => t.id === target.trashId);
        if (spot && spot.active) {
          spot.active = false;
          this.state.money += 15_000;
          this.state.totalEarned += 15_000;
          this.clampRating(0.08);
          sfx.playSweep();
          this.world.playPlayerGesture('repair', 0.95);
          this.world.setPlayerHandProp('broom', 1.6);
          this.world.spawnPlayerFeedback('dust');
          this.toast('Sampah bersih! Dapat bonus kebersihan +Rp 15.000');
          this.syncAndSave();
        }
        break;
      }
      case 'future_lot_sale': {
        sfx.playClick();
        this.modalOpen = true;
        this.controls.enabled = false;
        this.dialogue.open({
          speakerName: 'Papan Tanah Dijual — Lahan Ekspansi',
          speakerRole: 'Segera Hadir',
          text: 'Lahan ekspansi ini masih disiapkan. Tunggu upgrade berikutnya yaaaa!',
          choices: [
            {
              label: 'Oke, Siap!',
              tone: 'primary' as const,
              onSelect: () => {
                this.dialogue.close();
                this.modalOpen = false;
                this.controls.enabled = true;
              },
            },
          ],
          onClose: () => {
            this.modalOpen = false;
            this.controls.enabled = true;
          },
        });
        break;
      }
      case 'adjacent_lot_sale': {
        if (this.state.upgrades.lahan_baru) break;
        const blockARooms = this.state.rooms.filter((r) => r.block === 'A');
        const blockAOccupied = blockARooms.filter((r) => r.tenant !== null).length;
        const blockBUnlocked =
          Boolean(this.state.upgrades.lantai_2) &&
          blockARooms.length >= 6 &&
          blockAOccupied >= blockARooms.length;
        if (!blockBUnlocked) {
          sfx.playClick();
          this.modalOpen = true;
          this.controls.enabled = false;
          const lt2Status = this.state.upgrades.lantai_2 ? '✓ Sudah dibangun' : '✗ Belum dibangun (HP → Toko Online → Renovasi → Ekspansi)';
          const roomTarget = this.state.upgrades.lantai_2 ? blockARooms.length : 6;
          const roomStatus = `${blockAOccupied}/${roomTarget} kamar terisi`;
          this.dialogue.open({
            speakerName: 'Papan Tanah Dijual — Lahan Sebelah',
            speakerRole: 'Belum Terbuka',
            text:
              `Lahan Kos Blok B belum bisa dibeli sekarang.\n\n` +
              `Untuk membuka pembelian lahan ini, selesaikan dulu:\n` +
              `• Bangun Kos Blok A Lantai 2: ${lt2Status}\n` +
              `• Penuhi semua kamar Kos Blok A: ${roomStatus}`,
            choices: [
              {
                label: 'Oke, Mengerti',
                tone: 'primary' as const,
                onSelect: () => {
                  this.dialogue.close();
                  this.modalOpen = false;
                  this.controls.enabled = true;
                },
              },
            ],
            onClose: () => {
              this.modalOpen = false;
              this.controls.enabled = true;
            },
          });
          break;
        }
        const upg = GLOBAL_UPGRADES.find((u) => u.id === 'lahan_baru');
        if (!upg) break;
        const canAfford = this.state.money >= upg.price;
        sfx.playClick();
        this.modalOpen = true;
        this.controls.enabled = false;
        this.dialogue.open({
          speakerName: 'Papan Tanah Dijual — Lahan Sebelah',
          speakerRole: 'Ekspansi Kos Blok B',
          text:
            `Lahan strategis tepat di sebelah kanan kosmu! Harga ${formatRupiah(upg.price)}. ` +
            `Langsung bangun Kos Blok B (+3 kamar VIP 301–303, +${upg.ratingBonus.toFixed(2)} Rating) dan membuka Usaha Sampingan Laundry/Warung serta Kolam Mewah.` +
            (canAfford
              ? `\n\nSaldo saat ini: ${formatRupiah(this.state.money)}. Siap beli lahan sekarang?`
              : `\n\nSaldo saat ini ${formatRupiah(this.state.money)} (kurang ${formatRupiah(upg.price - this.state.money)}). Kamu bisa menabung dulu atau cek pinjaman di m-Banking.`),
          choices: [
            ...(canAfford
              ? [
                  {
                    label: `Beli Lahan & Bangun Blok B (${formatRupiah(upg.price)})`,
                    tone: 'primary' as const,
                    onSelect: () => {
                      this.dialogue.close();
                      this.modalOpen = false;
                      this.controls.enabled = true;
                      if (this.state.upgrades.lahan_baru || this.state.money < upg.price) return;
                      this.state.money -= upg.price;
                      this.state.upgrades.lahan_baru = true;
                      this.clampRating(upg.ratingBonus);
                      this.logBankTx(`Renovasi: ${upg.name}`, -upg.price, 'belanja');
                      if (!this.state.rooms.some((r) => r.id === 301)) {
                        this.state.rooms.push(
                          createRoom(301, 1, 'B', false, false),
                          createRoom(302, 1, 'B', false, false),
                          createRoom(303, 1, 'B', false, false)
                        );
                      }
                      this.ensureRoomsAligned();
                      this.syncAndSave();
                      this.triggerExpansionConstruction('lahan_baru', upg.name);
                    },
                  },
                ]
              : [
                  {
                    label: 'Buka m-Banking → Pinjaman',
                    tone: 'primary' as const,
                    onSelect: () => {
                      this.dialogue.close();
                      this.modalOpen = false;
                      this.controls.enabled = true;
                      this.openPhone('bank');
                    },
                  },
                ]),
            {
              label: 'Nanti Dulu',
              tone: 'default' as const,
              onSelect: () => {
                this.dialogue.close();
                this.modalOpen = false;
                this.controls.enabled = true;
              },
            },
          ],
          onClose: () => {
            this.modalOpen = false;
            this.controls.enabled = true;
          },
        });
        break;
      }
      case 'banner_kos': {
        const bannerUnlocked = this.state.tenantsServed > 0 || this.state.rooms.some((r) => r.tenant !== null);
        if (!bannerUnlocked) {
          sfx.playClick();
          this.toast('Terima penghuni kos pertama dulu, baru misi pasang plang "TERIMA KOS" terbuka!');
          break;
        }
        if (!this.state.rooms.some((r) => !r.tenant)) {
          sfx.playClick();
          this.toast('Semua kamar sudah penuh! Spanduk "TERIMA KOS" baru perlu dipasang saat ada kamar kosong.');
          break;
        }
        if (this.state.bannerInstalled) {
          sfx.playClick();
          this.toast('Spanduk "TERIMA KOS" sudah terpasang rapi — calon penghuni makin cepat datang!');
          break;
        }
        this.state.bannerInstalled = true;
        const firstTimeBanner = this.state.tenantsServed === 0;
        if (firstTimeBanner) this.clampRating(0.05);
        sfx.playRepair();
        this.world.playPlayerGesture('celebrate', 1.0);
        this.world.spawnPlayerFeedback('sparkle');
        if (!this.state.prospectiveTenant && this.state.rooms.some((r) => !r.tenant && r.floor === 1 && (r.block ?? 'A') === 'A')) {
          this.scheduleFirstProspectiveAfterLamp();
        }
        this.toast(
          firstTimeBanner
            ? 'Spanduk "TERIMA KOS" terpasang! Calon penghuni segera berdatangan (+0.05 Rating)!'
            : 'Spanduk "TERIMA KOS" dipasang lagi! Calon penyewa makin cepat berdatangan.'
        );
        this.syncAndSave();
        break;
      }
      case 'yard_chore': {
        const chores = this.ensureDailyChores();
        const isMorning = this.state.timeOfDay < 14;
        const activeYardTrash = this.state.trashSpots.filter((s) => s.active);
        const routineDone = isMorning ? chores.sweptMorning : chores.wateredAfternoon;
        if (routineDone && activeYardTrash.length === 0) {
          sfx.playClick();
          this.toast(
            isMorning
              ? 'Halaman pagi sudah disapu bersih! Nanti sore (≥14.00) bisa siram tanaman.'
              : 'Tanaman & teras sore sudah rapi! Besok pagi bisa sapu halaman lagi.'
          );
          break;
        }
        if (routineDone && activeYardTrash.length > 0) {
          const trashPay = activeYardTrash.length * 15_000;
          this.openQuickRepairMinigame(
            `🧹 Sapu ${activeYardTrash.length} Sampah Halaman & Teras`,
            `Ketuk 3× untuk menyapu bersih ${activeYardTrash.length} tumpukan sampah di halaman & depan kamar (+${formatRupiah(trashPay)})!`,
            () => {
              let cleared = 0;
              for (const s of this.state.trashSpots) {
                if (s.active) {
                  s.active = false;
                  cleared++;
                }
              }
              if (cleared > 0) {
                const pay = cleared * 15_000;
                this.state.money += pay;
                this.state.totalEarned += pay;
                this.logBankTx(`Sapu ${cleared} Sampah Halaman`, pay, 'lainnya');
                this.clampRating(0.05 * cleared, 'cleanliness');
                sfx.playSweep();
                this.world.playPlayerGesture('repair', 1.0);
                this.world.setPlayerHandProp('broom', 1.8);
                this.world.spawnPlayerFeedback('sparkle');
                this.toast(`Semua ${cleared} sampah halaman disapu bersih! +${formatRupiah(pay)}.`);
                this.syncAndSave();
              }
            }
          );
          break;
        }
        const chorePay = this.scaleRewardByLevel(2_500);
        const coinPay = this.scaleRewardByLevel(2_500);
        this.openQuickRepairMinigame(
          isMorning ? '🧹 Sapu Halaman Pagi' : '🌿 Siram Tanaman & Rapikan Teras',
          isMorning
            ? `Ketuk 3× untuk menyapu daun, debu & sampah di halaman pagi (+${formatRupiah(chorePay)} & +0,08★ Rating)!`
            : `Ketuk 3× untuk menyiram tanaman, merapikan teras & bersihkan sampah halaman (+${formatRupiah(chorePay)} & +0,08★ Rating)!`,
          () => {
            if (isMorning) chores.sweptMorning = true;
            else chores.wateredAfternoon = true;
            let clearedYard = 0;
            for (const s of this.state.trashSpots) {
              if (s.active) {
                s.active = false;
                clearedYard++;
              }
            }
            const luckyCoin = isMorning && Math.random() < 0.3;
            const trashBonus = clearedYard * 15_000;
            const reward = chorePay + (luckyCoin ? coinPay : 0) + trashBonus;
            this.state.money += reward;
            this.state.totalEarned += reward;
            this.logBankTx(
              luckyCoin
                ? 'Kebersihan Pagi + Rezeki Koin Halaman'
                : isMorning
                  ? 'Bonus Kebersihan Pagi'
                  : 'Bonus Perawatan Teras Sore',
              reward,
              'lainnya'
            );
            this.clampRating(0.08 + clearedYard * 0.04, 'cleanliness');
            if (luckyCoin) {
              this.toast(`Rezeki pagi! Ketemu uang koin di halaman (+${formatRupiah(coinPay)} ekstra)!`);
            }
            this.recordDailyActivity();
            for (const r of this.state.rooms) {
              if (r.tenant) this.adjustTenantSatisfaction(r.tenant, 3);
            }
            sfx.playSweep();
            this.world.playPlayerGesture('repair', 1.0);
            this.world.setPlayerHandProp(isMorning ? 'broom' : 'watering', 1.8);
            this.world.spawnPlayerFeedback('sparkle');
            const trashNote = clearedYard > 0 ? ` (${clearedYard} sampah halaman ikut bersih!)` : '';
            this.toast(
              isMorning
                ? `Halaman kinclong!${trashNote} +${formatRupiah(reward)}, +0,08★ Rating & semua penghuni makin betah!`
                : `Tanaman segar & teras rapi!${trashNote} +${formatRupiah(reward)}, +0,08★ Rating & kepuasan penghuni naik!`
            );
            this.syncAndSave();
          }
        );
        break;
      }
      case 'dispenser_galon': {
        const chores = this.ensureDailyChores();
        const galonSold = chores.galonSoldCount ?? 0;
        const tokenSold = chores.tokenSoldCount ?? 0;
        const galonStock = this.state.galonStock ?? (this.state.galonStock = 2);
        const tokenQuota = this.state.tokenQuota ?? (this.state.tokenQuota = 2);
        const occupiedCount = this.state.rooms.filter((r) => Boolean(r.tenant)).length;
        const galonPay = Math.min(30_000, occupiedCount * 5_000);
        const canRefillCommunal = !chores.galonRefilled && occupiedCount > 0 && (galonStock > 0 || Boolean(this.state.testMode));
        const galonSellPrice = 22_000; // Harga realistis galon Rp 22rb (modal Rp 14rb -> untung Rp 8rb/galon)
        const galonRestockCost = this.state.testMode ? 0 : 70_000; // 5 galon @ Rp 14rb
        const tokenSellPrice = 25_000; // Token PLN 20rb + admin Rp 5rb -> untung bersih Rp 5rb/transaksi
        const tokenRestockCost = this.state.testMode ? 0 : 100_000; // 5 kuota token 20rb @ Rp 20rb
        this.openModal(
          '💧 Kios Teras: Galon & Token Listrik',
          `
          <p class="modal-desc">Kulakan stok <b>Galon</b> &amp; <b>Kuota Agen Token PLN</b> dulu, lalu layani anak kos &amp; warga untuk pemasukan harian!</p>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;padding:8px 10px;background:#f8fafc;border-radius:10px;border:1px solid #e2e8f0;font-size:12px;">
            <div>🧊 Stok Galon: <b>${galonStock} galon</b></div>
            <div>⚡ Kuota Token: <b>${tokenQuota} transaksi</b></div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">
            <button id="btn-kios-refill" class="btn-primary" ${canRefillCommunal ? '' : 'disabled style="opacity:0.55;"'}>
              ${
                chores.galonRefilled
                  ? '✓ Galon Bersama Hari Ini Sudah Penuh'
                  : occupiedCount === 0
                    ? '💧 Isi Galon Bersama (Menunggu ada penghuni kos)'
                    : galonStock <= 0 && !this.state.testMode
                      ? '💧 Isi Galon Bersama (Butuh 1 stok galon — Kulakan dulu)'
                      : `💧 Isi Ulang Galon Bersama (${occupiedCount} penghuni · +${formatRupiah(galonPay)} · −1 stok · +0,06★)`
              }
            </button>
            <div style="display:flex;gap:6px;">
              <button id="btn-kios-buy-galon" class="btn-primary" style="flex:1;background:#0f766e;font-size:12px;">
                🛒 Kulakan +5 Galon (${galonRestockCost === 0 ? 'GRATIS' : formatRupiah(galonRestockCost)})
              </button>
              <button id="btn-kios-buy-token" class="btn-primary" style="flex:1;background:#7c3aed;font-size:12px;">
                🛒 Isi +5 Kuota Token (${tokenRestockCost === 0 ? 'GRATIS' : formatRupiah(tokenRestockCost)})
              </button>
            </div>
            <button id="btn-kios-galon" class="btn-primary" style="background:linear-gradient(135deg,#0284c7,#0369a1);${galonSold >= 4 || galonStock <= 0 ? 'opacity:0.55;' : ''}" ${galonSold >= 4 || galonStock <= 0 ? 'disabled' : ''}>
              ${
                galonSold >= 4
                  ? '✓ Pembeli Galon Hari Ini Selesai (4/4)'
                  : galonStock <= 0
                    ? '🧊 Stok Galon Habis — Kulakan Dulu!'
                    : `🧊 Jual 1 Galon (${galonSold}/4 · Terima ${formatRupiah(galonSellPrice)} · −1 stok · −8⚡)`
              }
            </button>
            <button id="btn-kios-token" class="btn-primary" style="background:linear-gradient(135deg,#d97706,#b45309);${tokenSold >= 4 || tokenQuota <= 0 ? 'opacity:0.55;' : ''}" ${tokenSold >= 4 || tokenQuota <= 0 ? 'disabled' : ''}>
              ${
                tokenSold >= 4
                  ? '✓ Pembeli Token PLN Hari Ini Selesai (4/4)'
                  : tokenQuota <= 0
                    ? '⚡ Kuota Token Habis — Isi Saldo Agen Dulu!'
                    : `⚡ Jual 1 Token PLN (${tokenSold}/4 · Terima ${formatRupiah(tokenSellPrice)} · −1 kuota · −6⚡)`
              }
            </button>
          </div>
          `
        );
        document.getElementById('btn-kios-buy-galon')?.addEventListener('click', () => {
          if (this.state.money < galonRestockCost) {
            sfx.playAlert();
            this.toast(`Saldo belum cukup ${formatRupiah(galonRestockCost)} untuk kulakan galon!`, 'warn');
            return;
          }
          this.state.money -= galonRestockCost;
          this.state.galonStock = (this.state.galonStock ?? 0) + 5;
          if (galonRestockCost > 0) this.logBankTx('Kulakan 5 Galon Air Minum (Kios Teras)', -galonRestockCost, 'belanja');
          sfx.playCash();
          this.toast(`Stok +5 galon masuk! Total stok sekarang: ${this.state.galonStock} galon.`);
          this.syncAndSave();
          this.performInteraction(target);
        });
        document.getElementById('btn-kios-buy-token')?.addEventListener('click', () => {
          if (this.state.money < tokenRestockCost) {
            sfx.playAlert();
            this.toast(`Saldo belum cukup ${formatRupiah(tokenRestockCost)} untuk isi kuota token!`, 'warn');
            return;
          }
          this.state.money -= tokenRestockCost;
          this.state.tokenQuota = (this.state.tokenQuota ?? 0) + 5;
          if (tokenRestockCost > 0) this.logBankTx('Isi Saldo Agen 5 Kuota Token PLN', -tokenRestockCost, 'belanja');
          sfx.playCash();
          this.toast(`Kuota +5 token PLN aktif! Total kuota sekarang: ${this.state.tokenQuota} transaksi.`);
          this.syncAndSave();
          this.performInteraction(target);
        });
        document.getElementById('btn-kios-refill')?.addEventListener('click', () => {
          if (!canRefillCommunal) return;
          this.closeModal();
          this.openQuickRepairMinigame(
            '💧 Isi Ulang Galon Bersama',
            `Ketuk saat jarum di zona hijau untuk ganti galon bersama (+${formatRupiah(galonPay)} & +0,06★ Rating)!`,
            () => {
              chores.galonRefilled = true;
              if (!this.state.testMode) {
                this.state.galonStock = Math.max(0, (this.state.galonStock ?? 0) - 1);
              }
              this.state.money += galonPay;
              this.state.totalEarned += galonPay;
              this.logBankTx('Iuran Galon Air Minum Bersama', galonPay, 'lainnya');
              this.clampRating(0.06, 'satisfaction');
              this.recordDailyActivity();
              for (const r of this.state.rooms) {
                if (r.tenant) this.adjustTenantSatisfaction(r.tenant, 4);
              }
              sfx.playCash();
              this.world.playPlayerGesture('celebrate', 0.9);
              this.world.spawnPlayerFeedback('cash');
              this.toast(`Galon terpasang! Terima iuran +${formatRupiah(galonPay)} & +0,06★ Rating.`);
              this.syncAndSave();
            }
          );
        });
        document.getElementById('btn-kios-galon')?.addEventListener('click', () => {
          if ((this.state.galonStock ?? 0) <= 0) {
            sfx.playAlert();
            this.toast('Stok galon habis! Kulakan dulu di tombol hijau ya.', 'warn');
            return;
          }
          if ((this.state.energy ?? 100) < 8) {
            sfx.playAlert();
            this.toast('Energi kurang untuk angkat galon! Ngopi dulu atau istirahat ya.', 'warn');
            return;
          }
          this.spendEnergy(8);
          this.state.galonStock = Math.max(0, (this.state.galonStock ?? 0) - 1);
          chores.galonSoldCount = galonSold + 1;
          this.state.money += galonSellPrice;
          this.state.totalEarned += galonSellPrice;
          this.logBankTx(`Jual Galon Teras (${chores.galonSoldCount}/4)`, galonSellPrice, 'lainnya');
          this.recordDailyActivity();
          sfx.playCash();
          this.world.playPlayerGesture('celebrate', 0.8);
          this.world.spawnPlayerFeedback('cash');
          this.toast(`Laris! Jual 1 galon (+${formatRupiah(galonSellPrice)}, sisa stok ${this.state.galonStock}).`);
          this.syncAndSave();
          this.closeModal();
        });
        document.getElementById('btn-kios-token')?.addEventListener('click', () => {
          if ((this.state.tokenQuota ?? 0) <= 0) {
            sfx.playAlert();
            this.toast('Kuota token PLN habis! Isi saldo agen dulu ya.', 'warn');
            return;
          }
          if ((this.state.energy ?? 100) < 6) {
            sfx.playAlert();
            this.toast('Energi kurang untuk layani token! Ngopi dulu atau istirahat ya.', 'warn');
            return;
          }
          this.spendEnergy(6);
          this.state.tokenQuota = Math.max(0, (this.state.tokenQuota ?? 0) - 1);
          chores.tokenSoldCount = tokenSold + 1;
          this.state.money += tokenSellPrice;
          this.state.totalEarned += tokenSellPrice;
          this.logBankTx(`Jual Token Listrik PLN (${chores.tokenSoldCount}/4)`, tokenSellPrice, 'lainnya');
          this.recordDailyActivity();
          sfx.playCash();
          this.world.playPlayerGesture('nod', 0.8);
          this.world.spawnPlayerFeedback('cash');
          this.toast(`Token PLN terjual (+${formatRupiah(tokenSellPrice)}, sisa kuota ${this.state.tokenQuota}).`);
          this.syncAndSave();
          this.closeModal();
        });
        break;
      }
      case 'wifi': {
        if (this.state.wifiBroken) {
          this.openQuickRepairMinigame(
            'Restart Router WiFi',
            'Ketuk saat jarum di zona hijau untuk merestart router agar internet kos lancar lagi (+0,15★ Rating)!',
            () => {
              this.state.wifiBroken = false;
              this.clampRating(0.15);
              sfx.playRepair();
              this.world.playPlayerGesture('repair', 1.15);
              this.world.spawnPlayerFeedback('sparkle');
              this.toast('Router WiFi lancar lagi! Rating +0,15★ & penghuni kembali tenang.');
              this.syncAndSave();
            }
          );
        } else {
          sfx.playClick();
          this.toast('WiFi lancar jaya! Sinyal hijau semua.');
        }
        break;
      }
      case 'lamp': {
        const room = this.state.rooms[target.roomIndex!];
        const lampComplaint =
          room.tenant?.complaint &&
          !room.tenant.complaint.resolved &&
          room.tenant.complaint.kind === 'mati_lampu'
            ? room.tenant.complaint
            : null;
        const isBroken = Boolean(room.lampBroken || lampComplaint);
        const roomLampOn = room.lampOn !== false;
        const bathLampOn = room.bathLampOn !== false;
        const fanOn = room.fanOn !== false;
        const choices: DialogueChoice[] = [];

        if (isBroken) {
          const cost = lampComplaint?.repairCost ?? 25_000;
          choices.push({
            label: `Perbaiki & Ganti Bohlam Kamar ${room.id} (-${formatRupiah(cost)})`,
            sublabel: 'Lampu kamar rusak/mati — ganti bohlam baru biar terang lagi',
            tone: 'primary',
            onSelect: () => {
              if (this.state.money < cost) {
                sfx.playAlert();
                this.toast(`Uang kurang! Butuh ${formatRupiah(cost)} buat beli bohlam.`, 'danger');
                return;
              }
              this.openQuickRepairMinigame(
                `Pasang Bohlam Kamar ${room.id}`,
                `Pasang bohlam baru (biaya −${formatRupiah(cost)}) supaya kamar terang & nyaman lagi (+0,15★ Rating)!`,
                () => {
                  this.state.money -= cost;
                  room.lampBroken = false;
                  room.lampOn = true;
                  if (lampComplaint) {
                    lampComplaint.resolved = true;
                    ensureStoryProgress(this.state).complaintsResolvedCount += 1;
                  }
                  this.logBankTx(`Ganti Bohlam Kamar ${room.id}`, -cost, 'perbaikan');
                  this.clampRating(0.15);
                  sfx.playRepair();
                  this.world.playPlayerGesture('repair', 1.1);
                  this.world.spawnRoomFeedback(target.roomIndex!, 'sparkle');
                  this.toast(`Bohlam Kamar ${room.id} menyala terang (−${formatRupiah(cost)}, +0,15★ Rating)!`);
                  this.syncAndSave();
                  this.scheduleFirstProspectiveAfterLamp();
                }
              );
            },
          });
        } else {
          choices.push({
            label: roomLampOn ? `Matikan Lampu Kamar ${room.id}` : `Nyalakan Lampu Kamar ${room.id}`,
            sublabel: roomLampOn ? 'Saat ini: MENYALA' : 'Saat ini: MATI',
            tone: roomLampOn ? 'default' : 'primary',
            onSelect: () => {
              this.closeModal();
              this.requestTenantRoomPermission(
                target.roomIndex!,
                roomLampOn ? 'mematikan lampu kamar' : 'menyalakan lampu kamar',
                () => {
                  room.lampOn = !roomLampOn;
                  sfx.playSwitch(room.lampOn);
                  this.toast(room.lampOn ? `Lampu Kamar ${room.id} dinyalakan.` : `Lampu Kamar ${room.id} dimatikan.`);
                  this.syncAndSave();
                }
              );
            },
          });
        }

        if (room.furniture.kipas) {
          choices.push({
            label: fanOn ? `Matikan Kipas Angin Kamar ${room.id}` : `Nyalakan Kipas Angin Kamar ${room.id}`,
            sublabel: fanOn ? 'Saat ini: BERPUTAR' : 'Saat ini: MATI',
            tone: fanOn ? 'default' : 'primary',
            onSelect: () => {
              this.closeModal();
              room.fanOn = !fanOn;
              sfx.playSwitch(room.fanOn);
              this.toast(room.fanOn ? `Kipas Angin Kamar ${room.id} dinyalakan.` : `Kipas Angin Kamar ${room.id} dimatikan.`);
              this.syncAndSave();
            },
          });
        }

        choices.push({
          label: bathLampOn ? `Matikan Lampu Kamar Mandi ${room.id}` : `Nyalakan Lampu Kamar Mandi ${room.id}`,
          sublabel: bathLampOn ? 'Saat ini: MENYALA' : 'Saat ini: MATI',
          tone: bathLampOn ? 'default' : 'primary',
          onSelect: () => {
            this.closeModal();
            this.requestTenantRoomPermission(
              target.roomIndex!,
              bathLampOn ? 'mematikan lampu kamar mandi' : 'menyalakan lampu kamar mandi',
              () => {
                room.bathLampOn = !bathLampOn;
                sfx.playSwitch(room.bathLampOn);
                this.toast(
                  room.bathLampOn
                    ? `Lampu Kamar Mandi ${room.id} dinyalakan.`
                    : `Lampu Kamar Mandi ${room.id} dimatikan.`
                );
                this.syncAndSave();
              }
            );
          },
        });

        choices.push({
          label: 'Tutup',
          onSelect: () => {
            sfx.playClick();
            this.closeModal();
          },
        });

        sfx.playClick();
        this.openRpgDialogue({
          speakerName: `Saklar Lampu Kamar ${room.id}`,
          speakerRole: 'Saklar Ganda · Kamar & Kamar Mandi',
          portrait: {
            gender: this.state.player.gender,
            outfitStyle: this.state.player.outfitStyle,
            skinColor: this.state.player.skinColor,
            hairColor: this.state.player.hairColor,
            shirtColor: this.state.player.shirtColor,
            pantsColor: this.state.player.pantsColor,
          },
          text: isBroken
            ? `Bohlam utama Kamar ${room.id} sedang putus/mati. Pilih saklar yang ingin kamu tekan atau ganti bohlamnya:`
            : `Pilih lampu yang ingin dinyalakan atau dimatikan di Kamar ${room.id}:`,
          choices,
        });
        break;
      }
      case 'furniture_slot': {
        const room = this.state.rooms[target.roomIndex!];
        const ft = target.slotType!;
        if (room && this.state.inventory[ft] > 0 && !room.furniture[ft]) {
          this.state.inventory[ft] -= 1;
          room.furniture[ft] = true;
          const item = FURNITURE_CATALOG.find((c) => c.id === ft)!;
          this.clampRating(item.ratingBonus);
          sfx.playPlace();
          this.world.playPlayerGesture('repair', 0.9);
          this.world.spawnRoomFeedback(target.roomIndex!, 'sparkle');
          this.toast(`${item.name} dipasang di Kamar ${room.id}! Sewa naik jadi ${formatRupiah(computeRoomRent(room.furniture, room.wallPaint, this.state.upgrades.fasad_mewah, this.state.kosTheme))}/10 hari.`);
          this.syncAndSave();
        }
        break;
      }
      case 'prospective': {
        if (this.state.prospectiveTenant) {
          sfx.playClick();
          this.world.faceProspectiveTowardPlayer(this.controls.playerPos);
          this.world.playPlayerGesture('wave', 1.1);
          this.world.playProspectGesture('wave', 1.25);
          this.openProspectiveModal();
        }
        break;
      }
      case 'tenant': {
        const roomIdx = target.roomIndex!;
        const room = this.state.rooms[roomIdx];
        if (room && room.tenant) {
          sfx.playClick();
          this.world.setTalkingTenantRoom(roomIdx);
          this.world.playPlayerGesture('wave', 1.0);
          const hasUnresolvedComplaint = Boolean(room.tenant.complaint && !room.tenant.complaint.resolved);
          this.world.playTenantGesture(roomIdx, hasUnresolvedComplaint ? 'shake' : 'wave', 1.2);
          this.openTenantModal(roomIdx);
        }
        break;
      }
      case 'night_guest': {
        this.state.nightGuest.active = false;
        this.clampRating(0.2);
        sfx.playBell();
        this.world.playPlayerGesture('shake', 1.1);
        this.world.playNightGuestGesture('shake', 1.1);
        this.world.spawnPlayerFeedback('sparkle');
        this.toast('Tamu jam malam berhasil ditegur & pulang! Keamanan kos terjaga (+Rating).');
        this.syncAndSave();
        break;
      }
      case 'bed_sleep': {
        sfx.playClick();
        this.startSleepSequence();
        break;
      }
      case 'garden_bench': {
        sfx.playClick();
        if (this.controls.isSitting) {
          this.controls.standUp();
          this.world.setPlayerSitting(false);
          this.toast('Berdiri dari kursi taman.');
        } else {
          // Pick one of the 2 side seats (matching NPC bench slots), preferring the unoccupied / closest side!
          const pPos = this.controls.playerPos;
          const pickSideSeat = (a: [number, number, number], b: [number, number, number]): [number, number, number] => {
            const dA = Math.hypot(pPos.x - a[0], pPos.z - a[1]);
            const dB = Math.hypot(pPos.x - b[0], pPos.z - b[1]);
            return dA <= dB ? a : b;
          };
          let seat: [number, number, number];
          let seatY = 0.0;
          let seatToast = 'Duduk santai di kursi tepi kolam. Tekan E/klik lagi atau gerakkan joystick untuk berdiri.';
          if (target.id === 'gazebo_taman') {
            seat = pickSideSeat([-5.15, 3.62, Math.PI], [-5.15, 1.98, 0]);
            seatY = 0.24;
            seatToast = 'Duduk santai di Gazebo Taman. Tekan E/klik lagi atau gerakkan joystick untuk berdiri.';
          } else if (target.id === 'garden_bench_pond_l') {
            seat = pickSideSeat([4.48, 1.25, Math.PI / 2], [4.48, 2.05, Math.PI / 2]);
          } else if (target.id === 'garden_bench_pond_r') {
            seat = pickSideSeat([10.42, 1.25, -Math.PI / 2], [10.42, 2.05, -Math.PI / 2]);
          } else if (this.state.upgrades.kolam_mewah) {
            seat = pickSideSeat([4.48, 1.25, Math.PI / 2], [4.48, 2.05, Math.PI / 2]);
          } else {
            seat = pickSideSeat([-4.95, 4.12, Math.PI], [-4.15, 4.12, Math.PI]);
          }
          this.controls.sitAt(seat[0], seatY, seat[1], seat[2]);
          this.world.setPlayerSitting(true);
          this.toast(seatToast);
        }
        break;
      }
      case 'elevator': {
        if (!this.state.upgrades.lantai_2 || !this.state.upgrades.lahan_baru) break;
        const goingUp = target.id === 'elevator_f1' || this.controls.playerPos.y < 1.8;
        sfx.playCash();
        this.world.setPlayerSitting(false);
        if (goingUp) {
          this.world.setElevatorTargetFloor(2);
          const destX = this.state.upgrades.blok_b_lantai_2 ? 7.25 : 5.45;
          this.controls.teleportTo(destX, FLOOR2_Y, -2.15, 0);
          this.toast('Ding! Lift tiba di Lantai 2.');
        } else {
          this.world.setElevatorTargetFloor(1);
          this.controls.teleportTo(7.25, 0, -2.2, 0);
          this.toast('Ding! Lift tiba di Lantai 1.');
        }
        break;
      }
      case 'ojol_courier': {
        const order = this.state.ojolOrder;
        if (!order || !order.active || order.pickedUp) break;
        if (!this.world.isOjolReadyForPickup()) {
          sfx.playAlert();
          this.toast('Tunggu ojol turun dari motor & buka bagasi belakang dulu ya!', 'warn');
          break;
        }
        if (order && order.active && !order.pickedUp) {
          order.pickedUp = true;
          order.placedAtDoor = false;
          order.notifiedViaWa = false;
          const room = this.state.rooms[order.roomIndex];
          sfx.playPlace();
          this.world.playPlayerGesture('nod', 0.8);
          this.toast(
            `${order.itemLabel} untuk ${order.tenantName} (Kamar ${room?.id ?? ''}) sudah di tanganmu! Antar ke Kamar ${room?.id ?? ''} (atau taruh di depan pintunya).`
          );
          this.syncAndSave();
        }
        break;
      }
      case 'side_business': {
        sfx.playClick();
        if (this.state.sideBusiness === 'laundry') {
          this.openLaundryPanelModal();
        } else {
          this.openSideBusinessModal();
        }
        break;
      }
      case 'laundry_customer': {
        this.handleLaundryCustomerInteract(target.laundryIndex ?? 0);
        break;
      }
      case 'laundry_machine': {
        this.handleLaundryMachineInteract(target.laundryIndex ?? 0);
        break;
      }
      case 'laundry_door': {
        const laundry = this.ensureLaundry();
        const currentlyInside = this.controls.isInsideLaundry(this.state);
        if (!currentlyInside) {
          laundry.doorOpen = true;
          sfx.playDoor(true);
          this.controls.laundryCamView = 'counter';
          this.controls.playerPos.set(19.35, 0, 1.95);
          this.controls.charFacingYaw = -Math.PI / 2;
          this.controls.clearWalkTarget();
          this.syncAndSave();
          this.updateLaundryServeBar();
          this.toast('Masuk ke ruang Laundry! Siap melayani pelanggan.');
        } else {
          laundry.doorOpen = false;
          sfx.playDoor(false);
          this.controls.laundryCamView = 'counter';
          this.controls.playerPos.set(19.15, 0, -0.95);
          this.controls.charFacingYaw = Math.PI;
          this.controls.clearWalkTarget();
          this.syncAndSave();
          this.updateLaundryServeBar();
          this.toast('Keluar & pintu masuk Laundry ditutup.');
        }
        break;
      }
      case 'warung_tenda': {
        sfx.playClick();
        this.openBuDewiWarungModal();
        break;
      }
      case 'warung_customer': {
        this.spendEnergy(3);
        this.handleWarungCustomerInteract(target.warungIndex ?? 0);
        break;
      }
      case 'placed_plant': {
        if (this.carriedPlantKind) {
          this.toast('Taruh dulu tanaman yang sedang kamu bawa!', 'warn');
          break;
        }
        const plantId = target.id.replace(/^plant_/, '');
        const list = this.state.customPlants || [];
        const idx = list.findIndex((p) => p.id === plantId);
        if (idx < 0) break;
        const [removed] = list.splice(idx, 1);
        if (!this.state.plantStock) this.state.plantStock = { bonsai: 0, maple: 0 };
        this.state.plantStock[removed.kind] = (this.state.plantStock[removed.kind] || 0) + 1;
        sfx.playClick();
        this.world.playPlayerGesture('repair', 0.6);
        this.syncAndSave();
        this.startCarryingPlant(removed.kind);
        const pName = removed.kind === 'maple' ? 'Japanese Maple' : 'Pohon Bonsai';
        this.toast(`${pName} diangkat! Jalan ke lokasi baru lalu klik "Taruh di Sini".`);
        break;
      }

      case 'pet_cat': {
        this.world.playPlayerGesture('wave', 1.0);
        const catPos = this.world.getPetCatPos();
        if (catPos) this.world.spawnFeedbackBurst(catPos.add(new THREE.Vector3(0, 0.5, 0)), 'heart');
        sfx.playBell();
        const catName = this.state.petCatName || 'Kucing';
        if (this.state.petCatPettedDay !== this.state.day) {
          this.state.petCatPettedDay = this.state.day;
          this.state.energy = Math.min(100, (this.state.energy ?? 100) + 12);
          this.clampRating(0.08);
          this.toast(`Meong~! ${catName} senang banget dielus! +0,08★ Rating & +12 Energi!`);
          this.syncAndSave();
        } else {
          this.toast(`Meong~! ${catName} mendengkur manja di dekat kakimu.`);
        }
        break;
      }
      case 'pet_dog': {
        this.world.playPlayerGesture('wave', 1.0);
        const dogPos = this.world.getPetDogPos();
        if (dogPos) this.world.spawnFeedbackBurst(dogPos.add(new THREE.Vector3(0, 0.5, 0)), 'heart');
        sfx.playBell();
        const dogName = this.state.petDogName || 'Pug';
        if (this.state.petDogPettedDay !== this.state.day) {
          this.state.petDogPettedDay = this.state.day;
          this.state.energy = Math.min(100, (this.state.energy ?? 100) + 12);
          this.clampRating(0.08);
          this.toast(`Guk! Guk~! ${dogName} senang banget dielus! +0,08★ Rating & +12 Energi!`);
          this.syncAndSave();
        } else {
          this.toast(`Guk~! ${dogName} menggoyangkan ekornya manja di dekat kakimu.`);
        }
        break;
      }
      case 'staff_npc': {
        this.world.playPlayerGesture('wave', 1.0);
        this.world.playStaffGesture('nod', 1.1);
        const dirtyNow = this.state.trashSpots.filter((s) => s.active).length;
        const spStaff = ensureStoryProgress(this.state);
        const ujEp = spStaff.kangUjangEpisode ?? 0;
        const ujReady = ujEp < 3;
        this.openRpgDialogue({
          speakerName: 'Kang Ujang',
          speakerRole: 'Staf Penjaga & Kebersihan Kos',
          portrait: {
            gender: 'male',
            outfitStyle: 'polo',
            accessory: 'cap',
            skinColor: 0xd69e72,
            hairColor: 0x1c1917,
            shirtColor: 0x15803d,
            pantsColor: 0x1e293b,
          },
          text:
            dirtyNow > 0
              ? `"Siap Juragan! Ini masih ada ${dirtyNow} titik sampah. Mau saya bereskan semua sekarang juga biar kosan kinclong?"`
              : `"Aman terkendali, Juragan! Halaman bersih, gerbang aman, anak kos juga betah semua hari ini!"`,
          choices: [
            ...(dirtyNow > 0
              ? [
                  {
                    label: 'Bereskan semua sampah sekarang, Kang!',
                    sublabel: 'Gratis (tugas staf) · Halaman & kamar langsung bersih',
                    tone: 'success' as const,
                    onSelect: () => {
                      this.state.trashSpots.forEach((s) => (s.active = false));
                      this.clampRating(0.08);
                      sfx.playSweep();
                      this.world.spawnPlayerFeedback('sparkle');
                      this.closeModal();
                      this.toast('Kang Ujang langsung menyapu bersih semua sampah!');
                      this.syncAndSave();
                    },
                  },
                ]
              : []),
            ...(ujReady
              ? [
                  {
                    label: `Ngobrol Santai: Cerita Kang Ujang (Ep. ${ujEp + 1}/3)`,
                    sublabel: 'Dengarkan kisah sejarah kosan & pengalaman Kang Ujang',
                    tone: 'primary' as const,
                    onSelect: () => this.openKangUjangStoryEpisode(ujEp),
                  },
                ]
              : []),
            {
              label: 'Mantap Kang, lanjutkan patrolinya!',
              tone: 'primary',
              onSelect: () => this.closeModal(),
            },
          ],
        });
        break;
      }
      case 'rival_somad': {
        sfx.playClick();
        this.openRivalSomadVisitDialogue();
        break;
      }
      case 'street_npc': {
        sfx.playClick();
        this.world.setTalkingStreetNpc(target.id);
        const spGreet = ensureStoryProgress(this.state);
        if (!this.greetedStreetNpcIds.has(target.id)) {
          this.greetedStreetNpcIds.add(target.id);
          spGreet.passersbyGreetedCount = (spGreet.passersbyGreetedCount ?? 0) + 1;
          this.save();
        }
        const npcName = target.npcName || 'Warga Sekitar';
        const npcRole = target.npcRole || 'Pejalan Kaki';
        const kosName = this.state.kosName || 'Kos Berkah';
        const bizHint =
          this.state.sideBusiness === 'warung'
            ? 'Warung pecel di seberang rame terus ya, bau pecel ayam sama sate ususnya bikin laper!'
            : this.state.sideBusiness === 'laundry'
            ? 'Enak sekarang ada laundry kiloan di sebelah, warga sini pada nyuci di situ!'
            : this.state.sideBusiness === 'kios'
            ? 'Kios 24 jam di lahan sebelah membantu banget buat belanja malam-malam!'
            : 'Kalau lahan sebelahnya dibuka usaha warung atau laundry pasti makin rame nih!';
        const lines = [
          `Halo Juragan! ${kosName} makin rapi dan enak dilihat aja nih dari depan jalan.`,
          `Permisi Juragan ${kosName}, denger-denger kamar di sini nyaman ya? Temen saya lagi cari kosan nih!`,
          `Selamat beraktivitas Juragan! ${bizHint}`,
          `Hati-hati kalau nyebrang jalan raya depan ya Juragan, mobil sama angkot lumayan kenceng lewat sini.`,
        ];
        const hasReadyRoom = this.state.rooms.some((r) => !r.tenant && roomHasBed(r));
        const streetChores = this.ensureDailyChores();
        const helpedIds = streetChores.helpedStreetNpcIds ?? [];
        const promotedIds = streetChores.promotedStreetNpcIds ?? [];
        const alreadyInteractedNpc = helpedIds.includes(target.id) || promotedIds.includes(target.id);
        const greeting = alreadyInteractedNpc
          ? `Tadi kita sudah ngobrol & beres ya Juragan ${kosName}! Sampai ketemu besok ya.`
          : lines[Math.floor(Math.random() * lines.length)];
        const canHelpToday = !alreadyInteractedNpc && (streetChores.streetHelpCount ?? 0) < 4;
        const canPromoteNpc = !alreadyInteractedNpc;
        // Promo Furnitur Keliling baru terbuka setelah ekspansi Blok B (lahan_baru) & muncul jarang-jarang (~25% warga)
        let npcDealHash = this.state.day * 31;
        for (let i = 0; i < target.id.length; i++) npcDealHash = (npcDealHash * 17 + target.id.charCodeAt(i)) >>> 0;
        const canStreetDeal =
          Boolean(this.state.upgrades.lahan_baru) &&
          !alreadyInteractedNpc &&
          !streetChores.streetDealUsed &&
          npcDealHash % 4 === 0;
        const dealItem = FURNITURE_CATALOG[this.state.day % FURNITURE_CATALOG.length];
        const dealPrice = Math.round((dealItem.price * 0.7) / 5000) * 5000;
        this.openRpgDialogue({
          speakerName: npcName,
          speakerRole: npcRole,
          text: `"${greeting}"`,
          portrait: this.portraitForStreetNpc(npcName),
          choices: [
            ...(canPromoteNpc
              ? [
                  {
                    label: `Promosikan ${kosName} & bagikan info kamar`,
                    sublabel: hasReadyRoom && !this.state.prospectiveTenant
                      ? '-8⚡ Energi · Calon penyewa cepat datang (~5 dtk) + Rating (1×/orang/hari)'
                      : '-8⚡ Energi · +Rating lingkungan (1×/orang/hari)',
                    tone: 'success' as const,
                    onSelect: () => {
                      streetChores.promotedStreetNpcIds ??= [];
                      if (streetChores.promotedStreetNpcIds.includes(target.id)) {
                        this.toast(`Kamu sudah promosi ke ${npcName} hari ini.`, 'warn');
                        this.closeModal();
                        return;
                      }
                      if ((this.state.energy ?? 100) < 8) {
                        this.toast('Energi menipis! Ngopi (☕) atau duduk di kursi taman dulu ya.', 'warn');
                        return;
                      }
                      streetChores.promotedStreetNpcIds.push(target.id);
                      this.state.energy = Math.max(0, (this.state.energy ?? 100) - 8);
                      sfx.playCash();
                      this.clampRating(0.05);
                      this.world.playPlayerGesture('wave', 1.0);
                      this.world.spawnPlayerFeedback('sparkle');
                      this.closeModal();
                      if (!hasReadyRoom) {
                        this.toast(`${npcName}: "Beres Juragan! Jangan lupa isi Kasur di kamar kosong dulu biar calon bisa langsung masuk."`);
                      } else if (this.state.prospectiveTenant) {
                        this.toast(`${npcName}: "Di gerbang sudah ada yang nunggu tuh Juragan, samperin dulu!"`);
                      } else if (this.state.timeOfDay < 8 || this.state.timeOfDay >= 20) {
                        this.toast(`${npcName}: "Siap Juragan, besok pagi jam 08.00 saya kabarin temen yang cari kos!"`);
                      } else {
                        this.prospectiveSpawnTimer = Math.min(this.prospectiveSpawnTimer, 4.5);
                        this.toast(`${npcName}: "Kebetulan temen saya lagi dekat sini — beberapa detik lagi dia mampir ke gerbang!"`);
                      }
                      this.syncAndSave();
                    },
                  },
                ]
              : []),
            ...(canStreetDeal
              ? [
                  {
                    label: `🛒 Promo Keliling Langka: ${dealItem.name} (${formatRupiah(dealPrice)} · Hemat 30%!)`,
                    sublabel: `Harga toko ${formatRupiah(dealItem.price)} — langsung masuk stok gudang kamar (1×/hari)`,
                    tone: 'primary' as const,
                    disabled: this.state.money < dealPrice,
                    onSelect: () => {
                      if (this.state.money < dealPrice) return;
                      streetChores.streetDealUsed = true;
                      streetChores.promotedStreetNpcIds ??= [];
                      if (!streetChores.promotedStreetNpcIds.includes(target.id)) {
                        streetChores.promotedStreetNpcIds.push(target.id);
                      }
                      this.streetDealDay = this.state.day;
                      this.state.money -= dealPrice;
                      this.state.inventory[dealItem.id] = (this.state.inventory[dealItem.id] ?? 0) + 1;
                      this.logBankTx(`Promo Keliling: ${dealItem.name}`, -dealPrice, 'belanja');
                      sfx.playCash();
                      this.world.playPlayerGesture('celebrate', 0.9);
                      this.world.spawnPlayerFeedback('sparkle');
                      this.closeModal();
                      this.toast(`Berhasil borong ${dealItem.name} diskon 30%! Pasang ke kamar lewat HP → Toko → Stok.`);
                      this.syncAndSave();
                    },
                  },
                ]
              : []),
            ...(canHelpToday
              ? [
                  {
                    label: `Bantu ${npcName} (angkat belanjaan / tunjukkan alamat)`,
                    sublabel: '-10⚡ Energi · Dapat tip +Rp 15.000 & +Rating (1×/orang/hari)',
                    tone: 'primary' as const,
                    onSelect: () => {
                      if ((this.state.energy ?? 100) < 10) {
                        this.toast('Energi kurang! Ngopi (☕) atau duduk sebentar di kursi taman dulu.', 'warn');
                        return;
                      }
                      streetChores.helpedStreetNpcIds ??= [];
                      if (streetChores.helpedStreetNpcIds.includes(target.id)) {
                        this.closeModal();
                        return;
                      }
                      streetChores.helpedStreetNpcIds.push(target.id);
                      streetChores.streetHelpCount = (streetChores.streetHelpCount ?? 0) + 1;
                      this.streetHelpDay = this.state.day;
                      this.streetHelpCount = streetChores.streetHelpCount;
                      this.state.energy = Math.max(0, (this.state.energy ?? 100) - 10);
                      this.state.money += 15_000;
                      this.state.totalEarned += 15_000;
                      this.logBankTx(`Tip bantu warga (${npcName})`, 15_000, 'lainnya');
                      this.clampRating(0.03);
                      sfx.playCash();
                      this.world.playPlayerGesture('celebrate', 0.9);
                      this.world.spawnPlayerFeedback('sparkle');
                      this.closeModal();
                      this.toast(`Makasih banyak Juragan! ${npcName} kasih tip +Rp 15.000 (${this.streetHelpCount}/4 warga hari ini).`);
                      this.syncAndSave();
                    },
                  },
                ]
              : []),
            {
              label: 'Pamit dulu, lanjut beraktivitas',
              onSelect: () => {
                sfx.playClick();
                this.closeModal();
              },
            },
          ],
        });
        break;
      }
    }
  }

  private shopPaintRoomIdx = 0;
  private laundrySpawnTimer = 2.0;
  private raycastTimer = 0;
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

  private _legacyShopUnused() {
    const ownedCount = (id: FurnitureType) => this.state.inventory[id] ?? 0;
    const lvl = getJuraganLevel(this.state);
    if (this.shopPaintRoomIdx >= this.state.rooms.length) this.shopPaintRoomIdx = 0;
    const activeRoom = this.state.rooms[this.shopPaintRoomIdx];

    let html = `
      <div class="dialog-bubble" style="background:linear-gradient(135deg,#fffbeb,#fef3c7); border-color:#f59e0b; margin-bottom:10px;">
        <strong>Lv.${lvl.level} &mdash; ${lvl.title}</strong>
        <div style="font-size:12px; color:#78350f; margin-top:2px;">Target berikutnya: ${lvl.nextHint}</div>
      </div>
    `;

    if (this.state.upgrades.lahan_baru) {
      const curBiz = SIDE_BUSINESS_CATALOG.find((b) => b.id === this.state.sideBusiness);
      html += `
        <div class="dialog-bubble" style="background:linear-gradient(135deg,#ecfdf5,#d1fae5); border-color:#10b981; margin-bottom:10px; display:flex; align-items:center; justify-content:space-between; gap:10px;">
          <div>
            <strong>🏪 Usaha Lahan Sebelah (Blok B)</strong>
            <div style="font-size:12px; color:#065f46;">
              ${
                curBiz
                  ? curBiz.id === 'laundry'
                    ? `Aktif: ${curBiz.name} (08:00–18:00 · Rp 5.000/pakaian · Omset hari ini ${formatRupiah(this.state.laundry?.todayRevenue ?? 0)})`
                    : `Aktif: ${curBiz.name} (+${formatRupiah(curBiz.dailyIncome)}/hari)`
                  : 'Belum buka usaha — pilih Warung Makan atau Laundry Kiloan!'
              }
            </div>
          </div>
          <button class="btn-success" id="btn-open-side-biz" style="white-space:nowrap;">${curBiz ? 'Kelola Usaha' : 'Buka Usaha'}</button>
        </div>
      `;
    }

    // Pemilih Kamar Tujuan (berlaku untuk Cat Dinding & Pasang Otomatis Furnitur/Kamar Mandi)
    const roomTabs = this.state.rooms
      .map(
        (r, i) => `
          <button class="${i === this.shopPaintRoomIdx ? 'btn-primary' : 'btn-secondary'}" style="padding:5px 10px; font-size:12px;" data-paint-room="${i}">
            K.${r.id}
          </button>
        `
      )
      .join('');

    html += `
      <div class="dialog-bubble" style="background:#eff6ff; border-color:#3b82f6; margin-bottom:10px;">
        <strong>🎯 Kamar Tujuan Belanja: Kamar ${activeRoom.id}</strong>
        <div style="font-size:12px; color:#1e40af; margin:2px 0 6px;">
          Semua cat &amp; barang yang kamu beli langsung <b>terpasang otomatis</b> ke kamar yang dipilih.
        </div>
        <div class="btn-row">${roomTabs}</div>
      </div>
    `;

    // 1. Cat Dinding Kamar (ikut kamar mandi belakang juga)
    const paintSwatches = WALL_PAINT_CATALOG
      .map((p) => {
        const isCurrent = activeRoom.wallPaint === p.id;
        const canBuy = !isCurrent && this.state.money >= p.price;
        return `
          <button class="paint-card ${isCurrent ? 'active' : ''}" data-buy-paint="${p.id}" ${isCurrent || !canBuy ? 'disabled' : ''}>
            <span class="paint-dot" style="background:${p.cssHex};"></span>
            <span class="paint-meta">
              <b>${p.name}</b>
              <small>${isCurrent ? 'Terpasang' : p.price === 0 ? 'Gratis' : formatRupiah(p.price)}</small>
            </span>
          </button>
        `;
      })
      .join('');

    html += `
      <div class="shop-section-title">🎨 Cat Dinding Kamar ${activeRoom.id} (Kamar + Kamar Mandi)</div>
      <div class="paint-grid">${paintSwatches}</div>
    `;

    // 2. Furnitur Utama, Dekorasi & Kamar Mandi (Pasang Otomatis ke Kamar Tujuan!)
    html += `
      <div class="shop-section-title">🛋️ Furnitur, Dekorasi &amp; Kamar Mandi &rarr; Pasang ke K.${activeRoom.id}</div>
      <div class="btn-row" style="margin-bottom:8px;">${roomTabs}</div>
    `;
    for (const item of FURNITURE_CATALOG) {
      const installed = !!activeRoom.furniture[item.id];
      const stock = ownedCount(item.id);
      const canBuy = !installed && this.state.money >= item.price;
      const badge = item.category === 'dekorasi' ? '<span class="pill-tag">Dekorasi</span>' : '';
      let actionBtn = '';
      if (installed) {
        actionBtn = `<button class="btn-secondary" disabled>Sudah Terpasang</button>`;
      } else if (stock > 0) {
        actionBtn = `<button class="btn-success" data-install-stock="${item.id}">Pasang Stok (${stock})</button>`;
      } else {
        actionBtn = `
          <button class="${canBuy ? 'btn-primary' : 'btn-secondary'}" data-buy-furn="${item.id}" ${canBuy ? '' : 'disabled'}>
            Beli &amp; Pasang<br/><small>${formatRupiah(item.price)}</small>
          </button>
        `;
      }
      html += `
        <div class="card-row">
          <div class="card-info">
            <h3>
              ${item.name} ${badge}
              ${installed ? `<span class="pill-tag ok">Terpasang di K.${activeRoom.id}</span>` : stock > 0 ? `<span class="pill-tag ok">Stok: ${stock}</span>` : ''}
            </h3>
            <p>${item.description}</p>
            <div class="card-meta">+${formatRupiah(item.rentBonus * 4)}/10 hari &bull; +${item.ratingBonus.toFixed(2)} Rating</div>
          </div>
          <div class="card-actions">${actionBtn}</div>
        </div>
      `;
    }

    // 3. Upgrade Properti & Ekspansi Kos
    html += `<div class="shop-section-title">🏗️ Renovasi Mewah, Lantai 2 & Beli Lahan</div>`;
    for (const upg of GLOBAL_UPGRADES) {
      const bought = this.state.upgrades[upg.id];
      const canBuy = !bought && this.state.money >= upg.price;
      html += `
        <div class="card-row">
          <div class="card-info">
            <h3>${upg.name} ${bought ? `<span class="pill-tag ok">Terpasang</span>` : ''}</h3>
            <p>${upg.description}</p>
            <div class="card-meta">+${upg.ratingBonus.toFixed(2)} Rating Kos</div>
          </div>
          <div class="card-actions">
            <button class="${bought ? 'btn-secondary' : canBuy ? 'btn-success' : 'btn-secondary'}" data-buy-upg="${upg.id}" ${canBuy ? '' : 'disabled'}>
              ${bought ? 'Sudah Punya' : formatRupiah(upg.price)}
            </button>
          </div>
        </div>
      `;
    }

    this.openModal('Toko Dekorasi & Ekspansi Kos', html);

    document.getElementById('btn-open-side-biz')?.addEventListener('click', () => {
      sfx.playClick();
      if (this.state.sideBusiness === 'laundry') {
        this.openLaundryPanelModal();
      } else {
        this.openSideBusinessModal();
      }
    });

    this.elModalBody.querySelectorAll<HTMLButtonElement>('[data-paint-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.playClick();
        this.shopPaintRoomIdx = Number(btn.dataset.paintRoom);
        this.openShopModal();
      });
    });

    this.elModalBody.querySelectorAll<HTMLButtonElement>('[data-buy-paint]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.buyPaint as WallPaintId;
        const paint = getWallPaint(pid);
        const room = this.state.rooms[this.shopPaintRoomIdx];
        if (room && room.wallPaint !== pid && this.state.money >= paint.price) {
          this.state.money -= paint.price;
          room.wallPaint = pid;
          if (pid !== 'krem') this.clampRating(0.15);
          sfx.playPlace();
          this.toast(`Kamar ${room.id} dicat ${paint.name}!`);
          this.syncAndSave();
          this.openShopModal();
        }
      });
    });

    this.elModalBody.querySelectorAll<HTMLButtonElement>('[data-install-stock]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.installStock as FurnitureType;
        const item = FURNITURE_CATALOG.find((c) => c.id === id)!;
        const room = this.state.rooms[this.shopPaintRoomIdx];
        if (room && !room.furniture[id] && (this.state.inventory[id] ?? 0) > 0) {
          this.state.inventory[id] -= 1;
          room.furniture[id] = true;
          this.clampRating(item.ratingBonus);
          sfx.playPlace();
          const newRent = computeRoomRent(room.furniture, room.wallPaint, this.state.upgrades.fasad_mewah, this.state.kosTheme);
          this.toast(`${item.name} dari stok langsung terpasang di Kamar ${room.id}! Sewa jadi ${formatRupiah(newRent)}/10 hari.`);
          this.syncAndSave();
          this.openShopModal();
        }
      });
    });

    this.elModalBody.querySelectorAll<HTMLButtonElement>('[data-buy-furn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.buyFurn as FurnitureType;
        const item = FURNITURE_CATALOG.find((c) => c.id === id)!;
        const room = this.state.rooms[this.shopPaintRoomIdx];
        if (room && !room.furniture[id] && this.state.money >= item.price) {
          this.state.money -= item.price;
          room.furniture[id] = true;
          this.clampRating(item.ratingBonus);
          this.logBankTx(`Beli & pasang ${item.name} (K.${room.id})`, -item.price, 'belanja');
          sfx.playPlace();
          const newRent = computeRoomRent(room.furniture, room.wallPaint, this.state.upgrades.fasad_mewah, this.state.kosTheme);
          this.toast(`${item.name} dibeli & langsung terpasang di Kamar ${room.id}! Sewa jadi ${formatRupiah(newRent)}/10 hari.`);
          this.syncAndSave();
          this.openShopModal();
        }
      });
    });

    this.elModalBody.querySelectorAll<HTMLButtonElement>('[data-buy-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.buyUpg as GlobalUpgradeType;
        const upg = GLOBAL_UPGRADES.find((u) => u.id === id)!;
        if (!this.state.upgrades[id] && this.state.money >= upg.price) {
          this.state.money -= upg.price;
          this.state.upgrades[id] = true;
          this.clampRating(upg.ratingBonus);

          // Unlock 2nd-floor rooms 201–203 when lantai_2 is built!
          if (id === 'lantai_2' && !this.state.rooms.some((r) => r.id === 201)) {
            this.state.rooms.push(
              createRoom(201, 2, 'A', false, false),
              createRoom(202, 2, 'A', false, false),
              createRoom(203, 2, 'A', false, false)
            );
          }
          // Unlock Blok B rooms 301–303 when lahan_baru is bought!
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
          this.syncAndSave();
          if (id === 'lantai_2' || id === 'lahan_baru' || id === 'blok_b_lantai_2') {
            this.closeModal();
            this.triggerExpansionConstruction(id, upg.name);
          } else {
            sfx.playRepair();
            this.toast(`${upg.name} selesai dibangun! Selamat Juragan!`);
            this.openShopModal();
          }
        }
      });
    });
  }

  private openRoomsModal() {
    let html = '';
    const risk = this.ensureRisk();
    const markupPct = Math.max(-20, Math.min(25, risk.rentMarkupPct ?? 0));
    const tierInfo = getRatingTierInfo(this.state.rating);
    const markupLabel = markupPct > 0 ? `+${markupPct}%` : `${markupPct}%`;
    const markupNote =
      markupPct < 0
        ? 'Harga diskon: kamar lebih cepat laku & kepuasan penghuni naik.'
        : markupPct === 0
        ? 'Tarif standar pasar: seimbang antara pemasukan & kepuasan.'
        : this.state.rating >= 4.5 && markupPct <= 15
        ? 'Kos Favorit (≥4,5★): naik hingga +15% aman tanpa penalti kepuasan!'
        : 'Tarif tinggi: pemasukan naik, tapi calon bisa menolak & kepuasan penghuni turun.';

    html += `
      <div class="card-row" style="flex-direction:column;align-items:stretch;background:#fffbeb;border:1.5px solid #fcd34d;margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <strong style="color:#92400e;">💰 Atur Tarif Sewa Kos</strong>
          <span class="pill-tag" style="background:${markupPct > 0 ? '#fee2e2;color:#b91c1c' : markupPct < 0 ? '#dcfce7;color:#15803d' : '#e2e8f0;color:#334155'};">${markupLabel}</span>
        </div>
        <div style="font-size:12px;color:#78350f;margin:4px 0 8px;">${markupNote}</div>
        <div class="btn-row" style="gap:6px;">
          <button class="btn-success" id="btn-rent-down" ${markupPct <= -20 ? 'disabled' : ''}>−5% Turunkan</button>
          <button class="btn-secondary" id="btn-rent-reset" ${markupPct === 0 ? 'disabled' : ''}>Reset 0%</button>
          <button class="btn-primary" id="btn-rent-up" ${markupPct >= 25 ? 'disabled' : ''}>+5% Naikkan</button>
        </div>
      </div>
    `;

    const invEntries = ALL_FURNITURE_TYPES.filter((k) => (this.state.inventory[k] ?? 0) > 0);

    if (invEntries.length > 0) {
      const invText = invEntries
        .map((k) => {
          const item = FURNITURE_CATALOG.find((c) => c.id === k)!;
          return `${item.name} (${this.state.inventory[k]})`;
        })
        .join(', ');
      html += `<div class="dialog-bubble"><strong>Stok Furnitur & Dekorasi Siap Pasang:</strong> ${invText}</div>`;
    }

    this.state.rooms.forEach((r, rIdx) => {
      const baseRent = computeRoomRent(r.furniture, r.wallPaint, this.state.upgrades.fasad_mewah, this.state.kosTheme);
      const customDelta = clampCustomRentDelta(r.customRentDelta);
      const rent = computeEffectiveRoomRent(baseRent, tierInfo.rentMultiplier, markupPct, customDelta);
      const deltaLabel =
        customDelta === 0
          ? 'Standar'
          : customDelta > 0
            ? `+${formatRupiah(customDelta)}`
            : `−${formatRupiah(Math.abs(customDelta))}`;
      const installedList = ALL_FURNITURE_TYPES.filter((f) => r.furniture[f]);
      const furnNames =
        installedList.length > 0
          ? installedList
              .map((f) => FURNITURE_CATALOG.find((c) => c.id === f)?.name.split(' ')[0])
              .join(', ')
          : 'Belum ada furnitur';

      const paint = getWallPaint(r.wallPaint);
      const floorTag = r.block === 'B' ? 'Blok B' : r.floor === 2 ? 'Lt.2' : 'Lt.1';

      const statusBadge = r.tenant
        ? r.tenant.rentStatus === 'late'
          ? `<span class="pill-tag bad">Nunggak! (${r.tenant.name})</span>`
          : r.tenant.rentStatus === 'due'
          ? `<span class="pill-tag">Siap Bayar (${r.tenant.name})</span>`
          : `<span class="pill-tag ok">Terisi: ${r.tenant.name}</span>`
        : roomHasBed(r)
        ? `<span class="pill-tag ok">Siap Disewa</span>`
        : `<span class="pill-tag bad">Butuh Kasur</span>`;

      const installBtns = invEntries
        .filter((ft) => !r.furniture[ft])
        .map((ft) => {
          const item = FURNITURE_CATALOG.find((c) => c.id === ft)!;
          return `<button class="btn-success" data-install-room="${rIdx}" data-install-type="${ft}">Pasang ${item.name.split(' ')[0]}</button>`;
        })
        .join('');

      html += `
        <div class="card-row" style="flex-direction:column; align-items:stretch;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <h3>Kamar ${r.id} <span class="pill-tag">${floorTag}</span> ${statusBadge}</h3>
            <strong style="color:#15803d;">${formatRupiah(rent)}/10 hari</strong>
          </div>
          <p style="font-size:12.5px; color:#57534e; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <span class="paint-dot" style="background:${paint.cssHex}; width:12px; height:12px; display:inline-block;"></span>
            Cat: <b>${paint.name}</b> &bull; Isi: ${furnNames} ${r.lampBroken ? ' &bull; <b style="color:#dc2626;">Lampu Mati!</b>' : ''}
          </p>
          <div class="room-rent-adj-row">
            <span class="room-rent-adj-lbl">Tarif khusus: <b>${deltaLabel}</b></span>
            <div class="room-rent-adj-btns">
              <button type="button" class="room-adj-btn" data-room-delta="${rIdx}" data-delta="-25000" ${customDelta <= -100_000 ? 'disabled' : ''}>−25rb</button>
              <button type="button" class="room-adj-btn" data-room-delta="${rIdx}" data-delta="0" ${customDelta === 0 ? 'disabled' : ''}>Reset</button>
              <button type="button" class="room-adj-btn" data-room-delta="${rIdx}" data-delta="25000" ${customDelta >= 150_000 ? 'disabled' : ''}>+25rb</button>
            </div>
          </div>
          ${installBtns ? `<div class="btn-row">${installBtns}</div>` : ''}
        </div>
      `;
    });

    this.openModal(`Status Kamar Kos (${this.state.rooms.length} Kamar)`, html);

    const setMarkup = (nextPct: number) => {
      const clamped = Math.max(-20, Math.min(25, nextPct));
      const diff = clamped - (risk.rentMarkupPct ?? 0);
      risk.rentMarkupPct = clamped;
      if (diff > 0 && !(this.state.rating >= 4.5 && clamped <= 15)) {
        this.state.rooms.forEach((rm) => {
          if (rm.tenant) this.adjustTenantSatisfaction(rm.tenant, -4);
        });
      } else if (diff < 0) {
        this.state.rooms.forEach((rm) => {
          if (rm.tenant) this.adjustTenantSatisfaction(rm.tenant, 3);
        });
      }
      sfx.playClick();
      this.toast(`Tarif sewa kos diatur ke ${clamped > 0 ? `+${clamped}%` : `${clamped}%`}.`);
      this.syncAndSave();
      this.openRoomsModal();
    };
    document.getElementById('btn-rent-down')?.addEventListener('click', () => setMarkup(markupPct - 5));
    document.getElementById('btn-rent-reset')?.addEventListener('click', () => setMarkup(0));
    document.getElementById('btn-rent-up')?.addEventListener('click', () => setMarkup(markupPct + 5));

    this.elModalBody.querySelectorAll<HTMLButtonElement>('[data-room-delta]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rIdx = Number(btn.dataset.roomDelta);
        const step = Number(btn.dataset.delta);
        const room = this.state.rooms[rIdx];
        if (!room) return;
        const prevDelta = room.customRentDelta ?? 0;
        const nextDelta = step === 0 ? 0 : Math.max(-100_000, Math.min(150_000, prevDelta + step));
        if (nextDelta === prevDelta) return;
        const deltaDiff = nextDelta - prevDelta;
        room.customRentDelta = nextDelta;
        if (room.tenant) {
          room.tenant.agreedRent = Math.max(250_000, (room.tenant.agreedRent || 350_000) + deltaDiff);
          if (deltaDiff > 0) this.adjustTenantSatisfaction(room.tenant, -3);
          else this.adjustTenantSatisfaction(room.tenant, 2);
        }
        sfx.playClick();
        this.toast(
          nextDelta === 0
            ? `Tarif khusus Kamar ${room.id} dikembalikan ke standar.`
            : `Tarif Kamar ${room.id} diatur ${nextDelta > 0 ? `+${formatRupiah(nextDelta)}` : `−${formatRupiah(Math.abs(nextDelta))}`}.`
        );
        this.syncAndSave();
        this.openRoomsModal();
      });
    });

    this.elModalBody.querySelectorAll<HTMLButtonElement>('[data-install-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rIdx = Number(btn.dataset.installRoom);
        const ft = btn.dataset.installType as FurnitureType;
        const room = this.state.rooms[rIdx];
        if (room && (this.state.inventory[ft] ?? 0) > 0 && !room.furniture[ft]) {
          this.state.inventory[ft] -= 1;
          room.furniture[ft] = true;
          const item = FURNITURE_CATALOG.find((c) => c.id === ft)!;
          this.clampRating(item.ratingBonus);
          sfx.playPlace();
          this.toast(`${item.name} terpasang di Kamar ${room.id}!`);
          this.syncAndSave();
          this.openRoomsModal();
        }
      });
    });
  }

  private openProspectiveModal(stage: 'chat' | 'rooms' = 'chat', rentMultiplier = 1.0) {
    const pt = this.state.prospectiveTenant;
    if (!pt) return;

    const kosName = this.state.kosName || 'Kos Berkah';
    const portrait = this.portraitForTenant(pt);
    const portraitImage = this.portraitImageForTenant(pt);

    if (stage === 'chat') {
      const openingQuestions = [
        `Permisi Juragan, ini beneran ${kosName} ya? Saya ${pt.name}. Boleh tanya-tanya dulu gak, di sini lingkungannya nyaman & harganya bersahabat gak?`,
        `Halo Juragan! Saya ${pt.name}, lagi cari kosan dekat sini. Kira-kira di ${kosName} fasilitasnya sesuai kebutuhan saya gak ya?`,
        `Siang Juragan ${kosName}! Saya ${pt.name}. Sebelum lihat kamar, boleh jelasin dulu aturan sama kisaran harganya?`,
      ];
      const q = openingQuestions[pt.name.length % openingQuestions.length];

      const buildKosShortcomings = (mult: number): string[] => {
        const issues: string[] = [];
        const dirtyCount = this.state.trashSpots.filter((s) => s.active).length;
        if (dirtyCount > 0) {
          issues.push(`Kebersihan kurang (masih ada ${dirtyCount} titik sampah berserakan)`);
        }
        if (this.state.wifiBroken) {
          issues.push('WiFi kos sedang mati / belum diperbaiki');
        }
        const emptyReady = this.state.rooms.filter((r) => !r.tenant && roomHasBed(r));
        if (emptyReady.length === 0) {
          issues.push('Belum ada kamar kosong siap huni yang punya Kasur');
        } else {
          if (emptyReady.some((r) => r.lampBroken)) {
            issues.push('Ada lampu kamar kosong yang mati / putus');
          }
          // Check preferred furniture missing across all empty ready rooms
          const missingPrefs = (pt.preferredFurniture ?? []).filter((fId) =>
            emptyReady.every((r) => !r.furniture[fId])
          );
          if (missingPrefs.length > 0) {
            const names = missingPrefs.map(
              (fId) => FURNITURE_CATALOG.find((c) => c.id === fId)?.name ?? fId
            );
            issues.push(`Kamar kosong belum dilengkapi ${names.join(', ')}`);
          }
          const minRent = Math.min(
            ...emptyReady.map((r) =>
              Math.round(
                computeRoomRent(r.furniture, r.wallPaint, this.state.upgrades.fasad_mewah, this.state.kosTheme) * mult
              )
            )
          );
          if (mult > 1.05 || minRent > pt.dailyBudget) {
            issues.push(
              `Harga sewa terlalu mahal (${formatRupiah(minRent)}/10 hari, sedangkan budget maks ${formatRupiah(pt.dailyBudget)}/10 hari)`
            );
          }
        }
        if (this.state.rating < 3.5) {
          issues.push(`Rating kos masih rendah (★${this.state.rating.toFixed(1)}), kalah saing sama kos sekitar`);
        }
        if (pt.storyArcId === 'mbah_darmi' && !emptyReady.some((r) => r.floor === 1)) {
          issues.push('Belum ada kamar kosong di Lantai 1 (tidak kuat naik tangga)');
        }
        if (issues.length === 0) {
          if (!this.state.upgrades.wifi_pro) issues.push('WiFi belum di-upgrade ke WiFi Pro');
          if (!this.state.upgrades.fasad_mewah) issues.push('Tampilan depan kos belum di-upgrade Fasad Mewah');
          if (issues.length === 0) issues.push('Sedang membandingkan harga & fasilitas dengan kos di seberang');
        }
        return issues.slice(0, 3);
      };

      const handleReply = (agreeChance: number, mult: number, agreeMsg: string, rejectMsg: string) => {
        const agreed = Math.random() < agreeChance;
        if (agreed) {
          sfx.playBell();
          this.openRpgDialogue({
            speakerName: pt.name,
            speakerRole: `${pt.archetypeLabel} · Setuju!`,
            text: `"${agreeMsg}"`,
            portrait,
            portraitImage,
            choices: [
              {
                label: `Lanjut pilih kamar kosong untuk ${pt.name}`,
                tone: 'success',
                onSelect: () => {
                  sfx.playClick();
                  this.openProspectiveModal('rooms', mult);
                },
              },
              {
                label: 'Nanti dulu ya',
                onSelect: () => {
                  sfx.playClick();
                  this.closeModal();
                },
              },
            ],
          });
        } else {
          sfx.playAlert();
          const shortcomings = buildKosShortcomings(mult);
          const detailText = `${rejectMsg} Jujur menurut saya kekurangannya: ${shortcomings.join('; ')}.`;
          const metaList = shortcomings.map((s) => `&bull; ${s}`).join('<br/>');
          this.state.prospectiveTenant = null;
          this.syncAndSave();
          this.openRpgDialogue({
            speakerName: pt.name,
            speakerRole: `${pt.archetypeLabel} · Menolak`,
            text: `"${detailText}"`,
            metaHtml: `<b style="color:#b91c1c;">Alasan menolak &amp; kekurangan kos:</b><br/>${metaList}`,
            portrait,
            portraitImage,
            choices: [
              {
                label: 'Baik, terima kasih masukannya! Nanti saya perbaiki.',
                tone: 'danger',
                onSelect: () => {
                  sfx.playClick();
                  this.closeModal();
                },
              },
            ],
          });
        }
      };

      this.openRpgDialogue({
        speakerName: pt.name,
        speakerRole: pt.archetypeLabel,
        text: `"${q}"`,
        metaHtml: `<b>Yang dicari:</b> ${escapeHtml(pt.wishSummary)} &bull; Budget maks <b>${formatRupiah(pt.dailyBudget)}/10 hari</b>`,
        portrait,
        portraitImage,
        choices: [
          {
            label: 'Jelaskan ramah & jujur ("Kamarnya bersih, tenang, harga standar kok!")',
            sublabel: 'Peluang setuju tinggi · Harga sewa 100%',
            tone: 'primary',
            onSelect: () =>
              handleReply(
                0.82,
                1.0,
                'Wah kedengarannya nyaman banget Juragan! Saya setuju deh, boleh langsung lihat kamar yang kosong?',
                'Hmm kayaknya saya mau survei kos sebelah dulu ya Juragan buat perbandingan. Makasih infonya!'
              ),
          },
          {
            label: 'Sambut hangat + kasih diskon DP 10% ("Khusus hari ini saya kasih promo!")',
            sublabel: 'Hampir pasti setuju · DP hari pertama diskon 10%',
            tone: 'success',
            onSelect: () =>
              handleReply(
                0.95,
                0.9,
                'Asik banget Juragan ramah dan dapet diskon DP! Saya langsung setuju ngekos di sini!',
                'Makasih tawarannya Juragan, tapi lokasi kampus saya ternyata agak jauh dari sini. Maaf ya!'
              ),
          },
          {
            label: 'Tawarkan tarif eksklusif +15% ("Di sini kelas premium, tarif naik 15% ya!")',
            sublabel: 'Berisiko ditolak · Kalau setuju sewa naik +15%',
            onSelect: () =>
              handleReply(
                0.42,
                1.15,
                'Oke sih kelihatannya eksklusif dan rapi banget. Gak masalah harga naik dikit, saya setuju!',
                'Waduh kemahalan buat budget saya Juragan, maaf saya cari kosan lain aja ya!'
              ),
          },
          {
            label: 'Tolak sopan ("Maaf, belum cocok / kamar lagi penuh dulu ya.")',
            tone: 'danger',
            onSelect: () => {
              sfx.playClick();
              this.state.prospectiveTenant = null;
              this.toast(`${pt.name} pamit. Calon anak kos baru akan datang besok.`, 'warn');
              this.syncAndSave();
              this.closeModal();
            },
          },
        ],
      });
      return;
    }

    const readyRooms = this.state.rooms
      .map((room, rIdx) => ({ room, rIdx }))
      .filter(({ room }) => !room.tenant && roomHasBed(room));

    const choices: DialogueChoice[] = [];
    if (readyRooms.length === 0) {
      choices.push({
        label: 'Belum ada kamar kosong yang punya Kasur (Beli di Toko [B] dulu)',
        disabled: true,
        onSelect: () => {},
      });
    } else {
      for (const { room, rIdx } of readyRooms) {
        const baseRentRaw = computeRoomRent(room.furniture, room.wallPaint, this.state.upgrades.fasad_mewah, this.state.kosTheme);
        const tierMult = getRatingTierInfo(this.state.rating).rentMultiplier;
        const baseRent = computeEffectiveRoomRent(
          baseRentRaw,
          tierMult,
          this.state.risk?.rentMarkupPct ?? 0,
          room.customRentDelta
        );
        const match = evaluateTenantRoomMatch(pt, room);
        const finalRent = Math.round((baseRent + match.bonusRent) * rentMultiplier);
        const hasAC = Boolean(room.furniture.ac);
        const acWarning = pt.needsAC && !hasAC;
        const floorWarning = pt.storyArcId === 'mbah_darmi' && room.floor !== 1;
        const overBudget = baseRent > pt.dailyBudget + match.bonusRent + 80_000;
        const canAccept = !acWarning && !floorWarning && !overBudget;
        const reason = floorWarning
          ? 'Mbah Darmi wajib Lantai 1!'
          : acWarning
          ? 'Wajib AC!'
          : overBudget
          ? 'Di atas budget'
          : match.matchedCount > 0
          ? `★ Cocok ${match.matchedCount}/${match.totalWishes} (+${formatRupiah(match.bonusRent)})`
          : 'Siap huni';
        choices.push({
          label: `Tempatkan di Kamar ${room.id} (${formatRupiah(finalRent)}/10 hari)`,
          sublabel: `${reason}${match.labels.length > 0 ? ' · ' + match.labels.join(', ') : ''}`,
          tone: canAccept ? 'success' : 'default',
          disabled: !canAccept,
          onSelect: () => {
            const depositAmt = computeDeposit(finalRent);
            room.tenant = {
              ...pt,
              rentStatus: 'paid',
              daysStayed: 1,
              nextBillDay: nextRentBillDay(this.state.day),
              agreedRent: finalRent,
              depositPaid: depositAmt,
              satisfaction: pt.satisfaction ?? 76,
              lastSatisfactionDelta: 0,
              matchScore: match.matchedCount,
              activity: 'in_room',
            };
            if (pt.storyArcId) {
              const spArc = ensureStoryProgress(this.state);
              if (!spArc.spawnedNamedTenants?.includes(pt.storyArcId)) {
                spArc.spawnedNamedTenants?.push(pt.storyArcId);
              }
            }
            // Walk the accepted tenant naturally from the front gate straight into their new room!
            this.world.walkProspectiveIntoRoom(rIdx);
            this.state.prospectiveTenant = null;
            this.state.money += finalRent;
            this.state.totalEarned += finalRent;
            this.logBankTx(`Sewa bulan ke-1 Kamar ${room.id} (${pt.name}) + Deposit ditahan`, finalRent, 'sewa');
            this.state.tenantsServed += 1;
            this.clampRating(0.08 + match.matchedCount * 0.05, 'routine');
            sfx.playCash();
            this.world.playPlayerGesture('celebrate', 1.1);
            this.world.spawnPlayerFeedback('cash');
            this.toast(
              `${pt.name} masuk Kamar ${room.id}! Sewa +${formatRupiah(finalRent)} (Deposit ${formatRupiah(depositAmt)} aman ditahan).`
            );
            this.syncAndSave();
            this.closeModal();
          },
        });
      }
    }
    choices.push({
      label: 'Batalkan dulu',
      tone: 'danger',
      onSelect: () => {
        sfx.playClick();
        this.closeModal();
      },
    });

    this.openRpgDialogue({
      speakerName: pt.name,
      speakerRole: `Pilih Kamar · ${pt.archetypeLabel}`,
      text: `"Siap Juragan! Saya mau masuk kamar yang mana nih?"`,
      metaHtml: `<b>Permintaan Khusus:</b> ${escapeHtml(pt.wishSummary)}`,
      portrait,
      choices,
    });
  }

  private openTenantModal(roomIndex: number) {
    const room = this.state.rooms[roomIndex];
    const t = room.tenant;
    if (!t) return;
    const rent = t.agreedRent || computeRoomRent(room.furniture, room.wallPaint, this.state.upgrades.fasad_mewah, this.state.kosTheme);

    const activityLabels: Record<string, string> = {
      in_room: 'Sedang di kamar',
      sleeping: 'Sedang tertidur pulas (Zzz)',
      out: 'Sedang keluar kos (Kuliah / Kerja)',
      garden_bench: 'Sedang duduk santai di kursi taman kolam mini',
      waiting_ojol: 'Menunggu pesanan Ojol di gerbang depan',
      shopping_kios: 'Sedang belanja / jajan di kios usaha sebelah',
      chatting_yard: 'Sedang ngobrol santai bareng anak kos di halaman',
      strolling_yard: 'Sedang jalan-jalan santai di halaman kos',
    };
    const actText = activityLabels[t.activity || 'in_room'] || 'Sedang di kamar';

    let text = '';
    if (t.rentStatus === 'due') {
      text = `"Halo Juragan! Ini uang kos hari ini ya (${formatRupiah(rent)}), pas banget."`;
    } else if (t.rentStatus === 'late') {
      text = `"Aduh maaf banget Juragan (nunggak ${Math.max(1, t.missedPayments)} hari)... ${t.excuse}"`;
    } else if (t.complaint && !t.complaint.resolved) {
      text = `"${t.complaint.message}"`;
    } else if (this.state.wifiBroken && t.wifiSensitive) {
      text = '"Juragan, WiFi-nya merah nih! Tolong di-restart dong di teras!"';
    } else if (room.lampBroken) {
      text = '"Lampu kamar saya putus nih Juragan, gelap banget."';
    } else if (t.matchScore > 0) {
      text = '"Suka banget sama kamar & dekorasinya Juragan, betah deh!"';
    } else {
      text = '"Kamarnya nyaman kok Juragan, makasih ya!"';
    }

    const traitInfo = TRAIT_LABELS[t.trait ?? 'ramah'];
    const sat = t.satisfaction ?? 74;
    let metaHtml = `<b>Kamar ${room.id}</b> &bull; Sewa <b>${formatRupiah(rent)}/10 hari</b> &bull; Sifat: <b style="color:${traitInfo.color};">${traitInfo.label}</b> &bull; Kepuasan: <b>${sat}%</b> &bull; ${actText}`;
    const choices: DialogueChoice[] = [];

    // 0) Direct handoff if Juragan is currently carrying this tenant's COD / Ojol package!
    if (
      this.state.ojolOrder?.active &&
      this.state.ojolOrder.pickedUp &&
      !this.state.ojolOrder.placedAtDoor &&
      this.state.ojolOrder.roomIndex === roomIndex
    ) {
      const ord = this.state.ojolOrder;
      choices.push({
        label: `📦 Serahkan ${ord.itemLabel} ke ${t.name} (+Rp 25.000)`,
        sublabel: 'Antar langsung ke tangan penghuni · +0,15★ Rating & +6% kepuasan',
        tone: 'success',
        onSelect: () => {
          ord.active = false;
          ord.placedAtDoor = false;
          ord.notifiedViaWa = false;
          const tip = this.scaleRewardByLevel(5_000);
          this.state.money += tip;
          this.state.totalEarned += tip;
          this.recordDailyActivity();
          this.logBankTx(`Tip Antar ${ord.itemLabel} (${t.name})`, tip, 'lainnya');
          this.adjustTenantSatisfaction(t, 6);
          this.clampRating(0.15, 'satisfaction');
          sfx.playCash();
          this.world.playPlayerGesture('celebrate', 1.0);
          this.world.spawnRoomFeedback(roomIndex, 'cash');
          this.toast(`${t.name} terima langsung ${ord.itemLabel}! Dapat tip +${formatRupiah(tip)} & +0,15★ Rating.`);
          this.syncAndSave();
          this.closeModal();
        },
      });
    }

    // 1) Character 3-Step Personal Story Arc!
    if (t.storyArcId && !t.storyArcDone && !t.storyArcFailed) {
      const arcDef = CHARACTER_ARCS[t.storyArcId];
      const nextStepIdx = t.storyArcStep ?? 0;
      const stepDef = arcDef?.steps[nextStepIdx];
      if (stepDef && t.daysStayed >= stepDef.minDaysStayed) {
        choices.push({
          label: `⭐ Cerita ${arcDef.name} (${stepDef.step}/3): ${stepDef.title}`,
          sublabel: 'Arc pribadi berhadiah Rating besar, Reputasi & kelanjutan cerita',
          tone: 'primary',
          onSelect: () => {
            this.openCharacterArcStep(roomIndex, t.storyArcId!, nextStepIdx);
          },
        });
      }
    }

    // 2) Damaged Furniture Maintenance (<30% condition -> Tukang Murah vs Resmi)
    const damagedEntry = room.furnitureCondition
      ? (Object.entries(room.furnitureCondition) as [FurnitureType, number][]).find(
          ([fId, cond]) => room.furniture[fId] && cond < ECONOMY_CONFIG.maintenance.brokenThreshold
        )
      : undefined;
    if (damagedEntry) {
      const [fId, cond] = damagedEntry;
      const itemDef = FURNITURE_CATALOG.find((f) => f.id === fId);
      metaHtml += `<br/><b style="color:#dc2626;">🔧 ${itemDef?.name ?? fId} Rusak (${Math.round(cond)}%)!</b> Penghuni mulai tidak nyaman.`;
      choices.push({
        label: `Servis ${itemDef?.name ?? fId} (Pilih Tukang Murah / Resmi)`,
        sublabel: 'Perbaiki sebelum kepuasan penghuni terus merosot',
        tone: 'danger',
        onSelect: () => {
          this.openFurnitureRepairModal(roomIndex, fId);
        },
      });
    }

    const dramaRoomIdx = this.state.rooms.indexOf(room);
    const activeDramaHere =
      this.state.activeDrama &&
      !this.state.activeDrama.resolved &&
      this.state.activeDrama.roomIndex === dramaRoomIdx
        ? this.state.activeDrama
        : null;
    if (activeDramaHere) {
      metaHtml += `<br/><b>💬 Drama Kos:</b> ${activeDramaHere.title} — ${activeDramaHere.desc}`;
      choices.push({
        label: `Selesaikan Drama: ${activeDramaHere.title}`,
        sublabel: 'Mediasi sekarang biar suasana kos tetap rukun (+rating & review CariKos)',
        tone: 'danger',
        onSelect: () => {
          this.dialogue.close();
          this.openDramaMediation(room);
        },
      });
    }

    if (t.complaint && !t.complaint.resolved) {
      const c = t.complaint;
      if (c.repairCost && c.repairCost > 0) {
        // Emergency expense complaint (Mati Lampu / Atap Bocor / Pipa Bocor -> costs Juragan money!)
        metaHtml += `<br/><b>⚠️ Kendala Darurat:</b> "${c.message}" (Biaya perbaikan: <b>−${formatRupiah(c.repairCost)}</b>)`;
        const canAfford = this.state.money >= c.repairCost;
        choices.push({
          label: `Panggil tukang & perbaiki sekarang (−${formatRupiah(c.repairCost)})`,
          sublabel: canAfford ? 'Langsung beres! Penghuni lega (+0.15 Rating)' : 'Saldo belum cukup!',
          tone: 'danger',
          disabled: !canAfford,
          onSelect: () => {
            if (t.complaint && !t.complaint.resolved && t.complaint.repairCost) {
              const cost = t.complaint.repairCost;
              if (this.state.money < cost) {
                sfx.playAlert();
                this.toast('Saldo tidak cukup untuk biaya perbaikan!');
                return;
              }
              this.state.money -= cost;
              t.complaint.resolved = true;
              ensureStoryProgress(this.state).complaintsResolvedCount += 1;
              this.clampRating(0.15);
              sfx.playCash();
              this.toast(`Biaya perbaikan −${formatRupiah(cost)}. ${t.name} lega & Rating +0.15!`);
              this.syncAndSave();
              this.closeModal();
            }
          },
        });
        choices.push({
          label: 'Tunda perbaikan dulu (−0.15 Rating)',
          sublabel: 'Penghuni agak kecewa karena kendala belum diperbaiki',
          onSelect: () => {
            sfx.playAlert();
            this.clampRating(-0.15);
            this.toast(`${t.name} kecewa kendalanya ditunda (−0.15 Rating).`);
            this.syncAndSave();
            this.closeModal();
          },
        });
      } else {
        const fulfilled =
          (c.kind === 'ac' && Boolean(room.furniture.ac)) ||
          (c.kind === 'paint' && room.wallPaint === c.targetPaint) ||
          (c.kind === 'wifi_pro' && Boolean(this.state.upgrades.wifi_pro));
        metaHtml += `<br/><b>💬 Keluhan:</b> "${c.message}"`;
        if (fulfilled) {
          choices.push({
            label: `Konfirmasi permintaan selesai (+0,25★ Rating & Sewa Naik)`,
            sublabel: 'Fasilitas sudah terpasang — kepuasan penghuni +15% & sewa kamar ikut naik!',
            tone: 'success',
            onSelect: () => {
              if (t.complaint && !t.complaint.resolved) {
                t.complaint.resolved = true;
                ensureStoryProgress(this.state).complaintsResolvedCount += 1;
                const newRent = computeRoomRent(room.furniture, room.wallPaint, this.state.upgrades.fasad_mewah, this.state.kosTheme);
                if (newRent > (t.agreedRent || 0)) t.agreedRent = newRent;
                this.adjustTenantSatisfaction(t, 15);
                this.clampRating(0.25);
                sfx.playCash();
                this.toast(`${t.name} super senang! +0,25★ Rating & sewa kamar naik jadi ${formatRupiah(t.agreedRent || newRent)}/10 hari!`);
                this.syncAndSave();
                this.closeModal();
              }
            },
          });
        } else {
          choices.push({
            label: `Penuhi permintaan lewat Toko [B] dulu (+0,25★ & Sewa Naik)`,
            sublabel: 'Buka Toko untuk pasang AC / ganti cat / upgrade WiFi Pro',
            tone: 'primary',
            onSelect: () => {
              sfx.playClick();
              this.openShopModal();
            },
          });
        }
      }
    }

    // Check if tenant has an uncompleted personal Side-Story / daily social chat (1× social interaction per tenant per day)
    const spTenant = ensureStoryProgress(this.state);
    const choresToday = this.ensureDailyChores();
    const coffeeTenantIds = (choresToday.coffeeTenantIds ??= []);
    const coffeeKey = `${room.id}:${t.name}`;
    const alreadyCoffeeToday = coffeeTenantIds.includes(coffeeKey);
    const isHangout = t.activity === 'chatting_yard' || t.activity === 'garden_bench';
    if (isHangout && this.hangoutDay !== this.state.day) {
      choices.push({
        label: `Nimbrung nongkrong santai bareng ${t.name} & anak kos`,
        sublabel: 'Gratis · +10⚡ Energi & +0.08★ Rating (1×/hari)',
        tone: 'success',
        onSelect: () => {
          this.hangoutDay = this.state.day;
          this.state.energy = Math.min(100, (this.state.energy ?? 100) + 10);
          this.clampRating(0.08);
          sfx.playCash();
          this.world.playPlayerGesture('celebrate', 1.0);
          this.world.playTenantGesture(roomIndex, 'wave', 1.1);
          this.world.spawnRoomFeedback(roomIndex, 'heart');
          this.closeModal();
          this.toast(`Asyik! Nimbrung ngobrol bareng anak kos bikin suasana akrab (+10⚡ Energi & +0,08★ Rating)!`);
          this.syncAndSave();
        },
      });
    }

    const bdOrder = this.state.buDewiOrder;
    if (bdOrder && bdOrder.roomIndex === roomIndex && bdOrder.pickedUp && !bdOrder.placedAtDoor) {
      const totalBack = bdOrder.paidUpfront ? bdOrder.tip : bdOrder.cost + bdOrder.tip;
      const rewardLabel = bdOrder.paidUpfront
        ? `Tip jastip +${formatRupiah(totalBack)}`
        : `Ganti uang + tip jastip +${formatRupiah(totalBack)}`;
      choices.unshift({
        label: `🍢 Serahkan Titipan Warung Bu Dewi (${bdOrder.itemLabel})`,
        sublabel: `${rewardLabel} · +12% kepuasan`,
        tone: 'success',
        onSelect: () => {
          this.state.buDewiOrder = null;
          this.state.money += totalBack;
          this.state.totalEarned += bdOrder.tip;
          this.logBankTx(`Titip Beli Bu Dewi (${t.name})`, totalBack, 'usaha');
          this.recordWeeklyProgress('jastip_warung', 1);
          this.adjustTenantSatisfaction(t, 12);
          this.clampRating(0.06, 'satisfaction');
          this.recordDailyActivity();
          sfx.playCash();
          this.world.playPlayerGesture('celebrate', 1.0);
          this.world.playTenantGesture(roomIndex, 'wave', 1.1);
          this.world.spawnRoomFeedback(roomIndex, 'heart');
          this.closeModal();
          this.toast(`${t.name}: "Makasih banyak Juragan!" ${rewardLabel} & +12% kepuasan!`);
          this.syncAndSave();
        },
      });
    } else if (this.isBuDewiOpen() && (!bdOrder || bdOrder.day !== this.state.day) && t.lastBuDewiDay !== this.state.day) {
      choices.push({
        label: `🍢 Tanya ${t.name} Mau Titip Warung Pecel Bu Dewi?`,
        sublabel: `Warung buka 17:00–03:00 · uang makan langsung dititip di muka, antar dapat tip & +12% kepuasan`,
        tone: 'primary',
        onSelect: () => {
          const combos = [
            { itemLabel: 'Pecel Ayam + Es Teh Manis', cost: 23_000 },
            { itemLabel: 'Pecel Lele + Es Teh Manis', cost: 20_000 },
            { itemLabel: 'Sate Usus + Kopi', cost: 16_000 },
            { itemLabel: 'Sate Kulit Ayam + Susu', cost: 18_000 },
            { itemLabel: 'Pecel Ayam + Kopi', cost: 24_000 },
            { itemLabel: 'Pecel Lele + Susu', cost: 22_000 },
          ];
          const pick = combos[Math.floor(Math.random() * combos.length)];
          const tip = this.scaleRewardByLevel(4_500);
          t.lastBuDewiDay = this.state.day;
          this.state.money += pick.cost;
          this.logBankTx(`Uang Titipan Makan Bu Dewi (${t.name})`, pick.cost, 'usaha');
          this.state.buDewiOrder = {
            roomIndex,
            tenantName: t.name,
            itemLabel: pick.itemLabel,
            cost: pick.cost,
            tip,
            paidUpfront: true,
            pickedUp: false,
            day: this.state.day,
          };
          this.pushWaSimple(
            roomIndex,
            `Juragan, ini uang ${formatRupiah(pick.cost)} ya buat titip ${pick.itemLabel} di Warung Bu Dewi seberang! Nanti pas diantar saya kasih tip ${formatRupiah(tip)}!`
          );
          sfx.playCash();
          this.closeModal();
          this.toast(`${t.name} langsung kasih uang ${formatRupiah(pick.cost)} buat titip ${pick.itemLabel} di Warung Bu Dewi!`);
          this.syncAndSave();
        },
      });
    }

    if (!alreadyCoffeeToday && choresToday.coffeeSoldCount < 3) {
      const coffeeCost = 5_000;
      choices.push({
        label: `Tawarkan / Traktir Kopi Panas ke ${t.name} (−${formatRupiah(coffeeCost)})`,
        sublabel: `Traktir 1×/penghuni (${choresToday.coffeeSoldCount}/3 hari ini) · +8% kepuasan & +0,08★ rating`,
        tone: 'primary',
        onSelect: () => {
          if (this.state.money < coffeeCost) {
            this.toast(`Uang kurang! Butuh ${formatRupiah(coffeeCost)} untuk traktir kopi.`, 'warn');
            return;
          }
          this.closeModal();
          this.openQuickRepairMinigame(
            `☕ Seduh Kopi Panas buat ${t.name}`,
            `Ketuk 3× untuk menyeduh kopi panas & traktir ${t.name} (biaya −${formatRupiah(coffeeCost)} → +8% kepuasan & +0,08★ rating)!`,
            () => {
              if (this.state.money < coffeeCost) {
                this.toast(`Uang kurang! Butuh ${formatRupiah(coffeeCost)} untuk traktir kopi.`, 'warn');
                return;
              }
              choresToday.coffeeSoldCount += 1;
              if (!coffeeTenantIds.includes(coffeeKey)) coffeeTenantIds.push(coffeeKey);
              this.state.money -= coffeeCost;
              this.logBankTx(`Traktir Kopi ke ${t.name}`, -coffeeCost, 'lainnya');
              this.adjustTenantSatisfaction(t, 8);
              this.clampRating(0.08, 'satisfaction');
              this.recordDailyActivity();
              sfx.playBell();
              this.world.playPlayerGesture('celebrate', 0.9);
              this.world.setPlayerHandProp('coffee', 1.8);
              this.world.spawnRoomFeedback(roomIndex, 'heart');
              this.toast(`${t.name} senang banget ditraktir kopi! −${formatRupiah(coffeeCost)}, kepuasan +8% & rating naik.`);
              this.syncAndSave();
            }
          );
        },
      });
    }

    if (this.dailySideStoryTopics.day !== this.state.day) {
      this.dailySideStoryTopics = { day: this.state.day, ids: new Set<string>() };
    }
    const alreadyDidSideStoryToday = (t.lastSideStoryDay ?? -1) >= this.state.day;
    const nextSideStory = alreadyDidSideStoryToday
      ? undefined
      : TENANT_SIDE_STORIES.find((s) => {
          if (spTenant.completedSideStories.includes(`${s.id}_${t.name}`)) return false;
          if (this.dailySideStoryTopics.ids.has(s.id)) return false;
          if (s.requiresCompleted) {
            const hasPrev = spTenant.completedSideStories.some((id) => id.startsWith(`${s.requiresCompleted}_`));
            if (!hasPrev) return false;
          }
          return true;
        });
    if (nextSideStory) {
      choices.push({
        label: `Cerita Pribadi: ${nextSideStory.title}`,
        sublabel: 'Obrolan khusus anak kos (berhadiah Rating / Bonus)',
        tone: 'primary',
        onSelect: () => {
          this.openTenantSideStory(roomIndex, nextSideStory.id);
        },
      });
    }

    if (t.rentStatus === 'due') {
      choices.push({
        label: `Terima uang sewa bulanan (+${formatRupiah(rent)})`,
        tone: 'success',
        onSelect: () => {
          t.rentStatus = 'paid';
          this.recordWeeklyProgress('collect_rent', 1);
          t.missedPayments = 0;
          t.politeEvictOnMiss = false;
          t.nextBillDay = nextRentBillDay(this.state.day);
          this.state.money += rent;
          this.state.totalEarned += rent;
          ensureStoryProgress(this.state).rentsCollectedCount += 1;
          this.logBankTx(`Sewa bulanan Kamar ${room.id} (${t.name})`, rent, 'sewa');
          sfx.playCash();
          this.world.playPlayerGesture('celebrate', 1.1);
          this.world.playTenantGesture(roomIndex, 'nod', 1.1);
          this.world.spawnRoomFeedback(roomIndex, 'cash');
          this.toast(`Terima sewa dari ${t.name} +${formatRupiah(rent)}! Tagihan berikut ${BILLING_CYCLE_DAYS} hari lagi.`);
          this.syncAndSave();
          this.closeModal();
        },
      });
    } else if (t.rentStatus === 'late') {
      const cc = ECONOMY_CONFIG.collection;
      const arcDef = t.storyArcId ? CHARACTER_ARCS[t.storyArcId] : null;
      const isSensitive = Boolean(arcDef?.sensitive || t.trait === 'ramah');
      const isBandel = Boolean(arcDef?.bandel || t.trait === 'berisik' || t.trait === 'pelit');
      const alreadyGivenGrace = Boolean(t.politePayDay && t.politePayDay >= this.state.day);
      const remainingLateRent = Math.max(0, rent - (t.partialRentPaid ?? 0));
      if (!alreadyGivenGrace) {
        choices.push({
          label: '1. Tagih baik-baik (janji bayar besok, bisa dicicil)',
          sublabel: 'Kepuasan tetap · Kalau besok tidak bayar, dia dipersilakan keluar',
          tone: 'primary',
          onSelect: () => {
            const delay = politePayDelayDays(Math.random());
            t.politePayDay = this.state.day + delay;
            t.politeEvictOnMiss = true;
            if (Math.random() < cc.politePartialChance && remainingLateRent > 0) {
              const half = Math.round(remainingLateRent * 0.5);
              t.partialRentPaid = (t.partialRentPaid ?? 0) + half;
              this.state.money += half;
              this.state.totalEarned += half;
              this.logBankTx(`Cicilan 50% Kamar ${room.id} (${t.name})`, half, 'sewa');
              sfx.playCash();
              this.toast(`${t.name} bayar cicilan ${formatRupiah(half)} dulu, sisanya besok.`);
            } else {
              sfx.playClick();
              this.toast(`${t.name} janji melunasi besok — kalau tidak, dia dipersilakan keluar.`);
            }
            this.syncAndSave();
            this.closeModal();
          },
        });
        choices.push({
          label: '2. Kasih tempo +3 hari (peluang tip & review bagus)',
          sublabel: `Kepuasan +${cc.graceSatisfactionGain} · Rating +${cc.graceRatingGain.toFixed(2)}★`,
          tone: 'success',
          onSelect: () => {
            t.politePayDay = this.state.day + cc.graceExtraDays;
            t.politeEvictOnMiss = false;
            t.graceBonusEligible = true;
            this.adjustTenantSatisfaction(t, cc.graceSatisfactionGain);
            this.clampRating(cc.graceRatingGain, 'satisfaction');
            this.adjustReputation(4);
            sfx.playClick();
            this.toast(`${t.name} sangat lega dikasih tempo 3 hari! Kepuasan naik +${cc.graceSatisfactionGain}%.`);
            this.syncAndSave();
            this.closeModal();
          },
        });
      }
      choices.push({
        label: `3. Tagih paksa / gedor pintu (+${formatRupiah(remainingLateRent)} langsung)`,
        sublabel: `${alreadyGivenGrace ? `Sudah diberi tempo s/d Hari ${t.politePayDay} · ` : ''}Rating ${cc.forceRatingPenalty}★ · Kepuasan turun drastis${isSensitive ? ' (Sensitif: arc bisa gagal!)' : isBandel ? ' (Bandel: kapok telat)' : ''}`,
        tone: 'danger',
        onSelect: () => {
          t.rentStatus = 'paid';
          this.recordWeeklyProgress('collect_rent', 1);
          t.missedPayments = 0;
          t.politePayDay = undefined;
          t.politeEvictOnMiss = false;
          t.partialRentPaid = 0;
          t.nextBillDay = nextRentBillDay(this.state.day);
          this.state.money += remainingLateRent;
          this.state.totalEarned += remainingLateRent;
          ensureStoryProgress(this.state).rentsCollectedCount += 1;
          this.logBankTx(`Tagih Paksa Kamar ${room.id} (${t.name})`, remainingLateRent, 'sewa');

          // Penalties & personality effects
          this.clampRating(cc.forceRatingPenalty, 'routine');
          this.adjustReputation(-10);
          const satDrop = cc.forceTargetSatisfactionPenalty + (isSensitive ? cc.forceSensitiveExtraPenalty : 0);
          this.adjustTenantSatisfaction(t, satDrop);
          if (isSensitive && t.storyArcId && !t.storyArcDone) {
            t.storyArcFailed = true;
            ensureStoryProgress(this.state).failedCharacterArcs?.push(t.storyArcId);
            this.toast(`${t.name} sakit hati karena ditagih paksa! Arc ceritanya gagal.`, 'danger');
          }
          if (isBandel) {
            t.lateChance = Math.max(0.05, t.lateChance - cc.forceBandelLateReduction);
          }
          this.state.rooms.forEach((other) => {
            if (other.tenant && other.id !== room.id) {
              this.adjustTenantSatisfaction(other.tenant, cc.forceOtherTenantsSatisfactionPenalty);
            }
          });

          // Track monthly force-collect count (>=3x in 30 days -> WA bad review!)
          const risk = this.ensureRisk();
          risk.forceCollectTotalCount = (risk.forceCollectTotalCount ?? 0) + 1;
          const recent = [...(risk.forceCollectDates ?? []), this.state.day].filter((d) => this.state.day - d <= 30);
          risk.forceCollectDates = recent;
          if (recent.length >= cc.forceMonthlyAbuseLimit) {
            this.clampRating(cc.forceAbuseExtraRatingPenalty, 'routine');
            risk.badReviewPenaltyUntilDay = this.state.day + cc.forceAbuseSpawnPenaltyDays;
            this.toast(
              `VIRAL DI GRUP WA KAMPUNG! Terlalu sering tagih paksa (${recent.length}×/bln) → Rating ${cc.forceAbuseExtraRatingPenalty}★ & calon penghuni sepi!`,
              'danger'
            );
          } else {
            this.toast(
              `Uang ${formatRupiah(rent)} langsung masuk, tapi suasana kos tegang (Rating ${cc.forceRatingPenalty}★).`,
              'warn'
            );
          }
          sfx.playCash();
          this.syncAndSave();
          this.closeModal();
        },
      });
    }

    const evictionDeposit = t.depositPaid ?? 0;
    const evictionRefund =
      t.rentStatus === 'paid'
        ? evictionDeposit > 0
          ? evictionDeposit
          : Math.round((rent * 0.5) / 5_000) * 5_000
        : 0;
    choices.push({
      label:
        t.rentStatus === 'late'
          ? '4. Usir dari Kos (Deposit tutup utang)'
          : evictionRefund > 0
            ? `Keluarkan dari Kamar (Kembalikan −${formatRupiah(evictionRefund)})`
            : 'Keluarkan dari Kamar',
      sublabel:
        t.rentStatus === 'late'
          ? `Rating ${ECONOMY_CONFIG.collection.evictRatingPenalty}★ · Deposit dipakai bayar utang · Penghuni lain disiplin 2 minggu`
          : evictionRefund > 0
            ? `Pengembalian deposit/sisa sewa −${formatRupiah(evictionRefund)} · Rating turun (−0,25★)`
            : 'Masa sewa sudah jatuh tempo · Kosongkan kamar · Rating turun (−0,25★)',
      tone: 'danger',
      onSelect: () => {
        const name = t.name;
        const deposit = t.depositPaid ?? 0;
        if (t.rentStatus === 'late' && deposit > 0) {
          this.state.money += deposit;
          this.state.totalEarned += deposit;
          this.logBankTx(`Potong Deposit Pengusiran Kamar ${room.id} (${name})`, deposit, 'sewa');
          this.ensureRisk().evictDisciplineUntilDay = this.state.day + ECONOMY_CONFIG.collection.evictDisciplineDays;
          this.clampRating(ECONOMY_CONFIG.collection.evictRatingPenalty, 'routine');
          this.toast(
            `${name} diusir! Deposit +${formatRupiah(deposit)} menutup utang. Rating −0,3★, tapi penghuni lain jadi tertib 2 minggu.`,
            'warn'
          );
        } else {
          if (evictionRefund > 0) {
            if (this.state.money < evictionRefund) {
              this.toast(
                `Saldo kurang! Butuh ${formatRupiah(evictionRefund)} untuk mengembalikan deposit/sisa sewa ${name}.`,
                'warn'
              );
              return;
            }
            this.state.money -= evictionRefund;
            this.logBankTx(`Pengembalian Deposit/Sewa Kamar ${room.id} (${name})`, -evictionRefund, 'lainnya');
          }
          this.clampRating(-0.25, 'routine');
          this.toast(
            evictionRefund > 0
              ? `${name} dikeluarkan dari Kamar ${room.id}. Pengembalian −${formatRupiah(evictionRefund)} & rating turun (−0,25★).`
              : `${name} dikeluarkan dari Kamar ${room.id}. Rating turun (−0,25★).`,
            'danger'
          );
        }
        // Evicted/kicked-out tenants must NEVER be counted as happy alumni recommending the kos!
        const spEvict = ensureStoryProgress(this.state);
        if (spEvict.tenantRoster) delete spEvict.tenantRoster[String(room.id)];
        room.tenant = null;
        sfx.playAlert();
        this.syncAndSave();
        this.closeModal();
      },
    });
    choices.push({
      label: 'Tutup obrolan',
      onSelect: () => {
        sfx.playClick();
        this.closeModal();
      },
    });

    this.openRpgDialogue({
      speakerName: t.name,
      speakerRole: `Kamar ${room.id} · ${t.archetypeLabel}`,
      text,
      metaHtml,
      portrait: this.portraitForTenant(t, roomIndex),
      portraitImage: this.portraitImageForTenant(t),
      choices,
    });
  }

  private settingsTab: SettingsTab = 'audio';

  private applyGraphicsPreset(lite: boolean, showToast = false) {
    this.graphicsLite = lite;
    try {
      localStorage.setItem(GFX_PRESET_KEY, lite ? 'lite' : 'standard');
    } catch {
      // ignore storage errors
    }
    this.renderer.shadowMap.enabled = !lite && !this.isMobileDevice;
    if (!lite) {
      this.renderer.shadowMap.needsUpdate = true;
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

  private openSettingsModal(tab?: SettingsTab) {
    if (tab) this.settingsTab = tab;
    const activeTab = this.settingsTab;
    const s = sfx.settings;

    this.openModal(
      'Pengaturan',
      renderSettingsModalHtml({
        activeTab,
        audio: { master: s.master, sfx: s.sfx, bgm: s.bgm, muted: s.muted },
        kosName: this.state.kosName || 'Kos Berkah',
        cameraMode: this.controls.cameraMode,
        graphicsLite: this.graphicsLite,
        weather: this.state.weather,
        branchCount: this.state.branchCount ?? 1,
        rating: this.state.rating,
        hasLandUpgrade: Boolean(this.state.upgrades.lahan_baru),
        saveSlots: listSaveSlots(localStorage),
        textSpeed: getTextSpeedId(localStorage),
        textScale: getTextScaleId(localStorage),
        motion: getMotionPreference(localStorage),
        difficulty: getDifficulty(this.state).id,
        errorLogCount: loadErrorLog(localStorage).length,
      })
    );

    for (const id of TEXT_SPEED_ORDER) {
      document.getElementById(`btn-text-speed-${id}`)?.addEventListener('click', () => {
        sfx.playClick();
        setTextSpeed(id, localStorage);
        this.toast(`Kecepatan teks dialog: ${TEXT_SPEEDS[id].label}.`);
        this.openSettingsModal('kos');
      });
    }

    for (const id of TEXT_SCALE_ORDER) {
      document.getElementById(`btn-text-scale-${id}`)?.addEventListener('click', () => {
        sfx.playClick();
        setTextScale(id, localStorage);
        applyTextScaleToBody(id, document.body.classList);
        this.toast(`Ukuran teks UI: ${TEXT_SCALES[id].label}.`);
        this.openSettingsModal('kos');
      });
    }

    for (const pref of ['auto', 'reduce'] as MotionPreference[]) {
      document.getElementById(`btn-motion-${pref}`)?.addEventListener('click', () => {
        sfx.playClick();
        setMotionPreference(pref, localStorage);
        const reduced = resolveReducedMotion(
          pref,
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
        );
        applyReducedMotionToBody(reduced, document.body.classList);
        this.toast(
          pref === 'reduce'
            ? 'Animasi UI dikurangi (transisi & animasi menu dimatikan).'
            : reduced
              ? 'Animasi UI ikut setelan HP — HP kamu meminta animasi dikurangi.'
              : 'Animasi UI kembali normal.'
        );
        this.openSettingsModal('kos');
      });
    }

    for (const i of [1, 2, 3]) {
      document.getElementById(`btn-slot-save-${i}`)?.addEventListener('click', () => {
        sfx.playClick();
        const existing = listSaveSlots(localStorage)[i - 1];
        // Sebagian webview memblokir window.prompt: jangan sampai tombol Simpan jadi diam saja.
        let noteInput: string | null = '';
        try {
          noteInput =
            typeof window.prompt === 'function'
              ? window.prompt(
                  `Beri nama / catatan untuk Slot ${i} (opsional, mis. "Sebelum beli Blok B"):`,
                  existing?.note ?? ''
                )
              : '';
        } catch {
          noteInput = '';
        }
        if (noteInput === null) return;
        const cleanNote = noteInput.trim().slice(0, 40);
        sfx.playCash();
        this.save();
        if (saveToSlot(localStorage, i, Date.now(), cleanNote)) {
          this.toast(
            cleanNote
              ? `Progres disimpan ke Slot ${i} ("${cleanNote}", Hari ${this.state.day}).`
              : `Progres disimpan ke Slot ${i} (Hari ${this.state.day}).`
          );
        } else {
          sfx.playAlert();
          this.toast('Belum ada save aktif untuk disalin ke slot.', 'warn');
        }
        this.openSettingsModal('save');
      });
      document.getElementById(`btn-slot-load-${i}`)?.addEventListener('click', () => {
        const raw = readSlot(localStorage, i);
        if (!raw) {
          sfx.playAlert();
          this.toast(`Slot ${i} kosong.`, 'warn');
          return;
        }
        try {
          const parsed = JSON.parse(raw) as GameState;
          if (!isValidSaveState(parsed)) throw new Error('invalid');
          // Simpan progres sekarang ke ring backup dulu supaya salah muat masih bisa dipulihkan.
          this.save();
          rotateBackup(localStorage);
          localStorage.setItem(SAVE_KEY, JSON.stringify(parsed));
          const loaded = loadState();
          if (!loaded) throw new Error('invalid');
          this.state = loaded;
          this.hasExistingSave = true;
          this.world.setPlayerAppearance(this.state.player);
          this.world.setKosName(this.state.kosName || 'Kos Berkah');
          this.syncAndSave();
          sfx.playCash();
          this.closeModal();
          this.toast(`Slot ${i} dimuat: "${this.state.kosName}" (Hari ${this.state.day}).`);
        } catch {
          sfx.playAlert();
          this.toast(`Slot ${i} rusak atau tidak valid.`, 'danger');
        }
      });
      document.getElementById(`btn-slot-delete-${i}`)?.addEventListener('click', () => {
        sfx.playClick();
        const meta = listSaveSlots(localStorage)[i - 1];
        const desc = meta ? `"${meta.kosName}" (Hari ${meta.day})` : `Slot ${i}`;
        if (!window.confirm(`Yakin hapus permanen Slot ${i}: ${desc}?`)) return;
        deleteSlot(localStorage, i);
        this.toast(`Slot ${i} berhasil dikosongkan.`);
        this.openSettingsModal('save');
      });
    }

    this.elModalBody.querySelectorAll<HTMLButtonElement>('[data-set-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.playClick();
        this.openSettingsModal(btn.dataset.setTab as SettingsTab);
      });
    });

    const rngMaster = document.getElementById('rng-master') as HTMLInputElement | null;
    const rngSfx = document.getElementById('rng-sfx') as HTMLInputElement | null;
    const rngBgm = document.getElementById('rng-bgm') as HTMLInputElement | null;

    rngMaster?.addEventListener('input', () => {
      const v = Number(rngMaster.value) / 100;
      document.getElementById('lbl-vol-master')!.textContent = `${rngMaster.value}%`;
      sfx.updateSettings({ master: v });
    });
    rngSfx?.addEventListener('input', () => {
      const v = Number(rngSfx.value) / 100;
      document.getElementById('lbl-vol-sfx')!.textContent = `${rngSfx.value}%`;
      sfx.updateSettings({ sfx: v });
    });
    rngBgm?.addEventListener('input', () => {
      const v = Number(rngBgm.value) / 100;
      document.getElementById('lbl-vol-bgm')!.textContent = `${rngBgm.value}%`;
      sfx.updateSettings({ bgm: v });
    });

    document.getElementById('btn-toggle-mute')?.addEventListener('click', () => {
      sfx.updateSettings({ muted: !sfx.settings.muted });
      if (!sfx.settings.muted) sfx.playClick();
      this.openSettingsModal('audio');
    });
    document.getElementById('btn-test-sfx')?.addEventListener('click', () => {
      sfx.playCash();
    });
    document.getElementById('btn-save-kos-name')?.addEventListener('click', () => {
      const inp = document.getElementById('inp-kos-name') as HTMLInputElement;
      const val = (inp.value || '').trim().slice(0, 18) || 'Kos Berkah';
      this.state.kosName = val;
      this.world.setKosName(val);
      const h1 = document.querySelector('#start-overlay h1');
      if (h1) h1.textContent = val;
      sfx.playCash();
      this.toast(`Nama kos diubah menjadi "${val}"! Cek papan nama di gerbang & fasad!`);
      this.save();
    });
    document.getElementById('btn-edit-char')?.addEventListener('click', () => {
      sfx.playClick();
      this.closeModal();
      this.controls.enabled = false;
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
          this.controls.enabled = true;
          this.toast(`Karakter ${appearance.name} & nama "${kosName}" berhasil disimpan!`);
        },
        this.state.kosName,
        () => {
          this.controls.enabled = true;
        }
      );
    });
    document.getElementById('btn-set-cam')?.addEventListener('click', () => {
      sfx.playClick();
      this.controls.toggleCameraMode();
      this.openSettingsModal('kos');
    });
    document.getElementById('btn-toggle-weather')?.addEventListener('click', () => {
      sfx.playClick();
      this.state.weather =
        this.state.weather === 'rain' ? 'snow' : this.state.weather === 'snow' ? 'sunny' : 'rain';
      this.syncAndSave();
      this.toast(
        this.state.weather === 'rain'
          ? 'Cuaca berubah jadi Hujan Deras! Warga & penghuni langsung buka payung!'
          : this.state.weather === 'snow'
          ? 'Musim Salju tiba! Salju turun menyelimuti halaman & pohon pinus bersalju muncul!'
          : 'Cuaca kembali Cerah!'
      );
      this.openSettingsModal('kos');
    });
    document.getElementById('btn-download-save-json')?.addEventListener('click', () => {
      sfx.playClick();
      const json = JSON.stringify(this.state, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `juragan-kos-hari-${this.state.day}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      this.toast('File backup .json berhasil diunduh!');
    });
    document.getElementById('btn-upload-save-json')?.addEventListener('click', () => {
      sfx.playClick();
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const parsed = JSON.parse(text) as GameState;
          if (
            !parsed ||
            typeof parsed !== 'object' ||
            typeof parsed.money !== 'number' ||
            !Number.isFinite(parsed.money) ||
            !Array.isArray(parsed.rooms) ||
            parsed.rooms.length === 0 ||
            parsed.rooms.length > 24
          ) {
            throw new Error('Format file save tidak valid');
          }
          // Reject duplicate room IDs and sanitize/clamp imported fields against XSS & extreme values
          const seenRoomIds = new Set<number>();
          for (const r of parsed.rooms) {
            if (!r || typeof r.id !== 'number' || !Number.isInteger(r.id) || seenRoomIds.has(r.id)) {
              throw new Error('ID kamar tidak valid atau duplikat');
            }
            seenRoomIds.add(r.id);
          }
          parsed.money = Math.max(-50_000_000, Math.min(999_000_000, Math.round(parsed.money)));
          parsed.day =
            typeof parsed.day === 'number' && Number.isFinite(parsed.day)
              ? Math.max(1, Math.min(9999, Math.floor(parsed.day)))
              : 1;
          parsed.rating =
            typeof parsed.rating === 'number' && Number.isFinite(parsed.rating)
              ? Math.max(1.0, Math.min(5.0, parsed.rating))
              : 2.5;
          parsed.kosName = String(parsed.kosName || 'Kos Berkah')
            .replace(/[<>"'&]/g, '')
            .trim()
            .slice(0, 18) || 'Kos Berkah';
          if (parsed.player && typeof parsed.player.name === 'string') {
            parsed.player.name = parsed.player.name.replace(/[<>"'&]/g, '').trim().slice(0, 20) || 'Juragan';
          }
          parsed.testMode = false;
          // Simpan save yang sekarang ke ring backup dulu, supaya salah impor masih bisa dipulihkan.
          rotateBackup(localStorage);
          localStorage.setItem(SAVE_KEY, JSON.stringify(parsed));
          const loaded = loadState();
          if (!loaded) throw new Error('Gagal memuat data save');
          this.state = loaded;
          this.ensureRoomsAligned();
          this.syncAndSave();
          this.closeModal();
          this.toast(`Backup Hari ${this.state.day} berhasil dimuat!`);
        } catch {
          sfx.playAlert();
          this.toast('File save .json tidak valid atau rusak!', 'danger');
        }
      };
      input.click();
    });
    document.getElementById('btn-photo-mode')?.addEventListener('click', () => {
      sfx.playClick();
      this.closeModal();
      this.enterPhotoMode();
    });
    document.getElementById('btn-toggle-gfx')?.addEventListener('click', () => {
      sfx.playClick();
      this.applyGraphicsPreset(!this.graphicsLite, true);
      this.openSettingsModal('kos');
    });
    document.getElementById('btn-prestige-branch')?.addEventListener('click', () => {
      if (!this.state.upgrades.lahan_baru || this.state.rating < 4.8) {
        sfx.playAlert();
        this.toast('Syarat Buka Cabang Baru: punya Blok B & Rating minimal 4.8!', 'warn');
        return;
      }
      sfx.playCash();
      const nextBranch = (this.state.branchCount ?? 1) + 1;
      const keepPlayer = { ...this.state.player };
      const keepName = this.state.kosName;
      const keepDifficulty = getDifficulty(this.state).id;
      this.state = createInitialState(keepDifficulty);
      this.state.player = keepPlayer;
      this.state.kosName = keepName;
      this.state.branchCount = nextBranch;
      this.state.money = 1_500_000;
      this.syncAndSave();
      this.closeModal();
      this.toast(`Selamat! Cabang #${nextBranch} dibuka dengan bonus sewa permanen +${(nextBranch - 1) * 25}%!`);
    });
    document.getElementById('btn-unlock-all')?.addEventListener('click', () => {
      sfx.playCash();
      this.unlockAllForTesting();
      this.closeModal();
    });
    document.getElementById('btn-open-help')?.addEventListener('click', () => {
      sfx.playClick();
      this.openHelpModal();
    });
    document.getElementById('btn-replay-tour')?.addEventListener('click', () => {
      sfx.playClick();
      this.closeModal();
      this.startHudOnboardingTour(true);
    });
    document.getElementById('btn-copy-error-log')?.addEventListener('click', async () => {
      sfx.playClick();
      const report = formatErrorReport(loadErrorLog(localStorage), {
        appVersion: APP_VERSION,
        saveVersion: this.state.saveVersion ?? 2,
        day: this.state.day,
        userAgent: navigator.userAgent,
      });
      try {
        await navigator.clipboard.writeText(report);
        this.toast('Log error disalin ke clipboard — siap ditempel di laporan bug!');
      } catch {
        this.openModal(
          'Laporan Log Error',
          `<div class="dialog-bubble" style="font-size:12px;margin-bottom:8px;">Salin teks di bawah ini untuk dikirim saat lapor bug:</div>
           <textarea readonly style="width:100%;height:170px;font-family:monospace;font-size:11px;padding:8px;border-radius:8px;border:1px solid #d6d3d1;">${report.replace(/</g, '&lt;')}</textarea>`
        );
      }
    });
    document.getElementById('btn-export-save')?.addEventListener('click', () => {
      sfx.playClick();
      this.openExportSaveModal();
    });
    document.getElementById('btn-import-save')?.addEventListener('click', () => {
      sfx.playClick();
      this.openImportSaveModal();
    });
    document.getElementById('btn-reset-in-menu')?.addEventListener('click', () => {
      sfx.playAlert();
      clearAllSaveProgress(localStorage);
      this.state = createInitialState(getDifficulty(this.state).id);
      this.syncAndSave();
      this.closeModal();
      this.toast('Game dimulai ulang dari Hari 1!', 'warn');
    });
  }

  private unlockAllForTesting() {
    ensureStoryProgress(this.state).prologueSeen = true;
    this.state.testMode = true;
    this.state.money = Math.max(this.state.money, 50_000_000);
    this.state.totalEarned = Math.max(this.state.totalEarned, 50_000_000);
    this.state.rating = 5.0;
    this.state.wifiBroken = false;
    const riskTes = this.ensureRisk();
    riskTes.loanBalance = 0;
    riskTes.criticalDebtStartDay = null;
    riskTes.emergencyRescueStartDay = null;
    riskTes.laundrySupplies = 999;
    riskTes.warungSupplies = 999;

    // Unlock ALL upgrades except laundry_mewah in Mode Tes
    this.state.upgrades = createDefaultUpgrades(true, { laundry_mewah: false });

    // Ensure rooms 201-203 (Lantai 2), 301-303 (Blok B Lt.1), and 401-403 (Blok B Lt.2) exist
    for (const id of [201, 202, 203]) {
      if (!this.state.rooms.some((r) => r.id === id)) {
        this.state.rooms.push(createRoom(id, 2, 'A', true, false));
      }
    }
    for (const id of [301, 302, 303]) {
      if (!this.state.rooms.some((r) => r.id === id)) {
        this.state.rooms.push(createRoom(id, 1, 'B', true, false));
      }
    }
    for (const id of [401, 402, 403]) {
      if (!this.state.rooms.some((r) => r.id === id)) {
        this.state.rooms.push(createRoom(id, 2, 'B', true, false));
      }
    }
    this.ensureRoomsAligned();

    // Give +5 stock of every furniture & decor item for free testing
    for (const item of FURNITURE_CATALOG) {
      this.state.inventory[item.id] = Math.max(this.state.inventory[item.id] || 0, 5);
    }

    // Showcase different wall paints & luxury furniture across rooms while keeping rooms ready for tenants
    const samplePaints: Array<'pink' | 'sage' | 'biru' | 'lavender' | 'modern' | 'krem'> = [
      'pink',
      'sage',
      'biru',
      'lavender',
      'modern',
      'pink',
      'sage',
      'biru',
      'lavender',
    ];
    this.state.rooms.forEach((room, idx) => {
      room.lampBroken = false;
      room.wallPaint = samplePaints[idx % samplePaints.length];
      room.furniture.kasur_mewah = true;
      room.furniture.ac = true;
      room.furniture.meja_bagus = true;
      room.furniture.lemari = true;
      room.furniture.karpet = true;
      room.furniture.tanaman = true;
      room.furniture.poster = true;
      if (idx % 3 === 0) {
        room.furniture.kloset = true;
        room.furniture.shower = true;
        room.furniture.wastafel = true;
      }
    });

    // Populate a few tenants so monthly billing, WhatsApp complaints, calendar & bank are immediately testable!
    const demoComplaints: TenantComplaint[] = [
      {
        id: 'cmp_ac_bocor_1',
        kind: 'ac_bocor',
        message: 'Juragan! AC di kamar saya bocor netes air ke lantai, tolong panggil teknisi AC dong!',
        rewardMoney: 0,
        repairCost: 135_000,
        resolved: false,
      },
      {
        id: 'cmp_plafon_2',
        kind: 'plafon_rusak',
        message: 'Aduh Juragan, plafon kamar saya rusak & rembes air hujan, bahaya nih!',
        rewardMoney: 0,
        repairCost: 175_000,
        resolved: false,
      },
      {
        id: 'cmp_listrik_3',
        kind: 'mati_lampu',
        message: 'Juragan! Lampu kamar saya mati & MCB jepret nih, tolong panggil tukang listrik!',
        rewardMoney: 0,
        repairCost: 95_000,
        resolved: false,
      },
      {
        id: 'cmp_paint_4',
        kind: 'paint',
        targetPaint: 'pink',
        message: 'Juragan, aku pengen ganti cat tembok kamar jadi Pink Pastel biar estetik! Kalau diganti aku bayar harga cat + bonus Rp 10.000!',
        rewardMoney: getWallPaint('pink').price + 10_000,
        resolved: false,
      },
      {
        id: 'cmp_ac_5',
        kind: 'ac',
        message: 'Siang-siang gerah banget Juragan, boleh pasangin AC di kamarku gak?',
        rewardMoney: 220_000,
        resolved: false,
      },
    ];
    let cIdx = 0;
    const demoActivities: Record<number, TenantActivity> = {
      0: 'sleeping',
      1: 'chatting_yard',
      3: 'chatting_yard',
      4: 'in_room',
      6: 'garden_bench',
    };
    const demoBillOffsets: Record<number, number> = {
      0: 0, // Jatuh tempo hari ini!
      1: 7,
      3: -2, // Nunggak 2 hari!
      4: 15,
      6: 24,
    };
    this.state.whatsappMessages = [];
    this.state.bankHistory = [
      { id: 'tx_init_1', day: 1, title: 'Saldo Awal Mode Tes', amount: 50_000_000, category: 'lainnya' },
    ];
    for (const idx of [0, 1, 3, 4, 6]) {
      const room = this.state.rooms[idx];
      if (room && !room.tenant) {
        const t = generateProspectiveTenant(true);
        const match = evaluateTenantRoomMatch(t, room);
        t.agreedRent = computeRoomRent(room.furniture, room.wallPaint, true) + match.bonusRent;
        t.matchScore = match.matchedCount;
        t.rentStatus = idx === 0 ? 'due' : idx === 3 ? 'late' : 'paid';
        t.missedPayments = idx === 3 ? 1 : 0;
        t.nextBillDay = this.state.day + (demoBillOffsets[idx] ?? 30);
        t.daysStayed = 3;
        t.activity = demoActivities[idx] ?? 'in_room';
        if (t.activity === 'sleeping') room.doorOpen = false;
        const baseCmp = demoComplaints[cIdx % demoComplaints.length];
        t.complaint = { ...baseCmp, id: `${baseCmp.id}_r${room.id}` };
        cIdx++;
        room.tenant = t;
        this.pushWaComplaint(idx, t.complaint);
      }
    }

    // Spawn an active Ojol food delivery at the gate right away so Andi can test it!
    const firstTenant = this.state.rooms[0]?.tenant;
    this.state.ojolOrder = {
      active: true,
      roomIndex: 0,
      tenantName: firstTenant?.name || 'Anak Kos',
      itemLabel: 'Nasi Goreng & Es Teh (Ojol)',
      orderType: 'food',
      pickedUp: false,
    };

    // Keep a prospective tenant waiting at the gate so interview & wishlist matching can be tested immediately
    if (!this.state.prospectiveTenant) {
      this.state.prospectiveTenant = generateProspectiveTenant(
        true,
        this.getAvailableRoomRents(),
        this.getExistingTenantNames()
      );
    }

    // Activate Laundry Simulator at 10:30 pagi with 2 customers ready at Blok B; Warung Bu Dewi is always open across the street!
    this.state.sideBusiness = 'laundry';
    this.state.timeOfDay = 10.5;
    this.state.laundry = createDefaultLaundryState();
    this.spawnLaundryCustomer(true);
    this.spawnLaundryCustomer(true);

    this.syncAndSave();
    this.toast('Mode Tes aktif! Semua fitur terbuka: Rp 50 jt, Lantai 2, Blok B Laundry, & Warung Pecel Bu Dewi di seberang kos!');
  }

  private getAvailableRoomRents(): number[] {
    const lux = this.state.upgrades.fasad_mewah;
    const vacantWithBed = this.state.rooms.filter((r) => !r.tenant && roomHasBed(r));
    const source = vacantWithBed.length > 0 ? vacantWithBed : this.state.rooms;
    return source.map((r) => computeRoomRent(r.furniture, r.wallPaint, lux));
  }

  private getExistingTenantNames(): string[] {
    return this.state.rooms
      .map((r) => r.tenant?.name)
      .filter((n): n is string => Boolean(n));
  }

  private ensureLaundry(): LaundryState {
    if (!this.state.laundry || !Array.isArray(this.state.laundry.machines) || this.state.laundry.machines.length < 3) {
      this.state.laundry = createDefaultLaundryState();
    }
    return this.state.laundry;
  }

  private lastLaundryServeBarHtml = '';

  /** Auto-switch Warteg-style fixed camera inside Laundry between stacked machines & customer counter! */
  private focusLaundryCamera(target: 'machines' | 'counter') {
    if (this.state.sideBusiness !== 'laundry') return;
    const p = this.controls.playerPos;
    const insideLaundry = p.x >= 18.08 && p.x <= 20.95 && p.z >= 0.08 && p.z <= 4.98;
    if (!insideLaundry) return;
    if (this.controls.laundryCamView !== 'free') {
      this.controls.laundryCamView = target;
    }
    this.controls.charFacingYaw = target === 'machines' ? Math.PI / 2 : -Math.PI / 2;
    this.updateLaundryServeBar();
  }

  private updateLaundryServeBar() {
    const bar = document.getElementById('laundry-serve-bar');
    if (!bar) return;
    const p = this.controls.playerPos;
    const insideLaundry =
      this.started &&
      !this.modalOpen &&
      !this.phone.visible &&
      this.state.sideBusiness === 'laundry' &&
      this.state.upgrades.lahan_baru &&
      p.x >= 18.08 &&
      p.x <= 20.95 &&
      p.z >= 0.08 &&
      p.z <= 4.98;

    if (!insideLaundry) {
      if (!bar.classList.contains('hidden')) bar.classList.add('hidden');
      return;
    }
    if (bar.classList.contains('hidden')) bar.classList.remove('hidden');

    const laundry = this.ensureLaundry();
    const held = laundry.held;
    const view = this.controls.laundryCamView;
    const heldText = held
      ? held.clean
        ? `✨ Bawa Kering: ${held.customerName}`
        : `🧺 Bawa Kotor: ${held.customerName} (${held.clothesCount} pcs)`
      : '🖐️ Tangan Kosong · Mode Jaga Laundry';

    let slotsHtml = '';
    if (view === 'machines') {
      slotsHtml = laundry.machines
        .map((m, i) => {
          const pct = Math.round(m.progress * 100);
          if (m.status === 'idle') {
            const canLoad = Boolean(held && !held.clean);
            return `<button class="lbar-slot-btn ${canLoad ? 'action' : ''}" data-lbar-mach="${i}" ${canLoad ? '' : 'disabled'}>M${i + 1}: ${canLoad ? '⬇️ Isi Bawah' : 'Kosong'}</button>`;
          }
          if (m.status === 'prep_wash') {
            return `<button class="lbar-slot-btn warn" data-lbar-mach="${i}">M${i + 1}: 🧴 Sabun & Cuci</button>`;
          }
          if (m.status === 'washing') {
            return `<button class="lbar-slot-btn" data-lbar-mach="${i}">M${i + 1}: 🫧 Cuci ${pct}%</button>`;
          }
          if (m.status === 'washed') {
            return `<button class="lbar-slot-btn warn" data-lbar-mach="${i}">M${i + 1}: ⬆️ Keringkan</button>`;
          }
          if (m.status === 'drying') {
            return `<button class="lbar-slot-btn" data-lbar-mach="${i}">M${i + 1}: 🔥 Kering ${pct}%</button>`;
          }
          return `<button class="lbar-slot-btn ready" data-lbar-mach="${i}" ${held ? 'disabled' : ''}>M${i + 1}: ✨ Ambil</button>`;
        })
        .join('');
    } else {
      slotsHtml = [0, 1, 2]
        .map((idx) => {
          const c = laundry.customers[idx];
          if (!c) return `<button class="lbar-slot-btn" disabled>Konter ${idx + 1}: Kosong</button>`;
          const canPay = Boolean(held && held.clean && held.customerId === c.id);
          if (c.status === 'waiting_dropoff') {
            return `<button class="lbar-slot-btn action" data-lbar-cust="${idx}" ${held ? 'disabled' : ''}>👤 ${c.name}<br/>Terima (${c.clothesCount} pcs)</button>`;
          }
          if (canPay) {
            const tag = c.paymentMethod === 'qris' ? '📱 QRIS' : '💵 Tunai';
            return `<button class="lbar-slot-btn ready" data-lbar-cust="${idx}">👤 ${c.name}<br/>Kasir ${tag}</button>`;
          }
          return `<button class="lbar-slot-btn" data-lbar-cust="${idx}">👤 ${c.name}<br/>Menunggu...</button>`;
        })
        .join('');
    }

    const html = `
      <div class="lbar-top">
        <span class="lbar-held">${heldText}</span>
        <div class="lbar-tabs">
          <button class="lbar-tab ${view === 'counter' ? 'active' : ''}" data-lbar-view="counter">👥 Konter</button>
          <button class="lbar-tab ${view === 'machines' ? 'active' : ''}" data-lbar-view="machines">🫧 Mesin</button>
          <button class="lbar-tab ${view === 'free' ? 'active' : ''}" data-lbar-view="free">🎥 Bebas</button>
          <button class="lbar-tab exit" data-lbar-exit="1">Keluar</button>
        </div>
      </div>
      <div class="lbar-slots">${slotsHtml}</div>
    `;
    if (html !== this.lastLaundryServeBarHtml) {
      this.lastLaundryServeBarHtml = html;
      bar.innerHTML = html;
    }
  }

  private isLaundryOpen(): boolean {
    return (
      this.state.sideBusiness === 'laundry' &&
      !this.state.laundry?.manuallyClosed &&
      this.state.timeOfDay >= LAUNDRY_OPEN_HOUR &&
      this.state.timeOfDay < LAUNDRY_CLOSE_HOUR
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
    const pricePerItem = this.state.upgrades.laundry_mewah ? 7_000 : LAUNDRY_PRICE_PER_ITEM;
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
    const spec = SIDE_BUSINESS_CATALOG.find((x) => x.id === 'warung');
    const price = spec?.price ?? 850_000;
    this.openModal(
      '🍢 Buka Warung Tenda Pecel Ayam, Lele & Sate',
      `
        <div class="dialog-bubble">
          Lapak strategis di <b>lahan rumput tengah antara rumah warga seberang kosan</b>! Modal ramah pemula dan bisa jalan <b>barengan sama Laundry Blok B</b>.
        </div>
        <div style="font-size:12.5px; color:#334155; background:#fff7ed; border:1px solid #fed7aa; border-radius:10px; padding:10px; margin-bottom:12px;">
          • <b>Menu:</b> Pecel Ayam, Pecel Lele, Sate Usus, Sate Kulit Ayam + Es Teh Manis, Kopi & Susu<br/>
          • <b>Masak Real + Kasir:</b> Goreng di wajan / bakar sate kipas arang (angkat pas matang emas!), seduh minuman, lalu kasih kembalian Tunai / QRIS<br/>
          • <b>Jam Buka:</b> 10:00 – 23:00 WIB · <b>Modal:</b> ${formatRupiah(price)}
        </div>
        <button id="btn-buy-warung-tenda" class="btn-primary" style="width:100%;">
          🍢 Buka Warung Tenda (${formatRupiah(price)})
        </button>
      `
    );
    document.getElementById('btn-buy-warung-tenda')?.addEventListener('click', () => {
      if (this.state.money < price) {
        sfx.playAlert();
        this.toast(`Uang kurang! Butuh ${formatRupiah(price)}.`, 'danger');
        return;
      }
      this.state.money -= price;
      this.state.warungTendaOwned = true;
      this.clampRating(0.25);
      sfx.playCash();
      this.ensureWarung();
      this.warungSpawnTimer = 1.5;
      if (this.state.timeOfDay >= 10 && this.state.timeOfDay < 23 && this.state.warung!.customers.length === 0) {
        this.spawnWarungCustomer();
      }
      this.toast('Warung Tenda Pecel Ayam, Lele & Sate resmi buka di lahan rumput seberang kos! Layani pembeli jam 10:00–23:00.');
      this.syncAndSave();
      this.closeModal();
    });
  }

  private isBuDewiOpen(): boolean {
    const h = ((this.state.timeOfDay % 24) + 24) % 24;
    return h >= 17 || h < 3;
  }

  private openBuDewiWarungModal() {
    if (!this.isBuDewiOpen()) {
      const h = Math.floor(((this.state.timeOfDay % 24) + 24) % 24);
      const m = Math.floor((((this.state.timeOfDay % 1) + 1) % 1) * 60);
      const clockStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      this.openModal(
        '🌙 Warung Pecel Bu Dewi — TUTUP',
        `
          <div style="text-align:center;padding:12px 6px;">
            <div style="font-size:38px;margin-bottom:8px;">🏮</div>
            <div style="font-size:15px;font-weight:800;color:#b91c1c;margin-bottom:6px;">Warung Tutup</div>
            <div style="font-size:13px;color:#475569;line-height:1.5;margin-bottom:14px;">
              Sekarang masih jam <b>${clockStr}</b>.<br/>
              Warung Pecel Bu Dewi buka setiap sore–malam jam <b>17:00 – 03:00 pagi</b>.<br/>
              Mampir lagi nanti sore ya, Juragan!
            </div>
            <button id="btn-budewi-closed-ok" class="btn-primary" style="width:100%;">Oke, Nanti Malam ke Sini</button>
          </div>
        `
      );
      document.getElementById('btn-budewi-closed-ok')?.addEventListener('click', () => this.closeModal());
      return;
    }

    const order = this.state.buDewiOrder;
    const menu = [
      { id: 'ayam', label: '🍗 Pecel Ayam + Nasi', price: 18_000, energy: 45 },
      { id: 'lele', label: '🐟 Pecel Lele + Nasi', price: 15_000, energy: 38 },
      { id: 'usus', label: '🍢 Sate Usus (3 tusuk)', price: 10_000, energy: 24 },
      { id: 'kulit', label: '🍢 Sate Kulit Ayam (3 tusuk)', price: 11_000, energy: 26 },
      { id: 'esteh', label: '🧊 Es Teh Manis', price: 5_000, energy: 16 },
      { id: 'kopi', label: '☕ Kopi Panas', price: 6_000, energy: 22 },
      { id: 'susu', label: '🥛 Susu Hangat', price: 7_000, energy: 25 },
    ];

    const errandHtml =
      order && !order.pickedUp
        ? `
          <div style="background:#fff7ed;border:2px solid #f97316;border-radius:12px;padding:10px;margin-bottom:12px;">
            <div style="font-size:12.5px;font-weight:800;color:#c2410c;margin-bottom:4px;">📦 Titipan Anak Kos (${order.tenantName})</div>
            <div style="font-size:12.5px;color:#334155;margin-bottom:8px;">
              Pesanan: <b>${order.itemLabel}</b> · Harga: <b>${formatRupiah(order.cost)}</b> (${
                order.paidUpfront
                  ? `uang makan sudah dititip di muka · antar dapat tip <b>${formatRupiah(order.tip)}</b>`
                  : `diganti + tip <b>${formatRupiah(order.tip)}</b>`
              })
            </div>
            <button id="btn-budewi-errand" class="btn-primary" style="width:100%;">
              🍢 Beli & Bungkus Titipan ${order.tenantName} (${formatRupiah(order.cost)})
            </button>
          </div>
        `
        : order && order.pickedUp
          ? `
            <div style="background:#ecfdf5;border:1px solid #86efac;border-radius:10px;padding:8px 10px;margin-bottom:10px;font-size:12px;color:#166534;font-weight:700;">
              ✅ Bungkusan ${order.itemLabel} sudah dibawa! Antar balik ke ${order.tenantName} di kos ya.
            </div>
          `
          : '';

    const curEnergy = Math.round(this.state.energy ?? 100);
    const itemsHtml = menu
      .map(
        (m) => `
          <div class="shop-item" style="padding:8px 10px;">
            <div>
              <strong>${m.label}</strong>
              <div style="font-size:11.5px;color:#15803d;font-weight:700;">+${m.energy}⚡ Energi</div>
            </div>
            <button class="btn-primary btn-budewi-buy" data-id="${m.id}" style="padding:6px 10px;font-size:12px;">
              Beli (${formatRupiah(m.price)})
            </button>
          </div>
        `
      )
      .join('');

    const spDewi = ensureStoryProgress(this.state);
    const dewiEp = spDewi.buDewiEpisode ?? 0;
    const dewiMinDays = [2, 6, 11];
    const dewiStoryReady = dewiEp < 3 && this.state.day >= dewiMinDays[dewiEp];
    const dewiStoryHtml = dewiStoryReady
      ? `
        <button id="btn-budewi-story" class="btn-warn" style="width:100%;margin-bottom:10px;font-weight:800;">
          💬 Ngobrol Cerita Pribadi Bu Dewi (Episode ${dewiEp + 1}/3)
        </button>
      `
      : '';

    this.openModal(
      '🍢 Warung Pecel Bu Dewi',
      `
        <div class="dialog-bubble" style="margin-bottom:10px;">
          <b>Bu Dewi:</b> "Monggo Juragan! Baru goreng ayam & bakar sate usus hangat nih. Mau makan buat isi energi (sekarang <b>${curEnergy}%⚡</b>) atau beli titipan anak kos?"
        </div>
        ${dewiStoryHtml}
        ${errandHtml}
        <div style="font-size:12px;font-weight:800;color:#9a3412;margin-bottom:6px;">🍽️ Jajan Sendiri (Isi Energi Juragan):</div>
        <div class="shop-list">${itemsHtml}</div>
      `
    );

    document.getElementById('btn-budewi-story')?.addEventListener('click', () => {
      this.openBuDewiStoryEpisode(dewiEp);
    });

    document.getElementById('btn-budewi-errand')?.addEventListener('click', () => {
      if (!order || order.pickedUp) return;
      if (this.state.money < order.cost) {
        sfx.playAlert();
        this.toast(`Uang kurang! Butuh ${formatRupiah(order.cost)} buat beli titipan ${order.tenantName}.`, 'danger');
        return;
      }
      this.state.money -= order.cost;
      order.pickedUp = true;
      sfx.playSizzle('fry');
      sfx.playCash();
      this.world.playPlayerGesture('wave', 0.9);
      const isPastBedtime = this.state.timeOfDay >= 21.5 || this.state.timeOfDay < 6;
      if (isPastBedtime) {
        const tRoom = this.state.rooms[order.roomIndex];
        if (tRoom?.tenant) this.adjustTenantSatisfaction(tRoom.tenant, -4);
        this.clampRating(-0.08, 'routine');
        this.toast(
          `Titipan ${order.tenantName} baru dibeli lewat jam tidur (21:30)! Rating turun (−0,08★). Tetap taruh di depan pintunya ya.`,
          'warn'
        );
      } else {
        this.toast(`Bu Dewi: "Ini bungkusannya Juragan!" Antar ${order.itemLabel} ke ${order.tenantName} sebelum jam tidur (21:30).`);
      }
      this.syncAndSave();
      this.closeModal();
    });

    this.elModalBody.querySelectorAll<HTMLButtonElement>('.btn-budewi-buy').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = menu.find((x) => x.id === btn.dataset.id);
        if (!item) return;
        if (this.state.money < item.price) {
          sfx.playAlert();
          this.toast(`Uang kurang! Butuh ${formatRupiah(item.price)}.`, 'danger');
          return;
        }
        this.state.money -= item.price;
        this.state.totalSpent = (this.state.totalSpent ?? 0) + item.price;
        this.state.energy = Math.min(100, (this.state.energy ?? 100) + item.energy);
        this.logBankTx(`Jajan Warung Bu Dewi: ${item.label}`, -item.price, 'belanja');
        sfx.playSizzle('fry');
        sfx.playBell();
        this.world.playPlayerGesture('celebrate', 0.85);
        this.world.spawnPlayerFeedback('sparkle');
        this.toast(`Mantap! Makan ${item.label} di Warung Bu Dewi (+${item.energy}⚡ Energi -> ${Math.round(this.state.energy)}%).`);
        this.syncAndSave();
        this.openBuDewiWarungModal();
      });
    });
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
    const w = this.ensureWarung();
    const cust = w.customers[slotIdx];
    if (!cust) return;
    const risk = this.ensureRisk();
    if (!hasSuppliesInStock(risk.warungSupplies, 1, this.state.testMode)) {
      sfx.playAlert();
      this.toast('Stok bahan baku Warung habis! Beli stok dulu di HP → Bank.', 'warn');
      return;
    }

    const spec = getWarungOrderSpec(cust.itemName);
    let cookState: 'raw' | 'cooking' | 'done' | 'burnt' = 'raw';
    let cookPct = 0; // 0..100; Golden perfect zone = 68..90!
    let flipped = false;
    let perfectCook = false;
    let hasRice = false;
    let hasSambal = false;
    let hasDrink = false;
    let cookTimer: number | null = null;

    const stopCookTimer = () => {
      if (cookTimer !== null) {
        window.clearInterval(cookTimer);
        cookTimer = null;
      }
    };

    const updateCookBarDom = () => {
      const fill = document.getElementById('wcook-fill') as HTMLElement | null;
      const lbl = document.getElementById('wcook-status') as HTMLElement | null;
      const liftBtn = document.getElementById('btn-wcook-lift') as HTMLButtonElement | null;
      if (!fill || !lbl) {
        stopCookTimer();
        return;
      }
      const pct = Math.min(100, Math.round(cookPct));
      fill.style.width = `${pct}%`;
      if (pct < 40) {
        fill.style.background = '#f59e0b';
        lbl.textContent = spec.isGrill ? `🔥 Membakar (${pct}%) — Kipas & balik biar rata!` : `🍳 Menggoreng (${pct}%) — Minyak mendesis...`;
      } else if (pct < 68) {
        fill.style.background = '#fb923c';
        lbl.textContent = flipped ? `🔥 Hampir matang (${pct}%) — Siap angkat di zona emas!` : `🔄 Balik lauk dulu (${pct}%) biar matang merata!`;
      } else if (pct <= 90) {
        fill.style.background = '#22c55e';
        lbl.textContent = `✨ MATANG EMAS (${pct}%) — ANGKAT SEKARANG!`;
        if (liftBtn) {
          liftBtn.className = 'btn-primary';
          liftBtn.textContent = spec.isGrill ? '🍢 Angkat Sate Matang!' : '🍳 Angkat dari Wajan!';
        }
      } else {
        cookState = 'burnt';
        stopCookTimer();
        sfx.playAlert();
        renderKitchen();
      }
    };

    const startCookingLoop = () => {
      stopCookTimer();
      cookState = 'cooking';
      cookPct = 8;
      flipped = false;
      sfx.playSizzle('fry');
      let sizzleTick = 0;
      cookTimer = window.setInterval(() => {
        if (!this.modalOpen) {
          stopCookTimer();
          return;
        }
        // Grill cooks slightly slower until fanned; frying oil cooks steadily
        cookPct += spec.isGrill ? 2.2 : 3.2;
        sizzleTick += 1;
        if (sizzleTick % 9 === 0) sfx.playSizzle('fry');
        updateCookBarDom();
      }, 120);
    };

    const renderKitchen = () => {
      const allReady = cookState === 'done' && hasRice && hasSambal && hasDrink;
      const cookVisual =
        cookState === 'raw'
          ? `
            <div style="font-size:12.5px;color:#78350f;margin-bottom:8px;">
              ${spec.isGrill ? `Arang menyala! Taruh <b>${spec.mainLabel}</b> mentah ke panggangan.` : `Minyak wajan panas! Masukkan <b>${spec.mainLabel}</b> mentah ke wajan.`}
            </div>
            <button id="btn-wcook-start" class="btn-primary" style="width:100%;">
              ${spec.isGrill ? `🍢 Taruh ${spec.mainLabel} di Panggangan` : `🥩 Masukkan ${spec.mainLabel} ke Wajan`}
            </button>
          `
          : cookState === 'cooking'
            ? `
              <div id="wcook-status" style="font-size:12px;font-weight:700;color:#9a3412;margin-bottom:6px;">
                ${spec.isGrill ? '🔥 Membakar...' : '🍳 Menggoreng...'}
              </div>
              <div style="position:relative;height:18px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin-bottom:8px;border:1px solid #cbd5e1;">
                <div style="position:absolute;left:68%;width:22%;top:0;bottom:0;background:rgba(34,197,94,0.32);border-left:2px dashed #16a34a;border-right:2px dashed #dc2626;z-index:2;"></div>
                <div id="wcook-fill" style="height:100%;width:${Math.round(cookPct)}%;background:#f59e0b;transition:width 0.1s linear;"></div>
              </div>
              <div style="display:flex;gap:6px;">
                ${spec.isGrill ? `<button id="btn-wcook-fan" class="btn-secondary" style="flex:1;">💨 Kipas Arang</button>` : ''}
                <button id="btn-wcook-flip" class="btn-secondary" style="flex:1;" ${flipped ? 'disabled' : ''}>${flipped ? '✅ Sudah Dibalik' : '🔄 Balik Lauk'}</button>
                <button id="btn-wcook-lift" class="btn-secondary" style="flex:1;">🍳 Angkat</button>
              </div>
            `
            : cookState === 'burnt'
              ? `
                <div style="font-size:12.5px;font-weight:700;color:#dc2626;margin-bottom:8px;">
                  🖤 Yah gosong! Kelamaan di ${spec.isGrill ? 'panggangan' : 'wajan'}. Buang & masak ulang yang baru!
                </div>
                <button id="btn-wcook-retry" class="btn-primary" style="width:100%;">🔄 Masak Ulang ${spec.mainLabel}</button>
              `
              : `
                <div style="font-size:13px;font-weight:800;color:#15803d;">
                  ✅ ${spec.mainLabel} Matang! ${perfectCook ? '⭐ Kematangan Emas Sempurna (+Rp 3.000 Tip!)' : '(Cukup matang)'}
                </div>
              `;

      this.openModal(
        `🔥 Masak Warung Tenda — ${cust.name}`,
        `
          <div class="dialog-bubble" style="margin-bottom:8px;">
            <b>${cust.name}:</b> "Bang/Mbak, pesan <b>${cust.itemName}</b> ya!"
          </div>
          <div style="background:#fff7ed;border:2px solid #fdba74;border-radius:12px;padding:10px;margin-bottom:10px;">
            <div style="font-size:12px;font-weight:800;color:#c2410c;margin-bottom:6px;">
              ${spec.isGrill ? '🔥 Stasiun 1: Panggangan Arang Sate' : '🍳 Stasiun 1: Wajan Minyak Panas'}
            </div>
            ${cookVisual}
          </div>
          <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:10px;margin-bottom:10px;">
            <div style="font-size:12px;font-weight:800;color:#334155;margin-bottom:6px;">🍽️ Stasiun 2: Susun Piring & Seduh Minuman</div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
              <button id="btn-w-rice" class="btn-secondary" style="font-size:11.5px;padding:8px 4px;${hasRice ? 'background:#dcfce7;color:#166534;border-color:#22c55e;' : ''}">${hasRice ? '✅' : '🍚'} Nasi Putih</button>
              <button id="btn-w-sambal" class="btn-secondary" style="font-size:11.5px;padding:8px 4px;${hasSambal ? 'background:#dcfce7;color:#166534;border-color:#22c55e;' : ''}">${hasSambal ? '✅' : '🌶️'} ${spec.isGrill ? 'Sambal Kecap' : 'Ulek Sambal'}</button>
              <button id="btn-w-drink" class="btn-secondary" style="font-size:11.5px;padding:8px 4px;${hasDrink ? 'background:#dcfce7;color:#166534;border-color:#22c55e;' : ''}">${hasDrink ? '✅' : ''} ${spec.drinkLabel}</button>
            </div>
          </div>
          <button id="btn-warung-serve" class="${allReady ? 'btn-primary' : 'btn-secondary'}" style="width:100%;" ${allReady ? '' : 'disabled'}>
            ${allReady ? `🍽️ Sajikan & Lanjut Kasir (${formatRupiah(cust.price + (perfectCook ? 3_000 : 0))})` : 'Masak lauk + siapkan nasi, sambal & minuman dulu'}
          </button>
        `
      );

      document.getElementById('btn-wcook-start')?.addEventListener('click', () => {
        startCookingLoop();
        renderKitchen();
      });
      document.getElementById('btn-wcook-retry')?.addEventListener('click', () => {
        startCookingLoop();
        renderKitchen();
      });
      document.getElementById('btn-wcook-fan')?.addEventListener('click', () => {
        cookPct = Math.min(95, cookPct + 9);
        sfx.playSizzle('fan');
        updateCookBarDom();
      });
      document.getElementById('btn-wcook-flip')?.addEventListener('click', () => {
        flipped = true;
        sfx.playSizzle('fry');
        renderKitchen();
      });
      document.getElementById('btn-wcook-lift')?.addEventListener('click', () => {
        if (cookPct < 55) {
          sfx.playAlert();
          this.toast('Masih mentah! Tunggu sampai masuk zona hijau/emas (68–90%).', 'warn');
          return;
        }
        stopCookTimer();
        perfectCook = cookPct >= 68 && cookPct <= 90 && flipped;
        cookState = 'done';
        sfx.playBell();
        renderKitchen();
      });
      document.getElementById('btn-w-rice')?.addEventListener('click', () => {
        if (!hasRice) {
          hasRice = true;
          sfx.playPlace();
          renderKitchen();
        }
      });
      document.getElementById('btn-w-sambal')?.addEventListener('click', () => {
        if (!hasSambal) {
          hasSambal = true;
          sfx.playPlace();
          renderKitchen();
        }
      });
      document.getElementById('btn-w-drink')?.addEventListener('click', () => {
        if (!hasDrink) {
          hasDrink = true;
          sfx.playPlace();
          renderKitchen();
        }
      });
      document.getElementById('btn-warung-serve')?.addEventListener('click', () => {
        if (!allReady) return;
        stopCookTimer();
        sfx.playClick();
        this.openWarungCashierModal(slotIdx, cust, perfectCook ? 3_000 : 0);
      });
    };

    renderKitchen();
  }

  private openWarungCashierModal(slotIdx: number, cust: import('./types').WarungCustomer, cookTip = 0) {
    const risk = this.ensureRisk();
    const recipeBonus = this.state.story?.mbahDarmiRecipeUnlocked || risk.bonusStarterRecipe
      ? ECONOMY_CONFIG.sideBusiness.mbahDarmiRecipeBonusPerServe
      : 0;
    const total = cust.price + recipeBonus + cookTip;
    const method = cust.paymentMethod ?? 'cash';

    const finalize = (note: string) => {
      const w = this.ensureWarung();
      const idx = w.customers.findIndex((c) => c.id === cust.id);
      if (idx >= 0) w.customers.splice(idx, 1);
      else if (slotIdx < w.customers.length) w.customers.splice(slotIdx, 1);
      if (!this.state.testMode) risk.warungSupplies = Math.max(0, (risk.warungSupplies ?? 1) - 1);
      w.todayServed += 1;
      w.todayRevenue += total;
      w.totalRevenue += total;
      this.state.money += total;
      this.state.totalEarned += total;
      const sp = ensureStoryProgress(this.state);
      sp.warungServedCount = (sp.warungServedCount ?? 0) + 1;
      this.logBankTx(`Warung Tenda: ${cust.itemName} (${cust.name})`, total, 'usaha');
      this.clampRating(0.03, 'routine');
      sfx.playCash();
      this.world.playPlayerGesture('wave', 0.95);
      this.world.spawnPlayerFeedback('cash');
      this.toast(`Layani ${cust.name} (${cust.itemName}) +${formatRupiah(total)} ${note}`);
      this.syncAndSave();
      this.closeModal();
      // Warteg-style chain: if another customer is waiting, let user jump right in via toast or click!
    };

    if (method === 'qris') {
      let qrisScanned = false;
      const renderQris = () => {
        this.openModal(
          `📱 Kasir QRIS Warung — ${cust.name}`,
          `
            <div class="dialog-bubble">
              <b>${cust.name}</b> bayar <b>${cust.itemName}</b> pakai <b>QRIS</b>.
            </div>
            <div style="text-align:center;background:#fff;border:2px solid #ea580c;border-radius:12px;padding:12px;margin:10px 0;">
              <div style="font-weight:800;color:#c2410c;font-size:13px;">QRIS WARUNG TENDA JURAGAN</div>
              <div style="font-size:40px;line-height:1.1;margin:6px 0;">⬛⬜⬛<br/>⬜⬛⬜</div>
              <div style="font-weight:800;font-size:16px;color:#0f172a;">Total: ${formatRupiah(total)}</div>
              <div style="font-size:12px;margin-top:4px;color:${qrisScanned ? '#15803d' : '#64748b'};font-weight:700;">
                ${qrisScanned ? '✅ Pembayaran QRIS Masuk!' : 'Menunggu pelanggan scan QR...'}
              </div>
            </div>
            ${!qrisScanned
              ? `<button id="btn-wqris-scan" class="btn-primary" style="width:100%;">📱 Tunjukkan QRIS ke Pelanggan</button>`
              : `<button id="btn-wqris-ok" class="btn-primary" style="width:100%;">✅ Konfirmasi & Selesai (+${formatRupiah(total)})</button>`}
          `
        );
        document.getElementById('btn-wqris-scan')?.addEventListener('click', () => {
          qrisScanned = true;
          sfx.playBell();
          renderQris();
        });
        document.getElementById('btn-wqris-ok')?.addEventListener('click', () => finalize('(QRIS)'));
      };
      renderQris();
      return;
    }

    const cashGiven = Math.max(total, cust.cashGiven ?? total);
    const changeDue = cashGiven - total;
    let givenChange = 0;
    const renderCash = () => {
      const diff = givenChange - changeDue;
      const statusText =
        diff === 0
          ? `<span style="color:#15803d;font-weight:800;">✅ Kembalian Pas!</span>`
          : diff < 0
            ? `<span style="color:#b45309;font-weight:700;">Kurang ${formatRupiah(-diff)}</span>`
            : `<span style="color:#dc2626;font-weight:700;">Kelebihan ${formatRupiah(diff)} (Reset dulu)</span>`;
      this.openModal(
        `💵 Kasir Tunai Warung — ${cust.name}`,
        `
          <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:10px;margin-bottom:10px;font-size:13px;">
            <div>Pesanan: <b>${cust.itemName}</b></div>
            <div>Total Tagihan: <b>${formatRupiah(total)}</b></div>
            <div>Uang Pelanggan: <b>${formatRupiah(cashGiven)}</b></div>
            <div style="font-size:15px;color:#c2410c;margin-top:4px;">Kembalian Harus Diberi: <b>${formatRupiah(changeDue)}</b></div>
          </div>
          <div style="text-align:center;margin-bottom:8px;font-size:13px;">
            Kembalian disiapkan: <b>${formatRupiah(givenChange)}</b> · ${statusText}
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px;">
            <button class="btn-secondary btn-wdenom" data-d="1000">+1 rb</button>
            <button class="btn-secondary btn-wdenom" data-d="2000">+2 rb</button>
            <button class="btn-secondary btn-wdenom" data-d="5000">+5 rb</button>
            <button class="btn-secondary btn-wdenom" data-d="10000">+10 rb</button>
            <button class="btn-secondary btn-wdenom" data-d="20000">+20 rb</button>
            <button class="btn-secondary btn-wdenom" data-d="50000">+50 rb</button>
          </div>
          <div style="display:flex;gap:8px;">
            <button id="btn-wcash-reset" class="btn-secondary" style="flex:1;">Reset</button>
            <button id="btn-wcash-ok" class="btn-primary" style="flex:2;" ${diff === 0 ? '' : 'disabled'}>✅ Beri Kembalian & Selesai</button>
          </div>
        `
      );
      this.elModalBody.querySelectorAll<HTMLButtonElement>('.btn-wdenom').forEach((b) => {
        b.addEventListener('click', () => {
          givenChange += Number(b.dataset.d);
          sfx.playClick();
          renderCash();
        });
      });
      document.getElementById('btn-wcash-reset')?.addEventListener('click', () => {
        givenChange = 0;
        sfx.playClick();
        renderCash();
      });
      document.getElementById('btn-wcash-ok')?.addEventListener('click', () => {
        if (givenChange !== changeDue) return;
        finalize('(Tunai Pas)');
      });
    };
    renderCash();
  }

  private tickLaundry(dt: number) {
    if (this.state.sideBusiness !== 'laundry') return;
    const laundry = this.ensureLaundry();
    let anyWashing = false;
    let needsSync = false;

    // 1. Advance stacked washer (bottom) & dryer (top) progress timers
    laundry.machines.forEach((m) => {
      if (m.status === 'washing') {
        anyWashing = true;
        const washDuration = (this.state.upgrades.laundry_mewah ? LAUNDRY_WASH_SECONDS * 0.75 : LAUNDRY_WASH_SECONDS) * 0.62;
        m.progress += dt / washDuration;
        if (m.progress >= 1) {
          m.progress = 0;
          m.status = 'washed';
          needsSync = true;
        }
      } else if (m.status === 'drying') {
        anyWashing = true;
        const dryDuration = (this.state.upgrades.laundry_mewah ? LAUNDRY_WASH_SECONDS * 0.75 : LAUNDRY_WASH_SECONDS) * 0.56;
        m.progress += dt / dryDuration;
        if (m.progress >= 1) {
          m.progress = 1;
          m.status = 'done';
          needsSync = true;
        }
      }
    });

    // 2. Spawn customers during operating hours 08:00 - 18:00 (notify ONLY on open & close!)
    if (this.isLaundryOpen()) {
      if (this.laundryNotifiedOpenDay !== this.state.day) {
        this.laundryNotifiedOpenDay = this.state.day;
        this.toast('Laundry buka (08:00)! Semua pendapatan otomatis tercatat di Bank.');
      }
      if (laundry.customers.length < 3) {
        this.laundrySpawnTimer -= dt;
        if (this.laundrySpawnTimer <= 0) {
          this.spawnLaundryCustomer();
          this.laundrySpawnTimer = (11 + Math.random() * 7) * this.getKosAttractivenessDelayFactor();
        }
      }
    } else {
      // Laundry closed for NEW orders (18:00 - 08:00): send home only unserved waiting customers,
      // NEVER wipe clothes that are already being washed/dried/held so Juragan can finish active orders!
      const activeCustomerIds = new Set<string>();
      laundry.machines.forEach((m) => {
        if (m.status !== 'idle' && m.customerId) activeCustomerIds.add(m.customerId);
      });
      if (laundry.held?.customerId) activeCustomerIds.add(laundry.held.customerId);
      if (this.laundryStaffJob.phase !== 'idle' && this.laundryStaffJob.customerId) {
        activeCustomerIds.add(this.laundryStaffJob.customerId);
      }
      const beforeCount = laundry.customers.length;
      laundry.customers = laundry.customers.filter((c) => activeCustomerIds.has(c.id));
      if (laundry.customers.length !== beforeCount) {
        needsSync = true;
      }
      if (this.state.timeOfDay >= LAUNDRY_CLOSE_HOUR && this.laundryNotifiedCloseDay !== this.state.day) {
        this.laundryNotifiedCloseDay = this.state.day;
        if (activeCustomerIds.size > 0) {
          this.toast('Laundry tutup order baru (18:00) — selesaikan cucian yang sedang berjalan ya!', 'warn');
        } else {
          this.toast('Laundry tutup (18:00) — omzet hari ini tercatat di HP → Bank.', 'warn');
        }
      }
    }

    // 2.5 Realistic physical Laundry Staff (Mbak Rini): walks to customer -> takes dirty basket -> walks to machine -> loads -> unloads clean clothes -> walks back & hands to customer!
    if (this.state.laundryStaffHired && !isStaffOnStrike(this.state, 'rini', this.state.day)) {
      const slotZs = [2.55 - 1.55, 2.55, 2.55 + 1.55];
      const job = this.laundryStaffJob;
      if (job.pauseTimer > 0) {
        job.pauseTimer -= dt;
      } else if (job.phase === 'idle') {
        // Priority 0: Automatically move finished bottom-wash clothes into top dryer when Mbak Rini is hired
        const washedIdx = laundry.machines.findIndex((m) => m.status === 'washed' && m.customerId);
        if (washedIdx >= 0) {
          laundry.machines[washedIdx].status = 'drying';
          laundry.machines[washedIdx].progress = 0;
          sfx.playPlace();
          needsSync = true;
        }
        // Priority 1: Walk to a finished dryer to pick up clean dry clothes
        const doneIdx = laundry.machines.findIndex((m) => m.status === 'done' && m.customerId);
        if (doneIdx >= 0) {
          const dm = laundry.machines[doneIdx];
          job.phase = 'to_machine_unload';
          job.machineIdx = doneIdx;
          job.customerId = dm.customerId;
          job.customerName = dm.customerName || 'Pelanggan';
          job.clothesCount = dm.clothesCount || 1;
          this.world.setLaundryStaffTask(19.72, slotZs[doneIdx % 3], Math.PI / 2, 'none');
        } else if (this.isLaundryOpen()) {
          // Priority 2: Walk to a waiting customer at the counter to collect dirty laundry
          const risk = this.ensureRisk();
          const waitIdx = laundry.customers.findIndex(
            (c) => c.status === 'waiting_dropoff' && (this.state.testMode || (risk.laundrySupplies ?? 0) >= c.clothesCount)
          );
          const idleIdx = laundry.machines.findIndex((m) => m.status === 'idle');
          if (waitIdx >= 0 && idleIdx >= 0) {
            const wc = laundry.customers[waitIdx];
            job.phase = 'to_cust_pickup';
            job.customerId = wc.id;
            job.customerName = wc.name;
            job.clothesCount = wc.clothesCount;
            job.machineIdx = idleIdx;
            this.world.setLaundryStaffTask(18.45, slotZs[waitIdx % 3], -Math.PI / 2, 'none');
          } else {
            // Stand ready behind counter facing customers
            this.world.setLaundryStaffTask(18.65, 2.55, -Math.PI / 2, 'none');
          }
        } else {
          this.world.setLaundryStaffTask(18.65, 2.55, -Math.PI / 2, 'none');
        }
      } else if (this.world.isLaundryStaffAtTarget()) {
        if (job.phase === 'to_cust_pickup') {
          const cust = laundry.customers.find((c) => c.id === job.customerId && c.status === 'waiting_dropoff');
          const idleIdx = laundry.machines.findIndex((m) => m.status === 'idle');
          if (cust && idleIdx >= 0) {
            // Take dirty clothes from customer & carry dirty basket to the washing machine!
            cust.status = 'waiting_pickup';
            cust.machineIndex = idleIdx;
            job.machineIdx = idleIdx;
            job.phase = 'to_machine_load';
            job.pauseTimer = 0.45;
            this.world.setLaundryStaffTask(19.72, slotZs[idleIdx % 3], Math.PI / 2, 'dirty', 'nod');
            sfx.playClick();
            needsSync = true;
          } else {
            job.phase = 'idle';
            this.world.setLaundryStaffTask(18.65, 2.55, -Math.PI / 2, 'none');
          }
        } else if (job.phase === 'to_machine_load') {
          const m = laundry.machines[job.machineIdx];
          if (m && m.status === 'idle') {
            // Staf juga butuh deterjen — kalau habis, dia menunggu stok diisi dulu.
            const needSoap = job.clothesCount || 1;
            const soapRisk = this.ensureRisk();
            if (!hasSuppliesInStock(soapRisk.laundrySupplies, needSoap, this.state.testMode)) {
              job.phase = 'idle';
              job.customerId = null;
              this.world.setLaundryStaffTask(18.65, 2.55, -Math.PI / 2, 'none');
              this.toast(`Deterjen habis (butuh ${needSoap} pcs)! Staf Laundry menunggu stok diisi lewat HP.`, 'warn');
              needsSync = true;
              return;
            }
            m.status = 'washing';
            m.progress = 0;
            m.hasDetergent = true;
            m.hasSoftener = true;
            m.customerId = job.customerId;
            m.customerName = job.customerName;
            m.clothesCount = job.clothesCount;
            sfx.playLaundryWash();
            needsSync = true;
          }
          job.phase = 'idle';
          job.pauseTimer = 0.45;
          this.world.setLaundryStaffTask(18.65, 2.55, -Math.PI / 2, 'none', 'nod');
        } else if (job.phase === 'to_machine_unload') {
          const m = laundry.machines[job.machineIdx];
          if (m && m.status === 'done') {
            job.customerId = m.customerId;
            job.customerName = m.customerName || job.customerName;
            job.clothesCount = m.clothesCount || job.clothesCount;
            m.status = 'idle';
            m.progress = 0;
            m.customerId = null;
            m.customerName = '';
            m.clothesCount = 0;
            const cIdx = laundry.customers.findIndex((c) => c.id === job.customerId);
            const targetZ = cIdx >= 0 ? slotZs[cIdx % 3] : 2.55;
            job.phase = 'to_cust_deliver';
            job.pauseTimer = 0.45;
            // Carry clean folded laundry basket back to the customer!
            this.world.setLaundryStaffTask(18.45, targetZ, -Math.PI / 2, 'clean', 'nod');
            sfx.playPlace();
            needsSync = true;
          } else {
            job.phase = 'idle';
            this.world.setLaundryStaffTask(18.65, 2.55, -Math.PI / 2, 'none');
          }
        } else if (job.phase === 'to_cust_deliver') {
          const cIdx = laundry.customers.findIndex((c) => c.id === job.customerId);
          if (cIdx < 0) {
            job.phase = 'idle';
            job.customerId = null;
            this.world.setLaundryStaffTask(18.65, 2.55, -Math.PI / 2, 'none');
            return;
          }
          const risk = this.ensureRisk();
          const count = job.clothesCount || 1;
          if (!this.state.testMode) {
            risk.laundrySupplies = Math.max(0, (risk.laundrySupplies ?? 0) - count);
          }
          const pricePerItem = this.state.upgrades.laundry_mewah ? 7_000 : LAUNDRY_PRICE_PER_ITEM;
          const revenue = count * pricePerItem;
          const custName = job.customerName || 'Pelanggan';
          laundry.customers.splice(cIdx, 1);

          laundry.todayCustomersServed += 1;
          laundry.todayClothesWashed += count;
          laundry.todayRevenue += revenue;
          laundry.totalRevenue += revenue;
          this.state.money += revenue;
          this.state.totalEarned += revenue;
          const sp = ensureStoryProgress(this.state);
          sp.laundryServedCount = (sp.laundryServedCount ?? 0) + 1;
          this.logBankTx(`Laundry (Mbak Rini): ${custName} (${count} ptg)`, revenue, 'usaha');
          this.clampRating(0.015);
          this.save();
          job.phase = 'idle';
          job.pauseTimer = 0.5;
          this.world.setLaundryStaffTask(18.65, 2.55, -Math.PI / 2, 'none', 'wave');
          needsSync = true;
        }
      }
    }

    // 3. Periodic 3D badge refresh while washing
    if (anyWashing) {
      this.laundrySyncTimer += dt;
      if (this.laundrySyncTimer >= 0.4) {
        this.laundrySyncTimer = 0;
        needsSync = true;
      }
    }
    if (needsSync) {
      this.world.syncState(this.state);
    }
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
    const laundry = this.ensureLaundry();
    const cust = laundry.customers[slotIdx];
    if (!cust) return;
    const held = laundry.held;

    if (cust.status === 'waiting_dropoff') {
      if (!this.isLaundryOpen()) {
        this.toast('Laundry sudah tutup (jam operasional 08:00–18:00).', 'warn');
        return;
      }
      if (held) {
        sfx.playAlert();
        this.toast(
          held.clean
            ? `Tangan penuh! Serahkan dulu cucian bersih ${held.customerName}.`
            : `Tangan penuh! Masukkan dulu cucian kotor ${held.customerName} ke mesin cuci.`,
          'warn'
        );
        return;
      }
      laundry.held = {
        customerId: cust.id,
        customerName: cust.name,
        clothesCount: cust.clothesCount,
        clean: false,
      };
      cust.status = 'waiting_pickup';
      sfx.playClick();
      this.focusLaundryCamera('machines');
      this.toast(
        `Menerima ${cust.clothesCount} pakaian kotor dari ${cust.name} — masukkan ke Mesin Cuci Bawah yang kosong!`
      );
      this.syncAndSave();
      if (fromModal) this.openLaundryPanelModal();
      return;
    }

    // waiting_pickup: open interactive Laundry Cashier (Tunai + Kembalian or QRIS)!
    if (held && held.clean && held.customerId === cust.id) {
      const risk = this.ensureRisk();
      if (!this.state.testMode && (risk.laundrySupplies ?? 0) < cust.clothesCount) {
        sfx.playAlert();
        this.toast('Stok deterjen & pewangi Laundry kurang! Restok di HP → Bank.', 'warn');
        return;
      }
      this.openLaundryCashierModal(slotIdx, fromModal);
      return;
    }

    // Helpful guidance if customer is waiting
    if (held && !held.clean && held.customerId === cust.id) {
      this.toast(`Pakaian ${cust.name} masih kotor di tanganmu — masukkan ke Mesin Cuci Bawah dulu!`, 'warn');
      return;
    }
    const mIdx = laundry.machines.findIndex((m) => m.customerId === cust.id);
    if (mIdx >= 0) {
      const m = laundry.machines[mIdx];
      if (m.status === 'prep_wash') {
        this.toast(`Pakaian ${cust.name} sudah di Mesin Bawah #${mIdx + 1} — masukkan detergen & pewangi lalu Mulai Cuci!`);
      } else if (m.status === 'washing') {
        this.toast(`Pakaian ${cust.name} sedang dicuci di Mesin Bawah #${mIdx + 1} (${Math.round(m.progress * 100)}%)...`);
      } else if (m.status === 'washed') {
        this.toast(`Cucian ${cust.name} selesai dicuci! Pindahkan ke Pengering Atas di Mesin #${mIdx + 1}.`);
      } else if (m.status === 'drying') {
        this.toast(`Pakaian ${cust.name} sedang dikeringkan di Pengering Atas #${mIdx + 1} (${Math.round(m.progress * 100)}%)...`);
      } else if (m.status === 'done') {
        this.toast(`Cucian ${cust.name} sudah kering & wangi di Mesin #${mIdx + 1}! Ambil lalu layani di kasir.`);
      }
      return;
    }
    this.toast(`${cust.name} sedang menunggu cuciannya selesai.`);
  }

  private openLaundryCashierModal(slotIdx: number, returnToLaundryPanel = false) {
    const laundry = this.ensureLaundry();
    const cust = laundry.customers[slotIdx];
    const held = laundry.held;
    if (!cust || !held || !held.clean || held.customerId !== cust.id) return;

    const pricePerItem = this.state.upgrades.laundry_mewah ? 7_000 : LAUNDRY_PRICE_PER_ITEM;
    const basePay = cust.clothesCount * pricePerItem;
    const softenerTip = held.fragrant ? 2_000 : 0;
    const totalDue = basePay + softenerTip;
    const method: 'cash' | 'qris' = cust.paymentMethod ?? (Math.random() < 0.42 ? 'qris' : 'cash');
    const cashGiven = Math.max(totalDue, cust.cashGiven ?? Math.ceil(totalDue / 10_000) * 10_000 + (totalDue % 10_000 === 0 ? 10_000 : 0));
    const exactChange = Math.max(0, cashGiven - totalDue);

    let givenChange = 0;
    let qrisVerified = false;

    const completeCheckout = () => {
      const risk = this.ensureRisk();
      if (!this.state.testMode) {
        risk.laundrySupplies = Math.max(0, (risk.laundrySupplies ?? 0) - cust.clothesCount);
      }
      this.state.money += totalDue;
      this.state.totalEarned += totalDue;
      laundry.todayCustomersServed += 1;
      laundry.todayClothesWashed += cust.clothesCount;
      laundry.todayRevenue += totalDue;
      laundry.totalRevenue += totalDue;
      laundry.held = null;
      laundry.customers.splice(slotIdx, 1);
      const sp = ensureStoryProgress(this.state);
      sp.laundryServedCount = (sp.laundryServedCount ?? 0) + 1;
      this.logBankTx(
        `Laundry ${method === 'qris' ? 'QRIS' : 'Tunai'}: ${cust.name} (${cust.clothesCount} ptg${held.fragrant ? ' +Wangi' : ''})`,
        totalDue,
        'usaha'
      );
      this.clampRating(held.fragrant ? 0.045 : 0.03, 'routine');
      sfx.playCash();
      this.world.playPlayerGesture('wave', 0.9);
      this.world.spawnPlayerFeedback('cash');
      this.toast(
        method === 'qris'
          ? `Pembayaran QRIS ${cust.name} berhasil! +${formatRupiah(totalDue)} masuk saldo.`
          : `Kembalian pas diserahkan ke ${cust.name}! Terima +${formatRupiah(totalDue)}${held.fragrant ? ' (termasuk tip wangi!)' : ''}.`
      );
      this.syncAndSave();
      if (returnToLaundryPanel) {
        this.openLaundryPanelModal();
      } else {
        this.closeModal();
      }
    };

    const renderCashier = () => {
      const receiptHtml = `
        <div class="dialog-bubble" style="background:#f8fafc; border-color:#cbd5e1; margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong>🧾 Struk Laundry — ${cust.name}</strong>
            <span class="pill-tag ${method === 'qris' ? 'ok' : ''}">${method === 'qris' ? '📱 QRIS' : '💵 TUNAI'}</span>
          </div>
          <div style="font-size:13px; color:#334155; margin-top:6px; line-height:1.55;">
            Cuci &amp; Keringkan (${cust.clothesCount} pakaian × ${formatRupiah(pricePerItem)}): <b>${formatRupiah(basePay)}</b><br/>
            ${held.fragrant ? `🌸 Bonus Pewangi Ekstra: <b style="color:#16a34a;">+${formatRupiah(softenerTip)}</b><br/>` : ''}
            <span style="font-size:14.5px;">Total Tagihan: <b style="color:#0f172a;">${formatRupiah(totalDue)}</b></span>
          </div>
        </div>
      `;

      let payHtml = '';
      if (method === 'qris') {
        payHtml = `
          <div style="background:linear-gradient(135deg,#f0f9ff,#e0f2fe); border:2px solid #0284c7; border-radius:14px; padding:14px; text-align:center; margin-bottom:10px;">
            <div style="font-weight:800; color:#0369a1; font-size:13px; letter-spacing:0.06em;">QRIS · ${escapeHtml((this.state.kosName || 'JURAGAN KOS').toUpperCase())} LAUNDRY</div>
            <div style="display:inline-grid; grid-template-columns:repeat(5,14px); gap:3px; background:#fff; padding:12px; border-radius:10px; border:2px solid #0f172a; margin:10px auto;">
              ${[1,1,1,0,1, 1,0,1,1,0, 1,1,0,1,1, 0,1,1,0,1, 1,0,1,1,1]
                .map((c) => `<span style="width:14px;height:14px;border-radius:2px;background:${c ? '#0f172a' : '#f1f5f9'};display:block;"></span>`)
                .join('')}
            </div>
            <div style="font-size:13.5px; color:#0f172a; font-weight:700;">Nominal Scan: ${formatRupiah(totalDue)}</div>
            <div style="font-size:12.5px; margin-top:6px; color:${qrisVerified ? '#15803d' : '#475569'}; font-weight:${qrisVerified ? '700' : '500'};">
              ${
                qrisVerified
                  ? `✅ Notifikasi Masuk! ${cust.name} sudah bayar ${formatRupiah(totalDue)} via QRIS.`
                  : `${cust.name} siap scan QRIS dari HP-nya. Ketuk tombol di bawah untuk tunjukkan kode!`
              }
            </div>
          </div>
          <div class="btn-row" style="display:flex; gap:8px; flex-wrap:wrap;">
            ${
              !qrisVerified
                ? `<button class="btn-primary" id="btn-qris-scan" style="flex:1;">📱 Tunjukkan QRIS ke Pelanggan</button>`
                : `<button class="btn-success" id="btn-qris-done" style="flex:1;">✓ Konfirmasi QRIS &amp; Serahkan Cucian</button>`
            }
          </div>
        `;
      } else {
        const diff = givenChange - exactChange;
        const statusColor = diff === 0 ? '#15803d' : diff > 0 ? '#dc2626' : '#b45309';
        const statusMsg =
          exactChange === 0
            ? 'Pelanggan bayar uang pas — langsung serahkan cucian!'
            : diff === 0
              ? '✅ Kembalian sudah PAS! Siap diserahkan.'
              : diff < 0
                ? `Kurang ${formatRupiah(-diff)} lagi.`
                : `Kelebihan ${formatRupiah(diff)} — tekan Ulang ya!`;
        payHtml = `
          <div style="background:#fffbeb; border:2px solid #f59e0b; border-radius:14px; padding:12px; margin-bottom:10px;">
            <div style="display:flex; justify-content:space-between; font-size:13.5px; margin-bottom:4px;">
              <span>Uang dari ${cust.name}:</span>
              <b style="color:#0f172a;">${formatRupiah(cashGiven)}</b>
            </div>
            <div style="display:flex; justify-content:space-between; font-size:13.5px; margin-bottom:6px;">
              <span>Kembalian yang Harus Diberikan:</span>
              <b style="color:#b45309;">${formatRupiah(exactChange)}</b>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; background:#fff; border-radius:10px; padding:8px 10px; border:1px solid #fde68a;">
              <span style="font-size:13px; color:#475569;">Kembalian Disiapkan:</span>
              <strong style="font-size:16px; color:${statusColor};">${formatRupiah(givenChange)}</strong>
            </div>
            <div style="font-size:12px; color:${statusColor}; font-weight:700; margin-top:6px;">${statusMsg}</div>
          </div>
          <div style="font-size:12px; color:#475569; font-weight:700; margin-bottom:6px;">Pilih Pecahan Uang Kembalian:</div>
          <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; margin-bottom:10px;">
            ${[1_000, 2_000, 5_000, 10_000, 20_000, 50_000]
              .map(
                (denom) =>
                  `<button class="btn-secondary" data-denom="${denom}" style="padding:8px 4px; font-size:12.5px; font-weight:700;">+${formatRupiah(denom)}</button>`
              )
              .join('')}
          </div>
          <div class="btn-row" style="display:flex; gap:8px;">
            <button class="btn-secondary" id="btn-change-reset">↺ Ulang</button>
            <button class="btn-success" id="btn-change-confirm" style="flex:1;" ${diff === 0 ? '' : 'disabled'}>
              💵 Serahkan Kembalian &amp; Cucian
            </button>
          </div>
        `;
      }

      this.laundryPanelOpen = false;
      this.openModal('Kasir Laundry — Pembayaran Pelanggan', receiptHtml + payHtml);

      document.getElementById('btn-qris-scan')?.addEventListener('click', () => {
        sfx.playBell();
        qrisVerified = true;
        renderCashier();
      });
      document.getElementById('btn-qris-done')?.addEventListener('click', () => {
        completeCheckout();
      });
      this.elModalBody.querySelectorAll<HTMLButtonElement>('[data-denom]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sfx.playClick();
          givenChange += Number(btn.dataset.denom);
          renderCashier();
        });
      });
      document.getElementById('btn-change-reset')?.addEventListener('click', () => {
        sfx.playClick();
        givenChange = 0;
        renderCashier();
      });
      document.getElementById('btn-change-confirm')?.addEventListener('click', () => {
        if (givenChange !== exactChange) {
          sfx.playAlert();
          return;
        }
        completeCheckout();
      });
    };

    renderCashier();
  }

  private openLaundryMachinePrepModal(machineIdx: number, returnToLaundryPanel = false) {
    const laundry = this.ensureLaundry();
    const m = laundry.machines[machineIdx];
    if (!m || m.status !== 'prep_wash') return;

    const renderPrep = () => {
      const detOk = Boolean(m.hasDetergent);
      const softOk = Boolean(m.hasSoftener);
      const html = `
        <div class="dialog-bubble" style="background:linear-gradient(135deg,#e0f2fe,#f0f9ff); border-color:#0284c7; margin-bottom:10px;">
          <strong>🫧 Mesin Tingkat #${machineIdx + 1} — Mesin Cuci (Bawah)</strong>
          <div style="font-size:13px; color:#0c4a6e; margin-top:4px;">
            Pakaian milik <b>${m.customerName}</b> (${m.clothesCount} pcs) sudah masuk drum bawah.<br/>
            Masukkan <b>Detergen</b> (wajib) &amp; <b>Pewangi</b> (+tip Rp 2.000) sebelum mulai mencuci!
          </div>
        </div>
        <div class="card-row">
          <div class="card-info">
            <h3>🧴 Detergen Bubuk/Cair <span class="pill-tag ${detOk ? 'ok' : ''}">${detOk ? 'Sudah Masuk ✓' : 'Wajib'}</span></h3>
            <div class="card-meta">Membersihkan noda pakaian di laci kiri mesin bawah.</div>
          </div>
          <div class="card-actions">
            <button class="${detOk ? 'btn-secondary' : 'btn-primary'}" id="btn-add-detergent" ${detOk ? 'disabled' : ''}>
              ${detOk ? 'Terisi ✓' : 'Tuang Detergen'}
            </button>
          </div>
        </div>
        <div class="card-row">
          <div class="card-info">
            <h3>🌸 Pewangi Pakaian <span class="pill-tag ${softOk ? 'ok' : ''}">${softOk ? 'Wangi +Rp 2.000 ✓' : 'Opsional +Tip'}</span></h3>
            <div class="card-meta">Bikin cucian wangi segar &amp; pelanggan kasih tip +Rp 2.000!</div>
          </div>
          <div class="card-actions">
            <button class="${softOk ? 'btn-secondary' : 'btn-primary'}" id="btn-add-softener" ${softOk ? 'disabled' : ''}>
              ${softOk ? 'Terisi ✓' : 'Tuang Pewangi'}
            </button>
          </div>
        </div>
        <div class="btn-row" style="margin-top:12px; display:flex; gap:8px;">
          <button class="btn-success" id="btn-start-wash" style="flex:1;" ${detOk ? '' : 'disabled'}>
            ▶ Mulai Cuci di Mesin Bawah
          </button>
        </div>
      `;
      this.laundryPanelOpen = false;
      this.openModal(`Mesin Cuci Bawah #${machineIdx + 1}`, html);

      document.getElementById('btn-add-detergent')?.addEventListener('click', () => {
        m.hasDetergent = true;
        sfx.playPlace();
        this.syncAndSave();
        renderPrep();
      });
      document.getElementById('btn-add-softener')?.addEventListener('click', () => {
        m.hasSoftener = true;
        sfx.playPlace();
        this.syncAndSave();
        renderPrep();
      });
      document.getElementById('btn-start-wash')?.addEventListener('click', () => {
        if (!m.hasDetergent) {
          sfx.playAlert();
          return;
        }
        m.status = 'washing';
        m.progress = 0;
        sfx.playLaundryWash();
        this.toast(`Mesin Cuci Bawah #${machineIdx + 1} mulai mencuci pakaian ${m.customerName}!`);
        this.syncAndSave();
        this.focusLaundryCamera('counter');
        if (returnToLaundryPanel) this.openLaundryPanelModal();
        else this.closeModal();
      });
    };

    renderPrep();
  }

  private handleLaundryMachineInteract(machineIdx: number, fromModal = false) {
    const laundry = this.ensureLaundry();
    const m = laundry.machines[machineIdx];
    if (!m) return;
    const held = laundry.held;

    if (m.status === 'idle') {
      if (held && !held.clean) {
        // Deterjen itu modal: tanpa stok, cucian tidak bisa dicuci (jangan sampai cuci gratis).
        const needSoap = held.clothesCount || 1;
        const soapRisk = this.ensureRisk();
        if (!hasSuppliesInStock(soapRisk.laundrySupplies, needSoap, this.state.testMode)) {
          sfx.playAlert();
          this.toast(`Deterjen habis (butuh ${needSoap} pcs)! Beli stok di HP → Toko Online → Bahan Laundry.`, 'warn');
          return;
        }
        m.status = 'prep_wash';
        m.customerId = held.customerId;
        m.customerName = held.customerName;
        m.clothesCount = held.clothesCount;
        m.progress = 0;
        m.hasDetergent = false;
        m.hasSoftener = false;
        laundry.held = null;
        sfx.playPlace();
        this.syncAndSave();
        this.openLaundryMachinePrepModal(machineIdx, fromModal);
      } else {
        this.toast(
          `Mesin Tingkat #${machineIdx + 1} kosong. Terima pakaian kotor dari pelanggan di konter dulu!`
        );
      }
      return;
    }

    if (m.status === 'prep_wash') {
      this.openLaundryMachinePrepModal(machineIdx, fromModal);
      return;
    }

    if (m.status === 'washing') {
      this.toast(
        `Mesin Bawah #${machineIdx + 1} sedang mencuci ${m.clothesCount} pakaian ${m.customerName} (${Math.round(m.progress * 100)}%)...`
      );
      return;
    }

    if (m.status === 'washed') {
      m.status = 'drying';
      m.progress = 0;
      sfx.playLaundryWash();
      this.toast(
        `Pakaian ${m.customerName} dipindah ke Mesin Pengering Atas #${machineIdx + 1} — proses pengeringan dimulai!`
      );
      this.syncAndSave();
      if (fromModal) this.openLaundryPanelModal();
      return;
    }

    if (m.status === 'drying') {
      this.toast(
        `Mesin Pengering Atas #${machineIdx + 1} sedang mengeringkan pakaian ${m.customerName} (${Math.round(m.progress * 100)}%)...`
      );
      return;
    }

    // m.status === 'done'
    if (held) {
      sfx.playAlert();
      this.toast('Tangan masih penuh! Selesaikan cucian yang sedang kamu bawa dulu.', 'warn');
      return;
    }
    laundry.held = {
      customerId: m.customerId!,
      customerName: m.customerName,
      clothesCount: m.clothesCount,
      clean: true,
      fragrant: Boolean(m.hasSoftener),
    };
    m.status = 'idle';
    m.customerId = null;
    m.customerName = '';
    m.clothesCount = 0;
    m.progress = 0;
    m.hasDetergent = false;
    m.hasSoftener = false;
    sfx.playPlace();
    this.focusLaundryCamera('counter');
    this.toast(
      `Mengambil ${laundry.held.clothesCount} pakaian kering & bersih ${laundry.held.customerName} — layani pembayaran di konter!`
    );
    this.syncAndSave();
    if (fromModal) this.openLaundryPanelModal();
  }

  private openLaundryPanelModal() {
    const laundry = this.ensureLaundry();
    const isOpen = this.isLaundryOpen();
    const held = laundry.held;
    const h = Math.floor(this.state.timeOfDay);
    const mins = Math.floor((this.state.timeOfDay - h) * 60);
    const jamStr = `${String(h).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;

    const heldBanner = held
      ? `<div class="dialog-bubble" style="background:${held.clean ? '#ecfdf5' : '#fff7ed'}; border-color:${held.clean ? '#10b981' : '#f97316'}; margin-bottom:10px;">
           <strong>${held.clean ? '✨ Sedang Membawa Cucian Bersih' : '🧺 Sedang Membawa Pakaian Kotor'}:</strong>
           ${held.clothesCount} pakaian milik <b>${held.customerName}</b> —
           ${held.clean ? 'serahkan ke pelanggan untuk terima bayaran!' : 'masukkan ke mesin cuci yang kosong!'}
         </div>`
      : `<div class="dialog-bubble" style="background:#f8fafc; border-color:#cbd5e1; margin-bottom:10px;">
           <strong>Tangan Kosong</strong> — klik pelanggan untuk terima pakaian kotor, atau ambil cucian selesai dari mesin.
         </div>`;

    const customerRows =
      laundry.customers.length === 0
        ? `<div style="font-size:13px; color:#64748b; padding:6px 0;">
             ${isOpen ? 'Menunggu pelanggan laundry datang...' : 'Laundry sedang tutup (jam buka 08:00–18:00).'}
           </div>`
        : laundry.customers
            .map((c, idx) => {
              const pricePerItem = this.state.upgrades.laundry_mewah ? 7_000 : LAUNDRY_PRICE_PER_ITEM;
              const pay = c.clothesCount * pricePerItem;
              const canHandBack = Boolean(held && held.clean && held.customerId === c.id);
              const methodTag = c.paymentMethod === 'qris' ? '📱 QRIS' : '💵 Tunai';
              let btnHtml = '';
              if (c.status === 'waiting_dropoff') {
                btnHtml = `<button class="btn-primary" data-l-cust="${idx}" ${held || !isOpen ? 'disabled' : ''}>Terima (${c.clothesCount} pcs)</button>`;
              } else if (canHandBack) {
                btnHtml = `<button class="btn-success" data-l-cust="${idx}">Kasir ${methodTag}</button>`;
              } else {
                btnHtml = `<button class="btn-secondary" disabled>Menunggu Cucian</button>`;
              }
              return `
                <div class="card-row">
                  <div class="card-info">
                    <h3>${c.name} <span class="pill-tag">${c.clothesCount} Pakaian</span> <span class="pill-tag ${c.paymentMethod === 'qris' ? 'ok' : ''}">${methodTag}</span></h3>
                    <div class="card-meta">Tarif: ${formatRupiah(pay)} (${c.clothesCount} × ${formatRupiah(pricePerItem)})</div>
                  </div>
                  <div class="card-actions">${btnHtml}</div>
                </div>
              `;
            })
            .join('');

    const machineRows = laundry.machines
      .map((m, i) => {
        const pct = Math.round(m.progress * 100);
        let statusText = 'Bawah (Cuci) & Atas (Pengering) kosong';
        let btnHtml = `<button class="btn-primary" data-l-mach="${i}" ${held && !held.clean ? '' : 'disabled'}>Masukkan ke Bawah</button>`;
        if (m.status === 'prep_wash') {
          statusText = `Mesin Bawah: ${m.customerName} — butuh Detergen & Pewangi`;
          btnHtml = `<button class="btn-primary" data-l-mach="${i}">🧴 Isi Sabun &amp; Cuci</button>`;
        } else if (m.status === 'washing') {
          statusText = `🫧 Mesin Bawah mencuci ${m.clothesCount} pcs ${m.customerName} (${pct}%)`;
          btnHtml = `<button class="btn-secondary" disabled>Mencuci ${pct}%</button>`;
        } else if (m.status === 'washed') {
          statusText = `✅ Selesai cuci! Pindahkan ${m.customerName} ke Pengering Atas`;
          btnHtml = `<button class="btn-primary" data-l-mach="${i}">⬆️ Keringkan (Atas)</button>`;
        } else if (m.status === 'drying') {
          statusText = `🔥 Pengering Atas mengeringkan ${m.clothesCount} pcs ${m.customerName} (${pct}%)`;
          btnHtml = `<button class="btn-secondary" disabled>Mengeringkan ${pct}%</button>`;
        } else if (m.status === 'done') {
          statusText = `✨ Kering & siap! ${m.clothesCount} pcs ${m.customerName}${m.hasSoftener ? ' (Wangi 🌸)' : ''}`;
          btnHtml = `<button class="btn-success" data-l-mach="${i}" ${held ? 'disabled' : ''}>Ambil dari Atas</button>`;
        }
        return `
          <div class="card-row">
            <div class="card-info">
              <h3>Mesin Tingkat #${i + 1} (Bawah: Cuci · Atas: Kering)</h3>
              <div class="card-meta">${statusText}</div>
            </div>
            <div class="card-actions">${btnHtml}</div>
          </div>
        `;
      })
      .join('');

    const html = `
      <div class="dialog-bubble" style="background:linear-gradient(135deg,#e0f2fe,#bae6fd); border-color:#0284c7; margin-bottom:10px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <strong>🧺 Laundry Simulator (${isOpen ? 'BUKA' : 'TUTUP'} · Jam ${jamStr})</strong>
          <span class="pill-tag ${isOpen ? 'ok' : ''}">08:00 – 18:00</span>
        </div>
        <div style="font-size:12.5px; color:#0c4a6e; margin-top:4px;">
          Omset Hari Ini: <b>${formatRupiah(laundry.todayRevenue)}</b> (${laundry.todayCustomersServed} pelanggan · ${laundry.todayClothesWashed} pakaian) &bull; Total: <b>${formatRupiah(laundry.totalRevenue)}</b>
        </div>
      </div>
      ${heldBanner}
      <div class="shop-section-title">👥 Pelanggan Laundry di Konter (Rp 5.000 / pakaian)</div>
      ${customerRows}
      <div class="shop-section-title">🫧 Mesin Cuci (3 Unit)</div>
      ${machineRows}
      <div class="btn-row" style="margin-top:12px; display:flex; gap:8px; flex-wrap:wrap;">
        ${
          this.state.timeOfDay < LAUNDRY_CLOSE_HOUR
            ? laundry.manuallyClosed
              ? `<button class="btn-success" id="btn-toggle-laundry-open">Buka Laundry Kembali (Sampai 18:00)</button>`
              : `<button class="btn-danger" id="btn-toggle-laundry-open">Tutup Laundry &amp; Keluar Area</button>`
            : `<button class="btn-secondary" disabled>Sudah Tutup (Lewat 18:00)</button>`
        }
        <button class="btn-secondary" id="btn-switch-biz">Ganti Jenis Usaha (Warung / Laundry)</button>
      </div>
    `;

    this.laundryPanelOpen = true;
    this.openModal('Laundry Simulator — Kasir & Mesin Cuci', html);

    this.elModalBody.querySelectorAll<HTMLButtonElement>('[data-l-cust]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.handleLaundryCustomerInteract(Number(btn.dataset.lCust), true);
      });
    });
    this.elModalBody.querySelectorAll<HTMLButtonElement>('[data-l-mach]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.handleLaundryMachineInteract(Number(btn.dataset.lMach), true);
      });
    });
    document.getElementById('btn-toggle-laundry-open')?.addEventListener('click', () => {
      if (this.state.timeOfDay >= LAUNDRY_CLOSE_HOUR) {
        this.toast('Sudah lewat jam 18:00 — Laundry baru bisa dibuka lagi besok jam 08:00!', 'warn');
        return;
      }
      if (!laundry.manuallyClosed) {
        // Close Laundry & exit cleanly outside the Laundry door!
        laundry.manuallyClosed = true;
        laundry.doorOpen = false;
        laundry.customers = laundry.customers.filter((c) => c.status !== 'waiting_dropoff');
        sfx.playDoor(false);
        this.controls.playerPos.set(19.2, 0, -1.05);
        this.controls.clearWalkTarget();
        this.toast('Laundry ditutup sementara & kamu keluar dari area Laundry. Bisa dibuka lagi sebelum jam 18:00!');
        this.syncAndSave();
        this.closeModal();
      } else {
        // Re-open Laundry before 18:00!
        laundry.manuallyClosed = false;
        this.laundrySpawnTimer = 2.5;
        sfx.playPlace();
        this.toast('Laundry dibuka kembali! Pelanggan segera berdatangan.');
        this.syncAndSave();
        this.openLaundryPanelModal();
      }
    });
    document.getElementById('btn-switch-biz')?.addEventListener('click', () => {
      this.laundryPanelOpen = false;
      this.openSideBusinessModal();
    });
  }

  private openSideBusinessModal() {
    const hasBlokB = Boolean(this.state.upgrades.lahan_baru);
    const warungOwned = this.isWarungOwned();
    const laundryOwned = this.state.sideBusiness === 'laundry';
    const cards = SIDE_BUSINESS_CATALOG.map((b) => {
      const isWarung = b.id === 'warung';
      const active = isWarung ? warungOwned : laundryOwned;
      const lockedBlokB = !isWarung && !hasBlokB;
      return `
        <div class="shop-item">
          <div>
            <strong>${b.name}</strong>
            <div style="font-size:12px; color:#57534e; margin-top:2px;">${b.description}</div>
          </div>
          <button class="${active || lockedBlokB ? 'btn-secondary' : 'btn-primary'} btn-pick-biz" data-biz="${b.id}" ${active || lockedBlokB ? 'disabled' : ''}>
            ${active ? 'Sedang Buka ✓' : lockedBlokB ? 'Butuh Blok B' : `Buka (${formatRupiah(b.price)})`}
          </button>
        </div>
      `;
    }).join('');
    this.openModal(
      'Usaha Sampingan Juragan',
      `
        <div class="dialog-bubble">
          <b>Warung Tenda Pecel & Sate</b> buka di <b>trotoar seberang kos</b> (bisa langsung dibuka dari awal!) dan bisa jalan <b>barengan</b> sama <b>Laundry Blok B</b>.
        </div>
        <div class="shop-list">${cards}</div>
      `
    );
    document.querySelectorAll('.btn-pick-biz').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.biz as SideBusinessType;
        const spec = SIDE_BUSINESS_CATALOG.find((x) => x.id === id);
        if (!spec) return;
        if (this.state.money < spec.price) {
          sfx.playAlert();
          this.toast(`Uang kurang! Butuh ${formatRupiah(spec.price)}.`, 'danger');
          return;
        }
        this.state.money -= spec.price;
        this.clampRating(0.3);
        sfx.playCash();
        if (id === 'warung') {
          this.state.warungTendaOwned = true;
          this.ensureWarung();
          this.warungSpawnTimer = 1.5;
          if (this.state.timeOfDay >= 10 && this.state.timeOfDay < 23 && this.state.warung!.customers.length === 0) {
            this.spawnWarungCustomer();
          }
          this.toast(`${spec.name} resmi dibuka di trotoar seberang kos! Layani pembeli jam 10:00–23:00.`);
        } else {
          this.state.sideBusiness = id;
          this.ensureLaundry();
          this.laundrySpawnTimer = 1.5;
          if (this.isLaundryOpen() && this.state.laundry!.customers.length === 0) {
            this.spawnLaundryCustomer(true);
          }
          this.toast(`${spec.name} resmi dibuka! Layani pelanggan jam 08:00–18:00 (Rp 5.000/pakaian).`);
        }
        this.syncAndSave();
        this.closeModal();
      });
    });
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
    let changed = updateTenantActivities(this.state);
    // When a package was left at a tenant's door and the tenant is awake/returns home, they take it inside & send a thank-you WA!
    const doorOrder = this.state.ojolOrder;
    if (doorOrder && doorOrder.active && doorOrder.placedAtDoor) {
      const pkgRoom = this.state.rooms[doorOrder.roomIndex];
      const pkgTenant = pkgRoom?.tenant;
      if (pkgTenant && pkgTenant.activity !== 'sleeping' && pkgTenant.activity !== 'out') {
        const label = doorOrder.itemLabel;
        if (!this.state.whatsappMessages) this.state.whatsappMessages = [];
        const pendingWa = this.state.whatsappMessages.find(
          (m) => m.id.startsWith('wa_pkg_') && m.roomIndex === doorOrder.roomIndex && !m.text
        );
        const alreadyPaidLegacy = this.state.whatsappMessages.some(
          (m) => m.id.startsWith(`wa_pkg_${this.state.day}_`) && m.roomIndex === doorOrder.roomIndex && Boolean(m.text)
        );
        let tipPaid = 0;
        if (!alreadyPaidLegacy) {
          tipPaid = this.scaleRewardByLevel(4_000);
          const hh = String(Math.floor(this.state.timeOfDay) % 24).padStart(2, '0');
          const mm = String(Math.floor((this.state.timeOfDay % 1) * 60)).padStart(2, '0');
          const thankText = `Makasih banyak Juragan! ${label} di depan pintu sudah saya ambil masuk ke Kamar ${pkgRoom.id}. Ini saya transfer tip ${formatRupiah(tipPaid)} ya!`;
          if (pendingWa) {
            pendingWa.text = thankText;
            pendingWa.timeLabel = `${hh}.${mm}`;
            pendingWa.read = false;
          } else {
            this.state.whatsappMessages.push({
              id: `wa_pkg_${this.state.day}_${Date.now()}_${++this.waMsgSeq}`,
              roomIndex: doorOrder.roomIndex,
              roomId: pkgRoom.id,
              senderName: pkgTenant.name,
              senderRole: pkgTenant.archetypeLabel || 'Anak Kos',
              avatarUrl: this.portraitImageForTenant(pkgTenant),
              day: this.state.day,
              timeLabel: `${hh}.${mm}`,
              text: thankText,
              read: false,
            });
          }
          this.state.money += tipPaid;
          this.state.totalEarned += tipPaid;
          this.logBankTx(`Tip Paket Depan Pintu (${pkgTenant.name})`, tipPaid, 'lainnya');
          this.adjustTenantSatisfaction(pkgTenant, 5);
          this.clampRating(0.15, 'satisfaction');
          sfx.playCash();
        }
        doorOrder.active = false;
        doorOrder.pickedUp = false;
        doorOrder.placedAtDoor = false;
        this.toast(
          tipPaid > 0
            ? `${pkgTenant.name} sudah mengambil ${label} di depan pintu Kamar ${pkgRoom.id} & kirim WA makasih (+tip ${formatRupiah(tipPaid)})!`
            : `${pkgTenant.name} sudah mengambil ${label} dari depan pintu masuk ke Kamar ${pkgRoom.id}!`
        );
        changed = true;
      }
    }
    // Also handle Bu Dewi kresek food left at a tenant's door — auto-pickup + thank-you WA without manual WA prompt!
    const doorKresek = this.state.buDewiOrder;
    if (doorKresek && doorKresek.pickedUp && doorKresek.placedAtDoor) {
      const kRoom = this.state.rooms[doorKresek.roomIndex];
      const kTenant = kRoom?.tenant;
      if (kTenant && kTenant.activity !== 'sleeping' && kTenant.activity !== 'out') {
        const totalBack = doorKresek.paidUpfront ? doorKresek.tip : doorKresek.cost + doorKresek.tip;
        const payNote = doorKresek.paidUpfront
          ? `tip ${formatRupiah(totalBack)}`
          : `${formatRupiah(totalBack)} (termasuk tip)`;
        if (!this.state.whatsappMessages) this.state.whatsappMessages = [];
        const pendingWa = this.state.whatsappMessages.find(
          (m) => m.id.startsWith('wa_bdpkg_') && m.roomIndex === doorKresek.roomIndex && !m.text
        );
        const alreadyPaidLegacy = this.state.whatsappMessages.some(
          (m) => m.id.startsWith(`wa_bdpkg_${this.state.day}_`) && m.roomIndex === doorKresek.roomIndex && Boolean(m.text)
        );
        if (!alreadyPaidLegacy) {
          const hh = String(Math.floor(this.state.timeOfDay) % 24).padStart(2, '0');
          const mm = String(Math.floor((this.state.timeOfDay % 1) * 60)).padStart(2, '0');
          const thankText = `Makasih banyak Juragan! Kresek ${doorKresek.itemLabel} di depan pintu sudah saya ambil masuk ke Kamar ${kRoom.id}. Ini saya transfer ${payNote} ya!`;
          if (pendingWa) {
            pendingWa.text = thankText;
            pendingWa.timeLabel = `${hh}.${mm}`;
            pendingWa.read = false;
          } else {
            this.state.whatsappMessages.push({
              id: `wa_bdpkg_${this.state.day}_${Date.now()}_${++this.waMsgSeq}`,
              roomIndex: doorKresek.roomIndex,
              roomId: kRoom.id,
              senderName: kTenant.name,
              senderRole: kTenant.archetypeLabel || 'Anak Kos',
              avatarUrl: this.portraitImageForTenant(kTenant),
              day: this.state.day,
              timeLabel: `${hh}.${mm}`,
              text: thankText,
              read: false,
            });
          }
          this.state.money += totalBack;
          this.state.totalEarned += doorKresek.tip;
          this.logBankTx(`Titip Beli Bu Dewi Depan Pintu (${kTenant.name})`, totalBack, 'usaha');
          this.recordWeeklyProgress('jastip_warung', 1);
          this.adjustTenantSatisfaction(kTenant, 12);
          this.clampRating(0.06, 'satisfaction');
          sfx.playCash();
        }
        const label = doorKresek.itemLabel;
        this.state.buDewiOrder = null;
        this.toast(
          !alreadyPaidLegacy
            ? `${kTenant.name} sudah mengambil kresek ${label} di depan pintu Kamar ${kRoom.id} & kirim WA makasih (+${formatRupiah(totalBack)})!`
            : `${kTenant.name} sudah mengambil kresek ${label} dari depan pintu masuk ke Kamar ${kRoom.id}!`
        );
        changed = true;
      }
    }
    if (changed) {
      this.world.syncState(this.state);
    }
  }

  private triggerExpansionConstruction(kind: 'lantai_2' | 'lahan_baru' | 'blok_b_lantai_2', label: string) {
    this.world.playConstructionAnimation(kind);
    sfx.playRepair();

    // Floating 4-second construction progress banner on HUD
    document.getElementById('hud-build-progress')?.remove();
    const banner = document.createElement('div');
    banner.id = 'hud-build-progress';
    banner.className = 'hud-build-progress';
    banner.innerHTML = `
      <div class="hud-build-title">🏗️ Membangun ${escapeHtml(label)}...</div>
      <div class="hud-build-track"><div class="hud-build-fill" id="hud-build-fill"></div></div>
    `;
    document.body.appendChild(banner);

    const startAt = performance.now();
    const durationMs = 4000;
    const hammerDelays = [350, 1150, 1950, 2750];
    for (const ms of hammerDelays) {
      window.setTimeout(() => sfx.playPlace(), ms);
    }
    const tickBar = () => {
      const pct = Math.min(100, Math.round(((performance.now() - startAt) / durationMs) * 100));
      const fill = document.getElementById('hud-build-fill');
      if (fill) fill.style.width = `${pct}%`;
      if (pct < 100) {
        window.requestAnimationFrame(tickBar);
      } else {
        banner.remove();
        sfx.playBell();
        if (kind === 'lahan_baru') {
          this.toast(
            `🎉 ${label} selesai dibangun! Fitur baru terbuka: warga yang lewat di jalan kadang menawarkan Promo Furnitur Keliling (-30%)!`
          );
        } else {
          this.toast(`🎉 ${label} resmi selesai dibangun! Kamar baru siap disewakan, Juragan!`);
        }
      }
    };
    window.requestAnimationFrame(tickBar);
  }

  private openExportSaveModal() {
    let code = '';
    try {
      code = encodeSaveCode(this.state);
    } catch {
      this.toast('Gagal membuat kode backup save.', 'danger');
      return;
    }
    this.openModal(
      'Backup / Salin Kode Save',
      `
        <div class="dialog-bubble">
          Salin kode di bawah ini lalu simpan di Catatan/WA. Kamu bisa memakainya untuk memulihkan progres di HP atau browser lain lewat <b>Muat Save (Import)</b>.
        </div>
        <textarea id="ta-export-save" readonly rows="5" style="width:100%; font-family:monospace; font-size:11px; padding:8px; border-radius:10px; border:1px solid #d6d3d1; margin:8px 0;">${code}</textarea>
        <div class="btn-row">
          <button id="btn-copy-save-code" class="btn-primary">Salin ke Clipboard</button>
          <button id="btn-close-export" class="btn-secondary">Tutup</button>
        </div>
      `
    );
    document.getElementById('btn-copy-save-code')?.addEventListener('click', async () => {
      const ta = document.getElementById('ta-export-save') as HTMLTextAreaElement | null;
      if (ta) {
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
      }
      try {
        await navigator.clipboard.writeText(code);
        sfx.playCash();
        this.toast('Kode backup save berhasil disalin!');
      } catch {
        document.execCommand('copy');
        sfx.playClick();
        this.toast('Kode dipilih — tekan Salin / Copy di perangkatmu.');
      }
    });
    document.getElementById('btn-close-export')?.addEventListener('click', () => {
      sfx.playClick();
      this.closeModal();
    });
  }

  private openImportSaveModal() {
    this.openModal(
      'Muat Save (Import Backup)',
      `
        <div class="dialog-bubble">
          Tempelkan kode backup save yang pernah kamu salin sebelumnya untuk memulihkan progres kosanmu.
        </div>
        <textarea id="ta-import-save" rows="5" placeholder="Tempel kode backup save di sini..." style="width:100%; font-family:monospace; font-size:11px; padding:8px; border-radius:10px; border:1px solid #d6d3d1; margin:8px 0;"></textarea>
        <div class="btn-row">
          <button id="btn-apply-import-save" class="btn-success">Muat Progres Save</button>
          <button id="btn-cancel-import" class="btn-secondary">Batal</button>
        </div>
      `
    );
    document.getElementById('btn-apply-import-save')?.addEventListener('click', () => {
      const raw = ((document.getElementById('ta-import-save') as HTMLTextAreaElement | null)?.value || '').trim();
      if (!raw) {
        this.toast('Tempelkan kode backup save dulu.', 'warn');
        return;
      }
      try {
        const parsed = decodeSaveCode(raw) as GameState;
        if (!isValidSaveState(parsed)) {
          throw new Error('invalid');
        }
        // Simpan progres sekarang ke ring backup dulu, supaya salah tempel masih bisa dipulihkan.
        rotateBackup(localStorage);
        localStorage.setItem(SAVE_KEY, JSON.stringify(parsed));
        const loaded = loadState();
        if (!loaded) throw new Error('invalid');
        this.state = loaded;
        this.hasExistingSave = true;
        this.world.setPlayerAppearance(this.state.player);
        this.world.setKosName(this.state.kosName || 'Kos Berkah');
        this.syncAndSave();
        sfx.playCash();
        this.closeModal();
        this.toast(`Save "${this.state.kosName}" (Hari ${this.state.day}) berhasil dimuat!`);
      } catch {
        sfx.playAlert();
        this.toast('Kode save tidak valid atau terpotong. Pastikan menyalin seluruh kodenya.', 'danger');
      }
    });
    document.getElementById('btn-cancel-import')?.addEventListener('click', () => {
      sfx.playClick();
      this.closeModal();
    });
  }

  private helpTab: HelpTab = 'kontrol';

  private openAdoptPetModal(kind: 'cat' | 'dog', price: number) {
    const isCat = kind === 'cat';
    const suggestions = isCat
      ? ['Mochi', 'Milo', 'Luna', 'Chiko', 'Cimol']
      : ['Bruno', 'Boby', 'Milo', 'Roki', 'Ciko'];
    const label = isCat ? 'Kucing Peliharaan' : 'Anjing Pug';
    const chipsHtml = suggestions
      .map((n) => `<button type="button" class="shop-tab pet-name-chip" data-name="${n}">${n}</button>`)
      .join('');
    this.openModal(
      `Beri Nama ${label}`,
      `
      <div style="display:flex;flex-direction:column;gap:10px;">
        <p style="margin:0;font-size:13px;color:#57534e;">
          Ketik nama panggilan atau pilih saran nama lucu buat <b>${label}</b> barumu sebelum diadopsi (${formatRupiah(price)}):
        </p>
        <input id="input-pet-name" type="text" maxlength="14" value="${suggestions[0]}" placeholder="Ketik nama peliharaan..." style="width:100%;padding:10px 12px;border-radius:10px;border:1.5px solid #d6d3d1;font-size:14px;font-weight:700;box-sizing:border-box;" />
        <div class="shop-tabs" style="margin:0;">${chipsHtml}</div>
        <button id="btn-confirm-adopt-pet" class="btn-primary" style="width:100%;">Adopsi Sekarang (${formatRupiah(price)})</button>
      </div>
      `
    );
    const inputEl = document.getElementById('input-pet-name') as HTMLInputElement | null;
    document.querySelectorAll<HTMLButtonElement>('.pet-name-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (inputEl && chip.dataset.name) inputEl.value = chip.dataset.name;
      });
    });
    document.getElementById('btn-confirm-adopt-pet')?.addEventListener('click', () => {
      const chosen = (inputEl?.value || '').trim().slice(0, 14) || suggestions[0];
      if (this.state.money < price) {
        sfx.playAlert();
        this.toast('Saldo belum cukup untuk adopsi!', 'warn');
        this.closeModal();
        return;
      }
      this.state.money -= price;
      if (isCat) {
        this.state.hasPetCat = true;
        this.state.petCatName = chosen;
        this.logBankTx(`Adopsi Kucing "${chosen}"`, -price, 'belanja');
      } else {
        this.state.hasPetDog = true;
        this.state.petDogName = chosen;
        this.logBankTx(`Adopsi Anjing Pug "${chosen}"`, -price, 'belanja');
      }
      this.clampRating(0.15);
      sfx.playCash();
      this.world.spawnPlayerFeedback('heart');
      this.toast(`${chosen} resmi jadi peliharaan kos! Cari dia di halaman & elus tiap hari!`);
      this.closeModal();
      this.syncAndSave();
      this.phone.refresh(this.state);
    });
  }

  private openHelpModal(tab?: HelpTab) {
    if (tab) this.helpTab = tab;
    const active = this.helpTab;

    this.openModal('Buku Panduan Juragan', renderHelpModalHtml(active));

    this.elModalBody.querySelectorAll<HTMLButtonElement>('[data-help-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.playClick();
        this.openHelpModal(btn.dataset.helpTab as HelpTab);
      });
    });

    document.getElementById('btn-help-replay-tour')?.addEventListener('click', () => {
      sfx.playClick();
      this.closeModal();
      this.startHudOnboardingTour(true);
    });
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

  private openCharacterArcStep(roomIndex: number, arcId: keyof typeof CHARACTER_ARCS, stepIdx: number) {
    const room = this.state.rooms[roomIndex];
    const t = room?.tenant;
    if (!t) return;
    const def = CHARACTER_ARCS[arcId];
    const step = def?.steps[stepIdx];
    if (!step) return;

    const roomMonthlyRent =
      t.agreedRent ||
      computeRoomRent(room.furniture, room.wallPaint, this.state.upgrades.fasad_mewah, this.state.kosTheme);
    const isSariContract6OptA = 'grantsFlag' in step.optionA && step.optionA.grantsFlag === 'sari_contract6';
    const sariContractTotal = roomMonthlyRent * 6;

    const applyChoice = (opt: typeof step.optionA | typeof step.optionB, isB: boolean) => {
      const cost = this.state.testMode ? 0 : (opt.cost ?? 0);
      if (cost > 0 && this.state.money < cost) {
        sfx.playAlert();
        this.toast(`Saldo belum cukup ${formatRupiah(cost)}!`, 'warn');
        return;
      }
      if (cost > 0) {
        this.state.money -= cost;
        this.logBankTx(`Cerita ${def.name}: ${step.title}`, -cost, 'lainnya');
      }
      const isContract6 = !isB && 'grantsFlag' in opt && opt.grantsFlag === 'sari_contract6';
      if (isContract6) {
        this.state.money += sariContractTotal;
        this.state.totalEarned += sariContractTotal;
        this.logBankTx(`Kontrak 6 Bulan ${def.name} (6× ${formatRupiah(roomMonthlyRent)})`, sariContractTotal, 'sewa');
        t.nextBillDay = Math.max(t.nextBillDay ?? this.state.day, this.state.day) + 6 * BILLING_CYCLE_DAYS;
        t.rentStatus = 'paid';
        // Kontrak baru melunasi tunggakan: reset hitungan nunggak + janji tempo, kalau tidak
        // penghuni ini bisa langsung dipersilakan keluar saat telat berikutnya.
        t.missedPayments = 0;
        t.politePayDay = undefined;
        t.politeEvictOnMiss = false;
        t.partialRentPaid = 0;
        t.contractBonusMonths = 6;
      } else if (opt.moneyDelta) {
        this.state.money += opt.moneyDelta;
        if (opt.moneyDelta > 0) this.state.totalEarned += opt.moneyDelta;
        this.logBankTx(`Cerita ${def.name}: ${step.title}`, opt.moneyDelta, 'lainnya');
      }
      this.clampRating(opt.ratingDelta, 'story');
      this.adjustTenantSatisfaction(t, opt.satisfactionDelta);
      this.adjustReputation(opt.reputationDelta);

      const sp = ensureStoryProgress(this.state);
      if ('grantsFlag' in opt && opt.grantsFlag) {
        if (opt.grantsFlag === 'mbah_recipe') sp.mbahDarmiRecipeUnlocked = true;
        if (opt.grantsFlag === 'ucok_courier') sp.ucokCourierActive = true;
        if (opt.grantsFlag === 'ucok_curfew_ok' && !isB) sp.curfewAllowedForUcok = true;
        if (opt.grantsFlag === 'sari_contract6' && !isB) t.contractBonusMonths = 6;
        if (opt.grantsFlag === 'dimas_recommend') {
          this.state.cariKosReviews = this.state.cariKosReviews || [];
          this.state.cariKosReviews.unshift({
            id: `rev_dimas_${this.state.day}`,
            author: 'Dimas (Cum Laude)',
            stars: 5,
            tag: 'Alumni Kampus',
            text: 'Juragannya sabar banget waktu saya skripsi! Kos nyaman, tenang, recommended banget buat mahasiswa!',
            day: this.state.day,
          });
          this.state.cariKosReviews = this.state.cariKosReviews.slice(0, 12);
        }
      }
      if (!isB && arcId === 'dimas' && stepIdx === 0) {
        t.nextBillDay = (t.nextBillDay ?? nextRentBillDay(this.state.day)) + 3;
      }
      if (!isB && arcId === 'sari' && stepIdx === 1) {
        t.agreedRent = (t.agreedRent || roomMonthlyRent) + 50_000;
      }
      if (isB && 'failsArc' in opt && opt.failsArc) {
        t.storyArcFailed = true;
        if (!sp.failedCharacterArcs?.includes(arcId)) sp.failedCharacterArcs?.push(arcId);
      } else {
        t.storyArcStep = stepIdx + 1;
        if (t.storyArcStep >= 3) {
          t.storyArcDone = true;
          if (!sp.completedCharacterArcs?.includes(arcId)) sp.completedCharacterArcs?.push(arcId);
        }
      }
      if (isB && 'causesMoveOut' in opt && opt.causesMoveOut) {
        const spMove = ensureStoryProgress(this.state);
        if (spMove.tenantRoster) delete spMove.tenantRoster[String(room.id)];
        room.tenant = null;
      }
      sfx.playCash();
      const outcomeMsg = isContract6
        ? `Arc Sari SELESAI! Kontrak 6 bulan lunas +${formatRupiah(sariContractTotal)} & jatuh tempo maju +180 hari!`
        : opt.outcomeText;
      this.toast(outcomeMsg, isB && 'failsArc' in opt && opt.failsArc ? 'danger' : 'ok');
      this.syncAndSave();
      this.closeModal();
    };

    this.openRpgDialogue({
      speakerName: def.name,
      speakerRole: `Arc Pribadi (${step.step}/3) · ${def.roleLabel}`,
      text: step.dialogIntro(room.id, this.state),
      metaHtml: `<b>${step.title}</b>`,
      portrait: this.portraitForTenant(t),
      portraitImage: this.portraitImageForTenant(t),
      choices: [
        {
          label: step.optionA.label,
          sublabel: isSariContract6OptA
            ? `+${formatRupiah(sariContractTotal)} (6× ${formatRupiah(roomMonthlyRent)}) · Jatuh tempo maju +180 hari · Rating +0,25★`
            : step.optionA.sublabel,
          tone: 'success',
          onSelect: () => applyChoice(step.optionA, false),
        },
        {
          label: step.optionB.label,
          sublabel: step.optionB.sublabel,
          tone: 'danger',
          onSelect: () => applyChoice(step.optionB, true),
        },
      ],
    });
  }

  private openFurnitureRepairModal(roomIndex: number, fId: FurnitureType) {
    const room = this.state.rooms[roomIndex];
    const t = room?.tenant;
    const itemDef = FURNITURE_CATALOG.find((f) => f.id === fId);
    const basePrice = itemDef?.price ?? 250_000;
    const isEarlyLevel = getCurrentPlayerLevel(this.state) <= 5;
    const officialCost = this.state.testMode
      ? 0
      : Math.max(20_000, Math.round((basePrice * (isEarlyLevel ? 0.15 : 0.3)) / 5_000) * 5_000);
    const cheapCost = this.state.testMode
      ? 0
      : Math.round((officialCost * ECONOMY_CONFIG.maintenance.cheapTechCostRatio) / 5_000) * 5_000;

    this.openRpgDialogue({
      speakerName: t?.name ?? `Kamar ${room.id}`,
      speakerRole: `Servis Barang Rusak · Kamar ${room.id}`,
      text: `"Juragan, ${itemDef?.name ?? fId} di Kamar ${room.id} kondisinya udah di bawah 30% & rusak nih! Mau panggil tukang murah atau teknisi resmi?"`,
      metaHtml: `Kondisi saat ini: <b>${Math.round(room.furnitureCondition?.[fId] ?? 20)}%</b>`,
      portrait: t ? this.portraitForTenant(t) : this.portraitForStreetNpc('Pak RT Hendra'),
      portraitImage: t ? this.portraitImageForTenant(t) : undefined,
      choices: [
        {
          label: `Teknisi Resmi Bergaransi (−${formatRupiah(officialCost)})`,
          sublabel: 'Kondisi 100% aman awet · Kepuasan penghuni +10 · Rating +0,05★',
          tone: 'success',
          onSelect: () => {
            if (this.state.money < officialCost) {
              sfx.playAlert();
              this.toast('Saldo belum cukup untuk Teknisi Resmi!', 'warn');
              return;
            }
            this.state.money -= officialCost;
            if (officialCost > 0) this.logBankTx(`Servis Resmi ${itemDef?.name ?? fId} (Kamar ${room.id})`, -officialCost, 'perbaikan');
            room.furnitureCondition = { ...(room.furnitureCondition ?? {}), [fId]: 100 };
            if (room.cheapRepairRiskUntilDay) delete room.cheapRepairRiskUntilDay[fId];
            if (t) this.adjustTenantSatisfaction(t, 10);
            this.clampRating(0.05, 'cleanliness');
            ensureStoryProgress(this.state).complaintsResolvedCount += 1;
            sfx.playCash();
            this.toast(`${itemDef?.name ?? fId} Kamar ${room.id} kinclong 100% bergaransi!`);
            this.syncAndSave();
            this.closeModal();
          },
        },
        {
          label: `Tukang Murah Keliling (−${formatRupiah(cheapCost)})`,
          sublabel: 'Hemat 50%, tapi 40% peluang rusak lagi dalam 3 hari!',
          tone: 'primary',
          onSelect: () => {
            if (this.state.money < cheapCost) {
              sfx.playAlert();
              this.toast('Saldo belum cukup untuk Tukang Murah!', 'warn');
              return;
            }
            this.state.money -= cheapCost;
            if (cheapCost > 0) this.logBankTx(`Servis Tukang Murah ${itemDef?.name ?? fId} (Kamar ${room.id})`, -cheapCost, 'perbaikan');
            room.furnitureCondition = { ...(room.furnitureCondition ?? {}), [fId]: 78 };
            room.cheapRepairRiskUntilDay = {
              ...(room.cheapRepairRiskUntilDay ?? {}),
              [fId]: this.state.day + ECONOMY_CONFIG.maintenance.cheapTechRebreakWindowDays,
            };
            if (t) this.adjustTenantSatisfaction(t, 5);
            ensureStoryProgress(this.state).complaintsResolvedCount += 1;
            sfx.playCash();
            this.toast(`Tukang murah selesai memperbaiki ${itemDef?.name ?? fId} (semoga tidak kambuh 3 hari ini!).`, 'warn');
            this.syncAndSave();
            this.closeModal();
          },
        },
        {
          label: 'Tunda dulu (risiko penghuni makin kecewa)',
          onSelect: () => {
            this.ensureRisk().lateRepairsCount = (this.ensureRisk().lateRepairsCount ?? 0) + 1;
            sfx.playClick();
            this.closeModal();
          },
        },
      ],
    });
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
              Rating: <b>★${this.state.rating.toFixed(2)}</b> · Reputasi: <b>${this.state.reputation ?? 60}/100</b> · Arc Anak Kos Selesai: <b>${sp.completedCharacterArcs?.length ?? 0}/5</b>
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
    if (this.state.day < 2) return;
    const sp = ensureStoryProgress(this.state);
    const risk = this.ensureRisk();

    // 1) Weekly Event (every 7 days: Kerja Bakti / Mati Listrik / 17-an)
    if (this.state.day % 7 === 0 && sp.lastWeeklyEventDay !== this.state.day) {
      sp.lastWeeklyEventDay = this.state.day;
      const idx = Math.floor(this.state.day / 7 - 1) % WEEKLY_EVENTS.length;
      const ev = WEEKLY_EVENTS[Math.max(0, idx)];
      const applyWeekly = (opt: typeof ev.optionA, isA: boolean) => {
        const cost = this.state.testMode ? 0 : opt.cost;
        if (cost > 0 && this.state.money < cost) {
          sfx.playAlert();
          this.toast(`Saldo belum cukup ${formatRupiah(cost)}!`, 'warn');
          return;
        }
        if (cost > 0) {
          this.state.money -= cost;
          this.logBankTx(ev.title, -cost, 'lainnya');
        }
        this.clampRating(opt.ratingDelta, opt.ratingDelta > 0 ? 'cleanliness' : 'routine');
        this.adjustReputation(opt.reputationDelta);
        this.state.rooms.forEach((r) => {
          if (r.tenant) this.adjustTenantSatisfaction(r.tenant, opt.satisfactionAllDelta);
        });
        if (ev.id === 'kerja_bakti' && isA) {
          const sp = ensureStoryProgress(this.state);
          sp.communityEventsDone = (sp.communityEventsDone ?? 0) + 1;
          this.state.trashSpots.forEach((s) => {
            if (s.roomIndex === null) s.active = false;
          });
        }
        sfx.playCash();
        this.toast(opt.outcome, opt.ratingDelta < 0 ? 'warn' : 'ok');
        this.syncAndSave();
        this.closeModal();
      };
      this.openRpgDialogue({
        speakerName: ev.speaker,
        speakerRole: 'Event Mingguan RT 04',
        text: ev.text,
        metaHtml: `<b>${ev.title}</b>`,
        portrait: this.portraitForStreetNpc(ev.speaker),
        choices: [
          { label: ev.optionA.label, sublabel: ev.optionA.sublabel, tone: 'success', onSelect: () => applyWeekly(ev.optionA, true) },
          { label: ev.optionB.label, sublabel: ev.optionB.sublabel, tone: 'primary', onSelect: () => applyWeekly(ev.optionB, false) },
        ],
      });
      return;
    }

    // 2) Random Unlucky Incident (gentler in Lv 1–5 so players can save for Lantai 2; preventable by CCTV, Talang Air, MCB Baru!)
    const isEarlyChapter = getCurrentPlayerLevel(this.state) <= 5;
    const daysSinceInc = this.state.day - (sp.lastIncidentDay ?? 0);
    const minIncDays = isEarlyChapter ? 7 : ECONOMY_CONFIG.incidents.minDaysBetween;
    const incChance = isEarlyChapter ? 0.25 : 0.55;
    if ((!isEarlyChapter || this.state.day >= 5) && daysSinceInc >= minIncDays && Math.random() < incChance) {
      sp.lastIncidentDay = this.state.day;
      const ic = ECONOMY_CONFIG.incidents;
      const incidentPool: { id: string; title: string; msg: string; cost: number; preventedBy?: string }[] = [
        ...(this.state.weather === 'rain'
          ? [
              {
                id: 'atap_bocor',
                title: 'Kejadian Sial: Atap Bocor Saat Hujan!',
                msg: 'Hujan deras bikin atap lorong bocor parah! Kalau tidak segera ditambal, rating & kepuasan penghuni anjlok.',
                cost: ic.roofLeakCostMin + Math.round(Math.random() * (ic.roofLeakCostMax - ic.roofLeakCostMin)),
                preventedBy: this.state.upgrades.talang_air ? 'Talang Air & Pelapis Anti Bocor' : undefined,
              },
            ]
          : []),
        {
          id: 'pompa_air',
          title: 'Kejadian Sial: Pompa Air Mati Mendadak!',
          msg: 'Pompa air sumur kos mendadak macet! Anak kos gak bisa mandi pagi kalau tidak segera diservis.',
          cost: ic.waterPumpCost,
        },
        ...(this.state.sideBusiness === 'laundry'
          ? [
              {
                id: 'maling_jemuran',
                title: 'Kejadian Sial: Maling Jemuran Laundry!',
                msg: 'Ada maling menyelinap mengambil jemuran pelanggan Laundry! Kamu harus ganti rugi pakaian pelanggan.',
                cost: ic.laundryTheftCompensation,
                preventedBy: this.state.upgrades.cctv_gerbang ? 'CCTV Gerbang' : undefined,
              },
            ]
          : []),
        {
          id: 'pipa_mampet',
          title: 'Kejadian Sial: Pipa Kamar Mandi Mampet!',
          msg: 'Saluran pembuangan air kamar mandi mampet & mulai tergenang. Harus panggil tukang sedot saluran.',
          cost: ic.cloggedPipeCost,
        },
        {
          id: 'korsleting',
          title: 'Kejadian Sial: Korsleting Listrik Lorong!',
          msg: 'Kabel sakelar lorong korsleting & bau hangus! Harus segera diganti biar tidak membahayakan kos.',
          cost: ic.shortCircuitCost,
          preventedBy: this.state.upgrades.mcb_baru ? 'Panel MCB Standar SNI' : undefined,
        },
      ];
      const inc = incidentPool[Math.floor(Math.random() * incidentPool.length)];
      if (inc.preventedBy) {
        this.toast(`🛡️ ${inc.title} berhasil DICEGAH berkat ${inc.preventedBy}!`, 'ok');
        this.syncAndSave();
        return;
      }
      const incCostScale = isEarlyChapter ? 0.35 : 1;
      const officialCost = this.state.testMode ? 0 : Math.max(30_000, Math.round((inc.cost * incCostScale) / 5_000) * 5_000);
      const cheapCost = this.state.testMode ? 0 : Math.round((officialCost * 0.5) / 5_000) * 5_000;
      this.openRpgDialogue({
        speakerName: 'Kejadian Darurat Kos',
        speakerRole: 'Insiden Tak Terduga',
        text: inc.msg,
        metaHtml: `<b>${inc.title}</b>`,
        portrait: this.portraitForStreetNpc('Pak RT Hendra'),
        choices: [
          {
            label: `Panggil Teknisi Resmi (−${formatRupiah(officialCost)})`,
            sublabel: 'Tuntas aman 100% · Kepuasan penghuni terjaga',
            tone: 'success',
            onSelect: () => {
              this.state.money -= officialCost;
              if (officialCost > 0) this.logBankTx(inc.title, -officialCost, 'perbaikan');
              sfx.playCash();
              this.toast(`${inc.title} dibereskan tuntas oleh teknisi resmi!`);
              this.syncAndSave();
              this.closeModal();
            },
          },
          {
            label: `Tukang Murah (−${formatRupiah(cheapCost)}, 40% risiko kambuh)`,
            sublabel: 'Hemat 50%, tapi bisa bikin komplain tambahan',
            tone: 'primary',
            onSelect: () => {
              this.state.money -= cheapCost;
              if (cheapCost > 0) this.logBankTx(`${inc.title} (Tukang Murah)`, -cheapCost, 'perbaikan');
              if (Math.random() < 0.4) {
                this.clampRating(-0.08, 'routine');
                risk.lateRepairsCount = (risk.lateRepairsCount ?? 0) + 1;
                this.toast('Tukang murah kerjanya kurang rapi, penghuni sedikit komplain (−0,08★).', 'warn');
              } else {
                this.toast('Lumayan! Tukang murah berhasil beresin dengan hemat.');
              }
              sfx.playCash();
              this.syncAndSave();
              this.closeModal();
            },
          },
        ],
      });
      return;
    }

    // 3) Dilemma Card (1x per 1-2 days, always 2 clear trade-off choices!)
    const daysSinceDil = this.state.day - (sp.lastDilemmaDay ?? 0);
    if (daysSinceDil >= 2) {
      const avail = DILEMMA_CARDS.filter((d) => this.state.day >= d.minDay);
      if (avail.length > 0) {
        sp.lastDilemmaDay = this.state.day;
        const card = avail[this.state.day % avail.length];
        const applyDil = (opt: typeof card.optionA | typeof card.optionB) => {
          const md = this.state.testMode && (opt.moneyDelta ?? 0) < 0 ? 0 : (opt.moneyDelta ?? 0);
          if (md !== 0) {
            this.state.money += md;
            if (md > 0) this.state.totalEarned += md;
            this.logBankTx(card.title, md, 'lainnya');
          }
          if (opt.ratingDelta) this.clampRating(opt.ratingDelta, opt.ratingDelta > 0 ? 'satisfaction' : 'routine');
          if (opt.reputationDelta) this.adjustReputation(opt.reputationDelta);
          if (opt.satisfactionAllDelta) {
            this.state.rooms.forEach((r) => {
              if (r.tenant) this.adjustTenantSatisfaction(r.tenant, opt.satisfactionAllDelta!);
            });
          }
          if ('rentMarkupDeltaPct' in opt && opt.rentMarkupDeltaPct) {
            risk.rentMarkupPct = (risk.rentMarkupPct ?? 0) + opt.rentMarkupDeltaPct;
          }
          if ('spawnNightGuest' in opt && opt.spawnNightGuest) {
            const occIdx = this.state.rooms.findIndex((r) => r.tenant);
            if (occIdx >= 0) {
              this.state.nightGuest = { active: true, roomIndex: occIdx, name: 'Tamu Berbayar Malam' };
            }
          }
          sfx.playCash();
          this.toast(opt.outcome, (opt.ratingDelta ?? 0) < 0 ? 'warn' : 'ok');
          this.syncAndSave();
          this.closeModal();
        };
        this.openRpgDialogue({
          speakerName: card.speaker,
          speakerRole: card.role,
          text: card.text,
          metaHtml: `<b>⚖️ ${card.title}</b>`,
          portrait: this.portraitForStreetNpc(card.speaker),
          choices: [
            { label: card.optionA.label, sublabel: card.optionA.sublabel, tone: 'primary', onSelect: () => applyDil(card.optionA) },
            { label: card.optionB.label, sublabel: card.optionB.sublabel, tone: 'success', onSelect: () => applyDil(card.optionB) },
          ],
        });
        return;
      }
    }

    // Fallback to existing daily drama if nothing else triggered
    this.maybeTriggerDailyDrama();
  }

  private advanceToNextDay() {
    const events: string[] = [];
    const risk = this.ensureRisk();
    const sp = ensureStoryProgress(this.state);
    this.saveChapterCheckpoint();

    // Reset daily satisfaction delta trackers before computing today's changes
    this.state.rooms.forEach((r) => {
      if (r.tenant) r.tenant.lastSatisfactionDelta = 0;
    });

    // Side Business daily summary & Warung net income (modal bahan baku ~30% margin!)
    if (this.state.sideBusiness === 'laundry') {
      const l = this.ensureLaundry();
      events.push(
        `Omzet Laundry kemarin: ${l.todayCustomersServed} pelanggan (${l.todayClothesWashed} pakaian) = ${formatRupiah(l.todayRevenue)} · Sisa deterjen: ${risk.laundrySupplies ?? 0} pcs`
      );
      l.todayCustomersServed = 0;
      l.todayClothesWashed = 0;
      l.todayRevenue = 0;
      l.customers = [];
      l.held = null;
      l.machines.forEach((m, mIdx) => {
        m.status = 'idle';
        m.customerId = null;
        m.customerName = '';
        m.clothesCount = 0;
        m.progress = 0;
        // Laundry machine condition degrades faster
        const curCond = m.condition ?? 100;
        m.condition = Math.max(0, +(curCond - ECONOMY_CONFIG.maintenance.laundryMachineDailyWear).toFixed(1));
        if (m.condition < ECONOMY_CONFIG.maintenance.brokenThreshold) {
          events.push(`Mesin Cuci #${mIdx + 1} kondisinya ${Math.round(m.condition)}% (perlu servis!).`);
        }
      });
      this.laundrySpawnTimer = 2.0;
    } else if (this.state.sideBusiness === 'warung') {
      const sb = ECONOMY_CONFIG.sideBusiness;
      const tier = getRatingTierInfo(this.state.rating);
      const gross = Math.round(sb.warungBaseDailyGross * tier.bizTrafficMultiplier);
      const modal = this.state.testMode ? 0 : sb.warungDailySupplyCost;
      const net = gross - modal;
      this.state.money += net;
      if (net > 0) this.state.totalEarned += net;
      this.logBankTx(`Warung Harian (Omzet ${formatRupiah(gross)} − Modal ${formatRupiah(modal)})`, net, 'usaha');
      events.push(`Warung kemarin: Omzet ${formatRupiah(gross)} − Modal ${formatRupiah(modal)} = Bersih +${formatRupiah(net)}`);
    }

    // Light daily operational cost (only non-testMode)
    const occupiedCount = this.state.rooms.filter((r) => r.tenant).length;
    if (!this.state.testMode) {
      const minorOp = ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost;
      this.state.money -= minorOp;
      this.logBankTx('Biaya Kebersihan & Lampu Umum Harian', -minorOp, 'lainnya');
      events.push(`Operasional ringan harian: −${formatRupiah(minorOp)}`);
    }

    // Penalty for unresolved issues from previous day
    if (this.state.wifiBroken) {
      this.clampRating(-0.18, 'routine');
      events.push('WiFi masih mati semalaman (−0,18★ Rating).');
    }
    if (this.state.nightGuest.active) {
      this.state.nightGuest.active = false;
      this.world.despawnNightGuestImmediate();
      this.clampRating(-0.15, 'routine');
      const occRooms = this.state.rooms
        .map((r, idx) => ({ r, idx }))
        .filter((x) => Boolean(x.r.tenant));
      if (occRooms.length > 0) {
        const complainer = occRooms[Math.floor(Math.random() * occRooms.length)];
        this.adjustTenantSatisfaction(complainer.r.tenant!, -6);
        this.state.whatsappMessages ??= [];
        this.state.whatsappMessages.push({
          id: `wa_ng_${this.state.day}_${Date.now()}`,
          roomIndex: complainer.idx,
          roomId: complainer.r.id,
          senderName: complainer.r.tenant!.name,
          senderRole: complainer.r.tenant!.archetypeLabel || 'Anak Kos',
          avatarUrl: this.portraitImageForTenant(complainer.r.tenant!),
          day: this.state.day + 1,
          timeLabel: '07.05',
          text: `Juragan, semalam ada tamu lewat jam malam di teras kok nggak diusir? Berisik banget sampai subuh jadi susah tidur nih 😔`,
          read: false,
        });
        this.addCariKosReview(
          complainer.r.tenant!.name,
          2,
          'Semalam ada tamu jam malam dibiarkan di teras sampai pagi, agak berisik.',
          'Ketertiban Malam'
        );
      }
      events.push('Tamu jam malam tidak diusir semalam — paginya sudah pergi, tapi penghuni protes di WA & Rating turun (−0,15★).');
    } else {
      // Pastikan model 3D tamu malam selalu bersih saat ganti hari pagi
      this.world.despawnNightGuestImmediate();
    }

    // Overnight: tenant picks up any package or Bu Dewi kresek left at their door
    if (this.state.ojolOrder?.active && this.state.ojolOrder.placedAtDoor) {
      this.state.ojolOrder.active = false;
      this.state.ojolOrder.placedAtDoor = false;
      this.state.ojolOrder.notifiedViaWa = false;
    }
    if (this.state.buDewiOrder && this.state.buDewiOrder.placedAtDoor) {
      if (!this.state.buDewiOrder.notifiedViaWa) {
        // Uang jastip sudah dibayar di muka saat pesan → yang masuk lagi hanya tipnya,
        // sama seperti jalur antar manual (jangan sampai ongkosnya dibayar dua kali).
        const totalBack = this.state.buDewiOrder.paidUpfront
          ? this.state.buDewiOrder.tip
          : this.state.buDewiOrder.cost + this.state.buDewiOrder.tip;
        this.state.money += totalBack;
        this.state.totalEarned += this.state.buDewiOrder.tip;
        this.logBankTx(`Titip Beli Bu Dewi (${this.state.buDewiOrder.tenantName})`, totalBack, 'usaha');
      }
      this.state.buDewiOrder = null;
    } else if (this.state.buDewiOrder) {
      const missed = this.state.buDewiOrder;
      const missedRoom = this.state.rooms[missed.roomIndex];
      if (missedRoom?.tenant) {
        this.adjustTenantSatisfaction(missedRoom.tenant, -10);
      }
      this.clampRating(-0.15, 'routine');
      this.pushWaSimple(
        missed.roomIndex,
        `Juragan, titipan ${missed.itemLabel} semalam nggak jadi diantar ya? Saya tunggu sampai ketiduran 😔`
      );
      events.push(`Titipan Warung Bu Dewi (${missed.itemLabel}) buat ${missed.tenantName} tidak diantar semalam — Rating turun (−0,15★).`);
      this.state.buDewiOrder = null;
    }

    // Advance day & weather
    this.state.day += 1;
    this.state.timeOfDay = 7.0;
    this.state.weather = Math.random() < 0.35 ? 'rain' : 'sunny';
    this.ensureWeeklyChallenge();
    this.updateSeasonEventOnNewDay(events);
    this.maybeTriggerSocialDrama(events);
    if (this.state.day % 3 === 0) {
      const occForRev = this.state.rooms.filter((r) => r.tenant);
      if (occForRev.length > 0) {
        const pickR = occForRev[Math.floor(Math.random() * occForRev.length)];
        const sat = pickR.tenant!.satisfaction ?? 80;
        const stars = sat >= 85 ? 5 : sat >= 70 ? 4 : sat >= 50 ? 3 : 2;
        const msg =
          stars >= 5
            ? `Kamar ${pickR.id} bersih, nyaman, dan Juragan ramah banget! Recommended di CariKos.`
            : stars === 4
              ? `Kosan enak & lokasi strategis, tinggal tambah fasilitas biar makin mantap.`
              : `Lumayan oke, semoga fasilitas & respon perbaikannya bisa makin cepat ya.`;
        this.addCariKosReview(pickR.tenant!.name, stars, msg, `Kamar ${pickR.id}`);
      }
    }
    if (this.state.weather === 'rain') {
      events.push('Hari ini turun hujan! Warga & anak kos di luar memakai payung.');
    }

    // Happy Streak Bonus: reward consecutive days of keeping all tenants happy (>=75%) with zero unresolved complaints!
    const activeTenantsNow = this.state.rooms.filter((r) => r.tenant).map((r) => r.tenant!);
    const allHappyNow = areAllTenantsHappy(activeTenantsNow);
    this.state.happyStreakDays = nextHappyStreak(this.state.happyStreakDays ?? 0, allHappyNow);
    if (allHappyNow && this.state.happyStreakDays >= 2) {
      const streakBonus = this.scaleRewardByLevel(4_000) * Math.min(5, this.state.happyStreakDays);
      this.state.money += streakBonus;
      this.state.totalEarned += streakBonus;
      this.logBankTx(`Bonus Streak Kos Ramah (${this.state.happyStreakDays} Hari)`, streakBonus, 'lainnya');
      events.push(
        `Streak Kos Ramah ${this.state.happyStreakDays} hari berturut-turut! Anak kos kasih bonus apresiasi +${formatRupiah(streakBonus)}!`
      );
    }

    // Tagihan & gaji rutin tiap siklus 10 hari (hari ke-11, 21, 31, dst; Mode Tes dilewati)!
    let monthlyBillTotal = 0;
    let monthlyBillSummaryHtml = '';
    if (isMonthlyBillDay(this.state.day) && !this.state.testMode) {
      const occRooms = this.state.rooms.filter((r) => r.tenant);
      const acCount = occRooms.filter((r) => r.furniture.ac).length;
      const fanTvCount = occRooms.filter((r) => r.furniture.kipas || r.block === 'B').length;
      const staffDue =
        (this.state.staffHired ? getStaffSalary(this.state, 'ujang') : 0) +
        (this.state.laundryStaffHired && this.state.sideBusiness === 'laundry'
          ? getStaffSalary(this.state, 'rini')
          : 0);
      // Tagihan, gaji staf (+ tunggakan), lalu bunga pinjaman dihitung satu pintu di dayTick.
      const unpaidCarry = risk.unpaidStaffSalary ?? 0;
      const settle = settleMonthlyCharges({
        day: this.state.day,
        money: this.state.money,
        occupiedRooms: occRooms.length,
        acRooms: acCount,
        fanOrTvRooms: fanTvCount,
        staffDue,
        unpaidStaffSalary: unpaidCarry,
        loanBalance: risk.loanBalance,
        loanRate: risk.loanInterestRate || ECONOMY_CONFIG.debt.bankMonthlyInterestRate,
        loanAutoDebit: Boolean(risk.loanAutoDebit),
        billMultiplier: getDifficulty(this.state).billMultiplier * (getCurrentPlayerLevel(this.state) <= 5 ? 0.65 : 1),
      });
      const bill = settle.bills!;
      const elecBill = bill.electricity;
      const waterBill = bill.water;
      const rtBill = bill.rt;
      const pbbBill = bill.pbb;
      monthlyBillTotal = bill.total;
      this.state.money = settle.money;
      risk.unpaidStaffSalary = settle.unpaidStaffSalary;
      this.logBankTx(
        `Tagihan Rutin 10 Hari (Listrik ${formatRupiah(elecBill)}, Air ${formatRupiah(waterBill)}, RT ${formatRupiah(rtBill)}${pbbBill > 0 ? `, PBB ${formatRupiah(pbbBill)}` : ''})`,
        -monthlyBillTotal,
        'lainnya'
      );
      monthlyBillSummaryHtml = `<div class="ds-bill-note" style="background:#fef2f2;border-color:#fca5a5;color:#991b1b;">⚡ <b>Tagihan 10 Hari:</b> Listrik ${formatRupiah(elecBill)} · Air ${formatRupiah(waterBill)} · RT ${formatRupiah(rtBill)}${pbbBill > 0 ? ` · PBB ${formatRupiah(pbbBill)}` : ''} = <b>−${formatRupiah(monthlyBillTotal)}</b></div>`;
      events.push(`Tagihan rutin 10 hari terpotong otomatis: −${formatRupiah(monthlyBillTotal)}.`);

      if (settle.staffPaid) {
        this.logBankTx(
          unpaidCarry > 0
            ? 'Gaji Staf 10 Hari + Tunggakan (Kang Ujang / Mbak Rini)'
            : 'Gaji Staf 10 Hari (Kang Ujang / Mbak Rini)',
          -settle.totalStaffDue,
          'lainnya'
        );
        events.push(
          unpaidCarry > 0
            ? `Gaji staf + tunggakan dibayarkan: −${formatRupiah(settle.totalStaffDue)}.`
            : `Gaji staf dibayarkan: −${formatRupiah(settle.totalStaffDue)}.`
        );
      } else if (settle.staffStrike) {
        risk.staffStrikeUntilDay = this.state.day + ECONOMY_CONFIG.staff.strikeDaysOnUnpaid;
        events.push(
          `⚠️ Saldo tidak cukup bayar gaji staf (${formatRupiah(settle.totalStaffDue)})! Dicatat sebagai tunggakan & staf mogok kerja 1 hari. Bisa dilunasi kapan saja lewat HP.`
        );
      }

      // Auto-debit cicilan + bunga pinjaman bulanan (tiap 30 hari)
      if (settle.loanAutoDebitPaid > 0) {
        risk.loanBalance = settle.loanBalance;
        this.logBankTx('Auto-Debit Cicilan Pinjaman Bulanan', -settle.loanAutoDebitPaid, 'lainnya');
        if (risk.loanBalance <= 0) {
          risk.loanBalance = 0;
          risk.loanSource = 'none';
          risk.loanInterestRate = 0;
          risk.criticalDebtStartDay = null;
          events.push(
            `🏦 Auto-Debit cicilan terakhir −${formatRupiah(settle.loanAutoDebitPaid)} berhasil — pinjaman LUNAS!`
          );
        } else {
          events.push(
            `🏦 Auto-Debit cicilan bulanan terpotong −${formatRupiah(settle.loanAutoDebitPaid)} (sisa utang: ${formatRupiah(risk.loanBalance)}).`
          );
        }
      } else if (settle.loanAutoDebitFailed) {
        events.push(
          `⚠️ Auto-Debit cicilan gagal karena saldo kurang — segera cicil manual lewat HP → m-Banking → Pinjaman.`
        );
      }
      if (settle.interest > 0) {
        risk.loanBalance = settle.loanBalance;
        events.push(
          `🏦 Bunga pinjaman bulanan (${Math.round((risk.loanInterestRate || ECONOMY_CONFIG.debt.bankMonthlyInterestRate) * 100)}%): utang naik +${formatRupiah(settle.interest)} → Total ${formatRupiah(risk.loanBalance)}.`
        );
      }
    }

    // Moral staf: yang gajinya dipotong bisa mogok kerja secara terpisah (tidak menghentikan staf lainnya)
    if (this.state.day > (risk.staffStrikeUntilDay ?? 0)) {
      const struckToday: string[] = [];
      if (
        this.state.staffHired &&
        !isStaffOnStrike(this.state, 'ujang', this.state.day) &&
        Math.random() < staffStrikeChance(this.state, 'ujang')
      ) {
        setStaffStrikeUntil(this.state, 'ujang', this.state.day);
        struckToday.push('Kang Ujang');
      }
      if (
        this.state.laundryStaffHired &&
        this.state.sideBusiness === 'laundry' &&
        !isStaffOnStrike(this.state, 'rini', this.state.day) &&
        Math.random() < staffStrikeChance(this.state, 'rini')
      ) {
        setStaffStrikeUntil(this.state, 'rini', this.state.day);
        struckToday.push('Mbak Rini');
      }
      if (struckToday.length > 0) {
        events.push(
          `😤 ${struckToday.join(' & ')} tidak masuk kerja hari ini — moralnya rendah karena gajinya dipotong. Naikkan gajinya di HP → Toko Online → Renovasi → Staf.`
        );
      }
    }

    // Kang Ujang yard sweeping (skipped if Kang Ujang is on strike!)
    if (this.state.staffHired && !isStaffOnStrike(this.state, 'ujang', this.state.day)) {
      this.state.trashSpots.forEach((s) => {
        if (s.roomIndex === null) s.active = false;
      });
      const moraleBonus = staffProductivityRatingBonus(this.state, 'ujang');
      this.clampRating(0.03 + moraleBonus, 'cleanliness');
      events.push(
        moraleBonus > 0
          ? `Kang Ujang menyapu bersih halaman kos & tampak bersemangat (moral ${getStaffMorale(this.state, 'ujang')}%).`
          : 'Kang Ujang menyapu bersih halaman kos pagi ini.'
      );
    }

    this.greetedStreetNpcIds.clear();

    // Furniture condition degradation + Tenant billing, polite-pay, keluar setelah nunggak kelamaan, & WA arc teasers!
    const disciplineActive = this.state.day <= (risk.evictDisciplineUntilDay ?? 0);
    const difficulty = getDifficulty(this.state);
    const rival = getRivalStats(this.state);
    this.state.rooms.forEach((r, rIdx) => {
      // Furniture wear & cheap-repair rebreak check
      if (!r.furnitureCondition) r.furnitureCondition = {};
      let roomHasBroken = false;
      const earlyWearScale = getCurrentPlayerLevel(this.state) <= 5 ? 0.4 : 1;
      for (const fId of ALL_FURNITURE_TYPES) {
        if (!r.furniture[fId]) continue;
        const cur = r.furnitureCondition[fId] ?? 100;
        const wear =
          (fId === 'ac'
            ? ECONOMY_CONFIG.maintenance.acDailyWear
            : ECONOMY_CONFIG.maintenance.dailyWearMin +
              Math.random() * (ECONOMY_CONFIG.maintenance.dailyWearMax - ECONOMY_CONFIG.maintenance.dailyWearMin)) *
          earlyWearScale;
        let nextCond = Math.max(0, +(cur - wear).toFixed(1));
        if (
          r.cheapRepairRiskUntilDay?.[fId] &&
          this.state.day <= r.cheapRepairRiskUntilDay[fId]! &&
          Math.random() < ECONOMY_CONFIG.maintenance.cheapTechRebreakChance * 0.45
        ) {
          nextCond = 20;
          delete r.cheapRepairRiskUntilDay[fId];
          events.push(`🔧 Servis tukang murah di Kamar ${r.id} (${fId}) kambuh rusak lagi!`);
        }
        r.furnitureCondition[fId] = nextCond;
        if (nextCond < ECONOMY_CONFIG.maintenance.brokenThreshold) {
          roomHasBroken = true;
        }
      }

      if (!r.tenant) return;
      const t = r.tenant;
      t.daysStayed += 1;
      if (!t.nextBillDay) {
        t.nextBillDay = nextRentBillDay(this.state.day);
      } else if (!t.contractBonusMonths && t.nextBillDay > this.state.day + BILLING_CYCLE_DAYS) {
        // Clamp legacy 30-day saves so existing tenants switch smoothly to the 10-day billing cycle
        t.nextBillDay = this.state.day + BILLING_CYCLE_DAYS;
      }

      if (roomHasBroken) {
        this.adjustTenantSatisfaction(t, -ECONOMY_CONFIG.maintenance.brokenSatisfactionDropPerDay);
        if (this.state.day % 2 === 0) {
          this.pushWaSimple(
            rIdx,
            `Juragan, ada barang di Kamar ${r.id} kondisinya udah rusak (<30%)! Tolong segera diservis dong biar nyaman.`
          );
        }
      }

      // Check polite-pay / grace period fulfillment
      if (t.rentStatus === 'late' && t.politePayDay && this.state.day >= t.politePayDay) {
        // Janji "bayar besok" tidak ditepati → penghuni dipersilakan keluar, deposit jadi pengaman.
        if (t.politeEvictOnMiss) {
          const deposit = t.depositPaid ?? 0;
          if (deposit > 0) {
            this.state.money += deposit;
            this.state.totalEarned += deposit;
            this.logBankTx(`Deposit Penghuni Keluar Kamar ${r.id} (${t.name})`, deposit, 'sewa');
          }
          events.push(
            `🚪 ${t.name} (Kamar ${r.id}) dipersilakan keluar karena tidak menepati janji bayar besoknya. Deposit +${formatRupiah(deposit)} jadi pengaman.`
          );
          // Kabari juga lewat WA, jangan cuma di ringkasan pagi, biar Juragan tahu kamar kosong.
          this.pushWaSimple(
            rIdx,
            'Maaf Juragan, saya belum bisa bayar sampai besok. Saya pamit keluar dulu ya. Terima kasih selama ini 🙏',
            { name: t.name, role: t.archetypeLabel || 'Anak Kos' }
          );
          // Sama seperti diusir: yang keluar karena nunggak BUKAN alumni yang merekomendasikan kos.
          if (sp.tenantRoster) delete sp.tenantRoster[String(r.id)];
          r.tenant = null;
          return;
        }
        const fullRent = t.agreedRent || computeRoomRent(r.furniture, r.wallPaint, this.state.upgrades.fasad_mewah, this.state.kosTheme);
        const rent = Math.max(0, fullRent - (t.partialRentPaid ?? 0));
        t.rentStatus = 'paid';
        this.recordWeeklyProgress('collect_rent', 1);
        t.missedPayments = 0;
        t.politePayDay = undefined;
        t.politeEvictOnMiss = false;
        t.partialRentPaid = 0;
        t.nextBillDay = nextRentBillDay(this.state.day);
        this.state.money += rent;
        this.state.totalEarned += rent;
        this.logBankTx(`Pelunasan Sewa Kamar ${r.id} (${t.name})`, rent, 'sewa');
        events.push(`✅ ${t.name} (Kamar ${r.id}) menepati janji melunasi sisa sewa +${formatRupiah(rent)}!`);
        if (t.graceBonusEligible && Math.random() < ECONOMY_CONFIG.collection.graceTipBonusChance) {
          const tip = ECONOMY_CONFIG.collection.graceTipBonusAmount;
          this.state.money += tip;
          this.state.totalEarned += tip;
          this.clampRating(0.08, 'satisfaction');
          this.logBankTx(`Tip Terima Kasih Tempo (${t.name})`, tip, 'sewa');
          events.push(`💛 ${t.name} kasih bonus terima kasih +${formatRupiah(tip)} & review bagus!`);
        }
        t.graceBonusEligible = false;
      } else if (t.rentStatus === 'late') {
        t.missedPayments += 1;
        // Nunggak kelamaan (fleeAfterLateDays) → keluar tanpa bayar.
        if (shouldTenantFlee(t.missedPayments)) {
          const deposit = t.depositPaid ?? 0;
          if (deposit > 0) {
            this.state.money += deposit;
            this.state.totalEarned += deposit;
            this.logBankTx(`Deposit Penghuni Kabur Kamar ${r.id} (${t.name})`, deposit, 'sewa');
          }
          events.push(
            `🏃 ${t.name} (Kamar ${r.id}) KABUR diam-diam setelah nunggak ${ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays} hari! Deposit +${formatRupiah(deposit)} jadi pengaman.`
          );
          // Pesan perpisahan di WA supaya kaburnya kelihatan di HP, bukan cuma di ringkasan pagi.
          this.pushWaSimple(
            rIdx,
            'Juragan, maaf banget saya harus pergi diam-diam. Tunggakan belum bisa saya bayar 🙏',
            { name: t.name, role: t.archetypeLabel || 'Anak Kos' }
          );
          // Kabur tanpa bayar juga bukan alumni: jangan sampai dapat bonus +0,05★ rekomendasi.
          if (sp.tenantRoster) delete sp.tenantRoster[String(r.id)];
          r.tenant = null;
          return;
        }
      } else if (this.state.day >= t.nextBillDay) {
        const effLate = scaleLateChance(
          effectiveLateChance(t.trait, t.lateChance, disciplineActive),
          difficulty
        );
        const isLate = Math.random() < effLate;
        t.rentStatus = isLate ? 'late' : 'due';
        t.missedPayments = isLate ? 1 : 0;
        events.push(
          isLate
            ? `Tagihan bulanan Kamar ${r.id} (${t.name}) jatuh tempo & mulai nunggak!`
            : `Tagihan bulanan Kamar ${r.id} (${t.name}) jatuh tempo hari ini!`
        );
      }

      // Send WA teaser when a named tenant's next 3-step arc unlocks!
      if (t.storyArcId && !t.storyArcDone && !t.storyArcFailed) {
        const arcDef = CHARACTER_ARCS[t.storyArcId];
        const nextStep = arcDef?.steps[t.storyArcStep ?? 0];
        if (nextStep && t.daysStayed >= nextStep.minDaysStayed && t.lastArcTriggerDay !== this.state.day && (t.lastArcTriggerDay ?? 0) < this.state.day - 1) {
          t.lastArcTriggerDay = this.state.day;
          this.pushWaSimple(rIdx, nextStep.waTeaser);
          events.push(`💬 WA baru dari ${t.name} (Kamar ${r.id}): ingin ngobrol soal cerita pribadinya!`);
        }
      }

      // Kos Melati rivalry / low-rating move-out threat (1.5-2.4★ or losing to Kos Melati)
      const tierNow = getRatingTierInfo(this.state.rating);
      if (
        shouldWarnMoveOut({
          testMode: Boolean(this.state.testMode),
          tierId: tierNow.id,
          rivalActive: rival.kosMelatiActive,
          rivalWinning: rival.isWinning,
          rating: this.state.rating,
          rivalRating: rival.rivalRating,
          day: this.state.day,
          satisfaction: t.satisfaction,
        })
      ) {
        this.pushWaSimple(
          rIdx,
          `Juragan, jujur saya lagi mikir pindah ke Kos Melati di seberang karena lebih murah & di sini fasilitasnya lagi turun. Tolong perbaiki ya!`
        );
        events.push(`⚠️ ${t.name} (Kamar ${r.id}) kirim WA mengancam pindah ke Kos Melati!`);
      }

      // Cleanliness & Satisfaction -> natural Rating contribution!
      const dirtyCount = this.state.trashSpots.filter((s) => s.active).length;
      if (dirtyCount === 0 && !roomHasBroken && !this.state.wifiBroken) {
        this.adjustTenantSatisfaction(t, 2);
      } else if (dirtyCount >= 3) {
        this.adjustTenantSatisfaction(t, -4);
      }
      if (Math.random() < t.messiness * 0.65) {
        let spot = this.state.trashSpots.find((s) => s.roomIndex === rIdx);
        if (!spot) {
          const pos = getFrontOfRoomTrashCoords(r);
          spot = { id: `t_r${rIdx}`, roomIndex: rIdx, x: pos.x, z: pos.z, active: false };
          this.state.trashSpots.push(spot);
        }
        spot.active = true;
      }
    });

    // Cleanliness & high-satisfaction daily rating bump (slow & meaningful!)
    const dirtyNow = this.state.trashSpots.filter((s) => s.active).length;
    if (dirtyNow === 0 && occupiedCount > 0) {
      const avgSat =
        this.state.rooms.filter((r) => r.tenant).reduce((a, r) => a + (r.tenant!.satisfaction ?? 74), 0) /
        occupiedCount;
      if (avgSat >= 75) {
        this.clampRating(0.04, 'cleanliness');
      }
    }

    // Room renovation request / maintenance complaint via WA (every 2-3 days)
    const hasAnyUnresolvedComplaint = this.state.rooms.some((r) => r.tenant?.complaint && !r.tenant.complaint.resolved);
    const daysSinceLastComplaint = this.state.day - (sp.lastComplaintDay ?? -99);
    const activeRooms = this.state.rooms.filter((r) => r.tenant && (!r.tenant.complaint || r.tenant.complaint.resolved));
    if (
      !hasAnyUnresolvedComplaint &&
      daysSinceLastComplaint >= 2 &&
      activeRooms.length > 0 &&
      Math.random() < (this.state.weather === 'rain' ? 0.55 : 0.45)
    ) {
      const targetRoom = activeRooms[Math.floor(Math.random() * activeRooms.length)];
      const targetIdx = this.state.rooms.indexOf(targetRoom);
      const cmp = createRandomComplaintForRoom(targetRoom, this.state.day, Math.random, getCurrentPlayerLevel(this.state));
      targetRoom.tenant!.complaint = cmp;
      sp.lastComplaintDay = this.state.day;
      this.pushWaComplaint(targetIdx, cmp);
      events.push(`💬 Permintaan renovasi / keluhan baru via WA dari ${targetRoom.tenant!.name} (Kamar ${targetRoom.id})!`);
    }

    // Reset Energy to 100% after sleep
    this.state.energy = 100;

    // Random yard trash (if no Kang Ujang or Kang Ujang on strike)
    if ((!this.state.staffHired || isStaffOnStrike(this.state, 'ujang', this.state.day)) && Math.random() < 0.6) {
      const yardSpots = this.state.trashSpots.filter((s) => s.roomIndex === null && !s.active);
      if (yardSpots.length > 0) yardSpots[Math.floor(Math.random() * yardSpots.length)].active = true;
    }

    // Random WiFi outage & broken lamp
    if (!this.state.wifiBroken && occupiedCount > 0 && Math.random() < (this.state.upgrades.wifi_pro ? 0.12 : 0.3)) {
      this.state.wifiBroken = true;
      events.push('Router WiFi di teras mendadak merah! Segera restart.');
    }
    if (Math.random() < 0.2) {
      const workingRooms = this.state.rooms.filter((r) => !r.lampBroken);
      if (workingRooms.length > 0) {
        const picked = workingRooms[Math.floor(Math.random() * workingRooms.length)];
        picked.lampBroken = true;
        events.push(`Lampu Kamar ${picked.id} putus!`);
      }
    }

    // Debt & Negative Balance progression (1: minus -> power cut + strike; 2: 14-day critical mission; 3: Juragan Bangkrut!)
    let bankruptcyTriggered: string | null = null;
    if (!this.state.testMode) {
      if (this.state.money < 0) {
        risk.powerCutUntilDay = this.state.day + ECONOMY_CONFIG.debt.powerCutDaysOnMinus;
        risk.staffStrikeUntilDay = this.state.day + 1;
        this.state.wifiBroken = true;
        if (risk.criticalDebtStartDay == null) {
          risk.criticalDebtStartDay = this.state.day;
          this.pushWaSimple(
            0,
            'Juragan, saldo kos minus! Listrik diputus 1 hari & staf mogok. Kamu punya 14 hari untuk melunasi utang atau kos terancam disita!',
            { name: 'Pak RT Hendra', role: 'Peringatan Keuangan' }
          );
        }
        const elapsed = this.state.day - risk.criticalDebtStartDay;
        events.push(`🚨 SALDO MINUS! Listrik diputus 1 hari & masa kritis "Lunasi Utang" (${Math.max(0, ECONOMY_CONFIG.debt.criticalDebtDays - elapsed)} hari lagi).`);
        if (elapsed >= ECONOMY_CONFIG.debt.criticalDebtDays) {
          bankruptcyTriggered = 'Gagal melunasi saldo minus & utang dalam 14 hari masa kritis.';
        }
      } else if (risk.loanBalance <= 0) {
        risk.criticalDebtStartDay = null;
      }

      // Rating < 1.5 Emergency Mission ("Selamatkan Nama Kos" 7 days)
      if (this.state.rating < ECONOMY_CONFIG.ratingTiers.crisisMin) {
        if (risk.emergencyRescueStartDay == null) {
          risk.emergencyRescueStartDay = this.state.day;
          this.pushWaSimple(
            0,
            'GAWAT! Nama kos viral jelek di grup WA kampung (Rating <1,5★)! Naikkan rating ke 2,0★ dalam 7 hari atau kos bangkrut!',
            { name: 'Grup WA Kampung RT 04', role: 'Misi Darurat' }
          );
          // Mass move-out: 1 tenant leaves immediately
          const leaveRoom = this.state.rooms.find((r) => r.tenant);
          if (leaveRoom?.tenant) {
            events.push(`😱 ${leaveRoom.tenant.name} (Kamar ${leaveRoom.id}) langsung pindah karena rating kos <1,5★!`);
            // Pindah karena kos jelek juga bukan alumni yang merekomendasikan kos.
            if (sp.tenantRoster) delete sp.tenantRoster[String(leaveRoom.id)];
            leaveRoom.tenant = null;
          }
        } else {
          const left = ECONOMY_CONFIG.ratingTiers.emergencyRescueDays - (this.state.day - risk.emergencyRescueStartDay);
          if (left <= 0) {
            bankruptcyTriggered = 'Gagal menyelesaikan misi darurat "Selamatkan Nama Kos" dalam 7 hari.';
          }
        }
      } else if (this.state.rating >= ECONOMY_CONFIG.ratingTiers.emergencyTargetRating && risk.emergencyRescueStartDay != null) {
        risk.emergencyRescueStartDay = null;
        events.push('🎉 Misi Darurat "Selamatkan Nama Kos" BERHASIL! Reputasi kos mulai pulih.');
      }
    }

    // Spawn new prospective tenant (prefer Named Arc tenants first, affected by Rating Tier & Kos Melati & Bad Review!)
    const hasEmptyRoom = this.state.rooms.some((r) => !r.tenant);
    const hasACRoom = this.state.rooms.some((r) => !r.tenant && Boolean(r.furniture.ac));
    const tierFinal = getRatingTierInfo(this.state.rating);
    let spawnChance = Math.min(1, 0.85 * tierFinal.spawnMultiplier);
    if (risk.badReviewPenaltyUntilDay && this.state.day <= risk.badReviewPenaltyUntilDay) {
      spawnChance *= 0.45;
    }
    if (this.state.promoDiscountActive || this.state.bannerInstalled) {
      spawnChance = Math.min(1, spawnChance * 1.45);
    }
    if (hasEmptyRoom && (this.state.day <= 2 || this.state.testMode || Math.random() < spawnChance)) {
      const nextNamed = pickNextNamedArcForChapter(this.state);
      if (nextNamed) {
        this.state.prospectiveTenant = createNamedArcTenant(nextNamed, this.getAvailableRoomRents());
        this.state.prospectiveArrivedDay = this.state.day;
        this.state.prospectiveArrivedHour = this.state.timeOfDay;
        events.push(`⭐ Calon anak kos spesial (${this.state.prospectiveTenant.name} — ${CHARACTER_ARCS[nextNamed].roleLabel}) menunggu di gerbang!`);
      } else {
        this.state.prospectiveTenant = generateProspectiveTenant(
          hasACRoom,
          this.getAvailableRoomRents(),
          this.getExistingTenantNames()
        );
        this.state.prospectiveArrivedDay = this.state.day;
        this.state.prospectiveArrivedHour = this.state.timeOfDay;
        events.push(`Calon anak kos baru (${this.state.prospectiveTenant.name}) menunggu di gerbang!`);
      }
      sfx.playBell();
    } else if (!hasEmptyRoom) {
      this.state.prospectiveTenant = null;
    } else {
      this.state.prospectiveTenant = null;
      events.push('Hari ini belum ada calon penghuni datang (cek Rating / aktifkan Promo di HP → Bank).');
    }

    this.syncAndSave();

    if (bankruptcyTriggered) {
      this.openBankruptcyModal(bankruptcyTriggered);
      return;
    }

    // Enhanced Night/Morning Summary Card (Pemasukan/Pengeluaran, Rating Tier, Kepuasan Penghuni, Target Besok, & Cliffhanger!)
    const prevDay = Math.max(1, this.state.day - 1);
    const prevTxs = (this.state.bankHistory ?? []).filter((tx) => tx.day === prevDay);
    const incomeYesterday = prevTxs.filter((tx) => tx.amount > 0).reduce((acc, tx) => acc + tx.amount, 0);
    const expenseYesterday = prevTxs.filter((tx) => tx.amount < 0).reduce((acc, tx) => acc + Math.abs(tx.amount), 0);
    const netYesterday = incomeYesterday - expenseYesterday;
    const netColor = netYesterday >= 0 ? '#15803d' : '#dc2626';
    const netSign = netYesterday >= 0 ? '+' : '−';

    const satRows = this.state.rooms
      .filter((r) => r.tenant)
      .map((r) => {
        const t = r.tenant!;
        const delta = t.lastSatisfactionDelta ?? 0;
        const dStr = delta > 0 ? `<span style="color:#15803d;">+${delta}%</span>` : delta < 0 ? `<span style="color:#dc2626;">${delta}%</span>` : `<span style="color:#64748b;">0%</span>`;
        return `<span style="display:inline-block;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:3px 7px;margin:2px;font-size:11.5px;"><b>${t.name}</b> (${r.id}): ${t.satisfaction ?? 74}% (${dStr})</span>`;
      })
      .join('');
    const targetsHtml = getTomorrowTargets(this.state)
      .map((tg) => `<li>${tg}</li>`)
      .join('');
    const cliffhanger = getNightCliffhanger(this.state);
    const listHtml = events.map((e) => `<li>${e}</li>`).join('');

    this.openModal(
      `Ringkasan Malam → Pagi Hari ${this.state.day}`,
      `
        <div class="daily-summary-grid">
          <div class="ds-box">
            <div class="ds-label">Pemasukan Hari ${prevDay}</div>
            <div class="ds-val in">+${formatRupiah(incomeYesterday)}</div>
          </div>
          <div class="ds-box">
            <div class="ds-label">Pengeluaran Hari ${prevDay}</div>
            <div class="ds-val out">−${formatRupiah(expenseYesterday)}</div>
          </div>
          <div class="ds-box">
            <div class="ds-label">Laba Bersih Hari ${prevDay}</div>
            <div class="ds-val" style="color:${netColor};">${netSign}${formatRupiah(Math.abs(netYesterday))}</div>
          </div>
          <div class="ds-box">
            <div class="ds-label">Saldo &amp; Reputasi</div>
            <div class="ds-val">${formatRupiah(this.state.money)} &bull; ★${this.state.rating.toFixed(2)}</div>
          </div>
        </div>
        <div class="ds-bill-note" style="border-left:4px solid ${tierFinal.badgeColor};background:#f8fafc;">
          <b style="color:${tierFinal.badgeColor};">${tierFinal.label}</b> — ${tierFinal.effectsSummary}
        </div>
        ${monthlyBillSummaryHtml}
        ${satRows ? `<div style="margin:6px 0;"><div style="font-size:11.5px;font-weight:700;color:#475569;margin-bottom:3px;">Kepuasan Penghuni:</div>${satRows}</div>` : ''}
        <div class="ds-bill-note" style="background:#fef3c7;border-color:#fde68a;color:#92400e;">📰 ${getDailyVillageGossip(this.state)}</div>
        <div class="dialog-bubble" style="margin-bottom:6px;">
          <strong>Kejadian Hari Ini:</strong>
          <ul style="margin:5px 0 0 18px; line-height:1.45; font-size:12.5px;">${listHtml}</ul>
        </div>
        <div class="dialog-bubble" style="background:#eff6ff;border-color:#bfdbfe;margin-bottom:6px;">
          <strong style="color:#1d4ed8;">🎯 Target Hari ${this.state.day}:</strong>
          <ul style="margin:5px 0 0 18px; line-height:1.45; font-size:12.5px;">${targetsHtml}</ul>
        </div>
        <div style="font-style:italic;font-size:12.5px;color:#6d28d9;background:#f5f3ff;border:1px dashed #c4b5fd;border-radius:10px;padding:7px 10px;margin-bottom:8px;">
          ✨ ${cliffhanger}
        </div>
        <button class="btn-primary" id="btn-start-day">Mulai Aktivitas Hari ${this.state.day}</button>
      `
    );
    document.getElementById('btn-start-day')?.addEventListener('click', () => {
      sfx.playClick();
      this.closeModal();
      this.maybeTriggerDilemmaOrWeeklyOrIncident();
      this.maybeShowBab6Ending();
    });
  }

  private spendEnergy(amount: number) {
    const cur = this.state.energy ?? 100;
    this.state.energy = Math.max(0, cur - amount);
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

  private maybeTriggerDailyDrama() {
    if (this.state.day < 2 || this.state.lastDramaDay === this.state.day) return;
    this.state.lastDramaDay = this.state.day;
    const pool = [
      ...(!this.state.hasPetDog
        ? [
            {
              title: 'Anjing Pug Lucu Nyasar di Halaman!',
              speaker: 'Anjing Pug',
              role: 'Drama Harian Kos',
              text: `"Guk! Guk~!" Seekor anjing Pug gemuk duduk manis di dekat gerbang. Anak-anak kos langsung mengerubungi dan minta kamu mengadopsinya jadi peliharaan kos!`,
              aLabel: 'Adopsi Anjing Pug Sekarang! (Rp 50.000 — Promo)',
              aSub: 'Munculkan 3D Anjing Pug di halaman +0,20★ Rating',
              onA: () => {
                if (this.state.money >= 50_000) {
                  this.state.money -= 50_000;
                  this.state.hasPetDog = true;
                  this.clampRating(0.2);
                  this.logBankTx('Adopsi Anjing Pug (Drama Harian)', -50_000, 'belanja');
                  sfx.playCash();
                  this.world.spawnPlayerFeedback('heart');
                  this.toast('Yeay! Anjing Pug resmi jadi peliharaan kosanmu!');
                } else {
                  this.toast('Saldo belum cukup Rp 50.000 — nanti bisa adopsi lewat Toko Online di HP!', 'warn');
                }
                this.closeModal();
                this.syncAndSave();
              },
              bLabel: 'Kasih makan saja, belum adopsi dulu',
              bSub: 'Gratis · +0,04★ Rating',
              onB: () => {
                this.clampRating(0.04);
                this.closeModal();
                this.syncAndSave();
              },
            },
          ]
        : []),
      {
        title: 'Mati Lampu Sebentar di RT 04!',
        speaker: 'Pak RT Hendra',
        role: 'Drama Harian Kos',
        text: `"Juragan, gardu listrik RT 04 lagi perbaikan 3 jam! Anak kos yang WFH mulai panik. Mau patungan sewa genset mini biar kosanmu tetap terang & WiFi nyala?"`,
        aLabel: 'Sewa Genset Mini! (Rp 120.000)',
        aSub: 'Anak kos kagum · +0,20★ Rating & bonus tip Rp 80.000',
        onA: () => {
          if (this.state.money >= 120_000) {
            this.state.money -= 120_000;
            this.state.money += 80_000;
            this.clampRating(0.2);
            this.logBankTx('Sewa Genset Darurat (net setelah tip)', -40_000, 'lainnya');
            sfx.playCash();
            this.toast('Kosan tetap terang saat RT mati lampu! Rating naik +0,20★!');
          } else {
            this.toast('Uang kurang untuk sewa genset.', 'warn');
          }
          this.closeModal();
          this.syncAndSave();
        },
        bLabel: 'Tunggu PLN nyala saja',
        bSub: 'Gratis · -0,05★ Rating',
        onB: () => {
          this.clampRating(-0.05);
          this.closeModal();
          this.syncAndSave();
        },
      },
      {
        title: 'Konten Kreator Mau Review Kosanmu!',
        speaker: 'Vlogger Raka',
        role: 'Drama Harian Kos',
        text: `"Halo Juragan! Saya kreator review kos-kosan viral nih. Kosanmu kelihatan estetik banget! Boleh izin syuting 10 menit sambil ngopi bareng?"`,
        aLabel: 'Boleh banget! Suguhi kopi & gorengan (Rp 30.000)',
        aSub: 'Video viral! +0,25★ Rating & bonus endorse +Rp 300.000',
        onA: () => {
          if (this.state.money >= 30_000) {
            this.state.money -= 30_000;
            this.state.money += 300_000;
            this.state.totalEarned += 300_000;
            this.clampRating(0.25);
            this.logBankTx('Viral Review Kosan oleh Konten Kreator', 270_000, 'lainnya');
            sfx.playCash();
            this.world.spawnPlayerFeedback('cash');
            this.toast('Video kosanmu FYP! Dapat +Rp 270.000 bersih & +0,25★ Rating!');
          }
          this.closeModal();
          this.syncAndSave();
        },
        bLabel: 'Tolak halus demi privasi anak kos',
        bSub: 'Gratis · +0,08★ Rating (anak kos merasa aman)',
        onB: () => {
          this.clampRating(0.08);
          this.toast('Anak kos mengapresiasi kamu menjaga privasi mereka (+0,08★).');
          this.closeModal();
          this.syncAndSave();
        },
      },
      {
        title: 'Promo Tukang Bangunan Keliling!',
        speaker: 'Mandor Slamet',
        role: 'Drama Harian Kos',
        text: `"Pagi Juragan! Tim saya lagi ada sisa cat & semen bagus habis proyek sebelah. Mau sekalian rapikan talang & tembok kos hari ini dengan harga miring?"`,
        aLabel: 'Gas rapikan! (Rp 150.000)',
        aSub: 'Kosan makin kinclong · +0,22★ Rating instan',
        onA: () => {
          if (this.state.money >= 150_000) {
            this.state.money -= 150_000;
            this.clampRating(0.22);
            this.logBankTx('Perawatan Kilat Mandor Slamet', -150_000, 'belanja');
            sfx.playPlace();
            this.toast('Kosan makin rapi & terawat! +0,22★ Rating!');
          } else {
            this.toast('Saldo belum cukup Rp 150.000.', 'warn');
          }
          this.closeModal();
          this.syncAndSave();
        },
        bLabel: 'Lain kali saja ya Pak',
        bSub: 'Gratis',
        onB: () => this.closeModal(),
      },
      {
        title: 'Kerja Bakti RT Minggu Pagi!',
        speaker: 'Pak RT Hendra',
        role: 'Event Mingguan RT',
        text: `"Selamat pagi Juragan! Hari ini warga RT 04 kerja bakti bersihkan selokan & gang depan. Kalau Juragan ikut turun & traktir gorengan, halaman kos juga ikut kami bereskan sekalian!"`,
        aLabel: 'Ikut Kerja Bakti & Traktir Gorengan (Rp 35.000)',
        aSub: 'Semua sampah halaman bersih +0,20★ Rating',
        onA: () => {
          const sp = ensureStoryProgress(this.state);
          sp.communityEventsDone = (sp.communityEventsDone ?? 0) + 1;
          if (this.state.money >= 35_000) {
            this.state.money -= 35_000;
            this.state.trashSpots.forEach((t) => {
              t.active = false;
            });
            this.clampRating(0.2);
            this.logBankTx('Kerja Bakti RT & Gorengan Warga', -35_000, 'lainnya');
            sfx.playSweep();
            this.world.spawnPlayerFeedback('sparkle');
            this.toast('Kerja bakti sukses! Halaman kinclong & warga makin akrab (+0,20★)!');
          } else {
            this.toast('Saldo belum cukup Rp 35.000 — ikut bantu tenaga saja (+0,08★).');
            this.clampRating(0.08);
          }
          this.closeModal();
          this.syncAndSave();
        },
        bLabel: 'Sumbang air mineral saja',
        bSub: 'Gratis · +0,08★ Rating',
        onB: () => {
          this.clampRating(0.08);
          this.toast('Pak RT berterima kasih atas kiriman air mineral (+0,08★).');
          this.closeModal();
          this.syncAndSave();
        },
      },
      ...(this.state.rooms.some((r) => r.tenant)
        ? [
            {
              title: 'Kunjungan Orang Tua Anak Kos!',
              speaker: 'Ibu Wali Penghuni',
              role: 'Kunjungan Keluarga',
              text: `"Permisi Juragan! Saya orang tua anak kos di sini, sekalian nengokin anak dan lihat kondisi kamarnya. Alhamdulillah kosannya kelihatan rapi dan aman banget ya!"`,
              aLabel: 'Jamu teh hangat & antar keliling kos',
              aSub: 'Gratis · Dapat buah tangan +Rp 75.000 & +0,18★ Rating',
              onA: () => {
                this.state.money += 75_000;
                this.state.totalEarned += 75_000;
                this.clampRating(0.18);
                this.logBankTx('Oleh-oleh Kunjungan Orang Tua Anak Kos', 75_000, 'lainnya');
                sfx.playCash();
                this.world.spawnPlayerFeedback('heart');
                this.toast('Orang tua anak kos puas banget! Dapat buah tangan +Rp 75.000 & +0,18★!');
                this.closeModal();
                this.syncAndSave();
              },
              bLabel: 'Sapa ramah sebentar saja',
              bSub: 'Gratis · +0,08★ Rating',
              onB: () => {
                this.clampRating(0.08);
                this.toast('Orang tua anak kos senang dengan keramahanmu (+0,08★).');
                this.closeModal();
                this.syncAndSave();
              },
            },
            {
              title: 'Anak Kos Minta Kelonggaran Bayar!',
              speaker: 'Perwakilan Anak Kos',
              role: 'Drama Harian Kos',
              text: `"Maaf banget Juragan, kiriman bulan ini dari kampung agak telat 3 hari. Boleh minta kelonggaran sebentar atau saya cicil dulu sebagian hari ini?"`,
              aLabel: 'Kasih kelonggaran, santai aja!',
              aSub: 'Penghuni makin betah · +0,20★ Rating',
              onA: () => {
                this.clampRating(0.2);
                sfx.playBell();
                this.world.spawnPlayerFeedback('heart');
                this.toast('Anak kos terharu dengan kebaikan Juragan! (+0,20★ Rating)');
                this.closeModal();
                this.syncAndSave();
              },
              bLabel: 'Cicil separuh dulu ya (Terima Rp 120.000)',
              bSub: 'Masuk kas +Rp 120.000 · +0,06★ Rating',
              onB: () => {
                this.state.money += 120_000;
                this.state.totalEarned += 120_000;
                this.clampRating(0.06);
                this.logBankTx('Cicilan Sewa Awal Anak Kos', 120_000, 'sewa');
                sfx.playCash();
                this.toast('Cicilan Rp 120.000 diterima dengan baik (+0,06★).');
                this.closeModal();
                this.syncAndSave();
              },
            },
          ]
        : []),
      {
        title: 'Lomba Kos Terbaik & Terbersih se-RW!',
        speaker: 'Panitia RW 05',
        role: 'Kompetisi RW',
        text: `"Juragan! RW 05 lagi ngadain penilaian Kos Terbaik se-lingkungan melawan kos rival. Kalau rating kosmu minimal 3,5★ dan halaman bersih, ada hadiah pembinaan Rp 350.000!"`,
        aLabel: 'Ikut Penilaian Lomba Sekarang!',
        aSub: 'Rating ≥ 3,5★ & bersih → Menang +Rp 350.000 & +0,30★',
        onA: () => {
          const clean = !this.state.trashSpots.some((t) => t.active);
          if (this.state.rating >= 3.5 && clean) {
            this.state.money += 350_000;
            this.state.totalEarned += 350_000;
            this.clampRating(0.3);
            this.logBankTx('Juara 1 Lomba Kos Terbaik se-RW', 350_000, 'lainnya');
            sfx.playCash();
            this.world.spawnPlayerFeedback('sparkle');
            this.toast('JUARA 1! Kosanmu menang Lomba Kos Terbaik se-RW (+Rp 350.000 & +0,30★)!');
          } else {
            this.clampRating(0.06);
            this.toast(
              !clean
                ? 'Halaman masih ada sampah! Dapat apresiasi partisipasi +0,06★ — sapu dulu lain kali ya!'
                : 'Rating belum mencapai 3,5★ — dapat apresiasi partisipasi +0,06★!'
            );
          }
          this.closeModal();
          this.syncAndSave();
        },
        bLabel: 'Ikut periode berikutnya saja',
        bSub: 'Gratis',
        onB: () => this.closeModal(),
      },
    ];
    const pick = pool[this.state.day % pool.length];
    this.openRpgDialogue({
      speakerName: pick.speaker,
      speakerRole: pick.role,
      portrait: {
        gender: 'male',
        outfitStyle: 'batik',
        skinColor: 0xd9a074,
        hairColor: 0x1c1917,
        shirtColor: 0xea580c,
        pantsColor: 0x1e293b,
      },
      text: pick.text,
      choices: [
        { label: pick.aLabel, sublabel: pick.aSub, tone: 'success', onSelect: pick.onA },
        { label: pick.bLabel, sublabel: pick.bSub, tone: 'primary', onSelect: pick.onB },
      ],
    });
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

  private syncAndSave() {
    // Auto-take down "TERIMA KOS" banner whenever every unlocked room is occupied; Juragan puts it back up once a room frees up!
    if (this.state.bannerInstalled && this.state.rooms.length > 0 && !this.state.rooms.some((r) => !r.tenant)) {
      this.state.bannerInstalled = false;
      this.toast('Semua kamar sudah penuh! Spanduk "TERIMA KOS" dilepas dulu — pasang lagi nanti kalau ada kamar kosong.');
    }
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
    this.updateLaundryServeBar();
    const moneyStr = formatRupiah(this.state.money);
    if (moneyStr !== this.hudCache.money) {
      this.hudCache.money = moneyStr;
      this.elMoney.textContent = moneyStr;
    }
    const dayStr = `Hari ${this.state.day}`;
    if (dayStr !== this.hudCache.day) {
      this.hudCache.day = dayStr;
      this.elDay.textContent = dayStr;
    }
    const h = Math.floor(this.state.timeOfDay) % 24;
    const m = Math.floor((this.state.timeOfDay % 1) * 60);
    const clockStr = `${String(h).padStart(2, '0')}.${String(m).padStart(2, '0')}`;
    if (clockStr !== this.hudCache.clock) {
      this.hudCache.clock = clockStr;
      this.elClock.textContent = clockStr;
    }

    let phase = 'Pagi';
    if (h >= 11 && h < 15) phase = 'Siang';
    else if (h >= 15 && h < 18) phase = 'Sore';
    else if (h >= 18 || h < 5) phase = 'Malam';
    if (phase !== this.hudCache.phase) {
      this.hudCache.phase = phase;
      this.elPhase.textContent = phase;
    }
    const lvl = getJuraganLevel(this.state);
    const ratingStr = `Lv.${lvl.level} · ★ ${this.state.rating.toFixed(1)}`;
    if (ratingStr !== this.hudCache.rating) {
      this.hudCache.rating = ratingStr;
      this.elRating.textContent = ratingStr;
    }
    const energyFill = this.elEnergyFill;
    if (energyFill) {
      const en = Math.round(Math.max(0, Math.min(100, this.state.energy ?? 100)));
      if (en !== this.hudCache.energy) {
        this.hudCache.energy = en;
        energyFill.style.width = `${en}%`;
        energyFill.style.background =
          en <= 25 ? '#ef4444' : en <= 55 ? '#f59e0b' : 'linear-gradient(90deg, #f59e0b, #4ade80)';
      }
    }

    // Update HP Juragan badge (unread WhatsApp + claimable Achievements!)
    const unreadWa = (this.state.whatsappMessages || []).filter((m) => !m.read).length;
    const spBadge = ensureStoryProgress(this.state);
    const claimedAchSet = new Set(spBadge.claimedAchievements || []);
    const claimableAch = ACHIEVEMENTS.filter((a) => !claimedAchSet.has(a.id) && a.isUnlocked(this.state)).length;
    const totalPhoneNotif = unreadWa + claimableAch;
    const badgeEl = this.elPhoneUnreadBadge;
    if (badgeEl && totalPhoneNotif !== this.hudCache.notif) {
      this.hudCache.notif = totalPhoneNotif;
      if (totalPhoneNotif > 0) {
        badgeEl.textContent = String(totalPhoneNotif);
        badgeEl.classList.remove('hidden');
      } else {
        badgeEl.classList.add('hidden');
      }
    }

    // Smart objective banner
    const activeTrash = this.state.trashSpots.filter((t) => t.active).length;
    const dueTenant = this.state.rooms.find(
      (r) => r.tenant && (r.tenant.rentStatus === 'due' || r.tenant.rentStatus === 'late')
    );
    const brokenLamp = this.state.rooms.find((r) => r.lampBroken);

    const activeChap = getActiveChapter(this.state);
    const chapReady = activeChap ? activeChap.isComplete(this.state) : false;
    const hudObjEl = this.elHudObjective;
    if (hudObjEl && chapReady !== this.hudCache.chapReady) {
      this.hudCache.chapReady = chapReady;
      hudObjEl.style.cursor = 'pointer';
      hudObjEl.classList.toggle('obj-ready', chapReady);
    }
    const canSleepNow =
      this.state.timeOfDay >= 21 ||
      this.state.timeOfDay < 5 ||
      (this.state.energy ?? 100) <= 0 ||
      Boolean(this.state.testMode);
    const sleepRemind = this.state.timeOfDay >= 21 || this.state.timeOfDay < 5;
    const sleepBtnEl = this.elSleepBtn;
    if (sleepBtnEl) {
      sleepBtnEl.classList.toggle('sleep-locked', !canSleepNow);
      if (sleepRemind !== this.hudCache.sleepRemind) {
        this.hudCache.sleepRemind = sleepRemind;
        sleepBtnEl.classList.toggle('sleep-remind', sleepRemind);
      }
    }

    const readyArcRoom = this.state.rooms.find(
      (r) =>
        r.tenant &&
        r.tenant.storyArcId &&
        !r.tenant.storyArcDone &&
        !r.tenant.storyArcFailed &&
        (r.tenant.storyArcStep ?? 0) < 3 &&
        this.state.day >= (r.tenant.lastArcTriggerDay ?? 0) + 1
    );
    const day1Prefix =
      this.state.day === 1 && !this.state.testMode
        ? activeTrash > 0
          ? 'Panduan 1/3 · '
          : brokenLamp
            ? 'Panduan 2/3 · '
            : 'Panduan 3/3 · '
        : '';

    const heldOjol =
      this.state.ojolOrder?.active && this.state.ojolOrder.pickedUp && !this.state.ojolOrder.placedAtDoor
        ? this.state.ojolOrder
        : null;
    const heldKresek =
      this.state.buDewiOrder && this.state.buDewiOrder.pickedUp && !this.state.buDewiOrder.placedAtDoor
        ? this.state.buDewiOrder
        : null;
    const waPendingOjol =
      this.state.ojolOrder?.active && this.state.ojolOrder.placedAtDoor && !this.state.ojolOrder.notifiedViaWa
        ? this.state.ojolOrder
        : null;
    const waPendingKresek =
      this.state.buDewiOrder && this.state.buDewiOrder.pickedUp && this.state.buDewiOrder.placedAtDoor && !this.state.buDewiOrder.notifiedViaWa
        ? this.state.buDewiOrder
        : null;

    let nextObjText = 'Semua Bab Cerita tamat! Kamu adalah Juragan Sultan Kos Berkah!';
    if (heldOjol) {
      const rId = this.state.rooms[heldOjol.roomIndex]?.id ?? '';
      nextObjText = `📦 Bawa Paket (${heldOjol.itemLabel}) → Antar ke Kamar ${rId} (${heldOjol.tenantName})!`;
    } else if (heldKresek) {
      const rId = this.state.rooms[heldKresek.roomIndex]?.id ?? '';
      nextObjText = `🛍️ Bawa Kresek (${heldKresek.itemLabel}) → Antar ke Kamar ${rId} (${heldKresek.tenantName})!`;
    } else if (waPendingOjol) {
      const rId = this.state.rooms[waPendingOjol.roomIndex]?.id ?? '';
      nextObjText = `📱 Paket ditaruh di depan Kamar ${rId} → Buka HP (WA) kabari ${waPendingOjol.tenantName}!`;
    } else if (waPendingKresek) {
      const rId = this.state.rooms[waPendingKresek.roomIndex]?.id ?? '';
      nextObjText = `📱 Kresek ditaruh di depan Kamar ${rId} → Buka HP (WA) kabari ${waPendingKresek.tenantName}!`;
    } else if (chapReady && activeChap) {
      nextObjText = `Selesai! Ketuk kotak ini untuk KLAIM ${activeChap.title} (+${formatRupiah(activeChap.rewardMoney)})`;
    } else if (this.state.nightGuest.active) {
      nextObjText = 'Ada tamu lewat jam malam di teras! Segera tegur & usir.';
    } else if (this.state.wifiBroken) {
      nextObjText = 'Router WiFi di dinding teras merah! Dekati lalu restart.';
    } else if (dueTenant) {
      nextObjText = `Tagih uang sewa ke ${dueTenant.tenant!.name} di Kamar ${dueTenant.id}!`;
    } else if (this.state.prospectiveTenant && this.state.rooms.some((r) => !r.tenant && roomHasBed(r))) {
      nextObjText = `${day1Prefix}Temui calon anak kos (${this.state.prospectiveTenant.name}) di gerbang depan.`;
    } else if (
      !this.state.rooms.some((r) => !r.tenant && roomHasBed(r)) &&
      this.state.rooms.some((r) => !r.tenant && !roomHasBed(r)) &&
      (this.state.prospectiveTenant || (activeChap && activeChap.id <= 2))
    ) {
      const needBedRoom = this.state.rooms.find((r) => !r.tenant && !roomHasBed(r));
      nextObjText = `🛏️ Buka HP → Toko Online → Furnitur, pilih Kamar ${needBedRoom?.id ?? 101} & beli Kasur dulu biar calon penyewa bisa masuk!`;
    } else if (activeTrash > 0) {
      const yardCount = this.state.trashSpots.filter((t) => t.active && t.roomIndex === null).length;
      const roomNums = this.state.trashSpots
        .filter((t) => t.active && t.roomIndex !== null)
        .map((t) => this.state.rooms[t.roomIndex!]?.id)
        .filter(Boolean);
      const locParts: string[] = [];
      if (yardCount > 0) locParts.push(`${yardCount} di halaman/teras`);
      if (roomNums.length > 0) locParts.push(`depan Kamar ${roomNums.join(', ')}`);
      nextObjText = `${day1Prefix}Bersihkan ${activeTrash} tumpukan sampah (${locParts.join(' & ')}).`;
    } else if (brokenLamp) {
      nextObjText = `${day1Prefix}Perbaiki lampu rusak di Kamar ${brokenLamp.id} (masuk kamar lalu ketuk saklar lampu).`;
    } else if (
      activeChap?.id === 1 &&
      this.state.rooms.some((r) => r.tenant !== null) &&
      !activeChap.missions.find((m) => m.id === 'l1_upgrade')?.isDone(this.state)
    ) {
      nextObjText =
        'Panduan Toko Online: ketuk tombol HP → Toko Online, pilih kamar (mis. K.102), lalu beli & pasang Kasur/furnitur!';
    } else if (
      activeChap?.id === 2 &&
      (ensureStoryProgress(this.state).waOpenedCount ?? 0) < 1
    ) {
      nextObjText =
        'Panduan Chat WA: ketuk tombol HP → WhatsApp untuk cek pesan, keluhan, & info paket anak kos!';
    } else if (
      activeChap?.id === 2 &&
      (ensureStoryProgress(this.state).dailyActivityCount ?? 0) < 1
    ) {
      nextObjText =
        'Panduan Aktivitas Harian: sapu halaman dekat pilar teras kiri atau traktir kopi saat ngobrol anak kos (+Rating & Kepuasan)!';
    } else if (this.state.timeOfDay >= 21.5) {
      nextObjText = 'Sudah malam — ketuk tombol Tidur di kanan bawah untuk istirahat, ganti hari, & pulihkan Energi 100%!';
    } else if (activeChap) {
      nextObjText = `${activeChap.title}: ${activeChap.objectiveLabel} (ketuk kotak ini)`;
    } else if (readyArcRoom?.tenant) {
      nextObjText = `★! ${readyArcRoom.tenant.name} (Kamar ${readyArcRoom.id}) mau bicara soal ceritanya — dekati & ajak ngobrol!`;
    }
    if (nextObjText !== this.hudCache.obj) {
      this.hudCache.obj = nextObjText;
      this.elObj.textContent = nextObjText;
    }

    // Compact live alert pills below objective (zero DOM work unless state changes)
    const alertsEl = this.elHudAlerts;
    if (alertsEl) {
      const alerts = computeHudAlerts(this.state);
      if (alerts.key !== this.hudCache.alertsKey) {
        this.hudCache.alertsKey = alerts.key;
        const pills: string[] = [];
        if (alerts.hasRival) {
          pills.push(`<button type="button" class="hud-alert-pill rival" data-alert-act="rival">😠 Rival di Gerbang</button>`);
        }
        if (alerts.hasProspective) {
          pills.push(`<button type="button" class="hud-alert-pill gate" data-alert-act="gate">🚪 Calon di Gerbang</button>`);
        }
        if (alerts.hasOjol) {
          pills.push(`<button type="button" class="hud-alert-pill ojol" data-alert-act="ojol">📦 Paket Ojol</button>`);
        }
        if (alerts.buDewiStatus === 'buy') {
          pills.push(`<button type="button" class="hud-alert-pill ojol" data-alert-act="budewi">🍢 Beli Titipan (&lt;21:30)</button>`);
        } else if (alerts.buDewiStatus === 'deliver') {
          pills.push(`<button type="button" class="hud-alert-pill ojol" data-alert-act="budewi">🍢 Antar Titipan (&lt;21:30)</button>`);
        } else if (alerts.buDewiStatus === 'wa') {
          pills.push(`<button type="button" class="hud-alert-pill ojol" data-alert-act="wa">🍢 Kabari Titipan WA</button>`);
        }
        if (alerts.complaintCount > 0) {
          pills.push(`<button type="button" class="hud-alert-pill complaint" data-alert-act="wa">🔧 ${alerts.complaintCount} Keluhan</button>`);
        }
        if (alerts.brokenLampCount > 0) {
          pills.push(`<button type="button" class="hud-alert-pill complaint" data-alert-act="lamp">💡 ${alerts.brokenLampCount} Lampu Rusak</button>`);
        }
        if (alerts.dueCount > 0) {
          pills.push(`<button type="button" class="hud-alert-pill due" data-alert-act="billing">💸 ${alerts.dueCount} Tagihan</button>`);
        }
        alertsEl.innerHTML = pills.join('');
        alertsEl.querySelectorAll<HTMLButtonElement>('[data-alert-act]').forEach((btn) => {
          btn.addEventListener('click', () => {
            sfx.playClick();
            const act = btn.dataset.alertAct;
            if (act === 'wa') this.openPhone('wa');
            else if (act === 'lamp') {
              const brokenIds = this.state.rooms.filter((r) => r.lampBroken).map((r) => `Kamar ${r.id}`);
              this.toast(
                brokenIds.length > 0
                  ? `Lampu rusak di ${brokenIds.join(', ')} — masuk kamar & ketuk saklar lampu di dinding untuk perbaiki!`
                  : 'Semua lampu kamar sudah menyala normal.'
              );
            }
            else if (act === 'billing') this.openPhone('billing');
            else if (act === 'gate') this.toast('Calon anak kos sedang menunggu di depan gerbang kos!');
            else if (act === 'rival') this.toast('Juragan Somad (Rival Kos Melati) menunggu di depan gerbang — dekati untuk bicara!');
            else if (act === 'ojol') this.toast('Kurir Ojol sedang menunggu di depan gerbang — ambil paketnya!');
            else if (act === 'budewi') {
              const bd = this.state.buDewiOrder;
              if (bd) {
                const rmId = this.state.rooms[bd.roomIndex]?.id ?? bd.roomIndex + 101;
                this.toast(
                  !bd.pickedUp
                    ? `Pengingat: ${bd.tenantName} (Kamar ${rmId}) titip ${bd.itemLabel} di Warung Bu Dewi seberang — beli & antar sebelum jam tidur (21:30)!`
                    : `Pengingat: Antar bungkusan ${bd.itemLabel} ke ${bd.tenantName} (Kamar ${rmId}) sebelum jam tidur (21:30)!`
                );
              }
            }
          });
        });
      }
    }
  }

  private startIntroCutscene() {
    // Juragan starts outside on the front sidewalk and walks into the kos yard while Pak RT approaches!
    this.pakRtIntroLocked = true;
    document.body.classList.add('cutscene-locked');
    this.controls.enabled = false;
    this.controls.playerPos.set(0.0, 0.02, 7.05);
    this.controls.charFacingYaw = Math.PI;
    this.world.setPlayerWalking(true);
    this.introWalkActive = true;
    this.toast('Melangkah masuk ke kosan warisan orang tua...');
    this.world.startPakRtIntro(() => {
      this.introWalkActive = false;
      this.world.setPlayerWalking(false);
      this.showStoryPrologue();
    });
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
      text: `"Wah, akhirnya datang juga! Selamat datang di RT 04, ${this.state.player.name}! Saya Pak RT Hendra. Almarhum orang tuamu dulu titip pesan agar kosan 3 kamar ini diteruskan dan dibesarkan. Sebelum mulai menerima anak kos, kamu mau kasih nama apa buat kosan ini?"`,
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
            this.controls.enabled = false;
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
        ? p.useIbuKosModel !== false
          ? './portraits/ibu_kos.jpg'
          : './portraits/ibu_kos.png'
        : './portraits/bapak_kos.png';
    this.openRpgDialogue({
      speakerName: p.name,
      speakerRole: `Juragan ${this.state.kosName || 'Kos Berkah'}`,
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
      text: `"Resmi juga jadi Juragan ${this.state.kosName || 'Kos Berkah'}! Memang sekarang baru 3 kamar sederhana dan lampu Kamar 103 masih putus. Yuk kita sapu halaman dan perbaiki lampu kamar dulu, baru sebentar lagi kita sambut calon anak kos pertama!"`,
      choices: [
        {
          label: 'Ayo Mulai Kelola Kosan!',
          sublabel: 'Mulai Bab 1: Warisan Kos Sederhana',
          tone: 'success',
          onSelect: () => {
            sfx.playBell();
            this.pakRtIntroLocked = false;
            document.body.classList.remove('cutscene-locked');
            this.closeModal();
            this.controls.enabled = true;
            this.world.playPlayerGesture('celebrate', 1.0);
            this.toast(`Bab 1 dimulai! Sapu halaman & ganti bohlam Kamar 103 dulu ya!`);
            this.startHudOnboardingTour();
          },
        },
      ],
    });
  }

  private startHudOnboardingTour(force = false) {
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
    this.controls.enabled = false;

    const finish = () => {
      clearHighlight();
      backdrop.remove();
      this.controls.enabled = true;
      try {
        localStorage.setItem('juragan_kos_hud_tour_v2', '1');
      } catch {
        // ignore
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
    this.modalOpen = true;
    this.controls.enabled = false;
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
    this.controls.enabled = true;
    sfx.setGamePaused(false);
    sfx.setDucking(false);
  }

  private returnToMainMenu() {
    this.started = false;
    this.titleScreenFrozen = false;
    this.titleBootFramesLeft = 1;
    this.modalOpen = false;
    this.controls.enabled = false;
    sfx.setGamePaused(false);
    sfx.setDucking(true);
    this.hasExistingSave = true;
    document.body.classList.add('on-title-screen');
    document.getElementById('title-difficulty')?.classList.add('hidden');
    document.getElementById('btn-reset-save')?.classList.remove('hidden');
    document.getElementById('btn-load-slot-title')?.classList.remove('hidden');
    const playBtn = document.getElementById('btn-play');
    if (playBtn) playBtn.textContent = '▶ Lanjutkan Main';
    const savePill = document.getElementById('title-save-pill');
    if (savePill) {
      savePill.textContent = `Save: Hari ${this.state.day} · Lv.${getCurrentPlayerLevel(this.state)} · ★${this.state.rating.toFixed(1)} · ${formatRupiah(this.state.money)}`;
      savePill.classList.remove('hidden');
    }
    this.elStartOverlay.classList.remove('hidden');
  }

  private expandedStoryLevels = new Set<number>();
  private storyFilterTab: 'active' | 'done' | 'all' = 'active';

  private openRivalSomadVisitDialogue() {
    const sp = ensureStoryProgress(this.state);
    const stage = sp.rivalSomadStage ?? 0;
    const kosName = this.state.kosName || 'Kos Berkah';
    const portrait = {
      gender: 'male' as const,
      outfitStyle: 'batik' as const,
      accessory: 'glasses' as const,
      skinColor: 0xd69e72,
      hairColor: 0x1c1917,
      shirtColor: 0x7f1d1d,
      pantsColor: 0x0f172a,
      customGlbUrl: './models/smooth/karyawan.glb',
    };
    const finishStage = (nextStage: number, ratingDelta: number, satDelta: number, toastMsg: string) => {
      sp.rivalSomadStage = nextStage;
      if (nextStage >= 3) sp.kosMelatiDefeated = true;
      if (ratingDelta !== 0) this.clampRating(ratingDelta);
      if (satDelta !== 0) {
        this.state.rooms.forEach((r) => {
          if (r.tenant) this.adjustTenantSatisfaction(r.tenant, satDelta);
        });
      }
      sfx.playBell();
      this.world.spawnPlayerFeedback('sparkle');
      this.closeModal();
      this.toast(toastMsg);
      this.syncAndSave();
    };

    if (stage === 0) {
      this.openRpgDialogue({
        speakerName: 'Juragan Somad',
        speakerRole: 'Pemilik Kos Melati (Rival)',
        portrait,
        text: `"Hehehe... jadi ini ${kosName} yang katanya mulai ramai? Jujur aja ya, bangunan warisan begini susah bersaing sama Kos Melati saya. Gimana kalau tanah ini saya beli murah aja sebelum kamu capek ngurus?"`,
        choices: [
          {
            label: 'Tolak tegas! Kosan ini bakal lebih besar dari Kos Melati!',
            sublabel: 'Tunjukkan tekadmu menghadapi rival',
            tone: 'primary',
            onSelect: () =>
              finishStage(1, 0, 0, 'Juragan Somad pergi sambil mendengus! Persaingan resmi dimulai.'),
          },
          {
            label: 'Senyumin aja: "Doain aja ya Pak, rezeki nggak ketukar."',
            sublabel: 'Tanggapi dengan santai & ramah (+4% kepuasan penghuni)',
            tone: 'success',
            onSelect: () =>
              finishStage(1, 0, 4, 'Sikap tenangnya bikin anak kos makin hormat! (+4% kepuasan penghuni)'),
          },
        ],
      });
      return;
    }

    if (stage === 1) {
      this.openRpgDialogue({
        speakerName: 'Juragan Somad',
        speakerRole: 'Pemilik Kos Melati (Rival)',
        portrait,
        text: `"Wah, berani juga kamu buka Blok B & usaha sampingan ya! Awas aja, minggu ini Kos Melati bakal pasang spanduk diskon besar-besaran biar calon anak kos pindah ke tempat saya semua!"`,
        choices: [
          {
            label: 'Fokus jaga kualitas & kenyamanan kamar kami!',
            sublabel: 'Tidak ikut perang harga',
            tone: 'primary',
            onSelect: () =>
              finishStage(2, 0, 2, 'Kualitas bicara! Kamu tetap fokus menjaga kenyamanan kos.'),
          },
          {
            label: 'Traktir ngopi bareng anak kos biar makin kompak!',
            sublabel: 'Pererat suasana kekeluargaan (+8% kepuasan semua penghuni)',
            tone: 'success',
            onSelect: () =>
              finishStage(2, 0, 8, 'Anak kos makin betah & solid mendukung kosmu! (+8% kepuasan)'),
          },
        ],
      });
      return;
    }

    this.openRpgDialogue({
      speakerName: 'Juragan Somad',
      speakerRole: 'Pemilik Kos Melati (Mantan Rival)',
      portrait,
      text: `"Jujur... saya datang bukan buat ngejek lagi. Rating ${kosName} sekarang nyalip Kos Melati, anak-anak kos di sini juga kelihatan betah banget. Maaf ya dulu sempat ngeremehin. Boleh kapan-kapan saya belajar cara ngelola kos dari kamu?"`,
      choices: [
        {
          label: 'Tentu Pak Somad! Mari sama-sama majuin lingkungan sini!',
          sublabel: 'Rivalitas berakhir damai · +6% kepuasan penghuni',
          tone: 'success',
          onSelect: () =>
            finishStage(3, 0, 6, 'Juragan Somad resmi mengakui kehebatanmu! Rivalitas berakhir penuh hormat.'),
        },
      ],
    });
  }

  private openBuDewiStoryEpisode(ep: number) {
    const sp = ensureStoryProgress(this.state);
    const portrait = {
      gender: 'female' as const,
      outfitStyle: 'batik' as const,
      accessory: 'none' as const,
      skinColor: 0xe6b89c,
      hairColor: 0x1c1917,
      shirtColor: 0xd97706,
      pantsColor: 0x1e293b,
      customGlbUrl: './models/smooth/bu-dewi.glb',
    };
    const stories = [
      {
        title: 'Episode 1/3 — Awal Tenda Pecel',
        text: `"Makasih ya Juragan sering mampir & bantu beliin titipan anak kos. Dulu warung ini saya buka nekat modal kompor pinjaman biar anak saya, Dimas, bisa lanjut kuliah teknik di Jogja. Sejak kosan Juragan ramai, alhamdulillah tiap malam dagangan hampir selalu habis."`,
        reply: 'Semangat terus Bu Dewi! Anak kos sini juga doyan banget sambalnya.',
        toast: 'Cerita Bu Dewi Ep. 1 selesai! Keakraban lingkungan meningkat (+0,05★ Rating).',
        rating: 0.05,
        sat: 0,
      },
      {
        title: 'Episode 2/3 — Rahasia Sambal Terasi',
        text: `"Ssst, Juragan tahu nggak kenapa anak kos pada ketagihan pecel lele sini? Terasinya saya sangrai pelan pakai daun jeruk purut resep almarhumah ibu saya! Malam ini saya kasih bonus sambal ekstra buat semua penghuni kos Juragan deh!"`,
        reply: 'Wah pasti anak-anak kos pada senang banget nih, Bu!',
        toast: 'Bonus sambal spesial Bu Dewi bikin semua anak kos senang (+6% kepuasan & +0,06★ Rating)!',
        rating: 0.06,
        sat: 6,
      },
      {
        title: 'Episode 3/3 — Kabar Wisuda Dimas',
        text: `"Juragan!! Alhamdulillah... tadi sore Dimas nelepon, dia resmi lulus cum laude! Semua berkat doa dan pelanggan setia dari kosan Juragan juga. Doain ya, sebentar lagi tenda ini bisa jadi rumah makan kecil bareng anak saya!"`,
        reply: 'Alhamdulillah, selamat ya Bu Dewi! Ikut bangga banget!',
        toast: 'Kisah Bu Dewi tuntas (3/3)! Reputasi kos sebagai tetangga baik melonjak (+0,12★ Rating)!',
        rating: 0.12,
        sat: 5,
      },
    ];
    const s = stories[Math.min(stories.length - 1, ep)];
    this.openRpgDialogue({
      speakerName: 'Bu Dewi',
      speakerRole: `Pemilik Warung Pecel · ${s.title}`,
      portrait,
      text: s.text,
      choices: [
        {
          label: s.reply,
          tone: 'success',
          onSelect: () => {
            sp.buDewiEpisode = Math.max(sp.buDewiEpisode ?? 0, ep + 1);
            this.clampRating(s.rating);
            if (s.sat > 0) {
              this.state.rooms.forEach((r) => {
                if (r.tenant) this.adjustTenantSatisfaction(r.tenant, s.sat);
              });
            }
            sfx.playBell();
            this.world.spawnPlayerFeedback('heart');
            this.closeModal();
            this.toast(s.toast);
            this.syncAndSave();
          },
        },
      ],
    });
  }

  private openKangUjangStoryEpisode(ep: number) {
    const sp = ensureStoryProgress(this.state);
    const portrait = {
      gender: 'male' as const,
      outfitStyle: 'polo' as const,
      accessory: 'cap' as const,
      skinColor: 0xd69e72,
      hairColor: 0x1c1917,
      shirtColor: 0x15803d,
      pantsColor: 0x1e293b,
    };
    const stories = [
      {
        title: 'Episode 1/3 — Kenangan Kos Warisan',
        text: `"Dulu waktu kosan ini baru 3 kamar dan temboknya masih kusam, almarhum pemilik lama sering bilang ke saya: 'Jang, kosan kecil nggak apa-apa, yang penting penghuninya merasa punya rumah.' Lihat sekarang di tangan Juragan, rasanya beliau pasti senyum bangga."`,
        reply: 'Makasih udah cerita, Kang. Kita jaga amanah itu bareng-bareng ya.',
        toast: 'Cerita Kang Ujang Ep. 1 selesai! (+0,05★ Rating)',
        rating: 0.05,
        sat: 0,
      },
      {
        title: 'Episode 2/3 — Kejadian Paling Heboh',
        text: `"Hehe kalau diinget-inget lucu, Juragan. Dulu pernah ada anak kos panik jam 2 pagi gara-gara lupa naruh kunci kamar — kita bongkar taman sampai gerbang, eh ternyata kuncinya nyangkut di saku celana yang lagi dipakai sendiri!"`,
        reply: 'Hahaha ada-ada aja! Untung ada Kang Ujang yang sabar jaga malam.',
        toast: 'Obrolan akrab bareng Kang Ujang Ep. 2 selesai! (+4% kepuasan penghuni)',
        rating: 0.04,
        sat: 4,
      },
      {
        title: 'Episode 3/3 — Janji Penjaga Kos',
        text: `"Juragan, mau nanti kosan ini sampai 2 lantai, Blok B, atau buka cabang di mana pun, selama saya masih kuat pegang sapu dan senter ronda, saya siap jagain kosan ini sepenuh hati. Terima kasih sudah selalu menghargai kerja saya!"`,
        reply: 'Kang Ujang udah kayak keluarga sendiri di kos ini!',
        toast: 'Kisah Kang Ujang tuntas (3/3)! Semangat seluruh kos melonjak (+0,10★ Rating & +6% kepuasan)!',
        rating: 0.1,
        sat: 6,
      },
    ];
    const s = stories[Math.min(stories.length - 1, ep)];
    this.openRpgDialogue({
      speakerName: 'Kang Ujang',
      speakerRole: `Staf Penjaga Kos · ${s.title}`,
      portrait,
      text: s.text,
      choices: [
        {
          label: s.reply,
          tone: 'success',
          onSelect: () => {
            sp.kangUjangEpisode = Math.max(sp.kangUjangEpisode ?? 0, ep + 1);
            this.clampRating(s.rating);
            if (s.sat > 0) {
              this.state.rooms.forEach((r) => {
                if (r.tenant) this.adjustTenantSatisfaction(r.tenant, s.sat);
              });
            }
            sfx.playBell();
            this.world.spawnPlayerFeedback('heart');
            this.closeModal();
            this.toast(s.toast);
            this.syncAndSave();
          },
        },
      ],
    });
  }

  private openChapterCelebrationDialogue(chapterId: number) {
    const sp = ensureStoryProgress(this.state);
    if (!sp.celebratedChapters) sp.celebratedChapters = [];
    if (!sp.celebratedChapters.includes(chapterId)) sp.celebratedChapters.push(chapterId);
    this.save();
    const kosName = this.state.kosName || 'Kos Berkah';
    const pakRtPortrait = {
      gender: 'male' as const,
      outfitStyle: 'batik' as const,
      accessory: 'glasses' as const,
      skinColor: 0xd69e72,
      hairColor: 0x334155,
      shirtColor: 0x475569,
      pantsColor: 0x1e293b,
      isPakRt: true,
    };
    const map: Record<number, { role: string; text: string }> = {
      3: {
        role: 'Ketua RT · Perayaan Lantai 1 Penuh',
        text: `"Selamat ya Juragan! Dari kos warisan yang dulu kumuh, sekarang seluruh kamar Lantai 1 ${kosName} sudah penuh & lingkungan gang ikut kelihatan bersih! Warga sini bangga banget!"`,
      },
      5: {
        role: 'Ketua RT · Peresmian Lantai 2',
        text: `"Luar biasa, Lantai 2 ${kosName} resmi berdiri megah! Dulu cuma mimpi, sekarang jadi kosan bertingkat kebanggaan warga RT sini. Tetap jaga keakraban sama anak kos ya!"`,
      },
      6: {
        role: 'Ketua RT · Ekspansi Blok B & Usaha',
        text: `"Hebat banget! Lahan kosong sebelah akhirnya hidup jadi Blok B dan usaha sampingan yang rame! Bukan cuma cuan, tapi juga bantu kebutuhan warga & anak kos sekitar."`,
      },
      8: {
        role: 'Ketua RT · Gelar Juragan Legendaris',
        text: `"Resmi! Nama ${kosName} sekarang disebut-sebut se-kecamatan sebagai contoh kosan paling nyaman & aman. Perjalananmu dari 3 kamar kumuh sampai titik ini benar-benar menginspirasi!"`,
      },
      13: {
        role: 'Ketua RT · Juara Lomba Kos se-Kecamatan',
        text: `"SELAMAT JUARA 1!! Juri kecamatan sepakat ${kosName} menang telak di kategori kebersihan, estetika, dan keharmonisan penghuni! Siap menuju puncak Taipan Properti!"`,
      },
    };
    const info = map[chapterId];
    if (!info) {
      this.openStoryChaptersModal();
      return;
    }
    this.openRpgDialogue({
      speakerName: 'Pak RT',
      speakerRole: info.role,
      portrait: pakRtPortrait,
      text: info.text,
      choices: [
        {
          label: 'Terima kasih Pak RT! Ayo terus kembangkan kosan!',
          tone: 'success',
          onSelect: () => {
            this.closeModal();
            this.openStoryChaptersModal();
          },
        },
      ],
    });
  }

  private openEpilogueEndingModal() {
    const sp = ensureStoryProgress(this.state);
    sp.epilogueSeen = true;
    sp.endingSeen = true;
    this.save();
    const kosName = escapeHtml(this.state.kosName || 'Kos Berkah');
    const tenants = this.state.rooms.filter((r) => r.tenant).map((r) => r.tenant!);
    const avgSat = tenants.length
      ? Math.round(tenants.reduce((acc, t) => acc + (t.satisfaction ?? 80), 0) / tenants.length)
      : 90;
    const isSultan = this.state.kosTheme === 'sultan' || Boolean(this.state.upgrades.kolam_mewah);
    const isFamily = avgSat >= 88 && (sp.completedSideStories.length >= 2 || (sp.buDewiEpisode ?? 0) >= 2);
    const endingTitle = isFamily
      ? '🏆 Kos Kekeluargaan Penuh Cerita'
      : isSultan
        ? '👑 Juragan Kos Sultan Estetik'
        : '🏢 Kerajaan Bisnis Properti Mandiri';
    const endingDesc = isFamily
      ? `${kosName} bukan sekadar tempat tidur, melainkan rumah kedua yang penuh kehangatan, cerita, dan kenangan bagi setiap penghuninya.`
      : isSultan
        ? `${kosName} menjelma jadi hunian mewah ikonik lengkap dengan kolam koi & fasilitas premium yang selalu punya daftar tunggu panjang.`
        : `${kosName} tumbuh menjadi ekosistem bisnis kos & usaha sampingan mandiri yang disegani seluruh kota.`;

    const tenantLines = tenants.slice(0, 6).map(
      (t) => `<li><b>${t.name}</b> (${t.archetypeLabel}) — betah di ${kosName} dengan kepuasan <b>${Math.round(t.satisfaction ?? 80)}%</b>.</li>`
    );
    const npcLines = [
      (sp.buDewiEpisode ?? 0) >= 3
        ? '<li><b>Bu Dewi (Warung Pecel)</b> — anaknya Dimas lulus cum laude & warung malamnya makin ramai berkat anak kosmu.</li>'
        : '<li><b>Bu Dewi (Warung Pecel)</b> — tetap setia menemani malam anak kos dengan pecel lele & sambal hangat.</li>',
      this.state.staffHired
        ? '<li><b>Kang Ujang (Staf Kos)</b> — tetap jadi penjaga paling setia yang membuat gerbang & halaman selalu aman.</li>'
        : '',
      (sp.rivalSomadStage ?? 0) >= 3 || sp.kosMelatiDefeated
        ? '<li><b>Juragan Somad (Kos Melati)</b> — rivalitas berakhir damai; kini ia justru sering bertukar ilmu pengelolaan kos denganmu.</li>'
        : '',
    ]
      .filter(Boolean)
      .join('');

    this.openModal(
      '✨ EPILOG: Perjalanan Juragan Kos',
      `
        <div style="text-align:center;background:linear-gradient(135deg,#fef3c7,#fde68a);border:2px solid #f59e0b;border-radius:14px;padding:12px;margin-bottom:10px;">
          <div style="font-size:11px;font-weight:800;color:#92400e;letter-spacing:0.6px;text-transform:uppercase;">ENDING UTAMA TERCAPAI · HARI KE-${this.state.day}</div>
          <div style="font-size:17px;font-weight:900;color:#78350f;margin:4px 0;">${endingTitle}</div>
          <div style="font-size:12.5px;color:#451a03;line-height:1.45;">${endingDesc}</div>
        </div>
        <div style="font-size:12px;font-weight:800;color:#0f172a;margin-bottom:5px;">📖 Kabar Anak Kos & Sahabat Sekitar:</div>
        <ul style="margin:0 0 12px 16px;padding:0;font-size:12px;color:#334155;line-height:1.5;">
          ${tenantLines.join('')}
          ${npcLines}
        </ul>
        <button id="btn-epilogue-continue" class="btn-success" style="width:100%;font-weight:800;">
          🚀 Lanjut Main Santai (Master Level 16–100)
        </button>
      `
    );
    document.getElementById('btn-epilogue-continue')?.addEventListener('click', () => {
      sfx.playClick();
      this.closeModal();
    });
  }

  private openStoryChaptersModal(filter?: 'active' | 'done' | 'all') {
    if (filter) this.storyFilterTab = filter;
    const tab = this.storyFilterTab;
    const sp = ensureStoryProgress(this.state);
    const active = getActiveChapter(this.state);
    const activeId = active?.id ?? MAX_STORY_LEVEL;
    this.expandedStoryLevels.add(activeId);

    const doneCountTotal = sp.claimedChapters.length;
    const maxVisibleId = Math.min(MAX_STORY_LEVEL, Math.max(8, activeId + 6));
    const visibleChapters =
      tab === 'active'
        ? STORY_CHAPTERS.filter((ch) => ch.id >= activeId && ch.id <= maxVisibleId)
        : tab === 'done'
        ? STORY_CHAPTERS.filter((ch) => sp.claimedChapters.includes(ch.id)).reverse()
        : STORY_CHAPTERS.filter((ch) => ch.id <= maxVisibleId);

    const rows =
      visibleChapters.length === 0
        ? `<div class="dialog-bubble" style="text-align:center; color:#78716c;">Belum ada level yang selesai diklaim. Selesaikan Level ${activeId} dulu yuk!</div>`
        : visibleChapters
            .map((ch) => {
              const claimed = sp.claimedChapters.includes(ch.id);
              const done = !claimed && ch.isComplete(this.state);
              const isCurrent = active?.id === ch.id;
              const doneCount = claimed ? ch.missions.length : ch.missions.filter((m) => m.isDone(this.state)).length;
              const isOpen = this.expandedStoryLevels.has(ch.id) || done;

              let actionHtml = '';
              if (claimed) {
                actionHtml = `<button class="btn-secondary" disabled>Tuntas</button>`;
              } else if (done) {
                actionHtml = `<button class="btn-success" data-claim-chapter="${ch.id}">Klaim +${formatRupiah(ch.rewardMoney)}</button>`;
              } else {
                actionHtml = `<span class="pill-tag" style="${isCurrent ? 'background:#dbeafe;color:#1d4ed8;' : ''}">${doneCount}/${ch.missions.length} Misi</span>`;
              }

              const missionsHtml = ch.missions
                .map((m) => {
                  const mDone = claimed || m.isDone(this.state);
                  const prog = claimed ? 'Selesai' : m.progressText(this.state);
                  return `
                    <div class="level-mission-item ${mDone ? 'done' : ''}">
                      <span class="mission-check">${mDone ? '✓' : '○'}</span>
                      <span class="mission-label">${m.label}</span>
                      <span class="mission-prog">${mDone ? '✓ ' + prog : prog}</span>
                    </div>
                  `;
                })
                .join('');

              const stateClass = done ? 'ready' : claimed ? 'claimed' : isCurrent ? 'active' : '';
              return `
                <div class="level-card ${stateClass} ${isOpen ? 'open' : ''}" data-level-card="${ch.id}">
                  <div class="level-head" data-toggle-level="${ch.id}">
                    <div class="level-head-left">
                      <div class="level-title-row">
                        <span>${ch.title}</span>
                        ${claimed ? '<span class="pill-tag ok">Selesai</span>' : done ? '<span class="pill-tag ok">Siap Klaim!</span>' : isCurrent ? '<span class="pill-tag" style="background:#dbeafe;color:#1d4ed8;">Aktif</span>' : '<span class="pill-tag">Terkunci</span>'}
                      </div>
                      <div class="level-desc">${ch.narrative}</div>
                      <div class="level-reward-line">Hadiah: +${formatRupiah(ch.rewardMoney)} &amp; +${ch.rewardRating.toFixed(2)} Rating</div>
                    </div>
                    <div class="level-head-right">
                      ${actionHtml}
                      <span class="level-chevron">▼</span>
                    </div>
                  </div>
                  <div class="level-missions">${missionsHtml}</div>
                </div>
              `;
            })
            .join('');

    this.openModal(
      `Level & Misi Kos (Lv.${activeId} / ${MAX_STORY_LEVEL})`,
      `
        <div class="dialog-bubble" style="background:linear-gradient(135deg,#fffbeb,#fef3c7); border-color:#f59e0b; margin-bottom:10px;">
          <strong>Progres ${this.state.kosName || 'Kos Berkah'} &mdash; Level ${activeId} / ${MAX_STORY_LEVEL}</strong>
          <div style="font-size:12px; color:#78350f; margin-top:3px;">
            Ketuk tiap level untuk buka/tutup daftar sub-misinya. Selesaikan semua centang (✓) untuk naik level &amp; klaim bonus!
          </div>
        </div>
        <div class="shop-tabs" style="margin-bottom:10px;">
          <button class="shop-tab ${tab === 'active' ? 'active' : ''}" data-story-tab="active">Aktif (Lv.${activeId}+)</button>
          <button class="shop-tab ${tab === 'done' ? 'active' : ''}" data-story-tab="done">Selesai (${doneCountTotal})</button>
          <button class="shop-tab ${tab === 'all' ? 'active' : ''}" data-story-tab="all">Semua</button>
        </div>
        ${rows}
        ${tab !== 'done' && maxVisibleId < MAX_STORY_LEVEL ? `<div style="text-align:center; font-size:12px; color:#78716c; padding:6px 0 2px;">Lanjut terus hingga <b>Level ${MAX_STORY_LEVEL}</b> — level berikutnya otomatis terbuka saat naik level!</div>` : ''}
      `
    );

    this.elModalBody.querySelectorAll<HTMLButtonElement>('[data-story-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.playClick();
        const nextTab = btn.dataset.storyTab as 'active' | 'done' | 'all';
        this.openStoryChaptersModal(nextTab);
      });
    });

    if (tab === 'all') {
      requestAnimationFrame(() => {
        const activeCard = this.elModalBody.querySelector<HTMLElement>(`[data-level-card="${activeId}"]`);
        activeCard?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      });
    }

    this.elModalBody.querySelectorAll<HTMLElement>('[data-toggle-level]').forEach((head) => {
      head.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('[data-claim-chapter]')) return;
        const id = Number(head.dataset.toggleLevel);
        const card = this.elModalBody.querySelector<HTMLElement>(`[data-level-card="${id}"]`);
        if (!card) return;
        sfx.playClick();
        if (card.classList.contains('open')) {
          card.classList.remove('open');
          this.expandedStoryLevels.delete(id);
        } else {
          card.classList.add('open');
          this.expandedStoryLevels.add(id);
        }
      });
    });

    this.elModalBody.querySelectorAll<HTMLButtonElement>('[data-claim-chapter]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = Number(btn.dataset.claimChapter);
        const ch = STORY_CHAPTERS.find((c) => c.id === id);
        if (!ch || sp.claimedChapters.includes(id) || !ch.isComplete(this.state)) return;
        sp.claimedChapters.push(id);
        this.state.money += ch.rewardMoney;
        this.state.totalEarned += ch.rewardMoney;
        this.clampRating(ch.rewardRating);
        this.logBankTx(`Hadiah ${ch.title}`, ch.rewardMoney, 'sewa');
        sfx.playCash();
        this.world.playPlayerGesture('celebrate', 1.3);
        this.world.spawnPlayerFeedback('cash');
        this.toast(`Naik ke Level ${Math.min(MAX_STORY_LEVEL, id + 1)}! Bonus +${formatRupiah(ch.rewardMoney)} & +${ch.rewardRating.toFixed(2)} Rating!`);
        this.syncAndSave();
        if (id === 15 && !sp.epilogueSeen) {
          this.openEpilogueEndingModal();
        } else if ([3, 5, 6, 8, 13].includes(id) && !(sp.celebratedChapters || []).includes(id)) {
          this.openChapterCelebrationDialogue(id);
        } else {
          this.openStoryChaptersModal();
        }
      });
    });
  }

  private openTenantSideStory(roomIndex: number, storyId: string) {
    const room = this.state.rooms[roomIndex];
    const t = room?.tenant;
    const def = TENANT_SIDE_STORIES.find((s) => s.id === storyId);
    if (!room || !t || !def) return;
    const sp = ensureStoryProgress(this.state);
    const key = `${def.id}_${t.name}`;
    if (this.dailySideStoryTopics.day !== this.state.day) {
      this.dailySideStoryTopics = { day: this.state.day, ids: new Set<string>() };
    }
    // Mark topic as discussed today & set per-tenant daily cooldown immediately so the same topic never repeats today!
    this.dailySideStoryTopics.ids.add(def.id);
    t.lastSideStoryDay = this.state.day;
    this.save();
    this.openRpgDialogue({
      speakerName: t.name,
      speakerRole: `Side-Story · ${def.title}`,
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
              this.logBankTx(`Side-Story: ${def.title} (${t.name})`, -def.optionA.cost, 'belanja');
            }
            if (def.optionA.rewardMoney) {
              this.state.money += def.optionA.rewardMoney;
              this.state.totalEarned += def.optionA.rewardMoney;
              this.logBankTx(`Hadiah Side-Story: ${def.title} (${t.name})`, def.optionA.rewardMoney, 'sewa');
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
              this.logBankTx(`Hadiah Side-Story: ${def.title} (${t.name})`, def.optionB.rewardMoney, 'lainnya');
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

  private updateRaycast() {
    const isIso = this.controls.cameraMode === 'isometric';

    if (!this.started || this.modalOpen) {
      this.currentTarget = null;
      this.world.setInteractHighlight(null);
      this.elPrompt.classList.add('hidden');
      this.elTouchInteract.classList.add('hidden');
      return;
    }

    let found: InteractableInfo | null = null;
    let hasFoundPos = false;

    if (!isIso) {
      this._rayNdc.set(0, 0);
      this.raycaster.setFromCamera(this._rayNdc, this.camera);
      this.raycaster.far = 7.2;
      this._rayHits.length = 0;
      // Pre-filter to visible interactables within 8.5m so SkinnedMesh raycasting doesn't skin 20+ distant NPCs 10×/sec!
      const nearbyTargets: THREE.Object3D[] = [];
      for (const obj of this.world.interactables) {
        if (!obj.visible) continue;
        obj.getWorldPosition(this._rayWorldPos);
        if (this._rayWorldPos.distanceToSquared(this.controls.playerPos) <= 72.25) {
          nearbyTargets.push(obj);
        }
      }
      const hits =
        nearbyTargets.length > 0
          ? this.raycaster.intersectObjects(nearbyTargets, true, this._rayHits)
          : this._rayHits;
      for (const hit of hits) {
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
        if (info) {
          hit.object.getWorldPosition(this._rayWorldPos);
          const d = this._rayWorldPos.distanceTo(this.controls.playerPos);
          if (d <= 4.5 && !this.isInteractableSkipped(info, this._rayWorldPos, d)) {
            found = info;
            this._highlightPos.copy(this._rayWorldPos);
            hasFoundPos = true;
            break;
          }
        }
      }
    }

    // Proximity interactable check around the Juragan character (works great in Isometric & Third-Person!)
    // Also override low-priority raycast hits (bench vs uninstalled banner, healthy light switch vs room door,
    // or a far object when standing right in front of a room door!)
    const bannerUnlocked = this.state.tenantsServed > 0 || this.state.rooms.some((r) => r.tenant !== null);
    if (found && found.kind === 'garden_bench' && bannerUnlocked && !this.state.bannerInstalled) {
      found = null;
    } else if (found && found.kind === 'lamp') {
      const rIdx = found.roomIndex ?? -1;
      const rm = this.state.rooms[rIdx];
      const hitDist = this._highlightPos.distanceTo(this.controls.playerPos);
      // Healthy light switch yields to room door unless player walks right up to the switch
      if (!rm?.lampBroken && (this.controls.playerPos.z > -5.8 || hitDist > 1.15)) {
        found = null;
      }
    } else if (found && found.kind !== 'door' && this.controls.playerPos.z < -3.65 && this.controls.playerPos.z > -5.45) {
      // Standing right behind a room's front door from inside: let proximity check weigh the door fairly!
      const hitDist = this._highlightPos.distanceTo(this.controls.playerPos);
      if (hitDist > 1.75) {
        found = null;
      }
    }
    if (!found) {
      const maxRange = isIso ? 2.65 : 2.35;
      let bestScore = Infinity;
      const worldPos = this._rayWorldPos;
      for (const obj of this.world.interactables) {
        const objInfo = obj.userData.interactable as InteractableInfo | undefined;
        let visible = true;
        // Room doors may have their mesh hidden by Sims-style wall cutaway while inside the room,
        // so check parent hierarchy visibility (block/floor) instead of the cutaway mesh itself!
        let cur: THREE.Object3D | null = objInfo?.kind === 'door' ? obj.parent : obj;
        while (cur) {
          if (!cur.visible) {
            visible = false;
            break;
          }
          cur = cur.parent;
        }
        if (!visible) continue;

        obj.getWorldPosition(worldPos);
        // Filter by vertical floor height so Lantai 2 never triggers Lantai 1 doors/objects below (and vice versa)!
        const dy = worldPos.y - this.controls.playerPos.y;
        if (dy < -1.15 || dy > 2.85) continue;
        const d = Math.hypot(
          worldPos.x - this.controls.playerPos.x,
          worldPos.z - this.controls.playerPos.z
        );
        if (d < maxRange) {
          const info = obj.userData.interactable as InteractableInfo | undefined;
          if (info && !this.isInteractableSkipped(info, worldPos, d)) {
            let bias = 0;
            if (info.kind === 'banner_kos') {
              bias = -1.35; // Pasang Papan Kos always beats nearby bench/sit!
            } else if (info.kind === 'door') {
              // Door wins cleanly when centered at the doorway or outside; yields when Juragan steps right up to the side switch
              bias = -0.65;
            } else if (info.kind === 'lamp') {
              const rm = info.roomIndex !== undefined ? this.state.rooms[info.roomIndex] : undefined;
              bias = rm?.lampBroken ? -0.95 : -0.35; // Broken lamp wins for repair; healthy switch wins when standing right in front of it
            } else if (info.kind === 'garden_bench') {
              bias = 0.7; // Sitting never steals focus from banner, door, trash, or NPCs
            } else if (info.kind === 'placed_plant') {
              bias = 0.45; // Easy to pick up when standing near plant, never steals from doors/NPCs
            } else if (info.kind === 'street_npc') {
              const dc = this.state.dailyChores;
              const doneToday =
                dc &&
                dc.day === this.state.day &&
                ((dc.helpedStreetNpcIds?.includes(info.id) ?? false) ||
                  (dc.promotedStreetNpcIds?.includes(info.id) ?? false));
              if (doneToday) bias = 0.65; // Fresh street NPC always wins over one already talked to today
            }
            const score = d + bias;
            if (score < bestScore) {
              bestScore = score;
              found = info;
              this._highlightPos.copy(this._rayWorldPos);
              hasFoundPos = true;
            }
          }
        }
      }
    }

    this.currentTarget = found;
    this.world.setInteractHighlight(found && hasFoundPos ? this._highlightPos : null);
    if (found) {
      let promptLabel = found.label;
      if (found.kind === 'street_npc') {
        const dc = this.state.dailyChores;
        const doneToday =
          dc &&
          dc.day === this.state.day &&
          ((dc.helpedStreetNpcIds?.includes(found.id) ?? false) ||
            (dc.promotedStreetNpcIds?.includes(found.id) ?? false));
        if (doneToday) promptLabel = `${found.label} · Sudah hari ini`;
      }
      this.elPromptLabel.textContent = promptLabel;
      this.elPrompt.classList.remove('hidden');
      // Tombol sentuh: buang info hadiah "(+Rp ...)" dulu supaya labelnya tetap utuh,
      // karena dulu dipotong mati di 22 karakter ("Bersihkan Sampah (+Rp").
      const actionOnly = promptLabel.split(' (')[0].trim() || promptLabel;
      this.elTouchInteract.textContent =
        actionOnly.length > 26 ? `${actionOnly.slice(0, 25).trimEnd()}…` : actionOnly;
      this.elTouchInteract.classList.remove('hidden');
    } else {
      this.elPrompt.classList.add('hidden');
      this.elTouchInteract.classList.add('hidden');
    }
  }

  private isInteractableSkipped(info: InteractableInfo, worldPos?: THREE.Vector3, dist?: number): boolean {
    if (info.kind === 'furniture_slot') return true; // Pasang furnitur lewat HP Toko Online saja (berlaku semua blok)
    if (info.kind === 'elevator') {
      if (!this.state.upgrades.lantai_2 || !this.state.upgrades.lahan_baru) return true;
      const onFloor2 = this.controls.playerPos.y > 1.8;
      if (info.id === 'elevator_f1' && onFloor2) return true;
      if (info.id === 'elevator_f2' && !onFloor2) return true;
    }
    const bannerUnlocked = this.state.tenantsServed > 0 || this.state.rooms.some((r) => r.tenant !== null);
    if (info.kind === 'banner_kos' && (!bannerUnlocked || this.state.bannerInstalled || !this.state.rooms.some((r) => !r.tenant))) return true;
    if (info.kind === 'garden_bench') {
      const p = this.controls.playerPos;
      const rightYardMaxX = this.state.upgrades.lahan_baru ? 20.6 : 7.45;
      if (p.z > 5.55 || p.x < -7.55 || p.x > rightYardMaxX) return true;
    }
    if (info.kind === 'adjacent_lot_sale' && Boolean(this.state.upgrades.lahan_baru)) return true;
    if (info.kind === 'placed_plant' && this.carriedPlantKind) return true;
    // When Juragan is inside a room (behind the front wall z < -3.75), never let exterior objects
    // (sapu halaman, bangku, galon, warga luar, dll.) steal focus through the wall instead of the room door!
    if (
      info.kind !== 'door' &&
      this.controls.playerPos.z < -3.75 &&
      worldPos &&
      worldPos.z > -3.25
    ) {
      return true;
    }
    if (info.kind === 'wifi') {
      // Router is mounted on the exterior veranda wall — never trigger from inside a room behind it
      const wallZ = worldPos ? worldPos.z - 0.12 : -3.55;
      if (this.controls.playerPos.z < wallZ) return true;
    }
    if (info.kind === 'lamp') {
      // Saklar lampu ada di dinding DALAM kamar — hanya muncul saat Juragan benar-benar di dalam kamar.
      if (this.controls.playerPos.z > -3.72) return true;
      const rm = info.roomIndex !== undefined ? this.state.rooms[info.roomIndex] : undefined;
      const isBroken = Boolean(rm?.lampBroken);
      if (worldPos) {
        const dx = worldPos.x - this.controls.playerPos.x;
        if (Math.abs(dx) > 1.85) return true;
        const maxLampDist = isBroken ? 2.2 : 1.65;
        if (Math.hypot(dx, worldPos.z - this.controls.playerPos.z) > maxLampDist) return true;
      }
    }
    if (info.kind === 'street_npc') {
      // Jangan ajak ngobrol warga trotoar saat Juragan sedang duduk di bangku, terlalu jauh, atau terhalang pagar depan!
      if (this.controls.isSitting) return true;
      if (dist !== undefined && dist > 2.3) return true;
      if (worldPos && this.controls.playerPos.z < 5.95 && worldPos.z > 6.35) return true;
    }
    if (info.kind === 'ojol_courier' && !this.world.isOjolReadyForPickup()) {
      // Jangan tampilkan "Terima paket" saat ojol masih melaju / turun / buka bagasi
      return true;
    }
    return false;
  }

  private animate = (now = performance.now()) => {
    requestAnimationFrame(this.animate);
    // Battery-saver: pause 3D rendering when tab/app is hidden; cap mobile to smooth ~36 FPS!
    if (document.hidden) {
      this.clock.getDelta();
      return;
    }
    if (this.isMobileDevice) {
      // Pause 3D world completely while full-screen Phone or non-dialogue Modal is open -> 0% 3D GPU heat!
      const isOpaqueUiOpen =
        this.started &&
        (this.phone.visible || (this.modalOpen && !this.dialogue.visible && !this.laundryPanelOpen));
      if (isOpaqueUiOpen) {
        this.clock.getDelta();
        return;
      }
      // Vsync-aligned thermal-friendly frame pacing on 60Hz iOS & Android (avoids 36ms/50ms vsync beat stutter!):
      // - Title screen: ~12 FPS (75ms)
      // - Dialogue open: ~25 FPS (38ms)
      // - Standing idle >1.5s: locked 20 FPS (45ms, never drops to 15 FPS)
      // - Walking / camera drag: locked 30 FPS (30ms = every 2nd 60Hz vsync, silky smooth & cool!)
      const isStandingIdle = now - this.lastPlayerInputAt > 1500;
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
    const isPaused = this.started && !this.elPauseOverlay.classList.contains('hidden');
    if (isPaused || (!this.started && this.titleScreenFrozen)) {
      this.clock.getDelta();
      return;
    }
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    if (this.started && !this.modalOpen) {
      this.laundryPanelOpen = false;
      // Progress in-game clock (~1 hour per 14 real seconds, scaled by timeSpeed 1x/2x/3x)
      const prevHour = Math.floor(this.state.timeOfDay);
      this.state.timeOfDay += (dt / 14) * this.timeSpeed;
      if (this.state.timeOfDay >= 23.5) {
        this.state.timeOfDay = 23.5;
      }
      const curHour = Math.floor(this.state.timeOfDay);
      // Natural hourly stamina drain (-5 energi setiap ganti jam saat tidak sedang duduk beristirahat)
      if (curHour > prevHour && !this.controls.isSitting) {
        this.spendEnergy(5);
        this.updateHUD();
      }
      if (
        this.state.buDewiOrder &&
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
      this.tickLaundry(dt);
      this.tickWarung(dt);
      this.tickProspectiveArrival(dt);
      this.tickSpontaneousComplaint(dt);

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
        this.syncAndSave();
      }

      if (curHour !== prevHour) {
        this.refreshTenantActivities();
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
    this.controls.update(
      dt,
      this.elapsed,
      this.world.fillAllColliders(this.combinedColliders),
      this.state,
      (x, z) => this.world.isVehicleNearRoadCrossing(x, z),
      () => {
        const vehKind = this.world.getNearestRoadVehicleKind(this.controls.playerPos.x, this.controls.playerPos.z) ?? 'car';
        sfx.playHorn(vehKind);
        this.toast(
          vehKind === 'motor'
            ? 'TIIIT-TIIT!! Motor mengerem mendadak & klakson saat kamu nyebrang!'
            : 'TIIIN-TIIIN!! Mobil mengerem mendadak & klakson saat kamu nyebrang!',
          'danger'
        );
      }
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
      if (this.elEnergyFill) this.elEnergyFill.style.width = `${Math.round(this.state.energy)}%`;
    } else if (this.controls.isSitting && (this.state.energy ?? 100) < 100) {
      this.state.energy = Math.min(100, (this.state.energy ?? 100) + dt * 5.5);
      if (this.elEnergyFill) this.elEnergyFill.style.width = `${Math.round(this.state.energy)}%`;
    }
    const elJoyBase = document.getElementById('joystick-base');
    const elJoyKnob = document.getElementById('joystick-knob');
    if (elJoyBase) elJoyBase.classList.toggle('sprinting', isSprintingNow);
    if (elJoyKnob) elJoyKnob.classList.toggle('sprinting', isSprintingNow);
    const onTitleScreen = !this.started && !this.elStartOverlay.classList.contains('hidden');
    const savedTime = this.state.timeOfDay;
    const savedWeather = this.state.weather;
    if (onTitleScreen) {
      // Tampilkan pencahayaan pagi cerah pada layar menu utama tanpa mengubah save pemain
      this.state.timeOfDay = 10.2;
      this.state.weather = 'sunny';
    }
    this.world.setPlayerSitting(this.controls.isSitting);
    this.world.setPlayerSprinting(isSprintingNow);
    this.world.update(
      dt,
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
    if (this.raycastTimer >= (this.isAndroidDevice ? 0.22 : this.isMobileDevice ? 0.16 : 0.1)) {
      this.raycastTimer = 0;
      this.updateRaycast();
    }
    if (onTitleScreen) {
      // Opsi A (Split Kiri Sinematik): sudut statis agar kosan & gerbang tampil penuh di kanan lalu dibekukan (hemat baterai)
      const angle = -0.12;
      const radius = 18.6;
      this.camera.position.set(Math.sin(angle) * radius - 3.6, 7.8, 2.6 + Math.cos(angle) * radius);
      this.camera.lookAt(-3.6, 1.9, -1.6);
    }
    if (!this.isMobileDevice && this.world.consumeShadowDirty()) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    const renderStart = performance.now();
    this.renderer.render(this.scene(), this.camera);
    this.sampleRenderCost(performance.now() - renderStart);
    if (onTitleScreen) {
      this.titleBootFramesLeft -= 1;
      if (this.titleBootFramesLeft <= 0) {
        this.titleScreenFrozen = true;
      }
    }
    if (!this.bootLoaderDismissed) {
      this.bootLoaderDismissed = true;
      (window as Window & { __finishBootLoader?: () => void }).__finishBootLoader?.();
    }
  };

  private bootLoaderDismissed = false;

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
    const cmp = createRandomComplaintForRoom(targetRoom, this.state.day, Math.random, getCurrentPlayerLevel(this.state));
    targetRoom.tenant!.complaint = cmp;
    sp.lastComplaintDay = this.state.day;
    this.pushWaComplaint(targetIdx, cmp);
    sfx.playBell();
    this.toast(`WA Baru dari ${targetRoom.tenant!.name} (Kamar ${targetRoom.id})! Ada keluhan kamar — cek HP Juragan.`, 'warn');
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

  private requestTenantRoomPermission(roomIdx: number, actionDesc: string, onGranted: () => void) {
    const room = this.state.rooms[roomIdx];
    const t = room?.tenant;
    const act = t?.activity || 'in_room';
    const tenantInRoom = Boolean(t && (act === 'in_room' || act === 'sleeping'));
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
              (act === 'sleeping' ||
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
      const act = t.activity || 'in_room';
      const hasUrgentIssue = Boolean(room.lampBroken || (t.complaint && !t.complaint.resolved));
      const isBedtime = act === 'sleeping' || this.state.timeOfDay >= 20.8;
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
    const playerFloor = py > 1.8 ? 2 : 1;
    let anyClosed = false;

    const checkDoor = (key: string, dx: number, dz: number, doorFloor: 1 | 2, isOpen: boolean, closeFn: () => void) => {
      if (!isOpen) {
        this.passedDoors.delete(key);
        return;
      }
      const dist = playerFloor === doorFloor ? Math.hypot(px - dx, pz - dz) : 99;
      if (dist < 1.25) {
        // Juragan is stepping through the doorway — arm auto-close!
        this.passedDoors.add(key);
      } else if ((this.passedDoors.has(key) && dist > 1.55) || dist > 3.6) {
        // Juragan finished entering/exiting (or walked far away) -> auto-close door!
        this.passedDoors.delete(key);
        closeFn();
        anyClosed = true;
      }
    };

    this.state.rooms.forEach((room, i) => {
      const cx = this.getRoomCenterX(i);
      const floor: 1 | 2 = room.floor === 2 ? 2 : 1;
      checkDoor(`room_${i}`, cx, -2.4, floor, room.doorOpen, () => {
        room.doorOpen = false;
        room.invitedIn = false;
      });
      checkDoor(`bath_${i}`, cx, -8.15, floor, Boolean(room.bathDoorOpen), () => {
        room.bathDoorOpen = false;
      });
    });

    if (this.state.laundry) {
      checkDoor('laundry_door', 19.22, 0.05, 1, Boolean(this.state.laundry.doorOpen), () => {
        if (this.state.laundry) this.state.laundry.doorOpen = false;
      });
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
    new JuraganKosGame();
  });
});
