import { recordTenantDeparture } from '../../game/tenant/tenantDeparture.ts';
import { sariAdvance } from '../../game/economy/rentContracts';
import { sfx } from '../../audio';
import { computeRoomRent, formatRp as formatRupiah } from '../../data/data';
import { type applyRatingDelta, nextRentBillDay } from '../../data/economyConfig';
import { recordTenantDecision } from '../../game/tenant/tenantLoyalty';
import { addNpcAffinity, getTenantAffinityKey } from '../../story/friendship';
import { CHARACTER_ARCS } from '../../story/arcs';
import { ensureStoryProgress } from '../../story/story';
import type { GameState, NamedArcId } from '../../types';
import type { NpcDialogueUI } from './NpcDialogueUI';
import type { QuaterniusCharOptions } from '../../world/QuaterniusCharacterLoader';

export interface CharacterArcStepHost {
  readonly state: GameState;
  adjustReputation(delta: number): void;
  adjustTenantSatisfaction(tenant: NonNullable<GameState['rooms'][number]['tenant']>, delta: number): void;
  clampRating(delta: number, source?: Parameters<typeof applyRatingDelta>[2]): void;
  logBankTx(
    title: string,
    amount: number,
    category: 'sewa' | 'usaha' | 'belanja' | 'perbaikan' | 'lainnya'
  ): void;
  portraitForTenant(tenant: NonNullable<GameState['rooms'][number]['tenant']>): QuaterniusCharOptions;
  portraitImageForTenant(tenant: NonNullable<GameState['rooms'][number]['tenant']>): string;
  openRpgDialogue(cfg: Parameters<NpcDialogueUI['open']>[0]): void;
  closeModal(): void;
  syncAndSave(): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
}

/** Label ringkas biaya/uang satu pilihan arc (untuk sublabel pilihan). */
function arcMoneyLabel(opt: { cost?: number; moneyDelta?: number }): string {
  if (opt.cost && opt.cost > 0) return `Biaya ${formatRupiah(opt.cost)}`;
  if (opt.moneyDelta && opt.moneyDelta > 0) return `+${formatRupiah(opt.moneyDelta)}`;
  if (opt.moneyDelta && opt.moneyDelta < 0) return `−${formatRupiah(-opt.moneyDelta)}`;
  return 'Gratis';
}

/** Label ringkas efek Rating satu pilihan arc. */
function arcRatingLabel(ratingDelta: number): string {
  const sign = ratingDelta >= 0 ? '+' : '−';
  return `Rating ${sign}${Math.abs(ratingDelta).toFixed(2).replace('.', ',')}★`;
}

/**
 * Sublabel pilihan arc: cukup 2 efek utama (biaya/uang + Rating) supaya tidak
 * padat angka. Efek Kepuasan & Reputasi lengkap muncul di toast sesudah memilih.
 */
function arcChoiceSublabel(opt: { cost?: number; moneyDelta?: number; ratingDelta: number }): string {
  return `${arcMoneyLabel(opt)} · ${arcRatingLabel(opt.ratingDelta)}`;
}

/** Efek tambahan (Kepuasan & Reputasi) untuk toast setelah pilihan arc dipilih. */
function arcChoiceEffectNote(opt: { satisfactionDelta: number; reputationDelta: number }): string {
  const parts: string[] = [];
  if (opt.satisfactionDelta) {
    const s = opt.satisfactionDelta > 0 ? '+' : '−';
    parts.push(`Kepuasan ${s}${Math.abs(opt.satisfactionDelta)}`);
  }
  if (opt.reputationDelta) {
    const r = opt.reputationDelta > 0 ? '+' : '−';
    parts.push(`Reputasi ${r}${Math.abs(opt.reputationDelta)}`);
  }
  return parts.length > 0 ? ` · ${parts.join(' · ')}` : '';
}

