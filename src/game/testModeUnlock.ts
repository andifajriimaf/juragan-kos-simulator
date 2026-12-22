import { nextContractBillDay } from './economy/rentContracts.ts';
import {
  computeRoomRent,
  evaluateTenantRoomMatch,
  FURNITURE_CATALOG,
  generateProspectiveTenant,
  getWallPaint,
} from '../data/data.ts';
import { ensureStoryProgress } from '../story/story.ts';
import { createDefaultLaundryState, createDefaultUpgrades, createRoom } from './save/saveState.ts';
import { ALL_FURNITURE_TYPES } from './core/furniture.ts';
import type { TestModeVariant, TestScenarioConfig } from './testScenarios.ts';
import type { GameState, RoomState, TenantActivity, TenantComplaint } from '../types.ts';

export interface TestModeUnlockHost {
  readonly state: GameState;
  ensureRisk(): NonNullable<GameState['risk']>;
  ensureRoomsAligned(): void;
  getAvailableRoomRents(): number[];
  getExistingTenantNames(): string[];
  pushWaComplaint(roomIndex: number, complaint: TenantComplaint): void;
  spawnLaundryCustomer(silent?: boolean): void;
  syncAndSave(): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
}

export type { TestModeVariant } from './testScenarios.ts';
export { TEST_SCENARIOS } from './testScenarios.ts';

/** Lengkapi semua furnitur di satu kamar (untuk skenario penuh). */
function furnishRoomComplete(room: RoomState): void {
  room.lampBroken = false;
  for (const f of ALL_FURNITURE_TYPES) room.furniture[f] = true;
}

/** Isi kamar dengan penghuni demo (dipakai semua skenario "penuh"). */
export function fillRoomWithDemoTenant(host: Pick<TestModeUnlockHost, "state">, room: RoomState): void {
  if (room.tenant) return;
  const t = generateProspectiveTenant(true);
  const match = evaluateTenantRoomMatch(t, room);
  t.agreedRent = computeRoomRent(room.furniture, room.wallPaint, true) + match.bonusRent;
  t.matchScore = match.matchedCount;
  t.rentStatus = 'paid';
  t.missedPayments = 0;
  t.nextBillDay = nextContractBillDay(host.state.day, t.contractType);
  t.daysStayed = 3;
  t.activity = 'in_room';
  room.doorOpen = false;
  room.tenant = t;
}

function ensureScenarioRooms(host: TestModeUnlockHost, ids: number[]): void {
  for (const id of ids) {
    if (host.state.rooms.some((r) => r.id === id)) continue;
    const floor: 1 | 2 = id >= 200 && id < 300 || id >= 400 ? 2 : 1;
    const block: 'A' | 'B' = id >= 300 ? 'B' : 'A';
    host.state.rooms.push(createRoom(id, floor, block, true, false));
  }
  host.ensureRoomsAligned();
}

function fillRooms(host: TestModeUnlockHost, ids: number[]): void {
  for (const id of ids) {
    const room = host.state.rooms.find((r) => r.id === id);
    if (!room) continue;
    furnishRoomComplete(room);
    fillRoomWithDemoTenant(host, room);
  }
}

/**
 * Mode Tes variants:
 * - 'money-only': fresh run from Day 1 with cash only — everything still to buy and
 *   build (play from the beginning, rich). The caller resets the state before applying.
 * - 'unlock-all': the full sandbox showcase (all upgrades, rooms, furniture, demo tenants).
 */
