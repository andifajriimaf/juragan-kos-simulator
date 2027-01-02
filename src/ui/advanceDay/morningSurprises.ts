import { yardLitterChance } from '../../game/tenant/yardLife.ts';
import { offerInvitation } from '../../game/tenant/courtyard.ts';
import { availableVisit, canSayGoodbye, kosLifeMorning } from '../../game/tenant/kosLife.ts';
import { escapeHtml } from '../html.ts';
import { recordTenantDeparture } from '../../game/tenant/tenantDeparture.ts';
import { generateProspectiveTenant } from '../../data/data.ts';
import { ECONOMY_CONFIG, getRatingTierInfo } from '../../data/economyConfig.ts';
import { isStaffOnStrike } from '../../game/economy/staffSalary.ts';
import { runUjangMorningAutomation } from '../../game/core/automationUpgrades.ts';
import { isPreventiveMaintenanceActive } from '../../game/core/preventiveMaintenance.ts';
import { isProspectiveArrivalWindowOpen } from '../../game/core/gameClockTick.ts';
import { groundFloorFullyOccupied, isRoomFloorFull } from '../../game/progressionRules.ts';
import { createRandomComplaintForRoom } from '../../game/tenant/complaints.ts';
import { CHARACTER_ARCS } from '../../story/arcs.ts';
import { createNamedArcTenant, getCurrentPlayerLevel, pickNextNamedArcForChapter } from '../../story/story.ts';
import {
  getBirthdaysForDate,
  getCalendarDateNumber,
  tryCreateTenantReferralProspect,
  tryTriggerAlumniGiftEvent,
} from '../../story/socialLifeEvents.ts';
import { getHighestAvailableRoomClass } from '../../game/economy/roomRent.ts';
import {
  canTriggerNegativeEvent,
  getLampBreakChance,
  getWifiBreakChance,
  recordLampBreak,
  recordRandomEvent,
  recordWifiBreak,
  syncRepairCooldowns,
} from '../../game/core/randomEventRules.ts';
import { sfx } from '../../audio/index.ts';
import type { AdvanceDayCtx } from './types.ts';

