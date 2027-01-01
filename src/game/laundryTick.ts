import { requestLaundryWa } from './economy/laundryWa.ts';
import { sfx } from '../audio/index.ts';
import {
  trackLaundryJob, freeLaundryMachine, laundryPhaseSeconds, LOW_DETERGENT, needsService, nextLaundryCustomer,
  nextLaundryMachine, recordLaundryDelivery, startLaundryWash, URGENT_SECONDS,
} from './economy/laundryOperations.ts';
import { LAUNDRY_BASIC_LOT, LAUNDRY_LOT } from '../world/laundryBounds.ts';
import type { applyRatingDelta } from '../data/economyConfig.ts';
import { ensureStoryProgress } from '../story/story.ts';
import {
  LAUNDRY_KILAT_ONTIME_TIP,
  applyTenantLaundryReward,
  getLaundrySpawnDelayMultiplier,
  laundryPricePerItem,
} from './economy/laundryService.ts';
import { advanceLaundryArrivals, isRiniOnDuty } from './core/laundryShop.ts';
import { getRiniLaundrySpeedMultiplier } from './core/automationUpgrades.ts';
import { getLaundryQueueCapacity } from './economy/laundryAudit.ts';
import type { GameState, LaundryState } from '../types.ts';
import type { KosWorld } from '../world/KosWorld.ts';

export interface LaundryStaffJobState {
  phase: 'idle' | 'to_cust_deliver' | 'to_cust_pickup' | 'to_machine_load' | 'to_machine_unload' | 'to_dryer';
  pauseTimer: number;
  customerId: string | null;
  customerName: string;
  clothesCount: number;
  machineIdx: number;
}

export interface LaundryTickHost {
  readonly state: GameState;
  readonly world: Pick<KosWorld, 'isLaundryStaffAtTarget' | 'setLaundryStaffTask' | 'syncMachineProgress' | 'syncState'>;
  laundrySyncTimer: number;
  machineFlags?: LaundryTickFlags;
  laundryStaffJob: LaundryStaffJobState;
  ensureLaundry(): LaundryState;
  ensureRisk(): NonNullable<GameState['risk']>;
  isLaundryOpen(): boolean;
  getKosAttractivenessDelayFactor(): number;
  spawnLaundryCustomer(): void;
  clampRating(delta: number, source?: Parameters<typeof applyRatingDelta>[2]): void;
  logBankTx(
    title: string,
    amount: number,
    category: 'sewa' | 'usaha' | 'belanja' | 'perbaikan' | 'lainnya'
  ): void;
  save(): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
}

/** Tick simulasi usaha Laundry (jam buka, antrean pelanggan, mesin cuci/pengering, & staf Mbak Rini). */
export function tickLaundrySystem(host: LaundryTickHost, dt: number): void {
  if (host.state.sideBusiness !== 'laundry') return;
  const laundry = host.ensureLaundry();
  const flags = host.machineFlags ??= { anyWashing: false, needsSync: false, onDuty: false };
  flags.anyWashing = flags.needsSync = false;
  flags.onDuty = isRiniOnDuty(host.state);

  // Periksa hanya saat jam, status staf, atau sesi Laundry berubah.
  const hour = host.state.day * 24 + Math.floor(host.state.timeOfDay);
  if (flags.shop !== laundry || flags.hour !== hour || flags.staffed !== host.state.laundryStaffHired || flags.duty !== flags.onDuty) {
    flags.shop = laundry;
    flags.hour = hour;
    flags.staffed = host.state.laundryStaffHired;
    flags.duty = flags.onDuty;
    const request = requestLaundryWa(host.state);
    if (request) {
      host.toast(`WA Mbak Rini · Izin ${request.laundryPermission === 'open' ? 'buka' : 'tutup'} Laundry`, 'warn');
      host.save();
    }
  }
  advanceLaundryMachines(host, laundry, dt, flags);
  syncLaundryCustomerSpawning(host, laundry, dt);
  tickLaundryStaff(host, laundry, dt, flags);
  trackLaundryJob(laundry, host.laundryStaffJob);
  checkLaundryAlerts(host, laundry);
  refreshLaundryBadges(host, dt, flags);
}

interface LaundryTickFlags {
  shop?: LaundryState;
  hour?: number;
  staffed?: boolean;
  duty?: boolean;
  onDuty: boolean;
  anyWashing: boolean;
  needsSync: boolean;
}