export function runUnlockAllForTesting(host: TestModeUnlockHost, variant: TestModeVariant = 'unlock-all'): void {
  ensureStoryProgress(host.state).prologueSeen = true;
  host.state.testMode = true;
  host.state.money = Math.max(host.state.money, 50_000_000);
  host.state.totalEarned = Math.max(host.state.totalEarned, 50_000_000);
  if (variant === 'money-only') {
    const riskSeed = host.ensureRisk();
    riskSeed.loanBalance = 0;
    riskSeed.criticalDebtStartDay = null;
    riskSeed.emergencyRescueStartDay = null;
    host.syncAndSave();
    host.toast('Mode Tes: Duit saja — mulai dari Hari 1 dengan saldo Rp 50 jt, tanpa aset yang terbuka. Pindah varian selalu mereset ke awal.');
    return;
  }
  // Skenario bertingkat: mulai tepat dari titik progresi yang mau dites,
  // tanpa harus memainkannya dari Hari 1.
  if (variant === 'blok-a-full' || variant === 'blok-a-lt2-full' || variant === 'all-full') {
    const risk = host.ensureRisk();
    risk.laundrySupplies = 999;
    risk.warungSupplies = 999;
    host.state.wifiBroken = false;

    fillRooms(host, [101, 102, 103]);

    if (variant === 'blok-a-lt2-full' || variant === 'all-full') {
      host.state.upgrades.lantai_2 = true;
      ensureScenarioRooms(host, [201, 202, 203]);
      fillRooms(host, [201, 202, 203]);
    }
    if (variant === 'all-full') {
      host.state.upgrades.lahan_baru = true;
      host.state.upgrades.blok_b_lantai_2 = true;
      ensureScenarioRooms(host, [301, 302, 303, 401, 402, 403]);
      fillRooms(host, [301, 302, 303, 401, 402, 403]);
      // Aturan 3: laundry hanya bisa dibuka bila penjaga kos direkrut.
      host.state.staffHired = true;
      activateTestLaundry(host);
    }
    host.ensureRoomsAligned();
    host.syncAndSave();
    host.toast(
      variant === 'blok-a-full'
        ? 'Mode Tes: Blok A penuh — kamar dasar terisi & furnitur lengkap. Syarat Lantai 2 terpenuhi!'
        : variant === 'blok-a-lt2-full'
          ? 'Mode Tes: Blok A Lt.2 penuh — syarat buka Lahan Blok B terpenuhi!'
          : 'Mode Tes: Semua blok dibangun & penuh, Kang Ujang direkrut, laundry buka. Tinggal uji endgame!'
    );
    return;
  }

  host.state.rating = 5.0;
  host.state.wifiBroken = false;
  const riskTes = host.ensureRisk();
  riskTes.loanBalance = 0;
  riskTes.criticalDebtStartDay = null;
  riskTes.emergencyRescueStartDay = null;
  riskTes.laundrySupplies = 999;
  riskTes.warungSupplies = 999;

  // Unlock ALL upgrades except laundry_mewah in Mode Tes
  host.state.upgrades = createDefaultUpgrades(true, { laundry_mewah: false });

  ensureAllTestRooms(host);
  // Give +5 stock of every furniture & decor item for free testing
  for (const item of FURNITURE_CATALOG) {
    host.state.inventory[item.id] = Math.max(host.state.inventory[item.id] || 0, 5);
  }

  showcaseTestRooms(host);
  populateDemoTenants(host);
  spawnTestOjolOrder(host);
  spawnTestProspectiveTenant(host);
  activateTestLaundry(host);
  host.syncAndSave();
  host.toast('Mode Tes aktif! Semua fitur terbuka: Rp 50 jt, Lantai 2, Blok B Laundry, & Warung Pecel Bu Dewi di seberang kos!');
}

/**
 * Mode Tes custom: game baru mulai normal, tapi isinya ditentukan pemain dari
 * panel konfigurasi (kamar terisi per nomor, furnitur lengkap, uang, staf, laundry).
 * Pemanggil me-reset state ke Hari 1 lebih dulu (seperti varian lain).
 */
export function runCustomTestScenario(host: TestModeUnlockHost, cfg: TestScenarioConfig): void {
  ensureStoryProgress(host.state).prologueSeen = true;
  host.state.testMode = true;
  const risk = host.ensureRisk();
  risk.loanBalance = 0;
  risk.criticalDebtStartDay = null;
  risk.emergencyRescueStartDay = null;
  risk.laundrySupplies = 999;
  risk.warungSupplies = 999;
  host.state.wifiBroken = false;
  if (cfg.moneyUnlimited) {
    host.state.money = Math.max(host.state.money, 50_000_000);
    host.state.totalEarned = Math.max(host.state.totalEarned, 50_000_000);
  }

  const filled = cfg.filledRoomIds;
  const needsFloor2A = filled.some((id) => id >= 200 && id < 300);
  const needsBlockB = filled.some((id) => id >= 300 && id < 400);
  const needsBlockB2 = filled.some((id) => id >= 400);
  if (needsFloor2A) host.state.upgrades.lantai_2 = true;
  if (needsBlockB || needsBlockB2) host.state.upgrades.lahan_baru = true;
  if (needsBlockB2) {
    // Lt.2 Blok B mensyaratkan Lt.2 Blok A sudah ada secara konstruksi.
    host.state.upgrades.lantai_2 = true;
    host.state.upgrades.blok_b_lantai_2 = true;
    host.state.upgrades.lift = true;
  }

  const idsToEnsure = [
    ...(needsFloor2A || needsBlockB2 ? [201, 202, 203] : []),
    ...(needsBlockB || needsBlockB2 ? [301, 302, 303] : []),
    ...(needsBlockB2 ? [401, 402, 403] : []),
  ];
  ensureScenarioRooms(host, idsToEnsure);

  for (const id of filled) {
    const room = host.state.rooms.find((r) => r.id === id);
    if (!room) continue;
    if (cfg.furnitureComplete) furnishRoomComplete(room);
    else room.lampBroken = false;
    fillRoomWithDemoTenant(host, room);
  }

  if (cfg.staffHired) host.state.staffHired = true;
  if (cfg.laundryOpen) {
    // Laundry butuh Blok B + penjaga kos (aturan progresi) — penuhi prasyaratnya.
    host.state.upgrades.lahan_baru = true;
    ensureScenarioRooms(host, [301, 302, 303]);
    host.state.staffHired = true;
    activateTestLaundry(host);
  }

  host.ensureRoomsAligned();
  host.syncAndSave();
  host.toast(
    `Mode Tes custom aktif: ${filled.length} kamar terisi${cfg.furnitureComplete ? ' + furnitur lengkap' : ''}` +
      `${cfg.moneyUnlimited ? ', uang unlimited' : ''}${cfg.staffHired ? ', Kang Ujang direkrut' : ''}` +
      `${cfg.laundryOpen ? ', laundry buka' : ''}. Selamat menguji!`
  );
}

