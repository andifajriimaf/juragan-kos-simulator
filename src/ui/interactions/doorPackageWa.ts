import { sfx } from '../../audio';
import { formatRp as formatRupiah } from '../../data/data';
import { computeBuDewiDeliveryPayout, settleBuDewiDelivery, hasBuDewiPayout } from '../../game/economy/buDewiErrand';
import type { applyRatingDelta } from '../../data/economyConfig';
import type { GameState } from '../../types';
import type { JuraganPhoneUI } from '../phone/JuraganPhoneUI';

export interface DoorPackageWaHost {
  readonly state: GameState;
  readonly phone: JuraganPhoneUI;
  waMsgSeq: number;
  adjustTenantSatisfaction(tenant: NonNullable<GameState['rooms'][number]['tenant']>, delta: number): void;
  clampRating(delta: number, source?: Parameters<typeof applyRatingDelta>[2]): void;
  logBankTx(
    title: string,
    amount: number,
    category: 'sewa' | 'usaha' | 'belanja' | 'perbaikan' | 'lainnya'
  ): void;
  portraitImageForTenant(tenant: NonNullable<GameState['rooms'][number]['tenant']>): string;
  recordDailyActivity(): void;
  recordWeeklyProgress(kind: 'collect_rent' | 'jastip_warung' | 'repair_or_clean' | 'resolve_drama', delta?: number): void;
  scaleRewardByLevel(baseAmount: number): number;
  syncAndSave(): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
  /** Physical-presence checks so WA wording/timing follow where the tenant actually is. */
  isTenantInsideRoom?(roomIndex: number): boolean;
  isTenantSleeping?(roomIndex: number): boolean;
}

/** Corrects schedule-based sleeping/out flags with physical presence: inside-and-awake wins over a stale schedule. */
function resolveWaPresence(host: DoorPackageWaHost, roomIndex: number, act: string | undefined): { isSleeping: boolean; isOut: boolean } {
  const inside = host.isTenantInsideRoom?.(roomIndex) ?? false;
  const sleepingPose = host.isTenantSleeping?.(roomIndex) ?? act === 'sleeping';
  return {
    isSleeping: act === 'sleeping' && sleepingPose,
    isOut: act === 'out' && !inside,
  };
}

