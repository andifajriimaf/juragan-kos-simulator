import { refundUnboughtOrder, settleBuDewiDelivery } from '../../game/economy/buDewiErrand.ts';
import { showLaundryKilatReport } from '../../game/economy/laundryService.ts';
import { computeLaundryNetProfit } from '../../game/economy/laundryAudit.ts';
import { closeLaundryShop } from '../../game/core/laundryShop.ts';
import { recordMonthlyCareDay } from '../../game/core/monthlyGoals.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { ECONOMY_CONFIG, getRatingTierInfo } from '../../data/economyConfig.ts';
import {
  pruneLongSessionHistory,
  resolveOvernightOjolOrder,
  tickPendingRentNegotiations,
} from '../../game/core/qaResilience.ts';
import { areAllTenantsHappy, nextHappyStreak } from '../../game/economy/dayTick.ts';
import { getDailyHotItem, settleShippingBinMorning } from '../../game/sideZone/shippingBinRules.ts';
import { deliverPendingOnlineOrdersMorning } from '../../game/sideZone/marketRules.ts';
import { ensureActiveCommunityOrder } from '../../game/sideZone/communityOrderRules.ts';
import { escapeHtml } from '../html.ts';
import { weatherAtHour } from '../../game/core/weatherApp.ts';
import type { AdvanceDayCtx } from './types.ts';

