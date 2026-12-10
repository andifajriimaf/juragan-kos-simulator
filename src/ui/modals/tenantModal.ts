// Modal "Penghuni Kos": obrolan RPG dengan anak kos di kamarnya — bayar sewa,
// tagih nunggak, keluhan, drama, cerita pribadi, titipan Warung Bu Dewi,
// servis furnitur, sampai usir penghuni. Dipindah dari `main.ts` supaya modal
// punya modul sendiri; teks, pilihan, & urutannya tidak diubah.

import type { FurnitureType, GameState, RoomState, WeeklyChallengeState } from '../../types.ts';
import { computeRoomRent, formatRp as formatRupiah, FURNITURE_CATALOG } from '../../data/data.ts';
import { BILLING_CYCLE_DAYS, ECONOMY_CONFIG, nextRentBillDay, politePayDelayDays } from '../../data/economyConfig.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { CHARACTER_ARCS } from '../../story/arcs.ts';
import { TRAIT_LABELS } from '../../story/traits.ts';
import { TENANT_SIDE_STORIES } from '../../story/sideStories.ts';
import { sfx } from '../../audio/index.ts';
import type { DialogueChoice, DialogueOpenConfig } from '../dialogue/NpcDialogueUI.ts';

/** Kategori mutasi m-Banking (sama dengan `logBankTx` di main). */
export type BankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

/** Anak kos yang sedang ditemui (bagian `RoomState` yang dipakai modal). */
export type Tenant = NonNullable<RoomState['tenant']>;

/** Bagian `JuraganKosGame` yang dipakai modal penghuni kos. */
export interface TenantModalHost {
  currentState(): GameState;
  openRpgDialogue(cfg: DialogueOpenConfig): void;
  closeRpgDialogue(): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction'): void;
  adjustReputation(delta: number): void;
  adjustTenantSatisfaction(t: Tenant, delta: number): void;
  logBankTx(title: string, amount: number, category: BankTxCategory): void;
  scaleRewardByLevel(baseRp: number): number;
  recordDailyActivity(): void;
  recordWeeklyProgress(kind: WeeklyChallengeState['kind'], amount?: number): void;
  ensureRisk(): NonNullable<GameState['risk']>;
  ensureDailyChores(): NonNullable<GameState['dailyChores']>;
  /** Topik side-story yang sudah dipakai hari ini (reset otomatis saat hari berganti). */
  ensureDailySideStoryTopics(): { day: number; ids: Set<string> };
  hangoutDay(): number;
  setHangoutDay(day: number): void;
  isBuDewiOpen(): boolean;
  pushWaSimple(roomIndex: number, text: string): void;
  openShopModal(): void;
  openQuickRepairMinigame(title: string, desc: string, onDone: (perfect?: boolean) => void): void;
  openFurnitureRepairModal(roomIndex: number, fId: FurnitureType): void;
  openDramaMediation(room: RoomState): void;
  openCharacterArcStep(roomIndex: number, arcId: keyof typeof CHARACTER_ARCS, stepIdx: number): void;
  openTenantSideStory(roomIndex: number, storyId: string): void;
  /** Potret 3D penghuni memakai model GLB yang sama dengan di dunia. */
  portraitForTenant(t: Tenant, roomIdx?: number): DialogueOpenConfig['portrait'];
  /** Potret 2D cadangan kalau kanvas potret 3D tidak siap. */
  portraitImageForTenant(t: Tenant): string;
  /** Animasi pemain di dunia 3D (mis. selebrasi). */
  playPlayerGesture(gesture: 'celebrate', duration?: number): void;
  /** Animasi penghuni kamar di dunia 3D (mis. melambai / mengangguk). */
  playTenantGesture(roomIndex: number, gesture: 'wave' | 'nod', duration?: number): void;
  /** Efek di atas kamar (uang / hati) sebagai umpan balik. */
  spawnRoomFeedback(roomIndex: number, kind: 'cash' | 'heart'): void;
  /** Properti tangan pemain (mis. gelas kopi) selama beberapa detik. */
  setPlayerHandProp(kind: 'coffee', duration?: number): void;
}

