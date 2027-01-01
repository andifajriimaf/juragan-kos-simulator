import { formatRp as formatRupiah } from '../../../data/data.ts';
import { canRenewQuarterly, computeRoomEffectiveRentForState, finalizeBillingCycleForTenant } from '../../../game/economy/rentUpgrade.ts';
import { ECONOMY_CONFIG, politePayDelayDays } from '../../../data/economyConfig.ts';
import {
  buildRentContractOptions,
  computeRemainingCycleDue,
  getContractShortLabel,
  nextContractBillDay,
} from '../../../game/economy/rentContracts.ts';
import { computeHarmonyRentBonus } from '../../../game/tenant/neighborChemistry.ts';
import { ensureStoryProgress } from '../../../story/story.ts';
import { CHARACTER_ARCS } from '../../../story/arcs.ts';
import { sfx } from '../../../audio/index.ts';
import { playActionJuice } from '../../hud/actionJuice.ts';
import type { TenantChoiceCtx } from './context.ts';

/** Terima sewa jatuh tempo, atau opsi penagihan penghuni yang nunggak (baik-baik, tempo, paksa). */
export function addRentChoices(ctx: TenantChoiceCtx): void {
  const { host, st, room, t, roomIndex, rent, choices } = ctx;
  if (t.rentStatus === 'due') {
    const remainingDue = computeRemainingCycleDue(rent, t.partialRentPaid);
    const harmonyBonus = computeHarmonyRentBonus(st.rooms, room.id, remainingDue);
    const totalRentWithHarmony = remainingDue + harmonyBonus;
    const partialNote =
      Math.max(0, t.partialRentPaid ?? 0) > 0 ? ` (sisa dari ${formatRupiah(rent)})` : '';
    choices.push({
      label: `Terima uang sewa ${getContractShortLabel(t.contractType)} (+${formatRupiah(totalRentWithHarmony)}${partialNote}${harmonyBonus > 0 ? ', incl. Harmoni +5%' : ''})`,
      tone: 'success',
      onSelect: () => {
        // Idempotensi: klik kedua (spam/double-tap) tidak boleh menerima sewa dua kali.
        if (t.rentStatus !== 'due') return;
        t.rentStatus = 'paid';
        host.recordWeeklyProgress('collect_rent', 1);
        t.missedPayments = 0;
        t.politeEvictOnMiss = false;
        t.nextBillDay = nextContractBillDay(st.day, t.contractType);
        st.money += totalRentWithHarmony;
        st.totalEarned += totalRentWithHarmony;
        ensureStoryProgress(st).rentsCollectedCount += 1;
        host.logBankTx(
          `Sewa ${getContractShortLabel(t.contractType)} Kamar ${room.id} (${t.name})${harmonyBonus > 0 ? ' + Harmoni Blok' : ''}`,
          totalRentWithHarmony,
          'sewa'
        );
        const cycleRes = finalizeBillingCycleForTenant(st, roomIndex);
        sfx.playReward('rent');
        playActionJuice({
          text: `+${formatRupiah(totalRentWithHarmony)}`,
          tone: 'money',
          onBurst: () => host.spawnRoomFeedback(roomIndex, 'cash'),
        });
        host.playPlayerGesture('celebrate', 1.1);
        if (!cycleRes.movedOut) host.playTenantGesture(roomIndex, 'nod', 1.1);
        host.toast(
          cycleRes.movedOut
            ? `Terima sewa terakhir ${cycleRes.tenantName} +${formatRupiah(totalRentWithHarmony)}. ${cycleRes.tenantName} pamit pindah & Kamar ${room.id} kini kosong.`
            : cycleRes.promotedRent
              ? `Terima sewa ${t.name} +${formatRupiah(totalRentWithHarmony)}! Tarif siklus depan mulai aktif: ${formatRupiah(cycleRes.promotedRent)}.`
              : `Terima sewa dari ${t.name} +${formatRupiah(totalRentWithHarmony)}${harmonyBonus > 0 ? ' (termasuk Bonus Harmoni Blok)' : ''}! Tagihan berikut ${t.nextBillDay - st.day} hari lagi.`
        );
        host.syncAndSave();
        host.closeModal();
      },
    });
    if (canRenewQuarterly(t)) {
      const monthlyBaseForRenewal =
        t.contractType === 'weekly' ? computeRoomEffectiveRentForState(st, room) : rent;
      const qOpt = buildRentContractOptions(monthlyBaseForRenewal, st.day).find((o) => o.type === 'quarterly');
      if (qOpt) {
        choices.push({
          label: `Perpanjang Kontrak 3 Bulan DP (+${formatRupiah(qOpt.upfrontPayment)} cair di muka · ekuiv. ${formatRupiah(qOpt.equivalent10Day)}/10 hr)`,
          sublabel: `${qOpt.description} · total 30 hari ${formatRupiah(qOpt.total30Day)}`,
          tone: 'primary',
          onSelect: () => {
            // Idempotensi: perpanjangan hanya sekali per tagihan jatuh tempo.
            if (st.rooms[roomIndex]?.tenant !== t || !canRenewQuarterly(t)) return;
            finalizeBillingCycleForTenant(st, roomIndex);
            t.contractType = 'quarterly';
            t.agreedRent = qOpt.cycleRent;
            t.rentStatus = 'paid';
            host.recordWeeklyProgress('collect_rent', 1);
            t.missedPayments = 0;
            t.politeEvictOnMiss = false;
            t.nextBillDay = nextContractBillDay(st.day, 'quarterly');
            st.money += qOpt.upfrontPayment;
            st.totalEarned += qOpt.upfrontPayment;
            ensureStoryProgress(st).rentsCollectedCount += 1;
            host.logBankTx(`Perpanjangan 3 Bulan DP Kamar ${room.id} (${t.name})`, qOpt.upfrontPayment, 'sewa');
            sfx.playReward('rent');
            host.toast(`${t.name} perpanjang 3 Bulan DP (+${formatRupiah(qOpt.upfrontPayment)})!`);
            host.syncAndSave();
            host.closeModal();
          },
        });
      }
    }
  } else if (t.rentStatus === 'late') {
    const cc = ECONOMY_CONFIG.collection;
    const arcDef = t.storyArcId ? CHARACTER_ARCS[t.storyArcId] : null;
    const isSensitive = Boolean(arcDef?.sensitive || t.trait === 'ramah');
    const isBandel = Boolean(arcDef?.bandel || t.trait === 'berisik' || t.trait === 'pelit');
    const alreadyGivenGrace = Boolean(t.politePayDay && t.politePayDay >= st.day);
    const remainingLateRent = Math.max(0, rent - (t.partialRentPaid ?? 0));
    if (!alreadyGivenGrace) {
      choices.push({
        label: '1. Besok bisa dilunasi, ya? Boleh cicil dulu.',
        sublabel: 'Kepuasan tetap · Jika besok belum lunas, penghuni harus pindah',
        tone: 'primary',
        onSelect: () => {
          // Idempotensi: janji tempo/cicilan hanya diberikan sekali per hari.
          if (t.politePayDay && t.politePayDay >= st.day) return;
          const delay = politePayDelayDays(Math.random());
          t.politePayDay = st.day + delay;
          t.politeEvictOnMiss = true;
          if (Math.random() < cc.politePartialChance && remainingLateRent > 0) {
            const half = Math.round(remainingLateRent * 0.5);
            t.partialRentPaid = (t.partialRentPaid ?? 0) + half;
            st.money += half;
            st.totalEarned += half;
            host.logBankTx(`Cicilan 50% Kamar ${room.id} (${t.name})`, half, 'sewa');
            sfx.playReward('rent');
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
        label: `2. Aku kasih tempo ${cc.graceExtraDays} hari lagi, ya.`,
        sublabel: `Peluang tip dan ulasan baik · Kepuasan +${cc.graceSatisfactionGain} · Rating +${cc.graceRatingGain.toFixed(2)}★`,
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
        // Idempotensi: tagih paksa hanya sekali per status nunggak.
        if (t.rentStatus !== 'late') return;
        t.rentStatus = 'paid';
        host.recordWeeklyProgress('collect_rent', 1);
        t.missedPayments = 0;
        t.politePayDay = undefined;
        t.politeEvictOnMiss = false;
        t.partialRentPaid = 0;
        t.nextBillDay = nextContractBillDay(st.day, t.contractType);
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
