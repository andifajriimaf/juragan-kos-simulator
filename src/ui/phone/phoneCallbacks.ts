import { answerInvitation } from '../../game/tenant/courtyard.ts';
import { selectPath } from '../../story/legacy.ts';
// Callback aplikasi HP Juragan (WA, Toko, Staf, Tanaman, Pinjaman, Tema, Tugas).
// Dipindah dari `main.ts` supaya orkestrator tidak lagi memegang aturan bisnis HP.
// Teks, harga, urutan cek, dan angka TIDAK diubah — hanya sumber `this` diganti host.

import { inviteAlumni } from '../../game/tenant/kosLife.ts';
import type { FurnitureType, GameState, KosThemeId, RoomState, StaffId, WallPaintId, YardDecorId, DailyTaskFocusId, EndgameGoalId } from '../../types.ts';
import { identities, isIdentity } from '../../game/core/kosIdentity.ts';
import { fundProject } from '../../game/core/villageProjects.ts';
import { answerLaundryWa } from '../../game/economy/laundryWa.ts';
import type { PhoneCallbacks } from './JuraganPhoneUI.ts';
import type { FastTravelTargetId } from '../../game/core/kosMap.ts';
import type { DailyTaskId } from '../../game/core/dailyTaskList.ts';
import { chooseWeeklyAlternative } from '../../game/core/weeklyChallengeRules.ts';
import { getDailyTaskFocusOption, setDailyTaskFocus } from '../../game/core/dailyTaskVariety.ts';
import {
  buyStaffAutomation,
  buyToolUpgrade,
  STAFF_AUTOMATION_CATALOG,
  TOOL_UPGRADE_CATALOG,
} from '../../game/core/automationUpgrades.ts';
import {
  computeOnlinePrice,
  hasPendingOnlineOrder,
  orderFurnitureOnline,
  orderPlantOnline,
} from '../../game/sideZone/marketRules.ts';
import { sfx } from '../../audio/index.ts';
import { buyWeekendFleaMarketOffer } from '../../game/economy/fleaMarket.ts';
import {
  EXTERIOR_PAINT_CATALOG,
  FURNITURE_CATALOG,
  GLOBAL_UPGRADES,
  formatRp as formatRupiah,
  getWallPaint,
} from '../../data/data.ts';
import {
  blockBFloor2MissingRequirements,
  blockBMissingRequirements,
  canBuildBlockBFloor2,
  canBuildFloor2,
  canBuildLift,
  canBuyFasadMewah,
  canBuyRakSepatu,
  canBuyTamanMewah,
  canBuyWifiPro,
  canHireKosGuard,
  canOpenBlockB,
  canUpgradeLaundryMewah,
  fasadMewahMissingRequirements,
  floor2MissingRequirements,
  isBuildingPainted,
  isHiddenUpgrade,
  kosGuardMissingRequirements,
  laundryMewahMissingRequirements,
  liftMissingRequirements,
  rakSepatuMissingRequirements,
  wifiProMissingRequirements,
} from '../../game/progressionRules.ts';
import { applyGlobalUpgradeRentAdjustment, applyRoomUpgradeRentAdjustment, resolveRentNegotiation } from '../../game/economy/rentUpgrade.ts';
import { getContractPeriodText } from '../../game/economy/rentContracts.ts';
import { shouldGuardBuyBedFirst } from '../../game/core/qaResilience.ts';
import { syncPhoneBadgeSeen } from '../../game/core/phoneBadge.ts';
import { createRoom } from '../../game/save/saveState.ts';
import { startSomad } from '../../story/somad.ts';
import { ensureStoryProgress, getCurrentPlayerLevel } from '../../story/story.ts';
import { ACHIEVEMENTS } from '../../story/achievements.ts';
import {
  BILLING_CYCLE_DAYS,
  ECONOMY_CONFIG,
  computeMinInstallment,
  getRatingTierInfo,
  loanBalanceAfterBorrow,
  nextRentBillDay,
} from '../../data/economyConfig.ts';
import { supplyPackCost } from '../../game/economy/supplyService.ts';
import { markWhatsAppThreadRead } from './whatsAppTab.ts';
import {
  applyEmergencyAdvanceRent,
  getEmergencyDailyRentOffer,
  getEmergencySellOffer,
} from '../../game/economy/cashRecoveryPlan.ts';
import {
  cancelInvestmentGoal,
  depositInvestmentGoal,
  getActiveInvestmentGoal,
  startInvestmentGoal,
} from '../../game/economy/lateGameInvestment.ts';
import {
  applyRoomRentDeltaAction,
  bulkInstallRoomStockAction,
  bulkMaintainRoomsAction,
  fixRoomLampAction,
  installFurnitureStockAction,
  repairRoomFurnitureAction,
  setRoomsMarkupAction,
  type RoomsActionHost,
} from '../modals/roomsModal.ts';

type Tenant = NonNullable<RoomState['tenant']>;
type RatingSource = 'routine' | 'upgrade' | 'story' | 'cleanliness' | 'satisfaction';
type BankCategory = 'sewa' | 'usaha' | 'belanja' | 'perbaikan' | 'lainnya';

/** Kemampuan orkestrator yang dipakai callback HP (antarmuka sempit, pola host-interface). */
export interface PhoneCallbacksHost {
  openPhoneSettings?(): void;
  phoneNotices?: PhoneCallbacks['phoneNotices'];
  markWaNoticesRead(roomId: number, hasUnreadWa: boolean): void;
  readonly state: GameState;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  clampRating(delta: number, source?: RatingSource): void;
  logBankTx(title: string, amount: number, category: BankCategory): void;
  syncAndSave(): void;
  save(): void;
  updateHUD(): void;
  ensureRisk(): NonNullable<GameState['risk']>;
  ensureDailyChores(): NonNullable<GameState['dailyChores']>;
  adjustTenantSatisfaction(t: Tenant, delta: number): void;
  adjustReputation(delta: number): void;
  portraitImageForTenant(t: { name: string; archetypeLabel?: string; shirtColor?: number; skinColor?: number }): string;

  // Aplikasi HP
  closePhone(): void;
  refreshPhone(): void;
  renderPhone(): void;
  openPhone(tab: 'home' | 'wa' | 'calendar' | 'tugas' | 'peta' | 'billing' | 'bank' | 'shop' | 'renovasi' | 'staf' | 'rival'): void;
  openRoomsModal(roomId?: number): void;
  /** Buka modal Tata Furnitur kamar dari aplikasi Kamar Kos di layar HP. */
  openRoomsLayoutModal(roomIdx: number): void;
  fastTravelTo?(targetId: FastTravelTargetId): void;
  /** Masuk ke Rumah Juragan (Kamar Pemilik) dari pin Peta Kos. */
  enterOwnerRoom?(): void;
  openTenantModal(roomIndex: number): void;
  openAdoptPetModal(kind: 'cat' | 'dog', price: number): void;
  openLaundryPanelModal(): void;
  openSideBusinessModal(): void;
  setModalOpen(open: boolean): void;
  setControlsEnabled(enabled: boolean): void;
  checkExpansionReminders(): void;