/** Membuka dialog cabang cerita karakter anak kos (character arc step). */
export function openCharacterArcStepDialog(
  host: CharacterArcStepHost,
  roomIndex: number,
  arcId: NamedArcId,
  stepIdx: number
): void {
  const room = host.state.rooms[roomIndex];
  const t = room?.tenant;
  if (!t || (t.storyArcId && t.storyArcId !== arcId)) return;
  const def = CHARACTER_ARCS[arcId];
  const step = def?.steps[stepIdx];
  if (!step || t.storyArcId !== arcId || t.storyArcDone || t.storyArcFailed
    || (t.storyArcStep ?? 0) !== stepIdx || t.daysStayed < step.minDaysStayed) return;
  const originalState = host.state;
  let resolved = false;

  const roomCycleRent =
    t.agreedRent ||
    computeRoomRent(room.furniture, room.wallPaint, host.state.upgrades.fasad_mewah, host.state.kosTheme);
  const isSariContract6OptA = 'grantsFlag' in step.optionA && step.optionA.grantsFlag === 'sari_contract6';
  const { amount: sariContractTotal, days: sariDays } = sariAdvance(
    roomCycleRent, t.agreedRent ? t.contractType : undefined
  );

  const applyChoice = (opt: typeof step.optionA | typeof step.optionB, isB: boolean) => {
    if (resolved || host.state !== originalState || host.state.rooms[roomIndex]?.tenant !== t
      || t.storyArcDone || t.storyArcFailed || (t.storyArcStep ?? 0) !== stepIdx) return;
    const cost = host.state.testMode ? 0 : (opt.cost ?? 0);
    if (cost > 0 && host.state.money < cost) {
      sfx.playAlert();
      host.toast(`Saldo belum cukup ${formatRupiah(cost)}!`, 'warn');
      return;
    }
    resolved = true;
    if (cost > 0) {
      host.state.money -= cost;
      host.logBankTx(`Cerita ${def.name}: ${step.title}`, -cost, 'lainnya');
    }
    const isContract6 = !isB && 'grantsFlag' in opt && opt.grantsFlag === 'sari_contract6';
    if (isContract6) {
      host.state.money += sariContractTotal;
      host.state.totalEarned += sariContractTotal;
      host.logBankTx(`Perpanjangan ${def.name} (${sariDays} hari)`, sariContractTotal, 'sewa');
      t.nextBillDay = Math.max(t.nextBillDay ?? host.state.day, host.state.day) + sariDays;
      t.rentStatus = 'paid';
      // Kontrak baru melunasi tunggakan: reset hitungan nunggak + janji tempo, kalau tidak
      // penghuni ini bisa langsung dipersilakan keluar saat telat berikutnya.
      t.missedPayments = 0;
      t.politePayDay = undefined;
      t.politeEvictOnMiss = false;
      t.partialRentPaid = 0;
      t.contractBonusMonths = 6;
    } else if (opt.moneyDelta) {
      host.state.money += opt.moneyDelta;
      if (opt.moneyDelta > 0) host.state.totalEarned += opt.moneyDelta;
      host.logBankTx(`Cerita ${def.name}: ${step.title}`, opt.moneyDelta, 'lainnya');
    }
    host.clampRating(opt.ratingDelta, 'story');
    host.adjustTenantSatisfaction(t, opt.satisfactionDelta);
    host.adjustReputation(opt.reputationDelta);
    const supportive = opt.satisfactionDelta >= 0;
    recordTenantDecision(host.state, room.id, t, supportive ? 'dukung_cerita' : 'tolak_cerita');
    addNpcAffinity(host.state, getTenantAffinityKey(t.name, room.id, host.state.day - (t.daysStayed ?? 0)), supportive ? 4 : -2);
    t.storyArcOutcome = opt.outcomeText;

    const sp = ensureStoryProgress(host.state);
    if ('grantsFlag' in opt && opt.grantsFlag) {
      if (opt.grantsFlag === 'mbah_recipe') sp.mbahDarmiRecipeUnlocked = true;
      if (opt.grantsFlag === 'ucok_courier') sp.ucokCourierActive = true;
      if (opt.grantsFlag === 'ucok_curfew_ok' && !isB) sp.curfewAllowedForUcok = true;
      if (opt.grantsFlag === 'anggita_internet' && !isB) {
        sp.anggitaInternetActive = true;
        host.state.upgrades.wifi_pro = true;
      }
      if (opt.grantsFlag === 'anggita_partner') {
        sp.anggitaPartnerActive = true;
        if (!isB && host.state.risk) {
          host.state.risk.warungSupplies = (host.state.risk.warungSupplies ?? 0) + 15;
        }
      }
      if (opt.grantsFlag === 'dimas_recommend') {
        host.state.cariKosReviews = host.state.cariKosReviews || [];
        host.state.cariKosReviews.unshift({
          id: `rev_dimas_${host.state.day}`,
          author: 'Dimas (Cum Laude)',
          stars: 5,
          tag: 'Alumni Kampus',
          text: 'Juragannya sabar banget waktu saya skripsi! Kos nyaman, tenang, recommended banget buat mahasiswa!',
          day: host.state.day,
        });
        host.state.cariKosReviews = host.state.cariKosReviews.slice(0, 12);
      }
    }
    if (arcId === 'dimas' && stepIdx === 0) t.dimasGrantedTime = !isB;
    if (!isB && arcId === 'dimas' && stepIdx === 0) {
      t.nextBillDay = (t.nextBillDay ?? nextRentBillDay(host.state.day)) + 3;
    }
    if (!isB && arcId === 'sari' && stepIdx === 1) {
      t.agreedRent = (t.agreedRent || roomCycleRent) + 50_000;
    }
    if (isB && 'failsArc' in opt && opt.failsArc) {
      t.storyArcFailed = true;
      if (!sp.failedCharacterArcs?.includes(arcId)) sp.failedCharacterArcs?.push(arcId);
    } else {
      t.storyArcStep = stepIdx + 1;
      if (t.storyArcStep >= 3) {
        t.storyArcDone = true;
        t.letterDueDay = host.state.day + 3;
        if (!sp.completedCharacterArcs?.includes(arcId)) sp.completedCharacterArcs?.push(arcId);
      }
    }
    if (isB && 'causesMoveOut' in opt && opt.causesMoveOut) {
      recordTenantDeparture(host.state, room, 'konflik_cerita');
      const spMove = ensureStoryProgress(host.state);
      if (spMove.tenantRoster) delete spMove.tenantRoster[String(room.id)];
      room.tenant = null;
    }
    sfx.playCash();
    const outcomeMsg = isContract6
      ? `Arc Sari SELESAI! Kontrak lunas +${formatRupiah(sariContractTotal)} & jatuh tempo maju +${sariDays} hari!`
      : opt.outcomeText;
    const outcomeTone = isB && 'failsArc' in opt && opt.failsArc ? 'danger' : 'ok';
    host.toast(outcomeMsg + arcChoiceEffectNote(opt), outcomeTone);
    host.syncAndSave();
    host.closeModal();
  };

  host.openRpgDialogue({
    speakerName: def.name,
    speakerRole: `Arc Pribadi (${step.step}/3) · ${def.roleLabel}`,
    text: step.dialogIntro(room.id, host.state),
    metaHtml: `<b>${step.title}</b>`,
    portrait: host.portraitForTenant(t),
    portraitImage: host.portraitImageForTenant(t),
    choices: [
      {
        label: step.optionA.label,
        sublabel: isSariContract6OptA
          ? `+${formatRupiah(sariContractTotal)} (${sariDays} hari lunas) · ${arcRatingLabel(step.optionA.ratingDelta)}`
          : arcChoiceSublabel(step.optionA),
        tone: 'success',
        onSelect: () => applyChoice(step.optionA, false),
      },
      {
        label: step.optionB.label,
        sublabel: arcChoiceSublabel(step.optionB),
        tone: 'danger',
        onSelect: () => applyChoice(step.optionB, true),
      },
    ],
  });
}