function advanceLaundryMachines(host: LaundryTickHost, laundry: ReturnType<LaundryTickHost['ensureLaundry']>, dt: number, flags: LaundryTickFlags): void {
  // 1. Advance stacked washer (bottom) & dryer (top) progress timers
  const machines = laundry.machines;
  for (let i = 0; i < machines.length; i++) {
    const m = machines[i];
    if (m.status === 'washing') {
      flags.anyWashing = true;
      m.progress += dt / laundryPhaseSeconds(host.state, false, flags.onDuty);
      if (m.progress >= 1) {
        m.progress = 0;
        m.status = 'washed';
        if (!flags.onDuty) sfx.playBell();
        flags.needsSync = true;
      }
    } else if (m.status === 'drying') {
      flags.anyWashing = true;
      m.progress += dt / laundryPhaseSeconds(host.state, true, flags.onDuty);
      if (m.progress >= 1) {
        m.progress = 1;
        m.status = 'done';
        sfx.playLaundryDone();
        host.toast(`Laundry · Mesin ${i + 1} selesai. ${flags.onDuty ? 'Mbak Rini akan mengantar.' : 'Ambil cucian di mesin.'}`);
        flags.needsSync = true;
      }
    }
  }
}

function syncLaundryCustomerSpawning(host: LaundryTickHost, laundry: LaundryState, dt: number): void {
  if (host.isLaundryOpen() && advanceLaundryArrivals(laundry, dt, getLaundryQueueCapacity(host.state))) {
    const weatherMult = getLaundrySpawnDelayMultiplier(host.state.weather);
    laundry.nextArrivalSeconds = (11 + Math.random() * 7) * host.getKosAttractivenessDelayFactor() * weatherMult;
    host.spawnLaundryCustomer();
  }
  // Hitung mundur timer layanan Kilat untuk semua pelanggan aktif (termasuk yang masih diproses setelah jam tutup)
  for (let i = 0; i < laundry.customers.length; i++) {
    const cust = laundry.customers[i];
    if (cust.serviceTier === 'kilat' && typeof cust.deadlineSeconds === 'number' && cust.deadlineSeconds > 0) {
      cust.deadlineSeconds = Math.max(0, cust.deadlineSeconds - dt);
      if (!cust.urgentNotified && cust.deadlineSeconds > 0 && cust.deadlineSeconds <= URGENT_SECONDS) {
        cust.urgentNotified = true;
        host.toast(`Laundry Kilat · ${cust.name} tinggal ${Math.ceil(cust.deadlineSeconds)} detik.`, 'warn');
      }
    }
  }
}

function checkLaundryAlerts(host: LaundryTickHost, l: LaundryState): void {
  const low = !host.state.testMode && (host.state.risk?.laundrySupplies ?? 0) < LOW_DETERGENT;
  if (low && !l.lowStockNotified) host.toast('Deterjen menipis · Isi ulang di HP → Usaha Saya.', 'warn');
  l.lowStockNotified = low;
  let broken = 0;
  for (const m of l.machines) if (needsService(m)) broken++;
  if (broken && !l.serviceNotified) host.toast(`${broken} mesin Laundry perlu servis · Buka panel Laundry → Kelola.`, 'warn');
  l.serviceNotified = broken > 0;
}

function targetMachine(host: LaundryTickHost, idx: number, luxury: boolean, carrying: boolean): void {
  const x = luxury ? LAUNDRY_LOT.machineWorldXs[idx % 3] : LAUNDRY_BASIC_LOT.machineStandX;
  const z = luxury ? LAUNDRY_LOT.machineStandZ : LAUNDRY_BASIC_LOT.machineWorldZs[idx % 3];
  host.world.setLaundryStaffTask(x, z, luxury ? Math.PI : Math.PI / 2, carrying ? 'dirty' : 'none', carrying ? 'nod' : undefined);
}

function targetCustomer(host: LaundryTickHost, idx: number, luxury: boolean, carrying: boolean): void {
  const x = luxury ? LAUNDRY_LOT.centerX - 0.65 + (idx % 3) * 0.8 : LAUNDRY_BASIC_LOT.counterStandX;
  const z = luxury ? LAUNDRY_LOT.centerZ - 0.08 : LAUNDRY_BASIC_LOT.customerWorldZs[idx % 3];
  host.world.setLaundryStaffTask(x, z, luxury ? 0 : -Math.PI / 2, carrying ? 'clean' : 'none', carrying ? 'nod' : undefined);
}

