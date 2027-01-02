import { roomLitterChance } from '../../game/tenant/yardLife.ts';
import { refreshIdentity } from '../../game/core/kosIdentity.ts';
import { recordTenantDeparture } from '../../game/tenant/tenantDeparture.ts';
import type { GameState, RoomState } from '../../types.ts';
import { computeRoomRent, formatRp as formatRupiah } from '../../data/data.ts';
import {
  BILLING_CYCLE_DAYS,
  ECONOMY_CONFIG,
  effectiveLateChance,
  getRatingTierInfo,
} from '../../data/economyConfig.ts';
import { getContractPeriodText, nextContractBillDay } from '../../game/economy/rentContracts.ts';
import {
  getRoomChemistrySummary,
  pickNeighborClashForWaMediation,
} from '../../game/tenant/neighborChemistry.ts';
import { getDifficulty, scaleLateChance } from '../../game/core/difficulty.ts';
import { ALL_FURNITURE_TYPES } from '../../game/core/furniture.ts';
import {
  PREVENTIVE_SERVICE_WEAR_SCALE,
  isPreventiveMaintenanceActive,
} from '../../game/core/preventiveMaintenance.ts';
import { runPakRtAccreditationInspection } from '../../game/core/accreditation.ts';
import { getBathroomWearScale } from '../../game/economy/greenUtilities.ts';
import { pushPhoneBadge } from '../../game/core/phoneBadge.ts';
import { evaluateZeroSatisfactionMoveOut } from '../../game/core/qaResilience.ts';
import { decideRentDay } from '../../game/economy/rentDay.ts';
import { finalizeBillingCycleForTenant } from '../../game/economy/rentUpgrade.ts';
import { getRoomBlock } from '../../game/economy/roomRent.ts';
import { getFrontOfRoomTrashCoords } from '../../game/save/saveState.ts';
import { shouldWarnMoveOut } from '../../game/tenant/tenantRules.ts';
import {
  computeTenantLoyalty,
  describeMoveOutReason,
  loyaltyLateChanceMultiplier,
} from '../../game/tenant/tenantLoyalty.ts';
import { applyDailyYardPetHarmony } from '../../game/tenant/yardPetHarmony.ts';
import { CHARACTER_ARCS } from '../../story/arcs.ts';
import { getCurrentPlayerLevel, getRivalStats } from '../../story/story.ts';
import type { AdvanceDayCtx } from './types.ts';

/** Fase 4: keausan furnitur, tagihan & keputusan sewa tiap penghuni, teaser arc, & rating kebersihan. */
export function settleTenantsAndRating(ctx: AdvanceDayCtx): void {
  const { st, rooms, events, risk } = ctx;
  const identityNews = refreshIdentity(st);
  if (identityNews) events.push(identityNews);
  // Furniture condition degradation + Tenant billing, polite-pay, keluar setelah nunggak kelamaan, & WA arc teasers!
  const disciplineActive = st.day <= (risk.evictDisciplineUntilDay ?? 0);
  const difficulty = getDifficulty(st);
  const rival = getRivalStats(st);
  rooms.forEach((r, rIdx) => {
    const roomHasBroken = applyFurnitureWearRoom(st, r, events);
    if (r.tenant) {
      const chem = getRoomChemistrySummary(rooms, r.id);
      if (chem.satisfactionDailyDelta !== 0) {
        ctx.host.adjustTenantSatisfaction(r.tenant, chem.satisfactionDailyDelta);
      }
    }
    settleRoomRentDay(ctx, r, rIdx, roomHasBroken, disciplineActive, difficulty, rival);
  });
  // #35 Mediasi ringan via WA bila ada tetangga kamar bersebelahan yang bentrok kebiasaan
  const clash = pickNeighborClashForWaMediation(st);
  if (clash) {
    const rIdx = rooms.findIndex((r) => r.id === clash.roomAId);
    if (rIdx >= 0) {
      ctx.sp.lastNeighborMediationDay = st.day;
      ctx.host.pushWaSimple(
        rIdx,
        `Juragan, boleh bantu tengahi sebentar? Kamar ${clash.roomAId} (${clash.tenantAName}) & Kamar ${clash.roomBId} (${clash.tenantBName}) agak beda jam aktivitas (${clash.label}). Mampir ngobrol atau ingatkan jam tenang ya!`,
        { name: clash.tenantAName, role: `Tetangga Kamar ${clash.roomAId}` }
      );
      events.push(`⚡ Gesekan tetangga Kamar ${clash.roomAId} & ${clash.roomBId} (${clash.label}) — cek WA untuk mediasi ringan.`);
    }
  }
  settleCleanlinessRatingBump(ctx);
}