  // Dunia & pemain
  playerPos(): { x: number; z: number };
  playPlayerGesture(gesture: 'celebrate', duration?: number): void;
  spawnPlayerFeedback(kind: 'cash'): void;
  performYardChore(): void;
  startCarryingPlant(kind: 'bonsai' | 'maple'): void;
  triggerExpansionConstruction(kind: string, label: string, duration?: number): void;
  triggerRenovationSpot(
    label: string,
    x: number,
    y: number,
    z: number,
    colorHex?: number,
    duration?: number
  ): void;
  triggerRouterInstall(label: string): void;
  ensureRoomsAligned(): void;

  // Alur lain yang tetap tinggal di orkestrator
  resolvePaidComplaint(roomIndex: number): void;
  claimWishReward(roomIndex: number): void;
  sendRentReminderWa(roomIndex: number): void;
  handleBuDewiWaAction(roomIndex: number, action: 'accept' | 'decline' | 'cancel'): void;
  notifyDoorPackageWa(): void;
  buyOrEquipKosTheme(themeId: KosThemeId): void;
  buyYardDecor(decorId: YardDecorId): void;
  claimWeeklyChallenge(): void;
  // P4-05: klaim hadiah tantangan aktivitas harian late game.
  claimDailyTaskChallenge?(): void;
  /** P4-21/22: klaim hadiah target akhir (setelah fasilitas lengkap / pasca level maksimal). */
  claimEndgameGoal?(id: EndgameGoalId): void;
  openFestivalToday?(): void;
  fulfillCommunityOrder?(): void;
  claimAlbumMilestone?(milestoneId: 'half' | 'full'): void;
  payLebaranThr(): void;
  maybeShowBab6Ending(): void;
  hireLaundryStaff(): void;
  negotiateStaffSalary(id: StaffId, offer: number): void;
  payStaffArrears(): void;
  upgradeBag(): void;
}

/** Ketuk baris Tugas Harian: langsung kerjakan atau arahkan ke lokasinya. */
function handleDailyTaskTap(host: PhoneCallbacksHost, taskId: DailyTaskId): void {
  const st = host.state;
  const chores = host.ensureDailyChores();
  if (taskId === 'sweep') {
    if (chores.sweptMorning) {
      sfx.playClick();
      host.toast('Sapu halaman pagi sudah beres hari ini ✓');
      return;
    }
    if (st.timeOfDay >= 14) {
      sfx.playAlert();
      host.toast('Sapu halaman dikerjakan pagi (sebelum 14.00) — besok pagi ya!', 'warn');
      return;
    }
    host.closePhone();
    host.performYardChore();
    return;
  }
  if (taskId === 'water') {
    if (chores.wateredAfternoon) {
      sfx.playClick();
      host.toast('Siram tanaman & rapikan teras sore sudah beres hari ini ✓');
      return;
    }
    if (st.timeOfDay < 14) {
      sfx.playAlert();
      host.toast('Siram tanaman & rapikan teras bisa dikerjakan sore (mulai 14.00).', 'warn');
      return;
    }
    host.closePhone();
    host.performYardChore();
    return;
  }
  // Antar paket Ojol/COD ke kamar penghuni.
  if (chores.codDelivered) {
    sfx.playClick();
    host.toast('Paket COD hari ini sudah diantar ✓');
    return;
  }
  const order = st.ojolOrder;
  if (!order || !order.active) {
    sfx.playAlert();
    host.toast('Belum ada paket Ojol/COD buat diantar hari ini.', 'warn');
    return;
  }
  const room = st.rooms[order.roomIndex];
  if (!order.pickedUp) {
    host.closePhone();
    sfx.playClick();
    host.toast(
      `Ambil dulu paket ${order.itemLabel} di gerbang depan, lalu antar ke Kamar ${room?.id ?? order.roomIndex + 101}.`,
      'warn'
    );
    return;
  }
  if (order.placedAtDoor) {
    host.openPhone('wa');
    return;
  }
  host.closePhone();
  if (room?.tenant) host.openTenantModal(order.roomIndex);
  else host.toast(`Antar ${order.itemLabel} ke Kamar ${room?.id ?? order.roomIndex + 101}.`, 'warn');
}

function phoneWaCallbacks(host: PhoneCallbacksHost): Partial<PhoneCallbacks> {
  return {
    onResolvePaidComplaint: (roomIdx) => host.resolvePaidComplaint(roomIdx),
    onClaimWishReward: (roomIdx) => host.claimWishReward(roomIdx),
    phoneNotices: host.phoneNotices,
    onSettings: () => { host.closePhone(); host.openPhoneSettings?.(); },
    onOpenShop: () => host.openPhone('shop'),
    onSendRentReminder: (roomIdx) => host.sendRentReminderWa(roomIdx),
    onResolveRentNegotiation: (roomIdx, decision) => {
      const room = host.state.rooms[roomIdx];
      const avatar = room?.tenant ? host.portraitImageForTenant(room.tenant) : '';
      const res = resolveRentNegotiation(host.state, roomIdx, decision, avatar);
      if (!res.ok) return;
      sfx.playClick();
      if (res.toastText) {
        host.toast(res.toastText, res.outcome === 'will_move_out' ? 'warn' : 'ok');
      }
      host.syncAndSave();
      host.refreshPhone();
    },
    onBuDewiWaAction: (roomIdx, action) => host.handleBuDewiWaAction(roomIdx, action),
    onLaundryPermission: (id, allow) => {
      if (answerLaundryWa(host.state, id, allow)) {
        syncPhoneBadgeSeen(host.state);
        host.syncAndSave();
        if (allow) host.toast(host.state.laundry?.acceptingOrders ? 'Mbak Rini sudah membuka Laundry.' : 'Mbak Rini sudah menutup Laundry.');
      }
      host.renderPhone();
    },
    onQuickReplyWa: (msgId, replyText) => {
      const msg = (host.state.whatsappMessages || []).find((m) => m.id === msgId);
      if (!msg || msg.replyText || msg.laundryPermission) return;
      msg.replyText = replyText;
      msg.read = true;
      syncPhoneBadgeSeen(host.state);
      const room = msg.roomIndex >= 0 ? host.state.rooms[msg.roomIndex] : undefined;
      if (room?.tenant && room.tenant.name === msg.senderName) {
        host.adjustTenantSatisfaction(room.tenant, 1);
      }
      sfx.playClick();
      host.toast(`Balasan WA ke ${msg.senderName} terkirim ✓✓`, 'ok');
      host.save();
      host.updateHUD();
      host.renderPhone();
    },
    onNotifyDoorPackage: () => host.notifyDoorPackageWa(),
    onMarkWaRead: (threadKey?: string) => {
      if (threadKey) {
        const read = markWhatsAppThreadRead(host.state, threadKey);
        if (read) host.markWaNoticesRead(read.roomId, read.hasUnreadWa);
        syncPhoneBadgeSeen(host.state);
      } else {
        const spWa = ensureStoryProgress(host.state);
        spWa.waOpenedCount = (spWa.waOpenedCount ?? 0) + 1;
      }
      host.updateHUD();
      host.save();
    },
  };
}