function ensureAllTestRooms(host: TestModeUnlockHost): void {
  // Ensure rooms 201-203 (Lantai 2), 301-303 (Blok B Lt.1), and 401-403 (Blok B Lt.2) exist
  for (const id of [201, 202, 203]) {
    if (!host.state.rooms.some((r) => r.id === id)) {
      host.state.rooms.push(createRoom(id, 2, 'A', true, false));
    }
  }
  for (const id of [301, 302, 303]) {
    if (!host.state.rooms.some((r) => r.id === id)) {
      host.state.rooms.push(createRoom(id, 1, 'B', true, false));
    }
  }
  for (const id of [401, 402, 403]) {
    if (!host.state.rooms.some((r) => r.id === id)) {
      host.state.rooms.push(createRoom(id, 2, 'B', true, false));
    }
  }
  host.ensureRoomsAligned();
}

function showcaseTestRooms(host: TestModeUnlockHost): void {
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
  host.state.rooms.forEach((room, idx) => {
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
}

function populateDemoTenants(host: TestModeUnlockHost): void {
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
  host.state.whatsappMessages = [];
  host.state.bankHistory = [
    { id: 'tx_init_1', day: 1, title: 'Saldo Awal Mode Tes', amount: 50_000_000, category: 'lainnya' },
  ];
  for (const idx of [0, 1, 3, 4, 6]) {
    const room = host.state.rooms[idx];
    if (room && !room.tenant) {
      const t = generateProspectiveTenant(true);
      const match = evaluateTenantRoomMatch(t, room);
      t.agreedRent = computeRoomRent(room.furniture, room.wallPaint, true) + match.bonusRent;
      t.matchScore = match.matchedCount;
      t.rentStatus = idx === 0 ? 'due' : idx === 3 ? 'late' : 'paid';
      t.missedPayments = idx === 3 ? 1 : 0;
      t.nextBillDay = host.state.day + (demoBillOffsets[idx] ?? 30);
      t.daysStayed = 3;
      t.activity = demoActivities[idx] ?? 'in_room';
      if (t.activity === 'sleeping') room.doorOpen = false;
      const baseCmp = demoComplaints[cIdx % demoComplaints.length];
      t.complaint = { ...baseCmp, id: `${baseCmp.id}_r${room.id}` };
      cIdx++;
      room.tenant = t;
      host.pushWaComplaint(idx, t.complaint);
    }
  }
}

function spawnTestOjolOrder(host: TestModeUnlockHost): void {
  // Spawn an active Ojol food delivery at the gate right away so Andi can test it!
  const firstTenant = host.state.rooms[0]?.tenant;
  host.state.ojolOrder = {
    active: true,
    roomIndex: 0,
    tenantName: firstTenant?.name || 'Anak Kos',
    itemLabel: 'Nasi Goreng & Es Teh (Ojol)',
    orderType: 'food',
    pickedUp: false,
  };
}

function spawnTestProspectiveTenant(host: TestModeUnlockHost): void {
  // Keep a prospective tenant waiting at the gate so interview & wishlist matching can be tested immediately
  if (!host.state.prospectiveTenant) {
    host.state.prospectiveTenant = generateProspectiveTenant(
      true,
      host.getAvailableRoomRents(),
      host.getExistingTenantNames()
    );
  }
}

function activateTestLaundry(host: TestModeUnlockHost): void {
  // Activate Laundry Simulator at 10:30 pagi with 2 customers ready at Blok B; Warung Bu Dewi is always open across the street!
  host.state.sideBusiness = 'laundry';
  host.state.timeOfDay = 10.5;
  host.state.laundry = createDefaultLaundryState();
  host.spawnLaundryCustomer(true);
  host.spawnLaundryCustomer(true);
}