/** Hitung penurunan kondisi furnitur satu kamar untuk 1 hari & cek risiko servis tukang murah. */
export function applyFurnitureWearRoom(st: GameState, r: RoomState, events: string[]): boolean {
  // Furniture wear & cheap-repair rebreak check
  if (!r.furnitureCondition) r.furnitureCondition = {};
  let roomHasBroken = false;
  const earlyWearScale = getCurrentPlayerLevel(st) <= 5 ? 0.4 : 1;
  const preventiveWearScale = isPreventiveMaintenanceActive(st) ? PREVENTIVE_SERVICE_WEAR_SCALE : 1;
  const totalWearScale = earlyWearScale * preventiveWearScale;
  for (const fId of ALL_FURNITURE_TYPES) {
    if (!r.furniture[fId]) continue;
    const cur = r.furnitureCondition[fId] ?? 100;
    const bathroomWearScale = getBathroomWearScale(st, fId);
    const wear =
      (fId === 'ac'
        ? ECONOMY_CONFIG.maintenance.acDailyWear
        : ECONOMY_CONFIG.maintenance.dailyWearMin +
          Math.random() * (ECONOMY_CONFIG.maintenance.dailyWearMax - ECONOMY_CONFIG.maintenance.dailyWearMin)) *
      totalWearScale *
      bathroomWearScale;
    let nextCond = Math.max(0, +(cur - wear).toFixed(1));
    if (
      r.cheapRepairRiskUntilDay?.[fId] &&
      st.day <= r.cheapRepairRiskUntilDay[fId]! &&
      Math.random() < ECONOMY_CONFIG.maintenance.cheapTechRebreakChance * 0.45
    ) {
      nextCond = 20;
      delete r.cheapRepairRiskUntilDay[fId];
      events.push(`🔧 Servis tukang murah di Kamar ${r.id} (${fId}) kambuh rusak lagi!`);
    }
    r.furnitureCondition[fId] = nextCond;
    if (nextCond < ECONOMY_CONFIG.maintenance.brokenThreshold) {
      roomHasBroken = true;
    }
  }
  return roomHasBroken;
}

