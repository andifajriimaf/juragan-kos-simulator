import { playFestival } from '../modals/festivalPlay.ts';
import { activities } from '../../story/festivalPlay.ts';
import { sfx } from '../../audio';
import { formatRp as formatRupiah } from '../../data/data';
import { type applyRatingDelta, ECONOMY_CONFIG } from '../../data/economyConfig';
import { pickDilemmaForState, scheduleCheapRepairFailure } from '../../story/dilemmas';
import {
  getSeasonalFestivalForDay,
  pickWeeklyEventForState,
} from '../../story/events';
import { ensureStoryProgress, getCurrentPlayerLevel } from '../../story/story';
import {
  canTriggerNegativeEvent,
  describeDifficultyEventModifiers,
  getDifficultyEventScales,
  recordRandomEvent,
  scaleIncidentCost,
  scaleRandomEventDelta,
  scaleRandomEventMoney,
} from '../../game/core/randomEventRules';
import {
  pickContextualEvent,
  type ContextualEventOutcome,
} from '../../game/core/contextualEvents';
import type { GameState } from '../../types';
import type { NpcDialogueUI } from './NpcDialogueUI';
import type { QuaterniusCharOptions } from '../../world/QuaterniusCharacterLoader';
import type { FeedbackBurstKind } from '../../world/KosWorld';

export interface DailyEventsHost {
  readonly state: GameState;
  readonly world: {
    spawnPlayerFeedback(kind: FeedbackBurstKind): void;
  };
  ensureRisk(): NonNullable<GameState['risk']>;
  adjustReputation(delta: number): void;
  adjustTenantSatisfaction(tenant: NonNullable<GameState['rooms'][number]['tenant']>, delta: number): void;
  clampRating(delta: number, source?: Parameters<typeof applyRatingDelta>[2]): void;
  logBankTx(
    title: string,
    amount: number,
    category: 'sewa' | 'usaha' | 'belanja' | 'perbaikan' | 'lainnya'
  ): void;
  portraitForStreetNpc(name: string): QuaterniusCharOptions;
  openRpgDialogue(cfg: Parameters<NpcDialogueUI['open']>[0]): void;
  openModal(title: string, html: string): void;
  closeModal(): void;
  syncAndSave(): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
}

/** Baris judul dialog event + catatan pengali kesulitan (bila bukan Normal). */
function withDifficultyNote(titleHtml: string, state: GameState): string {
  const note = describeDifficultyEventModifiers(state);
  return note ? `${titleHtml}<br><small>${note}</small>` : titleHtml;
}

/** Memicu event dilema, event mingguan, atau insiden kos harian (fallback ke drama harian). */
export function maybeTriggerDilemmaOrWeeklyOrIncidentDialog(host: DailyEventsHost): void {
  if (host.state.day < 2) return;
  const sp = ensureStoryProgress(host.state);
  const risk = host.ensureRisk();

  if (tryWeeklyEventDialog(host, sp)) return;
  if (tryContextualEventDialog(host, sp)) return;
  if (tryIncidentDialog(host, sp, risk)) return;
  if (tryDilemmaCardDialog(host, sp, risk)) return;
  // Fallback to existing daily drama if nothing else triggered
  maybeTriggerDailyDramaDialog(host);
}

export function openFestivalToday(host: DailyEventsHost) {
  const seasonal = getSeasonalFestivalForDay(host.state.day);
  if (!seasonal) return;
  const sp = ensureStoryProgress(host.state);
  if (sp.seenSeasonalFestivals?.includes(seasonal.seasonCycleKey)) playFestival(host);
  else tryWeeklyEventDialog(host, sp);
}

