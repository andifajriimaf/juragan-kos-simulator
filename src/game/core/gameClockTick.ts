// Tick jam permainan: majukan timeOfDay (1 jam in-game per 45 dtk pada 1×), kuras energi tiap
// ganti jam, bersihkan titipan Bu Dewi yang kamarnya kosong, spawn WA pesanan
// Bu Dewi 18:00–20:00, tegakkan tenggat 21:30, & pengingat jam 21:00.
// Dipisah dari main.ts; host menyediakan state & aksi game.

import type { GameState, RoomState } from '../../types.ts';
import { sfx } from '../../audio/index.ts';
import {
  cleanupBuDewiOrderForVacatedRoom,
  evaluateBuDewiDeadline,
  trySpawnWaBuDewiRequest,
} from '../economy/buDewiErrand.ts';
import { latchActiveChapterMissions } from './missionProgress.ts';
import { weatherAtHour, WEATHER_FORECAST_BLOCK_HOURS } from './weatherApp.ts';
import { getActiveChapter } from '../../story/story.ts';

/** Jumlah detik nyata untuk 1 jam in-game pada kecepatan 1× (06.00–18.00 = 9 menit). */
export const SECONDS_PER_IN_GAME_HOUR = 45;

/** Jam kedatangan calon penghuni kos pada hari reguler (siang–malam 12.00–20.00 agar pagi bebas urus Lahan Usaha & batas tunggu 3 jam tuntas sebelum cap 23.30). */
export const PROSPECTIVE_ARRIVAL_START_HOUR = 12;
export const PROSPECTIVE_ARRIVAL_END_HOUR = 20;
/** Pengecualian intro/Hari 1: calon penghuni pertama boleh datang sejak pagi agar tutorial mulus. */
export const PROSPECTIVE_INTRO_START_HOUR = 8;

/**
 * Tentukan apakah calon penyewa baru boleh datang ke gerbang saat ini.
 * - Hari 2+ (setelah menerima penghuni pertama): hanya siang–malam (12.00–20.00).
 * - Hari 1 / sebelum menerima penghuni pertama: mulai 08.00–20.00 agar alur intro lancar.
 */
export function isProspectiveArrivalWindowOpen(
  day: number,
  timeOfDay: number,
  tenantsServed: number
): boolean {
  const isIntroException = day <= 1 || tenantsServed === 0;
  const startHour = isIntroException ? PROSPECTIVE_INTRO_START_HOUR : PROSPECTIVE_ARRIVAL_START_HOUR;
  return timeOfDay >= startHour && timeOfDay < PROSPECTIVE_ARRIVAL_END_HOUR;
}

/** Pengali laju countdown kedatangan calon penyewa (promo, spanduk, & penalti review buruk). */
export function getProspectiveArrivalRateMultiplierValues(
  promoDiscountActive: boolean | undefined,
  bannerInstalled: boolean | undefined,
  badReviewPenaltyUntilDay: number | undefined,
  day: number,
  identity?: GameState['kosIdentity']
): number {
  let rate = identity === 'mahasiswa' ? 1.15 : 1.0;
  if (promoDiscountActive) rate *= 2.0;
  if (bannerInstalled) rate *= 1.45;
  if (badReviewPenaltyUntilDay && day <= badReviewPenaltyUntilDay) {
    rate *= 0.45;
  }
  return rate;
}

/** Pengali laju countdown kedatangan calon penyewa (promo, spanduk, & penalti review buruk). */
export function getProspectiveArrivalRateMultiplier(params: {
  promoDiscountActive?: boolean;
  bannerInstalled?: boolean;
  badReviewPenaltyUntilDay?: number;
  identity?: GameState['kosIdentity'];
  day: number;
}): number {
  return getProspectiveArrivalRateMultiplierValues(
    params.promoDiscountActive,
    params.bannerInstalled,
    params.badReviewPenaltyUntilDay,
    params.day,
    params.identity
  );
}

/** Bagian JuraganKosGame yang dibaca & ditulis tick jam permainan. */
export interface GameClockTickHost {
  readonly state: GameState;
  readonly controls: { readonly isSitting: boolean };
  readonly timeSpeed: 1 | 2 | 3;
  laundryPanelOpen: boolean;
  buDewiRemindDay: number;
  spendEnergy(amount: number): void;
  updateHUD(): void;
  logBankTx(title: string, amount: number, category: 'usaha'): void;
  syncAndSave(): void;
  save(): void;
  pushWaSimple(roomIndex: number, text: string): void;
  adjustTenantSatisfaction(t: NonNullable<RoomState['tenant']>, delta: number): void;
  scaleRewardByLevel(baseRp: number): number;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
}

export interface GameClockTickResult {
  prevHour: number;
  curHour: number;
}

