import { sfx } from '../../audio/index.ts';
import { computeRoomRent, formatRp as formatRupiah } from '../../data/data.ts';
import { finalizeBillingCycleForTenant } from '../../game/economy/rentUpgrade.ts';
import { getRoomBlock } from '../../game/economy/roomRent.ts';
import { nextContractBillDay, computeRemainingCycleDue, getContractPeriodText } from '../../game/economy/rentContracts.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import type { GameState } from '../../types.ts';
import type { JuraganPhoneUI } from '../phone/JuraganPhoneUI.ts';
import type { KosWorld } from '../../world/KosWorld.ts';

export interface RentReminderWaHost {
  readonly state: GameState;
  readonly phone: JuraganPhoneUI;
  readonly world: KosWorld;
  waMsgSeq: number;
  logBankTx(
    title: string,
    amount: number,
    category: 'sewa' | 'usaha' | 'belanja' | 'perbaikan' | 'lainnya'
  ): void;
  portraitImageForTenant(tenant: NonNullable<GameState['rooms'][number]['tenant']>): string;
  recordWeeklyProgress(
    kind: 'collect_rent' | 'jastip_warung' | 'repair_or_clean' | 'resolve_drama',
    delta?: number
  ): void;
  save(): void;
  syncAndSave(): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
}