function tryWeeklyEventDialog(host: DailyEventsHost, sp: ReturnType<typeof ensureStoryProgress>): boolean {
  // 0) Festival 4 Musim RT 04 (ala Harvest Moon: hari ke-7 tiap musim)
  const seasonal = getSeasonalFestivalForDay(host.state.day);
  if (seasonal) {
    sp.seenSeasonalFestivals ??= [];
    if (!sp.seenSeasonalFestivals.includes(seasonal.seasonCycleKey)) {
      if (sp.lastWeeklyEventDay !== host.state.day) recordRandomEvent(sp, host.state.day, 'positive');
      sp.lastWeeklyEventDay = host.state.day;
      const fest = seasonal.festival;
      let festivalResolved = false;
      const applyFest = (opt: typeof fest.optionA, isA: boolean, play = false) => {
        if (festivalResolved || sp.seenSeasonalFestivals?.includes(seasonal.seasonCycleKey) ||
            getSeasonalFestivalForDay(host.state.day)?.seasonCycleKey !== seasonal.seasonCycleKey) return;
        const cost = host.state.testMode ? 0 : scaleRandomEventMoney(opt.cost, host.state);
        if (cost > 0 && host.state.money < cost) {
          sfx.playAlert();
          host.toast(`Saldo belum cukup ${formatRupiah(cost)}!`, 'warn');
          return true;
        }
        festivalResolved = true;
        const spCur = ensureStoryProgress(host.state);
        spCur.seenSeasonalFestivals ??= [];
        if (!spCur.seenSeasonalFestivals.includes(seasonal.seasonCycleKey)) {
          spCur.seenSeasonalFestivals.push(seasonal.seasonCycleKey);
        }
        if (cost > 0) {
          host.state.money -= cost;
          host.logBankTx(fest.title, -cost, 'lainnya');
        }
        host.clampRating(scaleRandomEventDelta(opt.ratingDelta, host.state), opt.ratingDelta > 0 ? 'cleanliness' : 'routine');
        host.adjustReputation(scaleRandomEventDelta(opt.reputationDelta, host.state));
        host.state.rooms.forEach((r) => {
          if (r.tenant) host.adjustTenantSatisfaction(r.tenant, scaleRandomEventDelta(opt.satisfactionAllDelta, host.state));
        });
        if (isA) {
          spCur.communityEventsDone = (spCur.communityEventsDone ?? 0) + 1;
          if (fest.id === 'festival_semi') {
            host.state.trashSpots.forEach((s) => {
              if (s.roomIndex === null) s.active = false;
            });
          }
        }
        sfx.playCash();
        host.toast(opt.outcome, 'ok');
        host.syncAndSave();
        if (play) playFestival(host);
        else host.closeModal();
      };
      host.openRpgDialogue({
        speakerName: fest.speaker,
        speakerRole: 'Festival Musiman RT 04',
        text: fest.text,
        metaHtml: withDifficultyNote(`<b>${fest.title}</b>`, host.state),
        portrait: host.portraitForStreetNpc(fest.speaker),
        choices: [
          { label: 'Main gratis · ' + activities[fest.season].title,
            sublabel: 'Ikut opsi gratis dan main untuk mendapat cap Kalender', tone: 'success',
            onSelect: () => applyFest(fest.optionB, false, true) },
          { label: fest.optionA.label, sublabel: fest.optionA.sublabel, tone: 'success', onSelect: () => applyFest(fest.optionA, true) },
          { label: fest.optionB.label, sublabel: fest.optionB.sublabel, tone: 'primary', onSelect: () => applyFest(fest.optionB, false) },
        ],
      });
      return true;
    }
  }

  // 1) Weekly Event (every 7 days: Kerja Bakti / Mati Listrik / Pasar Kaget Lahan Kiri, dll.)
  if (host.state.day % 7 === 0 && sp.lastWeeklyEventDay !== host.state.day) {
    sp.lastWeeklyEventDay = host.state.day;
    const ev = pickWeeklyEventForState(host.state);
    sp.recentWeeklyEvents = [...(sp.recentWeeklyEvents ?? []), ev.id].slice(-3);
    sp.seenWeeklyEvents ??= [];
    if (!sp.seenWeeklyEvents.includes(ev.id)) sp.seenWeeklyEvents.push(ev.id);
    recordRandomEvent(sp, host.state.day, 'positive');
    let resolved = false;
    const applyWeekly = (opt: typeof ev.optionA, isA: boolean) => {
      if (resolved) return;
      const cost = host.state.testMode ? 0 : scaleRandomEventMoney(opt.cost, host.state);
      if (cost > 0 && host.state.money < cost) {
        sfx.playAlert();
        host.toast(`Saldo belum cukup ${formatRupiah(cost)}!`, 'warn');
        return true;
      }
      resolved = true;
      if (cost > 0) {
        host.state.money -= cost;
        host.logBankTx(ev.title, -cost, 'lainnya');
      }
      host.clampRating(scaleRandomEventDelta(opt.ratingDelta, host.state), opt.ratingDelta > 0 ? 'cleanliness' : 'routine');
      host.adjustReputation(scaleRandomEventDelta(opt.reputationDelta, host.state));
      host.state.rooms.forEach((r) => {
        if (r.tenant) host.adjustTenantSatisfaction(r.tenant, scaleRandomEventDelta(opt.satisfactionAllDelta, host.state));
      });
      if (
        isA &&
        (ev.id === 'kerja_bakti' ||
          ev.id === 'tujuh_belasan' ||
          ev.id === 'banjir_kampung' ||
          ev.id === 'posyandu_donor' ||
          ev.id === 'bazar_umkm' ||
          ev.id === 'pasar_kaget_lahan_kiri')
      ) {
        const spCur = ensureStoryProgress(host.state);
        spCur.communityEventsDone = (spCur.communityEventsDone ?? 0) + 1;
      }
      if ((ev.id === 'kerja_bakti' || ev.id === 'banjir_kampung') && isA) {
        host.state.trashSpots.forEach((s) => {
          if (s.roomIndex === null) s.active = false;
        });
      }
      sfx.playCash();
      host.toast(opt.outcome, opt.ratingDelta < 0 ? 'warn' : 'ok');
      host.syncAndSave();
      host.closeModal();
    };
    host.openRpgDialogue({
      speakerName: ev.speaker,
      speakerRole: 'Event Mingguan RT 04',
      text: ev.text,
      metaHtml: withDifficultyNote(`<b>${ev.title}</b>`, host.state),
      portrait: host.portraitForStreetNpc(ev.speaker),
      choices: [
        { label: ev.optionA.label, sublabel: ev.optionA.sublabel, tone: 'success', onSelect: () => applyWeekly(ev.optionA, true) },
        { label: ev.optionB.label, sublabel: ev.optionB.sublabel, tone: 'primary', onSelect: () => applyWeekly(ev.optionB, false) },
      ],
    });
    return true;
  }
  return false;
}