/** P4-03: pilih fokus target aktivitas harian sesuai strategi pemain (gratis, bisa diganti). */
function handleSelectDailyTaskFocus(host: PhoneCallbacksHost, focusId: DailyTaskFocusId): void {
  if (!setDailyTaskFocus(host.state, focusId)) return;
  const opt = getDailyTaskFocusOption(focusId);
  sfx.playClick();
  host.toast(
    opt.id === 'seimbang'
      ? '⚖️ Fokus harian: Seimbang (tanpa bonus fokus)'
      : `🎯 Fokus harian: ${opt.label} — ${opt.hint}`
  );
  host.syncAndSave();
  host.refreshPhone();
}

function phoneTaskCallbacks(host: PhoneCallbacksHost): Partial<PhoneCallbacks> {
  return {
    onTapDailyTask: (taskId) => handleDailyTaskTap(host, taskId),
    onSelectDailyTaskFocus: (focusId) => handleSelectDailyTaskFocus(host, focusId),
    onClaimDailyTaskChallenge: () => host.claimDailyTaskChallenge?.(),
    onLegacyPath: (id) => {
      if (selectPath(host.state, id)) host.syncAndSave();
    },
    onClaimEndgameGoal: (id) => host.claimEndgameGoal?.(id),
  };
}

/** Aksi aplikasi Kamar Kos di layar HP (atur tarif, pasang furnitur, servis, ganti lampu). */
function phoneRoomsCallbacks(host: PhoneCallbacksHost): Partial<PhoneCallbacks> {
  const actionHost: RoomsActionHost = {
    currentState: () => host.state,
    toast: (msg, variant) => host.toast(msg, variant),
    ensureRisk: () => host.ensureRisk(),
    adjustTenantSatisfaction: (t, delta) => host.adjustTenantSatisfaction(t, delta),
    clampRating: (delta) => host.clampRating(delta),
    syncAndSave: () => host.syncAndSave(),
  };
  return {
    onVillageFund: (target) => {
      const project = fundProject(host.state, target);
      if (!project) {
        host.toast('Cek kembali saldo dan tahap pembangunan RT 04.', 'warn');
        return;
      }
      host.logBankTx('Patungan RT 04 · ' + project.title, -project.price, 'belanja');
      host.syncAndSave();
      host.toast('Pak RT Hendra · Terima kasih, Juragan! ' + project.title + ' selesai.');
    },
    onRoomsMarkup: (nextPct) => setRoomsMarkupAction(actionHost, nextPct),
    onRoomsRentDelta: (roomIdx, step) => applyRoomRentDeltaAction(actionHost, roomIdx, step),
    onRoomsInstall: (roomIdx, ft) => installFurnitureStockAction(actionHost, roomIdx, ft),
    onRoomsRepair: (roomIdx, ft) => repairRoomFurnitureAction(actionHost, roomIdx, ft),
    onRoomsFixLamp: (roomIdx) => fixRoomLampAction(actionHost, roomIdx),
    onRoomsLayout: (roomIdx) => host.openRoomsLayoutModal(roomIdx),
    onRoomsBulkMaintain: () => bulkMaintainRoomsAction(actionHost),
    onRoomsBulkInstall: () => bulkInstallRoomStockAction(actionHost),
  };
}

