import { formatRp as formatRupiah } from '../../../data/data.ts';
import {
  BU_DEWI_DEFAULT_DEADLINE_HOUR,
  BU_DEWI_ERRAND_COMBOS,
  cancelAcceptedBuDewiOrder,
  computeBuDewiDeliveryPayout,
  isBuDewiOrderAccepted,
} from '../../../game/economy/buDewiErrand.ts';
import { ensureStoryProgress } from '../../../story/story.ts';
import {
  applyNpcGift,
  canGiftNpcToday,
  formatHeartMeter,
  getAvailableGiftItems,
  getNpcAffinity,
  getTenantAffinityKey,
} from '../../../story/friendship.ts';
import { TENANT_SIDE_STORIES } from '../../../story/sideStories.ts';
import { sfx } from '../../../audio/index.ts';
import { getDailyTaskBonusPct } from '../../../game/core/dailyTaskVariety.ts';
import type { TenantChoiceCtx } from './context.ts';

/** Nongkrong bareng, titipan Warung Bu Dewi, traktir kopi, dan cerita pribadi harian. */
export function addSocialChoices(ctx: TenantChoiceCtx): void {
  const { host, st, room, t, roomIndex, choices } = ctx;
  // Check if tenant has an uncompleted personal Side-Story / daily social chat (1× social interaction per tenant per day)
  const spTenant = ensureStoryProgress(st);
  const choresToday = host.ensureDailyChores();
  const coffeeTenantIds = (choresToday.coffeeTenantIds ??= []);
  const coffeeKey = `${room.id}:${t.name}`;
  const alreadyCoffeeToday = coffeeTenantIds.includes(coffeeKey);
  const isHangout = t.activity === 'chatting_yard' || t.activity === 'garden_bench';
  const tenantKey = getTenantAffinityKey(t.name, room.id, st.day - (t.daysStayed ?? 0));
  const tenantHearts = formatHeartMeter(getNpcAffinity(st, tenantKey));
  if (canGiftNpcToday(st, tenantKey)) {
    const giftItems = getAvailableGiftItems(st);
    const bestGift = giftItems[0];
    if (bestGift) {
      choices.push({
        label: `💝 Beri ${bestGift.label.replace(/^[^ ]+ /, '')} ke ${t.name} (${tenantHearts})`,
        sublabel: `${bestGift.cost === 0 ? 'Gratis (hasil Kebun & Danau)' : `Biaya ${formatRupiah(bestGift.cost)}`} · Kedekatan ♥ naik & +8% kepuasan`,
        tone: 'success',
        onSelect: () => {
          const res = applyNpcGift(st, tenantKey, bestGift.id);
          if (!res.applied) {
            sfx.playAlert();
            host.toast(res.reactionText, 'warn');
            return;
          }
          if (res.costPaid > 0) host.logBankTx(`Bingkisan untuk ${t.name}`, -res.costPaid, 'lainnya');
          if (res.isBirthday && res.birthdayWaReply) {
            host.pushWaSimple(roomIndex, res.birthdayWaReply);
          }
          host.adjustTenantSatisfaction(t, 8);
          host.clampRating(0.05, 'satisfaction');
          sfx.playBell();
          host.playPlayerGesture('celebrate', 0.9);
          host.playTenantGesture(roomIndex, 'wave', 1.1);
          host.spawnRoomFeedback(roomIndex, 'heart');
          host.closeModal();
          host.toast(
            `${t.name}: ${res.reactionText} (${formatHeartMeter(res.pointsAfter)})`,
            'ok'
          );
          host.syncAndSave();
        },
      });
    }
  }
  if (isHangout && host.hangoutDay() !== st.day) {
    choices.push({
      label: `Nimbrung nongkrong santai bareng ${t.name} & anak kos`,
      sublabel: 'Gratis · +10⚡ Energi & +0.08★ Rating (1×/hari)',
      tone: 'success',
      onSelect: () => {
        host.setHangoutDay(st.day);
        st.energy = Math.min(100, (st.energy ?? 100) + 10);
        host.clampRating(0.08);
        sfx.playCash();
        host.playPlayerGesture('celebrate', 1.0);
        host.playTenantGesture(roomIndex, 'wave', 1.1);
        host.spawnRoomFeedback(roomIndex, 'heart');
        host.closeModal();
        host.toast(`Asyik! Nimbrung ngobrol bareng anak kos bikin suasana akrab (+10⚡ Energi & +0,08★ Rating)!`);
        host.syncAndSave();
      },
    });
  }

  const bdOrder = st.buDewiOrder;
  if (isBuDewiOrderAccepted(bdOrder) && bdOrder.roomIndex === roomIndex && bdOrder.pickedUp && !bdOrder.placedAtDoor) {
    const payout = computeBuDewiDeliveryPayout(bdOrder, st.timeOfDay);
    const rewardLabel = bdOrder.paidUpfront
      ? `Tip jastip +${formatRupiah(payout.totalBack)}${payout.isLate ? ' (telat 50%)' : ''}`
      : `Ganti uang + tip jastip +${formatRupiah(payout.totalBack)}${payout.isLate ? ' (telat 50%)' : ''}`;
    choices.unshift({
      label: `🍢 Serahkan Titipan Warung Bu Dewi (${bdOrder.itemLabel})`,
      sublabel: `${rewardLabel} · +${payout.satisfactionDelta}% kepuasan`,
      tone: 'success',
      onSelect: () => {
        st.buDewiOrder = null;
        st.money += payout.totalBack;
        st.totalEarned += payout.effectiveTip;
        host.logBankTx(`Titip Beli Bu Dewi (${t.name})`, payout.totalBack, 'usaha');
        host.recordWeeklyProgress('jastip_warung', 1);
        host.adjustTenantSatisfaction(t, payout.satisfactionDelta);
        host.clampRating(payout.ratingDelta, 'satisfaction');
        host.recordDailyActivity();
        sfx.playCash();
        host.playPlayerGesture('celebrate', 1.0);
        host.playTenantGesture(roomIndex, 'wave', 1.1);
        host.spawnRoomFeedback(roomIndex, 'heart');
        host.closeModal();
        host.toast(
          payout.isLate
            ? `${t.name}: "Wah agak dingin nih, tapi makasih ya Juragan!" ${rewardLabel} & +${payout.satisfactionDelta}% kepuasan.`
            : `${t.name}: "Makasih banyak Juragan!" ${rewardLabel} & +${payout.satisfactionDelta}% kepuasan!`
        );
        host.syncAndSave();
      },
    });
  } else if (isBuDewiOrderAccepted(bdOrder) && bdOrder.roomIndex === roomIndex && !bdOrder.pickedUp && !bdOrder.placedAtDoor) {
    choices.push({
      label: `🙏 Maaf Lagi Sibuk — Batalkan Titipan ${bdOrder.itemLabel}`,
      sublabel: `Kembalikan uang titipan ${formatRupiah(bdOrder.cost)} · tanpa penalti rating`,
      tone: 'default',
      onSelect: () => {
        const res = cancelAcceptedBuDewiOrder(st, roomIndex);
        if (!res.ok) {
          host.toast(
            res.reason === 'insufficient_funds'
              ? `Saldo kurang untuk mengembalikan uang titipan ${formatRupiah(res.needed ?? bdOrder.cost)}.`
              : 'Titipan sudah tidak bisa dibatalkan.',
            'warn'
          );
          return;
        }
        if (res.refunded > 0) {
          host.logBankTx(`Kembalikan Uang Titipan Bu Dewi (${t.name})`, -res.refunded, 'usaha');
        }
        host.pushWaSimple(
          roomIndex,
          `Siap Juragan, nggak apa-apa kalau lagi sibuk. Uang titipan ${res.itemLabel} sudah saya terima balik ya!`
        );
        host.closeModal();
        host.toast(`Titipan ${res.itemLabel} dibatalkan & uang ${formatRupiah(res.refunded)} dikembalikan ke ${t.name}.`);
        host.syncAndSave();
      },
    });
  } else if (host.isBuDewiOpen() && st.timeOfDay <= 21.0 && !bdOrder && t.lastBuDewiDay !== st.day) {
    choices.push({
      label: `🍢 Tanya ${t.name} Mau Titip Warung Pecel Bu Dewi?`,
      sublabel: `Batas antar 21:30 · uang makan langsung dititip di muka, antar dapat tip & +12% kepuasan`,
      tone: 'primary',
      onSelect: () => {
        const pick = BU_DEWI_ERRAND_COMBOS[Math.floor(Math.random() * BU_DEWI_ERRAND_COMBOS.length)];
        const tip = host.scaleRewardByLevel(4_500);
        t.lastBuDewiDay = st.day;
        st.money += pick.cost;
        host.logBankTx(`Uang Titipan Makan Bu Dewi (${t.name})`, pick.cost, 'usaha');
        st.buDewiWaPromptDay = st.day;
        st.buDewiOrder = {
          roomIndex,
          tenantName: t.name,
          itemLabel: pick.itemLabel,
          cost: pick.cost,
          tip,
          paidUpfront: true,
          status: 'accepted',
          deadlineHour: BU_DEWI_DEFAULT_DEADLINE_HOUR,
          pickedUp: false,
          day: st.day,
        };
        sfx.playCash();
        host.closeModal();
        host.toast(`${t.name} langsung kasih uang ${formatRupiah(pick.cost)} buat titip ${pick.itemLabel} di Warung Bu Dewi!`);
        host.syncAndSave();
      },
    });
  }

  if (!alreadyCoffeeToday && choresToday.coffeeSoldCount < 3) {
    const coffeeCost = 5_000;
    choices.push({
      label: `Tawarkan / Traktir Kopi Panas ke ${t.name} (−${formatRupiah(coffeeCost)})`,
      sublabel: `Traktir 1×/penghuni (${choresToday.coffeeSoldCount}/3 hari ini) · +8% kepuasan & +0,08★ rating`,
      tone: 'primary',
      onSelect: () => {
        if (st.money < coffeeCost) {
          host.toast(`Uang kurang! Butuh ${formatRupiah(coffeeCost)} untuk traktir kopi.`, 'warn');
          return;
        }
        host.closeModal();
        host.openBrewCoffeeMinigame(
          `☕ Seduh Kopi Panas buat ${t.name}`,
          `Lihat kopi tubruk diracik lalu diantar untuk ${t.name} (biaya −${formatRupiah(coffeeCost)} → +8% kepuasan & +0,08★ rating)!`,
          () => {
            if (st.money < coffeeCost) {
              host.toast(`Uang kurang! Butuh ${formatRupiah(coffeeCost)} untuk traktir kopi.`, 'warn');
              return;
            }
            choresToday.coffeeSoldCount += 1;
            if (!coffeeTenantIds.includes(coffeeKey)) coffeeTenantIds.push(coffeeKey);
            st.money -= coffeeCost;
            host.logBankTx(`Traktir Kopi ke ${t.name}`, -coffeeCost, 'lainnya');
            const coffeeBonusPct = getDailyTaskBonusPct(st, 'coffee');
            const coffeeBonusMult = 1 + coffeeBonusPct / 100;
            const coffeeSatisfaction = Math.round(8 * coffeeBonusMult);
            const coffeeRating = Math.round(0.08 * coffeeBonusMult * 100) / 100;
            host.adjustTenantSatisfaction(t, coffeeSatisfaction);
            host.clampRating(coffeeRating, 'satisfaction');
            host.recordDailyActivity();
            sfx.playBell();
            host.setPlayerHandProp('serve_coffee', 1.6);
            host.playTenantGesture(roomIndex, 'nod', 1.2);
            host.spawnRoomFeedback(roomIndex, 'heart');
            host.toast(`${t.name} senang banget ditraktir kopi! −${formatRupiah(coffeeCost)}, kepuasan +8% & rating naik.`);
            host.syncAndSave();
          }
        );
      },
    });
  }

  const sideStoryTopics = host.ensureDailySideStoryTopics();
  const alreadyDidSideStoryToday = (t.lastSideStoryDay ?? -1) >= st.day;
  const nextSideStory = alreadyDidSideStoryToday
    ? undefined
    : TENANT_SIDE_STORIES.find((s) => {
        if (spTenant.completedSideStories.includes(`${s.id}_${t.name}`)) return false;
        if (sideStoryTopics.ids.has(s.id)) return false;
        if ((s.minDaysStayed ?? 0) > (t.daysStayed ?? 0)) return false;
        if (s.requiresCompleted) {
          const hasPrev = spTenant.completedSideStories.some((id) => id.startsWith(`${s.requiresCompleted}_`));
          if (!hasPrev) return false;
        }
        return true;
      });
  if (nextSideStory) {
    choices.push({
      label: `Cerita Pribadi: ${nextSideStory.title}`,
      sublabel: 'Obrolan khusus anak kos (berhadiah Rating / Bonus)',
      tone: 'primary',
      onSelect: () => {
        host.openTenantSideStory(roomIndex, nextSideStory.id);
      },
    });
  }
}