function applyContextualOutcome(
  host: DailyEventsHost,
  title: string,
  opt: ContextualEventOutcome
): void {
  const money = host.state.testMode ? 0 : scaleRandomEventMoney(opt.money, host.state);
  if (money !== 0) {
    host.state.money += money;
    if (money > 0) host.state.totalEarned += money;
    host.logBankTx(title, money, 'lainnya');
  }
  if (opt.ratingDelta !== 0) {
    host.clampRating(
      scaleRandomEventDelta(opt.ratingDelta, host.state),
      opt.ratingDelta > 0 ? 'cleanliness' : 'routine'
    );
  }
  if (opt.reputationDelta !== 0) {
    host.adjustReputation(scaleRandomEventDelta(opt.reputationDelta, host.state));
  }
  if (opt.satisfactionAllDelta !== 0) {
    host.state.rooms.forEach((r) => {
      if (r.tenant) {
        host.adjustTenantSatisfaction(
          r.tenant,
          scaleRandomEventDelta(opt.satisfactionAllDelta, host.state)
        );
      }
    });
  }
  if (opt.clearYardTrash) {
    host.state.trashSpots.forEach((spot) => {
      if (spot.roomIndex === null) spot.active = false;
    });
  }
  sfx.playCash();
  host.toast(opt.outcome, opt.ratingDelta < 0 || money < 0 ? 'warn' : 'ok');
  host.syncAndSave();
  host.closeModal();
}

/** B-14: kejadian acak kontekstual berdasarkan kondisi kos (maks. 1×/hari). */
function tryContextualEventDialog(
  host: DailyEventsHost,
  sp: ReturnType<typeof ensureStoryProgress>
): boolean {
  const day = host.state.day;
  if (day < 2 || sp.lastContextualEventDay === day) return false;
  const allowNegative = canTriggerNegativeEvent(sp, day);
  const ev = pickContextualEvent(host.state, Math.random(), allowNegative);
  if (!ev) return false;
  sp.lastContextualEventDay = day;
  recordRandomEvent(sp, day, ev.polarity);
  host.openRpgDialogue({
    speakerName: ev.speaker,
    speakerRole: ev.speakerRole,
    text: ev.text,
    metaHtml: withDifficultyNote(`<b>${ev.icon} ${ev.title}</b>`, host.state),
    portrait: host.portraitForStreetNpc(ev.speaker),
    choices: [
      {
        label: ev.optionA.label,
        sublabel: ev.optionA.sublabel,
        tone: 'success',
        onSelect: () => applyContextualOutcome(host, ev.title, ev.optionA),
      },
      {
        label: ev.optionB.label,
        sublabel: ev.optionB.sublabel,
        tone: 'primary',
        onSelect: () => applyContextualOutcome(host, ev.title, ev.optionB),
      },
    ],
  });
  return true;
}