function phoneShopCallbacks(host: PhoneCallbacksHost): Partial<PhoneCallbacks> {
  return {
    onBuyPaint: (roomIdx, pid) => {
      const paint = getWallPaint(pid);
      const room = host.state.rooms[roomIdx];
      if (room && room.wallPaint !== pid && host.state.money >= paint.price) {
        if (shouldGuardBuyBedFirst(host.state, paint.price, false)) {
          sfx.playAlert();
          host.toast('Simpan modal untuk beli Kasur dulu ya Juragan, supaya kamar pertama bisa langsung disewa!', 'warn');
          return;
        }
        host.state.money -= paint.price;
        room.wallPaint = pid;
        if (pid !== 'krem') host.clampRating(0.15);
        if (paint.price > 0) host.logBankTx(`Cat ${paint.name} (K.${room.id})`, -paint.price, 'belanja');
        sfx.playPlace();
        const rentRes = applyRoomUpgradeRentAdjustment(host.state, roomIdx, `Cat ${paint.name}`, {
          wallPaint: pid,
          avatarUrl: room.tenant ? host.portraitImageForTenant(room.tenant) : '',
        });
        host.toast(rentRes.toastText ?? `Kamar ${room.id} dicat ${paint.name}!`);
        host.syncAndSave();
        host.refreshPhone();
      }
    },
    onInstallStock: (roomIdx, id) => {
      const item = FURNITURE_CATALOG.find((c) => c.id === id);
      const room = host.state.rooms[roomIdx];
      if (item && room && !room.furniture[id] && (host.state.inventory[id] ?? 0) > 0) {
        host.state.inventory[id] -= 1;
        room.furniture[id] = true;
        host.clampRating(item.ratingBonus);
        sfx.playPlace();
        const rentRes = applyRoomUpgradeRentAdjustment(host.state, roomIdx, item.name, {
          furnitureId: id,
          avatarUrl: room.tenant ? host.portraitImageForTenant(room.tenant) : '',
        });
        host.toast(
          rentRes.toastText ??
            `${item.name} terpasang di K.${room.id}! Sewa ${formatRupiah(rentRes.newRent)}/${getContractPeriodText(room.tenant?.contractType)}.`
        );
        host.syncAndSave();
        host.refreshPhone();
      }
    },
    onBuyFleaMarketOffer: (roomIdx, offerId) => {
      const res = buyWeekendFleaMarketOffer(host.state, offerId, roomIdx);
      if (!res.ok || !res.offer) {
        sfx.playAlert();
        host.toast(res.reason || 'Gagal membeli barang Pasar Loak.', 'warn');
        return;
      }
      sfx.playCash();
      host.logBankTx(
        `Pasar Loak RT 04: ${res.offer.name}${res.roomId ? ` (K.${res.roomId})` : ''}`,
        -res.pricePaid,
        'belanja'
      );
      host.toast(
        res.offer.kind === 'furniture'
          ? `🏷️ ${res.offer.name} terpasang di K.${res.roomId} (kondisi ${res.offer.conditionPct}%, hemat ${res.offer.discountPct}%)!`
          : `🏷️ Dekorasi kolektor ${res.offer.name} berhasil dibeli (diskon ${res.offer.discountPct}%)!`
      );
      host.syncAndSave();
      host.renderPhone();
    },
    onBuyFurniture: (roomIdx, id, mode) => {
      const item = FURNITURE_CATALOG.find((c) => c.id === id);
      const room = host.state.rooms[roomIdx];
      if (!item || !room || room.furniture[id]) return;
      if (hasPendingOnlineOrder(host.state, 'furniture', id, roomIdx)) {
        host.toast(`📦 ${item.name} untuk K.${room.id} sudah dipesan online — kurir antar besok pagi!`, 'warn');
        return;
      }
      const quote = computeOnlinePrice(item.price, mode);
      if (!host.state.testMode && host.state.money < quote.totalPrice) {
        sfx.playAlert();
        host.toast(
          `Saldo kurang! Pesan online ${item.name} butuh ${formatRupiah(quote.totalPrice)} (termasuk ongkir).`,
          'warn'
        );
        return;
      }
      if (!host.state.testMode && (id === 'ac' || id === 'kasur_mewah')) {
        const req = room.tenant?.complaint;
        const hasMatchingReq = Boolean(req && !req.resolved && req.kind === id);
        const prospect = host.state.prospectiveTenant;
        const wantedByProspect = Boolean(
          prospect &&
            !room.tenant &&
            ((id === 'ac' && (prospect.needsAC || prospect.preferredFurniture.includes('ac'))) ||
              (id === 'kasur_mewah' && prospect.preferredFurniture.includes('kasur_mewah')))
        );
        if (!hasMatchingReq && !wantedByProspect) {
          sfx.playAlert();
          host.toast(
            `${item.name} hanya bisa dipesan saat penghuni kamar ini memintanya lewat WA (setelah lantai terisi penuh).`,
            'warn'
          );
          return;
        }
      }
      const isBed = id === 'kasur' || id === 'kasur_mewah';
      if (shouldGuardBuyBedFirst(host.state, quote.totalPrice, isBed)) {
        sfx.playAlert();
        host.toast('Simpan modal untuk beli Kasur dulu ya Juragan, supaya kamar pertama bisa langsung disewa!', 'warn');
        return;
      }
      const orderRes = orderFurnitureOnline(host.state, id, 1, roomIdx, mode);
      if (!orderRes.ok) {
        sfx.playAlert();
        host.toast(orderRes.reason ?? 'Gagal memesan barang.', 'warn');
        return;
      }
      if ((orderRes.totalPrice ?? 0) > 0) {
        host.logBankTx(
          `Pesan Online ${item.name} (${mode === 'instant' ? 'Instan' : 'Reguler'})`,
          -(orderRes.totalPrice ?? 0),
          'belanja'
        );
      }
      sfx.playCash();
      host.toast(
        `📦 ${item.name} · ${formatRupiah(orderRes.totalPrice ?? 0)} · ${mode === 'instant' ? 'Sudah masuk gudang!' : 'Tiba besok pagi.'}`
      );
      host.syncAndSave();
      host.refreshPhone();
    },
    onBuyExteriorPaint: (paintId) => {
      const paint = EXTERIOR_PAINT_CATALOG.find((p) => p.id === paintId);
      if (!paint) return;
      if ((host.state.exteriorPaint || 'default') === paintId) return;
      if (host.state.money < paint.price) {
        sfx.playAlert();
        host.toast(`Saldo belum cukup untuk cat luar ${paint.name} (${formatRupiah(paint.price)}).`, 'warn');
        return;
      }
      const wasUncleaned = !isBuildingPainted(host.state);
      if (paint.price > 0) {
        host.state.money -= paint.price;
        host.logBankTx(`Cat Luar Kos: ${paint.name}`, -paint.price, 'belanja');
      }
      host.state.exteriorPaint = paintId;
      host.clampRating(0.08);
      host.syncAndSave();
      host.closePhone();
      if (wasUncleaned && paintId !== 'default') {
        host.triggerExpansionConstruction('cat_bangunan', 'Rapikan & Cat Bangunan Kos', 3.2);
      } else {
        host.triggerExpansionConstruction('cat_bangunan', `Cat Luar ${paint.name}`, 2.4);
      }
      host.refreshPhone();
    },
    onKosFocus: (focus) => {
      if (focus === 'auto') delete host.state.kosFocus;
      else if (isIdentity(focus)) host.state.kosFocus = focus;
      else return;
      host.syncAndSave();
      host.toast(isIdentity(focus) ? 'Prioritas ' + identities[focus].title + ' mulai besok jika syaratnya lengkap.' : 'Besok kos memilih ciri khas secara otomatis.');
    },
    onTogglePromo: () => {
      host.state.promoDiscountActive = !host.state.promoDiscountActive;
      host.toast(
        host.state.promoDiscountActive
          ? 'Promo Diskon 15% Kamar Kosong AKTIF! Calon anak kos datang 2× lebih cepat.'
          : 'Promo Diskon 15% dimatikan — harga sewa kembali normal.'
      );
      host.syncAndSave();
      host.refreshPhone();
    },
    onBuyUpgrade: (id) => {
      const st = host.state;
      const upg = GLOBAL_UPGRADES.find((u) => u.id === id);
      if (isHiddenUpgrade(id)) {
        sfx.playAlert();
        host.toast('Fasilitas ini belum tersedia di Toko saat ini.', 'warn');
        return;
      }
      if (id === 'wifi_pro' && !canBuyWifiPro(st)) {
        sfx.playAlert();
        host.toast(`Router WiFi Fiber belum terbuka. Syarat: ${wifiProMissingRequirements(st).join(' + ')}.`, 'warn');
        return;
      }
      if (id === 'rak_sepatu' && !canBuyRakSepatu(st)) {
        sfx.playAlert();
        host.toast(`Rak Sepatu belum terbuka. Syarat: ${rakSepatuMissingRequirements(st).join(' + ')}.`, 'warn');
        return;
      }
      if (id === 'taman_mewah' && !canBuyTamanMewah(st)) {
        sfx.playAlert();
        host.toast('Rapikan & Cat Bangunan dulu sebelum membangun Taman Hias!', 'warn');
        return;
      }
      if (id === 'fasad_mewah' && !canBuyFasadMewah(st)) {
        sfx.playAlert();
        host.toast(`Renovasi Kos Mewah Modern belum bisa dibeli. Syarat: ${fasadMewahMissingRequirements(st).join(' + ')}.`, 'warn');
        return;
      }
      if (id === 'kolam_mewah' && !st.upgrades.lahan_baru) {
        sfx.playAlert();
        host.toast('Beli Zona Kedua (Lahan Blok B) dulu untuk membuka Kolam Koi Mewah Tengah!', 'warn');
        return;
      }
      if (id === 'lantai_2' && !canBuildFloor2(st)) {
        sfx.playAlert();
        host.toast(`Lantai 2 belum bisa dibangun. Syarat: ${floor2MissingRequirements(st).join(' + ')}.`, 'warn');
        return;
      }
      if (id === 'lahan_baru' && !canOpenBlockB(st)) {
        sfx.playAlert();
        host.toast(`Lahan Blok B belum bisa dibuka. Syarat: ${blockBMissingRequirements(st).join(' + ')}.`, 'warn');
        return;
      }
      if (id === 'blok_b_lantai_2' && !canBuildBlockBFloor2(st)) {
        sfx.playAlert();
        host.toast(`Lantai 2 Blok B belum bisa dibangun. Syarat: ${blockBFloor2MissingRequirements(st).join(' + ')}.`, 'warn');
        return;
      }
      if (id === 'lift' && !canBuildLift(st)) {
        sfx.playAlert();
        host.toast(`Lift belum bisa dipasang. Syarat: ${liftMissingRequirements(st).join(' + ')}.`, 'warn');
        return;
      }
      if (id === 'laundry_mewah' && !canUpgradeLaundryMewah(st)) {
        sfx.playAlert();
        host.toast(`Laundry Premium belum bisa di-upgrade. Syarat: ${laundryMewahMissingRequirements(st).join(' + ')}.`, 'warn');
        return;
      }
      if (upg && !st.upgrades[id] && st.money >= upg.price) {
        st.money -= upg.price;
        st.upgrades[id] = true;
        host.clampRating(upg.ratingBonus);
        host.logBankTx(`Renovasi: ${upg.name}`, -upg.price, 'belanja');
        if (id === 'lantai_2' && !st.rooms.some((r) => r.id === 201)) {
          st.rooms.push(createRoom(201, 2, 'A', false, false), createRoom(202, 2, 'A', false, false), createRoom(203, 2, 'A', false, false));
        }
        if (id === 'lahan_baru' && !st.rooms.some((r) => r.id === 301)) {
          st.rooms.push(createRoom(301, 1, 'B', false, false), createRoom(302, 1, 'B', false, false), createRoom(303, 1, 'B', false, false));
        }
        if (id === 'blok_b_lantai_2' && !st.rooms.some((r) => r.id === 401)) {
          st.rooms.push(createRoom(401, 2, 'B', false, false), createRoom(402, 2, 'B', false, false), createRoom(403, 2, 'B', false, false));
        }
        host.ensureRoomsAligned();
        if (id === 'fasad_mewah') {
          applyGlobalUpgradeRentAdjustment(st, 'Fasad Mewah', (t) => host.portraitImageForTenant(t));
        }
        host.syncAndSave();
        host.closePhone();
        if (id === 'lantai_2' || id === 'lahan_baru' || id === 'blok_b_lantai_2' || id === 'lift' || id === 'laundry_mewah') {
          host.triggerExpansionConstruction(id, upg.name);
        } else if (id === 'wifi_pro') {
          host.triggerRouterInstall(upg.name);
        } else if (id === 'fasad_mewah' || id === 'kolam_mewah') {
          host.triggerExpansionConstruction(id, upg.name, 3.4);
        } else if (id === 'taman_mewah') {
          host.triggerExpansionConstruction('taman_mewah', upg.name, 3.0);
        } else if (id === 'rak_sepatu' || id === 'dispenser_bersama') {
          host.triggerExpansionConstruction(id, upg.name, 2.4);
        } else {
          host.triggerExpansionConstruction('fasilitas', upg.name, 2.4);
        }
        host.refreshPhone();
      }
    },
    onOpenSideBusiness: () => {
      host.closePhone();
      if (host.state.sideBusiness === 'laundry') {
        host.openLaundryPanelModal();
      } else {
        host.openSideBusinessModal();
      }
    },
  };
}

