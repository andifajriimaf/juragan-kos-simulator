import { sfx } from '../audio';
import { LAUNDRY_CLOSE_HOUR, LAUNDRY_WASH_SECONDS } from '../data/data';
import { LAUNDRY_BASIC_LOT, LAUNDRY_LOT } from '../world/laundryBounds';
import { type applyRatingDelta, hasSuppliesInStock } from '../data/economyConfig';
import { ensureStoryProgress } from '../story/story';
import {
  LAUNDRY_KILAT_ONTIME_TIP,
  applyTenantLaundryReward,
  consumeLaundrySupplies,
  getLaundrySpawnDelayMultiplier,
  laundryPricePerItem,
} from './economy/laundryService';
import { isStaffOnStrike } from './economy/staffSalary';
import { getRiniLaundrySpeedMultiplier } from './core/automationUpgrades';
import type { GameState, LaundryState } from '../types';
import type { KosWorld } from '../world/KosWorld';

export interface LaundryStaffJobState {
  phase: 'idle' | 'to_cust_deliver' | 'to_cust_pickup' | 'to_machine_load' | 'to_machine_unload';
  pauseTimer: number;
  customerId: string | null;
  customerName: string;
  clothesCount: number;
  machineIdx: number;
}

export interface LaundryTickHost {
  readonly state: GameState;
  readonly world: KosWorld;
  laundryNotifiedOpenDay: number;
  laundryNotifiedCloseDay: number;
  laundrySpawnTimer: number;
  laundrySyncTimer: number;
  laundryStaffJob: LaundryStaffJobState;
  ensureLaundry(): LaundryState;
  ensureRisk(): NonNullable<GameState['risk']>;
  isLaundryOpen(): boolean;
  getKosAttractivenessDelayFactor(): number;
  spawnLaundryCustomer(silent?: boolean): void;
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
  const flags: LaundryTickFlags = { anyWashing: false, needsSync: false };

  advanceLaundryMachines(host, laundry, dt, flags);
  syncLaundryCustomerSpawning(host, laundry, dt, flags);
  tickLaundryStaff(host, laundry, dt, flags);
  refreshLaundryBadges(host, dt, flags);
}

interface LaundryTickFlags {
  anyWashing: boolean;
  needsSync: boolean;
}

function advanceLaundryMachines(host: LaundryTickHost, laundry: ReturnType<LaundryTickHost['ensureLaundry']>, dt: number, flags: LaundryTickFlags): void {
  // 1. Advance stacked washer (bottom) & dryer (top) progress timers
  const riniMult =
    !isStaffOnStrike(host.state, 'rini', host.state.day)
      ? getRiniLaundrySpeedMultiplier(host.state)
      : 1;
  laundry.machines.forEach((m) => {
    if (m.status === 'washing') {
      flags.anyWashing = true;
      const washDuration = (host.state.upgrades.laundry_mewah ? LAUNDRY_WASH_SECONDS * 0.75 : LAUNDRY_WASH_SECONDS) * 0.62;
      m.progress += (dt * riniMult) / washDuration;
      if (m.progress >= 1) {
        m.progress = 0;
        m.status = 'washed';
        flags.needsSync = true;
      }
    } else if (m.status === 'drying') {
      flags.anyWashing = true;
      const dryDuration = (host.state.upgrades.laundry_mewah ? LAUNDRY_WASH_SECONDS * 0.75 : LAUNDRY_WASH_SECONDS) * 0.56;
      m.progress += (dt * riniMult) / dryDuration;
      if (m.progress >= 1) {
        m.progress = 1;
        m.status = 'done';
        sfx.playLaundryDone();
        flags.needsSync = true;
      }
    }
  });
}

