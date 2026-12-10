import { formatRp as formatRupiah } from '../../../data/data.ts';
import { ensureStoryProgress } from '../../../story/story.ts';
import { TENANT_SIDE_STORIES } from '../../../story/sideStories.ts';
import { sfx } from '../../../audio/index.ts';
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
  if (bdOrder && bdOrder.roomIndex === roomIndex && bdOrder.pickedUp && !bdOrder.placedAtDoor) {
    const totalBack = bdOrder.paidUpfront ? bdOrder.tip : bdOrder.cost + bdOrder.tip;
    const rewardLabel = bdOrder.paidUpfront
      ? `Tip jastip +${formatRupiah(totalBack)}`
      : `Ganti uang + tip jastip +${formatRupiah(totalBack)}`;
    choices.unshift({
      label: `🍢 Serahkan Titipan Warung Bu Dewi (${bdOrder.itemLabel})`,
      sublabel: `${rewardLabel} · +12% kepuasan`,
      tone: 'success',
      onSelect: () => {
        st.buDewiOrder = null;
        st.money += totalBack;
        st.totalEarned += bdOrder.tip;
        host.logBankTx(`Titip Beli Bu Dewi (${t.name})`, totalBack, 'usaha');
        host.recordWeeklyProgress('jastip_warung', 1);
        host.adjustTenantSatisfaction(t, 12);
        host.clampRating(0.06, 'satisfaction');
        host.recordDailyActivity();
        sfx.playCash();
        host.playPlayerGesture('celebrate', 1.0);
        host.playTenantGesture(roomIndex, 'wave', 1.1);
        host.spawnRoomFeedback(roomIndex, 'heart');
        host.closeModal();
        host.toast(`${t.name}: "Makasih banyak Juragan!" ${rewardLabel} & +12% kepuasan!`);
        host.syncAndSave();
      },
    });
  } else if (host.isBuDewiOpen() && (!bdOrder || bdOrder.day !== st.day) && t.lastBuDewiDay !== st.day) {
    choices.push({
      label: `🍢 Tanya ${t.name} Mau Titip Warung Pecel Bu Dewi?`,
      sublabel: `Warung buka 17:00–03:00 · uang makan langsung dititip di muka, antar dapat tip & +12% kepuasan`,
      tone: 'primary',
      onSelect: () => {
        const combos = [
          { itemLabel: 'Pecel Ayam + Es Teh Manis', cost: 23_000 },
          { itemLabel: 'Pecel Lele + Es Teh Manis', cost: 20_000 },
          { itemLabel: 'Sate Usus + Kopi', cost: 16_000 },
          { itemLabel: 'Sate Kulit Ayam + Susu', cost: 18_000 },
          { itemLabel: 'Pecel Ayam + Kopi', cost: 24_000 },
          { itemLabel: 'Pecel Lele + Susu', cost: 22_000 },
        ];
        const pick = combos[Math.floor(Math.random() * combos.length)];
        const tip = host.scaleRewardByLevel(4_500);
        t.lastBuDewiDay = st.day;
        st.money += pick.cost;
        host.logBankTx(`Uang Titipan Makan Bu Dewi (${t.name})`, pick.cost, 'usaha');
        st.buDewiOrder = {
          roomIndex,
          tenantName: t.name,
          itemLabel: pick.itemLabel,
          cost: pick.cost,
          tip,
          paidUpfront: true,
          pickedUp: false,
          day: st.day,
        };
        host.pushWaSimple(
          roomIndex,
          `Juragan, ini uang ${formatRupiah(pick.cost)} ya buat titip ${pick.itemLabel} di Warung Bu Dewi seberang! Nanti pas diantar saya kasih tip ${formatRupiah(tip)}!`
        );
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
        host.openQuickRepairMinigame(
          `☕ Seduh Kopi Panas buat ${t.name}`,
          `Ketuk 3× untuk menyeduh kopi panas & traktir ${t.name} (biaya −${formatRupiah(coffeeCost)} → +8% kepuasan & +0,08★ rating)!`,
          () => {
            if (st.money < coffeeCost) {
              host.toast(`Uang kurang! Butuh ${formatRupiah(coffeeCost)} untuk traktir kopi.`, 'warn');
              return;
            }
            choresToday.coffeeSoldCount += 1;
            if (!coffeeTenantIds.includes(coffeeKey)) coffeeTenantIds.push(coffeeKey);
            st.money -= coffeeCost;
            host.logBankTx(`Traktir Kopi ke ${t.name}`, -coffeeCost, 'lainnya');
            host.adjustTenantSatisfaction(t, 8);
            host.clampRating(0.08, 'satisfaction');
            host.recordDailyActivity();
            sfx.playBell();
            host.playPlayerGesture('celebrate', 0.9);
            host.setPlayerHandProp('coffee', 1.8);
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
