import type { FurnitureType } from '../../../types.ts';
import { computeRoomRent, formatRp as formatRupiah, FURNITURE_CATALOG } from '../../../data/data.ts';
import { computeRoomEffectiveRentForState } from '../../../game/economy/rentUpgrade.ts';
import {
  getContractPeriodText,
  scaleMonthlyRentForContract,
} from '../../../game/economy/rentContracts.ts';
import { ECONOMY_CONFIG } from '../../../data/economyConfig.ts';
import { ensureStoryProgress } from '../../../story/story.ts';
import { completeTenantArcFollowup, reconcileTenantArc } from '../../../game/tenant/sideStoryChoice.ts';
import { getNpcAffinity, getTenantAffinityKey } from '../../../story/friendship.ts';
import { CHARACTER_ARCS } from '../../../story/arcs.ts';
import { sfx } from '../../../audio/index.ts';
import { computeRepairCostWithTiming } from '../../../game/core/minigameBonuses.ts';
import { getDailyTaskBonusPct } from '../../../game/core/dailyTaskVariety.ts';
import { describeComplaintResolutionHint } from '../../../game/tenant/tenantSocialAudit.ts';
import type { TenantChoiceCtx } from './context.ts';

/** Titipan Ojol, arc cerita pribadi, servis furnitur rusak, drama kos, dan keluhan/kendala darurat. */
export function addServiceChoices(ctx: TenantChoiceCtx): void {
  const { host, st, room, t, roomIndex, choices } = ctx;
  addOjolHandoffChoice(ctx);
  addStoryArcChoice(ctx);
  addFurnitureRepairChoice(ctx);
  addDramaChoice(ctx);
  addComplaintChoices(ctx);
}

function addOjolHandoffChoice(ctx: TenantChoiceCtx): void {
  const { host, st, room, t, roomIndex, choices } = ctx;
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
        host.ensureDailyChores().codDelivered = true;
        const tipBonusPct = getDailyTaskBonusPct(st, 'package');
        const tip = Math.round(host.scaleRewardByLevel(5_000) * (1 + tipBonusPct / 100));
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
}