/** Fase 5: keluhan spontan, reset energi, gangguan pagi, progres utang/darurat rating, & spawn calon penghuni. */
export function settleMorningSurprises(ctx: AdvanceDayCtx): void {
  const { host, st, rooms, trashSpots, events, risk, sp } = ctx;
  const preventiveActive = isPreventiveMaintenanceActive(st);
  // P4-42: catat perbaikan WiFi/lampu yang sudah dilakukan sebelum undian kerusakan baru.
  syncRepairCooldowns(st, sp);
  // Room renovation request / maintenance complaint via WA (every 2-3 days)
  const hasAnyUnresolvedComplaint = rooms.some((r) => r.tenant?.complaint && !r.tenant.complaint.resolved);
  const daysSinceLastComplaint = st.day - (sp.lastComplaintDay ?? -99);
  const activeRooms = rooms.filter((r) => r.tenant && (!r.tenant.complaint || r.tenant.complaint.resolved));
  if (
    !hasAnyUnresolvedComplaint &&
    daysSinceLastComplaint >= 2 &&
    activeRooms.length > 0 &&
    canTriggerNegativeEvent(sp, st.day) &&
    Math.random() < (st.weather === 'rain' ? 0.55 : 0.45)
  ) {
    const targetRoom = activeRooms[Math.floor(Math.random() * activeRooms.length)];
    const targetIdx = rooms.indexOf(targetRoom);
    const cmp = createRandomComplaintForRoom(targetRoom, st.day, Math.random, getCurrentPlayerLevel(st), {
      blockAFull: groundFloorFullyOccupied(st),
      floorFull: isRoomFloorFull(st, targetRoom),
      hasWifiPro: Boolean(st.upgrades.wifi_pro),
      hasRakSepatu: Boolean(st.upgrades.rak_sepatu),
      occupiedCount: ctx.occupiedCount,
      preventiveActive,
    });
    targetRoom.tenant!.complaint = cmp;
    sp.lastComplaintDay = st.day;
    recordRandomEvent(sp, st.day, 'negative');
    host.pushWaComplaint(targetIdx, cmp);
    events.push(`💬 Permintaan renovasi / keluhan baru via WA dari ${targetRoom.tenant!.name} (Kamar ${targetRoom.id})!`);
  }

  // Reset Energy to 100% after sleep
  st.energy = 100;

  // Random yard trash (if no Kang Ujang or Kang Ujang on strike)
  if (
    (!st.staffHired || isStaffOnStrike(st, 'ujang', st.day)) &&
    canTriggerNegativeEvent(sp, st.day) &&
    Math.random() < yardLitterChance(st)
  ) {
    const yardSpots = trashSpots.filter((s) => s.roomIndex === null && !s.active);
    if (yardSpots.length > 0) {
      yardSpots[Math.floor(Math.random() * yardSpots.length)].active = true;
      recordRandomEvent(sp, st.day, 'negative');
    }
  }

  // Random WiFi outage & broken lamp (diredam saat Servis Preventif Mingguan Kang Ujang aktif)
  // P4-39: peluang dasar WiFi rusak 30%/hari (12% bila WiFi Pro), dipengaruhi kesulitan & masa jeda P4-42.
  const wifiChance = getWifiBreakChance(st, sp);
  if (wifiChance > 0 && canTriggerNegativeEvent(sp, st.day) && Math.random() < wifiChance) {
    st.wifiBroken = true;
    recordWifiBreak(sp, st.day);
    events.push('Router WiFi di teras mendadak merah! Segera restart.');
  }
  // P4-40: peluang lampu kamar rusak 20%/hari saat memenuhi syarat, dipengaruhi kesulitan & masa jeda P4-42.
  const lampChance = getLampBreakChance(st, sp);
  if (lampChance > 0 && canTriggerNegativeEvent(sp, st.day) && Math.random() < lampChance) {
    const workingRooms = rooms.filter((r) => !r.lampBroken);
    if (workingRooms.length > 0) {
      const picked = workingRooms[Math.floor(Math.random() * workingRooms.length)];
      picked.lampBroken = true;
      recordLampBreak(sp, st.day, picked.id);
      events.push(`Lampu Kamar ${picked.id} putus!`);
    }
  }

  // Otomasi pagi Kang Ujang: bersihkan sampah halaman & bereskan perbaikan ringan otomatis
  const autoUjang = runUjangMorningAutomation(st);
  if (autoUjang.ran && (autoUjang.trashCleared > 0 || autoUjang.lampsFixed > 0 || autoUjang.wifiFixed)) {
    const doneParts: string[] = [];
    if (autoUjang.trashCleared > 0) doneParts.push(`${autoUjang.trashCleared} sampah halaman`);
    if (autoUjang.lampsFixed > 0) doneParts.push(`${autoUjang.lampsFixed} lampu kamar`);
    if (autoUjang.wifiFixed) doneParts.push('restart WiFi');
    events.push(`🧹 Otomasi Kang Ujang bereskan pagi ini: ${doneParts.join(', ')}!`);
  }

  // Debt & Negative Balance progression (1: minus -> power cut + strike; 2: 14-day critical mission; 3: Juragan Bangkrut!)
  if (!st.testMode) {
    if (st.money < 0) {
      risk.powerCutUntilDay = st.day + ECONOMY_CONFIG.debt.powerCutDaysOnMinus;
      risk.staffStrikeUntilDay = st.day + 1;
      st.wifiBroken = true;
      if (risk.criticalDebtStartDay == null) {
        risk.criticalDebtStartDay = st.day;
        host.pushWaSimple(
          0,
          'Juragan, saldo kos minus! Listrik diputus 1 hari & staf mogok. Kamu punya 14 hari untuk melunasi utang atau kos terancam disita!',
          { name: 'Pak RT Hendra', role: 'Peringatan Keuangan' }
        );
      }
      const elapsed = st.day - risk.criticalDebtStartDay;
      events.push(
        `🚨 SALDO MINUS! Listrik diputus 1 hari & masa kritis "Lunasi Utang" (${Math.max(0, ECONOMY_CONFIG.debt.criticalDebtDays - elapsed)} hari lagi).`
      );
      if (elapsed >= ECONOMY_CONFIG.debt.criticalDebtDays) {
        ctx.bankruptcyTriggered = 'Gagal melunasi saldo minus & utang dalam 14 hari masa kritis.';
      }
    } else if (risk.loanBalance <= 0) {
      risk.criticalDebtStartDay = null;
    }

    // Rating < 1.5 Emergency Mission ("Selamatkan Nama Kos" 7 days)
    if (st.rating < ECONOMY_CONFIG.ratingTiers.crisisMin && risk.emergencyRescueStartDay == null) {
      risk.emergencyRescueStartDay = st.day;
      host.pushWaSimple(
        0,
        'GAWAT! Nama kos viral jelek di grup WA kampung (Rating <1,5★)! Naikkan rating ke 2,0★ dalam 7 hari atau kos bangkrut!',
        { name: 'Grup WA Kampung RT 04', role: 'Misi Darurat' }
      );
      // Mass move-out: 1 tenant leaves immediately
      const leaveRoom = rooms.find((r) => r.tenant);
      if (leaveRoom?.tenant) {
        events.push(`😱 ${leaveRoom.tenant.name} (Kamar ${leaveRoom.id}) langsung pindah karena rating kos <1,5★!`);
        // Pindah karena kos jelek juga bukan alumni yang merekomendasikan kos.
        recordTenantDeparture(st, leaveRoom, 'kepuasan_anjlok');
        if (sp.tenantRoster) delete sp.tenantRoster[String(leaveRoom.id)];
        leaveRoom.tenant = null;
      }
    }
    // Setelah misi aktif, targetnya 2,0★, bukan sekadar keluar dari zona <1,5★.
    if (risk.emergencyRescueStartDay != null) {
      if (st.rating >= ECONOMY_CONFIG.ratingTiers.emergencyTargetRating) {
        risk.emergencyRescueStartDay = null;
        events.push('🎉 Misi Darurat "Selamatkan Nama Kos" BERHASIL! Reputasi kos mulai pulih.');
      } else {
        const left = ECONOMY_CONFIG.ratingTiers.emergencyRescueDays - (st.day - risk.emergencyRescueStartDay);
        if (left <= 0) {
          ctx.bankruptcyTriggered = 'Gagal menyelesaikan misi darurat "Selamatkan Nama Kos" dalam 7 hari.';
        }
      }
    }
  }

  // #38 Pengingat hari ulang tahun warga RT 04 & penghuni kos di pagi hari
  const todayBirthdays = getBirthdaysForDate(st, getCalendarDateNumber(st.day));
  if (todayBirthdays.length > 0) {
    const names = todayBirthdays.map((b) => b.name).join(', ');
    const mealHint = todayBirthdays.some(b => b.roomId !== undefined) ? ' Cek menu favorit di Kalender.' : '';
    events.push(`🎂 Ulang tahun ${names}! Bingkisan hari ini memberi 2× ♥.${mealHint}`);
  }

  const moment = kosLifeMorning(st);
  if (moment) {
    if (moment.satisfaction) for (const resident of moment.residents) host.adjustTenantSatisfaction(resident, moment.satisfaction);
    if (moment.rating) host.clampRating(moment.rating, 'satisfaction');
    host.pushWaSimple(moment.roomIndex, moment.text, moment.roomIndex < 0 ? { name: moment.sender, role: 'Alumni Kos' } : undefined);
    const benefit = moment.rating ? '+' + moment.rating.toFixed(2) + '★' : '+' + moment.satisfaction + ' kepuasan';
    events.push('💌 ' + escapeHtml(moment.sender) + ' · ' + benefit + ' · Baca WA atau Prestasi → Cerita');
  } else if (availableVisit(st)?.person.day === st.day - 3) {
    events.push('🎓 Ada kabar alumni. Buka HP → Prestasi → Cerita untuk mengundang mereka.');
  }

  const leaving = rooms.findIndex((_, index) => canSayGoodbye(st, index));
  if (leaving >= 0) events.push('🏡 Kamar ' + rooms[leaving].id + ' bisa pamit baik-baik hari ini. Ajak ngobrol jika ingin melepasnya jadi alumni. Tanpa tindakan, sewa tetap berjalan.');

  // #41 Kabar & oleh-oleh dari alumni kos yang sudah lulus/pindah
  const alumniGift = moment?.roomIndex === -1 ? null : tryTriggerAlumniGiftEvent(st);
  if (alumniGift?.triggered && alumniGift.alumniName && alumniGift.waMessage) {
    host.pushWaSimple(0, alumniGift.waMessage, { name: alumniGift.alumniName, role: 'Alumni Kos' });
    if (alumniGift.ratingDelta && alumniGift.ratingDelta > 0) {
      host.clampRating(alumniGift.ratingDelta, 'satisfaction');
    }
    if (alumniGift.kind === 'five_star_review') {
      host.addCariKosReview(
        alumniGift.alumniName,
        5,
        'Dulu nyaman banget ngekos di sini, Juragannya ramah & fasilitas terawat! Rekomendasi ★★★★★ buat anak rantau!',
        'Alumni Kos'
      );
    }
    if (alumniGift.moneyDelta && alumniGift.moneyDelta > 0) {
      host.logBankTx(`Oleh-oleh Alumni (${alumniGift.alumniName})`, alumniGift.moneyDelta, 'lainnya');
    }
    if (alumniGift.summaryLine) events.push(alumniGift.summaryLine);
  }

  const invitation = !alumniGift?.triggered && !ctx.bankruptcyTriggered && offerInvitation(st);
  if (invitation) events.push('🌿 ' + invitation.title + ' · Hari ini di HP → Prestasi → Cerita. Boleh dilewati.');

  // #33 Jalur Referensi Teman: penghuni puas (≥85%) & ♥≥3 mengirim rekomendasi teman via WA
  const referral = tryCreateTenantReferralProspect(
    st,
    host.getAvailableRoomRents(),
    host.getExistingTenantNames()
  );
  if (referral.triggered && referral.prospect && referral.referrerName && referral.waMessage) {
    const refIdx = Math.max(0, rooms.findIndex((r) => r.id === referral.referrerRoomId));
    st.prospectiveTenant = referral.prospect;
    st.prospectiveArrivedDay = st.day;
    st.prospectiveArrivedHour = st.timeOfDay;
    host.pushWaSimple(refIdx, referral.waMessage, {
      name: referral.referrerName,
      role: `Penghuni Kamar ${referral.referrerRoomId}`,
    });
    events.push(
      `🤝 Referensi Teman dari ${referral.referrerName}: ${referral.prospect.name} langsung datang ke gerbang (kepuasan awal +10%)!`
    );
    sfx.playBell();
    return;
  }

  // Mulai Hari 2+ (setelah intro/penghuni pertama): pagi 06.00–12.00 bebas tanpa calon penyewa
  // supaya Juragan bisa fokus urus Lahan Usaha dulu; calon penyewa akan datang siang–malam (12.00–20.00).
  const hasEmptyRoom = rooms.some((r) => !r.tenant);
  const canSpawnAtMorning =
    Boolean(st.testMode) || isProspectiveArrivalWindowOpen(st.day, st.timeOfDay, st.tenantsServed);
  if (!canSpawnAtMorning) {
    st.prospectiveTenant = null;
    st.prospectiveArrivedDay = undefined;
    st.prospectiveArrivedHour = undefined;
    if (hasEmptyRoom) {
      events.push('Calon penyewa kos mulai berdatangan siang–malam (12.00–20.00) — pagi ini leluasa urus Kebun & Danau dulu!');
    }
    return;
  }

  // Spawn new prospective tenant (testMode atau masih dalam jendela intro)
  const hasACRoom = rooms.some((r) => !r.tenant && Boolean(r.furniture.ac));
  const tierFinal = getRatingTierInfo(st.rating);
  let spawnChance = Math.min(1, 0.85 * tierFinal.spawnMultiplier * Math.max(0.85, Math.min(1.15, 1 + ((st.reputation ?? 60) - 60) / 200)));
  if (risk.badReviewPenaltyUntilDay && st.day <= risk.badReviewPenaltyUntilDay) {
    spawnChance *= 0.45;
  }
  if (st.promoDiscountActive || st.bannerInstalled) {
    spawnChance = Math.min(1, spawnChance * 1.45);
  }
  if (hasEmptyRoom && (st.day <= 2 || st.testMode || Math.random() < spawnChance)) {
    const nextNamed = pickNextNamedArcForChapter(st);
    if (nextNamed) {
      st.prospectiveTenant = createNamedArcTenant(nextNamed, host.getAvailableRoomRents());
      st.prospectiveArrivedDay = st.day;
      st.prospectiveArrivedHour = st.timeOfDay;
      events.push(`⭐ Calon anak kos spesial (${st.prospectiveTenant.name} — ${CHARACTER_ARCS[nextNamed].roleLabel}) menunggu di gerbang!`);
    } else {
      st.prospectiveTenant = generateProspectiveTenant(
        hasACRoom,
        host.getAvailableRoomRents(),
        host.getExistingTenantNames(),
        getHighestAvailableRoomClass(st.rooms)
      );
      st.prospectiveArrivedDay = st.day;
      st.prospectiveArrivedHour = st.timeOfDay;
      events.push(`Calon anak kos baru (${st.prospectiveTenant.name}) menunggu di gerbang!`);
    }
    sfx.playBell();
  } else if (!hasEmptyRoom) {
    st.prospectiveTenant = null;
  } else {
    st.prospectiveTenant = null;
    events.push('Hari ini belum ada calon penghuni datang (cek Rating / aktifkan Promo di HP → m-Banking).');
  }
}