/** Fase 1: ringkasan usaha sampingan, biaya operasional harian, & penalti masalah semalam. */
export function settleSideBusinessAndOvernight(ctx: AdvanceDayCtx): void {
  const { host, st, rooms, events, risk } = ctx;
  // Side Business daily summary & Warung net income (modal bahan baku ~30% margin!)
  if (st.sideBusiness === 'laundry') {
    const l = host.ensureLaundry();
    if (l.todayRevenue > (ctx.sp.bestLaundryDayRevenue ?? 0)) {
      ctx.sp.bestLaundryDayRevenue = l.todayRevenue;
    }
    const report = computeLaundryNetProfit(st);
    events.push(
      `Omzet Laundry kemarin: ${l.todayCustomersServed} pelanggan (${l.todayClothesWashed} pakaian) = ${formatRupiah(l.todayRevenue)} · Sisa deterjen: ${risk.laundrySupplies ?? 0} pcs`,
      `Biaya Laundry ${formatRupiah(report.totalCost)} · Bersih ${formatRupiah(report.netProfit)}${showLaundryKilatReport(st) ? ` · Kilat terlambat ${l.todayLate ?? 0}` : ''}`
    );
    l.todayCustomersServed = 0;
    l.todayClothesWashed = 0;
    l.todayRevenue = 0;
    l.todayRepairs = 0;
    l.todayLate = 0;
    closeLaundryShop(l);
    l.machines.forEach((m, mIdx) => {
      // Laundry machine condition degrades faster
      const curCond = m.condition ?? 100;
      m.condition = Math.max(0, +(curCond - ECONOMY_CONFIG.maintenance.laundryMachineDailyWear).toFixed(1));
      if (m.condition < ECONOMY_CONFIG.maintenance.brokenThreshold) {
        events.push(`Mesin Cuci #${mIdx + 1} kondisinya ${Math.round(m.condition)}% (perlu servis!).`);
      }
    });
  }

  // Light daily operational cost (only non-testMode)
  ctx.occupiedCount = rooms.filter((r) => r.tenant).length;
  if (!st.testMode) {
    const minorOp = ECONOMY_CONFIG.monthlyBills.dailyMinorOpCost;
    st.money -= minorOp;
    host.logBankTx('Biaya Kebersihan & Lampu Umum Harian', -minorOp, 'lainnya');
    events.push(`Operasional ringan harian: −${formatRupiah(minorOp)}`);
  }

  // Penalty for unresolved issues from previous day
  if (st.wifiBroken) {
    host.clampRating(-0.18, 'routine');
    events.push('WiFi masih mati semalaman (−0,18★ Rating).');
  }
  if (st.nightGuest.active) {
    st.nightGuest.active = false;
    host.despawnNightGuestImmediate();
    host.clampRating(-0.15, 'routine');
    const occRooms = rooms
      .map((r, idx) => ({ r, idx }))
      .filter((x) => Boolean(x.r.tenant));
    if (occRooms.length > 0) {
      const complainer = occRooms[Math.floor(Math.random() * occRooms.length)];
      host.adjustTenantSatisfaction(complainer.r.tenant!, -6);
      st.whatsappMessages ??= [];
      st.whatsappMessages.push({
        id: `wa_ng_${st.day}_${Date.now()}`,
        roomIndex: complainer.idx,
        roomId: complainer.r.id,
        senderName: complainer.r.tenant!.name,
        senderRole: complainer.r.tenant!.archetypeLabel || 'Anak Kos',
        avatarUrl: host.portraitImageForTenant(complainer.r.tenant!),
        day: st.day + 1,
        timeLabel: '07.05',
        text: `Juragan, semalam ada tamu lewat jam malam di teras kok nggak diusir? Berisik banget sampai subuh jadi susah tidur nih 😔`,
        read: false,
      });
      host.addCariKosReview(
        complainer.r.tenant!.name,
        2,
        'Semalam ada tamu jam malam dibiarkan di teras sampai pagi, agak berisik.',
        'Ketertiban Malam'
      );
    }
    events.push('Tamu jam malam tidak diusir semalam — paginya sudah pergi, tapi penghuni protes di WA & Rating turun (−0,15★).');
  } else {
    // Pastikan model 3D tamu malam selalu bersih saat ganti hari pagi
    host.despawnNightGuestImmediate();
  }

  // Overnight: tenant picks up any package or Bu Dewi kresek left at their door;
  // missed/ghost Ojol orders are cleanly resolved so packages never stick in hand overnight.
  const ojolRes = resolveOvernightOjolOrder(st);
  if (ojolRes.kind === 'missed_overnight' && typeof ojolRes.roomIndex === 'number') {
    const missedRoom = rooms[ojolRes.roomIndex];
    if (missedRoom?.tenant) host.adjustTenantSatisfaction(missedRoom.tenant, -8);
    host.clampRating(-0.12, 'routine');
    if (ojolRes.waText) host.pushWaSimple(ojolRes.roomIndex, ojolRes.waText);
    if (ojolRes.eventText) events.push(ojolRes.eventText);
  }
  if (st.buDewiOrder?.status === 'pending_wa') {
    // Permintaan WA yang tidak dijawab sampai tidur dibersihkan tanpa penalti berat
    st.buDewiOrder = null;
  } else if (st.buDewiOrder && st.buDewiOrder.placedAtDoor) {
    const order = st.buDewiOrder;
    const payout = settleBuDewiDelivery(st, order);
    if (payout) {
      host.logBankTx(`Titip Beli Bu Dewi (${order.tenantName})`, payout.totalBack, 'usaha');
      host.recordWeeklyProgress('jastip_warung');
      const tenant = rooms[order.roomIndex]?.tenant;
      if (tenant) host.adjustTenantSatisfaction(tenant, payout.satisfactionDelta);
      host.clampRating(payout.ratingDelta, 'satisfaction');
      const pending = st.whatsappMessages?.find(m =>
        m.id.startsWith('wa_bdpkg_' + order.day + '_') && m.roomIndex === order.roomIndex && !m.text);
      if (pending) {
        pending.text = `Makasih, Juragan! ${order.itemLabel} sudah saya ambil. Saya transfer ${formatRupiah(payout.totalBack)} ya!`;
        pending.read = false;
        pending.timeLabel = 'Pagi';
      }
      events.push(`Titipan ${order.itemLabel} sudah diambil. Tip ${formatRupiah(payout.effectiveTip)}.`);
    }
    st.buDewiOrder = null;
  } else if (st.buDewiOrder) {
    const missed = st.buDewiOrder;
    const refund = refundUnboughtOrder(st, missed);
    if (refund) {
      host.logBankTx(`Kembalikan titipan Bu Dewi (${missed.tenantName})`, -refund, 'usaha');
      events.push(`Uang titipan ${formatRupiah(refund)} dikembalikan ke ${missed.tenantName}.`);
    }
    const missedRoom = rooms[missed.roomIndex];
    if (missedRoom?.tenant) {
      host.adjustTenantSatisfaction(missedRoom.tenant, -10);
    }
    host.clampRating(-0.15, 'routine');
    if (missed.viaWa) {
      host.pushWaSimple(
        missed.roomIndex,
        `Juragan, titipan ${missed.itemLabel} semalam nggak jadi diantar ya? Saya tunggu sampai ketiduran 😔`
      );
    }
    events.push(`Titipan Warung Bu Dewi (${missed.itemLabel}) buat ${missed.tenantName} tidak diantar semalam — Rating turun (−0,15★).`);
    st.buDewiOrder = null;
  }
}