function addStoryArcChoice(ctx: TenantChoiceCtx): void {
  const { host, st, room, t, roomIndex, choices } = ctx;
  if (t.storyArcFailed && !t.storyArcReconciled) {
    choices.push({
      label: 'Bicarakan kembali cerita yang gagal',
      sublabel: 'Gratis · Pulihkan hubungan, tanpa mengulang hadiah arc',
      tone: 'primary',
      onSelect: () => {
        if (room.tenant !== t || !reconcileTenantArc(st, room.id, t)) return;
        host.adjustTenantSatisfaction(t, 4);
        host.toast(`${t.name} menerima permintaan maaf Juragan. Hubungan mulai membaik.`);
        host.syncAndSave();
        host.closeModal();
      },
    });
  }
  const affinityKey = getTenantAffinityKey(t.name, room.id, st.day - t.daysStayed);
  if (t.storyArcDone && !t.storyArcFollowupSeen && getNpcAffinity(st, affinityKey) >= 100) {
    choices.push({
      label: 'Kenangan: Cerita dari rumah kedua',
      sublabel: 'Obrolan eksklusif saat kedekatan maksimal',
      tone: 'primary',
      onSelect: () => {
        if (room.tenant !== t || !completeTenantArcFollowup(st, room.id, t)) return;
        host.toast(t.trait === 'rapi' ? `${t.name} ingin membantu menjaga kamar bersama penghuni baru.`
          : t.trait === 'ramah' ? `${t.name} menganggap kos ini keluarga kedua dan ingin mengadakan reuni kecil.`
          : `${t.name} berterima kasih telah diberi ruang untuk tumbuh di kos ini.`);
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
}

function addFurnitureRepairChoice(ctx: TenantChoiceCtx): void {
  const { host, st, room, t, roomIndex, choices } = ctx;
  // 2) Damaged Furniture Maintenance (<30% condition -> Tukang Murah vs Resmi)
  const damagedEntry = room.furnitureCondition
    ? (Object.entries(room.furnitureCondition) as [FurnitureType, number][]).find(
        ([fId, cond]) => room.furniture[fId] && cond < ECONOMY_CONFIG.maintenance.brokenThreshold
      )
    : undefined;
  if (damagedEntry) {
    const [fId, cond] = damagedEntry;
    const itemDef = FURNITURE_CATALOG.find((f) => f.id === fId);
    ctx.metaHtml += `<br/><b style="color:#fca5a5;">🔧 ${itemDef?.name ?? fId} Rusak (${Math.round(cond)}%)!</b> Penghuni mulai tidak nyaman.`;
    choices.push({
      label: `Servis ${itemDef?.name ?? fId} (Pilih Tukang Murah / Resmi)`,
      sublabel: 'Perbaiki sebelum kepuasan penghuni terus merosot',
      tone: 'danger',
      onSelect: () => {
        host.openFurnitureRepairModal(roomIndex, fId);
      },
    });
  }
}

function addDramaChoice(ctx: TenantChoiceCtx): void {
  const { host, st, room, t, roomIndex, choices } = ctx;
  const dramaRoomIdx = st.rooms.indexOf(room);
  const activeDramaHere =
    st.activeDrama && !st.activeDrama.resolved && st.activeDrama.roomIndex === dramaRoomIdx
      ? st.activeDrama
      : null;
  if (activeDramaHere) {
    ctx.metaHtml += `<br/><b>💬 Drama Kos:</b> ${activeDramaHere.title} — ${activeDramaHere.desc}`;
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
}

function addComplaintChoices(ctx: TenantChoiceCtx): void {
  const { host, st, room, t, roomIndex, choices } = ctx;
  if (t.complaint && !t.complaint.resolved) {
    const c = t.complaint;
    if (c.repairCost && c.repairCost > 0) {
      // Emergency expense complaint (Mati Lampu / Atap Bocor / Pipa Bocor -> costs Juragan money!)
      ctx.metaHtml += `<br/><b>⚠️ Kendala Darurat:</b> "${c.message}" (Biaya perbaikan: <b>−${formatRupiah(c.repairCost)}</b>)<br/><span style="font-size:10px;color:#cbd5e1;">${describeComplaintResolutionHint(c)}</span>`;
      const canAfford = st.money >= c.repairCost;
      const canAffordPerfect = st.money >= computeRepairCostWithTiming(c.repairCost, true);
      const settleEmergency = (perfect: boolean) => {
        if (!t.complaint || t.complaint.resolved || !t.complaint.repairCost) return;
        const finalCost = computeRepairCostWithTiming(t.complaint.repairCost, perfect);
        if (st.money < finalCost) {
          sfx.playAlert();
          host.toast('Saldo tidak cukup untuk biaya perbaikan!');
          return;
        }
        st.money -= finalCost;
        t.complaint.resolved = true;
        if (t.complaint.kind === 'mati_lampu') {
          room.lampBroken = false;
        }
        if (perfect) {
          if (room.cheapRepairRiskUntilDay) room.cheapRepairRiskUntilDay = {};
          if (t.complaint.kind === 'ac_bocor' && room.furniture.ac) {
            room.furnitureCondition = { ...(room.furnitureCondition ?? {}), ac: 100 };
          }
        }
        ensureStoryProgress(st).complaintsResolvedCount += 1;
        host.clampRating(0.15);
        sfx.playCash();
        host.toast(
          perfect
            ? `✨ Servis sempurna! Hemat 40% (−${formatRupiah(finalCost)}) & lebih awet! ${t.name} lega (+0,15★)`
            : `Biaya perbaikan −${formatRupiah(finalCost)}. ${t.name} lega & Rating +0,15★!`
        );
        host.syncAndSave();
        host.closeModal();
      };
      choices.push({
        label: `🔧 Servis Sendiri (Mini-Game 4 dtk — Sempurna Hemat 40%!)`,
        sublabel: canAffordPerfect
          ? `Ketuk zona hijau: biaya turun jadi ${formatRupiah(computeRepairCostWithTiming(c.repairCost, true))} & lebih awet`
          : 'Saldo belum cukup!',
        tone: 'primary',
        disabled: !canAffordPerfect,
        onSelect: () => {
          host.closeRpgDialogue();
          host.openQuickRepairMinigame(
            `Servis Darurat Kamar ${room.id}`,
            `Putar katup / sambung kabel dalam 4 detik! Sempurna = hemat 40% biaya (${formatRupiah(computeRepairCostWithTiming(c.repairCost!, true))}) & durabilitas lebih awet.`,
            (perfect) => settleEmergency(Boolean(perfect))
          );
        },
      });
      choices.push({
        label: `Panggil tukang — Bayar Instan (−${formatRupiah(c.repairCost)})`,
        sublabel: canAfford ? 'Langsung beres tanpa mini-game (+0,15★ Rating)' : 'Saldo belum cukup!',
        tone: 'danger',
        disabled: !canAfford,
        onSelect: () => settleEmergency(false),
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
        (c.kind === 'kasur_mewah' && Boolean(room.furniture.kasur_mewah)) ||
        (c.kind === 'paint' && room.wallPaint === c.targetPaint) ||
        (c.kind === 'wifi_pro' && Boolean(st.upgrades.wifi_pro)) ||
        (c.kind === 'rak_sepatu' && Boolean(st.upgrades.rak_sepatu));
      ctx.metaHtml += `<br/><b>💬 Keluhan:</b> "${c.message}"<br/><span style="font-size:10px;color:#cbd5e1;">${describeComplaintResolutionHint(c)}</span>`;
      if (fulfilled) {
        choices.push({
          label: `Konfirmasi permintaan selesai (+0,25★ Rating & Sewa Naik)`,
          sublabel: 'Fasilitas sudah terpasang — kepuasan penghuni +15% & sewa kamar ikut naik!',
          tone: 'success',
          onSelect: () => {
            if (t.complaint && !t.complaint.resolved) {
              t.complaint.resolved = true;
              ensureStoryProgress(st).complaintsResolvedCount += 1;
              // Tarif baru diselaraskan ke siklus kontrak penyewa (5/10/30 hari), bukan hardcode 10 hari.
              const newRentStandard = computeRoomEffectiveRentForState(st, room);
              const newRent = scaleMonthlyRentForContract(newRentStandard, t.contractType, st.day);
              if (newRent > Math.max(t.agreedRent || 0, t.pendingRent || 0)) {
                t.pendingRent = newRent;
                t.pendingRentDay = st.day;
              }
              host.adjustTenantSatisfaction(t, 15);
              host.clampRating(0.25);
              sfx.playCash();
              host.toast(
                `${t.name} super senang! +0,25★ Rating & sewa kamar naik jadi ${formatRupiah(t.pendingRent || t.agreedRent || newRent)}/${getContractPeriodText(t.contractType)} mulai tagihan depan!`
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
}