function settleRoomRentDay(
  ctx: AdvanceDayCtx,
  r: RoomState,
  rIdx: number,
  roomHasBroken: boolean,
  disciplineActive: boolean,
  difficulty: ReturnType<typeof getDifficulty>,
  rival: ReturnType<typeof getRivalStats>
): void {
  const { host, st, trashSpots, events, sp } = ctx;
  if (!r.tenant) return;
  const t = r.tenant;
  t.daysStayed += 1;
  if (!t.nextBillDay) {
    t.nextBillDay = nextContractBillDay(st.day, t.contractType);
  } else if (!t.contractBonusMonths && t.contractType !== 'quarterly' && t.nextBillDay > st.day + BILLING_CYCLE_DAYS) {
    // Clamp legacy 30-day saves so existing tenants switch smoothly to the 10-day billing cycle
    t.nextBillDay = st.day + BILLING_CYCLE_DAYS;
  }

  if (roomHasBroken) {
    host.adjustTenantSatisfaction(t, -ECONOMY_CONFIG.maintenance.brokenSatisfactionDropPerDay);
    if (st.day % 2 === 0) {
      host.pushWaSimple(
        rIdx,
        `Juragan, ada barang di Kamar ${r.id} kondisinya udah rusak (<30%)! Tolong segera diservis dong biar nyaman.`
      );
    }
  }

  const zeroSatRes = evaluateZeroSatisfactionMoveOut(st, rIdx);
  if (zeroSatRes.movedOut) {
    if (zeroSatRes.waText && zeroSatRes.tenantName) {
      host.pushWaSimple(rIdx, zeroSatRes.waText, {
        name: zeroSatRes.tenantName,
        role: t.archetypeLabel || 'Anak Kos',
      });
    }
    if (zeroSatRes.reviewText && zeroSatRes.tenantName) {
      host.addCariKosReview(zeroSatRes.tenantName, 1, zeroSatRes.reviewText, 'Pindah');
    }
    if (zeroSatRes.eventText) events.push(zeroSatRes.eventText);
    return;
  }

  // Keputusan harian sewa dihitung modul murni `decideRentDay` (bisa dites), efeknya tetap di sini.
  const dayReachesBill = t.rentStatus !== 'late' && typeof t.nextBillDay === 'number' && st.day >= t.nextBillDay;
  // P4-29: penghuni yang loyal lebih jarang telat bayar (0.6×–1.15× dari peluang dasarnya).
  const loyaltyMult = loyaltyLateChanceMultiplier(computeTenantLoyalty(st, r.id, t));
  const rentDay = decideRentDay({
    day: st.day,
    rentStatus: t.rentStatus,
    missedPayments: t.missedPayments,
    politePayDay: t.politePayDay,
    politeEvictOnMiss: t.politeEvictOnMiss,
    nextBillDay: t.nextBillDay,
    // Undian hanya diambil saat tagihan benar-benar jatuh tempo, supaya urutan acak tidak bergeser.
    isLateRoll: dayReachesBill
      ? Math.random() <
        scaleLateChance(effectiveLateChance(t.trait, t.lateChance, disciplineActive) * loyaltyMult, difficulty) *
          (st.kosIdentity === 'karyawan' ? 0.8 : 1)
      : false,
  });

  if (rentDay.kind === 'evict_promise_broken') {
    // Janji "bayar besok" tidak ditepati → penghuni dipersilakan keluar, deposit jadi pengaman.
    const deposit = t.depositPaid ?? 0;
    if (deposit > 0) {
      st.money += deposit;
      st.totalEarned += deposit;
      host.logBankTx(`Deposit Penghuni Keluar Kamar ${r.id} (${t.name})`, deposit, 'sewa');
    }
    // P4-28: teks perpisahan mengikuti alasan pindah yang sebenarnya.
    const leaveTexts = describeMoveOutReason('janji_dilanggar', t.name, r.id);
    const depositNote = deposit > 0 ? ` Deposit ${formatRupiah(deposit)} jadi pengaman.` : '';
    events.push(`${leaveTexts.icon} ${leaveTexts.eventText}${depositNote}`);
    // Kabari juga lewat WA, jangan cuma di ringkasan pagi, biar Juragan tahu kamar kosong.
    host.pushWaSimple(rIdx, leaveTexts.waText, {
      name: t.name,
      role: t.archetypeLabel || 'Anak Kos',
    });
    // Sama seperti diusir: yang keluar karena nunggak BUKAN alumni yang merekomendasikan kos.
    recordTenantDeparture(st, r, 'janji_dilanggar');
    if (sp.tenantRoster) delete sp.tenantRoster[String(r.id)];
    r.tenant = null;
    return;
  } else if (rentDay.kind === 'pay_promise') {
    const fullRent =
      t.agreedRent || computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme, getRoomBlock(r));
    const rent = Math.max(0, fullRent - (t.partialRentPaid ?? 0));
    t.rentStatus = 'paid';
    host.recordWeeklyProgress('collect_rent');
    t.missedPayments = 0;
    t.politePayDay = undefined;
    t.politeEvictOnMiss = false;
    t.partialRentPaid = 0;
    t.nextBillDay = nextContractBillDay(st.day, t.contractType);
    st.money += rent;
    st.totalEarned += rent;
    host.logBankTx(`Pelunasan Sewa Kamar ${r.id} (${t.name})`, rent, 'sewa');
    events.push(`✅ ${t.name} (Kamar ${r.id}) menepati janji melunasi sisa sewa +${formatRupiah(rent)}!`);
    if (t.graceBonusEligible && Math.random() < ECONOMY_CONFIG.collection.graceTipBonusChance) {
      const tip = ECONOMY_CONFIG.collection.graceTipBonusAmount;
      st.money += tip;
      st.totalEarned += tip;
      host.clampRating(0.08, 'satisfaction');
      host.logBankTx(`Tip Terima Kasih Tempo (${t.name})`, tip, 'sewa');
      events.push(`💛 ${t.name} kasih bonus terima kasih +${formatRupiah(tip)} & review bagus!`);
    }
    t.graceBonusEligible = false;
    const cycleRes = finalizeBillingCycleForTenant(st, rIdx);
    if (cycleRes.movedOut) {
      // P4-28: alasan pindah "menolak kenaikan tarif" punya teks sendiri.
      const leaveTexts = describeMoveOutReason('tarif_naik', cycleRes.tenantName, r.id);
      events.push(`${leaveTexts.icon} ${leaveTexts.eventText}`);
      host.pushWaSimple(rIdx, leaveTexts.waText, {
        name: cycleRes.tenantName,
        role: t.archetypeLabel || 'Anak Kos',
      });
      return;
    } else if (cycleRes.promotedRent) {
      events.push(`📈 Tarif baru Kamar ${r.id} (${cycleRes.tenantName}) mulai aktif: ${formatRupiah(cycleRes.promotedRent)}/${getContractPeriodText(t.contractType)}.`);
    }
  } else if (rentDay.kind === 'keep_late') {
    t.missedPayments = rentDay.missedPayments;
  } else if (rentDay.kind === 'flee') {
    // Nunggak kelamaan (fleeAfterLateDays) → keluar tanpa bayar.
    t.missedPayments = rentDay.missedPayments;
    const deposit = t.depositPaid ?? 0;
    if (deposit > 0) {
      st.money += deposit;
      st.totalEarned += deposit;
      host.logBankTx(`Deposit Penghuni Kabur Kamar ${r.id} (${t.name})`, deposit, 'sewa');
    }
    // P4-28: teks "kabur karena nunggak" konsisten dengan alasannya.
    const leaveTexts = describeMoveOutReason('nunggak', t.name, r.id);
    const depositNote = deposit > 0 ? ` Deposit ${formatRupiah(deposit)} jadi pengaman.` : '';
    events.push(`${leaveTexts.icon} ${leaveTexts.eventText}${depositNote}`);
    // Pesan perpisahan di WA supaya kaburnya kelihatan di HP, bukan cuma di ringkasan pagi.
    host.pushWaSimple(rIdx, leaveTexts.waText, { name: t.name, role: t.archetypeLabel || 'Anak Kos' });
    recordTenantDeparture(st, r, 'nunggak');
    // Kabur tanpa bayar juga bukan alumni: jangan sampai dapat bonus +0,05★ rekomendasi.
    if (sp.tenantRoster) delete sp.tenantRoster[String(r.id)];
    r.tenant = null;
    return;
  } else if (rentDay.kind === 'start_late' || rentDay.kind === 'start_due') {
    const isLate = rentDay.kind === 'start_late';
    t.rentStatus = isLate ? 'late' : 'due';
    t.missedPayments = rentDay.missedPayments;
    // Notifikasi badge HP: tagihan sewa jatuh tempo.
    pushPhoneBadge(st, 'due');
    events.push(
      isLate
        ? `Tagihan bulanan Kamar ${r.id} (${t.name}) jatuh tempo & mulai nunggak!`
        : `Tagihan bulanan Kamar ${r.id} (${t.name}) jatuh tempo hari ini!`
    );
  }

  // Send WA teaser when a named tenant's next 3-step arc unlocks!
  if (t.storyArcId && !t.storyArcDone && !t.storyArcFailed) {
    const arcDef = CHARACTER_ARCS[t.storyArcId];
    const nextStep = arcDef?.steps[t.storyArcStep ?? 0];
    if (
      nextStep &&
      t.daysStayed >= nextStep.minDaysStayed &&
      t.lastArcTriggerDay !== st.day &&
      (t.lastArcTriggerDay ?? 0) < st.day - 1
    ) {
      t.lastArcTriggerDay = st.day;
      host.pushWaSimple(rIdx, nextStep.waTeaser);
      events.push(`💬 WA baru dari ${t.name} (Kamar ${r.id}): ingin ngobrol soal cerita pribadinya!`);
    }
  }

  // Kos Melati rivalry / low-rating move-out threat (1.5-2.4★ or losing to Kos Melati)
  const tierNow = getRatingTierInfo(st.rating);
  if (
    shouldWarnMoveOut({
      testMode: Boolean(st.testMode),
      tierId: tierNow.id,
      rivalActive: rival.kosMelatiActive,
      rivalWinning: rival.isWinning,
      rating: st.rating,
      rivalRating: rival.rivalRating,
      day: st.day,
      satisfaction: t.satisfaction,
    })
  ) {
    host.pushWaSimple(
      rIdx,
      `Juragan, jujur saya lagi mikir pindah ke Kos Melati di seberang karena lebih murah & di sini fasilitasnya lagi turun. Tolong perbaiki ya!`
    );
    events.push(`⚠️ ${t.name} (Kamar ${r.id}) kirim WA mengancam pindah ke Kos Melati!`);
  }

  // Cleanliness & Satisfaction -> natural Rating contribution!
  const dirtyCount = trashSpots.filter((s) => s.active).length;
  if (dirtyCount === 0 && !roomHasBroken && !st.wifiBroken) {
    host.adjustTenantSatisfaction(t, 2);
  } else if (dirtyCount >= 3) {
    host.adjustTenantSatisfaction(t, -4);
  }
  if (Math.random() < roomLitterChance(t)) {
    let spot = trashSpots.find((s) => s.roomIndex === rIdx);
    if (!spot) {
      const pos = getFrontOfRoomTrashCoords(r);
      spot = { id: `t_r${rIdx}`, roomIndex: rIdx, x: pos.x, z: pos.z, active: false };
      trashSpots.push(spot);
    }
    spot.active = true;
  }
}

