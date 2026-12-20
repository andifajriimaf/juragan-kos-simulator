import { formatRp as formatRupiah } from '../../../data/data.ts';
import { finalizeBillingCycleForTenant } from '../../../game/economy/rentUpgrade.ts';
import { BILLING_CYCLE_DAYS, ECONOMY_CONFIG, nextRentBillDay, politePayDelayDays } from '../../../data/economyConfig.ts';
import { ensureStoryProgress } from '../../../story/story.ts';
import { CHARACTER_ARCS } from '../../../story/arcs.ts';
import { sfx } from '../../../audio/index.ts';
import { playActionJuice } from '../../hud/actionJuice.ts';
import type { TenantChoiceCtx } from './context.ts';

/** Terima sewa jatuh tempo, atau opsi penagihan penghuni yang nunggak (baik-baik, tempo, paksa). */
export function addRentChoices(ctx: TenantChoiceCtx): void {
  const { host, st, room, t, roomIndex, rent, choices } = ctx;
  if (t.rentStatus === 'due') {
    choices.push({
      label: `Terima uang sewa bulanan (+${formatRupiah(rent)})`,
      tone: 'success',
      onSelect: () => {
        t.rentStatus = 'paid';
        host.recordWeeklyProgress('collect_rent', 1);
        t.missedPayments = 0;
        t.politeEvictOnMiss = false;
        t.nextBillDay = nextRentBillDay(st.day);
        st.money += rent;
        st.totalEarned += rent;
        ensureStoryProgress(st).rentsCollectedCount += 1;
        host.logBankTx(`Sewa bulanan Kamar ${room.id} (${t.name})`, rent, 'sewa');
        const cycleRes = finalizeBillingCycleForTenant(st, roomIndex);
        sfx.playCash();
        playActionJuice({
          text: `+${formatRupiah(rent)}`,
          tone: 'money',
          onBurst: () => host.spawnRoomFeedback(roomIndex, 'cash'),
        });
        host.playPlayerGesture('celebrate', 1.1);
        if (!cycleRes.movedOut) host.playTenantGesture(roomIndex, 'nod', 1.1);
        host.toast(
          cycleRes.movedOut
            ? `Terima sewa terakhir ${cycleRes.tenantName} +${formatRupiah(rent)}. ${cycleRes.tenantName} pamit pindah & Kamar ${room.id} kini kosong.`
            : cycleRes.promotedRent
              ? `Terima sewa ${t.name} +${formatRupiah(rent)}! Tarif siklus depan mulai aktif: ${formatRupiah(cycleRes.promotedRent)}.`
              : `Terima sewa dari ${t.name} +${formatRupiah(rent)}! Tagihan berikut ${BILLING_CYCLE_DAYS} hari lagi.`
        );
        host.syncAndSave();
        host.closeModal();
      },
    });
  } else if (t.rentStatus === 'late') {
    const cc = ECONOMY_CONFIG.collection;
    const arcDef = t.storyArcId ? CHARACTER_ARCS[t.storyArcId] : null;
    const isSensitive = Boolean(arcDef?.sensitive || t.trait === 'ramah');
    const isBandel = Boolean(arcDef?.bandel || t.trait === 'berisik' || t.trait === 'pelit');
    const alreadyGivenGrace = Boolean(t.politePayDay && t.politePayDay >= st.day);
    const remainingLateRent = Math.max(0, rent - (t.partialRentPaid ?? 0));
    if (!alreadyGivenGrace) {
      choices.push({
        label: '1. Tagih baik-baik (janji bayar besok, bisa dicicil)',
        sublabel: 'Kepuasan tetap · Kalau besok tidak bayar, dia dipersilakan keluar',
        tone: 'primary',
        onSelect: () => {
          const delay = politePayDelayDays(Math.random());
          t.politePayDay = st.day + delay;
          t.politeEvictOnMiss = true;
          if (Math.random() < cc.politePartialChance && remainingLateRent > 0) {
            const half = Math.round(remainingLateRent * 0.5);
            t.partialRentPaid = (t.partialRentPaid ?? 0) + half;
            st.money += half;
            st.totalEarned += half;
            host.logBankTx(`Cicilan 50% Kamar ${room.id} (${t.name})`, half, 'sewa');
            sfx.playCash();
            host.toast(`${t.name} bayar cicilan ${formatRupiah(half)} dulu, sisanya besok.`);
          } else {
            sfx.playClick();
            host.toast(`${t.name} janji melunasi besok — kalau tidak, dia dipersilakan keluar.`);
          }
          host.syncAndSave();
          host.closeModal();
        },
      });
      choices.push({
        label: '2. Kasih tempo +3 hari (peluang tip & review bagus)',
        sublabel: `Kepuasan +${cc.graceSatisfactionGain} · Rating +${cc.graceRatingGain.toFixed(2)}★`,
        tone: 'success',
        onSelect: () => {
          t.politePayDay = st.day + cc.graceExtraDays;
          t.politeEvictOnMiss = false;
          t.graceBonusEligible = true;
          host.adjustTenantSatisfaction(t, cc.graceSatisfactionGain);
          host.clampRating(cc.graceRatingGain, 'satisfaction');
          host.adjustReputation(4);
          sfx.playClick();
          host.toast(`${t.name} sangat lega dikasih tempo 3 hari! Kepuasan naik +${cc.graceSatisfactionGain}%.`);
          host.syncAndSave();
          host.closeModal();
        },
      });
    }
    choices.push({
      label: `3. Tagih paksa / gedor pintu (+${formatRupiah(remainingLateRent)} langsung)`,
      sublabel: `${alreadyGivenGrace ? `Sudah diberi tempo s/d Hari ${t.politePayDay} · ` : ''}Rating ${cc.forceRatingPenalty}★ · Kepuasan turun drastis${isSensitive ? ' (Sensitif: arc bisa gagal!)' : isBandel ? ' (Bandel: kapok telat)' : ''}`,
      tone: 'danger',
      onSelect: () => {
        t.rentStatus = 'paid';
        host.recordWeeklyProgress('collect_rent', 1);
        t.missedPayments = 0;
        t.politePayDay = undefined;
        t.politeEvictOnMiss = false;
        t.partialRentPaid = 0;
        t.nextBillDay = nextRentBillDay(st.day);
        st.money += remainingLateRent;
        st.totalEarned += remainingLateRent;
        ensureStoryProgress(st).rentsCollectedCount += 1;
        host.logBankTx(`Tagih Paksa Kamar ${room.id} (${t.name})`, remainingLateRent, 'sewa');
        finalizeBillingCycleForTenant(st, roomIndex);

        // Penalties & personality effects
        host.clampRating(cc.forceRatingPenalty, 'routine');
        host.adjustReputation(-10);
        const satDrop = cc.forceTargetSatisfactionPenalty + (isSensitive ? cc.forceSensitiveExtraPenalty : 0);
        host.adjustTenantSatisfaction(t, satDrop);
        if (isSensitive && t.storyArcId && !t.storyArcDone) {
          t.storyArcFailed = true;
          ensureStoryProgress(st).failedCharacterArcs?.push(t.storyArcId);
          host.toast(`${t.name} sakit hati karena ditagih paksa! Arc ceritanya gagal.`, 'danger');
        }
        if (isBandel) {
          t.lateChance = Math.max(0.05, t.lateChance - cc.forceBandelLateReduction);
        }
        st.rooms.forEach((other) => {
          if (other.tenant && other.id !== room.id) {
            host.adjustTenantSatisfaction(other.tenant, cc.forceOtherTenantsSatisfactionPenalty);
          }
        });

        // Track monthly force-collect count (>=3x in 30 days -> WA bad review!)
        const risk = host.ensureRisk();
        risk.forceCollectTotalCount = (risk.forceCollectTotalCount ?? 0) + 1;
        const recent = [...(risk.forceCollectDates ?? []), st.day].filter((d) => st.day - d <= 30);
        risk.forceCollectDates = recent;
        if (recent.length >= cc.forceMonthlyAbuseLimit) {
          host.clampRating(cc.forceAbuseExtraRatingPenalty, 'routine');
          risk.badReviewPenaltyUntilDay = st.day + cc.forceAbuseSpawnPenaltyDays;
          host.toast(
            `VIRAL DI GRUP WA KAMPUNG! Terlalu sering tagih paksa (${recent.length}×/bln) → Rating ${cc.forceAbuseExtraRatingPenalty}★ & calon penghuni sepi!`,
            'danger'
          );
        } else {
          host.toast(
            `Uang ${formatRupiah(rent)} langsung masuk, tapi suasana kos tegang (Rating ${cc.forceRatingPenalty}★).`,
            'warn'
          );
        }
        sfx.playCash();
        host.syncAndSave();
        host.closeModal();
      },
    });
  }
}