function tickLaundryStaff(host: LaundryTickHost, laundry: ReturnType<LaundryTickHost['ensureLaundry']>, dt: number, flags: LaundryTickFlags): void {
  // 2.5 Realistic physical Laundry Staff (Mbak Rini): walks to customer -> takes dirty basket -> walks to machine -> loads -> unloads clean clothes -> walks back & hands to customer!
  const job = host.laundryStaffJob;
  if (flags.onDuty) {
    const isLux = Boolean(host.state.upgrades.laundry_mewah);
    const homeX = isLux ? LAUNDRY_LOT.staffHomeX : LAUNDRY_BASIC_LOT.staffHomeX;
    const homeZ = isLux ? LAUNDRY_LOT.staffHomeZ : LAUNDRY_BASIC_LOT.staffHomeZ;
    const custFaceYaw = isLux ? 0 : -Math.PI / 2;
    if (!laundry.customers.length && job.phase === 'idle') {
      host.world.setLaundryStaffTask(homeX, homeZ, custFaceYaw, 'none');
      return;
    }
    const staffMult = getRiniLaundrySpeedMultiplier(host.state);
    if (job.pauseTimer > 0) {
      job.pauseTimer -= dt * staffMult;
    } else if (job.phase === 'idle') {
      // Priority 0: Automatically move finished bottom-wash clothes into top dryer when Mbak Rini is hired
      const washedIdx = nextLaundryMachine(laundry, 'washed');
      if (washedIdx >= 0) {
        job.phase = 'to_dryer';
        job.machineIdx = washedIdx;
        job.customerId = laundry.machines[washedIdx].customerId;
        targetMachine(host, washedIdx, isLux, false);
        return;
      }
      // Priority 1: Walk to a finished dryer to pick up clean dry clothes
      const doneIdx = nextLaundryMachine(laundry, 'done');
      const stock = host.state.testMode ? Infinity : host.state.risk?.laundrySupplies ?? 0;
      const prepIdx = nextLaundryMachine(laundry, 'prep_wash', stock);
      if (doneIdx >= 0) {
        const dm = laundry.machines[doneIdx];
        job.phase = 'to_machine_unload';
        job.machineIdx = doneIdx;
        job.customerId = dm.customerId;
        job.customerName = dm.customerName || 'Pelanggan';
        job.clothesCount = dm.clothesCount || 1;
        targetMachine(host, doneIdx, isLux, false);
      } else if (prepIdx >= 0) {
        // Pulihkan reservasi yang tersimpan saat ganti sif, muat ulang atau stok diisi lagi.
        const m = laundry.machines[prepIdx];
        job.phase = 'to_machine_load';
        job.customerId = m.customerId;
        job.customerName = m.customerName;
        job.clothesCount = m.clothesCount;
        job.machineIdx = prepIdx;
        targetMachine(host, prepIdx, isLux, true);
      } else if (host.isLaundryOpen()) {
        const waitIdx = nextLaundryCustomer(laundry, stock, host.state.testMode);
        const idleIdx = freeLaundryMachine(laundry);
        if (waitIdx >= 0 && idleIdx >= 0) {
          const wc = laundry.customers[waitIdx];
          job.phase = 'to_cust_pickup';
          job.customerId = wc.id;
          job.customerName = wc.name;
          job.clothesCount = wc.clothesCount;
          job.machineIdx = idleIdx;
          targetCustomer(host, waitIdx, isLux, false);
        } else {
          // Stand ready behind counter facing customers
          host.world.setLaundryStaffTask(homeX, homeZ, custFaceYaw, 'none');
        }
      } else {
        host.world.setLaundryStaffTask(homeX, homeZ, custFaceYaw, 'none');
      }
    } else if (host.world.isLaundryStaffAtTarget(
      job.phase === 'to_cust_pickup' || job.phase === 'to_cust_deliver' ? job.customerId : null
    )) {
      if (job.phase === 'to_dryer') {
        const m = laundry.machines[job.machineIdx];
        if (m?.status === 'washed' && m.customerId === job.customerId) {
          m.status = 'drying';
          m.progress = 0;
          job.pauseTimer = 0.85;
          sfx.playPlace();
          flags.needsSync = true;
        }
        job.phase = 'idle';
        job.customerId = null;
      } else if (job.phase === 'to_cust_pickup') {
        const cust = laundry.customers.find((c) => c.id === job.customerId && c.status === 'waiting_dropoff');
        const idleIdx = freeLaundryMachine(laundry);
        if (cust && idleIdx >= 0) {
          // Take dirty clothes from customer & carry dirty basket to the washing machine!
          cust.status = 'waiting_pickup';
          cust.machineIndex = idleIdx;
          // Reservasi di state yang ikut tersimpan sekalipun permainan ditutup saat Rini berjalan.
          Object.assign(laundry.machines[idleIdx], {
            status: 'prep_wash', customerId: cust.id, customerName: cust.name, clothesCount: cust.clothesCount,
            progress: 0, hasDetergent: false, hasSoftener: false, stainBonus: false,
          });
          job.machineIdx = idleIdx;
          job.phase = 'to_machine_load';
          job.pauseTimer = 0.45;
          targetMachine(host, idleIdx, isLux, true);
          sfx.playClick();
          flags.needsSync = true;
        } else {
          job.phase = 'idle';
          host.world.setLaundryStaffTask(homeX, homeZ, custFaceYaw, 'none');
        }
      } else if (job.phase === 'to_machine_load') {
        const m = laundry.machines[job.machineIdx];
        if (m?.status === 'prep_wash' && m.customerId === job.customerId) {
          if (!startLaundryWash(laundry, m, host.ensureRisk(), host.state.testMode)) {
            job.phase = 'idle';
            job.customerId = null;
            host.world.setLaundryStaffTask(homeX, homeZ, custFaceYaw, 'none');
            return;
          }
          m.hasSoftener = true;
          sfx.playLaundryWash();
          flags.needsSync = true;
        }
        job.phase = 'idle';
        job.pauseTimer = 0.45;
        host.world.setLaundryStaffTask(homeX, homeZ, custFaceYaw, 'none', 'nod');
      } else if (job.phase === 'to_machine_unload') {
        const m = laundry.machines[job.machineIdx];
        if (m?.status === 'done' && m.customerId === job.customerId) {
          job.customerId = m.customerId;
          job.customerName = m.customerName || job.customerName;
          job.clothesCount = m.clothesCount || job.clothesCount;
          // Tetap terhubung ke mesin hingga benar-benar diserahkan.
          const cIdx = laundry.customers.findIndex((c) => c.id === job.customerId);
          job.phase = 'to_cust_deliver';
          job.pauseTimer = 0.45;
          // Carry clean folded laundry basket back to the customer!
          if (cIdx >= 0) targetCustomer(host, cIdx, isLux, true);
          else host.world.setLaundryStaffTask(homeX, homeZ, custFaceYaw, 'none');
          sfx.playPlace();
          flags.needsSync = true;
        } else {
          job.phase = 'idle';
          host.world.setLaundryStaffTask(homeX, homeZ, 0, 'none');
        }
      } else if (job.phase === 'to_cust_deliver') {
        const cIdx = laundry.customers.findIndex((c) => c.id === job.customerId);
        const m = laundry.machines[job.machineIdx];
        if (cIdx < 0 || m?.status !== 'done' || m.customerId !== job.customerId) {
          job.phase = 'idle';
          job.customerId = null;
          host.world.setLaundryStaffTask(homeX, homeZ, 0, 'none');
          return;
        }
        m.status = 'idle';
        m.progress = 0;
        m.customerId = null;
        m.customerName = '';
        m.clothesCount = 0;
        const deliveredCust = laundry.customers[cIdx];
        const risk = host.ensureRisk();
        const count = job.clothesCount || 1;
        recordLaundryDelivery(laundry, deliveredCust, risk, host.state.testMode);
        const serviceTier = deliveredCust?.serviceTier ?? 'reguler';
        const pricePerItem = laundryPricePerItem(Boolean(host.state.upgrades.laundry_mewah), serviceTier);
        const kilatTip =
          serviceTier === 'kilat' && (deliveredCust?.deadlineSeconds ?? 0) > 0
            ? LAUNDRY_KILAT_ONTIME_TIP
            : 0;
        const revenue = count * pricePerItem + kilatTip;
        const custName = job.customerName || 'Pelanggan';
        const tenantRoomId = deliveredCust?.tenantRoomId;
        laundry.customers.splice(cIdx, 1);

        if (typeof tenantRoomId === 'number') {
          applyTenantLaundryReward(host.state, tenantRoomId);
        }
        laundry.todayRevenue += revenue;
        laundry.totalRevenue += revenue;
        host.state.money += revenue;
        host.state.totalEarned += revenue;
        const sp = ensureStoryProgress(host.state);
        sp.laundryServedCount = (sp.laundryServedCount ?? 0) + 1;
        const tierLabel = serviceTier === 'kilat' ? ' Kilat' : '';
        host.logBankTx(`Laundry${tierLabel} (Mbak Rini): ${custName} (${count} ptg)`, revenue, 'usaha');
        host.clampRating(0.015);
        sfx.playCash();
        host.save();
        job.phase = 'idle';
        job.pauseTimer = 0.5;
        host.world.setLaundryStaffTask(homeX, homeZ, custFaceYaw, 'none', 'wave');
        flags.needsSync = true;
      }
    }
  } else if (job.phase !== 'idle') {
    // Mesin tetap menyimpan cucian saat Juragan mengambil alih di akhir sif.
    job.phase = 'idle';
    job.customerId = null;
    job.pauseTimer = 0;
  }
}

function refreshLaundryBadges(host: LaundryTickHost, dt: number, flags: LaundryTickFlags): void {
  // 3. Periodic 3D badge refresh while washing
  if (flags.anyWashing) {
    host.laundrySyncTimer += dt;
    if (host.laundrySyncTimer >= 0.4) {
      host.laundrySyncTimer = 0;
      if (!flags.needsSync) host.world.syncMachineProgress(host.state);
    }
  }
  if (flags.needsSync) {
    host.world.syncState(host.state);
  }
}

