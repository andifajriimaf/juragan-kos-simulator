import { normalizeHomeCat } from '../core/homeCat.ts';
import { normalizeCatVisits } from '../core/visitingCat.ts';
import { isIdentity } from '../core/kosIdentity.ts';
import { readOwnerLife } from '../core/ownerLife.ts';
import { readCookedRecipes } from '../core/homeRecipes.ts';
import { normalizeWeather } from '../core/seasons.ts';
import { laundryOrderRate } from '../economy/laundryService.ts';
import { closeLaundryShop } from '../core/laundryShop.ts';
import type { GameState, GlobalUpgradeType, LaundryState, PlayerAppearance, RoomState, TrashSpotState } from '../../types.ts';
import { computeRoomRent, WALL_PAINT_CATALOG } from '../../data/data.ts';
import { createEmptyFurniture, createEmptyInventory, migrateFurniture, normalizeFurniturePos } from '../core/furniture.ts';
import { SAVE_BACKUP_KEYS, SAVE_KEY, type SaveStorage } from './saveBackup.ts';
import { getDefaultSaveStorage } from './saveStorage.ts';
import { clearCheckpoint, stripLegacyCheckpoint, writeCheckpoint, type CheckpointStorage } from './checkpoint.ts';
import { DIFFICULTY_PRESETS, isDifficultyId, type DifficultyId } from '../core/difficulty.ts';
import { normalizeTenantImmersionMemory } from '../tenant/tenantImmersionMemory.ts';
import { applyVersionedSaveMigrations, CURRENT_SAVE_VERSION, detectSaveVersion } from './saveMigration.ts';
import { isPlausibleGameState, unwrapStateJson } from './saveManager.ts';
import { normalizeIntroNarrative } from '../../story/introNarrative.ts';
import { readOwnerFurniture, filterOwnedLayout } from '../core/ownerFurniture.ts';
import { readLayout } from '../core/ownerDecor.ts';
import { normalizeOwnerHouse } from '../core/ownerHouseProgress.ts';
import { ONBOARDING_GUIDE_KEYS } from '../core/onboardingGuide.ts';

const DEFAULT_PLAYER_APPEARANCE: PlayerAppearance = {
  name: 'Pria',
  gender: 'male',
  useIbuKosModel: false,
  bodyBuild: 70,
  heightRatio: 52,
  accessory: 'peci',
  skinColor: 0xe6b58a,
  hairStyle: 'short',
  hairColor: 0x27272a,
  outfitStyle: 'polo',
  shirtColor: 0xf8fafc,
  pantsColor: 0x166534,
};

export { CURRENT_SAVE_VERSION, SAVE_BACKUP_KEYS, SAVE_KEY };

export const GUIDE_STORAGE_KEYS = [
  'juragan_kos_hud_tour_v2',
  'juragan_kos_phone_tour_v1',
  'juragan_kos_shop_guide_v1',
  'juragan_kos_wa_guide_v1',
  ...ONBOARDING_GUIDE_KEYS,
] as const;

/** Hapus seluruh save utama, backup, checkpoint bab, dan penanda panduan sekaligus. */
export function clearAllSaveProgress(storage: CheckpointStorage = getDefaultSaveStorage()): void {
  try {
    storage.removeItem(SAVE_KEY);
    for (const bk of SAVE_BACKUP_KEYS) storage.removeItem(bk);
    clearCheckpoint(storage);
    for (const gk of GUIDE_STORAGE_KEYS) storage.removeItem(gk);
  } catch {
    /* abaikan jika storage diblokir */
  }
}

export const TRASH_CANDIDATES: Omit<TrashSpotState, 'active'>[] = [
  { id: 't_yard1', roomIndex: null, x: -1.8, z: 2.1 },
  { id: 't_yard2', roomIndex: null, x: 2.4, z: 1.4 },
  { id: 't_yard3', roomIndex: null, x: -3.6, z: 0.6 },
  { id: 't_yard4', roomIndex: null, x: 3.5, z: 3.2 },
  { id: 't_veranda', roomIndex: null, x: 0.4, z: -2.2 },
  { id: 't_r0', roomIndex: 0, x: -4.9, z: -2.45 },
  { id: 't_r1', roomIndex: 1, x: -0.9, z: -2.45 },
  { id: 't_r2', roomIndex: 2, x: 3.1, z: -2.45 },
];

