import { sfx } from '../audio';
import { formatRp as formatRupiah } from '../data/data';
import type { applyRatingDelta } from '../data/economyConfig';
import { updateTenantActivities } from './tenant/tenantSchedule';
import type { GameState } from '../types';
import type { KosWorld } from '../world/KosWorld';

export interface TenantActivityRefreshHost {
  readonly state: GameState;
  readonly world: KosWorld;
  waMsgSeq: number;
  scaleRewardByLevel(baseAmount: number): number;
  portraitImageForTenant(tenant: NonNullable<GameState['rooms'][number]['tenant']>): string;
  logBankTx(
    title: string,
    amount: number,
    category: 'sewa' | 'usaha' | 'belanja' | 'perbaikan' | 'lainnya'
  ): void;
  adjustTenantSatisfaction(tenant: NonNullable<GameState['rooms'][number]['tenant']>, delta: number): void;
  clampRating(delta: number, source?: Parameters<typeof applyRatingDelta>[2]): void;
  recordWeeklyProgress(
    kind: 'collect_rent' | 'jastip_warung' | 'repair_or_clean' | 'resolve_drama',
    delta?: number
  ): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
}

/** Mengupdate jadwal aktivitas penghuni & auto-pickup paket/kresek di depan pintu saat penghuni kembali/bangun. */
export function refreshTenantActivitiesTick(host: TenantActivityRefreshHost): void {
  let changed = updateTenantActivities(host.state);

  // Auto-pickup Ojol package left at door
  const doorOrder = host.state.ojolOrder;
  if (doorOrder && doorOrder.active && doorOrder.placedAtDoor) {
    const pkgRoom = host.state.rooms[doorOrder.roomIndex];
    const pkgTenant = pkgRoom?.tenant;
    // Physical presence wins over the schedule: a tenant already inside and awake picks up
    // even if their scheduled activity still lags behind (e.g. still says out/waiting_ojol).
    const pkgInsideAwake =
      doorOrder.roomIndex != null &&
      host.world.isTenantRigInsideRoom(doorOrder.roomIndex) &&
      !host.world.isTenantRigSleeping(doorOrder.roomIndex);
    if (pkgTenant && (pkgInsideAwake || (pkgTenant.activity !== 'sleeping' && pkgTenant.activity !== 'out'))) {
      const label = doorOrder.itemLabel;
      if (!host.state.whatsappMessages) host.state.whatsappMessages = [];
      const pendingWa = host.state.whatsappMessages.find(
        (m) => m.id.startsWith('wa_pkg_') && m.roomIndex === doorOrder.roomIndex && !m.text
      );
      const alreadyPaidLegacy = host.state.whatsappMessages.some(
        (m) => m.id.startsWith(`wa_pkg_${host.state.day}_`) && m.roomIndex === doorOrder.roomIndex && Boolean(m.text)
      );
      let tipPaid = 0;
      if (!alreadyPaidLegacy) {
        tipPaid = host.scaleRewardByLevel(4_000);
        const hh = String(Math.floor(host.state.timeOfDay) % 24).padStart(2, '0');
        const mm = String(Math.floor((host.state.timeOfDay % 1) * 60)).padStart(2, '0');
        const thankText = `Makasih banyak Juragan! ${label} di depan pintu sudah saya ambil masuk ke Kamar ${pkgRoom.id}. Ini saya transfer tip ${formatRupiah(tipPaid)} ya!`;
        if (pendingWa) {
          pendingWa.text = thankText;
          pendingWa.timeLabel = `${hh}.${mm}`;
          pendingWa.read = false;
        } else {
          host.state.whatsappMessages.push({
            id: `wa_pkg_${host.state.day}_${Date.now()}_${++host.waMsgSeq}`,
            roomIndex: doorOrder.roomIndex,
            roomId: pkgRoom.id,
            senderName: pkgTenant.name,
            senderRole: pkgTenant.archetypeLabel || 'Anak Kos',
            avatarUrl: host.portraitImageForTenant(pkgTenant),
            day: host.state.day,
            timeLabel: `${hh}.${mm}`,
            text: thankText,
            read: false,
          });
        }
        host.state.money += tipPaid;
        host.state.totalEarned += tipPaid;
        host.logBankTx(`Tip Paket Depan Pintu (${pkgTenant.name})`, tipPaid, 'lainnya');
        host.adjustTenantSatisfaction(pkgTenant, 5);
        host.clampRating(0.15, 'satisfaction');
        sfx.playCash();
      }
      doorOrder.active = false;
      doorOrder.pickedUp = false;
      doorOrder.placedAtDoor = false;
      host.toast(
        tipPaid > 0
          ? `${pkgTenant.name} sudah mengambil ${label} di depan pintu Kamar ${pkgRoom.id} & kirim WA makasih (+tip ${formatRupiah(tipPaid)})!`
          : `${pkgTenant.name} sudah mengambil ${label} dari depan pintu masuk ke Kamar ${pkgRoom.id}!`
      );
      changed = true;
    }
  }

  // Auto-pickup Bu Dewi kresek food left at door
  const doorKresek = host.state.buDewiOrder;
  if (doorKresek && doorKresek.pickedUp && doorKresek.placedAtDoor) {
    const kRoom = host.state.rooms[doorKresek.roomIndex];
    const kTenant = kRoom?.tenant;
    const kInsideAwake =
      doorKresek.roomIndex != null &&
      host.world.isTenantRigInsideRoom(doorKresek.roomIndex) &&
      !host.world.isTenantRigSleeping(doorKresek.roomIndex);
    if (kTenant && (kInsideAwake || (kTenant.activity !== 'sleeping' && kTenant.activity !== 'out'))) {
      const totalBack = doorKresek.paidUpfront ? doorKresek.tip : doorKresek.cost + doorKresek.tip;
      const payNote = doorKresek.paidUpfront
        ? `tip ${formatRupiah(totalBack)}`
        : `${formatRupiah(totalBack)} (termasuk tip)`;
      if (!host.state.whatsappMessages) host.state.whatsappMessages = [];
      const pendingWa = host.state.whatsappMessages.find(
        (m) => m.id.startsWith('wa_bdpkg_') && m.roomIndex === doorKresek.roomIndex && !m.text
      );
      const alreadyPaidLegacy = host.state.whatsappMessages.some(
        (m) => m.id.startsWith(`wa_bdpkg_${host.state.day}_`) && m.roomIndex === doorKresek.roomIndex && Boolean(m.text)
      );
      if (!alreadyPaidLegacy) {
        const hh = String(Math.floor(host.state.timeOfDay) % 24).padStart(2, '0');
        const mm = String(Math.floor((host.state.timeOfDay % 1) * 60)).padStart(2, '0');
        const thankText = `Makasih banyak Juragan! Kresek ${doorKresek.itemLabel} di depan pintu sudah saya ambil masuk ke Kamar ${kRoom.id}. Ini saya transfer ${payNote} ya!`;
        if (pendingWa) {
          pendingWa.text = thankText;
          pendingWa.timeLabel = `${hh}.${mm}`;
          pendingWa.read = false;
        } else {
          host.state.whatsappMessages.push({
            id: `wa_bdpkg_${host.state.day}_${Date.now()}_${++host.waMsgSeq}`,
            roomIndex: doorKresek.roomIndex,
            roomId: kRoom.id,
            senderName: kTenant.name,
            senderRole: kTenant.archetypeLabel || 'Anak Kos',
            avatarUrl: host.portraitImageForTenant(kTenant),
            day: host.state.day,
            timeLabel: `${hh}.${mm}`,
            text: thankText,
            read: false,
          });
        }
        host.state.money += totalBack;
        host.state.totalEarned += doorKresek.tip;
        host.logBankTx(`Titip Beli Bu Dewi Depan Pintu (${kTenant.name})`, totalBack, 'usaha');
        host.recordWeeklyProgress('jastip_warung', 1);
        host.adjustTenantSatisfaction(kTenant, 12);
        host.clampRating(0.06, 'satisfaction');
        sfx.playCash();
      }
      const label = doorKresek.itemLabel;
      host.state.buDewiOrder = null;
      host.toast(
        !alreadyPaidLegacy
          ? `${kTenant.name} sudah mengambil kresek ${label} di depan pintu Kamar ${kRoom.id} & kirim WA makasih (+${formatRupiah(totalBack)})!`
          : `${kTenant.name} sudah mengambil kresek ${label} dari depan pintu masuk ke Kamar ${kRoom.id}!`
      );
      changed = true;
    }
  }

  if (changed) {
    host.world.syncState(host.state);
  }
}
