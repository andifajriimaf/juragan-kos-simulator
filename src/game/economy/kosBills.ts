import type { GameState } from '../../types.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { getDifficulty } from '../core/difficulty.ts';
import { kosBillMultiplier, settleBillingCycle } from './dayTick.ts';
import { SOLAR_ELECTRICITY_DISCOUNT, WATER_FILTER_WATER_DISCOUNT } from './greenUtilities.ts';
import { getStaffSalary } from './staffSalary.ts';
import { getCurrentPlayerLevel } from '../../story/story.ts';

export function calculateKosBills(st: GameState, day: number, risk = st.risk) {
  const occRooms = st.rooms.filter((r) => r.tenant);
  const acCount = occRooms.filter((r) => r.furniture.ac).length;
  const fanTvCount = occRooms.filter((r) => r.furniture.kipas || r.block === 'B').length;
  const staffDue =
    (st.staffHired ? getStaffSalary(st, 'ujang') : 0) +
    (st.laundryStaffHired && st.sideBusiness === 'laundry' ? getStaffSalary(st, 'rini') : 0);
  // Tagihan, gaji staf (+ tunggakan), lalu bunga pinjaman dihitung satu pintu di dayTick.
  const unpaidCarry = risk?.unpaidStaffSalary ?? 0;
  return settleBillingCycle({
    day,
    money: st.money,
    occupiedRooms: occRooms.length,
    acRooms: acCount,
    fanOrTvRooms: fanTvCount,
    staffDue,
    unpaidStaffSalary: unpaidCarry,
    loanBalance: risk?.loanBalance ?? 0,
    loanRate: risk?.loanInterestRate || ECONOMY_CONFIG.debt.bankMonthlyInterestRate,
    loanAutoDebit: Boolean(risk?.loanAutoDebit),
    billMultiplier: kosBillMultiplier(getDifficulty(st).billMultiplier, getCurrentPlayerLevel(st)),
    electricityDiscount: st.upgrades.panel_surya ? SOLAR_ELECTRICITY_DISCOUNT : 0,
    waterDiscount: st.upgrades.filter_tandon ? WATER_FILTER_WATER_DISCOUNT : 0,
  });
}