/** Koordinat kantong sampah di depan pintu kamar (teras/balkon) untuk semua blok & lantai (101-403). */
export function getFrontOfRoomTrashCoords(room: Pick<RoomState, 'id' | 'block'>): { x: number; z: number } {
  const slot = Math.max(0, Math.min(2, (room.id % 10) - 1));
  const xs = room.block === 'B' ? [10.5, 14.5, 18.5] : [-4.0, 0, 4.0];
  return { x: Number((xs[slot] - 0.9).toFixed(2)), z: -2.45 };
}

export function createRoom(
  id: number,
  floor: 1 | 2,
  block: 'A' | 'B',
  hasBasicBed = false,
  lampBroken = false
): RoomState {
  return {
    id,
    name: `Kamar ${id}`,
    floor,
    block,
    wallPaint: 'krem',
    doorOpen: false,
    lampBroken,
    furniture: createEmptyFurniture(hasBasicBed),
    tenant: null,
  };
}

export function createDefaultLaundryState(): LaundryState {
  return {
    acceptingOrders: false,
    nextArrivalSeconds: 0,
    customers: [],
    machines: [
      { status: 'idle', customerId: null, customerName: '', clothesCount: 0, progress: 0 },
      { status: 'idle', customerId: null, customerName: '', clothesCount: 0, progress: 0 },
      { status: 'idle', customerId: null, customerName: '', clothesCount: 0, progress: 0 },
    ],
    held: null,
    todayCustomersServed: 0,
    todayClothesWashed: 0,
    todayRevenue: 0,
    totalRevenue: 0,
  };
}

export function createDefaultRiskState() {
  return {
    loanBalance: 0,
    loanSource: 'none' as const,
    loanInterestRate: 0,
    criticalDebtStartDay: null as number | null,
    powerCutUntilDay: 0,
    staffStrikeUntilDay: 0,
    unpaidStaffSalary: 0,
    staffSalaryNegotiatedDay: {} as Partial<Record<'ujang' | 'rini', number>>,
    forceCollectDates: [] as number[],
    badReviewPenaltyUntilDay: 0,
    evictDisciplineUntilDay: 0,
    emergencyRescueStartDay: null as number | null,
    lateRepairsCount: 0,
    forceCollectTotalCount: 0,
    laundrySupplies: 25,
    warungSupplies: 15,
    rentMarkupPct: 0,
    bonusStarterRecipe: false,
  };
}

export const ALL_GLOBAL_UPGRADES: readonly GlobalUpgradeType[] = [
  'rak_sepatu',
  'dispenser_bersama',
  'jemuran_bersama',
  'wifi_pro',
  'cctv_gerbang',
  'talang_air',
  'mcb_baru',
  'taman_mewah',
  'fasad_mewah',
  'lantai_2',
  'lahan_baru',
  'blok_b_lantai_2',
  'kolam_mewah',
  'laundry_mewah',
  'lift',
  'panel_surya',
  'filter_tandon',
];

export function createDefaultUpgrades(
  defaultValue = false,
  overrides?: Partial<Record<GlobalUpgradeType, boolean>>
): Record<GlobalUpgradeType, boolean> {
  const out = {} as Record<GlobalUpgradeType, boolean>;
  for (const key of ALL_GLOBAL_UPGRADES) {
    out[key] = overrides && key in overrides ? Boolean(overrides[key]) : defaultValue;
  }
  return out;
}

export function createInitialState(difficulty: DifficultyId = 'normal'): GameState {
  const preset = DIFFICULTY_PRESETS[difficulty];
  return {
    saveVersion: CURRENT_SAVE_VERSION,
    kosName: 'Kos Berkah',
    ownerHouse: normalizeOwnerHouse(undefined),
    ownerFurniture: readOwnerFurniture(undefined),
    player: { ...DEFAULT_PLAYER_APPEARANCE },
    money: preset.startingMoney,
    galonStock: 3,
    tokenQuota: 3,
    day: 1,
    timeOfDay: 7.5,
    rating: preset.startingRating,
    reputation: 60,
    testMode: false,
    difficulty,
    risk: createDefaultRiskState(),
    rooms: [
      createRoom(101, 1, 'A', true, false),
      createRoom(102, 1, 'A', false, false),
      createRoom(103, 1, 'A', false, true),
    ],
    inventory: createEmptyInventory(),
    upgrades: createDefaultUpgrades(false),
    sideBusiness: 'none',
    laundry: createDefaultLaundryState(),
    wifiBroken: false,
    trashSpots: TRASH_CANDIDATES.map((t) => ({
      ...t,
      // Kos awal kumuh: semua 5 tumpukan sampah luar (halaman & teras) aktif terlihat jelas!
      active: t.roomIndex === null,
    })),
    prospectiveTenant: null,
    nightGuest: { active: false, roomIndex: 0, name: 'Tamu Asing' },
    ojolOrder: {
      active: false,
      roomIndex: 0,
      tenantName: '',
      itemLabel: 'Nasi Goreng & Es Teh',
      orderType: 'food',
      pickedUp: false,
    },
    totalEarned: 0,
    tenantsServed: 0,
  };
}