function phoneStaffCallbacks(host: PhoneCallbacksHost): Partial<PhoneCallbacks> {
  return {
    onClaimAchievement: (achId) => {
      const ach = ACHIEVEMENTS.find((a) => a.id === achId);
      if (!ach || !ach.isUnlocked(host.state)) return;
      const sp = ensureStoryProgress(host.state);
      if (!sp.claimedAchievements) sp.claimedAchievements = [];
      if (sp.claimedAchievements.includes(achId)) return;
      sp.claimedAchievements.push(achId);
      syncPhoneBadgeSeen(host.state);
      host.state.money += ach.rewardMoney;
      host.state.totalEarned += ach.rewardMoney;
      host.clampRating(ach.rewardRating);
      if (ach.rewardMoney > 0) host.logBankTx(`Prestasi: ${ach.title}`, ach.rewardMoney, 'lainnya');
      sfx.playReward('trophy');
      host.playPlayerGesture('celebrate', 1.25);
      host.spawnPlayerFeedback('cash');
      host.toast(ach.trophy ? `🏆 ${ach.trophy} masuk koleksi Prestasi!` : `Prestasi "${ach.title}" diklaim! +${formatRupiah(ach.rewardMoney)} & +${ach.rewardRating.toFixed(2)}★`);
      host.syncAndSave();
      host.refreshPhone();
    },
    onAdoptPetCat: () => {
      if (host.state.hasPetCat || host.state.money < 150_000) return;
      host.closePhone();
      host.openAdoptPetModal('cat', 150_000);
    },
    onAdoptPetDog: () => {
      if (host.state.hasPetDog || host.state.money < 150_000) return;
      host.closePhone();
      host.openAdoptPetModal('dog', 150_000);
    },
    onHireStaff: () => {
      if (host.state.staffHired) return;
      if (!canHireKosGuard(host.state)) {
        sfx.playAlert();
        host.toast(`Belum bisa rekrut Kang Ujang. Syarat: ${kosGuardMissingRequirements(host.state).join(' + ')}.`, 'warn');
        return;
      }
      if (host.state.money < 2_500_000) return;
      host.state.money -= 2_500_000;
      host.state.staffHired = true;
      host.clampRating(0.2);
      host.logBankTx('Rekrut Kang Ujang (Staf Penjaga Kos)', -2_500_000, 'belanja');
      sfx.playCash();
      host.playPlayerGesture('celebrate', 1.1);
      host.toast('Kang Ujang resmi bergabung menjaga & membersihkan halaman kos setiap hari!');
      host.syncAndSave();
      host.refreshPhone();
    },
    onHireLaundryStaff: () => {
      host.hireLaundryStaff();
    },
    onNegotiateStaffSalary: (id, offer) => {
      host.negotiateStaffSalary(id, offer);
    },
    onPayStaffArrears: () => {
      host.payStaffArrears();
    },
    onUpgradeBag: () => {
      host.upgradeBag();
    },
    onBuyStaffAutomation: (id) => {
      const res = buyStaffAutomation(host.state, id);
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason || 'Upgrade otomasi staf gagal.', 'warn');
        return;
      }
      const spec = STAFF_AUTOMATION_CATALOG[id];
      if (res.cost > 0) host.logBankTx(spec.name, -res.cost, 'belanja');
      sfx.playCash();
      host.toast(`⚡ ${spec.name} aktif!`);
      host.syncAndSave();
    },
    onBuyToolUpgrade: (id) => {
      const res = buyToolUpgrade(host.state, id);
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason || 'Upgrade alat gagal.', 'warn');
        return;
      }
      const spec = TOOL_UPGRADE_CATALOG[id];
      if (res.cost > 0) host.logBankTx(spec.name, -res.cost, 'belanja');
      sfx.playCash();
      host.toast(`${spec.icon} ${spec.name} terpasang!`);
      host.syncAndSave();
    },
  };
}

