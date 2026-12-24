// Mesin cuci/pengering Laundry yang sedang berjalan → snapshot bar progres HUD
// (label + sisa waktu). Murni: tanpa DOM/THREE & hanya impor ber-ekstensi .ts
// supaya bisa dites di Node.

import { LAUNDRY_WASH_SECONDS } from '../../data/data.ts';
import { getRiniLaundrySpeedMultiplier } from './automationUpgrades.ts';
import { isStaffOnStrike } from '../economy/staffSalary.ts';
import { isPointInsideLaundryInterior } from '../../world/laundryBounds.ts';
import type { GameState } from '../../types.ts';

export interface ActiveLaundryProgress {
  active: boolean;
  label: string;
  pct: number;
  remainingSec: number;
}

/** Bar progres mesin Laundry hanya relevan saat Juragan berada di dalam ruang Laundry (zona KosKita). */
export function isPlayerInsideLaundryZone(
  activeZone: 'kos' | 'left_lot' | 'market',
  x: number,
  z: number,
  isLux: boolean
): boolean {
  return activeZone === 'kos' && isPointInsideLaundryInterior(x, z, isLux);
}

/** Isi snapshot dari mesin yang sedang mencuci/mengering; idle semua → active=false. */
export function fillActiveLaundryActivity(state: GameState, out: ActiveLaundryProgress): void {
  out.active = false;
  out.label = '';
  out.pct = 0;
  out.remainingSec = 0;
  const laundry = state.laundry;
  if (!laundry || !laundry.machines) return;
  const riniMult = !isStaffOnStrike(state, 'rini', state.day)
    ? getRiniLaundrySpeedMultiplier(state)
    : 1;
  const baseSec =
    (state.upgrades.laundry_mewah ? LAUNDRY_WASH_SECONDS * 0.75 : LAUNDRY_WASH_SECONDS) /
    Math.max(0.1, riniMult);
  for (let i = 0; i < laundry.machines.length; i++) {
    const m = laundry.machines[i];
    const washing = m.status === 'washing';
    const drying = m.status === 'drying';
    if (!washing && !drying) continue;
    const totalSec = washing ? baseSec * 0.62 : baseSec * 0.56;
    const progress = Math.max(0, Math.min(1, m.progress));
    out.active = true;
    out.label = `🧺 Mesin ${i + 1} ${washing ? 'mencuci' : 'mengeringkan'}${m.customerName ? ` — ${m.customerName}` : ''}`;
    out.pct = Math.round(progress * 100);
    out.remainingSec = (1 - progress) * totalSec;
    return;
  }
}
