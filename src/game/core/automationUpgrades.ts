// Otomasi Staf & Money Sink Upgrade Alat Kebun/Pancing (Item #12).
// Pure logic tanpa DOM/Three.js, 100% backward-compatible dengan save lama.

import type { GameState } from '../../types.ts';
import { isStaffOnStrike } from '../economy/staffSalary.ts';

export type StaffAutomationId = 'ujangAutoMaintain' | 'riniAutoLaundry';
export type ToolUpgradeId = 'autoSprinkler' | 'proFishingRod';

export interface StaffAutomationSpec {
  readonly id: StaffAutomationId;
  readonly name: string;
  readonly staffName: string;
  readonly price: number;
  readonly description: string;
}

export interface ToolUpgradeSpec {
  readonly id: ToolUpgradeId;
  readonly name: string;
  readonly icon: string;
  readonly price: number;
  readonly description: string;
}

export const STAFF_AUTOMATION_CATALOG: Readonly<Record<StaffAutomationId, StaffAutomationSpec>> = {
  ujangAutoMaintain: {
    id: 'ujangAutoMaintain',
    name: 'Paket Otomasi Kang Ujang',
    staffName: 'Kang Ujang',
    price: 1_800_000,
    description: 'Tiap pagi otomatis bersihkan seluruh sampah halaman, ganti lampu putus, & restart WiFi ringan.',
  },
  riniAutoLaundry: {
    id: 'riniAutoLaundry',
    name: 'Paket Otomasi Mbak Rini',
    staffName: 'Mbak Rini',
    price: 1_600_000,
    description: 'Mbak Rini bekerja 2× lebih cepat menyelesaikan antrean & serah terima cucian laundry.',
  },
};

export const TOOL_UPGRADE_CATALOG: Readonly<Record<ToolUpgradeId, ToolUpgradeSpec>> = {
  autoSprinkler: {
    id: 'autoSprinkler',
    name: 'Penyiram Otomatis Kebun',
    icon: '🚿',
    price: 1_250_000,
    description: 'Semua petak Kebun Juragan otomatis tersiram tiap ganti hari tanpa perlu disiram manual.',
  },
  proFishingRod: {
    id: 'proFishingRod',
    name: 'Joran Pro Kebun & Danau',
    icon: '🎣',
    price: 1_500_000,
    description: 'Meningkatkan peluang dapat Ikan Patin & Gurame Babon Langka serta mengurangi sampah danau.',
  },
};

export interface UpgradePurchaseResult {
  ok: boolean;
  reason?: string;
  cost: number;
}

export function isStaffAutomationOwned(state: GameState, id: StaffAutomationId): boolean {
  return Boolean(state.staffAutomation?.[id]);
}

export function isToolUpgradeOwned(state: GameState, id: ToolUpgradeId): boolean {
  return Boolean(state.toolUpgrades?.[id]);
}

export function canBuyStaffAutomation(
  state: GameState,
  id: StaffAutomationId
): { ok: boolean; reason?: string } {
  if (isStaffAutomationOwned(state, id)) {
    return { ok: false, reason: 'Upgrade otomasi ini sudah aktif.' };
  }
  if (id === 'ujangAutoMaintain' && !state.staffHired) {
    return { ok: false, reason: 'Rekrut Kang Ujang terlebih dahulu.' };
  }
  if (id === 'riniAutoLaundry' && !state.laundryStaffHired) {
    return { ok: false, reason: 'Rekrut Mbak Rini terlebih dahulu.' };
  }
  const spec = STAFF_AUTOMATION_CATALOG[id];
  if (!state.testMode && state.money < spec.price) {
    return { ok: false, reason: 'Saldo belum cukup.' };
  }
  return { ok: true };
}

export function buyStaffAutomation(state: GameState, id: StaffAutomationId): UpgradePurchaseResult {
  const check = canBuyStaffAutomation(state, id);
  if (!check.ok) return { ok: false, reason: check.reason, cost: 0 };
  const spec = STAFF_AUTOMATION_CATALOG[id];
  const cost = state.testMode ? 0 : spec.price;
  if (cost > 0) {
    state.money -= cost;
    // Pengurangan `totalSpent` dicatat oleh pemanggil lewat `logBankTx` agar tidak dobel hitung.
  }
  state.staffAutomation ??= {};
  state.staffAutomation[id] = true;
  return { ok: true, cost };
}

export function toolOffer(state: GameState, id: ToolUpgradeId): ToolUpgradeSpec {
  const spec = TOOL_UPGRADE_CATALOG[id];
  if (id !== 'autoSprinkler') return spec;
  const earned = (state.leftLotGarden?.totalHarvested ?? 0) >= 12;
  return { ...spec, price: earned ? spec.price * 0.9 : spec.price,
    description: spec.description + (earned ? ' Diskon petani 10% aktif.' : ' Diskon 10% setelah 12 panen.') };
}

export function canBuyToolUpgrade(
  state: GameState,
  id: ToolUpgradeId
): { ok: boolean; reason?: string } {
  if (isToolUpgradeOwned(state, id)) {
    return { ok: false, reason: 'Upgrade alat ini sudah terpasang.' };
  }
  const spec = toolOffer(state, id);
  if (!state.testMode && state.money < spec.price) {
    return { ok: false, reason: 'Saldo belum cukup.' };
  }
  return { ok: true };
}

export function buyToolUpgrade(state: GameState, id: ToolUpgradeId): UpgradePurchaseResult {
  const check = canBuyToolUpgrade(state, id);
  if (!check.ok) return { ok: false, reason: check.reason, cost: 0 };
  const spec = toolOffer(state, id);
  const cost = state.testMode ? 0 : spec.price;
  if (cost > 0) {
    state.money -= cost;
    // Pengurangan `totalSpent` dicatat oleh pemanggil lewat `logBankTx` agar tidak dobel hitung.
  }
  state.toolUpgrades ??= {};
  state.toolUpgrades[id] = true;
  return { ok: true, cost };
}

export interface UjangMorningAutomationReport {
  ran: boolean;
  trashCleared: number;
  lampsFixed: number;
  wifiFixed: boolean;
}

/**
 * Jalankan rutinitas otomasi pagi Kang Ujang: bersihkan sampah halaman, perbaiki lampu kamar putus,
 * & restart WiFi ringan (aktif hanya jika Kang Ujang direkrut, upgrade dibeli, & tidak mogok).
 */
export function runUjangMorningAutomation(state: GameState): UjangMorningAutomationReport {
  if (
    !state.staffHired ||
    !state.staffAutomation?.ujangAutoMaintain ||
    isStaffOnStrike(state, 'ujang', state.day)
  ) {
    return { ran: false, trashCleared: 0, lampsFixed: 0, wifiFixed: false };
  }
  let trashCleared = 0;
  for (const spot of state.trashSpots) {
    if (spot.roomIndex === null && spot.active) {
      spot.active = false;
      trashCleared += 1;
    }
  }
  let lampsFixed = 0;
  for (const room of state.rooms) {
    if (room.lampBroken) {
      room.lampBroken = false;
      lampsFixed += 1;
    }
  }
  let wifiFixed = false;
  if (state.wifiBroken) {
    state.wifiBroken = false;
    wifiFixed = true;
  }
  return { ran: true, trashCleared, lampsFixed, wifiFixed };
}

/** Pengali kecepatan kerja Mbak Rini di laundry (2× jika Paket Otomasi Mbak Rini aktif). */
export function getRiniLaundrySpeedMultiplier(state: GameState): number {
  return state.laundryStaffHired && state.staffAutomation?.riniAutoLaundry ? 2 : 1;
}