/** Fase 2: majukan hari, cuaca, event musim, negosiasi sewa, ulasan CariKos, & streak kos ramah. */
export function advanceDayClockAndStreak(ctx: AdvanceDayCtx): void {
  const { host, st, rooms, events } = ctx;
  // Advance day & weather
  if (recordMonthlyCareDay(st)) events.push('🏅 Lencana bulanan Kos Nyaman diraih!');
  st.day += 1;
  if (st.story?.cheapRepairDueDay && st.day >= st.story.cheapRepairDueDay) {
    delete st.story.cheapRepairDueDay;
    const room = st.rooms.find(r => r.tenant && !r.lampBroken) ?? st.rooms.find(r => !r.lampBroken);
    if (room) {
      room.lampBroken = true;
      events.push(`Servis murah gagal: lampu kamar ${room.id} rusak kembali.`);
    }
  }
  st.timeOfDay = 7.0;
  st.weather = weatherAtHour(st.day, st.timeOfDay);
  st.rainOccurredToday = st.weather === 'rain';

  // Pencairan Kotak Kirim Lahan Kiri oleh pengepul/kurir Bang Ucok di pagi hari baru
  const shippingRes = settleShippingBinMorning(st);
  if (shippingRes.settled) {
    host.logBankTx(
      `Kotak Kirim Kebun & Danau (${shippingRes.itemCount} item · Bang Ucok)`,
      shippingRes.totalPayout,
      'usaha'
    );
    const bonusParts: string[] = [];
    if (shippingRes.bulkBonus > 0) bonusParts.push('borongan +25%');
    else bonusParts.push('pengepul +15%');
    if (shippingRes.hotItemBonus > 0 && shippingRes.hotItemLabel) {
      bonusParts.push(`Hot Item ${shippingRes.hotItemLabel} +35%`);
    }
    if (shippingRes.albumBonus > 0) {
      bonusParts.push('bonus Album RT 04');
    }
    events.push(
      `Bang Ucok jemput Kotak Kirim Kebun & Danau (${shippingRes.itemSummary}) → cair +${formatRupiah(shippingRes.totalPayout)} (${bonusParts.join(' + ')})!`
    );
    if (shippingRes.isNewRecord && shippingRes.bangUcokDialogue) {
      events.push(`🏆 ${shippingRes.bangUcokDialogue}`);
    }
  }
  const todayHot = getDailyHotItem(st.day, st);
  events.push(
    `🔥 Hot Item Bang Ucok Hari Ini: ${todayHot.emoji} ${todayHot.label} (+35% di Kotak Kirim Kebun & Danau)!`
  );
  ensureActiveCommunityOrder(st);
  // Pengiriman paket pesanan Toko Online HP (+15% ongkir) tiba pagi hari ke stok gudang
  const deliveryRes = deliverPendingOnlineOrdersMorning(st);
  if (deliveryRes.delivered) {
    events.push(
      `📦 Kurir Paket Toko Online tiba! ${escapeHtml(deliveryRes.summaryLines.join(', '))} (${deliveryRes.totalItems} item) sudah masuk stok gudang kos.`
    );
  }
  host.ensureWeeklyChallenge();
  host.updateSeasonEventOnNewDay(events);
  host.maybeTriggerSocialDrama(events);
  const negoActions = tickPendingRentNegotiations(st);
  for (const act of negoActions) {
    host.pushWaSimple(act.roomIndex, act.waText);
    if (act.eventText) events.push(act.eventText);
  }
  pruneLongSessionHistory(st);
  if (st.day % 3 === 0) {
    const occForRev = rooms.filter((r) => r.tenant);
    if (occForRev.length > 0) {
      const pickR = occForRev[Math.floor(Math.random() * occForRev.length)];
      const sat = pickR.tenant!.satisfaction ?? 80;
      const stars = sat >= 85 ? 5 : sat >= 70 ? 4 : sat >= 50 ? 3 : 2;
      const msg =
        stars >= 5
          ? `Kamar ${pickR.id} bersih, nyaman, dan Juragan ramah banget! Recommended di CariKos.`
          : stars === 4
            ? `Kosan enak & lokasi strategis, tinggal tambah fasilitas biar makin mantap.`
            : `Lumayan oke, semoga fasilitas & respon perbaikannya bisa makin cepat ya.`;
      host.addCariKosReview(pickR.tenant!.name, stars, msg, `Kamar ${pickR.id}`);
    }
  }
  if (st.weather === 'rain') {
    events.push('Hari ini turun hujan! Warga & anak kos di luar memakai payung.');
  }

  // Happy Streak Bonus: reward consecutive days of keeping all tenants happy (>=75%) with zero unresolved complaints!
  const activeTenantsNow = rooms.filter((r) => r.tenant).map((r) => r.tenant!);
  const allHappyNow = areAllTenantsHappy(activeTenantsNow);
  st.happyStreakDays = nextHappyStreak(st.happyStreakDays ?? 0, allHappyNow);
  if (allHappyNow && st.happyStreakDays >= 2) {
    const streakBonus = host.scaleRewardByLevel(4_000) * Math.min(5, st.happyStreakDays);
    st.money += streakBonus;
    st.totalEarned += streakBonus;
    host.logBankTx(`Bonus Streak Kos Ramah (${st.happyStreakDays} Hari)`, streakBonus, 'lainnya');
    events.push(
      `Streak Kos Ramah ${st.happyStreakDays} hari berturut-turut! Anak kos kasih bonus apresiasi +${formatRupiah(streakBonus)}!`
    );
  }
}