function tryIncidentDialog(host: DailyEventsHost, sp: ReturnType<typeof ensureStoryProgress>, risk: ReturnType<DailyEventsHost['ensureRisk']>): boolean {
  // 2) Random Unlucky Incident (gentler in Lv 1–5 so players can save for Lantai 2; preventable by CCTV, Talang Air, MCB Baru!)
  const isEarlyChapter = getCurrentPlayerLevel(host.state) <= 5;
  const daysSinceInc = host.state.day - (sp.lastIncidentDay ?? 0);
  const minIncDays = isEarlyChapter ? 7 : ECONOMY_CONFIG.incidents.minDaysBetween;
  const incChance = Math.min(0.95, (isEarlyChapter ? 0.25 : 0.55) * getDifficultyEventScales(host.state).chance);
  if (
    (!isEarlyChapter || host.state.day >= 5) &&
    daysSinceInc >= minIncDays &&
    canTriggerNegativeEvent(sp, host.state.day) &&
    Math.random() < incChance
  ) {
    sp.lastIncidentDay = host.state.day;
    const ic = ECONOMY_CONFIG.incidents;
    const incidentPool: { id: string; title: string; msg: string; cost: number; preventedBy?: string }[] = [
      ...(host.state.weather === 'rain'
        ? [
            {
              id: 'atap_bocor',
              title: 'Kejadian Sial: Atap Bocor Saat Hujan!',
              msg: 'Hujan deras bikin atap lorong bocor parah! Kalau tidak segera ditambal, rating & kepuasan penghuni anjlok.',
              cost: ic.roofLeakCostMin + Math.round(Math.random() * (ic.roofLeakCostMax - ic.roofLeakCostMin)),
              preventedBy: host.state.upgrades.talang_air ? 'Talang Air & Pelapis Anti Bocor' : undefined,
            },
          ]
        : []),
      {
        id: 'pompa_air',
        title: 'Kejadian Sial: Pompa Air Mati Mendadak!',
        msg: 'Pompa air sumur kos mendadak macet! Anak kos gak bisa mandi pagi kalau tidak segera diservis.',
        cost: ic.waterPumpCost,
      },
      ...(host.state.sideBusiness === 'laundry'
        ? [
            {
              id: 'maling_jemuran',
              title: 'Kejadian Sial: Maling Jemuran Laundry!',
              msg: 'Ada maling menyelinap mengambil jemuran pelanggan Laundry! Kamu harus ganti rugi pakaian pelanggan.',
              cost: ic.laundryTheftCompensation,
              preventedBy: host.state.upgrades.cctv_gerbang ? 'CCTV Gerbang' : undefined,
            },
          ]
        : []),
      {
        id: 'pipa_mampet',
        title: 'Kejadian Sial: Pipa Kamar Mandi Mampet!',
        msg: 'Saluran pembuangan air kamar mandi mampet & mulai tergenang. Harus panggil tukang sedot saluran.',
        cost: ic.cloggedPipeCost,
      },
      {
        id: 'korsleting',
        title: 'Kejadian Sial: Korsleting Listrik Lorong!',
        msg: 'Kabel sakelar lorong korsleting & bau hangus! Harus segera diganti biar tidak membahayakan kos.',
        cost: ic.shortCircuitCost,
        preventedBy: host.state.upgrades.mcb_baru ? 'Panel MCB Standar SNI' : undefined,
      },
    ];
    const inc = incidentPool[Math.floor(Math.random() * incidentPool.length)];
    if (inc.preventedBy) {
      host.toast(`🛡️ ${inc.title} berhasil DICEGAH berkat ${inc.preventedBy}!`, 'ok');
      host.syncAndSave();
      return true;
    }
    recordRandomEvent(sp, host.state.day, 'negative');
    const incCostScale = isEarlyChapter ? 0.35 : 1;
    const officialCost = host.state.testMode ? 0 : scaleIncidentCost(inc.cost, host.state, incCostScale);
    const cheapCost = host.state.testMode ? 0 : Math.round((officialCost * 0.5) / 5_000) * 5_000;
    host.openRpgDialogue({
      speakerName: 'Kejadian Darurat Kos',
      speakerRole: 'Insiden Tak Terduga',
      text: inc.msg,
      metaHtml: withDifficultyNote(`<b>${inc.title}</b>`, host.state),
      portrait: host.portraitForStreetNpc('Pak RT Hendra'),
      choices: [
        {
          label: `Panggil Teknisi Resmi (−${formatRupiah(officialCost)})`,
          sublabel: 'Tuntas aman 100% · Kepuasan penghuni terjaga',
          tone: 'success',
          onSelect: () => {
            host.state.money -= officialCost;
            if (officialCost > 0) host.logBankTx(inc.title, -officialCost, 'perbaikan');
            sfx.playCash();
            host.toast(`${inc.title} dibereskan tuntas oleh teknisi resmi!`);
            host.syncAndSave();
            host.closeModal();
          },
        },
        {
          label: `Tukang Murah (−${formatRupiah(cheapCost)}, 40% risiko kambuh)`,
          sublabel: 'Hemat 50%, tapi bisa bikin komplain tambahan',
          tone: 'primary',
          onSelect: () => {
            host.state.money -= cheapCost;
            if (cheapCost > 0) host.logBankTx(`${inc.title} (Tukang Murah)`, -cheapCost, 'perbaikan');
            if (Math.random() < 0.4) {
              host.clampRating(-0.08, 'routine');
              risk.lateRepairsCount = (risk.lateRepairsCount ?? 0) + 1;
              host.toast('Tukang murah kerjanya kurang rapi, penghuni sedikit komplain (−0,08★).', 'warn');
            } else {
              host.toast('Lumayan! Tukang murah berhasil beresin dengan hemat.');
            }
            sfx.playCash();
            host.syncAndSave();
            host.closeModal();
          },
        },
      ],
    });
    return true;
  }
  return false;
}

