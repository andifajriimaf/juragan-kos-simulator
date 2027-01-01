import type { GameState, LaundryState, LaundryCustomer, LaundryMachineState, DebtAndRiskState } from '../../types.ts';
import { ECONOMY_CONFIG, hasSuppliesInStock } from '../../data/economyConfig.ts';
import { LAUNDRY_WASH_SECONDS } from '../../data/data.ts';
import { getRiniLaundrySpeedMultiplier } from '../core/automationUpgrades.ts';
import { isRiniOnDuty } from '../core/laundryShop.ts';
import { consumeLaundrySupplies } from './laundryService.ts';

export const LOW_DETERGENT = 8;
export const URGENT_SECONDS = 20;
const maintenance = ECONOMY_CONFIG.maintenance;

export function needsService(machine: LaundryMachineState): boolean {
  return (machine.condition ?? 100) < maintenance.brokenThreshold;
}

export function repairPrice(machine: LaundryMachineState, testMode = false): number {
  if (testMode) return 0;
  const wear = 1 - Math.max(0, machine.condition ?? 100) / 100;
  const ratio = maintenance.repairCostMinRatio + wear * (maintenance.repairCostMaxRatio - maintenance.repairCostMinRatio);
  return Math.round(maintenance.defaultMachineRepairBase * ratio / 1000) * 1000;
}

export function serviceMachine(st: GameState, index: number, quote: number): boolean {
  const l = st.laundry;
  const m = l?.machines[index];
  if (st.sideBusiness !== 'laundry' || !l || !m || (m.condition ?? 100) >= 100 ||
      (m.status !== 'idle' && m.status !== 'prep_wash') ||
      quote !== repairPrice(m, st.testMode) || (quote > 0 && st.money < quote)) return false;
  st.money -= quote;
  l.todayRepairs = (l.todayRepairs ?? 0) + quote;
  m.condition = 100;
  l.serviceNotified = l.machines.some(needsService);
  return true;
}

export function laundryPhaseSeconds(st: GameState, drying: boolean, onDuty = isRiniOnDuty(st)): number {
  const base = LAUNDRY_WASH_SECONDS * (st.upgrades.laundry_mewah ? 0.75 : 1);
  return base * (drying ? 0.56 : 0.62) / (onDuty ? getRiniLaundrySpeedMultiplier(st) : 1);
}

function chargeSupplies(risk: DebtAndRiskState, customer: LaundryCustomer, testMode = false): void {
  if (customer.suppliesUsed) return;
  if (!testMode) risk.laundrySupplies = consumeLaundrySupplies(risk.laundrySupplies ?? 0, customer.clothesCount);
  customer.suppliesUsed = true;
}

export function startLaundryWash(l: LaundryState, machine: LaundryMachineState, risk: DebtAndRiskState, testMode = false): boolean {
  if (machine.status !== 'prep_wash' || needsService(machine)) return false;
  const customer = l.customers.find(c => c.id === machine.customerId);
  if (!customer || !hasSuppliesInStock(risk.laundrySupplies, customer.clothesCount, testMode)) return false;
  chargeSupplies(risk, customer, testMode);
  machine.status = 'washing';
  machine.hasDetergent = true;
  machine.progress = 0;
  return true;
}

// Save lama yang sudah melewati tahap cuci masih membayar bahan saat penyerahan.
export function recordLaundryDelivery(l: LaundryState, customer: LaundryCustomer, risk?: DebtAndRiskState, testMode = false): void {
  if (risk) chargeSupplies(risk, customer, testMode);
  if (customer.serviceTier === 'kilat' && customer.deadlineSeconds === 0) l.todayLate = (l.todayLate ?? 0) + 1;
  l.todayCustomersServed++;
  l.todayClothesWashed += customer.clothesCount;
}

function deadline(c: LaundryCustomer): number {
  return c.serviceTier === 'kilat' && (c.deadlineSeconds ?? 0) > 0 ? c.deadlineSeconds ?? Infinity : Infinity;
}

// Antrean asli tetap pada posisinya di konter. Kilat yang masih bisa tepat waktu didahulukan.
export function nextLaundryCustomer(l: LaundryState, stock: number, testMode = false): number {
  let best = -1;
  for (let i = 0; i < l.customers.length; i++) {
    const c = l.customers[i];
    if (c.status !== 'waiting_dropoff' || !hasSuppliesInStock(stock, c.clothesCount, testMode)) continue;
    if (best < 0 || deadline(c) < deadline(l.customers[best])) best = i;
  }
  return best;
}

export function nextLaundryMachine(l: LaundryState, status: 'prep_wash' | 'done' | 'washed', stock = Infinity): number {
  let best = -1;
  let earliest = Infinity;
  for (let i = 0; i < l.machines.length; i++) {
    const m = l.machines[i];
    if (m.status !== status || !m.customerId || (status === 'prep_wash' && (needsService(m) || m.clothesCount > stock))) continue;
    for (const c of l.customers) {
      if (c.id !== m.customerId) continue;
      const due = deadline(c);
      if (best < 0 || due < earliest) {
        best = i;
        earliest = due;
      }
      break;
    }
  }
  return best;
}

export function freeLaundryMachine(l: LaundryState): number {
  for (let i = 0; i < l.machines.length; i++) {
    const m = l.machines[i];
    if (m.status === 'idle' && !needsService(m)) return i;
  }
  return -1;
}

// Status perjalanan hanya untuk tampilan, jangan simpan pekerjaan sementara ke save.
interface StaffActivity {
  phase: 'idle' | 'to_cust_pickup' | 'to_cust_deliver' | 'to_machine_load' | 'to_machine_unload' | 'to_dryer';
  customerName: string;
  machineIdx: number;
}
const activeJobs = new WeakMap<LaundryState, StaffActivity>();
export function trackLaundryJob(l: LaundryState, job: StaffActivity): void {
  if (activeJobs.get(l) !== job) activeJobs.set(l, job);
}

export function riniCarryingClean(l: LaundryState): boolean {
  return activeJobs.get(l)?.phase === 'to_cust_deliver';
}

export function assignedLaundryMachine(l: LaundryState): number {
  const job = activeJobs.get(l);
  return job && job.phase !== 'idle' && job.phase !== 'to_cust_pickup' ? job.machineIdx : -1;
}

export function riniStatus(st: GameState): string {
  if (!st.laundryStaffHired) return 'Belum direkrut';
  if (!isRiniOnDuty(st)) return 'Tidak bertugas';
  const l = st.laundry;
  const job = l && activeJobs.get(l);
  switch (job?.phase) {
    case 'to_cust_pickup': return `Menerima cucian ${job.customerName}`;
    case 'to_machine_load': return `Mengisi mesin ${job.machineIdx + 1}`;
    case 'to_dryer': return `Memindahkan ke pengering ${job.machineIdx + 1}`;
    case 'to_machine_unload': return `Mengambil cucian mesin ${job.machineIdx + 1}`;
    case 'to_cust_deliver': return `Mengantar ke ${job.customerName}`;
  }
  if (l?.machines.some(m => m.status === 'washing' || m.status === 'drying')) return 'Memantau mesin';
  if (l?.customers.length && !st.testMode && l.customers.some(c =>
    c.status === 'waiting_dropoff' && c.clothesCount > (st.risk?.laundrySupplies ?? 0))) return 'Menunggu deterjen';
  if (l?.machines.length && l.machines.every(needsService)) return 'Menunggu servis';
  return l?.acceptingOrders ? 'Siaga di konter' : 'Bertugas · toko tutup';
}