function syncLaundryCustomerSpawning(host: LaundryTickHost, laundry: ReturnType<LaundryTickHost['ensureLaundry']>, dt: number, flags: LaundryTickFlags): void {
  // 2. Spawn customers during operating hours 08:00 - 18:00 (notify ONLY on open & close!)
  if (host.isLaundryOpen()) {
    if (host.laundryNotifiedOpenDay !== host.state.day) {
      host.laundryNotifiedOpenDay = host.state.day;
      host.toast('Laundry buka (08:00)! Semua pendapatan otomatis tercatat di Bank.');
    }
    if (laundry.customers.length < 3) {
      host.laundrySpawnTimer -= dt;
      if (host.laundrySpawnTimer <= 0) {
        host.spawnLaundryCustomer();
        const weatherMult = getLaundrySpawnDelayMultiplier(host.state.weather);
        host.laundrySpawnTimer = (11 + Math.random() * 7) * host.getKosAttractivenessDelayFactor() * weatherMult;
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
    if (host.laundryStaffJob.phase !== 'idle' && host.laundryStaffJob.customerId) {
      activeCustomerIds.add(host.laundryStaffJob.customerId);
    }
    const beforeCount = laundry.customers.length;
    laundry.customers = laundry.customers.filter((c) => activeCustomerIds.has(c.id));
    if (laundry.customers.length !== beforeCount) {
      flags.needsSync = true;
    }
    if (host.state.timeOfDay >= LAUNDRY_CLOSE_HOUR && host.laundryNotifiedCloseDay !== host.state.day) {
      host.laundryNotifiedCloseDay = host.state.day;
      if (activeCustomerIds.size > 0) {
        host.toast('Laundry tutup order baru (18:00) — selesaikan cucian yang sedang berjalan ya!', 'warn');
      } else {
        host.toast('Laundry tutup (18:00) — omzet hari ini tercatat di HP → m-Banking.', 'warn');
      }
    }
  }
  // Hitung mundur timer layanan Kilat untuk semua pelanggan aktif (termasuk yang masih diproses setelah jam tutup)
  for (let i = 0; i < laundry.customers.length; i++) {
    const cust = laundry.customers[i];
    if (cust.serviceTier === 'kilat' && typeof cust.deadlineSeconds === 'number' && cust.deadlineSeconds > 0) {
      cust.deadlineSeconds = Math.max(0, cust.deadlineSeconds - dt);
    }
  }
}

function tickLaundryStaff(host: LaundryTickHost, laundry: ReturnType<LaundryTickHost['ensureLaundry']>, dt: number, flags: LaundryTickFlags): void {
  // 2.5 Realistic physical Laundry Staff (Mbak Rini): walks to customer -> takes dirty basket -> walks to machine -> loads -> unloads clean clothes -> walks back & hands to customer!
  if (host.state.laundryStaffHired && !isStaffOnStrike(host.state, 'rini', host.state.day)) {
    const isLux = Boolean(host.state.upgrades.laundry_mewah);
    const homeX = isLux ? LAUNDRY_LOT.staffHomeX : LAUNDRY_BASIC_LOT.staffHomeX;
    const homeZ = isLux ? LAUNDRY_LOT.staffHomeZ : LAUNDRY_BASIC_LOT.staffHomeZ;
    const custFaceYaw = isLux ? 0 : -Math.PI / 2;
    const machFaceYaw = isLux ? Math.PI : Math.PI / 2;
    const getMachPos = (idx: number): [number, number] =>
      isLux
        ? [LAUNDRY_LOT.machineWorldXs[idx % 3], LAUNDRY_LOT.machineStandZ]
        : [LAUNDRY_BASIC_LOT.machineStandX, LAUNDRY_BASIC_LOT.machineWorldZs[idx % 3]];
    const getCustPos = (idx: number): [number, number] =>
      isLux
        ? [
            [LAUNDRY_LOT.centerX - 0.65, LAUNDRY_LOT.centerX + 0.15, LAUNDRY_LOT.centerX + 0.95][idx % 3],
            LAUNDRY_LOT.centerZ - 0.08,
          ]
        : [LAUNDRY_BASIC_LOT.counterStandX, LAUNDRY_BASIC_LOT.customerWorldZs[idx % 3]];
    const job = host.laundryStaffJob;
    const staffMult = getRiniLaundrySpeedMultiplier(host.state);
    if (job.pauseTimer > 0) {
      job.pauseTimer -= dt * staffMult;
    } else if (job.phase === 'idle') {
      // Priority 0: Automatically move finished bottom-wash clothes into top dryer when Mbak Rini is hired
      const washedIdx = laundry.machines.findIndex((m) => m.status === 'washed' && m.customerId);
      if (washedIdx >= 0) {
        laundry.machines[washedIdx].status = 'drying';
        laundry.machines[washedIdx].progress = 0;
        sfx.playPlace();
        flags.needsSync = true;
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
        const [mx, mz] = getMachPos(doneIdx);
        host.world.setLaundryStaffTask(mx, mz, machFaceYaw, 'none');
      } else if (host.isLaundryOpen()) {
        // Priority 2: Walk to a waiting customer at the counter to collect dirty laundry
        const risk = host.ensureRisk();
        const waitIdx = laundry.customers.findIndex(
          (c) => c.status === 'waiting_dropoff' && (host.state.testMode || (risk.laundrySupplies ?? 0) >= c.clothesCount)
        );
        const idleIdx = laundry.machines.findIndex((m) => m.status === 'idle');
        if (waitIdx >= 0 && idleIdx >= 0) {
          const wc = laundry.customers[waitIdx];
          job.phase = 'to_cust_pickup';
          job.customerId = wc.id;
          job.customerName = wc.name;
          job.clothesCount = wc.clothesCount;
          job.machineIdx = idleIdx;
          const [cx, cz] = getCustPos(waitIdx);
          host.world.setLaundryStaffTask(cx, cz, custFaceYaw, 'none');
        } else {
          // Stand ready behind counter facing customers
          host.world.setLaundryStaffTask(homeX, homeZ, custFaceYaw, 'none');
        }
      } else {
        host.world.setLaundryStaffTask(homeX, homeZ, custFaceYaw, 'none');
      }
    } else if (host.world.isLaundryStaffAtTarget()) {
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
          const [mx, mz] = getMachPos(idleIdx);
          host.world.setLaundryStaffTask(mx, mz, machFaceYaw, 'dirty', 'nod');
          sfx.playClick();
          flags.needsSync = true;
        } else {
          job.phase = 'idle';
          host.world.setLaundryStaffTask(homeX, homeZ, custFaceYaw, 'none');
        }
      } else if (job.phase === 'to_machine_load') {
        const m = laundry.machines[job.machineIdx];
        if (m && m.status === 'idle') {
          // Staf juga butuh deterjen — kalau habis, dia menunggu stok diisi dulu.
          const needSoap = job.clothesCount || 1;
          const soapRisk = host.ensureRisk();
          if (!hasSuppliesInStock(soapRisk.laundrySupplies, needSoap, host.state.testMode)) {
            job.phase = 'idle';
            job.customerId = null;
            host.world.setLaundryStaffTask(homeX, homeZ, custFaceYaw, 'none');
            host.toast(`Deterjen habis (butuh ${needSoap} pcs)! Staf Laundry menunggu stok diisi lewat HP.`, 'warn');
            flags.needsSync = true;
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
          flags.needsSync = true;
        }
        job.phase = 'idle';
        job.pauseTimer = 0.45;
        host.world.setLaundryStaffTask(homeX, homeZ, custFaceYaw, 'none', 'nod');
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
          const [tx, tz] = cIdx >= 0 ? getCustPos(cIdx) : [homeX, homeZ];
          job.phase = 'to_cust_deliver';
          job.pauseTimer = 0.45;
          // Carry clean folded laundry basket back to the customer!
          host.world.setLaundryStaffTask(tx, tz, custFaceYaw, 'clean', 'nod');
          sfx.playPlace();
          flags.needsSync = true;
        } else {
          job.phase = 'idle';
          host.world.setLaundryStaffTask(homeX, homeZ, 0, 'none');
        }
      } else if (job.phase === 'to_cust_deliver') {
        const cIdx = laundry.customers.findIndex((c) => c.id === job.customerId);
        if (cIdx < 0) {
          job.phase = 'idle';
          job.customerId = null;
          host.world.setLaundryStaffTask(homeX, homeZ, 0, 'none');
          return;
        }
        const deliveredCust = laundry.customers[cIdx];
        const risk = host.ensureRisk();
        const count = job.clothesCount || 1;
        if (!host.state.testMode) {
          risk.laundrySupplies = consumeLaundrySupplies(risk.laundrySupplies ?? 0, count);
        }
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
        laundry.todayCustomersServed += 1;
        laundry.todayClothesWashed += count;
        laundry.todayRevenue += revenue;
        laundry.totalRevenue += revenue;
        host.state.money += revenue;
        host.state.totalEarned += revenue;
        const sp = ensureStoryProgress(host.state);
        sp.laundryServedCount = (sp.laundryServedCount ?? 0) + 1;
        const tierLabel = serviceTier === 'kilat' ? ' Kilat' : '';
        host.logBankTx(`Laundry${tierLabel} (Mbak Rini): ${custName} (${count} ptg)`, revenue, 'usaha');
        host.clampRating(0.015);
        host.save();
        job.phase = 'idle';
        job.pauseTimer = 0.5;
        host.world.setLaundryStaffTask(homeX, homeZ, 0, 'none', 'wave');
        flags.needsSync = true;
      }
    }
  }
}

function refreshLaundryBadges(host: LaundryTickHost, dt: number, flags: LaundryTickFlags): void {
  // 3. Periodic 3D badge refresh while washing
  if (flags.anyWashing) {
    host.laundrySyncTimer += dt;
    if (host.laundrySyncTimer >= 0.4) {
      host.laundrySyncTimer = 0;
      flags.needsSync = true;
    }
  }
  if (flags.needsSync) {
    host.world.syncState(host.state);
  }
}

/** Mesin cuci/pengering yang sedang berjalan → snapshot bar progres HUD (label + sisa waktu). */
export function fillActiveLaundryActivity(
  state: GameState,
  out: { active: boolean; label: string; pct: number; remainingSec: number }
): void {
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