function phonePlantCallbacks(host: PhoneCallbacksHost): Partial<PhoneCallbacks> {
  return {
    onBuyPlant: (kind, mode) => {
      const res = orderPlantOnline(host.state, kind, mode);
      if (!res.ok) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Uang kurang untuk pesan tanaman hias!', 'danger');
        return;
      }
      if ((res.totalPrice ?? 0) > 0) {
        host.logBankTx(
          `Pesan Online ${res.label ?? kind} (${mode === 'instant' ? 'Instan' : 'Reguler'})`,
          -(res.totalPrice ?? 0),
          'belanja'
        );
      }
      sfx.playCash();
      host.syncAndSave();
      host.refreshPhone();
      host.toast(
        `📦 ${res.label} · ${formatRupiah(res.totalPrice ?? 0)} · ${mode === 'instant' ? 'Sudah masuk gudang!' : 'Tiba besok pagi.'}`
      );
    },
    onPlacePlant: (kind) => {
      if (!host.state.plantStock || (host.state.plantStock[kind] || 0) <= 0) {
        sfx.playAlert();
        host.toast('Stok tanaman habis — beli dulu di Toko Online!', 'warn');
        return;
      }
      host.closePhone();
      host.startCarryingPlant(kind);
      host.toast(
        `Membawa ${kind === 'maple' ? 'Japanese Maple' : 'Pohon Bonsai'} — jalan ke lokasi halaman lalu klik "Taruh di Sini"!`
      );
    },
    onRemoveNearestPlant: () => {
      const list = host.state.customPlants || [];
      if (list.length === 0) return;
      const p = host.playerPos();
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
      if (!host.state.plantStock) host.state.plantStock = { bonsai: 0, maple: 0 };
      host.state.plantStock[removed.kind] = (host.state.plantStock[removed.kind] || 0) + 1;
      sfx.playClick();
      host.toast(`${removed.kind === 'maple' ? 'Japanese Maple' : 'Pohon Bonsai'} dicabut & dikembalikan ke stok!`);
      host.syncAndSave();
    },
  };
}