/** Mengirim penagihan atau pengingat jadwal sewa via WA (dan memproses transfer masuk ke m-Banking). */
export function sendRentReminderWaAction(host: RentReminderWaHost, roomIndex: number): void {
  const room = host.state.rooms[roomIndex];
  const t = room?.tenant;
  if (!t) return;
  const rent =
    t.agreedRent ||
    computeRoomRent(room.furniture, room.wallPaint, host.state.upgrades.fasad_mewah, host.state.kosTheme, getRoomBlock(room));
  const periodText = getContractPeriodText(t.contractType);
  const owed = computeRemainingCycleDue(rent, t.partialRentPaid);
  const timeLabel = `${String(Math.floor(host.state.timeOfDay) % 24).padStart(2, '0')}.${String(
    Math.floor((host.state.timeOfDay % 1) * 60)
  ).padStart(2, '0')}`;
  if (!host.state.whatsappMessages) host.state.whatsappMessages = [];

  if (t.rentStatus === 'due' || t.rentStatus === 'late') {
    const wasLate = t.rentStatus === 'late';
    const alreadyChasedLate = host.state.whatsappMessages.some(
      (m) => m.roomId === room.id && m.day === host.state.day && m.isReminder && m.text.includes('tagih ulang')
    );
    if (wasLate && !alreadyChasedLate && Math.random() < 0.35) {
      host.state.whatsappMessages.push({
        id: `wa_rem_${Date.now()}_${++host.waMsgSeq}_${room.id}`,
        roomIndex,
        roomId: room.id,
        senderName: t.name,
        senderRole: t.archetypeLabel,
        avatarUrl: host.portraitImageForTenant(t),
        day: host.state.day,
        timeLabel,
        replyText: `Halo ${t.name}, sewa Kamar ${room.id} (${formatRupiah(owed)}/${periodText}) sudah menunggak. Mohon segera transfer ya.`,
        text: `Maaf banget Juragan 🙏 gaji baru cair sebentar lagi — tolong tagih ulang lewat WA ini ya, langsung saya transfer!`,
        read: true,
        isReminder: true,
      });
      sfx.playBell();
      host.toast(`${t.name} masih menunggak — ketuk "Tagih Ulang via WA" di WhatsApp/Tagihan!`, 'warn');
      host.save();
      host.phone.refresh(host.state);
      return;
    }

    const lateFee = wasLate ? 25_000 : 0;
    const totalPaid = owed + lateFee;
    host.state.money += totalPaid;
    host.state.totalEarned += totalPaid;
    t.rentStatus = 'paid';
    host.recordWeeklyProgress('collect_rent', 1);
    t.missedPayments = 0;
    t.politePayDay = undefined;
    t.politeEvictOnMiss = false;
    t.partialRentPaid = 0;
    t.nextBillDay = nextContractBillDay(host.state.day, t.contractType);
    ensureStoryProgress(host.state).rentsCollectedCount += 1;
    const cycleRes = finalizeBillingCycleForTenant(host.state, roomIndex);

    host.logBankTx(
      wasLate
        ? `Transfer Tunggakan WA · ${t.name} (K.${room.id})`
        : `Transfer Sewa WA · ${t.name} (K.${room.id})`,
      totalPaid,
      'sewa'
    );

    host.state.whatsappMessages.push({
      id: `wa_rem_${Date.now()}_${++host.waMsgSeq}_${room.id}`,
      roomIndex,
      roomId: room.id,
      senderName: t.name,
      senderRole: t.archetypeLabel,
      avatarUrl: host.portraitImageForTenant(t),
      day: host.state.day,
      timeLabel,
      replyText: wasLate
        ? `Halo ${t.name}, penagihan ulang tunggakan sewa Kamar ${room.id} sebesar ${formatRupiah(totalPaid)} (termasuk denda keterlambatan) ya.`
        : `Halo ${t.name}, pengingat tagihan kos Kamar ${room.id} sebesar ${formatRupiah(owed)}/${periodText} ya.`,
      text: cycleRes.movedOut
        ? `Siap Juragan! Barusan sudah saya transfer ${formatRupiah(totalPaid)} untuk siklus terakhir. Saya pamit pindah hari ini ya, makasih selama ini 🙏`
        : cycleRes.promotedRent
          ? `Siap Juragan! Barusan sudah saya transfer ${formatRupiah(totalPaid)} ke rekening m-Banking Juragan ya. Mulai siklus depan siap tarif baru ${formatRupiah(cycleRes.promotedRent)} 🙏`
          : `Siap Juragan! Barusan sudah saya transfer ${formatRupiah(totalPaid)} ke rekening m-Banking Juragan ya. Terima kasih 🙏`,
      read: true,
      isReminder: true,
    });

    sfx.playReward('rent');
    host.world.spawnRoomFeedback(roomIndex, 'cash');
    host.toast(`Transfer masuk +${formatRupiah(totalPaid)} dari ${t.name} (K.${room.id})! Cek di m-Banking.`);
    host.syncAndSave();
    host.phone.refresh(host.state);
    return;
  }

  const billDay = t.nextBillDay ?? host.state.day;
  const remain = billDay - host.state.day;
  if (t.lastScheduleReminderBillDay === billDay) {
    host.toast(`Pengingat jadwal WA ke ${t.name} (Kamar ${room.id}) sudah terkirim di siklus ini.`, 'warn');
    return;
  }
  if (remain > 2) {
    host.toast(`Pengingat ${t.name} (Kamar ${room.id}) bisa dikirim H-2 jatuh tempo (${remain} hari lagi).`, 'warn');
    return;
  }
  t.lastScheduleReminderBillDay = billDay;
  host.state.whatsappMessages.push({
    id: `wa_rem_${Date.now()}_${++host.waMsgSeq}_${room.id}`,
    roomIndex,
    roomId: room.id,
    senderName: t.name,
    senderRole: t.archetypeLabel,
    avatarUrl: host.portraitImageForTenant(t),
    day: host.state.day,
    timeLabel,
    text: `Siap Juragan! Catatan jadwal sewa berikutnya Kamar ${room.id} (${formatRupiah(rent)}/${periodText}) sudah saya simpan.`,
    replyText: `Halo ${t.name}, pengingat ramah jadwal tagihan kos Kamar ${room.id} sebesar ${formatRupiah(rent)}/${periodText} untuk jatuh tempo berikutnya ya.`,
    read: true,
    isReminder: true,
  });
  sfx.playBell();
  host.toast(`Pengingat jadwal WA terkirim ke ${t.name} (Kamar ${room.id})!`);
  host.save();
  host.phone.refresh(host.state);
}