/** Bonus rating kebersihan harian bila kos bersih dan kepuasan rata-rata penghuni >= 75%. */
export function settleCleanlinessRatingBump(ctx: AdvanceDayCtx): void {
  const { host, st, rooms, trashSpots, events } = ctx;
  // Bonus suasana hidup Taman/Kolam Mewah & peliharaan kos (+kepuasan harian & peluang review 5★)
  if (ctx.occupiedCount > 0) {
    const harmony = applyDailyYardPetHarmony(
      st,
      (author, stars, text, tag) => host.addCariKosReview(author, stars, text, tag),
      events
    );
    if (harmony.reviewPosted) {
      host.clampRating(0.05, 'satisfaction');
    }
  }
  // Inspeksi Akreditasi Kos Teladan (tiap 14 hari) oleh Pak RT Hendra
  const accred = runPakRtAccreditationInspection(st, events);
  if (accred.promoted) {
    host.clampRating(0.15, 'cleanliness');
  }
  // Cleanliness & high-satisfaction daily rating bump (slow & meaningful!)
  const dirtyNow = trashSpots.filter((s) => s.active).length;
  if (dirtyNow === 0 && ctx.occupiedCount > 0) {
    const avgSat =
      rooms.filter((r) => r.tenant).reduce((a, r) => a + (r.tenant!.satisfaction ?? 74), 0) / ctx.occupiedCount;
    if (avgSat >= 75) {
      host.clampRating(0.04, 'cleanliness');
    }
  }
}