function tryDilemmaCardDialog(host: DailyEventsHost, sp: ReturnType<typeof ensureStoryProgress>, risk: ReturnType<DailyEventsHost['ensureRisk']>): boolean {
  // 3) Dilemma Card (1x per 1-2 days, always 2 clear trade-off choices!)
  const daysSinceDil = host.state.day - (sp.lastDilemmaDay ?? 0);
  if (daysSinceDil >= 2) {
    const card = pickDilemmaForState(host.state);
    if (card) {
      sp.lastDilemmaDay = host.state.day;
      let resolved = false;
      const moneyDelta = (opt: typeof card.optionA | typeof card.optionB) => {
        const raw = opt.moneyDelta ?? 0;
        if (card.id === 'utang_vs_renovasi' && opt === card.optionA) return -Math.max(0, risk.loanBalance);
        return host.state.testMode && raw < 0 ? 0 : scaleRandomEventMoney(raw, host.state);
      };
      const canAfford = (opt: typeof card.optionA | typeof card.optionB) => moneyDelta(opt) >= 0 || host.state.money >= -moneyDelta(opt);
      const applyDil = (opt: typeof card.optionA | typeof card.optionB) => {
        if (resolved) return;
        const paysDebt = card.id === 'utang_vs_renovasi' && opt === card.optionA;
        const md = moneyDelta(opt);
        if (host.state.money + md < 0 && md < 0) {
          host.toast(`Saldo belum cukup ${formatRupiah(-md)}!`, 'warn');
          return true;
        }
        resolved = true;
        sp.completedDilemmas ??= [];
        if (!sp.completedDilemmas.includes(card.id)) sp.completedDilemmas.push(card.id);
        sp.recentDilemmas = [...(sp.recentDilemmas ?? []), card.id].slice(-3);
        if (paysDebt) {
          risk.loanBalance = 0;
          risk.loanSource = 'none';
          risk.loanInterestRate = 0;
          risk.criticalDebtStartDay = null;
        }
        if (card.id === 'tukang_murah_vs_mahal' && opt === card.optionA) scheduleCheapRepairFailure(host.state);
        if (md !== 0) {
          host.state.money += md;
          if (md > 0) host.state.totalEarned += md;
          host.logBankTx(card.title, md, 'lainnya');
        }
        if (opt.ratingDelta) {
          host.clampRating(
            scaleRandomEventDelta(opt.ratingDelta, host.state),
            opt.ratingDelta > 0 ? 'satisfaction' : 'routine'
          );
        }
        if (opt.reputationDelta) host.adjustReputation(scaleRandomEventDelta(opt.reputationDelta, host.state));
        if (opt.satisfactionAllDelta) {
          host.state.rooms.forEach((r) => {
            if (r.tenant) {
              host.adjustTenantSatisfaction(r.tenant, scaleRandomEventDelta(opt.satisfactionAllDelta!, host.state));
            }
          });
        }
        if ('rentMarkupDeltaPct' in opt && opt.rentMarkupDeltaPct) {
          risk.rentMarkupPct = (risk.rentMarkupPct ?? 0) + opt.rentMarkupDeltaPct;
        }
        if ('spawnNightGuest' in opt && opt.spawnNightGuest) {
          const occIdx = host.state.rooms.findIndex((r) => r.tenant);
          if (occIdx >= 0) {
            host.state.nightGuest = { active: true, roomIndex: occIdx, name: 'Tamu Berbayar Malam' };
          }
        }
        sfx.playCash();
        host.toast(opt.outcome, (opt.ratingDelta ?? 0) < 0 ? 'warn' : 'ok');
        host.syncAndSave();
        host.closeModal();
      };
      host.openRpgDialogue({
        speakerName: card.speaker,
        speakerRole: card.role,
        text: card.text,
        metaHtml: withDifficultyNote(`<b>⚖️ ${card.title}</b>`, host.state),
        portrait: host.portraitForStreetNpc(card.speaker),
        choices: [
          { label: card.optionA.label, sublabel: card.id === 'utang_vs_renovasi' ? `${formatRupiah(risk.loanBalance)} · ${card.optionA.sublabel}` : card.optionA.sublabel, tone: 'primary', disabled: !canAfford(card.optionA), onSelect: () => applyDil(card.optionA) },
          { label: card.optionB.label, sublabel: card.optionB.sublabel, tone: 'success', disabled: !canAfford(card.optionB), onSelect: () => applyDil(card.optionB) },
          ...(!canAfford(card.optionA) && !canAfford(card.optionB) ? [{
            label: 'Tunda keputusan',
            sublabel: 'Saldo belum cukup untuk kedua pilihan.',
            onSelect: () => {
              if (resolved) return;
              resolved = true;
              sp.recentDilemmas = [...(sp.recentDilemmas ?? []), card.id].slice(-3);
              host.syncAndSave();
              host.closeModal();
            },
          }] : []),
        ],
      });
      return true;
    }
  }
  return false;
}