function phoneLoanTakeCallbacks(host: PhoneCallbacksHost): Partial<PhoneCallbacks> {
  return {
    onSomadChoice: (choice) => {
      if (!startSomad(host.state, choice)) return;
      host.syncAndSave();
      host.toast('Somad setuju! Cek progres di Prestasi → Rival.');
    },
    onBuyKosMelati: () => {
      const st = host.state;
      const sp = ensureStoryProgress(st);
      if (sp.kosMelatiBought) return;
      if (getCurrentPlayerLevel(st) < 7) {
        sfx.playAlert();
        host.toast('Akuisisi Kos Melati baru terbuka di Level 7 (babak Rival Juragan Somad)!', 'warn');
        return;
      }
      const price = st.testMode ? 0 : ECONOMY_CONFIG.kosMelati.buyoutPrice;
      if (st.money < price) {
        sfx.playAlert();
        host.toast(`Saldo belum cukup ${formatRupiah(price)} untuk akuisisi Kos Melati!`, 'warn');
        return;
      }
      st.money -= price;
      if (price > 0) host.logBankTx('Akuisisi Lahan Kos Melati (Seberang)', -price, 'belanja');
      if (sp.somad?.active) delete sp.somad.active;
      sp.kosMelatiBought = true;
      sp.kosMelatiDefeated = true;
      sp.rivalSomadStage = Math.max(sp.rivalSomadStage ?? 0, 3);
      host.clampRating(0.35, 'story');
      host.adjustReputation(15);
      sfx.playCash();
      host.toast('Lahan Kos Melati resmi diakuisisi! Kamu sekarang penguasa properti RT 04!');
      host.syncAndSave();
      host.refreshPhone();
      host.maybeShowBab6Ending();
    },
    onTakeLoan: (kind) => {
      const st = host.state;
      const risk = host.ensureRisk();
      if (risk.loanBalance > 0) {
        host.toast('Lunasi dulu pinjaman aktif sebelum mengajukan lagi.', 'warn');
        return;
      }
      const tier = getRatingTierInfo(st.rating);
      if ((kind === 'bank' || kind === 'kur') && !tier.loanAllowed) {
        sfx.playAlert();
        host.toast('Bank menolak pinjaman karena Rating < 2,5★! Tersisa opsi Rentenir (20%/bln).', 'danger');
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
      st.money += amt;
      risk.loanBalance = loanBalanceAfterBorrow(amt, rate);
      risk.loanSource = kind;
      risk.loanInterestRate = rate;
      host.logBankTx(
        kind === 'kur'
          ? 'Pencairan Kredit KUR Modal Lantai 2 (Bunga 5%/bln)'
          : kind === 'bank'
            ? 'Pencairan Pinjaman Bank/RT (Bunga 10%/bln)'
            : 'Pinjaman Rentenir Darurat (Bunga 20%/bln)',
        amt,
        'lainnya'
      );
      sfx.playCash();
      host.toast(
        kind === 'kur'
          ? `Kredit KUR ${formatRupiah(amt)} cair! Langsung bangun Lantai 2 di Toko, total cicilan ${formatRupiah(risk.loanBalance)}.`
          : `Pinjaman ${formatRupiah(amt)} cair! Total kewajiban: ${formatRupiah(risk.loanBalance)}.`,
        kind === 'kur' ? 'ok' : 'warn'
      );
      host.syncAndSave();
    },
    onToggleLoanAutoDebit: () => {
      const risk = host.ensureRisk();
      risk.loanAutoDebit = !risk.loanAutoDebit;
      host.toast(
        risk.loanAutoDebit
          ? '🏦 Auto-Debit Cicilan Bulanan AKTIF — cicilan minimal otomatis terpotong tiap 30 hari jika saldo cukup.'
          : '🏦 Auto-Debit Cicilan Bulanan dimatikan (kembali bayar manual di m-Banking).'
      );
      host.syncAndSave();
    },
  };
}

function phoneRepayCallbacks(host: PhoneCallbacksHost): Partial<PhoneCallbacks> {
  return {
    onRepayLoan: (amount?: number) => {
      const risk = host.ensureRisk();
      if (risk.loanBalance <= 0) return;
      const minInstallment = computeMinInstallment(risk.loanBalance);
      let pay: number;
      if (typeof amount === 'number' && Number.isFinite(amount)) {
        const requested = Math.round(amount);
        if (requested <= 0) {
          sfx.playAlert();
          host.toast('Masukkan nominal cicilan yang valid!', 'warn');
          return;
        }
        pay = Math.min(requested, risk.loanBalance);
        if (pay < minInstallment) {
          sfx.playAlert();
          host.toast(`Minimal cicilan ${formatRupiah(minInstallment)}!`, 'warn');
          return;
        }
        if (host.state.money < pay) {
          sfx.playAlert();
          host.toast(`Saldo kas kurang (${formatRupiah(Math.max(0, host.state.money))}) untuk cicil ${formatRupiah(pay)}!`, 'warn');
          return;
        }
      } else {
        if (host.state.money < risk.loanBalance) {
          sfx.playAlert();
          host.toast(`Saldo kas belum cukup untuk melunasi ${formatRupiah(risk.loanBalance)}. Pilih Nyicil dulu ya!`, 'warn');
          return;
        }
        pay = risk.loanBalance;
      }
      host.state.money -= pay;
      risk.loanBalance -= pay;
      const isFull = risk.loanBalance <= 0;
      host.logBankTx(isFull ? 'Pelunasan Utang' : 'Cicilan Utang', -pay, 'lainnya');
      if (isFull) {
        risk.loanBalance = 0;
        risk.loanSource = 'none';
        // Samakan dengan auto-debit: bunga yang tersisa jangan nyangkut di utang yang sudah lunas.
        risk.loanInterestRate = 0;
        if (host.state.money >= 0) risk.criticalDebtStartDay = null;
        host.toast('Alhamdulillah! Utang lunas total!');
      } else {
        host.toast(`Cicil utang ${formatRupiah(pay)}. Sisa utang: ${formatRupiah(risk.loanBalance)}.`);
      }
      sfx.playCash();
      host.syncAndSave();
    },
    onBuySupplies: (kind) => {
      if (kind === 'laundry' && host.state.sideBusiness !== 'laundry') {
        sfx.playAlert();
        host.toast('Buka usaha Laundry dulu sebelum beli stok deterjen!', 'warn');
        return;
      }
      const risk = host.ensureRisk();
      const cost = host.state.testMode ? 0 : supplyPackCost(kind, Boolean(host.state.story?.ucokCourierActive));
      if (host.state.money < cost) {
        sfx.playAlert();
        host.toast(`Saldo belum cukup ${formatRupiah(cost)} untuk beli stok bahan!`, 'warn');
        return;
      }
      host.state.money -= cost;
      if (kind === 'laundry') {
        risk.laundrySupplies = (risk.laundrySupplies ?? 0) + ECONOMY_CONFIG.sideBusiness.laundrySupplyPackUnits;
        if (host.state.laundry) host.state.laundry.lowStockNotified = false;
        if (cost > 0) host.logBankTx('Beli Stok Deterjen & Pewangi Laundry', -cost, 'belanja');
        host.toast(`Stok deterjen bertambah +${ECONOMY_CONFIG.sideBusiness.laundrySupplyPackUnits} pakaian!`);
      } else {
        risk.warungSupplies = (risk.warungSupplies ?? 0) + ECONOMY_CONFIG.sideBusiness.warungSupplyPackUnits;
        if (cost > 0) host.logBankTx('Beli Bahan Baku Dagangan Warung', -cost, 'belanja');
        host.toast(`Stok bahan Warung bertambah +${ECONOMY_CONFIG.sideBusiness.warungSupplyPackUnits} porsi!`);
      }
      sfx.playCash();
      host.syncAndSave();
    },
  };
}

function phoneEmergencyCallbacks(host: PhoneCallbacksHost): Partial<PhoneCallbacks> {
  return {
    onEmergencySellFurniture: () => {
      // Jual satu furnitur non-kasur seharga 50% harga beli (perkiraan sama dengan rencana pemulihan).
      const offer = getEmergencySellOffer(host.state);
      if (!offer) {
        host.toast('Tidak ada furnitur non-kasur yang bisa dijual.', 'warn');
        return;
      }
      const room = host.state.rooms[offer.roomIndex];
      room.furniture[offer.furnitureId] = false;
      host.state.money += offer.refund;
      host.logBankTx(`Jual Darurat ${offer.label} (Kamar ${offer.roomId}, 50%)`, offer.refund, 'lainnya');
      if (room.tenant) host.adjustTenantSatisfaction(room.tenant, -12);
      sfx.playCash();
      host.toast(`Jual ${offer.label} Kamar ${offer.roomId} → dapat +${formatRupiah(offer.refund)}!`);
      host.syncAndSave();
    },
    onEmergencyDailyRent: () => {
      const chores = host.ensureDailyChores();
      if (chores.emergencyDailyRentUsed) {
        host.toast('Sewa harian darurat sudah dipakai hari ini (maks. 1×/hari).', 'warn');
        return;
      }
      const offer = getEmergencyDailyRentOffer(host.state);
      if (!offer) {
        host.toast('Butuh minimal 1 kamar kosong berkasur untuk sewa harian darurat.', 'warn');
        return;
      }
      chores.emergencyDailyRentUsed = true;
      host.state.money += offer.income;
      host.state.totalEarned += offer.income;
      host.logBankTx(`Sewa Harian Darurat Kamar ${offer.roomId}`, offer.income, 'sewa');
      host.clampRating(-0.04, 'routine');
      sfx.playCash();
      host.toast(`Kamar ${offer.roomId} disewakan harian +${formatRupiah(offer.income)}!`);
      host.syncAndSave();
    },
  };
}

function phoneThemeCallbacks(host: PhoneCallbacksHost): Partial<PhoneCallbacks> {
  return {
    onEmergencyAdvanceRent: () => {
      const chores = host.ensureDailyChores();
      if (chores.emergencyAdvanceRentUsed) {
        host.toast('Minta bayar di muka sudah dipakai hari ini (maks. 1×/hari).', 'warn');
        return;
      }
      const offer = applyEmergencyAdvanceRent(host.state);
      if (!offer) {
        host.toast(
          `Tidak ada penghuni yang belum menerima uang muka dan jatuh tempo ≤${BILLING_CYCLE_DAYS} hari.`,
          'warn'
        );
        return;
      }
      const target = host.state.rooms[offer.roomIndex];
      const tenant = target?.tenant;
      if (!tenant) return;
      host.adjustTenantSatisfaction(tenant, offer.satisfactionPenalty);
      host.logBankTx(`Minta Bayar di Muka Kamar ${offer.roomId} (${tenant.name})`, offer.advance, 'sewa');
      sfx.playCash();
      host.toast(`${tenant.name} bayar di muka +${formatRupiah(offer.advance)}; tagihan berikut dikurangi, kepuasan turun.`, 'warn');
      host.syncAndSave();
    },
    onBuyKosTheme: (themeId) => {
      host.buyOrEquipKosTheme(themeId);
    },
    onBuyYardDecor: (decorId) => {
      host.buyYardDecor(decorId);
    },
    onChooseWeekly: (kind, week) => {
      if (!chooseWeeklyAlternative(host.state, kind, week)) return;
      host.syncAndSave();
      host.toast('Target mingguan diganti. Progres dihitung mulai sekarang.');
    },
    onClaimWeeklyChallenge: () => {
      host.claimWeeklyChallenge();
    },
    onKosChoice: (day, kind, choice) => {
      const text = answerInvitation(host.state, host, day, kind, choice);
      if (!text) return;
      host.syncAndSave();
      host.toast(text);
    },
    onInviteAlumni: (index, kind) => {
      if (!inviteAlumni(host.state, index, kind)) return;
      host.syncAndSave();
      host.toast('Undangan terkirim. Besok pagi cek WA, ya!');
    },
    onFulfillCommunityOrder: () => {
      host.fulfillCommunityOrder?.();
    },
    onClaimAlbumMilestone: (milestoneId) => {
      host.claimAlbumMilestone?.(milestoneId);
    },
    onPayLebaranThr: () => {
      host.payLebaranThr();
    },
    onFestivalToday: () => {
      host.closePhone();
      host.openFestivalToday?.();
    },
    onOpenRooms: (roomId) => {
      host.closePhone();
      host.openRoomsModal(roomId);
    },
    onFastTravel: (targetId) => {
      host.closePhone();
      host.fastTravelTo?.(targetId);
    },
    onOpenOwnerRoom: () => {
      host.closePhone();
      host.enterOwnerRoom?.();
    },
    onClose: () => {
      host.setModalOpen(false);
      host.setControlsEnabled(true);
      queueMicrotask(() => host.checkExpansionReminders());
    },
  };
}

/** Callback target investasi akhir permainan (opsional, tiket b7067e3b). */
function phoneInvestmentCallbacks(host: PhoneCallbacksHost): Partial<PhoneCallbacks> {
  return {
    onStartInvestmentGoal: (id) => {
      const res = startInvestmentGoal(host.state, id);
      if (!res.ok || !res.spec) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Target investasi belum bisa dipilih.', 'warn');
        return;
      }
      sfx.playClick();
      host.toast(
        `🎯 Target investasi ${res.spec.name} dipilih (${formatRupiah(res.spec.target)}). Setor bertahap kapan saja — opsional & tanpa penalti.`
      );
      host.syncAndSave();
      host.refreshPhone();
    },
    onDepositInvestmentGoal: (amount) => {
      const res = depositInvestmentGoal(host.state, amount);
      if (!res.ok || !res.spec) {
        sfx.playAlert();
        host.toast(res.reason ?? 'Setoran investasi gagal.', 'warn');
        return;
      }
      const spec = res.spec;
      if ((res.costPaid ?? 0) > 0) {
        host.logBankTx(`Setor Investasi ${spec.name}`, -(res.costPaid ?? 0), 'lainnya');
      }
      if (res.completed) {
        if ((res.payout ?? 0) > 0) {
          host.logBankTx(`Pencairan Investasi ${spec.name}`, res.payout ?? 0, 'lainnya');
        }
        sfx.playCash();
        host.playPlayerGesture('celebrate', 1.2);
        host.spawnPlayerFeedback('cash');
        host.toast(
          `🎉 Target investasi ${spec.name} tercapai! Dana cair ${formatRupiah(res.payout ?? 0)} · ${spec.benefitLabel}`
        );
      } else {
        const active = getActiveInvestmentGoal(host.state);
        sfx.playClick();
        host.toast(
          `💰 Setor ${formatRupiah(res.deposited ?? 0)} ke ${spec.name} (${formatRupiah(active?.saved ?? 0)}/${formatRupiah(spec.target)}).`
        );
      }
      host.syncAndSave();
      host.refreshPhone();
    },
    onCancelInvestmentGoal: () => {
      const res = cancelInvestmentGoal(host.state);
      if (!res.ok) return;
      if (res.refund > 0) {
        host.logBankTx('Pembatalan Target Investasi (dana dikembalikan)', res.refund, 'lainnya');
      }
      sfx.playClick();
      host.toast(
        res.refund > 0
          ? `Target investasi dibatalkan — dana ${formatRupiah(res.refund)} kembali ke saldo.`
          : 'Target investasi dibatalkan.'
      );
      host.syncAndSave();
      host.refreshPhone();
    },
  };
}

/** Semua callback aplikasi HP Juragan, dirakit dari kelompok fitur di atas. */
export function createPhoneCallbacks(host: PhoneCallbacksHost): PhoneCallbacks {
  return {
    ...phoneWaCallbacks(host),
    ...phoneShopCallbacks(host),
    ...phoneStaffCallbacks(host),
    ...phonePlantCallbacks(host),
    ...phoneLoanTakeCallbacks(host),
    ...phoneRepayCallbacks(host),
    ...phoneEmergencyCallbacks(host),
    ...phoneInvestmentCallbacks(host),
    ...phoneThemeCallbacks(host),
    ...phoneTaskCallbacks(host),
    ...phoneRoomsCallbacks(host),
  } as PhoneCallbacks;
}

/** Tipe bantu untuk pemanggil yang menyusun host. */
export type PhoneBankCategory = 'sewa' | 'usaha' | 'belanja' | 'perbaikan' | 'lainnya';
export type PhoneRatingSource = 'routine' | 'upgrade' | 'story' | 'cleanliness' | 'satisfaction';
export type PhoneTenant = NonNullable<RoomState['tenant']>;