/** Modal obrolan penghuni kamar (dialog RPG) beserta semua aksinya. */
export function openTenantModal(host: TenantModalHost, roomIndex: number): void {
  const st = host.currentState();
  const room = st.rooms[roomIndex];
  const t = room.tenant;
  if (!t) return;
  const rent = t.agreedRent || computeRoomRent(room.furniture, room.wallPaint, st.upgrades.fasad_mewah, st.kosTheme);

  const activityLabels: Record<string, string> = {
    in_room: 'Sedang di kamar',
    sleeping: 'Sedang tertidur pulas (Zzz)',
    out: 'Sedang keluar kos (Kuliah / Kerja)',
    garden_bench: 'Sedang duduk santai di kursi taman kolam mini',
    waiting_ojol: 'Menunggu pesanan Ojol di gerbang depan',
    shopping_kios: 'Sedang belanja / jajan di kios usaha sebelah',
    chatting_yard: 'Sedang ngobrol santai bareng anak kos di halaman',
    strolling_yard: 'Sedang jalan-jalan santai di halaman kos',
  };
  const actText = activityLabels[t.activity || 'in_room'] || 'Sedang di kamar';

  let text = '';
  if (t.rentStatus === 'due') {
    text = `"Halo Juragan! Ini uang kos hari ini ya (${formatRupiah(rent)}), pas banget."`;
  } else if (t.rentStatus === 'late') {
    text = `"Aduh maaf banget Juragan (nunggak ${Math.max(1, t.missedPayments)} hari)... ${t.excuse}"`;
  } else if (t.complaint && !t.complaint.resolved) {
    text = `"${t.complaint.message}"`;
  } else if (st.wifiBroken && t.wifiSensitive) {
    text = '"Juragan, WiFi-nya merah nih! Tolong di-restart dong di teras!"';
  } else if (room.lampBroken) {
    text = '"Lampu kamar saya putus nih Juragan, gelap banget."';
  } else if (t.matchScore > 0) {
    text = '"Suka banget sama kamar & dekorasinya Juragan, betah deh!"';
  } else {
    text = '"Kamarnya nyaman kok Juragan, makasih ya!"';
  }

  const traitInfo = TRAIT_LABELS[t.trait ?? 'ramah'];
  const sat = t.satisfaction ?? 74;
  let metaHtml = `<b>Kamar ${room.id}</b> &bull; Sewa <b>${formatRupiah(rent)}/10 hari</b> &bull; Sifat: <b style="color:${traitInfo.color};">${traitInfo.label}</b> &bull; Kepuasan: <b>${sat}%</b> &bull; ${actText}`;
  const choices: DialogueChoice[] = [];

  // 0) Direct handoff if Juragan is currently carrying this tenant's COD / Ojol package!
  if (
    st.ojolOrder?.active &&
    st.ojolOrder.pickedUp &&
    !st.ojolOrder.placedAtDoor &&
    st.ojolOrder.roomIndex === roomIndex
  ) {
    const ord = st.ojolOrder;
    choices.push({
      label: `📦 Serahkan ${ord.itemLabel} ke ${t.name} (+Rp 25.000)`,
      sublabel: 'Antar langsung ke tangan penghuni · +0,15★ Rating & +6% kepuasan',
      tone: 'success',
      onSelect: () => {
        ord.active = false;
        ord.placedAtDoor = false;
        ord.notifiedViaWa = false;
        const tip = host.scaleRewardByLevel(5_000);
        st.money += tip;
        st.totalEarned += tip;
        host.recordDailyActivity();
        host.logBankTx(`Tip Antar ${ord.itemLabel} (${t.name})`, tip, 'lainnya');
        host.adjustTenantSatisfaction(t, 6);
        host.clampRating(0.15, 'satisfaction');
        sfx.playCash();
        host.playPlayerGesture('celebrate', 1.0);
        host.spawnRoomFeedback(roomIndex, 'cash');
        host.toast(`${t.name} terima langsung ${ord.itemLabel}! Dapat tip +${formatRupiah(tip)} & +0,15★ Rating.`);
        host.syncAndSave();
        host.closeModal();
      },
    });
  }

  // 1) Character 3-Step Personal Story Arc!
  if (t.storyArcId && !t.storyArcDone && !t.storyArcFailed) {
    const arcDef = CHARACTER_ARCS[t.storyArcId];
    const nextStepIdx = t.storyArcStep ?? 0;
    const stepDef = arcDef?.steps[nextStepIdx];
    if (stepDef && t.daysStayed >= stepDef.minDaysStayed) {
      choices.push({
        label: `⭐ Cerita ${arcDef.name} (${stepDef.step}/3): ${stepDef.title}`,
        sublabel: 'Arc pribadi berhadiah Rating besar, Reputasi & kelanjutan cerita',
        tone: 'primary',
        onSelect: () => {
          host.openCharacterArcStep(roomIndex, t.storyArcId!, nextStepIdx);
        },
      });
    }
  }

  // 2) Damaged Furniture Maintenance (<30% condition -> Tukang Murah vs Resmi)
  const damagedEntry = room.furnitureCondition
    ? (Object.entries(room.furnitureCondition) as [FurnitureType, number][]).find(
        ([fId, cond]) => room.furniture[fId] && cond < ECONOMY_CONFIG.maintenance.brokenThreshold
      )
    : undefined;
  if (damagedEntry) {
    const [fId, cond] = damagedEntry;
    const itemDef = FURNITURE_CATALOG.find((f) => f.id === fId);
    metaHtml += `<br/><b style="color:#dc2626;">🔧 ${itemDef?.name ?? fId} Rusak (${Math.round(cond)}%)!</b> Penghuni mulai tidak nyaman.`;
    choices.push({
      label: `Servis ${itemDef?.name ?? fId} (Pilih Tukang Murah / Resmi)`,
      sublabel: 'Perbaiki sebelum kepuasan penghuni terus merosot',
      tone: 'danger',
      onSelect: () => {
        host.openFurnitureRepairModal(roomIndex, fId);
      },
    });
  }

  const dramaRoomIdx = st.rooms.indexOf(room);
  const activeDramaHere =
    st.activeDrama && !st.activeDrama.resolved && st.activeDrama.roomIndex === dramaRoomIdx
      ? st.activeDrama
      : null;
  if (activeDramaHere) {
    metaHtml += `<br/><b>💬 Drama Kos:</b> ${activeDramaHere.title} — ${activeDramaHere.desc}`;
    choices.push({
      label: `Selesaikan Drama: ${activeDramaHere.title}`,
      sublabel: 'Mediasi sekarang biar suasana kos tetap rukun (+rating & review CariKos)',
      tone: 'danger',
      onSelect: () => {
        host.closeRpgDialogue();
        host.openDramaMediation(room);
      },
    });
  }

  if (t.complaint && !t.complaint.resolved) {
    const c = t.complaint;
    if (c.repairCost && c.repairCost > 0) {
      // Emergency expense complaint (Mati Lampu / Atap Bocor / Pipa Bocor -> costs Juragan money!)
      metaHtml += `<br/><b>⚠️ Kendala Darurat:</b> "${c.message}" (Biaya perbaikan: <b>−${formatRupiah(c.repairCost)}</b>)`;
      const canAfford = st.money >= c.repairCost;
      choices.push({
        label: `Panggil tukang & perbaiki sekarang (−${formatRupiah(c.repairCost)})`,
        sublabel: canAfford ? 'Langsung beres! Penghuni lega (+0.15 Rating)' : 'Saldo belum cukup!',
        tone: 'danger',
        disabled: !canAfford,
        onSelect: () => {
          if (t.complaint && !t.complaint.resolved && t.complaint.repairCost) {
            const cost = t.complaint.repairCost;
            if (st.money < cost) {
              sfx.playAlert();
              host.toast('Saldo tidak cukup untuk biaya perbaikan!');
              return;
            }
            st.money -= cost;
            t.complaint.resolved = true;
            ensureStoryProgress(st).complaintsResolvedCount += 1;
            host.clampRating(0.15);
            sfx.playCash();
            host.toast(`Biaya perbaikan −${formatRupiah(cost)}. ${t.name} lega & Rating +0.15!`);
            host.syncAndSave();
            host.closeModal();
          }
        },
      });
      choices.push({
        label: 'Tunda perbaikan dulu (−0.15 Rating)',
        sublabel: 'Penghuni agak kecewa karena kendala belum diperbaiki',
        onSelect: () => {
          sfx.playAlert();
          host.clampRating(-0.15);
          host.toast(`${t.name} kecewa kendalanya ditunda (−0.15 Rating).`);
          host.syncAndSave();
          host.closeModal();
        },
      });
    } else {
      const fulfilled =
        (c.kind === 'ac' && Boolean(room.furniture.ac)) ||
        (c.kind === 'paint' && room.wallPaint === c.targetPaint) ||
        (c.kind === 'wifi_pro' && Boolean(st.upgrades.wifi_pro));
      metaHtml += `<br/><b>💬 Keluhan:</b> "${c.message}"`;
      if (fulfilled) {
        choices.push({
          label: `Konfirmasi permintaan selesai (+0,25★ Rating & Sewa Naik)`,
          sublabel: 'Fasilitas sudah terpasang — kepuasan penghuni +15% & sewa kamar ikut naik!',
          tone: 'success',
          onSelect: () => {
            if (t.complaint && !t.complaint.resolved) {
              t.complaint.resolved = true;
              ensureStoryProgress(st).complaintsResolvedCount += 1;
              const newRent = computeRoomRent(room.furniture, room.wallPaint, st.upgrades.fasad_mewah, st.kosTheme);
              if (newRent > (t.agreedRent || 0)) t.agreedRent = newRent;
              host.adjustTenantSatisfaction(t, 15);
              host.clampRating(0.25);
              sfx.playCash();
              host.toast(
                `${t.name} super senang! +0,25★ Rating & sewa kamar naik jadi ${formatRupiah(t.agreedRent || newRent)}/10 hari!`
              );
              host.syncAndSave();
              host.closeModal();
            }
          },
        });
      } else {
        choices.push({
          label: `Penuhi permintaan lewat Toko [B] dulu (+0,25★ & Sewa Naik)`,
          sublabel: 'Buka Toko untuk pasang AC / ganti cat / upgrade WiFi Pro',
          tone: 'primary',
          onSelect: () => {
            sfx.playClick();
            host.openShopModal();
          },
        });
      }
    }
  }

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
        sfx.playCash();
        host.playPlayerGesture('celebrate', 1.1);
        host.playTenantGesture(roomIndex, 'nod', 1.1);
        host.spawnRoomFeedback(roomIndex, 'cash');
        host.toast(`Terima sewa dari ${t.name} +${formatRupiah(rent)}! Tagihan berikut ${BILLING_CYCLE_DAYS} hari lagi.`);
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

  const evictionDeposit = t.depositPaid ?? 0;
  const evictionRefund =
    t.rentStatus === 'paid'
      ? evictionDeposit > 0
        ? evictionDeposit
        : Math.round((rent * 0.5) / 5_000) * 5_000
      : 0;
  choices.push({
    label:
      t.rentStatus === 'late'
        ? '4. Usir dari Kos (Deposit tutup utang)'
        : evictionRefund > 0
          ? `Keluarkan dari Kamar (Kembalikan −${formatRupiah(evictionRefund)})`
          : 'Keluarkan dari Kamar',
    sublabel:
      t.rentStatus === 'late'
        ? `Rating ${ECONOMY_CONFIG.collection.evictRatingPenalty}★ · Deposit dipakai bayar utang · Penghuni lain disiplin 2 minggu`
        : evictionRefund > 0
          ? `Pengembalian deposit/sisa sewa −${formatRupiah(evictionRefund)} · Rating turun (−0,25★)`
          : 'Masa sewa sudah jatuh tempo · Kosongkan kamar · Rating turun (−0,25★)',
    tone: 'danger',
    onSelect: () => {
      const name = t.name;
      const deposit = t.depositPaid ?? 0;
      if (t.rentStatus === 'late' && deposit > 0) {
        st.money += deposit;
        st.totalEarned += deposit;
        host.logBankTx(`Potong Deposit Pengusiran Kamar ${room.id} (${name})`, deposit, 'sewa');
        host.ensureRisk().evictDisciplineUntilDay = st.day + ECONOMY_CONFIG.collection.evictDisciplineDays;
        host.clampRating(ECONOMY_CONFIG.collection.evictRatingPenalty, 'routine');
        host.toast(
          `${name} diusir! Deposit +${formatRupiah(deposit)} menutup utang. Rating −0,3★, tapi penghuni lain jadi tertib 2 minggu.`,
          'warn'
        );
      } else {
        if (evictionRefund > 0) {
          if (st.money < evictionRefund) {
            host.toast(
              `Saldo kurang! Butuh ${formatRupiah(evictionRefund)} untuk mengembalikan deposit/sisa sewa ${name}.`,
              'warn'
            );
            return;
          }
          st.money -= evictionRefund;
          host.logBankTx(`Pengembalian Deposit/Sewa Kamar ${room.id} (${name})`, -evictionRefund, 'lainnya');
        }
        host.clampRating(-0.25, 'routine');
        host.toast(
          evictionRefund > 0
            ? `${name} dikeluarkan dari Kamar ${room.id}. Pengembalian −${formatRupiah(evictionRefund)} & rating turun (−0,25★).`
            : `${name} dikeluarkan dari Kamar ${room.id}. Rating turun (−0,25★).`,
          'danger'
        );
      }
      // Evicted/kicked-out tenants must NEVER be counted as happy alumni recommending the kos!
      const spEvict = ensureStoryProgress(st);
      if (spEvict.tenantRoster) delete spEvict.tenantRoster[String(room.id)];
      room.tenant = null;
      sfx.playAlert();
      host.syncAndSave();
      host.closeModal();
    },
  });
  choices.push({
    label: 'Tutup obrolan',
    onSelect: () => {
      sfx.playClick();
      host.closeModal();
    },
  });

  host.openRpgDialogue({
    speakerName: t.name,
    speakerRole: `Kamar ${room.id} · ${t.archetypeLabel}`,
    text,
    metaHtml,
    portrait: host.portraitForTenant(t, roomIndex),
    portraitImage: host.portraitImageForTenant(t),
    choices,
  });
}