/** Memicu drama harian kos (konflik penghuni, tetangga, & kejadian spesial). */
export function maybeTriggerDailyDramaDialog(host: DailyEventsHost): void {
  if (host.state.day < 2 || host.state.lastDramaDay === host.state.day) return;
  host.state.lastDramaDay = host.state.day;
  recordRandomEvent(ensureStoryProgress(host.state), host.state.day, 'positive');
  const pool = [
    ...(!host.state.hasPetDog
      ? [
          {
            title: 'Anjing Pug Lucu Nyasar di Halaman!',
            speaker: 'Anjing Pug',
            role: 'Drama Harian Kos',
            text: `"Guk! Guk~!" Seekor anjing Pug gemuk duduk manis di dekat gerbang. Anak-anak kos langsung mengerubungi dan minta kamu mengadopsinya jadi peliharaan kos!`,
            aLabel: 'Adopsi Anjing Pug Sekarang! (Rp 50.000 — Promo)',
            aSub: 'Munculkan 3D Anjing Pug di halaman +0,20★ Rating',
            onA: () => {
              if (host.state.money >= 50_000) {
                host.state.money -= 50_000;
                host.state.hasPetDog = true;
                host.clampRating(0.2);
                host.logBankTx('Adopsi Anjing Pug (Drama Harian)', -50_000, 'belanja');
                sfx.playCash();
                host.world.spawnPlayerFeedback('heart');
                host.toast('Yeay! Anjing Pug resmi jadi peliharaan kosanmu!');
              } else {
                host.toast('Saldo belum cukup Rp 50.000 — nanti bisa adopsi lewat Toko Online di HP!', 'warn');
              }
              host.closeModal();
              host.syncAndSave();
            },
            bLabel: 'Kasih makan saja, belum adopsi dulu',
            bSub: 'Gratis · +0,04★ Rating',
            onB: () => {
              host.clampRating(0.04);
              host.closeModal();
              host.syncAndSave();
            },
          },
        ]
      : []),
    {
      title: 'Mati Lampu Sebentar di RT 04!',
      speaker: 'Pak RT Hendra',
      role: 'Drama Harian Kos',
      text: `"Juragan, gardu listrik RT 04 lagi perbaikan 3 jam! Anak kos yang WFH mulai panik. Mau patungan sewa genset mini biar kosanmu tetap terang & WiFi nyala?"`,
      aLabel: 'Sewa Genset Mini! (Rp 120.000)',
      aSub: 'Anak kos kagum · +0,20★ Rating & bonus tip Rp 80.000',
      onA: () => {
        if (host.state.money >= 120_000) {
          host.state.money -= 120_000;
          host.state.money += 80_000;
          host.clampRating(0.2);
          host.logBankTx('Sewa Genset Darurat (net setelah tip)', -40_000, 'lainnya');
          sfx.playCash();
          host.toast('Kosan tetap terang saat RT mati lampu! Rating naik +0,20★!');
        } else {
          host.toast('Uang kurang untuk sewa genset.', 'warn');
        }
        host.closeModal();
        host.syncAndSave();
      },
      bLabel: 'Tunggu PLN nyala saja',
      bSub: 'Gratis · -0,05★ Rating',
      onB: () => {
        host.clampRating(-0.05);
        host.closeModal();
        host.syncAndSave();
      },
    },
    {
      title: 'Konten Kreator Mau Review Kosanmu!',
      speaker: 'Vlogger Raka',
      role: 'Drama Harian Kos',
      text: `"Halo Juragan! Saya kreator review kos-kosan viral nih. Kosanmu kelihatan estetik banget! Boleh izin syuting 10 menit sambil ngopi bareng?"`,
      aLabel: 'Boleh banget! Suguhi kopi & gorengan (Rp 30.000)',
      aSub: 'Video viral! +0,25★ Rating & bonus endorse +Rp 300.000',
      onA: () => {
        if (host.state.testMode || host.state.money >= 30_000) {
          const cost = host.state.testMode ? 0 : 30_000;
          host.state.money -= cost;
          host.state.money += 300_000;
          host.state.totalEarned += 300_000;
          host.clampRating(0.25);
          host.logBankTx('Viral Review Kosan oleh Konten Kreator', 300_000 - cost, 'lainnya');
          sfx.playCash();
          host.world.spawnPlayerFeedback('cash');
          host.toast(`Video kosanmu FYP! Dapat +${formatRupiah(300_000 - cost)} bersih & +0,25★ Rating!`);
        } else {
          sfx.playAlert();
          host.toast('Saldo belum cukup Rp 30.000 untuk suguhkan kopi & gorengan.', 'warn');
        }
        host.closeModal();
        host.syncAndSave();
      },
      bLabel: 'Tolak halus demi privasi anak kos',
      bSub: 'Gratis · +0,08★ Rating (anak kos merasa aman)',
      onB: () => {
        host.clampRating(0.08);
        host.toast('Anak kos mengapresiasi kamu menjaga privasi mereka (+0,08★).');
        host.closeModal();
        host.syncAndSave();
      },
    },
    {
      title: 'Promo Tukang Bangunan Keliling!',
      speaker: 'Mandor Slamet',
      role: 'Drama Harian Kos',
      text: `"Pagi Juragan! Tim saya lagi ada sisa cat & semen bagus habis proyek sebelah. Mau sekalian rapikan talang & tembok kos hari ini dengan harga miring?"`,
      aLabel: 'Gas rapikan! (Rp 150.000)',
      aSub: 'Kosan makin kinclong · +0,22★ Rating instan',
      onA: () => {
        if (host.state.money >= 150_000) {
          host.state.money -= 150_000;
          host.clampRating(0.22);
          host.logBankTx('Perawatan Kilat Mandor Slamet', -150_000, 'belanja');
          sfx.playPlace();
          host.toast('Kosan makin rapi & terawat! +0,22★ Rating!');
        } else {
          host.toast('Saldo belum cukup Rp 150.000.', 'warn');
        }
        host.closeModal();
        host.syncAndSave();
      },
      bLabel: 'Lain kali saja ya Pak',
      bSub: 'Gratis',
      onB: () => host.closeModal(),
    },
    {
      title: 'Kerja Bakti RT Minggu Pagi!',
      speaker: 'Pak RT Hendra',
      role: 'Event Mingguan RT',
      text: `"Selamat pagi Juragan! Hari ini warga RT 04 kerja bakti bersihkan selokan & gang depan. Kalau Juragan ikut turun & traktir gorengan, halaman kos juga ikut kami bereskan sekalian!"`,
      aLabel: 'Ikut Kerja Bakti & Traktir Gorengan (Rp 35.000)',
      aSub: 'Semua sampah halaman bersih +0,20★ Rating',
      onA: () => {
        if (host.state.testMode || host.state.money >= 35_000) {
          const spCur = ensureStoryProgress(host.state);
          spCur.communityEventsDone = (spCur.communityEventsDone ?? 0) + 1;
          const cost = host.state.testMode ? 0 : 35_000;
          host.state.money -= cost;
          host.state.trashSpots.forEach((t) => {
            t.active = false;
          });
          host.clampRating(0.2);
          if (cost > 0) host.logBankTx('Kerja Bakti RT & Gorengan Warga', -cost, 'lainnya');
          sfx.playSweep();
          host.world.spawnPlayerFeedback('sparkle');
          host.toast('Kerja bakti sukses! Halaman kinclong & warga makin akrab (+0,20★)!');
        } else {
          host.toast('Saldo belum cukup Rp 35.000 — ikut bantu tenaga saja (+0,08★).');
          host.clampRating(0.08);
        }
        host.closeModal();
        host.syncAndSave();
      },
      bLabel: 'Sumbang air mineral saja',
      bSub: 'Gratis · +0,08★ Rating',
      onB: () => {
        host.clampRating(0.08);
        host.toast('Pak RT berterima kasih atas kiriman air mineral (+0,08★).');
        host.closeModal();
        host.syncAndSave();
      },
    },
    ...(host.state.rooms.some((r) => r.tenant)
      ? [
          {
            title: 'Kunjungan Orang Tua Anak Kos!',
            speaker: 'Ibu Wali Penghuni',
            role: 'Kunjungan Keluarga',
            text: `"Permisi Juragan! Saya orang tua anak kos di sini, sekalian nengokin anak dan lihat kondisi kamarnya. Alhamdulillah kosannya kelihatan rapi dan aman banget ya!"`,
            aLabel: 'Jamu teh hangat & antar keliling kos',
            aSub: 'Gratis · Dapat buah tangan +Rp 75.000 & +0,18★ Rating',
            onA: () => {
              host.state.money += 75_000;
              host.state.totalEarned += 75_000;
              host.clampRating(0.18);
              host.logBankTx('Oleh-oleh Kunjungan Orang Tua Anak Kos', 75_000, 'lainnya');
              sfx.playCash();
              host.world.spawnPlayerFeedback('heart');
              host.toast('Orang tua anak kos puas banget! Dapat buah tangan +Rp 75.000 & +0,18★!');
              host.closeModal();
              host.syncAndSave();
            },
            bLabel: 'Sapa ramah sebentar saja',
            bSub: 'Gratis · +0,08★ Rating',
            onB: () => {
              host.clampRating(0.08);
              host.toast('Orang tua anak kos senang dengan keramahanmu (+0,08★).');
              host.closeModal();
              host.syncAndSave();
            },
          },
          {
            title: 'Anak Kos Minta Kelonggaran Bayar!',
            speaker: 'Perwakilan Anak Kos',
            role: 'Drama Harian Kos',
            text: `"Maaf banget Juragan, kiriman bulan ini dari kampung agak telat 3 hari. Boleh minta kelonggaran sebentar atau saya cicil dulu sebagian hari ini?"`,
            aLabel: 'Kasih kelonggaran, santai aja!',
            aSub: 'Penghuni makin betah · +0,20★ Rating',
            onA: () => {
              host.clampRating(0.2);
              sfx.playBell();
              host.world.spawnPlayerFeedback('heart');
              host.toast('Anak kos terharu dengan kebaikan Juragan! (+0,20★ Rating)');
              host.closeModal();
              host.syncAndSave();
            },
            bLabel: 'Cicil separuh dulu ya (Terima Rp 120.000)',
            bSub: 'Masuk kas +Rp 120.000 · +0,06★ Rating',
            onB: () => {
              host.state.money += 120_000;
              host.state.totalEarned += 120_000;
              host.clampRating(0.06);
              host.logBankTx('Cicilan Sewa Awal Anak Kos', 120_000, 'sewa');
              sfx.playCash();
              host.toast('Cicilan Rp 120.000 diterima dengan baik (+0,06★).');
              host.closeModal();
              host.syncAndSave();
            },
          },
        ]
      : []),
    {
      title: 'Lomba Kos Terbaik & Terbersih se-RW!',
      speaker: 'Panitia RW 05',
      role: 'Kompetisi RW',
      text: `"Juragan! RW 05 lagi ngadain penilaian Kos Terbaik se-lingkungan melawan kos rival. Kalau rating kosmu minimal 3,5★ dan halaman bersih, ada hadiah pembinaan Rp 350.000!"`,
      aLabel: 'Ikut Penilaian Lomba Sekarang!',
      aSub: 'Rating ≥ 3,5★ & bersih → Menang +Rp 350.000 & +0,30★',
      onA: () => {
        const clean = !host.state.trashSpots.some((t) => t.active && t.roomIndex === null);
        if (host.state.rating >= 3.5 && clean) {
          host.state.money += 350_000;
          host.state.totalEarned += 350_000;
          host.clampRating(0.3);
          host.logBankTx('Juara 1 Lomba Kos Terbaik se-RW', 350_000, 'lainnya');
          sfx.playCash();
          host.world.spawnPlayerFeedback('sparkle');
          host.toast('JUARA 1! Kosanmu menang Lomba Kos Terbaik se-RW (+Rp 350.000 & +0,30★)!');
        } else {
          host.clampRating(0.06);
          host.toast(
            !clean
              ? 'Halaman masih ada sampah! Dapat apresiasi partisipasi +0,06★ — sapu dulu lain kali ya!'
              : 'Rating belum mencapai 3,5★ — dapat apresiasi partisipasi +0,06★!'
          );
        }
        host.closeModal();
        host.syncAndSave();
      },
      bLabel: 'Ikut periode berikutnya saja',
      bSub: 'Gratis',
      onB: () => host.closeModal(),
    },
  ];
  const pick = pool[host.state.day % pool.length];
  host.openRpgDialogue({
    speakerName: pick.speaker,
    speakerRole: pick.role,
    portrait: host.portraitForStreetNpc(pick.speaker),
    text: pick.text,
    choices: [
      { label: pick.aLabel, sublabel: pick.aSub, tone: 'success', onSelect: pick.onA },
      { label: pick.bLabel, sublabel: pick.bSub, tone: 'primary', onSelect: pick.onB },
    ],
  });
}