/** Mengirim kabar WA ke anak kos saat paket Ojol / titipan Bu Dewi sudah diletakkan di depan pintu kamar. */
export function notifyDoorPackageWaAction(host: DoorPackageWaHost): void {
  // Support BOTH Ojol packages AND Bu Dewi kresek food orders dropped at the room door!
  const bdOrder = host.state.buDewiOrder;
  if (bdOrder && bdOrder.pickedUp && bdOrder.placedAtDoor && !bdOrder.notifiedViaWa) {
    if (hasBuDewiPayout(host.state, bdOrder)) return;
    const room = host.state.rooms[bdOrder.roomIndex];
    const t = room?.tenant;
    bdOrder.notifiedViaWa = true;
    host.recordDailyActivity();
    const payout = computeBuDewiDeliveryPayout(bdOrder, host.state.timeOfDay);
    const totalBack = payout.totalBack;
    const payDesc = bdOrder.paidUpfront
      ? `tip ${formatRupiah(totalBack)}${payout.isLate ? ' (telat 50%)' : ''}`
      : `${formatRupiah(totalBack)} (termasuk tip${payout.isLate ? ' 50%' : ''})`;
    const { isSleeping, isOut } = resolveWaPresence(host, bdOrder.roomIndex, t?.activity);
    const hh = String(Math.floor(host.state.timeOfDay) % 24).padStart(2, '0');
    const mm = String(Math.floor((host.state.timeOfDay % 1) * 60)).padStart(2, '0');
    if (!host.state.whatsappMessages) host.state.whatsappMessages = [];

    if (isSleeping) {
      host.state.whatsappMessages.push({
        id: `wa_bdpkg_${host.state.day}_${Date.now()}`,
        roomIndex: bdOrder.roomIndex,
        roomId: room?.id ?? 101,
        senderName: bdOrder.tenantName,
        senderRole: t?.archetypeLabel || 'Anak Kos',
        avatarUrl: t ? host.portraitImageForTenant(t) : '',
        day: host.state.day,
        timeLabel: `${hh}.${mm}`,
        text: '',
        replyText: `Halo ${bdOrder.tenantName}, titipan ${bdOrder.itemLabel} dari Warung Bu Dewi sudah saya taruh rapi di kresek depan pintu Kamar ${room?.id ?? ''} ya!`,
        isReminder: true,
        read: true,
      });
      sfx.playClick();
      host.toast(`Chat info makanan terkirim ke WA ${bdOrder.tenantName}! Nanti pas bangun dia ambil kreseknya & transfer ${payDesc}.`);
      host.syncAndSave();
      host.phone.refresh(host.state);
      return;
    }

    if (!settleBuDewiDelivery(host.state, bdOrder)) return;
    host.logBankTx(`Titip Beli Bu Dewi Depan Pintu (${bdOrder.tenantName})`, totalBack, 'usaha');
    host.recordWeeklyProgress('jastip_warung', 1);
    if (t) host.adjustTenantSatisfaction(t, payout.satisfactionDelta);
    host.clampRating(payout.ratingDelta, 'satisfaction');
    const replyBody = isOut
      ? `Makasih banyak Juragan! Begitu sampai kos langsung saya ambil kresek ${bdOrder.itemLabel}-nya. Ini saya transfer ${payDesc} ya!`
      : `Makasih banyak Juragan! Sebentar lagi saya buka pintu ambil kresek ${bdOrder.itemLabel}-nya. Ini saya transfer ${payDesc} ya!`;
    host.state.whatsappMessages.push({
      id: `wa_bdpkg_${host.state.day}_${Date.now()}`,
      roomIndex: bdOrder.roomIndex,
      roomId: room?.id ?? 101,
      senderName: bdOrder.tenantName,
      senderRole: t?.archetypeLabel || 'Anak Kos',
      avatarUrl: t ? host.portraitImageForTenant(t) : '',
      day: host.state.day,
      timeLabel: `${hh}.${mm}`,
      text: replyBody,
      replyText: `Halo ${bdOrder.tenantName}, titipan ${bdOrder.itemLabel} dari Warung Bu Dewi sudah saya taruh rapi di kresek depan pintu Kamar ${room?.id ?? ''} ya!`,
      isReminder: true,
      read: true,
    });
    sfx.playCash();
    host.toast(`Info kresek makanan terkirim ke WA ${bdOrder.tenantName}! Ditransfer ${payDesc}.`);
    host.syncAndSave();
    host.phone.refresh(host.state);
    return;
  }

  const order = host.state.ojolOrder;
  if (!order || !order.active || !order.placedAtDoor || order.notifiedViaWa) return;
  const room = host.state.rooms[order.roomIndex];
  const t = room?.tenant;
  order.notifiedViaWa = true;
  host.recordDailyActivity();
  const tip = host.scaleRewardByLevel(4_000);
  const { isSleeping, isOut } = resolveWaPresence(host, order.roomIndex, t?.activity);

  const hh = String(Math.floor(host.state.timeOfDay) % 24).padStart(2, '0');
  const mm = String(Math.floor((host.state.timeOfDay % 1) * 60)).padStart(2, '0');
  if (!host.state.whatsappMessages) host.state.whatsappMessages = [];

  if (isSleeping) {
    // Tenant is asleep in their room — send Juragan's WA first without an unrealistic instant reply;
    // they will reply & transfer the tip once they wake up and pick up the package!
    host.state.whatsappMessages.push({
      id: `wa_pkg_${host.state.day}_${Date.now()}_${++host.waMsgSeq}`,
      roomIndex: order.roomIndex,
      roomId: room?.id ?? 101,
      senderName: order.tenantName,
      senderRole: t?.archetypeLabel || 'Anak Kos',
      avatarUrl: t ? host.portraitImageForTenant(t) : '',
      day: host.state.day,
      timeLabel: `${hh}.${mm}`,
      text: '',
      replyText: `Halo ${order.tenantName}, ${order.itemLabel} sudah saya terima & taruh rapi di depan pintu Kamar ${room?.id ?? ''} ya. Kalau sudah bangun langsung diambil aja!`,
      isReminder: true,
      read: true,
    });
    sfx.playClick();
    host.toast(
      `Chat info paket terkirim ke WA ${order.tenantName}! Karena lagi tidur, nanti dia balas & transfer tip saat bangun.`
    );
    host.syncAndSave();
    host.phone.refresh(host.state);
    return;
  }

  host.state.money += tip;
  host.state.totalEarned += tip;
  host.logBankTx(`Tip Paket Depan Pintu (${order.tenantName})`, tip, 'lainnya');
  if (t) host.adjustTenantSatisfaction(t, 5);
  host.clampRating(0.15, 'satisfaction');

  const replyBody = isOut
    ? `Makasih banyak Juragan! Nanti begitu pulang ke Kamar ${room?.id ?? ''} langsung saya ambil paketnya. Ini saya transfer tip ${formatRupiah(tip)} ya!`
    : `Makasih banyak Juragan! Sebentar lagi saya buka pintu ambil paketnya. Ini saya transfer tip ${formatRupiah(tip)} ya!`;

  host.state.whatsappMessages.push({
    id: `wa_pkg_${host.state.day}_${Date.now()}_${++host.waMsgSeq}`,
    roomIndex: order.roomIndex,
    roomId: room?.id ?? 101,
    senderName: order.tenantName,
    senderRole: t?.archetypeLabel || 'Anak Kos',
    avatarUrl: t ? host.portraitImageForTenant(t) : '',
    day: host.state.day,
    timeLabel: `${hh}.${mm}`,
    text: replyBody,
    replyText: `Halo ${order.tenantName}, ${order.itemLabel} sudah saya terima & taruh rapi di depan pintu Kamar ${room?.id ?? ''} ya!`,
    isReminder: true,
    read: true,
  });
  sfx.playCash();
  host.toast(`Info paket terkirim ke WA ${order.tenantName}! Paket tetap rapi di depan pintu + dapat tip ${formatRupiah(tip)}.`);
  host.syncAndSave();
  host.phone.refresh(host.state);
}
