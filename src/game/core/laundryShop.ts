import type { GameState, LaundryState } from '../../types.ts';
import { isRiniShiftTime } from '../economy/businessHours.ts';
import { isStaffOnStrike } from '../economy/staffSalary.ts';

export function isLaundryOpen(state: Partial<Pick<GameState, 'sideBusiness' | 'laundry'>>): boolean {
  return state.sideBusiness === 'laundry' && state.laundry?.acceptingOrders === true;
}

export function isRiniOnDuty(state: GameState): boolean {
  return Boolean(state.laundryStaffHired && state.sideBusiness === 'laundry' &&
    isRiniShiftTime(state.timeOfDay) && !isStaffOnStrike(state, 'rini', state.day));
}

export function openLaundryShop(laundry: LaundryState): void {
  if (laundry.acceptingOrders) return;
  laundry.acceptingOrders = true;
  laundry.doorOpen = true;
  laundry.nextArrivalSeconds = 5 + Math.random() * 5;
}

/** Hanya antrean yang belum menyerahkan pakaian yang pulang. */
export function closeLaundryShop(laundry: LaundryState): void {
  laundry.acceptingOrders = false;
  laundry.doorOpen = false;
  laundry.nextArrivalSeconds = 0;
  laundry.customers = laundry.customers.filter(c => c.status === 'waiting_pickup' ||
    c.id === laundry.held?.customerId || laundry.machines.some(m => m.customerId === c.id));
}

/** Waktu tutup dan waktu antrean penuh tidak menumpuk kedatangan. */
export function advanceLaundryArrivals(laundry: LaundryState, dt: number, capacity: number): boolean {
  if (!laundry.acceptingOrders || laundry.customers.length >= capacity) return false;
  laundry.nextArrivalSeconds = (laundry.nextArrivalSeconds ?? 5) - dt;
  return laundry.nextArrivalSeconds <= 0;
}