/**
 * Kunci karantina: isi mentah save utama yang gagal dibaca, disalin sekali sebelum autosave
 * berikutnya menimpanya — supaya pemain masih punya bahan untuk pemulihan manual (impor JSON).
 */
export const CORRUPT_SAVE_KEY = 'juragan_kos_save_corrupt_v1';

/** Asal progres yang berhasil dimuat. */
export type SaveLoadSource = 'primary' | 'backup' | 'none' | 'corrupt';

export interface SaveLoadResult {
  state: GameState | null;
  source: SaveLoadSource;
  /** Isi mentah save utama yang gagal dibaca (null bila tidak ada / terbaca normal). */
  corruptRaw: string | null;
}

/** Salin save rusak ke kunci karantina (sekali saja) tanpa mengganggu pemuatan. */
function quarantineCorruptSave(storage: SaveStorage, raw: string): void {
  try {
    if (!storage.getItem(CORRUPT_SAVE_KEY)) storage.setItem(CORRUPT_SAVE_KEY, raw);
  } catch {
    /* kuota penuh: karantina hanya bonus, jangan sampai menggagalkan pemuatan */
  }
}

/**
 * Muat progres sekaligus laporkan asalnya: save utama, cadangan (`backup`), belum pernah ada
 * (`none`), atau ada save tetapi semua salinannya rusak (`corrupt`).
 */
export function loadStateDetailed(storage: SaveStorage = getDefaultSaveStorage()): SaveLoadResult {
  let primary: string | null = null;
  const backups: (string | null)[] = [];
  try {
    primary = storage.getItem(SAVE_KEY);
    for (const key of SAVE_BACKUP_KEYS) backups.push(storage.getItem(key));
  } catch {
    return { state: null, source: 'none', corruptRaw: null };
  }

  if (primary) {
    const state = migrateSave(primary);
    if (state) return { state: migrateLegacyCheckpoint(state, storage), source: 'primary', corruptRaw: null };
  }

  for (const raw of backups) {
    if (!raw) continue;
    const state = migrateSave(raw);
    if (state) {
      if (primary) quarantineCorruptSave(storage, primary);
      return { state: migrateLegacyCheckpoint(state, storage), source: 'backup', corruptRaw: primary };
    }
  }

  const hadAnySave = Boolean(primary) || backups.some((raw) => Boolean(raw));
  if (primary) quarantineCorruptSave(storage, primary);
  return { state: null, source: hadAnySave ? 'corrupt' : 'none', corruptRaw: primary };
}

export function loadState(storage: SaveStorage = getDefaultSaveStorage()): GameState | null {
  return loadStateDetailed(storage).state;
}

/**
 * Save lama menaruh salinan SELURUH state di dalam state (`chapterCheckpointJson`).
 * Pindahkan ke kunci sendiri sekali, lalu bersihkan dari state supaya save tidak dobel.
 */
export function migrateLegacyCheckpoint(state: GameState, storage: CheckpointStorage = getDefaultSaveStorage()): GameState {
  if (!state.chapterCheckpointJson) return state;
  try {
    writeCheckpoint(storage, state.chapterCheckpointLevel ?? 1, state.chapterCheckpointJson);
  } catch {
    /* storage penuh: tetap lanjut tanpa checkpoint */
  }
  return stripLegacyCheckpoint(state);
}