export function tickGameClockState(
  host: GameClockTickHost,
  dt: number,
  out?: GameClockTickResult
): GameClockTickResult {
  host.laundryPanelOpen = false;
  // Progress in-game clock (1 hour per 45 real seconds at 1× — 06.00–18.00 = 9 menit nyata)
  const prevHour = Math.floor(host.state.timeOfDay);
  host.state.timeOfDay += (dt / SECONDS_PER_IN_GAME_HOUR) * host.timeSpeed;
  if (host.state.timeOfDay >= 23.5) {
    host.state.timeOfDay = 23.5;
  }
  const curHour = Math.floor(host.state.timeOfDay);
  // Every crossed weather block is considered, even when a large dt skips
  // several hours. Record a rainy day for the overnight garden simulation.
  let weatherChanged = false;
  if (curHour > prevHour) {
    if (host.state.weather === 'rain') host.state.rainOccurredToday = true;
    for (let hour = prevHour + 1; hour <= curHour; hour++) {
      if (hour % WEATHER_FORECAST_BLOCK_HOURS !== 0) continue;
      const next = weatherAtHour(host.state.day, hour, host.state.activeSeasonEvent?.kind === 'hujan_ekstrem');
      weatherChanged ||= host.state.weather !== next;
      host.state.weather = next;
      if (next === 'rain') host.state.rainOccurredToday = true;
    }
    if (weatherChanged) host.save();
  }

  // P4-17: kunci progres misi bab yang tercapai tiap ganti jam, supaya XP & centang
  // tidak turun ketika kondisi misi berubah setelahnya (rating, penghuni, saldo).
  if (curHour > prevHour) {
    latchActiveChapterMissions(host.state, getActiveChapter(host.state));
  }
  // Natural hourly stamina drain (-5 energi setiap ganti jam saat tidak sedang duduk beristirahat)
  if (curHour > prevHour && !host.controls.isSitting) {
    host.spendEnergy(5);
    host.updateHUD();
  }
  if (weatherChanged && host.controls.isSitting) host.updateHUD();
  // Auto-clean orphaned Bu Dewi order if tenant moved out/vacated
  if (host.state.buDewiOrder && !host.state.rooms[host.state.buDewiOrder.roomIndex]?.tenant) {
    const cleaned = cleanupBuDewiOrderForVacatedRoom(host.state, host.state.buDewiOrder.roomIndex);
    if (cleaned.cleared && cleaned.refunded > 0) {
      host.logBankTx('Kembalikan Titipan Bu Dewi (Kamar Kosong)', -cleaned.refunded, 'usaha');
    }
    host.syncAndSave();
  }
  // Spawn at most 1 optional WA food-errand request between 18:00–20:00 (when not heavy rain)
  if (
    curHour > prevHour &&
    curHour >= 18 &&
    curHour <= 20 &&
    host.state.weather !== 'rain' &&
    !host.state.buDewiOrder &&
    host.state.buDewiWaPromptDay !== host.state.day &&
    Math.random() < 0.45
  ) {
    const spawned = trySpawnWaBuDewiRequest(host.state, (b) => host.scaleRewardByLevel(b));
    if (spawned) {
      host.pushWaSimple(spawned.roomIndex, spawned.waText);
      sfx.playBell();
      host.toast(
        `📱 WA Baru: ${spawned.tenantName} tanya boleh titip ${spawned.itemLabel} di Bu Dewi (bisa Terima/Tolak di WA).`,
        'ok'
      );
      host.updateHUD();
      host.save();
    }
  }
  // Enforce 21:30 deadline live
  if (host.state.buDewiOrder && host.state.timeOfDay >= (host.state.buDewiOrder.deadlineHour ?? 21.5)) {
    const expiring = host.state.buDewiOrder;
    const dl = evaluateBuDewiDeadline(host.state);
    if (dl.kind === 'expired_pending_wa') {
      host.pushWaSimple(dl.roomIndex, dl.waText);
      host.syncAndSave();
    } else if (dl.kind === 'expired_unbought') {
      const rm = host.state.rooms[dl.roomIndex];
      if (rm?.tenant) host.adjustTenantSatisfaction(rm.tenant, dl.satisfactionDelta);
      if (dl.refunded > 0) {
        host.logBankTx(`Kembalikan Titipan Bu Dewi Lewat 21:30 (${dl.tenantName})`, -dl.refunded, 'usaha');
      }
      if (expiring.viaWa) host.pushWaSimple(dl.roomIndex, dl.waText);
      host.toast(
        `⏰ Titipan ${dl.itemLabel} (${dl.tenantName}) lewat 21:30 & belum dibeli — dibatalkan otomatis, uang titipan dikembalikan.`,
        'warn'
      );
      host.syncAndSave();
    }
  }
  if (
    host.state.buDewiOrder &&
    host.state.buDewiOrder.status !== 'pending_wa' &&
    !host.state.buDewiOrder.placedAtDoor &&
    host.state.timeOfDay >= 21.0 &&
    host.state.timeOfDay < 21.5 &&
    host.buDewiRemindDay !== host.state.day
  ) {
    host.buDewiRemindDay = host.state.day;
    sfx.playBell();
    const bd = host.state.buDewiOrder;
    host.toast(
      `⏰ Pengingat: Titipan ${bd.itemLabel} buat ${bd.tenantName} belum diantar! Sebentar lagi jam tidur (21:30).`,
      'warn'
    );
  }
  if (out) {
    out.prevHour = prevHour;
    out.curHour = curHour;
    return out;
  }
  return { prevHour, curHour };
}