export function migrateSave(raw: string): GameState | null {
  try {
    // Terima envelope SaveManager maupun GameState mentah (format lama), lalu validasi dari unknown.
    const stateJson = unwrapStateJson(raw);
    if (!stateJson) return null;
    const unknownParsed: unknown = JSON.parse(stateJson);
    if (!isPlausibleGameState(unknownParsed)) return null;
    const parsed = unknownParsed;
    normalizeCatVisits(parsed);
    normalizeHomeCat(parsed);
    if (!Array.isArray(parsed.rooms) || parsed.rooms.length < 3) return null;
    const fromVersion = detectSaveVersion(parsed);
    if (!Number.isSafeInteger(parsed.warungSpecialDay) || (parsed.warungSpecialDay ?? 0) > parsed.day) delete parsed.warungSpecialDay;
    if (!Number.isSafeInteger(parsed.warungSpecialCount) || (parsed.warungSpecialCount ?? 0) < 0) delete parsed.warungSpecialCount;

    // Migrate rooms cleanly
    parsed.rooms = parsed.rooms.map((r, i) => {
      const id = r.id ?? 101 + i;
      const floor: 1 | 2 = r.floor ?? ((id >= 200 && id < 300) || (id >= 400 && id < 500) ? 2 : 1);
      const block: 'A' | 'B' = r.block ?? (id >= 300 ? 'B' : 'A');
      const furn = migrateFurniture(r.furniture);
      const t = r.tenant
        ? {
            ...r.tenant,
            wishSummary: r.tenant.wishSummary ?? 'Cari kamar rapi & nyaman',
            preferredFurniture: Array.isArray(r.tenant.preferredFurniture)
              ? r.tenant.preferredFurniture
              : [],
            missedPayments: r.tenant.missedPayments ?? 0,
            agreedRent: r.tenant.agreedRent ?? computeRoomRent(furn, r.wallPaint ?? 'krem', false, undefined, block),
            pendingRent:
              typeof r.tenant.pendingRent === 'number' && Number.isFinite(r.tenant.pendingRent) && r.tenant.pendingRent > 0
                ? r.tenant.pendingRent
                : undefined,
            matchScore: r.tenant.matchScore ?? 0,
            trait: r.tenant.trait ?? 'ramah',
            satisfaction: r.tenant.satisfaction ?? 74,
            lastSatisfactionDelta: r.tenant.lastSatisfactionDelta ?? 0,
            depositPaid: r.tenant.depositPaid ?? (r.tenant.agreedRent ?? 200_000),
          }
        : null;
      return {
        // Field kamar yang belum dikenal build ini (versi save lebih baru) ikut dipertahankan,
        // supaya membuka save di build lama tidak menghapus data saat disimpan ulang.
        ...r,
        id,
        name: r.name ?? `Kamar ${id}`,
        floor,
        block,
        wallPaint: WALL_PAINT_CATALOG.some((p) => p.id === r.wallPaint) ? r.wallPaint : 'krem',
        doorOpen: Boolean(r.doorOpen),
        lampBroken: Boolean(r.lampBroken),
        furniture: furn,
        furnitureCondition: r.furnitureCondition ?? {},
        cheapRepairRiskUntilDay: r.cheapRepairRiskUntilDay ?? {},
        furniturePos: normalizeFurniturePos(r.furniturePos),
        tenant: t,
      };
    });

    // Migrate inventory & upgrades
    parsed.inventory = { ...createEmptyInventory(), ...(parsed.inventory ?? {}) };
    const savedUpg = (parsed.upgrades ?? {}) as Partial<Record<GlobalUpgradeType, boolean>>;
    parsed.upgrades = createDefaultUpgrades(false, savedUpg);
    // Lift kini upgrade renovasi berbayar. Save lama yang sudah punya Lantai 2 + Blok B
    // (lift lama sudah terpasang otomatis) diberi gratis supaya liftnya tidak hilang.
    if (parsed.upgrades.lantai_2 && parsed.upgrades.lahan_baru && !('lift' in savedUpg)) {
      parsed.upgrades.lift = true;
    }
    parsed.reputation = parsed.reputation ?? 60;
    // Save lawas bisa tidak punya angka dasar ini. Tanpa default, `tenantsServed += 1`
    // di main.ts berubah jadi NaN lalu tersimpan sebagai null (progres rusak).
    parsed.day = Number.isFinite(parsed.day) ? parsed.day : 1;
    if (!isIdentity(parsed.kosFocus)) delete parsed.kosFocus;
    if (!isIdentity(parsed.kosIdentity) || parsed.kosIdentityDay !== parsed.day) delete parsed.kosIdentity;
    if (parsed.kosIdentityDay !== parsed.day) delete parsed.kosIdentityDay;
    parsed.weather = normalizeWeather(parsed.weather);
    parsed.rainOccurredToday = parsed.rainOccurredToday === true || parsed.weather === 'rain';
    parsed.timeOfDay = Number.isFinite(parsed.timeOfDay) ? parsed.timeOfDay : 7.5;
    parsed.money = Number.isFinite(parsed.money) ? parsed.money : 0;
    parsed.rating = Number.isFinite(parsed.rating) ? parsed.rating : 2;
    parsed.totalEarned = Number.isFinite(parsed.totalEarned) ? parsed.totalEarned : 0;
    parsed.tenantsServed = Number.isFinite(parsed.tenantsServed) ? parsed.tenantsServed : 0;
    parsed.galonStock = Number.isFinite(parsed.galonStock) ? parsed.galonStock : 0;
    parsed.tokenQuota = Number.isFinite(parsed.tokenQuota) ? parsed.tokenQuota : 0;
    parsed.testMode = false; // Mode Tes hanya ada di branch dev: save lama dinormalkan ke permainan normal di main/test
    // Save lama belum punya difficulty → Normal (angka & perilaku tetap seperti sebelumnya).
    if (!isDifficultyId(parsed.difficulty)) parsed.difficulty = 'normal';
    parsed.risk = { ...createDefaultRiskState(), ...(parsed.risk ?? {}) };
    parsed.kosName = parsed.kosName || 'Kos Berkah';
    // Warung Pecel seberang dikelola Bu Dewi (bukan usaha Juragan) → save lama
    // dengan sideBusiness 'warung' dinormalkan ke 'none' (usaha Juragan hanya Laundry).
    const rawSideBiz = parsed.sideBusiness as string | undefined;
    parsed.sideBusiness = !rawSideBiz || rawSideBiz === 'warung' ? 'none' : parsed.sideBusiness;
    // Field usaha warung pemain sudah dihapus dari state.
    delete (parsed as { warung?: unknown }).warung;
    delete (parsed as { warungTendaOwned?: unknown }).warungTendaOwned;
    if (!parsed.laundry || !Array.isArray(parsed.laundry.machines) || parsed.laundry.machines.length < 3) {
      parsed.laundry = createDefaultLaundryState();
    }
    // Save sebelum ada papan manual tidak membawa antrean otomatis.
    if (!Array.isArray(parsed.laundry.customers)) parsed.laundry.customers = [];
    // Save lama tidak menyimpan tarif awal. Gunakan tarif toko saat save dimuat pertama kali.
    for (const customer of parsed.laundry.customers) {
      if (customer.status === 'waiting_pickup') customer.acceptedPricePerItem = laundryOrderRate(parsed, customer);
    }
    if (parsed.laundry.acceptingOrders !== true) closeLaundryShop(parsed.laundry);
    else if (!Number.isFinite(parsed.laundry.nextArrivalSeconds)) parsed.laundry.nextArrivalSeconds = 5;
    parsed.ojolOrder = parsed.ojolOrder ?? {
      active: false,
      roomIndex: 0,
      tenantName: '',
      itemLabel: 'Nasi Goreng & Es Teh',
      orderType: 'food',
      pickedUp: false,
    };
    if (!Array.isArray(parsed.trashSpots)) {
      parsed.trashSpots = TRASH_CANDIDATES.map((t) => ({ ...t, active: false }));
    } else {
      for (const spot of parsed.trashSpots) {
        if (spot.roomIndex !== null && spot.z < -3.0) {
          const rm = parsed.rooms[spot.roomIndex];
          const updated = rm
            ? getFrontOfRoomTrashCoords(rm)
            : TRASH_CANDIDATES.find((c) => c.id === spot.id);
          if (updated) {
            spot.x = updated.x;
            spot.z = updated.z;
          }
        }
      }
    }
    if (parsed.pulledWeedIds !== undefined) {
      parsed.pulledWeedIds = Array.isArray(parsed.pulledWeedIds)
        ? parsed.pulledWeedIds.filter((id): id is string => typeof id === 'string')
        : [];
    }
    if (parsed.prospectiveTenant) {
      parsed.prospectiveTenant = {
        ...parsed.prospectiveTenant,
        wishSummary: parsed.prospectiveTenant.wishSummary ?? 'Cari kamar rapi & nyaman',
        preferredFurniture: Array.isArray(parsed.prospectiveTenant.preferredFurniture)
          ? parsed.prospectiveTenant.preferredFurniture
          : [],
        missedPayments: parsed.prospectiveTenant.missedPayments ?? 0,
        agreedRent: parsed.prospectiveTenant.agreedRent ?? 0,
        matchScore: parsed.prospectiveTenant.matchScore ?? 0,
      };
    }
    normalizeTenantImmersionMemory(parsed);
    normalizeIntroNarrative(parsed);
    parsed.ownerHouse = normalizeOwnerHouse(parsed.ownerHouse);
    if (parsed.cookedRecipes !== undefined) parsed.cookedRecipes = readCookedRecipes(parsed.cookedRecipes);
    if (parsed.ownerLife) parsed.ownerLife = readOwnerLife(parsed.ownerLife);
    parsed.ownerFurniture = readOwnerFurniture(parsed.ownerFurniture);
    parsed.ownerDecor = filterOwnedLayout(readLayout(parsed.ownerDecor), parsed.ownerFurniture);
    return applyVersionedSaveMigrations(parsed, fromVersion);
  } catch {
    return null;
  }
}
